// A separate, revocable migration key. No login secrets, credentials or sessions cross hosts.
const audience = 'https://app.staff-kz.workers.dev'
const text = new TextEncoder()
const compact = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
const expand = (s: string) =>
  Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (x) => x.charCodeAt(0))
const key = (secret: string) =>
  crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ])
export async function issueMove(secret: string, actor: string, now = Date.now()) {
  if (!secret || secret.length < 40) throw new Error('Перенос не настроен')
  const body = compact(text.encode(JSON.stringify([audience, actor, now, crypto.randomUUID()])))
  const signature = await crypto.subtle.sign('HMAC', await key(secret), text.encode(body))
  return body + '.' + compact(new Uint8Array(signature))
}
export async function verifyMove(
  secret: string | undefined,
  raw: unknown,
  now = Date.now(),
): Promise<string | null> {
  if (
    !secret ||
    secret.length < 40 ||
    typeof raw !== 'string' ||
    !/^[-_a-zA-Z0-9]{60,580}\.[-_a-zA-Z0-9]{43}$/.test(raw)
  )
    return null
  try {
    const [body, signature] = raw.split('.')
    if (!(await crypto.subtle.verify('HMAC', await key(secret), expand(signature), text.encode(body))))
      return null
    const [host, actor, at] = JSON.parse(new TextDecoder().decode(expand(body)))
    if (
      host !== audience ||
      typeof actor !== 'string' ||
      !actor.match(/^(id|phone)_/) ||
      !Number.isSafeInteger(at) ||
      now < at - 10000 ||
      now - at >= 5 * 60_000
    )
      return null
    return actor
  } catch {
    return null
  }
}
