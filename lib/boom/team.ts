import { type DB, type Account, findBranch, baseBranches, member, check, uid, notify } from './model'
import { displayName } from './account'
import { applyCommand, type Command } from './actions'
import { project, isValidInvite } from './projection'

export type Actor = { key: string; owner: boolean }
// Server-only. The original STAFF owner keeps the same profile when the pilot changes hands.
export type Data = {
  db: DB
  links: Record<string, string>
  privateAccess?: string
  transfer?: { at: number; platformId: string; formerMember?: string }
}
const cal = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Almaty',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
export const dateNow = () => cal.format(new Date())
export const emptyTeam = (): Data => ({
  links: {},
  db: {
    today: dateNow(),
    revision: 0,
    branches: structuredClone(baseBranches),
    users: [],
    shifts: [],
    requests: [],
    drafts: {},
    votes: {},
    stages: {},
    wishes: {},
    notes: [],
    messages: [],
    invites: [],
    available: {},
    logs: [],
    reviews: [],
  },
})
export const findProfile = (data: Data, actor: Actor) =>
  data.db.users.find((p) => p.active && p.id === data.links[actor.key])
export function isPlatform(data: Data, actor: Actor) {
  const p = findProfile(data, actor)
  return (
    !data.db.company &&
    !!p &&
    actor.key.startsWith('id_') &&
    (data.transfer ? data.transfer.platformId === p.id : p.job === 11)
  )
}
export function enroll(
  data: Data,
  actor: Actor,
  input: { name: string; code?: string; consent?: boolean },
) {
  const d = data.db
  check(!data.links[actor.key], 'Аккаунт уже связан с командой')
  check(input.consent === true, 'Подтвердите согласие на хранение данных')
  const name = displayName(input.name)
  let p: Account
  if (actor.owner && data.transfer) {
    check(
      !data.db.company && !data.transfer.platformId && actor.key.startsWith('id_'),
      'Этот аккаунт уже связан с STAFF',
    )
    p = member(uid(), name, 0, 3)
    data.transfer.platformId = p.id
  } else if (actor.owner) {
    check(!d.users.some((u) => u.job === 11), 'Владелец уже зарегистрирован')
    p = member(uid(), name, 11, d.company ? d.branches[0].id : 3)
    p.sites = d.branches.map((a) => a.id)
  } else {
    check(typeof input.code === 'string' && input.code.length <= 64, 'Вставьте приглашение')
    const key = input.code.replace(/[\s-]/g, '').toUpperCase()
    const invite = d.invites.find((i) => i.code === key && isValidInvite(d, i))
    check(
      invite && findBranch(d, invite.b)?.enabled && invite.job < 11,
      'Приглашение неверно, истекло или уже использовано',
    )
    p = member(uid(), name, invite.job, invite.b)
    invite.used = true
    if (invite.issuer) notify(d, [invite.issuer], name + ' · присоединился к команде', undefined, p.id)
  }
  data.links[actor.key] = p.id
  d.users.push(p)
  return p
}
export function change(data: Data, actor: Actor, cmd: Command) {
  const d = data.db,
    p = findProfile(data, actor)
  check(p, 'Доступ закрыт')
  if (cmd.kind === 'invite') {
    d.invites = d.invites.filter((i) => i.used || isValidInvite(d, i))
    check(
      d.invites.filter((i) => !i.used && i.issuer === p.id).length < 100,
      'Отзовите неиспользованные приглашения',
    )
  }
  const result = applyCommand(d, p, cmd)
  if (cmd.kind === 'sites') d.invites = d.invites.filter((i) => i.used || isValidInvite(d, i))
  return result
}
export function session(data: Data, actor: Actor, result = '') {
  const p = findProfile(data, actor)
  if (!p) return { join: true, owner: actor.owner }
  return {
    id: p.id,
    db: project(data.db, p, data.transfer?.formerMember),
    platform: isPlatform(data, actor),
    result,
  }
}
