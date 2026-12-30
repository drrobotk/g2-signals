package com.kayani.signals;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;
import java.util.concurrent.Callable;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

/** Runs only between Start and Stop. Sensors are on only while the glasses app is asking. */
public final class SignalService extends Service {
    static final String STOP = "stop"; private static final long IDLE_STOP = 10 * 60_000L;
    static volatile boolean running; static volatile String status = "Stopped"; static volatile long sent; static volatile Local server;
    private HandlerThread thread; private Handler h; private Sense sense; private volatile boolean quit; private PowerManager.WakeLock wake; private Thread loop;

    @Override public IBinder onBind(Intent i) { return null; }
    @Override public int onStartCommand(Intent i, int flags, int id) {
        if (i != null && STOP.equals(i.getAction())) { stopSelf(); return START_NOT_STICKY; }
        if (running) return START_NOT_STICKY;
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new NotificationChannel("signals", "Sharing sensors", NotificationManager.IMPORTANCE_LOW));
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE), stop = PendingIntent.getService(this, 1, new Intent(this, SignalService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, "signals").setSmallIcon(android.R.drawable.ic_menu_compass).setContentTitle("Signals is ready for your glasses").setContentText("Sensors run only while the glasses app is open").setContentIntent(open).setOngoing(true).addAction(new Notification.Action.Builder(null, "Stop", stop).build()).build();
        try {
            if (Build.VERSION.SDK_INT >= 29) { int type = ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE; if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION; startForeground(1, n, type); } else startForeground(1, n);
        } catch (RuntimeException e) { status = "Android did not allow the service: " + e.getClass().getSimpleName(); stopSelf(); return START_NOT_STICKY; }
        try {
            Local l = new Local(new Local.Keys() {
                public String key() { return getSharedPreferences("signals", MODE_PRIVATE).getString("key", ""); }
                public void save(String k) { getSharedPreferences("signals", MODE_PRIVATE).edit().putString("key", k).apply(); }
            });
            l.start(Local.PORT); server = l;
        } catch (java.io.IOException e) { status = "Port " + Local.PORT + " is in use"; stopSelf(); return START_NOT_STICKY; }
        running = true; sent = 0; status = "Starting";
        thread = new HandlerThread("sense"); thread.start(); h = new Handler(thread.getLooper()); sense = new Sense(this, h);
        wake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "signals:session"); wake.setReferenceCounted(false);
        loop = new Thread(this::run, "sense-loop"); loop.start();
        return START_NOT_STICKY;
    }
    @Override public void onDestroy() {
        quit = true; if (loop != null) loop.interrupt(); if (server != null) { server.stop(); server = null; }
        if (h != null) { h.post(() -> sense.stop()); thread.quitSafely(); }
        if (wake != null && wake.isHeld()) wake.release();
        if (running) { running = false; status = "Stopped"; } super.onDestroy();
    }
    private <T> T on(Callable<T> c) throws Exception { FutureTask<T> f = new FutureTask<>(c); h.post(f); return f.get(3, TimeUnit.SECONDS); }

    private void run() {
        long wanted = SystemClock.elapsedRealtime();
        while (!quit) {
            long t = SystemClock.elapsedRealtime(); final boolean go = server.active();
            try {
                if (!go && t - wanted > IDLE_STOP) { stopSelf(); return; }
                if (go) { wanted = t; wake.acquire(60_000); } else if (wake.isHeld()) wake.release();
                final String m = server.mode();
                on(() -> { if (go) { sense.start(); sense.setMode(m); sense.tick(); } else sense.stop(); return null; });
                if (go) { JSONObject o = on(() -> sense.summary()); JSONObject p = o.optJSONObject("press"); server.publish(o.toString(), p == null ? Double.NaN : p.optDouble("hpa")); sent++; }
                status = go ? "Live: glasses are watching (" + m + ")" : "Ready: waiting for the glasses app";
                long gap = !go ? 300 : sense.hot() >= 3 ? 1000 : "pool".equals(m) ? 150 : 250; Thread.sleep(Math.max(20, gap - (SystemClock.elapsedRealtime() - t)));
            } catch (InterruptedException e) { return; }
            catch (Exception e) {
                if (quit) return; status = "Could not read the sensors: " + e.getClass().getSimpleName();
                try { Thread.sleep(2000); } catch (InterruptedException x) { return; }
            }
        }
    }
}
