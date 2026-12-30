'use client'
import { useState, useEffect } from 'react'
import { Languages, ShieldCheck, KeyRound, LoaderCircle } from 'lucide-react'
import { App } from './staff'
import { api, LoginRequired, reason, type Session } from './online'
export default function Entry({ login, exit }: { login: string; exit: string }) {
  const [who, set] = useState<Session>()
  const [step, go] = useState<'loading' | 'login' | 'enroll' | 'owner' | 'retry'>('loading')
  const [kk, language] = useState(false),
    [warn, fail] = useState(''),
    [saving, pending] = useState(false)
  const t = (a: string, b: string) => (kk ? b : a)
  async function check() {
    fail('')
    go('loading')
    try {
      const data = (await api('state')) as Session & { join?: boolean; owner?: boolean }
      if (data.join) {
        go(data.owner ? 'owner' : 'enroll')
        return
      }
      set(data)
    } catch (e) {
      if (e instanceof LoginRequired) go('login')
      else {
        go('retry')
        fail(reason(e))
      }
    }
  }
  useEffect(() => {
    try {
      language(sessionStorage.getItem('lang') === 'kk')
    } catch {}
    void check()
  }, [])
  if (who) return <App online={who} exit={exit} />
  const joining = step === 'enroll' || step === 'owner'
  return (
    <main className="gate">
      <article className="access">
        <div className="cover">
          <div className="row">
            <img className="brandMark" src="/art/mark.png" alt="" />
            <img className="word" src="/art/wordmark.png" alt="Staff Boom" />
          </div>
          <div className="covertext">{t('Алматы · Пилот', 'Алматы · Пилот')}</div>
        </div>
        <div className="entry stack">
          <div className="between">
            <span className="meta">
              <ShieldCheck size={17} />
              {t('Доступ по приглашению', 'Шақырумен кіру')}
            </span>
            <button
              className="chip"
              onClick={() => {
                language(!kk)
                try {
                  sessionStorage.setItem('lang', kk ? 'ru' : 'kk')
                } catch {}
              }}
            >
              <Languages size={17} />
              {kk ? 'Русский' : 'Қазақша'}
            </button>
          </div>
          {step === 'loading' ? (
            <div className="empty">
              <LoaderCircle size={21} />
              {t('Проверяем доступ…', 'Тексерілуде…')}
            </div>
          ) : step === 'retry' ? (
            <button className="btn" onClick={check}>
              {t('Повторить', 'Қайталау')}
            </button>
          ) : !joining ? (
            <>
              <div className="welcome">
                <img src="/art/cup.webp" alt="" />
                <h1>{t('Смены команды', 'Команда ауысымдары')}</h1>
              </div>
              <p className="intro">
                {t(
                  'Проверяй график, находи замену и договаривайся с коллегами из других филиалов.',
                  'Кестеңді қарап, басқа филиалдардағы әріптестермен ауысымды келіс.',
                )}
              </p>
              <a className="btn" href={login} target="_top">
                {t('Войти через ChatGPT', 'ChatGPT арқылы кіру')}
              </a>
              <div className="row startHint">
                <KeyRound size={20} />
                <p>
                  {t(
                    'Впервые здесь? После входа введи код от руководителя. Владельцу код не нужен.',
                    'Алғаш рет кірдің бе? Басшы берген кодты енгіз. Иесіне код қажет емес.',
                  )}
                </p>
              </div>
            </>
          ) : (
            <>
              <div>
                <h1>
                  {step === 'owner'
                    ? t('Создать команду', 'Топ құру')
                    : t('Присоединиться', 'Топқа қосылу')}
                </h1>
                <p>
                  {step === 'owner'
                    ? t(
                        'Ты владелец Staff Boom. После регистрации пригласи управляющего.',
                        'Сен Staff Boom иесісің. Тіркелген соң басқарушыны шақыр.',
                      )
                    : t(
                        'Код определит филиал и должность. В следующий раз просто войди в тот же аккаунт ChatGPT.',
                        'Код филиал мен лауазымды белгілейді. Келесі жолы осы аккаунтпен кір.',
                      )}
                </p>
              </div>
              <form
                className="stack"
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (saving) return
                  const data = new FormData(e.currentTarget)
                  pending(true)
                  fail('')
                  try {
                    const s = await api('enroll', {
                      name: data.get('name'),
                      code: data.get('code'),
                      consent: data.has('consent'),
                    })
                    if (s.db) set(s)
                    else await check()
                  } catch (err) {
                    if (err instanceof LoginRequired) go('login')
                    else fail(reason(err))
                  } finally {
                    pending(false)
                  }
                }}
              >
                {step === 'enroll' && (
                  <label className="form">
                    {t('Код приглашения', 'Шақыру коды')}
                    <input
                      name="code"
                      required
                      maxLength={64}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder={t('Вставь код', 'Кодты енгіз')}
                    />
                  </label>
                )}
                <label className="form">
                  {t('Имя для команды', 'Топтағы атың')}
                  <input
                    name="name"
                    required
                    minLength={2}
                    maxLength={40}
                    autoComplete="off"
                    placeholder={t('Можно использовать псевдоним', 'Бүркеншік ат қолдануға болады')}
                  />
                </label>
                <label className="row agree">
                  <input required type="checkbox" name="consent" />
                  {t(
                    'Согласен на хранение профиля, смен и сообщений для работы пилота.',
                    'Пилот үшін профиль, ауысым және хабарламалар сақталуына келісемін.',
                  )}
                </label>
                <button className="btn" disabled={saving}>
                  {saving
                    ? '…'
                    : step === 'owner'
                      ? t('Создать команду', 'Топ құру')
                      : t('Присоединиться', 'Қосылу')}
                </button>
              </form>
              <a className="link" href={exit} target="_top">
                {t('Выйти из аккаунта', 'Шығу')}
              </a>
            </>
          )}
          {warn && (
            <div className="note" role="alert">
              {warn}
            </div>
          )}
          <details className="privacy">
            <summary>{t('Какие данные сохраняются', 'Қандай деректер сақталады')}</summary>
            <p>
              {t(
                'Это независимый пилот Staff Boom. Используй псевдоним и тестовые данные. Не указывай телефон, пароли или документы.',
                'Staff Boom — тәуелсіз пилот. Бүркеншік ат пен сынақ деректерін қолдан. Телефон, құпиясөз және құжат енгізбе.',
              )}
            </p>
            <p>
              {t(
                'Для входа проверяются идентификатор и почта аккаунта ChatGPT. В базе сохраняется связь профиля с идентификатором. Команда видит профиль и отзывы, руководители отдела — график и заявки, собеседники — сообщения.',
                'Кіру үшін ChatGPT идентификаторы мен поштасы тексеріледі. Профиль идентификаторға тіркеледі. Команда профиль мен пікірлерді, басшылар кестені, қатысушылар хаттарды көреді.',
              )}
            </p>
            <p>
              {t(
                'Данные хранятся в облачной базе пилота до удаления. Для отзыва согласия и удаления данных обратись к организатору, который выдал приглашение.',
                'Деректер бұлт базасында жойылғанша сақталады. Келісімді қайтарып, деректерді жою үшін шақыру берген ұйымдастырушыға хабарлас.',
              )}
            </p>
          </details>
        </div>
      </article>
    </main>
  )
}
