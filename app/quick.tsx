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
  const [editing, editPin] = useState(false)
  const [bio, supports] = useState(false)
  useEffect(() => {
    if (browserSupportsWebAuthn()) {
      const platform = window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable
      if (platform)
        void platform
          .call(window.PublicKeyCredential)
          .then(supports)
          .catch(() => supports(true))
      else supports(true)
    }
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
      if (op === 'setPin' || op === 'removePin') editPin(false)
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
          'После 10 минут вне Staff Boom приложение попросит PIN из 4 цифр или биометрию. Если вернёшься раньше, вводить PIN не придётся.',
          'Staff Boom қолданбасынан шыққаннан кейін 10 минут өткенде кіруді растау керек. Ертерек оралсаң, PIN қажет емес.',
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
          {bio || state.face || state.keys > 0 ? (
            <section className="panel pad stack">
              <h3 className="row">
                <Fingerprint size={21} />
                {t('Face ID или отпечаток пальца', 'Face ID немесе саусақ ізі')}
              </h3>
              {state.face && (
                <div className="note good">
                  {t('Включено на этом устройстве', 'Бұл құрылғыда қосулы')}
                </div>
              )}
              <p>
                {state.face
                  ? t(
                      'Через 10 минут вне приложения мы автоматически запросим сохранённый ключ. Телефон может попросить подтвердить выбор.',
                      'Қолданбадан шыққан соң 10 минут өтсе, сақталған кілт автоматты түрде сұралады. Телефон таңдауды растауды сұрауы мүмкін.',
                    )
                  : t(
                      'Телефон создаст ключ доступа. Для подтверждения он предложит Face ID, отпечаток или код устройства.',
                      'Телефон кіру кілтін жасайды. Растау үшін Face ID, саусақ ізі немесе құрылғы коды ұсынылады.',
                    )}
              </p>
              {!state.fresh && !state.face && (
                <p>
                  {t(
                    'Для подключения подтверди пароль Staff Boom ниже.',
                    'Қосу үшін төменде Staff Boom құпиясөзін раста.',
                  )}
                </p>
              )}
              {bio && state.fresh && !state.face && (
                <button
                  className="btn warm"
                  disabled={busy}
                  onClick={() => run('passkey', t('Ключ доступа добавлен', 'Кіру кілті қосылды'))}
                >
                  {t('Включить Face ID или отпечаток', 'Face ID немесе саусақ ізін қосу')}
                </button>
              )}
              {state.fresh && state.keys > 0 && (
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
          ) : (
            <div className="note">
              {t(
                'На этом устройстве быстрый вход по биометрии недоступен. Можно настроить PIN.',
                'Бұл құрылғыда биометрия қолжетімсіз. PIN орнатуға болады.',
              )}
            </div>
          )}
          {state.pin && state.pinLength === 6 && (
            <div className="note">
              {t(
                'Сейчас действует прежний PIN из 6 цифр. Замени его на новый из 4 цифр на этом устройстве.',
                'Әзірге 6 санды ескі PIN жарамды. Осы құрылғыда оны 4 санға ауыстыр.',
              )}
            </div>
          )}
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
              {state.pin && !editing ? (
                <>
                  <p>
                    {t(
                      'PIN включён в этом браузере. Пять ошибок отключат быстрый вход по PIN.',
                      'PIN осы браузерде қосылған. Бес қатеден соң ол өшеді.',
                    )}
                  </p>
                  <button
                    type="button"
                    className="btn warm"
                    disabled={busy}
                    onClick={() => editPin(true)}
                  >
                    {state.pinLength === 6
                      ? t('Заменить на PIN из 4 цифр', '4 санды PIN-ге ауыстыру')
                      : t('Изменить PIN', 'PIN өзгерту')}
                  </button>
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
                      'Придумай 4 цифры. Не используй PIN банковской карты или телефона.',
                      '4 сан таңда. Телефон немесе банк картасы кодын қолданба.',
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
                        pattern="[0-9]{4}"
                        maxLength={4}
                        placeholder="••••"
                      />
                    </label>
                  ))}
                  <button className="btn" disabled={busy}>
                    {state.pin ? t('Сохранить PIN', 'PIN сақтау') : t('Включить PIN', 'PIN қосу')}
                  </button>
                  {state.pin && (
                    <button
                      className="link"
                      disabled={busy}
                      type="button"
                      onClick={() => editPin(false)}
                    >
                      {t('Отмена', 'Бас тарту')}
                    </button>
                  )}
                </form>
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
