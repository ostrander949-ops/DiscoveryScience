package com.discoveryscience.libersamekh;

import android.app.*;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;

/**
 * Foreground service held for the duration of an EEG recording so Android keeps the
 * process (and the WebView's network connection to the Crown) alive with the screen
 * off. Holds a partial wake lock (CPU only), released when the session stops.
 * Validation with the screen off on physical hardware is outstanding (see KNOWN_LIMITATIONS.md).
 */
public class LsSessionService extends Service {
  static final String CHANNEL = "ls_session";
  private PowerManager.WakeLock lock;
  @Override public IBinder onBind(Intent i) { return null; }
  @Override public int onStartCommand(Intent intent, int flags, int startId) {
    NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
    if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null)
      nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Recording session", NotificationManager.IMPORTANCE_LOW));
    Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
    PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    String title = intent != null && intent.hasExtra("title") ? intent.getStringExtra("title") : "Recording EEG session";
    String text = intent != null && intent.hasExtra("text") ? intent.getStringExtra("text") : "Tap to return to Liber Samekh.";
    Notification n = new NotificationCompat.Builder(this, CHANNEL).setSmallIcon(R.mipmap.ic_launcher).setContentTitle(title).setContentText(text)
      .setOngoing(true).setContentIntent(pi).setPriority(NotificationCompat.PRIORITY_LOW).build();
    if (Build.VERSION.SDK_INT >= 29) startForeground(42, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC); else startForeground(42, n);
    if (lock == null) { lock = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "libersamekh:session"); lock.acquire(4 * 60 * 60 * 1000L); }
    return START_NOT_STICKY;
  }
  @Override public void onDestroy() { if (lock != null && lock.isHeld()) lock.release(); lock = null; super.onDestroy(); }
}
