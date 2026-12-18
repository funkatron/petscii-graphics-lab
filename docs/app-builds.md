# App builds

PETSCII Graphics Lab is planned to ship as three builds of the same editor:

| Build | Where it runs | Channel |
| --- | --- | --- |
| Website | GitHub Pages, as today | `web` |
| Desktop app | Mac, Windows and Linux (Electron) | `desktop` |
| iPad app | The App Store (Capacitor, planned) | `ipad` |

The staging step, the desktop shell and its installers exist today. The release workflow and the iPad app come later.

## What a staged build is

An app *shell* is a small native program that shows the editor in a built-in browser window. A shell bundles one folder of files. A *staged build* is that folder: a copy of exactly the files the editor loads, and nothing that only serves development (tests, docs, scripts, the MCP server).

The website does not use a staged build. GitHub Pages still publishes the repository itself.

## Make a staged build

1. Open a terminal in the repository folder.
2. Run:

   ```sh
   node scripts/stage-app.mjs --out apps/desktop/app-web --channel desktop
   ```

3. The folder `apps/desktop/app-web/` now holds the editor. Git ignores it.

| Option | Meaning |
| --- | --- |
| `--out` | The folder to fill, relative to the repository folder. It must be inside the repository. An existing folder is replaced only if this script made it. |
| `--channel` | `web`, `desktop` or `ipad`. The build line in Commands → About names `Desktop` or `iPad` builds, so a bug report says where it came from. |

## What gets copied

`index.html`, `LICENSE`, the folders `editor/`, `styles/`, `assets/` and `vendor/`, and every lower-case `.js` module in the repository root. The list is `APP_ENTRIES` in `scripts/stage-app.mjs`.

The staged copy gets its own `build-info.js`, with the commit, the time and the channel. The committed `build-info.js` is never changed.

## How it is checked

| Test | What it proves |
| --- | --- |
| `tests/stage-app.unit.mjs` | The right files are copied; folders the script did not make are never replaced. |
| `tests/build-stamp.unit.mjs` | The build line names the channel. |
| `tests/staged-app.spec.cjs` | The staged folder, served alone, draws and downloads a PNG, a GIF and a C64 program with no missing file. |

If you add a file the editor loads from a new place, add it to `APP_ENTRIES`; `tests/staged-app.spec.cjs` fails until you do.

## Run the desktop app

The desktop shell lives in `apps/desktop/`. It shows the staged editor in one window, at its own address `pgl://app/`, and changes nothing in the editor.

1. Install the root packages once: `npm ci`.
2. Install the desktop packages once: `npm ci --prefix apps/desktop`. This downloads Electron.
3. Start it: `npm start --prefix apps/desktop`. This stages the editor first, so it always shows your current files.

| What | Where it is kept |
| --- | --- |
| Drawing autosave and editor settings | The editor's own storage for `pgl://app`. Never change that address after release, or saved work seems lost. |
| Window size and position, last save folder | `desktop-state.json` in the app's data folder. A damaged file is ignored. |

Downloads open a Save dialog. Web links open in your browser. Ctrl+Z (Command+Z on a Mac) reaches the editor, because the app menu has no Undo item.

**If Electron will not start on Ubuntu 24.04 or later** and mentions the SUID sandbox helper, the copy of Electron that npm installed needs its sandbox helper owned by root. Run this once:

```sh
sudo chown root:root apps/desktop/node_modules/electron/dist/chrome-sandbox
sudo chmod 4755 apps/desktop/node_modules/electron/dist/chrome-sandbox
```

Installed `.deb` builds set this up themselves.

## Build the desktop installers

Run from the repository folder. Each command stages the editor first, then writes into `apps/desktop/dist/`.

| System | Command | Files |
| --- | --- | --- |
| Linux | `npm run dist --prefix apps/desktop -- --linux` | a `.deb` and an `.AppImage` |
| Windows | `npm run dist --prefix apps/desktop -- --win` | a `.zip` and a setup `.exe` |
| Mac | `npm run dist --prefix apps/desktop -- --mac` | a universal `.zip` and `.dmg` |

Build each system's files on that system. Linux builds run here and in CI; Mac and Windows builds, and their signing, come with the release workflow. The settings are in `apps/desktop/electron-builder.yml`. Its `appId` (`com.funkatron.petsciigraphicslab`) must never change after release.

The icon `apps/desktop/build/icon.png` is a placeholder until the real icon exists.

### Check a Linux build by hand

1. Build: `git pull && npm ci && npm ci --prefix apps/desktop && npm run dist --prefix apps/desktop -- --linux`
2. Install: `sudo apt install ./apps/desktop/dist/PETSCII-Graphics-Lab-*-linux-amd64.deb`
3. Open **PETSCII Graphics Lab** from the applications menu, or run `petscii-graphics-lab`.
4. Draw something. Download a GIF, then a C64 `.d64` (Download → C64, format D64).
5. Quit, open the app again, and check that the drawing is back.
6. Remove it afterwards, if you like: `sudo apt remove petscii-graphics-lab-desktop`

## Test the desktop app

Run `npm run test:desktop` from the repository folder. On Linux without a screen, use `xvfb-run -a npm run test:desktop`. The seven tests in `apps/desktop/tests/desktop-smoke.spec.cjs` launch the real app. They check that it loads with no errors, that undo works from the keyboard, that PNG and project downloads are saved, that the drawing survives a restart, that only the staged files are served, and that web links open outside.

To run them on a packaged build instead of the source, set `PGL_DESKTOP_EXECUTABLE` to its program file, for example `apps/desktop/dist/linux-unpacked/petscii-graphics-lab`.

CI runs these tests in its `desktop app (Electron)` job whenever `apps/desktop/`, the staging script or the shared test helpers change: once from the source, then once more on the Linux package it builds.
