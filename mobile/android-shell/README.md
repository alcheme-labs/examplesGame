# Last Ignition Android shell

This is a minimal native WebView shell for the live Game at
`https://game-demo.alcheme.site/`. It contains no wallet, private key, or
Alcheme server configuration.

The WebView keeps only the canonical Game host in-app. Multiplayer wallet
authorization and challenge signing reuse Alcheme's encrypted Phantom deeplink
contract. The Web layer builds `phantom://v1/connect` and
`phantom://v1/signMessage` requests; the shell opens the installed `app.phantom`
package; Phantom returns to `lastignition://wallet/callback`; and the existing
WebView receives and decrypts the callback. It does not use Phantom's
`/ul/browse` route, so the Game does not move into Phantom's in-app browser.
Other HTTPS origins use ordinary Android `ACTION_VIEW`; non-HTTPS external
links are rejected. Solo play remains wallet-free.

The native bridge is enabled only while the top-level WebView is on
`https://game-demo.alcheme.site`, and accepts only Phantom `connect` and
`signMessage` provider URLs. The encrypted Phantom session is stored in WebView
local storage for silent restoration; no wallet private key, seed phrase, or
Alcheme server configuration is stored in the APK.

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
