# The screen

## Pages and the side menu

Pages are listed in a slim **side menu** on the left: an icon with its name underneath. Swipe left or right to change page.
On phones (under 700 px wide) the menu becomes a bar along the bottom that scrolls sideways.

The bottom of the menu has, for parents:

- **✎ Design**: the page designer.
- **🐶 Bluey / 📜 Marauder**: switches the theme on every screen.
- **🔊 Volume**: the volume slider.
- **🔑 Grown-ups**: the Grown-ups' Room, with a badge when something waits in Approvals.

## The page designer

Tap **✎ Design** (parents). The page you are on gets tools:

- **＋ Add here** in each box opens a picker of cards.
- On each card: **⚙** (its settings), **↑ ↓** (order), **⇄** (next box) and **✕**.
- **＋ New page** asks for a name, an icon, a layout and who can see it.
- **⚙ This page** changes those later, moves the page in the menu, or deletes it.
- Nothing is kept until **Save**, and the save goes in the log.

Layouts include a big left area with a side column, a top bar with main and side, one column, and three columns.
🔑 → 🗂 **Pages** has the same as a form.

## Who sees which page: 🧭 Sidebar menu

🔑 → 🧭 **Sidebar menu** is a grid of every page against every person, parents and kids alike.
Tick what each person sees in their side menu, so kids only see what's meant for them.

- **All** under a name resets that person to every page.
- **Pages shown** at the bottom counts each person's pages. Saving is refused if someone would have none.
- Ticking a page that a page's own "who can see it" setting blocks adds that person to it.
- The 🔑 Grown-ups button always stays for parents.

A page's own "who can see it" (in the designer or 🗂 Pages) still works too: tick roles or people, and nothing ticked means everyone.

## Themes

**Marauder** (default): parchment and ink. A home with no name of its own is called **MARAUDEROS**, with the motto
*"I solemnly swear that I am up to date."* **Bluey**: round and bright, with the Fredoka font, coloured icon tiles and cartoon pup avatars.
Switch from the side menu or 🔑 → 🔐 PIN & theme.

## Night screen

🔑 → 🌙 **Night & bedtime** → Night screen.

- **From / until** (22:00 to 06:30 by default). After **Sleep after** untouched minutes the frame shows a dim clock (or black).
  The clock creeps around a little so nothing burns into the panel.
- A touch wakes it. So do the **motion sensors** you pick (Home Assistant), for **Motion keeps it awake for** minutes.
- **Dim the pages at night when awake.**
- **Turn the screen off too**: with Fully Kiosk's JavaScript Interface, the backlight goes off as well.
- **Sleep in the day too**: after this many minutes with no motion.

**💤 Sleep** (side menu, everyone): puts this screen to sleep now. On the ProfessorHome Kiosk app (or Fully) the backlight
goes off; set the kiosk's *Screen off mode* to **Dim** so a tap wakes it (the **Power** mode locks Android and only the
power button or `screenOn` wakes it). In a normal browser it shows the black night screen; a tap wakes it.

The same tab has the kids' **quiet times** (see [Family](family.md#quiet-times)).

## Sound and volume

Timers, reminders and alerts all play through one volume.

- **🔊 Volume** in the side menu (parents): drag the slider. Each step plays a short pip at that level, a higher note
  when louder. Tap the speaker icon to mute or unmute. At night it changes the night volume.
- 🔑 → 🔊 **Sound**: the volume, **Quieter at night** with its own slider (same hours as the night screen),
  **Also set the frame's own speaker volume (Fully Kiosk)**, **🔔 Test sound**, and **This screen plays sounds with**
  (Web Audio, or Media player for screens that stay silent with Web Audio; kept per screen). A status line shows what this screen's sound is doing.

On the frame with Fully Kiosk's **JavaScript Interface** on, the slider sets the device's real media volume
(`fully.setAudioVolume`). On other screens it makes the app's own sounds louder or softer.
Browsers only play sound once the screen has been touched after loading. In Fully, **Autoplay Audio** lifts that.

## Alerts

🔑 → 🚨 **Alerts**: every smoke, gas, carbon monoxide and leak sensor raises a full-screen warning on every screen,
with a sound, until someone taps OK. This is on by default. Add doorbells and any other sensor, each with an optional
**camera** whose live picture shows in the alert. A night screen wakes up for an alert. Needs Home Assistant.

## Photo slideshow

⚙️ Settings → **Photo slideshow after N minutes**: the frame becomes a photo frame when nobody's using it. A touch brings the page back.
⚙️ Settings → **Back to the first page after N seconds** returns to the first page.

## Phones and tablets

Any device can open the same address. Upright or small screens stack a page's boxes into one scrolling column,
and the map keeps a sensible shape. Phones get the menu as a bottom bar.
