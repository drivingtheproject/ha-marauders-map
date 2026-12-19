# ProfessorHome Kiosk (Android)

A small Android app that replaces Fully Kiosk on the family frame. It shows the ProfessorHome web app full screen,
is the frame's home screen (so it starts on boot), and lets the page control the frame directly.

**The APK:** [`build/ProfessorHome.apk`](build/ProfessorHome.apk) (Android 8.0 and newer, made for the AMABOO GBZK-Y1000 / RK3326 frame on Android 8.1).

It is its own folder: nothing in `professorhome/` changed, and the web app works with it unchanged.

## What it does

- Full-screen WebView with your start address (http or https). Accepts the NAS's self-signed certificate (setting).
- Home screen + starts on boot + restarts itself after a crash or if the page's renderer dies.
- Hides the status and navigation bars. Back does nothing (except going back inside the page).
- Microphone for voice notes: asks Android once (granted silently with root) and grants the page's `getUserMedia` automatically.
- Sound plays without a tap first.
- Shows a "Can't reach ProfessorHome" screen and retries every 15 s when the NAS is down; reloads when Wi-Fi comes back.
- **Hidden settings:** tap the **top-left corner 5 times** within 3 seconds, then the PIN (default **1234**, change it there).
- Settings also has buttons for: make it the home screen, allow screen off / brightness / mic, turn Frameo and Fully off or back on, open Android settings, restart.
- `chrome://inspect` works over adb (WebView debugging is on), for checking the page's console.

## The bridge (`window.fully`)

The page gets `window.fully` with the **same names as Fully Kiosk's JavaScript Interface**, so `core/sound.js` and
`core/night.js` work as they are. The same object is also `window.ProfessorHomeKiosk`.

| Call | What it does |
| --- | --- |
| `getAudioVolume(stream)` / `setAudioVolume(level, stream)` | Android stream volume in % (3 = media). **Never below 5 %** (at 0 Android mutes media for every app), and unmutes the stream. |
| `turnScreenOn()` / `turnScreenOff(keepAlive)` / `getScreenOn()` | Real screen off (device admin or root), or black + dim backlight if neither is allowed / chosen in settings. The page keeps running while it is off, so motion can switch it back on. |
| `turnScreenDark()` (`ProfessorHomeKiosk` only) | Dark screen that **a tap wakes**, whatever the settings say: black, backlight off, touch still on. Fires `screenOn` when it wakes. The web app's night screen and 💤 Sleep use it. |
| `setScreenBrightness(0-255)` / `getScreenBrightness()` / `resetScreenBrightness()` | Brightness. |
| `keepScreenOn(bool)` | Keep-awake on/off. |
| `loadStartUrl()` / `loadUrl(url)` / `reload()` / `getStartUrl()` / `setStartUrl(url)` / `clearCache()` / `restartApp()` | Page control. |
| `bind(event, js)` | Runs `js` on `screenOn`, `screenOff`, `onResume`, `onPause`, `pluggedAC`, `unplugged`, `networkReconnect`, `networkDisconnect`. |
| `textToSpeech(text[, locale])`, `showToast(text)`, `showSettings()` (still asks the PIN), `startApplication(pkg)` | Extras. |
| `getInfo()` | JSON: version, Android, model, IP, Wi-Fi, WebView version, screen size, volume, brightness, screen on, mic, root, start URL. Also the single getters (`getIp4Address()`, `getDeviceModel()`, `getBatteryLevel()`, …) and `isProfessorHomeKiosk()`. |

## Sleep and wake

**Simplest: the kiosk's own idle timer.** Kiosk settings → "Go dark after this many minutes without a touch" (0 = never),
or `?cmd=idleSleep&minutes=5&password=…`. After that long without a touch the screen goes dark (with root the backlight
is switched right off), and **a tap wakes it**. The waking tap doesn't press anything on the page. `?cmd=screenOn`,
the page or Home Assistant can wake it too, and each wake starts a fresh idle period.

The web app's night screen and 💤 Sleep always use the tap-wakeable dark screen (since 1.6.0). For Home Assistant's
`screenOff` to be tap-wakeable as well, pick "Dark screen, backlight off"
under "When the page switches the screen off" (a real screen-off can only be woken by the page, HA or the power button).


Two ways, pick one (they can fight if both decide):

**A. Let the page decide (no Home Assistant automation).** In ProfessorHome, 🔑 → 🌙 Night & bedtime: turn night mode on,
pick the motion sensors, set the idle minutes (and "sleep in the day too" minutes if you want it off whenever nobody is around),
and tick **Turn the screen off too**. The page then calls `ProfessorHomeKiosk.turnScreenDark()` / `turnScreenOn()` and this app
switches the backlight off and back on. A tap wakes it (the tap doesn't press anything), and so does motion: the page keeps
listening to Home Assistant while the screen is off.

**B. Let Home Assistant decide, with commands over the network.** The app answers on port **7979** (password = kiosk PIN):

```
http://192.168.68.127:7979/?cmd=screenOff&password=1234
http://192.168.68.127:7979/?cmd=screenOn&password=1234
```

Other commands: `micTest`, `micGain`, `toggleScreen`, `reload`, `loadStartUrl`, `loadUrl&url=…`, `setAudioVolume&level=0-100`,
`setScreenBrightness&level=0-255`, `restartApp`, `deviceInfo` (JSON). `sleep` / `wake` work as names too.
Turn it off or change the port in the kiosk settings. (7979 is chosen so it never clashes with Fully's Remote Admin on 2323 or adb on 5555.)

Home Assistant, `configuration.yaml` (then restart HA):

```yaml
rest_command:
  frame_sleep:
    url: "http://192.168.68.127:7979/?cmd=screenOff&password=1234"
  frame_wake:
    url: "http://192.168.68.127:7979/?cmd=screenOn&password=1234"
```

Automation (change the sensor and the minutes):

```yaml
alias: Frame follows motion
triggers:
  - trigger: state
    entity_id: binary_sensor.hallway_motion
    to: "on"
    id: motion
  - trigger: state
    entity_id: binary_sensor.hallway_motion
    to: "off"
    for: { minutes: 5 }
    id: still
actions:
  - choose:
      - conditions: [{ condition: trigger, id: motion }]
        sequence: [{ action: rest_command.frame_wake }]
      - conditions: [{ condition: trigger, id: still }]
        sequence: [{ action: rest_command.frame_sleep }]
mode: restart
```

Any other "sleep" / "wake" message (a button, a schedule, a voice command, an MQTT message) can call the same two actions.

## Motion sensor (the frame's own PIR)

The S101 kernel has a `pir_gpio_status` file, but that only proves the driver is there, not that a sensor is fitted.
The kiosk looks for the file at start (root), reads it twice a second, and when it reads "motion" it wakes a dark
screen, counts as a touch for the idle timer and fires the page event `onMotion` (Fully's name). Untick
*Wake the screen when the frame's own motion sensor sees someone* in the settings to stop it.

Check it: `http://<frame>:7979/?cmd=pir&find=1&password=1234` (or *Test the motion sensor* in the settings). Wave at the
frame and ask again: `"changed": true` means it works; `found: false` or a value that never changes means no sensor.
By hand over adb:

    .\adb shell "su -c 'find /sys /proc -name \"*pir*\" 2>/dev/null'"
    .\adb shell "su -c 'while true; do cat <path>; sleep 0.5; done'"

## Updates without adb

The kiosk reads [`build/version.json`](build/version.json) from this repository's `main` branch every 6 hours. When a
newer version is there it downloads `build/ProfessorHome.apk`, checks its SHA-256, that it is this app and that it is
signed with the **same key**, then installs it with root (`pm install -r`) once nobody has touched the frame for
10 minutes, and starts again. So merging a PR that changes the APK updates the frame. Turn it off with *Update the
kiosk by itself* in the settings; *Check for a kiosk update now* installs straight away;
`?cmd=update` checks and `?cmd=update&install=1` installs over the network. The first version with this (1.5.0) still
goes on with adb once.

## Microphone not recording?

The kiosk asks the page's mic **without echo cancellation** by default (setting "Plain mic"): with echo cancellation on,
Chromium uses Android's VOICE_COMMUNICATION source, which many drivers never route to a USB mic, so it records silence. By default the kiosk also **records the mic itself** (Android's MIC source, forced to the USB mic) and hands the sound to the page as a normal stream (setting "Record through the kiosk"), so the web engine's mic path is not used at all. It also shows the page only one microphone, named after the USB mic, because the other entries are a fake built-in mic.

With root the kiosk also turns the USB mic's capture volume to maximum and unmutes it (at start, when a USB device is plugged in, and before each recording; `?cmd=micGain` does it by hand and shows the result).

**The USB-A port only works while no USB cable connects the frame to a computer** (they share one controller): use adb over Wi-Fi.

To see what Android itself hears, speak near the mic while this runs (about 15 s):

```
http://192.168.68.127:7979/?cmd=micTest&password=1234
```

It lists the input devices Android sees (`inputs`, look for `usb_device`), records from each audio source as routed and forced
to USB, and names the `loudest`. `peak` near 0 everywhere = Android gets no sound from the mic at all.

**Booting with the mic plugged in silences the speaker.** The mic then becomes sound card 0, and the frame's audio
system always plays to card 0. Either plug the mic in after the frame has started, or let the kiosk fix the order
(root): `?cmd=fixCards&password=…` once by hand, and `&auto=1` to do it at every start (setting "put the speaker
back on its sound card").

ADB checks:

```powershell
.\adb shell cat /proc/asound/cards               # the USB mic should be listed as a card
.\adb shell dumpsys media.audio_policy | findstr /i "usb input"
.\adb shell dumpsys audio | findstr /i "mic mute"
.\adb logcat -s PHKiosk AudioRecord AudioFlinger audio_hw_primary
```

## Install (Windows, PowerShell, in `C:\Workspace\Tools\android-platform-tools`)

1. Download `ProfessorHome.apk` from this folder on GitHub (or the project files) into the platform-tools folder.
2. Install and open it:
   ```powershell
   .\adb connect 192.168.68.127:5555        # or plug in USB
   .\adb install -r ProfessorHome.apk
   .\adb shell am start -n com.professorhome.kiosk/.MainActivity
   ```
3. On the frame, settings open by themselves the first time: type the start address, for example
   `https://<your NAS IP>:8443/`, and tap **Save and show the page**.
4. Make it the home screen, allow screen-off, mic and brightness (the app does most of this itself with root; these make sure):
   ```powershell
   .\adb shell cmd package set-home-activity com.professorhome.kiosk/.MainActivity
   .\adb shell dpm set-active-admin com.professorhome.kiosk/.AdminReceiver
   .\adb shell pm grant com.professorhome.kiosk android.permission.RECORD_AUDIO
   .\adb shell appops set com.professorhome.kiosk WRITE_SETTINGS allow
   .\adb shell dumpsys deviceidle whitelist +com.professorhome.kiosk
   ```
5. When the page looks right, turn Fully Kiosk and Frameo off (both come back with `pm enable`):
   ```powershell
   .\adb shell pm disable-user --user 0 de.ozerov.fully
   .\adb shell pm disable-user --user 0 net.frameo.frame
   .\adb reboot
   ```
   After the reboot the frame should come straight up in ProfessorHome.

**Undo:** turn Frameo back on first (`.\adb shell pm enable net.frameo.frame`, and `.\adb shell pm enable de.ozerov.fully`
for Fully), then `.\adb uninstall com.professorhome.kiosk`. Android then asks which home app to use.

**Open the settings from the laptop:** `.\adb shell am start -n com.professorhome.kiosk/.MainActivity --ez settings true` (shows the PIN box).

**Logs:** `.\adb logcat -s PHKiosk`

**Forgot the PIN:** `.\adb shell pm clear com.professorhome.kiosk` (clears its settings and the page's saved data on this frame).

## Building

`./build.sh` builds `build/ProfessorHome.apk` with the plain Android build tools (no Gradle). See the top of the script
for the tools it needs. The GitHub Actions workflow `.github/workflows/android-kiosk.yml` builds it on every push
too and keeps the APK as a run artifact.

**Signing:** updates only install over the old app when they are signed with the same key. The committed APK's key is
kept outside the repo (the repository is public). A build with a different key needs `adb uninstall com.professorhome.kiosk` first.
To make GitHub builds use the same key, add the key file, base64-encoded, as the repository secret `KIOSK_KEYSTORE_B64`.
