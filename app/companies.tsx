'use client'
import { useState, useEffect, type FormEvent } from 'react'
import {
  Building2,
  Check,
  CircleCheck,
  Coffee,
  Copy,
  Ellipsis,
  KeyRound,
  LoaderCircle,
  MapPin,
  ShoppingBag,
  Utensils,
  Search,
  ShieldCheck,
  Plus,
  Store,
  CalendarDays,
  ChevronRight,
} from 'lucide-react'
import { api, reason, type Session } from './online'
import {
  daysLeft,
  dayMs,
  sectors,
  type CompanyInput,
  type Summary,
  type License,
} from '../lib/boom/company'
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
export function details(f: FormData): CompanyInput {
  const v = (key: string) => String(f.get(key) || '')
  return {
    company: v('company'),
    city: v('city'),
    sector: v('sector'),
    branch: v('branch'),
    address: v('address'),
    opens: v('opens'),
    closes: v('closes'),
  }
}
export function StorePromo({ t, onClick }: { t: T; onClick?: () => void }) {
  const content = (
    <>
      <span>
        <strong>
          {onClick ? t('Создать компанию', 'Компания құру') : t('14 дней бесплатно', '14 күн тегін')}
        </strong>
        <small>
          {onClick
            ? t('14 дней бесплатно · без карты', '14 күн тегін · картасыз')
            : t('Карта не нужна', 'Карта қажет емес')}
        </small>
      </span>
      <img src="/art/store.webp" alt="" />
    </>
  )
  return onClick ? (
    <button className="staffPromo" type="button" onClick={onClick}>
      {content}
    </button>
  ) : (
    <div className="staffPromo">{content}</div>
  )
}
export function BusinessFields({ t, branchOnly = false }: { t: T; branchOnly?: boolean }) {
  const [type, setType] = useState<string>(sectors[0])
  return (
    <>
      {!branchOnly && (
        <>
          <p className="minor">
            {t(
              'Через 14 дней останется только просмотр. Доступ можно продлить вручную.',
              '14 күннен кейін тек көру мүмкін болады. Мерзімді қолмен ұзартуға болады.',
            )}
          </p>
          <label className="form">
            {t('Название компании', 'Компания атауы')}
            <div className="staffInput">
              <Building2 size={19} />
              <input name="company" required maxLength={56} placeholder="Dala Coffee" />
            </div>
          </label>
          <label className="form">
            {t('Город', 'Қала')}
            <div className="staffInput">
              <MapPin size={19} />
              <input name="city" required maxLength={52} defaultValue="Алматы" />
            </div>
          </label>
          <div className="form">
            {t('Сфера деятельности', 'Қызмет саласы')}
            <div className="staffSectors">
              {[Coffee, Utensils, ShoppingBag, Ellipsis].map((I, i) => (
                <button
                  key={i}
                  type="button"
                  aria-pressed={type === sectors[i]}
                  onClick={() => setType(sectors[i])}
                >
                  <I size={21} />
                  {t(sectors[i], ['Кофехана', 'Мейрамхана', 'Дүкен', 'Басқа'][i])}
                </button>
              ))}
            </div>
          </div>
          <input type="hidden" name="sector" value={type} />
          <h3>{t('Первый филиал', 'Бірінші филиал')}</h3>
        </>
      )}
      <label className="form">
        {t('Название филиала', 'Филиал атауы')}
        <input
          name="branch"
          required
          maxLength={56}
          placeholder={t('Например, На Абая', 'Мысалы, Абайда')}
        />
      </label>
      <label className="form">
        {t('Адрес', 'Мекенжай')}
        <input
          name="address"
          required
          maxLength={140}
          placeholder={t('Улица и номер дома', 'Көше және үй нөмірі')}
        />
      </label>
      <div className="staffTimes">
        <label className="form">
          {t('Открытие', 'Ашылу')}
          <input type="time" required name="opens" defaultValue="09:00" />
        </label>
        <label className="form">
          {t('Закрытие', 'Жабылу')}
          <input type="time" required name="closes" defaultValue="23:00" />
        </label>
      </div>
      <p className="minor">
        {t(
          'Каждый день по времени Казахстана. Приход за 30 минут до открытия. Часы по дням можно уточнить в разделе «Филиалы».',
          'Қазақстан уақытымен күн сайын. Ауысым ашылудан 30 минут бұрын басталады. Уақытты «Филиалдар» бөлімінде өзгерте аласыз.',
        )}
      </p>
    </>
  )
}
export function Backup({ code, t, done }: { code: string; t: T; done: () => void }) {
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
          'Покажем один раз. Предыдущий код больше не действует. Новый можно выпустить в профиле.',
          'Бір рет көрсетіледі. Алдыңғы код жарамсыз. Жаңа кодты профильден ала аласың.',
        )}
      </p>
      <button className="btn" onClick={done}>
        <Check />
        {t('Я сохранил код', 'Кодты сақтадым')}
      </button>
    </section>
  )
}
function ConfirmField({ t }: { t: T }) {
  return (
    <label className="form">
      {t('Твой пароль STAFF', 'STAFF құпиясөзің')}
      <input type="password" name="password" required maxLength={128} autoComplete="current-password" />
    </label>
  )
}
export function ReplaceBackup({ account, t, back }: { account: string; t: T; back: () => void }) {
  const [code, setCode] = useState(''),
    [err, fail] = useState(''),
    [busy, wait] = useState(false)
  return code ? (
    <Backup code={code} t={t} done={back} />
  ) : (
    <form
      className="stack panel pad"
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy) return
        wait(true)
        fail('')
        try {
          const r = await api<{ backupCode: string }>('backupCode', {
            account,
            password: new FormData(e.currentTarget).get('password'),
          })
          setCode(r.backupCode)
        } catch (e) {
          fail(reason(e))
        } finally {
          wait(false)
        }
      }}
    >
      <p>
        {t(
          'Одноразовый код восстанавливает пароль по номеру. При выпуске нового старый перестанет работать.',
          'Бір рет қолданылатын код құпиясөзді нөмір арқылы қалпына келтіреді. Жаңа код ескі кодты ауыстырады.',
        )}
      </p>
      <ConfirmField t={t} />
      {err && (
        <p className="note" role="alert">
          {err}
        </p>
      )}
      <button className="btn" disabled={busy}>
        {t('Получить новый код', 'Жаңа код алу')}
      </button>
    </form>
  )
}
export function Companies({
  t,
  role,
  current,
  active,
  choose,
  back,
  showLicenses,
}: {
  t: T
  role: (i: number) => string
  current: number
  active: string
  choose: (s: Session) => void
  back: () => void
  showLicenses?: () => void
}) {
  const [items, setItems] = useState<Summary[]>(),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  const [mode, set] = useState<'list' | 'join' | 'create'>('list')
  const load = () => {
    fail('')
    api<{ companies: Summary[] }>('companies')
      .then((r) => setItems(r.companies))
      .catch((e) => fail(reason(e)))
  }
  useEffect(() => {
    load()
  }, [])
  function change(m: typeof mode) {
    fail('')
    set(m)
    document.querySelector('.view-companies')?.scrollTo(0, 0)
  }
  async function open(id?: number, form?: FormData) {
    if (busy) return
    if (id === current) {
      back()
      return
    }
    wait(true)
    fail('')
    try {
      const s = await api(
        id ? 'switchCompany' : mode === 'join' ? 'joinCompany' : 'createCompany',
        id
          ? { companyId: id }
          : {
              name: form!.get('name'),
              code: form!.get('code'),
              password: form!.get('password'),
              consent: form!.has('consent'),
              details: details(form!),
            },
      )
      choose(s)
    } catch (e) {
      fail(reason(e))
    } finally {
      wait(false)
    }
  }
  if (mode !== 'list')
    return (
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          void open(undefined, new FormData(e.currentTarget))
        }}
      >
        {mode === 'create' ? (
          <>
            <StorePromo t={t} />
            <BusinessFields t={t} />
          </>
        ) : (
          <label className="form">
            {t('Код приглашения', 'Шақыру коды')}
            <input
              autoComplete="off"
              maxLength={64}
              name="code"
              required
              placeholder={t('Вставь код от руководителя', 'Басшы берген кодты енгіз')}
            />
          </label>
        )}
        <label className="form">
          {t('Имя и фамилия', 'Аты-жөніңіз')}
          <input
            required
            minLength={2}
            maxLength={40}
            name="name"
            defaultValue={active}
            autoComplete="name"
            placeholder={t('Алия Садыкова', 'Әлия Садықова')}
          />
        </label>
        <ConfirmField t={t} />
        <label className="row agree">
          <input type="checkbox" name="consent" required />
          {t(
            'Добавить компанию к моему аккаунту и выпустить новый резервный код.',
            'Компанияны аккаунтыма қосып, жаңа қосалқы код шығару.',
          )}
        </label>
        {error && (
          <div role="alert" className="note">
            {error}
          </div>
        )}
        <button className="btn" disabled={busy}>
          {mode === 'join' ? t('Присоединиться', 'Қосылу') : t('Создать компанию', 'Компания құру')}
        </button>
        <button type="button" className="link" disabled={busy} onClick={() => change('list')}>
          {t('Отмена', 'Бас тарту')}
        </button>
      </form>
    )
  return (
    <>
      <p>{t('Выбери, где работаешь сегодня', 'Бүгін қайда жұмыс істейтініңді таңда')}</p>
      {!items && !error && (
        <div className="empty">
          <LoaderCircle />
        </div>
      )}
      {items?.map((o) => (
        <button
          disabled={busy}
          className="companyCard"
          aria-pressed={current === o.id}
          key={o.id}
          onClick={() => void open(o.id)}
        >
          <span className="companyBadge">{o.name.slice(0, 1).toUpperCase()}</span>
          <span className="grow">
            <strong>{o.name}</strong>
            <span className="minor">
              {role(o.job)} · {o.job === 11 ? o.city : o.base}
            </span>
            {o.until && (
              <small>
                {daysLeft(o.until)
                  ? t('Доступ до ', 'Кіру мерзімі ') + formatDate(o.until)
                  : t('Только просмотр', 'Тек көру')}
              </small>
            )}
          </span>
          {o.id === current ? (
            <CircleCheck className="companyCheck" size={22} />
          ) : (
            <ChevronRight size={20} />
          )}
        </button>
      ))}
      {error && (
        <button className="note" onClick={load}>
          {error}
        </button>
      )}
      <button disabled={busy} className="btn" onClick={() => change('join')}>
        <KeyRound />
        {t('Ввести код приглашения', 'Шақыру кодын енгізу')}
      </button>
      <StorePromo t={t} onClick={() => change('create')} />
      {showLicenses && (
        <button className="btn warm" onClick={showLicenses}>
          <CalendarDays size={20} />
          {t('Доступ компаний', 'Компанияларға кіру')}
        </button>
      )}
    </>
  )
}

export function Licenses({ t, account }: { t: T; account: string }) {
  const [list, setList] = useState<License[]>(),
    [target, select] = useState<License>(),
    [filter, query] = useState(''),
    [days, choose] = useState(30),
    [err, fail] = useState(''),
    [busy, wait] = useState(false),
    [note, ok] = useState('')
  const load = () => {
    fail('')
    api<{ companies: License[] }>('licenses', { account })
      .then((r) => setList(r.companies))
      .catch((e) => fail(reason(e)))
  }
  useEffect(() => {
    load()
  }, [account])
  async function extend(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!target || busy) return
    wait(true)
    fail('')
    try {
      const resp = await api<{ until: number }>('extendCompany', {
        account,
        companyId: target.id,
        until: target.until,
        days,
        password: new FormData(e.currentTarget).get('password'),
      })
      ok(target.name + ' · ' + t('Доступ до ', 'Кіру мерзімі ') + formatDate(resp.until))
      select(undefined)
      load()
    } catch (e) {
      fail(reason(e))
    } finally {
      wait(false)
    }
  }
  const rows = list?.filter((c) =>
    (c.name + ' ' + c.city + ' ' + c.id).toLowerCase().includes(filter.trim().toLowerCase()),
  )
  return target ? (
    <form className="stack panel pad" onSubmit={extend}>
      <h2>{target.name}</h2>
      <span className="minor">
        {target.city} · № {target.id}
      </span>
      <p>
        {t('Текущий срок до ', 'Қазіргі мерзім ')}
        {formatDate(target.until)}
      </p>
      <div className="segment">
        {[14, 30, 90].map((n) => (
          <button
            key={n}
            type="button"
            className={days === n ? 'selected' : ''}
            onClick={() => choose(n)}
          >
            {n} {t('дн.', 'күн')}
          </button>
        ))}
      </div>
      <b>
        {t('После продления до ', 'Ұзартудан кейін ')}
        {formatDate(Math.max(target.until, Date.now()) + days * dayMs)}
      </b>
      <p>{t('Продление вручную без списания денег.', 'Төлемсіз қолмен ұзарту.')}</p>
      <ConfirmField t={t} />
      {err && (
        <div className="note" role="alert">
          {err}
        </div>
      )}
      <button disabled={busy} className="btn">
        {t('Продлить доступ', 'Кіруді ұзарту')}
      </button>
      <button
        type="button"
        disabled={busy}
        className="link"
        onClick={() => {
          select(undefined)
          load()
        }}
      >
        {t('Отмена', 'Бас тарту')}
      </button>
    </form>
  ) : (
    <>
      <label className="search row">
        <Search size={19} />
        <input
          type="search"
          value={filter}
          placeholder={t('Название, город или номер', 'Атауы, қала немесе нөмірі')}
          onChange={(e) => query(e.target.value)}
        />
      </label>
      {note && (
        <p className="note good" role="status">
          {note}
        </p>
      )}
      {err && (
        <button className="note" onClick={load}>
          {err}
        </button>
      )}
      {!rows && !err && (
        <div className="empty">
          <LoaderCircle />
        </div>
      )}
      {rows?.length === 0 && (
        <div className="empty">
          <Store />
          {filter
            ? t('Ничего не найдено', 'Нәтиже жоқ')
            : t('Новые компании появятся здесь', 'Жаңа компаниялар осы жерде көрсетіледі')}
        </div>
      )}
      {rows?.map((x) => (
        <button
          key={x.id}
          className="companyCard"
          onClick={() => {
            ok('')
            choose(30)
            select(x)
          }}
        >
          <Store size={24} />
          <span className="grow">
            <strong>{x.name}</strong>
            <span className="minor">
              {x.city} · № {x.id}
            </span>
            <small>
              {daysLeft(x.until)
                ? t('До ', 'Дейін ') + formatDate(x.until)
                : t('Только просмотр', 'Тек көру')}
            </small>
          </span>
          <Plus />
        </button>
      ))}
    </>
  )
}
