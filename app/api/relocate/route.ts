import { removePilotTests } from './cleanup'
import { env } from 'cloudflare:workers'
import type { Data } from '../../../lib/boom/team'
export const dynamic = 'force-dynamic'

// Short-lived operator export to the owner's D1 database. Only business data
// and opaque membership references, never login verifiers, grants or secrets.
export async function POST(req: Request) {
  const denied = () => new Response(null, { status: 404 })
  const db = env.DB,
    provision = env.STAFF_EXPORT_WINDOW
  if (
    !db ||
    !provision ||
    !req.url.startsWith('https://staff-boom-almaty.deluxecarousel256.chatgpt.site/')
  )
    return denied()
  const [deadline, signatureKey, contentKey] = provision.split('.')
  if (!signatureKey || !contentKey || !Number.isSafeInteger(+deadline) || +deadline <= Date.now())
    return denied()
  const time = req.headers.get('x-staff-clock') || ''
  const proof = req.headers.get('x-staff-request') || ''
  if (
    !/^\d{13}$/.test(time) ||
    Math.abs(Date.now() - Number(time)) > 60000 ||
    !/^[A-Za-z0-9+/]{43}=$/.test(proof)
  )
    return denied()
  const bytes = (raw: string) => Uint8Array.from(atob(raw), (v) => v.charCodeAt(0))
  const utf = new TextEncoder()
  const verifier = await crypto.subtle.importKey(
    'raw',
    bytes(signatureKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  )
  const selection = req.headers.get('x-staff-cleanup')
  const action = selection ? 'CLEAN-PILOT-26:' + selection + ':' : 'STAFF-D1:'
  if (!(await crypto.subtle.verify('HMAC', verifier, bytes(proof), utf.encode(action + time))))
    return denied()
  if (selection) {
    try {
      await removePilotTests(db, selection)
      return new Response(null, { status: 204 })
    } catch {
      return new Response(null, { status: 409 })
    }
  }
  const [work, profiles] = await db.batch<Record<string, unknown>>([
    db.prepare('SELECT id,revision,payload FROM workspace ORDER BY id'),
    db.prepare('SELECT actor,companies FROM staff_login ORDER BY actor'),
  ])
  const workspaces = work.results.map((row) => {
    const data: Data = JSON.parse(String(row.payload))
    delete data.privateAccess
    return { id: row.id, revision: row.revision, payload: JSON.stringify(data) }
  })
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await crypto.subtle.importKey('raw', bytes(contentKey), 'AES-GCM', false, ['encrypt'])
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: utf.encode(time) },
    key,
    utf.encode(JSON.stringify({ workspaces, profiles: profiles.results })),
  )
  return new Response(new Blob([iv, encrypted]), {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
