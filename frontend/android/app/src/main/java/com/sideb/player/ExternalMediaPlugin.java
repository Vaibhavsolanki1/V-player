package com.sideb.player;

import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaRouter;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.provider.Settings.Secure;
import android.util.Base64;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@CapacitorPlugin(name = "ExternalMedia")
public class ExternalMediaPlugin extends Plugin {
    public static final String PKG_APPLE_MUSIC = "com.apple.android.music";
    public static final String PKG_ECHO_MUSIC = "echo.music.iad1tya";

    private AudioManager audioManager;
    private MediaSessionManager sessionManager;
    private ComponentName listenerComponent;
    private MediaSessionManager.OnActiveSessionsChangedListener sessionListener;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private boolean listenerRegistered;
    private String lastPreferredPackage;
    private BroadcastReceiver volumeReceiver;
    private AudioDeviceCallback audioDeviceCallback;
    private MediaRouter mediaRouter;
    private MediaRouter.SimpleCallback mediaRouterCallback;

    @Override
    public void load() {
        audioManager = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        sessionManager = (MediaSessionManager) getContext()
                .getSystemService(Context.MEDIA_SESSION_SERVICE);
        listenerComponent = new ComponentName(getContext(), SideBNotificationListener.class);
        sessionListener = controllers -> notifyCurrentState();
        updateSessionListener();
        registerVolumeAndDeviceListeners();
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        updateSessionListener();
        notifyCurrentState();
        notifyVolumeState();
        notifyAudioDevicesState();
    }

    @Override
    protected void handleOnDestroy() {
        if (listenerRegistered && sessionManager != null && sessionListener != null) {
            sessionManager.removeOnActiveSessionsChangedListener(sessionListener);
            listenerRegistered = false;
        }
        unregisterVolumeAndDeviceListeners();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void getAccessStatus(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", hasNotificationAccess());
        call.resolve(result);
    }

    @PluginMethod
    public void requestAccess(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (RuntimeException error) {
            call.reject("Unable to open Android notification access settings.", error);
        }
    }

    @PluginMethod
    public void getNowPlaying(PluginCall call) {
        try {
            String preferredPackage = call.getString("preferredPackage", null);
            lastPreferredPackage = preferredPackage;
            call.resolve(createSnapshot(preferredPackage));
        } catch (SecurityException error) {
            call.reject("Android notification access was revoked.", error);
        }
    }

    @PluginMethod
    public void getSystemVolume(PluginCall call) {
        if (audioManager == null) {
            call.reject("AudioManager unavailable.");
            return;
        }
        int max = Math.max(1, audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        int current = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC);
        JSObject result = new JSObject();
        result.put("volume", (double) current / max);
        result.put("muted", current == 0);
        call.resolve(result);
    }

    @PluginMethod
    public void setSystemVolume(PluginCall call) {
        if (audioManager == null) {
            call.reject("AudioManager unavailable.");
            return;
        }
        double volume = call.getDouble("volume", 0.75);
        boolean muted = Boolean.TRUE.equals(call.getBoolean("muted", false));
        int max = Math.max(1, audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        int target = (muted || volume <= 0)
            ? 0
            : Math.max(1, Math.min(max, (int) Math.round(volume * max)));

        try {
            MediaController controller = getCurrentController(lastPreferredPackage);
            if (controller != null && controller.getPlaybackInfo() != null
                    && controller.getPlaybackInfo().getPlaybackType()
                        == MediaController.PlaybackInfo.PLAYBACK_TYPE_REMOTE) {
                int remoteMax = Math.max(1, controller.getPlaybackInfo().getMaxVolume());
                int remoteTarget = (muted || volume <= 0)
                    ? 0
                    : Math.max(1, Math.min(remoteMax, (int) Math.round(volume * remoteMax)));
                controller.setVolumeTo(remoteTarget, 0);
            } else {
                audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, target, 0);
            }
        } catch (SecurityException error) {
            try {
                audioManager.adjustStreamVolume(
                    AudioManager.STREAM_MUSIC,
                    target == 0 ? AudioManager.ADJUST_MUTE : AudioManager.ADJUST_SAME,
                    0
                );
            } catch (RuntimeException ignored) {
                // Ignore DND / volume policy restrictions
            }
        } catch (RuntimeException error) {
            audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, target, 0);
        }

        int actualCurrent = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC);
        JSObject result = new JSObject();
        result.put("volume", (double) actualCurrent / max);
        result.put("muted", actualCurrent == 0);
        call.resolve(result);
    }

    @PluginMethod
    public void sendCommand(PluginCall call) {
        String command = call.getString("command");
        String preferredPackage = call.getString("preferredPackage", lastPreferredPackage);
        if (preferredPackage != null) {
            lastPreferredPackage = preferredPackage;
        }
        if (command == null) {
            call.reject("A media command is required.");
            return;
        }

        try {
            MediaController controller = getCurrentController(preferredPackage);
            if (controller == null) {
                call.reject("No Apple Music or Echo Music session is active.");
                return;
            }

            PlaybackState state = controller.getPlaybackState();
            MediaController.TransportControls controls = controller.getTransportControls();

            switch (command) {
                case "toggle":
                    if (state != null && (state.getState() == PlaybackState.STATE_PLAYING
                            || state.getState() == PlaybackState.STATE_BUFFERING)) {
                        controls.pause();
                    } else {
                        controls.play();
                    }
                    break;
                case "play":
                    controls.play();
                    break;
                case "pause":
                    controls.pause();
                    break;
                case "next":
                    controls.skipToNext();
                    break;
                case "previous":
                    controls.skipToPrevious();
                    break;
                case "seek":
                    Double positionSeconds = call.getDouble("positionSeconds");
                    if (positionSeconds == null || positionSeconds < 0) {
                        call.reject("A valid seek position is required.");
                        return;
                    }
                    controls.seekTo(Math.round(positionSeconds * 1000));
                    break;
                default:
                    call.reject("Unsupported media command.");
                    return;
            }

            call.resolve();
            mainHandler.postDelayed(this::notifyCurrentState, 160);
            mainHandler.postDelayed(this::notifyCurrentState, 550);
        } catch (SecurityException error) {
            call.reject("Android notification access is required to control external playback.", error);
        }
    }

    @PluginMethod
    public void openSourceApp(PluginCall call) {
        try {
            String packageName = call.getString("packageName", null);
            if (packageName == null) {
                MediaController controller = getCurrentController(null);
                packageName = controller == null ? null : controller.getPackageName();
            }

            if (!PKG_APPLE_MUSIC.equals(packageName) && !PKG_ECHO_MUSIC.equals(packageName)) {
                call.reject("Select Apple Music or Echo Music to open.");
                return;
            }

            Intent launchIntent = getContext().getPackageManager()
                    .getLaunchIntentForPackage(packageName);
            if (launchIntent == null) {
                call.reject("The selected music app is not installed on this device.");
                return;
            }

            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(launchIntent);
            call.resolve();
        } catch (SecurityException error) {
            call.reject("Android notification access is required to open the music app.", error);
        } catch (RuntimeException error) {
            call.reject("Unable to open the music app.", error);
        }
    }

    @PluginMethod
    public void getOutputDevices(PluginCall call) {
        call.resolve(createAudioDevicesPayload());
    }

    @PluginMethod
    public void selectOutputDevice(PluginCall call) {
        String deviceId = call.getString("deviceId", "");
        boolean switched = trySelectMediaRoute(deviceId);
        if (switched) {
            mainHandler.postDelayed(() -> {
                notifyAudioDevicesState();
                notifyVolumeState();
            }, 140);
            JSObject res = createAudioDevicesPayload();
            res.put("switched", true);
            res.put("openedSystemPicker", false);
            call.resolve(res);
            return;
        }

        boolean opened = launchSystemOutputPicker();
        JSObject res = createAudioDevicesPayload();
        res.put("switched", false);
        res.put("openedSystemPicker", opened);
        call.resolve(res);
    }

    @PluginMethod
    public void openOutputSwitcher(PluginCall call) {
        JSObject res = new JSObject();
        res.put("opened", launchSystemOutputPicker());
        call.resolve(res);
    }

    @SuppressWarnings("deprecation")
    private boolean trySelectMediaRoute(String deviceId) {
        if (mediaRouter == null || deviceId == null || deviceId.isEmpty()) {
            return false;
        }
        try {
            int count = mediaRouter.getRouteCount();
            MediaRouter.RouteInfo defaultRoute = mediaRouter.getDefaultRoute();
            for (int i = 0; i < count; i++) {
                MediaRouter.RouteInfo route = mediaRouter.getRouteAt(i);
                if (route == null) continue;
                CharSequence nameSeq = route.getName();
                String routeName = nameSeq == null ? "" : nameSeq.toString();

                if ("speaker".equals(deviceId) && route.equals(defaultRoute)) {
                    mediaRouter.selectRoute(MediaRouter.ROUTE_TYPE_LIVE_AUDIO, route);
                    return true;
                }
                if (deviceId.startsWith("bt:") && !route.equals(defaultRoute)) {
                    String targetBtName = deviceId.substring(3);
                    if (routeName.equalsIgnoreCase(targetBtName) || routeName.toLowerCase().contains(targetBtName.toLowerCase())) {
                        mediaRouter.selectRoute(MediaRouter.ROUTE_TYPE_LIVE_AUDIO, route);
                        return true;
                    }
                }
            }
        } catch (RuntimeException ignored) {
            // Fall back to system media output picker panel
        }
        return false;
    }

    private boolean launchSystemOutputPicker() {
        try {
            Intent mediaOutputIntent = new Intent("com.android.settings.panel.action.MEDIA_OUTPUT");
            mediaOutputIntent.putExtra(
                "com.android.settings.panel.extra.PACKAGE_NAME",
                getContext().getPackageName()
            );
            mediaOutputIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(mediaOutputIntent);
            return true;
        } catch (RuntimeException ignored) {
            try {
                Intent volumePanel = new Intent(Settings.Panel.ACTION_VOLUME);
                volumePanel.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(volumePanel);
                return true;
            } catch (RuntimeException fallbackErr) {
                try {
                    Intent btIntent = new Intent(Settings.ACTION_BLUETOOTH_SETTINGS);
                    btIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(btIntent);
                    return true;
                } catch (RuntimeException inner) {
                    return false;
                }
            }
        }
    }

    private void registerVolumeAndDeviceListeners() {
        volumeReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null) return;
                int streamType = intent.getIntExtra("android.media.EXTRA_VOLUME_STREAM_TYPE", -1);
                if (streamType == -1 || streamType == AudioManager.STREAM_MUSIC) {
                    notifyVolumeState();
                }
            }
        };
        IntentFilter volumeFilter = new IntentFilter("android.media.VOLUME_CHANGED_ACTION");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getContext().registerReceiver(volumeReceiver, volumeFilter, Context.RECEIVER_EXPORTED);
        } else {
            getContext().registerReceiver(volumeReceiver, volumeFilter);
        }

        if (audioManager != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            audioDeviceCallback = new AudioDeviceCallback() {
                @Override
                public void onAudioDevicesAdded(AudioDeviceInfo[] addedDevices) {
                    notifyAudioDevicesState();
                    notifyVolumeState();
                }

                @Override
                public void onAudioDevicesRemoved(AudioDeviceInfo[] removedDevices) {
                    notifyAudioDevicesState();
                    notifyVolumeState();
                }
            };
            audioManager.registerAudioDeviceCallback(audioDeviceCallback, mainHandler);
        }

        try {
            mediaRouter = (MediaRouter) getContext().getSystemService(Context.MEDIA_ROUTER_SERVICE);
            if (mediaRouter != null) {
                mediaRouterCallback = new MediaRouter.SimpleCallback() {
                    @Override
                    public void onRouteSelected(MediaRouter router, int type, MediaRouter.RouteInfo info) {
                        notifyAudioDevicesState();
                        notifyVolumeState();
                    }
                };
                mediaRouter.addCallback(MediaRouter.ROUTE_TYPE_LIVE_AUDIO, mediaRouterCallback);
            }
        } catch (RuntimeException ignored) {
            mediaRouter = null;
        }
    }

    private void unregisterVolumeAndDeviceListeners() {
        if (volumeReceiver != null) {
            try {
                getContext().unregisterReceiver(volumeReceiver);
            } catch (RuntimeException ignored) {
                // Ignore if already unregistered
            }
            volumeReceiver = null;
        }
        if (audioManager != null && audioDeviceCallback != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            audioManager.unregisterAudioDeviceCallback(audioDeviceCallback);
            audioDeviceCallback = null;
        }
        if (mediaRouter != null && mediaRouterCallback != null) {
            try {
                mediaRouter.removeCallback(mediaRouterCallback);
            } catch (RuntimeException ignored) {
                // Ignore cleanup error
            }
            mediaRouterCallback = null;
        }
    }

    private void notifyVolumeState() {
        if (audioManager == null) return;
        int max = Math.max(1, audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        int current = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC);
        JSObject result = new JSObject();
        result.put("volume", (double) current / max);
        result.put("muted", current == 0);
        notifyListeners("volumeChanged", result);
    }

    private void notifyAudioDevicesState() {
        notifyListeners("audioDevicesChanged", createAudioDevicesPayload());
    }

    @SuppressWarnings("deprecation")
    private JSObject createAudioDevicesPayload() {
        JSObject payload = new JSObject();
        JSArray devicesArray = new JSArray();
        Map<String, JSObject> unique = new LinkedHashMap<>();

        boolean hasBluetooth = false;
        String firstBluetoothId = null;
        String firstWiredId = null;
        String firstUsbId = null;

        if (audioManager != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            AudioDeviceInfo[] infos = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
            for (AudioDeviceInfo info : infos) {
                int type = info.getType();
                String id;
                String name;
                String kind;
                CharSequence productName = info.getProductName();
                String cleanProduct = productName == null ? "" : productName.toString().trim();

                if (type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                    id = "speaker";
                    name = "Phone Speaker";
                    kind = "speaker";
                } else if (type == AudioDeviceInfo.TYPE_WIRED_HEADSET
                        || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES) {
                    id = "wired";
                    name = cleanProduct.isEmpty() ? "Wired Headphones" : cleanProduct;
                    kind = "wired";
                    if (firstWiredId == null) firstWiredId = id;
                } else if (type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
                        || type == AudioDeviceInfo.TYPE_BLE_HEADSET
                        || type == AudioDeviceInfo.TYPE_BLE_SPEAKER) {
                    String btLabel = cleanProduct.isEmpty() ? "Bluetooth Audio" : cleanProduct;
                    id = "bt:" + btLabel;
                    name = btLabel;
                    kind = "bluetooth";
                    hasBluetooth = true;
                    if (firstBluetoothId == null) firstBluetoothId = id;
                } else if (type == AudioDeviceInfo.TYPE_USB_DEVICE
                        || type == AudioDeviceInfo.TYPE_USB_HEADSET
                        || type == AudioDeviceInfo.TYPE_USB_ACCESSORY) {
                    String usbLabel = cleanProduct.isEmpty() ? "USB Audio" : cleanProduct;
                    id = "usb:" + usbLabel;
                    name = usbLabel;
                    kind = "usb";
                    if (firstUsbId == null) firstUsbId = id;
                } else if (type == AudioDeviceInfo.TYPE_HDMI) {
                    String hdmiLabel = cleanProduct.isEmpty() ? "HDMI Audio" : cleanProduct;
                    id = "hdmi:" + hdmiLabel;
                    name = hdmiLabel;
                    kind = "external";
                } else {
                    continue;
                }

                if (!unique.containsKey(id)) {
                    JSObject item = new JSObject();
                    item.put("id", id);
                    item.put("name", name);
                    item.put("type", kind);
                    item.put("isActive", false);
                    unique.put(id, item);
                }
            }
        }

        if (!unique.containsKey("speaker")) {
            JSObject spk = new JSObject();
            spk.put("id", "speaker");
            spk.put("name", "Phone Speaker");
            spk.put("type", "speaker");
            spk.put("isActive", false);
            unique.put("speaker", spk);
        }

        String activeId = "speaker";
        String selectedRouteName = "";
        boolean routerSelectedDefault = false;
        if (mediaRouter != null) {
            try {
                MediaRouter.RouteInfo selected = mediaRouter.getSelectedRoute(MediaRouter.ROUTE_TYPE_LIVE_AUDIO);
                MediaRouter.RouteInfo def = mediaRouter.getDefaultRoute();
                if (selected != null) {
                    routerSelectedDefault = def != null && selected.equals(def);
                    CharSequence n = selected.getName();
                    if (n != null) selectedRouteName = n.toString().trim();
                }
            } catch (RuntimeException ignored) {
                // Ignore MediaRouter query errors
            }
        }

        if (routerSelectedDefault && firstWiredId == null && firstUsbId == null) {
            activeId = "speaker";
        } else if (hasBluetooth && audioManager != null && (audioManager.isBluetoothA2dpOn() || (!routerSelectedDefault && !selectedRouteName.isEmpty()))) {
            String matchedBt = null;
            if (!selectedRouteName.isEmpty()) {
                for (Map.Entry<String, JSObject> entry : unique.entrySet()) {
                    if (entry.getKey().startsWith("bt:")
                            && entry.getValue().getString("name", "").equalsIgnoreCase(selectedRouteName)) {
                        matchedBt = entry.getKey();
                        break;
                    }
                }
            }
            activeId = matchedBt != null ? matchedBt : (firstBluetoothId != null ? firstBluetoothId : "speaker");
        } else if (firstUsbId != null) {
            activeId = firstUsbId;
        } else if (firstWiredId != null && (audioManager == null || audioManager.isWiredHeadsetOn() || firstBluetoothId == null)) {
            activeId = firstWiredId;
        }

        for (Map.Entry<String, JSObject> entry : unique.entrySet()) {
            JSObject obj = entry.getValue();
            obj.put("isActive", entry.getKey().equals(activeId));
            devicesArray.put(obj);
        }

        payload.put("activeDeviceId", activeId);
        payload.put("devices", devicesArray);
        return payload;
    }

    private boolean supports(long actions, long action) {
        return (actions & action) == action;
    }

    private void notifyCurrentState() {
        try {
            notifyListeners("nowPlayingChanged", createSnapshot(lastPreferredPackage));
        } catch (SecurityException error) {
            JSObject result = new JSObject();
            result.put("granted", false);
            result.put("track", JSONObject.NULL);
            notifyListeners("nowPlayingChanged", result);
        }
    }

    private boolean hasNotificationAccess() {
        if (listenerComponent == null) {
            return false;
        }
        String enabledListeners = Secure.getString(
                getContext().getContentResolver(),
                "enabled_notification_listeners");
        return enabledListeners != null
                && enabledListeners.contains(listenerComponent.flattenToString());
    }

    private void updateSessionListener() {
        if (sessionManager == null || listenerComponent == null || sessionListener == null) {
            return;
        }

        if (!hasNotificationAccess()) {
            if (listenerRegistered) {
                sessionManager.removeOnActiveSessionsChangedListener(sessionListener);
                listenerRegistered = false;
            }
            return;
        }

        if (!listenerRegistered) {
            try {
                sessionManager.addOnActiveSessionsChangedListener(
                        sessionListener,
                        listenerComponent,
                        mainHandler);
                listenerRegistered = true;
            } catch (SecurityException ignored) {
                listenerRegistered = false;
            }
        }
    }

    private JSObject createSnapshot(String preferredPackage) {
        JSObject result = new JSObject();
        boolean granted = hasNotificationAccess();
        result.put("granted", granted);

        if (!granted) {
            result.put("track", JSONObject.NULL);
            return result;
        }

        MediaController controller = getCurrentController(preferredPackage);
        MediaMetadata metadata = controller == null ? null : controller.getMetadata();
        if (controller == null || metadata == null) {
            result.put("track", JSONObject.NULL);
            return result;
        }

        PlaybackState state = controller.getPlaybackState();
        long actions = state == null ? 0 : state.getActions();
        JSObject track = new JSObject();
        track.put("id", controller.getPackageName() + ":" + metadata.getString(MediaMetadata.METADATA_KEY_TITLE));
        track.put("packageName", controller.getPackageName());
        track.put("title", firstNonEmpty(
                metadata.getString(MediaMetadata.METADATA_KEY_TITLE),
                metadata.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE),
                "Unknown track"));
        track.put("artist", firstNonEmpty(
                metadata.getString(MediaMetadata.METADATA_KEY_ARTIST),
                metadata.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST),
                "Unknown artist"));
        track.put("album", firstNonEmpty(
                metadata.getString(MediaMetadata.METADATA_KEY_ALBUM),
                "Unknown album"));
        track.put("durationSeconds", Math.max(
                0,
                metadata.getLong(MediaMetadata.METADATA_KEY_DURATION) / 1000.0));
        double posSeconds = 0;
        if (state != null) {
            long rawPosMs = state.getPosition();
            if (state.getState() == PlaybackState.STATE_PLAYING && state.getLastPositionUpdateTime() > 0) {
                long elapsedMs = Math.max(0, SystemClock.elapsedRealtime() - state.getLastPositionUpdateTime());
                float speed = state.getPlaybackSpeed() > 0f ? state.getPlaybackSpeed() : 1.0f;
                rawPosMs += Math.round(elapsedMs * speed);
            }
            posSeconds = Math.max(0, rawPosMs / 1000.0);
        }
        track.put("positionSeconds", posSeconds);
        track.put("isPlaying", state != null && state.getState() == PlaybackState.STATE_PLAYING);
        track.put("artworkUrl", getArtworkUrl(metadata));
        track.put("canPlay", supports(actions, PlaybackState.ACTION_PLAY)
                || supports(actions, PlaybackState.ACTION_PLAY_PAUSE));
        track.put("canPause", supports(actions, PlaybackState.ACTION_PAUSE)
                || supports(actions, PlaybackState.ACTION_PLAY_PAUSE));
        track.put("canSkipNext", supports(actions, PlaybackState.ACTION_SKIP_TO_NEXT));
        track.put("canSkipPrevious", supports(actions, PlaybackState.ACTION_SKIP_TO_PREVIOUS));
        track.put("canSeek", supports(actions, PlaybackState.ACTION_SEEK_TO));
        result.put("track", track);
        return result;
    }

    private boolean isSupportedMusicApp(String packageName) {
        return PKG_APPLE_MUSIC.equals(packageName) || PKG_ECHO_MUSIC.equals(packageName);
    }

    private MediaController getCurrentController(String preferredPackage) {
        if (!hasNotificationAccess() || sessionManager == null) {
            return null;
        }

        List<MediaController> controllers = sessionManager.getActiveSessions(listenerComponent);
        MediaController supportedFallback = null;
        MediaController anyFallback = null;
        String ownPackage = getContext().getPackageName();

        for (MediaController controller : controllers) {
            String pkg = controller.getPackageName();
            if (ownPackage.equals(pkg)) {
                continue;
            }
            if (preferredPackage != null && preferredPackage.equals(pkg)) {
                return controller;
            }
            if (isSupportedMusicApp(pkg)) {
                PlaybackState state = controller.getPlaybackState();
                if (state != null && state.getState() == PlaybackState.STATE_PLAYING) {
                    return controller;
                }
                if (supportedFallback == null) {
                    supportedFallback = controller;
                }
            } else if (anyFallback == null) {
                anyFallback = controller;
            }
        }

        if (supportedFallback != null) {
            return supportedFallback;
        }
        return anyFallback;
    }

    private String getArtworkUrl(MediaMetadata metadata) {
        Bitmap artwork = metadata.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART);
        if (artwork == null) {
            artwork = metadata.getBitmap(MediaMetadata.METADATA_KEY_ART);
        }
        if (artwork == null) {
            artwork = metadata.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON);
        }
        if (artwork != null) {
            return bitmapToDataUrl(artwork);
        }

        String artworkUri = firstNonEmpty(
                metadata.getString(MediaMetadata.METADATA_KEY_ALBUM_ART_URI),
                metadata.getString(MediaMetadata.METADATA_KEY_ART_URI),
                metadata.getString(MediaMetadata.METADATA_KEY_DISPLAY_ICON_URI),
                null);
        if (artworkUri == null) {
            return null;
        }

        Uri uri = Uri.parse(artworkUri);
        if ("content".equals(uri.getScheme()) || "file".equals(uri.getScheme())) {
            try (InputStream input = getContext().getContentResolver().openInputStream(uri)) {
                Bitmap loadedArtwork = input == null ? null : BitmapFactory.decodeStream(input);
                return loadedArtwork == null ? null : bitmapToDataUrl(loadedArtwork);
            } catch (IOException error) {
                return null;
            }
        }
        return artworkUri;
    }

    private String bitmapToDataUrl(Bitmap bitmap) {
        int maxDimension = 512;
        int width = bitmap.getWidth();
        int height = bitmap.getHeight();
        float scale = Math.min(1f, (float) maxDimension / Math.max(width, height));
        Bitmap output = bitmap;
        if (scale < 1f) {
            output = Bitmap.createScaledBitmap(
                    bitmap,
                    Math.max(1, Math.round(width * scale)),
                    Math.max(1, Math.round(height * scale)),
                    true);
        }

        ByteArrayOutputStream stream = new ByteArrayOutputStream();
        output.compress(Bitmap.CompressFormat.JPEG, 80, stream);
        if (output != bitmap) {
            output.recycle();
        }
        return "data:image/jpeg;base64," + Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP);
    }

    private String firstNonEmpty(String first, String fallback) {
        return firstNonEmpty(first, null, fallback);
    }

    private String firstNonEmpty(String first, String second, String fallback) {
        if (first != null && !first.trim().isEmpty()) {
            return first;
        }
        if (second != null && !second.trim().isEmpty()) {
            return second;
        }
        return fallback;
    }

    private String firstNonEmpty(String first, String second, String third, String fallback) {
        if (first != null && !first.trim().isEmpty()) {
            return first;
        }
        if (second != null && !second.trim().isEmpty()) {
            return second;
        }
        if (third != null && !third.trim().isEmpty()) {
            return third;
        }
        return fallback;
    }
}
