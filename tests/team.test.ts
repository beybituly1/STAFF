import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyTeam, session, enroll, change } from '../lib/boom/team'

const owner = { key: 'id_owner', owner: true }
const manager = { key: 'id_manager', owner: false }
const lead = { key: 'id_admin', owner: false }
const waiter = { key: 'id_worker', owner: false }
const outsider = { key: 'id_new', owner: false }
const profile = { name: 'Пилот', consent: true }

test('Closed team, owner reservation and single-use codes', () => {
  const d = emptyTeam()
  assert.throws(() => enroll(d, outsider, profile))
  enroll(d, owner, profile)
  assert.throws(() => enroll(d, owner, profile))
  const code = change(d, owner, { kind: 'invite', b: 3, job: 10 })
  assert.deepEqual(session(d, outsider), { join: true, owner: false })
  assert.throws(() => enroll(d, outsider, { ...profile, code, consent: false }))
  const m = enroll(d, manager, { ...profile, code })
  assert.equal(m.job, 10)
  assert.throws(() => enroll(d, outsider, { ...profile, code }))
  assert.throws(() => change(d, manager, { kind: 'invite', b: 12, job: 7 }))
  assert.throws(() => change(d, manager, { kind: 'invite', b: 3, job: 10 }))
  assert.equal(JSON.stringify(session(d, manager)).includes(owner.key), false)
})

test('Invitations expire or can be revoked', () => {
  const d = emptyTeam()
  enroll(d, owner, profile)
  const invite = () => change(d, owner, { kind: 'invite', b: 3, job: 10 })
  const first = invite()
  change(d, owner, { kind: 'revoke', code: first })
  assert.throws(() => enroll(d, manager, { ...profile, code: first }))
  const second = invite()
  d.db.invites[0].expires = Date.now() - 100
  assert.throws(() => enroll(d, manager, { ...profile, code: second }))
})

test('Floor admin schedules a worker, receiving department approves', () => {
  const d = emptyTeam()
  enroll(d, owner, profile)
  const invite = (from: typeof owner, to: typeof owner, job: number, b = 3) =>
    enroll(d, to, { ...profile, code: change(d, from, { kind: 'invite', b, job }) })
  invite(owner, manager, 10)
  invite(manager, lead, 7)
  const w = invite(lead, waiter, 0)
  const other = { key: 'id_other', owner: false }
  invite(owner, other, 10, 12)
  invite(other, outsider, 7, 12)
  assert.throws(() => change(d, waiter, { kind: 'invite', b: 3, job: 0 }))
  const ref = change(d, lead, {
    kind: 'vacancy',
    b: 3,
    job: 0,
    day: '2030-01-15',
    memo: '',
    urgent: false,
  })
  change(d, waiter, { kind: 'apply', ref })
  change(d, lead, { kind: 'select', ref, candidate: w.id })
  assert.throws(() => change(d, outsider, { kind: 'decide', ref, ok: true }))
  change(d, lead, { kind: 'decide', ref, ok: true })
  assert.equal(d.db.shifts[0].uid, w.id)
  assert.equal(d.db.requests[0].state, 'approved')
})

import { eraseProfile } from '../lib/boom/account'
import { arrival, shiftTime, guestTime, validateWeek, standardWeek } from '../lib/boom/hours'
test('Opening, arrival and closing times depend on the Almaty work date', () => {
  const d = emptyTeam().db
  const z = (id: number) => branchById(d, id)
  assert.equal(guestTime(z(3), '2027-01-11', false), '10:00 – 00:00')
  assert.equal(shiftTime(z(3), '2027-01-11', false), '09:30 – 00:00')
  const early = [1, 2, 4, 5, 7, 8, 9, 10, 11, 17, 26]
  for (const branch of d.branches) {
    const normalOpen = early.includes(branch.id)
      ? '08:00'
      : [3, 13, 14].includes(branch.id)
        ? '10:00'
        : '09:00'
    for (let i = 11; i <= 17; i++) {
      const open = branch.id === 10 && i >= 16 ? '09:00' : normalOpen
      const closesAtEleven =
        [7, 8, 9, 16, 20].includes(branch.id) ||
        (branch.id === 10 && i < 16) ||
        (branch.id === 13 && i !== 15 && i !== 16)
      const close = branch.id === 14 ? '22:00' : closesAtEleven ? '23:00' : '00:00'
      assert.equal(guestTime(branch, '2027-01-' + i, false), open + ' – ' + close)
      assert.equal(shiftTime(branch, '2027-01-' + i, false), arrival(open) + ' – ' + close)
    }
  }
  assert.equal(arrival('08:15'), '07:45')
  assert.throws(() => validateWeek(Array(7).fill({ opens: '08:00', closes: '35:00' })))
})
test('Only the owner or a manager of the selected branch may confirm hours', () => {
  const d = emptyTeam()
  enroll(d, owner, profile)
  const add = (a: typeof owner, b: typeof owner, job: number) =>
    enroll(d, b, { ...profile, code: change(d, a, { kind: 'invite', b: 3, job }) })
  add(owner, manager, 10)
  add(manager, lead, 7)
  const week = standardWeek(3)!
  week[0] = { opens: '09:15', closes: '22:15' }
  assert.throws(() => change(d, lead, { kind: 'branchHours', b: 3, week }))
  assert.throws(() => change(d, manager, { kind: 'branchHours', b: 12, week }))
  change(d, manager, { kind: 'branchHours', b: 3, week })
  assert.equal(shiftTime(d.db.branches[2], '2027-01-11', false), '08:45 – 22:15')
  assert.equal(shiftTime(d.db.branches[2], '2027-01-12', false), '09:30 – 00:00')
})
test('Removing a member clears private data, reopens a pending shift and keeps the rest of the team', () => {
  const d = emptyTeam()
  const own = enroll(d, owner, profile)
  const add = (a: typeof owner, b: typeof owner, job: number, name: string) =>
    enroll(d, b, { name, consent: true, code: change(d, a, { kind: 'invite', b: 3, job }) })
  add(owner, manager, 10, 'Руководитель')
  const admin = add(manager, lead, 7, 'Администратор')
  const worker = add(lead, waiter, 0, 'Стажёр')
  const ref = change(d, lead, {
    kind: 'vacancy',
    b: 3,
    job: 0,
    day: '2030-01-18',
    memo: '',
    urgent: false,
  })
  change(d, waiter, { kind: 'apply', ref })
  change(d, lead, { kind: 'select', ref, candidate: worker.id })
  change(d, waiter, { kind: 'chat', to: admin.id, body: 'Сообщение на удаление' })
  const update = { kind: 'profile' as const, bio: '', skills: '', langs: '' }
  assert.throws(() => change(d, waiter, { ...update, name: ' ' }))
  change(d, waiter, { ...update, name: '  Участник  ' })
  assert.equal(worker.name, 'Участник')
  assert.throws(() => eraseProfile(d, waiter, own.id))
  eraseProfile(d, waiter, worker.id)
  assert.equal(d.db.requests[0].state, 'open')
  assert.equal(d.db.requests[0].chosen, '')
  for (const value of [worker.id, waiter.key, 'Стажёр', 'Участник', 'Сообщение на удаление'])
    assert(!JSON.stringify(d).includes(value))
  assert.equal(d.db.users.length, 3)
  eraseProfile(d, owner, own.id)
  assert.equal(d.db.users.length, 2)
  assert.throws(() => enroll(d, outsider, profile))
  assert.equal(enroll(d, owner, profile).job, 11)
})

import { canRecover } from '../lib/boom/recovery'
import { member as testMember } from '../lib/boom/model'
test('Recovery approval follows the department, assigned site and reporting line', () => {
  const bosses = [7, 8, 9, 10, 11].map((job) => testMember(String(job), 'Lead', job, 3))
  const expected = [7, 7, 7, 7, 8, 8, 9, 10, 10, 10, 11, undefined]
  expected.forEach((job, i) => {
    const p = testMember('target', 'Staff', i, 3)
    assert.deepEqual(
      bosses.filter((b) => canRecover(b, p)).map((b) => b.job),
      job ? [job] : [],
    )
    assert.equal(canRecover(p, p), false)
    assert.equal(canRecover(bosses[0], { ...p, base: 12 }), false)
    assert(!bosses.some((b) => canRecover(b, { ...p, active: false })))
  })
  const d = testMember('floor', 'Admin', 7, 12)
  assert.equal(canRecover(bosses[3], d), false)
  assert(canRecover({ ...bosses[3], sites: [3, 12] }, d))
  assert(!canRecover({ ...bosses[3], sites: [3, 12], active: false }, d))
})

import { readFileSync, existsSync } from 'node:fs'
import {
  directory,
  references,
  photoUrl,
  coverUrl,
  guestSlot,
  sourceUrl,
  hoursUrl,
  locationById,
  mapUrl,
} from '../lib/boom/catalog'
import { syncBranches, branchById } from '../lib/boom/model'
import { awayClock, canResume, lockDelay } from '../lib/boom/lock'
test('All 26 locations match their Coffee Boom and 2GIS sources, including weekend closures and missing galleries', () => {
  const sources = JSON.parse(readFileSync('public/art/branches/sources.json', 'utf8'))
  assert.equal(directory.length, 26)
  assert.equal(new Set(directory.map((s) => s.id)).size, 26)
  assert.equal(references.length, 4)
  assert.equal(directory.flatMap((s) => s.photos).length, 143)
  assert.deepEqual(
    directory.filter((s) => !s.photos.length).map((x) => x.id),
    [2, 26, 22, 23],
  )
  for (const site of directory) {
    const src = sources[site.id - 1]
    assert.equal(sourceUrl(site), src.source)
    assert.equal(hoursUrl(site), src.hoursSource ?? src.source)
    if (!site.infoOnly) assert.equal(mapUrl(site), src.map)
    assert(![44, 55, 75].includes(src.site))
    for (let i = 0; i < 7; i++) assert.equal(guestSlot(site, i)?.join('–') || 'closed', src.hours[i])
    assert.deepEqual(
      [...site.photos].sort(),
      Object.keys(src.photos)
        .filter((k) => k !== 'mini')
        .map(Number)
        .sort(),
    )
    for (const id of site.photos) assert(existsSync('public' + photoUrl(site.id, id)))
    if (site.photos.length) assert(existsSync('public' + coverUrl(site.id)))
  }
  assert.deepEqual(
    directory.filter((z) => z.hoursFromMap && z.slug).map((z) => z.id),
    [7, 8, 9, 10, 13, 16, 17, 18, 20],
  )
  assert.equal(locationById(21)?.phone?.slice(-4), '8999')
  assert.equal(guestSlot(references[0], 5)?.[1], '18:00')
  assert.equal(guestSlot(references[2], 6), null)
  assert.equal(guestSlot(references[3], 5), null)
})
test('Existing pilot gets only the operating Moskva, retaining assignments and manual schedules', () => {
  const data = emptyTeam(),
    p = enroll(data, owner, profile)
  const m = enroll(data, manager, {
    ...profile,
    code: change(data, owner, { kind: 'invite', job: 10, b: 3 }),
  })
  data.db.branches = data.db.branches.filter((z) => z.id < 21)
  p.sites = p.sites.filter((n) => n < 21)
  const old = standardWeek(3)!
  old[1] = { opens: '09:45', closes: '23:40' }
  data.db.branches[2].week = old
  syncBranches(data.db)
  syncBranches(data.db)
  assert.deepEqual(
    data.db.branches.map((b) => b.id),
    [...Array.from({ length: 21 }, (_, i) => i + 1), 26],
  )
  assert.equal(data.db.branches[20].name, 'Moskva Metropolitan')
  assert.deepEqual(
    p.sites,
    data.db.branches.map((b) => b.id),
  )
  assert.deepEqual(m.sites, [3])
  assert.deepEqual(data.db.branches[2].week, old)
  assert(change(data, owner, { kind: 'invite', b: 21, job: 10 }))
  for (const site of references) {
    assert.throws(() => change(data, owner, { kind: 'invite', b: site.id, job: 10 }))
    assert.throws(() => change(data, owner, { kind: 'sites', manager: m.id, sites: [site.id] }))
    assert.throws(() => change(data, owner, { kind: 'branchHours', b: site.id, week: old }))
    assert.equal(standardWeek(site.id), undefined)
  }
})
test('4YOU-1 keeps its historic shifts while 4YOU-2 schedules and approves its own cross-branch replacement', () => {
  const data = emptyTeam(),
    db = data.db
  db.today = '2030-01-01'
  const root = enroll(data, owner, profile)
  const add = (b: number, by: typeof owner, to: typeof owner, job: number) =>
    enroll(data, to, { ...profile, code: change(data, by, { kind: 'invite', b, job }) })
  db.branches = db.branches.filter((z) => z.id !== 26)
  root.sites = root.sites.filter((n) => n !== 26)
  const old = branchById(db, 4)
  old.name = 'ЖК 4YOU'
  old.week = standardWeek(4)!
  old.week[0].opens = '08:45'
  add(4, owner, manager, 10)
  add(4, manager, lead, 7)
  const worker = add(4, lead, waiter, 0)
  db.shifts.push({ id: 'existing', uid: worker.id, b: 4, job: 0, day: '2030-01-02' })
  db.logs.push('Администратор · подтверждено · 2029-12-31 · ЖК 4YOU')
  syncBranches(db)
  syncBranches(db)
  assert.equal(branchById(db, 4).name, 'ЖК 4YOU-1')
  assert.equal(branchById(db, 4).week?.[0].opens, '08:45')
  assert.equal(branchById(db, 26).name, 'ЖК 4YOU-2')
  assert.equal(branchById(db, 26).week, undefined)
  assert.equal(mapUrl(branchById(db, 4)), 'https://2gis.kz/almaty/firm/70000001054629777')
  assert.equal(mapUrl(branchById(db, 26)), 'https://2gis.kz/almaty/firm/70000001069315694')
  assert.equal(session(data, manager).db?.logs.length, 1)
  assert.throws(() => change(data, manager, { kind: 'invite', b: 26, job: 7 }))
  const admin = { key: 'admin-26', owner: false },
    second = { key: 'waiter-26', owner: false }
  add(26, owner, outsider, 10)
  assert.equal(session(data, outsider).db?.logs.length, 0)
  add(26, outsider, admin, 7)
  const local = add(26, admin, second, 0)
  const day = '2030-01-07',
    key = '26/7/2030-01'
  change(data, admin, { kind: 'assign', target: local.id, b: 26, day, on: true })
  change(data, admin, { kind: 'submit', key })
  change(data, second, { kind: 'vote', key, ok: true, body: '' })
  change(data, admin, { kind: 'publish', key })
  const posted = db.shifts.find((s) => s.b === 26)!
  const ref = change(data, second, {
    kind: 'request',
    shift: posted.id,
    sites: [4, 26],
    memo: '',
    urgent: true,
    exchange: false,
  })
  change(data, waiter, { kind: 'apply', ref })
  change(data, second, { kind: 'select', ref, candidate: worker.id })
  assert.throws(() => change(data, lead, { kind: 'decide', ref, ok: true }))
  change(data, admin, { kind: 'decide', ref, ok: true })
  assert.equal(posted.uid, worker.id)
  assert.equal(posted.b, 26)
  assert.equal(worker.base, 4)
  assert.deepEqual(db.shifts[0], { id: 'existing', uid: worker.id, b: 4, job: 0, day: '2030-01-02' })
  assert.equal(session(data, outsider).db?.logs.length, 1)
  assert.equal(session(data, manager).db?.logs.length, 1)
})
test('Ten minutes away even across suspended timers, repeated hide and immediate return', () => {
  const clock = awayClock()
  assert.equal(lockDelay, 600000)
  assert.equal(clock.show(0), 'active')
  assert(clock.hide(100))
  assert(!clock.hide(1000))
  assert.equal(clock.show(100 + 599999), 'resume')
  assert(clock.hide(800000))
  assert.equal(clock.expired(1399999), false)
  assert.equal(clock.show(1400000), 'lock')
  clock.hide(1500000)
  assert(clock.expired(2300000))
  assert.equal(clock.show(2300000), 'lock')
  assert(canResume(600000, 599999))
  assert(!canResume(600000, 600000))
  assert(!canResume(NaN, 0))
  assert(!canResume(1600000, 0))
})
