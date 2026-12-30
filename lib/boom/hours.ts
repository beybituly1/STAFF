import { type Branch, check } from './model'
import { locationById, guestSlot } from './catalog'
export type DayHours = { opens: string; closes: string }
export const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
export function standardWeek(id: number): DayHours[] | undefined {
  const site = locationById(id)
  if (!site || site.infoOnly) return
  return weekdays.map((_, i) => {
    const [opens, closes] = guestSlot(site, i)!
    return { opens, closes }
  })
}
export const weekFor = (z: Branch) => z.week || standardWeek(z.id)
export const weekday = (day: string) => (new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7
export const arrival = (open: string) => {
  const mins = (Number(open.slice(0, 2)) * 60 + Number(open.slice(3)) + 1410) % 1440
  return String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0')
}
export const shiftTime = (z: Branch, day: string, kk: boolean) => {
  const slot = weekFor(z)?.[weekday(day)]
  if (!slot) return kk ? 'Уақытты нақтыла' : 'Время уточняется'
  return arrival(slot.opens) + ' – ' + slot.closes
}
export const guestTime = (z: Branch, day: string, kk: boolean) => {
  const slot = weekFor(z)?.[weekday(day)]
  return slot ? slot.opens + ' – ' + slot.closes : kk ? 'Уақытты нақтыла' : 'Время уточняется'
}
export function validateWeek(value: DayHours[]) {
  const valid = (time: unknown) => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  check(Array.isArray(value) && value.length === 7, 'Укажите часы на каждый день')
  return value.map((slot) => {
    check(
      slot && valid(slot.opens) && valid(slot.closes) && slot.opens !== slot.closes,
      'Проверьте время открытия и закрытия',
    )
    return { opens: slot.opens, closes: slot.closes }
  })
}
