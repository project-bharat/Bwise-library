package com.bharatrasve.bwiselibrary;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.content.res.Configuration;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import java.util.ArrayList;
import java.util.Locale;

final class LibraryShortcuts {
    private LibraryShortcuts() {}

    static synchronized void refresh(Context context, boolean premium, String language) {
        PackageManager pm = context.getPackageManager();
        String active = premium ? "PremiumLauncher" : "LibraryLauncher";
        for (String alias : new String[]{active, "FreeLauncher", premium ? "LibraryLauncher" : "PremiumLauncher"}) {
            ComponentName component = new ComponentName(context, context.getPackageName() + "." + alias);
            int state = alias.equals(active) ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
            if (pm.getComponentEnabledSetting(component) != state) {
                pm.setComponentEnabledSetting(component, state, PackageManager.DONT_KILL_APP);
            }
        }
        if (Build.VERSION.SDK_INT < 25) return;
        ShortcutManager manager = context.getSystemService(ShortcutManager.class);
        if (manager == null || manager.isRateLimitingActive()) return;
        Configuration config = new Configuration(context.getResources().getConfiguration());
        config.setLocale(Locale.forLanguageTag(language));
        Context localized = context.createConfigurationContext(config);
        ComponentName launcher = new ComponentName(context, context.getPackageName() + "." + active);
        String[] ids = {"library-new-book", "library-wishlist-book", "library-scan-isbn"};
        String[] paths = {"add-book", "add-wishlist", "scan-isbn"};
        int[] icons = {R.drawable.ic_shortcut_add_book, R.drawable.ic_shortcut_add_wishlist, R.drawable.ic_shortcut_scan_isbn};
        int[] labels = {R.string.shortcut_add_book, R.string.shortcut_add_wishlist, R.string.shortcut_scan_isbn};
        ArrayList<ShortcutInfo> shortcuts = new ArrayList<>();
        for (int i = 0; i < paths.length; i++) {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("bwise://shortcut/" + paths[i]), context, MainActivity.class);
            intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            shortcuts.add(new ShortcutInfo.Builder(context, ids[i])
                .setActivity(launcher).setShortLabel(localized.getString(labels[i]))
                .setIcon(Icon.createWithResource(context, icons[i])).setIntent(intent).setRank(i).build());
        }
        var existing = manager.getDynamicShortcuts();
        if (existing.size() == shortcuts.size() && shortcuts.stream().allMatch(shortcut ->
            existing.stream().anyMatch(old -> old.getId().equals(shortcut.getId()) &&
                old.getIntent() != null && shortcut.getIntent().filterEquals(old.getIntent()) &&
                launcher.equals(old.getActivity()) && shortcut.getShortLabel().equals(old.getShortLabel())))) return;
        manager.setDynamicShortcuts(shortcuts);
    }
}
