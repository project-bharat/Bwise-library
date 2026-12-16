package com.bharatrasve.bwiselibrary;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "LibraryDeviceSettings")
public class LibraryDeviceSettings extends Plugin {
    @PluginMethod public void open(PluginCall call) {
        String name = getContext().getPackageName();
        Intent intent = "notifications".equals(call.getString("kind")) && Build.VERSION.SDK_INT >= 26
            ? new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, name)
            : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + name));
        try {
            getActivity().startActivity(intent);
            call.resolve();
        } catch (RuntimeException failure) {
            call.reject("settingsUnavailable");
        }
    }
}
