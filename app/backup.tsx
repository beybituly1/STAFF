'use client'
import { useState } from 'react'
import { Check, Copy, ShieldCheck } from 'lucide-react'
type T = (r: string, k: string) => string
export const formatDate = (value: number) =>
  new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Asia/Almaty',
    day: 'numeric',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(value)
export function Backup({
  code,
  t,
  done,
  pending = false,
}: {
  pending?: boolean
  code: string
  t: T
  done: () => void
}) {
  const [note, setNote] = useState('')
  return (
    <section className="panel stack pad backupBox">
      <ShieldCheck size={32} color="var(--sage)" />
      <h2>{t('Сохрани резервный код', 'Қосалқы кодты сақта')}</h2>
      <p>
        {t(
          'Этот код вернёт доступ ко всем твоим компаниям, если забудешь пароль. Храни его отдельно от телефона и никому не передавай.',
          'Құпиясөзді ұмытсаң, бұл код барлық компанияңа кіруге көмектеседі. Телефоннан бөлек сақтап, ешкімге берме.',
        )}
      </p>
      <code>{code.match(/.{1,4}/g)?.join(' ')}</code>
      <button
        className="btn warm"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code)
            setNote(t('Скопировано', 'Көшірілді'))
          } catch {
            setNote(t('Выдели и скопируй код', 'Кодты белгілеп көшір'))
          }
        }}
      >
        <Copy size={19} />
        {note || t('Скопировать код', 'Кодты көшіру')}
      </button>
      <p className="minor">
        {t(
          pending
            ? 'После передачи этот код заменит предыдущий. Сохрани его до перехода к ответному коду.'
            : 'Покажем один раз. Предыдущий код больше не действует. Новый можно выпустить в профиле.',
          pending
            ? 'Басқару берілгеннен кейін бұл код алдыңғысын ауыстырады. Оны сақта.'
            : 'Бір рет көрсетіледі. Алдыңғы код жарамсыз. Жаңа кодты профильден ала аласың.',
        )}
      </p>
      <button className="btn" onClick={done}>
        <Check />
        {t('Я сохранил код', 'Кодты сақтадым')}
      </button>
    </section>
  )
}
