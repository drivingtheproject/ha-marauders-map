# Troubleshooting

**The Synology still shows the old version.** Container Manager's Update doesn't always pull the newest image.
Stop the project, delete the `professorhome` image, then Build or Start again. Check `/api/ping`.

**The frame shows an old page after an update.** Reload it: kiosk settings (top-left corner 5 times) → Restart the kiosk.
The version shows with `?debug`.

**No sound from timers or alerts.** Touch the screen once after a reload (browsers block sound until then; the
kiosk app on the frame doesn't need that). Check 🔑 → 🔊 Sound isn't at 0, press **🔔 Test sound**, and unplug anything in the headphone jack.

**🔔 Test sound is silent on the frame but works on a laptop.** In 🔑 → 🔊 Sound on the frame, set **This screen plays
sounds with** to **Media player** and test again. Some Android frames stay silent with Web Audio but play ordinary audio.
Also check the frame's own media volume isn't at 0 (the status line shows it; Android Settings → Sound) and nothing is in the
headphone jack. **🔁 Set the frame's volume again** puts it back to the app's level. The app never sets it below 5%, because 0 mutes
Android's media sound for every app.

**The volume slider doesn't change the frame's volume.** Only the frame running the ProfessorHome kiosk app can
set its own volume. 🔑 → 🔊 Sound says whether this screen can set it.

**Voice notes say "need https" or "not allowed".** Open the app at `https://<server>:8443/` (in the kiosk
settings, with **Accept self-signed certificates** on). See [Voice notes and a USB microphone](setup.md#voice-notes-and-a-usb-microphone).

**A voice note plays but is silent.** Watch the level bar while recording: if it doesn't move, the browser is using
the wrong or a muted microphone. Pick the right one in the browser's site settings (🔒 in the address bar →
Microphone) and in Windows Settings → System → Sound → Input, check its level there, and record again.

**The map says "Connect Home Assistant".** Add the address and a long-lived token in 🔑 → 🔌 Connections. The server must be
able to reach Home Assistant's address.

**Footprints or lights don't match the room.** Check the room's entities in 🔑 → 🏠 Floors, or drag them with ✎ on the map.
`?debug` lists every state change the map gets from Home Assistant, live. If the same motion sensor is set on two floors,
the map can jump between floors: give each floor its own sensor.

**A light shows dashed with "?".** Home Assistant can't reach it (unavailable), or it's still a `replace_me_…` placeholder.

**The robot doesn't move on the map.** Live position needs the Roborock integration and calibration in 🔑 → Floors →
🤖 Robot vacuum. Without it the robot follows its drawn path while cleaning.

**The dock shows 💧 or 🪣 when the tanks are fine.** The app treats a tank sensor that's **on** as a problem. Pick the right
sensors in 🔑 → Floors → 🏠 Dock station, and tell us if your robot reports it the other way round.

**Google Calendar signs out after a week.** Publish the app on Google's OAuth consent screen (Audience → Publish app).

**A kid is locked out.** A parent unlocks from ✅ Approvals, 👪 People or Switch person. Check their limits in People and
the quiet times in 🌙 Night & bedtime.

**Forgot the parent PIN.** Another parent can change it in 👪 People. If nobody can sign in, remove your PIN with the
small reset tool, then restart and set a new one in 👪 People. On the Synology: Container Manager → **Container** →
`professorhome` → **Terminal** → **Create** → `sh`, then type:

```
node /opt/professorhome/server/reset-pin.js "Sam"
```

(with your name), and restart the container.

**Which storage is in use?** 🔑 → 💾 Backup says SQLite or JSON; `/api/ping` shows `storage`.

**Something's broken after a change.** 🔑 → 💾 Backup → go back to yesterday's copy. The current data is saved first.
