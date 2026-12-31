import { eraseProfile } from '../../../lib/boom/account'
import { check } from '../../../lib/boom/model'
import { findProfile, isPlatform } from '../../../lib/boom/team'
import { unpack, pack } from '../../../lib/boom/workspaces'

// One specific pilot cleanup. No general account selectors. Reject any concurrent
// data, role, identity or workspace changes. Run all changes in one D1 batch.
export async function removePilotTests(db: D1Database, expected: string) {
  const [ws, roster] = await db.batch<Record<string, unknown>>([
    db.prepare('SELECT id,revision,payload FROM workspace ORDER BY id'),
    db.prepare('SELECT actor,companies FROM staff_login ORDER BY actor'),
  ])
  const hash = Array.from(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(roster.results))),
    ),
  )
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
  const stale = 'Roster changed'
  check(
    ws.results.length === 1 &&
      ws.results[0].id === 1 &&
      ws.results[0].revision === 26 &&
      roster.results.length === 3 &&
      expected === hash,
    stale,
  )
  const data = unpack(ws.results[0] as { id: number; revision: number; payload: string })
  const d = data.db
  check(
    d.users.length === 3 &&
      !data.transfer &&
      !d.shifts.length &&
      !d.requests.length &&
      !d.messages.length &&
      !Object.keys(d.drafts).length,
    stale,
  )
  const targets: string[] = []
  const roles = new Set<number>()
  let keep = ''
  for (const raw of roster.results) {
    check(raw.companies === '[1]' && typeof raw.actor === 'string', stale)
    const a = { key: raw.actor, owner: false },
      p = findProfile(data, a)
    check(p, stale)
    if (isPlatform(data, a)) {
      check(p.job === 11 && !keep, stale)
      keep = a.key
      continue
    }
    check(a.key.startsWith('phone_') && (p.job === 0 || p.job === 7), stale)
    roles.add(p.job)
    targets.push(a.key)
  }
  check(roles.size === 2 && targets.length === 2 && !!keep, stale)
  for (const k of targets) eraseProfile(data, { key: k, owner: false }, data.links[k])
  check(
    Object.keys(data.links).length === 1 && data.links[keep] === d.users[0].id && d.users[0].job === 11,
    stale,
  )
  d.revision = 27
  const statements = [
    db
      .prepare(
        "UPDATE workspace SET payload=?, revision=27 WHERE id=1 AND revision=26 AND (SELECT COUNT(*) FROM staff_login)=3 AND EXISTS (SELECT 1 FROM staff_login WHERE actor=? AND companies='[1]')",
      )
      .bind(pack(data), keep),
    ...targets.map((k) =>
      db.prepare("DELETE FROM staff_login WHERE actor=? AND companies='[1]'").bind(k),
    ),
  ]
  const guarded = statements.flatMap((q) => [
    q,
    db.prepare('INSERT INTO staff_login(actor,phone,verifier) SELECT NULL,NULL,NULL WHERE changes()<>1'),
  ])
  await db.batch([
    ...guarded,
    db.prepare('DELETE FROM staff_grant WHERE actor IN (?,?)').bind(...targets),
    db.prepare('DELETE FROM staff_passkey WHERE actor IN (?,?)').bind(...targets),
  ])
}
