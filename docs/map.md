# The House Map

The House Map card (it used to be called the Marauder's Map; its type is still `marauders-map`, so saved pages keep working) draws the house and brings it to life from Home Assistant.
Two floors ship built in, the **Ground Floor** and the **First Floor**, each drawn by hand in both themes.
You can add your own floors from any floor-plan picture.

The map always opens on the Ground Floor. The floor buttons, spells and status chips sit in a bar **above** the map,
never over walls or doors.

## Characters and plants

The House Map has the same animals and plants as the [Floor map builder](floor-map-builder.md). Tap **✎** on the map, then:

- **🦉 Characters**: pick the sun, moon, owl, bird, butterfly, bee, ladybug, dog, cat, hippogriff or your own animated picture,
  then click (or tap) the map point by point where it goes and tap **✓ Done**. Tap a character to set when it shows (day, night, or
  when an entity is on), how fast it goes, what it does at the end of its path, how long it stays hidden between runs, and how it moves.
- **🌻 Plants**: pick one; it appears in the middle. Drag it to where it grows and choose how it grows.

Drag a character to move its whole path, or drag the dots to change it. Only a click (left button, or a tap) adds a path point, so dragging a character, plant or dot never adds one, even while you are drawing. **↶ Undo** takes the last point off. **💾 Save** keeps them, per floor.
They come from the Floor map builder module, so it must be on in 🔑 → 📦 Modules (it is, unless you turned it off).

## Pictures for each theme, and when it is night

**Each theme has its own set of floors.** 🔑 → 🏠 Floors → **🎨 Floors for each theme**: tick the floors each theme shows
(for example the Marauder theme shows Ground Floor and First Floor, the Bluey theme shows Ground Floor and a Garden floor you
added). A floor not ticked in any theme shows in every theme. Add as many floors as you like with **+ Add a floor**.
The Floor map (your own) card does the same: ✎ → ⚙ Floor → *Shown in these themes*.

Each floor can show a different picture in each theme, by day and by night: 🔑 → 🏠 Floors → open a floor →
**🖼 Pictures for each theme**. Pick one of the pictures that ship with the app (parchment or cartoon, either floor) or
upload your own. *Standard* is the picture the floor comes with. Rooms, lights and sensors stay where they are, so pick a
picture of the same floor.

The night picture (with the stars, the owl and the moon) shows when **🌗 Day and night** says it is night
(🔑 → 🏠 Floors, below the list). The choices:

- **The sun** (Home Assistant's `sun.sun`, the old way and still the default).
- **A sensor or switch of mine**: any entity, for example an `input_boolean.night_mode`, a bedtime schedule, a dark-outside
  sensor or the hall light. Night while it is on (or true, home, open, night), or while it has the state you type.
  Tick *the other way round* for night while it is **not** like that.
- **Always the day picture** or **always the night picture**.

Each floor can have its own rule too (open the floor → 🌗 Day and night for this floor). The Floor map (your own) card
follows the house rule as well. Sunbeams through the windows only shine while the day picture is showing.

## When the map opens

A pen inks in the walls with a slightly shaky line, the drawing seeps in behind it, then the colours arrive and the
lights pop in. Switching floors wipes the old one away first. **✒** draws it again; a tap skips to the end. Turn it off with the
map card's setting "Ink the map in when it opens". Screens set to "reduce motion" skip it.

## What it shows

| On the map | When | From Home Assistant |
|---|---|---|
| A light icon and a warm glow in the room | A light is on | `light.` or `switch.` |
| Footprints walking in (paw prints in Bluey) | Motion | `binary_sensor` motion |
| Fog with wisps | Humidity above 65 % | Humidity sensor |
| Ember glow and heat lines | Above 25 °C | Temperature sensor |
| Frost and snowflakes | Below 18 °C | Temperature sensor |
| Temperature and humidity, in ink | Always | The same sensors |
| A smoke cloud that turns red and pulses | Smoke | Smoke `binary_sensor` |
| Doors drawn open or shut | Door open | Door sensors (main door, kitchen, terrace sliding door) |
| Soft sunbeams through the windows | The sun is on that side and the shutter is open | `sun.sun` and `cover.` shutters |
| The sun or moon crossing the sky, and the house's shadow | All day and night | `sun.sun` |
| Night map, stars and night visitors | After sunset | `sun.sun` |
| The TV glows, the heating warms, the washer and dryer spin | They are on | Their entities or power switches |
| Bin and energy chips, faces of who's home | Optional | Bins, energy and person entities |

A light that Home Assistant can't reach shows dashed with a **?**.

Rules from the drawing: the terrace sliding door opens right to left; foyer motion walks from the main door to the hallway;
the foyer light lights only the stairs; a corner lamp glows only its corner.

## Tap to control

- **Lights**: tap to switch on or off.
- **Shutters**: every window with a shutter has a small ⇕ handle on the wall to its right (for the terrace sliding door and the small kitchen door on the east wall, tap the door or its ⇕ handle).
  It opens **▲ Up · ■ Stop · ▼ Down**.
- **TV**: tap to switch on or off. **Washer and dryer**: tap to switch their power switch.
- **Robot vacuum and dock**: tap either one for its panel (below).
- **Spells**: buttons in the bar that run a Home Assistant scene, script or automation, e.g. *Lumos* (lights on) or *Nox* (all off).
  Casting shows a golden ring, sends the event `professorhome_spell` and goes in the log. Set them in 🔑 → 🪄 Spells.
  When the bar is too narrow, the spells shrink to round icons so the map keeps its space. Hover (or long-press on a touch screen) to see the full name.
  In Bluey they get game names (Lumos → Feather Wand, Nox → Magic Xylophone, Muffliato → Asparagus).

## Robot vacuum and dock (Roborock)

The robot's dock stands on the living room's north wall. The dock shows its state:

| Dock shows | Meaning (Roborock entity) |
|---|---|
| 💧 | Clean water tank needs filling (`binary_sensor.<robot>_clean_water_box`, `_water_shortage`) |
| 🪣 | Dirty water tank needs emptying (`binary_sensor.<robot>_dirty_water_box`) |
| 〰️ | Mop drying (`binary_sensor.<robot>_mop_drying_status`) |
| ⚠️ | Dock error (`sensor.<robot>_dock_error`) |
| 🔋 % | Battery |

The app finds these entities by the robot's name. Check or change them in 🔑 → 🏠 Floors → Ground Floor → 🏠 Dock station.
(The app assumes a tank sensor that is **on** means there's a problem.)

Tap the robot or the dock for its panel: status, battery, tanks, mop, care hours (filter, brushes, sensors), and buttons
**▶️ Clean / ⏸ Pause**, **🏠 Go home**, **🔔 Find it** and **🔧 Resolve dock error**.

**Live position.** Roborock has no position sensor, so while the robot is out the map asks Home Assistant
(`roborock.get_vacuum_current_position`) every few seconds and draws it there with a dotted trail.
To line its coordinates up with the drawing, go to 🔑 → Floors → Ground Floor → 🤖 Robot vacuum. Park the robot,
press **📍 Robot is here**, then **🗺 Pick on map** and tap the same spot. Do this in 3 places far apart.
Without this, the robot follows a drawn path while it cleans.

The robot drives **under** the breakfast bar, the dining table and the sofa: the furniture is drawn on top of it.

## Night visitors

| Theme | Floor | At night | In the day |
|---|---|---|---|
| Marauder | Ground Floor | A bat flies over, then a black cat strolls along the terrace, sits, and walks on | – |
| Marauder | First Floor | A bat flies over | – |
| Bluey | Both | Shooting stars | – |
| Bluey | Ground Floor | Mr Cottonsocks, a chubby plush tabby, waddles along the terrace | Gecky, a small purple gecko, scurries along the terrace |

## ✎ Edit the map

Grown-ups tap **✎** in the map bar (it asks for a PIN). Then you can:

- **Drag** any light, motion trail, smoke alarm or temperature reading to where it really is.
- **Tap** one to change its entity, reset it, or take it off the map.
- **Add** from the toolbar: 💡 light, 🔌 switch, 👣 motion, 🔥 smoke, 🚪 door, 🌡 temperature, 💧 humidity or 📟 any sensor. **Drag** a tool onto the map and drop it where the device is, then pick its entity. Or tap a tool: it lands in the middle, and you drag it into place.
- **📋 On this floor** lists every device and sensor on the floor with its entity: ✎ to change one, 🗑 to take it off the map.
- **💾 Save** or **Cancel**.

Doors, shutters and appliances are part of the drawing and can't be moved.
Every entity box is searchable, with chips to filter by kind.

## 🔑 → 🏠 Floors

- Each built-in floor's rooms: lights (each with its own icon), motion, temperature, humidity and smoke.
  Entities named `replace_me_…` are placeholders: pick your real ones.
- Ground Floor: doors, shutters (`cover.`), the TV, heating, washer and dryer (and their power switches), the robot vacuum, the dock.
- **Icons**: per light (ceiling light, pendant, spotlight, floor lamp, table lamp, wall light, LED strip, bulb, candle),
  per motion (footprints, paw prints, nothing), per smoke alarm (smoke cloud, ceiling detector) and the robot's look.
  "Theme default" follows the theme.
- **Add a floor**: upload a plan picture, drag to draw each room, then pick its sensors.

## The map card's settings

In the page designer (⚙ on the card) or 🔑 → 🗂 Pages:

| Setting | What |
|---|---|
| Floor | All floors with buttons, or only one floor (put two cards side by side for your own layout) |
| All floors at once | Every floor together, side by side or one above the other |
| Follow motion | Switch to the floor where someone moves |
| Hot / cold / humid | Thresholds for heat, frost and fog (25 °C, 18 °C, 65 % by default) |
| Stretch | On (default): the map fills its space. Off: keeps the drawing's shape |
| Ink | Ink the map in when it opens |
| Spells | Show the spell buttons |
| People | Faces of who's home (or minutes to home) in the bar |
| Energy | A ⚡ chip with the power used now (a sensor in W or kW) |
| Editable | Show the ✎ button |

## Themes

- **Marauder**: parchment, ink, candles for lights and footprints.
- **Bluey**: bright cartoon floors with wooden boards, rugs only in the living and dining area, ceiling-light icons,
  blue paw prints and no room names. At night it turns purple and pink, with paper lanterns.

Switch the theme with the 🐶 Bluey / 📜 Marauder button in the side menu (parents) or 🔑 → 🔐 PIN & theme. It changes every screen.

## Remaking the pictures

The map art is made once by scripts in `professorhome/tools/` (see [Developers](developers.md)):
`ink-trace.sh` (the ink-in drawings), `bluey-art.py` (the Bluey floors), `map-icons.py` (icons), `paint-out.py`.
