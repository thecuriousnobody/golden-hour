package com.distillerylabs.goldenhour;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/**
 * Foreground service that keeps a Golden Hour call alive when the screen locks
 * or the app is backgrounded: shows a persistent "Emergency call in progress"
 * notification, holds a partial wake lock (30 min cap) and, with the
 * MainActivity.onPause tweak, lets the WebView keep streaming the agent reply.
 *
 * Started/stopped from JS through CallKeeperPlugin. NOT yet verified on a
 * device — see docs/beta/android-install.md.
 */
public class CallKeepService extends Service {
    public static final String ACTION_START = "com.distillerylabs.goldenhour.CALL_START";
    public static final String ACTION_STOP = "com.distillerylabs.goldenhour.CALL_STOP";
    private static final String CHANNEL_ID = "gh_call";
    private static final int NOTIF_ID = 4201;
    private static final long WAKE_LOCK_MS = 30 * 60 * 1000L;

    /** True while the service is running; read by MainActivity. */
    public static volatile boolean active = false;

    private PowerManager.WakeLock wakeLock;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            shutdown();
            return START_NOT_STICKY;
        }
        ensureChannel();
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(
            this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("Golden Hour — call in progress")
            .setContentText("Tap to return. In a real emergency call 108 / 112.")
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setContentIntent(pi)
            .build();

        // A microphone-type FGS requires RECORD_AUDIO to be granted already
        // (API 34+). If it is not, skip the type rather than crash.
        boolean mic = ContextCompat.checkSelfPermission(this, android.Manifest.permission.RECORD_AUDIO)
            == PackageManager.PERMISSION_GRANTED;
        int type = (Build.VERSION.SDK_INT >= 30 && mic)
            ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            : 0;
        try {
            ServiceCompat.startForeground(this, NOTIF_ID, n, type);
        } catch (RuntimeException e) {
            stopSelf();
            return START_NOT_STICKY;
        }
        acquireWakeLock();
        active = true;
        return START_NOT_STICKY;
    }

    private void acquireWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) return;
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "goldenhour:call");
        wakeLock.acquire(WAKE_LOCK_MS);
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm.getNotificationChannel(CHANNEL_ID) == null) {
            nm.createNotificationChannel(new NotificationChannel(
                CHANNEL_ID, "Active call", NotificationManager.IMPORTANCE_LOW));
        }
    }

    private void shutdown() {
        active = false;
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        active = false;
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
