package com.professorhome.kiosk;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.admin.DevicePolicyManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.text.InputType;
import android.util.Log;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

/**
 * The kiosk: one full-screen WebView showing the ProfessorHome web app.
 * It is the frame's home screen, starts on boot, hides the system bars, grants the mic and autoplays sound,
 * and gives the page a Fully-Kiosk-compatible bridge (window.fully) for volume, screen and brightness.
 * Grown-ups open the settings by tapping the top-left corner 5 times, then entering the PIN.
 */
public class MainActivity extends Activity {
    static final String TAG = "PHKiosk";
    static final int REQ_MIC = 11, REQ_FILE = 12, REQ_SETTINGS = 13;
    private static final int CORNER_TAPS = 5;
    private static final long CORNER_WINDOW_MS = 3000;

    final Handler ui = new Handler(Looper.getMainLooper());
    FrameLayout root;
    WebView web;
    private TextView errorView;
    private View blackout;
    KioskBridge bridge;
    private RemoteServer remote;

    private String loadedUrl = "";
    private boolean mainFrameFailed;
    private PermissionRequest pendingPermission;
    private ValueCallback<Uri[]> fileCallback;
    private PowerManager.WakeLock cpuLock;
    volatile boolean screenOffByPage;
    private int cornerTaps;
    private long cornerFirstTap;
    private boolean pinOpen;

    private final Runnable retry = new Runnable() {
        @Override public void run() { if (mainFrameFailed) reload(); }
    };

    // ---------------------------------------------------------------- lifecycle

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_FULLSCREEN);
        applyKeepOn();

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        setContentView(root);

        bridge = new KioskBridge(this);
        WebView.setWebContentsDebuggingEnabled(true);   // chrome://inspect over adb, handy on a frame with no keyboard
        createWebView();

        errorView = new TextView(this);
        errorView.setTextColor(Color.parseColor("#F2E3C4"));
        errorView.setBackgroundColor(Color.parseColor("#2A1E12"));
        errorView.setTextSize(22);
        errorView.setGravity(Gravity.CENTER);
        errorView.setPadding(60, 60, 60, 60);
        errorView.setVisibility(View.GONE);
        errorView.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (Prefs.url(MainActivity.this).isEmpty()) openSettings(); else reload();
            }
        });
        root.addView(errorView, new FrameLayout.LayoutParams(-1, -1));

        blackout = new View(this);
        blackout.setBackgroundColor(Color.BLACK);
        blackout.setVisibility(View.GONE);
        blackout.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { screenOn(); }
        });
        root.addView(blackout, new FrameLayout.LayoutParams(-1, -1));

        IntentFilter f = new IntentFilter(Intent.ACTION_SCREEN_ON);
        f.addAction(Intent.ACTION_SCREEN_OFF);
        f.addAction(Intent.ACTION_POWER_CONNECTED);
        f.addAction(Intent.ACTION_POWER_DISCONNECTED);
        f.addAction("android.hardware.usb.action.USB_DEVICE_ATTACHED");
        registerReceiver(systemEvents, f);
        try {
            ((ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE)).registerDefaultNetworkCallback(netCallback);
        } catch (Exception e) { Log.w(TAG, "network callback", e); }

        rootSetup();
        askMic();
        startRemote();

        if (Prefs.url(this).isEmpty()) openSettings();    // first start: nothing to show yet, so no PIN
        else loadStart();
    }

    @Override
    protected void onResume() {
        super.onResume();
        applyKeepOn();
        hideBars();
        if (!screenOffByPage) setWindowBrightness(Prefs.get(this).getInt(Prefs.BRIGHTNESS, -1));
        String url = Prefs.url(this);
        if (!url.isEmpty() && !url.equals(loadedUrl)) { applyWebSettings(); loadStart(); }
        bridge.fire("onResume");
    }

    @Override
    protected void onPause() {
        super.onPause();
        // the WebView is NOT paused: the page keeps listening to Home Assistant while the screen is off
        bridge.fire("onPause");
    }

    @Override
    protected void onDestroy() {
        try { unregisterReceiver(systemEvents); } catch (Exception ignored) {}
        try { ((ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE)).unregisterNetworkCallback(netCallback); } catch (Exception ignored) {}
        releaseCpu();
        if (remote != null) remote.shutdown();
        bridge.shutdown();
        if (web != null) web.destroy();
        super.onDestroy();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent != null && intent.getBooleanExtra("settings", false)) askPin();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideBars();
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        // otherwise stay: this is the home screen
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        // a keyboard's F12 or the menu key also opens the settings (after the PIN)
        if (keyCode == KeyEvent.KEYCODE_MENU || keyCode == KeyEvent.KEYCODE_F12) { askPin(); return true; }
        return super.onKeyDown(keyCode, event);
    }

    // ---------------------------------------------------------------- the hidden admin gesture

    @Override
    public boolean dispatchTouchEvent(MotionEvent ev) {
        if (ev.getActionMasked() == MotionEvent.ACTION_DOWN) {
            float corner = 140 * getResources().getDisplayMetrics().density / 1.5f;
            if (ev.getX() < corner && ev.getY() < corner) {
                long now = SystemClock.uptimeMillis();
                if (cornerTaps == 0 || now - cornerFirstTap > CORNER_WINDOW_MS) { cornerTaps = 0; cornerFirstTap = now; }
                if (++cornerTaps >= CORNER_TAPS) { cornerTaps = 0; askPin(); }
            } else {
                cornerTaps = 0;
            }
        }
        return super.dispatchTouchEvent(ev);
    }

    void askPin() {
        if (pinOpen) return;
        pinOpen = true;
        final EditText pin = new EditText(this);
        pin.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        pin.setHint("PIN");
        pin.setGravity(Gravity.CENTER);
        pin.setTextSize(28);
        final AlertDialog d = new AlertDialog.Builder(this)
                .setTitle("ProfessorHome kiosk")
                .setMessage("Grown-ups only: enter the kiosk PIN")
                .setView(pin)
                .setPositiveButton("Open settings", new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface di, int w) {
                        if (pin.getText().toString().equals(Prefs.pin(MainActivity.this))) openSettings();
                        else Toast.makeText(MainActivity.this, "Wrong PIN", Toast.LENGTH_SHORT).show();
                    }
                })
                .setNegativeButton("Cancel", null)
                .create();
        d.setOnDismissListener(new DialogInterface.OnDismissListener() {
            @Override public void onDismiss(DialogInterface di) { pinOpen = false; hideBars(); }
        });
        d.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE);
        d.show();
        ui.postDelayed(new Runnable() { @Override public void run() { if (d.isShowing()) d.dismiss(); } }, 60000);
    }

    void openSettings() {
        startActivityForResult(new Intent(this, SettingsActivity.class), REQ_SETTINGS);
    }

    // ---------------------------------------------------------------- the web view

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void createWebView() {
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        applyWebSettings();
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.addJavascriptInterface(bridge, "fully");             // same name and methods as Fully Kiosk: the web app works unchanged
        web.addJavascriptInterface(bridge, "ProfessorHomeKiosk");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        root.addView(web, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private void applyWebSettings() {
        if (web == null) return;
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(!Prefs.autoplay(this));
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setAllowFileAccess(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);
        String ua = s.getUserAgentString();
        if (ua != null && !ua.contains("ProfessorHomeKiosk")) s.setUserAgentString(ua + " ProfessorHomeKiosk/" + BuildInfo.VERSION);
        int zoom = Prefs.zoom(this);
        web.setInitialScale(zoom > 0 ? zoom : 0);
    }

    void loadStart() {
        String url = Prefs.url(this);
        if (url.isEmpty() || web == null) return;
        loadedUrl = url;
        load(url);
    }

    void load(String url) {
        if (web == null) return;
        mainFrameFailed = false;
        ui.removeCallbacks(retry);
        web.loadUrl(url);
    }

    void reload() {
        if (web == null) return;
        mainFrameFailed = false;
        ui.removeCallbacks(retry);
        errorView.setVisibility(View.GONE);
        String cur = web.getUrl();
        if (cur == null || cur.startsWith("data:") || cur.equals("about:blank")) loadStart();
        else web.reload();
    }

    String startUrl() { return loadedUrl.isEmpty() ? Prefs.url(this) : loadedUrl; }

    private void showError(String what) {
        mainFrameFailed = true;
        int sec = Math.max(5, Prefs.retrySec(this));
        errorView.setText("Can't reach ProfessorHome\n\n" + startUrl() + "\n" + what
                + "\n\nTrying again every " + sec + " s. Tap to try now.\nTap the top-left corner 5 times for settings.");
        errorView.setVisibility(View.VISIBLE);
        ui.removeCallbacks(retry);
        ui.postDelayed(retry, sec * 1000L);
    }

    /** Many Android audio drivers only route the plain MIC source to a USB mic. Chromium asks for the
     *  VOICE_COMMUNICATION source whenever echo cancellation is on (the default), which then records silence.
     *  This wraps getUserMedia so the page gets the mic without echo cancellation / noise suppression / auto gain,
     *  and enumerateDevices so the page only offers the one mic that works. */
    private static final String RAW_MIC_JS =
            "(function(){var md=navigator.mediaDevices;if(!md||md.__phRaw)return;md.__phRaw=1;var g=md.getUserMedia.bind(md);"
            + "md.getUserMedia=function(c){try{if(c&&c.audio){var a=c.audio===true?{}:Object.assign({},c.audio);"
            + "if(a.echoCancellation===undefined)a.echoCancellation=false;if(a.noiseSuppression===undefined)a.noiseSuppression=false;"
            + "if(a.autoGainControl===undefined)a.autoGainControl=false;delete a.deviceId;c=Object.assign({},c,{audio:a});}}catch(e){}return g(c);};"
            // Android routes the default mic to the USB mic by itself; the other entries are a fake built-in mic
            // that records silence. So the page sees one mic, named after the USB mic, and device ids are ignored.
            + "var en=md.enumerateDevices.bind(md);md.enumerateDevices=function(){return en().then(function(l){"
            + "var k=window.ProfessorHomeKiosk,n='';try{n=k&&k.getMicName?k.getMicName():'';}catch(e){}"
            + "var out=[],one=null;l.forEach(function(d){if(d.kind!=='audioinput'){out.push(d);return;}if(!one)one=d;});"
            + "if(one)out.unshift({deviceId:'default',groupId:one.groupId,kind:'audioinput',label:n||one.label||'Microphone',toJSON:function(){return this;}});"
            + "return out;});};})();";

    private void injectRawMic(WebView view) {
        if (Prefs.rawMic(this)) view.evaluateJavascript(RAW_MIC_JS, null);
    }

    private class Client extends WebViewClient {
        @Override
        public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
            injectRawMic(view);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            injectRawMic(view);
            if (!mainFrameFailed) errorView.setVisibility(View.GONE);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
            if (req.isForMainFrame()) showError(String.valueOf(err.getDescription()));
        }

        @Override
        public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
            // the NAS uses a self-signed certificate for https (needed for the mic)
            if (Prefs.ignoreSsl(MainActivity.this)) handler.proceed();
            else { handler.cancel(); showError("Certificate not trusted (turn on \"Accept self-signed certificates\")"); }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            String scheme = req.getUrl().getScheme();
            return !("http".equals(scheme) || "https".equals(scheme) || "about".equals(scheme) || "data".equals(scheme) || "blob".equals(scheme));
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // the page's renderer crashed or was killed for memory: build a fresh WebView instead of letting the app die
            Log.e(TAG, "renderer gone (crash=" + detail.didCrash() + "), recreating the WebView");
            root.removeView(view);
            view.destroy();
            if (view == web) {
                web = null;
                ui.postDelayed(new Runnable() { @Override public void run() { createWebView(); loadStart(); } }, 1500);
            }
            return true;
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(final PermissionRequest request) {
            ui.post(new Runnable() {
                @Override public void run() {
                    if (!Prefs.mic(MainActivity.this)) { request.deny(); return; }
                    for (String r : request.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) MicGain.async();
                    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                        request.grant(request.getResources());
                    } else {
                        pendingPermission = request;
                        requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
                    }
                }
            });
        }

        @Override
        public boolean onConsoleMessage(ConsoleMessage m) {
            Log.d(TAG, "console " + m.messageLevel() + " " + m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
            return true;
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            try {
                startActivityForResult(params.createIntent(), REQ_FILE);
                return true;
            } catch (Exception e) {
                fileCallback = null;
                return false;
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        if (code != REQ_MIC || pendingPermission == null) return;
        boolean ok = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
        if (ok) pendingPermission.grant(pendingPermission.getResources());
        else pendingPermission.deny();
        pendingPermission = null;
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code == REQ_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCallback = null;
        } else if (code == REQ_SETTINGS) {
            applyWebSettings();
            applyKeepOn();
            startRemote();
            if (result == SettingsActivity.RESULT_RELOAD) loadStart();
            if (Prefs.url(this).isEmpty()) {
                errorView.setText("No start address yet.\n\nTap here to set it.");
                errorView.setVisibility(View.VISIBLE);
            }
        }
        super.onActivityResult(code, result, data);
    }

    // ---------------------------------------------------------------- kiosk window

    void hideBars() {
        if (!Prefs.immersive(this)) {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
            return;
        }
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_FULLSCREEN);
    }

    void applyKeepOn() {
        if (Prefs.keepOn(this) && !screenOffByPage) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    /** Brightness of this window, 0-255, or -1 to follow the system setting. */
    void setWindowBrightness(int v) {
        WindowManager.LayoutParams lp = getWindow().getAttributes();
        lp.screenBrightness = v < 0 ? WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE : Math.max(0.01f, Math.min(1f, v / 255f));
        getWindow().setAttributes(lp);
    }

    // ---------------------------------------------------------------- screen on / off (called by the bridge on the UI thread)

    boolean isScreenOn() {
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        return pm.isInteractive() && blackout.getVisibility() != View.VISIBLE;
    }

    void screenOff(boolean keepAlive) {
        screenOffByPage = true;
        applyKeepOn();
        if (keepAlive) holdCpu();
        if ("dim".equals(Prefs.offMode(this))) { dimOff(); return; }
        DevicePolicyManager dpm = (DevicePolicyManager) getSystemService(DEVICE_POLICY_SERVICE);
        ComponentName admin = new ComponentName(this, AdminReceiver.class);
        if (dpm != null && dpm.isAdminActive(admin)) {
            try { dpm.lockNow(); return; } catch (Exception e) { Log.w(TAG, "lockNow", e); }
        }
        if (Root.cached()) { Root.async("input keyevent 223"); return; }   // KEYCODE_SLEEP
        dimOff();   // no admin and no root: black screen, backlight as low as it goes
    }

    private void dimOff() {
        blackout.setVisibility(View.VISIBLE);
        blackout.bringToFront();
        setWindowBrightness(0);
        bridge.fire("screenOff");
    }

    @SuppressWarnings("deprecation")
    void screenOn() {
        screenOffByPage = false;
        if (blackout.getVisibility() == View.VISIBLE) {
            blackout.setVisibility(View.GONE);
            setWindowBrightness(Prefs.get(this).getInt(Prefs.BRIGHTNESS, -1));
            bridge.fire("screenOn");
        }
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        if (!pm.isInteractive()) {
            PowerManager.WakeLock wl = pm.newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK
                    | PowerManager.ACQUIRE_CAUSES_WAKEUP | PowerManager.ON_AFTER_RELEASE, "ph:wake");
            wl.acquire(3000);
            ui.postDelayed(new Runnable() {
                @Override public void run() {
                    PowerManager p = (PowerManager) getSystemService(POWER_SERVICE);
                    if (!p.isInteractive() && Root.cached()) Root.async("input keyevent 224");   // KEYCODE_WAKEUP
                }
            }, 800);
        }
        applyKeepOn();
        releaseCpu();
        hideBars();
    }

    private void holdCpu() {
        if (cpuLock == null) {
            cpuLock = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ph:keepalive");
            cpuLock.setReferenceCounted(false);
        }
        if (!cpuLock.isHeld()) cpuLock.acquire();
    }

    private void releaseCpu() {
        if (cpuLock != null && cpuLock.isHeld()) cpuLock.release();
    }

    private final BroadcastReceiver systemEvents = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            String a = i.getAction();
            if (Intent.ACTION_SCREEN_ON.equals(a)) { bridge.fire("screenOn"); hideBars(); }
            else if (Intent.ACTION_SCREEN_OFF.equals(a)) bridge.fire("screenOff");
            else if (Intent.ACTION_POWER_CONNECTED.equals(a)) bridge.fire("pluggedAC");
            else if (Intent.ACTION_POWER_DISCONNECTED.equals(a)) bridge.fire("unplugged");
            else if ("android.hardware.usb.action.USB_DEVICE_ATTACHED".equals(a)) {
                // the sound card appears a moment after the device
                ui.postDelayed(new Runnable() { @Override public void run() { MicGain.async(); } }, 3000);
            }
        }
    };

    private final ConnectivityManager.NetworkCallback netCallback = new ConnectivityManager.NetworkCallback() {
        @Override public void onAvailable(Network n) {
            ui.post(new Runnable() {
                @Override public void run() {
                    bridge.fire("networkReconnect");
                    if (mainFrameFailed) ui.postDelayed(retry, 2000);
                }
            });
        }
        @Override public void onLost(Network n) {
            ui.post(new Runnable() { @Override public void run() { bridge.fire("networkDisconnect"); } });
        }
    };

    /** (Re)starts the HTTP command endpoint to match the settings. */
    private void startRemote() {
        if (remote != null) { remote.shutdown(); remote = null; }
        if (Prefs.remote(this)) { remote = new RemoteServer(this, Prefs.remotePort(this)); remote.start(); }
    }

    // ---------------------------------------------------------------- permissions

    private void askMic() {
        if (Prefs.mic(this) && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
        }
    }

    /** With root, grant everything once so no dialog ever shows on the frame. Harmless without root. */
    private void rootSetup() {
        final String pkg = getPackageName();
        new Thread(new Runnable() {
            @Override public void run() {
                if (!Root.available()) return;
                Root.run("pm grant " + pkg + " android.permission.RECORD_AUDIO",
                        "pm grant " + pkg + " android.permission.READ_EXTERNAL_STORAGE",
                        "appops set " + pkg + " WRITE_SETTINGS allow",
                        "dumpsys deviceidle whitelist +" + pkg,
                        "dpm set-active-admin " + pkg + "/.AdminReceiver");
                MicGain.apply();
            }
        }, "root-setup").start();
    }
}
