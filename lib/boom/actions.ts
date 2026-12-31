// Both clients use these actions. The server always resolves the actor from its session.
import { standardWeek, validateWeek, type DayHours } from './hours'
import { rename } from './account'
import {
  type DB,
  type Account,
  type Request as Req,
  TODAY,
  findBranch,
  branchById,
  uid,
  check,
  createPost,
  decide,
  selectPerson,
  notify,
  respond,
  invite,
  live,
  canManage,
  ownerOf,
  group,
  permissions,
  allowed,
  busy,
  publish,
  sk,
  setManagerSites,
} from './model'

import { appendBranch, type PlaceInput } from './company'
export type Command =
  | { kind: 'addBranch'; place: PlaceInput }
  | { kind: 'branchHours'; b: number; week: DayHours[] }
  | { kind: 'ready'; on: boolean }
  | { kind: 'favorite'; b: number }
  | { kind: 'wish'; day: string; value: string }
  | { kind: 'request'; shift: string; sites: number[]; memo: string; urgent: boolean; exchange: boolean }
  | { kind: 'vacancy'; b: number; job: number; day: string; memo: string; urgent: boolean }
  | { kind: 'apply'; ref: string; swap?: string }
  | { kind: 'select'; ref: string; candidate: string }
  | { kind: 'withdraw' | 'cancel'; ref: string }
  | { kind: 'decide'; ref: string; ok: boolean; reason?: string }
  | { kind: 'invite'; b: number; job: number }
  | { kind: 'revoke'; code: string }
  | { kind: 'review'; target: string; rate: number; body: string }
  | { kind: 'profile'; name?: string; bio: string; langs: string; skills: string }
  | { kind: 'read'; index?: number }
  | { kind: 'chat'; to: string; body: string; ref?: string }
  | { kind: 'sites'; manager: string; sites: number[] }
  | { kind: 'assign'; day: string; target: string; b: number; on: boolean }
  | { kind: 'submit' | 'publish'; key: string }
  | { kind: 'vote'; key: string; ok: boolean; body: string }

export function sees(db: DB, p: Account, r: Req) {
  const s = ownerOf(db, r)
  return (
    !!s &&
    (r.by === p.id ||
      r.applicants.includes(p.id) ||
      canManage(p, s) ||
      (p.job === 10 && p.sites.includes(s.b)) ||
      (r.state === 'open' && allowed(db, r, p)))
  )
}
export function canReview(db: DB, id: string, target: string) {
  return (
    target !== id &&
    db.shifts.some(
      (s) =>
        s.uid === id &&
        s.day < (db.today ?? TODAY) &&
        (target === 'b' + s.b ||
          db.shifts.some((q) => q.uid === target && q.b === s.b && q.day === s.day)),
    )
  )
}
const clean = (s: string, n: number, required = false) => {
  check(
    typeof s === 'string' && s.length <= n && (!required || s.trim().length > 0),
    'Проверьте длину текста',
  )
  return s.trim()
}
const flag = (v: boolean) => {
  check(typeof v === 'boolean', 'Нужно выбрать вариант')
  return v
}
export function applyCommand(d: DB, p: Account, c: Command): string {
  check(p?.active && d.users.includes(p) && c && typeof c === 'object', 'Нет доступа')
  const id = p.id,
    today = d.today ?? TODAY
  const person = (uid: string) => {
    const u = d.users.find((q) => q.id === uid && q.active)
    check(u, 'Сотрудник недоступен')
    return u
  }
  const point = (b: number) => {
    check(Number.isInteger(b) && findBranch(d, b)?.enabled, 'Проверьте филиал')
    return b
  }
  const list = (ns: number[]) => {
    check(Array.isArray(ns) && ns.length <= d.branches.length, 'Проверьте филиалы')
    return [...new Set(ns.map(point))]
  }
  const validDay = (s: string) => {
    check(
      typeof s === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(s) &&
        s >= today &&
        Number.isFinite(Date.parse(s)) &&
        new Date(s).toISOString().slice(0, 10) === s,
      'Укажите корректную дату начиная с сегодняшней',
    )
    return s
  }
  const request = (ref: string) => {
    const r = d.requests.find((x) => x.id === ref)
    check(r && sees(d, p, r), 'Заявка недоступна')
    return r
  }
  const plan = (key: string) => {
    check(
      typeof key === 'string' && /^\d+\/[789]\/\d{4}-\d{2}$/.test(key) && d.drafts[key]?.length,
      'График недоступен',
    )
    return d.drafts[key]
  }
  switch (c.kind) {
    case 'addBranch':
      check(p.job === 11, 'Добавлять филиалы может владелец компании')
      return String(appendBranch(d, c.place))
    case 'branchHours': {
      const site = point(c.b)
      check(
        [10, 11].includes(p.job) && p.sites.includes(site),
        'Изменять часы может управляющий своей точки или владелец',
      )
      const z = branchById(d, site)
      const newWeek = validateWeek(c.week)
      if (!d.company && JSON.stringify(newWeek) === JSON.stringify(standardWeek(z.id))) delete z.week
      else z.week = newWeek
      notify(
        d,
        d.users
          .filter(
            (u) =>
              u.active &&
              u.id !== p.id &&
              (u.sites.includes(site) ||
                d.shifts.some((q) => q.uid === u.id && q.b === site && q.day >= today)),
          )
          .map((u) => u.id),
        'Часы работы изменились · ' + z.name + '. Проверьте время смен.',
      )
      break
    }
    case 'ready':
      p.ready = flag(c.on)
      break
    case 'favorite':
      point(c.b)
      p.fav = p.fav.includes(c.b) ? p.fav.filter((n) => n !== c.b) : [...p.fav, c.b]
      break
    case 'wish': {
      const key = id + ':' + validDay(c.day)
      check(['', 'prefer', 'off', 'yes'].includes(c.value) && p.job < 7, 'Проверьте пожелание')
      d.wishes[key] = c.value
      d.available[key] = c.value === 'yes'
      break
    }
    case 'request': {
      const shift = d.shifts.find((x) => x.id === c.shift && x.uid === id)
      check(shift, 'Выберите свою смену')
      return createPost(d, p, shift, list(c.sites), clean(c.memo, 250), flag(c.urgent), flag(c.exchange))
        .id
    }
    case 'vacancy': {
      check(
        p.job >= 7 && p.job < 10 && permissions(p.job).includes(c.job) && p.sites.includes(c.b),
        'Нет прав на эту смену',
      )
      const s = { id: uid(), uid: '', job: c.job, day: validDay(c.day), b: point(c.b) }
      d.shifts.push(s)
      return createPost(
        d,
        p,
        s,
        d.branches.filter((a) => a.enabled).map((a) => a.id),
        clean(c.memo, 250),
        flag(c.urgent),
      ).id
    }
    case 'apply':
      respond(d, p, request(c.ref), c.swap)
      break
    case 'select':
      selectPerson(d, p, request(c.ref), person(c.candidate).id)
      break
    case 'withdraw': {
      const r = request(c.ref)
      check(r.state === 'open' && r.applicants.includes(id), 'Отклик уже нельзя отозвать')
      r.applicants = r.applicants.filter((i) => i !== id)
      delete d.votes['swap:' + r.id + ':' + id]
      notify(d, [r.by], p.name + ' · отклик отозван', r.id, p.id)
      break
    }
    case 'decide':
      decide(d, p, request(c.ref), flag(c.ok), clean(c.reason ?? '', 400))
      break
    case 'cancel': {
      const r = request(c.ref)
      check(r.by === id && live(r), 'Отменить заявку может только автор до принятия решения')
      r.state = 'cancelled'
      notify(d, r.applicants, 'Заявка отменена', r.id)
      break
    }
    case 'invite': {
      const code = invite(d, p, point(c.b), c.job)
      Object.assign(d.invites[0], { issuer: id, expires: Date.now() + 48 * 3600000 })
      return code
    }
    case 'revoke': {
      const i = d.invites.find((a) => !a.used && a.code === c.code)
      check(i && p.sites.includes(i.b) && permissions(p.job).includes(i.job), 'Код недоступен')
      d.invites = d.invites.filter((a) => a !== i)
      break
    }
    case 'review': {
      check(
        typeof c.target === 'string' &&
          canReview(d, id, c.target) &&
          !d.reviews.some((r) => r.by === id && r.target === c.target),
        'Отзыв доступен один раз после общей смены',
      )
      check(Number.isInteger(c.rate) && c.rate >= 1 && c.rate <= 5, 'Поставьте оценку от 1 до 5')
      d.reviews.unshift({ target: c.target, by: id, rate: c.rate, body: clean(c.body, 420, true) })
      if (d.users.some((u) => u.id === c.target))
        notify(d, [c.target], 'Новый отзыв · ' + p.name, undefined, p.id)
      break
    }
    case 'profile':
      if (c.name !== undefined) rename(d, p, c.name)
      p.bio = clean(c.bio, 120)
      p.langs = clean(c.langs, 120)
      p.skills = clean(c.skills, 120)
      break
    case 'read': {
      const notes = d.notes.filter((n) => n.to === id)
      if (c.index === undefined) notes.forEach((n) => (n.seen = true))
      else {
        check(Number.isInteger(c.index) && notes[c.index], 'Нет такого уведомления')
        notes[c.index].seen = true
      }
      break
    }
    case 'chat': {
      const groupChat = c.to === 'b' + p.base
      check(
        p.job !== 11 && (groupChat || (person(c.to).job < 11 && id !== c.to)),
        'Получатель недоступен',
      )
      const body = clean(c.body, 650, true)
      if (c.ref !== undefined) {
        const r = request(c.ref)
        check(!groupChat && sees(d, person(c.to), r), 'Получателю недоступна заявка')
      }
      d.messages.push({ from: id, to: c.to, body, ref: c.ref })
      notify(
        d,
        groupChat
          ? d.users
              .filter((x) => x.active && x.id !== id && x.base === p.base && x.job < 11)
              .map((a) => a.id)
          : [c.to],
        p.name + ' · ' + body.slice(0, 75),
        'chat~' + (groupChat ? c.to : id),
        p.id,
      )
      break
    }
    case 'sites':
      setManagerSites(d, p, c.manager, list(c.sites))
      break
    case 'assign': {
      const u = person(c.target),
        b = point(c.b),
        day = validDay(c.day),
        m = day.slice(0, 7),
        key = sk(b, p.job, m)
      check(
        u.base === b && permissions(p.job).includes(u.job) && u.job < 7 && p.sites.includes(b),
        'Нет прав на назначение',
      )
      check(
        d.stages[key] !== 'published' &&
          !d.shifts.some((s) => s.uid && s.b === b && group(s.job) === p.job && s.day.startsWith(m)),
        'Месяц уже опубликован',
      )
      const rows = (d.drafts[key] ??= [])
      const exists = rows.some((s) => s.uid === u.id && s.day === day)
      check(exists !== flag(c.on), 'Состав уже изменился')
      for (const s of rows) delete d.votes[key + s.uid]
      if (c.on) {
        check(!busy(d, u.id, day), 'В этот день уже есть смена')
        rows.push({ id: uid(), uid: u.id, b, job: u.job, day })
      } else d.drafts[key] = rows.filter((s) => s.uid !== u.id || s.day !== day)
      d.stages[key] = 'draft'
      break
    }
    case 'submit': {
      const rows = plan(c.key)
      check(
        d.stages[c.key] === 'draft' && rows.every((s) => canManage(p, s) && s.day >= today),
        'Проверьте права и даты черновика',
      )
      d.stages[c.key] = 'review'
      notify(
        d,
        rows.map((s) => s.uid),
        'Проверьте график · ' + c.key.split('/')[2],
      )
      break
    }
    case 'vote': {
      const rows = plan(c.key)
      check(
        d.stages[c.key] === 'review' && rows.some((s) => s.uid === id),
        'График недоступен для согласования',
      )
      const answer = flag(c.ok) ? 'ok' : '✎ ' + clean(c.body, 420, true)
      d.votes[c.key + id] = answer
      notify(
        d,
        d.users.filter((q) => canManage(q, rows[0])).map((u) => u.id),
        p.name + ' · ' + (c.ok ? 'Согласовано' : answer),
        undefined,
        p.id,
      )
      break
    }
    case 'publish':
      plan(c.key)
      publish(d, p, c.key)
      break
    default:
      throw new Error('Неизвестное действие')
  }
  return ''
}
