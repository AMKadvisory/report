package com.amkadvisory.portal;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Our own native helper (APK update, save/open/share files)
        registerPlugin(AmkNativePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
