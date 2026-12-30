**English** | [Русский](README.ru.md)

# Spotify Idle Sleep

A lightweight, zero-dependency [Spicetify](https://spicetify.app/) extension that cuts Spotify's background **CPU, GPU, and memory usage** without breaking audio playback, media keys, or sidebar icons.

Works on **Linux, Windows, and macOS**.

## Real Benchmarks

Measured on Arch Linux (Spotify `1.3.12.2781`, CEF / `Chrome/156.0.8078.80`, Spicetify `2.46.7`):

| Metric | Stock Spotify | With Idle Sleep (v2.1) | Change |
|---|---:|---:|---:|
| **`renderer` CPU** | `33.0%` | **`7.0%`** | **-4.7x** |
| **`gpu-process` CPU** | `12.6%` | **`1.0%`** | **-12.6x** |
| **Main process CPU** | `6.8%` | **`5.0%`** | -1.4x |
| **Total Spotify CPU** | **`~53%`** | **`13.0%`** | **-4.1x** |
| **Total PSS (RAM)** | `1 612 MB` | **`1 403–1 509 MB`** | **-103 to -209 MB** |

> *Honest note:* An extension inside Spotify's renderer cannot eliminate the base ~1.2–1.3 GB footprint of Chromium (CEF), the C++ core, and Widevine DRM. What it **does** eliminate is the constant background CPU/GPU burn and runaway React/UI bloat.

## How It Works

1. **Active** — zero overhead, native `requestAnimationFrame`, normal UI.
2. **Soft Sleep** (after `10s` unfocused or minimized):
   - Stops CSS animations, transitions, and `backdrop-filter` using `0.001ms` duration + `1` iteration (instead of `none`), so `animationend` / `transitionend` still fire and **lazy-loaded sidebar icons keep loading properly**.
   - Pauses `<video>` elements (Canvas / clips) and intercepts new video `play` events without touching `<audio>`.
   - Throttles `requestAnimationFrame` with deduplication (`WeakMap`) and a safety queue cap.
3. **Deep Sleep** (after `90s` unfocused or minimized):
   - Everything from Soft Sleep, plus optionally parks the React route on `/search` so React unmounts heavy playlists, lyrics, and album grids cleanly.
   - Automatically restores your previous route the moment you focus the window again.

## Menu Controls

Open your **Profile menu -> Idle Sleep**:

- **Enabled** — toggle automatic Soft/Deep sleep on or off.
- **Always disable animations** — keep animations/blur off even while focused.
- **Always kill Canvas/videos** — block looping Canvas `<video>` elements at all times.
- **Park route in Deep Sleep** — toggle automatic route parking.
- **Sleep now (test Deep Sleep)** — force Deep Sleep immediately to test savings.
- **Wake up** — return to Active mode manually.
- **Show status** — display current state and JS heap size.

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
