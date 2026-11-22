# Contributing to Harmonic Stream

Thanks for helping! This is a small, dependency-light Electron app: plain HTML, CSS and JavaScript — no bundler, no framework.

## Run it

```bash
npm install
npm start
```

`npm start` passes `--no-sandbox`, which Ubuntu 23.10+ needs when running Electron straight from `node_modules`. The installed `.deb` does not need it.

## Layout

| File | Purpose |
| --- | --- |
| `main.js` | Main process: window, tray, menu, notifications, hotkeys, autostart, recordings folder |
| `preload.js` | The small, explicit bridge exposed to the page as `window.hs` |
| `index.html`, `styles.css` | UI structure and styling (light + dark theme) |
| `renderer.js` | All app logic: station directory, playback, now-playing, effects, settings |
| `assets/stations-seed.js` | Bundled snapshot of Radio Browser stations for PA/NY/NJ/DE |
| `assets/stations-found.js` | Hand-verified stations missing from the public directories |

## Adding stations

The easiest contribution is a working stream URL for a station that is missing. Add it to `assets/stations-found.js` (same shape as the existing rows) and confirm the URL actually returns audio. Please also consider submitting it to [Radio Browser](https://www.radio-browser.info) so everyone benefits.

## Guidelines

- Keep the app free of accounts, API keys and analytics.
- Don't commit scraped catalogs or anything you don't have the right to redistribute.
- Test playback with real streams, and test any change that touches `main.js` in the actual Electron app, not just a browser tab.
