import { type Branch, check } from './model'

// Stable branch IDs. Existing team data can still contain the old single start/end pair.
// Always resolve by the shift's Almaty calendar date, never the viewer's timezone.
export type DayHours = { opens: string; closes: string }
export const hoursSource: Record<number, string | null> = {
  '1': 'https://coffeeboom.kz/ru/cf/coffeeshops/v-box-park/',
  '2': 'https://restoran.kz/coffee/97725-coffee-boom-zhk-elif-garden',
  '3': 'https://coffeeboom.kz/ru/cf/coffeeshops/coffee-boom-roastersbakery/',
  '4': 'https://restoran.kz/coffee/94672-coffee-boom-zhk-4you',
  '5': 'https://restoran.kz/coffee/97234-coffee-boom-zhk-ala-park',
  '6': 'https://restoran.kz/coffee/96492-coffee-boom-riviera-park',
  '7': 'https://restoran.kz/coffee/97237-coffee-boom-zhk-soho',
  '8': 'https://restoran.kz/coffee/95638-coffee-boom-zhk-shahristan',
  '9': 'https://restoran.kz/coffee/96769-coffee-boom-na-gogolya',
  '10': 'https://restoran.kz/coffee/97230-coffee-boom-na-gogolya',
  '11': 'https://restoran.kz/coffee/87290-coffee-boom-dostyk-plaza',
  '12': 'https://coffeeboom.kz/ru/cf/coffeeshops/coffee-boom-roasters--bakery-v-forum-almaty/',
  '13': 'https://restoran.kz/coffee/95636-coffee-boom-mega-park',
  '14': 'https://restoran.kz/coffee/97235-coffee-boom-trts-mart',
  '15': 'https://restoran.kz/coffee/96465-coffee-boom-na-timiryazeva',
  '16': 'https://restoran.kz/coffee/97228-coffee-boom-zhk-lamiya',
  '17': 'https://restoran.kz/coffee/97233-coffee-boom-na-zhambyla',
  '18': null,
  '19': 'https://restoran.kz/coffee/94970-coffee-boom-na-panfilova',
  '20': 'https://banqet.kz/vendors/coffee-boom-kozhamkulova-almaty',
}
export const official = (id: number) => [1, 3, 12].includes(id)
export const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
export function standardWeek(id: number): DayHours[] | undefined {
  if (!hoursSource[id]) return
  return weekdays.map((_, i) => {
    const weekend = i > 4,
      late = i === 4 || i === 5
    switch (id) {
      case 1:
      case 2:
      case 4:
      case 5:
      case 11:
      case 17:
        return { opens: '08:00', closes: '00:00' }
      case 3:
        return { opens: '10:00', closes: '00:00' }
      case 7:
        return { opens: '08:00', closes: '23:00' }
      case 8:
      case 16:
        return { opens: '09:00', closes: '23:00' }
      case 9:
      case 10:
        return weekend ? { opens: '09:00', closes: '00:00' } : { opens: '08:00', closes: '23:00' }
      case 13:
        return { opens: '10:00', closes: late ? '00:00' : '23:00' }
      case 14:
        return { opens: '10:00', closes: '22:00' }
      case 20:
        return { opens: '09:00', closes: late ? '01:00' : '00:00' }
      default:
        return { opens: '09:00', closes: '00:00' }
    }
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
