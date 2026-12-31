import { check, syncBranches, branchById } from './model'
import { emptyTeam, findProfile, dateNow, enroll, type Actor, type Data } from './team'
import {
  appendBranch,
  companyInfo,
  inviteWorkspace,
  pilot,
  type CompanyInput,
  type Summary,
} from './company'
import { eraseProfile } from './account'
import type { credentials } from './access'

type Access = ReturnType<typeof credentials>
type Row = { id: number; revision: number; payload: string }
export const retry = 'Данные изменились. Обновите экран и повторите.'
export function pack(data: Data) {
  const value = JSON.stringify(data)
  check(
    new TextEncoder().encode(value).byteLength <= 1700000,
    'В компании закончилось место. Сообщите владельцу.',
  )
  return value
}
export function unpack(row: Row) {
  const data: Data = JSON.parse(row.payload)
  check((data.db.company?.id ?? 1) === row.id, 'Не удалось открыть компанию')
  if (row.id === 1) syncBranches(data.db)
  data.db.today = dateNow()
  return data
}
export const readRow = (db: D1Database, id: number) =>
  db.prepare('SELECT id,revision,payload FROM workspace WHERE id=?').bind(id).first<Row>()
export const workspaceIds = async (db: D1Database, key: string): Promise<number[]> => {
  const raw = await db
    .prepare('SELECT companies FROM staff_login WHERE actor=?')
    .bind(key)
    .first<string>('companies')
  return raw ? JSON.parse(raw) : []
}
export async function summaries(db: D1Database, who: Actor, ids: number[]) {
  const result: Summary[] = []
  const rows = await db.batch<Row>(
    ids.map((id) => db.prepare('SELECT id,revision,payload FROM workspace WHERE id=?').bind(id)),
  )
  for (const group of rows) {
    const row = group.results[0]
    if (!row) continue
    const data = unpack(row)
    const p = findProfile(data, who)
    if (!p) continue
    const info = data.db.company || pilot
    result.push({
      id: row.id,
      ...(row.id === 1 && data.transfer && p.job === 11 ? { holdsPilot: true } : {}),
      name: info.name,
      city: info.city,
      until: data.db.company?.until,
      job: p.job,
      base: branchById(data.db, p.base).name,
      count: data.db.branches.filter((b) => b.enabled).length,
    })
  }
  return result
}
export const backupValue = () => crypto.randomUUID().replaceAll('-', '').slice(0, 24).toUpperCase()
export const backupHash = (auth: Access, actor: string, code: string) =>
  auth.sign('staff-reserve:' + actor + ':' + code)
type Signup = {
  name: string
  phone: unknown
  password: unknown
  consent: boolean
  code?: string
  details: CompanyInput
}
// Membership changes and the profile they describe are committed in one D1 batch.
// A stale write or duplicate phone must not consume the invitation.
export async function addTeam(
  db: D1Database,
  auth: Access,
  actor: Actor,
  input: Signup,
  create: boolean,
  register: boolean,
  ids: number[],
) {
  await auth.byAddress(register ? 'register' : 'attach', 35)
  check(input.consent === true, 'Подтвердите согласие на хранение данных')
  check(ids.length < 20, 'Для одного аккаунта доступно до 20 компаний')
  if (!register) {
    check(ids.length > 0, 'Сначала войдите в аккаунт')
    await auth.confirmPassword(actor.key, input.password)
  }
  const id = create ? crypto.getRandomValues(new Uint32Array(1))[0] : inviteWorkspace(input.code)
  check(!ids.includes(id), 'Эта компания уже есть в вашем списке')
  let data: Data
  const row = create ? null : await readRow(db, id)
  if (create) {
    data = emptyTeam()
    data.db.branches = []
    data.db.company = companyInfo(input.details, id)
    appendBranch(data.db, input.details)
  } else {
    check(row, 'Приглашение неверно, истекло или уже использовано')
    data = unpack(row)
    check(
      !data.db.company || data.db.company.until > Date.now(),
      'Доступ компании нужно продлить. Обратитесь к владельцу.',
    )
  }
  const person = enroll(data, { key: actor.key, owner: create }, input)
  const backup = create || !register ? backupValue() : undefined
  const digest = backup ? await backupHash(auth, actor.key, backup) : null
  const commands: D1PreparedStatement[] = []
  const next = JSON.stringify([...ids, id])
  const before = JSON.stringify(ids)
  // Uniqueness and membership CAS run first. Any SQL constraint failure rolls the batch back.
  if (register) {
    const { index, verifier } = await auth.makeLogin(input.phone, input.password)
    commands.push(
      db
        .prepare('INSERT INTO staff_login(actor,phone,verifier,companies,backup) VALUES(?,?,?,?,?)')
        .bind(actor.key, index, verifier, next, digest),
    )
  } else {
    commands.push(
      db
        .prepare('UPDATE staff_login SET companies=?,backup=? WHERE actor=? AND companies=?')
        .bind(next, digest, actor.key, before),
    )
  }
  const revision = ++data.db.revision
  const payload = pack(data)
  const hasLogin = 'EXISTS(SELECT 1 FROM staff_login WHERE actor=? AND companies=? AND backup IS ?)'
  commands.push(
    row
      ? db
          .prepare('UPDATE workspace SET revision=?,payload=? WHERE id=? AND revision=? AND ' + hasLogin)
          .bind(revision, payload, id, row.revision, actor.key, next, digest)
      : db
          .prepare('INSERT INTO workspace(id,revision,payload) SELECT ?,?,? WHERE ' + hasLogin)
          .bind(id, revision, payload, actor.key, next, digest),
  )
  // Roll back the entire batch if the profile link wasn't established (revision or membership race).
  commands.push(
    db
      .prepare(
        "INSERT INTO staff_login(actor,phone,verifier) SELECT NULL,NULL,NULL WHERE NOT EXISTS(SELECT 1 FROM workspace w,json_each(w.payload,'$.links') j WHERE w.id=? AND j.key=? AND j.value=?)",
      )
      .bind(id, actor.key, person.id),
  )
  if (!register)
    commands.push(
      db
        .prepare("DELETE FROM staff_grant WHERE actor=? AND kind IN ('resetRequest','resetCode')")
        .bind(actor.key),
    )
  await db.batch(commands)
  return { data, backup }
}
export async function removeAll(db: D1Database, who: Actor, ids: number[]) {
  const writes: D1PreparedStatement[] = []
  for (const id of ids) {
    const row = await readRow(db, id)
    check(row, retry)
    const data = unpack(row),
      me = findProfile(data, who)
    check(me, retry)
    check(
      !(id === 1 && data.transfer && me.job === 11),
      'Сначала нужно передать управление Coffee Boom. Свяжитесь с владельцем STAFF.',
    )
    if (id !== 1 && me.job === 11) {
      check(
        data.db.users.length === 1,
        'Удаление недоступно, пока в вашей компании есть другие сотрудники.',
      )
      writes.push(db.prepare('DELETE FROM workspace WHERE id=? AND revision=?').bind(id, row.revision))
    } else {
      eraseProfile(data, who, me.id)
      data.db.revision = row.revision + 1
      writes.push(
        db
          .prepare('UPDATE workspace SET revision=?,payload=? WHERE id=? AND revision=?')
          .bind(data.db.revision, pack(data), id, row.revision),
      )
    }
  }
  writes.push(
    db
      .prepare('DELETE FROM staff_login WHERE actor=? AND companies=?')
      .bind(who.key, JSON.stringify(ids)),
  )
  const guarded = writes.flatMap((s) => [
    s,
    db.prepare('INSERT INTO staff_login(actor,phone,verifier) SELECT NULL,NULL,NULL WHERE changes()<>1'),
  ])
  await db.batch([
    ...guarded,
    ...['staff_passkey', 'staff_grant'].map((name) =>
      db.prepare('DELETE FROM ' + name + ' WHERE actor=?').bind(who.key),
    ),
  ])
}
