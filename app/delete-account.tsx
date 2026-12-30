'use client'
import { useState } from 'react'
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
  return (
    <form
      className="panel pad stack deleteBox"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!accept || busy) return
        const password = new FormData(e.currentTarget).get('password')
        wait(true)
        fail('')
        try {
          const data = await api<{ deleted: boolean }>('deleteAccount', {
            account,
            password,
            confirm: accept,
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
      <p>
        {t(
          'Профиль, данные входа, личные переписки, твои сообщения в общих чатах и связанные с тобой отзывы удалятся. Все устройства выйдут из Staff Boom.',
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
              'Удалится только твой профиль. Команда продолжит работать. Новый профиль владельца можно создать через тот же аккаунт ChatGPT.',
              'Тек сенің профилің жойылады. Топ жұмысын жалғастырады. Сол ChatGPT аккаунтымен жаңа иесі профилін құруға болады.',
            )
          : t(
              'Чтобы вернуться в команду, понадобится новое приглашение.',
              'Қайта қосылу үшін жаңа шақыру қажет.',
            )}
      </p>
      <label className="form">
        {t('Пароль Staff Boom', 'Staff Boom құпиясөзі')}
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          maxLength={128}
        />
      </label>
      <label className="row agree">
        <input type="checkbox" checked={accept} onChange={(e) => agree(e.target.checked)} required />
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
      <button className="btn" type="submit" disabled={!accept || busy}>
        <Trash2 />
        {t('Удалить мой аккаунт навсегда', 'Аккаунтымды біржола жою')}
      </button>
      <button type="button" className="link" disabled={busy} onClick={back}>
        {t('Отмена', 'Бас тарту')}
      </button>
    </form>
  )
}
