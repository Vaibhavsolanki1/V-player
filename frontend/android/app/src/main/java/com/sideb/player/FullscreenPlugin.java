package com.sideb.player;

import android.os.Build;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "Fullscreen")
public class FullscreenPlugin extends Plugin {
    private boolean fullscreenEnabled = false;
    private boolean keepScreenOnEnabled = false;

    @PluginMethod
    public void setFullscreen(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        fullscreenEnabled = enabled;

        if (getActivity() == null) {
            call.reject("Activity unavailable");
            return;
        }

        getActivity().runOnUiThread(() -> {
            applyFullscreen(getActivity().getWindow(), enabled);
            JSObject res = new JSObject();
            res.put("enabled", enabled);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void setKeepScreenOn(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        keepScreenOnEnabled = enabled;

        if (getActivity() == null) {
            call.reject("Activity unavailable");
            return;
        }

        getActivity().runOnUiThread(() -> {
            applyKeepScreenOn(getActivity().getWindow(), enabled);
            JSObject res = new JSObject();
            res.put("enabled", enabled);
            call.resolve(res);
        });
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (getActivity() == null) return;
        if (fullscreenEnabled || keepScreenOnEnabled) {
            getActivity().runOnUiThread(() -> {
                if (fullscreenEnabled) {
                    applyFullscreen(getActivity().getWindow(), true);
                }
                if (keepScreenOnEnabled) {
                    applyKeepScreenOn(getActivity().getWindow(), true);
                }
            });
        }
    }

    public static void applyKeepScreenOn(Window window, boolean enabled) {
        if (window == null) return;
        if (enabled) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
    }

    public static void applyFullscreen(Window window, boolean enabled) {
        if (window == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode = enabled
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT;
            window.setAttributes(lp);
        }

        WindowCompat.setDecorFitsSystemWindows(window, !enabled);
        View decorView = window.getDecorView();
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
        if (controller != null) {
            if (enabled) {
                controller.setSystemBarsBehavior(
                    WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                );
                controller.hide(WindowInsetsCompat.Type.systemBars());
            } else {
                controller.show(WindowInsetsCompat.Type.systemBars());
            }
        }
    }
}

