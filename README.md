**English** | [Русский](README.ru.md)

# Spotify Idle Sleep

A lightweight, zero-dependency [Spicetify](https://spicetify.app/) extension that cuts Spotify's background **CPU, GPU, and memory usage** without breaking audio playback, media keys, or sidebar icons.

Works on **Linux, Windows, and macOS**.

## Real Benchmarks

Measured on Void Linux (`Linux 6.18.71_1`, Ryzen 5 PRO 4650U, Spotify `1.2.95.453` Flatpak, CEF / `Chrome/146.0.7680.179`, Spicetify `2.47.0`, with Spicy Lyrics installed), unfocused window while playing music (averaged over 10–15s `/proc` sampling windows):

| Metric | Stock Spotify | Idle Sleep v2.1 | Idle Sleep v2.2 *(+ Spicy Lyrics)* | vs Stock |
|---|---:|---:|---:|---:|
| **`renderer` CPU** | `46.6%` *(38.7–54.4%)* | `21.3%` *(19.2–22.4%)* | **`10.1%`** *(7.4–12.8%)* | **-4.6x** |
| **`gpu-process` CPU** | `2.3%` *(2.2–2.3%)* | `0.4%` *(0.4–0.5%)* | **`0.45%`** *(0.4–0.5%)* | **-5.0x** |
| **Main process CPU** | `7.5%` *(7.0–7.9%)* | `6.3%` *(6.1–6.6%)* | **`6.3%`** *(6.1–6.5%)* | **-1.2x** |
| **Total Spotify CPU** | **`56.8%`** *(49.1–64.5%)* | `28.1%` *(26.4–29.3%)* | **`17.0%`** *(14.1–19.9%)* | **-3.3x** |
| **Total PSS (RAM)** | `1 766–1 985 MB` | `1 909–1 942 MB` | **`1 298–1 308 MB`**\* | **-463 to -687 MB** |

*\*Measured across 9 Spotify processes after a fresh restart (`AudioService` and `OnDeviceModelService`, ~67 MB combined in the earlier 11-process runs, were not spawned yet).*

> *Honest note:* An extension inside Spotify's renderer cannot eliminate the base ~1.2–1.3 GB footprint of Chromium (CEF), the C++ core, and Widevine DRM. What it **does** eliminate is the constant background CPU/GPU burn and runaway React/UI bloat.

## How It Works

1. **Active** — zero overhead, native `requestAnimationFrame`, normal UI.
2. **Soft Sleep** (after `10s` unfocused or minimized):
   - Stops CSS animations, transitions, and `backdrop-filter` using `0.001ms` duration + `1` iteration (instead of `none`), so `animationend` / `transitionend` still fire and **lazy-loaded sidebar icons keep loading properly**.
   - Pauses `<video>` elements (Canvas / clips) and intercepts new video `play` events without touching `<audio>`.
   - Throttles `requestAnimationFrame` with deduplication (`WeakMap`) and a safety queue cap.
3. **Deep Sleep** (after `90s` unfocused or minimized):
   - Everything from Soft Sleep, plus deeper rAF throttling (`0.5 FPS` / `2000ms`, vs `2 FPS` / `500ms` in Soft Sleep) and optionally parking the React route on `/search` so React unmounts heavy playlists, lyrics, and album grids cleanly.
   - Automatically restores your previous route the moment you focus the window again.

## Spicy Lyrics Integration

Works automatically if [Spicy Lyrics](https://github.com/Spikerko/spicy-lyrics) is installed (zero overhead and no errors when it is not):

- **Decorative background & layer freeze in sleep** — hides WebGL/2D decorative layers (`canvas.spicy-dynamic-bg` / Kawarp, seasonal snow `.SpicySnow` / `.SnowFrost` / `.SnowFlakes`, `.CanvasAmbient`), pauses `video.AnimatedArtwork` and `.CanvasLayer video`, removes blur filters on lyrics/modals, and resets `will-change: auto` inside `#SpicyLyricsPage` and `#SpicyLyricsNPVCard` (keeps lyrics containers and sidebar icons intact).
- **Popup Lyrics (Document PiP) awareness** — when a visible `.spicy-pip-wrapper` PiP window is open, skips route parking and keeps `requestAnimationFrame` unthrottled so floating lyrics stay smooth while the main Spotify window is unfocused.
- **Fullscreen protection** — skips route parking when `#SpicyLyricsPage.Fullscreen` is active to avoid leaving fullscreen in an awkward state.
- **Deeper Deep Sleep rAF** — throttles background `AnimationFrameLoop` / Kawarp rendering to `0.5 FPS` (`2000ms`) in Deep Sleep when Popup Lyrics is not open.

## Menu Controls

Open your **Profile menu -> Idle Sleep**:

- **Enabled** — toggle automatic Soft/Deep sleep on or off.
- **Always disable animations** — keep animations/blur off even while focused.
- **Always kill Canvas/videos** — block looping Canvas `<video>` elements at all times.
- **Park route in Deep Sleep** — toggle automatic route parking.
- **Spicy Lyrics optimization** — freeze Spicy Lyrics decorative canvases/blur/GPU layers in sleep.
- **Keep Spicy Popup Lyrics alive** — keep Popup Lyrics (PiP) smooth and skip route parking while it is visible.
- **Sleep now (test Deep Sleep)** — force Deep Sleep immediately to test savings.
- **Wake up** — return to Active mode manually.
- **Show status** — display current state, Spicy Lyrics status, and JS heap size.

## Installation

### Spicetify Marketplace (recommended)
Search for **Idle Sleep** in the **Extensions** tab of Marketplace and click **Install**.

### Manual
1. Download `spotify-idle-sleep.js` into your Spicetify `Extensions` folder:
   - **Linux / macOS:** `~/.config/spicetify/Extensions/`
   - **Windows:** `%appdata%\spicetify\Extensions\`
2. Enable and apply:
   ```bash
   spicetify config extensions spotify-idle-sleep.js
   spicetify apply
   ```
3. Restart Spotify.

### Uninstall
```bash
spicetify config extensions spotify-idle-sleep.js-
spicetify apply
```

## Notes & Troubleshooting
- Does **not** touch `<audio>`, Widevine DRM, or system files.
- Never uses `content-visibility: hidden` or `visibility: hidden` on sidebars/nav-bar, avoiding Chromium `ResizeObserver` 100% CPU loops and missing icons.

## License
[MIT](LICENSE)
