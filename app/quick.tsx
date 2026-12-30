'use client'
import { useState, useEffect } from 'react'
import { Fingerprint, LockKeyhole } from 'lucide-react'
import {
  startRegistration,
  browserSupportsWebAuthn,
  type PublicKeyCredentialCreationOptionsJSON,
} from '@simplewebauthn/browser'
import { api, reason, leave, type Device } from './online'

type State = Device & { fresh: boolean; keys: number }
export function Quick({
  exit,
  t,
  account,
  device,
  recoveryLink,
}: {
  recoveryLink: string
  account: string
  device: (d: Device) => void
  exit: string
  t: (a: string, b: string) => string
}) {
  const [state, show] = useState<State>(),
    [busy, work] = useState(false),
    [note, report] = useState(''),
    [err, fail] = useState('')
  const [bio, supports] = useState(false)
  useEffect(() => {
    supports(browserSupportsWebAuthn())
    api<State>('security')
      .then(show)
      .catch((e) => fail(reason(e)))
  }, [])
  async function run(op: string, msg: string, form?: HTMLFormElement) {
    if (busy) return
    work(true)
    report('')
    fail('')
    try {
      if (op === 'confirmPassword' && form) {
        const data = new FormData(form)
        await api(op, { account, password: data.get('password') })
        form.reset()
      } else if (op === 'setPin' && form) {
        const data = new FormData(form),
          pin = data.get('pin')
        if (pin !== data.get('repeat'))
          throw new Error(t('Коды не совпадают', 'PIN кодтары бірдей емес'))
        await api(op, { pin })
        form.reset()
      } else if (op === 'passkey') {
        const { options, ticket } = await api<{
          ticket: string
          options: PublicKeyCredentialCreationOptionsJSON
        }>('addKeyBegin')
        const response = await startRegistration({ optionsJSON: options }).catch(() => {
          throw new Error(
            t(
              'Ключ не создан. Можно повторить или выбрать PIN.',
              'Кілт жасалмады. Қайталаңыз немесе PIN таңдаңыз.',
            ),
          )
        })
        await api('addKeyFinish', { ticket, response })
      } else if (op === 'lock') {
        await leave(exit, true)
        return
      } else await api(op)
      const updated = await api<State>('security')
      show(updated)
      device(updated)
      if (op === 'setPin' && !updated.pin)
        throw new Error(
          t(
            'Не удалось сохранить PIN. Разреши cookie и повтори.',
            'PIN сақталмады. Cookie файлдарына рұқсат беріп, қайтала.',
          ),
        )
      report(msg)
    } catch (e) {
      fail(reason(e))
      if (reason(e).includes('подтвердите пароль'))
        show((prev) => (prev ? { ...prev, fresh: false } : prev))
    } finally {
      work(false)
    }
  }
  return (
    <>
      <p>
        {t(
          'Настрой вход на личном телефоне. Открывай Staff Boom с той же иконки, где настроил PIN. После сворачивания приложение будет блокироваться.',
          'Жеке телефоныңда бапта. PIN орнатқан белгіше арқылы кір. Қолданбадан шыққанда экран құлыпталады.',
        )}
      </p>
      {err && (
        <div role="alert" className="note">
          {err}
        </div>
      )}
      {note && (
        <div role="status" className="note good">
          {note}
        </div>
      )}
      {state && (
        <>
          {!state.fresh && (
            <form
              className="panel pad stack"
              onSubmit={(e) => {
                e.preventDefault()
                void run(
                  'confirmPassword',
                  t('Пароль подтверждён. Можно изменить настройки.', 'Құпиясөз расталды.'),
                  e.currentTarget,
                )
              }}
            >
              <p>
                {state.pin
                  ? t('PIN включён на этом устройстве.', 'Бұл құрылғыда PIN қосулы.')
                  : t('PIN на этом устройстве не настроен.', 'Бұл құрылғыда PIN орнатылмаған.')}
              </p>
              <label className="form">
                {t(
                  'Для изменения настроек введи пароль Staff Boom',
                  'Өзгерту үшін Staff Boom құпиясөзін енгіз',
                )}
                <input
                  name="password"
                  type="password"
                  required
                  maxLength={128}
                  autoComplete="current-password"
                />
              </label>
              <button className="btn warm" disabled={busy}>
                {t('Подтвердить пароль', 'Құпиясөзді растау')}
              </button>
              <a className="link" target="_top" href={recoveryLink}>
                {t('Забыли пароль?', 'Құпиясөзді ұмыттың ба?')}
              </a>
            </form>
          )}
          {state.fresh && (
            <section className="panel pad stack">
              <h3 className="row">
                <LockKeyhole size={20} />
                {t('PIN на этом устройстве', 'Осы құрылғыдағы PIN')}
              </h3>
              {state.pin ? (
                <>
                  <p>
                    {t(
                      'PIN включён в этом браузере. Пять ошибок отключат быстрый вход по PIN.',
                      'PIN осы браузерде қосылған. Бес қатеден соң ол өшеді.',
                    )}
                  </p>
                  <button
                    className="link"
                    disabled={busy}
                    onClick={() => run('removePin', t('PIN отключён', 'PIN өшірілді'))}
                  >
                    {t('Отключить PIN', 'PIN өшіру')}
                  </button>
                </>
              ) : (
                <form
                  className="stack"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void run(
                      'setPin',
                      t(
                        'PIN включён. Нажми «Заблокировать», чтобы проверить вход.',
                        'PIN қосылды. Тексеру үшін «Құлыптау» түймесін бас.',
                      ),
                      e.currentTarget,
                    )
                  }}
                >
                  <p>
                    {t(
                      'Придумай 6 цифр. Не используй PIN банковской карты или телефона.',
                      '6 сан таңда. Телефон немесе банк картасы кодын қолданба.',
                    )}
                  </p>
                  {['pin', 'repeat'].map((name, i) => (
                    <label key={name} className="form">
                      {i ? t('Повтори PIN', 'PIN қайталау') : t('Новый PIN', 'Жаңа PIN')}
                      <input
                        name={name}
                        className="pinField"
                        required
                        type="password"
                        autoComplete="off"
                        inputMode="numeric"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        placeholder="••••••"
                      />
                    </label>
                  ))}
                  <button className="btn" disabled={busy}>
                    {t('Включить PIN', 'PIN қосу')}
                  </button>
                </form>
              )}
            </section>
          )}
          {state.fresh && bio && (
            <section className="panel pad stack">
              <h3 className="row">
                <Fingerprint size={21} />
                {t('Face ID и отпечаток', 'Face ID және саусақ ізі')}
              </h3>
              <p>
                {t(
                  'Создай ключ доступа. Телефон сам предложит доступный способ подтверждения.',
                  'Кіру кілтін жаса. Растау тәсілін телефон ұсынады.',
                )}
              </p>
              <button
                className="btn warm"
                disabled={busy}
                onClick={() => run('passkey', t('Ключ доступа добавлен', 'Кіру кілті қосылды'))}
              >
                {t('Создать ключ доступа', 'Кіру кілтін жасау')}
              </button>
              {state.keys > 0 && (
                <button
                  className="link"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        t(
                          'Отключить все ключи доступа для этого профиля?',
                          'Профильдің барлық кілтін өшіру керек пе?',
                        ),
                      )
                    )
                      void run('removeKeys', t('Ключи отключены', 'Кілттер өшірілді'))
                  }}
                >
                  {t('Отключить ключи', 'Кілттерді өшіру')} ({state.keys})
                </button>
              )}
            </section>
          )}
          {(state.pin || state.face) && (
            <button className="btn" disabled={busy} onClick={() => run('lock', '')}>
              {t('Заблокировать и проверить вход', 'Құлыптау және тексеру')}
            </button>
          )}
          <p>
            {t(
              'Блокировка сохраняет PIN. Кнопка «Выйти из аккаунта» в профиле удаляет PIN в этом браузере.',
              'Құлыптау PIN кодын сақтайды. Профильден шықсаң, осы браузердегі PIN жойылады.',
            )}
          </p>
        </>
      )}
    </>
  )
}
