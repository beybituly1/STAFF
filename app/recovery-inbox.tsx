'use client'
import { useEffect, useState, type FormEvent } from 'react'
import { KeyRound, RefreshCw } from 'lucide-react'
import { api, reason } from './online'

type Pending = {
  id: string
  name: string
  request: string
  job: number
  base: number
  issued: boolean
  expires: number
}
type Queue = { requests: Pending[]; fresh: boolean }
type Issued = { code: string; expires: number }
type Props = {
  account: string
  t: (a: string, b: string) => string
  role: (n: number) => string
  site: (n: number) => string
  open?: () => void
}

export function RecoveryInbox({ account, t, role, site, open }: Props) {
  const [queue, set] = useState<Queue>(),
    [version, bump] = useState(0),
    [busy, wait] = useState(false),
    [error, fail] = useState('')
  const [chosen, choose] = useState<Pending>(),
    [issued, show] = useState<Issued>()
  const reload = () => bump((n) => n + 1)
  useEffect(() => {
    let stale = false,
      checking = false
    async function refresh() {
      if (document.hidden || checking || stale) return
      checking = true
      try {
        const q = await api<Queue>('resetList', { account })
        if (!stale) set(q)
      } catch (e) {
        if (!stale && !open) fail(reason(e))
      } finally {
        checking = false
      }
    }
    void refresh()
    const timer = setInterval(refresh, 30000)
    return () => {
      stale = true
      clearInterval(timer)
    }
  }, [account, version])
  useEffect(() => {
    if (!issued) return
    const timer = setTimeout(
      () => {
        show(undefined)
        choose(undefined)
        reload()
      },
      Math.max(0, issued.expires - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [issued])
  const close = () => {
    show(undefined)
    choose(undefined)
    fail('')
    reload()
  }
  const waiting = queue?.requests.filter((r) => !r.issued).length ?? 0
  if (open)
    return waiting ? (
      <button type="button" className="warm row setupQuick" onClick={open}>
        <KeyRound size={21} />
        <span className="grow">
          <strong>{t('Восстановление доступа', 'Кіруді қалпына келтіру')}</strong>
          <small>
            {t('Ждут подтверждения', 'Растауды күтуде')} · {waiting}
          </small>
        </span>
      </button>
    ) : null
  async function process(item: Pending, reject: boolean, e?: FormEvent<HTMLFormElement>) {
    e?.preventDefault()
    if (busy) return
    wait(true)
    fail('')
    const form = e ? new FormData(e.currentTarget) : null
    try {
      if (!reject && form?.has('current')) {
        await api('confirmPassword', { account, password: form.get('current') })
      }
      const r = await api<Issued>('reviewReset', {
        account,
        target: item.id,
        request: item.request,
        reject,
        verified: form?.has('verified') === true,
      })
      if (reject) close()
      else {
        show(r)
        reload()
      }
    } catch (e) {
      fail(reason(e))
      reload()
    } finally {
      wait(false)
    }
  }
  return (
    <>
      {error && (
        <div className="note" role="alert">
          {error}
        </div>
      )}
      {chosen ? (
        <section className="panel pad stack">
          <div>
            <h2>{chosen.name}</h2>
            <p>
              {role(chosen.job)} · {site(chosen.base)}
            </p>
          </div>
          {issued ? (
            <>
              <p>
                {t(
                  'Передай этот код сотруднику лично. Он виден только сейчас и действует 10 минут с момента выдачи.',
                  'Кодты қызметкерге жеке бер. Ол тек қазір көрінеді, 10 минут жарамды.',
                )}
              </p>
              <output className="resetNumber">
                {issued.code.slice(0, 4)} {issued.code.slice(4)}
              </output>
              <button className="btn" onClick={close}>
                {t('Готово', 'Дайын')}
              </button>
            </>
          ) : (
            <>
              {!chosen.issued && (
                <form className="stack" onSubmit={(e) => void process(chosen, false, e)}>
                  <p>
                    {t(
                      'Сверь имя, должность и точку. Убедись, что сотрудник сам запросил восстановление. Код позволит сменить пароль.',
                      'Атын, лауазымын және филиалын тексер. Қызметкер сұрауды өзі жібергеніне көз жеткіз. Код құпиясөзді өзгертуге мүмкіндік береді.',
                    )}
                  </p>
                  <label className="row agree">
                    <input type="checkbox" name="verified" required />
                    {t('Я лично подтвердил личность сотрудника', 'Қызметкердің жеке басын растадым')}
                  </label>
                  {!queue?.fresh && (
                    <label className="form">
                      {t(
                        'Твой пароль руководителя в Staff Boom',
                        'Басшы ретіндегі Staff Boom құпиясөзің',
                      )}
                      <input
                        type="password"
                        name="current"
                        required
                        autoComplete="current-password"
                        maxLength={128}
                      />
                    </label>
                  )}
                  <button disabled={busy} className="btn">
                    {t('Выдать код на 10 минут', '10 минутқа код беру')}
                  </button>
                </form>
              )}
              {chosen.issued && (
                <p>
                  {t(
                    'Код уже выдан. Если он потерян, отзови его и попроси сотрудника отправить новую заявку.',
                    'Код берілді. Жоғалса, кодты жойып, жаңа өтінім сұра.',
                  )}
                </p>
              )}
              <button className="link danger" disabled={busy} onClick={() => void process(chosen, true)}>
                {chosen.issued
                  ? t('Отозвать код', 'Кодты жою')
                  : t('Отклонить заявку', 'Өтінімді қабылдамау')}
              </button>
              <button className="link" disabled={busy} onClick={close}>
                {t('К списку', 'Тізімге')}
              </button>
            </>
          )}
        </section>
      ) : (
        <>
          <div className="between">
            <b>{t('Заявки сотрудников', 'Қызметкерлердің өтінімдері')}</b>
            <button
              type="button"
              className="link"
              onClick={() => {
                fail('')
                reload()
              }}
            >
              <RefreshCw size={16} />
              {t('Обновить', 'Жаңарту')}
            </button>
          </div>
          {!queue && !error && <p>{t('Загрузка…', 'Жүктелуде…')}</p>}
          {queue?.requests.length === 0 && (
            <div className="panel pad">
              <p>
                {t(
                  'Заявок пока нет. Сотрудник может отправить заявку с экрана входа через «Забыли пароль?».',
                  'Өтінім жоқ. Қызметкер кіру экранында «Құпиясөзді ұмыттың ба?» арқылы өтінім жібере алады.',
                )}
              </p>
            </div>
          )}
          {queue?.requests.map((item) => (
            <button
              key={item.request}
              className="panel pad stack resetRow"
              onClick={() => {
                fail('')
                choose(item)
              }}
            >
              <strong>{item.name}</strong>
              <span>
                {role(item.job)} · {site(item.base)}
              </span>
              <span className="meta">
                {item.issued ? t('Код выдан', 'Код берілді') : t('Проверить заявку', 'Өтінімді тексеру')}
              </span>
            </button>
          ))}
        </>
      )}
    </>
  )
}
