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

            // The USB controller the mic hangs off (e.g. ff300000.usb, driver dwc2). Detaching the whole controller
            // removes the device the same way pulling the plug does, so Android sees the mic leave and come back.
            String[] ctl = controller(usbDev);
            out.put("controller", ctl[0]).put("controllerDriver", ctl[1]);
            if (ctl[0].isEmpty() || ctl[1].isEmpty()) return out.put("error", "could not find the USB controller");

            NativeMic.stop();
            steps.put(step("echo " + ctl[0] + " > " + ctl[1] + "/unbind"));   // "unplug": mic card 0 goes away
            steps.put(step("sleep 2"));
            steps.put(step("echo " + codecDev + " > " + codecDrv + "/unbind"));
            steps.put(step("sleep 1"));
            steps.put(step("echo " + codecDev + " > " + codecDrv + "/bind"));   // the codec takes card 0 again
            steps.put(step("sleep 1"));
            steps.put(step("killall audioserver"));   // init restarts it; it opens card 0 = the codec
            steps.put(step("sleep 5"));
            steps.put(step("echo " + ctl[0] + " > " + ctl[1] + "/bind"));     // "plug back in": mic becomes card 1
            steps.put(step("sleep 5"));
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

    /** {controller device, its driver path} for a USB device like "1-1". */
    static String[] controller(String usbDev) {
        String bus = usbDev.split("-")[0];
        String dev = Root.run("basename $(dirname $(readlink -f /sys/bus/usb/devices/usb" + bus + "))").out.trim();
        String drv = Root.run("readlink -f $(dirname $(readlink -f /sys/bus/usb/devices/usb" + bus + "))/driver").out.trim();
        return new String[]{dev, drv};
    }

    /** A soft "pull the plug and put it back" for the USB mic, in one of three ways (to compare on the frame). */
    static JSONObject replug(String how) {
        JSONObject out = new JSONObject();
        JSONArray steps = new JSONArray();
        try {
            if (!Root.available()) return out.put("error", "no root");
            int[] c = cards();
            if (c[0] < 0) return out.put("error", "no USB sound card");
            String usbDev = Root.run("basename $(dirname $(readlink -f /sys/class/sound/card" + c[0] + "/device))").out.trim();
            out.put("usbDevice", usbDev).put("how", how);
            NativeMic.stop();
            if ("authorized".equals(how)) {
                steps.put(step("echo 0 > /sys/bus/usb/devices/" + usbDev + "/authorized"));
                steps.put(step("sleep 3"));
                steps.put(step("echo 1 > /sys/bus/usb/devices/" + usbDev + "/authorized"));
            } else if ("driver".equals(how)) {
                steps.put(step("echo " + usbDev + " > /sys/bus/usb/drivers/usb/unbind"));
                steps.put(step("sleep 3"));
                steps.put(step("echo " + usbDev + " > /sys/bus/usb/drivers/usb/bind"));
            } else {
                String[] ctl = controller(usbDev);
                out.put("controller", ctl[0]).put("controllerDriver", ctl[1]);
                steps.put(step("echo " + ctl[0] + " > " + ctl[1] + "/unbind"));
                steps.put(step("sleep 3"));
                steps.put(step("echo " + ctl[0] + " > " + ctl[1] + "/bind"));
            }
            steps.put(step("sleep 5"));
            out.put("gain", MicGain.apply());
            int[] after = cards();
            out.put("after", "usb card " + after[0] + ", codec card " + after[1]);
        } catch (Exception e) {
            try { out.put("error", String.valueOf(e.getMessage())); } catch (Exception ignored) {}
        }
        try { out.put("steps", steps); } catch (Exception ignored) {}
        Log.i(MainActivity.TAG, "replug: " + out);
        return out;
    }

    private static String step(String cmd) {
        Root.Result r = Root.run(cmd);
        return cmd + (r.code == 0 ? "" : "  -> " + r.code + " " + r.out.trim());
    }
}
