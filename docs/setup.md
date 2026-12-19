# Setup

## 1. Run the server

ProfessorHome is one small Node server on port **8099**. It keeps all its data in one folder (`/data` in Docker).
Pick one of these ways to run it.

### Synology (Container Manager), recommended

1. Container Manager → **Project** → **Create**. Name it `professorhome` and choose a folder such as `/docker/professorhome`.
2. Choose **Create docker-compose.yml** and paste [`professorhome/docker-compose.yml`](../professorhome/docker-compose.yml):

   ```yaml
   services:
     professorhome:
       image: ghcr.io/drivingtheproject/professorhome:latest
       container_name: professorhome
       ports:
         - "8099:8099"
         - "8443:8443"           # https (needed for voice notes / the microphone)
       volumes:
         - ./data:/data          # family, tasks, lists, photos, sign-ins: back this folder up
       environment:
         - TZ=Europe/London      # your time zone
       restart: unless-stopped
   ```

3. Set `TZ` to your time zone (for example `Asia/Kolkata`), then **Next** → **Done**. It pulls the image and starts.
4. Check it's running: `http://<synology-ip>:8099/api/ping` shows `{"ok":true,"version":"…"}`.

### Home Assistant add-on

Settings → Add-ons → Add-on store → ⋮ → **Repositories** → add `https://github.com/drivingtheproject/ha-marauders-map`.
Install **ProfessorHome** and start it. Open `http://<home-assistant>:8099/`. Its data is part of Home Assistant backups.
(This way is packaged but has been tested less than Docker.)

### Anywhere with Node 18 or newer

```bash
git clone https://github.com/drivingtheproject/ha-marauders-map
cd ha-marauders-map
DATA_DIR=./data PORT=8099 node professorhome/server/server.js
```

## 2. First run

1. Open `http://<server>:8099/admin` (or tap 🔑 **Grown-ups** in the side menu) and type PIN **1234**.
2. In 👪 **People**, add yourself as a **Parent** with your own PIN. Add the rest of the family: kids can
   have a PIN too, or just tap their face. Once a parent has a PIN, the starter "Admin" (PIN 1234) goes away.
3. In 🏡 **Home**, set the home's name, motto, place (for weather and sunrise), time zone, units, money (currency) and the first day of the week.
4. In 🔌 **Connections**, connect whatever you use. See [Connections](connections.md).
5. In 🧹 **Tasks** and 🎁 **Rewards**, add the kids' jobs and what points can buy.
6. Optional: 🧭 **Sidebar menu** sets the pages each person sees, and 🏠 **Floors** sets your real Home Assistant entities on the map.

## 3. The wall frame (Fully Kiosk)

The frame is an Android tablet showing the app full screen in **Fully Kiosk Browser**.

- **Start URL**: `http://<server>:8099/`. Fully sometimes adds `https://` in front, so make sure the address starts with exactly one `http://`.
- **Web Content Settings** → turn on **Autoplay Audio** (the exact name may differ by version), so timer chimes and alerts can play
  without a tap first. Otherwise one tap on the screen after each reload allows sound.
- **Advanced Web Settings** → **Enable JavaScript Interface**. With this on, the app can switch the screen
  off at night (🌙 Night & bedtime) and set the speaker volume (🔊 Sound). This may need Fully PLUS.
- **Device Management** → **Keep screen on**, and **Launch on boot** if you want it to start by itself.
- Anything plugged into the headphone jack mutes the built-in speaker.

### Voice notes and a USB microphone

Browsers only let a page use the microphone on a **secure** address, so voice notes don't work on `http://<server>:8099/`.
The server also answers on **https port 8443**, with a self-signed certificate it makes on first start
(`/data/tls`; put your own `cert.pem` and `key.pem` there instead if you have one).

1. Make sure port **8443** is in your compose file (see above). On the Synology: stop the project, edit its YAML, add
   `- "8443:8443"` under `ports`, then Build.
2. In Fully Kiosk: **Advanced Web Settings** → turn on **Ignore SSL Errors** (the certificate is self-signed).
3. **Web Content Settings** → turn on **Enable Microphone Access** (the name may differ by version; this may need Fully PLUS).
4. Change the **Start URL** to `https://<server>:8443/`.
5. Plug in the USB microphone, open the Message board and tap 🎙 **Voice**. Android may ask whether Fully can use the
   microphone: allow it. If it never asks, give Fully the permission over ADB:
   `adb shell pm grant de.ozerov.fully android.permission.RECORD_AUDIO`

The https address keeps its own screen settings, so pick this screen's profile again after switching. If this screen
signs in to Home Assistant itself (`?setup`), use the shared connection in 🔑 → 🔌 Connections instead: an https page
can't talk to an `http://` Home Assistant directly.

Phones, tablets and laptops can open the same address. The layout changes to fit small and upright screens.

## 4. Updating

<a id="updates"></a>Both apps update over the air. **🔑 → 🔄 Updates** shows the installed and newest version of each.

**The app on the NAS** is updated by [Watchtower](https://github.com/nicholas-fedor/watchtower), a small helper container
next to it. It is already in `docker-compose.yml`:

1. In `docker-compose.yml`, change `change-me-to-a-long-random-word` to your own long random word, in **both** places
   (`WATCHTOWER_TOKEN` on `professorhome`, `WATCHTOWER_HTTP_API_TOKEN` on `watchtower`).
2. Container Manager → **Project** → `professorhome` → **Stop**, paste the new YAML into the project, then **Build**.
   Watchtower starts next to the app.
3. 🔑 → 🔄 Updates now says *Set up in docker-compose.yml*. Tap **Update the app now**: Watchtower pulls the new image and
   restarts the app. Every screen reloads itself onto the new version a moment later.

Watchtower also checks by itself every day at 4 am (remove `--http-api-periodic-polls --schedule ...` for button only).
It only touches containers with the `com.centurylinklabs.watchtower.enable=true` label, so your other containers are
left alone. Watchtower needs the Docker socket to swap containers, so keep the token private. The app itself never gets
the Docker socket.

Without Watchtower, update by hand: **Project** → `professorhome` → **Stop**; **Image** → delete
`ghcr.io/drivingtheproject/professorhome`; **Project** → **Build**. Screens reload themselves when the server is newer.

**The kiosk app on the frame** updates itself from GitHub (every 6 hours, when nobody has touched the frame for 10 minutes).
On the frame, 🔑 → 🔄 Updates → **Update the kiosk now** asks it straight away (needs the kiosk's remote commands on and its PIN).

Your data in `./data` is kept.

## 5. Backups

- The server keeps a JSON copy of everything every day for 14 days in `data/backups/`.
- 🔑 → 💾 **Backup**: **Export everything (JSON)** downloads one file; **Import JSON** loads one back (from this or another server);
  or go back to one of the daily copies. Before an import, the current data is saved as `store-<date>-before-restore.json`.
- Back up the whole `data` folder with Hyper Backup now and then. It holds photos and sign-ins too.

## What's kept where

| In `data/` | What |
|---|---|
| `professorhome.db` | A **SQLite** database with everything: people, tasks, points, lists, events, pages, settings, the log, and (in its own table) the Home Assistant token and the Google, Outlook, Immich and MQTT sign-ins, which are never sent to a browser |
| `photos/` | Uploaded photos and drawings |
| `uploads/` | Floor plans you upload and voice notes |
| `backups/` | Daily JSON copies (`store-<date>.json`) |

**SQLite.** The server uses the SQLite that's built into Node (22.5 or newer; the Docker image has it), so nothing extra
is installed and the Synology needs nothing. Each change saves just that part, safely (write-ahead log), so a power cut
never leaves a half-written file. The first time a new version starts, it moves the old `store.json` and `secrets.json`
into the database by itself and renames them `*.imported-<date>` (they're kept, not deleted). Keep the `data` folder on the
NAS's own disk, not on a network share. On an older Node it carries on with the JSON files; `PH_STORAGE=json` forces that.
🔑 → 💾 Backup shows which one is in use.

## Handy addresses

| Address | What |
|---|---|
| `/` | The app |
| `/admin` | Straight to the Grown-ups' Room |
| `?admin=<tab>` | A Grown-ups' Room tab, e.g. `?admin=floors` |
| `?mock` | The demo with fake data (`&reset` starts it over). Demo PIN `1234` |
| `?setup` | Sign this one screen in to Home Assistant on its own |
| `?debug` | Shows Home Assistant state changes live, at the bottom of the map |
| `/guide` | This guide, as web pages (also 📖 Guide in the Grown-ups' Room) |
| `/api/ping` | Server version |
