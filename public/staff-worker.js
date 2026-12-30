// Only provide a connection notice for the app's start page. Leave sign-in,
// API calls and all personal data to the browser, without any local caches.
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.mode !== 'navigate' || request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || url.pathname !== '/' || url.search) return
  event.respondWith(
    fetch(request).catch(
      () =>
        new Response(
          '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' +
            '<title>Staff Boom</title><style>body{background:#fbf7f2;color:#40251d;font:1rem/1.5 system-ui;text-align:center;max-width:24rem;margin:18vh auto;padding:1.4rem}h1{letter-spacing:-1px}a{display:inline-block;padding:14px 24px;background:#40251d;color:white;border-radius:16px;text-decoration:none;font-weight:600;margin-top:14px}</style>' +
            '<h1>Staff Boom</h1><p>Нет связи. Подключись к интернету, чтобы открыть график и чаты.</p>' +
            '<p lang="kk">Байланыс жоқ. Кесте мен чаттарды ашу үшін интернетке қосыл.</p><a href="/">Повторить · Қайталау</a></html>',
          {
            status: 503,
            headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
          },
        ),
    ),
  )
})
