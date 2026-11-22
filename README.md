# Harmonic Stream

**A free, open-source desktop radio jukebox for Linux** (with Windows builds) — a love letter to the mid-2000s desktop music players, built for live AM/FM radio from **Pennsylvania, New York, New Jersey and Delaware**.

![Harmonic Stream screenshot](docs/screenshot.jpg)

> **Status:** early release (v1.0.0). Built on Electron. The Linux `.deb` is the primary, author-tested target; the Windows build is configured but has had less testing. See [Known limitations](#known-limitations).

## Features

- **~850 live stations** out of the box (bundled snapshot of the open [Radio Browser](https://www.radio-browser.info) directory plus hand-verified extras), refreshed from the live directory on every launch. A built-in **Update station list** button pulls more.
- **Smart AM/FM parsing** — call signs, frequencies and bands are detected from station names, so you can filter by `FM`, `AM`, state, or genre and search by `WMMR`, `93.3`, `1010` or a city.
- **What's playing + lyrics** — reads the song title stations broadcast in their stream, shows album art, keeps a searchable **song log** with ♥ Likes, and fetches lyrics.
- **Reconnects automatically** when a stream drops, and a background **stream checker** flags and hides dead stations.
- **Record** any station to `.mp3`/`.aac` (raw stream, no re-encoding) in `~/Music/Harmonic Stream`.
- **Sleep timer** (with fade-out), **daily alarm**, **resume last station**, **start on login**.
- **Equalizer, volume leveler and live spectrum** (opt-in).
- **Favorites, 12 car-radio Quick-Tune presets, custom preset folders**, custom stream URLs (MP3/AAC/Icecast/Shoutcast/HLS), import/export backups.
- **Desktop integration** — system tray, native notifications, media keys, global hotkeys (`Ctrl+Alt+P/N/B`), mini player, light/dark theme, window position memory.
- **No accounts, no API keys, no telemetry.**

## Install

### Linux — Debian, Ubuntu, Zorin, Mint, Pop!_OS (`.deb`)

**Option A — download a release.** Get the latest `.deb` from the [Releases](../../releases) page, then:

```bash
sudo apt install ./harmonic-stream_*_amd64.deb
```

**Option B — build it yourself:**

```bash
sudo apt install -y git nodejs npm        # Node 18+ works; Node 20+ recommended
git clone https://github.com/YOUR-USERNAME/harmonic-stream.git
cd harmonic-stream
npm install
npm run build-deb
sudo apt install ./dist/harmonic-stream_*.deb
```

The build takes a few minutes, and goes quiet for a minute or two while it compresses the package — don't cancel it. Then launch **Harmonic Stream** from your app menu, or run `harmonic-stream`.

On an ARM machine (Raspberry Pi 5, ARM laptops) the same command builds an `arm64` package.

### Linux — other distributions (AppImage, experimental)

```bash
npm install
npm run build-appimage
chmod +x dist/*.AppImage
./dist/*.AppImage
```

On Fedora/openSUSE you can also add an `rpm` target in `package.json` (`electron-builder` supports it) — untested here.

### Windows 10/11

**Option A — download a release.** From the [Releases](../../releases) page get either:

- `Harmonic Stream-<version>-x64.exe` (installer — if two `.exe` files are listed, the one with "Setup" or the larger one is usually the installer), or
- the **portable** `.exe`, which runs without installing.

The app is **unsigned**, so Windows SmartScreen will show *"Windows protected your PC"*. Click **More info → Run anyway**. (Removing the warning requires paying for a code-signing certificate.)

**Option B — build it on Windows:**

1. Install [Node.js 20 LTS](https://nodejs.org) and [Git](https://git-scm.com/download/win).
2. In PowerShell:

```powershell
git clone https://github.com/YOUR-USERNAME/harmonic-stream.git
cd harmonic-stream
npm install
npm run build-win
```

3. The installer and portable build appear in the `dist` folder.

You can also cross-build the Windows version from Linux with `sudo apt install wine64` and `npm run build-win`; building on Windows is more reliable.

### macOS

Not supported or tested. Electron runs on macOS, and `electron-builder --mac` may work on a Mac, but several features (tray behaviour, autostart, hotkeys) have not been checked there. Contributions welcome.

### Run from source (any OS)

```bash
git clone https://github.com/YOUR-USERNAME/harmonic-stream.git
cd harmonic-stream
npm install
npm start
```

On Ubuntu 23.10+ `npm start` already includes `--no-sandbox` (needed when running Electron from `node_modules`). The packaged `.deb` doesn't need it.

## Using it

| Do this | How |
| --- | --- |
| Play a station | Double-click a row, or press ▶ |
| Search | Type in the top-right box (`/` focuses it) — call sign, frequency, city or genre |
| Save a station | ☆ for Favorites, **+ Preset** for a folder or Quick-Tune slot (1–12) |
| Add your own stream | **+ Add Custom Stream URL** |
| Record | Red ● button; press again to save |
| Sleep timer / alarm | Clock button |
| Equalizer / leveler / visualizer | Equalizer button (off by default) |
| Mini player | Window button next to it, or `Ctrl+Shift+M` |
| Settings, backup, updates | Gear button, or `Ctrl+,` |

Global hotkeys (can be turned off in Settings): `Ctrl+Alt+P` play/pause · `Ctrl+Alt+N` next · `Ctrl+Alt+B` previous · `Ctrl+Alt+]` / `[` volume.

## Privacy and network use

Harmonic Stream has no accounts or analytics. It talks only to:

- the **radio streams** you play (and the stream you record);
- **Radio Browser** (`*.api.radio-browser.info`) for the station directory, and **iHeart's public station list** if you press *Update station list*;
- **iTunes Search** (album art) and **lrclib.net** (lyrics), sending only the song's artist and title;
- **GitHub's releases API**, only if you enter a repository in Settings for update checks.

All favorites, presets, history and settings are stored locally on your machine.

## Known limitations

- Song titles depend on the station broadcasting them; HLS (`.m3u8`) stations usually don't.
- Some streams (notably some iHeart/Audacy feeds) may insert ads or restrict listening outside their market. Streams change over time — the stream checker and **Update station list** help, and fixes to `assets/stations-found.js` are welcome.
- Audio effects use the browser's audio graph. If a stream produces silence through it, the app switches effects off and restarts audio.
- Global hotkeys may not register under some Wayland setups.
- Updates are not installed automatically: the checker tells you when a newer GitHub release exists and opens the download page.

## Legal

Harmonic Stream is an independent project. It is **not affiliated with or endorsed by** Rhapsody, RealNetworks, iHeartMedia, Audacy, Beasley Media Group, or any radio station. Station names, call signs and logos belong to their owners. The app does not host any audio; it plays public internet radio streams and links to them. Recording is for personal use — respect the rights of broadcasters and artists where you live.

## Contributing

Issues and pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Missing a station? Adding a verified stream URL is the easiest contribution.

## License

[MIT](LICENSE)
