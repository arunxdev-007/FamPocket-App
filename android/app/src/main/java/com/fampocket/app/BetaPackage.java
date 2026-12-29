package com.fampocket.app;

import static com.fampocket.app.BetaPolicy.check;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;

/** No silent installs, storage permission, caller-supplied paths or arbitrary URL downloads. */
@CapacitorPlugin(name = "BetaPackage")
public class BetaPackage extends Plugin {
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private File staged;
    private String verified;
    private int length;

    @Override protected void handleOnDestroy() {
        worker.execute(this::clear);
        worker.shutdown();
        super.handleOnDestroy();
    }

    private void clear() {
        if (staged != null) staged.delete();
        staged = null;
        verified = null;
    }

    @PluginMethod public void discard(PluginCall call) {
        worker.execute(() -> { clear(); call.resolve(); });
    }

    private static String signer(PackageInfo info) throws Exception {
        check(info != null && info.signingInfo != null && !info.signingInfo.hasMultipleSigners());
        android.content.pm.Signature[] certs = info.signingInfo.getApkContentsSigners();
        check(certs.length == 1);
        return BetaPolicy.hex(MessageDigest.getInstance("SHA-256").digest(certs[0].toByteArray()));
    }

    private void copyChecked(InputStream in, OutputStream out, String digest) throws Exception {
        MessageDigest hash = MessageDigest.getInstance("SHA-256");
        byte[] buffer = new byte[65536];
        long size = 0;
        int n;
        while ((n = in.read(buffer)) != -1) {
            size += n;
            check(size <= length);
            hash.update(buffer, 0, n);
            out.write(buffer, 0, n);
        }
        BetaPolicy.checkFile(size, length, hash, digest);
    }

    @PluginMethod public void verify(PluginCall call) {
        worker.execute(() -> {
            clear();
            try {
                check(Build.VERSION.SDK_INT >= 29);
                Context ctx = getContext();
                String origin = ctx.getString(R.string.beta_origin);
                String hash = call.getString("sha256", "");
                String claimed = call.getString("signerSha256", "");
                length = call.getInt("bytes", 0);
                int code = call.getInt("code", 0);
                check(origin.matches("https://[a-z0-9-]+[.]onrender[.]com") &&
                        hash.matches("[a-f0-9]{64}") && length > 0 && length <= BetaPolicy.LIMIT);
                PackageManager pm = ctx.getPackageManager();
                PackageInfo installed = pm.getPackageInfo(ctx.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
                String trusted = signer(installed);
                check(installed.getLongVersionCode() < code && trusted.equals(claimed));
                staged = new File(ctx.getCacheDir(), "pending-beta.apk");
                HttpsURLConnection conn = (HttpsURLConnection) new URL(origin + "/android-beta/" + hash + ".apk").openConnection();
                try {
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setUseCaches(false);
                    check(conn.getResponseCode() == 200);
                    try (InputStream in = conn.getInputStream(); OutputStream out = new FileOutputStream(staged)) {
                        copyChecked(in, out, hash);
                    }
                } finally { conn.disconnect(); }

                PackageInfo apk = pm.getPackageArchiveInfo(staged.getAbsolutePath(), PackageManager.GET_SIGNING_CERTIFICATES);
                BetaPolicy.checkIdentity(trusted, signer(apk), claimed, installed.getLongVersionCode(),
                        apk.getLongVersionCode(), code, apk.packageName, ctx.getPackageName());
                check(apk.applicationInfo != null && apk.applicationInfo.minSdkVersion <= Build.VERSION.SDK_INT
                        && apk.applicationInfo.targetSdkVersion >= ctx.getApplicationInfo().targetSdkVersion
                        && (apk.applicationInfo.flags & (ApplicationInfo.FLAG_DEBUGGABLE | ApplicationInfo.FLAG_TEST_ONLY)) == 0
                        && call.getString("version", "").equals(apk.versionName));
                verified = hash;
                call.resolve();
            } catch (Exception error) {
                clear();
                call.reject("Beta unavailable or incompatible");
            }
        });
    }

    // Only the exact checked bytes can be published to Downloads after confirmation.
    @PluginMethod public void save(PluginCall call) {
        worker.execute(() -> {
            Uri target = null;
            ContentResolver resolver = getContext().getContentResolver();
            try {
                check(Build.VERSION.SDK_INT >= 29 && verified != null && verified.equals(call.getString("sha256")));
                ContentValues values = new ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, "FamPocket-beta-" + verified.substring(0, 12) + ".apk");
                values.put(MediaStore.MediaColumns.MIME_TYPE, "application/vnd.android.package-archive");
                values.put(MediaStore.MediaColumns.IS_PENDING, 1);
                target = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                check(target != null);
                try (InputStream in = new FileInputStream(staged); OutputStream out = resolver.openOutputStream(target)) {
                    copyChecked(in, out, verified);
                }
                values.clear();
                values.put(MediaStore.MediaColumns.IS_PENDING, 0);
                check(resolver.update(target, values, null, null) == 1);
                call.resolve();
            } catch (Exception error) {
                if (target != null) {
                    try { resolver.delete(target, null, null); } catch (RuntimeException ignored) { }
                }
                call.reject("Could not save verified update");
            } finally { clear(); }
        });
    }
}
