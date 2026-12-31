import { check, member, uid, notify, live, type Account } from './model'
import { displayName } from './account'
import { normalizedPhone, type credentials } from './access'
import { findProfile, isPlatform, session, type Data, type Actor } from './team'
import { backupValue, backupHash, pack, retry } from './workspaces'
import { newCode } from './recovery'
import { dayMs } from './company'

type Access = ReturnType<typeof credentials>
type Grant = { actor: string; proof: string; expires: number }
type Login = { actor: string; verifier: string; companies: string; backup: string | null }
type Candidate = {
  key: string
  name: string
  verifier: string
  reserve: string
  answer: string
  existing?: { companies: string; previous: string | null; memberId?: string }
}
type Pending = { id: string; phone: string; tail: string; invitation?: string; candidate?: Candidate }
type Input = {
  account?: unknown
  phone?: unknown
  password?: unknown
  name?: unknown
  code?: unknown
  consent?: unknown
  requestId?: unknown
  answer?: unknown
  confirmed?: unknown
}
const stale = 'Приглашение уже использовано, отменено или истекло.'
const changed = 'Данные получателя изменились. Отмените передачу и создайте новое приглашение.'
const getGrant = (db: D1Database) =>
  db
    .prepare(
      "SELECT actor,proof,expires FROM staff_grant WHERE digest='coffee-owner' AND kind='handoff' AND expires>?",
    )
    .bind(Date.now())
    .first<Grant>()
function verifySender(data: Data, actor: Actor) {
  const me = findProfile(data, actor)
  check(!data.transfer && me?.job === 11 && isPlatform(data, actor), 'Передача прав недоступна')
  return me
}
function available(data: Data, p: Account) {
  const d = data.db
  const assigned = (s: { uid: string; day: string }) => s.uid === p.id && s.day >= d.today!
  check(
    !d.shifts.some(assigned) &&
      !Object.values(d.drafts).some((rows) => rows.some(assigned)) &&
      !d.requests.some((r) => live(r) && (r.by === p.id || r.applicants.includes(p.id))),
    'У получателя есть предстоящие смены или открытые заявки. Сначала завершите их или используйте отдельный аккаунт.',
  )
}
function info(g: Grant) {
  const p: Pending = JSON.parse(g.proof)
  return { requestId: p.id, expires: g.expires, tail: p.tail, recipient: p.candidate?.name }
}
// Neither a recipient nor a pending login has new access until the initiator confirms.
// Only a password verifier, phone index, and hashed codes go into the temporary grant.
export async function claimCoffee(
  db: D1Database,
  auth: Access,
  data: Data,
  actor: Actor | undefined,
  input: Input,
) {
  await auth.byAddress('coffee-claim', 15)
  check(input.consent === true, 'Подтвердите принятие прав владельца Coffee Boom')
  const code = typeof input.code === 'string' ? input.code.toUpperCase().replace(/[\s-]/g, '') : ''
  check(/^BOOM[A-F\d]{24}$/.test(code), stale)
  const grant = await getGrant(db)
  check(grant, stale)
  const p: Pending = JSON.parse(grant.proof)
  check(
    !p.candidate && p.invitation && (await auth.verify('invite:' + p.id + ':' + code, p.invitation)),
    stale,
  )
  verifySender(data, { key: grant.actor, owner: false })
  const record = await db
    .prepare('SELECT actor,verifier,companies,backup FROM staff_login WHERE phone=?')
    .bind(p.phone)
    .first<Login>()
  const key = actor?.key || 'phone_' + uid()
  let name = displayName(input.name)
  check(key !== grant.actor, 'Укажите отдельный аккаунт получателя')
  let verifier: string, existing: Candidate['existing']
  if (actor) {
    check(record?.actor === actor.key, 'Войдите с номером, для которого создано приглашение.')
    verifier = await auth.confirmPassword(key, input.password)
    check(verifier === record.verifier, changed)
    const ids: number[] = JSON.parse(record.companies)
    const member = findProfile(data, actor)
    check(ids.includes(1) === !!member, changed)
    check(member || ids.length < 20, 'Для одного аккаунта доступно до 20 компаний')
    if (member) {
      available(data, member)
      name = member.name
    }
    existing = { companies: record.companies, previous: record.backup, memberId: member?.id }
  } else {
    check((await auth.phoneId(input.phone)) === p.phone, 'Приглашение выдано на другой номер.')
    check(
      !record,
      'Номер уже зарегистрирован. Войдите в STAFF и откройте «Мои компании» → «Ввести код приглашения».',
    )
    verifier = (await auth.makeVerifier(p.phone, input.password)).verifier
  }
  const receipt = newCode(),
    backup = backupValue()
  p.candidate = {
    key,
    name,
    verifier,
    existing,
    reserve: await backupHash(auth, key, backup),
    answer: await auth.sign('answer:' + p.id + ':' + receipt),
  }
  delete p.invitation
  const saved = await db
    .prepare(
      "UPDATE staff_grant SET proof=? WHERE digest='coffee-owner' AND kind='handoff' AND actor=? AND proof=? AND expires>?",
    )
    .bind(JSON.stringify(p), grant.actor, grant.proof, Date.now())
    .run()
  check(saved.meta.changes === 1, stale)
  return { receipt, backup, expires: grant.expires }
}

export function finishCoffee(data: Data, actor: Actor, c: Pick<Candidate, 'key' | 'name' | 'existing'>) {
  const old = verifySender(data, actor),
    d = data.db
  const mega = d.branches.find((b) => b.id === 3 && b.enabled)
  check(mega, 'Филиал MEGA Alma-Ata недоступен')
  const previous = findProfile(data, { key: c.key, owner: false })
  check(
    c.key !== actor.key && previous?.id === c.existing?.memberId && (!data.links[c.key] || previous),
    changed,
  )
  if (previous) available(data, previous)
  const next = previous ?? member(uid(), c.name, 11, mega.id)
  if (!previous) {
    d.users.push(next)
    data.links[c.key] = next.id
  }
  next.job = 11
  next.base = mega.id
  next.sites = d.branches.filter((s) => s.enabled).map((s) => s.id)
  old.job = 0
  old.base = mega.id
  old.sites = [mega.id]
  data.transfer = { at: Date.now(), platformId: old.id, formerMember: previous?.id }
  d.invites = d.invites.filter(
    (i) => i.used || (i.issuer !== old.id && i.issuer !== next.id && i.job !== 10),
  )
  notify(d, [old.id], 'Права на Coffee Boom переданы. Теперь ты официант в MEGA Alma-Ata.')
  notify(d, [next.id], 'Вам передано управление Coffee Boom.')
  d.logs.unshift('Передано управление Coffee Boom · ' + d.today)
  ;(d.logAuthors ??= []).unshift(null)
  d.revision++
  return session(data, actor)
}

export async function manageCoffee(
  db: D1Database,
  auth: Access,
  data: Data,
  actor: Actor,
  op: string,
  input: Input,
) {
  const me = verifySender(data, actor)
  check(input.account === me.id, 'Подтвердите свой профиль')
  const grant = await getGrant(db)
  if (op === 'coffeeStatus') return { pending: grant && grant.actor === actor.key ? info(grant) : null }
  if (op === 'coffeeStart') {
    check(!grant, 'Сначала отмените действующее приглашение.')
    const phone = normalizedPhone(input.phone)
    const index = await auth.phoneId(phone)
    const verifier = await auth.confirmPassword(actor.key, input.password)
    const sender = await db
      .prepare('SELECT phone FROM staff_login WHERE actor=?')
      .bind(actor.key)
      .first<string>('phone')
    check(sender !== index, 'Укажите номер другого человека.')
    await auth.limit('coffee-start:' + actor.key, 10)
    const invitation = 'BOOM-' + backupValue(),
      id = uid()
    const p: Pending = {
      id,
      phone: index,
      tail: phone.slice(-4),
      invitation: await auth.sign('invite:' + id + ':' + invitation.replace('-', '')),
    }
    const expires = Date.now() + dayMs
    const proof = JSON.stringify(p)
    const created = await db
      .prepare(
        "INSERT INTO staff_grant(digest,kind,actor,proof,expires) SELECT 'coffee-owner','handoff',?,?,? WHERE EXISTS(SELECT 1 FROM workspace WHERE id=1 AND revision=?) AND EXISTS(SELECT 1 FROM staff_login WHERE actor=? AND verifier=?) ON CONFLICT(digest) DO UPDATE SET actor=excluded.actor,proof=excluded.proof,expires=excluded.expires WHERE staff_grant.expires<=?",
      )
      .bind(actor.key, proof, expires, data.db.revision, actor.key, verifier, Date.now())
      .run()
    check(created.meta.changes === 1, retry)
    return { pending: info({ actor: actor.key, proof, expires }), invitation }
  }
  check(grant && grant.actor === actor.key, stale)
  const p: Pending = JSON.parse(grant.proof)
  check(p.id === input.requestId, stale)
  const consume = db.prepare(
    "DELETE FROM staff_grant WHERE actor=? AND kind='handoff' AND digest='coffee-owner' AND proof=? AND expires>?",
  )
  if (op === 'coffeeCancel') {
    const removed = await consume.bind(actor.key, grant.proof, Date.now()).run()
    check(removed.meta.changes === 1, retry)
    return { pending: null }
  }
  const c = p.candidate
  check(
    op === 'coffeeConfirm' && c && input.confirmed === true,
    'Подтвердите передачу управления Coffee Boom.',
  )
  const verifier = await auth.confirmPassword(actor.key, input.password)
  await auth.limit('coffee-answer:' + p.id, 6)
  check(
    typeof input.answer === 'string' &&
      /^\d{8}$/.test(input.answer) &&
      (await auth.verify('answer:' + p.id + ':' + input.answer, c.answer)),
    'Проверьте ответный код получателя.',
  )
  const before = data.db.revision
  const result = finishCoffee(data, actor, c)
  let register: D1PreparedStatement
  if (c.existing) {
    const ids: number[] = JSON.parse(c.existing.companies)
    if (!ids.includes(1)) ids.push(1)
    register = db
      .prepare(
        'UPDATE staff_login SET companies=?,backup=? WHERE actor=? AND phone=? AND verifier=? AND companies=? AND backup IS ?',
      )
      .bind(
        JSON.stringify(ids),
        c.reserve,
        c.key,
        p.phone,
        c.verifier,
        c.existing.companies,
        c.existing.previous,
      )
  } else {
    register = db
      .prepare(
        "INSERT OR IGNORE INTO staff_login(actor,phone,verifier,companies,backup) VALUES(?,?,?,'[1]',?)",
      )
      .bind(c.key, p.phone, c.verifier, c.reserve)
  }
  // A failed compare-and-set rolls back the entire D1 batch, including the one-use grant.
  const writes = [
    consume.bind(actor.key, grant.proof, Date.now()),
    register,
    db
      .prepare(
        'UPDATE workspace SET revision=?,payload=? WHERE id=1 AND revision=? AND EXISTS(SELECT 1 FROM staff_login WHERE actor=? AND verifier=?)',
      )
      .bind(data.db.revision, pack(data), before, actor.key, verifier),
  ]
  const guarded = writes.flatMap((q) => [
    q,
    db.prepare('INSERT INTO staff_login(actor,phone,verifier) SELECT NULL,NULL,NULL WHERE changes()<>1'),
  ])
  try {
    await db.batch([
      ...guarded,
      db
        .prepare(
          "DELETE FROM staff_grant WHERE actor=? OR (actor=? AND kind IN ('resetCode','resetRequest','ownerReset'))",
        )
        .bind(c.key, actor.key),
      db.prepare('DELETE FROM staff_passkey WHERE actor=?').bind(c.key),
    ])
  } catch (e) {
    if (e instanceof Error && /NOT NULL constraint failed: staff_login/.test(e.message))
      throw new Error('Передача не состоялась. Обновите экран и проверьте данные получателя.')
    throw e
  }
  return result
}
