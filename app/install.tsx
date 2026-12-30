'use client'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Smartphone, ChevronDown } from 'lucide-react'

type Prompt = Event & { prompt: () => Promise<unknown> }
const InstallContext = createContext<{ installed: boolean; prompt?: () => Promise<void> }>({
  installed: false,
})
export function InstallProvider({ children }: { children: ReactNode }) {
  const [installed, setInstalled] = useState(false)
  const [offer, setOffer] = useState<Prompt>()
  useEffect(() => {
    const display = matchMedia('(display-mode: standalone)')
    const sync = () =>
      setInstalled(display.matches || !!(navigator as Navigator & { standalone?: boolean }).standalone)
    const onOffer = (event: Event) => {
      event.preventDefault()
      setOffer(event as Prompt)
    }
    const onInstalled = () => {
      setOffer(undefined)
      setInstalled(true)
    }
    sync()
    window.addEventListener('beforeinstallprompt', onOffer)
    window.addEventListener('appinstalled', onInstalled)
    display.addEventListener?.('change', sync)
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      void navigator.serviceWorker.register('/staff-worker.js', { scope: '/' }).catch(() => {})
    }
    return () => {
      window.removeEventListener('beforeinstallprompt', onOffer)
      window.removeEventListener('appinstalled', onInstalled)
      display.removeEventListener?.('change', sync)
    }
  }, [])
  const prompt = offer
    ? async () => {
        setOffer(undefined)
        try {
          await offer.prompt()
        } catch {
          /* Manual instructions remain available. */
        }
      }
    : undefined
  return <InstallContext.Provider value={{ installed, prompt }}>{children}</InstallContext.Provider>
}
export function InstallHelp({ kk }: { kk: boolean }) {
  const { installed, prompt } = useContext(InstallContext)
  if (installed) return null
  return (
    <details className="phoneInstall">
      <summary>
        <Smartphone size={18} />
        {kk ? 'Телефонға орнату' : 'Установить на телефон'}
        <ChevronDown size={16} />
      </summary>
      <div className="stack">
        {prompt && (
          <button className="btn" onClick={prompt} type="button">
            {kk ? 'Staff Boom орнату' : 'Установить Staff Boom'}
          </button>
        )}
        <p>
          <b>iPhone</b>
          {kk
            ? ' · Сілтемені Safari браузерінде аш. «Бөлісу» мәзірінен «Басты экранға» тармағын таңда. Веб-қолданба ретінде ашуды қосып, «Қосу» түймесін бас.'
            : ' · Открой сайт в Safari. Нажми «Поделиться» → «На экран Домой». Включи «Открыть как веб-приложение», если этот пункт есть, и нажми «Добавить».'}
        </p>
        <p>
          <b>Android</b>
          {kk
            ? ' · Chrome браузерінде ⋮ мәзірін ашып, «Орнату» немесе «Басты экранға қосу» тармағын таңда.'
            : ' · В Chrome нажми ⋮ → «Установить и создать ярлык» → «Установить». В некоторых версиях выбери «Добавить на главный экран».'}
        </p>
        <p>{kk ? 'Кесте мен чаттар үшін интернет қажет.' : 'Для графика и чатов нужен интернет.'}</p>
      </div>
    </details>
  )
}
