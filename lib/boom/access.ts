import { canResume, lockDelay } from './lock'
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
  // The resume window is bound to the HttpOnly session, not browser storage.
  // Only the server clock can extend it. The absolute session lifetime stays unchanged.
  const viewFor = (token: string) => sign('staff-view:' + token)
  let resumed = ''
  async function current(
    mode: 'entry' | 'state' | 'pause' | 'resume' | 'check' = 'check',
  ): Promise<Actor | null> {
    const row = await grant('session')
    if (!row) return null
    const [level, required, until] = row.proof.split(':')
    if (required) {
      const now = Date.now()
      if (!canResume(Number(until), now)) return null
      const view =
        mode === 'entry' ? await viewFor(read('session')) : request.headers.get('x-staff-view')
      if (!view || view.length > 128 || (await digest(view)) !== required) return null
      if (mode === 'entry') resumed = view
      const renew =
        mode === 'pause' ||
        mode === 'resume' ||
        mode === 'entry' ||
        (mode === 'state' && Number(until) - now <= lockDelay - 60000)
      if (renew) {
        const key = await tokenKey('session')
        const newProof = level + ':' + required + ':' + (now + lockDelay)
        const updated = await db
          .prepare(
            "UPDATE staff_grant SET proof=? WHERE digest=? AND kind='session' AND expires>? AND proof=?",
          )
          .bind(newProof, key, now, row.proof)
          .run()
        if (!updated.meta.changes) {
          const latest = await grant('session')
          if (
            !latest ||
            latest.proof.split(':')[1] !== required ||
            !canResume(Number(latest.proof.split(':')[2]), Date.now())
          )
            return null
        }
      }
    }
    return { key: row.actor, owner: false }
  }
  async function disarm() {
    const key = await tokenKey('session')
    await db
      .prepare(
        "UPDATE staff_grant SET proof=CASE WHEN proof LIKE 'fresh:%' THEN 'fresh' ELSE 'quick' END WHERE kind='session' AND digest=?",
      )
      .bind(key)
      .run()
    return { ok: true, unlockKey: '' }
  }
  async function clear(kind: string) {
    const key = await tokenKey(kind)
    if (key) await db.prepare('DELETE FROM staff_grant WHERE digest=? AND kind=?').bind(key, kind).run()
    cookie(kind, '', 0)
  }
  // A password reset can race a login that started with the old credentials.
  // Check the evidence again at the instant a new session or device is issued.
  let evidence: { clause: string; args: string[] } | undefined
  function requireGrant(kind: string, digest: string) {
    evidence = {
      clause:
        'EXISTS(SELECT 1 FROM staff_grant g WHERE g.actor=staff_login.actor AND g.kind=? AND g.digest=?)',
      args: [kind, digest],
    }
  }
  async function issue(
    kind: 'session' | 'pin' | 'face' | 'door',
    who: string,
    proof: string,
    ttl: number,
    token = random(),
  ) {
    const key = await digest(token)
    const old = await tokenKey(kind)
    const issued = await db.batch([
      db
        .prepare('DELETE FROM staff_grant WHERE (digest=? AND kind=?) OR expires<=?')
        .bind(old, kind, Date.now()),
      db
        .prepare(
          'INSERT INTO staff_grant(digest,actor,kind,expires,proof) SELECT ?,actor,?,?,? FROM staff_login WHERE actor=?' +
            (evidence ? ' AND ' + evidence.clause : ''),
        )
        .bind(key, kind, Date.now() + ttl, proof, who, ...(evidence?.args || [])),
    ])
    check(issued[1].meta.changes, 'Профиль недоступен')
    cookie(kind, token, ttl / 1000)
  }
  async function rememberedKey(who?: string) {
    const f = await grant('face')
    if (!f || (who && f.actor !== who)) return null
    return db
      .prepare('SELECT id,actor FROM staff_passkey WHERE actor=? AND id=?')
      .bind(f.actor, f.proof)
      .first<{ id: string; actor: string }>()
  }
  async function devices(who?: string) {
    const [p, key] = await Promise.all([grant('pin'), rememberedKey(who)])
    const pin = !!p && (!who || p.actor === who)
    const face = !!key
    return { pin, face, pinLength: pin && p && !p.proof.startsWith('v4:') ? (6 as const) : (4 as const) }
  }
  async function rememberKey(who: string, id: string) {
    await issue('face', who, id, 60 * 24 * hour)
  }
  async function start(who: string, fresh = true, credential?: string) {
    if (credential) {
      evidence = {
        clause: 'EXISTS(SELECT 1 FROM staff_passkey k WHERE k.actor=staff_login.actor AND k.id=?)',
        args: [credential],
      }
      await rememberKey(who, credential)
    }
    const device = await devices(who)
    if (!device.pin && read('pin')) await clear('pin')
    if (!credential && !device.face && read('face')) await clear('face')
    const token = random()
    const unlockKey = device.pin || device.face || credential ? await viewFor(token) : ''
    const marker = unlockKey ? ':' + (await digest(unlockKey)) + ':' + (Date.now() + lockDelay) : ''
    await issue('session', who, (fresh ? 'fresh' : 'quick') + marker, 12 * hour, token)
    return { ...device, face: !!credential || device.face, unlockKey }
  }
  async function arm() {
    const key = await tokenKey('session')
    const unlockKey = await viewFor(read('session'))
    const ok = await db
      .prepare(
        "UPDATE staff_grant SET proof='fresh:' || ? WHERE digest=? AND kind='session' AND expires>?",
      )
      .bind((await digest(unlockKey)) + ':' + (Date.now() + lockDelay), key, Date.now())
      .run()
    check(ok.meta.changes, 'Войдите заново')
    return unlockKey
  }
  async function isFresh() {
    const s = await grant('session')
    return (
      !!s && s.proof.split(':')[0] === 'fresh' && s.expires > Date.now() + 12 * hour - 10 * 60 * 1000
    )
  }
  async function requireFresh() {
    const actor = await current()
    check(actor && (await isFresh()), 'Для настройки подтвердите пароль в разделе «Быстрый вход».')
    return actor.key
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
    return makeVerifier(await phoneId(phone), password)
  }
  async function makeVerifier(index: string, password: unknown) {
    validPassword(password)
    const salt = random()
    const mac = await sign('password:' + index + ':' + (await derive(password, salt)))
    return { index, verifier: salt + '.' + mac }
  }
  async function compareLogin(index: string, password: unknown) {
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
    evidence = { clause: 'verifier=?', args: [record.verifier] }
    await db
      .prepare("DELETE FROM staff_grant WHERE digest=? AND kind='limit'")
      .bind(await sign('limit:login:' + index))
      .run()
    return record
  }
  async function passwordLogin(phone: unknown, password: unknown) {
    return (await compareLogin(await phoneId(phone), password)).actor
  }
  async function confirmPassword(who: string, password: unknown) {
    const index = await db
      .prepare('SELECT phone FROM staff_login WHERE actor=?')
      .bind(who)
      .first<string>('phone')
    check(index && typeof password === 'string' && password.length > 0, 'Введите ваш пароль STAFF')
    const verified = await compareLogin(index, password)
    check(verified.actor === who, 'Проверьте пароль')
    return verified.verifier
  }
  async function setPin(pin: unknown) {
    const actor = await requireFresh()
    requireGrant('session', await tokenKey('session'))
    check(
      typeof pin === 'string' && /^\d{4}$/.test(pin) && !/^(\d)\1{3}$|^1234$|^4321$/.test(pin),
      'Выберите PIN из 4 цифр без повторов одной цифры и простых последовательностей',
    )
    const salt = random()
    await issue(
      'pin',
      actor,
      'v4:' + salt + '.' + (await sign('pin:' + actor + ':' + salt + ':' + pin)),
      60 * 24 * hour,
    )
  }
  async function pinLogin(pin: unknown) {
    const key = await tokenKey('pin')
    const fail = 'PIN недоступен. Войдите по паролю.'
    check(key && typeof pin === 'string' && /^(?:\d{4}|\d{6})$/.test(pin), fail)
    const row = await db
      .prepare(
        "UPDATE staff_grant SET attempts=attempts+1 WHERE digest=? AND kind='pin' AND attempts<5 AND expires>? RETURNING actor,proof,attempts",
      )
      .bind(key, Date.now())
      .first<{ actor: string; proof: string; attempts: number }>()
    check(row, fail)
    // Previously enrolled PINs remain valid in full until replaced on that device.
    const four = row.proof.startsWith('v4:')
    const [salt, mac] = (four ? row.proof.slice(3) : row.proof).split('.')
    if (
      pin.length !== (four ? 4 : 6) ||
      !(await verify('pin:' + row.actor + ':' + salt + ':' + pin, mac))
    ) {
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
    requireGrant('pin', key)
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
    resumed: () => resumed,
    disarm,
    grant,
    clear,
    start,
    devices,
    arm,
    rememberKey,
    rememberedKey,
    openDoor: (who: string, proof: string) => issue('door', who, proof, 5 * 60 * 1000),
    async consumeDoor(who: string, proof: string) {
      const used = await db
        .prepare(
          "DELETE FROM staff_grant WHERE digest=? AND actor=? AND proof=? AND kind='door' AND expires>?",
        )
        .bind(await tokenKey('door'), who, proof, Date.now())
        .run()
      cookie('door', '', 0)
      return used.meta.changes === 1
    },
    confirmPassword,
    isFresh,
    forget() {
      for (const kind of ['session', 'pin', 'face']) cookie(kind, '', 0)
    },
    requireFresh,
    byAddress,
    makeLogin,
    makeVerifier,
    phoneId,
    limit,
    sign,
    verify,
    passwordLogin,
    setPin,
    pinLogin,
    digest,
  }
}
