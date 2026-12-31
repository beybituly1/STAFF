import {
  generateRegistrationOptions,
  generateAuthenticationOptions,
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server'
import { type credentials, liveOrigin, local } from './access'
import { check } from './model'

type Access = ReturnType<typeof credentials>
type Purpose = 'enrollKey' | 'useKey' | 'quickKey'
type Entry = { id: string; actor: string; pubkey: string; counter: number }
export function passkeys(db: D1Database, auth: Access, request: Request) {
  const origin = local(request) ? new URL(request.url).origin : liveOrigin
  const rpID = new URL(origin).hostname
  const common = { expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true }
  async function beginDevice() {
    await auth.byAddress('passkey', 100)
    const key = await auth.rememberedKey()
    check(key, 'На этом устройстве нет активного ключа. Войдите по паролю.')
    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: 'required',
      allowCredentials: [{ id: key.id, transports: ['internal'] }],
    })
    options.hints = ['client-device']
    return issue(options, 'quickKey', key.actor, key.id)
  }
  async function begin(user?: { key: string; id: string; name: string }) {
    await auth.byAddress('passkey', 100)
    if (user) check((await auth.requireFresh()) === user.key, 'Войдите с паролем')
    const list = user
      ? await db
          .prepare('SELECT id FROM staff_passkey WHERE actor=?')
          .bind(user.key)
          .all<{ id: string }>()
      : null
    check(!list || list.results.length < 8, 'Сначала отключите старые ключи доступа')
    const options = user
      ? await generateRegistrationOptions({
          rpName: 'Staff Boom',
          rpID,
          userName: user.name + ' · ' + user.id.slice(-6),
          userID: new TextEncoder().encode(user.id),
          userDisplayName: user.name,
          excludeCredentials: list!.results,
          attestationType: 'none',
          authenticatorSelection: {
            residentKey: 'required',
            userVerification: 'required',
            authenticatorAttachment: 'platform',
          },
          supportedAlgorithmIDs: [-7, -257],
        })
      : await generateAuthenticationOptions({ rpID, userVerification: 'required' })
    return issue(options, user ? 'enrollKey' : 'useKey', user?.key ?? '')
  }
  async function issue<T extends { challenge: string }>(
    options: T,
    kind: Purpose,
    actor: string,
    id?: string,
  ) {
    const ticket = crypto.randomUUID()
    await db
      .prepare('INSERT INTO staff_grant(digest,actor,kind,expires,proof) VALUES(?,?,?,?,?)')
      .bind(
        await auth.digest(ticket),
        actor,
        kind,
        Date.now() + 180000,
        id ? JSON.stringify({ id, challenge: options.challenge }) : options.challenge,
      )
      .run()
    return { options, ticket }
  }
  async function take(ticket: string, kind: Purpose, actor = '') {
    check(typeof ticket === 'string' && ticket.length === 36, 'Повторите вход')
    const challenge = await db
      .prepare(
        'DELETE FROM staff_grant WHERE digest=? AND actor=? AND kind=? AND expires>? RETURNING proof',
      )
      .bind(await auth.digest(ticket), actor, kind, Date.now())
      .first<string>('proof')
    check(challenge, 'Время подтверждения истекло. Повторите попытку.')
    return challenge
  }
  async function save(ticket: string, response: RegistrationResponseJSON) {
    const actor = await auth.requireFresh()
    const expectedChallenge = await take(ticket, 'enrollKey', actor)
    const result = await verifyRegistrationResponse({ ...common, expectedChallenge, response }).catch(
      () => null,
    )
    check(result?.verified && result.registrationInfo, 'Устройство не подтвердило создание ключа')
    const { id, publicKey, counter } = result.registrationInfo.credential
    const saved = await db
      .prepare(
        'INSERT INTO staff_passkey(id,actor,pubkey,counter) SELECT ?,actor,?,? FROM staff_login WHERE actor=?',
      )
      .bind(id, btoa(String.fromCharCode(...publicKey)), counter, actor)
      .run()
    check(saved.meta.changes, 'Профиль недоступен')
    await auth.rememberKey(actor, id)
  }
  async function login(ticket: string, response: AuthenticationResponseJSON, deviceOnly = false) {
    const bad = 'Не удалось войти с ключом. Введите номер и пароль.'
    const key = deviceOnly ? await auth.rememberedKey() : null
    check(!deviceOnly || key, bad)
    const proof = await take(ticket, deviceOnly ? 'quickKey' : 'useKey', key?.actor)
    check(typeof response?.id === 'string', bad)
    // The browser's credential filter is only a hint. Enforce the issued key here too.
    let expectedChallenge = proof
    if (key) {
      const bound = JSON.parse(proof)
      check(bound.id === key.id && key.id === response.id, bad)
      expectedChallenge = bound.challenge
    }
    const row = await db
      .prepare('SELECT * FROM staff_passkey WHERE id=?')
      .bind(response.id)
      .first<Entry>()
    check(row && (!key || row.actor === key.actor), bad)
    const result = await verifyAuthenticationResponse({
      ...common,
      expectedChallenge,
      response,
      credential: {
        id: row.id,
        counter: row.counter,
        publicKey: Uint8Array.from(atob(row.pubkey), (c) => c.charCodeAt(0)),
      },
    }).catch(() => null)
    check(result?.verified, bad)
    const saved = await db
      .prepare('UPDATE staff_passkey SET counter=? WHERE id=? AND counter=?')
      .bind(result.authenticationInfo.newCounter, row.id, row.counter)
      .run()
    check(saved.meta.changes, bad)
    return row.actor
  }
  return { begin, beginDevice, save, login }
}
