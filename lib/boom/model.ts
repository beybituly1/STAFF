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
  'Владелец Staff Boom',
]
export const group = (j: number) => (j < 4 ? 7 : j < 6 ? 8 : 9)
export const permissions = (j: number) =>
  j === 7 ? [0, 1, 2, 3] : j === 8 ? [4, 5] : j === 9 ? [6] : j === 10 ? [7, 8, 9] : j === 11 ? [10] : []
export type Branch = {
  week?: import('./hours').DayHours[]
  id: number
  name: string
  address: string
  start: string
  end: string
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
export const baseBranches: Branch[] = (
  [
    ['Box Park', 'Розыбакиева, 2', '07:30', 43.258, 76.892],
    ['Elif Garden', 'Розыбакиева, 162/1', '07:30', 43.23, 76.892],
    ['MEGA Alma-Ata', 'Розыбакиева, 247А', '09:30', 43.202, 76.892],
    ['ЖК 4YOU', 'Розыбакиева, 310А', '07:30', 43.195, 76.892],
    ['ЖК Ala Park', 'Сатпаева, 82/1', '07:30', 43.233, 76.885],
    ['Riviera Park', 'Сатпаева, 90/21', '08:30', 43.232, 76.877],
    ['ЖК Soho 17', 'Навои, 58/1, блок 3', '08:30', 43.224, 76.881],
    ['ЖК Шахристан', 'Навои, 208/5', '08:30', 43.204, 76.88],
    ['На Гоголя', 'Гоголя, 15', '08:30', 43.26, 76.965],
    ['Юбилейный', 'Гоголя, 58', '08:30', 43.259, 76.947],
    ['Dostyk Plaza', 'Самал-2, 111', '07:30', 43.23325, 76.9564],
    ['Forum Almaty', 'пр. Сейфуллина, 617', '08:30', 43.2333633, 76.9349149],
    ['MEGA Park', 'Макатаева, 127/1', '09:30', 43.264, 76.93],
    ['ТРЦ MART', 'Зорге, 18/4', '09:30', 43.334, 76.95],
    ['Atakent Mall', 'Тимирязева, 38/1', '08:30', 43.22492, 76.90866],
    ['ЖК Lamiya', 'Ади Шарипова, 145 к4', '07:30', 43.2432516, 76.9230097],
    ['Парк Махатмы Ганди', 'Жамбыла, 200', '08:30', 43.2442386, 76.896331],
    ['На Ходжанова', 'Ходжанова, 77', '07:30', 43.21, 76.924],
    ['На Панфилова', 'Панфилова, 108', '08:30', 43.2536789, 76.9454002],
    ['На Кожамкулова', 'Кожамкулова, 273', '08:30', 43.239, 76.923],
  ] as [string, string, string, number, number][]
).map(([name, address, start, lat, lon], i) => ({
  name,
  address,
  start,
  lat,
  lon,
  id: i + 1,
  end: i === 13 ? '22:00' : '00:00',
  enabled: true,
}))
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
    db.branches[s.b - 1].enabled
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
      db.branches[s.b - 1].enabled &&
      sites.length &&
      sites.every((id) => db.branches[id - 1]?.enabled),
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
    (urgent ? 'Срочно! ' : '') + db.branches[s.b - 1].name + ' · ' + s.day + ' · ' + jobTitles[s.job],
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
      'Подтверждено · ' + s.day + ' · ' + db.branches[s.b - 1].name + ' · ' + u.name,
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
      db.branches[s.b - 1].name,
  )
}
export function invite(db: DB, p: Account, b: number, j: number) {
  check(
    p.active && p.sites.includes(b) && permissions(p.job).includes(j) && db.branches[b - 1].enabled,
    'Недостаточно прав',
  )
  let code: string
  do {
    code = uid().replaceAll('-', '').slice(0, 20).toUpperCase()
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
    selected.length && selected.every((n) => p.sites.includes(n) && db.branches[n - 1]?.enabled),
    'Выберите хотя бы один действующий филиал',
  )
  manager.sites = selected
  if (!selected.includes(manager.base)) manager.base = selected[0]
  notify(
    db,
    [managerId],
    'Назначенные точки · ' + selected.map((n) => db.branches[n - 1].name).join(', '),
  )
}
