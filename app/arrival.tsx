'use client'
import { useState } from 'react'
import { api, reason, selectCompany, type Session } from './online'
import { Brand } from './private-access'
import { ShieldCheck } from 'lucide-react'
export function Arrival({
  ticket,
  done,
  t,
}: {
  ticket: string
  done: (v: Session) => void
  t: (ru: string, kz: string) => string
}) {
  const [error, fail] = useState(''),
    [busy, wait] = useState(false)
  return (
    <main className="gate">
      <article className="access">
        <div className="cover">
          <Brand />
          <div className="covertext">{t('Переход на новый адрес', 'Жаңа мекенжайға көшу')}</div>
        </div>
        <div className="entry stack authStack">
          <h1>{t('Перенос профиля', 'Профильді көшіру')}</h1>
          <p>
            {t(
              'Укажи свой номер и задай пароль для нового STAFF. Эта копия предназначена для проверки. Вход на прежнем сайте сохранится.',
              'Нөміріңді енгізіп, жаңа STAFF үшін құпиясөз орнат. Бұл тексеру көшірмесі. Бұрынғы сайт қолжетімді болып қалады.',
            )}
          </p>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault()
              if (busy) return
              const form = new FormData(e.currentTarget)
              if (form.get('password') !== form.get('repeat')) {
                fail(t('Пароли не совпадают', 'Құпиясөздер сәйкес емес'))
                return
              }
              wait(true)
              fail('')
              try {
                if (!(await api<{ ready: boolean }>('checkBrowser')).ready) {
                  await api('entry')
                  if (!(await api<{ ready: boolean }>('checkBrowser')).ready)
                    throw new Error(t('Разреши cookie в браузере', 'Браузерде cookie рұқсат ет'))
                }
                const session = await api<Session>('arrive', {
                  ticket,
                  phone: form.get('phone'),
                  password: form.get('password'),
                  consent: form.has('consent'),
                })
                selectCompany(session)
                done(session)
              } catch (e) {
                fail(reason(e))
              } finally {
                wait(false)
              }
            }}
          >
            <label className="form">
              {t('Номер телефона', 'Телефон нөмірі')}
              <input
                autoComplete="tel"
                type="tel"
                name="phone"
                required
                placeholder="+7 700 000 00 00"
                maxLength={34}
              />
            </label>
            <label className="form">
              {t('Пароль от 12 символов', 'Кемінде 12 таңбалы құпиясөз')}
              <input
                type="password"
                name="password"
                required
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
              />
            </label>
            <label className="form">
              {t('Повтори пароль', 'Құпиясөзді қайтала')}
              <input
                type="password"
                name="repeat"
                required
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
              />
            </label>
            <label className="row agree">
              <input type="checkbox" name="consent" required />
              {t(
                'Это мой профиль. Подтверждаю перенос в STAFF и сохранение данных на новом сервере.',
                'Бұл менің профилім. Жаңа серверге көшіруге және деректерді сақтауға келісемін.',
              )}
            </label>
            {error && (
              <div role="alert" className="note">
                {error}
              </div>
            )}
            <button className="btn" disabled={busy}>
              <ShieldCheck />
              {t('Подтвердить вход', 'Профильді көшіру')}
            </button>
            <a className="link" href="/">
              {t('Вернуться ко входу', 'Кіруге оралу')}
            </a>
          </form>
        </div>
      </article>
    </main>
  )
}
