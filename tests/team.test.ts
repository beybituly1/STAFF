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
  const z = (id: number) => d.branches[id - 1]
  assert.equal(guestTime(z(3), '2027-01-11', false), '10:00 – 00:00')
  assert.equal(shiftTime(z(3), '2027-01-11', false), '09:30 – 00:00')
  const early = [1, 2, 4, 5, 11, 16, 18]
  for (const branch of d.branches) {
    const open = early.includes(branch.id)
      ? '08:00'
      : [3, 13, 14].includes(branch.id)
        ? '10:00'
        : '09:00'
    const close = branch.id === 14 ? '22:00' : '00:00'
    for (let i = 11; i <= 17; i++) {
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
import { directory, references, photoUrl, coverUrl, guestSlot, sourceUrl } from '../lib/boom/catalog'
import { syncBranches } from '../lib/boom/model'
import { awayClock, canResume, lockDelay } from '../lib/boom/lock'
test('All 25 pages match the dated Coffee Boom source snapshot, including weekend closures and missing galleries', () => {
  const sources = JSON.parse(readFileSync('public/art/branches/sources.json', 'utf8'))
  assert.equal(directory.length, 25)
  assert.equal(references.length, 4)
  assert.equal(directory.flatMap((s) => s.photos).length, 143)
  assert.deepEqual(
    directory.filter((s) => !s.photos.length).map((x) => x.id),
    [2, 22, 23],
  )
  for (const site of directory) {
    const src = sources[site.id - 1]
    assert.equal(sourceUrl(site), src.source)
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
  assert.equal(directory[20].phone?.slice(-4), '8999')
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
  data.db.branches.pop()
  p.sites.pop()
  const old = standardWeek(3)!
  old[1] = { opens: '09:45', closes: '23:40' }
  data.db.branches[2].week = old
  syncBranches(data.db)
  syncBranches(data.db)
  assert.deepEqual(
    data.db.branches.map((b) => b.id),
    Array.from({ length: 21 }, (_, i) => i + 1),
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
