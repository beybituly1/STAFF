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
assert.equal((await phone('security')).pin, true)
await phone('background')
await phone('state', {}, 401)
assert.equal((await phone('entry')).pin, true)
assert.equal((await phone('unlock', { pin })).id, manager.id)
assert.equal((await phone('security')).fresh, false)
await phone('confirmPassword', { account: manager.id, password: 'wrong' }, 400)
await phone('confirmPassword', { account: manager.id, password: form.password })
assert.equal((await phone('security')).fresh, true)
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

await phone('login', password)
await phone('setPin', { pin })
await other('login', password)
const me = await other('state')
const renamed = await other('action', {
  account: me.id,
  revision: me.db.revision,
  command: { kind: 'profile', name: 'Айдана', bio: '', langs: '', skills: '' },
})
assert.equal(renamed.db.users.find((u) => u.id === me.id).name, 'Айдана')
assert.equal((await owner('state')).db.users.find((u) => u.id === me.id).name, 'Айдана')
const deletion = { account: me.id, password: form.password, confirm: true }
await other('deleteAccount', { ...deletion, account: state.id }, 400)
await other('deleteAccount', { ...deletion, confirm: false }, 400)
await other('deleteAccount', { ...deletion, password: 'no' }, 400)
assert.equal((await phone('state')).id, me.id)
assert.equal((await other('deleteAccount', deletion)).deleted, true)
await phone('state', {}, 401)
await phone('unlock', { pin }, 400)
await other('login', password, 400)
const keep = await owner('state')
assert(!keep.db.users.some((u) => u.id === me.id))
assert.equal(keep.id, state.id)
const again = await phone('register', { ...form, code: next })
assert.notEqual(again.id, me.id)
console.log(
  'OK — lock on resume, password confirmation, rename, self-deletion, device revocation and new registration',
)
