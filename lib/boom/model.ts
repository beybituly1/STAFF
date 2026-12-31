import { directory } from './catalog'
// The demo has a fixed business date so the same scenarios are reproducible.
export const DEMO_DAY = '2027-01-14'
export const TODAY = DEMO_DAY
export const jobTitles = [
  'Официант',
  'Старший официант',
  'Кассир',
  'Помощник кассира',
  'Старший бармен',
  'Помощник бармена',
  'Повар',
  'Администратор зала',
  'Бар-менеджер',
  'Шеф-повар',
  'Управляющий',
  'Владелец компании',
]
export const group = (j: number) => (j < 4 ? 7 : j < 6 ? 8 : 9)
export const permissions = (j: number) =>
  j === 7 ? [0, 1, 2, 3] : j === 8 ? [4, 5] : j === 9 ? [6] : j === 10 ? [7, 8, 9] : j === 11 ? [10] : []
export type Branch = {
  week?: import('./hours').DayHours[]
  id: number
  name: string
  address: string
  lat: number
  lon: number
  enabled: boolean
}
export type Account = {
  id: string
  name: string
  job: number
  base: number
  sites: number[]
  pic: number
  phone: string
  active: boolean
  bio: string
  ready: boolean
  fav: number[]
  skills: string
  langs: string
  done: number
  stars: number
  subs: number
}
export type Shift = { id: string; day: string; b: number; job: number; uid: string; sub?: boolean }
export type Request = {
  id: string
  shift: string
  by: string
  allowed: number[]
  urgent: boolean
  comment: string
  applicants: string[]
  chosen: string
  state: 'open' | 'pending' | 'approved' | 'rejected' | 'cancelled'
  exchange?: boolean
  returnShift?: string
  reason?: string
}
export type Note = { author?: string; to: string; text: string; ref?: string; seen: boolean }
export type DB = {
  company?: import('./company').Company
  today?: string
  users: Account[]
  branches: Branch[]
  shifts: Shift[]
  requests: Request[]
  notes: Note[]
  messages: { from: string; to: string; body: string; ref?: string }[]
  invites: { code: string; job: number; b: number; used: boolean; expires?: number; issuer?: string }[]
  wishes: Record<string, string>
  drafts: Record<string, Shift[]>
  stages: Record<string, string>
  votes: Record<string, string>
  logAuthors?: (string | null)[]
  logs: string[]
  reviews: { by: string; target: string; rate: number; body: string }[]
  available: Record<string, boolean>
  revision: number
}
export const baseBranches: Branch[] = directory
  .filter((s) => !s.infoOnly)
  .map(({ id, name, address, lat, lon }) => ({ id, name, address, lat, lon, enabled: true }))
  .sort((a, b) => a.id - b.id)

// Reference-only IDs are reserved. Never infer the branch from its position in the list.
export const findBranch = (db: DB, id: number) => db.branches.find((z) => z.id === id)
export function branchById(db: DB, id: number) {
  const z = findBranch(db, id)
  check(z, 'Проверьте филиал')
  return z
}

// Older decision records store the original 4YOU name as text.
export const logForBranch = (db: DB, id: number, line: string) =>
  line.endsWith(' · ' + branchById(db, id).name) || (id === 4 && line.endsWith(' · ЖК 4YOU'))

// Keep work IDs stable. Four directory-only locations never enter the team or scheduling model.
export function syncBranches(db: DB) {
  if (db.company) return
  const existing = new Map(db.branches.map((z) => [z.id, z]))
  db.branches = baseBranches.map((z) => {
    const current = existing.get(z.id)
    return { ...z, enabled: current?.enabled ?? true, ...(current?.week ? { week: current.week } : {}) }
  })
  for (const u of db.users)
    if (u.job === 11) u.sites = db.branches.filter((z) => z.enabled).map((z) => z.id)
}
export const uid = () => crypto.randomUUID()
export const iso = (month: string, n: number) => month + '-' + String(n).padStart(2, '0')
export const sk = (b: number, j: number, m: string) => [b, j, m].join('/')
export function member(id: string, name: string, job: number, base: number, pic = -1): Account {
  return {
    id,
    name,
    job,
    base,
    pic,
    sites: [base],
    phone: '',
    active: true,
    ready: true,
    bio: '',
    langs: '',
    skills: '',
    fav: [],
    done: 0,
    stars: 0,
    subs: 0,
  }
}
export function check(test: unknown, error: string): asserts test {
  if (!test) throw new Error(error)
}
export const live = (r: Request) => r.state === 'open' || r.state === 'pending'
export const ownerOf = (db: DB, r: Request) => db.shifts.find((s) => s.id === r.shift)!
export const busy = (db: DB, id: string, d: string) => db.shifts.some((s) => s.uid === id && s.day === d)
export const canManage = (p: Account, s: Shift) =>
  p.active && p.sites.includes(s.b) && p.job === group(s.job)
export const allowed = (db: DB, r: Request, p: Account) => {
  const s = ownerOf(db, r)
  return (
    !!s &&
    p.active &&
    p.id !== r.by &&
    s.job === p.job &&
    r.allowed.includes(p.base) &&
    s.day >= (db.today ?? DEMO_DAY) &&
    branchById(db, s.b).enabled
  )
}
export const staff = (db: DB, s: Shift) => db.users.filter((p) => canManage(p, s))
export function notify(db: DB, ids: string[], text: string, ref?: string, author?: string) {
  for (const to of new Set(ids)) db.notes.unshift({ to, text, ref, author, seen: false })
}
export function createPost(
  db: DB,
  p: Account,
  s: Shift,
  sites: number[],
  comment: string,
  urgent: boolean,
  exchange = false,
) {
  check(
    p.active && s.day >= (db.today ?? DEMO_DAY) && (s.uid ? p.id === s.uid : canManage(p, s)),
    'Недоступная смена',
  )
  check(
    db.shifts.some(
      (x) => x.id === s.id && x.day === s.day && x.job === s.job && x.b === s.b && x.uid === s.uid,
    ) &&
      branchById(db, s.b).enabled &&
      sites.length &&
      sites.every((id) => findBranch(db, id)?.enabled),
    'Выберите действующие филиалы',
  )
  check(
    !db.requests.some((r) => live(r) && (r.shift === s.id || r.returnShift === s.id)),
    'Эта смена уже на бирже',
  )
  check(
    !exchange || (s.uid && sites.length === 1 && sites[0] === s.b),
    'Обмен возможен только в одной точке',
  )
  let r: Request = {
    id: uid(),
    shift: s.id,
    by: p.id,
    allowed: [...sites],
    comment,
    urgent,
    exchange,
    applicants: [],
    chosen: '',
    state: 'open',
  }
  db.requests.unshift(r)
  notify(
    db,
    db.users
      .filter(
        (u) =>
          allowed(db, r, u) &&
          !busy(db, u.id, s.day) &&
          ((u.ready && db.wishes[u.id + ':' + s.day] !== 'off') || db.available[u.id + ':' + s.day]),
      )
      .map((u) => u.id),
    (urgent ? 'Срочно! ' : '') + branchById(db, s.b).name + ' · ' + s.day + ' · ' + jobTitles[s.job],
    r.id,
  )
  return r
}
export function respond(db: DB, p: Account, r: Request, swapId?: string) {
  const s = ownerOf(db, r)
  check(r.state === 'open' && allowed(db, r, p), 'Заявка недоступна для этого сотрудника')
  check(!r.applicants.includes(p.id), 'Вы уже откликнулись')
  check(!busy(db, p.id, s.day), 'На эту дату уже есть смена')
  if (r.exchange) {
    const back = db.shifts.find(
      (b) =>
        b.id === swapId &&
        b.uid === p.id &&
        b.b === s.b &&
        b.job === s.job &&
        b.day >= (db.today ?? DEMO_DAY),
    )
    check(back && !busy(db, r.by, back.day), 'Нужна свободная встречная дата в этом филиале')
    check(
      !db.requests.some((i) => live(i) && (i.shift === swapId || i.returnShift === swapId)),
      'Эта смена уже на бирже',
    )
    db.votes['swap:' + r.id + ':' + p.id] = back.id
  }
  r.applicants.push(p.id)
  notify(db, [r.by], p.name + ' · новый отклик', r.id, p.id)
}
export function selectPerson(db: DB, p: Account, r: Request, id: string) {
  const s = ownerOf(db, r),
    candidate = db.users.find((u) => u.id === id)
  check(
    (s.uid ? r.by === p.id : canManage(p, s)) && r.state === 'open' && r.applicants.includes(id),
    'Выбор недоступен',
  )
  check(
    candidate && allowed(db, r, candidate) && !busy(db, id, s.day),
    'Сотрудник недоступен на эту дату',
  )
  if (r.exchange) {
    const back = db.shifts.find((q) => q.id === db.votes['swap:' + r.id + ':' + id])
    check(
      back &&
        back.uid === id &&
        back.b === s.b &&
        !busy(db, r.by, back.day) &&
        !db.requests.some((i) => live(i) && (i.shift === back.id || i.returnShift === back.id)),
      'Встречная смена уже недоступна',
    )
    r.returnShift = back.id
  }
  r.chosen = id
  r.state = 'pending'
  notify(db, [id, ...staff(db, s).map((u) => u.id)], 'Замена ждёт подтверждения · ' + s.day, r.id)
}
export function decide(db: DB, p: Account, r: Request, ok: boolean, reason = '') {
  const s = ownerOf(db, r),
    u = db.users.find((x) => x.id === r.chosen)
  check(s && canManage(p, s) && r.state === 'pending', 'Подтверждает руководитель принимающего отдела')
  const all = [r.by, ...r.applicants]
  if (ok) {
    check(
      u && allowed(db, r, u) && (!s.uid || s.uid === r.by) && !busy(db, u.id, s.day),
      'Сотрудник занят или недоступен',
    )
    if (r.exchange) {
      let other = db.shifts.find((i) => i.id === r.returnShift)
      check(
        other &&
          other.uid === u.id &&
          other.job === s.job &&
          other.b === s.b &&
          other.day >= (db.today ?? DEMO_DAY) &&
          !busy(db, r.by, other.day),
        'Встречная смена недоступна',
      )
      other.uid = r.by
      other.sub = true
    }
    s.uid = u.id
    s.sub = true
    r.state = 'approved'
    for (let other of db.requests.filter((q) => live(q))) {
      if (
        other.shift === r.returnShift ||
        (other.returnShift === r.returnShift && r.exchange && other.returnShift)
      ) {
        other.state = 'cancelled'
        notify(db, [other.by, ...other.applicants], 'Встречная смена уже занята', other.id)
        continue
      }
      const day = ownerOf(db, other).day
      for (const id of [...other.applicants])
        if (busy(db, id, day)) {
          other.applicants = other.applicants.filter((i) => i !== id)
          if (other.chosen === id) {
            other.chosen = ''
            other.state = 'open'
            other.returnShift = undefined
          }
          notify(db, [id, other.by], 'Отклик снят из-за пересечения смен', other.id)
        }
    }
    notify(
      db,
      [r.by, u.id],
      'Подтверждено · ' + s.day + ' · ' + branchById(db, s.b).name + ' · ' + u.name,
      r.id,
      u.id,
    )
    notify(
      db,
      r.applicants.filter((a) => a !== u.id),
      'Смена уже занята · ' + s.day,
      r.id,
    )
  } else {
    check(reason.trim(), 'Укажите причину отказа')
    r.reason = reason.trim()
    r.state = 'rejected'
    notify(db, all, 'Заявка отклонена · ' + r.reason, r.id)
  }
  ;(db.logAuthors ??= []).unshift(p.id)
  db.logs.unshift(
    p.name +
      ' · ' +
      (ok ? 'подтверждено' : 'отклонено') +
      ' · ' +
      s.day +
      ' · ' +
      branchById(db, s.b).name,
  )
}
export function invite(db: DB, p: Account, b: number, j: number) {
  check(
    p.active && p.sites.includes(b) && permissions(p.job).includes(j) && branchById(db, b).enabled,
    'Недостаточно прав',
  )
  let code: string
  do {
    code =
      (db.company ? db.company.id.toString(16).padStart(8, '0') : '') +
      uid().replaceAll('-', '').slice(0, 20)
    code = code.toUpperCase()
  } while (db.invites.some((i) => i.code === code))
  db.invites.unshift({ code, job: j, b, used: false })
  return code
}
export function publish(db: DB, p: Account, key: string) {
  const [branch, lead, month] = key.split('/'),
    draft = db.drafts[key]
  check(
    p.active &&
      p.sites.includes(+branch) &&
      p.job === +lead &&
      draft?.length &&
      db.stages[key] === 'review',
    'График не на согласовании',
  )
  const ids = Array.from(new Set(draft.map((s) => s.uid)))
  check(
    ids.length && ids.every((id) => db.votes[key + id] === 'ok'),
    'Дождитесь согласия всех сотрудников',
  )
  const overlap = db.shifts.filter(
    (s) => s.b === +branch && group(s.job) === +lead && s.day.startsWith(month),
  )
  check(!overlap.length, 'На этот месяц уже есть опубликованные смены')
  const seen = new Set<string>()
  for (const s of draft) {
    const u = db.users.find((x) => x.id === s.uid)
    check(
      u?.active &&
        u.base === +branch &&
        s.b === +branch &&
        group(s.job) === +lead &&
        s.day.startsWith(month + '-') &&
        s.job === u.job &&
        s.day >= (db.today ?? DEMO_DAY) &&
        !busy(db, s.uid, s.day) &&
        !seen.has(s.uid + s.day),
      'Смена недоступна или пересекается',
    )
    seen.add(s.uid + s.day)
  }
  db.shifts.push(...structuredClone(draft))
  db.stages[key] = 'published'
  notify(db, ids, 'График опубликован · ' + month)
}

export function setManagerSites(db: DB, p: Account, managerId: string, sites: number[]) {
  const manager = db.users.find((u) => u.id === managerId)
  check(
    p.job === 11 && p.active && manager?.active && manager.job === 10,
    'Только владелец назначает точки управляющего',
  )
  const selected = [...new Set(sites)]
  check(
    selected.length && selected.every((n) => p.sites.includes(n) && findBranch(db, n)?.enabled),
    'Выберите хотя бы один действующий филиал',
  )
  manager.sites = selected
  if (!selected.includes(manager.base)) manager.base = selected[0]
  notify(
    db,
    [managerId],
    'Назначенные точки · ' + selected.map((n) => branchById(db, n).name).join(', '),
  )
}
