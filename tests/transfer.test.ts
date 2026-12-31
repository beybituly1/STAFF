import assert from 'node:assert/strict'
import { test } from 'node:test'
import { change, emptyTeam, enroll, isPlatform, session } from '../lib/boom/team'
import { finishCoffee } from '../lib/boom/transfer'

const platform = { key: 'id_first', owner: true }
const recipient = { key: 'phone_other', owner: false }
function setup() {
  const d = emptyTeam()
  const current = enroll(d, platform, { name: 'Главный', consent: true })
  const code = change(d, platform, { kind: 'invite', job: 10, b: 3 })
  const existing = enroll(d, recipient, { name: 'Дана', consent: true, code })
  const candidate = {
    key: recipient.key,
    name: 'Дана',
    existing: { memberId: existing.id, companies: '[1]', previous: null },
  }
  return { d, current, existing, candidate }
}
test('Existing manager keeps their identity, without inheriting platform control', () => {
  const { d, current, existing, candidate } = setup()
  const invite = change(d, platform, { kind: 'invite', job: 10, b: 3 })
  assert.throws(() => finishCoffee(d, recipient, candidate))
  finishCoffee(d, platform, candidate)
  assert.equal(d.db.users.length, 2)
  assert.equal(existing.job, 11)
  assert.equal(current.job, 0)
  assert.equal(current.base, 3)
  assert.deepEqual(current.sites, [3])
  assert.equal(isPlatform(d, { ...platform, owner: false }), true)
  assert.equal(isPlatform(d, recipient), false)
  assert.equal(
    d.db.invites.some((i) => i.code === invite),
    false,
  )
  assert.throws(() => finishCoffee(d, platform, candidate))
  assert.throws(() => change(d, platform, { kind: 'invite', job: 10, b: 3 }))
  assert.ok(change(d, recipient, { kind: 'invite', job: 10, b: 3 }))
  assert.equal(JSON.stringify(session(d, recipient)).includes(platform.key), false)
})
test('New assignment or a changed recipient prevents handover', () => {
  const { d, current, existing, candidate } = setup()
  assert.throws(() => finishCoffee(d, platform, { ...candidate, existing: undefined }))
  d.db.shifts.push({ id: 'new', b: 3, job: 0, uid: existing.id, day: d.db.today! })
  assert.throws(() => finishCoffee(d, platform, candidate), /предстоящие смены/)
  assert.equal(current.job, 11)
  assert.equal(existing.job, 10)
  assert.equal(d.transfer, undefined)
})
