# Bali Villa Radar

Локальный автообновляемый радар жилья на Бали: monthly/nightly-виллы по Букиту, отели для мягкой посадки и отдельный фильтр гестхаусов по всему острову — включая Ubud, Canggu, Seminyak, Amed, Lovina, Nusa Penida/Lembongan, Sidemen, Munduk и Kintamani.

## Быстрый старт

```bash
npm run open
```

Откроет `http://127.0.0.1:4173`. Сервер можно запустить отдельно:

```bash
npm run serve
```

## Обновление данных

```bash
npm run collect              # стандартный обход
node src/collect.mjs --enrich=80  # глубже обновить детали/фото Bali Villa Hub
```

Данные лежат в:

- `public/data/listings.json` — текущий срез для интерфейса
- `public/data/status.json` — здоровье источников
- `data/radar.sqlite3` — история, дедупликация, enrichment cache
- `data/snapshot-YYYY-MM-DD.json` — последний ежедневный снапшот

## Публичный деплой

Публичная версия: https://markihaval.github.io/bali-villa-radar/

- Репозиторий: https://github.com/MarkiHaval/bali-villa-radar
- Публикация идёт из ветки `gh-pages` через `scripts/deploy-pages.sh`.
- Почасовой `scripts/update.sh` после сбора данных автоматически публикует свежий `public/` на GitHub Pages.
- На GitHub Pages картинки идут через `https://images.weserv.nl/?url=...`, потому что serverless backend там нет, а прямой hotlink Bali Villa Hub блокируется.
- Локально на `127.0.0.1:4173` картинки идут через собственный `/img?u=...` proxy.

## Почасовое автообновление

```bash
npm run install:hourly
```

Устанавливает `launchd`-job `com.anton.balivillaradar.hourly`; обход идёт каждый час через `scripts/update.sh`. Логи: `logs/launchd.log`, `logs/launchd.stderr.log`.

## Проверка

Изображения идут через локальный `/img?u=...` proxy: CloudFront Bali Villa Hub блокирует браузерные hotlink-запросы с `Sec-Fetch-*`, хотя server-side fetch получает 200. Поэтому интерфейс надо открывать через `npm run serve`/`npm run open`, а не только как `file://`.

```bash
npm run verify
npm run smoke
```

`browser-smoke` открывает интерфейс в headless Chrome и проверяет карточки, фильтры, поиск, drawer, избранное и сравнение.

## Источники

Bali Home Immo, Bali Coconut Living, Bali Villa Hub, Villa Finder, Bali Hotels Association, Bali Family Villas, Bali Luxury Villas, Booking guest houses. Booking guest houses собирает открытые destination-страницы Booking по 16 районам Бали: у карточек есть фото, рейтинг/отзывы, локация и прямая ссылка; цена зависит от выбранных дат и поэтому честно открывается на Booking, а не выдумывается в радаре. Для Bali Villa Hub категории и детальные страницы рендерятся через headless Chrome: полные фотогалереи, рейтинг, спальни/ванные, видимый email агента, когда он публично присутствует в странице. Detail cache хранится в SQLite и применяется ко всем активным объектам, поэтому обычный почасовой обход не перекачивает галереи заново.
