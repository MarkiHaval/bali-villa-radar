# Bali Villa Radar — рабочие заметки

- Запуск проверки: `npm run verify`; браузерный smoke: `node scripts/browser-smoke.mjs` при запущенном `npm run serve`.
- Проект независимый, не трогать `~/Projects/BaliHub` и `~/Documents/Code/bali-agent-island`.
- Не добавлять Ubud/Canggu в источники: пользователь явно исключил их. Фокус: Bukit, Uluwatu, Jimbaran, Nusa Dua, Sanur, Denpasar side, Kuta как ближняя зона приезда.
- `data/radar.sqlite3` является cache/history; не удалять без необходимости, там дорогие browser enrichments Bali Villa Hub.
- Почасовой агент: `npm run install:hourly`, plist `launchd/com.anton.balivillaradar.hourly.plist`; проверка состояния: `launchctl print gui/$(id -u)/com.anton.balivillaradar.hourly`.
- Bali Villa Hub напрямую через fetch часто даёт 429; `r.jina.ai` для категорий теперь часто упирается в Vercel Security Checkpoint, поэтому категории и детальные страницы надёжнее рендерить headless Chrome из `src/rendered.mjs`.
- GitHub Pages живёт в project path `/bali-villa-radar/`, поэтому во frontend нельзя использовать абсолютные `/data/...` пути: только относительные `data/...`. `/img?u=...` допустим только на `127.0.0.1/localhost`; публичная версия должна уходить в `images.weserv.nl`.
- Изображения нельзя напрямую hotlink-ить с `d2m45uogmhoov.cloudfront.net`: браузерные `Sec-Fetch-*` получают 403, хотя curl/server-side fetch видит 200. Все карточки и drawer используют локальный `/img?u=...` proxy из `src/serve.mjs`; не удалять его и держать allowlist хостов в sync с реальными источниками.
- Важный инвариант enrichment: кеш деталей применяется ко **всем** активным объектам, а `--enrich=N` ограничивает только число свежих сетевых/detail-render запросов. Нельзя возвращать логику, где кеш применяется только к топ-N, иначе почасовой прогон теряет фотогалереи.
