# The Marauder's Map card for Home Assistant (the original)

This is the older, simpler map: a Home Assistant dashboard card. It shows only the First Floor and has no app around it. The ProfessorHome app (see the [README](../README.md)) has everything this card has and more. Use the card if you only want the map inside a Home Assistant dashboard.

## What it shows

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
professorhome/              ← the ProfessorHome app (see the README)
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
