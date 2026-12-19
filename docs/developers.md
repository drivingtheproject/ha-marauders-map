# Developers

## How it's built

- **Server**: `professorhome/server/`, plain Node 18+ with **no dependencies**. `server.js` serves the page, stores the data and relays;
  `hass.js` is the Home Assistant relay (WebSocket and REST, with the shared token), `outlook.js` and `immich.js` handle those services,
  `notify.js` sends phone pings and `mqtt.js` is a small MQTT 3.1.1 client.
- **Page**: `professorhome/app/`, plain JavaScript and CSS with no framework and no build step. It must run on **Chrome 106**
  (the frame's WebView), so there's no newer syntax or CSS beyond that.
  - `core/`: `app.js` (pages, menu, profiles, screen time), `store.js` (data docs), `ha.js` (Home Assistant socket),
    `family.js` (people, PIN pad, rings), `admin.js` (the Grown-ups' Room), `designer.js`, `calendars.js`, `lists.js`,
    `ics.js` (iCalendar reader for the bin calendar), `daily.js` (bins, presence), `alerts.js` (alerts and the doorbell), `quiet.js`, `night.js`, `sound.js`,
    `saver.js` (photo screensaver), `briefing.js` (morning briefing), `popups.js` (message and bin-night pop-ups),
    `streaks.js` (streak bonuses, reward limits), `mock.js` (the `?mock` demo).
  - `modules/`: one file per card.
  - `map/`: map art and icons. `vendor/qrcode.js` (MIT). `fonts/`, `avatars/`.

## Data

The server keeps a few JSON **documents** in SQLite (`data/professorhome.db`, `server/db.js`, Node's built-in `node:sqlite`):
table `docs (key, rev, value, at)` and table `kv` (`secrets`). All documents are also held in memory; a save writes one row.
Each document has a `rev`; every screen gets changes live over server-sent events, and a save with an old `rev` is merged and retried.
Without `node:sqlite` (or with `PH_STORAGE=json`) `db.js` uses the old `store.json` and `secrets.json` instead.

The server also listens on https (`HTTPS_PORT`, default 8443, `0` turns it off) with `DATA_DIR/tls/cert.pem` + `key.pem`;
`server/tls.js` makes a self-signed pair with `openssl` on first start. Browsers need https for the microphone (voice notes).

| Doc | Holds |
|---|---|
| `config` | `members`, `tasks`, `rewards`, `pages`, `menu` (sidebar per person), `floors`, `calendars`, `settings` (`theme`, `night`, `quiet`, `sound`, `notify`, `alerts`, `bins`, `binCal`, `rota`, `bag`, `guest`, `spells`, …) |
| `activity` | Points, ticks, streaks, the log, approvals, `locks`, `screen`, `money`, `goals`, `reading`, `riddles`, `unlockAsks` |
| `lists` | To-do and shopping items, `timers`, `reminders`, `meals`, `notes`, `countdowns` |
| `events` | The frame's own calendar |

Change data with `ctx.store.edit(kind, fn, { who, what })`: `fn` edits the doc and `{who, what}` goes in the log.

## Writing a module

There are two ways to write one.

**A module package** (best for anything you want to share): a folder with a `module.json`. It can have several
scripts, its own CSS and pictures, and it can be installed by anyone from 🔑 → 📦 Modules (marketplace, link, .zip,
or by copying the folder into the server's `data/modules/`). The smallest one is
[`marketplace/hello-card`](../marketplace/hello-card); the floor map builder (`professorhome/app/modules/floorplan`) is a big one.

```json
{
  "id": "hello-card",
  "name": "Hello card (example)",
  "version": "1.0.0",
  "author": "You",
  "icon": "👋",
  "description": "What it does, shown in 🔑 → 📦 Modules",
  "types": [{ "type": "hello-card", "label": "Hello card", "icon": "👋", "description": "Shown in the card picker", "grow": false }],
  "scripts": ["hello-card.js"],
  "styles": ["hello-card.css"],
  "files": ["pictures/wave.svg"]
}
```

- `id`: small letters, numbers, `-` or `_`; it is also the folder name. A package with the same id as one that ships with the app replaces it.
- `types`: the card types its scripts register (`PH.register(type, …)`); they show in the designer's card picker with this label and icon.
- `scripts` load in order; `styles` are added as `<link>`s. `files` lists everything else, so an install from a link can fetch it.
- Its own files are at `PH.Mods.base('<type>')` (`modules/<id>/` for one that ships with the app, `ext/<id>/` for one you added).
- A package someone added is **off** until a grown-up turns it on in 🔑 → 📦 Modules, because it runs code on every screen.
  Built-in modules are on until someone turns them off. Both are kept in `settings.modules` (`{ id: true | false }`).

**A marketplace** is a JSON file anyone can host (GitHub raw is fine). Links may be relative to the marketplace file:

```json
{ "name": "Our modules", "modules": [
  { "id": "hello-card", "name": "Hello card", "version": "1.0.0", "author": "You", "icon": "👋",
    "description": "…", "url": "hello-card/module.json", "homepage": "https://…" } ] }
```

`url` points at the package's `module.json` (its files are fetched next to it) or at a `.zip` with `module.json` inside
(at the top or in one folder, like a GitHub download). The default marketplace is [`marketplace/index.json`](../marketplace/index.json)
in this repository; set another one in 🔑 → 📦 Modules or with the `MODULE_MARKET_URL` environment variable.

**A single file** in `professorhome/app/modules/` (how the built-in cards are made). Add it to the list in
`core/modules.js` so it shows in the card picker (or load it by adding `{ type: 'my-thing' }` to a page).

The code is the same either way:

```js
PH.register('my-thing', {
  label: 'Outside temperature',
  options: [{ key: 'entity', label: 'Sensor', type: 'entity', domain: 'sensor' }],  // the admin form
  create: function (el, cfg, ctx) {
    var t = PH.util.el('div', 'ph-clock-time');
    el.appendChild(t);
    function draw() { t.textContent = PH.util.fmtNum(ctx.state(cfg.entity)); }
    draw();
    return { update: function (changed) { if (changed.indexOf(cfg.entity) >= 0) draw(); } };
  }
});
```

`ctx` has `store` (the shared data: `store.edit(kind, fn, log)`), `server` (the app server's API),
`onData(fn)`, `every(fn, ms)`, `toast`, `ask`. Only modules that show Home Assistant things use
`ctx.hass` (null when HA isn't connected), `state(id)`, `states` and `call(domain, service, data, target)`.
`PH.family` has people, avatars, rings and the PIN pad; `PH.lists` and `PH.cal` handle lists and calendars.
`PH.Admin.ui` (load `core/admin.js` first) has the form pieces the Grown-ups' Room uses, and `PH.Admin.entityPicker`.

A module's `create` may return `{ update(changedIds), destroy(), onShow() }`.

For a built-in module, also add it to the grow list (`core/designer.js`) and, if it should be on a built-in page,
`PH.defaultPages` plus `App.NEW_PAGES` (`core/app.js`) so existing homes get the page once. Make it work in the `?mock` demo (`core/mock.js`).

## Server API

| | |
|---|---|
| `GET /api/ping` | `{ ok, version, storage }` |
| `GET /api/storage` | `{ engine: 'sqlite' \| 'json', file, size, docs, node }` |
| `GET /api/docs` · `PUT /api/docs/:key` | All documents · save one (`{ value, rev }`; 409 with the newer doc if someone was faster) |
| `GET /api/stream` | Server-sent events: `doc` on every change, `hello { version }` on connect (an older screen reloads itself), `updating` before an update |
| `GET /api/update/status` · `POST /api/update/setup` · `POST /api/update/app` | Newest versions on GitHub · Watchtower address and token (or `WATCHTOWER_URL` / `WATCHTOWER_TOKEN`) · ask Watchtower to update the container (202, then watch `/api/ping`) |
| `GET/POST/DELETE /api/photos` | Photo album |
| `POST /api/uploads` | Floor plans, characters, voice notes (pictures are kept as they are, animations too) |
| `GET /api/modules` · `GET /api/modules/market?url=` | Module packages (built-in and the family's own, plus the modules folder) · a marketplace list |
| `POST /api/modules/install` · `POST /api/modules/upload` · `DELETE /api/modules/:id` | Install from a link (`{ url }` to a module.json or .zip) · from a .zip (the body) · remove one the family added |
| `/api/google/…` · `/api/outlook/…` · `/api/immich/…` | Calendars and photos |
| `/api/hass/websocket` · `/api/hass/…` | Home Assistant relay (the server adds the token) |
| `/api/hass/tts/<file>` | The voice assistant's spoken answer (HA's `/api/tts_proxy/<file>`), passed through for https screens |
| `GET /api/weather` · `GET /api/geocode` | Open-Meteo weather and place search |
| `GET /api/backup` · `GET /api/backups` · `POST /api/restore` | Export as JSON · daily copies · import (`{ docs }` or `{ from }`) |
| `/api/notify/services` · `/api/notify/test` | Phone pings |
| `/api/mqtt/status` · `setup` · `forget` · `test` | MQTT |

## The HTML guide

The guides in `docs/` (and the README) are also served as web pages at `/guide`, so they work on the frame without internet.
After changing any of them, rebuild the pages and commit them:

```bash
node professorhome/tools/build-guide.js     # writes professorhome/app/guide/*.html
```

The script has no dependencies. It handles the Markdown the docs use (headings, lists, tables, code, links), turns links
between guides into links between pages, and adds a menu, a contents list for each page and previous/next links.

## Releases

Every release bumps the version **everywhere**: `PH.VERSION` in `core/app.js`, every `?v=` in `app/index.html`,
`config.yaml` and `server/package.json` (the `?v=` makes screens load the new files). A push to `main` builds the Docker image
(`.github/workflows/docker.yml`, amd64 and arm64).

## Map tools

In `professorhome/tools/`:

| Script | Makes |
|---|---|
| `ink-trace.sh` | The ink-in pictures (`*-ink.webp`, `*-paper.jpg`) from a painted plan (ImageMagick) |
| `bluey-art.py` | The Bluey floors from the Marauder plans, lined up exactly |
| `map-icons.py` | The light, motion and smoke icon pictures |
| `paint-out.py` | Paints things out of the Marauder art (compass, title scrolls) |
| `first-floor-edits.py` | One-off edits to the First Floor art (don't run it again) |

Map positions are in the art's own pixels (Ground Floor 1672×941, First Floor 1448×1086), in the `ART` table in
`modules/marauders-map.js`. South is at the top of the drawings.

## Testing

There's no test runner. Run the server with a scratch data folder and drive `?mock&reset` with Playwright (headless Chromium):
the demo has fake people and a fake Home Assistant with every entity the map uses. Check for page errors, click through the feature,
and take screenshots in both themes, by day and night.

```bash
DATA_DIR=/tmp/ph PORT=8099 node professorhome/server/server.js
# then open http://127.0.0.1:8099/?mock&reset   (PIN 1234)
```
