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
  for (const id of [9, 10]) {
    assert.equal(shiftTime(z(id), '2027-01-08', false), '07:30 – 23:00')
    assert.equal(shiftTime(z(id), '2027-01-09', false), '08:30 – 00:00')
  }
  assert.equal(shiftTime(z(13), '2027-01-08', false), '09:30 – 00:00')
  assert.equal(shiftTime(z(13), '2027-01-10', false), '09:30 – 23:00')
  assert.equal(shiftTime(z(20), '2027-01-09', false), '08:30 – 01:00')
  assert.equal(shiftTime(z(18), '2027-01-09', false), 'Время уточняется')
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
