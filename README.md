# Signals HUD for Even Realities G2

See what your Android phone senses, on your glasses.

![Finder](docs/screenshots/finder-track.png)

| | |
|---|---|
| ![Overview](docs/screenshots/overview.png) | ![Vibration](docs/screenshots/vib.png) |
| ![Climb](docs/screenshots/climb-later.png) | ![Signal walk](docs/screenshots/walk-done.png) |
| ![RF radar](docs/screenshots/rf.png) | ![Sky](docs/screenshots/sky.png) |

Screenshots are from the emulator with the labelled demo feed.

No server, no account, no internet. A small companion app reads the phone's sensors and serves them to the Even app on the same phone (`127.0.0.1`).

## Install
1. On your Android phone (8 or later), download `signals-companion.apk` from [Releases](https://github.com/drrobotk/g2-signals/releases/latest) and open it. Allow your browser to install apps if asked.
2. Open **Signals Companion**, tap **Allow what is missing**, then **Start**.
3. Install **Signals HUD** from Even Hub. In its phone page, type the 8-digit code the companion shows and tap **Pair**.
4. Open Signals HUD on the glasses.

iPhone is not supported. Without the companion the app shows a clearly labelled demo.

**Using two phones, or Tailscale?** Not needed, and not supported: the companion must run on the same phone as the Even app.

## Pages
| Page | What it does |
|---|---|
| Overview | heading, magnetic field, satellites and strongest signal at a glance |
| Finder | pick a nearby Bluetooth device and follow a hotter/colder dial to it |
| Field | magnetic field, with zero |
| RF radar | Bluetooth, Wi-Fi and mobile strengths |
| Sky | satellites in view |
| Motion | horizon, steps, movement |
| Vibration | frequency and rpm of whatever the phone rests on |
| Climb | floors and lift speed from air pressure |
| Air + light | barometer, trend, light |
| Signal walk | records a walk and marks the weakest mobile and Wi-Fi spots |
| Sound | glasses microphone as spectrum bars with peak hold, a 12-second waterfall or a waveform (long press to change) |

Swipe to change page. Press to hold a reading. Press twice to leave. Finder and Vibration need Companion 1.1.

## Honest limits
- Finder: strength is not distance. Walls and bodies change it, so trust the trend. It only hears devices that are advertising, and some change address every few minutes, which looks like losing them.
- Vibration: rpm assumes one shake per turn. A fan with three blades may read three times its speed.
- Climb: quick pressure changes count as height, so a slammed door or a car window can add a floor.
- Radar: the ring is signal strength; the angle is not a direction.
- Sound is in dBFS, not calibrated sound level.
- Phone cases and magnets change field and compass readings.

## Privacy
Nothing leaves your phone. Bluetooth and Wi-Fi addresses become random tags. Bluetooth names go to the Finder page only and are not kept. Coordinates are never read. The companion has no microphone permission; the glasses microphone opens on the Sound page only and audio is not kept. Location permission is needed because Android ties Wi-Fi, cell and satellite signal readings to it.

Pairing stops other apps or web pages on the phone from reading the data without the code.

## Build
`npm install && npm test && npm run pack` for the glasses app. `companion/build.sh <out.apk>` for the companion (set `APK_BUILD` to your Android build script).

MIT licence.
