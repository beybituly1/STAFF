import { backupHash } from './workspaces'
import { check, permissions, type Account } from './model'
import { findProfile, isPlatform, type Actor, type Data } from './team'
import { type credentials, validPassword } from './access'

type Access = ReturnType<typeof credentials>
type Login = { actor: string; phone: string; verifier: string }
type Pending = { actor: string; proof: string; expires: number; kind: string }
const minute = 60000
const bad = 'Код неверный или истёк. Проверьте номер и код или запросите новый.'
const expired = 'Время подтверждения истекло. Снова войдите через ChatGPT.'
const stale = 'Заявка уже обработана или истекла. Обновите список.'
const retry = 'Данные обновились. Повторите попытку.'
export function canRecover(lead: Account, employee: Account) {
  return (
    lead.active &&
    employee.active &&
    lead.id !== employee.id &&
    permissions(lead.job).includes(employee.job) &&
    (lead.job === 11 || lead.sites.includes(employee.base))
  )
}
export function newCode() {
  let code = ''
  while (code.length < 8) {
    for (const b of crypto.getRandomValues(new Uint8Array(16))) {
      if (b < 250) code += String(b % 10)
      if (code.length === 8) break
    }
  }
  return code
}
export function recovery(db: D1Database, auth: Access, data: Data) {
  const revision = data.db.revision
  const canReset = (lead: Account, p: Account) =>
    p.id !== data.transfer?.platformId && canRecover(lead, p)
  const byActor = (key: string) => findProfile(data, { key, owner: false })
  const loginByActor = (key: string) =>
    db.prepare('SELECT * FROM staff_login WHERE actor=?').bind(key).first<Login>()
  const wid = data.db.company?.id ?? 1
  const activeRevision = 'EXISTS (SELECT 1 FROM workspace WHERE id=? AND revision=?)'
  const onlyHere =
    'EXISTS(SELECT 1 FROM staff_login l WHERE l.actor=staff_grant.actor AND l.companies=?)'
  const sole = JSON.stringify([wid])
  const digestFor = (index: string) => auth.sign('reset:' + index)
  const challenge = (actor: string, proof: string, code: string) =>
    'reset:' + actor + ':' + proof + ':' + code
  // Update and invalidate old credentials atomically. The new salted verifier is unique to this write.
  async function replace(
    record: Login,
    password: unknown,
    guard: string,
    params: (string | number)[],
    consumeBackup = false,
  ) {
    const { verifier } = await auth.makeVerifier(record.phone, password)
    const changed = 'EXISTS(SELECT 1 FROM staff_login WHERE actor=? AND verifier=?)'
    const saved = await db.batch([
      db
        .prepare(
          'UPDATE staff_login SET verifier=?' +
            (consumeBackup ? ',backup=NULL' : '') +
            ' WHERE actor=? AND phone=? AND verifier=? AND ' +
            activeRevision +
            ' AND ' +
            guard,
        )
        .bind(verifier, record.actor, record.phone, record.verifier, wid, revision, ...params),
      db
        .prepare("DELETE FROM staff_grant WHERE (actor=? OR (kind='limit' AND digest=?)) AND " + changed)
        .bind(record.actor, await auth.sign('limit:login:' + record.phone), record.actor, verifier),
      db
        .prepare('DELETE FROM staff_passkey WHERE actor=? AND ' + changed)
        .bind(record.actor, record.actor, verifier),
    ])
    check(saved[0].meta.changes === 1, retry)
    auth.forget()
    return { updated: true }
  }
  function ownerCheck(actor: Actor) {
    const p = byActor(actor.key)
    check(
      p && actor.owner && isPlatform(data, actor),
      'Войдите через тот аккаунт ChatGPT, с которого создана команда.',
    )
    return p
  }
  async function ownerBegin(actor: Actor) {
    const p = ownerCheck(actor)
    await auth.byAddress('owner-recovery', 20)
    const ticket = crypto.randomUUID()
    await db
      .prepare("INSERT INTO staff_grant(digest,actor,kind,expires) VALUES(?,?,'ownerReset',?)")
      .bind(await auth.digest(ticket), actor.key, Date.now() + 10 * minute)
      .run()
    return { screen: 'ownerReset', name: p.name, account: p.id, ticket }
  }
  async function ownerFinish(
    actor: Actor,
    input: { account: string; ticket: string; password: unknown },
  ) {
    const p = ownerCheck(actor)
    check(
      input.account === p.id && typeof input.ticket === 'string' && input.ticket.length === 36,
      expired,
    )
    await auth.byAddress('owner-confirm', 20)
    const digest = await auth.digest(input.ticket)
    const ticket =
      "EXISTS(SELECT 1 FROM staff_grant WHERE actor=? AND kind='ownerReset' AND digest=? AND expires>?)"
    const record = await loginByActor(actor.key)
    check(
      record &&
        (await db
          .prepare('SELECT 1 WHERE ' + ticket)
          .bind(actor.key, digest, Date.now())
          .first()),
      expired,
    )
    return replace(record, input.password, ticket, [actor.key, digest, Date.now()])
  }
  async function changePassword(actor: Actor, old: unknown, password: unknown) {
    const record = await loginByActor(actor.key)
    check(record && byActor(actor.key), 'Войдите заново')
    await auth.confirmPassword(actor.key, old)
    check(password !== old, 'Новый пароль должен отличаться от старого')
    return replace(record, password, '1', [])
  }
  async function requestReset(phone: unknown) {
    await auth.byAddress('reset-start', 20)
    const index = await auth.phoneId(phone)
    await auth.limit('reset-start:' + index, 5)
    const now = Date.now()
    const owner = data.db.users.find((p) => p.job === 11)
    const ownerKey = Object.keys(data.links).find((k) => data.links[k] === owner?.id) || ''
    const platformKey =
      Object.keys(data.links).find((k) => data.links[k] === data.transfer?.platformId) || ''
    // The response is identical for unknown, owner, pending and eligible phone numbers.
    // An anonymous repeat request cannot cancel a code already issued to the employee.
    await db
      .prepare(
        "INSERT INTO staff_grant(digest,actor,kind,expires,proof) SELECT ?,actor,'resetRequest',?,? FROM staff_login WHERE phone=? AND actor<>? AND actor<>? AND companies=? " +
          'ON CONFLICT(digest) DO UPDATE SET actor=excluded.actor,kind=excluded.kind,expires=excluded.expires,proof=excluded.proof,attempts=0 WHERE staff_grant.expires<=? OR staff_grant.attempts>=5',
      )
      .bind(
        await digestFor(index),
        now + 60 * minute,
        crypto.randomUUID(),
        index,
        ownerKey,
        platformKey,
        sole,
        now,
      )
      .run()
    return { accepted: true }
  }
  async function list(lead: Account) {
    check(lead.active && lead.job >= 7, 'Нет доступа к восстановлению')
    const rows = await db
      .prepare(
        "SELECT actor,proof,expires,kind FROM staff_grant WHERE kind IN ('resetRequest','resetCode') AND expires>? AND attempts<5 AND " +
          onlyHere +
          ' ORDER BY expires',
      )
      .bind(Date.now(), sole)
      .all<Pending>()
    return {
      requests: rows.results.flatMap((row) => {
        const p = byActor(row.actor)
        if (!p || !canReset(lead, p)) return []
        return [
          {
            id: p.id,
            request: row.proof.split(':')[0],
            name: p.name,
            job: p.job,
            base: p.base,
            issued: row.kind === 'resetCode',
            expires: row.expires,
          },
        ]
      }),
      fresh: await auth.isFresh(),
    }
  }
  async function review(
    actor: Actor,
    lead: Account,
    input: { target: string; request: string; verified: boolean; reject?: boolean },
  ) {
    const p = data.db.users.find((u) => u.id === input.target)
    check(
      p &&
        canReset(lead, p) &&
        typeof input.request === 'string' &&
        /^[a-f0-9-]{36}$/.test(input.request),
      'Заявка недоступна',
    )
    const key = Object.keys(data.links).find((k) => data.links[k] === p.id)
    check(key, stale)
    const now = Date.now()
    if (input.reject === true) {
      const dropped = await db
        .prepare(
          "DELETE FROM staff_grant WHERE actor=? AND kind IN ('resetRequest','resetCode') AND substr(proof,1,36)=? AND " +
            activeRevision,
        )
        .bind(key, input.request, wid, revision)
        .run()
      check(dropped.meta.changes === 1, stale)
      return { rejected: true }
    }
    check(input.verified === true, 'Сначала лично подтвердите сотрудника')
    check((await auth.requireFresh()) === actor.key, 'Подтвердите вход')
    await auth.limit('reset-issue:' + actor.key, 25)
    const code = newCode(),
      ref = input.request + ':' + lead.id,
      proof = ref + ':' + (await auth.sign(challenge(key, ref, code)))
    const expires = now + 10 * minute
    const issued = await db
      .prepare(
        "UPDATE staff_grant SET kind='resetCode', proof=?, expires=?, attempts=0 WHERE actor=? AND kind='resetRequest' AND proof=? AND expires>? AND " +
          activeRevision +
          ' AND ' +
          onlyHere,
      )
      .bind(proof, expires, key, input.request, now, wid, revision, sole)
      .run()
    check(issued.meta.changes === 1, stale)
    return { code, expires }
  }
  async function finish(phone: unknown, code: unknown, password: unknown) {
    await auth.byAddress('reset-code', 30)
    const index = await auth.phoneId(phone),
      digest = await digestFor(index)
    await auth.limit('reset-code:' + index, 15)
    check(typeof code === 'string' && /^\d{8}$/.test(code), bad)
    validPassword(password)
    const row = await db
      .prepare(
        "SELECT g.proof,l.actor,l.verifier,l.phone FROM staff_grant g JOIN staff_login l ON l.actor=g.actor WHERE l.phone=? AND g.digest=? AND g.kind='resetCode' AND g.expires>? AND g.attempts<5",
      )
      .bind(index, digest, Date.now())
      .first<Login & { proof: string }>()
    const [request, leadID, mac] = (row?.proof || '').split(':')
    const matched = await auth.verify(
      challenge(row?.actor || '', request + ':' + leadID, code),
      mac || btoa('\0'.repeat(32)),
    )
    if (!row || !matched) {
      await db
        .prepare(
          "UPDATE staff_grant SET attempts=attempts+1 WHERE digest=? AND kind='resetCode' AND proof=? AND attempts<5",
        )
        .bind(digest, row?.proof || '')
        .run()
      throw new Error(bad)
    }
    const p = byActor(row.actor),
      lead = data.db.users.find((u) => u.id === leadID)
    check(p && lead && canReset(lead, p), bad)
    return replace(
      row,
      password,
      "companies=? AND EXISTS(SELECT 1 FROM staff_grant WHERE actor=? AND digest=? AND proof=? AND kind='resetCode' AND expires>? AND attempts<5)",
      [sole, row.actor, digest, row.proof, Date.now()],
    )
  }
  async function restoreBackup(phone: unknown, raw: unknown, password: unknown) {
    await auth.byAddress('reserve', 25)
    const index = await auth.phoneId(phone)
    await auth.limit('reserve:' + index, 8)
    const code = typeof raw === 'string' ? raw.replace(/[ -]/g, '').toUpperCase() : ''
    check(/^[A-F0-9]{24}$/.test(code), bad)
    const rec = await db
      .prepare('SELECT * FROM staff_login WHERE phone=?')
      .bind(index)
      .first<Login & { backup: string | null }>()
    const value = await backupHash(auth, rec?.actor || '', code)
    check(rec?.backup === value && byActor(rec.actor), bad)
    return replace(rec, password, 'backup=?', [value], true)
  }
  return { ownerBegin, ownerFinish, requestReset, finish, list, review, changePassword, restoreBackup }
}
