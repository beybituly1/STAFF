// Integration check against a disposable, local-only D1 preview. No external requests.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
const base = 'http://127.0.0.1:4191'
function browser() {
  const jar = new Map()
  return async (op, params = {}, expect = 200) => {
    const bootstrap = op === 'test-owner'
    const res = await fetch(base + (bootstrap ? '/signin-with-chatgpt?return_to=%2F' : '/api/team'), {
      redirect: 'manual',
      method: bootstrap ? 'GET' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Staff-Client': 'mobile-v1',
        Origin: base,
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
    assert.equal(res.status, expect, op + ' ' + (json.error || 'unexpected status') + ' ' + res.status)
    return json
  }
}
const owner = browser(),
  phone = browser(),
  other = browser()
const form = {
  password: randomUUID(),
  phone: '+7 (700) ' + Math.floor(Math.random() * 9000000 + 1000000),
  consent: true,
  name: 'Тест',
}
assert.equal((await phone('entry')).screen, 'login')
await phone('state', {}, 401)
await phone('register', { ...form, owner: true, job: 11 }, 400)
await owner('test-owner')
let state = await owner('entry', { legacy: true })
if (state.screen) state = await owner('register', { ...form, phone: '+77000000000', legacy: true })
assert.equal(state.db.users.find((p) => p.id === state.id).job, 11)
console.log('OK — owner carryover, no anonymous roster or role claim')
async function invite() {
  state = await owner('state')
  return (
    await owner('action', {
      account: state.id,
      revision: state.db.revision,
      command: { kind: 'invite', b: 3, job: 10 },
    })
  ).result
}
const code = await invite()
const manager = await phone('register', { ...form, code, job: 11, owner: true })
assert.equal(manager.db.users.find((p) => p.id === manager.id).job, 10)
assert(!JSON.stringify(manager).includes(form.password))
assert(!JSON.stringify(manager).includes(form.phone))
await other('register', { ...form, code }, 400)
const next = await invite()
await other('register', { ...form, code: next }, 400)
assert((await owner('state')).db.invites.some((i) => i.code === next && !i.used))
assert.equal((await phone('state')).id, manager.id)
console.log('OK — registration, single use, duplicate phone rolls back invite and role')
const pin = '426819'
await phone('setPin', { pin })
await phone('lock')
await phone('state', {}, 401)
assert.equal((await phone('entry')).pin, true)
await other('unlock', { pin }, 400)
await phone('unlock', { pin: '456789' }, 400)
assert.equal((await phone('unlock', { pin })).id, manager.id)
await phone('setPin', { pin }, 400)
await phone('lock')
for (let i = 0; i < 5; i++) await phone('unlock', { pin: '111111' }, 400)
assert.equal((await phone('entry')).pin, false)
await phone('unlock', { pin }, 400)
console.log('OK — device PIN, lock, attempt limit and sign out')
await phone('login', { phone: form.phone, password: 'different' }, 400)
const password = { phone: form.phone.replace('+7', '8'), password: form.password }
assert.equal((await other('login', password)).id, manager.id)
const start = await other('addKeyBegin')
assert.equal(start.options.authenticatorSelection.userVerification, 'required')
const key = await phone('keyBegin')
assert.equal(key.options.userVerification, 'required')
await other('logout')
await other('state', {}, 401)
console.log('OK — password from another browser, WebAuthn options and logout')
