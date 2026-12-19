# ProfessorHome

A family wall app for a touch screen in the hallway or kitchen. It has a living, hand-drawn
**Marauder's Map** of the house, plus tasks and points for the kids, a shared family calendar
that syncs with Google and Outlook, lists, photos, timers, games and more.

It runs on its own small server (one Node file, no dependencies) in Docker on a Synology or any other
computer. Any screen opens it in a browser: the wall frame (with the ProfessorHome kiosk app), phones, tablets and laptops.
**Home Assistant is optional.** It powers the map and a few home cards (lights, motion, doors, the robot
vacuum, alerts), and everything else works without it.

Two themes: **Marauder** (parchment and ink, the default) and **Bluey** (sunny cartoon colours).

> **Try it now, no setup:** run it (below) and open `http://<server>:8099/?mock`. This demo has fake people,
> a fake Home Assistant and every feature switched on. The demo PIN is `1234`, and `?mock&reset` starts the demo over.

## Quick start (Synology)

1. Container Manager → **Project** → **Create**. Choose a folder such as `/docker/professorhome` and paste
   [`professorhome/docker-compose.yml`](professorhome/docker-compose.yml). Set `TZ` to your time zone.
2. Open `http://<synology-ip>:8099/` on the frame, and make it the kiosk app's **start address**.
3. Open `http://<synology-ip>:8099/admin`, type PIN **1234**, and add yourself as a parent with your own PIN.
   The starter admin then goes away.
4. In 🔑 → 🔌 **Connections**, connect Home Assistant, Google Calendar, Outlook and Immich (each one is optional).

The full steps are in **[Setup](docs/setup.md)**: other ways to run it, the kiosk app on the frame, updating and backups.

## Documentation

The same guides are built into the app as web pages: open `http://<server>:8099/guide` (or 📖 Guide in the Grown-ups' Room).

| Guide | What's in it |
|---|---|
| [Setup](docs/setup.md) | Install (Synology, Home Assistant add-on, plain Node), the frame and its kiosk app, first run, updating, backups |
| [Connections](docs/connections.md) | Home Assistant, Google Calendar, Outlook, Immich, MQTT, phone pings |
| [The House Map](docs/map.md) | Floors, lights, motion, doors, shutters, sunlight, appliances, the Roborock robot and its dock, spells, the map editor, night visitors, themes |
| [Family, kids and points](docs/family.md) | People, roles and PINs, profiles, tasks, points, rewards, approvals, pocket money, goals, chore rota, screen time, quiet times |
| [Cards (modules)](docs/modules.md) | Every card you can put on a page, and its options |
| [The screen](docs/screen.md) | Pages and the page designer, the sidebar menu per person, themes, night screen, sound and volume, alerts, phones and tablets |
| [The Grown-ups' Room](docs/grown-ups-room.md) | Every tab in 🔑, one by one |
| [Voice assistant](docs/assistant.md) | Talk to the house like Alexa: questions, devices, their state, listening mode, Home Assistant setup |
| [Developers](docs/developers.md) | How it's built, writing a module, data, the server API, tools, tests |
| [Troubleshooting](docs/troubleshooting.md) | Common problems and fixes |
| [Home Assistant card](docs/ha-card.md) | The original stand-alone Marauder's Map dashboard card (`install.sh`) |

## What's in it

- **The Marauder's Map.** A pen inks in the house when the map opens. Candles light up with the lights,
  footprints walk where there is motion, fog, frost and heat show the climate, and doors swing open and
  shut. Sunbeams come through open shutters, and the robot vacuum cleans with its dock beside it.
  At night a bat flies over and a cat strolls along the terrace.
  It has two floors built in, and you can add your own.
- **Family.** Profiles with PINs, daily tasks with points and streaks, rewards and approvals, pocket money and
  savings jars, a chore rota, school-bag lists, morning and bedtime routines, and a reading log.
- **Kids' screen time.** Limits per session and per day, quiet times (school, bedtime, homework first), and
  unlock requests that ping a parent's phone.
- **Calendar.** Day, week, month and list views, a colour per person, and two-way sync with Google and Outlook.
- **Everyday.** To-do and shopping lists, a meal planner, bin days, reminders and timers, a message board with
  voice notes, birthdays and countdowns, weather and what to wear, who's home, energy use, and a leaving-home check.
- **Fun.** A game zone (noughts and crosses, four in a row, memory, sudoku), a riddle of the day, a drawing pad,
  a photo slideshow and the photo of the day.
- **Screen.** A page designer, a sidebar menu chosen per person, night mode, volume control, full-screen
  smoke and doorbell alerts, and a guest card with a Wi-Fi QR code. It works on phones and tablets too.
- **Grown-ups.** Every change goes in the log. Data is kept in SQLite, with daily copies and export or import as JSON. It also has MQTT events and phone pings.

## Repository

```
professorhome/            the app
  server/                 Node server (no dependencies): data, Google, Outlook, Immich, HA relay, MQTT, pings
  app/                    the page: core/ (app, admin, store…), modules/ (one file per card), map/ (map art)
  tools/                  scripts that make the map pictures
  Dockerfile, docker-compose.yml, config.yaml (Home Assistant add-on), DOCS.md (add-on page)
docs/                     the guides above
install.sh, marauders-map-card.yaml, packages/, www/   the original Home Assistant card
repository.yaml           lets Home Assistant use this repo as an add-on repository
```

The Docker image `ghcr.io/drivingtheproject/professorhome:latest` is built for amd64 and arm64 on every push to `main`.
