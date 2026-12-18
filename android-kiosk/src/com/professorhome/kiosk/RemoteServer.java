package com.professorhome.kiosk;

import android.net.Uri;
import android.util.Log;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;

/**
 * A tiny HTTP command endpoint, so Home Assistant (or a browser) can sleep and wake the frame even when the page is busy:
 *
 *   http://<frame>:7979/?cmd=screenOff&password=<kiosk PIN>
 *
 * Commands: screenOn, screenOff, toggleScreen, reload, loadStartUrl, loadUrl&url=, setAudioVolume&level=0-100,
 * setScreenBrightness&level=0-255, restartApp, micGain (USB mic capture to max), micTest (~15 s, speak meanwhile),
 * pir (motion sensor; &find=1 lists candidate files, &on=0|1), update (check GitHub; &install=1 installs a newer kiosk), deviceInfo (or no cmd). Fully-Kiosk-style names; answers JSON.
 * Switched off in the kiosk settings, or by leaving the PIN empty.
 */
final class RemoteServer extends Thread {
    /** One server per process: a second MainActivity (or a settings save) reuses it instead of fighting for the port. */
    private static RemoteServer instance;

    static synchronized void ensure(MainActivity act, boolean on, int port) {
        if (instance != null && (!on || instance.port != port)) { instance.shutdown(); instance = null; }
        if (!on) return;
        if (instance == null) { instance = new RemoteServer(act, port); instance.start(); }
        else instance.act = act;
    }

    static synchronized void stopFor(MainActivity act) {
        if (instance != null && instance.act == act) { instance.shutdown(); instance = null; }
    }

    private volatile MainActivity act;
    private final int port;
    private volatile ServerSocket server;
    private volatile boolean running = true;

    private RemoteServer(MainActivity act, int port) {
        super("remote-server");
        this.act = act;
        this.port = port;
        setDaemon(true);
    }

    void shutdown() {
        running = false;
        try { if (server != null) server.close(); } catch (Exception ignored) {}
    }

    @Override
    public void run() {
        while (running) {
            try {
                server = new ServerSocket();
                server.setReuseAddress(true);
                server.bind(new InetSocketAddress(port));
                Log.i(MainActivity.TAG, "remote commands on port " + port);
                try {
                    while (running) {
                        final Socket s = server.accept();
                        if (!running) { s.close(); break; }
                        new Thread(new Runnable() { @Override public void run() { handle(s); } }, "remote").start();
                    }
                } finally {
                    try { server.close(); } catch (Exception ignored) {}
                }
            } catch (Exception e) {
                if (!running) return;
                Log.w(MainActivity.TAG, "remote server: " + e.getMessage() + " (port " + port + " in use? retrying in 30 s)");
                try { if (server != null) server.close(); } catch (Exception ignored) {}
                try { Thread.sleep(30000); } catch (InterruptedException ie) { return; }
            }
        }
    }

    private void handle(Socket s) {
        try {
            s.setSoTimeout(5000);
            BufferedReader in = new BufferedReader(new InputStreamReader(s.getInputStream(), "UTF-8"));
            String first = in.readLine();
            String line;
            while ((line = in.readLine()) != null && !line.isEmpty()) { /* skip headers */ }
            int code = 200;
            JSONObject res = new JSONObject();
            String[] parts = first == null ? new String[0] : first.split(" ");
            if (parts.length < 2) { code = 400; res.put("status", "Error").put("statustext", "bad request"); }
            else {
                Uri u = Uri.parse("http://x" + parts[1]);
                String pin = Prefs.pin(act);
                String pw = u.getQueryParameter("password");
                if (pw == null) pw = u.getQueryParameter("pin");
                if (pin.isEmpty() || !pin.equals(pw)) {
                    code = 401; res.put("status", "Error").put("statustext", "wrong or missing password (the kiosk PIN)");
                } else {
                    res = run(u);
                }
            }
            byte[] body = res.toString().getBytes("UTF-8");
            OutputStream out = s.getOutputStream();
            out.write(("HTTP/1.1 " + code + (code == 200 ? " OK" : " Error") + "\r\nContent-Type: application/json\r\n"
                    + "Access-Control-Allow-Origin: *\r\nContent-Length: " + body.length + "\r\nConnection: close\r\n\r\n").getBytes("UTF-8"));
            out.write(body);
            out.flush();
        } catch (Exception e) {
            Log.w(MainActivity.TAG, "remote request: " + e.getMessage());
        } finally {
            try { s.close(); } catch (Exception ignored) {}
        }
    }

    private JSONObject run(Uri u) throws Exception {
        String cmd = u.getQueryParameter("cmd");
        if (cmd == null || cmd.isEmpty()) cmd = "deviceInfo";
        KioskBridge b = act.bridge;
        JSONObject ok = new JSONObject().put("status", "OK").put("cmd", cmd);
        switch (cmd) {
            case "screenOn": case "wake": b.turnScreenOn(); break;
            case "screenOff": case "sleep": b.turnScreenOff(true); break;
            case "toggleScreen": if (b.getScreenOn()) b.turnScreenOff(true); else b.turnScreenOn(); break;
            case "reload": b.reload(); break;
            case "loadStartUrl": b.loadStartUrl(); break;
            case "loadUrl": b.loadUrl(u.getQueryParameter("url")); break;
            case "setAudioVolume": b.setAudioVolume(num(u, "level", 50), num(u, "stream", 3)); break;
            case "setScreenBrightness": b.setScreenBrightness(num(u, "level", 128)); break;
            case "restartApp": b.restartApp(); break;
            case "micTest": return MicTest.run(act).put("gain", MicGain.apply()).put("status", "OK");
            case "audioExtras": {
                String on = u.getQueryParameter("on");
                if (on != null) {
                    Prefs.get(act).edit().putBoolean(Prefs.AUDIO_EXTRAS, !"0".equals(on) && !"false".equals(on)).apply();
                    SpeakerRoute.apply(act);
                    b.reload();
                }
                return new JSONObject().put("status", "OK").put("audioExtras", Prefs.audioExtras(act));
            }
            case "fixCards": {
                String auto = u.getQueryParameter("auto");
                if (auto != null) Prefs.get(act).edit().putBoolean(Prefs.FIX_CARDS, "1".equals(auto) || "true".equals(auto)).apply();
                JSONObject r = CardOrder.fix(act).put("status", "OK").put("auto", Prefs.fixCards(act));
                if ("fixed".equals(r.optString("result"))) { Thread.sleep(3000); b.reload(); }
                return r;
            }
            case "replugMic": {
                // like pulling the USB mic out and plugging it back in; how=controller (default) | authorized | driver
                String how = u.getQueryParameter("how");
                return CardOrder.replug(how == null ? "controller" : how).put("status", "OK");
            }
            case "idleSleep": {
                String m = u.getQueryParameter("minutes");
                if (m != null) Prefs.get(act).edit().putInt(Prefs.IDLE_MIN, Math.max(0, Math.min(1440, num(u, "minutes", 0)))).apply();
                return new JSONObject().put("status", "OK").put("idleSleepMinutes", Prefs.idleMin(act));
            }
            case "speaker": return new JSONObject().put("status", "OK").put("forceUse", SpeakerRoute.apply(act)).put("outputs", SpeakerRoute.outputs(act));
            case "pir": case "motion": {
                if (u.getQueryParameter("on") != null) {
                    Prefs.get(act).edit().putBoolean(Prefs.PIR, !"0".equals(u.getQueryParameter("on"))).apply();
                    final MainActivity a = act;
                    a.ui.post(new Runnable() { @Override public void run() { a.startPir(); } });
                }
                JSONObject r = Pir.status(act).put("status", "OK");
                if ("1".equals(u.getQueryParameter("find"))) r.put("candidates", Pir.candidates());
                return r;
            }
            case "update": return ("1".equals(u.getQueryParameter("install")) ? Updater.update(act) : Updater.check(act)).put("cmd", "update");
            case "micGain": return MicGain.apply().put("status", "OK");
            case "deviceInfo": return new JSONObject(b.getInfo()).put("status", "OK");
            default: return new JSONObject().put("status", "Error").put("statustext", "unknown cmd " + cmd);
        }
        return ok;
    }

    private static int num(Uri u, String k, int def) {
        try { return Integer.parseInt(u.getQueryParameter(k)); } catch (Exception e) { return def; }
    }
}
