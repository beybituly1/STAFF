'use client'
import { useState, useRef } from 'react'
import {
  Clock3,
  Image as Photo,
  CalendarClock,
  ExternalLink,
  Heart,
  ChevronRight,
  ChevronLeft,
  X,
  Phone,
  MapPin,
} from 'lucide-react'
import { type Branch } from '../lib/boom/model'
import {
  arrival,
  weekFor,
  weekday,
  weekdays,
  standardWeek,
  shiftTime,
  guestTime,
  type DayHours,
} from '../lib/boom/hours'
import {
  type Location,
  locationById,
  coverUrl,
  photoUrl,
  hoursUrl,
  mapUrl,
  guestSlot,
  references,
} from '../lib/boom/catalog'
type T = (a: string, b: string) => string
type Place = Pick<Branch, 'id' | 'name' | 'address'>
function CoverTile({ site }: { site: Location }) {
  return site.photos.length ? (
    <img
      src={coverUrl(site.id)}
      className="coverTile"
      alt=""
      width={78}
      height={86}
      loading="lazy"
      decoding="async"
    />
  ) : null
}
export function Directory({
  showReferences,
  orgs,
  tab,
  fav,
  open,
  favorite,
  matches,
  t,
  kk,
  today,
}: {
  showReferences: boolean
  orgs: Branch[]
  tab: number
  fav: number[]
  open: (n: number) => void
  favorite: (n: number) => void
  matches: (s: string) => boolean
  t: T
  kk: boolean
  today: string
}) {
  const match = (s: Place) =>
    matches(
      [
        s.name,
        s.address,
        s.id === 7 ? 'Сохо ЖК Сохо 17 Soho-17' : '',
        ...(s.name.includes('4YOU-')
          ? [
              s.name.replace('4YOU', '4U'),
              s.name.replace('4YOU-', '4U '),
              s.name.replace('4YOU-', '4YOU '),
            ]
          : []),
        locationById(s.id)?.phone,
        s.id === 21 ? 'Москва Москва Метрополитан' : '',
      ].join(' '),
    )
  const teams = tab === 2 ? [] : orgs.filter((s) => match(s) && (!tab || fav.includes(s.id)))
  const info = tab === 1 || !showReferences ? [] : references.filter(match)
  const day = weekday(today)
  return (
    <>
      {teams.map((a) => {
        const site = locationById(a.id)
        return (
          <div className="panel branchRow" key={a.id}>
            <button className="branchOpen" onClick={() => open(a.id)}>
              {site && <CoverTile site={site} />}
              <span className="locationText">
                <strong>{a.name}</strong>
                <span className="minor">{a.address}</span>
                <span className="branchInfo">
                  {t('Гости', 'Қонақтар')} · {guestTime(a, today, kk)}
                </span>
                <span className="minor">
                  {t('Смена', 'Ауысым')} · {shiftTime(a, today, kk)}
                </span>
                {a.week && <small>{t('От руководителя', 'Басшыдан')}</small>}
              </span>
            </button>
            <button
              className="link heartSite"
              aria-label={t('Избранное', 'Таңдаулы') + ' · ' + a.name}
              aria-pressed={fav.includes(a.id)}
              onClick={() => favorite(a.id)}
            >
              <Heart size={20} fill={fav.includes(a.id) ? 'currentColor' : 'none'} />
            </button>
          </div>
        )
      })}
      {!!info.length && (
        <div className="infoOnly">
          <h3>{t('Только для справки', 'Тек анықтама үшін')}</h3>
          <p>
            {t(
              'В этих точках нет смен, замен и регистрации.',
              'Бұл нүктелерде ауысым, алмастыру және тіркелу жоқ.',
            )}
          </p>
        </div>
      )}
      {info.map((site) => (
        <div className="panel branchRow" key={site.id}>
          <button className="branchOpen" onClick={() => open(site.id)}>
            <CoverTile site={site} />
            <span className="locationText">
              <strong>{site.name}</strong>
              <span className="minor">{site.address}</span>
              <span className="branchInfo">
                {t('Сегодня', 'Бүгін')} · {guestSlot(site, day)?.join(' – ') || t('Закрыто', 'Жабық')}
              </span>
            </span>
            <ChevronRight size={18} />
          </button>
        </div>
      ))}
      {!teams.length && !info.length && (
        <p className="empty">
          {tab === 1 && !fav.length
            ? t('Добавьте филиал в избранное', 'Таңдаулыға филиал қосыңыз')
            : t('Ничего не найдено', 'Ештеңе табылмады')}
        </p>
      )}
    </>
  )
}
export function Contact({ id }: { id: number }) {
  const phone = locationById(id)?.phone
  return phone ? (
    <a className="meta sitePhone" href={'tel:' + phone.replace(/[^\d+]/g, '')}>
      <Phone size={16} />
      {phone}
    </a>
  ) : null
}
export function ReferencePage({
  site,
  t,
  today,
  kk,
}: {
  site: Location
  t: T
  today: string
  kk: boolean
}) {
  const names = kk ? ['Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сб', 'Жс'] : weekdays
  const day = weekday(today)
  const at = (i: number) => guestSlot(site, i)?.join(' – ') || t('Закрыто', 'Жабық')
  return (
    <>
      <BranchCover branch={site} t={t} />
      <h2>{site.name}</h2>
      <div className="between">
        <span className="meta">
          <MapPin size={17} />
          {site.address}
        </span>
        <a className="link" href={mapUrl(site)} target="_blank" rel="noreferrer">
          2ГИС
        </a>
      </div>
      <section className="panel pad stack hoursCard">
        <div className="between">
          <h3>{t('Сегодня', 'Бүгін')}</h3>
          <strong>{at(day)}</strong>
        </div>
        <div>
          {names.map((name, i) => (
            <div key={i} className={'weekLine referenceLine' + (i === day ? ' now' : '')}>
              <b>{name}</b>
              <span>{at(i)}</span>
            </div>
          ))}
        </div>
        <a className="meta scheduleSource" href={hoursUrl(site)} target="_blank" rel="noreferrer">
          {t('Часы на сайте Coffee Boom', 'Coffee Boom сайтында')}
          <ExternalLink size={15} />
        </a>
      </section>
      <p>
        {t(
          'Только для справки. Смены, замены и приглашения здесь недоступны.',
          'Тек анықтама үшін. Ауысымдар, алмастыру және шақырулар қолжетімсіз.',
        )}
      </p>
    </>
  )
}
export function BranchCover({ branch: z, t }: { branch: Place; t: T }) {
  const [photo, set] = useState(0),
    [failed, skip] = useState<string[]>([])
  const modal = useRef<HTMLDialogElement>(null),
    strip = useRef<HTMLDivElement>(null)
  const start = useRef(0)
  const urls = (locationById(z.id)?.photos || [])
    .map((p) => photoUrl(z.id, p))
    .filter((u) => !failed.includes(u))
  if (!urls.length) return null
  const index = photo % urls.length,
    src = urls[index]
  const broken = (url: string) => skip((old) => (old.includes(url) ? old : old.concat(url)))
  function move(by: number) {
    const i = (index + by + urls.length) % urls.length
    set(i)
    const btn = strip.current?.children[i] as HTMLElement | undefined
    if (btn && strip.current)
      strip.current.scrollLeft = btn.offsetLeft - strip.current.clientWidth / 2 + btn.clientWidth / 2
  }
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => {
      start.current = e.touches[0].clientX
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const dx = start.current - e.changedTouches[0].clientX
      if (Math.abs(dx) > 48) move(dx > 0 ? 1 : -1)
    },
  }
  const caption = z.name + ' · ' + (index + 1) + ' / ' + urls.length
  return (
    <section className="branchPictures" aria-label={t('Фотографии', 'Суреттер')}>
      <button
        type="button"
        className="interior"
        aria-label={t('Увеличить фото', 'Суретті үлкейту') + ' · ' + caption}
        {...swipe}
        onClick={() => modal.current?.showModal()}
      >
        <img src={src} alt={caption} onError={() => broken(src)} />
        <span className="row">
          <Photo size={15} />
          Coffee Boom · {index + 1}/{urls.length}
        </span>
      </button>
      <div className="strip" ref={strip}>
        {urls.map((s, i) => (
          <button
            type="button"
            key={s}
            aria-label={t('Фото ', 'Сурет ') + (i + 1)}
            aria-pressed={i === index}
            onClick={() => set(i)}
          >
            <img src={s} loading="lazy" alt="" onError={() => broken(s)} />
          </button>
        ))}
      </div>
      <dialog
        className="fullPhoto"
        ref={modal}
        aria-label={z.name}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') move(-1)
          if (e.key === 'ArrowRight') move(1)
        }}
      >
        <button
          className="dismissPhoto"
          type="button"
          aria-label={t('Закрыть', 'Жабу')}
          onClick={() => modal.current?.close()}
        >
          <X />
        </button>
        <img src={src} {...swipe} alt={caption} />
        <div className="between">
          <button
            type="button"
            aria-label={t('Предыдущее фото', 'Алдыңғы сурет')}
            onClick={() => move(-1)}
          >
            <ChevronLeft />
          </button>
          <span aria-live="polite">{caption}</span>
          <button type="button" aria-label={t('Следующее фото', 'Келесі сурет')} onClick={() => move(1)}>
            <ChevronRight />
          </button>
        </div>
      </dialog>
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
    site = locationById(z.id),
    source = site && hoursUrl(site)
  const names = kk ? ['Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сб', 'Жс'] : weekdays
  const update = (index: number, field: keyof DayHours, value: string) =>
    edit((old) => old?.map((s, i) => (index === i ? { ...s, [field]: value } : s)))
  return (
    <section className="panel pad stack hoursCard">
      <div className="between">
        <h3>{t('Сегодня', 'Бүгін')}</h3>
        <span className="minor">
          {z.week ? t('От руководителя', 'Басшыдан') : !site?.hoursFromMap ? 'Coffee Boom' : '2ГИС'}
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
      {source && (
        <a className="meta scheduleSource" href={source} target="_blank" rel="noreferrer">
          {!site?.hoursFromMap
            ? t('Часы на сайте Coffee Boom', 'Coffee Boom сайтында')
            : t('Часы работы в 2ГИС', '2ГИС-тегі жұмыс уақыты')}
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
          {site && z.week && (
            <button
              type="button"
              className="link"
              disabled={busy}
              onClick={() => edit(standardWeek(z.id))}
            >
              {!site?.hoursFromMap
                ? t('Подставить часы Coffee Boom', 'Coffee Boom уақытын қою')
                : t('Подставить часы из 2ГИС', '2ГИС уақытын қою')}
            </button>
          )}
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
