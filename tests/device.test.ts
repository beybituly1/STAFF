import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { isoCBOR } from '@simplewebauthn/server/helpers'
import { passkeys } from '../lib/boom/passkeys'
import { credentials } from '../lib/boom/access'

// Exercise the actual credential queries using a disposable in-memory SQLite database.
// The simulated time is scoped to this test process and never reaches a live service.
function memoryDb() {
  const sql = new DatabaseSync(':memory:')
  const migration = readdirSync('drizzle').find((n) => n.startsWith('0001_') && n.endsWith('.sql'))!
  sql.exec(readFileSync('drizzle/' + migration, 'utf8'))
  const db = {
    prepare(stmt: string) {
      const q = sql.prepare(stmt)
      return {
        bind(...args: SQLInputValue[]) {
          return {
            first: (field?: string) => {
              const row = q.get(...args)
              return (field ? row?.[field] : row) ?? null
            },
            run: () => ({ meta: q.run(...args) }),
          }
        },
      }
    },
    batch: (statements: { run: () => unknown }[]) => statements.map((s) => s.run()),
  } as unknown as D1Database
  return { sql, db }
}

test('Server time governs timed unlock, and a legacy six-digit PIN has no four-digit shortcut', async () => {
  const { sql, db } = memoryDb()
  const original = Date.now
  let now = original()
  const session = 'd'.repeat(64),
    pin = 'f'.repeat(64)
  const client = (view = '') =>
    credentials(
      db,
      'test-only',
      new Request('http://127.0.0.1/api/team', {
        headers: { cookie: 'sb_dev_session=' + session + '; sb_dev_pin=' + pin, 'x-staff-view': view },
      }),
    )
  try {
    Date.now = () => now
    const auth = client()
    const key = await auth.digest(session)
    const pinKey = await auth.digest(pin)
    sql.prepare("INSERT INTO staff_login VALUES ('test','test','test')").run()
    const insert = sql.prepare(
      "INSERT INTO staff_grant(digest,actor,kind,expires,proof) VALUES (?,'test',?,?,?)",
    )
    insert.run(key, 'session', now + 43200000, 'fresh')
    insert.run(pinKey, 'pin', now + 43200000, 'old.' + (await auth.sign('pin:test:old:371842')))
    assert.equal((await auth.devices('test')).pinLength, 6)
    await assert.rejects(client().pinLogin('3718'))
    assert.equal(await client().pinLogin('371842'), 'test')
    await auth.setPin('6873')
    const response = auth.send({})
    const nextPin = response.headers
      .getSetCookie()
      .find((c) => c.startsWith('sb_dev_pin='))!
      .split(';')[0]
    const replacement = credentials(
      db,
      'test-only',
      new Request('http://127.0.0.1/api/team', { headers: { cookie: nextPin } }),
    )
    assert.equal((await replacement.devices('test')).pinLength, 4)
    assert.equal(await replacement.pinLogin('6873'), 'test')
    await assert.rejects(client().pinLogin('371842'))
    const view = await auth.arm()
    for (let i = 0; i < 13; i++) {
      now += 60000
      assert.equal((await client(view).current('state'))?.key, 'test')
    }
    assert.equal(await client(view).isFresh(), false)
    now += 15000
    assert.equal((await client(view).current('pause'))?.key, 'test')
    now += 599999
    const again = client()
    assert.equal((await again.current('entry'))?.key, 'test')
    assert.equal(again.resumed(), view)
    now += 600000
    assert.equal(await client(view).current('state'), null)
    assert.equal(await client().current('entry'), null)
    assert.equal(await client(view).current('resume'), null)
  } finally {
    Date.now = original
    sql.close()
  }
})

// A disposable platform credential exercises the actual WebAuthn verifier, without a phone or account.
function platformFixture(id: string) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const jwk = publicKey.export({ format: 'jwk' })
  const key = isoCBOR.encode(
    new Map<number, number | Uint8Array>([
      [1, 2],
      [3, -7],
      [-1, 1],
      [-2, Buffer.from(jwk.x!, 'base64url')],
      [-3, Buffer.from(jwk.y!, 'base64url')],
    ]),
  )
  const hash = (input: string | Buffer) => createHash('sha256').update(input).digest()
  return {
    value: Buffer.from(key).toString('base64'),
    respond(challenge: string, verified = true) {
      const client = Buffer.from(
        JSON.stringify({ type: 'webauthn.get', origin: 'http://localhost', challenge }),
      )
      const data = Buffer.concat([hash('localhost'), Buffer.from([verified ? 5 : 1, 0, 0, 0, 0])])
      const signature = sign('sha256', Buffer.concat([data, hash(client)]), privateKey)
      return {
        id,
        rawId: id,
        type: 'public-key' as const,
        clientExtensionResults: {},
        response: {
          clientDataJSON: client.toString('base64url'),
          authenticatorData: data.toString('base64url'),
          signature: signature.toString('base64url'),
        },
      }
    },
  }
}

test('Quick unlock requests one local key, verifies it once and never falls back to another key', async (t) => {
  const { sql, db } = memoryDb()
  t.after(() => sql.close())
  const token = 'a'.repeat(64)
  const req = new Request('http://localhost/api/team', { headers: { cookie: 'sb_dev_face=' + token } })
  const auth = credentials(db, 'test-only', req)
  const keys = passkeys(db, auth, req)
  const id = 'ZGV2aWNl',
    otherId = 'b3RoZXI'
  const first = platformFixture(id),
    other = platformFixture(otherId)
  const add = sql.prepare("INSERT INTO staff_passkey VALUES (?,'test',?,0)")
  add.run(id, first.value)
  add.run(otherId, other.value)
  await assert.rejects(keys.beginDevice(), /нет активного ключа/)
  sql
    .prepare("INSERT INTO staff_grant(digest,actor,kind,expires,proof) VALUES (?,'test','face',?,?)")
    .run(await auth.digest(token), Date.now() + 600000, id)
  const { options, ticket } = await keys.beginDevice()
  assert.deepEqual(options.allowCredentials, [{ id, type: 'public-key', transports: ['internal'] }])
  assert.deepEqual(options.hints, ['client-device'])
  assert.equal(options.userVerification, 'required')
  const response = first.respond(options.challenge)
  await assert.rejects(keys.login(ticket, response), /истекло/)
  assert.equal(await keys.login(ticket, response, true), 'test')
  await assert.rejects(keys.login(ticket, response, true), /истекло/)
  const noVerification = await keys.beginDevice()
  await assert.rejects(
    keys.login(noVerification.ticket, first.respond(noVerification.options.challenge, false), true),
  )
  const mismatch = await keys.beginDevice()
  await assert.rejects(keys.login(mismatch.ticket, other.respond(mismatch.options.challenge), true))
  const changed = await keys.beginDevice()
  sql.prepare("UPDATE staff_grant SET proof=? WHERE kind='face'").run(otherId)
  await assert.rejects(keys.login(changed.ticket, other.respond(changed.options.challenge), true))
  const manual = await keys.begin()
  assert.ok(!('allowCredentials' in manual.options) || manual.options.allowCredentials === undefined)
  assert.equal(await keys.login(manual.ticket, first.respond(manual.options.challenge)), 'test')
  sql.prepare('DELETE FROM staff_passkey WHERE id=?').run(otherId)
  assert.equal((await auth.devices()).face, false)
  await assert.rejects(keys.beginDevice(), /нет активного ключа/)
})
