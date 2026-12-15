package com.professorhome.kiosk;

import android.app.AlarmManager;
import android.app.Application;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/** Restarts the kiosk a few seconds after a crash, so the frame never sits on an error dialog. */
public class KioskApp extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        final Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler() {
            @Override public void uncaughtException(Thread t, Throwable e) {
                Log.e("PHKiosk", "crash, restarting in 3 s", e);
                try {
                    Intent i = new Intent(KioskApp.this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    PendingIntent pi = PendingIntent.getActivity(KioskApp.this, 1, i, PendingIntent.FLAG_CANCEL_CURRENT);
                    AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
                    am.set(AlarmManager.RTC, System.currentTimeMillis() + 3000, pi);
                } catch (Throwable ignored) {}
                if (previous != null) previous.uncaughtException(t, e);
                else System.exit(2);
            }
        });
    }
}
