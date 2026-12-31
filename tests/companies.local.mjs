// Integration check against a disposable, local-only D1 preview. No external requests.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
const base = 'http://127.0.0.1:4191'
function browser() {
  const jar = new Map()
  let view = ''
  return async (op, params = {}, expect = 200) => {
    if (op === 'background') {
      view = ''
      return
    }
    const bootstrap = op === 'test-owner'
    const res = await fetch(base + (bootstrap ? '/signin-with-chatgpt?return_to=%2F' : '/api/team'), {
      redirect: 'manual',
      method: bootstrap ? 'GET' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Staff-Client': 'mobile-v1',
        Origin: base,
        ...(view ? { 'X-Staff-View': view } : {}),
        cookie: [...jar].map(([k, v]) => k + '=' + v).join('; '),
      },
      body: bootstrap ? undefined : JSON.stringify({ op, ...params }),
    })
    for (const cookie of res.headers.getSetCookie()) {
      const [k, v] = cookie.split(';')[0].split('=')
      if (v) jar.set(k, v)
      else jar.delete(k)
    }
    if (bootstrap) {
      assert.equal(res.status, 302)
      return
    }
    const json = await res.json()
    if (typeof json.unlockKey === 'string') view = json.unlockKey
    assert.equal(res.status, expect, op + ' ' + (json.error || 'unexpected status') + ' ' + res.status)
    return json
  }
}
// Run against a disposable local database only. This resets the test owner password.
// Workspace expiration is simulated on just the workspace created in this run.
import { DatabaseSync } from 'node:sqlite'
import { globSync } from 'node:fs'
const file = globSync('.wrangler/state/v3/d1/*/*.sqlite').find((p) => !p.endsWith('metadata.sqlite'))
assert(file)
const createForm = (name) => ({
  name,
  password: randomUUID(),
  phone: '+7701' + Math.floor(Math.random() * 9000000 + 1000000),
  consent: true,
})
const details = {
  company: 'Dala Coffee',
  sector: 'Кофейня',
  city: 'Алматы',
  branch: 'Абая',
  address: 'Абая 21',
  opens: '08:00',
  closes: '23:00',
}
const a = browser(),
  b = browser(),
  manager = browser(),
  admin = browser(),
  worker = browser(),
  root = browser(),
  anon = browser()
const first = createForm('Алия'),
  second = createForm('Роман'),
  workerForm = createForm('Тимур')
const A = await a('registerCompany', { ...first, details })
const B = await b('registerCompany', {
  ...second,
  details: { ...details, company: 'Аул', branch: 'Мира' },
})
const x = A.db.company.id,
  y = B.db.company.id
const dayMs = 86400000
assert.notEqual(x, y)
assert.equal(A.db.company.until - A.db.company.started, 14 * dayMs)
assert.equal(A.db.users.length, 1)
assert.equal(A.db.branches.length, 1)
assert.equal(A.db.users[0].job, 11)
assert.equal(A.db.branches[0].week[0].opens, details.opens)
assert.equal(A.backupCode.length, 24)
await a('state', { workspace: y }, 403)
await b('state', { workspace: 1 }, 403)
await b('switchCompany', { companyId: x }, 400)
await b('licenses', { account: B.id }, 400)
await a('extendCompany', { companyId: x, days: 30, account: A.id, password: first.password }, 400)
assert.deepEqual(
  (await a('companies')).companies.map((c) => c.id),
  [x],
)
const act = async (api, workspace, command, status = 200) => {
  const current = await api('state', { workspace })
  return api(
    'action',
    { workspace, account: current.id, revision: current.db.revision, command },
    status,
  )
}
const inv = async (api, job, id = x) => (await act(api, id, { kind: 'invite', b: 1001, job })).result
const extra = await act(a, x, { kind: 'addBranch', place: { ...details, branch: 'Достык' } })
assert.equal(extra.db.branches.length, 2)
assert.deepEqual(extra.db.users[0].sites, [1001, 1002])
assert.equal((await b('state')).db.branches.length, 1)
const code = await inv(a, 10)
assert.equal(code.length, 28)
await anon('register', { ...second, code }, 400)
const M = await manager('register', { ...createForm('Мадина'), code })
assert.equal(M.db.company.id, x)
await anon('register', { ...createForm('Олег'), code }, 400)
await act(manager, x, { kind: 'addBranch', place: { ...details, branch: 'Новая' } }, 400)
const lead = await admin('register', { ...createForm('Айжан'), code: await inv(manager, 7) })
const staff = await worker('register', { ...workerForm, code: await inv(admin, 0) })
const day = staff.db.today,
  key = '1001/7/' + day.slice(0, 7)
await act(admin, x, { kind: 'assign', b: 1001, day, target: staff.id, on: true })
await act(admin, x, { kind: 'submit', key })
await act(worker, x, { kind: 'vote', key, ok: true, body: '' })
await act(admin, x, { kind: 'publish', key })
assert.equal((await worker('state')).db.shifts[0].uid, staff.id)
await act(worker, x, { kind: 'chat', to: lead.id, body: 'Только для своей команды' })
const isolated = await b('state')
assert.equal(isolated.db.shifts.length, 0)
assert.equal(isolated.db.messages.length, 0)
assert.equal(isolated.db.users.length, 1)
await anon('requestReset', { phone: workerForm.phone })
assert.equal((await admin('resetList', { account: lead.id })).requests.length, 1)
const backup = await worker('joinCompany', {
  name: workerForm.name,
  code: await inv(b, 10, y),
  password: workerForm.password,
  consent: true,
})
assert.equal(backup.db.company.id, y)
assert.equal(backup.db.messages.length, 0)
assert.equal((await worker('switchCompany', { companyId: x })).db.shifts.length, 1)
await anon('requestReset', { phone: workerForm.phone })
assert.equal((await admin('resetList', { account: lead.id })).requests.length, 0)
assert.deepEqual(
  (await worker('companies')).companies.map((c) => c.id),
  [x, y],
)
console.log(
  'OK — self-registration, role chain, isolated schedules, messages, branch lists, invitations and recovery',
)
const third = await b('createCompany', {
  name: second.name,
  password: second.password,
  consent: true,
  details: { ...details, company: 'Bakery' },
})
assert.equal(third.db.users.length, 1)
assert.notEqual(third.db.company.id, y)
const unused = await inv(a, 10)
const sql = new DatabaseSync(file)
const until = Date.now() - dayMs
const expired = sql
  .prepare(
    "UPDATE workspace SET payload=json_set(payload,'$.db.company.until',?) WHERE id=? AND json_extract(payload,'$.db.company.name')=?",
  )
  .run(until, x, details.company)
assert.equal(expired.changes, 1)
sql.close()
assert.equal((await worker('state', { workspace: x })).db.shifts[0].uid, staff.id)
await act(worker, x, { kind: 'chat', to: lead.id, body: 'Тест' }, 400)
await act(a, x, { kind: 'invite', job: 10, b: 1001 }, 400)
await anon('register', { ...createForm('Дима'), code: unused }, 400)
await root('test-owner')
let pilot = await root('entry', { legacy: true })
if (pilot.screen) pilot = await root('register', { ...createForm('Тест'), legacy: true })
assert.equal(pilot.db.company, undefined)
const ticket = await root('entry', { legacy: true, recover: true })
const password = randomUUID(),
  account = pilot.id
await root('ownerReset', { account, ticket: ticket.ticket, password })
await root('entry', { legacy: true })
await root('state', { workspace: x }, 403)
const licenses = (await root('licenses', { account })).companies
assert(licenses.some((l) => l.id === x && l.until === until))
assert(!licenses.some((l) => l.id === 1))
assert.deepEqual(Object.keys(licenses[0]).sort(), ['city', 'id', 'name', 'started', 'until'])
const renewal = { account, companyId: x, until, days: 30, password }
await root('extendCompany', { ...renewal, password: randomUUID() }, 400)
const renewed = await root('extendCompany', renewal)
assert(Math.abs(renewed.until - Date.now() - 30 * dayMs) < 60000)
await root('extendCompany', renewal, 400)
const paid = await root('extendCompany', { ...renewal, until: renewed.until, days: 14 })
assert.equal(paid.until, renewed.until + 14 * dayMs)
await act(worker, x, { kind: 'chat', to: lead.id, body: 'После продления' })
console.log('OK — pilot continuity, read-only expiration, metadata-only owner list and manual renewal')
const recover = { phone: workerForm.phone, password: randomUUID(), code: backup.backupCode }
await anon('restoreBackup', recover)
await anon('restoreBackup', recover, 400)
await worker('state', { workspace: x }, 401)
await anon('login', recover)
assert.equal((await anon('companies')).companies.length, 2)
const erase = { workspace: x, account: staff.id, password: recover.password, confirm: true }
await anon('deleteAccount', erase, 400)
await anon('deleteAccount', { ...erase, allCompanies: 2 })
for (const [api, workspace] of [
  [a, x],
  [b, y],
]) {
  const data = await api('state', { workspace })
  assert(!data.db.users.some((u) => u.id === staff.id || u.id === backup.id))
}
console.log('OK — one-use recovery and account deletion across memberships')
