package com.professorhome.kiosk;

import android.content.Context;
import android.os.SystemClock;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileReader;
import java.io.InputStreamReader;
import java.io.OutputStream;

/**
 * The frame's own PIR motion sensor. The S101 kernel exposes it as a file called pir_gpio_status somewhere
 * under /sys (or /proc). We find it once, then read it every half second: straight from Java when the file is
 * readable, else through one long-running root shell. A change to "motion" calls the listener.
 * Settings: Prefs.PIR (on/off), PIR_PATH (empty = find it), PIR_INVERT (for a sensor that reads 0 on motion).
 */
final class Pir {
    private static final String TAG = "PHKiosk";
    private static final String FIND = "for d in /sys/class /sys/devices/platform /sys/kernel /proc; do "
            + "find $d -maxdepth 5 \\( -name 'pir_gpio_status' -o -name '*pir*status*' -o -name 'pir_*' \\) 2>/dev/null; done | head -20";

    /** start = true on the first reading with motion, false while it goes on (twice a second). */
    interface Listener { void onMotion(boolean start); }

    private static Thread thread;
    private static volatile boolean running;
    private static volatile Process shell;
    static volatile String path = "";
    static volatile String raw = "";
    static volatile boolean motion;
    static volatile long lastMotion;   // uptime ms, 0 = never
    static volatile String how = "";   // "file", "root" or why it is not running
    static volatile String first;     // first value read; changed = the file has read something else since
    static volatile boolean changed;

    private Pir() {}

    static synchronized void start(final Context c, final Listener l) {
        stop();
        if (!Prefs.pir(c)) { how = "off in settings"; return; }
        running = true;
        thread = new Thread(new Runnable() {
            @Override public void run() { loop(c.getApplicationContext(), l); }
        }, "pir");
        thread.start();
    }

    static synchronized void stop() {
        running = false;
        Process p = shell; shell = null;
        if (p != null) p.destroy();
        if (thread != null) thread.interrupt();
        thread = null;
    }

    /** Candidate files with what they read now, for checking which one is the sensor. */
    static JSONArray candidates() {
        JSONArray a = new JSONArray();
        if (!Root.available()) return a;
        Root.Result r = Root.run(FIND);
        for (String p : r.out.split("\n")) {
            p = p.trim();
            if (!p.startsWith("/")) continue;
            String v = Root.run("cat '" + p + "' 2>&1 | head -c 200").out.trim();
            try { a.put(new JSONObject().put("path", p).put("value", v)); } catch (Exception ignored) {}
        }
        return a;
    }

    static JSONObject status(Context c) {
        JSONObject o = new JSONObject();
        try {
            o.put("on", Prefs.pir(c)).put("path", path).put("reading", how).put("raw", raw).put("motion", motion)
                    .put("found", !path.isEmpty()).put("changed", changed)
                    .put("verdict", path.isEmpty() ? "no PIR file on this frame" : changed ? "working: the value changes"
                            : "found, but the value has not changed yet (wave at the frame; if it never changes, no sensor is fitted)")
                    .put("invert", Prefs.pirInvert(c))
                    .put("lastMotionSecondsAgo", lastMotion == 0 ? -1 : (SystemClock.uptimeMillis() - lastMotion) / 1000);
        } catch (Exception ignored) {}
        return o;
    }

    private static String find(Context c) {
        String p = Prefs.pirPath(c);
        if (!p.isEmpty()) return p;
        if (!Root.available()) return "";
        String best = "";
        for (String line : Root.run(FIND).out.split("\n")) {
            line = line.trim();
            if (!line.startsWith("/")) continue;
            if (line.endsWith("pir_gpio_status")) return line;
            if (best.isEmpty()) best = line;
        }
        return best;
    }

    private static void loop(Context c, Listener l) {
        String p = find(c);
        path = p;
        if (p.isEmpty()) { how = "no sensor file found"; Log.i(TAG, "pir: no sensor file"); return; }
        boolean invert = Prefs.pirInvert(c);
        File f = new File(p);
        if (f.canRead() && readFile(f) != null) {
            how = "file";
            Log.i(TAG, "pir: reading " + p + " directly");
            while (running) {
                String v = readFile(f);
                if (v != null) update(v, invert, l);
                if (!nap(500)) return;
            }
            return;
        }
        // not readable for the app: one root shell prints it twice a second
        while (running) {
            how = "root";
            Log.i(TAG, "pir: reading " + p + " through root");
            try {
                Process sh = shell = new ProcessBuilder("su").redirectErrorStream(true).start();
                OutputStream os = sh.getOutputStream();
                os.write(("while true; do echo \"v:$(cat '" + p + "')\"; sleep 0.5 2>/dev/null || usleep 500000; done\n").getBytes("UTF-8"));
                os.flush();
                BufferedReader br = new BufferedReader(new InputStreamReader(sh.getInputStream()));
                String line;
                while (running && (line = br.readLine()) != null) {
                    if (line.startsWith("v:")) update(line.substring(2), invert, l);
                }
            } catch (Exception e) {
                how = "root shell failed: " + e.getMessage();
            }
            Process sh = shell; if (sh != null) sh.destroy();
            if (!nap(10000)) return;   // su died: try again in a bit
        }
    }

    private static void update(String v, boolean invert, Listener l) {
        raw = v.trim();
        if (first == null) first = raw; else if (!first.equals(raw)) changed = true;
        char d = 0;
        for (int i = raw.length() - 1; i >= 0; i--) { if (Character.isDigit(raw.charAt(i))) { d = raw.charAt(i); break; } }
        if (d == 0) return;
        boolean m = (d != '0') != invert;
        if (!m) { motion = false; return; }
        lastMotion = SystemClock.uptimeMillis();
        boolean start = !motion;
        motion = true;
        l.onMotion(start);
    }

    private static String readFile(File f) {
        BufferedReader r = null;
        try { r = new BufferedReader(new FileReader(f)); String s = r.readLine(); return s == null ? "" : s; }
        catch (Exception e) { return null; }
        finally { try { if (r != null) r.close(); } catch (Exception ignored) {} }
    }

    private static boolean nap(long ms) {
        try { Thread.sleep(ms); return running; } catch (InterruptedException e) { return false; }
    }
}
