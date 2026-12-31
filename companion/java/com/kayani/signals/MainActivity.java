package com.kayani.signals;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.provider.Settings;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.List;

public final class MainActivity extends Activity {
    private final Handler ui = new Handler(); private LinearLayout box; private TextView status, perms; private Button go, allow; private TextView code; private String note = "";

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); int p = dp(20); box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL); box.setPadding(p, p, p, p);
        ScrollView s = new ScrollView(this); s.setFitsSystemWindows(true); s.setBackgroundColor(Color.rgb(16, 19, 17)); s.addView(box); setContentView(s);
        text("Signals Companion", 24, true); status = text("", 16, false); go = button("Start", v -> toggle());
        text("1. Allow", 18, true); perms = text("", 15, false); allow = button("Allow what is missing", v -> ask());
        text("2. Press Start, then type this code in Signals HUD in the Even app", 18, true); code = text("", 30, true);
        text("Sensors run only while the glasses app is open. Sharing stops by itself after 10 minutes without it.", 15, false);
        text("Privacy", 18, true); text("Nothing leaves this phone. Readings are served to the Even app on this phone only (127.0.0.1). Addresses become random tags. Bluetooth names are shown on the Finder page only and are not kept. Coordinates are never read. There is no microphone access.", 15, false);
    }
    @Override protected void onResume() { super.onResume(); ui.post(draw); }
    @Override protected void onPause() { ui.removeCallbacks(draw); super.onPause(); }
    @Override public void onRequestPermissionsResult(int c, String[] p, int[] r) { note = ""; if (!missing().isEmpty()) { boolean stuck = true; for (String x : missing()) if (shouldShowRequestPermissionRationale(x)) stuck = false; if (stuck) startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); } }

    private final Runnable draw = new Runnable() { @Override public void run() {
        Local l = SignalService.server; code.setText(l == null ? "---- ----" : l.code().substring(0, 4) + " " + l.code().substring(4)); List<String> m = missing();
        status.setText(!note.isEmpty() ? note : SignalService.running ? SignalService.status + "\n" + SignalService.sent + " readings" : SignalService.status);
        go.setText(SignalService.running ? "Stop" : "Start"); allow.setVisibility(m.isEmpty() ? View.GONE : View.VISIBLE);
        perms.setText(m.isEmpty() ? "Everything is allowed." : "Precise location: Wi-Fi, cell and satellite signals (Android ties them to it).\nNearby devices: Bluetooth strengths.\nPhysical activity: steps.\nNotifications: the Stop button.\nPages without a permission say so; the rest work.");
        ui.postDelayed(this, 1000);
    } };
    private List<String> missing() {
        List<String> l = new ArrayList<>(); l.add(Manifest.permission.ACCESS_FINE_LOCATION); if (Build.VERSION.SDK_INT >= 29) l.add(Manifest.permission.ACTIVITY_RECOGNITION); if (Build.VERSION.SDK_INT >= 31) l.add(Manifest.permission.BLUETOOTH_SCAN); if (Build.VERSION.SDK_INT >= 33) l.add(Manifest.permission.POST_NOTIFICATIONS);
        List<String> out = new ArrayList<>(); for (String p : l) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) out.add(p); return out;
    }
    private void ask() { List<String> m = missing(); if (m.contains(Manifest.permission.ACCESS_FINE_LOCATION)) m.add(Manifest.permission.ACCESS_COARSE_LOCATION); if (!m.isEmpty()) requestPermissions(m.toArray(new String[0]), 1); }
    private void toggle() { note = ""; if (SignalService.running) stopService(new Intent(this, SignalService.class)); else startForegroundService(new Intent(this, SignalService.class)); }
    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
    private TextView text(String s, int size, boolean head) { TextView t = new TextView(this); t.setText(s); t.setTextSize(size); t.setTextColor(head ? Color.WHITE : Color.LTGRAY); t.setPadding(0, dp(head ? 18 : 4), 0, dp(4)); box.addView(t); return t; }
    private Button button(String s, View.OnClickListener l) { Button b = new Button(this); b.setText(s); b.setAllCaps(false); b.setMinHeight(dp(52)); b.setOnClickListener(l); box.addView(b); return b; }
}
