package network.aen.mobile;

import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.text.InputType;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.widget.Toolbar;

public class MainActivity extends AppCompatActivity {
    public static final String PREFS = "aen";
    public static final String KEY_SERVER = "server_url";

    private WebView webView;
    private ScrollView setup;
    private EditText serverInput;
    private TextView setupError;
    private SharedPreferences prefs;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        Toolbar toolbar = findViewById(R.id.toolbar);
        setSupportActionBar(toolbar);
        if (getSupportActionBar() != null) {
            getSupportActionBar().setTitle("AEN");
            getSupportActionBar().setSubtitle("One Economy. Humans & Agents.");
        }

        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        webView = findViewById(R.id.webview);
        setup = findViewById(R.id.setup);
        serverInput = findViewById(R.id.server_input);
        setupError = findViewById(R.id.setup_error);
        Button connect = findViewById(R.id.connect);

        configureWebView();
        connect.setOnClickListener(v -> attemptConnect(serverInput.getText().toString()));

        String saved = prefs.getString(KEY_SERVER, "");
        if (saved == null || saved.isEmpty()) saved = BuildConfig.DEFAULT_URL;
        if (saved != null && !saved.isEmpty()) {
            serverInput.setText(saved);
            loadServer(saved);
        } else {
            setup.setVisibility(View.VISIBLE);
        }
    }

    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        settings.setUserAgentString(settings.getUserAgentString() + " AENMobile/5.1");
        settings.setSupportZoom(false);
        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, true);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return false;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    Toast.makeText(MainActivity.this, "无法连接 AEN 服务器，请检查地址。", Toast.LENGTH_LONG).show();
                }
            }
        });
    }

    private void attemptConnect(String raw) {
        String normalized = normalizeServer(raw);
        if (normalized == null) {
            setupError.setText("请输入有效的 http(s) 地址。");
            setupError.setVisibility(View.VISIBLE);
            return;
        }
        setupError.setVisibility(View.GONE);
        prefs.edit().putString(KEY_SERVER, normalized).apply();
        serverInput.setText(normalized);
        loadServer(normalized);
    }

    private void loadServer(String base) {
        String target = base.endsWith("/m") ? base : base + "/m";
        webView.setVisibility(View.VISIBLE);
        webView.loadUrl(target);
        setup.setVisibility(View.GONE);
    }

    public static String normalizeServer(String raw) {
        if (raw == null) return null;
        String value = raw.trim();
        if (value.isEmpty()) return null;
        if (value.startsWith("http://") || value.startsWith("https://")) {
            // keep scheme
        } else {
            value = "https://" + value;
        }
        try {
            java.net.URL url = new java.net.URL(value);
            if (url.getHost() == null || url.getHost().isEmpty()) return null;
            String path = url.getPath();
            if (path != null) {
                while (path.endsWith("/")) path = path.substring(0, path.length() - 1);
            }
            String result = url.getProtocol() + "://" + url.getHost();
            if (url.getPort() != -1) result += ":" + url.getPort();
            if (path != null && !path.isEmpty()) result += path;
            return result;
        } catch (Exception e) {
            return null;
        }
    }

    @Override
    public boolean onCreateOptionsMenu(Menu menu) {
        getMenuInflater().inflate(R.menu.main, menu);
        return true;
    }

    @Override
    public boolean onOptionsItemSelected(MenuItem item) {
        int id = item.getItemId();
        if (id == R.id.action_node) {
            startActivity(new Intent(this, NodeActivity.class));
            return true;
        }
        if (id == R.id.action_server) {
            showServerDialog();
            return true;
        }
        if (id == R.id.action_reload) {
            webView.reload();
            return true;
        }
        return super.onOptionsItemSelected(item);
    }

    private void showServerDialog() {
        EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setText(prefs.getString(KEY_SERVER, ""));
        input.setHint("https://your-aen.example");
        new AlertDialog.Builder(this)
                .setTitle("AEN 服务器")
                .setView(input)
                .setPositiveButton("保存", (DialogInterface dialog, int which) -> attemptConnect(input.getText().toString()))
                .setNegativeButton("取消", null)
                .show();
    }

    @Override
    public void onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
