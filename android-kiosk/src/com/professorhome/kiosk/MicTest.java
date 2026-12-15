package com.professorhome.kiosk;

import android.content.Context;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.MediaRecorder;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Finds out where the mic breaks: lists Android's input devices, then records ~1 s from each audio source,
 * once as Android routes it and once forced to the USB mic, and reports how loud each was.
 * Speak or play music near the mic while it runs (about 15 s). Never on the UI thread.
 */
final class MicTest {
    private MicTest() {}

    private static final int[] SOURCES = {
            MediaRecorder.AudioSource.MIC, MediaRecorder.AudioSource.VOICE_RECOGNITION,
            MediaRecorder.AudioSource.VOICE_COMMUNICATION, MediaRecorder.AudioSource.CAMCORDER,
            MediaRecorder.AudioSource.UNPROCESSED, MediaRecorder.AudioSource.DEFAULT };
    private static final String[] NAMES = { "MIC", "VOICE_RECOGNITION", "VOICE_COMMUNICATION", "CAMCORDER", "UNPROCESSED", "DEFAULT" };

    static JSONObject run(Context ctx) throws Exception {
        NativeMic.stop();   // free the mic if the page is recording through the kiosk
        MicGain.apply();
        AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
        JSONObject out = new JSONObject();
        out.put("audioMode", am.getMode());
        out.put("micMuted", am.isMicrophoneMute());
        if (am.isMicrophoneMute()) { am.setMicrophoneMute(false); out.put("unmutedMic", true); }

        JSONArray devs = new JSONArray();
        AudioDeviceInfo usb = null;
        for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_INPUTS)) {
            JSONObject o = new JSONObject();
            o.put("id", d.getId()).put("type", typeName(d.getType())).put("name", String.valueOf(d.getProductName()));
            o.put("rates", new JSONArray(toList(d.getSampleRates()))).put("channels", new JSONArray(toList(d.getChannelCounts())));
            devs.put(o);
            if (d.getType() == AudioDeviceInfo.TYPE_USB_DEVICE || d.getType() == AudioDeviceInfo.TYPE_USB_HEADSET) usb = d;
        }
        out.put("inputs", devs);
        out.put("usbMicSeen", usb != null);

        JSONArray tests = new JSONArray();
        for (int i = 0; i < SOURCES.length; i++) {
            tests.put(record(SOURCES[i], NAMES[i], null));
            if (usb != null) tests.put(record(SOURCES[i], NAMES[i], usb));
        }
        out.put("tests", tests);

        String best = null; int bestPeak = 0;
        for (int i = 0; i < tests.length(); i++) {
            JSONObject t = tests.getJSONObject(i);
            if (t.optInt("peak", 0) > bestPeak) { bestPeak = t.optInt("peak"); best = t.getString("source") + (t.optBoolean("forcedUsb") ? " + forced USB" : ""); }
        }
        out.put("loudest", best == null ? "nothing heard on any source" : best + " (peak " + bestPeak + " of 32767)");
        return out;
    }

    private static JSONObject record(int source, String name, AudioDeviceInfo force) throws Exception {
        JSONObject r = new JSONObject().put("source", name).put("forcedUsb", force != null);
        int[] rates = { 48000, 44100, 16000 };
        for (int rate : rates) {
            int min = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            if (min <= 0) continue;
            AudioRecord rec = null;
            try {
                rec = new AudioRecord(source, rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, rate / 5));
                if (rec.getState() != AudioRecord.STATE_INITIALIZED) { rec.release(); rec = null; continue; }
                if (force != null) rec.setPreferredDevice(force);
                short[] buf = new short[rate / 10];
                rec.startRecording();
                r.put("state", rec.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING ? "recording" : "NOT recording (mic busy?)");
                int peak = 0, zeroReads = 0; double sum = 0; long n = 0;
                long end = System.currentTimeMillis() + 1100;
                int reads = 0;
                while (System.currentTimeMillis() < end) {
                    int got = rec.read(buf, 0, buf.length);
                    if (got < 0) { r.put("readError", got); break; }
                    if (got == 0) { zeroReads++; Thread.sleep(20); continue; }
                    if (reads++ < 2) continue;   // skip the first 200 ms (start-up click)
                    for (int k = 0; k < got; k++) { int v = Math.abs(buf[k]); if (v > peak) peak = v; sum += (double) buf[k] * buf[k]; }
                    n += got;
                }
                AudioDeviceInfo routed = rec.getRoutedDevice();
                rec.stop();
                if (zeroReads > 0) r.put("emptyReads", zeroReads);
                r.put("rate", rate).put("peak", peak).put("rms", n == 0 ? 0 : Math.round(Math.sqrt(sum / n)));
                r.put("routedTo", routed == null ? "?" : typeName(routed.getType()) + " " + routed.getProductName());
                return r;
            } catch (Exception e) {
                r.put("error", e.getClass().getSimpleName() + ": " + e.getMessage());
            } finally {
                if (rec != null) rec.release();
            }
        }
        if (!r.has("error")) r.put("error", "could not open at 48000/44100/16000 Hz");
        return r;
    }

    private static java.util.List<Integer> toList(int[] a) {
        java.util.List<Integer> l = new java.util.ArrayList<Integer>();
        for (int v : a) l.add(v);
        return l;
    }

    static String typeName(int t) {
        switch (t) {
            case AudioDeviceInfo.TYPE_BUILTIN_MIC: return "builtin_mic";
            case AudioDeviceInfo.TYPE_USB_DEVICE: return "usb_device";
            case AudioDeviceInfo.TYPE_USB_HEADSET: return "usb_headset";
            case AudioDeviceInfo.TYPE_USB_ACCESSORY: return "usb_accessory";
            case AudioDeviceInfo.TYPE_WIRED_HEADSET: return "wired_headset";
            case AudioDeviceInfo.TYPE_BLUETOOTH_SCO: return "bluetooth_sco";
            case AudioDeviceInfo.TYPE_TELEPHONY: return "telephony";
            case AudioDeviceInfo.TYPE_FM_TUNER: return "fm_tuner";
            case AudioDeviceInfo.TYPE_TV_TUNER: return "tv_tuner";
            case AudioDeviceInfo.TYPE_LINE_ANALOG: return "line_analog";
            case AudioDeviceInfo.TYPE_IP: return "ip";
            case AudioDeviceInfo.TYPE_BUS: return "bus";
            default: return "type" + t;
        }
    }
}
