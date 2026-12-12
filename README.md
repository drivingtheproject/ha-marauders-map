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

`www/marauder-app/` is a small web app that talks to Home Assistant directly over its
WebSocket API. State changes are pushed live, so there's no dashboard, no polling and no HACS.
It is plain JavaScript and CSS (no framework, no build step) and runs on the frame's Chrome 106 WebView.

It has pages you swipe between (or tap at the bottom), and returns to the map after 2 idle minutes:

| Page | Modules |
|---|---|
| **The Map** | `marauders-map` (everything in the table above), `clock`, `family` (compact), `calendar` |
| **Family** | `family` (who's home, points), `chores` (one to-do list per person, ticking earns points), `rewards` |
| **Lists** | `todo` for your to-do list, `todo` for the shopping list, `calendar` (2 weeks) |

**Open it:** `http://192.168.68.122:8123/local/marauder-app/index.html` (set this as Fully's Start URL).
The first time, press **Sign in with Home Assistant** and log in. The app keeps its login in the
browser and refreshes it by itself. You can paste a long-lived token instead. The token is never written
to a file: anything in `config/www` can be read by anyone on your network without a password.

**Try it without HA:** add `?mock` to the address. You get pretend data and a ✦ Demo button
(bottom left) to switch day/night, heat, cold, fog, motion and smoke.

**Sign out or change server:** add `?setup` to the address.

### Settings: `www/marauder-app/config.js`

The installer creates it once from `config.example.js` and never overwrites it. It holds the pages,
which modules go where, room → entity mapping for the map, thresholds (25 °C / 18 °C / 65 %), calendars,
to-do lists and rewards. The HA template helpers in `packages/` are **not** needed by the app.
After editing, reload the page (Fully: menu → Reload).

### What to create in Home Assistant

| For | Create | Default entity |
|---|---|---|
| Family | People (Settings → People). Every `person.*` shows up unless you list members in config | `person.<name>` |
| Points | Nothing. On the Family page, tap a person with "Set up points" and the app creates the helper | `input_number.<name>_points` |
| Chores | A **Local To-do** list per person called "<Name> chores". Put points in the name: `Make your bed (+5)` | `todo.<name>_chores` |
| To-do | A Local To-do list called "Tasks" | `todo.tasks` |
| Shopping | The Shopping List integration | `todo.shopping_list` |
| Calendar | Any calendar integration (Google, Local, CalDAV). All `calendar.*` are shown unless you list some | |

Chores are unticked again after midnight (`resetDaily`), and ticking earns points straight into the
person's `input_number` (unticking takes them back). Rewards spend points. Each redemption fires a
`marauder_reward` event (`member`, `reward`, `cost`) you can use in an automation, for example to
send a phone notification. Tap a person on the Family page to give or take points by hand.

### Writing a module

Drop a file in `www/marauder-app/modules/` and add `{ type: 'my-thing', area: 'side' }` to a page
in `config.js`. The app loads `modules/<type>.js` by itself.

```js
MM.register('my-thing', {
  create: function (el, cfg, ctx) {          // el: your box; cfg: your config entry
    var t = MM.util.el('div', 'mm-title', cfg.title || 'Outside');
    el.appendChild(t);
    function draw() { t.textContent = MM.util.fmtNum(ctx.state(cfg.entity)); }
    draw();
    return {
      update: function (changed) {           // entity IDs that just changed
        if (changed.indexOf(cfg.entity) >= 0) draw();
      }
    };
  }
});
```

`ctx` gives you `state(id)`, `states`, `call(domain, service, data, target)`, `conn.send({...})` for any
WebSocket command, `conn.fetchJSON('/api/...')` for REST, `members()`, `toast(msg)` and
`ask(title, text, choices)`. `MM.watchTodo(ctx, 'todo.x', cb)` gives live to-do items.
Set `card: false` in the definition for a module without the parchment frame (like the map).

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
