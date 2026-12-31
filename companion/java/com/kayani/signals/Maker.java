package com.kayani.signals;

/** A short readable label for a Bluetooth advert. Plain Java, so it is tested off the phone. */
final class Maker {
    static String clean(String s) { if (s == null) return ""; String t = s.replace('\u2019', '\'').replaceAll("[^\\x20-\\x7e]", "").replaceAll("[\"\\\\]", "").trim(); return t.length() > 18 ? t.substring(0, 18).trim() : t; }
    /** name: what the device calls itself. maker: Bluetooth company number, or -1. first: first byte of its data. service: 16-bit service number, or 0. */
    static String label(String name, int maker, int first, int service) {
        String n = clean(name); if (!n.isEmpty()) return n;
        if (service == 0xFD5A) return "Galaxy SmartTag"; if (service == 0xFEED || service == 0xFEEC || service == 0xFD84) return "Tile tag"; if (service == 0xFE2C) return "Fast Pair item";
        if (maker == 76) return first == 0x12 ? "Apple Find My" : first == 0x07 ? "AirPods or Beats" : first == 0x02 ? "iBeacon" : "Apple device";
        return maker == 117 ? "Samsung device" : maker == 6 ? "Windows device" : maker == 224 ? "Google device" : "";
    }
}
