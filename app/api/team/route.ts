import { env } from 'cloudflare:workers'
import { getChatGPTUser } from '../../chatgpt-auth'
import { credentials, permitted } from '../../../lib/boom/access'
import { passkeys } from '../../../lib/boom/passkeys'
import { check } from '../../../lib/boom/model'
import {
  emptyTeam,
  session,
  dateNow,
  change,
  enroll,
  findProfile,
  type Data,
} from '../../../lib/boom/team'

export const dynamic = 'force-dynamic'
const problem = (error: string, status: number) =>
  Response.json({ error }, { status, headers: { 'Cache-Control': 'private, no-store' } })

export async function POST(request: Request) {
  if (!permitted(request)) return problem('Откройте Staff Boom в браузере', 403)
  const db = env.DB
  if (!db || !env.STAFF_LOGIN_SECRET || !env.STAFF_OWNER_EMAIL)
    return problem('Команда ещё не настроена', 503)
  const auth = credentials(db, env.STAFF_LOGIN_SECRET, request)
  const keys = passkeys(db, auth, request),
    send = auth.send
  try {
    if (Number(request.headers.get('content-length') || 0) > 24000)
      return problem('Запрос слишком большой', 413)
    const raw = await request.text()
    if (raw.length > 24000) return problem('Запрос слишком большой', 413)
    const input = JSON.parse(raw),
      op = input.op
    if (op === 'entry') auth.probe()
    if (op === 'checkBrowser') return send({ ready: auth.canPersist() })
    if (op === 'logout' || op === 'lock') {
      await auth.clear('session')
      if (op === 'logout') await auth.clear('pin')
      return send({ ok: true, exit: !!(await getChatGPTUser()) })
    }
    if (op === 'keyBegin') return send(await keys.begin())
    const startup = op === 'entry'
    const legacy = (startup || op === 'register') && input.legacy === true
    let actor = await auth.current()
    let login = false
    if (legacy) {
      const identity = await getChatGPTUser()
      check(identity, 'Вернитесь к входу и подтвердите прежний аккаунт через ChatGPT.')
      actor = {
        key: 'id_' + identity.userId,
        owner: identity.email.trim().toLowerCase() === env.STAFF_OWNER_EMAIL.trim().toLowerCase(),
      }
    } else if (op === 'register') {
      actor = { key: 'phone_' + crypto.randomUUID(), owner: false }
    } else if (op === 'login' || op === 'unlock' || op === 'keyLogin') {
      const key =
        op === 'login'
          ? await auth.passwordLogin(input.phone, input.password)
          : op === 'unlock'
            ? await auth.pinLogin(input.pin)
            : await keys.login(input.ticket, input.response)
      actor = { key, owner: false }
      login = true
    } else if (startup && !actor) {
      return send({ screen: 'login', pin: !!(await auth.grant('pin')) })
    }
    if (!actor) return problem('Снова войдите в Staff Boom', 401)
    const row = await db
      .prepare('SELECT revision,payload FROM workspace WHERE id=1')
      .first<{ revision: number; payload: string }>()
    const data: Data = row ? JSON.parse(row.payload) : emptyTeam()
    const today = dateNow()
    data.db.today = today
    const profile = findProfile(data, actor)
    if (legacy && startup) {
      if (!profile) {
        if (!actor.owner) return send({ screen: 'unlinked' })
        return send({ screen: 'owner' })
      }
      const linked = await db.prepare('SELECT 1 FROM staff_login WHERE actor=?').bind(actor.key).first()
      if (!linked) return send({ screen: 'link' })
      login = true
    }
    if (op === 'register') {
      await auth.byAddress('register', 35)
      check(input.consent === true, 'Подтвердите участие в пилоте')
      if (legacy) check(actor.owner || profile, 'Для нового сотрудника нужен код приглашения')
      let id = profile?.id
      if (!id) id = enroll(data, actor, input).id
      const { index, verifier } = await auth.makeLogin(input.phone, input.password)
      // Claim the invitation and reserve the unique phone together. A stale revision creates neither.
      const batch: D1PreparedStatement[] = []
      if (!profile) {
        const revision = ++data.db.revision,
          value = JSON.stringify(data)
        check(new TextEncoder().encode(value).length <= 1700000, 'Пилотная база заполнена')
        batch.push(
          row
            ? db
                .prepare('UPDATE workspace SET revision=?,payload=? WHERE id=1 AND revision=?')
                .bind(revision, value, row.revision)
            : db
                .prepare('INSERT OR IGNORE INTO workspace(id,revision,payload) VALUES(1,?,?)')
                .bind(revision, value),
        )
      }
      batch.push(
        db
          .prepare(
            "INSERT INTO staff_login(actor,phone,verifier) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM workspace w,json_each(w.payload,'$.links') j WHERE w.id=1 AND j.key=? AND j.value=?)",
          )
          .bind(actor.key, index, verifier, actor.key, id),
      )
      const saved = await db.batch(batch)
      check(
        saved.every((x) => x.meta.changes === 1),
        'Данные изменились. Повторите попытку.',
      )
      await auth.start(actor.key)
      return send({ ...session(data, actor), created: true })
    }
    if (!profile) return problem('Профиль недоступен', 401)
    if (login) await auth.start(actor.key, legacy || op === 'login')
    if (startup || login) return send(session(data, actor))
    if (op === 'security') {
      const saved = await db
        .prepare('SELECT COUNT(*) AS n FROM staff_passkey WHERE actor=?')
        .bind(actor.key)
        .first<number>('n')
      return send({ keys: saved || 0, pin: (await auth.grant('pin'))?.actor === actor.key })
    }
    if (op === 'setPin') {
      await auth.setPin(input.pin)
      return send({ ok: true })
    }
    if (op === 'removePin') {
      await auth.clear('pin')
      return send({ ok: true })
    }
    if (op === 'addKeyBegin')
      return send(await keys.begin({ key: actor.key, id: profile.id, name: profile.name }))
    if (op === 'addKeyFinish') {
      await keys.save(input.ticket, input.response)
      return send({ ok: true })
    }
    if (op === 'removeKeys') {
      await auth.requireFresh()
      await db.prepare('DELETE FROM staff_passkey WHERE actor=?').bind(actor.key).run()
      return send({ ok: true })
    }
    if (op === 'state') {
      if (input.revision === data.db.revision && input.day === today && input.account === profile.id)
        return send({ unchanged: true })
      return send(session(data, actor))
    }
    if (op !== 'action') return problem('Нет такого действия', 400)
    if (input.account !== profile.id) return problem('Сначала войдите в команду', 403)
    if (input.revision !== data.db.revision)
      return send({ ...session(data, actor), conflict: true }, 409)
    const result = change(data, actor, input.command)
    const revision = ++data.db.revision,
      value = JSON.stringify(data)
    check(
      new TextEncoder().encode(value).byteLength <= 1700000,
      'Пилотная база заполнена. Сообщите владельцу команды.',
    )
    const saved = await db
      .prepare('UPDATE workspace SET revision=?,payload=? WHERE id=1 AND revision=?')
      .bind(revision, value, row!.revision)
      .run()
    if (!saved.meta.changes) return problem('Данные изменились. Обновите экран и повторите.', 409)
    return send(session(data, actor, result))
  } catch (e) {
    if (e instanceof Error && /UNIQUE constraint failed: staff_login/.test(e.message))
      return send({ error: 'Номер или профиль уже зарегистрирован. Войдите с паролем.' }, 400)
    if (e instanceof Error && e.constructor === Error && /^(?:[А-ЯЁа-яё]|PIN )/u.test(e.message))
      return send({ error: e.message }, 400)
    return problem('Не удалось выполнить действие. Попробуйте ещё раз.', 500)
  }
}
