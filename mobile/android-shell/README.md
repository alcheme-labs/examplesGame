# Last Ignition Android shell

This is a minimal native WebView shell for the live Game at
`https://game-demo.alcheme.site/`. It contains no wallet, private key, or
Alcheme server configuration.

The WebView keeps only the canonical Game host in-app. Official
`https://phantom.app/ul/...` links are handed directly to the installed
`app.phantom` package so Android browser defaults cannot swallow the wallet
handoff. Other HTTPS origins use ordinary Android `ACTION_VIEW`; non-HTTPS
external links are rejected. Wallet approval therefore happens inside
Phantom's supported mobile browser, where its provider is available. Solo play
remains wallet-free.

Build and verify with the checked-in Android SDK-only path:

```bash
npm run test:mobile-shell
npm run build:android-shell
```

The debug APK is written to
`mobile/android-shell/build/last-ignition-shell-debug.apk`. The local debug
keystore lives under the ignored `.local/` directory and is not a Play Store
release key.

Install on an authorized USB-connected Android device:

```bash
adb install -r mobile/android-shell/build/last-ignition-shell-debug.apk
```

Rollback is uninstall-only:

```bash
adb uninstall site.alcheme.lastignition.shell
```
