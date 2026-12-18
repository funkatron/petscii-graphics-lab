# App builds

PETSCII Graphics Lab is planned to ship as three builds of the same editor:

| Build | Where it runs | Channel |
| --- | --- | --- |
| Website | GitHub Pages, as today | `web` |
| Desktop app | Mac, Windows and Linux (Electron, planned) | `desktop` |
| iPad app | The App Store (Capacitor, planned) | `ipad` |

Only the staging step below exists today. The desktop and iPad shells come later.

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
