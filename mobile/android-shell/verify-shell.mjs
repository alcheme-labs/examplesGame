import { readFile } from "node:fs/promises";

const root = new URL("./", import.meta.url);
const manifest = await readFile(new URL("AndroidManifest.xml", root), "utf8");
const activity = await readFile(
  new URL("app/src/main/java/site/alcheme/lastignition/shell/MainActivity.java", root),
  "utf8",
);
const networkSecurity = await readFile(
  new URL("app/src/main/res/xml/network_security_config.xml", root),
  "utf8",
);

const checks = [
  [manifest.includes('android:usesCleartextTraffic="false"'), "manifest must disable cleartext traffic"],
  [manifest.includes('android.permission.INTERNET'), "manifest must declare internet access"],
  [manifest.includes('android.permission.RECORD_AUDIO'), "manifest must declare microphone access"],
  [networkSecurity.includes('cleartextTrafficPermitted="false"'), "network policy must reject cleartext"],
  [activity.includes('GAME_ORIGIN = "https://game-demo.alcheme.site"'), "shell must pin the canonical Game origin"],
  [activity.includes('"game-demo.alcheme.site".equalsIgnoreCase(uri.getHost())'), "WebView must retain only the Game host"],
  [activity.includes("Intent.ACTION_VIEW"), "external links must use Android browser/app handoff"],
  [activity.includes('PHANTOM_ANDROID_PACKAGE = "app.phantom"'), "shell must identify the installed Phantom package"],
  [activity.includes("intent.setPackage(PHANTOM_ANDROID_PACKAGE)"), "Phantom universal links must bypass ambiguous browser routing"],
  [activity.includes('path.startsWith("/ul/")'), "explicit Phantom routing must be limited to official universal links"],
  [activity.includes('if (!"https".equalsIgnoreCase(uri.getScheme()))'), "shell must reject non-HTTPS external links"],
  [activity.includes("handler.cancel()"), "SSL errors must fail closed"],
  [activity.includes("requestsOnlyAudio"), "WebView permission bridge must limit capture to audio"],
  [!activity.includes("setWebContentsDebuggingEnabled(true)"), "production shell must not enable WebView debugging"],
];

const failures = checks.filter(([ok]) => !ok).map(([, message]) => message);
if (failures.length > 0) {
  throw new Error(`android_shell_verification_failed: ${failures.join("; ")}`);
}

console.log(JSON.stringify({
  ok: true,
  check: "last_ignition_android_shell_v1",
  gameOrigin: "https://game-demo.alcheme.site",
  cleartext: false,
  externalWalletHandoff: true,
  microphoneScope: "game_origin_audio_only",
}, null, 2));
