import { logForBranch, permissions, group, type DB, type Account } from './model'
import { sees } from './actions'
export const isValidInvite = (d: DB, x: DB['invites'][number]) =>
  !x.used &&
  (!x.expires || x.expires > Date.now()) &&
  (!x.issuer ||
    d.users.some(
      (p) =>
        p.id === x.issuer && p.active && p.sites.includes(x.b) && permissions(p.job).includes(x.job),
    ))

// Only return the parts of the roster, conversations and management data visible to this session.
export function project(d: DB, p: Account, formerMember?: string): DB {
  const id = p.id,
    owner = p.job === 11,
    memberOf = (site: number, dept: number) => p.sites.includes(site) && (p.job === 10 || p.job === dept)
  const requests = d.requests.filter((r) => sees(d, p, r))
  const shifts = new Set(requests.flatMap((r) => [r.shift, r.returnShift]))
  const votes: DB['votes'] = {},
    drafts: DB['drafts'] = {},
    stages: DB['stages'] = {}
  for (const r of requests) {
    const s = d.shifts.find((x) => x.id === r.shift)!
    for (const a of r.applicants) {
      if (r.by !== id && a !== id && !memberOf(s.b, group(s.job))) continue
      const k = 'swap:' + r.id + ':' + a
      if (d.votes[k]) {
        votes[k] = d.votes[k]
        shifts.add(d.votes[k])
      }
    }
  }
  const ownDays = new Set(
    d.shifts.filter((s) => s.uid === id && s.day < d.today!).map((s) => s.day + '#' + s.b),
  )
  const visibleShifts = d.shifts.filter(
    (s) =>
      s.uid === id || memberOf(s.b, group(s.job)) || shifts.has(s.id) || ownDays.has(s.day + '#' + s.b),
  )
  for (const [k, rows] of Object.entries(d.drafts)) {
    const [b, j] = k.split('/'),
      lead = memberOf(+b, +j)
    const mine = lead ? rows : rows.filter((x) => x.uid === id)
    if (!lead && (d.stages[k] !== 'review' || !mine.length)) continue
    drafts[k] = mine
    stages[k] = d.stages[k]
    for (const row of mine) if (d.votes[k + row.uid]) votes[k + row.uid] = d.votes[k + row.uid]
  }
  const visibleUsers = d.users.filter(
    (x) => x.active && (x.job !== 11 || owner || x.id === formerMember),
  )
  const team = new Set(
    visibleUsers
      .filter((x) => x.id === id || (x.job < 7 && memberOf(x.base, group(x.job))))
      .map((x) => x.id),
  )
  const filterPrefs = <T>(obj: Record<string, T>) =>
    Object.fromEntries(Object.entries(obj).filter(([k]) => team.has(k.split(':')[0])))
  const inviteRows = d.invites.filter((x) => p.sites.includes(x.b) && permissions(p.job).includes(x.job))
  return {
    ...d,
    logAuthors: undefined,
    users: visibleUsers.map((x) =>
      x.id === id
        ? x
        : x.job === 11
          ? { ...x, phone: '', sites: [], fav: [], bio: '', langs: '', skills: '' }
          : { ...x, phone: team.has(x.id) || owner || x.base === p.base ? x.phone : '', fav: [] },
    ),
    shifts: visibleShifts,
    requests: requests.map((r) => {
      const s = d.shifts.find((a) => a.id === r.shift)!
      if (r.by === id || memberOf(s.b, group(s.job))) return r
      return {
        ...r,
        applicants: r.applicants.filter((i) => i === id),
        chosen: r.chosen === id ? id : '',
        allowed: [p.base],
        returnShift: r.chosen === id ? r.returnShift : undefined,
      }
    }),
    notes: d.notes.filter((n) => n.to === id),
    messages: d.messages.filter(
      (m) => !owner && (m.to === id || m.from === id || m.to === 'b' + p.base),
    ),
    invites: inviteRows.map((i) => (isValidInvite(d, i) ? i : { ...i, code: '', used: true })),
    wishes: filterPrefs(d.wishes),
    available: filterPrefs(d.available),
    drafts,
    stages,
    votes,
    logs: d.logs.filter(
      (line) => owner || (p.job >= 7 && p.sites.some((b) => logForBranch(d, b, line))),
    ),
  }
}
