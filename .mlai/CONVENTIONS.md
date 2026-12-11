# Conventions

## Guards (added after a mistake repeated)
- Fix overflow, clipped text, overlap and low contrast that the browser check reports before calling UI work done.
- Report a test, build or fix as passing only after running it in the same task; quote the command and its result, and write "Not verified:" otherwise.

## Verifying Shift Workbench
- Checks, in this order: `npx tsc -b`, `npm run build`, `npm run stress`, `npm run i18n:check`. There is no unit-test script; `scripts/stress.ts` (188 rosters, 29 rules) is the suite.
- Browser check: `mcp__mlai__browser` at 390 / 768 / 1440 px against the preview on port 3000.
- Native `<select>` controls (`#month-select`, `#year-select`): after `click`, arrow keys move the open popup, so the step must be click → ArrowDown/Home/End → **Enter**, or the value never commits. A check without Enter looks like a broken control and is not.
- The phone bottom nav tab is named **Adjust** (not "Parameters"); the language picker is `#locale-select`; `#seed-input` is the seed field id.
- With the phone Parameters sheet open the layout check reports ~7-8 "overlaps": those are the modal sheet and its backdrop covering the hero. Expected for a modal, not a defect.
- Before calling UI work done, render it in the browser at 390px and 1280px and check overflow, clipped text, overlap and contrast.

## Building the Android app (Capacitor)
- Order: `npm run build` → `npx cap sync android` → remove `android/app/src/main/assets/public/shift-workbench-debug.apk` → `ANDROID_HOME=/vercel/sandbox/android-sdk ANDROID_USER_HOME=/vercel/sandbox/android-user ./android/gradlew -p android assembleDebug`.
- `public/shift-workbench-debug.apk` exists so the preview can serve the download, and `cap sync` copies all of `dist` into the APK's assets, so the APK would otherwise ship a copy of itself. Strip it after syncing.
- `$HOME/.android` is read-only in this workspace; the debug keystore that signs the APK lives in `/vercel/sandbox/android-user/debug.keystore`, which is why `ANDROID_USER_HOME` must be set. Keep that keystore: a different one makes Android refuse the install over an existing app.
- `versionCode` / `versionName` live in `android/app/build.gradle`; bump them for each build handed to the user.
- After building, copy `android/app/build/outputs/apk/debug/app-debug.apk` to the repo root and to `public/`, then confirm the current bundle is inside with `unzip -l … | grep assets/public/assets/index-` and check the package, label and signer with `aapt2 dump badging` and `apksigner verify --print-certs`.
- There is no `/dev/kvm`, so no emulator: the shell is verified by APK structure and by the web layer in the browser tool, never on a device. Say so.
- The page is inset from the system bars natively in `MainActivity` (content-view padding); `html.native-shell` in `src/main.tsx` zeroes the CSS safe-area variables so the insets are not applied twice.
