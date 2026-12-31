import type { credentials } from './access'
import { check } from './model'
import { verifyMove } from './relocation'
import { backupHash, backupValue, readRow, unpack } from './workspaces'
import { findProfile, session } from './team'
const invalid =
  'Ссылка устарела или уже использована. Откройте перенос в прежнем профиле. Если уже перешли, войдите по номеру.'
export async function arrive(
  db: D1Database,
  auth: ReturnType<typeof credentials>,
  secret: string | undefined,
  input: { ticket?: unknown; phone?: unknown; password?: unknown; consent?: unknown },
) {
  await auth.byAddress('move', 20)
  check(input.consent === true, 'Подтвердите перенос своего профиля')
  const key = await verifyMove(secret, input.ticket)
  check(key, invalid)
  const reserved = await db
    .prepare('SELECT companies FROM staff_arrival WHERE actor=? AND expires>?')
    .bind(key, Date.now())
    .first<string>('companies')
  check(reserved, invalid)
  const ids: number[] = JSON.parse(reserved),
    actor = { key, owner: false }
  const row = await readRow(db, ids[0])
  check(row, invalid)
  const data = unpack(row)
  check(findProfile(data, actor), invalid)
  const { index, verifier } = await auth.makeLogin(input.phone, input.password)
  const backup = backupValue(),
    hash = await backupHash(auth, key, backup)
  const added = db
    .prepare(
      'INSERT INTO staff_login(actor,phone,verifier,companies,backup) SELECT actor,?,?,companies,? FROM staff_arrival WHERE actor=? AND companies=? AND expires>?',
    )
    .bind(index, verifier, hash, key, reserved, Date.now())
  let result
  try {
    result = await db.batch([
      added,
      db.prepare('DELETE FROM staff_arrival WHERE actor=? AND changes()=1').bind(key),
    ])
  } catch (ex) {
    if (ex instanceof Error && /UNIQUE constraint failed: staff_login.phone/.test(ex.message))
      throw new Error('Этот номер уже используется. Проверьте номер или войдите в STAFF.')
    throw ex
  }
  check(result[0].meta.changes === 1 && result[1].meta.changes === 1, invalid)
  return { ...session(data, actor), backupCode: backup, ...(await auth.start(key)) }
}
