package com.thedankman.harmonicstream;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Full-screen WebView host for the TV interface bundled in assets/. */
public class MainActivity extends Activity {
    private static final String HOME = "file:///android_asset/index.html";
    private static final Pattern STREAM_TITLE = Pattern.compile("StreamTitle='(.*?)';", Pattern.DOTALL);

    private final ExecutorService metaPool = Executors.newSingleThreadExecutor();
    private WebView web;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(11, 22, 38));

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        // Many stations are plain http, and HLS playlists rarely send CORS headers.
        // Only the bundled page is ever loaded (see shouldOverrideUrlLoading).
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setAllowUniversalAccessFromFileURLs(true);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !HOME.equals(request.getUrl().toString());
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");

        setContentView(web);
        web.requestFocus();
        web.loadUrl(HOME);
    }

    private final class Bridge {
        /** Keeps the screensaver from interrupting playback. */
        @JavascriptInterface
        public void setPlaying(final boolean playing) {
            runOnUiThread(() -> {
                if (playing) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        /** Reads one ICY metadata block and reports it to window.tvTitle(id, title). */
        @JavascriptInterface
        public void requestTitle(final String url, final int id) {
            metaPool.execute(() -> {
                final String title = readIcyTitle(url);
                runOnUiThread(() -> js("window.tvTitle&&tvTitle(" + id + ","
                        + (title == null ? "null" : JSONObject.quote(title)) + ")"));
            });
        }
    }

    /** Returns null if the station sends no metadata, "" if the current block is empty. */
    private static String readIcyTitle(String address) {
        HttpURLConnection conn = null;
        try {
            // HttpURLConnection will not follow http <-> https redirects on its own.
            for (int hop = 0; hop < 5; hop++) {
                URL url = new URL(address);
                String protocol = url.getProtocol();
                if (!protocol.equals("http") && !protocol.equals("https")) return null;
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);
                conn.setRequestProperty("Icy-MetaData", "1");
                int code = conn.getResponseCode();
                if (code < 300 || code >= 400) break;
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null) return null;
                address = new URL(url, location).toString();
            }
            int interval = conn.getHeaderFieldInt("icy-metaint", 0);
            if (conn.getResponseCode() != 200 || interval <= 0 || interval > 1 << 20) return null;

            DataInputStream in = new DataInputStream(conn.getInputStream());
            byte[] skip = new byte[4096];
            for (int left = interval; left > 0; ) {
                int n = in.read(skip, 0, Math.min(left, skip.length));
                if (n < 0) throw new IOException("stream ended");
                left -= n;
            }
            int length = in.readUnsignedByte() * 16;
            if (length == 0) return "";
            byte[] block = new byte[length];
            in.readFully(block);
            ByteArrayOutputStream text = new ByteArrayOutputStream();
            text.write(block, 0, length);
            Matcher m = STREAM_TITLE.matcher(new String(text.toByteArray(), StandardCharsets.UTF_8));
            return m.find() ? m.group(1) : "";
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private void js(String code) {
        if (web != null) web.evaluateJavascript(code, null);
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        String action = null;
        switch (event.getKeyCode()) {
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: action = "playpause"; break;
            case KeyEvent.KEYCODE_MEDIA_PLAY: action = "play"; break;
            case KeyEvent.KEYCODE_MEDIA_PAUSE: action = "pause"; break;
            case KeyEvent.KEYCODE_MEDIA_STOP: action = "stop"; break;
            case KeyEvent.KEYCODE_MEDIA_NEXT:
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: action = "next"; break;
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS:
            case KeyEvent.KEYCODE_MEDIA_REWIND: action = "prev"; break;
            case KeyEvent.KEYCODE_MENU: action = "menu"; break;
            default: break;
        }
        if (action == null) return super.dispatchKeyEvent(event);
        if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
            js("window.tvKey&&tvKey('" + action + "')");
        }
        return true;
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("!!(window.tvBack&&tvBack())", handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onStop() {
        // Leaving the app (Home, another app) stops the radio so two things never play at once.
        js("window.tvKey&&tvKey('stop')");
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        metaPool.shutdownNow();
        web.destroy();
        web = null;
        super.onDestroy();
    }
}
