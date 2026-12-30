'use client'
import { useEffect, useRef, useState } from 'react'
import { Delete, ScanFace, LockKeyhole } from 'lucide-react'

export function Unlock({
  pin,
  length,
  face,
  kk,
  submit,
  other,
  recover,
  busy,
  error,
}: {
  pin: boolean
  length: 4 | 6
  face: boolean
  kk: boolean
  submit: (form?: FormData) => Promise<void>
  other: () => void
  recover: () => void
  busy: boolean
  error: string
}) {
  const [digits, set] = useState('')
  const taking = useRef(false)
  const t = (ru: string, kz: string) => (kk ? kz : ru)
  async function unlock(value?: string) {
    if (taking.current || busy) return
    taking.current = true
    const form = value ? new FormData() : undefined
    if (value) form!.set('pin', value)
    try {
      await submit(form)
    } finally {
      taking.current = false
      set('')
    }
  }
  function type(d: string) {
    if (!pin || busy || taking.current) return
    if (d === 'Backspace') {
      set(digits.slice(0, -1))
      return
    }
    if (!/^\d$/.test(d) || digits.length >= length) return
    const value = digits + d
    set(value)
    if (value.length === length) void unlock(value)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!e.altKey && !e.metaKey && !e.ctrlKey) type(e.key)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  useEffect(() => {
    const clear = () => {
      if (document.hidden) set('')
    }
    document.addEventListener('visibilitychange', clear)
    return () => document.removeEventListener('visibilitychange', clear)
  }, [])
  const attempted = useRef(false)
  useEffect(() => {
    if (!face || error) return
    function ready() {
      if (!document.hidden && !attempted.current) {
        attempted.current = true
        void unlock()
      }
    }
    ready()
    document.addEventListener('visibilitychange', ready)
    return () => document.removeEventListener('visibilitychange', ready)
  }, [face])
  return (
    <main className="lockScreen">
      <section>
        <div className="lockBrand row">
          <img src="/art/icon192.png" width={44} height={44} alt="" />
          Staff Boom
        </div>
        <h1>{pin ? t('Введи PIN', 'PIN енгіз') : t('Быстрый вход', 'Жылдам кіру')}</h1>
        {pin && (
          <div
            className="lockDots"
            aria-label={t('Введено цифр', 'Енгізілген сандар') + ' ' + digits.length + ' / ' + length}
          >
            {Array.from({ length }, (_, i) => (
              <i className={i < digits.length ? 'filled' : ''} key={i} />
            ))}
          </div>
        )}
        <div role="status" className={'lockStatus' + (error ? ' wrong' : '')}>
          {busy
            ? t('Проверяем…', 'Тексеру…')
            : error ||
              (pin && length === 6
                ? t('Введи прежние 6 цифр', 'Бұрынғы 6 санды енгіз')
                : !pin
                  ? t('Подтверди вход на устройстве', 'Құрылғыда кіруді раста')
                  : '')}
        </div>
        {pin ? (
          <div className="digits">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <button type="button" key={n} disabled={busy} onClick={() => type(String(n))}>
                {n}
              </button>
            ))}
            {face ? (
              <button
                type="button"
                className="padIcon"
                aria-label={t('Face ID или отпечаток пальца', 'Face ID немесе саусақ ізі')}
                disabled={busy}
                onClick={() => void unlock()}
              >
                <ScanFace size={28} />
              </button>
            ) : (
              <span />
            )}
            <button type="button" disabled={busy} onClick={() => type('0')}>
              0
            </button>
            <button
              type="button"
              disabled={busy}
              className="padIcon"
              aria-label={t('Стереть цифру', 'Санды өшіру')}
              onClick={() => type('Backspace')}
            >
              <Delete size={26} />
            </button>
          </div>
        ) : (
          face && (
            <button className="btn" type="button" disabled={busy} onClick={() => void unlock()}>
              <ScanFace />
              {t('Face ID или отпечаток пальца', 'Face ID немесе саусақ ізі')}
            </button>
          )
        )}
        <button type="button" className="link" disabled={busy} onClick={other}>
          <LockKeyhole size={16} />
          {t('Войти по паролю', 'Құпиясөзбен кіру')}
        </button>
        <button type="button" className="link" disabled={busy} onClick={recover}>
          {t('Забыли пароль?', 'Құпиясөзді ұмыттың ба?')}
        </button>
      </section>
    </main>
  )
}
