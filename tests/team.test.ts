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
    kind: 'vacancy', b: 3, job: 0, day: '2030-01-15', memo: '', urgent: false,
  })
  change(d, waiter, { kind: 'apply', ref })
  change(d, lead, { kind: 'select', ref, candidate: w.id })
  assert.throws(() => change(d, outsider, { kind: 'decide', ref, ok: true }))
  change(d, lead, { kind: 'decide', ref, ok: true })
  assert.equal(d.db.shifts[0].uid, w.id)
  assert.equal(d.db.requests[0].state, 'approved')
})
