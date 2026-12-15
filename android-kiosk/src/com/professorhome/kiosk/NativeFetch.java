package com.professorhome.kiosk;

import android.net.Uri;
import android.util.Base64;
import android.util.Log;
import android.webkit.CookieManager;
import android.webkit.WebView;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.cert.X509Certificate;

import javax.net.ssl.HostnameVerifier;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSession;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

/**
 * Downloads a file for the page outside the web engine. The frame's media player rejects the NAS's self-signed
 * certificate (net_error -202) even after the page itself was allowed, so voice notes are fetched here and played
 * from memory. Only for the start address's own host, and only when "Accept self-signed certificates" is on.
 */
final class NativeFetch {
    private static final int MAX = 30 * 1024 * 1024;

    private NativeFetch() {}

    static void start(final MainActivity act, final String id, final String url) {
        new Thread(new Runnable() {
            @Override public void run() {
                String ct = "", b64 = null, err = null;
                try {
                    Uri u = Uri.parse(url), start = Uri.parse(Prefs.url(act));
                    if (u.getHost() == null || !u.getHost().equalsIgnoreCase(start.getHost())) throw new Exception("not the start address's host");
                    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                    if (c instanceof HttpsURLConnection && Prefs.ignoreSsl(act)) trustAll((HttpsURLConnection) c, u.getHost());
                    c.setConnectTimeout(8000);
                    c.setReadTimeout(20000);
                    String cookie = CookieManager.getInstance().getCookie(url);
                    if (cookie != null) c.setRequestProperty("Cookie", cookie);
                    int code = c.getResponseCode();
                    if (code / 100 != 2) throw new Exception("HTTP " + code);
                    ct = c.getContentType() == null ? "" : c.getContentType();
                    ByteArrayOutputStream bo = new ByteArrayOutputStream();
                    try (InputStream in = c.getInputStream()) {
                        byte[] buf = new byte[16384]; int n;
                        while ((n = in.read(buf)) > 0) { bo.write(buf, 0, n); if (bo.size() > MAX) throw new Exception("too big"); }
                    }
                    b64 = Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP);
                } catch (Exception e) {
                    err = String.valueOf(e.getMessage());
                    Log.w(MainActivity.TAG, "native fetch " + url + ": " + err);
                }
                final String js = "window.__phFetched&&window.__phFetched(" + JSONObject.quote(id) + "," + JSONObject.quote(err == null ? "" : err)
                        + "," + JSONObject.quote(ct) + "," + JSONObject.quote(b64 == null ? "" : b64) + ")";
                act.ui.post(new Runnable() {
                    @Override public void run() { WebView w = act.web; if (w != null) w.evaluateJavascript(js, null); }
                });
            }
        }, "native-fetch").start();
    }

    private static void trustAll(HttpsURLConnection c, final String host) throws Exception {
        SSLContext ctx = SSLContext.getInstance("TLS");
        ctx.init(null, new TrustManager[]{new X509TrustManager() {
            @Override public void checkClientTrusted(X509Certificate[] chain, String authType) {}
            @Override public void checkServerTrusted(X509Certificate[] chain, String authType) {}
            @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
        }}, null);
        c.setSSLSocketFactory(ctx.getSocketFactory());
        c.setHostnameVerifier(new HostnameVerifier() {
            @Override public boolean verify(String h, SSLSession s) { return h.equalsIgnoreCase(host); }
        });
    }
}
