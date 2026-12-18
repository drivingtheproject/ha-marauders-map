package com.professorhome.kiosk;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.util.Log;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;

/**
 * Updates the kiosk from GitHub, so the frame never needs adb again.
 * It reads build/version.json from the repository's main branch (written by build.sh next to the APK):
 *   {"versionCode": 20, "versionName": "1.5.0", "apk": "ProfessorHome.apk", "sha256": "..."}
 * When versionCode is higher than ours it downloads the APK, checks the SHA-256, the package name and that it is
 * signed with the SAME key as this app, then installs it with root (pm install -r) and starts the kiosk again.
 * Never call on the UI thread.
 */
final class Updater {
    private static final String TAG = "PHKiosk";
    static final String DEFAULT_URL =
            "https://raw.githubusercontent.com/drivingtheproject/ha-marauders-map/main/android-kiosk/build/version.json";
    static volatile String last = "not checked yet";
    static volatile long lastCheck;   // wall clock ms

    private Updater() {}

    static int myCode(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode; } catch (Exception e) { return 0; }
    }

    /** Reads version.json. Result: current, latest, latestName, newer (and error when it failed). */
    static JSONObject check(Context c) {
        JSONObject r = new JSONObject();
        try {
            r.put("current", BuildInfo.VERSION).put("currentCode", myCode(c)).put("source", Prefs.updateUrl(c));
            JSONObject v = new JSONObject(new String(get(Prefs.updateUrl(c) + "?t=" + System.currentTimeMillis(), 64 * 1024), "UTF-8"));
            int code = v.optInt("versionCode");
            r.put("latest", v.optString("versionName")).put("latestCode", code).put("newer", code > myCode(c)).put("info", v);
            last = code > myCode(c) ? "v" + v.optString("versionName") + " is available" : "up to date (v" + BuildInfo.VERSION + ")";
        } catch (Exception e) {
            last = "check failed: " + e.getMessage();
            try { r.put("newer", false).put("error", String.valueOf(e.getMessage())); } catch (Exception ignored) {}
        }
        lastCheck = System.currentTimeMillis();
        try { r.put("status", last); } catch (Exception ignored) {}
        return r;
    }

    /** Checks and, when there is a newer version, installs it. The app restarts when it works. */
    static JSONObject update(Context c) {
        JSONObject r = check(c);
        if (!r.optBoolean("newer")) return r;
        JSONObject v = r.optJSONObject("info");
        try {
            if (!Root.available()) { last = "v" + v.optString("versionName") + " is available, but installing it needs root"; return r.put("status", last); }
            URL base = new URL(Prefs.updateUrl(c));
            String apkUrl = new URL(base, v.optString("apk", "ProfessorHome.apk")).toString();
            last = "downloading v" + v.optString("versionName");
            byte[] apk = get(apkUrl + "?t=" + System.currentTimeMillis(), 64 * 1024 * 1024);
            String sha = hex(MessageDigest.getInstance("SHA-256").digest(apk));
            String want = v.optString("sha256", "");
            if (!want.isEmpty() && !want.equalsIgnoreCase(sha)) throw new Exception("download damaged (SHA-256 differs)");
            File f = new File(c.getFilesDir(), "update.apk");
            FileOutputStream out = new FileOutputStream(f);
            try { out.write(apk); } finally { out.close(); }
            PackageManager pm = c.getPackageManager();
            @SuppressWarnings("deprecation")
            PackageInfo pi = pm.getPackageArchiveInfo(f.getPath(), PackageManager.GET_SIGNATURES);
            if (pi == null || !c.getPackageName().equals(pi.packageName)) throw new Exception("not a ProfessorHome kiosk APK");
            if (pi.versionCode <= myCode(c)) throw new Exception("the APK is not newer than this app");
            @SuppressWarnings("deprecation")
            Signature[] mine = pm.getPackageInfo(c.getPackageName(), PackageManager.GET_SIGNATURES).signatures;
            if (pi.signatures == null || !Arrays.equals(mine, pi.signatures))
                throw new Exception("signed with a different key than this app (only APKs built with your key can update it)");
            last = "installing v" + pi.versionName + ": the kiosk restarts in a moment";
            Log.i(TAG, "update: " + last);
            String tmp = "/data/local/tmp/ph-update.apk", sh = "/data/local/tmp/ph-update.sh";
            String act = c.getPackageName() + "/.MainActivity";
            Root.Result res = Root.run(
                    "cp '" + f.getPath() + "' " + tmp + " && chmod 644 " + tmp,
                    "echo 'sleep 2; pm install -r " + tmp + " > /data/local/tmp/ph-update.log 2>&1; sleep 1; am start -n " + act + "; rm -f " + tmp + "' > " + sh,
                    "nohup sh " + sh + " > /dev/null 2>&1 < /dev/null &",
                    "echo started");
            if (!res.out.contains("started")) throw new Exception("root install did not start: " + res.out.trim());
            return r.put("status", last).put("installing", pi.versionName);
        } catch (Exception e) {
            last = "update failed: " + e.getMessage();
            Log.w(TAG, "update", e);
            try { r.put("status", last); } catch (Exception ignored) {}
            return r;
        }
    }

    /** What the last check or install said, plus the log of the last root install. */
    static JSONObject status(Context c) {
        JSONObject o = new JSONObject();
        try {
            o.put("version", BuildInfo.VERSION).put("auto", Prefs.autoUpdate(c)).put("source", Prefs.updateUrl(c)).put("last", last)
                    .put("lastCheck", lastCheck);
        } catch (Exception ignored) {}
        return o;
    }

    private static byte[] get(String u, int max) throws Exception {
        HttpURLConnection con = (HttpURLConnection) new URL(u).openConnection();
        con.setConnectTimeout(15000);
        con.setReadTimeout(60000);
        con.setInstanceFollowRedirects(true);
        con.setRequestProperty("User-Agent", "ProfessorHomeKiosk/" + BuildInfo.VERSION);
        try {
            int code = con.getResponseCode();
            if (code != 200) throw new Exception("HTTP " + code + " from " + u.replaceAll("\\?t=\\d+$", ""));
            InputStream in = con.getInputStream();
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) {
                bo.write(buf, 0, n);
                if (bo.size() > max) throw new Exception("file too big");
            }
            return bo.toByteArray();
        } finally { con.disconnect(); }
    }

    private static String hex(byte[] b) {
        StringBuilder sb = new StringBuilder();
        for (byte x : b) sb.append(String.format("%02x", x & 0xff));
        return sb.toString();
    }
}
