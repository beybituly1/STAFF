'use client'
import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { api, forgetView, LoginRequired, reason } from './online'
export function DeleteAccount({
  name,
  account,
  owner,
  t,
  back,
}: {
  name: string
  account: string
  owner: boolean
  t: (a: string, b: string) => string
  back: () => void
}) {
  const [accept, agree] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState('')
  const [companies, setCompanies] =
    useState<{ id: number; name: string; job: number; holdsPilot?: boolean }[]>()
  useEffect(() => {
    api<{ companies: { id: number; name: string; job: number; holdsPilot?: boolean }[] }>('companies')
      .then((r) => setCompanies(r.companies))
      .catch((e) => fail(reason(e)))
  }, [account])
  if (owner)
    return (
      <section className="panel pad stack">
        <h2>{name}</h2>
        <p>
          {t(
            'Перед удалением нужно передать управление платформой STAFF.',
            'Алдымен STAFF платформасын басқаруды беру қажет.',
          )}
        </p>
        <button className="btn warm" onClick={back}>
          {t('Назад', 'Артқа')}
        </button>
      </section>
    )
  if (companies?.some((c) => c.holdsPilot))
    return (
      <section className="panel pad stack">
        <h2>{name}</h2>
        <p>
          {t(
            'Ты управляешь Coffee Boom. Пока на тебе права владельца, удалить аккаунт нельзя. Для передачи управления обратись в поддержку STAFF.',
            'Coffee Boom иесі аккаунтын жою мүмкін емес. Басқаруды беру үшін STAFF қолдау қызметіне хабарлас.',
          )}
        </p>
        <button className="btn warm" onClick={back}>
          {t('Назад', 'Артқа')}
        </button>
      </section>
    )
  return (
    <form
      className="panel pad stack deleteBox"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!accept || busy || !companies?.length) return
        const password = new FormData(e.currentTarget).get('password')
        wait(true)
        fail('')
        try {
          const data = await api<{ deleted: boolean }>('deleteAccount', {
            account,
            password,
            confirm: accept,
            allCompanies: companies.length,
          })
          if (data.deleted) {
            forgetView()
            location.replace('/?deleted=1')
          }
        } catch (err) {
          if (err instanceof LoginRequired) location.reload()
          else fail(reason(err))
          wait(false)
        }
      }}
    >
      <h2>{name}</h2>
      {companies && (
        <strong>
          {t('Удаление затронет все компании', 'Барлық компаниялардан жойылады')} ·{' '}
          {companies.map((c) => c.name).join(', ')}
        </strong>
      )}
      {companies?.some((c) => c.id !== 1 && c.job === 11) && (
        <div className="note">
          {t(
            'Твои компании без других сотрудников тоже удалятся. Пока в компании есть другие сотрудники, удалить аккаунт владельца нельзя.',
            'Басқа қызметкері жоқ компанияларың да жойылады. Қызметкерлері бар компания иесінің аккаунтын жою мүмкін емес.',
          )}
        </div>
      )}
      <p>
        {t(
          'Профиль, данные входа, личные переписки, твои сообщения в общих чатах и связанные с тобой отзывы удалятся. Все устройства выйдут из STAFF.',
          'Профиль, кіру деректері, жеке хаттар, топқа жазған хабарламалар мен пікірлер жойылады. Барлық құрылғыларда сеанс аяқталады.',
        )}
      </p>
      <p>
        {t(
          'Твои смены освободятся, заявки и выданные приглашения будут сняты. Смены коллег и обезличенная история решений останутся.',
          'Ауысымдарың босайды, өтінімдер мен шақырулар тоқтатылады. Басқа қызметкерлердің ауысымдары мен аты-жөнсіз шешімдер тарихы қалады.',
        )}
      </p>
      <p>
        {owner
          ? t(
              'Команда Coffee Boom продолжит работать. Вернуться в STAFF можно через тот же аккаунт ChatGPT. Переданные права на Coffee Boom не вернутся.',
              'Coffee Boom тобы жұмысын жалғастырады. Сол ChatGPT аккаунтымен STAFF жүйесіне оралуға болады. Берілген құқықтар қайтарылмайды.',
            )
          : t(
              'Чтобы вернуться в команду, понадобится новое приглашение.',
              'Қайта қосылу үшін жаңа шақыру қажет.',
            )}
      </p>
      <label className="form">
        {t('Пароль STAFF', 'STAFF құпиясөзі')}
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          maxLength={128}
        />
      </label>
      <label className="row agree">
        <input
          type="checkbox"
          disabled={!companies?.length}
          checked={accept}
          onChange={(e) => agree(e.target.checked)}
          required
        />
        {t(
          'Я понимаю, что восстановить профиль будет нельзя.',
          'Профильді қалпына келтіру мүмкін емес екенін түсінемін.',
        )}
      </label>
      {error && (
        <div className="note" role="alert">
          {error}
        </div>
      )}
      <button className="btn" type="submit" disabled={!accept || busy || !companies?.length}>
        <Trash2 />
        {t('Удалить мой аккаунт навсегда', 'Аккаунтымды біржола жою')}
      </button>
      <button type="button" className="link" disabled={busy} onClick={back}>
        {t('Отмена', 'Бас тарту')}
      </button>
    </form>
  )
}
