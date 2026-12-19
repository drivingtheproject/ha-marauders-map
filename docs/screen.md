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
- **Turn the screen off too**: on the frame's ProfessorHome kiosk app the backlight goes off as well, and a tap or motion turns it back on. Fully Kiosk with its JavaScript Interface on works too. In a plain browser it only shows the night screen.
- **Sleep in the day too**: after this many minutes with no motion.

**💤 Sleep** (side menu, everyone): puts this screen to sleep now. On the ProfessorHome Kiosk app (or Fully) the backlight
goes off and a tap wakes it (kiosk 1.6.0 or later; older kiosks need *Screen off mode* set to **Dim** for that). In a normal
browser it shows the black night screen; a tap wakes it.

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
The doorbell with a live camera and an unlock button has its own place: see [Doorbell](#doorbell).

## Doorbell

🔑 → ✨ **Wall features → Doorbell and front door**: pick the doorbell (a binary sensor, an event entity or any sensor that
turns on), its camera and, if you like, the door lock. When it rings, every screen shows the camera **live** (MJPEG; if that
fails, a new picture every 2 seconds) with **🔓 Unlock the door** (or **🚪 Open the door** for openers and buzzers). Unlocking
asks for a grown-up's PIN unless you turn that off; after unlocking the button becomes **🔒 Lock it again**. It can also say
"Someone is at the front door" out loud, and closes by itself after 90 seconds. Home Assistant gets `professorhome_door`
(`action`, `door`, `by`) and the 📜 Log says who opened it. Needs Home Assistant.

When the screen has no sign-in of its own and uses the token kept on the app server (🔌 Connections), the camera
comes through the app server (`/api/hass/camera/<camera>`), so it also works on the https address.

## Photo screensaver

🔑 → ✨ **Wall features → Photo screensaver**: after N minutes untouched the frame becomes a photo frame: Immich albums
(pick which ones, or none for the ones in 🔌 Connections), the photos uploaded in 🖼 Photos, or **on this day** in earlier
years. It shows the time and the weather (set the home's place in 🏡 Home) and slowly zooms each photo. A touch brings the page back.

**At night it goes dark**: with the 🌙 night screen on, it hands over to it (dim clock or black, motion wake, screen off);
otherwise it turns black between the night hours, or between its own hours. "Never dark" keeps the photos all night.
⚙️ Settings → **Back to the first page after N seconds** returns to the first page.

## Morning briefing

🔑 → ✨ **Wall features → Morning briefing**: the first time the frame wakes up between, say, 6 and 10 (a touch, motion
from the night screen's sensors, or the night screen ending) it shows **the day**: the weather, today's calendar, each
kid's tasks and streak, the bins, new messages and birthdays, and reads it out. Once a day on each screen.
Choose what it tells, how long it stays, and whether it waits for someone to be about or shows at the start time.
The voice is Home Assistant's text-to-speech when it is connected (the voice assistant need not be on), otherwise the
screen's own voice, if the browser has one. The **Morning briefing** card shows the same on a page, with **🔊 Read it to me**.

## Bin night

🔑 → ✨ **Wall features → Bin night reminder**: the evening before collection (from 7 pm, or your time) and first thing that
morning, every screen asks for the bins to go out, with a chime and, if you like, out loud. **✅ They're out** stops it on
every screen and goes in the log; **Remind me in 30 min** asks again later. The Bin day card has the same button.

### Bin days from a calendar

🔑 → 🗑 **Bins → 📅 Bin calendar** takes the collection days from a calendar instead of a fixed weekday:

- **An .ics file**: download it from the council's bin collection page (e.g. Abfall+ "Abfuhrtermine" export) and upload it.
  Upload next year's file when it comes out.
- **An .ics link** (https:// or webcal://): the app server fetches it every 3 hours, so changes arrive by themselves.
- **A Google or Outlook calendar** signed in in 🔌 Connections: one with an event per collection and the bin in its title.

**🔎 Check the calendar** lists every title in it ("Restmüll 2-/4-Radbehälter 14-täglich", "Biomüll …", "Glasbox" …) with
how often and when next. **+ Add as a bin** (or **Add all**) makes a bin from a title with a short name, icon and colour;
remove the ones you never put out and **Save bins**. A bin set to **From the bin calendar** goes on every day whose event
title contains its name, or any of the words you give it (comma between), so one event like "Recycling and food waste"
counts for both bins. Bins can mix: some from the calendar, some on a weekday rule, some from Home Assistant.

## Phones and tablets

Any device can open the same address. Upright or small screens stack a page's boxes into one scrolling column,
and the map keeps a sensible shape. Phones get the menu as a bottom bar.
