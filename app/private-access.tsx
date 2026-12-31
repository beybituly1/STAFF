'use client'
import { useState, useRef } from 'react'
import { KeyRound, ShieldCheck, Copy } from 'lucide-react'
import { api, reason } from './online'
type T = (ru: string, kz: string) => string
export function Brand({ activate }: { activate?: () => void }) {
  const taps = useRef({ start: 0, n: 0 })
  const mark = (
    <>
      <img className="brandMark" src="/art/mark.png" alt="" />
      <strong className="staffWord">STAFF</strong>
    </>
  )
  if (!activate) return <div className="row">{mark}</div>
  return (
    <button
      type="button"
      className="row staffMark"
      onClick={() => {
        const now = Date.now()
        if (now - taps.current.start > 3500) taps.current = { start: now, n: 0 }
        if (++taps.current.n === 5) {
          taps.current.n = 0
          activate()
        }
      }}
    >
      {mark}
    </button>
  )
}
export function PrivateEntry({
  t,
  back,
  login,
  recover,
}: {
  t: T
  back: () => void
  login: string
  recover: string
}) {
  const [ready, set] = useState(false),
    [err, fail] = useState(''),
    [busy, wait] = useState(false)
  return (
    <>
      <h1>{t('Личный вход', 'Жеке кіру')}</h1>
      {ready ? (
        <>
          <p>
            {t('Подтверди свой аккаунт в течение пяти минут.', 'Бес минут ішінде аккаунтыңды раста.')}
          </p>
          <a className="btn" href={login} target="_top">
            {t('Войти через ChatGPT', 'ChatGPT арқылы кіру')}
          </a>
          <a className="btn warm" href={recover} target="_top">
            {t('Восстановить пароль через ChatGPT', 'ChatGPT арқылы құпиясөзді қалпына келтіру')}
          </a>
        </>
      ) : (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            const data = new FormData(e.currentTarget)
            e.currentTarget.reset()
            wait(true)
            fail('')
            try {
              await api('privateUnlock', { code: data.get('privateCode') })
              set(true)
            } catch (e) {
              fail(reason(e))
            } finally {
              wait(false)
            }
          }}
        >
          <label className="form">
            {t('Личный код', 'Жеке код')}
            <input
              name="privateCode"
              type="password"
              autoComplete="off"
              inputMode="numeric"
              maxLength={8}
              pattern="[0-9]{8}"
              placeholder={t('8 цифр', '8 сан')}
              autoFocus
              required
            />
          </label>
          {err && (
            <div className="note" role="alert">
              {err}
            </div>
          )}
          <button className="btn" disabled={busy}>
            {t('Продолжить', 'Жалғастыру')}
          </button>
        </form>
      )}
      <button className="link" onClick={back}>
        {t('К обычному входу', 'Кіру бетіне')}
      </button>
    </>
  )
}
export function Secret({ t, account, back }: { t: T; account: string; back: () => void }) {
  const [code, set] = useState(''),
    [err, fail] = useState(''),
    [busy, wait] = useState(false),
    [copied, note] = useState(false)
  return (
    <section className="panel pad stack">
      <div className="row">
        <ShieldCheck size={22} color="var(--sage)" />
        <h3>{t('Только для тебя', 'Тек өзің үшін')}</h3>
      </div>
      <p>
        {t(
          'На экране входа по номеру нажми на логотип STAFF пять раз. Введи личный код и подтверди свой аккаунт ChatGPT. Так же можно восстановить пароль.',
          'Нөмірмен кіру бетінде STAFF белгісін бес рет бас. Жеке кодты енгізіп, ChatGPT аккаунтыңды раста. Құпиясөзді де осы жолмен қалпына келтіруге болады.',
        )}
      </p>
      {code ? (
        <>
          <code className="staffSecret">{code}</code>
          <p>
            {t(
              'Код виден один раз. Сохрани его в надёжном месте. Никому не отправляй.',
              'Код бір рет көрсетіледі. Қауіпсіз жерде сақта. Ешкімге жіберме.',
            )}
          </p>
          <button
            className="btn warm"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(code)
                note(true)
              } catch {
                fail(t('Выдели код и скопируй вручную', 'Кодты қолмен көшір'))
              }
            }}
          >
            <Copy />
            {copied ? t('Скопировано', 'Көшірілді') : t('Скопировать', 'Көшіру')}
          </button>
          <button className="btn" onClick={back}>
            {t('Я сохранил код', 'Кодты сақтадым')}
          </button>
        </>
      ) : (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            wait(true)
            fail('')
            try {
              const r = await api<{ code: string }>('privateCode', {
                account,
                password: new FormData(e.currentTarget).get('password'),
              })
              set(r.code)
            } catch (e) {
              fail(reason(e))
            } finally {
              wait(false)
            }
          }}
        >
          <p>
            {t(
              'Новый код заменит старый. Вход по номеру, PIN и биометрия продолжат работать.',
              'Жаңа код алдыңғысын ауыстырады. Нөмір, PIN және биометрия арқылы кіру сақталады.',
            )}
          </p>
          <label className="form">
            {t('Твой пароль STAFF', 'STAFF құпиясөзің')}
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={128}
            />
          </label>
          <button className="btn" disabled={busy}>
            <KeyRound />
            {t('Получить личный код', 'Жеке код алу')}
          </button>
        </form>
      )}
      {err && (
        <div className="note" role="alert">
          {err}
        </div>
      )}
    </section>
  )
}
