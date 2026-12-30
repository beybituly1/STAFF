import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import { credentials } from '../lib/boom/access'

// Exercise the actual credential queries using a disposable in-memory SQLite database.
// The simulated time is scoped to this test process and never reaches a live service.
test('Server time governs timed unlock, and a legacy six-digit PIN has no four-digit shortcut', async () => {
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
