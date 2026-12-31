package com.kayani.signals;

/** Finds the strongest steady vibration in the last few seconds of accelerometer data. Plain Java, so it is tested off the phone. */
final class Vibe {
    static final int N = 1024, BANDS = 60; private static final double LOW_HZ = 2, G = 9.80665;
    private final double[][] buf = new double[3][N]; private final long[] ts = new long[N]; private int at, n;

    void clear() { n = 0; at = 0; }
    void add(float x, float y, float z, long ns) { buf[0][at] = x / G; buf[1][at] = y / G; buf[2][at] = z / G; ts[at] = ns; at = (at + 1) % N; if (n < N) n++; }

    static void fft(double[] re, double[] im) {
        int n = re.length;
        for (int i = 1, j = 0; i < n; i++) { int b = n >> 1; for (; (j & b) != 0; b >>= 1) j ^= b; j ^= b; if (i < j) { double t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
        for (int len = 2; len <= n; len <<= 1) {
            double a = -2 * Math.PI / len;
            for (int i = 0; i < n; i += len) for (int k = 0; k < len / 2; k++) {
                double c = Math.cos(a * k), s = Math.sin(a * k); int p = i + k, q = p + len / 2;
                double xr = re[q] * c - im[q] * s, xi = re[q] * s + im[q] * c; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
            }
        }
    }

    /** JSON: fill 0-1, fs samples a second, hz of the peak (null when nothing stands out), mg its size, top the end of the scale, bands 0-100. */
    String json() {
        int m = n >= N ? N : n >= 512 ? 512 : n >= 256 ? 256 : 0; String fill = String.valueOf(Math.round(100.0 * n / N) / 100.0);
        if (m == 0) return "{\"fill\":" + fill + "}";
        int last = (at - 1 + N) % N, first = (at - m + N) % N; double span = (ts[last] - ts[first]) / 1e9; if (span <= 0) return "{\"fill\":" + fill + "}";
        double fs = (m - 1) / span; double[] p = new double[m / 2]; double w2 = 0;
        for (int i = 0; i < m; i++) { double w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / m); w2 += w * w; }
        for (int axis = 0; axis < 3; axis++) {
            double mean = 0; for (int i = 0; i < m; i++) mean += buf[axis][(first + i) % N]; mean /= m;
            double[] re = new double[m], im = new double[m]; for (int i = 0; i < m; i++) re[i] = (buf[axis][(first + i) % N] - mean) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / m));
            fft(re, im); for (int k = 0; k < m / 2; k++) p[k] += re[k] * re[k] + im[k] * im[k];
        }
        double df = fs / m; int lo = Math.max(2, (int) Math.ceil(LOW_HZ / df)), pk = lo; for (int k = lo; k < m / 2 - 2; k++) if (p[k] > p[pk]) pk = k;
        double[] sorted = java.util.Arrays.copyOfRange(p, lo, m / 2); java.util.Arrays.sort(sorted); double median = Math.max(1e-18, sorted[sorted.length / 2]);
        double power = 0; for (int k = Math.max(0, pk - 2); k <= Math.min(m / 2 - 1, pk + 2); k++) power += p[k];
        double mg = 1000 * Math.sqrt(4 * power / (m * w2)); boolean found = p[pk] > 12 * median && mg > 0.4;
        double a = Math.log(p[pk - 1] + 1e-30), b = Math.log(p[pk] + 1e-30), c = Math.log(p[pk + 1] + 1e-30), d = a - 2 * b + c, hz = (pk + (d == 0 ? 0 : 0.5 * (a - c) / d)) * df;
        double top = Math.min(fs / 2, !found || hz < 45 ? 50 : hz < 90 ? 100 : 200), max = 0; double[] band = new double[BANDS];
        for (int k = lo; k < m / 2; k++) { int i = (int) (k * df / top * BANDS); if (i < BANDS) band[i] = Math.max(band[i], Math.sqrt(p[k])); } for (double v : band) max = Math.max(max, v);
        StringBuilder s = new StringBuilder("{\"fill\":" + fill + ",\"fs\":" + Math.round(fs) + ",\"hz\":" + (found ? String.valueOf(Math.round(hz * 100) / 100.0) : "null") + ",\"mg\":" + (found ? String.valueOf(Math.round(mg * 10) / 10.0) : "null") + ",\"top\":" + Math.round(top) + ",\"bands\":[");
        // Quiet noise stays low on the scale instead of being stretched to fill it.
        double floor = Math.sqrt(median) * 6; for (int i = 0; i < BANDS; i++) s.append(i == 0 ? "" : ",").append(Math.round(100 * band[i] / Math.max(max, floor)));
        return s.append("]}").toString();
    }
}
