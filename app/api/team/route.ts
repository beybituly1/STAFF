import { env } from 'cloudflare:workers'
import { getChatGPTUser } from '../../chatgpt-auth'
import {
  emptyTeam,
  session,
  dateNow,
  change,
  enroll,
  findProfile,
  type Data,
} from '../../../lib/boom/team'

export const dynamic = 'force-dynamic'
const send = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: {
      'Cache-Control': 'no-store, private',
      Vary: 'Cookie',
      'X-Content-Type-Options': 'nosniff',
    },
  })
const fail = (error: string, status: number) => send({ error }, status)

export async function POST(request: Request) {
  if (
    request.headers.get('content-type') !== 'application/json' ||
    request.headers.get('x-staff-client') !== 'mobile-v1' ||
    request.headers.get('sec-fetch-site') === 'cross-site'
  )
    return fail('Откройте Staff Boom в браузере', 403)
  const user = await getChatGPTUser()
  if (!user) return fail('Войдите через ChatGPT', 401)
  const db = env.DB
  if (!db || !env.STAFF_OWNER_EMAIL) return fail('Команда ещё не настроена', 503)
  const actor = {
    key: 'id_' + user.userId,
    owner: user.email.trim().toLowerCase() === env.STAFF_OWNER_EMAIL.trim().toLowerCase(),
  }
  try {
    if (Number(request.headers.get('content-length') || 0) > 12000)
      return fail('Запрос слишком большой', 413)
    const raw = await request.text()
    if (raw.length > 12000) return fail('Запрос слишком большой', 413)
    const input = JSON.parse(raw)
    const today = dateNow()
    const row = await db
      .prepare('SELECT revision,payload FROM workspace WHERE id=1')
      .first<{ revision: number; payload: string }>()
    const data: Data = row ? JSON.parse(row.payload) : emptyTeam()
    data.db.today = today
    const profile = findProfile(data, actor)
    if (input.op === 'state') {
      if (
        profile &&
        input.revision === data.db.revision &&
        input.day === today &&
        input.account === profile.id
      )
        return send({ unchanged: true })
      return send(session(data, actor))
    }
    let result = ''
    try {
      if (input.op === 'enroll') {
        if (profile) return send(session(data, actor))
        enroll(data, actor, input)
      } else if (input.op === 'action') {
        if (!profile || input.account !== profile.id) return fail('Сначала войдите в команду', 403)
        if (input.revision !== data.db.revision)
          return send({ ...session(data, actor), conflict: true }, 409)
        result = change(data, actor, input.command)
      } else return fail('Нет такого действия', 400)
    } catch (e) {
      if (e instanceof Error && e.constructor === Error) return fail(e.message, 400)
      return fail('Проверьте данные и повторите', 400)
    }
    const revision = ++data.db.revision
    const value = JSON.stringify(data)
    if (new TextEncoder().encode(value).byteLength > 1700000)
      return fail('Пилотная база заполнена. Сообщите владельцу команды.', 507)
    // The revision predicate makes claiming an invitation and updating a shift atomic.
    const saved = row
      ? await db
          .prepare('UPDATE workspace SET revision=?,payload=? WHERE id=1 AND revision=?')
          .bind(revision, value, row.revision)
          .run()
      : await db
          .prepare('INSERT OR IGNORE INTO workspace(id,revision,payload) VALUES(1,?,?)')
          .bind(revision, value)
          .run()
    if (!saved.meta.changes) return fail('Данные изменились. Обновите экран и повторите.', 409)
    return send(session(data, actor, result))
  } catch {
    return fail('Не удалось обработать запрос. Попробуйте ещё раз.', 500)
  }
}
