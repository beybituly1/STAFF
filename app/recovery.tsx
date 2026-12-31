'use client'
import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react'
import { api, forgetView, reason } from './online'
type Translate = (a: string, b: string) => string
export type OwnerTicket = { name: string; account: string; ticket: string }
export function PasswordEditor({
  t,
  owner,
  account,
  phone,
  backup = false,
  onDone,
}: {
  t: Translate
  owner?: OwnerTicket
  account?: string
  phone?: string
  backup?: boolean
  onDone: () => void
}) {
  const [busy, setBusy] = useState(false),
    [error, fail] = useState(''),
    [visible, show] = useState(false)
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const form = new FormData(e.currentTarget)
    if (form.get('password') !== form.get('repeat')) {
      fail(t('Новые пароли не совпадают', 'Жаңа құпиясөздер сәйкес келмейді'))
      return
    }
    setBusy(true)
    fail('')
    try {
      const password = form.get('password')
      const result = await api<{ updated: boolean }>(
        owner ? 'ownerReset' : account ? 'changePassword' : backup ? 'restoreBackup' : 'finishReset',
        owner
          ? { account: owner.account, ticket: owner.ticket, password }
          : account
            ? { account, current: form.get('current'), password }
            : { phone: phone || form.get('phone'), code: form.get('code'), password },
      )
      if (result.updated) {
        forgetView()
        onDone()
      }
    } catch (e) {
      fail(reason(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="stack loginForm passwordEdit" onSubmit={save}>
      {owner && (
        <>
          <span className="meta">
            <ShieldCheck size={18} />
            {t('Владелец', 'Иесі')} · {owner.name}
          </span>
          <p>
            {t(
              'Аккаунт ChatGPT подтверждён. Придумай новый пароль для STAFF в течение 10 минут. Старый пароль не нужен.',
              'ChatGPT аккаунты расталды. 10 минут ішінде STAFF үшін жаңа құпиясөз жаса. Бұрынғы құпиясөз қажет емес.',
            )}
          </p>
        </>
      )}
      {account && (
        <label className="form">
          {t('Текущий пароль STAFF', 'Қазіргі STAFF құпиясөзі')}
          <input
            type="password"
            name="current"
            required
            maxLength={128}
            autoComplete="current-password"
          />
        </label>
      )}
      {!account && !owner && (
        <>
          {phone ? (
            <div className="note" role="status">
              {t(
                'Если номер зарегистрирован, заявка доступна руководителю в течение часа. Обратись к нему лично за кодом. SMS не придёт.',
                'Нөмір тіркелген болса, өтінім бір сағат бойы басшыға көрінеді. Кодты басшыдан жеке ал. SMS келмейді.',
              )}
              <strong className="resetPhone">{phone}</strong>
            </div>
          ) : (
            <Phone t={t} />
          )}
          <label className="form">
            {backup ? t('Резервный код', 'Қосалқы код') : t('Код от руководителя', 'Басшы берген код')}
            <input
              name="code"
              required
              type="text"
              inputMode={backup ? 'text' : 'numeric'}
              autoComplete="one-time-code"
              maxLength={backup ? 48 : 8}
              pattern={backup ? undefined : '[0-9]{8}'}
              placeholder={
                backup
                  ? t('24 символа', '24 таңба')
                  : t('8 цифр · действует 10 минут', '8 сан · 10 минут жарамды')
              }
            />
          </label>
        </>
      )}
      <div className="form">
        <label htmlFor="newStaffPassword">{t('Новый пароль STAFF', 'Жаңа STAFF құпиясөзі')}</label>
        <div className="passwordBox">
          <input
            id="newStaffPassword"
            type={visible ? 'text' : 'password'}
            name="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            placeholder={t('От 12 символов', 'Кемінде 12 таңба')}
            required
          />
          <button
            type="button"
            aria-pressed={visible}
            aria-label={t('Показать новые пароли', 'Жаңа құпиясөздерді көрсету')}
            onClick={() => show(!visible)}
          >
            {visible ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </div>
      </div>
      <label className="form">
        {t('Повтори новый пароль', 'Жаңа құпиясөзді қайтала')}
        <input
          name="repeat"
          type={visible ? 'text' : 'password'}
          required
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
        />
      </label>
      <p className="minor">
        {t(
          'Смены и переписки сохранятся. На всех устройствах нужно будет войти заново и снова настроить PIN и Face ID.',
          'Ауысымдар мен хаттар сақталады. Барлық құрылғыда қайта кіріп, PIN мен Face ID-ді қайта баптау керек.',
        )}
      </p>
      {error && (
        <div role="alert" className="note">
          {error}
        </div>
      )}
      <button className="btn" disabled={busy}>
        {busy ? t('Сохраняем…', 'Сақталуда…') : t('Сохранить новый пароль', 'Жаңа құпиясөзді сақтау')}
      </button>
    </form>
  )
}
function Phone({ t }: { t: Translate }) {
  return (
    <label className="form">
      {t('Номер телефона', 'Телефон нөмірі')}
      <input
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="username"
        maxLength={32}
        required
        placeholder="+7 700 000 00 00"
      />
    </label>
  )
}
export function Recovery({
  owner,
  ownerLink,
  t,
  back,
  onDone,
}: {
  owner?: OwnerTicket
  ownerLink: string
  t: Translate
  back: () => void
  onDone: () => void
}) {
  const [phase, set] = useState<'request' | 'code' | 'backup'>(owner ? 'code' : 'request'),
    [phone, remember] = useState(''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  async function ask(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    wait(true)
    fail('')
    const number = String(new FormData(e.currentTarget).get('phone') || '')
    try {
      await api('requestReset', { phone: number })
      remember(number)
      set('code')
    } catch (e) {
      fail(reason(e))
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <div className="authTitle">
        <h1>
          {phase === 'request'
            ? t('Восстановить доступ', 'Кіруді қалпына келтіру')
            : t('Новый пароль', 'Жаңа құпиясөз')}
        </h1>
      </div>
      {phase === 'request' ? (
        <>
          <p>
            {t(
              'Если у тебя своя компания или несколько команд, используй личный резервный код.',
              'Өз компанияң немесе бірнеше тобың болса, жеке қосалқы кодты қолдан.',
            )}
          </p>
          <button
            className="btn"
            onClick={() => {
              remember('')
              set('backup')
            }}
          >
            {t('Ввести резервный код', 'Қосалқы кодты енгізу')}
          </button>
          <section className="ownerRecovery stack">
            <h3 className="row">
              <ShieldCheck size={19} />
              {t('Владелец STAFF', 'STAFF иесі')}
            </h3>
            <p>
              {t(
                'Выбери тот аккаунт ChatGPT, с которого создана команда. Вводить старый пароль STAFF не нужно.',
                'Топты құрған ChatGPT аккаунтын таңда. Бұрынғы STAFF құпиясөзі қажет емес.',
              )}
            </p>
            <a className="btn" href={ownerLink} target="_top">
              {t('Восстановить через ChatGPT', 'ChatGPT арқылы қалпына келтіру')}
            </a>
          </section>
          <form onSubmit={ask} className="stack loginForm">
            <h3 className="row">
              <KeyRound size={19} />
              {t('Я сотрудник', 'Мен қызметкермін')}
            </h3>
            <p>
              {t(
                'Введи номер, с которым регистрировался. Руководитель сможет лично передать тебе одноразовый код.',
                'Тіркелген нөміріңді енгіз. Басшы саған бір реттік кодты жеке береді.',
              )}
            </p>
            <Phone t={t} />
            {error && (
              <div className="note" role="alert">
                {error}
              </div>
            )}
            <button className="btn warm" disabled={busy}>
              {busy
                ? t('Отправляем…', 'Жіберілуде…')
                : t('Запросить код у руководителя', 'Басшыдан код сұрау')}
            </button>
            <button
              type="button"
              className="link"
              disabled={busy}
              onClick={() => {
                remember('')
                set('code')
              }}
            >
              {t('У меня уже есть код', 'Менде код бар')}
            </button>
          </form>
        </>
      ) : (
        <>
          <PasswordEditor
            backup={phase === 'backup'}
            owner={owner}
            phone={phone}
            t={t}
            onDone={onDone}
          />
          {owner ? (
            <a className="link" target="_top" href={ownerLink}>
              {t('Подтвердить ChatGPT ещё раз', 'ChatGPT аккаунтын қайта растау')}
            </a>
          ) : (
            <button
              className="link"
              onClick={() => {
                set('request')
                fail('')
              }}
            >
              {t('Другой номер или новый запрос', 'Басқа нөмір немесе жаңа сұрау')}
            </button>
          )}
        </>
      )}
      <button className="link" disabled={busy} onClick={back}>
        {t('Вернуться ко входу', 'Кіруге оралу')}
      </button>
    </>
  )
}
