package com.fampocket.app;

import android.os.Bundle;
import android.content.pm.ApplicationInfo;
import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        registerPlugin(GoogleLogin.class);
        registerPlugin(BetaPackage.class);
        super.onCreate(state);
        // The local debug API runs on HTTP at 10.0.2.2:3002 while Capacitor
        // serves the bundled app from https://localhost. Keep this debug-only
        // so production builds continue to require HTTPS API origins.
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            getBridge().getWebView().getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        }
    }
}
