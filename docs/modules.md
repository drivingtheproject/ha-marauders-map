# Cards (modules)

A page is made of cards. Add, move and set them up with **✎ Design** in the side menu (see [The screen](screen.md)),
or in 🔑 → 🗂 Pages. Every card has ⚙ settings; most have a **Title**.
Cards marked **HA** need Home Assistant. Everything else works without it.

**Turning cards on and off, and adding new ones:** 🔑 → 📦 Modules. Turn off what your home doesn't use (it is then not
loaded on any screen, and not in the card picker). Add new modules from the marketplace, from a link, from a .zip, or by copying
a module's folder into `modules/` in the app's data folder (on a Synology: the folder you gave the container as `/data`), then
**Look again** and turn it on. Modules you add are off until you turn them on, because they run on every screen; only add ones
from people you trust. Writing your own: [Developers → Writing a module](developers.md).

## Home and map

| Card | What it does | Settings |
|---|---|---|
| **House Map** · HA | The living house map (was the Marauder's Map): day and night pictures per theme, night from the sun or any sensor. See [The House Map](map.md) | Floor, all floors at once, follow motion, thresholds, stretch, ink-in, spells, people, energy, ✎ |
| **Floor map (your own)** | Any home on any picture: floors with day and night pictures, lights that glow, sensors, animals that walk the paths you draw, plants that grow, sun, moon and weather. A module package. See [Floor map builder](floor-map-builder.md) | Which floor (or all with tabs), keep shape or stretch, ✎ |
| **Clock** | Time, date, next sunrise or sunset | Show seconds |
| **Voice assistant** · HA | A big 🎙 talk button, what the assistant is doing and its last answer, example questions. See [Voice assistant](assistant.md) | Hide the example questions |
| **Who's home** · HA | Everyone's face, home or where they are, and minutes until home (travel-time sensor in 👪 People) | One small row |
| **Energy today** · HA | Power now, the solar share, today's kWh used and solar made, cost, home battery, and a line of the last hours. Sensors left empty come from 🔑 → ✨ Wall features → Energy | Power, solar, today, cost, solar made today, battery sensors; watts that count as a lot |
| **Morning briefing** | The day at a glance: weather, calendar, kids' tasks, bins, messages, birthdays, with **🔊 Read it to me** and full screen. The automatic morning pop-up is in ✨ Wall features | – |
| **Leaving home** · HA | What's still open, on or unlocked (doors, windows, lights, locks, garage, TV, robot). **All off** turns off the lights and the TV | Leave out, a script to run too, also lock the locks |
| **Bin day** | The next collections. The evening before and that morning, the bins to put out light up (on the map too). Set in 🔑 → 🗑 Bins: a bin calendar (.ics file or link, Google or Outlook), a weekday and every how many weeks, or a waste-collection sensor | How many to show |
| **Guest card** | The Wi-Fi as a QR code, the house rules and the door code (behind a grown-up PIN). **Show a guest** fills the screen and closes itself. Set in 🔑 → 🛎 Guests | Small card |

## Family and kids

| Card | What it does | Settings |
|---|---|---|
| **Family board** | A progress ring per person for today's tasks, points, streak and who's home. Tap someone to open their day | Show (everyone / kids / grown-ups), small |
| **Today's tasks** | A column per person, by morning, afternoon and evening. Tick to earn points | Show (kids / everyone) |
| **Rewards** | Spend points. A parent OKs with their PIN. A kid sees how far each reward is | – |
| **Chore streaks** | Each kid's days in a row with every task done, their best, the last two weeks, the next streak bonus | Days to show |
| **Routines** | Morning or bedtime picture cards per kid, built from that part of the day's tasks | Which routine (auto: morning before noon, bedtime from 5 pm), bonus points |
| **Chore rota** | Whose turn it is, the week's scoreboard, star of the week | Show the scoreboard |
| **School bag** | What to pack today (tomorrow from the afternoon) | From which hour, points for a packed bag |
| **Reading & homework** | Log minutes, see today's bar, the week and the streak | Goal a day, points per minutes, what to log |
| **Pocket money** | Swap points for money, pay it out, history | Rate, money sign (empty = the home's money), step |
| **Savings goals** | A jar per kid that fills up | Money sign (empty = the home's money), kids save (money / points / ask) |
| **Riddle of the day** | Four answers to pick from, more riddles once solved | Points, extra riddles a day |
| **Game zone** | Noughts and crosses, four in a row (two players or against the frame), memory match, sudoku (4×4, 9×9 easy or hard), and [World Map](#world-map). A win or a solved puzzle gets a big celebration (confetti in Bluey, golden sparks in Marauder, with a fanfare). Counts as screen time; locked during "homework first" | Points for a kid who wins; World Map: points for each place found (1), most a day (10) |
| **The week in our house** | Chores, points, reading, screen time, riddles and photos per kid for the week, plus a family total. Sunday evening it sums up the week | Show full screen on Sunday evening |

### World Map

A game in the Game zone: "Where is France?" Tap the map to put a pin, move it as often as you like, then
**Here it is!** The map shows the right place, how far off the pin was, and a small fact. Ten questions a game.

- **What to find:** a bit of everything, continents and seas, countries, or cities and sights.
- **Inside one country:** pick one of 48 countries, then what to find: its states (or provinces, regions), cities,
  the capitals of the states, or famous sights. Not every country has every topic; the menu shows what there is.
- **Inside one city:** pick one of 16 cities, then historical places, famous buildings and squares, museums and
  science, parks and beaches, sport and fun, or stations and airports. The map shows roads, water and parks, no names.
- **How hard:** easy (India, the Pacific, the Eiffel Tower), medium or hard (Slovenia, the Tasman Sea, Petra).
- **Stars:** three for spot on, two for close, one for nearby. For a country, continent or sea, nearby is up to
  600 km from its edge on easy, 400 on medium and 250 on hard. For a city or sight it is 900, 650 and 400 km.
  In a country or city it shrinks with the map: in India about 700 km for a city on easy, in London about 4 km.
- **Points:** a kid playing as themselves gets 1 point for every place found, nearby counts too, up to 10 a day.
  Change both on the Game zone card (🔑 → Pages, or the page designer); 0 points turns them off.
- Pinch, scroll or use ＋ and － to zoom, drag to move, 🌍 for the whole map. 🔊 reads the question out loud.

The map is stored in the app, so it works without the internet. It comes from
[Natural Earth](https://www.naturalearthdata.com/) (public domain).
The city maps are © OpenStreetMap contributors, from [Overture Maps](https://overturemaps.org/) (ODbL). The countries
and cities, and what is asked, are in `app/games/`; `tools/country-maps.py` and `tools/city-maps.py` make the maps.

## Planning

| Card | What it does | Settings |
|---|---|---|
| **Calendar** | Day, week, month (default) and list views, a colour per person, filter chips, **＋ Event**, change and delete. Kids see all calendars but change only their own | Starts in, small list, which calendars, new events go in, days and most events in the list |
| **Reminders & timers** | Tap 1, 3, 5, 10, 15 or 30 min, or ＋ Reminder for a time. When it's due every screen with the card rings until someone taps Stop | Timer buttons, sound, ring for (minutes) |
| **To-do / shopping list** | Lists kept on the server. Ticked items come back as one-tap chips. Kids can add to the shopping list | Which list, icon, anyone can add, chips, ticked items to show |
| **Meal planner** | This week's dinners. Tap a day to pick a saved meal; 🛒 puts its ingredients on the shopping list | Which meal |
| **Birthdays and countdowns** | "12 days to holiday ✈", "Riri turns 9 in 3 days 🎂". Birthdays come from People; add other countdowns on the card | How many, only within … days |
| **Message board** | Short notes on the wall, typed or as voice notes (any screen with a microphone, on the https address: [how](setup.md#voice-notes-and-a-usb-microphone)) | Hide notes older than (days) |
| **Weather and what to wear** | Today's weather and a plain hint, like "Rain at 3 PM, take a jacket". Uses the place set in 🔑 → 🏡 Home | Talk about tomorrow from (hour) |

## Photos and drawing

| Card | What it does | Settings |
|---|---|---|
| **Photo album** | A slow cross-fading slideshow of uploaded photos and Immich albums. Also the full-screen slideshow when the frame is left alone | Seconds per photo, captions |
| **Photo of the day** | One photo all day: "On this day" from Immich first, otherwise one from the album | Captions |
| **Drawing pad** | Draw with a finger. Small on a page it's a post-it showing the drawing and who drew it; tap for the big pad with inks, brush sizes, rubber and undo. **Keep it** saves the drawing to the photo album | Paper, show as (auto / post-it / pad) |

## Pages that come built in

| Page | Cards |
|---|---|
| The Map | Map, clock, family board (small), calendar (small) |
| Family | Family board, tasks, rewards, reminders & timers |
| Today | Routines, meals, who's home, bins, riddle |
| Kids' week | Chore rota, school bag, savings goals |
| Our week | The week in our house |
| Guests | Guest card |
| Together | Messages, countdowns, weather, photo of the day |
| Home check | Leaving home, energy |
| Good morning | Morning briefing, bin day, energy |
| Streaks & rewards | Chore streaks, rewards |
| Learn & earn | Reading, pocket money |
| Game zone | Games |
| Calendar | Calendar |
| Lists | To-do and shopping lists, photo album, drawing post-it |
| Draw | Drawing pad |

Change any of them, add your own, and choose who sees each one (🧭 Sidebar menu).
