import { test } from 'node:test'
import assert from 'node:assert/strict'
import { companyInfo, appendBranch, daysLeft, dayMs, inviteWorkspace } from '../lib/boom/company'
import { change, emptyTeam, enroll, session } from '../lib/boom/team'
import { syncBranches } from '../lib/boom/model'
import { shiftTime } from '../lib/boom/hours'

const owner = { key: 'phone_owner', owner: true }
const applicant = { key: 'phone_manager', owner: false }
const input = {
  company: 'Dala Coffee',
  city: 'Алматы',
  sector: 'Кофейня',
  branch: 'Достык',
  address: 'Достык 10',
  opens: '08:00',
  closes: '23:00',
}
const name = { name: 'Алия Садыкова', consent: true }

test('Access lasts exactly 14 days from company creation', () => {
  const start = Date.UTC(2026, 11, 28, 17, 20)
  const c = companyInfo(input, 2, start)
  assert.equal(c.until, start + 14 * dayMs)
  assert.equal(daysLeft(c.until, start), 14)
  assert.equal(daysLeft(c.until, c.until - 1), 1)
  assert.equal(daysLeft(c.until, c.until), 0)
  assert.equal(daysLeft(c.until, c.until + dayMs), 0)
  assert.throws(() => companyInfo({ ...input, company: 'Coffee Boom' }, 2))
  assert.throws(() => companyInfo(input, 1))
  assert.throws(() => companyInfo({ ...input, city: ' ' }, 3))
})
test('Company branches keep their own hours, owner rights and unique names after refresh', () => {
  const team = emptyTeam()
  team.db.company = companyInfo(input, 3)
  team.db.branches = []
  const base = appendBranch(team.db, input)
  const p = enroll(team, owner, name)
  assert.equal(p.name, name.name)
  assert.equal(p.base, base)
  assert.throws(() => appendBranch(team.db, { ...input, branch: ' ДОСТЫК ' }))
  assert.throws(() => appendBranch(team.db, { ...input, branch: 'Арбат', opens: '24:30' }))
  const next = Number(
    change(team, owner, { kind: 'addBranch', place: { ...input, branch: 'Арбат', opens: '09:00' } }),
  )
  syncBranches(team.db)
  assert.equal(team.db.branches.length, 2)
  assert.deepEqual(p.sites, [base, next])
  assert.equal(shiftTime(team.db.branches[0], '2027-01-01', false), '07:30 – 23:00')
  assert.equal(shiftTime(team.db.branches[1], '2027-01-01', false), '08:30 – 23:00')
  const code = change(team, owner, { kind: 'invite', job: 10, b: next })
  const person = enroll(team, applicant, { ...name, name: 'Айбек', code })
  assert.deepEqual(person.sites, [next])
  assert.throws(() =>
    change(team, applicant, { kind: 'addBranch', place: { ...input, branch: 'Тест' } }),
  )
  assert.equal(session(team, applicant).db?.company?.id, 3)
})
test('Legacy invitation codes remain usable, other codes identify only their intended company', () => {
  const pilot = emptyTeam()
  enroll(pilot, owner, name)
  const old = change(pilot, owner, { kind: 'invite', b: 3, job: 10 })
  assert.equal(inviteWorkspace(old), 1)
  for (const id of [2, 2147483649, 4294967295]) {
    const team = emptyTeam()
    team.db.company = companyInfo(input, id)
    team.db.branches = []
    const b = appendBranch(team.db, input)
    enroll(team, owner, name)
    const code = change(team, owner, { kind: 'invite', b, job: 10 })
    assert.equal(inviteWorkspace(code.toLowerCase().match(/.{4}/g)?.join('-')), id)
    assert.throws(() => enroll(team, applicant, { ...name, code: old }))
    assert.throws(() => enroll(pilot, applicant, { ...name, code }))
  }
  assert.throws(() => inviteWorkspace('00000001' + old))
  assert.throws(() => inviteWorkspace(undefined))
})
