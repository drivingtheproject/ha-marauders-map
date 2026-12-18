package com.professorhome.kiosk;

import android.content.Context;
import android.content.SharedPreferences;

/** The kiosk's own settings, kept in SharedPreferences "kiosk". */
final class Prefs {
    static final String URL = "url";
    static final String PIN = "pin";
    static final String IGNORE_SSL = "ignoreSsl";
    static final String KEEP_ON = "keepScreenOn";
    static final String MIC = "mic";
    static final String AUTOPLAY = "autoplay";
    static final String IMMERSIVE = "immersive";
    static final String OFF_MODE = "screenOffMode";   // "power" (device admin / root) or "dim" (black + backlight 0)
    static final String RETRY_SEC = "retrySeconds";
    static final String ZOOM = "zoom";                  // page zoom in percent, 0 = WebView default
    static final String REMOTE = "remote";              // HTTP command endpoint on/off
    static final String REMOTE_PORT = "remotePort";
    static final String RAW_MIC = "rawMic";            // ask WebView for the mic without echo cancellation (plain MIC source)
    static final String NATIVE_MIC = "nativeMic";      // record in the app and hand the page the sound (bypasses WebView's mic)
    static final String MIC_BOOST = "micBoost";        // software gain on the kiosk's own recording (1-16)
    static final String NOISE_GATE = "noiseGate";
    static final String FORCE_SPEAKER = "forceSpeaker";  // media always to the frame's speaker, not a USB sound card
    static final String AUDIO_EXTRAS = "audioExtras";  // master switch for all mic/sound fixes (off = plain WebView, like v1.1.1)
    static final String FIX_CARDS = "fixCardOrder";    // automatically put the codec back on card 0 when the USB mic took it at boot
    static final String IDLE_MIN = "idleSleepMinutes";  // screen dark after this many minutes without a touch (0 = never); a tap wakes it
    static final String PIR = "pirWake";             // the frame's own PIR motion sensor wakes the screen
    static final String PIR_PATH = "pirPath";         // its file (empty = find it)
    static final String PIR_INVERT = "pirInvert";     // sensor reads 0 on motion
    static final String AUTO_UPDATE = "autoUpdate";   // install new kiosk versions from GitHub by itself
    static final String UPDATE_URL = "updateUrl";     // version.json to check
    static final String BRIGHTNESS = "brightness";      // last brightness asked for by the page (0-255), -1 = system

    static final String DEFAULT_PIN = "1234";

    private Prefs() {}

    static SharedPreferences get(Context c) {
        return c.getApplicationContext().getSharedPreferences("kiosk", Context.MODE_PRIVATE);
    }

    static String url(Context c) { return get(c).getString(URL, "").trim(); }
    static String pin(Context c) { return get(c).getString(PIN, DEFAULT_PIN); }
    static boolean ignoreSsl(Context c) { return get(c).getBoolean(IGNORE_SSL, true); }
    static boolean keepOn(Context c) { return get(c).getBoolean(KEEP_ON, true); }
    static boolean mic(Context c) { return get(c).getBoolean(MIC, true); }
    static boolean autoplay(Context c) { return get(c).getBoolean(AUTOPLAY, true); }
    static boolean immersive(Context c) { return get(c).getBoolean(IMMERSIVE, true); }
    static String offMode(Context c) { return get(c).getString(OFF_MODE, "power"); }
    static int retrySec(Context c) { return get(c).getInt(RETRY_SEC, 15); }
    static boolean remote(Context c) { return get(c).getBoolean(REMOTE, true); }
    static int remotePort(Context c) { return get(c).getInt(REMOTE_PORT, 7979); }
    static boolean rawMic(Context c) { return get(c).getBoolean(RAW_MIC, true); }
    static boolean nativeMic(Context c) { return get(c).getBoolean(NATIVE_MIC, true); }
    static int micBoost(Context c) { return get(c).getInt(MIC_BOOST, 6); }
    static boolean noiseGate(Context c) { return get(c).getBoolean(NOISE_GATE, true); }
    static boolean forceSpeaker(Context c) { return audioExtras(c) && get(c).getBoolean(FORCE_SPEAKER, true); }
    static boolean audioExtras(Context c) { return get(c).getBoolean(AUDIO_EXTRAS, true); }
    static boolean fixCards(Context c) { return audioExtras(c) && get(c).getBoolean(FIX_CARDS, false); }
    static int idleMin(Context c) { return get(c).getInt(IDLE_MIN, 0); }
    static boolean pir(Context c) { return get(c).getBoolean(PIR, true); }
    static String pirPath(Context c) { return get(c).getString(PIR_PATH, "").trim(); }
    static boolean pirInvert(Context c) { return get(c).getBoolean(PIR_INVERT, false); }
    static boolean autoUpdate(Context c) { return get(c).getBoolean(AUTO_UPDATE, true); }
    static String updateUrl(Context c) {
        String u = get(c).getString(UPDATE_URL, "").trim();
        return u.isEmpty() ? Updater.DEFAULT_URL : u;
    }
    static int zoom(Context c) { return get(c).getInt(ZOOM, 0); }
}
