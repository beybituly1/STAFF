import { env } from 'cloudflare:workers'
import { getChatGPTUser } from '../../chatgpt-auth'
import { arrive } from '../../../lib/boom/arrival'
import { credentials, permitted, local, liveOrigin } from '../../../lib/boom/access'
import { recovery } from '../../../lib/boom/recovery'
import { passkeys } from '../../../lib/boom/passkeys'
import {
  addTeam,
  backupValue,
  backupHash,
  workspaceIds,
  readRow,
  unpack,
  pack,
  summaries,
  removeAll,
  retry,
} from '../../../lib/boom/workspaces'
import { manageCoffee, claimCoffee } from '../../../lib/boom/transfer'
import { openPrivate, createPrivate } from '../../../lib/boom/private-access'
import { dayMs } from '../../../lib/boom/company'
import { check } from '../../../lib/boom/model'
import {
  emptyTeam,
  session,
  change,
  enroll,
  findProfile,
  isPlatform,
  type Data,
} from '../../../lib/boom/team'

export const dynamic = 'force-dynamic'
const problem = (error: string, status: number) =>
  Response.json({ error }, { status, headers: { 'Cache-Control': 'private, no-store' } })

export async function POST(request: Request) {
  if (!permitted(request)) return problem('Откройте STAFF в браузере', 403)
  const db = env.DB
  const localTest = local(request) && !env.STAFF_MODE
  if (!local(request) && new URL(request.url).origin !== liveOrigin)
    return problem('Неверный адрес STAFF', 403)
  if (
    !db ||
    !env.STAFF_LOGIN_SECRET ||
    (!localTest && !['preview', 'live'].includes(env.STAFF_MODE || ''))
  )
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
    // Only a loopback development preview can use the test identity adapter.
    if (!localTest && (input.legacy === true || op === 'ownerReset'))
      return problem('Войдите по номеру или с резервным кодом', 403)
    if (
      env.STAFF_MODE === 'preview' &&
      ![
        'entry',
        'checkBrowser',
        'arrive',
        'privateUnlock',
        'privateLogin',
        'logout',
        'lock',
        'pause',
        'resume',
        'login',
        'unlock',
        'state',
        'keyBegin',
        'quickKeyBegin',
        'keyLogin',
        'quickKeyLogin',
        'companies',
        'switchCompany',
        'security',
        'setPin',
        'removePin',
        'addKeyBegin',
        'addKeyFinish',
        'removeKeys',
        'backupCode',
        'privateCode',
        'licenses',
        'confirmPassword',
        'restoreBackup',
        'changePassword',
      ].includes(op)
    )
      return problem('Идёт проверка переноса. Для рабочих изменений откройте прежний STAFF.', 400)
    if (op === 'arrive') return send(await arrive(db, auth, env.STAFF_RELOCATION_KEY, input))
    if (op === 'privateLogin') {
      const row = await readRow(db, 1)
      check(row, 'Профиль недоступен')
      const pilot = unpack(row)
      const key = Object.keys(pilot.links).find((k) => isPlatform(pilot, { key: k, owner: false }))
      check(
        key && pilot.privateAccess && (await auth.consumeDoor(key, pilot.privateAccess)),
        'Снова введите личный код.',
      )
      await auth.confirmPassword(key, input.password)
      return send({ ...session(pilot, { key, owner: false }), ...(await auth.start(key)) })
    }
    if (op === 'entry') auth.probe()
    if (op === 'checkBrowser') return send({ ready: auth.canPersist() })
    if (op === 'privateUnlock') {
      const row = await readRow(db, 1)
      return send(await openPrivate(auth, row ? unpack(row) : emptyTeam(), input.code))
    }
    if (op === 'logout' || op === 'lock') {
      await auth.clear('door')
      await auth.clear('session')
      if (op === 'logout') {
        await auth.clear('pin')
        await auth.clear('face')
      }
      return send({ ok: true, exit: localTest && op === 'logout' && !!(await getChatGPTUser()) })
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
      return actor ? send({ ok: true }) : problem('Снова войдите в STAFF', 401)
    if (op === 'claimCoffee' || op === 'claimCoffeeExisting') {
      if (op === 'claimCoffeeExisting' && !actor) return problem('Войдите в аккаунт', 401)
      const pilot = await readRow(db, 1)
      check(pilot, 'Приглашение недоступно.')
      return send(
        await claimCoffee(
          db,
          auth,
          unpack(pilot),
          op === 'claimCoffeeExisting' ? (actor ?? undefined) : undefined,
          input,
        ),
      )
    }
    let login = false
    if (legacy || op === 'ownerReset') {
      const identity = await getChatGPTUser()
      check(identity, 'Вернитесь к входу и подтвердите прежний аккаунт через ChatGPT.')
      if (identity.email.trim().toLowerCase() !== (env.STAFF_OWNER_EMAIL || '').trim().toLowerCase()) {
        if (startup) return send({ screen: 'unlinked' })
        return problem('Доступ закрыт', 400)
      }
      actor = {
        key: 'id_' + identity.userId,
        owner: true,
      }
    } else if (op === 'register' || op === 'registerCompany') {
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
    const isNewCompany = op === 'registerCompany'
    const adding = op === 'createCompany' || op === 'joinCompany'
    const publicReset = ['requestReset', 'finishReset', 'restoreBackup'].includes(op)
    if (!actor && !publicReset) return problem('Снова войдите в STAFF', 401)
    const ids = actor ? await workspaceIds(db, actor.key) : []
    if (actor && (isNewCompany || (op === 'register' && !legacy) || adding)) {
      if (adding && !ids.length) return problem('Снова войдите в STAFF', 401)
      const r = await addTeam(
        db,
        auth,
        actor,
        input,
        isNewCompany || op === 'createCompany',
        !adding,
        ids,
      )
      return send({
        ...session(r.data, actor),
        backupCode: r.backup,
        created: true,
        ...(!adding ? await auth.start(actor.key) : {}),
      })
    }
    // Only the original ChatGPT-linked pilot uses workspace 1 as a bootstrap.
    // Every session operation is scoped by membership AND the profile in the selected row.
    let wid = legacy || op === 'ownerReset' ? 1 : ids[0] || 1
    if (publicReset) {
      const phone = await auth.phoneId(input.phone)
      const raw = await db
        .prepare('SELECT companies FROM staff_login WHERE phone=?')
        .bind(phone)
        .first<string>('companies')
      if (raw) wid = JSON.parse(raw)[0]
    } else if (!legacy && op !== 'ownerReset' && input.workspace != null) {
      if (ids.includes(input.workspace)) wid = input.workspace
      else if (!login && !startup) return problem('Компания недоступна', 403)
    }
    const row = await readRow(db, wid)
    if (!row && wid !== 1) return problem('Компания недоступна', 403)
    const data: Data = row ? unpack(row) : emptyTeam()
    const today = data.db.today!
    const reset = recovery(db, auth, data)
    if (op === 'requestReset') return send(await reset.requestReset(input.phone))
    if (op === 'finishReset') return send(await reset.finish(input.phone, input.code, input.password))
    if (op === 'restoreBackup')
      return send(await reset.restoreBackup(input.phone, input.code, input.password))
    if (!actor) return problem('Снова войдите в STAFF', 401)
    const profile = findProfile(data, actor)
    if (op === 'ownerReset') return send(await reset.ownerFinish(actor, input))
    if (legacy && profile && !isPlatform(data, actor))
      return startup ? send({ screen: 'unlinked' }) : problem('Доступ закрыт', 400)
    if (legacy && startup) {
      if (data.privateAccess && !(await auth.consumeDoor(actor.key, data.privateAccess)))
        return send({ screen: 'private' })
      if (!profile) {
        if (
          !actor.owner ||
          (data.transfer ? data.transfer.platformId : data.db.users.some((p) => p.job === 11))
        )
          return send({ screen: 'unlinked' })
        return send({ screen: 'owner' })
      }
      const linked = await db.prepare('SELECT 1 FROM staff_login WHERE actor=?').bind(actor.key).first()
      if (!linked) return send({ screen: 'link' })
      if (input.recover === true) {
        if (!actor.owner || !isPlatform(data, actor)) return send({ screen: 'unlinked' })
        return send(await reset.ownerBegin(actor))
      }
      login = true
    }
    if (op === 'register') {
      await auth.byAddress('register', 35)
      check(input.consent === true, 'Подтвердите согласие на хранение данных')
      check(
        legacy && actor.owner && !ids.length && !data.privateAccess,
        'Для нового сотрудника нужен код приглашения',
      )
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
    if (op === 'companies') return send({ companies: await summaries(db, actor, ids) })
    if (op === 'switchCompany') {
      check(ids.includes(input.companyId), 'Компания недоступна')
      const nextRow = await readRow(db, input.companyId)
      check(nextRow, 'Компания недоступна')
      const next = unpack(nextRow)
      check(findProfile(next, actor), 'Компания недоступна')
      return send(session(next, actor))
    }
    if (op === 'backupCode') {
      check(input.account === profile.id, 'Войдите в свой профиль')
      await auth.confirmPassword(actor.key, input.password)
      const backupCode = backupValue()
      const saved = await db
        .prepare('UPDATE staff_login SET backup=? WHERE actor=?')
        .bind(await backupHash(auth, actor.key, backupCode), actor.key)
        .run()
      check(saved.meta.changes === 1, retry)
      return send({ backupCode })
    }
    if (['coffeeStart', 'coffeeStatus', 'coffeeConfirm', 'coffeeCancel'].includes(op)) {
      return send(await manageCoffee(db, auth, data, actor, op, input))
    }
    if (op === 'privateCode') {
      check(input.account === profile.id, 'Подтвердите свой профиль')
      return send(await createPrivate(db, auth, data, actor, input.password))
    }
    if (op === 'licenses' || op === 'extendCompany') {
      check(
        wid === 1 && isPlatform(data, actor) && profile.id === input.account,
        'Доступ только у владельца STAFF',
      )
      if (op === 'licenses') {
        const result = await db
          .prepare(
            "SELECT id,json_extract(payload,'$.db.company.name') name,json_extract(payload,'$.db.company.city') city,json_extract(payload,'$.db.company.started') started,json_extract(payload,'$.db.company.until') until FROM workspace WHERE id>1 ORDER BY until,id",
          )
          .all()
        return send({ companies: result.results })
      }
      check(
        Number.isInteger(input.companyId) && input.companyId > 1 && [14, 30, 90].includes(input.days),
        'Проверьте компанию и срок',
      )
      await auth.confirmPassword(actor.key, input.password)
      const target = await readRow(db, input.companyId)
      check(target, 'Компания недоступна')
      const tenant = unpack(target),
        company = tenant.db.company
      check(company && company.until === input.until, 'Срок изменился. Обновите список.')
      company.until = Math.max(Date.now(), company.until) + input.days * dayMs
      tenant.db.revision++
      const written = await db
        .prepare('UPDATE workspace SET payload=?,revision=? WHERE id=? AND revision=?')
        .bind(pack(tenant), tenant.db.revision, input.companyId, target.revision)
        .run()
      check(written.meta.changes === 1, retry)
      return send({ until: company.until })
    }
    if (!localTest && op === 'deleteAccount' && actor.key.startsWith('id_'))
      return problem('Сначала передайте управление платформой STAFF.', 403)
    if (op === 'confirmPassword' || op === 'deleteAccount') {
      check(input.account === profile.id, 'Можно изменить только свой профиль')
      if (op === 'deleteAccount') check(input.confirm === true, 'Подтвердите удаление аккаунта')
      await auth.confirmPassword(actor.key, input.password)
      if (op === 'confirmPassword') return send(await auth.start(actor.key))
      check(
        ids.length === 1 || input.allCompanies === ids.length,
        'Подтвердите удаление аккаунта во всех компаниях',
      )
      await removeAll(db, actor, ids)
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
    if (
      data.db.company &&
      data.db.company.until <= Date.now() &&
      !['read', 'profile'].includes(input.command?.kind)
    ) {
      return problem('Срок доступа истёк. Доступен только просмотр.', 400)
    }
    const result = change(data, actor, input.command)
    const revision = ++data.db.revision,
      value = pack(data)
    const saved = await db
      .prepare('UPDATE workspace SET revision=?,payload=? WHERE id=? AND revision=?')
      .bind(revision, value, wid, row!.revision)
      .run()
    if (!saved.meta.changes) return problem('Данные изменились. Обновите экран и повторите.', 409)
    return send(session(data, actor, result))
  } catch (e) {
    if (e instanceof Error && /NOT NULL constraint failed: staff_login/.test(e.message))
      return problem(retry, 409)
    if (e instanceof Error && /UNIQUE constraint failed: staff_login/.test(e.message))
      return send({ error: 'Номер уже зарегистрирован. Войдите и откройте «Мои компании».' }, 400)
    if (e instanceof Error && e.constructor === Error && /^(?:[А-ЯЁа-яё]|PIN )/u.test(e.message))
      return send({ error: e.message }, 400)
    return problem('Не удалось выполнить действие. Попробуйте ещё раз.', 500)
  }
}
