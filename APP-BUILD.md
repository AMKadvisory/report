# AMK Advisory — Android App (GitHub থেকে auto build + auto update)

এখন APK আর শুধু website-এর ভেতরে চলা একটা WebView না। এটা একটা আসল app (Capacitor). GitHub নিজেই app-টা build করে। আপনি শুধু code push করবেন।

## App-এ যা আছে
| Feature | কাজ |
|---|---|
| 🔄 Auto update | Form / PDF / JS বদলালে app নিজেই নতুন file নামিয়ে নেয় (APK লাগে না)। Native কিছু বদলালে নতুন APK আসে, ফোন শুধু "Install" চাপতে বলে |
| 📷 GPS ক্যামেরা | Photo field-এ চাপলে: **Camera (GPS + time stamp)** অথবা **Gallery**। ছবির নিচে lat/long, তারিখ-সময়, "AMK Advisory" বসে যায় |
| 📴 Offline draft | Net না থাকলে Save/Submit ফোনে জমা থাকে। Net এলে নিজে নিজে upload হয় (উপরে হলুদ banner-এ দেখায় কয়টা বাকি) |
| 📄 PDF / DOCX | Download চাপলে file যায় **Download/AMK Reports** folder-এ। সাথে **Open / Share** (WhatsApp, Gmail, Drive) |
| 🔒 Fingerprint lock | ⚙ → App lock চালু করলে app খুলতে fingerprint / PIN লাগে (৬০ সেকেন্ডের বেশি বাইরে থাকলে আবার) |
| 🔔 Notification | Report-এর status বদলালে (Approved / Returned…) notification। Admin নতুন submitted report-এর notification পান |
| ⚡ Shortcut | App icon চেপে ধরলে: Dashboard, New Report, CBPLC Vehicle, CBPLC Report |
| 🎨 Icon + Splash | নতুন AMK icon আর খোলার screen |

Dashboard / Admin page-এ নিচে ডানে **⚙** button: version, "Check for update", App lock, "Sync now", notification permission.

---

## একবারের setup (১৫ মিনিট)

### ১. File গুলো repo-তে দিন
এই zip-এর সব কিছু repo-র **root**-এ রাখুন (যেখানে `index.html` আছে):
```
.github/workflows/android-app.yml
native/            scripts/          assets/
package.json       capacitor.config.json
.gitignore         APP-BUILD.md
```
পুরানো `AMK-Advisory.apk` আর `app-version.json` যেমন আছে থাকুক।

### ২. ৪টা Secret দিন (signing key)
GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**।
আলাদা দেওয়া `GITHUB-SECRETS.txt` file থেকে ৪টা দিন:

| Name | Value |
|---|---|
| `AMK_KEYSTORE_BASE64` | `amk-release.jks.base64.txt`-এর পুরো লেখা |
| `AMK_KEYSTORE_PASSWORD` | file-এ লেখা password |
| `AMK_KEY_ALIAS` | `amk` |
| `AMK_KEY_PASSWORD` | file-এ লেখা password |

⚠️ `amk-release.jks` আর `GITHUB-SECRETS.txt` **repo-তে upload করবেন না**। Google Drive / pen drive-এ রাখুন। Key হারালে পরের APK আর পুরানো app-এর ওপর install হবে না।

### ৩. Actions চালু রাখুন
Settings → Actions → General → **Workflow permissions: Read and write** দিন।
GitHub Pages আগের মতোই থাকবে (`https://amkadvisory.github.io/report/`)।

### ৪. Push করুন
Push করার পর **Actions** tab-এ "Android app" চলবে (প্রথমবার ~৮–১০ মিনিট)। শেষ হলে:
- **Releases**-এ `v2.N` → `AMK-Advisory.apk`
- `app-version.json` নিজে update হয়

### ৫. ফোনে একবার নতুন app দিন
নতুন app-এর signing key আলাদা, তাই **পুরানো app একবার uninstall করে** Releases থেকে নতুন APK install করুন। এরপর আর কখনো uninstall লাগবে না।
(পুরানো app-এর keystore যদি আপনার কাছে থাকে, সেটা দিয়ে secret দিলে uninstall লাগবে না।)

---

## এরপর রোজকার কাজ
| আপনি যা বদলান | কী হয় | ফোনে |
|---|---|---|
| HTML / form / JS / CSS / PDF template | শুধু web update (২–৩ মিনিট) | App খুললে "Update downloaded → Restart now" |
| `native/`, `assets/`, `package.json`, `capacitor.config.json` | নতুন APK build | "New app version → Update now → Install" |
| হাতে নতুন APK চাইলে | Actions → Android app → **Run workflow** (ঘর টিক দিয়ে, notes লিখে) | একই |

Website (GitHub Pages) আগের মতোই browser-এ চলে, app-এর কোনো feature সেখানে কোনো সমস্যা করে না।

---

## জানা দরকার
- **Install button**: Android নিজে APK install করে না, user-কে একবার "Install" চাপতে হয়। প্রথমবার "Install unknown apps → Allow" চাইবে, একবারই।
- **Notification**: app খোলা বা background-এ থাকলে আসে। App পুরো বন্ধ থাকলেও push চাইলে Firebase (FCM) + Supabase function লাগবে — পরে চাইলে যোগ করা যাবে।
- **Live status**: Supabase → Database → **Replication** / Realtime-এ `submissions` table চালু করলে status সাথে সাথে আসে; না করলেও app খোলার সময় check করে।
- **Offline**: Supabase script, jsPDF, JSZip ইত্যাদি app-এর ভেতরে রাখা হয়, তাই net ছাড়াও form খোলে। Login-এর জন্য প্রথমবার net লাগে।
- **Build fail হলে**: Actions → লাল run → log দেখুন। "Secret AMK_KEYSTORE_BASE64 is missing" মানে ধাপ ২ বাকি।

## নিজের কম্পিউটারে build (optional)
```bash
npm install
node scripts/build-web.mjs
npx cap add android
npx capacitor-assets generate --android
node scripts/patch-android.mjs
npx cap sync android
npx cap open android      # Android Studio
```
