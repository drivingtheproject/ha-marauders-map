package com.professorhome.kiosk;

import android.content.Context;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Cheap USB mics often start with their capture volume low or the capture switch off. With root this finds the
 * USB sound card(s) and, with tinymix, switches every capture switch / auto gain on and every capture volume to its maximum.
 * Never on the UI thread.
 */
final class MicGain {
    private MicGain() {}

    private static final Pattern CARD = Pattern.compile("^\\s*(\\d+)\\s*\\[.*\\]:\\s*(.*)$");
    private static final Pattern RANGE = Pattern.compile("range\\s*(-?\\d+)\\s*->\\s*(-?\\d+)");

    static Context ctx;

    static JSONObject apply() {
        JSONObject out = new JSONObject();
        try {
            if (!Root.available()) return out.put("error", "no root");
            if (ctx != null && !Prefs.audioExtras(ctx)) return out.put("error", "audio extras are off");
            Root.Result cards = Root.run("cat /proc/asound/cards");
            JSONArray done = new JSONArray();
            for (String line : cards.out.split("\n")) {
                Matcher m = CARD.matcher(line);
                if (!m.find()) continue;
                String card = m.group(1), desc = m.group(2);
                if (!desc.toLowerCase().contains("usb")) continue;
                done.put(card(card, desc));
            }
            out.put("cards", done);
            if (done.length() == 0) out.put("error", "no USB sound card in /proc/asound/cards");
        } catch (Exception e) {
            try { out.put("error", String.valueOf(e.getMessage())); } catch (Exception ignored) {}
        }
        Log.i(MainActivity.TAG, "mic gain: " + out);
        return out;
    }

    private static JSONObject card(String card, String desc) throws Exception {
        JSONObject c = new JSONObject().put("card", card).put("name", desc.trim());
        Root.Result list = Root.run("tinymix -D " + card);
        if (list.code != 0 && !list.out.contains("ctl")) return c.put("error", "tinymix: " + list.out.trim());
        JSONArray set = new JSONArray();
        for (String line : list.out.split("\n")) {
            // ctl  type  num  name  value   (tab separated; the name has spaces)
            String[] f = line.split("\t");
            if (f.length < 4 || !f[0].trim().matches("\\d+")) continue;
            String id = f[0].trim(), type = f[1].trim(), num = f[2].trim(), name = f[3].trim().split("\\s{2,}")[0];
            String lname = name.toLowerCase();
            boolean capture = lname.contains("capture") || lname.contains("agc") || lname.contains("auto gain");
            if (!capture || lname.contains("playback")) continue;
            String value;
            if ("BOOL".equals(type)) {
                value = repeat("1", num);
            } else if ("INT".equals(type) && lname.contains("volume")) {
                Root.Result one = Root.run("tinymix -D " + card + " " + id);
                Matcher r = RANGE.matcher(one.out);
                value = repeat(r.find() ? r.group(2) : "16", num);   // 16 = the usual C-Media maximum
            } else continue;
            Root.Result res = Root.run("tinymix -D " + card + " " + id + " " + value);
            set.put(name + " = " + value + (res.code == 0 ? "" : " (failed: " + res.out.trim() + ")"));
        }
        c.put("set", set);
        c.put("now", Root.run("tinymix -D " + card).out.trim());
        return c;
    }

    /** tinymix wants one value per channel. */
    private static String repeat(String v, String num) {
        int n = 1;
        try { n = Math.max(1, Math.min(8, Integer.parseInt(num))); } catch (Exception ignored) {}
        StringBuilder sb = new StringBuilder(v);
        for (int i = 1; i < n; i++) sb.append(' ').append(v);
        return sb.toString();
    }

    static void async() {
        new Thread(new Runnable() { @Override public void run() { apply(); } }, "mic-gain").start();
    }
}
