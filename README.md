# ProfessorHome

A family wall app for the frame (below), plus the **Marauder's Map** dashboard card for Home Assistant.

## Marauder's Map: The First Floor (Home Assistant card)

A picture-elements card on your parchment map (`floorplan.jpg`, 1448×1086) where:

| Effect | When | How |
|---|---|---|
| Yellow lamp + warm room glow | a light is on | `lamp-on.svg` icon (tap toggles) + `glow-<room>.svg` overlay |
| Drifting fog with ink wisps | humidity above 65 % | `fog-<room>.svg` |
| Ember tint, glowing edges, rising heat lines | temperature above 25 °C | `heat-<room>.svg` |
| Frosty blue edge, twinkling snowflakes | temperature below 18 °C | `frost-<room>.svg` |
| Ink footprints walking, then fading | motion on / cleared | `trail-*-walk.svg` / `trail-*-fade.svg` |
| Smoke detector pulses red | smoke detected | `smoke-alarm.svg` |
| Temperature and humidity in italic ink | always | state labels |
| Moonlit map, twinkling stars, an owl gliding past | after sunset (`sun.sun`) | `floorplan-night.jpg`, `star*.svg`, `owl.svg` |
| Sun or moon travels along the south side (under the title); the house casts its shadow away from it | all day and night | `sky-day_0..8.svg` / `sky-night_0..8.svg` |

Nothing from HACS is needed. All animation is CSS inside small SVGs (opacity and movement only),
which keeps it light for the RK3326 frame and its Chromium 106 WebView. The big full-map
layers (night map, sun/moon) are static images that only change every few minutes.

## ProfessorHome: the family wall app (made for the frame)

**ProfessorHome**, in `professorhome/`, is a family wall app with its own small server. The server keeps the family's data and
talks to Google, Outlook and Immich itself. **Home Assistant is just one module**: the Marauder's Map
(lights, motion, temperature) and home/away on the family board. Everything else works without HA.
The page is plain JavaScript and CSS (no framework, no build step) and runs on the frame's Chrome 106
WebView at 1920×1080. The server is one Node file with no dependencies.

### Run it on the Synology (Container Manager)

1. Container Manager → **Project** → **Create**. Pick a folder such as `/docker/marauder` and paste
   [`professorhome/docker-compose.yml`](professorhome/docker-compose.yml) (set `TZ` to your time zone).
   It pulls `ghcr.io/drivingtheproject/professorhome:latest`, which GitHub builds on every push to `main`.
   (The first time, set the package to **public** on GitHub → Packages, or use `build: .` with this repo's
   `marauder/` folder copied next to the compose file.)
2. Open `http://<synology-ip>:8099/` on the frame and use it as Fully Kiosk's **Start URL**. Phones and
   laptops can open the same address.
3. Open `/admin` (PIN **1234**) and add yourself as a parent with your own PIN.

Other ways to run it: as a **Home Assistant add-on** (Settings → Add-ons → Add-on store → ⋮ →
Repositories → add this repo's URL → install **ProfessorHome**), or anywhere with Node 18+:
`DATA_DIR=./data node professorhome/server/server.js`.

**Try it without anything:** add `?mock` to the address (`&reset` starts the demo over; the demo PIN is
`1234`). **Open the admin pages directly:** `?admin`.

### What's in it

| Page (default) | Modules |
|---|---|
| **The Map** | `marauders-map` (every floor, with tabs to switch), `clock`, `family` (small), `calendar` (small list) |
| **Family** | `family` (progress ring, points and streak per person), `tasks` (today, by morning/afternoon/evening), `rewards` |
| **Calendar** | `calendar`: day / week / month / list, a colour per person, filter chips, **+ Event**, change and delete |
| **Lists** | `todo` (to-do), `todo` (shopping, with "buy again" chips), `photos` (album slideshow) |
| **Draw** | `drawing`: a finger-painting pad with inks, brush sizes, rubber and undo; **Keep it** saves the picture to the photo album under the artist's name. Small on a page it is a **post-it** showing the drawing and who drew it ("by Riri"; the pad's ✏️ picker starts on whoever is using the screen) (tap it for the big pad with every tool, Done to put it back); big, it is the full pad (option *Show as*) |

**The map comes alive.** When the Map page opens, a pen draws the house's walls with a slightly shaky line,
the drawing seeps in behind it and *"I solemnly swear that I am up to no good"* writes itself along the bottom.
Then the colours arrive and the candles pop in. Switching floors wipes the old one away with *"Mischief managed"*.
✒ (top right) draws it again; a tap skips to the end. Turn it off per map with ⚙ "Ink the map in when it opens";
screens set to "reduce motion" skip it. The ink pictures are made once from the painted plan by
`professorhome/tools/ink-trace.sh` (ImageMagick). Lamps are **candles**: a flickering flame when on, a snuffed wick
when off, dashed with a ? when Home Assistant can't reach the light.
**Spells** (🔑 → 🪄 Spells): buttons beside the map that run a scene, script or automation, for
example *Lumos* (lights on) or *Nox* (all off). Casting shows the spell's name with a golden ring and rising stars,
sends HA the event `professorhome_spell` and goes in the log.

Pages are listed in a slim **side menu** on the left, like a phone app's: each button is an icon with its name underneath.

- **Page designer.** Tap **✎ Design pages** in the side menu (grown-ups, PIN). The page you are on gets tools:
  **＋ Add here** in each box opens a picker of modules, and each module has ⚙ (its settings), ↑ ↓ (order),
  ⇄ (next box) and ✕. **＋ New page** asks for a name, an icon, a layout and who can see it; the page goes
  straight into the side menu. **⚙ This page** changes those later, moves the page up or down the menu, or
  deletes it. Nothing is kept until **Save**, which also goes in the log. (🔑 → Pages still has the same
  thing as a form.)
- **Who can see a page.** Tick roles (Admins, Parents, Kids) and/or people. Nothing ticked = everyone.
  Admins see every page; parents also see the kids' pages. Pages that are limited have a 🔒 in the menu.
- **Profiles.** The top of the side menu shows who is using the screen. Tap it to switch: kids tap their
  face (or type their PIN if they have one), grown-ups type their PIN. A grown-up who just switched in can
  open 🔑 without typing the PIN again for 5 minutes. **Kids switch back** to the grown-up the frame rests on
  after 10 untouched minutes (🔑 → Settings: "The frame rests on" and "Kids switch back after").
  Each screen remembers its own profile.
**Themes** (🔑 → Settings): **Marauder** (parchment and ink) or **Bluey** (sunny blue and orange).
With the Marauder theme, a home with no name of its own is called **MARAUDEROS**, with the line
*"I solemnly swear that I am up to date."* Type your own in 🔑 → Home (empty = the theme's name).

- **People and roles.** *Admins* change everything. *Parents* add and change kids, tasks, rewards, lists
  and photos, and approve things. *Kids* tap their face to see their day and tick tasks. Grown-ups have a
  PIN; kids can have one too (Settings → "Kids use their PIN"). PINs keep little hands out; they are not a
  lock against people on your home network.
- **Tasks** repeat every day, on chosen weekdays, or once (a one-off stays until it's done). Each has
  points, a part of the day, and optionally "a grown-up must OK it". Ticking adds points straight away
  (or after the OK); unticking takes them back. Streaks count days where everything was done.
- **Rewards**: a kid picks one, a grown-up says yes with their PIN now or later from **Approvals**.
  With the HA module connected, HA also gets `professorhome_reward` and `professorhome_task_done` events.
- **Lists** (🔑 → Lists): to-do and shopping to start with, add as many as you like. Kids can add to the
  shopping list from their own day sheet (logged under their name). Ticked items come back as one-tap chips.
- **Log**: every change, tick, approval, reward and event, with who and when (🔑 → Log).
- **Calendars** (🔑 → Calendars to name and colour them; connect accounts in 🔑 → Connections): the frame's own calendar, plus **Google** and **Outlook** calendars,
  read and write, straight from the server (no HA). Link a calendar to a person in 👪 People so its
  events show in their colour; otherwise a name in the title ("Riya: dentist") works.
- **Photos** (🔑 → Photos): upload from any phone or computer, and/or pick **Immich** albums (🔑 → Connections). Settings →
  "Photo slideshow after N minutes" turns the frame into a photo frame when nobody's using it.
- **Floors**: two hand-drawn floors ship built in, the **Ground Floor** and the **First Floor**, each with day and
  night, the sun or moon crossing the sky and the house's shadow. The Ground Floor also draws its **doors** open
  or shut from their door sensors (main door, kitchen door, terrace sliding door), and its **appliances** at work:
  the TV glows, the heating warms, the washer and dryer spin, and the robot vacuum wanders the living room while
  it cleans. Soft **sunlight** slants in from the drawn sun through each window on the sun's side of the house while its **shutter** is open
  (shutters are `cover` entities; with none chosen the window counts as open). The First Floor's windows get sunlight too.
  Tap the washer or dryer to switch it on or off (power switches, set in 🔑 → Floors), and the TV to turn it on or off.
  Each window with a shutter has a small ⇕ handle (the terrace sliding door: tap the door): it brings up
  ▲ Up, ■ Stop and ▼ Down (`cover.open_cover` / `stop_cover` / `close_cover`), on both floors.
  **Live robot vacuum**: with the Roborock integration, the map asks Home Assistant where the robot is
  (`roborock.get_vacuum_current_position`) every few seconds while it is out, and draws it there with a dotted trail.
  Line its coordinates up with the picture once in 🔑 → Floors → Ground Floor → 🤖 Robot vacuum: park the robot,
  press 📍 Robot is here, then 🗺 Pick on map and tap the same spot; do it in 3 places far apart. Other robots work
  through any entity with a `vacuum_position` attribute (e.g. a map-extractor camera). Without calibration, or if
  the position can't be read, the robot wanders its drawn path while cleaning. The map stretches to fill
  its space; switch that off in the page designer to keep its shape. The map opens on the Ground Floor. In the
  page designer (or 🔑 → Pages) each map card can show **all floors** with buttons, **only one floor** (put two
  cards side by side for your own layout), or **every floor at once**, side by side or one above the other. Entities named `replace_me_…` are placeholders: pick the real ones in 🔑 → Floors → Ground Floor.
  **✎ Edit the map** (beside the floor buttons, grown-ups only): drag any light, motion trail, smoke alarm or
  temperature reading to where it really is, tap one to change its entity or take it off the map, and **＋ Add**
  your own lights, switches, motion, smoke, door, temperature, humidity or any other sensor; then 💾 Save. Every
  entity box (here and in 🔑) is searchable, with a filter by kind.
  Add more floors there too: upload a plan, drag to draw each room, then pick its lights, motion,
  temperature, humidity and smoke sensors.
- **Bluey theme floors**: with the Bluey theme (🔑 → PIN & theme) both built-in floors switch to their own sunny
  cartoon drawings (cream walls, wooden floors, teal tiles, a garden all round), drawn from the same plans so every
  light, door, shutter and sunbeam stays in place. `professorhome/tools/bluey-art.py` re-makes them.
  In Bluey the whole app goes round and bright (Fredoka font, coloured icon tiles), lights are ceiling lights (a lamp
  gets a floor lamp, a spotlight a spot), motion leaves paw prints, rooms have no name labels, floors get warm wood
  with patterned rugs in the living and dining area, and spells get game names
  (Lumos → Feather Wand, Nox → Magic Xylophone, Muffliato → Asparagus; set your own in 🔑 → Spells).
- **Map icons**: in 🔑 → Floors → a floor → a room, each light has its own icon picker (ceiling light, pendant,
  spotlight, floor lamp, table lamp, wall light, LED strip, bulb or candle), and so do motion (footprints, paw prints
  or nothing) and smoke (smoke puff or ceiling detector); the robot vacuum's look is under 🎨 Robot vacuum icon.
  "Theme default" follows the theme. `professorhome/tools/map-icons.py` re-makes the icon pictures.
- **Reminders & timers** card (on the Family page; add it anywhere in the page designer): tap 1, 3, 5, 10, 15 or 30 min
  (or ＋ Other) to start a timer, or ＋ Reminder for a time. Every screen shows them; when one is due every screen
  with the card rings "Time's up!" with a chime until someone taps Stop. (Browsers only play sound after the screen
  has been touched once; Fully Kiosk can allow it always.)
- **People**: a nickname (shown on their face), an emoji picked from a grid, and their own uploaded picture.
- **Admin**: open `http://<server>:8099/admin` (or 🔑 Grown-ups) and type a parent's PIN. Every parent gets every
  page, settings included. A new home starts with a starter "Admin", PIN **1234**: add yourself as a parent with
  your own PIN in 👪 People and the starter Admin goes away.
- **🔌 Connections** (🔑 → Connections) is the one page for everything the frame talks to:
  - **Home Assistant**: the address (e.g. `http://192.168.68.122:8123`) and a **long-lived access token**
    (HA → your profile → Security → Long-lived access tokens → Create token). The token is kept on the
    ProfessorHome server (`data/secrets.json`), and every screen reaches HA through the server, so no screen
    needs to sign in and no browser ever sees the token. (A screen can still sign in on its own instead.)
    Without HA the map shows a "Connect Home Assistant" note and everything else carries on.
  - **Immich** photos, **Google Calendar** and **Outlook**: steps below.

### Google Calendar (about 10 minutes, once)

Google only allows calendar access from a server with your own key, so the app uses its own free
"OAuth client" (the same way [OpenSky](https://github.com/CosmoJM/OpenSky) does it).

1. On a computer, open <https://console.cloud.google.com>, create a project (e.g. `Marauder`), search
   **Google Calendar API** and **Enable** it.
2. APIs & Services → **OAuth consent screen** → Get started: app name `Marauder`, your email,
   Audience **External**. On **Branding** add a home page and privacy link (any page, e.g. this repo) and
   `github.com` as an authorized domain. On **Audience** press **Publish app** (otherwise Google signs
   you out after 7 days).
3. **Clients** → Create client → type **Desktop app**. Copy the **Client ID** and **Client secret**.
4. On the frame or a phone: 🔑 → Connections → Google Calendar → paste both → **Get the Google sign-in** → sign in. Google
   warns "hasn't verified this app" (it's yours): Advanced → Go to Marauder, allow both permissions.
5. The browser ends on a page that can't load, starting `http://127.0.0.1:53682/`. Copy that whole
   address, paste it in step 3 on the Calendars page, and press **Finish sign-in**. Pick the calendars
   to show and **Save calendars**.

The sign-in is kept only on the server (`data/secrets.json`). It can see your calendar list and add,
change and delete events, nothing else.

### Outlook / Microsoft 365 (about 5 minutes, once)

1. Open <https://entra.microsoft.com> → App registrations → **New registration**: name `Marauder`,
   supported accounts **"Any organizational directory and personal Microsoft accounts"**, no redirect URI.
2. In the new app: **Authentication** → *Allow public client flows* → **Yes** → Save.
   Copy the **Application (client) ID** from Overview.
3. 🔑 → Connections → Outlook → paste the ID → **Get a sign-in code**. Open
   `microsoft.com/devicelogin` on any phone, type the code and sign in. The page carries on by itself.

### Immich

Immich → Account settings → **API keys** → New key. Then 🔑 → Connections → Immich: address (e.g.
`http://192.168.68.10:2283`) and the key → **Connect**, tick albums, **Save albums**. The key stays on the
server; the frame gets the pictures through the app server.

### Where things are kept

Everything lives in the server's data folder (`/data` in Docker and the add-on):
`store.json` (people, tasks, points, log, lists, events, pages), `photos/`, `uploads/` (floor plans),
`secrets.json` (Google, Outlook and Immich sign-ins, never sent to a browser), and `backups/` (a copy of
`store.json` every day for 14 days). Every screen sees changes live; if two screens save at once, both
changes are kept. 🔑 → Settings → Backup shows everything as text you can copy.

### Writing a module

Drop a file in `professorhome/app/modules/` and it appears in **🔑 → Pages → Add a module**
once listed in `PH.KNOWN_MODULES` (or load it by adding `{ type: 'my-thing' }` to a page).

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

## Install (one command)

In Home Assistant, open the **Terminal & SSH** add-on and run:

```bash
curl -fsSL https://raw.githubusercontent.com/drivingtheproject/ha-marauders-map/main/install.sh | bash
```

This is for the dashboard card. It copies the images to `config/www/marauder/`, the helpers to `config/packages/marauder_map.yaml`,
and adds `packages: !include_dir_named packages` under `homeassistant:` in `configuration.yaml`
if it isn't there yet (a dated backup of `configuration.yaml` is saved first; an existing
`packages:` line is never changed). Then:

1. **Restart** Home Assistant (Settings → System → Restart).
2. **Card** (first time only): open `http://<your-ha>:8123/local/marauder/card.yaml`, copy it all, then
   Dashboard → Edit → Add card → Manual → paste. Put it in a **Panel** view so the map fills the frame.

**Updating:** run the same command again. Images and helpers are refreshed. If you had edited
`packages/marauder_map.yaml`, your copy is kept as `marauder_map.yaml.bak-<date>` so you can
re-apply your entity IDs. Your dashboard card isn't touched.

## Files

```
marauder/                   ← standalone app: server/ (Node), app/ (the page), Dockerfile, docker-compose.yml,
                              config.yaml (Home Assistant add-on)
professorhome/app/map/           ← floorplan + every icon and overlay (also copied to config/www/marauder by install.sh)
install.sh                  ← one-command installer / updater for the dashboard card
marauders-map-card.yaml     ← the dashboard card
packages/marauder_map.yaml  ← template sensors that decide hot / cold / humid per room
repository.yaml             ← lets Home Assistant use this repo as an add-on repository
```

## What the helpers do

`packages/marauder_map.yaml` gives you `sensor.marauder_<room>_temp_mood` (hot / cold / comfortable)
and `binary_sensor.marauder_<room>_humid` for the 5 rooms with climate sensors. Thresholds
(25 °C, 18 °C, 65 %) are at the top of that file. It also adds `sensor.marauder_sky`
(`day_0`…`day_8`, `night_0`…`night_8`), which works out where the sun or moon sits on its arc from
`sun.sun`'s azimuth. Your compass puts south at the top, so the sun rises on the left (east),
crosses the strip under the title (south) and sets on the right (west). The moon makes the same trip at night.
*Why helpers?* picture-elements can only switch images on exact states, not "above 65",
so these sensors turn the readings into states the card can use.

<details><summary>Manual install (without the script)</summary>

1. Copy `professorhome/app/map` to `config/www/marauder` so you have `config/www/marauder/floorplan.jpg`.
2. Copy `packages/marauder_map.yaml` into `config/packages/`. If you don't use packages yet, add to `configuration.yaml`:
   ```yaml
   homeassistant:
     packages: !include_dir_named packages
   ```
3. Developer tools → YAML → *Check configuration* → *Restart*.
4. Dashboard → Edit → Add card → Manual → paste `marauders-map-card.yaml`.

</details>

### Placeholders to update

Search the YAML for `replace_me` and swap in your real entity IDs (a `switch.` or `light.` works
for lights). Until then lamps show faded and dashed, and footprints/glows show nothing.

| Room | Placeholder | For |
|---|---|---|
| Guest Bedroom | `binary_sensor.replace_me_guest_bedroom_motion` | footprints |
| Kid Bedroom | `binary_sensor.replace_me_kid_bedroom_motion` | footprints |
| Master Bedroom | `binary_sensor.replace_me_master_bedroom_motion` | footprints |
| Master Bedroom | `switch.replace_me_master_bedroom_light` | lamp + glow |
| Guest Bathroom | `switch.replace_me_guest_bathroom_light` | lamp + glow |
| Puja room | `switch.replace_me_puja_room_spotlight` | lamp + glow |
| Hallway | `switch.replace_me_hallway_light` | lamp + glow |
| Stairs | `switch.replace_me_stairs_light` | lamp + glow |
| Hallway | `sensor.replace_me_hallway_temperature` | temperature reading + frost/heat |
| Hallway | `sensor.replace_me_hallway_humidity` | humidity reading + fog |

Use search-and-replace: a placeholder can appear in several layers (glow and icon). Hallway temperature/humidity placeholders are also in `packages/marauder_map.yaml`.

**Check:** `switch.bathroom_light_switch_1` and `switch.bathroom_spotlight_switch_1` are placed in
the **Master Bathroom**. Move them if they're the guest bathroom's.

Live already: Hallway motion (`binary_sensor.motion_sensor_158d0001aea4b0`), all four smoke
sensors, all five temperature/humidity sensors, Guest/Kid bedroom lights. Sensors that were
"unavailable" in your export will join in once they report.

## Positions and tuning

- Everything is placed in % of the image. Click the preview map to read off `left` / `top`.
- Footprints: `rotate(Ndeg)` sets walking direction (0 up, 90 right). Keep the unique `?room`
  after each trail `.svg`: identical URLs share one animation clock in the browser.
- Ink colour: `fill="#2a1709"` inside the trail SVGs. Glow colour: the `stop-color`s in `glow-*.svg`.
- Label size: `max(12px, 1.05vw)`, tuned for the full-screen frame.
