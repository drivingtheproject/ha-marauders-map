package com.professorhome.kiosk;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.media.AudioManager;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.BatteryManager;
import android.os.Build;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.util.DisplayMetrics;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;

import org.json.JSONObject;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * The page's bridge to the frame, exposed as window.fully (same method names as Fully Kiosk's JavaScript Interface,
 * so the ProfessorHome web app works unchanged) and as window.ProfessorHomeKiosk.
 * JavaScript calls arrive on a background thread; anything touching the window is posted to the UI thread.
 */
public class KioskBridge {
    /** Volumes set from the page never go below this percent: at 0 Android mutes the stream for every app. */
    static final int MIN_VOLUME_PERCENT = 5;

    private final MainActivity act;
    private final Context ctx;
    private final Map<String, String> binds = Collections.synchronizedMap(new HashMap<String, String>());
    private TextToSpeech tts;
    private boolean ttsReady;

    KioskBridge(MainActivity act) {
        this.act = act;
        this.ctx = act.getApplicationContext();
    }

    void shutdown() {
        if (tts != null) tts.shutdown();
    }

    /** Runs the page's handler for an event registered with fully.bind(event, code). */
    void fire(String event) {
        final String code = binds.get(event);
        if (code == null) return;
        act.ui.post(new Runnable() {
            @Override public void run() {
                WebView w = act.web;
                if (w != null) w.evaluateJavascript(code, null);
            }
        });
    }

    private void onUi(Runnable r) { act.ui.post(r); }

    /** Runs on the UI thread and waits (up to 2 s) so a getter can return what it changed. */
    private void onUiWait(final Runnable r) {
        final CountDownLatch done = new CountDownLatch(1);
        act.ui.post(new Runnable() { @Override public void run() { try { r.run(); } finally { done.countDown(); } } });
        try { done.await(2, TimeUnit.SECONDS); } catch (InterruptedException ignored) {}
    }

    private AudioManager audio() { return (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE); }

    private static int stream(int s) { return s < 0 || s > 10 ? AudioManager.STREAM_MUSIC : s; }

    // ---------------------------------------------------------------- sound

    /** Volume of an Android stream in percent (3 = media / music). */
    @JavascriptInterface
    public int getAudioVolume(int stream) {
        AudioManager am = audio();
        int s = stream(stream), max = am.getStreamMaxVolume(s);
        return max <= 0 ? 0 : Math.round(am.getStreamVolume(s) * 100f / max);
    }

    @JavascriptInterface
    public int getAudioVolume() { return getAudioVolume(AudioManager.STREAM_MUSIC); }

    /** Sets an Android stream's volume in percent (3 = media / music). Never below 5 %, and unmutes the stream. */
    @JavascriptInterface
    public void setAudioVolume(int level, int stream) {
        AudioManager am = audio();
        int s = stream(stream), max = am.getStreamMaxVolume(s);
        int pct = Math.max(MIN_VOLUME_PERCENT, Math.min(100, level));
        int idx = Math.min(max, Math.max(1, Math.round(pct * max / 100f)));
        if (am.getStreamVolume(s) == idx && !am.isStreamMute(s)) return;
        try {
            am.adjustStreamVolume(s, AudioManager.ADJUST_UNMUTE, 0);
            am.setStreamVolume(s, Math.min(max, idx), 0);
        } catch (SecurityException e) {
            // do-not-disturb can refuse changes to some streams; media is always allowed
        }
    }

    @JavascriptInterface
    public void setAudioVolume(int level) { setAudioVolume(level, AudioManager.STREAM_MUSIC); }

    @JavascriptInterface
    public int getMinAudioVolume() { return MIN_VOLUME_PERCENT; }

    @JavascriptInterface
    public void textToSpeech(final String text) { textToSpeech(text, ""); }

    @JavascriptInterface
    public void textToSpeech(final String text, final String locale) {
        onUi(new Runnable() {
            @Override public void run() {
                if (tts == null) {
                    tts = new TextToSpeech(ctx, new TextToSpeech.OnInitListener() {
                        @Override public void onInit(int status) {
                            ttsReady = status == TextToSpeech.SUCCESS;
                            if (ttsReady) speak(text, locale);
                        }
                    });
                } else if (ttsReady) speak(text, locale);
            }
        });
    }

    private void speak(String text, String locale) {
        if (locale != null && !locale.isEmpty()) tts.setLanguage(Locale.forLanguageTag(locale));
        tts.speak(text, TextToSpeech.QUEUE_ADD, null, "ph" + System.nanoTime());
    }

    @JavascriptInterface
    public void stopTextToSpeech() { if (tts != null) tts.stop(); }

    // ---------------------------------------------------------------- screen

    @JavascriptInterface
    public void turnScreenOn() { onUi(new Runnable() { @Override public void run() { act.screenOn(); } }); }

    /** Switches the screen off. The page keeps running (and can switch it on again) unless keepAlive is false. */
    @JavascriptInterface
    public void turnScreenOff(final boolean keepAlive) {
        onUi(new Runnable() { @Override public void run() { act.screenOff(keepAlive); } });
    }

    @JavascriptInterface
    public void turnScreenOff() { turnScreenOff(true); }

    /** Screen off that a tap wakes, whatever the "screen off" mode in the settings: black, backlight off, touch still on.
     *  The web app's night screen and 💤 Sleep use it. Fires screenOn when a tap (or motion) wakes it. */
    @JavascriptInterface
    public void turnScreenDark() {
        onUi(new Runnable() { @Override public void run() { act.screenDark(); } });
    }

    @JavascriptInterface
    public boolean getScreenOn() {
        final boolean[] on = {true};
        onUiWait(new Runnable() { @Override public void run() { on[0] = act.isScreenOn(); } });
        return on[0];
    }

    @JavascriptInterface
    public boolean isScreenOn() { return getScreenOn(); }

    /** Brightness 0-255, like Fully. Applied to the window at once, and to Android's setting when allowed. */
    @JavascriptInterface
    public void setScreenBrightness(float value) {
        final int v = Math.max(0, Math.min(255, Math.round(value)));
        Prefs.get(ctx).edit().putInt(Prefs.BRIGHTNESS, v).apply();
        onUi(new Runnable() { @Override public void run() { act.setWindowBrightness(v); } });
        try {
            if (Settings.System.canWrite(ctx)) {
                Settings.System.putInt(ctx.getContentResolver(), Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL);
                Settings.System.putInt(ctx.getContentResolver(), Settings.System.SCREEN_BRIGHTNESS, Math.max(1, v));
            } else if (Root.cached()) {
                Root.async("settings put system screen_brightness_mode 0", "settings put system screen_brightness " + Math.max(1, v));
            }
        } catch (Exception ignored) {}
    }

    @JavascriptInterface
    public int getScreenBrightness() {
        int saved = Prefs.get(ctx).getInt(Prefs.BRIGHTNESS, -1);
        if (saved >= 0) return saved;
        try { return Settings.System.getInt(ctx.getContentResolver(), Settings.System.SCREEN_BRIGHTNESS); }
        catch (Exception e) { return -1; }
    }

    /** Hands brightness back to Android's own setting. */
    @JavascriptInterface
    public void resetScreenBrightness() {
        Prefs.get(ctx).edit().putInt(Prefs.BRIGHTNESS, -1).apply();
        onUi(new Runnable() { @Override public void run() { act.setWindowBrightness(-1); } });
    }

    @JavascriptInterface
    public void keepScreenOn(final boolean on) {
        Prefs.get(ctx).edit().putBoolean(Prefs.KEEP_ON, on).apply();
        onUi(new Runnable() { @Override public void run() { act.applyKeepOn(); } });
    }

    // ---------------------------------------------------------------- page

    @JavascriptInterface
    public void loadStartUrl() { onUi(new Runnable() { @Override public void run() { act.loadStart(); } }); }

    @JavascriptInterface
    public void loadUrl(final String url) { onUi(new Runnable() { @Override public void run() { act.load(url); } }); }

    @JavascriptInterface
    public void reload() { onUi(new Runnable() { @Override public void run() { act.reload(); } }); }

    @JavascriptInterface
    public String getStartUrl() { return Prefs.url(ctx); }

    @JavascriptInterface
    public void setStartUrl(String url) { Prefs.get(ctx).edit().putString(Prefs.URL, url).apply(); }

    @JavascriptInterface
    public String getCurrentUrl() {
        final String[] u = {""};
        onUiWait(new Runnable() { @Override public void run() { if (act.web != null) u[0] = act.web.getUrl(); } });
        return u[0];
    }

    @JavascriptInterface
    public void clearCache() {
        onUi(new Runnable() { @Override public void run() { if (act.web != null) act.web.clearCache(true); } });
    }

    @JavascriptInterface
    public void restartApp() {
        onUi(new Runnable() {
            @Override public void run() {
                Intent i = new Intent(ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
                act.startActivity(i);
                act.finish();
                Runtime.getRuntime().exit(0);
            }
        });
    }

    /** Opens the kiosk settings (the PIN is still asked). */
    @JavascriptInterface
    public void showSettings() { onUi(new Runnable() { @Override public void run() { act.askPin(); } }); }

    @JavascriptInterface
    public void showToast(final String text) {
        onUi(new Runnable() { @Override public void run() { Toast.makeText(ctx, text, Toast.LENGTH_LONG).show(); } });
    }

    /** Registers JavaScript to run on an event: screenOn, screenOff, onResume, onPause, pluggedAC, unplugged,
     *  networkReconnect, networkDisconnect. Same as Fully's bind(). */
    @JavascriptInterface
    public void bind(String event, String code) {
        if (code == null || code.isEmpty()) binds.remove(event);
        else binds.put(event, code);
    }

    @JavascriptInterface
    public void startApplication(String pkg) {
        Intent i = ctx.getPackageManager().getLaunchIntentForPackage(pkg);
        if (i != null) { i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); ctx.startActivity(i); }
    }

    // ---------------------------------------------------------------- Fully-style settings (only the ones that mean something here)

    @JavascriptInterface
    public String getStringSetting(String key) {
        if ("startURL".equals(key)) return Prefs.url(ctx);
        return Prefs.get(ctx).getString("js." + key, "");
    }

    @JavascriptInterface
    public void setStringSetting(String key, String value) {
        if ("startURL".equals(key)) setStartUrl(value);
        else Prefs.get(ctx).edit().putString("js." + key, value).apply();
    }

    @JavascriptInterface
    public String getBooleanSetting(String key) {
        SharedPreferences p = Prefs.get(ctx);
        if ("keepScreenOn".equals(key)) return String.valueOf(Prefs.keepOn(ctx));
        if ("microphoneAccess".equals(key)) return String.valueOf(Prefs.mic(ctx));
        if ("autoplayVideos".equals(key) || "autoplayAudio".equals(key)) return String.valueOf(Prefs.autoplay(ctx));
        return String.valueOf(p.getBoolean("js." + key, false));
    }

    @JavascriptInterface
    public void setBooleanSetting(String key, boolean value) {
        if ("keepScreenOn".equals(key)) keepScreenOn(value);
        else Prefs.get(ctx).edit().putBoolean("js." + key, value).apply();
    }

    // ---------------------------------------------------------------- device info

    @JavascriptInterface
    public boolean isProfessorHomeKiosk() { return true; }

    @JavascriptInterface
    public String getFullyVersion() { return "ProfessorHome Kiosk " + BuildInfo.VERSION; }

    @JavascriptInterface
    public String getKioskVersion() { return BuildInfo.VERSION; }

    @JavascriptInterface
    public int getFullyVersionCode() { return 19; }

    @JavascriptInterface
    public String getWebviewVersion() {
        try {
            PackageInfo p = WebView.getCurrentWebViewPackage();
            return p == null ? "" : p.versionName;
        } catch (Exception e) { return ""; }
    }

    @JavascriptInterface
    public String getAndroidVersion() { return Build.VERSION.RELEASE; }

    @JavascriptInterface
    public int getAndroidSdk() { return Build.VERSION.SDK_INT; }

    @JavascriptInterface
    public String getDeviceModel() { return Build.MODEL; }

    @JavascriptInterface
    public String getDeviceManufacturer() { return Build.MANUFACTURER; }

    @JavascriptInterface
    public String getDeviceName() {
        String n = Settings.Global.getString(ctx.getContentResolver(), "device_name");
        return n != null ? n : Build.MODEL;
    }

    @JavascriptInterface
    public String getDeviceId() {
        return Settings.Secure.getString(ctx.getContentResolver(), Settings.Secure.ANDROID_ID);
    }

    @JavascriptInterface
    public String getIp4Address() {
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (a instanceof Inet4Address && !a.isLoopbackAddress()) return a.getHostAddress();
                }
            }
        } catch (Exception ignored) {}
        return "";
    }

    @JavascriptInterface
    public String getWifiSsid() {
        try {
            WifiInfo w = ((WifiManager) ctx.getSystemService(Context.WIFI_SERVICE)).getConnectionInfo();
            return w == null ? "" : w.getSSID().replace("\"", "");
        } catch (Exception e) { return ""; }
    }

    @JavascriptInterface
    public int getWifiSignalLevel() {
        try {
            WifiInfo w = ((WifiManager) ctx.getSystemService(Context.WIFI_SERVICE)).getConnectionInfo();
            return WifiManager.calculateSignalLevel(w.getRssi(), 100);
        } catch (Exception e) { return -1; }
    }

    @JavascriptInterface
    public int getBatteryLevel() {
        BatteryManager b = (BatteryManager) ctx.getSystemService(Context.BATTERY_SERVICE);
        return b == null ? -1 : b.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
    }

    @JavascriptInterface
    public boolean isPlugged() {
        Intent i = ctx.registerReceiver(null, new android.content.IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        return i == null || i.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0 || getBatteryLevel() <= 0;
    }

    @JavascriptInterface
    public int getDisplayWidth() { DisplayMetrics m = new DisplayMetrics(); act.getWindowManager().getDefaultDisplay().getRealMetrics(m); return m.widthPixels; }

    @JavascriptInterface
    public int getDisplayHeight() { DisplayMetrics m = new DisplayMetrics(); act.getWindowManager().getDefaultDisplay().getRealMetrics(m); return m.heightPixels; }

    @JavascriptInterface
    public boolean hasMicPermission() {
        return ctx.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }

    @JavascriptInterface
    public boolean isRooted() { return Root.cached(); }

    /** Records from every audio source for ~15 s and reports which one hears anything (JSON). Blocks: call it rarely. */
    @JavascriptInterface
    public String micTest() {
        try { return MicTest.run(ctx).toString(); } catch (Exception e) { return "{\"error\":\"" + e.getMessage() + "\"}"; }
    }

    /** Native mic for the page (see NativeMic): start returns the sample rate (0 = failed). */
    @JavascriptInterface
    public int nativeMicStart() {
        if (ctx.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) return 0;
        return NativeMic.start(ctx);
    }

    @JavascriptInterface
    public String nativeMicRead() { return NativeMic.read(); }

    @JavascriptInterface
    public void nativeMicStop() { NativeMic.stop(); }

    @JavascriptInterface
    public boolean nativeMicEnabled() { return Prefs.nativeMic(ctx) && Prefs.mic(ctx); }

    /** Downloads url (start address's host only) outside the web engine; answers window.__phFetched(id, error, type, base64). */
    @JavascriptInterface
    public void fetchNative(String id, String url) { NativeFetch.start(act, id, url); }

    /** Name of the USB mic Android sees, or "" when there is none. */
    @JavascriptInterface
    public String getMicName() {
        for (android.media.AudioDeviceInfo d : audio().getDevices(AudioManager.GET_DEVICES_INPUTS)) {
            int t = d.getType();
            if (t == android.media.AudioDeviceInfo.TYPE_USB_DEVICE || t == android.media.AudioDeviceInfo.TYPE_USB_HEADSET)
                return String.valueOf(d.getProductName()).replace("USB-Audio - ", "");
        }
        return "";
    }

    /** Turns the USB mic's capture gain to max and unmutes it (root). Returns what it did (JSON). */
    @JavascriptInterface
    public String micGain() { return MicGain.apply().toString(); }

    /** The frame's own motion sensor: {found, changed, motion, lastMotionSecondsAgo, verdict, ...}. */
    @JavascriptInterface
    public String getMotion() { return Pir.status(ctx).toString(); }

    /** Everything above in one JSON string. */
    @JavascriptInterface
    public String getInfo() {
        try {
            JSONObject o = new JSONObject();
            o.put("app", "ProfessorHome Kiosk");
            o.put("version", BuildInfo.VERSION);
            o.put("android", getAndroidVersion());
            o.put("sdk", getAndroidSdk());
            o.put("model", getDeviceModel());
            o.put("manufacturer", getDeviceManufacturer());
            o.put("deviceId", getDeviceId());
            o.put("ip", getIp4Address());
            o.put("ssid", getWifiSsid());
            o.put("webview", getWebviewVersion());
            o.put("width", getDisplayWidth());
            o.put("height", getDisplayHeight());
            o.put("volume", getAudioVolume(AudioManager.STREAM_MUSIC));
            o.put("outputs", SpeakerRoute.outputs(ctx));
            o.put("speakerForced", Prefs.forceSpeaker(ctx));
            o.put("idleSleepMinutes", Prefs.idleMin(ctx));
            o.put("pir", Pir.status(ctx));
            o.put("update", Updater.status(ctx));
            o.put("brightness", getScreenBrightness());
            o.put("screenOn", getScreenOn());
            o.put("mic", hasMicPermission());
            o.put("root", isRooted());
            o.put("startUrl", getStartUrl());
            return o.toString();
        } catch (Exception e) { return "{}"; }
    }
}
