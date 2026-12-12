# Marauder's Map: The First Floor (Home Assistant)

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

## Standalone app (made for the frame)

`www/marauder-app/` is a family wall app that talks to Home Assistant directly over its WebSocket
API. Changes arrive live, so there's no dashboard, no polling and no HACS. It's plain JavaScript and CSS
with no framework and no build step, and it runs on the frame's Chrome 106 WebView at 1920×1080.

**Open it:** `http://192.168.68.122:8123/local/marauder-app/index.html` (use this as Fully's Start URL;
phones and laptops can open the same address). The first time, press **Sign in with Home Assistant**.
Use an HA **admin** login so every screen shares the same family data (see *Where things are kept*).

**Try it without HA:** add `?mock` (add `&reset` to start the demo over). The demo PIN is `1234`.
**Sign out or change server:** `?setup`. **Open the admin pages directly:** `?admin`.

### What's in it

| Page (default) | Modules |
|---|---|
| **The Map** | `marauders-map` (every floor, with tabs to switch), `clock`, `family` (small), `calendar` (small list) |
| **Family** | `family` (progress ring, points and streak per person), `tasks` (today, by morning/afternoon/evening), `rewards` |
| **Calendar** | `calendar`: day / week / month / list, a colour per person, filter chips, **+ Event** on the frame |
| **Lists** | `todo` (to-do), `todo` (shopping, with "buy again" chips), `photos` (album slideshow) |

Pages, layouts and which modules sit where are all changed in **🔑 → Pages**. A box can hold any number of modules.

- **People and roles.** *Admins* change everything. *Parents* add and change kids, tasks, rewards, and
  approve things. *Kids* tap their face to see their day and tick tasks. Grown-ups have a PIN; kids can
  have one too (Settings → "Kids use their PIN"). PINs keep little hands out; the HA login is the real lock.
- **Tasks** repeat every day, on chosen weekdays, or once (a one-off stays until it's done). Each has
  points, a part of the day, and optionally "a grown-up must OK it". Ticking adds points straight away
  (or after the OK); unticking takes them back. Streaks count days where everything was done.
- **Rewards**: a kid picks one, a grown-up says yes with their PIN now or later from **Approvals**.
  HA gets a `marauder_reward` event (and `marauder_task_done` for tasks) for your own automations.
- **Shopping**: anyone can add on the Lists page; kids can also add from their own day sheet
  (logged under their name). Ticked items come back as one-tap chips.
- **Log**: every change, tick, approval and reward, with who and when (🔑 → Log).
- **Floors**: the hand-drawn First Floor ships built in. Add more floors in 🔑 → Floors: upload a plan
  (kept by HA's image store), drag to draw each room, then pick its lights, motion, temperature,
  humidity and smoke sensors. Lights glow, fog/heat/frost and footprints work on every floor. The map
  shows a dot on a floor's tab when someone is moving there, and follows them when nobody is touching the screen.
- **Calendar and Google**: add HA's **Google Calendar** integration; its calendars appear here and
  events added on the frame go to Google (and back). Give each person their own calendars on their
  profile so their events show in their colour; otherwise a name in the title ("Riya: dentist") works.
- **Photos**: a slideshow from an HA media folder (Media → Local media, or Immich/Google Photos
  integrations). Settings → "Photo slideshow after N minutes" turns the frame into a photo frame when idle.

### Where things are kept

People, tasks, rewards, pages, floors, points and the log are saved **inside Home Assistant**
(`frontend/set_system_data`, which ends up in `.storage` and in HA backups). Every screen signed in
to the same HA sees the same thing. Writing needs an HA admin login; with a non-admin login the app
falls back to that user's own storage. 🔑 → Settings → Backup shows everything as text you can copy.

`www/marauder-app/config.js` is only read once, for the HA address and house name before anything
has been saved. Never put an access token in it: everything in `config/www` is readable without a login.

### Writing a module

Drop a file in `www/marauder-app/modules/` and it appears in **🔑 → Pages → Add a module**
once listed in `MM.KNOWN_MODULES` (or load it by adding `{ type: 'my-thing' }` to a page).

```js
MM.register('my-thing', {
  label: 'Outside temperature',
  options: [{ key: 'entity', label: 'Sensor', type: 'entity', domain: 'sensor' }],  // the admin form
  create: function (el, cfg, ctx) {
    var t = MM.util.el('div', 'mm-clock-time');
    el.appendChild(t);
    function draw() { t.textContent = MM.util.fmtNum(ctx.state(cfg.entity)); }
    draw();
    return { update: function (changed) { if (changed.indexOf(cfg.entity) >= 0) draw(); } };
  }
});
```

`ctx` has `state(id)`, `states`, `call(domain, service, data, target)`, `conn.send({...})` for any WebSocket
command, `conn.fetchJSON('/api/...')`, `store` (the shared family data; `store.edit(kind, fn, log)`),
`onData(fn)`, `every(fn, ms)`, `toast`, `ask`. `MM.family` has people, avatars, rings and the PIN pad.

## Install (one command)

In Home Assistant, open the **Terminal & SSH** add-on and run:

```bash
curl -fsSL https://raw.githubusercontent.com/drivingtheproject/ha-marauders-map/main/install.sh | bash
```

It copies the images to `config/www/marauder/`, the standalone app to `config/www/marauder-app/` (keeping your `config.js`), the helpers to `config/packages/marauder_map.yaml`,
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
www/marauder-app/           ← standalone app (index.html, core/, modules/, config.example.js)
install.sh                  ← one-command installer / updater
marauders-map-card.yaml     ← the dashboard card
packages/marauder_map.yaml  ← template sensors that decide hot / cold / humid per room
www/marauder/               ← floorplan + every icon and overlay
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

1. Copy `www/marauder` into `config/www/` so you have `config/www/marauder/floorplan.jpg`.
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
