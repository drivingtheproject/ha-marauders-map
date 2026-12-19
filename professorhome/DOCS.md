# ProfessorHome

The family wall app: the Marauder's Map, family profiles with tasks and points, a Skylight-style
calendar that syncs straight with Google, shopping and to-do lists, and a photo album.

Open `http://<your-home-assistant>:8099/` on the frame (use it as the kiosk app's start address).
The first time, open `/admin` (PIN 1234) and add yourself as a parent with your own PIN.

Everything is kept in this add-on's own storage (it is included in Home Assistant backups).
Home Assistant itself is only used by the map module: connect it from 🔑 → Connections (address + long-lived token, kept on this server).

Full guides: https://github.com/drivingtheproject/ha-marauders-map/tree/main/docs

## MQTT

🔑 → 🔌 Connections → 📡 MQTT. Choose **Through Home Assistant** (uses HA's own MQTT integration via `mqtt.publish`, nothing else to set up) or **Straight to an MQTT broker** (address, port, user, password; kept on this server only).

| Topic | What |
|---|---|
| `professorhome/status` | `online` / `offline` (retained) |
| `professorhome/event` | every log line: `{ who, what, at }` |
| `professorhome/event/<type>` | `task_done`, `task_pending`, `reward_requested`, `unlock_asked`, `points`, `test` |
| `professorhome/kid/<id>` | retained: `points`, `money`, `screen_today`, `locked`, `locked_until`, `tasks_done_today` |
| `professorhome/approvals` | retained: `{ pending }` |

With discovery on, Home Assistant gets a **ProfessorHome** device with sensors for each kid and for approvals waiting.
Example automation trigger: `platform: mqtt`, `topic: professorhome/event/unlock_asked`.
