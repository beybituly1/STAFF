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
assert.deepEqual(
  state.db.branches.filter((b) => b.name.includes('4YOU')).map((b) => [b.id, b.name]),
  [
    [4, 'ЖК 4YOU-1'],
    [26, 'ЖК 4YOU-2'],
  ],
)
assert.equal(state.db.branches.length, 22)
console.log('OK — owner carryover, two 4YOU sites, no anonymous roster or role claim')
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
const pin = '4268'
for (const invalid of ['426819', '426', '1234', '4321', '2222'])
  await phone('setPin', { pin: invalid }, 400)
await phone('setPin', { pin })
assert.equal((await phone('security')).pin, true)
await phone('pause')
await phone('resume')
await phone('background')
await phone('state', {}, 401)
const recent = await phone('entry')
assert.equal(recent.pin, true)
assert.equal(recent.pinLength, 4)
assert.equal(recent.id, manager.id)
assert.equal((await phone('state')).id, manager.id)
await phone('lock')
assert.equal((await phone('entry')).screen, 'login')
assert.equal((await phone('unlock', { pin })).id, manager.id)
assert.equal((await phone('security')).fresh, false)
await phone('confirmPassword', { account: manager.id, password: 'wrong' }, 400)
await phone('confirmPassword', { account: manager.id, password: form.password })
assert.equal((await phone('security')).fresh, true)
await phone('lock')
await phone('state', {}, 401)
assert.equal((await phone('entry')).pin, true)
await other('unlock', { pin }, 400)
await phone('unlock', { pin: '4567' }, 400)
assert.equal((await phone('unlock', { pin })).id, manager.id)
await phone('setPin', { pin }, 400)
await phone('lock')
for (let i = 0; i < 5; i++) await phone('unlock', { pin: '1111' }, 400)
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
assert.equal(key.options.allowCredentials, undefined)
await phone('quickKeyBegin', {}, 400)
await phone('quickKeyLogin', { ticket: key.ticket, response: {} }, 400)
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
  'OK — ten-minute resume and manual lock, password confirmation, rename, self-deletion, device revocation and new registration',
)

// Recovery exercises only the disposable local identities.
const resetter = browser(),
  oldSession = browser(),
  newPassword = randomUUID()
const via = await owner('entry', { legacy: true, recover: true })
assert.equal(via.screen, 'ownerReset')
assert.equal(via.account, state.id)
const ownerInput = { account: via.account, ticket: via.ticket, password: newPassword }
await resetter('ownerReset', ownerInput, 400)
await owner('ownerReset', { ...ownerInput, ticket: randomUUID() }, 400)
await owner('ownerReset', { ...ownerInput, account: again.id }, 400)
await owner('ownerReset', { ...ownerInput, password: 'short' }, 400)
await oldSession('test-owner')
assert.equal((await oldSession('entry', { legacy: true })).id, via.account)
assert.equal((await owner('ownerReset', ownerInput)).updated, true)
await owner('ownerReset', ownerInput, 400)
await oldSession('state', {}, 401)
assert.equal((await owner('login', { phone: '+77000000000', password: newPassword })).id, via.account)
assert.equal((await phone('state')).id, again.id)
console.log(
  'OK — only linked owner may reset via ChatGPT, prior sessions invalid, same owner profile retained',
)

const target = again.id,
  account = via.account
const pending = async () => (await owner('resetList', { account })).requests.find((r) => r.id === target)
const accepted = await resetter('requestReset', { phone: form.phone })
assert.deepEqual(accepted, { accepted: true })
assert.deepEqual(await resetter('requestReset', { phone: '+77000000000' }), accepted)
assert.deepEqual(await resetter('requestReset', { phone: '+77000000009' }), accepted)
await resetter('resetList', { account }, 401)
const request = (await pending()).request
const review = { account, target, request, verified: true }
await owner('reviewReset', { ...review, verified: false }, 400)
await phone('reviewReset', { ...review, account: target }, 400)
await owner('reviewReset', { ...review, request: randomUUID() }, 400)
await owner('reviewReset', { ...review, reject: true })
assert.equal(await pending(), undefined)
await resetter('requestReset', { phone: form.phone })
review.request = (await pending()).request
const issued = await owner('reviewReset', review)
assert.match(issued.code, /^[0-9]{8}$/)
assert.ok(issued.expires > Date.now() + 9 * 60000 && issued.expires <= Date.now() + 10 * 60000)
await owner('reviewReset', review, 400)
const params = { phone: form.phone, code: issued.code, password: randomUUID() }
const wrong = issued.code === '00000000' ? '00000001' : '00000000'
for (let i = 0; i < 5; i++) await resetter('finishReset', { ...params, code: wrong }, 400)
await resetter('finishReset', params, 400)
assert.equal(await pending(), undefined)
await resetter('requestReset', { phone: form.phone })
review.request = (await pending()).request
const ok = await owner('reviewReset', review)
params.code = ok.code
assert.equal((await pending()).issued, true)
assert.ok(!JSON.stringify(await pending()).includes('"code"'))
await resetter('requestReset', { phone: form.phone })
await resetter('finishReset', { ...params, phone: '+77000000000' }, 400)
await phone('setPin', { pin })
await other('login', password)
assert.equal((await resetter('finishReset', params)).updated, true)
await resetter('finishReset', params, 400)
await phone('state', {}, 401)
await other('state', {}, 401)
await phone('unlock', { pin }, 400)
await other('login', password, 400)
assert.equal((await resetter('login', params)).id, target)
assert.equal(await pending(), undefined)
assert.equal((await owner('state')).id, account)
console.log(
  'OK — manager request, role checks, cancel, confirmation, code expiry window, attempt cap, one-time use and session revocation',
)
const replacement = randomUUID()
await resetter('changePassword', { account: target, current: form.password, password: replacement }, 400)
await resetter('changePassword', { account: target, current: params.password, password: replacement })
await resetter('state', {}, 401)
assert.equal((await other('login', { phone: form.phone, password: replacement })).id, target)
console.log('OK — changing a known password requires the old password and retains the same profile')
