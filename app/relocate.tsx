'use client'
import { useState } from 'react'
import { api, reason } from './online'
export function Relocate({ t, account }: { t: (r: string, k: string) => string; account: string }) {
  const [error, set] = useState(''),
    [busy, wait] = useState(false)
  return (
    <section className="panel pad stack">
      <h2>{t('Проверка нового адреса', 'Жаңа мекенжайды тексеру')}</h2>
      <b>app.staff-kz.workers.dev</b>
      <p>
        {t(
          'Рабочий график и чаты останутся здесь. Для входа в копию подтверди пароль STAFF. Затем укажи свой номер и задай пароль для нового адреса. Права владельца останутся у тебя.',
          'Кесте мен чаттар осында қалады. Көшірмеге кіру үшін STAFF құпиясөзін раста. Жаңа сайтта нөміріңді енгізіп, құпиясөз орнат. Иесінің құқықтары өзіңде қалады.',
        )}
      </p>
      <p className="minor">
        {t(
          'Переход действует пять минут. Никому не пересылай ссылку. PIN и биометрию на новом адресе нужно настроить заново.',
          'Сілтеме бес минут жарамды. Оны ешкімге берме. Жаңа мекенжайда PIN мен биометрияны қайта орнат.',
        )}
      </p>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          wait(true)
          set('')
          const f = new FormData(e.currentTarget)
          try {
            const { ticket } = await api<{ ticket: string }>('beginMove', {
              account,
              password: f.get('password'),
            })
            location.assign('https://app.staff-kz.workers.dev/#move=' + ticket)
          } catch (e) {
            set(reason(e))
            wait(false)
          }
        }}
      >
        <label className="form">
          {t('Твой пароль STAFF', 'STAFF құпиясөзің')}
          <input
            required
            type="password"
            autoComplete="current-password"
            name="password"
            maxLength={128}
          />
        </label>
        {error && (
          <div role="alert" className="note">
            {error}
          </div>
        )}
        <button className="btn" disabled={busy}>
          {t('Открыть новый STAFF', 'Жаңа STAFF ашу')}
        </button>
      </form>
    </section>
  )
}
