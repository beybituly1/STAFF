import type { DB } from '../lib/boom/model'
export type Device = { pin: boolean; face: boolean; pinLength?: 4 | 6 }
let workspace: number | undefined
export const selectCompany = (s: Session) => {
  workspace = s.db.company?.id ?? 1
  try {
    sessionStorage.setItem('staff-company', String(workspace))
  } catch {}
}
let view = ''
let epoch = 0
export function forgetView() {
  view = ''
  workspace = undefined
  epoch++
}
export type Session = {
  platform?: boolean
  pin?: boolean
  pinLength?: 4 | 6
  face?: boolean
  db: DB
  id: string
  result: string
  conflict?: boolean
  unchanged?: boolean
  created?: boolean
  backupCode?: string
}
export class LoginRequired extends Error {}
export const reason = (err: unknown) =>
  err instanceof Error && !(err instanceof TypeError) && !(err instanceof DOMException)
    ? err.message
    : 'Проверьте соединение и повторите попытку.'
export async function api<T = Session>(op: string, params: object = {}): Promise<T> {
  const before = epoch
  let preferred = workspace
  if (!preferred && ['entry', 'unlock', 'login', 'keyLogin', 'quickKeyLogin'].includes(op)) {
    try {
      preferred = Number(sessionStorage.getItem('staff-company')) || undefined
    } catch {}
  }
  const res = await fetch('/api/team', {
    method: 'POST',
    cache: 'no-store',
    keepalive: op === 'pause',
    headers: {
      'Content-Type': 'application/json',
      'X-Staff-Client': 'mobile-v1',
      ...(view ? { 'X-Staff-View': view } : {}),
    },
    body: JSON.stringify({ workspace: preferred, ...params, op }),
    signal: AbortSignal.timeout(15000),
  })
  if (res.status === 401 || res.status === 403) throw new LoginRequired()
  const data = (await res.json()) as Session & { error?: string; unlockKey?: string }
  if (!res.ok && !data.conflict) throw new Error(data.error || 'Ошибка соединения')
  if (before !== epoch) throw new Error('Экран заблокирован')
  if (typeof data.unlockKey === 'string') {
    view = data.unlockKey
    delete data.unlockKey
  }
  return data as unknown as T
}
export async function leave(exit: string, lock: boolean) {
  const res = await api<{ exit: boolean }>(lock ? 'lock' : 'logout')
  forgetView()
  location.replace(res.exit ? exit : '/')
}
