# Signals HUD for Even Realities G2

See what your Android phone senses, on your glasses.

![Overview](docs/screenshots/1-overview.png)

No server, no account, no internet. A small companion app reads the phone's sensors and serves them to the Even app on the same phone (`127.0.0.1`).

## Install
1. On your Android phone (8 or later), download `signals-companion.apk` from [Releases](https://github.com/drrobotk/g2-signals/releases/latest) and open it. Allow your browser to install apps if asked.
2. Open **Signals Companion**, tap **Allow what is missing**, then **Start**.
3. Install **Signals HUD** from Even Hub. In its phone page, type the 8-digit code the companion shows and tap **Pair**.
4. Open Signals HUD on the glasses.

iPhone is not supported. Without the companion the app shows a clearly labelled demo.

**Using two phones, or Tailscale?** Not needed, and not supported: the companion must run on the same phone as the Even app.

## Pages
Overview, magnetic field, radio radar, satellites, motion horizon, air and light, sound spectrum.

Swipe to change page. Press to hold a reading. Press twice to leave.

## Honest limits
- Radar: the ring is signal strength; the angle is not a direction.
- Sound is in dBFS, not calibrated sound level.
- Phone cases and magnets change field and compass readings.

## Privacy
Nothing leaves your phone. Bluetooth and Wi-Fi addresses become random tags. Coordinates are never read. The companion has no microphone permission; the glasses microphone opens on the Sound page only and audio is not kept. Location permission is needed because Android ties Wi-Fi, cell and satellite signal readings to it.

Pairing stops other apps or web pages on the phone from reading the data without the code.

## Build
`npm install && npm test && npm run pack` for the glasses app. `companion/build.sh <out.apk>` for the companion (set `APK_BUILD` to your Android build script).

MIT licence.
