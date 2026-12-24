// ═══════════════════════════════════════════════════════════
//  scripts/patch-android.mjs — run after `npx cap add android`
//   • adds our native plugin (APK update, save/open/share files)
//   • permissions, deep links (amkadvisory://), home-screen shortcuts
//   • version code/name + release signing from environment variables
//  Safe to run more than once.
// ═══════════════════════════════════════════════════════════
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const APP = path.join(ROOT, 'android', 'app');
const MAIN = path.join(APP, 'src', 'main');
const PKG_DIR = path.join(MAIN, 'java', 'com', 'amkadvisory', 'portal');
const NATIVE = path.join(ROOT, 'native', 'android');

function must(p) { if (!fs.existsSync(p)) throw new Error('Missing ' + p + ' — run `npx cap add android` first'); return p; }

// 1. Java sources
fs.mkdirSync(PKG_DIR, { recursive: true });
for (const f of ['MainActivity.java', 'AmkNativePlugin.java']) {
    fs.copyFileSync(path.join(NATIVE, 'java', f), path.join(PKG_DIR, f));
}
// Remove a Kotlin MainActivity if a template ever creates one.
const kt = path.join(PKG_DIR, 'MainActivity.kt');
if (fs.existsSync(kt)) fs.rmSync(kt);

// 2. Resources
for (const [sub, file] of [['xml', 'file_paths.xml'], ['xml', 'shortcuts.xml'], ['values', 'amk_strings.xml']]) {
    const dst = path.join(MAIN, 'res', sub);
    fs.mkdirSync(dst, { recursive: true });
    fs.copyFileSync(path.join(NATIVE, 'res', sub, file), path.join(dst, file));
}

// 3. AndroidManifest.xml
const manPath = must(path.join(MAIN, 'AndroidManifest.xml'));
let man = fs.readFileSync(manPath, 'utf8');
const perms = [
    'android.permission.INTERNET',
    'android.permission.CAMERA',
    'android.permission.ACCESS_COARSE_LOCATION',
    'android.permission.ACCESS_FINE_LOCATION',
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.REQUEST_INSTALL_PACKAGES',
    'android.permission.USE_BIOMETRIC',
    'android.permission.ACCESS_NETWORK_STATE',
];
const missing = perms.filter(p => !man.includes(`"${p}"`));
if (missing.length) {
    const lines = missing.map(p => `    <uses-permission android:name="${p}" />`).join('\n');
    man = man.replace(/(\s*<application\b)/, `\n${lines}\n$1`);
}
if (!man.includes('android.hardware.camera')) {
    man = man.replace(/(\s*<application\b)/,
        `\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n    <uses-feature android:name="android.hardware.location.gps" android:required="false" />$1`);
}
if (!man.includes('android:scheme="amkadvisory"')) {
    const extra = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="amkadvisory" />
            </intent-filter>
            <meta-data android:name="android.app.shortcuts" android:resource="@xml/shortcuts" />
`;
    // insert before the closing tag of the MainActivity <activity>
    const actStart = man.search(/<activity\b[^>]*android:name="[^"]*MainActivity"/);
    if (actStart < 0) throw new Error('MainActivity not found in AndroidManifest.xml');
    const actEnd = man.indexOf('</activity>', actStart);
    man = man.slice(0, actEnd) + extra.trimStart() + '        ' + man.slice(actEnd);
}
fs.writeFileSync(manPath, man);

// 4. app/build.gradle — version + signing
const gPath = must(path.join(APP, 'build.gradle'));
let g = fs.readFileSync(gPath, 'utf8');
const vCode = parseInt(process.env.VERSION_CODE || '0', 10);
const vName = process.env.VERSION_NAME || '';
if (vCode > 0) g = g.replace(/versionCode\s+\d+/, `versionCode ${vCode}`);
if (vName) g = g.replace(/versionName\s+"[^"]*"/, `versionName "${vName}"`);
if (!g.includes('AMK_KEYSTORE')) {
    const signing = `
    signingConfigs {
        release {
            if (System.getenv("AMK_KEYSTORE")) {
                storeFile file(System.getenv("AMK_KEYSTORE"))
                storePassword System.getenv("AMK_KEYSTORE_PASSWORD")
                keyAlias System.getenv("AMK_KEY_ALIAS")
                keyPassword System.getenv("AMK_KEY_PASSWORD")
            }
        }
    }
`;
    g = g.replace(/(\n\s*buildTypes\s*\{)/, `${signing}$1`);
    g = g.replace(/(buildTypes\s*\{\s*release\s*\{)/, `$1\n            signingConfig signingConfigs.release`);
    if (!g.includes('signingConfig signingConfigs.release')) throw new Error('Could not add signing to build.gradle');
}
fs.writeFileSync(gPath, g);

console.log('Android project patched', vCode ? `(versionCode ${vCode}, versionName ${vName})` : '');
