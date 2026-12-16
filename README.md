# Tornado

A sun and moon logic puzzle. Fill the grid so that every row and column has as many suns as moons, no more than two of the same kind sit next to each other, and the `=` / `×` signs between tiles hold. Every puzzle is generated randomly, has exactly one solution and can be solved without guessing.

Łamigłówka ze słońcami i księżycami. Gra jest po polsku i po angielsku (przełącznik PL / EN).

- **Play in the browser:** https://sanglier26.github.io/tornado/ (works offline after the first visit and can be installed as an app)
- **Android:** download `tornado.apk` from the [latest release](../../releases/latest)

## Features

- 6×6 and 8×8 boards, easy / medium / hard
- Left click or tap cycles sun → moon → empty; right click places a moon
- Live rule checking, undo, clear, timer, best times
- Hints that explain which rule decides the tile (PL / EN)

## Project layout

| Path | What it is |
| --- | --- |
| `src/engine.js` | Rules, solver, puzzle generator and hint explanations (no DOM). Board sizes and difficulty presets live in `CONFIG`. |
| `src/index.html` | The game page and UI, including all PL / EN texts. |
| `public/` | Manifest, icons and the service worker template. |
| `scripts/build.js` | Builds `dist/`: inlines the engine, bundles fonts for offline use and writes the service worker. |
| `scripts/test.js` | Generates puzzles and checks they have one solution and correct hints. |
| `android/` | Capacitor Android project that wraps `dist/`. |

## Develop

Requires Node 24.

```sh
npm install
npm test
npm run build        # writes dist/
npx serve dist       # or any static server
```

## Releases

Every push to `main`:

- **Website** workflow tests, builds and deploys `dist/` to GitHub Pages.
- **Android APK** workflow builds the APK and attaches `tornado.apk` to the `apk` release.

The APK is signed with the release key from the `TORNADO_KEYSTORE_BASE64` and `TORNADO_KEYSTORE_PASSWORD` secrets, so new builds install over old ones. Without those secrets the workflow builds a debug APK instead. Keep a backup of the keystore: Google Play needs the same key for every update.
