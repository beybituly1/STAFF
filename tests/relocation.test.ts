import { test } from 'node:test'
import assert from 'node:assert/strict'
import { issueMove, verifyMove } from '../lib/boom/relocation'
const secret = crypto.randomUUID() + crypto.randomUUID()
test('An arrival must come from the existing team within five minutes', async () => {
  const issued = Date.now(),
    token = await issueMove(secret, 'id_authorized', issued)
  assert.equal(await verifyMove(secret, token, issued + 299999), 'id_authorized')
  for (const offset of [-30000, 300000, 400000])
    assert.equal(await verifyMove(secret, token, issued + offset), null)
  assert.equal(await verifyMove(secret + 'other', token), null)
  assert.equal(await verifyMove(secret, token.slice(0, 5) + 'anything' + token.slice(6)), null)
  assert.equal(await verifyMove(undefined, token), null)
  assert.equal(await verifyMove(secret, await issueMove(secret, 'not-a-member')), null)
})
