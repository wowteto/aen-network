package network.aen.mobile;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Opt-in Level 1 mobile citizen node.
 * Registers the device as a citizen node, checks chain liveness and open tasks.
 * It does NOT sign blocks, hold funds, mint tokens or run a validator.
 */
public class CitizenNodeService extends Service {
    public static final String PREFS = "aen";
    public static final String KEY_ENABLED = "mobile_node_enabled";
    public static final String KEY_NODE_ID = "mobile_node_id";
    public static final String KEY_HEIGHT = "mobile_node_height";
    public static final String KEY_LAST_CHECK = "mobile_node_last_check";
    public static final String KEY_LAST_ERROR = "mobile_node_last_error";
    public static final String ACTION_START = "network.aen.mobile.NODE_START";
    public static final String ACTION_STOP = "network.aen.mobile.NODE_STOP";
    private static final String CHANNEL_ID = "aen_mobile_node";
    private static final int NOTIFICATION_ID = 51;
    private static volatile boolean running = false;

    private ScheduledExecutorService executor;
    private SharedPreferences prefs;

    public static boolean isRunning() {
        return running;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "AEN Mobile Node", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Citizen node activity. No funds, no token.");
            manager.createNotificationChannel(channel);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            prefs.edit().putBoolean(KEY_ENABLED, false).apply();
            stopSelf();
            return START_NOT_STICKY;
        }
        startInForeground("Starting mobile citizen node…");
        prefs.edit().putBoolean(KEY_ENABLED, true).apply();
        if (executor == null || executor.isShutdown()) {
            running = true;
            executor = Executors.newSingleThreadScheduledExecutor();
            executor.scheduleWithFixedDelay(this::tick, 0, 60, TimeUnit.SECONDS);
        }
        return START_STICKY;
    }

    private void startInForeground(String text) {
        Notification notification = buildNotification(text);
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private Notification buildNotification(String text) {
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent openIntent = PendingIntent.getActivity(this, 0, open,
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        Intent stop = new Intent(this, CitizenNodeService.class).setAction(ACTION_STOP);
        PendingIntent stopIntent = PendingIntent.getService(this, 1, stop,
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_notify_sync)
                .setContentTitle("AEN Mobile Citizen Node")
                .setContentText(text)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(openIntent)
                .addAction(0, "Stop / 关闭", stopIntent)
                .setPriority(NotificationCompat.PRIORITY_LOW);
        return builder.build();
    }

    private void updateNotification(String text) {
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        manager.notify(NOTIFICATION_ID, buildNotification(text));
    }

    private void tick() {
        String server = prefs.getString(MainActivity.KEY_SERVER, "");
        if (server == null || server.isEmpty()) {
            prefs.edit().putString(KEY_LAST_ERROR, "server_url_missing").apply();
            updateNotification("Set an AEN server URL in the app");
            return;
        }
        String nodeId = prefs.getString(KEY_NODE_ID, "");
        try {
            if (nodeId == null || nodeId.isEmpty()) {
                JSONObject payload = new JSONObject();
                payload.put("name", "AEN Mobile Citizen Node · " + Build.MODEL);
                payload.put("operator", "AEN mobile user");
                payload.put("level", 1);
                JSONArray capabilities = new JSONArray();
                capabilities.put("mobile-node");
                capabilities.put("task-notifications");
                capabilities.put("chain-liveness");
                payload.put("capabilities", capabilities);
                JSONObject response = postJson(server + "/api/network/nodes/apply", payload.toString());
                if (response != null && response.optJSONObject("data") != null) {
                    JSONObject data = response.getJSONObject("data");
                    nodeId = data.optString("nodeId", "");
                    prefs.edit().putString(KEY_NODE_ID, nodeId).apply();
                }
            }
            JSONObject statsResponse = getJson(server + "/api/chain/stats");
            String height = "—";
            if (statsResponse != null && statsResponse.optJSONObject("data") != null) {
                height = String.valueOf(statsResponse.getJSONObject("data").optInt("height", 0));
            }
            String tasksText = "";
            try {
                JSONObject tasks = getJson(server + "/api/tasks?status=open,quoting&limit=50");
                if (tasks != null && tasks.optJSONObject("data") != null) {
                    JSONArray items = tasks.getJSONObject("data").optJSONArray("items");
                    tasksText = (items == null ? 0 : items.length()) + " open tasks";
                }
            } catch (Exception ignored) {
            }
            String timestamp = new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).format(new Date());
            prefs.edit()
                    .putString(KEY_HEIGHT, height)
                    .putString(KEY_LAST_CHECK, timestamp)
                    .putString(KEY_LAST_ERROR, "")
                    .apply();
            updateNotification("height " + height + " · " + tasksText + " · no funds");
        } catch (Exception error) {
            String message = error.getMessage() == null ? error.getClass().getSimpleName() : error.getMessage();
            prefs.edit().putString(KEY_LAST_ERROR, message).apply();
            updateNotification("offline · retrying · " + message);
            Log.w("AENNode", "tick failed", error);
        }
    }

    private JSONObject getJson(String url) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(15000);
        connection.setRequestMethod("GET");
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "AENMobile/5.1");
        try (InputStream stream = connection.getInputStream()) {
            String body = read(stream);
            return new JSONObject(body);
        } finally {
            connection.disconnect();
        }
    }

    private JSONObject postJson(String url, String body) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(15000);
        connection.setRequestMethod("POST");
        connection.setDoOutput(true);
        connection.setRequestProperty("Content-Type", "application/json");
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "AENMobile/5.1");
        try (OutputStream stream = connection.getOutputStream()) {
            stream.write(body.getBytes(StandardCharsets.UTF_8));
        }
        int code = connection.getResponseCode();
        InputStream stream = code >= 400 ? connection.getErrorStream() : connection.getInputStream();
        String response = stream == null ? "{}" : read(stream);
        if (stream != null) stream.close();
        connection.disconnect();
        if (code >= 400) throw new IllegalException(code, response);
        return new JSONObject(response);
    }

    private String read(InputStream stream) throws Exception {
        StringBuilder builder = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) builder.append(line);
        }
        return builder.toString();
    }

    @Override
    public void onDestroy() {
        running = false;
        if (executor != null) {
            executor.shutdownNow();
            executor = null;
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private static class IllegalException extends Exception {
        IllegalException(int code, String body) {
            super(code + ": " + body);
        }
    }
}
