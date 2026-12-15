package com.professorhome.kiosk;

import android.content.Context;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The C-Media USB mic dongle is also a sound card with a headphone output, and Android 8 sends all media sound to a
 * USB sound card as soon as one is plugged in: the frame's own speaker goes quiet. This forces media to the speaker
 * (AudioSystem.setForceUse(FOR_MEDIA, FORCE_SPEAKER), allowed with MODIFY_AUDIO_SETTINGS). Lasts until reboot.
 */
final class SpeakerRoute {
    private static final int FOR_MEDIA = 1, FORCE_NONE = 0, FORCE_SPEAKER = 1;

    private SpeakerRoute() {}

    static String apply(Context ctx) {
        boolean on = Prefs.forceSpeaker(ctx);
        try {
            Class<?> as = Class.forName("android.media.AudioSystem");
            Object r = as.getMethod("setForceUse", int.class, int.class).invoke(null, FOR_MEDIA, on ? FORCE_SPEAKER : FORCE_NONE);
            Log.i(MainActivity.TAG, "media to speaker " + on + ": " + r);
            return String.valueOf(r);
        } catch (Throwable e) {
            Log.w(MainActivity.TAG, "force speaker", e);
            return "error: " + e;
        }
    }

    static JSONArray outputs(Context ctx) {
        JSONArray a = new JSONArray();
        AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
        try {
            for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
                a.put(new JSONObject().put("id", d.getId()).put("type", outName(d.getType())).put("name", String.valueOf(d.getProductName())));
            }
        } catch (Exception ignored) {}
        return a;
    }

    private static String outName(int t) {
        switch (t) {
            case AudioDeviceInfo.TYPE_BUILTIN_SPEAKER: return "speaker";
            case AudioDeviceInfo.TYPE_BUILTIN_EARPIECE: return "earpiece";
            case AudioDeviceInfo.TYPE_WIRED_HEADPHONES: return "headphones";
            case AudioDeviceInfo.TYPE_WIRED_HEADSET: return "headset";
            case AudioDeviceInfo.TYPE_USB_DEVICE: return "usb_device";
            case AudioDeviceInfo.TYPE_USB_HEADSET: return "usb_headset";
            case AudioDeviceInfo.TYPE_HDMI: return "hdmi";
            case AudioDeviceInfo.TYPE_LINE_ANALOG: return "line_analog";
            default: return "type" + t;
        }
    }
}
