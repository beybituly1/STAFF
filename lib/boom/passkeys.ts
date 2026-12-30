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
type Entry = { id: string; actor: string; pubkey: string; counter: number }
export function passkeys(db: D1Database, auth: Access, request: Request) {
  const origin = local(request) ? new URL(request.url).origin : liveOrigin
  const rpID = new URL(origin).hostname
  const common = { expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true }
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
    const ticket = crypto.randomUUID()
    await db
      .prepare('INSERT INTO staff_grant(digest,actor,kind,expires,proof) VALUES(?,?,?,?,?)')
      .bind(
        await auth.digest(ticket),
        user?.key ?? '',
        user ? 'enrollKey' : 'useKey',
        Date.now() + 180000,
        options.challenge,
      )
      .run()
    return { options, ticket }
  }
  async function take(ticket: string, actor = '') {
    check(typeof ticket === 'string' && ticket.length === 36, 'Повторите вход')
    const challenge = await db
      .prepare(
        'DELETE FROM staff_grant WHERE digest=? AND actor=? AND kind=? AND expires>? RETURNING proof',
      )
      .bind(await auth.digest(ticket), actor, actor ? 'enrollKey' : 'useKey', Date.now())
      .first<string>('proof')
    check(challenge, 'Время подтверждения истекло. Повторите попытку.')
    return challenge
  }
  async function save(ticket: string, response: RegistrationResponseJSON) {
    const actor = await auth.requireFresh()
    const expectedChallenge = await take(ticket, actor)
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
  async function login(ticket: string, response: AuthenticationResponseJSON) {
    const expectedChallenge = await take(ticket)
    const bad = 'Не удалось войти с ключом. Введите номер и пароль.'
    check(typeof response?.id === 'string', bad)
    const row = await db
      .prepare('SELECT * FROM staff_passkey WHERE id=?')
      .bind(response.id)
      .first<Entry>()
    check(row, bad)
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
  return { begin, save, login }
}
