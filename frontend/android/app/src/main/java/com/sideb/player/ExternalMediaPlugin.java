package com.sideb.player;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.provider.Settings.Secure;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.List;

@CapacitorPlugin(name = "ExternalMedia")
public class ExternalMediaPlugin extends Plugin {
    private MediaSessionManager sessionManager;
    private ComponentName listenerComponent;
    private MediaSessionManager.OnActiveSessionsChangedListener sessionListener;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private boolean listenerRegistered;

    @Override
    public void load() {
        sessionManager = (MediaSessionManager) getContext()
            .getSystemService(Context.MEDIA_SESSION_SERVICE);
        listenerComponent = new ComponentName(getContext(), SideBNotificationListener.class);
        sessionListener = controllers -> notifyCurrentState();
        updateSessionListener();
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        updateSessionListener();
        notifyCurrentState();
    }

    @Override
    protected void handleOnDestroy() {
        if (listenerRegistered && sessionManager != null && sessionListener != null) {
            sessionManager.removeOnActiveSessionsChangedListener(sessionListener);
            listenerRegistered = false;
        }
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
            call.resolve(createSnapshot());
        } catch (SecurityException error) {
            call.reject("Android notification access was revoked.", error);
        }
    }

    @PluginMethod
    public void sendCommand(PluginCall call) {
        String command = call.getString("command");
        if (command == null) {
            call.reject("A media command is required.");
            return;
        }

        try {
            MediaController controller = getCurrentController();
            if (controller == null) {
                call.reject("No external media session is active.");
                return;
            }

            PlaybackState state = controller.getPlaybackState();
            long actions = state == null ? 0 : state.getActions();
            MediaController.TransportControls controls = controller.getTransportControls();

            switch (command) {
                case "toggle":
                    if (state != null && state.getState() == PlaybackState.STATE_PLAYING) {
                        if (!supports(actions, PlaybackState.ACTION_PAUSE)
                            && !supports(actions, PlaybackState.ACTION_PLAY_PAUSE)) {
                            call.reject("The active player does not support pausing.");
                            return;
                        }
                        controls.pause();
                    } else {
                        if (!supports(actions, PlaybackState.ACTION_PLAY)
                            && !supports(actions, PlaybackState.ACTION_PLAY_PAUSE)) {
                            call.reject("The active player does not support playback.");
                            return;
                        }
                        controls.play();
                    }
                    break;
                case "next":
                    if (!supports(actions, PlaybackState.ACTION_SKIP_TO_NEXT)) {
                        call.reject("The active player does not support next track.");
                        return;
                    }
                    controls.skipToNext();
                    break;
                case "previous":
                    if (!supports(actions, PlaybackState.ACTION_SKIP_TO_PREVIOUS)) {
                        call.reject("The active player does not support previous track.");
                        return;
                    }
                    controls.skipToPrevious();
                    break;
                case "seek":
                    Double positionSeconds = call.getDouble("positionSeconds");
                    if (positionSeconds == null || positionSeconds < 0
                        || !supports(actions, PlaybackState.ACTION_SEEK_TO)) {
                        call.reject("The active player does not support seeking.");
                        return;
                    }
                    controls.seekTo(Math.round(positionSeconds * 1000));
                    break;
                default:
                    call.reject("Unsupported media command.");
                    return;
            }

            call.resolve();
            notifyCurrentState();
        } catch (SecurityException error) {
            call.reject("Android notification access is required to control external playback.", error);
        }
    }

    @PluginMethod
    public void openSourceApp(PluginCall call) {
        try {
            MediaController controller = getCurrentController();
            if (controller == null) {
                call.reject("No external music app is active.");
                return;
            }

            String packageName = controller.getPackageName();
            if (!"com.spotify.music".equals(packageName)
                && !"com.apple.android.music".equals(packageName)) {
                call.reject("The active music app is not Spotify or Apple Music.");
                return;
            }

            Intent launchIntent = getContext().getPackageManager()
                .getLaunchIntentForPackage(packageName);
            if (launchIntent == null) {
                call.reject("The active music app is not installed or cannot be opened.");
                return;
            }

            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(launchIntent);
            call.resolve();
        } catch (SecurityException error) {
            call.reject("Android notification access is required to open the active music app.", error);
        } catch (RuntimeException error) {
            call.reject("Unable to open the active music app.", error);
        }
    }

    private boolean supports(long actions, long action) {
        return (actions & action) == action;
    }

    private void notifyCurrentState() {
        try {
            notifyListeners("nowPlayingChanged", createSnapshot());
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
            "enabled_notification_listeners"
        );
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
                    mainHandler
                );
                listenerRegistered = true;
            } catch (SecurityException ignored) {
                listenerRegistered = false;
            }
        }
    }

    private JSObject createSnapshot() {
        JSObject result = new JSObject();
        boolean granted = hasNotificationAccess();
        result.put("granted", granted);

        if (!granted) {
            result.put("track", JSONObject.NULL);
            return result;
        }

        MediaController controller = getCurrentController();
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
            "Unknown track"
        ));
        track.put("artist", firstNonEmpty(
            metadata.getString(MediaMetadata.METADATA_KEY_ARTIST),
            metadata.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST),
            "Unknown artist"
        ));
        track.put("album", firstNonEmpty(
            metadata.getString(MediaMetadata.METADATA_KEY_ALBUM),
            "Unknown album"
        ));
        track.put("durationSeconds", Math.max(
            0,
            metadata.getLong(MediaMetadata.METADATA_KEY_DURATION) / 1000.0
        ));
        track.put("positionSeconds", state == null ? 0 : Math.max(0, state.getPosition() / 1000.0));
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

    private MediaController getCurrentController() {
        if (!hasNotificationAccess() || sessionManager == null) {
            return null;
        }

        List<MediaController> controllers = sessionManager.getActiveSessions(listenerComponent);
        MediaController fallback = null;
        String ownPackage = getContext().getPackageName();
        for (MediaController controller : controllers) {
            if (ownPackage.equals(controller.getPackageName())) {
                continue;
            }
            if (fallback == null) {
                fallback = controller;
            }
            PlaybackState state = controller.getPlaybackState();
            if (state != null && state.getState() == PlaybackState.STATE_PLAYING) {
                return controller;
            }
        }
        return fallback;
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
            null
        );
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
                true
            );
        }

        ByteArrayOutputStream stream = new ByteArrayOutputStream();
        output.compress(Bitmap.CompressFormat.JPEG, 78, stream);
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
