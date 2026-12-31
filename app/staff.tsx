'use client'
import { Secret } from './private-access'
import { Handoff } from './transfer'
import { PasswordEditor } from './recovery'
import { RecoveryInbox } from './recovery-inbox'
import { BranchCover, HoursCard, Directory, ReferencePage, Contact } from './branch-info'
import { references, directory, mapUrl } from '../lib/boom/catalog'
import { shiftTime } from '../lib/boom/hours'
import { InstallHelp } from './install'

import React, { useState, useRef, useEffect } from 'react'

import {
  ArrowLeftRight as Swap,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Bookmark,
  CalendarCheck,
  CalendarClock,
  CalendarDays as Cal,
  CalendarHeart,
  Check,
  CheckCheck,
  ChevronLeft as Left,
  ChevronRight as Right,
  ChevronsUpDown,
  CircleCheck,
  Clock3 as Clock,
  Coffee,
  Copy,
  Flame,
  Globe,
  Heart,
  History,
  House,
  KeyRound,
  Languages,
  MapPin as Pin,
  MessageCircle as Chat,
  Minus,
  Navigation,
  Phone,
  Plus,
  Search,
  Send,
  Settings2,
  ShieldUser,
  Star,
  Store,
  UserRound,
  UsersRound as Users,
  UserRoundPlus,
  X,
} from 'lucide-react'
import {
  jobTitles,
  branchById,
  logForBranch,
  group,
  permissions,
  iso,
  sk,
  ownerOf,
  busy,
  allowed,
  live,
  canManage,
  type Request as Req,
  type Shift,
  type Account,
  type DB,
} from '../lib/boom/model'
import { type Command, canReview } from '../lib/boom/actions'
import { Companies, Licenses, ReplaceBackup, BusinessFields, details, formatDate } from './companies'
import { pilot, daysLeft, dayMs } from '../lib/boom/company'
import { DeleteAccount } from './delete-account'
import { Quick } from './quick'
import { api, leave, LoginRequired, reason, type Device, type Session } from './online'
const img = (name: string) => '/art/' + name + '.webp'
const logo = '/art/icon192.png',
  mark = '/art/mark.png'
const calendarDate = (iso: string) => new Date(iso + 'T12:00:00')
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
const monthAdd = (m: string, k: number) => {
  let [y, i] = m.split('-').map(Number)
  return new Date(Date.UTC(y, i - 1 + k, 1)).toISOString().slice(0, 7)
}

const ruTitles = jobTitles
const kkTitles = [
  'Даяшы',
  'Аға даяшы',
  'Кассир',
  'Кассир көмекшісі',
  'Аға бармен',
  'Бармен көмекшісі',
  'Аспаз',
  'Зал әкімшісі',
  'Бар менеджері',
  'Бас аспаз',
  'Басқарушы',
  'Компания иесі',
]

const get = (k: string) => {
  try {
    return sessionStorage.getItem(k)
  } catch {
    return null
  }
}
const remember = (k: string, v: string) => {
  try {
    sessionStorage.setItem(k, v)
  } catch {}
}
const arr = (n: number) => Array.from({ length: n }, (_, i) => i)
function Avatar({ p, s = 42 }: { p: Account; s?: number }) {
  return p.pic >= 0 ? (
    <img className="avatar" width={s} height={s} src={img('user' + p.pic)} alt="" />
  ) : (
    <span className="avatar initial" style={{ width: s, height: s, fontSize: s * 0.32 }}>
      {p.name
        .split(' ')
        .slice(0, 2)
        .map((n) => n[0])
        .join('')}
    </span>
  )
}
function Stars({ n }: { n: number }) {
  return (
    <span className="stars">
      {arr(5).map((i) => (
        <Star key={i} size={14} fill={i < n ? 'currentColor' : 'none'} />
      ))}
    </span>
  )
}
export function App({
  preview,
  online,
  exit,
  device,
  ownerLink,
  chooseCompany,
  passwordChanged,
}: {
  chooseCompany: (s: Session) => void
  ownerLink: string
  passwordChanged: () => void
  online: Session
  preview?: boolean
  exit: string
  device: (d: Device) => void
}) {
  const [db, setDB] = useState(online.db),
    id = online.id
  const real = true,
    TODAY = db.today!,
    dateKey = TODAY.slice(0, 7),
    next = monthAdd(dateKey, 1)
  const future = (k: number) => new Date(Date.parse(TODAY) + k * 86400000).toISOString().slice(0, 10)
  const [unavailable, offline] = useState(false),
    sending = useRef(false),
    [saving, setSaving] = useState(false)
  const [refreshed, pulse] = useState(0)
  const me = db.users.find((u) => u.id === id && u.active)!
  const [lang, setLang] = useState(() => get('lang') || 'ru'),
    kk = lang === 'kk',
    t = (ru: string, kz: string) => (kk ? kz : ru)
  const [history, setHistory] = useState(['home']),
    page = history[history.length - 1]
  const [view, arg, arg2] = page.split('~')
  const [toast, say] = useState(''),
    timer = useRef(0),
    body = useRef<HTMLDivElement>(null)
  const [filter, F] = useState(''),
    [date, D] = useState(''),
    [where, W] = useState(0),
    [urg, U] = useState(false),
    [onlyFav, Fav] = useState(false),
    [own, Own] = useState(false)
  const [month, M] = useState(dateKey),
    [day, Day] = useState(real ? TODAY : future(1))
  const [draftMonth, DM] = useState(next),
    [draftDate, DD] = useState(next + (real ? '-01' : '-06'))
  const [choice, C] = useState(''),
    [memo, T] = useState(''),
    [mode, S] = useState('all'),
    [places, P] = useState<number[]>([]),
    [isFast, Fast] = useState(false),
    [swap, E] = useState(false),
    [rating, R] = useState(5)
  const [tab, B] = useState(0),
    [lead, L] = useState(7),
    [selectedJob, J] = useState(0)
  const [since, setSince] = useState(''),
    [site, Site] = useState(0)
  const b = me.sites.includes(site) ? site : me.base
  const branch = (n: number) => branchById(db, n)
  const user = (i: string) => db.users.find((u) => u.id === i)!
  const role = (j: number) => (kk ? kkTitles : ruTitles)[j]
  const pretty = (day: string, weekday = false) =>
    day
      ? cap(
          calendarDate(day).toLocaleDateString(kk ? 'kk-KZ' : 'ru-RU', {
            day: 'numeric',
            month: 'long',
            weekday: weekday ? 'long' : undefined,
          }),
        )
      : ''
  const mon = (m: string) =>
    cap(
      calendarDate(m + '-01')
        .toLocaleDateString(kk ? 'kk-KZ' : 'ru-RU', { month: 'long', year: 'numeric' })
        .replace(/ г\.$/, ''),
    )
  const hours = (b: number, day = TODAY) => shiftTime(branch(b), day, kk)
  const dateStamp = (d: string) =>
    d === TODAY
      ? t('Сегодня', 'Бүгін') + ', ' + pretty(d)
      : d === future(1)
        ? t('Завтра', 'Ертең') + ', ' + pretty(d)
        : pretty(d, true)
  const boss = me.job >= 7,
    manager = me.job === 10,
    owner = me.job === 11,
    dept = manager ? lead : me.job
  const company = db.company ?? pilot
  const platform = !db.company && !!online.platform
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!db.company) return
    const tick = () => setNow(Date.now())
    const timer = window.setInterval(tick, 30000)
    window.addEventListener('focus', tick)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', tick)
    }
  }, [db.company?.id])
  const expired = !!db.company && db.company.until <= now
  const left = db.company ? daysLeft(db.company.until, now) : 0
  const daysLabel = left === 1 ? 'день' : left >= 2 && left <= 4 ? 'дня' : 'дней'
  const recoveryLink = '/?recover=1'
  const jobs = permissions(dept)
  const shifts = db.shifts.filter((s) => s.uid === me.id).sort((a, b) => a.day.localeCompare(b.day))
  const managed = (s: Shift) => s.b === b && group(s.job) === dept
  const getShift = (r: Req) => ownerOf(db, r)
  const canSee = (r: Req) =>
    (manager && me.sites.includes(getShift(r).b)) ||
    r.by === me.id ||
    r.applicants.includes(me.id) ||
    canManage(me, getShift(r)) ||
    (r.state === 'open' && allowed(db, r, me))
  const queue = db.requests.filter((r) => managed(getShift(r)) && r.state === 'pending')
  const team = db.users.filter((p) => p.base === b && jobs.includes(p.job) && p.active)
  const sessions = db.notes.filter((n) => n.to === me.id)
  const bySite = new Map(db.branches.map((z) => [z.id, z]))
  const orgs = db.company
    ? db.branches.filter((z) => z.enabled)
    : directory.flatMap(({ id }) => {
        const z = bySite.get(id)
        return z?.enabled ? [z] : []
      })
  const pending = (s: Shift) =>
    db.requests.find((r) => (r.shift === s.id || r.returnShift === s.id) && live(r))
  const market = db.requests
    .filter((r) => r.state === 'open' && allowed(db, r, me))
    .sort(
      (a, b) => Number(b.urgent) - Number(a.urgent) || getShift(a).day.localeCompare(getShift(b).day),
    )

  const info = (s: string) => {
    say(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => say(''), 2300)
  }
  const clear = () => {
    F('')
    T('')
    C('')
    R(5)
    S('all')
    P([])
    Fast(false)
    E(false)
    B(0)

    setSince('')
  }
  function go(s: string, root = false) {
    clear()
    if (root && s !== 'home' && !s.startsWith('detail~')) say('')
    setHistory((h) => (root ? [s] : [...h, s]))
  }
  const back = () => {
    clear()
    setHistory((h) => (h.length <= 1 ? ['home'] : h.slice(0, -1)))
  }
  function changeLanguage() {
    let s = kk ? 'ru' : 'kk'
    setLang(s)
    remember('lang', s)
  }
  function handle(err: unknown) {
    if (err instanceof LoginRequired) {
      location.reload()
      return
    }
    if (err instanceof TypeError || err instanceof DOMException) offline(true)
    info(reason(err))
  }
  useEffect(() => {
    let done = false,
      checking = false
    async function refresh() {
      if (done || checking || sending.current || document.hidden) return
      checking = true
      try {
        const s = await api('state', { account: id, revision: db.revision, day: db.today })
        if (done || sending.current) return
        offline(false)
        if (!s.unchanged) {
          if (s.id !== id || s.db.users.find((u) => u.id === id)?.job !== me.job) {
            location.reload()
            return
          }
          setDB((prev) => (prev.revision <= s.db.revision ? s.db : prev))
        }
      } catch (e) {
        if (done) return
        if (e instanceof LoginRequired) location.reload()
        else offline(true)
      } finally {
        checking = false
      }
    }
    const timer = window.setInterval(refresh, view === 'chat' ? 4500 : 18000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    if (refreshed) void refresh()
    return () => {
      done = true
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [db.revision, db.today, refreshed, view])
  async function act(command: Command, message = ''): Promise<string | undefined> {
    if (expired && !['profile', 'read'].includes(command.kind)) {
      info(
        t(
          'Только просмотр. Нужно продлить доступ компании.',
          'Тек көру. Компанияның кіру мерзімін ұзарту қажет.',
        ),
      )
      return
    }
    if (sending.current) {
      info(t('Дождитесь сохранения', 'Сақталуын күтіңіз'))
      return
    }
    sending.current = true
    setSaving(true)
    try {
      const s = await api('action', { account: id, revision: db.revision, command })
      if (s.id !== id) {
        location.reload()
        return
      }
      setDB(s.db)
      offline(false)
      if (s.conflict) {
        info(
          t(
            'Команда обновила данные. Проверьте и повторите действие.',
            'Деректер өзгерді. Қайта тексеріңіз.',
          ),
        )
        return
      }
      if (message) info(message)
      return s.result
    } catch (e) {
      handle(e)
    } finally {
      sending.current = false
      setSaving(false)
    }
  }
  const exitButton = (
    <button
      className="link"
      onClick={() => {
        if (
          online.pin &&
          !confirm(
            t(
              'Полный выход отключит PIN на этом устройстве. Чтобы оставить PIN, выбери «Заблокировать». Выйти полностью?',
              'Шықсаң, осы құрылғыдағы PIN жойылады. PIN сақтау үшін «Құлыптау» түймесін таңда. Толық шығу керек пе?',
            ),
          )
        )
          return
        void leave(exit, false).catch(handle)
      }}
    >
      {t('Выйти из аккаунта', 'Шығу')}
    </button>
  )

  useEffect(() => {
    document.documentElement.lang = lang
    body.current?.scrollTo(0, view === 'chat' ? body.current.scrollHeight : 0)
  }, [page, id, lang])
  function top(title: string, extra?: React.ReactNode) {
    return (
      <header className="subtop">
        <button aria-label="Назад" onClick={back}>
          <Left />
        </button>
        <h2>{title}</h2>
        {extra ?? <span />}
      </header>
    )
  }
  const more = (title: string, link: string, txt = t('Все', 'Барлығы')) => (
    <div className="between section">
      <h2>{title}</h2>
      <button className="link" onClick={() => go(link)}>
        {txt}
        <Right size={16} />
      </button>
    </div>
  )
  const nm = (u: Account) => u.name.split(' ')[0] + ' ' + (u.name.split(' ')[1]?.[0] || '') + '.'
  const language = (
    <button className="chip" onClick={changeLanguage}>
      <Languages size={17} />
      {kk ? 'Русский' : 'Қазақша'}
    </button>
  )
  const demoProfile = (
    <button className="chip demo" onClick={() => (view === 'profile' ? back() : go('profile'))}>
      <Avatar p={me} s={22} />
      {online && <i className={'synced ' + (unavailable ? 'lost' : '')} />}

      {me.name.split(' ')[0]}
      <ChevronsUpDown size={15} />
    </button>
  )
  const mobileBar = (
    <div className="mobilebar">
      <button
        className="miniLogo"
        aria-label={t('Мои компании', 'Менің компанияларым')}
        onClick={() => (view === 'companies' ? back() : go('companies'))}
      >
        <img alt="" src={logo} />
        <span>{company.name}</span>
        <ChevronsUpDown size={14} />
      </button>
      {demoProfile}
    </div>
  )
  const title = (h: string, sub: string) => (
    <div className="between title">
      <div>
        <h1>{h}</h1>
        <button className="meta" onClick={() => go('branch~' + b)}>
          <Pin size={16} />
          {sub}
        </button>
      </div>
      <button className="circle relative" aria-label="Уведомления" onClick={() => go('alerts')}>
        <Bell />
        {sessions.some((n) => !n.seen) && <i />}
      </button>
    </div>
  )
  const empty = (s: string) => (
    <div className="empty">
      <Coffee size={24} />
      {s}
    </div>
  )
  const staffNav = [
    ['home', t('Главная', 'Басты'), House],
    ['calendar', t('График', 'Кесте'), Cal],
    ['market', t('Смены', 'Ауысым'), Swap],
    ['chats', t('Чаты', 'Чаттар'), Chat],
    ['profile', t('Профиль', 'Профиль'), UserRound],
  ] as const
  const leadNav = [
    staffNav[0],
    ['plan', t('График', 'Кесте'), Cal],
    ['queue', t('Замены', 'Алмасу'), Swap],
    ['team', t('Команда', 'Топ'), Users],
    staffNav[3],
  ] as const
  const tabs = owner
    ? [
        staffNav[0],
        ['branches', t('Филиалы', 'Филиалдар'), Store] as const,
        ['team', t('Доступ', 'Рұқсат'), Users] as const,
        staffNav[4],
      ]
    : boss
      ? leadNav
      : staffNav
  const nav = (
    <nav>
      {tabs.map(([n, label, I]) => (
        <button key={n} className={n === history[0] ? 'active' : ''} onClick={() => go(n, true)}>
          <span>
            <I size={22} />
          </span>
          {label}
        </button>
      ))}
    </nav>
  )
  const navs = (vals: string[]) => (
    <div className="segment">
      {vals.map((v, i) => (
        <button key={v} className={i === tab ? 'selected' : ''} onClick={() => B(i)}>
          {v}
        </button>
      ))}
    </div>
  )
  const chatWith = (u: string) => (
    <button className="circle warm" aria-label="Написать" onClick={() => go('chat~' + u)}>
      <Chat size={19} />
    </button>
  )
  const branchLink = (n: number) => (
    <a
      className="link"
      target="_blank"
      rel="noreferrer"
      href={
        db.company
          ? 'https://2gis.kz/search/' + encodeURIComponent(company.city + ', ' + branch(n).address)
          : mapUrl(branch(n))
      }
    >
      <Navigation size={16} />
      2ГИС
      <ArrowUpRight size={14} />
    </a>
  )
  const first = shifts.find((s) => s.day >= TODAY)
  const dateTile = (d: string) => (
    <div className="date">
      <b>{Number(d.slice(-2))}</b>
      {pretty(d).split(' ').slice(1).join(' ')}
    </div>
  )
  const offerRow = (r: Req) => {
    let s = getShift(r)
    return (
      <button key={r.id} className="panel row offer" onClick={() => go('detail~' + r.id)}>
        {dateTile(s.day)}
        <div className="grow">
          <strong>
            {branch(s.b).name} {r.urgent && <small className="flag">{t('Срочно', 'Шұғыл')}</small>}
          </strong>
          <div className="minor">
            {role(s.job)} · {hours(s.b, s.day)}
          </div>
        </div>
        <Right size={18} />
      </button>
    )
  }
  const availableMarket = market.filter((r) => !busy(db, id, getShift(r).day))
  function home() {
    if (owner) return ownerHome()
    if (boss) return bossHome()
    const awaiting = Object.keys(db.drafts).filter(
      (k) =>
        db.stages[k] === 'review' && db.drafts[k].some((s) => s.uid === me.id) && !db.votes[k + me.id],
    )
    return (
      <>
        {title(t('Привет, ', 'Сәлем, ') + me.name.split(' ')[0] + '!', branch(b).name)}
        {first ? (
          <button
            className="hero"
            onClick={() => {
              M(first.day.slice(0, 7))
              Day(first.day)
              go('calendar', true)
            }}
          >
            <em>
              <Cal size={17} />
              {t('Ближайшая смена', 'Келесі ауысым')}
            </em>
            <span>{dateStamp(first.day)}</span>
            <b>{hours(first.b, first.day)}</b>
            <span className="small">
              {role(me.job)}
              {first.b !== b ? ' · ' + branch(first.b).name : ''}
            </span>
          </button>
        ) : (
          empty(t('Ближайших смен пока нет', 'Алдағы ауысымдар жоқ'))
        )}
        <div className="split">
          <button className="btn" onClick={() => go('pick')}>
            <Swap />
            {t('Найти замену', 'Орныма адам')}
          </button>
          <button className="btn warm" onClick={() => go('market', true)}>
            <Plus />
            {t('Взять смену', 'Ауысым алу')}
          </button>
        </div>
        {awaiting.map((k) => (
          <button key={k} className="note" onClick={() => go('vote~' + k)}>
            <Cal /> {t('Согласовать график', 'Кестені келісу')} · {mon(k.split('/')[2])}
            <Right />
          </button>
        ))}
        <button
          className="panel row readiness"
          disabled={expired}
          onClick={() => act({ kind: 'ready', on: !me.ready })}
        >
          <span className="pastel">
            <CalendarCheck size={19} />
          </span>
          <b className="grow">{t('Готов к подработке', 'Қосымша жұмысқа дайынмын')}</b>
          <span role="switch" aria-checked={me.ready} className={'switch ' + (me.ready ? 'on' : '')} />
        </button>
        {more(t('Смены рядом', 'Жақын ауысымдар'), 'market', t('Все смены', 'Барлығы'))}
        {availableMarket.slice(0, 3).map(offerRow)}
        {!availableMarket.length && empty(t('Пока нет подходящих смен', 'Сәйкес ауысым жоқ'))}
        <button className="link all" onClick={() => go('mine')}>
          {t('Мои заявки и отклики', 'Менің өтінімдерім')} <Right size={16} />
        </button>
      </>
    )
  }
  function calendarGrid(
    m: string,
    day: string,
    changeMonth: (m: string) => void,
    choose: (v: string) => void,
    style: (d: string) => string,
  ) {
    let count = calendarDate(monthAdd(m, 1) + '-01')
    count.setDate(0)
    return (
      <div className="panel calendar">
        <div className="between">
          <h2>{mon(m)}</h2>
          <div className="row">
            <button
              aria-label="Предыдущий месяц"
              onClick={() => changeMonth(monthAdd(m, -1))}
              className="circle sm"
            >
              <Left />
            </button>
            <button
              aria-label="Следующий месяц"
              onClick={() => changeMonth(monthAdd(m, 1))}
              className="circle sm"
            >
              <Right />
            </button>
          </div>
        </div>
        <div className="days">
          {(kk ? 'Дс Сс Ср Бс Жм Сн Жс' : 'Пн Вт Ср Чт Пт Сб Вс').split(' ').map((s) => (
            <label key={s}>{s}</label>
          ))}
          {arr((calendarDate(m + '-01').getDay() + 6) % 7).map((i) => (
            <span key={'b' + i} />
          ))}
          {arr(count.getDate()).map((i) => {
            let d = iso(m, i + 1)
            return (
              <button
                key={d}
                aria-label={pretty(d)}
                onClick={() => choose(d)}
                className={style(d) + (d === day ? ' focusday' : '') + (d === TODAY ? ' today' : '')}
              >
                {i + 1}
              </button>
            )
          })}
        </div>
        {boss ? (
          <div className="legend">
            <span>{t('Состав полный', 'Толық құрам')}</span>
            <span className="orange">{t('Нужны люди', 'Адам қажет')}</span>
          </div>
        ) : (
          <div className="legend">
            <span>{t('Смена', 'Ауысым')}</span>
            <span className="blue">{t('Подработка', 'Қосымша')}</span>
            <span className="orange">{t('Ищу замену', 'Ауыстыру')}</span>
          </div>
        )}
      </div>
    )
  }
  function requestBtn(s: Shift) {
    let found = pending(s)
    return (
      <button className="btn all" onClick={() => go(found ? 'detail~' + found.id : 'create~' + s.id)}>
        <Swap />
        {found ? t('Посмотреть заявку', 'Өтінімді ашу') : t('Найти замену', 'Ауыстыру')}
      </button>
    )
  }
  function schedule() {
    let s = shifts.find((x) => x.day === day),
      k = id + ':' + day
    return (
      <>
        <div className="between">
          <h1>{t('Мой график', 'Кестем')}</h1>
          <button
            className="chip"
            onClick={() => {
              M(dateKey)
              Day(TODAY)
            }}
          >
            {t('Сегодня', 'Бүгін')}
          </button>
        </div>
        {calendarGrid(
          month,
          day,
          (m) => {
            M(m)
            Day(m + '-01')
          },
          Day,
          (d) => {
            let s = shifts.find((u) => u.day === d)
            return s
              ? pending(s)
                ? 'ask'
                : s.sub
                  ? 'extra'
                  : 'work'
              : db.wishes[id + ':' + d] === 'off'
                ? 'off'
                : db.available[id + ':' + d]
                  ? 'extra'
                  : ''
          },
        )}
        <h2>{pretty(day, true)}</h2>
        <section className="panel pad">
          {s ? (
            <>
              <button className="row wide" onClick={() => go('branch~' + s.b)}>
                <span className="pastel beige">
                  <Clock />
                </span>
                <div className="grow">
                  <h2>{hours(s.b, s.day)}</h2>
                  <div className="minor">
                    {branch(s.b).name} · {role(s.job)}
                  </div>
                </div>
                <Right size={18} />
              </button>
              {day >= TODAY ? (
                requestBtn(s)
              ) : (
                <button className="link all" onClick={() => go('reviews~b' + s.b)}>
                  {t('Оставить отзыв о филиале', 'Филиалды бағалау')}
                </button>
              )}
            </>
          ) : (
            <>
              <strong>{t('Выходной', 'Демалыс')}</strong>
              {day >= TODAY && (
                <button
                  className="btn warm all"
                  onClick={() => {
                    D(day)
                    go('market', true)
                  }}
                >
                  {t('Найти подработку', 'Қосымша жұмыс табу')}
                </button>
              )}
            </>
          )}
          {day >= TODAY && (
            <div className="form">
              <label>{t('Пожелание на этот день', 'Осы күнге тілек')}</label>
              <select
                value={db.wishes[k] || ''}
                onChange={(e) =>
                  act({ kind: 'wish', day, value: e.target.value }, t('Пожелание сохранено', 'Сақталды'))
                }
              >
                <option value="">{t('Без предпочтений', 'Бәрібір')}</option>
                <option value="yes">{t('Готов выйти', 'Шыға аламын')}</option>
                <option value="off">{t('Нужен выходной', 'Демалыс керек')}</option>
                <option value="prefer">{t('Желательно выходной', 'Демалғым келеді')}</option>
              </select>
            </div>
          )}
        </section>
        {Object.keys(db.drafts)
          .filter((k) => db.stages[k] === 'review' && db.drafts[k].some((x) => x.uid === id))
          .map((k) => (
            <button className="note" key={k} onClick={() => go('vote~' + k)}>
              {t('Согласование', 'Келісу')} · {mon(k.split('/')[2])}
              <Right />
            </button>
          ))}
        <button className="link all" onClick={() => go('mine')}>
          {t('Мои заявки', 'Өтінімдерім')}
          <Right size={16} />
        </button>
      </>
    )
  }
  function makeRequest() {
    const s = db.shifts.find((s) => s.id === arg && s.uid === id)
    if (!s || pending(s))
      return (
        <>
          {top(t('Заявка', 'Өтінім'))}
          {empty(t('Смена уже на бирже или недоступна', 'Ауысым қолжетімсіз'))}
        </>
      )
    return (
      <>
        {top(t('Найти замену', 'Ауыстыру'))}
        <div className="hero short">
          <em>
            <Cal />
            {pretty(s.day, true)}
          </em>
          <b>{hours(s.b, s.day)}</b>
          <span>
            {branch(s.b).name} · {role(s.job)}
          </span>
        </div>
        <div className="segment">
          {[t('Замена', 'Ауыстыру'), t('Обмен днями', 'Күн алмасу')].map((v, i) => (
            <button
              key={i}
              className={+swap === i ? 'selected' : ''}
              onClick={() => {
                E(!!i)
                if (i) S('local')
              }}
            >
              {v}
            </button>
          ))}
        </div>
        {swap ? (
          <div className="note">
            {t(
              'Коллега из вашей точки предложит свою смену взамен.',
              'Әріптесіңіз өз ауысымын ұсынады.',
            )}
          </div>
        ) : (
          <>
            <h2>{t('Где искать замену?', 'Қай жерден іздейміз?')}</h2>
            <div className="panel group">
              {[
                t('Только в ', 'Тек ') + branch(s.b).name,
                t('В выбранных филиалах', 'Таңдалған филиалдарда'),
                t('Во всех филиалах компании', 'Компанияның барлық филиалында'),
              ].map((v, i) => {
                let x = ['local', 'some', 'all'][i],
                  I = [Store, Pin, Globe][i]
                return (
                  <button className="row" key={i} onClick={() => S(x)}>
                    <I size={18} />
                    <span className="grow">{v}</span>
                    <i className={'radio ' + (mode === x ? 'yes' : '')}>{mode === x && <Check />}</i>
                  </button>
                )
              })}
            </div>
            {mode === 'some' && (
              <div className="panel group limit">
                {orgs.map((z) => (
                  <label className="row" key={z.id}>
                    <input
                      type="checkbox"
                      checked={places.includes(z.id)}
                      onChange={(e) =>
                        P(e.target.checked ? [...places, z.id] : places.filter((n) => n !== z.id))
                      }
                    />
                    {z.name}
                  </label>
                ))}
              </div>
            )}
          </>
        )}
        <button className="row panel pad wide" onClick={() => Fast(!isFast)}>
          <Flame color="#c95520" size={19} />
          <b className="grow">{t('Срочная замена', 'Шұғыл ауыстыру')}</b>
          <span className={'switch ' + (isFast ? 'on' : '')} />
        </button>
        <label className="form">
          {t('Комментарий', 'Түсініктеме')}
          <textarea
            maxLength={250}
            placeholder={t('Необязательно', 'Міндетті емес')}
            value={memo}
            onChange={(e) => T(e.target.value)}
          />
        </label>
        <button
          className="btn"
          onClick={async () => {
            const ref = await act(
              {
                kind: 'request',
                shift: s.id,
                sites: mode === 'all' ? orgs.map((a) => a.id) : mode === 'local' ? [s.b] : places,
                memo,
                urgent: isFast,
                exchange: swap,
              },
              t('Заявка опубликована', 'Жарияланды'),
            )
            if (ref) go('detail~' + ref, true)
          }}
        >
          <Send />
          {t('Опубликовать заявку', 'Өтінімді жариялау')}
        </button>
      </>
    )
  }
  const status = (r: Req) =>
    ({
      open: t('Идёт поиск', 'Іздеу'),
      pending: t('На подтверждении', 'Растауды күтуде'),
      approved: t('Подтверждено', 'Расталды'),
      cancelled: t('Отменено', 'Күші жойылды'),
      rejected: t('Отклонено', 'Қабылданбады'),
    })[r.state]
  function detail(r: Req | undefined) {
    if (!r || !canSee(r))
      return (
        <>
          {top(t('Заявка', 'Өтінім'))}
          {empty(t('Недоступно', 'Жабық'))}
        </>
      )
    const s = getShift(r),
      origin = user(r.by),
      mine = r.by === id,
      lead = canManage(me, s),
      person = user(r.chosen),
      applied = r.applicants.includes(id)
    const candidate = (u: Account, select = false) => {
      const counter = db.shifts.find((i) => i.id === db.votes['swap:' + r.id + ':' + u.id])
      return (
        <section key={u.id} className={'panel pad ' + (select && choice === u.id ? 'chosen' : '')}>
          <button className="row wide" onClick={() => (select ? C(u.id) : go('profile~' + u.id))}>
            <Avatar p={u} s={46} />
            <div className="grow">
              <strong>{u.name}</strong>
              <div className="minor">
                {role(u.job)} · {branch(u.base).name}
              </div>
            </div>
            {select ? (
              <i className={'radio ' + (choice === u.id ? 'yes' : '')}>{choice === u.id && <Check />}</i>
            ) : (
              <Right size={18} />
            )}
          </button>
          {counter && (
            <p>
              {t('В обмен на', 'Орнына')} {pretty(counter.day)}
            </p>
          )}
          <div className="between line">
            <button className="meta" onClick={() => go('profile~' + u.id)}>
              <Star size={15} fill="#e79a3f" color="#e79a3f" />
              {score(u)} · {u.subs} {t('замен', 'ауыстыру')}
            </button>
            {u.id !== me.id && (
              <button className="link" onClick={() => go('chat~' + u.id + '~' + r.id)}>
                <Chat size={16} />
                {t('Написать', 'Жазу')}
              </button>
            )}
          </div>
        </section>
      )
    }
    const free = person && !busy(db, person.id, s.day)
    return (
      <>
        {top(
          r.exchange ? t('Обмен сменами', 'Ауысым алмасу') : t('Заявка на замену', 'Ауыстыру өтінімі'),
        )}
        <button className="hero short" onClick={() => go('branch~' + s.b)}>
          <em>
            <Cal />
            {pretty(s.day, true)}
          </em>
          <b>{hours(s.b, s.day)}</b>
          <span>
            {branch(s.b).name} · {role(s.job)}
          </span>
        </button>
        <div className="between">
          <span className={'flag ' + (r.state === 'approved' ? 'success' : '')}>{status(r)}</span>
          {r.urgent && <span className="flag">{t('Срочно', 'Шұғыл')}</span>}
        </div>
        {r.comment && <div className="note">«{r.comment}»</div>}
        {!mine && (
          <>
            <h3>{origin.job < 7 ? t('Автор заявки', 'Өтінім иесі') : t('Опубликовал', 'Жариялаған')}</h3>
            {candidate(origin)}
          </>
        )}
        {person && (
          <>
            <h3>
              {r.state === 'approved'
                ? t('Выйдет на смену', 'Ауысымға шығады')
                : t('Кандидат на замену', 'Ауыстыруға үміткер')}
            </h3>
            {candidate(person)}
          </>
        )}
        {r.reason && <p>{r.reason}</p>}
        {r.state === 'open' && (mine || lead || manager) && (
          <>
            <h2>
              {t('Отклики', 'Ұсыныстар')} · {r.applicants.length}
            </h2>
            {!r.applicants.length && empty(t('Пока нет откликов', 'Әзірге жауап жоқ'))}
            {r.applicants.map((i) => candidate(user(i), mine || (!s.uid && lead)))}
            {!!r.applicants.length && (mine || (!s.uid && lead)) && (
              <button
                disabled={!choice}
                className="btn"
                onClick={() =>
                  act(
                    { kind: 'select', ref: r.id, candidate: choice },

                    t('Заявка отправлена руководителю', 'Растауды күтуде'),
                  )
                }
              >
                <Check />
                {t('Отправить на подтверждение', 'Растауға жіберу')}
              </button>
            )}
          </>
        )}
        {r.state === 'open' &&
          !boss &&
          !mine &&
          (applied ? (
            <button
              className="btn warm"
              onClick={async () => {
                if (
                  (await act({ kind: 'withdraw', ref: r.id }, t('Отклик снят', 'Өтініш қайтарылды'))) !==
                  undefined
                )
                  back()
              }}
            >
              {t('Отозвать отклик', 'Өтінішті қайтару')}
            </button>
          ) : (
            <>
              {r.exchange && (
                <label className="form">
                  {t('Какой день предложить?', 'Қай күнді ұсынасыз?')}
                  <select value={choice} onChange={(e) => C(e.target.value)}>
                    <option value="">—</option>
                    {shifts
                      .filter(
                        (x) => x.b === s.b && x.day >= TODAY && !pending(x) && !busy(db, r.by, x.day),
                      )
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {pretty(x.day)}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <button
                disabled={busy(db, id, s.day) || (r.exchange && !choice)}
                className="btn"
                onClick={() =>
                  act({ kind: 'apply', ref: r.id, swap: choice }, t('Отклик отправлен', 'Жіберілді'))
                }
              >
                {busy(db, id, s.day)
                  ? t('В этот день вы заняты', 'Бұл күні бос емессіз')
                  : t('Откликнуться', 'Өтініш беру')}
              </button>
            </>
          ))}
        {r.state === 'pending' && lead && (
          <>
            <div className={'note ' + (free ? 'good' : '')}>
              <CircleCheck size={19} />
              {free
                ? t('Смены не пересекаются', 'Ауысымдар қабаттаспайды')
                : t('В графике есть пересечение', 'Уақыт сәйкес емес')}
            </div>
            <p>
              {t(
                'Решение увидят оба сотрудника. Графики обновятся автоматически.',
                'Екі қызметкер де шешімді көреді. Кестелер автоматты түрде жаңарады.',
              )}
            </p>
            {mode === 'decline' ? (
              <>
                <textarea
                  value={memo}
                  onChange={(e) => T(e.target.value)}
                  placeholder={t('Причина отказа', 'Бас тарту себебі')}
                />
                <div className="split">
                  <button className="btn warm" onClick={() => S('all')}>
                    {t('Назад', 'Артқа')}
                  </button>
                  <button
                    className="btn"
                    onClick={() =>
                      act(
                        { kind: 'decide', ref: r.id, ok: false, reason: memo },
                        t('Отклонено', 'Қабылданбады'),
                      )
                    }
                  >
                    {t('Отклонить', 'Бас тарту')}
                  </button>
                </div>
              </>
            ) : (
              <div className="split decisions">
                <button className="btn warm" onClick={() => S('decline')}>
                  <X />
                  {t('Отклонить', 'Бас тарту')}
                </button>
                <button
                  disabled={!free}
                  className="btn"
                  onClick={() =>
                    act(
                      { kind: 'decide', ref: r.id, ok: true },
                      t('Графики обновлены', 'Кестелер жаңарды'),
                    )
                  }
                >
                  <Check />
                  {t('Подтвердить', 'Растау')}
                </button>
              </div>
            )}
          </>
        )}
        {r.state === 'pending' && !lead && (
          <div className="note">
            <Clock size={18} />
            {t('Ждём решения руководителя отдела', 'Басшының растауын күтеміз')}
          </div>
        )}
        {live(r) && mine && (
          <button
            className="link danger"
            onClick={() => {
              if (confirm(t('Отменить эту заявку?', 'Өтінімді жою керек пе?')))
                act({ kind: 'cancel', ref: r.id }, t('Заявка отменена', 'Жойылды'))
            }}
          >
            {t('Отменить заявку', 'Өтінімді жою')}
          </button>
        )}
      </>
    )
  }
  function requestList(list: Req[]) {
    return list.length
      ? list.map((r) => {
          let s = getShift(r)
          return (
            <button className="row panel pad wide" key={r.id} onClick={() => go('detail~' + r.id)}>
              {dateTile(s.day)}
              <div className="grow">
                <b>{branch(s.b).name}</b>
                <div className="minor">
                  {status(r)} · {r.applicants.length} {t('откл.', 'жауап')}
                </div>
                <div className="minor">
                  {user(r.by).name}
                  {r.chosen ? ' → ' + nm(user(r.chosen)) : ''}
                </div>
              </div>
              <Right size={17} />
            </button>
          )
        })
      : empty(t('Заявок нет', 'Өтінімдер жоқ'))
  }
  function board() {
    const visible = market.filter((r) => {
      let s = getShift(r)
      return (
        (!urg || r.urgent) &&
        (!where || where === s.b) &&
        (!date || s.day === date) &&
        (!onlyFav || me.fav.includes(s.b)) &&
        (!own || s.b === me.base)
      )
    })
    return (
      <>
        <div className="between">
          <h1>{t('Биржа смен', 'Ауысымдар')}</h1>
          <button className="chip" onClick={() => go('mine')}>
            {t('Мои заявки', 'Өтінімдерім')}
          </button>
        </div>
        {!db.company && navs([t('Список', 'Тізім'), t('На карте', 'Картада')])}
        <div className="filters">
          <button
            className={'chip ' + (date || where || onlyFav || own ? 'tint' : '')}
            onClick={() => S(mode === 'filters' ? 'all' : 'filters')}
          >
            <Settings2 size={15} />
            {t('Фильтры', 'Сүзгілер')}
          </button>
          <button className={'chip ' + (urg ? 'tint' : '')} onClick={() => U(!urg)}>
            <Flame size={15} />
            {t('Срочно', 'Шұғыл')}
          </button>
          <button className="chip" onClick={() => go('branches')}>
            <Store size={15} />
            {t('Точки', 'Филиалдар')}
          </button>
        </div>
        {mode === 'filters' && (
          <div className="panel pad stack">
            <input
              aria-label="Дата"
              type="date"
              value={date}
              min={TODAY}
              onChange={(e) => D(e.target.value)}
            />
            <select value={where} onChange={(e) => W(+e.target.value)}>
              <option value={0}>{t('Все филиалы', 'Барлық филиалдар')}</option>
              {orgs.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <label>
              <input type="checkbox" checked={onlyFav} onChange={() => Fav(!onlyFav)} />{' '}
              {t('Избранные точки', 'Таңдаулылар')}
            </label>
            <label>
              <input type="checkbox" checked={own} onChange={() => Own(!own)} />{' '}
              {t('Только моя точка', 'Менің филиалым')}
            </label>
            <button
              className="link"
              onClick={() => {
                Fav(false)
                Own(false)
                U(false)
                D('')
                W(0)
                S('all')
              }}
            >
              {t('Сбросить', 'Тазарту')}
            </button>
          </div>
        )}
        {!db.company && tab === 1 ? (
          <BranchMap
            kk={kk}
            key={visible.map((s) => s.id).join()}
            branches={orgs}
            mine={me.base}
            requests={visible}
            getShift={getShift}
            go={go}
            t={t}
            pretty={pretty}
          />
        ) : visible.length ? (
          visible.map((r) => {
            const s = getShift(r),
              z = branch(s.b),
              u = user(r.by)
            return (
              <section key={r.id} className="panel pad stack">
                <div className="row">
                  <button className="grow row" onClick={() => go('branch~' + z.id)}>
                    {dateTile(s.day)}
                    <div>
                      <strong>{z.name}</strong>{' '}
                      {r.urgent && <small className="flag">{t('Срочно', 'Шұғыл')}</small>}
                      <div className="minor">{hours(s.b, s.day)}</div>
                    </div>
                  </button>
                  <button aria-label="В избранное" className="link" onClick={() => favorite(z.id)}>
                    <Bookmark fill={me.fav.includes(z.id) ? 'currentColor' : 'none'} />
                  </button>
                </div>
                <button className="row line wide" onClick={() => go('profile~' + u.id)}>
                  <Avatar p={u} />
                  <div className="grow">
                    <b>{u.name}</b>
                    <div className="minor">
                      {role(s.job)} ·{' '}
                      {r.exchange
                        ? t('Обмен', 'Алмасу')
                        : u.job < 7
                          ? t('Ищет замену', 'Орнын ауыстыру')
                          : t('Свободная смена', 'Бос ауысым')}
                    </div>
                  </div>
                  <Right size={18} />
                </button>
                {r.comment && <p>{r.comment}</p>}
                <div className="row">
                  <button
                    className="btn grow"
                    onClick={async () => {
                      if (!r.exchange && !r.applicants.includes(id) && !busy(db, id, s.day)) {
                        if (
                          (await act(
                            { kind: 'apply', ref: r.id },
                            t('Отклик отправлен', 'Өтініш жіберілді'),
                          )) === undefined
                        )
                          return
                      }
                      go('detail~' + r.id)
                    }}
                  >
                    {r.applicants.includes(id)
                      ? t('Отклик отправлен', 'Жіберілді')
                      : busy(db, id, s.day)
                        ? t('Вы заняты · Подробнее', 'Бос емессіз')
                        : r.exchange
                          ? t('Предложить день', 'Күн ұсыну')
                          : t('Откликнуться', 'Өтініш беру')}
                  </button>
                  {chatWith(u.id + '~' + r.id)}
                </div>
              </section>
            )
          })
        ) : (
          <>
            {empty(t('Нет смен по этим условиям', 'Сәйкес ауысым жоқ'))}
            <button
              className="link"
              onClick={() => {
                Fav(false)
                Own(false)
                U(false)
                D('')
                W(0)
              }}
            >
              {t('Очистить фильтры', 'Сүзгілерді өшіру')}
            </button>
          </>
        )}
      </>
    )
  }
  function favorite(n: number) {
    void act({ kind: 'favorite', b: n })
  }
  const score = (p: Account) => {
    let a = db.reviews.filter((r) => r.target === p.id)
    if (!a.length && !p.stars) return '—'
    return ((p.stars * 10 + a.reduce((v, r) => v + r.rate, 0)) / ((p.stars ? 10 : 0) + a.length))
      .toFixed(1)
      .replace('.', ',')
  }
  function reviews(target: string) {
    const list = db.reviews.filter((r) => r.target === target),
      eligible = canReview(db, id, target)
    return (
      <>
        <h2>
          {t('Отзывы', 'Пікірлер')} · {list.length}
        </h2>
        {list.map((r, i) => (
          <div className="panel pad" key={i}>
            <button className="row wide" onClick={() => go('profile~' + r.by)}>
              <Avatar p={user(r.by)} s={34} />
              <b className="grow">{nm(user(r.by))}</b>
              <Stars n={r.rate} />
            </button>
            <p className="review">{r.body}</p>
          </div>
        ))}
        {eligible && !list.some((r) => r.by === id) && (
          <div className="panel pad stack">
            <h3>{t('Ваш отзыв', 'Пікіріңіз')}</h3>
            <div className="row">
              {arr(5).map((i) => (
                <button key={i} onClick={() => R(i + 1)} aria-label={String(i + 1)}>
                  <Star color="#dc892e" fill={rating > i ? '#dc892e' : 'none'} />
                </button>
              ))}
            </div>
            <textarea
              value={memo}
              placeholder={t('Как прошла смена?', 'Ауысым қалай өтті?')}
              onChange={(e) => T(e.target.value)}
              maxLength={420}
            />
            <button
              className="btn"
              disabled={!memo.trim()}
              onClick={() =>
                act(
                  { kind: 'review', target, rate: rating, body: memo },
                  t('Отзыв добавлен', 'Пікір қосылды'),
                )
              }
            >
              {t('Оставить отзыв', 'Пікір қалдыру')}
            </button>
          </div>
        )}
        {!eligible && target !== id && (
          <p>
            {t(
              'Отзыв можно оставить после совместной смены.',
              'Пікірді бірге жұмыс істегеннен кейін қалдырасыз.',
            )}
          </p>
        )}
      </>
    )
  }
  function branchPage(z: (typeof db.branches)[number]) {
    let items = market.filter((q) => getShift(q).b === z.id),
      lead = db.users.find((a) => a.active && a.job === 7 && a.base === z.id),
      rates = db.reviews.filter((r) => r.target === 'b' + z.id)
    return (
      <>
        {top(
          t('Филиал', 'Филиал'),
          <button onClick={() => favorite(z.id)} aria-label="Избранное">
            <Heart color="#a65326" fill={me.fav.includes(z.id) ? '#a65326' : 'none'} />
          </button>,
        )}
        <BranchCover branch={z} t={t} />
        <div className="between">
          <h2>{z.name}</h2>
          {!!rates.length && (
            <b>★ {(rates.reduce((a, r) => a + r.rate, 0) / rates.length).toFixed(1)}</b>
          )}
        </div>
        <div className="between">
          <div className="meta">
            <Pin size={17} />
            {z.address}
          </div>
          {branchLink(z.id)}
        </div>
        <Contact id={z.id} />
        <HoursCard
          branch={z}
          today={TODAY}
          kk={kk}
          t={t}
          canEdit={!expired && (owner || manager) && me.sites.includes(z.id)}
          save={async (week) =>
            (await act(
              { kind: 'branchHours', b: z.id, week },
              t('Часы сохранены', 'Уақыт сақталды'),
            )) !== undefined
          }
        />
        {lead && lead.id !== id && !owner && (
          <button className="btn warm" onClick={() => go('chat~' + lead.id)}>
            <Chat />
            {t('Написать администратору', 'Әкімшіге жазу')}
          </button>
        )}
        <details className="panel pad">
          <summary>{t('Перед первым выходом', 'Алғашқы ауысым алдында')}</summary>
          <p>
            {t(
              'Уточните у администратора, где служебный вход и какая нужна форма. Время начала уже учитывает подготовку зала.',
              'Қызметкерлер кіреберісін және киім үлгісін әкімшіден нақтылаңыз. Дайындық уақыты ескерілген.',
            )}
          </p>
        </details>
        {items.map(offerRow)}
        {reviews('b' + z.id)}
      </>
    )
  }
  const sitePicker = (manager || owner) && (
    <div className="row">
      <select
        aria-label="Филиал"
        value={b}
        onChange={(e) => {
          Site(+e.target.value)
          L(7)
          J(0)
          C('')
          setSince('')
        }}
      >
        {me.sites.map((n) => (
          <option key={n} value={n}>
            {branch(n).name}
          </option>
        ))}
      </select>
      {manager && (
        <select
          aria-label="Отдел"
          value={dept}
          onChange={(e) => {
            L(+e.target.value)
            C('')
            setSince('')
          }}
        >
          {[7, 8, 9].map((v, i) => (
            <option key={v} value={v}>
              {[t('Зал', 'Зал'), t('Бар', 'Бар'), t('Кухня', 'Асүй')][i]}
            </option>
          ))}
        </select>
      )}
    </div>
  )
  const posted = (d: string) => db.shifts.filter((s) => managed(s) && s.day.startsWith(d) && s.uid)
  const isPublished = (m: string) =>
    db.stages[sk(b, dept, m)] === 'published' || (!db.drafts[sk(b, dept, m)] && posted(m).length > 0)
  const plans = (d: string) => (isPublished(d) ? posted(d) : db.drafts[sk(b, dept, d)] || [])
  const needs = (j: number) => (b === 3 ? [11, 0, 2, 1, 1, 1, 1][j] || 0 : j === 0 ? 1 : 0)
  const count = (ar: Shift[], j: number) => ar.filter((s) => s.job === j).length
  const needed = (ar: Shift[]) => jobs.reduce((a, j) => a + Math.max(0, needs(j) - count(ar, j)), 0)
  function bossHome() {
    const today = db.shifts.filter((s) => managed(s) && s.day === TODAY && s.uid)
    let missing = arr(new Date(Date.parse(monthAdd(next, 1) + '-01') - 86400000).getUTCDate()).filter(
      (i) => needed(plans(next).filter((s) => s.day === iso(next, i + 1))),
    )
    return (
      <>
        {sitePicker}
        {title(branch(b).name, role(me.job))}
        <section className="panel clip">
          <button className="hero short full" onClick={() => go('today')}>
            <em>
              <Cal />
              {dateStamp(TODAY)}
            </em>
            <b>
              {t('В смене', 'Ауысымда')} · {today.length}
            </b>
            <span>
              {t('По графику', 'Кесте бойынша')} · {hours(b)}
            </span>
          </button>
          <div className="stats">
            {jobs
              .filter((j) => count(today, j) || needs(j))
              .map((j) => (
                <div key={j}>
                  <b>{count(today, j)}</b>
                  <span>
                    {kk
                      ? role(j)
                      : [
                          'Официанты',
                          'Ст. официанты',
                          'Кассиры',
                          'Пом. кассира',
                          'Ст. бармены',
                          'Пом. бармена',
                          'Повара',
                        ][j]}
                  </span>
                </div>
              ))}
          </div>
        </section>
        {more(t('Заявки на замену', 'Ауыстыру өтінімдері') + ' · ' + queue.length, 'queue')}
        {queue.length ? (
          <section className="panel group">
            {queue.slice(0, 3).map((r) => (
              <button key={r.id} className="row" onClick={() => go('detail~' + r.id)}>
                <div className="overlap">
                  <Avatar p={user(r.by)} s={35} />
                  <Avatar p={user(r.chosen)} s={35} />
                </div>
                <div className="grow">
                  <b>
                    {nm(user(r.by))} → {nm(user(r.chosen))}
                  </b>
                  <div className="minor">
                    {pretty(getShift(r).day)} · {branch(user(r.chosen).base).name}
                  </div>
                </div>
                <Right size={18} />
              </button>
            ))}
          </section>
        ) : (
          empty(t('Всё разобрано', 'Барлығы қаралды'))
        )}
        <button
          className="note"
          onClick={() => {
            DM(next)
            DD(next + (real ? '-01' : '-06'))
            go('plan', true)
          }}
        >
          <CalendarClock />
          <div className="grow">
            <b>
              {t('График', 'Кесте')} · {mon(next)}
            </b>
            <div className="minor">
              {!plans(next).length
                ? t('Создать график', 'Кесте құру')
                : missing.length
                  ? t('Дней с неполной сменой · ', 'Адам жетіспейді · күн ') + missing.length
                  : t('Состав полный', 'Толық құрам')}
            </div>
          </div>
          <Right />
        </button>
        {!manager && (
          <button
            className="btn"
            onClick={() => {
              J(jobs[0])
              D(future(2))
              go('vacancy')
            }}
          >
            <Plus />
            {t('Добавить свободную смену', 'Бос ауысым қосу')}
          </button>
        )}
        {manager && (
          <button className="btn warm" onClick={() => go('leads')}>
            {t('Руководители отделов', 'Бөлім басшылары')}
          </button>
        )}
      </>
    )
  }
  const planKey = sk(b, dept, draftMonth),
    draft = plans(draftMonth),
    stage = isPublished(draftMonth) ? 'published' : db.stages[planKey] || 'draft'
  const planIds = Array.from(new Set(draft.map((s) => s.uid)))
  function plan() {
    const staff = draft.filter((q) => q.day === draftDate)
    const votes = planIds.filter((a) => db.votes[planKey + a] === 'ok').length
    const published = stage === 'published'
    return (
      <>
        {sitePicker}
        <div className="between">
          <h1>{t('График', 'Кесте')}</h1>
          <span className="flag">
            {published
              ? t('Опубликован', 'Жарияланды')
              : stage === 'review'
                ? t('Согласование', 'Келісу')
                : t('Черновик', 'Жоба')}
          </span>
        </div>
        {calendarGrid(
          draftMonth,
          draftDate,
          (n) => {
            DM(n)
            DD(n + '-01')
          },
          DD,
          (d) => {
            let list = draft.filter((s) => s.day === d)
            return list.length ? (needed(list) ? 'ask' : 'work') : ''
          },
        )}
        <div className="between">
          <h2>{pretty(draftDate, true)}</h2>
          <b className="minor">
            {staff.length} {t('чел.', 'адам')}
          </b>
        </div>
        <section className="panel group">
          {jobs.map((j) => (
            <button
              key={j}
              className="row"
              onClick={() => {
                J(j)
                go('assign')
              }}
            >
              <span className="grow">{role(j)}</span>
              <b style={{ color: count(staff, j) < needs(j) ? '#A65326' : '#26785b' }}>
                {count(staff, j)}
                {needs(j) ? ' / ' + needs(j) : ''}
              </b>
              {published || manager ? <Right size={18} /> : <Plus size={18} />}
            </button>
          ))}
        </section>
        <button className="link" onClick={() => go('wishes')}>
          <CalendarHeart size={18} />
          {t('Пожелания сотрудников', 'Топ тілектері')}
          <Right size={16} />
        </button>
        {!manager && stage === 'draft' && (
          <button
            disabled={!draft.length}
            className="btn"
            onClick={() =>
              act({ kind: 'submit', key: planKey }, t('График на согласовании', 'Топқа жіберілді'))
            }
          >
            <Send />
            {t('Отправить на согласование', 'Келісуге жіберу')}
          </button>
        )}
        {stage === 'review' && (
          <>
            <button className="note" onClick={() => go('rosterVotes')}>
              {t('Согласовали', 'Келісті')} · {votes} / {planIds.length}
              <Right />
            </button>
            {!manager && (
              <button
                disabled={votes !== planIds.length}
                className="btn"
                onClick={() =>
                  act({ kind: 'publish', key: planKey }, t('График опубликован', 'Жарияланды'))
                }
              >
                {t('Опубликовать график', 'Кестені жариялау')}
              </button>
            )}
          </>
        )}
      </>
    )
  }
  function assignment() {
    const published = stage === 'published' || manager
    const accessible = published
      ? draft.filter((s) => s.job === selectedJob && s.day === draftDate).map((s) => user(s.uid))
      : team.filter((u) => u.job === selectedJob)
    return (
      <>
        {top(role(selectedJob))}
        <h2>{pretty(draftDate, true)}</h2>
        <input
          type="search"
          placeholder={t('Поиск по имени', 'Аты бойынша іздеу')}
          value={filter}
          onChange={(e) => F(e.target.value)}
        />
        {stage === 'review' && (
          <p>
            {t(
              'После изменения графика потребуется новое согласование.',
              'Өзгерістен кейін кестені қайта келісу керек.',
            )}
          </p>
        )}
        <section className="panel group">
          {accessible
            .filter((u) => matches(u.name))
            .map((u) => {
              let on = draft.some((q) => q.uid === u.id && q.day === draftDate),
                w = db.wishes[u.id + ':' + draftDate]
              return (
                <button
                  className="row"
                  key={u.id}
                  disabled={published}
                  onClick={() => act({ kind: 'assign', day: draftDate, target: u.id, b, on: !on })}
                >
                  <Avatar p={u} s={34} />
                  <div className="grow">
                    {u.name}
                    {w && <div className="minor">{wish(w)}</div>}
                  </div>
                  <i className={'radio ' + (on ? 'yes' : '')}>{on && <Check />}</i>
                </button>
              )
            })}
        </section>
        {!accessible.length && empty(t('Сотрудников нет', 'Қызметкер жоқ'))}
        <button className="btn sticky" onClick={back}>
          {t('Готово', 'Дайын')}
        </button>
      </>
    )
  }
  const wish = (x: string) =>
    x === 'yes'
      ? t('Готов выйти', 'Шыға аламын')
      : x === 'off'
        ? t('Нужен выходной', 'Демалыс керек')
        : t('Желательно выходной', 'Демалғым келеді')
  const matches = (s: string) => s.toLowerCase().includes(filter.toLowerCase().trim())
  function vote() {
    const rows = db.drafts[arg]?.filter((s) => s.uid === id) || []
    return (
      <>
        {top(t('Согласовать график', 'Кестені келісу'))}
        <h2>{mon(arg.split('/')[2])}</h2>
        {rows.map((s) => (
          <div className="row panel pad" key={s.id}>
            {dateTile(s.day)}
            <div>
              {branch(s.b).name}
              <div className="minor">{hours(s.b, s.day)}</div>
            </div>
          </div>
        ))}
        <textarea
          value={memo}
          placeholder={t('Что изменить?', 'Нені өзгерту керек?')}
          onChange={(e) => T(e.target.value)}
        />
        {db.stages[arg] === 'review' && (
          <div className="split">
            {[false, true].map((ok) => (
              <button
                key={String(ok)}
                disabled={!ok && !memo.trim()}
                className={'btn ' + (ok ? '' : 'warm')}
                onClick={async () => {
                  if (
                    (await act(
                      { kind: 'vote', key: arg, ok, body: memo },
                      t('Ответ сохранён', 'Жауап сақталды'),
                    )) !== undefined
                  )
                    back()
                }}
              >
                {ok ? t('Согласовать', 'Келісу') : t('Предложить', 'Ұсыну')}
              </button>
            ))}
          </div>
        )}
      </>
    )
  }
  function vacancy() {
    return (
      <>
        {top(t('Свободная смена', 'Бос ауысым'))}
        <h2>{branch(b).name}</h2>
        <label className="form">
          {t('Должность', 'Лауазым')}
          <select value={selectedJob} onChange={(e) => J(+e.target.value)}>
            {jobs.map((j) => (
              <option key={j} value={j}>
                {role(j)}
              </option>
            ))}
          </select>
        </label>
        <label className="form">
          {t('Дата', 'Күні')}
          <input type="date" min={TODAY} value={date} onChange={(e) => D(e.target.value)} />
        </label>
        <p>{hours(b, date)}</p>
        <label>
          <input type="checkbox" checked={isFast} onChange={() => Fast(!isFast)} />{' '}
          {t('Срочно', 'Шұғыл')}
        </label>
        <textarea
          value={memo}
          onChange={(e) => T(e.target.value)}
          placeholder={t('Комментарий', 'Түсініктеме')}
        />
        <button
          className="btn"
          onClick={async () => {
            const ref = await act(
              { kind: 'vacancy', b, job: selectedJob, day: date, memo, urgent: isFast },
              t('Смена на бирже', 'Жарияланды'),
            )
            if (ref) {
              D('')
              go('detail~' + ref, true)
            }
          }}
        >
          {t('Опубликовать', 'Жариялау')}
        </button>
      </>
    )
  }
  function people(leaders = false) {
    const options = leaders || owner ? permissions(me.job) : jobs
    const roster =
      leaders || owner ? db.users.filter((u) => u.sites.includes(b) && options.includes(u.job)) : team
    const j = options.includes(selectedJob) ? selectedJob : options[0]
    const code = db.invites.find((i) => i.b === b && !i.used && i.job === j && i.code === since)
    return (
      <>
        {leaders ? (
          top(t('Руководители', 'Басшылар'))
        ) : (
          <div className="between">
            <h1>{owner ? t('Управляющие', 'Басқарушылар') : t('Команда', 'Топ')}</h1>
            <span className="flag">{roster.length}</span>
          </div>
        )}
        {sitePicker}
        {!leaders && (
          <button type="button" className="link" onClick={() => go('recoverTeam')}>
            <KeyRound size={17} />
            {t('Восстановление доступа', 'Кіруді қалпына келтіру')}
          </button>
        )}
        {manager && !leaders ? (
          <button className="btn warm" onClick={() => go('leads')}>
            <ShieldUser />
            {t('Руководители отделов', 'Бөлім басшылары')}
          </button>
        ) : (
          !expired && (
            <div className="panel pad stack">
              <div className="row">
                <KeyRound size={20} color="#a65326" />
                <h3>{t('Приглашение', 'Шақыру')}</h3>
              </div>
              <div className="minor">
                {branch(b).name} · {t('для одного сотрудника', 'бір адамға')}
              </div>
              <select
                aria-label="Должность"
                value={j}
                onChange={(e) => {
                  J(+e.target.value)
                  setSince('')
                }}
              >
                {options.map((i) => (
                  <option key={i} value={i}>
                    {role(i)}
                  </option>
                ))}
              </select>
              {code && (
                <div className="between code">
                  <b>{code.code}</b>
                  <button
                    aria-label="Скопировать код"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(code.code)
                        info(t('Код скопирован', 'Көшірілді'))
                      } catch {
                        info(code.code)
                      }
                    }}
                  >
                    <Copy />
                  </button>
                </div>
              )}
              {code && (
                <button
                  className="btn warm"
                  onClick={async () => {
                    const text =
                      'STAFF · ' +
                      company.name +
                      ' · ' +
                      branch(b).name +
                      ' · ' +
                      role(j) +
                      '\n' +
                      location.origin +
                      '/\nКод приглашения на 48 часов — ' +
                      code.code
                    try {
                      if (navigator.share) {
                        await navigator.share({ title: 'STAFF', text })
                      } else {
                        await navigator.clipboard.writeText(text)
                        info(t('Ссылка и код скопированы', 'Сілтеме мен код көшірілді'))
                      }
                    } catch (err) {
                      if (!(err instanceof DOMException && err.name === 'AbortError'))
                        info(t('Скопируйте код вручную', 'Кодты қолмен көшіріңіз'))
                    }
                  }}
                >
                  <Send size={17} />
                  {t('Поделиться приглашением', 'Шақыруды бөлісу')}
                </button>
              )}
              <button
                className="btn"
                onClick={async () => {
                  const code = await act({ kind: 'invite', b, job: j })
                  if (code) setSince(code)
                }}
              >
                <UserRoundPlus />
                {code
                  ? t('Создать ещё один код', 'Тағы код жасау')
                  : t('Создать код приглашения', 'Шақыру кодын жасау')}
              </button>
              {real && (
                <p>
                  {t(
                    'Код действует 48 часов. Передайте его только приглашённому сотруднику.',
                    'Код 48 сағат жарамды.',
                  )}
                </p>
              )}
              <details>
                <summary>{t('Выданные коды', 'Берілген кодтар')}</summary>
                {db.invites
                  .filter((i) => i.b === b && options.includes(i.job))
                  .map((i, index) => (
                    <div className="between" key={index}>
                      <p>
                        {i.used ? '✓' : i.code} · {role(i.job)}
                      </p>
                      {!i.used && (
                        <button
                          className="link danger"
                          onClick={() => {
                            if (confirm(t('Отозвать приглашение?', 'Кодты жою керек пе?')))
                              act(
                                { kind: 'revoke', code: i.code },
                                t('Приглашение отозвано', 'Код жойылды'),
                              )
                          }}
                        >
                          {t('Отозвать', 'Жою')}
                        </button>
                      )}
                    </div>
                  ))}
              </details>
            </div>
          )
        )}
        <input
          type="search"
          placeholder={t('Найти сотрудника', 'Қызметкер іздеу')}
          value={filter}
          onChange={(e) => F(e.target.value)}
        />
        <div className="panel group">
          {roster
            .filter((u) => matches(u.name + ' ' + role(u.job)))
            .map((u) => (
              <button className="row" key={u.id} onClick={() => go('profile~' + u.id)}>
                <Avatar p={u} />
                <div className="grow">
                  <b>{u.name}</b>
                  <div className="minor">{role(u.job)}</div>
                </div>
                <Right size={17} />
              </button>
            ))}
        </div>
      </>
    )
  }
  function ownerHome() {
    const rules = new Intl.PluralRules('ru')
    const plural = (n: number, one: string, few: string, many: string) => {
      const form = rules.select(n)
      return form === 'one' ? one : form === 'few' ? few : many
    }
    return (
      <>
        <h1>{company.name}</h1>
        <p>{role(11)}</p>
        <div className="hero short">
          <em>
            {company.city} · {db.company?.sector ?? t('Пилот', 'Пилот')}
          </em>
          <b>
            {orgs.length} {t(plural(orgs.length, 'филиал', 'филиала', 'филиалов'), 'филиал')}
          </b>
          <span>
            {db.users.length - 1}{' '}
            {t(plural(db.users.length - 1, 'сотрудник', 'сотрудника', 'сотрудников'), 'қызметкер')}
          </span>
        </div>
        <button className="btn" onClick={() => go('team', true)}>
          <UserRoundPlus />
          {expired
            ? t('Управляющие', 'Басқарушылар')
            : t('Пригласить управляющего', 'Басқарушыны шақыру')}
        </button>
        <p>
          {t(
            'Управляющий пригласит руководителей отделов. Они выдадут личные коды сотрудникам.',
            'Басқарушы бөлім басшыларын шақырады. Олар қызметкерлерге код береді.',
          )}
        </p>
        <div className="panel group">
          {rowLink(t('Мои компании', 'Менің компанияларым'), 'companies', Store)}
          {platform &&
            rowLink(
              t('Передать права на Coffee Boom', 'Coffee Boom құқығын беру'),
              'handoff',
              ShieldUser,
            )}
          {platform && rowLink(t('Доступ компаний', 'Компанияларға кіру'), 'licenses', Cal)}
          {db.company && !expired && rowLink(t('Добавить филиал', 'Филиал қосу'), 'addBranch', Store)}
          {[
            t('Управляющие', 'Басқарушылар'),
            t('Филиалы', 'Филиалдар'),
            t('История решений', 'Шешімдер тарихы'),
          ].map((s, i) => (
            <button className="row between" onClick={() => go(['team', 'branches', 'logs'][i])} key={s}>
              {s}
              <Right />
            </button>
          ))}
        </div>
      </>
    )
  }
  const rowLink = (s: string, to: string, I: typeof Cal) => (
    <button className="row" key={to} onClick={() => go(to)}>
      <I size={19} />
      <span className="grow">{s}</span>
      <Right size={17} />
    </button>
  )
  const search = (name: string) => (
    <label className="search row">
      <Search size={19} />
      <input type="search" value={filter} placeholder={name} onChange={(e) => F(e.target.value)} />
    </label>
  )
  function profile(u: Account) {
    if (!u)
      return (
        <>
          {top(t('Профиль', 'Профиль'))}
          {empty(t('Аккаунт недоступен', 'Аккаунт қолжетімсіз'))}
        </>
      )
    const self = u.id === id
    return (
      <>
        {self && history.length === 1 ? (
          <div className="between">
            <h1>{t('Профиль', 'Профиль')}</h1>
            {language}
          </div>
        ) : (
          top(t('Профиль', 'Профиль'), self ? language : undefined)
        )}
        <div className="panel pad stack">
          <div className="row">
            <Avatar p={u} s={68} />
            <div className="grow">
              <h2>{u.name}</h2>
              <div className="minor">{role(u.job)}</div>
            </div>
          </div>
          {u.job < 11 && (
            <button className="meta" onClick={() => go('branch~' + u.base)}>
              <Pin size={16} />
              {u.sites.map((n) => branch(n).name).join(' · ')}
            </button>
          )}
          {u.job < 7 && (
            <div className="stats line">
              <div>
                <b>★ {score(u)}</b>
                <span>{t('Рейтинг', 'Рейтинг')}</span>
              </div>
              <div>
                <b>{u.done}</b>
                <span>{t('Смен', 'Ауысым')}</span>
              </div>
              <div>
                <b>{u.subs}</b>
                <span>{t('Замен', 'Ауыстыру')}</span>
              </div>
            </div>
          )}
          {self && mode === 'edit' ? (
            <form
              className="stack"
              onSubmit={async (e) => {
                e.preventDefault()
                const values = new FormData(e.currentTarget)
                if (
                  (await act(
                    {
                      kind: 'profile',
                      name: String(values.get('name') || ''),
                      bio: String(values.get('bio') || ''),
                      langs: String(values.get('langs') || ''),
                      skills: String(values.get('skills') || ''),
                    },
                    t('Сохранено', 'Сақталды'),
                  )) !== undefined
                )
                  S('all')
              }}
            >
              <label className="form">
                {t('Имя и фамилия', 'Аты-жөніңіз')}
                <input
                  defaultValue={u.name}
                  required
                  name="name"
                  autoComplete="name"
                  placeholder={t('Алия Садыкова', 'Әлия Садықова')}
                  minLength={2}
                  maxLength={40}
                />
              </label>
              {(['bio', 'langs', 'skills'] as const).map((k, i) => (
                <label key={k} className="form">
                  {[t('О себе', 'Өзім туралы'), t('Языки', 'Тілдер'), t('Навыки', 'Дағдылар')][i]}
                  <input defaultValue={u[k]} name={k} maxLength={120} />
                </label>
              ))}
              <div className="split">
                <button className="btn warm" type="button" onClick={() => S('all')}>
                  {t('Отмена', 'Бас тарту')}
                </button>
                <button className="btn">{t('Сохранить', 'Сақтау')}</button>
              </div>
            </form>
          ) : (
            <>
              {u.bio && <p>{u.bio}</p>}
              {u.langs && (
                <div className="meta">
                  <Languages size={16} />
                  {u.langs}
                </div>
              )}
              {u.skills && <p>{u.skills}</p>}
              {u.phone && (
                <div className="meta">
                  <Phone size={16} />
                  {u.phone}
                </div>
              )}
              {self ? (
                <button className="btn warm" onClick={() => S('edit')}>
                  {t('Изменить профиль', 'Өзгерту')}
                </button>
              ) : (
                !owner &&
                u.job < 11 && (
                  <button className="btn" onClick={() => go('chat~' + u.id)}>
                    <Chat />
                    {t('Написать', 'Хат жазу')}
                  </button>
                )
              )}
            </>
          )}
        </div>
        {owner &&
          u.job === 10 &&
          (mode === 'sites' ? (
            <section className="stack">
              <h3>
                {t('Назначенные филиалы', 'Бекітілген филиалдар')} · {places.length}
              </h3>
              <div className="panel group limit">
                {orgs.map((a) => (
                  <label className="row" key={a.id}>
                    <input
                      type="checkbox"
                      checked={places.includes(a.id)}
                      onChange={(e) =>
                        P(e.target.checked ? [...places, a.id] : places.filter((b) => b !== a.id))
                      }
                    />
                    {a.name}
                  </label>
                ))}
              </div>
              <div className="split">
                <button className="btn warm" onClick={() => S('all')}>
                  {t('Отмена', 'Бас тарту')}
                </button>
                <button
                  className="btn"
                  disabled={!places.length}
                  onClick={async () => {
                    if (
                      (await act(
                        { kind: 'sites', manager: u.id, sites: places },
                        t('Сохранено', 'Сақталды'),
                      )) !== undefined
                    )
                      S('all')
                  }}
                >
                  {t('Сохранить', 'Сақтау')}
                </button>
              </div>
            </section>
          ) : (
            <button
              className="btn warm"
              onClick={() => {
                S('sites')
                P([...u.sites])
              }}
            >
              {t('Назначить филиалы', 'Филиалдарды бекіту')}
            </button>
          ))}
        {self && (
          <div className="panel group">
            {!boss && rowLink(t('Мои заявки и отклики', 'Өтінімдерім'), 'mine', Swap)}
            {rowLink(t('Мои компании', 'Менің компанияларым'), 'companies', Store)}
            {rowLink(t('Уведомления', 'Хабарламалар'), 'alerts', Bell)}
            {rowLink(t('Филиалы и избранное', 'Филиалдар мен таңдаулылар'), 'branches', Store)}
            {boss && rowLink(t('История решений', 'Шешімдер тарихы'), 'logs', History)}
            {platform && rowLink(t('Личный вход STAFF', 'STAFF жеке кіру'), 'secret', KeyRound)}
            {platform && rowLink(t('Доступ компаний', 'Компанияларға кіру'), 'licenses', Cal)}
            {rowLink(t('Быстрый вход', 'Жылдам кіру'), 'security', KeyRound)}
            {rowLink(t('Резервный код', 'Қосалқы код'), 'backup', ShieldUser)}
            {rowLink(t('Изменить пароль', 'Құпиясөзді өзгерту'), 'password', KeyRound)}
            {boss &&
              rowLink(
                t('Восстановление доступа сотрудников', 'Қызметкерлердің кіруін қалпына келтіру'),
                'recoverTeam',
                ShieldUser,
              )}
            <button className="row" onClick={() => void leave(exit, true).catch(handle)}>
              <ShieldUser size={18} />
              {t('Заблокировать', 'Құлыптау')}
            </button>
            <div className="row">{exitButton}</div>
          </div>
        )}
        {self && <InstallHelp kk={kk} />}
        {self && (
          <button className="link danger deleteLink" onClick={() => go('delete-account')}>
            {t('Удалить аккаунт', 'Аккаунтты жою')}
          </button>
        )}
        {u.job < 7 && reviews(u.id)}
      </>
    )
  }
  const groupID = 'b' + me.base
  const messages = (key: string) =>
    db.messages.filter((m) =>
      key === groupID
        ? m.to === groupID
        : (m.from === id && m.to === key) || (m.to === id && m.from === key),
    )
  const groupLabel = t('Команда', 'Топ') + ' · ' + branch(me.base).name
  function chats() {
    let people = db.users
      .filter(
        (p) =>
          p.id !== id &&
          p.active &&
          p.job < 11 &&
          matches(p.name + ' ' + branch(p.base).name + ' ' + role(p.job)),
      )
      .sort((a, b) => Number(b.base === me.base) - Number(a.base === me.base))
    const recent = Array.from(
      new Set(
        [...db.messages]
          .reverse()
          .flatMap((m) => (m.to === id ? [m.from] : m.from === id && !!user(m.to) ? [m.to] : [])),
      ),
    )
    const entry = (key: string, ref = false) => {
      const group = key === groupID,
        u = user(key),
        last = messages(key).at(-1)
      return (
        <button key={key} className="row" onClick={() => go('chat~' + key)}>
          {group ? (
            <span className="pastel beige">
              <Users size={20} />
            </span>
          ) : (
            <Avatar p={u} />
          )}
          <div className="grow">
            <b>{group ? groupLabel : u.name}</b>
            <div className="minor truncate">
              {!ref && last
                ? last.body
                : group
                  ? t('Общий чат', 'Жалпы чат')
                  : role(u.job) + ' · ' + branch(u.base).name}
            </div>
          </div>
          <Right size={17} />
        </button>
      )
    }
    return (
      <>
        <h1>{t('Чаты', 'Чаттар')}</h1>
        {search(t('Имя, филиал или должность', 'Аты, филиал не лауазым'))}
        {!filter && (
          <div className="panel group">
            {entry(groupID)}
            {recent.map((v) => entry(v))}
          </div>
        )}
        <h2>{t('Сотрудники', 'Қызметкерлер')}</h2>
        {people.length ? (
          <div className="panel group">{people.map((p) => entry(p.id, true))}</div>
        ) : (
          empty(t('Никого не нашли', 'Табылмады'))
        )}
      </>
    )
  }
  function chat() {
    const isGroup = arg === groupID,
      u = user(arg),
      req = db.requests.find((q) => q.id === arg2)
    if (!u && !isGroup) return <>{top(t('Чат', 'Чат'))}</>
    return (
      <>
        {top(
          isGroup ? groupLabel : u.name,
          !isGroup ? (
            <button onClick={() => go('profile~' + u.id)}>
              <Avatar p={u} s={34} />
            </button>
          ) : undefined,
        )}
        {req && canSee(req) && offerRow(req)}
        <div className="conversation">
          {messages(arg).map((m, i) => {
            const owner = user(m.from),
              ref = db.requests.find((r) => r.id === m.ref)
            return (
              <div key={i} className={'bubble ' + (m.from === id ? 'self' : '')}>
                {isGroup && m.from !== id && <b>{owner.name}</b>}
                {m.body}
                {ref && canSee(ref) && (
                  <button className="row" onClick={() => go('detail~' + ref.id)}>
                    <Cal size={16} />
                    {pretty(getShift(ref).day)} · {branch(getShift(ref).b).name}
                    <Right size={16} />
                  </button>
                )}
              </div>
            )
          })}
        </div>
        {!expired && u?.job !== 11 && (
          <form
            className="compose row"
            onSubmit={async (e) => {
              e.preventDefault()
              if (!memo.trim()) return
              if ((await act({ kind: 'chat', to: arg, body: memo, ref: req?.id })) !== undefined) {
                T('')
                requestAnimationFrame(() => body.current?.scrollTo(0, body.current.scrollHeight))
              }
            }}
          >
            <input
              value={memo}
              placeholder={t('Сообщение', 'Хабарлама')}
              maxLength={650}
              onChange={(e) => T(e.target.value)}
            />
            <button className="circle" aria-label="Отправить" disabled={!memo.trim()}>
              <Send size={19} />
            </button>
          </form>
        )}
      </>
    )
  }
  function alerts() {
    return (
      <>
        {top(
          t('Уведомления', 'Хабарламалар'),
          <button
            aria-label="Отметить все прочитанными"
            onClick={() => act({ kind: 'read' }, t('Всё прочитано', 'Оқылды'))}
          >
            <CheckCheck />
          </button>,
        )}
        {sessions.length ? (
          <div className="panel group">
            {sessions.map((note, i) => (
              <button
                key={i}
                className="row"
                onClick={() => {
                  void act({ kind: 'read', index: i })
                  if (note.ref) go(note.ref.startsWith('chat~') ? note.ref : 'detail~' + note.ref)
                }}
              >
                <span className={'pastel ' + (note.seen ? 'read' : 'beige')}>
                  <Bell size={18} />
                </span>
                <span className="grow">{note.text}</span>
                {note.ref && <Right size={16} />}
              </button>
            ))}
          </div>
        ) : (
          empty(t('Уведомлений пока нет', 'Хабарлама жоқ'))
        )}
      </>
    )
  }
  function screen() {
    switch (view) {
      case 'companies':
        return (
          <>
            {top(t('Мои компании', 'Менің компанияларым'))}
            <Companies
              t={t}
              role={role}
              current={company.id}
              active={me.name}
              choose={chooseCompany}
              back={back}
              showTransfer={platform && owner ? () => go('handoff') : undefined}
              showLicenses={platform ? () => go('licenses') : undefined}
            />
          </>
        )
      case 'secret':
        return platform ? (
          <>
            {top(t('Личный вход STAFF', 'STAFF жеке кіру'))}
            <Secret account={id} t={t} back={back} />
          </>
        ) : null
      case 'handoff':
        return platform && owner ? (
          <>
            {top(t('Передача прав', 'Құқық беру'))}
            <Handoff
              account={id}
              t={t}
              finish={(s) => {
                setDB(s.db)
                chooseCompany(s)
                Site(3)
                go('home', true)
                info(
                  t(
                    'Права переданы. Ты в команде MEGA Alma-Ata.',
                    'Құқық берілді. Сен MEGA Alma-Ata тобындасың.',
                  ),
                )
              }}
            />
          </>
        ) : null
      case 'licenses':
        return platform ? (
          <>
            {top(t('Доступ компаний', 'Компанияларға кіру'))}
            <Licenses account={id} t={t} />
          </>
        ) : null
      case 'backup':
        return (
          <>
            {top(t('Резервный код', 'Қосалқы код'))}
            <ReplaceBackup account={id} t={t} back={back} />
          </>
        )
      case 'addBranch':
        return db.company && owner ? (
          <>
            {top(t('Новый филиал', 'Жаңа филиал'))}
            <form
              className="stack"
              onSubmit={async (e) => {
                e.preventDefault()
                const result = await act(
                  { kind: 'addBranch', place: details(new FormData(e.currentTarget)) },
                  t('Филиал добавлен', 'Филиал қосылды'),
                )
                if (result) {
                  Site(+result)
                  go('branch~' + result)
                }
              }}
            >
              <BusinessFields t={t} branchOnly />
              <button className="btn" disabled={saving || expired}>
                {t('Добавить филиал', 'Филиал қосу')}
              </button>
            </form>
          </>
        ) : null
      case 'delete-account':
        return (
          <>
            {top(t('Удаление аккаунта', 'Аккаунтты жою'))}
            <DeleteAccount name={me.name} account={id} owner={platform} back={back} t={t} />
          </>
        )
      case 'password':
        return (
          <>
            {top(t('Изменить пароль', 'Құпиясөзді өзгерту'))}
            <section className="panel pad stack">
              <a className="link" target="_top" href={recoveryLink}>
                {platform
                  ? t('Восстановить по резервному коду', 'Қосалқы кодпен қалпына келтіру')
                  : t('Забыли пароль?', 'Құпиясөзді ұмыттың ба?')}
              </a>
              <PasswordEditor t={t} account={id} onDone={passwordChanged} />
            </section>
          </>
        )
      case 'security':
        return (
          <>
            {top(t('Быстрый вход', 'Жылдам кіру'))}
            <Quick recoveryLink={recoveryLink} t={t} exit={exit} account={id} device={device} />
          </>
        )
      case 'profile':
        return profile(arg ? user(arg) : me)
      case 'alerts':
        return alerts()
      case 'chats':
        return chats()
      case 'chat':
        return chat()
      case 'branch':
        return branchPage(branch(+arg))
      case 'reviews':
        return (
          <>
            {top(branch(+arg.slice(1)).name)}
            {reviews(arg)}
          </>
        )
      case 'reference': {
        const location = references.find((n) => n.id === +arg)
        return location ? (
          <>
            {top(t('Справочная точка', 'Анықтама'))}
            <ReferencePage site={location} today={TODAY} kk={kk} t={t} />
          </>
        ) : null
      }
      case 'branches':
        return (
          <>
            {top(t('Филиалы', 'Филиалдар'))}
            {search(t('Название или адрес', 'Аты не мекенжайы'))}
            {tab !== 2 && (
              <p className="directoryIntro">
                {t(
                  'Сегодня по времени Алматы. Смена начинается за 30 минут до открытия.',
                  'Алматы уақыты. Ауысым ашылуға 30 минут қалғанда басталады.',
                )}
              </p>
            )}
            {navs([
              t('Все', 'Барлығы'),
              t('Избранные', 'Таңдаулылар'),
              ...(!db.company ? [t('Справка', 'Анықтама')] : []),
            ])}
            {db.company && owner && !expired && (
              <button className="btn warm" onClick={() => go('addBranch')}>
                {t('Добавить филиал', 'Филиал қосу')}
              </button>
            )}
            <Directory
              showReferences={!db.company}
              orgs={orgs}
              tab={tab}
              fav={me.fav}
              open={(id) => go((references.some((s) => s.id === id) ? 'reference~' : 'branch~') + id)}
              favorite={favorite}
              matches={matches}
              t={t}
              kk={kk}
              today={TODAY}
            />
          </>
        )
      case 'detail':
        return detail(db.requests.find((r) => r.id === arg))
      case 'calendar':
        return schedule()
      case 'market':
        return board()
      case 'pick':
        return (
          <>
            {top(t('Выберите смену', 'Ауысымды таңдаңыз'))}
            {shifts
              .filter((s) => s.day >= TODAY)
              .map((s) => {
                const r = pending(s)
                return (
                  <button
                    key={s.id}
                    className="row panel pad"
                    onClick={() => go(r ? 'detail~' + r.id : 'create~' + s.id)}
                  >
                    {dateTile(s.day)}
                    <div className="grow">
                      <b>{branch(s.b).name}</b>
                      <div className="minor">{r ? status(r) : hours(s.b, s.day)}</div>
                    </div>
                    <Right size={18} />
                  </button>
                )
              })}
            {!first && empty(t('У вас нет будущих смен', 'Алдағы ауысымдар жоқ'))}
          </>
        )
      case 'create':
        return makeRequest()
      case 'mine':
        return (
          <>
            {top(t('Мои заявки и отклики', 'Өтінімдерім'))}
            {requestList(db.requests.filter((r) => r.by === id || r.applicants.includes(id)))}
          </>
        )
      case 'vote':
        return vote()
    }
    if (boss)
      switch (view) {
        case 'logs':
          return (
            <>
              {top(t('История решений', 'Шешімдер тарихы'))}
              {db.logs
                .filter((s) => owner || me.sites.some((k) => logForBranch(db, k, s)))
                .map((s, i) => (
                  <div className="panel pad" key={i}>
                    {s}
                  </div>
                ))}
              {!db.logs.some((s) => owner || me.sites.some((k) => logForBranch(db, k, s))) &&
                empty(t('Решений пока нет', 'Шешім жоқ'))}
            </>
          )
        case 'recoverTeam':
          return (
            <>
              {top(t('Восстановление доступа', 'Кіруді қалпына келтіру'))}
              <RecoveryInbox account={id} t={t} role={role} site={(n) => branch(n).name} />
            </>
          )
        case 'team':
          return people()
        case 'leads':
          return people(true)
        case 'vacancy':
          return vacancy()
        case 'today':
          return (
            <>
              {top(dateStamp(TODAY))}
              <h2>
                {branch(b).name} · {hours(b)}
              </h2>
              <div className="panel group">
                {db.shifts
                  .filter((s) => managed(s) && s.day === TODAY && s.uid)
                  .map((s) => {
                    let u = user(s.uid)
                    return (
                      <button className="row" key={s.id} onClick={() => go('profile~' + u.id)}>
                        <Avatar p={u} />
                        <div className="grow">
                          <b>{u.name}</b>
                          <div className="minor">{role(u.job)}</div>
                        </div>
                        <Right size={17} />
                      </button>
                    )
                  })}
              </div>
            </>
          )
        case 'queue':
          return (
            <>
              <div className="between">
                <h1>{t('Замены', 'Ауыстыру')}</h1>
                {!manager && (
                  <button
                    className="chip"
                    onClick={() => {
                      J(jobs[0])
                      D(future(2))
                      go('vacancy')
                    }}
                  >
                    <Plus size={16} />
                    {t('Смена', 'Ауысым')}
                  </button>
                )}
              </div>
              {sitePicker}
              {navs([t('На проверке', 'Тексеру'), t('Поиск', 'Іздеу'), t('История', 'Тарих')])}
              {requestList(
                db.requests.filter(
                  (r) =>
                    managed(getShift(r)) &&
                    (tab === 2 ? !live(r) : tab === 1 ? r.state === 'open' : r.state === 'pending'),
                ),
              )}
              {rowLink(t('История решений', 'Шешімдер тарихы'), 'logs', History)}
            </>
          )
        case 'plan':
          return plan()
        case 'assign':
          return assignment()
        case 'wishes':
          return (
            <>
              {top(t('Пожелания', 'Тілектер'))}
              <h2>{mon(draftMonth)}</h2>
              {team.flatMap((u) =>
                Object.entries(db.wishes)
                  .filter(([k, w]) => w && k.startsWith(u.id + ':' + draftMonth))
                  .map(([k, w]) => (
                    <div key={k} className="panel pad row">
                      {dateTile(k.split(':')[1])}
                      <div className="grow">
                        <b>{u.name}</b>
                        <div className="minor">{wish(w)}</div>
                      </div>
                      {chatWith(u.id)}
                    </div>
                  )),
              )}
              {!team.some((u) =>
                Object.keys(db.wishes).some(
                  (k) => db.wishes[k] && k.startsWith(u.id + ':' + draftMonth),
                ),
              ) && empty(t('Нет пожеланий', 'Тілек жоқ'))}
            </>
          )
        case 'rosterVotes':
          return (
            <>
              {top(t('Ответы команды', 'Топ жауаптары'))}
              <div className="panel group">
                {planIds.map((a) => {
                  const u = user(a),
                    reply = db.votes[planKey + a]
                  return (
                    <div className="row" key={a}>
                      <Avatar p={u} s={36} />
                      <div className="grow">
                        <b>{u.name}</b>
                        <div className="minor">
                          {reply === 'ok'
                            ? t('Согласовано', 'Келісті')
                            : reply || t('Ожидаем', 'Күтуде')}
                        </div>
                      </div>
                      {chatWith(a)}
                    </div>
                  )
                })}
              </div>
            </>
          )
      }
    return home()
  }
  return (
    <main>
      <aside>
        <div className="banner">
          <div className="row">
            <img className="brandMark" alt="" src={mark} />
            <strong className="staffWord">STAFF</strong>
          </div>
          <p>
            {company.city} · {company.name}
          </p>
          <img alt="" className="cup" src={img('cup')} />
        </div>
        <div className="between">
          <h3>{t('Моя команда', 'Менің тобым')}</h3>
          {language}
        </div>
        <div className="panel group">
          <button onClick={() => go('profile')} className="row">
            <Avatar p={me} />
            <div className="grow">
              <b>{me.name}</b>
              <div className="minor">{role(me.job)}</div>
            </div>
            <Right size={18} />
          </button>
          {rowLink(t('Мои компании', 'Менің компанияларым'), 'companies', Store)}
          {rowLink(t('Уведомления', 'Хабарламалар'), 'alerts', Bell)}
          {rowLink(t('Филиалы', 'Филиалдар'), 'branches', Store)}
        </div>
        <p className="tip">
          <b>{pretty(TODAY, true)}</b>
          {me.job === 11
            ? t(
                'Пригласите управляющего через «Доступ». Он сможет пригласить руководителей отделов.',
                'Басқарушыны шақырыңыз.',
              )
            : me.sites.map((i) => branch(i).name).join(' · ')}
        </p>
        <p className="local">{unavailable ? 'Нет связи с сервером' : 'Данные синхронизированы'}</p>
        {exitButton}
      </aside>
      <div className={'device ' + (view === 'chat' ? 'thread' : '')}>
        {mobileBar}
        {saving && <div className="saveLine" role="status" aria-label="Сохраняем" />}
        {unavailable && (
          <button className="temp" onClick={() => pulse((x) => x + 1)}>
            Нет связи с сервером · Повторить
          </button>
        )}
        <div ref={body} className={'scroll view-' + view} key={page + id}>
          {db.company && (expired || (owner && view === 'home')) && (
            <section className={'companyTerm' + (expired ? ' ended' : '')}>
              <strong>
                {expired
                  ? t('Только просмотр', 'Тек көру')
                  : db.company.until === db.company.started + 14 * dayMs
                    ? t(
                        'Пробный период · ' +
                          (left === 1 ? 'остался ' : 'осталось ') +
                          left +
                          ' ' +
                          daysLabel,
                        'Сынақ мерзімі · ' + left + ' күн қалды',
                      )
                    : t('Доступ продлён', 'Мерзім ұзартылды')}
              </strong>
              <small>
                {expired
                  ? t(
                      'Для изменений нужно продлить доступ компании.',
                      'Өзгеріс енгізу үшін компанияның кіру мерзімін ұзарту қажет.',
                    )
                  : t('Доступ до ', 'Дейін ') + formatDate(db.company.until)}
              </small>
              {owner && (
                <small>
                  {t('Номер компании для продления', 'Ұзартуға арналған компания нөмірі')} · {company.id}
                </small>
              )}
            </section>
          )}
          {view === 'home' && boss && (
            <RecoveryInbox
              account={id}
              t={t}
              role={role}
              site={(n) => branch(n).name}
              open={() => go('recoverTeam')}
            />
          )}
          {view === 'home' && online.pin && online.pinLength === 6 && (
            <button className="warm setupQuick row" onClick={() => go('security')}>
              <KeyRound size={21} />
              <span className="grow">
                <strong>{t('Перейти на PIN из 4 цифр', '4 санды PIN-ге ауысу')}</strong>
                <small>
                  {t('Пока работает прежний PIN из 6 цифр', 'Әзірге 6 санды ескі PIN жарамды')}
                </small>
              </span>
            </button>
          )}
          {view === 'home' && !expired && !online.pin && !online.face && (
            <button className="warm setupQuick row" onClick={() => go('security')}>
              <KeyRound size={21} />
              <span className="grow">
                <strong>{t('Настроить быстрый вход', 'Жылдам кіруді баптау')}</strong>
                <small>
                  {t(
                    'PIN из 4 цифр или биометрия через 10 минут',
                    '10 минуттан кейін PIN немесе биометрия',
                  )}
                </small>
              </span>
              <Right size={18} />
            </button>
          )}
          {preview && (
            <a
              href="https://staff-boom-almaty.deluxecarousel256.chatgpt.site/"
              className="note"
              style={{ display: 'block' }}
            >
              {t(
                'Копия для проверки. Смены и чаты доступны для просмотра. Открыть рабочий STAFF ↗',
                'Тексеру көшірмесі. Ауысым мен чаттарды тек көруге болады. Негізгі STAFF ашу ↗',
              )}
            </a>
          )}
          {screen()}
        </div>
        {view !== 'chat' && nav}
        {toast && (
          <div role="status" className="toast">
            {toast}
          </div>
        )}
      </div>
    </main>
  )
}
function BranchMap({
  kk,
  branches,
  mine,
  requests,
  getShift,
  go,
  t,
  pretty,
}: {
  kk: boolean
  branches: DB['branches']
  mine: number
  requests: Req[]
  getShift: (q: Req) => Shift
  go: (n: string) => void
  t: (a: string, b: string) => string
  pretty: (day: string) => string
}) {
  const [selected, set] = useState(requests.length ? getShift(requests[0]).b : mine)
  const [scale, zoom] = useState(0.45),
    pane = useRef<HTMLDivElement>(null)
  const z = branches.find((a) => a.id === selected)!
  const xy = (a: typeof z) => ({
    left: (a.lon - 76.81) * 13500 * scale,
    top: (43.335 - a.lat) * 18550 * scale,
  })
  const list = requests.filter((r) => getShift(r).b === selected)
  useEffect(() => {
    let x = pane.current
    if (x) {
      const near = pins.filter(
        (p) =>
          Math.abs(xy(z).left - xy(p).left) < x.clientWidth - 128 &&
          Math.abs(xy(z).top - xy(p).top) < x.clientHeight - 110,
      )
      const xList = near.map((pt) => xy(pt).left)
      const center = (Math.max(...xList) + Math.min(...xList)) / 2
      x.scrollTo(center - x.clientWidth / 2, xy(z).top - x.clientHeight / 2)
    }
  }, [scale, selected])
  const pins = branches.filter((a) => requests.some((q) => getShift(q).b === a.id) || a.id === mine)
  const both4You = pins.some((p) => p.id === 4) && pins.some((p) => p.id === 26)
  return (
    <>
      <div className="map">
        <div
          className="pan"
          ref={pane}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && !(e.target as Element).closest('button'))
              e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (e.pointerType === 'mouse' && e.currentTarget.hasPointerCapture(e.pointerId))
              e.currentTarget.scrollBy(-e.movementX, -e.movementY)
          }}
        >
          <div
            style={{
              position: 'relative',
              width: 2700 * scale,
              height: 2840 * scale,
              background: 'url(' + img('city') + ') center/cover',
            }}
          >
            {pins.map((a) => (
              <button
                key={a.id}
                className={
                  'marker ' +
                  (selected === a.id ? 'focused' : '') +
                  (both4You && a.id === 26 ? ' below' : '')
                }
                style={xy(a)}
                onClick={() => set(a.id)}
              >
                {a.id === mine ? <House size={14} /> : <Coffee size={14} />} {a.name}
              </button>
            ))}
          </div>
        </div>
        <div className="zoom">
          {[Plus, Minus, House].map((I, i) => (
            <button
              aria-label={['Увеличить', 'Уменьшить', 'Мой филиал'][i]}
              key={i}
              onClick={() =>
                i === 2 ? set(mine) : zoom(Math.min(1.2, Math.max(0.25, scale + (i ? -0.16 : 0.16))))
              }
            >
              <I size={18} />
            </button>
          ))}
        </div>
        <div className="credits">
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            © OpenStreetMap contributors
          </a>{' '}
          ·{' '}
          <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">
            OpenFreeMap
          </a>{' '}
          ·{' '}
          <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">
            © OpenMapTiles
          </a>
        </div>
      </div>
      <div className="minor">
        {t('Метки примерные. Адреса и маршрут — в 2ГИС.', 'Белгілер жуық. Мекенжай мен бағыт 2ГИС-те.')}
      </div>
      <button className="between wide" onClick={() => go('branch~' + selected)}>
        <h2>{z.name}</h2>
        <Right size={18} />
      </button>
      {!list.length && <p>{t('Здесь нет подходящих смен', 'Сәйкес ауысым жоқ')}</p>}
      {list.map((q) => (
        <button className="btn" key={q.id} onClick={() => go('detail~' + q.id)}>
          {pretty(getShift(q).day)} · {shiftTime(z, getShift(q).day, kk)}
          <Right />
        </button>
      ))}
      {pins
        .filter((p) => p.id !== selected)
        .map((p) => (
          <button key={p.id} className="link" onClick={() => set(p.id)}>
            <Pin size={16} />
            {p.name}
          </button>
        ))}
    </>
  )
}
