package com.professorhome.kiosk;

import android.util.Log;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;

/** Runs shell commands as root through su, when the frame has it. Never call on the UI thread. */
final class Root {
    private static final String TAG = "PHKiosk";
    private static volatile Boolean available;

    private Root() {}

    /** True when su works for this app (checked once, then cached). */
    static boolean available() {
        if (available == null) {
            Result r = run("id");
            available = r.code == 0 && r.out.contains("uid=0");
            Log.i(TAG, "root " + (available ? "available" : "not available") + ": " + r.out.trim());
        }
        return available;
    }

    static boolean known() { return available != null; }
    static boolean cached() { return available != null && available; }

    static final class Result {
        final int code; final String out;
        Result(int code, String out) { this.code = code; this.out = out; }
    }

    /** Runs the commands in one root shell. Returns exit code -1 when su is missing or timed out. */
    static Result run(String... cmds) {
        Process p = null;
        try {
            p = new ProcessBuilder("su").redirectErrorStream(true).start();
            OutputStream os = p.getOutputStream();
            for (String c : cmds) os.write((c + "\n").getBytes("UTF-8"));
            os.write("exit\n".getBytes("UTF-8"));
            os.flush();
            os.close();
            StringBuilder sb = new StringBuilder();
            BufferedReader br = new BufferedReader(new InputStreamReader(p.getInputStream()));
            if (!finished(p, 8000)) { p.destroy(); return new Result(-1, "timeout"); }
            String line;
            while ((line = br.readLine()) != null) sb.append(line).append('\n');
            return new Result(p.exitValue(), sb.toString());
        } catch (Exception e) {
            if (p != null) p.destroy();
            return new Result(-1, String.valueOf(e.getMessage()));
        }
    }

    private static boolean finished(Process p, long ms) throws InterruptedException {
        long end = System.currentTimeMillis() + ms;
        while (true) {
            try { p.exitValue(); return true; } catch (IllegalThreadStateException running) { /* not yet */ }
            if (System.currentTimeMillis() > end) return false;
            Thread.sleep(50);
        }
    }

    /** Runs as root in the background, ignoring the result. */
    static void async(final String... cmds) {
        new Thread(new Runnable() {
            @Override public void run() { if (available()) Root.run(cmds); }
        }, "root").start();
    }
}
