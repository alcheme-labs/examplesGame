package site.alcheme.lastignition.shell;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.net.http.SslError;
import android.widget.Toast;

import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String GAME_ORIGIN = "https://game-demo.alcheme.site";
    private static final String GAME_URL = GAME_ORIGIN + "/";
    private static final String NATIVE_WALLET_CALLBACK_EVENT = "last-ignition:native-wallet-callback";
    private static final String NATIVE_WALLET_URL_SCHEME = "lastignition";
    private static final String NATIVE_WALLET_CALLBACK_HOST = "wallet";
    private static final String NATIVE_WALLET_CALLBACK_PATH = "/callback";
    private static final String PHANTOM_ANDROID_PACKAGE = "app.phantom";
    private static final int MICROPHONE_PERMISSION_REQUEST = 7001;

    private WebView webView;
    private PermissionRequest pendingAudioRequest;
    private volatile boolean trustedGamePage;
    private String pendingWalletCallbackUrl;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureWindow();
        webView = new WebView(this);
        configureWebView(webView);
        webView.addJavascriptInterface(new NativeWalletBridge(), "LastIgnitionNativeBridge");
        setContentView(webView);
        if (savedInstanceState == null) {
            webView.loadUrl(GAME_URL);
        } else {
            webView.restoreState(savedInstanceState);
        }
        handleWalletCallbackIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleWalletCallbackIntent(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        flushPendingWalletCallback();
    }

    private void configureWindow() {
        Window window = getWindow();
        window.setStatusBarColor(Color.rgb(3, 12, 18));
        window.setNavigationBarColor(Color.rgb(3, 12, 18));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            window.getDecorView().setSystemUiVisibility(0);
        }
    }

    private void configureWebView(WebView view) {
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setSupportMultipleWindows(false);
        settings.setUserAgentString(settings.getUserAgentString() + " LastIgnitionAndroidShell/1.0");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(view, false);

        view.setBackgroundColor(Color.rgb(3, 12, 18));
        view.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView currentView, String url, android.graphics.Bitmap favicon) {
                trustedGamePage = false;
            }

            @Override
            public void onPageFinished(WebView currentView, String url) {
                trustedGamePage = isTrustedGameUri(Uri.parse(url));
                flushPendingWalletCallback();
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView currentView, WebResourceRequest request) {
                return handleNavigation(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView currentView, String url) {
                return handleNavigation(Uri.parse(url));
            }

            @Override
            public void onReceivedSslError(WebView currentView, SslErrorHandler handler, SslError error) {
                handler.cancel();
                Toast.makeText(MainActivity.this, "Secure connection failed.", Toast.LENGTH_LONG).show();
            }
        });
        view.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> handleWebPermissionRequest(request));
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingAudioRequest == request) {
                    pendingAudioRequest = null;
                }
            }
        });
    }

    private boolean handleNavigation(Uri uri) {
        if (isTrustedGameUri(uri)) {
            return false;
        }
        if (!"https".equalsIgnoreCase(uri.getScheme())) {
            Toast.makeText(this, "Unsupported external link.", Toast.LENGTH_LONG).show();
            return true;
        }
        openExternal(uri);
        return true;
    }

    private boolean isTrustedGameUri(Uri uri) {
        return "https".equalsIgnoreCase(uri.getScheme())
            && "game-demo.alcheme.site".equalsIgnoreCase(uri.getHost());
    }

    private void openExternal(Uri uri) {
        Intent intent = new Intent(Intent.ACTION_VIEW, uri);
        intent.addCategory(Intent.CATEGORY_BROWSABLE);
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException error) {
            Toast.makeText(this, "No app can open this link.", Toast.LENGTH_LONG).show();
        }
    }

    private void handleWalletCallbackIntent(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (!isWalletCallback(data)) {
            return;
        }
        pendingWalletCallbackUrl = data.toString();
        flushPendingWalletCallback();
    }

    private boolean isWalletCallback(Uri uri) {
        if (uri == null) {
            return false;
        }
        String path = uri.getPath();
        return NATIVE_WALLET_URL_SCHEME.equalsIgnoreCase(uri.getScheme())
            && NATIVE_WALLET_CALLBACK_HOST.equalsIgnoreCase(uri.getHost())
            && path != null
            && path.startsWith(NATIVE_WALLET_CALLBACK_PATH);
    }

    private void flushPendingWalletCallback() {
        if (!trustedGamePage || pendingWalletCallbackUrl == null || webView == null) {
            return;
        }
        String callbackUrl = pendingWalletCallbackUrl;
        pendingWalletCallbackUrl = null;
        String escapedUrl = JSONObject.quote(callbackUrl);
        String script = "window.__LAST_IGNITION_NATIVE_WALLET_PENDING_CALLBACK_URL__="
            + escapedUrl
            + ";window.dispatchEvent(new CustomEvent('"
            + NATIVE_WALLET_CALLBACK_EVENT
            + "',{detail:{url:"
            + escapedUrl
            + "}}));";
        runOnUiThread(() -> webView.evaluateJavascript(script, null));
    }

    private boolean isAllowedPhantomProviderUri(Uri uri) {
        if (!"phantom".equalsIgnoreCase(uri.getScheme()) || !"v1".equalsIgnoreCase(uri.getHost())) {
            return false;
        }
        String path = uri.getPath();
        String redirectLink = uri.getQueryParameter("redirect_link");
        if (!isWalletCallback(redirectLink == null ? null : Uri.parse(redirectLink))
            || uri.getQueryParameter("dapp_encryption_public_key") == null) {
            return false;
        }
        if ("/connect".equals(path)) {
            return GAME_ORIGIN.equals(uri.getQueryParameter("app_url"))
                && "devnet".equals(uri.getQueryParameter("cluster"));
        }
        return "/signMessage".equals(path)
            && uri.getQueryParameter("nonce") != null
            && uri.getQueryParameter("payload") != null;
    }

    private void openPhantomProviderUri(Uri uri) {
        if (!isAllowedPhantomProviderUri(uri)) {
            Toast.makeText(this, "Unsupported wallet request.", Toast.LENGTH_LONG).show();
            return;
        }
        Intent intent = new Intent(Intent.ACTION_VIEW, uri);
        intent.addCategory(Intent.CATEGORY_BROWSABLE);
        intent.setPackage(PHANTOM_ANDROID_PACKAGE);
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException error) {
            Toast.makeText(this, "Install Phantom to connect a wallet.", Toast.LENGTH_LONG).show();
        }
    }

    private void handleWebPermissionRequest(PermissionRequest request) {
        if (!isTrustedGameUri(request.getOrigin()) || !requestsOnlyAudio(request.getResources())) {
            request.deny();
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M
            || checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
            return;
        }
        pendingAudioRequest = request;
        requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, MICROPHONE_PERMISSION_REQUEST);
    }

    private boolean requestsOnlyAudio(String[] resources) {
        return resources.length == 1 && PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resources[0]);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != MICROPHONE_PERMISSION_REQUEST || pendingAudioRequest == null) {
            return;
        }
        PermissionRequest request = pendingAudioRequest;
        pendingAudioRequest = null;
        if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
        } else {
            request.deny();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        webView.saveState(state);
        super.onSaveInstanceState(state);
    }

    @Override
    public void onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (pendingAudioRequest != null) {
            pendingAudioRequest.deny();
            pendingAudioRequest = null;
        }
        webView.stopLoading();
        webView.destroy();
        super.onDestroy();
    }

    private final class NativeWalletBridge {
        @JavascriptInterface
        public void postMessage(String payload) {
            if (!trustedGamePage || payload == null || payload.trim().isEmpty()) {
                return;
            }
            try {
                JSONObject message = new JSONObject(payload);
                if (!"openExternalUrl".equals(message.optString("type", ""))) {
                    return;
                }
                Uri uri = Uri.parse(message.optString("url", ""));
                runOnUiThread(() -> openPhantomProviderUri(uri));
            } catch (Exception ignored) {
                // Malformed bridge messages are rejected without opening another app.
            }
        }
    }
}
