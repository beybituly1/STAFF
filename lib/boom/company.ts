import { check, type Branch, type DB } from './model'
import { validateWeek } from './hours'
export const sectors = ['Кофейня', 'Ресторан', 'Магазин', 'Другое'] as const
export type Company = {
  id: number
  name: string
  city: string
  sector: (typeof sectors)[number]
  started: number
  until: number
}
export type PlaceInput = { branch: string; address: string; opens: string; closes: string }
export type CompanyInput = PlaceInput & { company: string; city: string; sector: string }
export type License = Pick<Company, 'id' | 'name' | 'city' | 'started' | 'until'>
export type Summary = {
  id: number
  name: string
  city: string
  job: number
  base: string
  count: number
  until?: number
}
export const dayMs = 86400000
export const daysLeft = (until: number, now = Date.now()) =>
  Math.max(0, Math.ceil((until - now) / dayMs))
export const pilot = { id: 1, name: 'Coffee Boom', city: 'Алматы' } as const
const clean = (s: unknown, max: number, label: string) => {
  check(
    typeof s === 'string' &&
      s.trim().length > 0 &&
      s.length <= max &&
      !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(s),
    label,
  )
  return s.trim().replace(/\s+/g, ' ')
}
export function companyInfo(v: CompanyInput, id: number, now = Date.now()): Company {
  check(v && typeof v === 'object' && Number.isSafeInteger(id) && id > 1, 'Проверьте данные компании')
  const name = clean(v.company, 56, 'Укажите название компании')
  check(
    !['staff', 'staffboom', 'coffeeboom'].includes(name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')),
    'Это название зарезервировано. Укажите название своего заведения.',
  )
  const city = clean(v.city, 52, 'Укажите город')
  const sector = sectors.find((s) => s === v.sector)
  check(sector, 'Укажите сферу деятельности')
  return { id, name, city, sector, started: now, until: now + 14 * dayMs }
}
export function appendBranch(d: DB, v: PlaceInput) {
  check(d.company && v && typeof v === 'object', 'Для этого филиала используется справочник')
  const name = clean(v.branch, 56, 'Укажите название филиала')
  check(
    !d.branches.some((b) => b.name.toLowerCase() === name.toLowerCase()),
    'Такой филиал уже есть в компании',
  )
  const address = clean(v.address, 140, 'Укажите адрес филиала')
  const week = validateWeek(Array.from({ length: 7 }, () => ({ opens: v.opens, closes: v.closes })))
  // Custom locations have no Coffee Boom directory entry or map coordinates.
  const id = Math.max(1000, ...d.branches.map((b) => b.id)) + 1
  const branch: Branch = { id, name, address, week, enabled: true, lat: 0, lon: 0 }
  d.branches.push(branch)
  for (const u of d.users) if (u.active && u.job === 11) u.sites.push(id)
  return id
}
export function inviteWorkspace(code: unknown) {
  const bad = 'Приглашение неверно, истекло или уже использовано'
  check(typeof code === 'string' && code.length <= 64, bad)
  const c = code.replace(/[\s-]/g, '').toUpperCase()
  if (/^[\dA-F]{20}$/.test(c)) return 1
  check(/^[\dA-F]{28}$/.test(c), bad)
  const n = parseInt(c.slice(0, 8), 16)
  check(n > 1, bad)
  return n
}
