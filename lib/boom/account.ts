import {
  branchById,
  check,
  live,
  notify,
  staff,
  jobTitles,
  type DB,
  type Account,
  type Note,
} from './model'
import type { Data, Actor } from './team'

export function displayName(value: unknown) {
  check(
    typeof value === 'string' &&
      value.trim().length >= 2 &&
      value.length <= 40 &&
      !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value),
    'Укажите имя и фамилию (от 2 до 40 символов)',
  )
  return value.trim()
}

// Use IDs for all new notices. In older records, only change a generated name
// when there is no other member with that name. Never replace free-form text.
function adjustAttribution(d: DB, p: Account, next?: string) {
  const old = p.name,
    unique = !d.users.some((x) => x.id !== p.id && x.name === old)
  const label = next || 'Удалённый аккаунт'
  const prefix = old + ' · '
  function authored(n: Note) {
    return n.author
      ? n.author === p.id
      : unique &&
          (n.text.startsWith(prefix) ||
            n.text === 'Новый отзыв · ' + old ||
            (n.text.startsWith('Подтверждено · ') && n.text.endsWith(' · ' + old)))
  }
  d.notes = d.notes.filter((n) => {
    if (!authored(n)) return true
    if (!next) return false
    n.author = p.id
    n.text = n.text.startsWith(prefix)
      ? label + n.text.slice(old.length)
      : n.text.slice(0, -old.length) + label
    return true
  })
  const authors = (d.logAuthors ??= [])
  d.logs = d.logs.map((item, i) => {
    if (!item.startsWith(prefix) || (authors[i] ? authors[i] !== p.id : !unique)) return item
    authors[i] = next ? p.id : null
    return label + item.slice(old.length)
  })
}
export function rename(d: DB, p: Account, input: unknown) {
  const name = displayName(input)
  if (name !== p.name) {
    adjustAttribution(d, p, name)
    p.name = name
  }
}

export function eraseProfile(data: Data, actor: Actor, id: string) {
  const d = data.db
  const p = d.users.find((u) => u.id === id && u.active)
  check(p && data.links[actor.key] === id, 'Можно удалить только свой аккаунт')
  adjustAttribution(d, p)
  const shiftIds = new Set(d.shifts.filter((s) => s.uid === id).map((s) => s.id))
  const removed = new Set<string>()
  for (const s of d.shifts) {
    if (s.uid === id && s.day >= d.today!) {
      const leads = d.users.filter((q) => q.active && q.job === 10 && q.sites.includes(s.b))
      notify(
        d,
        [...staff(d, s), ...leads].map((x) => x.id),
        'Нужен сотрудник на смену · ' +
          s.day +
          ' · ' +
          jobTitles[s.job] +
          ' · ' +
          branchById(d, s.b).name,
      )
    }
  }
  d.requests = d.requests.filter((r) => {
    if (
      r.by === id ||
      shiftIds.has(r.shift) ||
      (r.state === 'approved' && (r.chosen === id || (r.returnShift && shiftIds.has(r.returnShift))))
    ) {
      removed.add(r.id)
      if (live(r))
        notify(
          d,
          [r.by, ...r.applicants].filter((i) => i !== id),
          'Заявка закрыта после удаления аккаунта',
        )
      return false
    }
    r.applicants = r.applicants.filter((i) => i !== id)
    if (r.chosen === id || (r.returnShift && shiftIds.has(r.returnShift))) {
      r.chosen = ''
      delete r.returnShift
      if (r.state === 'pending') {
        r.state = 'open'
        notify(d, [r.by], 'Выбранный сотрудник удалил аккаунт. Заявка снова открыта.', r.id)
      }
    }
    return true
  })
  const keptShifts = new Set(d.requests.map((r) => r.shift))
  d.shifts = d.shifts.filter((s) => (s.uid ? s.uid !== id : keptShifts.has(s.id)))
  for (const [k, rows] of Object.entries(d.drafts)) {
    d.drafts[k] = rows.filter((s) => s.uid !== id)
    if (!d.drafts[k].length && d.stages[k] !== 'published') {
      delete d.stages[k]
      delete d.drafts[k]
    }
  }
  for (const [k, v] of Object.entries(d.votes)) {
    if (k.endsWith(id) || (k.startsWith('swap:') && (removed.has(k.split(':')[1]) || shiftIds.has(v))))
      delete d.votes[k]
  }
  for (const prefs of [d.wishes, d.available])
    for (const k of Object.keys(prefs)) if (k.startsWith(id + ':')) delete prefs[k]
  d.messages = d.messages.filter((m) => m.from !== id && m.to !== id)
  for (const m of d.messages) if (m.ref && removed.has(m.ref)) delete m.ref
  d.notes = d.notes.filter(
    (n) => n.to !== id && n.ref !== 'chat~' + id && !(n.ref && removed.has(n.ref)),
  )
  d.reviews = d.reviews.filter((r) => r.by !== id && r.target !== id)
  d.invites = d.invites.filter((i) => i.issuer !== id)
  d.users = d.users.filter((u) => u.id !== id)
  if (data.transfer?.platformId === id || (!data.transfer && !d.company && p.job === 11))
    delete data.privateAccess
  if (data.transfer?.platformId === id) data.transfer.platformId = ''
  delete data.links[actor.key]
}
