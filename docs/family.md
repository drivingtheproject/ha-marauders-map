# Family, kids and points

## People and roles

Add everyone in 🔑 → 👪 **People**.

| Role | Can do |
|---|---|
| **Parent** | Everything: the whole Grown-ups' Room, settings included, plus approvals and unlocking kids |
| **Kid** | Their own day: tick tasks, pick rewards, add to the shopping list, play, log reading |

There is no separate admin user. A new home starts with a starter **Admin** (PIN `1234`) only until a parent has a PIN.

Each person has: a **name** and **nickname** (shown on their face), a **picture**, an **emoji or cartoon avatar**,
a **colour**, a **PIN**, an optional **Home Assistant person** (for who's home), a **birthday**, a **travel-time sensor**
(minutes to home), **their calendars** (the ones they may add to and change), and for kids, their **screen-time limits**.

PINs keep little hands out. They are not a lock against people on your home network.

## Who is using the screen

The top of the side menu shows who is using this screen. Tap it (or **Switch person** in the Grown-ups' Room) to change:
kids tap their face (or type their PIN if ⚙️ Settings → "Kids use their PIN" is on), and grown-ups type their PIN.
A grown-up who just switched in can open 🔑 without typing the PIN again for 5 minutes.

Each screen remembers its own person. After a few untouched minutes, kids switch back to the person the frame
"rests on" (⚙️ Settings: "The frame rests on", "Kids switch back after"). The count goes by the clock, so it still works when the
frame's screen has been off: a kid left on the frame is switched back as soon as the screen wakes.

## Tasks and points

Set in 🔑 → 🧹 **Tasks**. A task has a name, an icon, who does it, its points, a part of the day
(morning, afternoon, evening) and how it repeats: **every day**, **on some days** or **once** (a one-off stays until it's done).

- Ticking adds the points straight away. Unticking takes them back.
- **"A grown-up must OK it"**: the points wait in ✅ Approvals.
- **Homework**: finishing it can end a "homework first" quiet time.
- **Paused** hides a task until you switch it back on.
- **Streaks** count days when everything was done.

In ✅ **Approvals** a parent can **approve** (with an optional ✨ bonus) or mark **Not done**, which takes points off.
The "Not done (yet)" list shows today's and yesterday's open tasks. Points can go below zero: the badge turns red with ⚠️.

Points look like 💎 in Marauder and 🥣 dog food in Bluey.

## Rewards

🔑 → 🎁 **Rewards**: what points can buy (with an icon and a price). A reward can also give **extra screen-time minutes** for today.
A kid picks one on the Rewards card, and a parent says yes with their PIN, now or later in ✅ Approvals.
Home Assistant gets the event `professorhome_reward`.

A reward can have a **× a week** limit (how often each kid can have it). On the Rewards card a kid using the screen sees
how many points are still to go for each reward, and how many of that week's are left.

## Chore streaks

A kid's **streak** is how many days in a row they finished every task for that day (days without tasks don't count or break it).
🔑 → ✨ **Wall features → Chore streaks** turns on **streak bonuses**: by default +5 points at 3 days, +15 at 7, +30 at 14 and
+75 at 30 (type your own as `days:points`). Each bonus comes once per streak, with confetti on the screen; a broken streak
starts again from the first bonus. A streak that is already going when you turn it on counts from then without paying the
old bonuses. Home Assistant gets `professorhome_streak` (`member`, `days`, `bonus`).
The **Chore streaks** card shows each kid's streak, their best, the last two weeks as dots and how far the next bonus is.

## Messages

The **Message board** card (on the Together page) takes typed notes and voice notes, for everyone or for one person.
With 🔑 → ✨ **Wall features → Message pop-ups** on (it is on by default), a new message pops up on every other screen with a
chime, and a voice note has a **▶ Play** button. At night they wait quietly until the morning, unless they are urgent.

- **From a phone**: open the link shown in ✨ Wall features (or scan its QR code): `http://<server>:8099/?send`. It is a small
  page with your name, who it's for, a text box, **📨 Send** and **🎙 Record a voice note** (voice needs the https address, port 8443).
  Add it to the phone's home screen.
- **From Home Assistant** (an automation, a phone shortcut or the companion app): POST JSON to `http://<server>:8099/api/message`:

```yaml
rest_command:
  wall_message:
    url: "http://192.168.68.109:8099/api/message"
    method: POST
    content_type: "application/json"
    payload: '{"text": {{ text | tojson }}, "by": {{ (by or "Home") | tojson }}, "to": {{ (to or "") | tojson }}, "urgent": {{ (urgent or false) | tojson }}}'
```

Then, for example, in an automation: `action: rest_command.wall_message` with `data: { text: "Washing is done", by: "Washer" }`.

`to` is a name or nickname from 👪 People (empty = everyone). `urgent: true` pops up and chimes even at night.
Every screen tells Home Assistant `professorhome_message` when a message pops up.

## Pocket money and savings goals

- **Pocket money** card: a parent swaps a kid's points for money at the family's rate (e.g. 10 points = £1), then pays it out.
  Money is shown in the home's currency, set once in 🔑 → 🏡 Home → Money (a card's own money sign still wins). The Energy card's cost and the MQTT pocket money sensors use it too.
  The card shows points, money saved and a short history.
- **Savings goals** card: each kid picks something to save for (money or points) and watches a jar fill up.
  When it's full, a parent hands it over: the price comes off and it goes on the shelf of things they saved for.

## Chore rota, routines, school bag, reading

- **Chore rota** (🔑 → 🔄 Chore rota): jobs that take turns between the kids, every day or every week, fairly.
  The card shows whose turn it is, this week's scoreboard and the **star of the week**.
- **Routines** card: morning and bedtime as big picture cards, one column per kid, built from the tasks for that part of the day.
  Finishing the whole routine gets a cheer (and an optional bonus).
- **School bag** (🔑 → 🎒 School bag): what each kid packs on each weekday (PE kit on Tuesday…). From the afternoon it shows tomorrow's bag.
- **Reading & homework log** card: minutes read or spent on homework, a bar for today against the goal, the last 7 days and a streak.
  Points can be earned per minutes.
- **Riddle of the day**: four answers to pick from. A right answer unlocks another riddle (and optional points).

## Kids' screen time

Each kid's time on any screen is counted (every 20 seconds while their profile is in use).

| Limit | Default | Set in |
|---|---|---|
| Screen time in one go | 15 minutes | ⚙️ Settings, or per kid in 👪 People |
| Then locked for | 2 hours | The same |
| Screen time a day, in all | 60 minutes | The same (used up = locked until tomorrow) |

While a kid is using the frame, a small **⏳ N min left** shows under their name in the side menu: the shorter of
what is left in this go and what is left today. It turns red for the last three minutes, and a reminder pops up
when two minutes are left.

Rewards can add minutes for the day. A locked kid sees why and when it ends, and can **ask a parent to unlock**:
the ask shows in ✅ Approvals and pings the parents' phones (📱 Phone pings). A parent can unlock from Approvals,
People or Switch person, with their PIN.

## Quiet times

🔑 → 🌙 **Night & bedtime** → Quiet times. Each one has days, from and to, and which kids (none = every kid).

| Kind | What it does |
|---|---|
| **Lock** | The kid's profile is locked on every screen (school, bedtime) |
| **Homework first** | The Game zone is locked |

A quiet time can **end early**: when that day's homework tasks are done, and/or after reading enough minutes.
A parent can also let a kid off for this time.

## Parental lock

🔑 → 🔐 **PIN & theme** → 🔒 **Parental lock**. A locked screen shows only the house name, the time and a lock. A parent's
PIN opens it, and then it stays open on that screen.

- **Always start locked**: every screen is locked until a parent opens it. **Lock again after** locks an opened screen
  again after that many minutes without a touch (0 = stays open).
- **Lock now**: 🔒 in the side menu (parents), or **🔒 Lock this screen now** in the same tab.
- **Lock from Home Assistant**: pick an entity, best an `input_boolean` helper (Settings → Devices & services → Helpers →
  Toggle, e.g. `input_boolean.professorhome_lock`). Turning it **on** locks every screen; **off** unlocks them all. Locking
  or unlocking on a screen flips it too, so automations, the HA app and voice assistants stay in step. A `binary_sensor`
  works one way (it can lock and unlock the screens, but the app can't change it).

Safety alerts and the night clock still show over a locked screen.

## The log

📜 **Log**: every tick, approval, reward, change and setting, with who and when. Also sent over MQTT if that's on.
