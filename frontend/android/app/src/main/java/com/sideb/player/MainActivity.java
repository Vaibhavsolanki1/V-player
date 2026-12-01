package com.sideb.player;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FullscreenPlugin.class);
        registerPlugin(ExternalMediaPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
