import { readFile } from "node:fs/promises";

const root = new URL("./", import.meta.url);
const manifest = await readFile(new URL("AndroidManifest.xml", root), "utf8");
const activity = await readFile(
  new URL("app/src/main/java/site/alcheme/lastignition/shell/MainActivity.java", root),
  "utf8",
);
const buildScript = await readFile(new URL("build.sh", root), "utf8");
const networkSecurity = await readFile(
  new URL("app/src/main/res/xml/network_security_config.xml", root),
  "utf8",
);

const checks = [
  [manifest.includes('android:usesCleartextTraffic="false"'), "manifest must disable cleartext traffic"],
  [manifest.includes('android.permission.INTERNET'), "manifest must declare internet access"],
  [manifest.includes('android.permission.RECORD_AUDIO'), "manifest must declare microphone access"],
  [manifest.includes('android:name="app.phantom"'), "manifest must declare Phantom package visibility"],
  [manifest.includes('android:scheme="lastignition"'), "manifest must declare the Last Ignition wallet callback scheme"],
  [manifest.includes('android:host="wallet"'), "wallet callback must pin its host"],
  [manifest.includes('android:pathPrefix="/callback"'), "wallet callback must pin its path"],
  [manifest.includes('android:launchMode="singleTask"'), "wallet callbacks must return to the existing Game activity"],
  [networkSecurity.includes('cleartextTrafficPermitted="false"'), "network policy must reject cleartext"],
  [activity.includes('GAME_ORIGIN = "https://game-demo.alcheme.site"'), "shell must pin the canonical Game origin"],
  [activity.includes('"game-demo.alcheme.site".equalsIgnoreCase(uri.getHost())'), "WebView must retain only the Game host"],
  [activity.includes("Intent.ACTION_VIEW"), "external links must use Android browser/app handoff"],
  [activity.includes('addJavascriptInterface(new NativeWalletBridge(), "LastIgnitionNativeBridge")'), "Game must receive the Alcheme-style native wallet bridge"],
  [activity.includes("trustedGamePage = isTrustedGameUri"), "native bridge access must follow the trusted top-level Game page"],
  [activity.includes('if (!"https".equalsIgnoreCase(uri.getScheme()))'), "shell must reject non-HTTPS external links"],
  [activity.includes("handler.cancel()"), "SSL errors must fail closed"],
  [activity.includes("requestsOnlyAudio"), "WebView permission bridge must limit capture to audio"],
  [activity.includes("onNewIntent"), "wallet callback must be handled without recreating the Game"],
  [activity.includes("NATIVE_WALLET_CALLBACK_EVENT"), "wallet callback must be forwarded to the WebView event contract"],
  [activity.includes('"/connect".equals(path)') && activity.includes('"/signMessage".equals(path)'), "native bridge must allow only required Phantom provider methods"],
  [activity.includes('GAME_ORIGIN.equals(uri.getQueryParameter("app_url"))'), "Phantom connect identity must stay pinned to the Game origin"],
  [activity.includes("isWalletCallback(redirectLink"), "Phantom provider callbacks must return to this app"],
  [activity.includes('PHANTOM_ANDROID_PACKAGE = "app.phantom"'), "provider deeplinks must target Phantom"],
  [!activity.includes("phantom.app/ul/browse"), "shell must not use Phantom browse handoff"],
  [!buildScript.includes("mobile-wallet-adapter"), "shell must not carry the discarded parallel MWA implementation"],
  [!activity.includes("setWebContentsDebuggingEnabled(true)"), "production shell must not enable WebView debugging"],
];

const failures = checks.filter(([ok]) => !ok).map(([, message]) => message);
if (failures.length > 0) {
  throw new Error(`android_shell_verification_failed: ${failures.join("; ")}`);
}

console.log(JSON.stringify({
  ok: true,
  check: "last_ignition_android_shell_v2",
  gameOrigin: "https://game-demo.alcheme.site",
  cleartext: false,
  walletIntegration: "alcheme_style_encrypted_phantom_deeplink_callback",
  externalWalletHandoff: false,
  microphoneScope: "game_origin_audio_only",
}, null, 2));
