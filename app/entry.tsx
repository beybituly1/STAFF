'use client'
import { awayClock, lockDelay } from '../lib/boom/lock'
import { Recovery, type OwnerTicket } from './recovery'
import { Unlock } from './unlock'
import { InstallHelp } from './install'
import { useState, useEffect, useRef, useLayoutEffect } from 'react'
import { Eye, EyeOff, Languages, Fingerprint, KeyRound, LoaderCircle, ShieldCheck } from 'lucide-react'
import {
  startAuthentication,
  browserSupportsWebAuthn,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser'
import { App } from './staff'
import { api, LoginRequired, reason, forgetView, type Session, type Device } from './online'

type Screen =
  | 'loading'
  | 'login'
  | 'pin'
  | 'register'
  | 'owner'
  | 'link'
  | 'retry'
  | 'unlinked'
  | 'recovery'
  | 'ownerReset'
  | 'updated'
type KeyRequest = { options: PublicKeyCredentialRequestOptionsJSON; ticket: string }
type Initial = Session & { screen?: Screen; pin?: boolean }
export default function Entry({
  login,
  exit,
  ownerLink,
}: {
  login: string
  exit: string
  ownerLink: string
}) {
  const [who, set] = useState<Session>()
  const [step, go] = useState<Screen>('loading')
  const [kk, language] = useState(false),
    [warn, fail] = useState(''),
    [saving, pending] = useState(false)
  const [face, hasFace] = useState(false)
  const [pinLength, setPinLength] = useState<4 | 6>(4)
  const [pin, hasPin] = useState(false),
    [passkeys, supports] = useState(false),
    [visible, show] = useState(false)
  const [deleted, confirmed] = useState(false)
  const [ticket, setTicket] = useState<OwnerTicket>()
  const ran = useRef(false)
  const retryKey = useRef<{ request: KeyRequest; until: number } | null>(null)
  const t = (a: string, b: string) => (kk ? b : a)
  const legacy = step === 'owner' || step === 'link'
  const newAccount = step === 'register' || legacy
  const isPin = step === 'pin'
  function change(screen: Screen) {
    retryKey.current = null
    setTicket(undefined)
    fail('')
    show(false)
    go(screen)
    if (!['link', 'owner'].includes(screen)) history.replaceState(null, '', '/')
  }
  async function check() {
    fail('')
    go('loading')
    try {
      const query = new URLSearchParams(location.search)
      if (query.get('recover') === '1') {
        go('recovery')
        return
      }
      const recover = query.get('recover') === 'chatgpt'
      const res = await api<Initial & Partial<OwnerTicket>>('entry', {
        legacy: recover || query.get('account') === '1',
        recover,
      })
      if (res.screen === 'ownerReset' && res.ticket && res.account && res.name) {
        setTicket({ ticket: res.ticket, account: res.account, name: res.name })
      }
      if (res.screen) {
        hasPin(!!res.pin)
        setPinLength(res.pinLength ?? 4)
        hasFace(!!res.face)
        go(res.screen === 'login' && (res.pin || res.face) ? 'pin' : res.screen)
        return
      }
      history.replaceState(null, '', '/')
      set(res)
    } catch (e) {
      go('retry')
      fail(reason(e))
    }
  }
  useEffect(() => {
    if (ran.current) return
    ran.current = true
    if (new URLSearchParams(location.search).get('deleted') === '1') {
      confirmed(true)
      history.replaceState(null, '', '/')
    }
    try {
      language(sessionStorage.getItem('lang') === 'kk')
    } catch {}
    supports(browserSupportsWebAuthn())
    void check()
  }, [])
  async function enter(form?: FormData) {
    if (saving) return
    pending(true)
    fail('')
    try {
      if (newAccount && !(await api<{ ready: boolean }>('checkBrowser')).ready) {
        await api('entry')
        if (!(await api<{ ready: boolean }>('checkBrowser')).ready) throw new LoginRequired()
      }
      let res: Session
      if (!form) {
        // A tap after an automatic prompt was dismissed can open WebAuthn synchronously.
        // Keep only unused device challenges in memory. Never retry a submitted one.
        const cached = retryKey.current
        retryKey.current = null
        const request =
          isPin && cached && cached.until > Date.now()
            ? cached.request
            : await api<KeyRequest>(isPin ? 'quickKeyBegin' : 'keyBegin')
        if (isPin) {
          if (request.options.allowCredentials?.length !== 1 || document.hidden) throw new Error()
          retryKey.current =
            cached?.request === request ? cached : { request, until: Date.now() + 90000 }
        }
        const response = await startAuthentication({ optionsJSON: request.options })
        retryKey.current = null
        res = await api(isPin ? 'quickKeyLogin' : 'keyLogin', { ticket: request.ticket, response })
      } else {
        retryKey.current = null
        res = await api(newAccount ? 'register' : isPin ? 'unlock' : 'login', {
          phone: form.get('phone'),
          password: form.get('password'),
          code: form.get('code'),
          name: form.get('name'),
          consent: form.has('consent'),
          legacy,
          pin: form.get('pin'),
        })
      }
      await api('state', { account: res.id, revision: res.db.revision, day: res.db.today })
      history.replaceState(null, '', '/')
      set(res)
    } catch (e) {
      if (e instanceof LoginRequired)
        fail(
          t(
            'Браузер не сохранил вход. Разрешите cookie и войдите по паролю.',
            'Браузер кіруді сақтамады. Cookie файлдарына рұқсат беріңіз.',
          ),
        )
      else if (!form)
        fail(
          isPin && pin
            ? t('Введи PIN или нажми значок Face ID.', 'PIN енгіз немесе Face ID белгішесін бас.')
            : t('Повтори вход с ключом или введи пароль.', 'Кілтпен қайта кір немесе құпиясөзді енгіз.'),
        )
      else {
        const msg = reason(e)
        if (isPin && msg.startsWith('PIN недоступен')) {
          change('login')
          hasPin(false)
        }
        fail(msg)
      }
    } finally {
      pending(false)
    }
  }
  const armed = !!(who?.pin || who?.face)
  useLayoutEffect(() => {
    if (!who || !armed) {
      document.documentElement.removeAttribute('data-private')
      return
    }
    const away = awayClock()
    let locked = false,
      timer = 0,
      stopped = false,
      cycle = 0
    const privacy = () => document.documentElement.setAttribute('data-private', 'yes')
    const lock = () => {
      if (locked) return
      locked = true
      // Cover the app before iOS takes its task-switcher snapshot. No network needed.
      document.documentElement.setAttribute('data-private', 'yes')
      forgetView()
      fail('')
      pending(false)
      show(false)
      hasPin(!!who.pin)
      setPinLength(who.pinLength ?? 4)
      hasFace(!!who.face)
      try {
        language(sessionStorage.getItem('lang') === 'kk')
      } catch {}
      go('pin')
      set(undefined)
    }
    const hide = () => {
      if (locked || stopped || !away.hide(Date.now())) return
      cycle++
      privacy()
      void api('pause').catch(() => {})
      timer = window.setTimeout(() => {
        if (!stopped && away.expired(Date.now())) lock()
      }, lockDelay)
    }
    const resume = () => {
      if (locked || stopped || document.hidden) return
      const action = away.show(Date.now())
      if (action === 'active') return
      window.clearTimeout(timer)
      if (action === 'lock') {
        lock()
        return
      }
      const showing = ++cycle
      // Keep the same React screen and draft. Check any revocation before uncovering it.
      void api('resume')
        .then(() => {
          if (!stopped && !locked && cycle === showing && !document.hidden)
            document.documentElement.removeAttribute('data-private')
        })
        .catch(() => {
          if (!stopped && cycle === showing) lock()
        })
    }
    const visibility = () => (document.hidden ? hide() : resume())
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', resume)
    document.addEventListener('visibilitychange', visibility)
    if (document.hidden) hide()
    else document.documentElement.removeAttribute('data-private')
    return () => {
      stopped = true
      window.clearTimeout(timer)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', resume)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [who, armed])
  function device(d: Device) {
    set((prev) =>
      !prev || (!!prev.face === d.face && !!prev.pin === d.pin && prev.pinLength === d.pinLength)
        ? prev
        : { ...prev, face: d.face, pin: d.pin, pinLength: d.pinLength },
    )
  }
  if (who)
    return (
      <App
        online={who}
        exit={exit}
        device={device}
        ownerLink={ownerLink}
        passwordChanged={() => {
          set(undefined)
          hasPin(false)
          hasFace(false)
          change('updated')
        }}
      />
    )
  if (isPin)
    return (
      <Unlock
        pin={pin}
        length={pinLength}
        face={face && passkeys}
        busy={saving}
        error={warn}
        kk={kk}
        submit={enter}
        other={() => change('login')}
        recover={() => change('recovery')}
      />
    )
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
        <div className="entry stack authStack">
          <div className="between">
            <span className="meta">
              <ShieldCheck size={17} />
              {t('Вход в команду', 'Топқа кіру')}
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
          {deleted && step === 'login' && (
            <div className="note good" role="status">
              {t('Аккаунт Staff Boom удалён.', 'Staff Boom аккаунты жойылды.')}
            </div>
          )}
          {step === 'recovery' || step === 'ownerReset' ? (
            <Recovery
              t={t}
              owner={ticket}
              ownerLink={ownerLink}
              back={() => change('login')}
              onDone={() => {
                hasPin(false)
                hasFace(false)
                change('updated')
              }}
            />
          ) : step === 'updated' ? (
            <>
              <h1>{t('Пароль изменён', 'Құпиясөз өзгертілді')}</h1>
              <div role="status" className="note good">
                {t(
                  'Войди со своим номером и новым паролем. Смены, чаты и профиль сохранены.',
                  'Өз нөмірің және жаңа құпиясөзің арқылы кір. Ауысымдар, чаттар мен профиль сақталды.',
                )}
              </div>
              <button className="btn" onClick={() => change('login')}>
                {t('Войти с новым паролем', 'Жаңа құпиясөзбен кіру')}
              </button>
              <a className="link" href={login} target="_top">
                {t('Владелец · войти через ChatGPT', 'Иесі · ChatGPT арқылы кіру')}
              </a>
            </>
          ) : step === 'loading' ? (
            <div className="empty">
              <LoaderCircle size={21} />
              {t('Проверяем доступ…', 'Тексерілуде…')}
            </div>
          ) : step === 'retry' ? (
            <>
              {new URLSearchParams(location.search).get('recover') === 'chatgpt' && (
                <a href={ownerLink} className="btn warm" target="_top">
                  {t('Подтвердить через ChatGPT', 'ChatGPT арқылы растау')}
                </a>
              )}
              <button className="btn" onClick={check}>
                {t('Повторить', 'Қайталау')}
              </button>
              <button className="link" onClick={() => change('login')}>
                {t('Войти по номеру', 'Нөмірмен кіру')}
              </button>
            </>
          ) : step === 'unlinked' ? (
            <>
              <h1>{t('Профиль не найден', 'Профиль табылмады')}</h1>
              <p>
                {t(
                  'Владельцу нужен тот же аккаунт ChatGPT, с которого создана команда. Сотрудник может восстановить доступ через руководителя.',
                  'Иесіне топты құрған ChatGPT аккаунты қажет. Қызметкер басшы арқылы кіруді қалпына келтіре алады.',
                )}
              </p>
              <button className="btn" onClick={() => change('register')}>
                {t('У меня есть приглашение', 'Шақыруым бар')}
              </button>
              <button type="button" className="link" onClick={() => change('recovery')}>
                {t('Восстановить доступ', 'Кіруді қалпына келтіру')}
              </button>
              <a href={exit} target="_top" className="link">
                {t('Сменить аккаунт', 'Аккаунтты ауыстыру')}
              </a>
            </>
          ) : (
            <>
              {!legacy && (
                <div className="segment">
                  <button
                    className={newAccount ? '' : 'selected'}
                    aria-pressed={!newAccount}
                    disabled={saving}
                    onClick={() => change('login')}
                  >
                    {t('Вход', 'Кіру')}
                  </button>
                  <button
                    className={newAccount ? 'selected' : ''}
                    aria-pressed={newAccount}
                    disabled={saving}
                    onClick={() => change('register')}
                  >
                    {t('Регистрация', 'Тіркелу')}
                  </button>
                </div>
              )}
              <div className="authTitle">
                <div>
                  <h1>
                    {step === 'owner'
                      ? t('Создай команду', 'Топ құру')
                      : step === 'link'
                        ? t('Привяжи номер', 'Нөмірді қосу')
                        : newAccount
                          ? t('Войти по приглашению', 'Шақырумен кіру')
                          : t('Мои смены', 'Менің ауысымдарым')}
                  </h1>
                  <p>
                    {legacy
                      ? t(
                          'ChatGPT подтверждён. Укажи номер и придумай первый пароль для Staff Boom. Старый пароль и приглашение не нужны.',
                          'ChatGPT расталды. Нөміріңді көрсетіп, Staff Boom үшін алғашқы құпиясөзді орнат. Шақыру коды қажет емес.',
                        )
                      : newAccount
                        ? t(
                            'Вставь код от руководителя. Он определит филиал и должность.',
                            'Басшының кодын енгіз. Ол филиал мен лауазымды анықтайды.',
                          )
                        : t('График, замены и чаты команды', 'Кесте, ауысымдар және топ чаттары')}
                  </p>
                </div>
                {!newAccount && <img src="/art/cup.webp" alt="" />}
              </div>
              <form
                key={step}
                className="stack loginForm"
                onSubmit={(e) => {
                  e.preventDefault()
                  void enter(new FormData(e.currentTarget))
                }}
              >
                {step === 'register' && (
                  <label className="form">
                    {t('Код приглашения', 'Шақыру коды')}
                    <input
                      name="code"
                      required
                      maxLength={64}
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      placeholder={t('Код от руководителя', 'Басшының коды')}
                    />
                  </label>
                )}
                {newAccount && step !== 'link' && (
                  <label className="form">
                    {t('Имя для команды', 'Топтағы атың')}
                    <input
                      name="name"
                      required
                      minLength={2}
                      maxLength={40}
                      autoComplete="nickname"
                      placeholder={t('Имя или псевдоним', 'Атың немесе бүркеншік ат')}
                    />
                  </label>
                )}
                <label className="form">
                  {t('Номер телефона', 'Телефон нөмірі')}
                  <input
                    name="phone"
                    type="tel"
                    required
                    maxLength={32}
                    inputMode="tel"
                    autoComplete="username"
                    placeholder="+7 700 000 00 00"
                  />
                </label>
                <div className="form">
                  <div className="between passwordLabel">
                    <label htmlFor="staffPassword">
                      {newAccount
                        ? t('Придумай пароль Staff Boom', 'Staff Boom құпиясөзін жаса')
                        : t('Пароль', 'Құпиясөз')}
                    </label>
                    {!newAccount && (
                      <button
                        className="link"
                        type="button"
                        disabled={saving}
                        onClick={() => change('recovery')}
                      >
                        {t('Забыли пароль?', 'Құпиясөзді ұмыттың ба?')}
                      </button>
                    )}
                  </div>
                  <div className="passwordBox">
                    <input
                      id="staffPassword"
                      required
                      name="password"
                      type={visible ? 'text' : 'password'}
                      minLength={newAccount ? 12 : 1}
                      maxLength={128}
                      autoComplete={newAccount ? 'new-password' : 'current-password'}
                      placeholder={
                        newAccount
                          ? t('От 12 символов', 'Кемінде 12 таңба')
                          : t('Введи пароль', 'Құпиясөзді енгіз')
                      }
                    />
                    <button
                      type="button"
                      aria-label={
                        visible
                          ? t('Скрыть пароль', 'Құпиясөзді жасыру')
                          : t('Показать пароль', 'Құпиясөзді көрсету')
                      }
                      onClick={() => show(!visible)}
                    >
                      {visible ? <EyeOff size={20} /> : <Eye size={20} />}
                    </button>
                  </div>
                </div>
                {newAccount && (
                  <>
                    <p>
                      {t(
                        'Номер служит логином, SMS не придёт. Придумай отдельный пароль для Staff Boom и сохрани его.',
                        'Нөмір логин ретінде қолданылады. SMS келмейді. Жеке құпиясөз ойлап тауып, сақта.',
                      )}
                    </p>
                    <label className="row agree">
                      <input type="checkbox" name="consent" required />
                      {t(
                        'Согласен на хранение данных входа, профиля, смен и сообщений для пилота.',
                        'Кіру деректері, профиль, ауысымдар мен хаттар сақталуына келісемін.',
                      )}
                    </label>
                  </>
                )}
                {warn && (
                  <div className="note" role="alert">
                    {warn}
                  </div>
                )}
                <button className="btn" disabled={saving}>
                  {saving
                    ? t('Проверяем…', 'Тексерілуде…')
                    : step === 'owner'
                      ? t('Создать команду', 'Топ құру')
                      : step === 'link'
                        ? t('Сохранить и войти', 'Сақтап кіру')
                        : newAccount
                          ? t('Присоединиться', 'Қосылу')
                          : t('Войти', 'Кіру')}
                </button>
              </form>
              {!newAccount && passkeys && (
                <button className="link quickKey" disabled={saving} onClick={() => void enter()}>
                  <Fingerprint size={20} />
                  {t('Face ID или отпечаток пальца', 'Face ID немесе саусақ ізі')}
                </button>
              )}
              {legacy ? (
                <button className="link" disabled={saving} onClick={() => change('login')}>
                  {t('К входу по паролю', 'Құпиясөзбен кіру')}
                </button>
              ) : (
                !newAccount && (
                  <>
                    {pin && (
                      <button className="link" disabled={saving} onClick={() => change('pin')}>
                        {t('Ввести PIN', 'PIN енгізу')}
                      </button>
                    )}
                    <button className="btn warm" disabled={saving} onClick={() => change('register')}>
                      <KeyRound />
                      {t('У меня есть код приглашения', 'Шақыру кодым бар')}
                    </button>
                    <a className="link existing" href={login} target="_top">
                      {t(
                        'Владелец или прежний вход через ChatGPT',
                        'Иесі немесе бұрынғы ChatGPT арқылы кіру',
                      )}
                    </a>
                  </>
                )
              )}
            </>
          )}
          {step === 'retry' && warn && (
            <div className="note" role="alert">
              {warn}
            </div>
          )}
          {step === 'login' && <InstallHelp kk={kk} />}
          <details className="privacy">
            <summary>{t('Какие данные сохраняются', 'Қандай деректер сақталады')}</summary>
            <p>
              {t(
                'Это независимый пилот. Для теста используй псевдоним и пробный номер. Введённый номер не показывается коллегам и не подтверждается по SMS.',
                'Бұл тәуелсіз сынақ. Бүркеншік ат пен сынақ нөмірін қолдан. Нөмір әріптестерге көрінбейді, SMS арқылы расталмайды.',
              )}
            </p>
            <p>
              {t(
                'В облачной базе хранятся защищённые значения для проверки номера и пароля, профиль, смены, заявки, сообщения и отзывы. Быстрый вход использует cookie устройства или ключ доступа. Биометрия остаётся на устройстве.',
                'Бұлтта нөмір мен құпиясөзді тексеруге арналған қорғалған мәндер, профиль, ауысымдар, өтінімдер, хаттар және пікірлер сақталады. Биометрия құрылғыда қалады.',
              )}
            </p>
            <p>
              {t(
                'Для владельца и прежних профилей сохраняется связь с аккаунтом ChatGPT. Удалить свой аккаунт можно в разделе «Профиль».',
                'Иесі мен бұрынғы профильдер үшін ChatGPT байланысы сақталады. Аккаунтты «Профиль» бөлімінде жоюға болады.',
              )}
            </p>
          </details>
        </div>
      </article>
    </main>
  )
}
