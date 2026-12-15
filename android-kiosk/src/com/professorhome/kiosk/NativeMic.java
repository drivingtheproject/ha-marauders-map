package com.professorhome.kiosk;

import android.content.Context;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.util.Base64;
import android.util.Log;

import java.io.ByteArrayOutputStream;

/**
 * Records the mic natively (MIC source, forced to the USB mic when there is one: the path the mic test proves works)
 * and hands the page 16-bit mono PCM in base64 chunks. The page's getUserMedia shim turns it into a MediaStream.
 */
final class NativeMic {
    static final int RATE = 48000;
    private static final Object lock = new Object();
    private static AudioRecord rec;
    private static Thread reader;
    private static final ByteArrayOutputStream pending = new ByteArrayOutputStream();
    private static volatile boolean running;
    private static long lastRead;

    private NativeMic() {}

    /** Starts recording; returns the sample rate, or 0 when the mic can't be opened. */
    static int start(Context ctx) {
        synchronized (lock) {
            stopLocked();
            MicGain.async();
            try {
                int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
                rec = new AudioRecord(MediaRecorder.AudioSource.MIC, RATE, AudioFormat.CHANNEL_IN_MONO,
                        AudioFormat.ENCODING_PCM_16BIT, Math.max(min * 4, RATE / 2));
                if (rec.getState() != AudioRecord.STATE_INITIALIZED) { rec.release(); rec = null; return 0; }
                AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
                for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_INPUTS)) {
                    if (d.getType() == AudioDeviceInfo.TYPE_USB_DEVICE || d.getType() == AudioDeviceInfo.TYPE_USB_HEADSET) rec.setPreferredDevice(d);
                }
                rec.startRecording();
            } catch (Exception e) {
                Log.w(MainActivity.TAG, "native mic", e);
                if (rec != null) rec.release();
                rec = null;
                return 0;
            }
            pending.reset();
            running = true;
            lastRead = System.currentTimeMillis();
            final AudioRecord r = rec;
            final int boost = Math.max(1, Math.min(16, Prefs.micBoost(ctx)));
            reader = new Thread(new Runnable() {
                @Override public void run() {
                    byte[] buf = new byte[RATE / 25 * 2];   // 40 ms
                    while (running) {
                        int n = r.read(buf, 0, buf.length);
                        if (n <= 0) break;
                        if (boost > 1) {
                            // the USB mic is quiet even at full gain: amplify, clipping at full scale
                            for (int i = 0; i + 1 < n; i += 2) {
                                int v = (short) ((buf[i] & 0xff) | (buf[i + 1] << 8)) * boost;
                                if (v > 32767) v = 32767; else if (v < -32768) v = -32768;
                                buf[i] = (byte) v; buf[i + 1] = (byte) (v >> 8);
                            }
                        }
                        synchronized (lock) {
                            if (pending.size() < RATE * 2 * 5) pending.write(buf, 0, n);   // keep at most 5 s if the page stops reading
                            if (System.currentTimeMillis() - lastRead > 15000) { running = false; }   // page went away: stop
                        }
                    }
                    synchronized (lock) { if (rec == r) stopLocked(); }
                }
            }, "native-mic");
            reader.start();
            return RATE;
        }
    }

    /** PCM recorded since the last call, base64 (16-bit little-endian mono). "" when nothing new, null when stopped. */
    static String read() {
        synchronized (lock) {
            lastRead = System.currentTimeMillis();
            if (rec == null && pending.size() == 0) return null;
            if (pending.size() == 0) return "";
            String s = Base64.encodeToString(pending.toByteArray(), Base64.NO_WRAP);
            pending.reset();
            return s;
        }
    }

    static void stop() { synchronized (lock) { stopLocked(); } }

    private static void stopLocked() {
        running = false;
        if (rec != null) {
            try { rec.stop(); } catch (Exception ignored) {}
            rec.release();
            rec = null;
        }
    }
}
