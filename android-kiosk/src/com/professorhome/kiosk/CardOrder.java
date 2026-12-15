package com.professorhome.kiosk;

import android.content.Context;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * When the frame boots with the USB mic plugged in, the mic becomes sound card 0 and the frame's own codec card 1.
 * The frame's audio system always plays to card 0, so the speaker goes silent. This puts them back in order with
 * root: detach the USB device, re-probe the codec (it takes card 0 again), re-attach the USB device (card 1), and
 * restart Android's audio service. Never on the UI thread.
 */
final class CardOrder {
    private static final Pattern CARD = Pattern.compile("^\\s*(\\d+)\\s*\\[.*\\]:\\s*(.*)$");

    private CardOrder() {}

    /** Card number of the first USB card and of the first other card, from /proc/asound/cards. */
    private static int[] cards() {
        int usb = -1, codec = -1;
        for (String line : Root.run("cat /proc/asound/cards").out.split("\n")) {
            Matcher m = CARD.matcher(line);
            if (!m.find()) continue;
            int n = Integer.parseInt(m.group(1));
            boolean isUsb = m.group(2).toLowerCase().contains("usb");
            if (isUsb && usb < 0) usb = n;
            if (!isUsb && codec < 0) codec = n;
        }
        return new int[]{usb, codec};
    }

    static boolean needed() {
        if (!Root.available()) return false;
        int[] c = cards();
        return c[0] >= 0 && c[1] >= 0 && c[0] < c[1];
    }

    static JSONObject fix(Context ctx) {
        JSONObject out = new JSONObject();
        JSONArray steps = new JSONArray();
        try {
            if (!Root.available()) return out.put("error", "no root");
            int[] c = cards();
            out.put("before", "usb card " + c[0] + ", codec card " + c[1]);
            if (c[0] < 0 || c[1] < 0 || c[0] > c[1]) return out.put("result", "nothing to do");

            // the USB device behind the mic card (e.g. 1-1) and the codec's platform device + driver
            String usbDev = Root.run("basename $(dirname $(readlink -f /sys/class/sound/card" + c[0] + "/device))").out.trim();
            String codecDev = Root.run("basename $(readlink -f /sys/class/sound/card" + c[1] + "/device)").out.trim();
            String codecDrv = Root.run("readlink -f /sys/class/sound/card" + c[1] + "/device/driver").out.trim();
            out.put("usbDevice", usbDev).put("codecDevice", codecDev).put("codecDriver", codecDrv);
            if (usbDev.isEmpty() || codecDev.isEmpty() || codecDrv.isEmpty() || !usbDev.matches("\\d+-[\\d.]+"))
                return out.put("error", "could not find the devices");

            NativeMic.stop();
            steps.put(step("echo " + usbDev + " > /sys/bus/usb/drivers/usb/unbind"));
            steps.put(step("sleep 1"));
            steps.put(step("echo " + codecDev + " > " + codecDrv + "/unbind"));
            steps.put(step("sleep 1"));
            steps.put(step("echo " + codecDev + " > " + codecDrv + "/bind"));
            steps.put(step("sleep 1"));
            // restart Android's audio service BEFORE the mic comes back, so the fresh service is told about the mic
            steps.put(step("killall audioserver"));   // init restarts it; it opens card 0 = the codec again
            steps.put(step("sleep 4"));
            steps.put(step("echo " + usbDev + " > /sys/bus/usb/drivers/usb/bind"));
            steps.put(step("sleep 3"));
            // Android matched that first re-attach against its old card list (mic = card 0) and opened the codec.
            // A second "replug", with nothing else changing, makes it find the mic on its new card, like plugging it in by hand.
            steps.put(step("echo " + usbDev + " > /sys/bus/usb/drivers/usb/unbind"));
            steps.put(step("sleep 3"));
            steps.put(step("echo " + usbDev + " > /sys/bus/usb/drivers/usb/bind"));
            steps.put(step("sleep 3"));
            out.put("gain", MicGain.apply());          // the mic comes back with capture volume 0
            int[] after = cards();
            out.put("after", "usb card " + after[0] + ", codec card " + after[1]);
            out.put("result", after[1] == 0 ? "fixed" : "codec is still not card 0: reboot with the mic unplugged");
        } catch (Exception e) {
            try { out.put("error", String.valueOf(e.getMessage())); } catch (Exception ignored) {}
        }
        try { out.put("steps", steps); } catch (Exception ignored) {}
        Log.i(MainActivity.TAG, "card order: " + out);
        return out;
    }

    private static String step(String cmd) {
        Root.Result r = Root.run(cmd);
        return cmd + (r.code == 0 ? "" : "  -> " + r.code + " " + r.out.trim());
    }
}
