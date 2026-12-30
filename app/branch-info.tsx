'use client'
import { useState } from 'react'
import { Clock3, Image as Photo, CalendarClock, ExternalLink } from 'lucide-react'
import { type Branch } from '../lib/boom/model'
import {
  arrival,
  weekFor,
  weekday,
  weekdays,
  official,
  hoursSource,
  type DayHours,
} from '../lib/boom/hours'

type T = (a: string, b: string) => string
const gallery: Record<number, string[]> = {
  3: [75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 1685, 1687, 1688, 1689].map(
    (i) => '/art/mega/' + i + '.webp',
  ),
  1: [19, 20, 21, 22, 23].map(
    (i) =>
      'https://coffeeboom.kz/wa-data/public/cfboom/images/13/00/00/' + i + '/' + i + '.0x350@jpg.webp',
  ),
  12: [67, 68, 69, 70, 71].map(
    (i) =>
      'https://coffeeboom.kz/wa-data/public/cfboom/images/20/00/00/' + i + '/' + i + '.0x350@jpg.webp',
  ),
}
export function BranchCover({ branch: z, t }: { branch: Branch; t: T }) {
  const [photo, set] = useState(0),
    [failed, skip] = useState<string[]>([])
  const urls = (gallery[z.id] || []).filter((src) => !failed.includes(src))
  const src = urls[photo] || urls[0]
  if (!src)
    return (
      <div className="hero short">
        <em>{t('Алматы', 'Алматы')}</em>
        <b>{z.name}</b>
      </div>
    )
  const broken = (url: string) => skip((old) => (old.includes(url) ? old : old.concat(url)))
  return (
    <section className="branchPictures">
      <div className="interior">
        <img
          referrerPolicy="no-referrer"
          src={src}
          alt={t('Интерьер', 'Интерьер') + ' · ' + z.name}
          onError={() => broken(src)}
        />
        <span className="row">
          <Photo size={15} />
          Coffee Boom · {urls.indexOf(src) + 1}/{urls.length}
        </span>
      </div>
      <div className="strip">
        {urls.map((s, i) => (
          <button
            type="button"
            key={s}
            aria-label={t('Фото ', 'Сурет ') + (i + 1)}
            aria-pressed={s === src}
            onClick={() => set(i)}
          >
            <img alt="" src={s} loading="lazy" referrerPolicy="no-referrer" onError={() => broken(s)} />
          </button>
        ))}
      </div>
    </section>
  )
}
export function HoursCard({
  branch: z,
  today,
  kk,
  t,
  save,
  canEdit,
}: {
  branch: Branch
  today: string
  kk: boolean
  t: T
  save: (v: DayHours[]) => Promise<boolean>
  canEdit: boolean
}) {
  const [draft, edit] = useState<DayHours[]>(),
    [busy, pending] = useState(false)
  const week = weekFor(z),
    current = weekday(today),
    slot = week?.[current],
    source = hoursSource[z.id]
  const names = kk ? ['Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сб', 'Жс'] : weekdays
  const update = (index: number, field: keyof DayHours, value: string) =>
    edit((old) => old?.map((s, i) => (index === i ? { ...s, [field]: value } : s)))
  return (
    <section className="panel pad stack hoursCard">
      <div className="between">
        <h3>{t('Сегодня', 'Бүгін')}</h3>
        <span className="minor">
          {z.week
            ? t('От руководителя', 'Басшыдан')
            : official(z.id)
              ? 'Coffee Boom'
              : t('Уточнить у точки', 'Нақтылау керек')}
        </span>
      </div>
      {slot ? (
        <>
          <div className="between">
            <span className="meta">
              <Clock3 size={17} />
              {t('Для гостей', 'Қонақтар үшін')}
            </span>
            <b>
              {slot.opens} – {slot.closes}
            </b>
          </div>
          <div className="between staffTime">
            <span className="meta">
              <CalendarClock size={17} />
              {t('Смена', 'Ауысым')}
            </span>
            <b>
              {arrival(slot.opens)} – {slot.closes}
            </b>
          </div>
          <p>{t('Приходи за 30 минут до открытия.', 'Ашылуға 30 минут қалғанда кел.')}</p>
        </>
      ) : (
        <p>
          {t(
            'График работы не подтверждён. Уточни часы у управляющего.',
            'Жұмыс уақытын басқарушыдан нақтыла.',
          )}
        </p>
      )}
      {week && !draft && (
        <details>
          <summary>{t('Расписание на неделю', 'Апта кестесі')}</summary>
          <div className="weekLine minor">
            <span></span>
            <span>{t('Для гостей', 'Қонақтар')}</span>
            <span>{t('Смена', 'Ауысым')}</span>
          </div>
          {week.map((s, i) => (
            <div key={i} className={'weekLine' + (i === current ? ' now' : '')}>
              <b>{names[i]}</b>
              <span>
                {s.opens} – {s.closes}
              </span>
              <span>
                {arrival(s.opens)} – {s.closes}
              </span>
            </div>
          ))}
        </details>
      )}
      {!z.week && source && (
        <a className="meta scheduleSource" href={source} target="_blank" rel="noreferrer">
          {official(z.id)
            ? t('Часы на сайте Coffee Boom', 'Coffee Boom сайтында')
            : t('Предварительно · ', 'Алдын ала · ') + new URL(source).hostname}
          <ExternalLink size={15} />
        </a>
      )}
      {canEdit && !draft && (
        <button
          type="button"
          className="link"
          onClick={() => edit(week ?? names.map(() => ({ opens: '', closes: '' })))}
        >
          {t('Изменить часы работы', 'Жұмыс уақытын өзгерту')}
        </button>
      )}
      {canEdit && draft && (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            pending(true)
            try {
              if (await save(draft)) edit(undefined)
            } finally {
              pending(false)
            }
          }}
        >
          <p>
            {t(
              'Укажи часы для гостей. Время смен пересчитается для всей точки.',
              'Қонақтар үшін уақытты енгіз. Филиалдағы барлық ауысым қайта есептеледі.',
            )}
          </p>
          <div className="weekLine minor">
            <span />
            <span>{t('Открытие', 'Ашылу')}</span>
            <span>{t('Закрытие', 'Жабылу')}</span>
          </div>
          {draft.map((d, i) => (
            <div key={i} className="weekLine inputs">
              <b>{names[i]}</b>
              {(['opens', 'closes'] as const).map((k) => (
                <input
                  key={k}
                  required
                  type="time"
                  value={d[k]}
                  aria-label={
                    names[i] + ' ' + (k === 'opens' ? t('Открытие', 'Ашылу') : t('Закрытие', 'Жабылу'))
                  }
                  onChange={(e) => update(i, k, e.target.value)}
                />
              ))}
            </div>
          ))}
          <div className="split">
            <button className="btn warm" type="button" disabled={busy} onClick={() => edit(undefined)}>
              {t('Отмена', 'Бас тарту')}
            </button>
            <button className="btn" disabled={busy}>
              {t('Сохранить', 'Сақтау')}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
