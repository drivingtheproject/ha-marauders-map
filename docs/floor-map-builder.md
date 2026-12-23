# Floor map builder

The **Floor map (your own)** card is the house map for any home. The Marauder's Map is drawn for one house;
this one starts from your pictures, and everything on it is placed by tapping and dragging. It is a module package
(`professorhome/app/modules/floorplan`), so it can be turned off in 🔑 → 📦 Modules, and updated or replaced like any other.

## Put it on a page

**✎ Design** in the side menu → **＋** in a box → **Floor map (your own)**. Its ⚙ settings:

- **Which floor**: all floors (with tabs to switch), or always the same one (for a second card next to it).
- **Picture**: keep its shape, or stretch to fill the box.

Before you make your own, it shows an example floor (lights, an owl at night, a dog, butterflies, a hippogriff, growing plants).

## Make your home

Tap **✎** on the map and give a grown-up PIN. The map opens full screen with a toolbar:

| | |
|---|---|
| **Floor list · ⚙ Floor · ＋ Floor** | Switch floors, add one. ⚙ Floor: its name, the **day picture**, an optional **night picture**, move it up, delete it. Or start from a picture that comes with the app |
| **＋ Device** | A Home Assistant thing on the map (see below) |
| **＋ Character** | Sun, moon, owl, bird, butterfly, bee, ladybug, dog, cat, hippogriff, or your own |
| **＋ Plant** | Sunflower, tulip, rose, fern, tree, cactus, or your own picture |
| **🌤 Sky & weather** | Stars, fireflies, clouds, sunrise and sunset glow, how dark the night is, a weather entity for rain, snow and fog |
| **🌙 Show night / ☀️ Show day** | See the other half of the day while you edit |
| **Save · Cancel** | Nothing is kept until you Save. Every screen gets the change at once |

Drag anything to move it. Tap it to change it or delete it.

**Pictures**: any picture works: a drawing, the estate agent's plan, a photo from above, a kid's drawing. Big photos are made
smaller (2400 px) so the frame stays quick. If there is no night picture, the day picture is darkened at night. Make the day
and night pictures the same size so they line up.

## Devices

| Kind | On the map | Tap |
|---|---|---|
| 💡 Light | Glows around itself when on: choose how far and the colour (colour bulbs use their own colour, dimmed bulbs glow less) | On / off |
| 🔌 Switch / plug | Lit when on | On / off |
| 👣 Motion / presence | Ripples while it sees someone | Shows its state |
| 🚪 Door / window | Glows and says *open* | Shows its state |
| 🌡 Reading | The value with its unit (temperature, humidity, power, anything) | Shows its state |
| 🔥 Smoke / leak alarm | Shakes with a big red ripple | Shows its state |
| ✨ Scene or script | A button | Runs it |

Each has an optional name on the map, its own emoji, and a size.

## Characters

Pick one, then **click (or tap) the map point by point** where it goes (dragging moves things and never adds a point; **↶ Undo point** takes the last one off) and tap **✓ Done**. Then set:

- **When it is on the map**: always, in the day, at night, or **when an entity is on** (the dog runs out when the garden
  motion sensor sees someone; the owl comes when the porch light is on).
- **How it moves**: along its path, or **with the time of day**. The sun and moon do that: they rise at the first point
  of their path, are at the middle at midday (or midnight) and set at the last. Draw their path across the sky.
- **Seconds for the path**, and **at the end**: start again, go there and back, or go round to the start.
- **Rest when it stops (seconds)**: it stands still at the end of its path (at both ends when it goes there and back) and does
  something else: the dog and cat sit, the owl, bird and bee fold their wings, the butterfly opens and closes its wings slowly.
  0 means it never stops.
- **Hidden between runs (minutes)**: after each run it fades away and stays hidden this long, then comes back (like the cat on the terrace). 0 keeps it on the map all the time.
- **Movement**: glide, fly (rise and dip), flutter, walk (little steps), hop. **Lean into turns** suits creatures seen from above, like the ladybug.
- **Size** and a **name**.

Characters turn to face the way they go. Drag the dots to change the path (double-tap a dot to take it out), or drag the
character to move the whole path. Paths may start and end outside the picture, so a bird flies in and out.

**Your own characters**: ＋ Character → **Your own**. An animated GIF, animated WebP or animated SVG plays as it is.
A **sprite sheet** (all the frames side by side in one PNG) works too: set how many frames and how many a second.
Draw it facing **right**; it is mirrored when it goes left. Pictures with see-through parts stay see-through.
While it rests, your own character stops at its first frame, so make that one a standing pose.

## Plants

A plant grows from the ground: the stem draws up, the leaves open, then it flowers. Its foot is the bottom of the plant,
so drag that to the ground. **Growing**:

- **Grow once, then stay**: every time the map opens.
- **Grow, bloom, fade, again**: over and over (set the seconds).
- **Grow through the day**: a seedling at sunrise, full grown at sunset, and full all night.

Plants sway in the breeze unless you turn it off. Your own picture grows up from its bottom edge.

## Day and night

Day and night follow Home Assistant's `sun.sun`. Without Home Assistant they follow the sun times for the home's place
(🔑 → 🏡 Home), or 7:00 to 19:00 if there is no place. The night picture fades in, the night tint darkens it, and stars and
fireflies come out. Rain, snow and fog come from the weather entity in 🌤 Sky & weather (any `weather.*` entity).

## Sharing your map with others

The floors are kept in the app's data (`config.homeMaps`), so 🔑 → 💾 Backup has them. To share a whole way of drawing
homes (new characters, new plants, new devices), make a module package: see [Developers → Writing a module](developers.md).
