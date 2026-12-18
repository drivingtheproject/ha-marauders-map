package com.professorhome.kiosk;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebStorage;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

/** Kiosk settings, reached from the hidden corner gesture + PIN (or straight away on first start). */
public class SettingsActivity extends Activity {
    static final int RESULT_RELOAD = RESULT_FIRST_USER + 1;
    static final String FRAMEO = "net.frameo.frame";
    static final String FULLY = "de.ozerov.fully";

    private LinearLayout box;
    private EditText url, pin, retry, zoom, port, boost, idle;
    private CheckBox ssl, keepOn, mic, rawMic, nativeMic, gate, speaker, extras, fixCards, autoplay, immersive, remote;
    private RadioButton offPower, offDim;
    private CheckBox pirWake, autoUpdate;
    private TextView status;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.parseColor("#F7F1E3"));
        box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = dp(28);
        box.setPadding(pad, pad, pad, pad);
        scroll.addView(box);
        setContentView(scroll);

        SharedPreferences p = Prefs.get(this);

        title("ProfessorHome kiosk " + BuildInfo.VERSION);
        note("Tap the top-left corner of the screen 5 times to come back here.");

        heading("Page");
        url = field("Start address (for example https://192.168.68.10:8443/ )", Prefs.url(this), InputType.TYPE_TEXT_VARIATION_URI);
        ssl = check("Accept self-signed certificates (the NAS's https)", Prefs.ignoreSsl(this));
        extras = check("Sound & mic fixes (untick to turn ALL of the ones below off)", Prefs.audioExtras(this));
        fixCards = check("If the USB mic was plugged in at start-up, put the speaker back on its sound card (root)", Prefs.get(this).getBoolean(Prefs.FIX_CARDS, false));
        speaker = check("Always play sound on the frame's speaker (not on a USB mic's headphone socket)", Prefs.forceSpeaker(this));
        mic = check("Allow the microphone (voice notes)", Prefs.mic(this));
        nativeMic = check("Record through the kiosk (most reliable with USB mics)", Prefs.nativeMic(this));
        boost = field("Mic boost when recording through the kiosk (1 = none, default 6)", String.valueOf(Prefs.micBoost(this)), InputType.TYPE_CLASS_NUMBER);
        gate = check("Quieten background hiss between words (noise gate)", Prefs.noiseGate(this));
        rawMic = check("USB mic fixes: plain mic (no echo cancellation), offer only the mic that works", Prefs.rawMic(this));
        autoplay = check("Play sound without a tap first", Prefs.autoplay(this));
        retry = field("Try again after an error every (seconds)", String.valueOf(Prefs.retrySec(this)), InputType.TYPE_CLASS_NUMBER);
        zoom = field("Page zoom in % (0 = normal)", String.valueOf(Prefs.zoom(this)), InputType.TYPE_CLASS_NUMBER);

        heading("Screen");
        keepOn = check("Keep the screen on (the page can still switch it off)", Prefs.keepOn(this));
        idle = field("Go dark after this many minutes without a touch (0 = never). A tap wakes it.", String.valueOf(Prefs.idleMin(this)), InputType.TYPE_CLASS_NUMBER);
        pirWake = check("Wake the screen when the frame's own motion sensor sees someone (if it has one)", Prefs.pir(this));
        immersive = check("Hide the status and navigation bars", Prefs.immersive(this));
        label("When the page switches the screen off:");
        RadioGroup rg = new RadioGroup(this);
        offPower = new RadioButton(this); offPower.setText("Really switch it off (needs screen-off permission or root)"); offPower.setTextSize(17);
        offDim = new RadioButton(this); offDim.setText("Dark screen, backlight off with root (a tap wakes it)"); offDim.setTextSize(17);
        rg.addView(offPower); rg.addView(offDim);
        box.addView(rg);
        if ("dim".equals(Prefs.offMode(this))) offDim.setChecked(true); else offPower.setChecked(true);

        heading("Security");
        pin = field("Kiosk PIN (default 1234)", Prefs.pin(this), InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        remote = check("Allow commands over the network: http://<frame>:<port>/?cmd=screenOff&password=<PIN>", Prefs.remote(this));
        port = field("Port for network commands (default 7979)", String.valueOf(Prefs.remotePort(this)), InputType.TYPE_CLASS_NUMBER);
        autoUpdate = check("Update the kiosk by itself from GitHub (installs when nobody has touched it for 10 minutes)", Prefs.autoUpdate(this));

        Button save = button("Save and show the page", new View.OnClickListener() {
            @Override public void onClick(View v) { save(); }
        });
        save.setBackgroundColor(Color.parseColor("#3B2A1A"));
        save.setTextColor(Color.WHITE);

        heading("Frame");
        status = new TextView(this);
        status.setTextSize(15);
        status.setTypeface(Typeface.MONOSPACE);
        status.setPadding(0, dp(6), 0, dp(10));
        box.addView(status);

        button("Make ProfessorHome the home screen", new View.OnClickListener() {
            @Override public void onClick(View v) { makeHome(); }
        });
        button("Allow switching the screen off", new View.OnClickListener() {
            @Override public void onClick(View v) {
                Intent i = new Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN);
                i.putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, new ComponentName(SettingsActivity.this, AdminReceiver.class));
                i.putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION, "Lets the ProfessorHome page switch the screen off at night.");
                startActivity(i);
            }
        });
        button("Allow changing the brightness", new View.OnClickListener() {
            @Override public void onClick(View v) {
                startActivity(new Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, Uri.parse("package:" + getPackageName())));
            }
        });
        button("Allow the microphone", new View.OnClickListener() {
            @Override public void onClick(View v) { requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 1); }
        });
        button("Test the motion sensor", new View.OnClickListener() {
            @Override public void onClick(View v) { toast("Motion sensor: " + Pir.status(SettingsActivity.this).optString("verdict", "not started")
                    + "\nValue now: " + Pir.raw + "  (" + Pir.path + ")"); }
        });
        button("Check for a kiosk update now", new View.OnClickListener() {
            @Override public void onClick(View v) {
                toast("Checking GitHub...");
                new Thread(new Runnable() {
                    @Override public void run() {
                        final JSONObject r = Updater.check(SettingsActivity.this);
                        runOnUiThread(new Runnable() {
                            @Override public void run() {
                                if (!r.optBoolean("newer")) { toast(r.optString("status")); return; }
                                confirm("Install kiosk v" + r.optString("latest") + " now? It restarts by itself.", new Runnable() {
                                    @Override public void run() {
                                        new Thread(new Runnable() {
                                            @Override public void run() {
                                                final String st = Updater.update(SettingsActivity.this).optString("status");
                                                runOnUiThread(new Runnable() { @Override public void run() { toast(st); } });
                                            }
                                        }).start();
                                    }
                                });
                            }
                        });
                    }
                }).start();
            }
        });
        rootButton("Turn Frameo off", "pm disable-user --user 0 " + FRAMEO);
        rootButton("Turn Frameo back on", "pm enable " + FRAMEO);
        rootButton("Turn Fully Kiosk off", "pm disable-user --user 0 " + FULLY);
        rootButton("Turn Fully Kiosk back on", "pm enable " + FULLY);
        button("Clear the page's saved data and cache", new View.OnClickListener() {
            @Override public void onClick(View v) { confirm("Clear the page's saved data? Screen sign-ins on this frame are lost.", new Runnable() {
                @Override public void run() {
                    WebStorage.getInstance().deleteAllData();
                    CookieManager.getInstance().removeAllCookies(null);
                    getCacheDir().delete();
                    toast("Cleared");
                }
            }); }
        });

        heading("Leave the kiosk");
        button("Android settings", new View.OnClickListener() {
            @Override public void onClick(View v) { startActivity(new Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
        });
        button("Open Frameo", new View.OnClickListener() {
            @Override public void onClick(View v) { launch(FRAMEO); }
        });
        button("Open Fully Kiosk", new View.OnClickListener() {
            @Override public void onClick(View v) { launch(FULLY); }
        });
        button("Restart the kiosk", new View.OnClickListener() {
            @Override public void onClick(View v) {
                startActivity(new Intent(SettingsActivity.this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
                Runtime.getRuntime().exit(0);
            }
        });
        button("Back to the page without saving", new View.OnClickListener() {
            @Override public void onClick(View v) { finish(); }
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        refreshStatus();
    }

    private void refreshStatus() {
        final String pkg = getPackageName();
        new Thread(new Runnable() {
            @Override public void run() {
                final boolean root = Root.available();
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        DevicePolicyManager dpm = (DevicePolicyManager) getSystemService(DEVICE_POLICY_SERVICE);
                        boolean admin = dpm != null && dpm.isAdminActive(new ComponentName(SettingsActivity.this, AdminReceiver.class));
                        boolean micOk = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
                        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
                        ResolveInfo ri = getPackageManager().resolveActivity(home, PackageManager.MATCH_DEFAULT_ONLY);
                        boolean isHome = ri != null && ri.activityInfo != null && pkg.equals(ri.activityInfo.packageName);
                        status.setText(
                                "Home screen      " + yes(isHome) + "\n" +
                                "Root (su)        " + yes(root) + "\n" +
                                "Microphone       " + yes(micOk) + "\n" +
                                "Screen off       " + yes(admin || root) + (admin ? " (device admin)" : root ? " (root)" : "") + "\n" +
                                "Brightness       " + yes(Settings.System.canWrite(SettingsActivity.this) || root) + "\n" +
                                "Frameo           " + appState(FRAMEO) + "\n" +
                                "Fully Kiosk      " + appState(FULLY) + "\n" +
                                "Motion sensor    " + (Pir.path.isEmpty() ? "none found" : Pir.changed ? "working" : "found, no motion seen yet") + "\n" +
                                "Kiosk update     " + Updater.last + "\n" +
                                "Android " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + "), " + Build.MANUFACTURER + " " + Build.MODEL);
                    }
                });
            }
        }).start();
    }

    private String yes(boolean b) { return b ? "yes" : "no"; }

    private String appState(String pkg) {
        try {
            return getPackageManager().getApplicationInfo(pkg, 0).enabled ? "installed, on" : "installed, turned off";
        } catch (PackageManager.NameNotFoundException e) { return "not installed"; }
    }

    private void save() {
        String u = url.getText().toString().trim();
        if (!u.isEmpty() && !u.matches("(?i)^https?://.*")) u = "http://" + u;
        String newPin = pin.getText().toString().trim();
        if (newPin.length() < 4) { toast("The PIN needs at least 4 digits"); return; }
        Prefs.get(this).edit()
                .putString(Prefs.URL, u)
                .putString(Prefs.PIN, newPin)
                .putBoolean(Prefs.IGNORE_SSL, ssl.isChecked())
                .putBoolean(Prefs.MIC, mic.isChecked())
                .putBoolean(Prefs.RAW_MIC, rawMic.isChecked())
                .putBoolean(Prefs.NATIVE_MIC, nativeMic.isChecked())
                .putBoolean(Prefs.NOISE_GATE, gate.isChecked())
                .putBoolean(Prefs.FORCE_SPEAKER, speaker.isChecked())
                .putBoolean(Prefs.AUDIO_EXTRAS, extras.isChecked())
                .putBoolean(Prefs.FIX_CARDS, fixCards.isChecked())
                .putInt(Prefs.MIC_BOOST, Math.max(1, Math.min(16, num(boost, 6))))
                .putBoolean(Prefs.AUTOPLAY, autoplay.isChecked())
                .putBoolean(Prefs.KEEP_ON, keepOn.isChecked())
                .putBoolean(Prefs.IMMERSIVE, immersive.isChecked())
                .putBoolean(Prefs.REMOTE, remote.isChecked())
                .putInt(Prefs.REMOTE_PORT, Math.max(1024, Math.min(65535, num(port, 7979))))
                .putString(Prefs.OFF_MODE, offDim.isChecked() ? "dim" : "power")
                .putInt(Prefs.RETRY_SEC, num(retry, 15))
                .putInt(Prefs.IDLE_MIN, Math.max(0, Math.min(1440, num(idle, 0))))
                .putInt(Prefs.ZOOM, num(zoom, 0))
                .putBoolean(Prefs.PIR, pirWake.isChecked())
                .putBoolean(Prefs.AUTO_UPDATE, autoUpdate.isChecked())
                .apply();
        if (u.isEmpty()) { toast("Enter the start address first"); return; }
        setResult(RESULT_RELOAD);
        finish();
    }

    private void makeHome() {
        final String cmp = getPackageName() + "/.MainActivity";
        new Thread(new Runnable() {
            @Override public void run() {
                final boolean ok = Root.available() && Root.run("cmd package set-home-activity " + cmp).code == 0;
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        if (ok) { toast("ProfessorHome is now the home screen"); refreshStatus(); }
                        else {
                            // no root: Android's own picker, choose ProfessorHome + Always
                            toast("Pick ProfessorHome, then Always");
                            startActivity(new Intent(Settings.ACTION_HOME_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                        }
                    }
                });
            }
        }).start();
    }

    private void rootButton(final String text, final String cmd) {
        button(text, new View.OnClickListener() {
            @Override public void onClick(View v) {
                confirm(text + "?", new Runnable() {
                    @Override public void run() {
                        new Thread(new Runnable() {
                            @Override public void run() {
                                final Root.Result r = Root.available() ? Root.run(cmd) : null;
                                runOnUiThread(new Runnable() {
                                    @Override public void run() {
                                        if (r == null) toast("Needs root. Over adb instead: adb shell " + cmd);
                                        else toast(r.code == 0 ? "Done" : "Didn't work: " + r.out.trim());
                                        refreshStatus();
                                    }
                                });
                            }
                        }).start();
                    }
                });
            }
        });
    }

    private void launch(String pkg) {
        Intent i = getPackageManager().getLaunchIntentForPackage(pkg);
        if (i == null) { toast("Not installed or turned off"); return; }
        startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    private void confirm(String q, final Runnable yes) {
        new AlertDialog.Builder(this).setMessage(q)
                .setPositiveButton("Yes", new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface d, int w) { yes.run(); } })
                .setNegativeButton("No", null).show();
    }

    private int num(EditText e, int def) {
        try { return Integer.parseInt(e.getText().toString().trim()); } catch (Exception x) { return def; }
    }

    private void toast(String s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }

    // ---------------------------------------------------------------- tiny layout helpers

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private void title(String s) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(28); t.setTypeface(Typeface.DEFAULT_BOLD); t.setTextColor(Color.parseColor("#3B2A1A"));
        box.addView(t);
    }

    private void heading(String s) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(21); t.setTypeface(Typeface.DEFAULT_BOLD); t.setTextColor(Color.parseColor("#7A4E1D"));
        t.setPadding(0, dp(22), 0, dp(6));
        box.addView(t);
    }

    private void note(String s) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(15); t.setTextColor(Color.DKGRAY);
        box.addView(t);
    }

    private void label(String s) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(16); t.setTextColor(Color.BLACK); t.setPadding(0, dp(8), 0, 0);
        box.addView(t);
    }

    private EditText field(String hint, String value, int type) {
        label(hint);
        EditText e = new EditText(this);
        e.setText(value); e.setSingleLine(true); e.setTextSize(18);
        e.setInputType(InputType.TYPE_CLASS_TEXT | type);
        if ((type & InputType.TYPE_MASK_CLASS) == InputType.TYPE_CLASS_NUMBER) e.setInputType(type);
        box.addView(e, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return e;
    }

    private CheckBox check(String text, boolean on) {
        CheckBox c = new CheckBox(this);
        c.setText(text); c.setChecked(on); c.setTextSize(17);
        box.addView(c);
        return c;
    }

    private Button button(String text, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(text); b.setAllCaps(false); b.setTextSize(17); b.setGravity(Gravity.CENTER);
        b.setOnClickListener(l);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(6);
        box.addView(b, lp);
        return b;
    }
}
