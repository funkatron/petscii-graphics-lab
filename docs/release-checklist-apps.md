# App release checklist

Use these steps to release a new version of the desktop app. The iPad app joins this list when its build is added.

Before the first release, add the settings listed in [App builds → Settings to add before the first publishing run](app-builds.md#settings-to-add-before-the-first-publishing-run).

## Release a version

1. **Approve the version.** Edward approves the release and its version number. Push the version tag, for example `v0.52.18`.
2. **Start the build.** On GitHub, open **Actions → apps → Run workflow**. Pick the tag, set **target** to `desktop` and turn **publish** on.
3. **Approve the run.** It stops twice at the `stores` environment: before the Mac build and before the upload. Approve both.
4. **Check as a buyer would.** From the itch.io page, download each build and open it:
   - Linux: the AppImage and the `.deb`
   - Windows: the zip and the setup program
   - Mac: the zip and the disk image

   In each, draw something, download a PNG, quit, reopen, and check that the drawing is back.

The first time, also check on the itch.io page that the itch.io app installs the `linux`, `windows` and `mac` builds, and that the page offers the `.deb`, setup program and disk image as downloads.

## Known limits

- The Windows build is unsigned until Azure Artifact Signing is set up, so Windows warns people who open it. Even signed builds can show a SmartScreen warning until the certificate builds a reputation.
- A Mac build is signed and notarized only when the `CSC_LINK` and `ASC_KEY_P8` secrets are present. Otherwise the run warns, and macOS will not open the app normally.
