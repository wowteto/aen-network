package network.aen.mobile;

import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.widget.SwitchCompat;
import androidx.appcompat.widget.Toolbar;
import androidx.core.content.ContextCompat;

public class NodeActivity extends AppCompatActivity {
    private SharedPreferences prefs;
    private SwitchCompat nodeSwitch;
    private EditText serverInput;
    private TextView status;
    private TextView detail;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable refresh = new Runnable() {
        @Override
        public void run() {
            updateStatus();
            handler.postDelayed(this, 2500);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_node);

        Toolbar toolbar = findViewById(R.id.toolbar);
        setSupportActionBar(toolbar);
        if (getSupportActionBar() != null) {
            getSupportActionBar().setTitle(R.string.node_title);
        }
        if (toolbar != null) toolbar.setNavigationOnClickListener(v -> finish());

        prefs = getSharedPreferences(CitizenNodeService.PREFS, MODE_PRIVATE);
        nodeSwitch = findViewById(R.id.node_switch);
        serverInput = findViewById(R.id.server_input);
        status = findViewById(R.id.node_status);
        detail = findViewById(R.id.node_detail);
        Button save = findViewById(R.id.save_server);
        Button open = findViewById(R.id.open_app);

        serverInput.setText(prefs.getString(MainActivity.KEY_SERVER, ""));
        nodeSwitch.setChecked(prefs.getBoolean(CitizenNodeService.KEY_ENABLED, false));
        nodeSwitch.setOnCheckedChangeListener((buttonView, isChecked) -> {
            if (isChecked) {
                confirmEnable();
            } else {
                disableNode();
            }
        });
        save.setOnClickListener(v -> {
            String normalized = MainActivity.normalizeServer(serverInput.getText().toString());
            if (normalized == null) {
                Toast.makeText(this, "请输入有效的 http(s) 地址", Toast.LENGTH_SHORT).show();
                return;
            }
            serverInput.setText(normalized);
            prefs.edit().putString(MainActivity.KEY_SERVER, normalized).apply();
            Toast.makeText(this, "服务器已保存。若节点正在运行，请关闭后重新开启。", Toast.LENGTH_LONG).show();
            updateStatus();
        });
        open.setOnClickListener(v -> finish());
        updateStatus();
    }

    private void confirmEnable() {
        String server = prefs.getString(MainActivity.KEY_SERVER, "");
        if (server == null || server.isEmpty()) {
            nodeSwitch.setChecked(false);
            new AlertDialog.Builder(this)
                    .setTitle("先设置服务器")
                    .setMessage("移动节点需要连接一个 AEN 服务器。请先填写并保存服务器地址。")
                    .setPositiveButton("好", null)
                    .show();
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("开启移动公民节点？")
                .setMessage("这是 Level 1 Citizen Node：\n\n• 注册设备为公民节点\n• 检查链高度与开放任务\n• 显示常驻通知\n• 消耗少量流量与电量\n\n它不签名区块、不托管资金、不产生代币，也不会在未经你同意时启用。你可随时关闭。")
                .setNegativeButton("取消", (dialog, which) -> nodeSwitch.setChecked(false))
                .setPositiveButton("同意并开启", (dialog, which) -> enableNode())
                .show();
    }

    private void enableNode() {
        prefs.edit().putBoolean(CitizenNodeService.KEY_ENABLED, true).apply();
        if (Build.VERSION.SDK_INT >= 33
                && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 100);
        }
        Intent intent = new Intent(this, CitizenNodeService.class);
        intent.setAction(CitizenNodeService.ACTION_START);
        ContextCompat.startForegroundService(this, intent);
        updateStatus();
        Toast.makeText(this, "已同意开启移动节点；可从通知或此页面随时关闭。", Toast.LENGTH_LONG).show();
    }

    private void disableNode() {
        prefs.edit().putBoolean(CitizenNodeService.KEY_ENABLED, false).apply();
        stopService(new Intent(this, CitizenNodeService.class));
        updateStatus();
        Toast.makeText(this, "移动节点已关闭", Toast.LENGTH_SHORT).show();
    }

    private void updateStatus() {
        boolean enabled = prefs.getBoolean(CitizenNodeService.KEY_ENABLED, false);
        if (nodeSwitch.isChecked() != enabled) nodeSwitch.setChecked(enabled);
        boolean running = CitizenNodeService.isRunning();
        String nodeId = prefs.getString(CitizenNodeService.KEY_NODE_ID, "");
        String height = prefs.getString(CitizenNodeService.KEY_HEIGHT, "—");
        String last = prefs.getString(CitizenNodeService.KEY_LAST_CHECK, "");
        String error = prefs.getString(CitizenNodeService.KEY_LAST_ERROR, "");
        status.setText("Status: " + (enabled ? (running ? "active / 运行中" : "starting / 启动中") : "disabled / 已关闭"));
        StringBuilder sb = new StringBuilder();
        sb.append("role: Level 1 citizen node");
        if (nodeId != null && !nodeId.isEmpty()) sb.append("\nnode: ").append(nodeId);
        sb.append("\nheight: ").append(height);
        if (last != null && !last.isEmpty()) sb.append("\nchecked: ").append(last);
        if (error != null && !error.isEmpty()) sb.append("\nlast error: ").append(error);
        detail.setText(sb.toString());
    }

    @Override
    protected void onResume() {
        super.onResume();
        handler.post(refresh);
    }

    @Override
    protected void onPause() {
        handler.removeCallbacks(refresh);
        super.onPause();
    }
}
