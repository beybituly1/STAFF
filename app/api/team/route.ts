import { env } from 'cloudflare:workers'
import { getChatGPTUser } from '../../chatgpt-auth'
import { credentials, permitted } from '../../../lib/boom/access'
import { recovery } from '../../../lib/boom/recovery'
import { passkeys } from '../../../lib/boom/passkeys'
import { eraseProfile } from '../../../lib/boom/account'
import { check, syncBranches } from '../../../lib/boom/model'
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
      if (op === 'logout') {
        await auth.clear('pin')
        await auth.clear('face')
      }
      return send({ ok: true, exit: op === 'logout' && !!(await getChatGPTUser()) })
    }
    if (op === 'keyBegin') return send(await keys.begin())
    if (op === 'quickKeyBegin') return send(await keys.beginDevice())
    const viaKey = op === 'keyLogin' || op === 'quickKeyLogin'
    const startup = op === 'entry'
    const legacy = (startup || op === 'register') && input.legacy === true
    let quick: { pin: boolean; face: boolean } | undefined
    let actor = await auth.current(
      startup && !legacy ? 'entry' : op === 'pause' || op === 'resume' || op === 'state' ? op : 'check',
    )
    if (op === 'pause' || op === 'resume')
      return actor ? send({ ok: true }) : problem('Снова войдите в Staff Boom', 401)
    let login = false
    if (legacy || op === 'ownerReset') {
      const identity = await getChatGPTUser()
      check(identity, 'Вернитесь к входу и подтвердите прежний аккаунт через ChatGPT.')
      actor = {
        key: 'id_' + identity.userId,
        owner: identity.email.trim().toLowerCase() === env.STAFF_OWNER_EMAIL.trim().toLowerCase(),
      }
    } else if (op === 'register') {
      actor = { key: 'phone_' + crypto.randomUUID(), owner: false }
    } else if (op === 'login' || op === 'unlock' || viaKey) {
      const key =
        op === 'login'
          ? await auth.passwordLogin(input.phone, input.password)
          : op === 'unlock'
            ? await auth.pinLogin(input.pin)
            : await keys.login(input.ticket, input.response, op === 'quickKeyLogin')
      actor = { key, owner: false }
      login = true
    } else if (startup) {
      quick = await auth.devices(actor?.key)
      if (!actor || ((quick.pin || quick.face) && !auth.resumed())) {
        // Older sessions without a timed device proof require one unlock.
        if (actor) await auth.clear('session')
        return send({ screen: 'login', ...quick })
      }
    }
    if (!actor && op !== 'requestReset' && op !== 'finishReset')
      return problem('Снова войдите в Staff Boom', 401)
    const row = await db
      .prepare('SELECT revision,payload FROM workspace WHERE id=1')
      .first<{ revision: number; payload: string }>()
    const data: Data = row ? JSON.parse(row.payload) : emptyTeam()
    syncBranches(data.db)
    const today = dateNow()
    data.db.today = today
    const reset = recovery(db, auth, data)
    if (op === 'requestReset') return send(await reset.requestReset(input.phone))
    if (op === 'finishReset') return send(await reset.finish(input.phone, input.code, input.password))
    if (!actor) return problem('Снова войдите в Staff Boom', 401)
    const profile = findProfile(data, actor)
    if (op === 'ownerReset') return send(await reset.ownerFinish(actor, input))
    if (legacy && startup) {
      if (!profile) {
        if (!actor.owner || data.db.users.some((p) => p.job === 11)) return send({ screen: 'unlinked' })
        return send({ screen: 'owner' })
      }
      const linked = await db.prepare('SELECT 1 FROM staff_login WHERE actor=?').bind(actor.key).first()
      if (!linked) return send({ screen: 'link' })
      if (input.recover === true) {
        if (!actor.owner || profile.job !== 11) return send({ screen: 'unlinked' })
        return send(await reset.ownerBegin(actor))
      }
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
      return send({ ...session(data, actor), created: true, ...(await auth.start(actor.key)) })
    }
    if (!profile) return problem('Профиль недоступен', 401)
    if (login)
      return send({
        ...session(data, actor),
        ...(await auth.start(
          actor.key,
          legacy || op === 'login',
          viaKey ? input.response.id : undefined,
        )),
      })
    if (startup) return send({ ...session(data, actor), ...quick, unlockKey: auth.resumed() })
    if (op === 'confirmPassword' || op === 'deleteAccount') {
      check(input.account === profile.id, 'Можно изменить только свой профиль')
      if (op === 'deleteAccount') check(input.confirm === true, 'Подтвердите удаление аккаунта')
      await auth.confirmPassword(actor.key, input.password)
      if (op === 'confirmPassword') return send(await auth.start(actor.key))
      check(row, 'Не удалось найти профиль')
      eraseProfile(data, actor, profile.id)
      data.db.revision = row.revision + 1
      // The three credential deletes run under the same optimistic version
      // guard as the team update. D1 rolls back the entire batch on failure.
      const commands = ['staff_grant', 'staff_passkey', 'staff_login'].map((table) =>
        db
          .prepare(
            'DELETE FROM ' +
              table +
              ' WHERE actor=? AND EXISTS (SELECT 1 FROM workspace WHERE id=1 AND revision=?)',
          )
          .bind(actor.key, row.revision),
      )
      commands.push(
        db
          .prepare('UPDATE workspace SET revision=?, payload=? WHERE id=1 AND revision=?')
          .bind(data.db.revision, JSON.stringify(data), row.revision),
      )
      const deleted = await db.batch(commands)
      check(deleted[3].meta.changes === 1, 'Данные обновились. Повторите удаление.')
      auth.forget()
      return send({ deleted: true })
    }
    if (['resetList', 'reviewReset', 'changePassword'].includes(op)) {
      check(input.account === profile.id, 'Войдите в свой профиль')
      if (op === 'changePassword')
        return send(await reset.changePassword(actor, input.current, input.password))
      if (op === 'resetList') return send(await reset.list(profile))
      return send(await reset.review(actor, profile, input))
    }
    if (op === 'security') {
      const saved = await db
        .prepare('SELECT COUNT(*) AS n FROM staff_passkey WHERE actor=?')
        .bind(actor.key)
        .first<number>('n')
      return send({ keys: saved || 0, ...(await auth.devices(actor.key)), fresh: await auth.isFresh() })
    }
    if (op === 'setPin') {
      await auth.setPin(input.pin)
      return send({ ok: true, unlockKey: await auth.arm() })
    }
    if (op === 'removePin') {
      await auth.requireFresh()
      await auth.clear('pin')
      return send((await auth.devices(actor.key)).face ? { ok: true } : await auth.disarm())
    }
    if (op === 'addKeyBegin')
      return send(await keys.begin({ key: actor.key, id: profile.id, name: profile.name }))
    if (op === 'addKeyFinish') {
      await keys.save(input.ticket, input.response)
      return send({ ok: true, unlockKey: await auth.arm() })
    }
    if (op === 'removeKeys') {
      await auth.requireFresh()
      await db.batch([
        db.prepare('DELETE FROM staff_passkey WHERE actor=?').bind(actor.key),
        db
          .prepare("DELETE FROM staff_grant WHERE kind IN ('face','enrollKey','quickKey') AND actor=?")
          .bind(actor.key),
      ])
      return send((await auth.devices(actor.key)).pin ? { ok: true } : await auth.disarm())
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
