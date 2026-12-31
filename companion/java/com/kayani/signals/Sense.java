package com.kayani.signals;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.location.GnssStatus;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.wifi.ScanResult;
import android.net.wifi.WifiManager;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.PowerManager;
import android.os.SystemClock;
import android.telephony.CellInfo;
import android.telephony.CellInfoGsm;
import android.telephony.CellInfoLte;
import android.telephony.CellInfoNr;
import android.telephony.CellInfoWcdma;
import android.telephony.TelephonyManager;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Reads the sensors and turns them into one small summary. Raw names, addresses and coordinates stay in this class. */
@SuppressLint("MissingPermission") // every use is behind has()
final class Sense implements SensorEventListener, LocationListener {
    private static final double G = 9.80665; private static final long SKY_KEEP = 60_000; private long skyAt;
    private final Context ctx; private final Handler h; private final SensorManager sm;
    private final byte[] salt = new byte[16]; // new each session, so the short tags cannot be followed between sessions
    private boolean on, gnssOn, bleFiltered; private String mode = "overview";
    private final float[] mag = new float[3]; private int magN, magAcc = -1; private double mx, my, mz, ut = -1;
    private double pitch, roll, az, yaw; private boolean hasAtt, hasYaw;
    private double linSq, linPeak, linG; private int linN; private boolean hasLin;
    private double hpa = -1, hpa0 = -1, lux = -1; private Boolean near;
    private int steps; private final ArrayList<Long> stepAt = new ArrayList<>();
    private static final class Blip { double rssi; long at; String name = ""; }
    private final Vibe vibe = new Vibe(); private boolean vibOn, bleFast; private long bleStart;
    private final Map<Integer, Blip> ble = new HashMap<>(); private BluetoothLeScanner scanner; private boolean bleFailed;
    private long wifiAsked, cellAsked; private List<CellInfo> cells = new ArrayList<>();
    private GnssStatus sats; private long satsAt; private float acc = -1, speed = -1, brg = -1; private long fixAt;

    Sense(Context c, Handler handler) { ctx = c; h = handler; sm = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE); new SecureRandom().nextBytes(salt); }

    private boolean has(String p) { return ctx.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }
    private boolean fine() { return has(Manifest.permission.ACCESS_FINE_LOCATION); }
    private boolean canBle() { return Build.VERSION.SDK_INT >= 31 ? has(Manifest.permission.BLUETOOTH_SCAN) : fine(); }
    private boolean canSteps() { return Build.VERSION.SDK_INT < 29 || has(Manifest.permission.ACTIVITY_RECOGNITION); }
    private boolean feature(String f) { return ctx.getPackageManager().hasSystemFeature(f); }
    private boolean locOn() { LocationManager l = (LocationManager) ctx.getSystemService(Context.LOCATION_SERVICE); return l != null && l.isProviderEnabled(LocationManager.GPS_PROVIDER); }

    private int tag(String id) {
        try { MessageDigest d = MessageDigest.getInstance("SHA-256"); d.update(salt); byte[] b = d.digest(id.getBytes("UTF-8")); return ((b[0] & 255) << 8) | (b[1] & 255); } catch (Exception e) { return 0; }
    }

    // ---- start and stop. All of these run on the handler thread.
    void start() {
        if (on) return; on = true;
        reg(Sensor.TYPE_MAGNETIC_FIELD, 40_000); reg(Sensor.TYPE_ROTATION_VECTOR, 60_000); reg(Sensor.TYPE_GAME_ROTATION_VECTOR, 40_000); reg(Sensor.TYPE_LINEAR_ACCELERATION, 40_000);
        reg(Sensor.TYPE_PRESSURE, 200_000); reg(Sensor.TYPE_LIGHT, 200_000); reg(Sensor.TYPE_PROXIMITY, 200_000);
        if (canSteps()) reg(Sensor.TYPE_STEP_DETECTOR, 0);
        startBle(); setMode(mode);
    }
    void stop() {
        if (!on) return; on = false;
        sm.unregisterListener(this); vibOn = false; vibe.clear(); stopBle(); stopGnss();
    }
    boolean running() { return on; }
    private void reg(int type, int us) { Sensor s = sm.getDefaultSensor(type); if (s != null) sm.registerListener(this, s, us, h); }

    /** Satellites cost the most power, so they run for the pages that show them and a minute after, so a fix survives a swipe. */
    void setMode(String m) { mode = m; vibration("vib".equals(m)); long now = SystemClock.elapsedRealtime(); if ("sky".equals(m) || "overview".equals(m)) skyAt = now; if (on && skyAt > 0 && now - skyAt < SKY_KEEP) startGnss(); else stopGnss(); }

    /** The fast accelerometer runs on the Vibration page only. */
    private void vibration(boolean want) {
        if (!on || want == vibOn) return; Sensor s = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER); if (s == null) return; vibOn = want; vibe.clear();
        if (want) sm.registerListener(this, s, 2500, h); else sm.unregisterListener(this, s);
    }

    private final ScanCallback bleCb = new ScanCallback() {
        @Override public void onScanResult(int t, android.bluetooth.le.ScanResult r) { blip(r); }
        @Override public void onBatchScanResults(List<android.bluetooth.le.ScanResult> l) { for (android.bluetooth.le.ScanResult r : l) blip(r); }
        @Override public void onScanFailed(int code) { bleFailed = true; }
    };
    private void blip(final android.bluetooth.le.ScanResult r) {
        final int id = tag(r.getDevice().getAddress()), v = r.getRssi(); if (v >= 0) return; final String name = label(r); // 127 means unknown
        h.post(() -> { Blip b = ble.get(id); if (b == null) { if (ble.size() > 400) return; b = new Blip(); b.rssi = v; ble.put(id, b); } b.rssi += (v - b.rssi) * 0.4; b.at = SystemClock.elapsedRealtime(); if (!name.isEmpty()) b.name = name; });
    }
    private static String label(android.bluetooth.le.ScanResult r) {
        android.bluetooth.le.ScanRecord x = r.getScanRecord(); if (x == null) return ""; int maker = -1, first = -1, service = 0;
        android.util.SparseArray<byte[]> m = x.getManufacturerSpecificData(); if (m != null && m.size() > 0) { maker = m.keyAt(0); byte[] d = m.valueAt(0); if (d != null && d.length > 0) first = d[0] & 255; }
        if (x.getServiceData() != null) for (android.os.ParcelUuid u : x.getServiceData().keySet()) service = (int) (u.getUuid().getMostSignificantBits() >>> 32) & 0xFFFF;
        return Maker.label(x.getDeviceName(), maker, first, service);
    }
    private boolean screenOn() { PowerManager p = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE); return p.isInteractive(); }
    private void startBle() {
        BluetoothManager m = (BluetoothManager) ctx.getSystemService(Context.BLUETOOTH_SERVICE); BluetoothAdapter a = m == null ? null : m.getAdapter();
        if (a == null || !a.isEnabled() || !canBle()) return;
        scanner = a.getBluetoothLeScanner(); if (scanner == null) return;
        // Android pauses open scans with the screen off. Filtered ones go on, so look for the most common makers then.
        List<ScanFilter> f = new ArrayList<>(); bleFiltered = !screenOn(); bleFast = "finder".equals(mode); bleStart = SystemClock.elapsedRealtime();
        if (bleFiltered) for (int maker : new int[] {76, 6, 117, 224}) f.add(new ScanFilter.Builder().setManufacturerData(maker, new byte[0]).build());
        try { bleFailed = false; scanner.startScan(f, new ScanSettings.Builder().setScanMode(bleFast ? ScanSettings.SCAN_MODE_LOW_LATENCY : ScanSettings.SCAN_MODE_BALANCED).build(), bleCb); } catch (RuntimeException e) { scanner = null; bleFailed = true; }
    }
    private void stopBle() { if (scanner != null) try { scanner.stopScan(bleCb); } catch (RuntimeException ignored) { } scanner = null; }

    private final GnssStatus.Callback gnssCb = new GnssStatus.Callback() { @Override public void onSatelliteStatusChanged(GnssStatus s) { sats = s; satsAt = SystemClock.elapsedRealtime(); } };
    private void startGnss() {
        if (gnssOn || !fine() || !feature(PackageManager.FEATURE_LOCATION_GPS) || !locOn()) return;
        LocationManager l = (LocationManager) ctx.getSystemService(Context.LOCATION_SERVICE);
        try { l.registerGnssStatusCallback(gnssCb, h); l.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000, 0, this, h.getLooper()); gnssOn = true; } catch (RuntimeException ignored) { }
    }
    private void stopGnss() {
        if (!gnssOn) return; gnssOn = false; sats = null;
        LocationManager l = (LocationManager) ctx.getSystemService(Context.LOCATION_SERVICE); l.unregisterGnssStatusCallback(gnssCb); l.removeUpdates(this);
    }
    /** Accuracy, speed and course only. Latitude and longitude are not read. */
    @Override public void onLocationChanged(Location x) { acc = x.hasAccuracy() ? x.getAccuracy() : -1; speed = x.hasSpeed() ? x.getSpeed() : -1; brg = x.hasBearing() ? x.getBearing() : -1; fixAt = SystemClock.elapsedRealtime(); }
    @Override public void onProviderEnabled(String p) { }
    @Override public void onProviderDisabled(String p) { }
    @Override public void onStatusChanged(String p, int s, Bundle b) { }

    /** Slow jobs, called about once a second. */
    void tick() {
        if (!on) return; long now = SystemClock.elapsedRealtime();
        // Android refuses more than five scan starts in 30 seconds, so a change of speed waits its turn.
        if (scanner != null && (bleFiltered == screenOn() || bleFast != "finder".equals(mode)) && now - bleStart > 7000) { stopBle(); startBle(); } else if (scanner == null) startBle();
        setMode(mode);
        if (fine() && now - wifiAsked > 35_000) { wifiAsked = now; WifiManager w = wifi(); if (w != null && w.isWifiEnabled()) try { w.startScan(); } catch (RuntimeException ignored) { } } // Android allows four per two minutes
        if (fine() && now - cellAsked > ("walk".equals(mode) ? 2000 : 4000)) {
            cellAsked = now; TelephonyManager t = (TelephonyManager) ctx.getSystemService(Context.TELEPHONY_SERVICE);
            if (t != null) try {
                if (Build.VERSION.SDK_INT >= 29) t.requestCellInfoUpdate(ctx.getMainExecutor(), new TelephonyManager.CellInfoCallback() { @Override public void onCellInfo(final List<CellInfo> l) { h.post(() -> cells = l); } });
                else { List<CellInfo> l = t.getAllCellInfo(); if (l != null) cells = l; }
            } catch (RuntimeException ignored) { }
        }
    }
    private WifiManager wifi() { return (WifiManager) ctx.getApplicationContext().getSystemService(Context.WIFI_SERVICE); }

    @Override public void onAccuracyChanged(Sensor s, int a) { if (s.getType() == Sensor.TYPE_MAGNETIC_FIELD) magAcc = a; }
    @Override public void onSensorChanged(SensorEvent e) {
        float[] v = e.values;
        switch (e.sensor.getType()) {
            case Sensor.TYPE_MAGNETIC_FIELD: mag[0] += v[0]; mag[1] += v[1]; mag[2] += v[2]; magN++; magAcc = e.accuracy; break;
            case Sensor.TYPE_GAME_ROTATION_VECTOR: { float[] r = new float[9], o = new float[3]; SensorManager.getRotationMatrixFromVector(r, v); SensorManager.getOrientation(r, o); yaw = (Math.toDegrees(o[0]) + 360) % 360; hasYaw = true; break; }
            case Sensor.TYPE_ROTATION_VECTOR: { float[] r = new float[9], o = new float[3]; SensorManager.getRotationMatrixFromVector(r, v); SensorManager.getOrientation(r, o); az = (Math.toDegrees(o[0]) + 360) % 360; pitch = -Math.toDegrees(o[1]); roll = Math.toDegrees(o[2]); hasAtt = true; break; }
            case Sensor.TYPE_LINEAR_ACCELERATION: { double q = v[0] * v[0] + v[1] * v[1] + v[2] * v[2]; linSq += q; linN++; linPeak = Math.max(linPeak * 0.998, Math.sqrt(q) / G); hasLin = true; break; }
            case Sensor.TYPE_ACCELEROMETER: vibe.add(v[0], v[1], v[2], e.timestamp); break;
            case Sensor.TYPE_PRESSURE: hpa = hpa < 0 ? v[0] : hpa + (v[0] - hpa) * 0.3; if (hpa0 < 0) hpa0 = hpa; break;
            case Sensor.TYPE_LIGHT: lux = v[0]; break;
            case Sensor.TYPE_PROXIMITY: near = v[0] < Math.min(5, e.sensor.getMaximumRange()); break;
            case Sensor.TYPE_STEP_DETECTOR: steps++; stepAt.add(SystemClock.elapsedRealtime()); break;
            default:
        }
    }

    private String sensorState(int type) { return sm.getDefaultSensor(type) == null ? "missing" : "on"; }
    private static Object n(double v, boolean ok, int dp) { if (!ok || Double.isNaN(v) || Double.isInfinite(v)) return JSONObject.NULL; double k = Math.pow(10, dp); return Math.round(v * k) / k; }

    /** One reading. Everything that leaves the phone is written here. */
    JSONObject summary() throws JSONException {
        long now = SystemClock.elapsedRealtime(); JSONObject o = new JSONObject(), st = new JSONObject(); o.put("v", 11);
        if (vibOn) o.put("vib", new JSONObject(vibe.json()));
        if (magN > 0) { mx = mag[0] / magN; my = mag[1] / magN; mz = mag[2] / magN; ut = Math.sqrt(mx * mx + my * my + mz * mz); mag[0] = mag[1] = mag[2] = 0; magN = 0; }
        if (ut >= 0) o.put("mag", new JSONObject().put("ut", n(ut, true, 1)).put("x", n(mx, true, 1)).put("y", n(my, true, 1)).put("z", n(mz, true, 1)).put("acc", magAcc));
        if (hasAtt) o.put("att", new JSONObject().put("pitch", n(pitch, true, 1)).put("roll", n(roll, true, 1)).put("az", n(az, true, 0)).put("yaw", n(yaw, hasYaw, 1)));
        if (linN > 0) { linG = Math.sqrt(linSq / linN) / G; linSq = 0; linN = 0; }
        if (hasLin) o.put("lin", new JSONObject().put("g", n(linG, true, 2)).put("peak", n(linPeak, true, 2)));
        for (Iterator<Long> i = stepAt.iterator(); i.hasNext(); ) if (now - i.next() > 10_000) i.remove();
        boolean stepsOk = canSteps() && sm.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR) != null, walking = stepAt.size() > 2 && now - stepAt.get(stepAt.size() - 1) < 3000;
        if (stepsOk) { o.put("steps", steps); o.put("cadence", walking ? Math.round((stepAt.size() - 1) * 60_000.0 / Math.max(1, stepAt.get(stepAt.size() - 1) - stepAt.get(0))) : 0); }
        boolean fresh = fixAt > 0 && now - fixAt < 5000;
        o.put("move", fresh && speed > 6 ? "vehicle" : walking ? "walking" : !hasLin ? JSONObject.NULL : linG > 0.04 ? "moving" : "still");
        if (hpa > 0) o.put("press", new JSONObject().put("hpa", n(hpa, true, 2)).put("rel", n(44330 * (1 - Math.pow(hpa / hpa0, 0.1903)), true, 1)));
        o.put("lux", n(lux, lux >= 0, 1)); o.put("near", near == null ? JSONObject.NULL : near);

        for (Iterator<Blip> i = ble.values().iterator(); i.hasNext(); ) if (now - i.next().at > 20_000) i.remove();
        BluetoothManager bm = (BluetoothManager) ctx.getSystemService(Context.BLUETOOTH_SERVICE); BluetoothAdapter ba = bm == null ? null : bm.getAdapter();
        String bs = ba == null ? "missing" : !canBle() ? "denied" : !ba.isEnabled() || bleFailed ? "off" : "on"; st.put("ble", bs);
        if ("on".equals(bs)) {
            List<Map.Entry<Integer, Blip>> l = new ArrayList<>(ble.entrySet()); Collections.sort(l, (a, b) -> Double.compare(b.getValue().rssi, a.getValue().rssi)); JSONArray a = new JSONArray();
            for (int i = 0; i < Math.min(24, l.size()); i++) { Blip b = l.get(i).getValue(); a.put(new JSONArray().put((int) l.get(i).getKey()).put(Math.round(b.rssi)).put((now - b.at) / 1000)); }
            o.put("ble", new JSONObject().put("n", ble.size()).put("blips", a));
            // Names are read out on the Finder page only.
            if ("finder".equals(mode)) { JSONArray f = new JSONArray(); for (int i = 0; i < Math.min(24, l.size()); i++) { Blip b = l.get(i).getValue(); f.put(new JSONArray().put((int) l.get(i).getKey()).put(Math.round(b.rssi)).put((now - b.at) / 1000).put(b.name)); } o.put("find", f); }
        }
        WifiManager w = wifi(); String loc = !fine() ? "denied" : !locOn() ? "off" : "on";
        String ws = w == null || !feature(PackageManager.FEATURE_WIFI) ? "missing" : !"on".equals(loc) ? loc : !w.isWifiEnabled() ? "off" : "on"; st.put("wifi", ws);
        if (w != null && w.isWifiEnabled()) try { android.net.wifi.WifiInfo wi = w.getConnectionInfo(); int q = wi == null ? -127 : wi.getRssi(); if (q > -127 && q < 0) o.put("link", q); } catch (RuntimeException ignored) { }
        if ("on".equals(ws)) try {
            List<ScanResult> l = new ArrayList<>(w.getScanResults()); Collections.sort(l, (a, b) -> b.level - a.level); long newest = 0; for (ScanResult r : l) newest = Math.max(newest, r.timestamp / 1000);
            JSONArray a = new JSONArray(); for (int i = 0; i < Math.min(16, l.size()); i++) { ScanResult r = l.get(i); a.put(new JSONArray().put(tag(r.BSSID)).put(r.level).put(r.frequency < 3000 ? 2 : r.frequency < 5925 ? 5 : 6)); }
            if (newest > 0) o.put("wifi", new JSONObject().put("n", l.size()).put("age", Math.max(0, (now - newest) / 1000)).put("aps", a));
        } catch (RuntimeException ignored) { }
        String cs = !feature(PackageManager.FEATURE_TELEPHONY) ? "missing" : loc; st.put("cell", cs); if ("on".equals(cs)) o.put("cell", cell());
        String gs = !feature(PackageManager.FEATURE_LOCATION_GPS) ? "missing" : loc; st.put("gnss", gs); if (gnssOn && sats != null) o.put("gnss", gnss(now, fresh));
        st.put("steps", sm.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR) == null ? "missing" : canSteps() ? "on" : "denied"); st.put("mag", sensorState(Sensor.TYPE_MAGNETIC_FIELD)); st.put("press", sensorState(Sensor.TYPE_PRESSURE)); st.put("light", sensorState(Sensor.TYPE_LIGHT)); o.put("state", st);

        Intent b = ctx.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED)); JSONObject dev = new JSONObject();
        if (b != null) { dev.put("batt", b.getIntExtra(BatteryManager.EXTRA_LEVEL, 0) * 100 / Math.max(1, b.getIntExtra(BatteryManager.EXTRA_SCALE, 100))); dev.put("temp", b.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) / 10.0); }
        dev.put("hot", hot()); return o.put("dev", dev);
    }
    int hot() { return Build.VERSION.SDK_INT >= 29 ? ((PowerManager) ctx.getSystemService(Context.POWER_SERVICE)).getCurrentThermalStatus() : 0; }

    /** Strength, type and band. No cell or area identifiers. */
    private Object cell() throws JSONException {
        String rat = null; int dbm = 0, band = 0; JSONArray others = new JSONArray();
        for (CellInfo c : cells) {
            String r; int d, bn = 0;
            if (c instanceof CellInfoLte) { r = "LTE"; d = ((CellInfoLte) c).getCellSignalStrength().getDbm(); if (Build.VERSION.SDK_INT >= 30) { int[] x = ((CellInfoLte) c).getCellIdentity().getBands(); if (x.length > 0) bn = x[0]; } }
            else if (Build.VERSION.SDK_INT >= 29 && c instanceof CellInfoNr) { r = "NR"; d = c.getCellSignalStrength().getDbm(); if (Build.VERSION.SDK_INT >= 30) { int[] x = ((android.telephony.CellIdentityNr) c.getCellIdentity()).getBands(); if (x.length > 0) bn = x[0]; } }
            else if (c instanceof CellInfoWcdma) { r = "WCDMA"; d = ((CellInfoWcdma) c).getCellSignalStrength().getDbm(); }
            else if (c instanceof CellInfoGsm) { r = "GSM"; d = ((CellInfoGsm) c).getCellSignalStrength().getDbm(); } else continue;
            if (d > -20 || d < -150) continue;
            if (c.isRegistered() && (rat == null || "NR".equals(r))) { rat = r; dbm = d; band = bn; } else if (!c.isRegistered() && others.length() < 8) others.put(d);
        }
        return rat == null ? JSONObject.NULL : new JSONObject().put("rat", rat).put("dbm", dbm).put("band", band == 0 ? JSONObject.NULL : band).put("near", others);
    }
    private JSONObject gnss(long now, boolean fresh) throws JSONException {
        JSONArray a = new JSONArray(); int used = 0, view = 0;
        if (now - satsAt < 5000) for (int i = 0; i < sats.getSatelliteCount(); i++) {
            boolean u = sats.usedInFix(i); if (u) used++; if (sats.getCn0DbHz(i) <= 0) continue; view++;
            if (a.length() < 48) a.put(new JSONArray().put(sats.getConstellationType(i)).put(Math.round(sats.getAzimuthDegrees(i))).put(Math.max(0, Math.round(sats.getElevationDegrees(i)))).put(Math.round(sats.getCn0DbHz(i))).put(u ? 1 : 0));
        }
        return new JSONObject().put("fix", fresh).put("used", used).put("view", view).put("acc", n(acc, fresh && acc >= 0, 0)).put("speed", n(speed, fresh && speed >= 0, 1)).put("brg", n(brg, fresh && brg >= 0, 0)).put("sats", a);
    }
}
