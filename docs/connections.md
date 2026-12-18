# Connections

Everything the app talks to outside the house is set in 🔑 → 🔌 **Connections**. Each one is optional.
Passwords, tokens and sign-ins are kept only on the server, in `data/secrets.json`, and never reach a browser.

## Home Assistant

Home Assistant powers the map (lights, motion, doors, climate, shutters, appliances, the robot vacuum), alerts,
spells, who's home, energy and the leaving-home check. Without it those parts show a short note and everything else carries on.

1. In Home Assistant: your profile (bottom left) → **Security** → **Long-lived access tokens** → **Create token**. Copy it.
2. 🔑 → 🔌 Connections → **Home Assistant**: type the address (e.g. `http://192.168.68.122:8123`) and paste the token → **Connect**.

Every screen then reaches Home Assistant through the ProfessorHome server, which adds the token itself. No screen needs
to sign in. One screen can still sign in on its own with `?setup`, and that wins on that screen.

Events the app sends to Home Assistant (use them as automation triggers):

| Event | When |
|---|---|
| `professorhome_spell` | A spell button on the map was cast |
| `professorhome_task_done` | A task was ticked (or OK'd) |
| `professorhome_reward` | A reward was given |
| `professorhome_streak` | A kid reached a streak bonus (`member`, `days`, `bonus`) |
| `professorhome_door` | The door was unlocked, opened or locked from the doorbell pop-up (`action`, `door`, `by`) |
| `professorhome_message` | A message popped up on a screen (`by`, `text`, `to`) |

## Google Calendar (about 10 minutes, once)

Google only allows calendar access from a server with your own key, so the app uses its own free
"OAuth client" (the same way [OpenSky](https://github.com/CosmoJM/OpenSky) does it).

1. On a computer, open <https://console.cloud.google.com>, create a project (e.g. `ProfessorHome`), search
   **Google Calendar API** and **Enable** it.
2. APIs & Services → **OAuth consent screen** → Get started: app name `ProfessorHome`, your email,
   Audience **External**. On **Branding** add a home page and privacy link (any page, e.g. this repo) and
   `github.com` as an authorized domain. On **Audience** press **Publish app** (otherwise Google signs
   you out after 7 days).
3. **Clients** → Create client → type **Desktop app**. Copy the **Client ID** and **Client secret**.
4. On the frame or a phone: 🔑 → Connections → Google Calendar → paste both → **Get the Google sign-in** → sign in. Google
   warns "hasn't verified this app" (it's yours): Advanced → Go to ProfessorHome, allow both permissions.
5. The browser ends on a page that can't load, starting `http://127.0.0.1:53682/`. Copy that whole
   address, paste it in the box on the same page, and press **Finish sign-in**. Pick the calendars
   to show and **Save calendars**.

The sign-in is kept only on the server (`data/secrets.json`). It can see your calendar list and add,
change and delete events, nothing else.

## Outlook / Microsoft 365 (about 5 minutes, once)

1. Open <https://entra.microsoft.com> → App registrations → **New registration**: name `ProfessorHome`,
   supported accounts **"Any organizational directory and personal Microsoft accounts"**, no redirect URI.
2. In the new app: **Authentication** → *Allow public client flows* → **Yes** → Save.
   Copy the **Application (client) ID** from Overview.
3. 🔑 → Connections → Outlook → paste the ID → **Get a sign-in code**. Open
   `microsoft.com/devicelogin` on any phone, type the code and sign in. The page carries on by itself.

## Immich

Immich → Account settings → **API keys** → New key. Then 🔑 → Connections → Immich: address (e.g.
`http://192.168.68.10:2283`) and the key → **Connect**, tick albums, **Save albums**. The key stays on the
server; the frame gets the pictures through the app server.

## MQTT

🔑 → 🔌 Connections → 📡 **MQTT** lets other systems listen to what happens in the house.

- **Through Home Assistant** (the default): uses Home Assistant's own MQTT integration with `mqtt.publish`. Nothing else to set up.
- **Straight to an MQTT broker**: address, port, user and password, kept on the server only.

| Topic | What |
|---|---|
| `professorhome/status` | `online` / `offline` (retained) |
| `professorhome/event` | Every log line: `{ who, what, at }` |
| `professorhome/event/<type>` | `task_done`, `task_pending`, `reward_requested`, `unlock_asked`, `points`, `test` |
| `professorhome/kid/<id>` | Retained: `points`, `money`, `screen_today`, `locked`, `locked_until`, `tasks_done_today` |
| `professorhome/approvals` | Retained: `{ pending }` |

With **discovery** on, Home Assistant gets a **ProfessorHome** device with sensors for each kid and for approvals waiting.
Example trigger: `platform: mqtt`, `topic: professorhome/event/unlock_asked`.

## Phone pings

🔑 → 📱 **Phone pings** sends a notification to the grown-ups' phones through Home Assistant's companion app,
for two things only:

- Tasks that need an OK, and reward requests
- Kids asking to be unlocked

Pick the phones (they are Home Assistant's `notify.mobile_app_…` actions) and press **Send a test ping**.
The server sends each ping once, whichever screen it happened on. It needs the Home Assistant connection above.

## Weather

The Weather and what to wear card asks Open-Meteo for the place set in 🔑 → 🏡 Home. It needs no key and no Home Assistant.
