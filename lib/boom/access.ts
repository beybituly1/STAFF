import { check } from './model'
import { type Actor } from './team'

const utf = new TextEncoder()
const random = () => crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '')
const encode = (v: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(v)))
const decode = (s: string) => Uint8Array.from(atob(s), (a) => a.charCodeAt(0))
const hour = 3600 * 1000
export const liveOrigin = 'https://staff-boom-almaty.deluxecarousel256.chatgpt.site'
export function local(req: Request) {
  const url = new URL(req.url)
  return url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)
}
export function permitted(req: Request) {
  const origin = req.headers.get('origin')
  return (
    req.headers.get('content-type') === 'application/json' &&
    req.headers.get('x-staff-client') === 'mobile-v1' &&
    !['cross-site', 'same-site'].includes(req.headers.get('sec-fetch-site') || '') &&
    (!origin || origin === liveOrigin || (local(req) && origin === new URL(req.url).origin))
  )
}

export function normalizedPhone(input: unknown) {
  check(typeof input === 'string' && input.length < 35, 'Проверьте номер телефона')
  let value = input.replace(/[\s()-]/g, '')
  if (/^8\d{10}$/.test(value)) value = '7' + value.slice(1)
  if (/^\d{10}$/.test(value)) value = '7' + value
  check(/^\+?7[67]\d{9}$/.test(value), 'Укажите номер Казахстана в формате +7 700 000 00 00')
  return '+' + value.replace(/^\+/, '')
}
export function validPassword(value: unknown): asserts value is string {
  check(
    typeof value === 'string' && value.length >= 12 && value.length <= 128 && value.trim().length >= 12,
    'Придумайте отдельный пароль от 12 до 128 символов',
  )
}

export function credentials(db: D1Database, secret: string, request: Request) {
  const hmac = crypto.subtle.importKey(
    'raw',
    utf.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  )
  const sign = async (s: string) => encode(await crypto.subtle.sign('HMAC', await hmac, utf.encode(s)))
  const verify = async (s: string, mac: string) =>
    crypto.subtle.verify('HMAC', await hmac, decode(mac), utf.encode(s))
  const digest = async (token: string) =>
    encode(await crypto.subtle.digest('SHA-256', utf.encode(token)))
  const phoneId = (phone: unknown) => sign('phone:' + normalizedPhone(phone))
  const cookieName = (kind: string) => (local(request) ? 'sb_dev_' : '__Host-staff_') + kind
  const cookies = new Headers({
    'Cache-Control': 'no-store, private',
    Vary: 'Cookie',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  })
  function cookie(kind: string, token: string, seconds: number) {
    cookies.append(
      'Set-Cookie',
      cookieName(kind) +
        '=' +
        token +
        '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
        seconds +
        (local(request) ? '' : '; Secure'),
    )
  }
  function read(kind: string) {
    const prefix = cookieName(kind) + '='
    const v = request.headers
      .get('cookie')
      ?.split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith(prefix))
      ?.slice(prefix.length)
    return v && /^[0-9a-f]{64}$/.test(v) ? v : ''
  }
  function send(value: unknown, status = 200) {
    return Response.json(value, { status, headers: cookies })
  }
  async function tokenKey(kind: string) {
    const raw = read(kind)
    return raw ? digest(raw) : ''
  }
  async function grant(kind: string) {
    const key = await tokenKey(kind)
    if (!key) return null
    return db
      .prepare(
        'SELECT actor,proof,expires FROM staff_grant WHERE digest=? AND kind=? AND expires>? AND attempts<5',
      )
      .bind(key, kind, Date.now())
      .first<{ actor: string; proof: string; expires: number }>()
  }
  async function current(): Promise<Actor | null> {
    const row = await grant('session')
    return row ? { key: row.actor, owner: false } : null
  }
  async function clear(kind: string) {
    const key = await tokenKey(kind)
    if (key) await db.prepare('DELETE FROM staff_grant WHERE digest=? AND kind=?').bind(key, kind).run()
    cookie(kind, '', 0)
  }
  async function issue(kind: 'session' | 'pin', who: string, proof: string, ttl: number) {
    const token = random(),
      key = await digest(token)
    const old = await tokenKey(kind)
    await db.batch([
      db
        .prepare('DELETE FROM staff_grant WHERE (digest=? AND kind=?) OR expires<=?')
        .bind(old, kind, Date.now()),
      db
        .prepare('INSERT INTO staff_grant(digest,actor,kind,expires,proof) VALUES(?,?,?,?,?)')
        .bind(key, who, kind, Date.now() + ttl, proof),
    ])
    cookie(kind, token, ttl / 1000)
  }
  async function start(who: string, fresh = true) {
    const pin = await grant('pin')
    if (pin && pin.actor !== who) await clear('pin')
    await issue('session', who, fresh ? 'fresh' : 'quick', 12 * hour)
  }
  async function requireFresh() {
    const s = await grant('session')
    check(
      s && s.proof === 'fresh' && s.expires > Date.now() + 12 * hour - 10 * 60 * 1000,
      'Чтобы настроить быстрый вход, войдите заново с паролем.',
    )
    return s.actor
  }
  async function limit(label: string, max: number) {
    const now = Date.now()
    const key = await sign('limit:' + label)
    const n = await db
      .prepare(
        "INSERT INTO staff_grant(digest,actor,kind,expires,attempts) VALUES(?,'','limit',?,1) ON CONFLICT(digest) DO UPDATE SET attempts=CASE WHEN expires<=? THEN 1 ELSE attempts+1 END, expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING attempts",
      )
      .bind(key, now + 15 * 60 * 1000, now, now)
      .first<number>('attempts')
    check(n && n <= max, 'Слишком много попыток. Повторите через 15 минут.')
    if (n === 1) await db.prepare('DELETE FROM staff_grant WHERE expires<=?').bind(now).run()
  }
  async function byAddress(name: string, max = 60) {
    const ip = request.headers.get('cf-connecting-ip')
    await limit(name + ':' + (ip || 'shared'), ip ? max : max * 5)
  }
  // PBKDF2 at the Workers Web Crypto iteration limit, with per-account salts and a separate server pepper.
  async function derive(password: string, salt: string) {
    const key = await crypto.subtle.importKey('raw', utf.encode(password), 'PBKDF2', false, [
      'deriveBits',
    ])
    return encode(
      await crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt: utf.encode(salt), iterations: 100000, hash: 'SHA-256' },
        key,
        256,
      ),
    )
  }
  async function makeLogin(phone: unknown, password: unknown) {
    const index = await phoneId(phone)
    validPassword(password)
    const salt = random()
    const mac = await sign('password:' + index + ':' + (await derive(password, salt)))
    return { index, verifier: salt + '.' + mac }
  }
  async function passwordLogin(phone: unknown, password: unknown) {
    const index = await phoneId(phone)
    const bad = 'Неверный номер или пароль'
    check(typeof password === 'string' && password.length <= 128, bad)
    await byAddress('login')
    await limit('login:' + index, 8)
    const record = await db
      .prepare('SELECT actor,verifier FROM staff_login WHERE phone=?')
      .bind(index)
      .first<{ actor: string; verifier: string }>()
    const [salt, mac] = (record?.verifier ?? random() + '.' + encode(new ArrayBuffer(32))).split('.')
    const ok = await verify('password:' + index + ':' + (await derive(password, salt)), mac)
    check(ok && record, bad)
    await db
      .prepare("DELETE FROM staff_grant WHERE digest=? AND kind='limit'")
      .bind(await sign('limit:login:' + index))
      .run()
    return record.actor
  }
  async function setPin(pin: unknown) {
    const actor = await requireFresh()
    check(
      typeof pin === 'string' && /^\d{6}$/.test(pin) && !/^(\d)\1{5}$|^123456$|^654321$/.test(pin),
      'Выберите менее очевидный PIN из шести цифр',
    )
    const salt = random()
    await issue(
      'pin',
      actor,
      salt + '.' + (await sign('pin:' + actor + ':' + salt + ':' + pin)),
      60 * 24 * hour,
    )
  }
  async function pinLogin(pin: unknown) {
    const key = await tokenKey('pin')
    const fail = 'PIN недоступен. Войдите по паролю.'
    check(key && typeof pin === 'string' && /^\d{6}$/.test(pin), fail)
    const row = await db
      .prepare(
        "UPDATE staff_grant SET attempts=attempts+1 WHERE digest=? AND kind='pin' AND attempts<5 AND expires>? RETURNING actor,proof,attempts",
      )
      .bind(key, Date.now())
      .first<{ actor: string; proof: string; attempts: number }>()
    check(row, fail)
    const [salt, mac] = row.proof.split('.')
    if (!(await verify('pin:' + row.actor + ':' + salt + ':' + pin, mac))) {
      if (row.attempts === 5) {
        await clear('pin')
        throw new Error(fail)
      }
      throw new Error('Неверный PIN. Осталось попыток — ' + (5 - row.attempts))
    }
    const result = await db
      .prepare("UPDATE staff_grant SET attempts=0 WHERE digest=? AND kind='pin' AND attempts=?")
      .bind(key, row.attempts)
      .run()
    check(result.meta.changes, fail)
    return row.actor
  }
  return {
    send,
    probe() {
      // A common short-lived value, no tracking identifier or authentication authority.
      if (!read('probe')) cookie('probe', '1'.repeat(64), 900)
    },
    canPersist() {
      return !!(read('probe') || read('session') || read('pin'))
    },
    current,
    grant,
    clear,
    start,
    requireFresh,
    byAddress,
    makeLogin,
    passwordLogin,
    setPin,
    pinLogin,
    digest,
  }
}
