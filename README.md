# Signals HUD for Even Realities G2

See what your Android phone senses, on your glasses, plus a pool aiming page.

![Overview](docs/screenshots/1-overview.png) ![Pool aimer](docs/screenshots/2-pool.png)

No server, no account, no internet. A small companion app reads the phone's sensors and serves them to the Even app on the same phone (`127.0.0.1`).

## Install
1. On your Android phone (8 or later), download `signals-companion.apk` from [Releases](https://github.com/drrobotk/g2-signals/releases/latest) and open it. Allow your browser to install apps if asked.
2. Open **Signals Companion**, tap **Allow what is missing**, then **Start**.
3. Install **Signals HUD** from Even Hub. In its phone page, type the 8-digit code the companion shows and tap **Pair**.
4. Open Signals HUD on the glasses.

iPhone is not supported. Without the companion the app shows a clearly labelled demo.

**Using two phones, or Tailscale?** Not needed, and not supported: the companion must run on the same phone as the Even app.

## Pages
Overview, magnetic field, radio radar, satellites, motion horizon, air and light, sound spectrum, pool aimer.

Swipe to change page. Press to hold a reading. Press twice to leave.

## Pool aimer
1. Lay the phone flat along the line from the **object ball to the pocket**. Press on the glasses.
2. Turn the phone to point along the **cue ball's path**.
3. Read the cut angle, how much of the object ball to cover, and which side to hit.
4. Long press to set a new line.

It measures angles only: it cannot see the balls or know where the phone is. It ignores throw and spin. Check your league rules before using it in a match.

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
