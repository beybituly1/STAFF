import type { credentials } from './access'
import type { Data, Actor } from './team'
import { isPlatform } from './team'
import { check } from './model'
import { pack, retry } from './workspaces'
import { newCode } from './recovery'

type Access = ReturnType<typeof credentials>
const signed = (actor: string, code: string) => 'private-login:' + actor + ':' + code
// The code never authenticates the user. It unlocks one attempt to use the
// original ChatGPT identity on the same browser for five minutes.
export async function openPrivate(auth: Access, data: Data, raw: unknown) {
  await auth.byAddress('private-door', 6)
  const code = typeof raw === 'string' ? raw.trim() : ''
  const id = data.transfer?.platformId ?? data.db.users.find((p) => p.job === 11)?.id
  const actor = Object.keys(data.links).find((k) => data.links[k] === id && k.startsWith('id_'))
  const error = 'Код не подошёл. Проверьте его и попробуйте снова.'
  check(actor && data.privateAccess && /^\d{8}$/.test(code), error)
  check(await auth.verify(signed(actor, code), data.privateAccess), error)
  await auth.openDoor(actor, data.privateAccess)
  return { ok: true }
}
export async function createPrivate(
  db: D1Database,
  auth: Access,
  data: Data,
  actor: Actor,
  password: unknown,
) {
  check(isPlatform(data, actor), 'Доступ закрыт')
  const verifier = await auth.confirmPassword(actor.key, password)
  const code = newCode()
  data.privateAccess = await auth.sign(signed(actor.key, code))
  const before = data.db.revision++
  const saved = await db
    .prepare(
      'UPDATE workspace SET revision=?,payload=? WHERE id=1 AND revision=? AND EXISTS (SELECT 1 FROM staff_login WHERE actor=? AND verifier=?)',
    )
    .bind(data.db.revision, pack(data), before, actor.key, verifier)
    .run()
  check(saved.meta.changes === 1, retry)
  return { code }
}
