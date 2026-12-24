package com.amkadvisory.portal;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Small native helper for the AMK Advisory app.
 *  - downloadApk(url)        : download a new APK into the app cache (with progress events)
 *  - installApk(path)        : open Android's installer for that APK
 *  - canInstall()            : can this app install APKs yet? ("Install unknown apps" setting)
 *  - saveToDownloads(...)    : save a file (base64) into Download/AMK Reports
 *  - writeCache(...)         : save a file (base64) into the app cache, returns its path
 *  - openFile(path, mime)    : open a file with another app (PDF viewer, Word...)
 *  - shareFile(path, mime)   : Android share sheet (WhatsApp, Gmail, Drive...)
 */
@CapacitorPlugin(name = "AmkNative")
public class AmkNativePlugin extends Plugin {

    private String authority() {
        // Capacitor's Android template already declares this FileProvider.
        return getContext().getPackageName() + ".fileprovider";
    }

    @PluginMethod
    public void canInstall(PluginCall call) {
        boolean ok = Build.VERSION.SDK_INT < 26
                || getContext().getPackageManager().canRequestPackageInstalls();
        JSObject r = new JSObject();
        r.put("value", ok);
        call.resolve(r);
    }

    @PluginMethod
    public void downloadApk(PluginCall call) {
        final String url = call.getString("url");
        if (url == null || url.isEmpty()) { call.reject("url missing"); return; }
        new Thread(() -> {
            HttpURLConnection c = null;
            try {
                File dir = new File(getContext().getCacheDir(), "updates");
                if (!dir.exists() && !dir.mkdirs()) throw new Exception("cannot create cache dir");
                File out = new File(dir, "AMK-Advisory-update.apk");
                String current = url;
                // follow redirects by hand (GitHub release -> objects.githubusercontent.com)
                for (int hop = 0; hop < 6; hop++) {
                    c = (HttpURLConnection) new URL(current).openConnection();
                    c.setInstanceFollowRedirects(false);
                    c.setConnectTimeout(20000);
                    c.setReadTimeout(60000);
                    c.setRequestProperty("User-Agent", "AMK-Advisory-App");
                    int code = c.getResponseCode();
                    if (code >= 300 && code < 400) {
                        String loc = c.getHeaderField("Location");
                        c.disconnect();
                        if (loc == null) throw new Exception("redirect without location");
                        current = new URL(new URL(current), loc).toString();
                        continue;
                    }
                    if (code != 200) throw new Exception("HTTP " + code);
                    break;
                }
                long total = c.getContentLengthLong();
                long done = 0;
                int lastPct = -1;
                try (InputStream in = c.getInputStream(); OutputStream os = new FileOutputStream(out)) {
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        os.write(buf, 0, n);
                        done += n;
                        if (total > 0) {
                            int pct = (int) (done * 100 / total);
                            if (pct != lastPct) {
                                lastPct = pct;
                                JSObject p = new JSObject();
                                p.put("percent", pct);
                                notifyListeners("downloadProgress", p);
                            }
                        }
                    }
                }
                JSObject r = new JSObject();
                r.put("path", out.getAbsolutePath());
                r.put("bytes", done);
                call.resolve(r);
            } catch (Exception e) {
                call.reject("Download failed: " + e.getMessage());
            } finally {
                if (c != null) c.disconnect();
            }
        }).start();
    }

    @PluginMethod
    public void installApk(PluginCall call) {
        String path = call.getString("path");
        if (path == null) { call.reject("path missing"); return; }
        if (Build.VERSION.SDK_INT >= 26 && !getContext().getPackageManager().canRequestPackageInstalls()) {
            // Send the user to "Install unknown apps" for this app, once.
            Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName()));
            s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(s);
            JSObject r = new JSObject();
            r.put("needsPermission", true);
            call.resolve(r);
            return;
        }
        try {
            Uri uri = FileProvider.getUriForFile(getContext(), authority(), new File(path));
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            JSObject r = new JSObject();
            r.put("needsPermission", false);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("Install failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void writeCache(PluginCall call) {
        String name = safeName(call.getString("name", "file"));
        String data = call.getString("data");
        if (data == null) { call.reject("data missing"); return; }
        try {
            File dir = new File(getContext().getCacheDir(), "shared");
            if (!dir.exists() && !dir.mkdirs()) throw new Exception("cannot create cache dir");
            File out = new File(dir, name);
            try (OutputStream os = new FileOutputStream(out)) {
                os.write(Base64.decode(data, Base64.DEFAULT));
            }
            JSObject r = new JSObject();
            r.put("path", out.getAbsolutePath());
            call.resolve(r);
        } catch (Exception e) {
            call.reject("Write failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void saveToDownloads(PluginCall call) {
        String name = safeName(call.getString("name", "file"));
        String mime = call.getString("mime", "application/octet-stream");
        String data = call.getString("data");
        if (data == null) { call.reject("data missing"); return; }
        byte[] bytes = Base64.decode(data, Base64.DEFAULT);
        try {
            String shown;
            if (Build.VERSION.SDK_INT >= 29) {
                ContentResolver cr = getContext().getContentResolver();
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/AMK Reports");
                Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) throw new Exception("MediaStore insert failed");
                try (OutputStream os = cr.openOutputStream(uri)) {
                    if (os == null) throw new Exception("cannot open output");
                    os.write(bytes);
                }
                shown = "Download/AMK Reports/" + name;
            } else {
                File dir = new File(getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "AMK Reports");
                if (!dir.exists() && !dir.mkdirs()) throw new Exception("cannot create folder");
                File out = new File(dir, name);
                try (OutputStream os = new FileOutputStream(out)) { os.write(bytes); }
                shown = out.getAbsolutePath();
            }
            JSObject r = new JSObject();
            r.put("location", shown);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("Save failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openFile(PluginCall call) {
        startFileIntent(call, Intent.ACTION_VIEW, "Open with");
    }

    @PluginMethod
    public void shareFile(PluginCall call) {
        startFileIntent(call, Intent.ACTION_SEND, "Share report");
    }

    private void startFileIntent(PluginCall call, String action, String title) {
        String path = call.getString("path");
        String mime = call.getString("mime", "application/pdf");
        if (path == null) { call.reject("path missing"); return; }
        try {
            Uri uri = FileProvider.getUriForFile(getContext(), authority(), new File(path));
            Intent i = new Intent(action);
            if (Intent.ACTION_SEND.equals(action)) {
                i.setType(mime);
                i.putExtra(Intent.EXTRA_STREAM, uri);
            } else {
                i.setDataAndType(uri, mime);
            }
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(i, title);
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getContext().startActivity(chooser);
            call.resolve();
        } catch (Exception e) {
            call.reject("No app could open this file: " + e.getMessage());
        }
    }

    private static String safeName(String n) {
        String s = n == null ? "file" : n.replaceAll("[\\\\/:*?\"<>|]", "_").trim();
        return s.isEmpty() ? "file" : s;
    }
}
