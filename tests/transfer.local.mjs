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
// This is a one-time change. Only exercise it on an explicitly disposable LOCAL copy.
assert(process.env.STAFF_DISPOSABLE_TEST === 'yes' && process.cwd().endsWith('/staff-transfer-local'))
const from = browser(),
  recipient = browser(),
  outsider = browser(),
  recover = browser()
await from('test-owner')
const orig = await from('entry', { legacy: true })
assert(orig.platform)
const account = orig.id
const ticket = await from('entry', { legacy: true, recover: true })
const password = randomUUID()
await from('ownerReset', { account, password, ticket: ticket.ticket })
await from('entry', { legacy: true })
const action = async (client, command, status = 200) => {
  const state = await client('state')
  return client('action', { account: state.id, revision: state.db.revision, command }, status)
}
const form = (name) => ({
  phone: '+7703' + Math.floor(Math.random() * 9000000 + 1000000),
  name,
  consent: true,
  password: randomUUID(),
})
const admin = browser(),
  manager = browser()
const managerInvite = await action(from, { kind: 'invite', b: 3, job: 10 })
const m = await manager('register', { ...form('Бауржан'), code: managerInvite.result })
const admInvite = await action(manager, { kind: 'invite', b: 3, job: 7 })
const adm = await admin('register', { ...form('Ирина'), code: admInvite.result })
assert(!m.platform)
await manager('coffeeStart', { account: m.id, password, phone: form('Недоступно').phone }, 400)
await manager('privateCode', { account: m.id, password }, 400)
await from('privateCode', { account, password: randomUUID() }, 400)
const first = (await from('privateCode', { account, password })).code
assert.equal(first.length, 8)
const fresh = browser()
await fresh('test-owner')
assert.equal((await fresh('entry', { legacy: true })).screen, 'private')
await fresh('privateUnlock', { code: first })
const secret = (await from('privateCode', { account, password })).code
assert.equal((await fresh('entry', { legacy: true })).screen, 'private')
await fresh('privateUnlock', { code: first }, 400)
await fresh('privateUnlock', { code: secret })
assert.equal((await fresh('entry', { legacy: true })).id, account)
assert.equal((await fresh('entry', { legacy: true, recover: true })).screen, 'private')
await outsider('privateUnlock', { code: secret })
await outsider('entry', { legacy: true }, 400)
assert.equal((await outsider('entry')).screen, 'login')
console.log(
  'OK — owner-only setup, hidden entry, rotation, one-use check and separate identity verification',
)
const next = form('Алия Садыкова')
const start = { account, password, phone: next.phone }
await from('coffeeStart', { ...start, password: randomUUID() }, 400)
const create = () => from('coffeeStart', start)
const one = await create()
await from('coffeeStart', start, 400)
await from('coffeeCancel', { account, requestId: one.pending.requestId })
await recipient('claimCoffee', { ...next, code: one.invitation }, 400)
const two = await create()
const requestId = two.pending.requestId
const claim = { ...next, code: two.invitation }
await recipient('claimCoffee', { ...claim, phone: form('Другой').phone }, 400)
const results = await recipient('claimCoffee', claim)
assert(!results.db && !results.id)
await outsider('claimCoffee', claim, 400)
await recipient('login', next, 400)
await recipient('state', {}, 401)
const status = await from('coffeeStatus', { account })
assert.equal(status.pending.recipient, next.name)
assert.deepEqual(Object.keys(status.pending).sort(), ['expires', 'recipient', 'requestId', 'tail'])
const verify = { account, password, requestId, answer: results.receipt, confirmed: true }
await from('coffeeConfirm', { ...verify, confirmed: false }, 400)
await from('coffeeConfirm', { ...verify, password: randomUUID() }, 400)
await from('coffeeConfirm', { ...verify, answer: '999999999' }, 400)
assert.equal((await from('state')).db.users.find((x) => x.id === account).job, 11)
const old = await from('state')
assert(!JSON.stringify(old).includes(two.invitation))
assert(!JSON.stringify(old).includes(secret))
console.log('OK — cancel, phone match, no access while waiting, no replay, outgoing owner confirmation')
const done = await from('coffeeConfirm', verify)
assert(done.platform)
assert.equal(done.id, account)
const me = done.db.users.find((p) => p.id === account)
assert.deepEqual([me.job, me.base, me.sites], [0, 3, [3]])
assert.equal(done.db.branches.find((b) => b.id === me.base).name, 'MEGA Alma-Ata')
assert.equal(done.db.invites.length, 0)
await from('coffeeConfirm', verify, 400)
await from('coffeeStart', start, 400)
await action(from, { kind: 'invite', b: 3, job: 10 }, 400)
await action(from, { kind: 'ready', on: false })
assert((await from('licenses', { account })).companies)
const r = await recipient('login', next)
assert(!r.platform)
assert.equal(r.db.users.filter((x) => x.job === 11).length, 1)
assert.equal(r.db.users.find((p) => p.job === 11).id, r.id)
assert.equal(r.db.users.find((p) => p.id === r.id).sites.length, old.db.branches.length)
assert.deepEqual(r.db.branches, old.db.branches)
assert(old.db.users.every((u) => r.db.users.some((s) => s.id === u.id)))
await recipient('licenses', { account: r.id }, 400)
await recipient('privateCode', { account: r.id, password: next.password }, 400)
await recipient('coffeeStart', { account: r.id, phone: start.phone, password: next.password }, 400)
await action(recipient, { kind: 'invite', b: 3, job: 10 })
await recover('requestReset', { phone: '+77000000000' })
assert(!(await admin('resetList', { account: adm.id })).requests.some((x) => x.id === account))
await fresh('privateUnlock', { code: secret })
const recovery = await fresh('entry', { legacy: true, recover: true })
assert.equal(recovery.account, account)
await fresh('ownerReset', { account, password: randomUUID(), ticket: recovery.ticket })
await fresh('privateUnlock', { code: secret })
const restored = await fresh('entry', { legacy: true })
assert(restored.platform)
assert.equal(restored.db.users.find((u) => u.id === account).job, 0)
await recover('restoreBackup', { phone: next.phone, code: results.backup, password: randomUUID() })
console.log('OK — 1 network owner, waiter in MEGA, original owner retains STAFF, recovery separated')
