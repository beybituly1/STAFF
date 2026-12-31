# STAFF

## Раздельные права STAFF и Coffee Boom

- Только исходный владелец STAFF видит «Профиль → Личный вход STAFF». До первой настройки для привязанного аккаунта доступны служебные адреса /signin-with-chatgpt?return_to=%2F%3Faccount%3D1 и /signin-with-chatgpt?return_to=%2F%3Frecover%3Dchatgpt. Обычный вход по номеру остаётся доступен.
- Подтвердите пароль и сохраните личный код из восьми цифр. После настройки нажмите на логотип STAFF пять раз на экране входа по номеру. Личный код открывает одну попытку входа или восстановления через привязанный ChatGPT на пять минут. Новый код заменяет прежний.
- В «Моих компаниях» выберите «Передать права на Coffee Boom». Приглашение на номер получателя действует сутки. Регистрация доступна через «У меня есть код приглашения», для действующего аккаунта — через «Мои компании». Вход по SMS пока не подключён. Лично проверьте получателя. Он сохраняет свой резервный код у себя и передаёт отправителю только отдельный ответный код.
- Пока отправитель не подтвердит ответный код и свой пароль, заявку можно отменить. После подтверждения новый владелец управляет Coffee Boom. Его прежние сеансы и способы быстрого входа сбрасываются. Исходный аккаунт сохраняет управление доступом компаний в STAFF и получает должность официанта MEGA Alma-Ata. Самостоятельный откат не предусмотрен.

## Компании

- Нажмите «Создать компанию» на экране входа или выберите «Регистрация → Владелец заведения». Укажите название, город, первый филиал и часы работы, имя и фамилию, номер и пароль. Сохраните резервный код.
- Если аккаунт уже есть, откройте «Мои компании» через название текущей компании или профиль. Создайте компанию или добавьте команду по коду приглашения. Приложение попросит текущий пароль. Новый резервный код заменит предыдущий и будет действовать для всего аккаунта.
- Каждая компания хранит свои филиалы, профили, графики, заявки и сообщения. Владельцы заведений приглашают управляющих. Управляющие приглашают руководителей отделов, те выдают коды сотрудникам. Для каждого филиала можно указать своё расписание. Часовой пояс всех компаний — Asia/Almaty.
- Для новых компаний 14 суток полного доступа начинаются при регистрации. После окончания срока можно читать расписания и сообщения. Сохраняются личные настройки профиля, управление входом и восстановление пароля. Для приглашений и других рабочих изменений требуется продление.
- Управлять сроками может только исходный владелец STAFF в профиле Coffee Boom. На главной странице или в «Моих компаниях» откройте «Доступ компаний». Найдите компанию по номеру, городу или названию, выберите 14, 30 или 90 дней и подтвердите своим паролем STAFF. Дни добавляются к действующему периоду или отсчитываются с момента продления, если срок истёк. Платежи не подключены. В списке нет сотрудников и чатов клиентов.
- Для действующего пилота Coffee Boom срок не ограничен. Существующие профили сохраняются. При переходе на новую версию применяется миграция 0002, добавляющая два поля в таблицу входа.
- При утере пароля владелец заведения или участник нескольких команд выбирает «Забыли пароль? → Ввести резервный код». После использования выпустите новый код в профиле. Для сотрудника одной команды осталось восстановление через руководителя. Удаление аккаунта относится сразу ко всем компаниям и требует подтверждения. Владелец новой компании с другими участниками должен сначала решить вопрос с их профилями. Компания без других участников при удалении её владельца тоже удаляется.

## Перенос исходников

Архив можно распаковать в приватный репозиторий GitHub. Это снимок кода без истории Git, рабочих данных, паролей и серверных секретов. Публикация кода в репозитории сама по себе не переносит работающий сервис. Для запуска на другой площадке потребуются отдельная база, миграции, конфигурация окружения и интеграция входа. Текущий код использует Cloudflare Workers, D1 и проверенную площадкой авторизацию ChatGPT для исходного владельца. Нельзя доверять заголовкам авторизации, присланным клиентом напрямую. При переносе замените привязку проекта в .openai/hosting.json, проверьте liveOrigin и домен для ключей доступа. Ключи доступа на новом домене может потребоваться настроить заново.

Перед передачей третьей стороне проверьте права на название, изображения и материалы каталога Coffee Boom. Фотографии в public/art/branches и public/art/mega не сопровождаются разрешением на перепродажу. Для чужого развёртывания замените их собственными или получите разрешение. Сохраняйте лицензионные уведомления зависимостей и шрифтов. Для демонстрации используйте отдельную базу с тестовыми аккаунтами, не передавайте личную учётную запись и рабочие ключи.

## Вход в пилот и работа с приглашениями

Новые участники регистрируются по одноразовому приглашению на 48 часов с номером Казахстана и паролем от 12 символов. SMS не отправляются, владение номером не проверяется. Для пилота используйте вымышленные имена, фамилии и тестовые номера. При первом входе владелец STAFF подтверждает существующий аккаунт ChatGPT, а затем настраивает личный код. Сотрудникам нужен вход по номеру телефона.

Раздел «Забыли пароль?» открывается по адресу /?recover=1. Владелец STAFF подтверждает привязанный аккаунт ChatGPT, затем в течение 10 минут задаёт новый пароль STAFF. Если номер ещё не привязан, владелец создаёт первый пароль. В разделе «Профиль → Изменить пароль» можно изменить известный пароль.

Сотрудник с одной компанией отправляет заявку по своему номеру. Ответ не показывает наличие аккаунта. Заявку в течение часа видит непосредственный руководитель своей точки. Права совпадают с выдачей приглашений. Владелец восстанавливает доступ управляющим. После личной проверки и подтверждения своего входа руководитель выдаёт код из восьми цифр. Код действует 10 минут, показывается один раз, допускает до пяти попыток и может быть отозван. Руководитель передаёт код лично сотруднику. Поскольку SMS-проверки нет, доверять эту роль следует только тем, кто вправе восстанавливать доступ. При успешной смене пароля все сеансы STAFF завершаются, привязки PIN и ключей доступа сбрасываются. Рабочие данные сохраняются.

Доступ команды выдаёт сервер. Сессия действует 12 часов. В профиле можно подключить ключ доступа или PIN на 60 дней в текущем браузере. Блокировка сохраняет PIN, выход удаляет его. После пяти ошибок требуется пароль или другой настроенный способ. Ключи доступа привязаны к домену в lib/boom/access.ts.

Быстрый вход настраивается на личном телефоне с той же иконки, которой сотрудник пользуется каждый день. Новый PIN состоит из четырёх цифр. Прежний шестизначный код действует до замены или истечения срока, его можно заменить в разделе «Профиль → Быстрый вход». Платформенный ключ доступа использует подтверждение на самом устройстве, которое выбирает способ проверки. При сворачивании экран скрывается сразу. Через 10 минут вне приложения нужна повторная разблокировка. При кратком возвращении и действующем сеансе сервер подтверждает доступ без PIN. Явная блокировка действует сразу. Имя и пароль меняются в профиле. Удаление своего аккаунта требует пароль и отдельное подтверждение, завершает сеансы на всех устройствах и освобождает смены.

Справочник Алматы сверен 30 декабря 2026 года по страницам Coffee Boom. С учётом второй точки ЖК 4YOU в справочнике 22 рабочих филиала. У Moskva Metropolitan оставлена только точка с номером на 8999. ЖК 4YOU-1 находится на Розыбакиева, 310А. Для ЖК 4YOU-2 на Радостовца, 280 к4 адрес, телефон и часы взяты из карточки 2ГИС. У обеих точек отдельные ссылки на карте. КИМЭП и три ЦОНа доступны только для справки и не входят в рабочие филиалы. Публикуются фотографии из галерей 22 точек. На момент сверки для ЖК 4YOU-2, ЖК Elif Garden, КИМЭП и ЦОНа Ауэзовского района фотографий нет. Адреса источников и расписание каждого дня сохранены в public/art/branches/sources.json. Фотографии загружаются с сервера приложения. Автоматической синхронизации нет.

Обычные часы всех 22 рабочих точек сверены с карточками 2ГИС 31 декабря 2026 года. У ЖК Soho 17, ЖК Шахристан, Гоголя 15, «Юбилейного», MEGA Park, ЖК Lamiya, парка Махатмы Ганди, Ходжанова и Кожамкулова приоритет у 2ГИС. Расписание на праздники нужно уточнять отдельно. Для точки на Ходжанова название сохранено по сайту сети, в 2ГИС она находится по номеру телефона на Едила Ергожина, 6. Для ЖК Soho 17 на сайте указан блок 3, а в 2ГИС блок 1. Ссылка на карту ведёт на карточку кофейни с тем же телефоном.

График работы для гостей и смены выводятся по местному дню недели. Приход сотрудника за 30 минут до открытия. Настройки, сохранённые управляющим или владельцем, имеют приоритет над справочником. Чтобы вернуть исходные часы, откройте редактирование, подставьте часы из указанного источника и сохраните. При чтении предыдущих версий обновляются адреса и координаты с сохранением идентификаторов, назначений и индивидуальных расписаний.

Требуются серверные секреты STAFF_OWNER_EMAIL и STAFF_LOGIN_SECRET. Последний защищает значения логинов и паролей. Его замена без миграции приведёт к утрате этого способа входа. Локальный тест с вымышленными участниками запускается через node tests/access.local.mjs только на отдельной тестовой базе с тестовым владельцем по адресу из журнала разработки. Он создаёт тестовые записи. Проверка нескольких компаний выполняется командой `node tests/companies.local.mjs` на том же отдельном сервере по адресу 127.0.0.1 на порту 4191. Она меняет пароль тестового владельца и имитирует окончание срока только у созданной в ходе проверки компании. Запускайте оба сценария из каталога тестового сервера только с одноразовой локальной базой.

Рабочее пространство хранится в D1 с привязкой DB. Миграции находятся в drizzle. Локальные данные и облачная база разделены. Календарь использует часовой пояс Asia/Almaty. На одну компанию предусмотрено до 1,7 МБ данных. Для масштабирования потребуется разделить хранилище на таблицы.

Локальные проверки выполняют командами `./node_modules/.bin/tsx --test tests/*.test.ts` и `./node_modules/.bin/tsc --noEmit`.

## Vinext development reference

## Prerequisites

- Node.js `>=22.13.0`
- Portable: Windows, macOS, or Linux; no Bash required
- Managed Linux: managed Linux runtime with Bash, `flock`, `curl`, `sha256sum`, and GNU `timeout`
- Git and `tar` (including Windows `tar.exe`) are required for publishing; portable publication does not require Bash

## Sites Lifecycle

The Sites initializer copies the shared starter and selects managed-linux only when `SITES_MANAGED_LINUX_CONTAINER=1`; otherwise it selects portable. It saves the selection only in ignored `.sites-runtime/execution-profile.json`. Both profiles copy/configure first, then use the plugin's separate `install-dependencies.mjs` step to measure installation independently. Edit source under `app/` and follow the Sites skill for installation, preview, builds, and publishing.

Run `node <plugin-root>/scripts/configure-execution-profile.mjs` only when the profile is unknown for the current checkout and environment. Profile changes do not alter tracked source or require reinstalling otherwise-valid dependencies; restart an existing preview to use the new selection. Do not commit or upload `.sites-runtime/`.

This starter does not use `wrangler.jsonc`.

Publish archives outside the source checkout or under its ignored `outputs/` directory. Local `.env*`, `.dev.vars*`, TypeScript build state, and tool runtime directories are ignored; keep the hosting manifest, migrations, and authored scripts in source control.

`install:ci` runs `npm ci` once against the shared lockfile, disables parent-workspace discovery, and includes required dev/optional dependencies despite production/omit settings. Sharp defaults to prebuilt binaries unless explicitly configured otherwise. Do not overlap installers.

- **Portable:** Preserve host HOME, npm cache, registry, proxy, temporary paths, retry/concurrency settings, and lifecycle-script policy. Use `--prefer-offline --no-audit --no-fund`.
- **Managed Linux:** Use the existing project-local HOME/cache/tmp setup and Linux install lock, tarball preflight, and timeout. Restore the image-seeded npm cache only when its lockfile hash matches; retain network fallback. Builds keep their existing timeout. These helpers are not invoked by the portable profile.

`scripts/sites-env.mjs` preserves the caller's HOME, npm cache, proxy, XDG, and temporary-directory configuration while defaulting Wrangler and Miniflare state to the checkout. If npm reports an unwritable cache, select a writable path with `npm_config_cache` for that install. The `dev` and `start` scripts also keep Wrangler logs inside the checkout. Generated `.sites-runtime/` and `.wrangler/` directories are disposable and ignored by Git.

On portable, `npm run dev` uses `vinext dev` with HMR, starting at port 5173. Vinext records the running server in ignored `.vinext/` state, rejects an ordinary duplicate launch, and recovers stale state after a stopped process; exactly simultaneous starts can race. Pass `--port <port>` or `--hostname <host>` after `npm run dev --` when needed; keep portable previews on loopback.

For managed Linux browser QA, follow the Sites skill's managed preview reference. The daemon runs the project's Vite dev script with `--host 0.0.0.0 --port 4173 --strictPort`; use the CLI's returned URL. The ignored local profile survives the daemon's cleared environment.

The portable profile simulates ChatGPT sign-in only for loopback development requests. Visit `/signin-with-chatgpt?return_to=/` to sign in as `local_seedy` (`seedy@sites.test`, display name `Seedy`) and `/signout-with-chatgpt?return_to=/` to sign out. The development cookie preserves that identity across server restarts. Mock auth is disabled in the managed-linux profile and is not included in production builds; hosted authentication remains dispatch-owned.

The Worker uses `vinext/server/fetch-handler`, including Vinext's config-aware image handling. After building, `npm start` runs that Worker locally through Wrangler on `127.0.0.1`, sharing `.wrangler/state` with dev preview and local D1 migrations; it does not deploy the site or simulate sign-in. Use the URL printed by the server. Pass `npm start -- --port <port>` to select a different built-preview port.

Local previews use Miniflare's placeholder `Request.cf` metadata without a network lookup. Set `CLOUDFLARE_CF_FETCH_ENABLED=true` to opt into fetching preview metadata; this setting does not change hosted request metadata.

Local tool usage metrics are disabled by default. Set `WRANGLER_SEND_METRICS=true` to opt in.

## Included Shape

- edit site code under `app/`
- `app/chatgpt-auth.ts` provides optional dispatch-owned ChatGPT sign-in helpers
- `.openai/hosting.json` declares optional Sites D1 and R2 bindings
- `vite.config.ts` simulates declared bindings for local development
- `worker/index.ts` is the production Worker entrypoint and preserves request-scoped connector bindings
- `scripts/vite/` contains the maintained Vite integrations and the vendored Sites plugin license
- `scripts/connector-preview/` contains the local connector preview Worker and session helpers
- the remaining `scripts/` files select execution profiles and run installation, development, and builds; the plugin's helpers orchestrate the Sites lifecycle
- `dist/` contains generated deployment output; `.vinext/`, `.wrangler/`, and `.sites-runtime/` contain ignored local tool state
- `db/index.ts` reads the D1 binding from the Cloudflare Worker environment
- `db/schema.ts` starts intentionally empty
- `@cloudflare/workers-types` provides Worker types; `cloudflare-env.d.ts` declares optional `DB`/`BUCKET` bindings—update these declarations if binding names change
- `examples/d1/` contains an optional D1 example surface
- `drizzle.config.ts` supports local migration generation when needed

## Workspace Auth Headers

Signed-in visitors receive both `oai-authenticated-user-id` and `oai-authenticated-user-email`. Private Sites require every visitor to sign in; public Sites may also have anonymous visitors, for whom neither header is present.

The user ID is stable for the same user on the same Site and different across Sites. Use it as the durable user key; use email and name for display or contact purposes.

SIWC-authenticated workspace sites may also receive `oai-authenticated-user-full-name` when the user's SIWC profile has a non-empty `name` claim. The full-name value is percent-encoded UTF-8 and is accompanied by `oai-authenticated-user-full-name-encoding: percent-encoded-utf-8`.

Treat the full name as optional and fall back to email when it is absent:

```tsx
import { headers } from "next/headers";

export default async function Home() {
  const requestHeaders = await headers();
  const userId = requestHeaders.get("oai-authenticated-user-id");
  const email = requestHeaders.get("oai-authenticated-user-email");
  const encodedFullName = requestHeaders.get("oai-authenticated-user-full-name");
  const fullName =
    encodedFullName &&
    requestHeaders.get("oai-authenticated-user-full-name-encoding") ===
      "percent-encoded-utf-8"
      ? decodeURIComponent(encodedFullName)
      : null;

  const displayName = fullName ?? email;
  // ...
}
```

## Optional Dispatch-Owned ChatGPT Sign-In

Import the ready-to-use helpers from `app/chatgpt-auth.ts` when the site needs optional or required ChatGPT sign-in:

- Use `getChatGPTUser()` for optional signed-in UI.
- Use the returned `userId` as the stable user key for user-owned records; do not use email as a durable identifier.
- Use `requireChatGPTUser(returnTo)` for server-rendered pages that should send anonymous visitors through Sign in with ChatGPT.
- In a Server Component, start sign-in with `<a href={chatGPTSignInPath(returnTo)} target="_top">`. The auth helper module is server-only; do not import it into a Client Component.
- Do not use `fetch`, XHR, a client-side router, or a framework link that can prefetch the sign-in route. SIWC must start as a top-level navigation.
- Never request the AuthAPI authorization endpoint directly. The dispatch-owned `/signin-with-chatgpt` route must start the SIWC flow.
- Use `chatGPTSignOutPath(returnTo)` for browser sign-out links or actions.
- Pass a same-origin relative `returnTo` path for the destination after sign-in or sign-out. The helper validates and safely encodes it.
- Mark protected pages with `export const dynamic = "force-dynamic"` because they depend on per-request identity headers.

Dispatch owns `/signin-with-chatgpt`, `/signout-with-chatgpt`, `/callback`, the OAuth cookies, and identity header injection. Do not implement app routes for those reserved paths. Routes that do not import and call the helper remain anonymous-compatible.

SIWC establishes identity only; it does not prove workspace membership. Use the Sites hosting platform's access policy controls for workspace-wide restrictions, or enforce explicit server-side membership or allowlist checks.

Use SIWC for account pages, user-specific dashboards, saved records, and write actions tied to the current ChatGPT user. Leave public content anonymous.

## Local D1 migrations

For a D1-backed local preview, generate SQL with `npm run db:generate`. Build once through the Sites skill's build entrypoint (or `npm run build` for standalone use) to generate `dist/server/wrangler.json`, rebuilding if bindings change. From the project root, apply each pending migration in order:

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_example.sql
```

Replace the filename with the pending migration and `DB` with your D1 binding name if different. Use `.wrangler/state`, not `.wrangler/state/v3`; Wrangler adds the versioned directories. Do not replay migrations already applied locally. This updates only the preview database; publishing applies production migrations separately.

## Diagnostic Commands

- `npm run install:ci`: perform the one locked dependency install
- `npm run dev`: start the Vite/Vinext development server
- `npm run build`: build the deployable Sites artifact
- `npm run start`: preview the built Worker locally with D1/R2 support
- `npm run db:generate`: generate Drizzle migrations after schema changes

When using the Sites plugin, follow its skill instructions for installation, builds, and publishing. These npm commands remain available for standalone use.

The portable build runs Vinext directly without a host `timeout` command. The managed-linux build uses `scripts/build-verified.sh` and its existing `SITES_BUILD_TIMEOUT` setting.

## Learn More

- [vinext Documentation](https://github.com/cloudflare/vinext)
- [Drizzle D1 Guide](https://orm.drizzle.team/docs/get-started/d1-new)
