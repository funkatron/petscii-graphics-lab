# App builds

PETSCII Graphics Lab is planned to ship as three builds of the same editor:

| Build | Where it runs | Channel |
| --- | --- | --- |
| Website | GitHub Pages, as today | `web` |
| Desktop app | Mac, Windows and Linux (Electron) | `desktop` |
| iPad app | The App Store (Capacitor) | `ipad` |

The staging step, the desktop app with its installers, the iPad app, and the release workflow that builds and uploads both exist today.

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

`index.html`, `LICENSE`, the folders `editor/`, `platform/`, `styles/`, `assets/` and `vendor/`, and every lower-case `.js` module in the repository root. The list is `APP_ENTRIES` in `scripts/stage-app.mjs`.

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

### Open an unsigned Mac build

macOS refuses to open a Mac build that is not signed with an Apple developer certificate. Since macOS 15, right-clicking the app and choosing **Open** no longer helps. Use the script that comes with the build, `open-petscii-graphics-lab.sh` (source: `apps/desktop/mac/`).

1. Open the `.dmg` and drag **PETSCII Graphics Lab** into **Applications**.
2. Put `open-petscii-graphics-lab.sh` in **Downloads**.
3. Open **Terminal**, paste this line and press Return:

   ```sh
   bash ~/Downloads/open-petscii-graphics-lab.sh
   ```

4. The app opens. From then on, open it like any other app. Run the script again after installing a new test build.

Do not double-click the script: macOS blocks that too. If Terminal is not allowed to change the app, the script says which setting to turn on.

The script changes only this app. It clears the download mark and signs the app for that Mac (an *ad-hoc* signature), because packaging leaves Electron's own signature broken and Apple silicon Macs refuse such apps. The `apps` workflow runs it on every unsigned Mac build. A signed and notarized release does not need it.

## The iPad app

The iPad app is `apps/ipad/`: a Capacitor 8 shell around the staged editor. Its Xcode project, `apps/ipad/ios/`, is committed. Building it needs a Mac, so GitHub's Mac runners build it in the `apps` workflow, and no Mac of your own is needed.

### What is in the folder

| Path | What it is |
| --- | --- |
| `package.json` | Capacitor versions and the `sync` script |
| `capacitor.config.json` | App identifier, name, and web view settings |
| `ios/App/App/Info.plist` | Home Screen name (**PETSCII Lab**), orientations, camera and photo descriptions |
| `ios/App/App/PrivacyInfo.xcprivacy` | Privacy manifest: no tracking, nothing collected |
| `ios/App/App/Assets.xcassets` | Placeholder icon and a plain splash screen |
| `ExportOptions.plist` | How the archive is exported to App Store Connect |

The app runs on iPad only, from iPadOS 16.4.

### Update the editor inside it

1. `npm ci --prefix apps/ipad`
2. `npm run sync --prefix apps/ipad`

`sync` stages the editor into `apps/ipad/www/` (not committed) and copies it into the Xcode project. `npx cap add ios` works on Linux too, if the `ios/` folder ever has to be made again.

### How saving works in the app

Every download goes through `platform/save-file.js`. In the iPad app it writes the file to the app's cache folder in 3 MB pieces, then opens the share sheet, where people choose **Save to Files** or **Save Image**. The website and the desktop app still save with an ordinary download.

### Try a build on your own iPad

Before TestFlight is set up, you can install the unsigned build yourself. The iPad only runs signed apps, so a sideloading tool signs it with your free Apple Account.

1. Run the `apps` workflow with **target** `ipad` and **publish** off, or open a pull request's run.
2. Download `ipad-unsigned` from the run's **Artifacts** list and unzip it. Inside is `PETSCII-Lab-<version>-unsigned.ipa`.
3. On a Mac or Windows computer, install [Sideloadly](https://sideloadly.io) or [AltStore](https://altstore.io).
4. Connect the iPad by cable, then drop the `.ipa` into the tool and sign in with your Apple Account.
5. On the iPad, turn on **Settings → Privacy & Security → Developer Mode**, and restart when asked.
6. Trust your account under **Settings → General → VPN & Device Management**.

| Limit | Why |
| --- | --- |
| The app stops opening after 7 days | Free Apple Account signatures expire. Install it again, or let AltStore refresh it. |
| At most 3 such apps at once | Apple's limit for free accounts |
| Not for sharing | Each person signs their own copy. Use TestFlight for testers. |

### The backup copy of the drawing

iPadOS can clear the app's local storage when the iPad runs short of space. So in the iPad app, each autosave is also written to a file, `draft/petscii-graphics-project-v3.json` in the app's Library folder (`platform/draft-backup.js`).

1. At startup, the editor reads local storage first.
2. If local storage has no drawing, it reads the backup file instead.
3. If the file cannot be written, the status line says so; the drawing in local storage is unchanged.

Autosaves that arrive while one is being written are folded into one write of the newest drawing. The website and the desktop app do not write this file.

## Build and publish with GitHub Actions

The `apps` workflow (`.github/workflows/apps.yml`) builds the desktop app on GitHub's Linux, Windows and Mac machines and the iPad app on a Mac machine, so no Mac or Windows computer is needed. It only runs when started by hand. Its **target** choice picks `desktop`, `ipad` or `all`.

### Start a run

1. On GitHub, open **Actions → apps → Run workflow**.
2. Pick the branch or tag to build.
3. Leave **publish** off for a test build. Turn it on to sign the Mac build, push the desktop builds to itch.io, and upload the iPad build to TestFlight.
4. Download the finished builds from the run's **Artifacts** list: `desktop-linux`, `desktop-windows` and `desktop-mac`. A run with **publish** off also lists `ipad-unsigned`, kept for 14 days.

A publishing run stops for approval at the `stores` environment before each job that uses its secrets: the Mac build, the iPad build and the itch.io upload. Jobs that are waiting at the same time can be approved together.

A pull request that changes the workflow file or `apps/ipad/` also runs every build, unsigned and without uploading.

### What each run checks

| Job | Builds | Checks |
| --- | --- | --- |
| desktop (Linux) | `.deb`, `.AppImage` | Smoke tests from source and on the packaged app |
| desktop (Windows) | `.zip`, setup `.exe` | Smoke tests on the packaged app |
| desktop (Mac) | universal `.zip`, `.dmg` | Smoke tests on the packaged app; when signed, `spctl` reports it notarized |
| iPad | an Xcode archive. With **publish** off, an unsigned `.ipa`; with it on, signed and uploaded to App Store Connect | The built app is iPad-only, carries this version and iPadOS 16.4, and holds the privacy manifest and the iPad-stamped editor. The `.ipa` holds the app and the editor |
| push to itch.io | — | `butler status` lists the new builds |

### itch.io channels

| Channel | File | For |
| --- | --- | --- |
| `linux` | AppImage | The itch.io app |
| `windows` | Windows zip | The itch.io app |
| `mac` | Mac zip | The itch.io app |
| `linux-deb` | `.deb` | Web-page buyers |
| `windows-installer` | setup `.exe` | Web-page buyers |
| `mac-dmg` | `.dmg` | Web-page buyers |

### Settings to add before the first publishing run

Add these in the repository's **Settings**.

1. **Environments → New environment** named `stores`. Under **Deployment protection rules**, add yourself as a required reviewer.
2. In the `stores` environment, add these secrets:

   | Secret | What it is |
   | --- | --- |
   | `BUTLER_API_KEY` | The itch.io API key, from your itch.io account settings |
   | `CSC_LINK` | The Developer ID Application certificate, as a base64 `.p12` |
   | `CSC_KEY_PASSWORD` | That certificate's password |
   | `ASC_KEY_ID`, `ASC_ISSUER_ID` | The App Store Connect API key's ID and issuer ID |
   | `ASC_KEY_P8` | The API key's `.p8` file, base64. The key needs the Admin role |
   | `APPLE_TEAM_ID` | Your 10-character Apple team ID |

3. **Secrets and variables → Actions → Variables → New repository variable** named `ITCH_PROJECT`, set to your itch.io account and project, for example `someone/petscii-graphics-lab`.

Without the certificate or API key, a publishing run still finishes but warns that the Mac build is unsigned. The Windows build is unsigned until Azure Artifact Signing is set up. The release steps are in the [app release checklist](release-checklist-apps.md).

## Test the desktop app

Run `npm run test:desktop` from the repository folder. On Linux without a screen, use `xvfb-run -a npm run test:desktop`. The seven tests in `apps/desktop/tests/desktop-smoke.spec.cjs` launch the real app. They check that it loads with no errors, that undo works from the keyboard, that PNG and project downloads are saved, that the drawing survives a restart, that only the staged files are served, and that web links open outside.

To run them on a packaged build instead of the source, set `PGL_DESKTOP_EXECUTABLE` to its program file, for example `apps/desktop/dist/linux-unpacked/petscii-graphics-lab`.

CI runs these tests in its `desktop app (Electron)` job whenever `apps/desktop/`, the staging script or the shared test helpers change: once from the source, then once more on the Linux package it builds.
