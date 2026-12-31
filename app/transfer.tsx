'use client'
import { useEffect, useState, useRef, type FormEvent } from 'react'
import { ArrowRight, ShieldCheck, Copy, RefreshCw, KeyRound, Clock3 } from 'lucide-react'
import { api, reason, type Session } from './online'
import { Backup, formatDate } from './backup'

type T = (ru: string, kz: string) => string
type Pending = { requestId: string; expires: number; tail: string; recipient?: string }
type Response = { pending: Pending | null; invitation?: string }
export type Receipt = { receipt: string; backup: string; expires: number }
export const isHandoff = (raw: unknown) => typeof raw === 'string' && /^BOOM/i.test(raw.trim())
export function AcceptNotice({ t, existing = false }: { t: T; existing?: boolean }) {
  return (
    <section className="companyTerm">
      <strong>{t('Управление Coffee Boom', 'Coffee Boom басқару')}</strong>
      <small>
        {t(
          'После подтверждения ты станешь владельцем всех филиалов Coffee Boom. Передай отправителю только ответный код.',
          'Растағаннан кейін Coffee Boom филиалдарының иесі боласың. Жіберушіге тек жауап кодын айт.',
        )}
      </small>
      {existing && (
        <small>
          {t(
            'После передачи твои сеансы завершатся, резервный код обновится. PIN и биометрию понадобится настроить заново.',
            'Өткізгеннен кейін сеанстарың аяқталып, қосалқы код жаңарады. PIN мен биометрияны қайта баптау қажет.',
          )}
        </small>
      )}
    </section>
  )
}
export function Accepted({ value, t, done }: { value: Receipt; t: T; done: () => void }) {
  const [saved, mark] = useState(false)
  if (!saved)
    return (
      <>
        <p>
          {t(
            'Запрос принят. Сохрани личный резервный код. Он начнёт действовать после передачи. На следующем экране появится ответный код для отправителя.',
            'Өтінім қабылданды. Жеке қосалқы кодты сақта. Ол басқару берілгеннен кейін іске қосылады. Келесі бетте жіберушіге арналған жауап коды көрсетіледі.',
          )}
        </p>
        <Backup code={value.backup} t={t} done={() => mark(true)} pending />
      </>
    )
  return (
    <section className="panel pad stack">
      <h2>{t('Ответный код', 'Жауап коды')}</h2>
      <p>
        {t(
          'Сообщи этот код лично тому, кто передаёт тебе Coffee Boom.',
          'Осы кодты Coffee Boom басқаруын беріп жатқан адамға жеке айт.',
        )}
      </p>
      <code className="staffSecret answer">{value.receipt}</code>
      <span className="minor">
        {t('Действует до ', 'Дейін ')}
        {formatDate(value.expires)}
      </span>
      <p>
        {t(
          'После подтверждения войди со своим номером и паролем. До этого права на компанию не изменятся.',
          'Растағаннан кейін нөмір мен құпиясөзіңді енгіз. Оған дейін компанияға құқық өзгермейді.',
        )}
      </p>
      <button className="btn" onClick={done}>
        {t('Я передал ответный код', 'Жауап кодын бердім')}
      </button>
    </section>
  )
}
export function Handoff({
  account,
  t,
  finish,
}: {
  account: string
  t: T
  finish: (s: Session) => void
}) {
  const [state, set] = useState<Response>(),
    [busy, wait] = useState(false),
    [err, fail] = useState(''),
    [copied, note] = useState(false)
  const generation = useRef(0)
  const pending = state?.pending
  async function load() {
    const ticket = ++generation.current
    try {
      const s = await api<Response>('coffeeStatus', { account })
      if (ticket === generation.current)
        set((old) =>
          old?.pending && old.pending.requestId === s.pending?.requestId && !s.pending.recipient
            ? { ...s, invitation: old.invitation }
            : s,
        )
    } catch (e) {
      if (ticket === generation.current) fail(reason(e))
    }
  }
  useEffect(() => {
    void load()
    return () => {
      generation.current++
    }
  }, [account])
  useEffect(() => {
    if (!pending || pending.recipient || busy) return
    const interval = window.setInterval(() => {
      if (!document.hidden) void load()
    }, 8000)
    return () => window.clearInterval(interval)
  }, [pending?.requestId, !!pending?.recipient, busy])
  async function save(
    op: 'coffeeStart' | 'coffeeCancel' | 'coffeeConfirm',
    e?: FormEvent<HTMLFormElement>,
  ) {
    e?.preventDefault()
    if (busy) return
    const f = e && new FormData(e.currentTarget)
    wait(true)
    fail('')
    note(false)
    generation.current++
    try {
      const args = {
        account,
        phone: f?.get('phone'),
        password: f?.get('password'),
        requestId: pending?.requestId,
        answer: f?.get('answer'),
        confirmed: f?.has('confirmed'),
      }
      if (op === 'coffeeConfirm') {
        const changed = await api(op, args)
        finish(changed)
        return
      }
      set(await api<Response>(op, args))
    } catch (e) {
      fail(reason(e))
    } finally {
      wait(false)
    }
  }
  const pass = (
    <label className="form">
      {t('Твой пароль STAFF', 'STAFF құпиясөзің')}
      <input type="password" name="password" autoComplete="current-password" maxLength={128} required />
    </label>
  )
  return (
    <>
      <section className="panel pad stack">
        <div className="row">
          <span className="companyBadge">С</span>
          <div className="grow">
            <h2>Coffee Boom</h2>
            <p>{t('Все филиалы и команда', 'Барлық филиалдар мен топ')}</p>
          </div>
        </div>
        <div className="companyTerm">
          <strong className="row">
            <ShieldCheck size={18} />
            {t('Ты останешься владельцем STAFF', 'STAFF иесі болып қаласың')}
          </strong>
          <small>{t('Твоя должность после передачи', 'Басқаруды бергеннен кейінгі қызметің')}</small>
          <b>{t('Официант', 'Даяшы')} · MEGA Alma-Ata</b>
        </div>
        <p>
          {t(
            'Новый владелец будет управлять сетью Coffee Boom и её управляющими. Графики и команда сохранятся. Доступ к подпискам останется у тебя.',
            'Жаңа иесі Coffee Boom желісі мен басқарушыларын басқарады. Кестелер мен топ сақталады. Жазылымдар сенде қалады.',
          )}
        </p>
      </section>
      {!state && !err && <p>{t('Проверяем…', 'Тексерілуде…')}</p>}
      {state && !pending && (
        <form className="stack" onSubmit={(e) => void save('coffeeStart', e)}>
          <h3>{t('Кому передать управление?', 'Басқаруды кімге бересің?')}</h3>
          <label className="form">
            {t('Номер нового владельца', 'Жаңа иенің нөмірі')}
            <input
              type="tel"
              autoComplete="off"
              maxLength={32}
              name="phone"
              required
              placeholder="+7 700 000 00 00"
            />
          </label>
          {pass}
          <p>
            {t(
              'Приглашение действует 24 часа. До финального подтверждения ты можешь отменить передачу.',
              'Шақыру 24 сағат жарамды. Соңғы растауға дейін бас тарта аласың.',
            )}
          </p>
          <button className="btn" disabled={busy}>
            <KeyRound />
            {t('Создать приглашение', 'Шақыру жасау')}
          </button>
        </form>
      )}
      {pending && (
        <>
          <section className="panel pad stack">
            <div className="between">
              <h3>{pending.recipient || t('Ожидаем получателя', 'Алушыны күтеміз')}</h3>
              <b>••• {pending.tail}</b>
            </div>
            <span className="meta">
              <Clock3 size={16} />
              {t('До ', 'Дейін ')}
              {formatDate(pending.expires)}
            </span>
            {!pending.recipient && (
              <>
                {state?.invitation ? (
                  <>
                    <code className="staffSecret invite">{state.invitation}</code>
                    <button
                      className="btn warm"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(state.invitation!)
                          note(true)
                        } catch {
                          fail(t('Выдели и скопируй код вручную', 'Кодты қолмен көшір'))
                        }
                      }}
                    >
                      <Copy />
                      {copied
                        ? t('Скопировано', 'Көшірілді')
                        : t('Скопировать приглашение', 'Шақыруды көшіру')}
                    </button>
                  </>
                ) : (
                  <p>
                    {t(
                      'Код отображается один раз. Если потерял его, отмени приглашение и создай новое.',
                      'Код бір рет көрінеді. Жоғалса, шақырудан бас тартып, жаңасын жаса.',
                    )}
                  </p>
                )}
                <p>
                  {t(
                    'Отправь код лично владельцу. Ему нужно открыть «У меня есть код приглашения» на экране входа. Если он уже пользуется STAFF, код можно ввести в «Моих компаниях».',
                    'Кодты иесіне жеке жібер. Кіру бетінде «Шақыру кодым бар» тармағын таңдасын. Аккаунты болса, кодты «Менің компанияларым» арқылы енгізеді.',
                  )}
                </p>
                <p>
                  {t('Попроси у него ответный код из 8 цифр.', '8 саннан тұратын жауап кодын сұра.')}
                </p>
              </>
            )}
          </section>
          {pending.recipient && (
            <form className="stack" onSubmit={(e) => void save('coffeeConfirm', e)}>
              <p>
                {t(
                  'Сверь имя и последние цифры номера лично с владельцем. Указанный номер не подтверждался по SMS.',
                  'Аты-жөн мен нөмірдің соңғы сандарын иесімен жеке салыстыр. Нөмір SMS арқылы расталмаған.',
                )}
              </p>
              <label className="form">
                {t('Ответный код получателя', 'Алушының жауап коды')}
                <input
                  type="text"
                  inputMode="numeric"
                  name="answer"
                  autoComplete="off"
                  pattern="[0-9]{8}"
                  maxLength={8}
                  required
                  placeholder={t('8 цифр', '8 сан')}
                />
              </label>
              {pass}
              <label className="row agree">
                <input name="confirmed" type="checkbox" required />
                {t(
                  'Я проверил получателя и передаю ему управление Coffee Boom. Самостоятельно вернуть эти права я не смогу.',
                  'Алушыны тексердім, Coffee Boom басқаруын беремін. Бұл құқықты өзім қайтара алмаймын.',
                )}
              </label>
              <button className="btn" disabled={busy}>
                {t('Подтвердить передачу', 'Басқаруды беруді растау')}
                <ArrowRight />
              </button>
            </form>
          )}
          <button
            className="link danger"
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  t(
                    'Отменить передачу? Приглашение перестанет действовать.',
                    'Бас тартасың ба? Шақыру жарамсыз болады.',
                  ),
                )
              )
                void save('coffeeCancel')
            }}
          >
            {t('Отменить передачу', 'Бас тарту')}
          </button>
        </>
      )}
      {err && (
        <div className="note" role="alert">
          {err}
        </div>
      )}
      {(pending || err) && (
        <button
          className="link"
          disabled={busy}
          onClick={() => {
            fail('')
            void load()
          }}
        >
          <RefreshCw size={16} />
          {t('Обновить статус', 'Күйін жаңарту')}
        </button>
      )}
    </>
  )
}
