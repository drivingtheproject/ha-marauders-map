# ProfessorHome

The family wall app: the Marauder's Map, family profiles with tasks and points, a Skylight-style
calendar that syncs straight with Google, shopping and to-do lists, and a photo album.

Open `http://<your-home-assistant>:8099/` on the frame (use it as Fully Kiosk's Start URL).
The first time, tap 🔑 to create the first admin.

Everything is kept in this add-on's own storage (it is included in Home Assistant backups).
Home Assistant itself is only used by the map module: connect it from 🔑 → Connections (address + long-lived token, kept on this server).
