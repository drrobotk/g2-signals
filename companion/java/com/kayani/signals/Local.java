package com.kayani.signals;

import java.io.BufferedInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** A tiny server on 127.0.0.1 only: the glasses app on this phone asks, this answers. Plain Java, so it is tested off the phone. */
final class Local {
    static final int PORT = 8798;
    private static final long HOLD = 8000, ACTIVE = 12_000;
    private static final String[] MODES = {"overview", "field", "rf", "sky", "motion", "air", "sound", "pool", "finder", "vib", "climb", "walk"};
    interface Keys { String key(); void save(String key); }

    private final Keys keys; private ServerSocket server; private final ExecutorService pool = Executors.newFixedThreadPool(8);
    private String snapshot = "null"; private long taken, seq = System.currentTimeMillis(), lastRead; private int waiting, tries;
    private volatile String mode = "overview", code = newCode();
    private final List<long[]> times = new ArrayList<>(); private final List<double[]> press = new ArrayList<>();

    Local(Keys keys) { this.keys = keys; }
    String code() { return code; }
    String mode() { return mode; }
    synchronized boolean active() { return waiting > 0 || System.currentTimeMillis() - lastRead < ACTIVE; }

    /** A new reading; hpa is NaN when there is no barometer. */
    synchronized void publish(String json, double hpa) {
        long t = System.currentTimeMillis(); snapshot = json; taken = t; seq++;
        times.add(new long[] {t}); while (!times.isEmpty() && t - times.get(0)[0] >= 5000) times.remove(0);
        if (!Double.isNaN(hpa) && (press.isEmpty() || t - press.get(press.size() - 1)[0] > 60_000)) { press.add(new double[] {t, hpa}); if (press.size() > 240) press.remove(0); }
        notifyAll();
    }

    void start(int port) throws IOException {
        server = new ServerSocket(port, 16, InetAddress.getByName("127.0.0.1"));
        new Thread(() -> { while (!server.isClosed()) try { final Socket s = server.accept(); pool.execute(() -> serve(s)); } catch (Exception e) { /* closed */ } }, "local").start();
    }
    void stop() { try { server.close(); } catch (Exception e) { /* already closed */ } pool.shutdownNow(); }

    private synchronized String live() {
        long now = System.currentTimeMillis(); double rate = 0, trend = Double.NaN;
        if (times.size() > 1) { long span = times.get(times.size() - 1)[0] - times.get(0)[0]; if (span > 0) rate = Math.round((times.size() - 1) * 10000.0 / span) / 10.0; }
        List<double[]> h = new ArrayList<>(); for (double[] p : press) if (now - p[0] <= 3 * 3600_000) h.add(p);
        if (h.size() > 1) { double span = h.get(h.size() - 1)[0] - h.get(0)[0]; if (span >= 20 * 60_000) trend = (h.get(h.size() - 1)[1] - h.get(0)[1]) / span * 3 * 3600_000; }
        return "{\"seq\":" + seq + ",\"now\":" + now + ",\"age\":" + (taken == 0 ? "null" : String.valueOf(now - taken)) + ",\"rate\":" + rate + ",\"trend\":" + (Double.isNaN(trend) ? "null" : String.valueOf(trend)) + ",\"s\":" + snapshot + "}";
    }

    private static String newCode() { return String.valueOf(10_000_000 + new SecureRandom().nextInt(90_000_000)); }
    private static boolean same(String a, String b) { return MessageDigest.isEqual(a.getBytes(), b.getBytes()); }
    private static String find(String body, String re) { Matcher m = Pattern.compile(re).matcher(body); return m.find() ? m.group(1) : ""; }

    private synchronized String[] pair(String given) {
        if (!same(given, code)) { if (++tries >= 5) { code = newCode(); tries = 0; } return new String[] {"401", "{\"error\":\"wrong code\"}"}; }
        byte[] b = new byte[24]; new SecureRandom().nextBytes(b); StringBuilder k = new StringBuilder(); for (byte x : b) k.append(String.format("%02x", x));
        keys.save(k.toString()); code = newCode(); tries = 0;
        return new String[] {"200", "{\"key\":\"" + k + "\"}"};
    }

    private static String line(InputStream in) throws IOException {
        StringBuilder b = new StringBuilder(); int c; while ((c = in.read()) >= 0 && c != '\n') { if (b.length() > 4000) throw new IOException("long"); if (c != '\r') b.append((char) c); } return b.toString();
    }

    private void serve(Socket socket) {
        try (Socket s = socket) {
            s.setSoTimeout(5000); InputStream in = new BufferedInputStream(s.getInputStream());
            String[] first = line(in).split(" "); if (first.length < 2) return;
            String key = "", h; int length = 0, headers = 0;
            while (!(h = line(in)).isEmpty()) {
                if (++headers > 60) return; int i = h.indexOf(':'); if (i < 0) continue; String n = h.substring(0, i).toLowerCase(java.util.Locale.ROOT), v = h.substring(i + 1).trim();
                if (n.equals("content-length")) length = Integer.parseInt(v); else if (n.equals("x-signals-key")) key = v;
            }
            if (length < 0 || length > 500) { reply(s, "413", "{}"); return; }
            byte[] raw = new byte[length]; for (int got = 0; got < length; ) { int n = in.read(raw, got, length - got); if (n < 0) return; got += n; }
            String method = first[0], path = first[1], body = new String(raw, "UTF-8");
            if (method.equals("OPTIONS")) reply(s, "204", "");
            else if (method.equals("GET") && path.equals("/v1/health")) reply(s, "200", "{\"ok\":true}");
            else if (method.equals("POST") && path.equals("/v1/pair")) { String[] r = pair(find(body, "\"code\"\\s*:\\s*\"(\\d{8})\"")); reply(s, r[0], r[1]); }
            else if (method.equals("POST") && path.equals("/v1/live")) {
                if (keys.key().isEmpty() || !same(key, keys.key())) { reply(s, "401", "{\"error\":\"bad key\"}"); return; }
                String m = find(body, "\"mode\"\\s*:\\s*\"(\\w+)\""), since = find(body, "\"since\"\\s*:\\s*(\\d{1,18})"), out;
                synchronized (this) {
                    for (String x : MODES) if (x.equals(m)) mode = x;
                    lastRead = System.currentTimeMillis(); waiting++;
                    try { long end = lastRead + HOLD; while (since.equals(String.valueOf(seq)) && System.currentTimeMillis() < end) wait(Math.max(1, end - System.currentTimeMillis())); }
                    finally { waiting--; lastRead = System.currentTimeMillis(); }
                    out = live();
                }
                reply(s, "200", out);
            } else reply(s, "404", "{}");
        } catch (Exception e) { /* a broken request is dropped */ }
    }

    private static void reply(Socket s, String status, String body) throws IOException {
        byte[] b = body.getBytes("UTF-8");
        String head = "HTTP/1.1 " + status + " x\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Headers: content-type, x-signals-key\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Private-Network: true\r\nCache-Control: no-store\r\nContent-Type: application/json\r\nContent-Length: " + b.length + "\r\nConnection: close\r\n\r\n";
        OutputStream o = s.getOutputStream(); o.write(head.getBytes("UTF-8")); o.write(b); o.flush();
    }
}
