package com.bharatrasve.bwiselibrary;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.UUID;

/** Retain the last explicit launcher destination until the UI accepts it. */
@CapacitorPlugin(name = "LibraryRoutes")
public final class LibraryRoutes extends Plugin {
    private SharedPreferences routes;

    @Override public void load() {
        routes = getContext().getSharedPreferences("launcher-route", Context.MODE_PRIVATE);
    }

    @Override protected void handleOnNewIntent(Intent intent) {
        JSObject destination = current();
        if (!destination.optString("id").isEmpty()) notifyListeners("requested", destination);
    }

    static synchronized void capture(Context context, Intent intent) {
        if (intent == null || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        SharedPreferences routes = context.getSharedPreferences("launcher-route", Context.MODE_PRIVATE);
        String url = intent.getDataString();
        String prefix = context.getPackageName() + ".shortcut.";
        String action = intent.getAction();
        if (url == null && action != null && action.startsWith(prefix))
            url = "bwise://" + action.substring(prefix.length());
        if (SuggestionWorker.ACTION.equals(action)) {
            String book = context.getSharedPreferences(SuggestionWorker.STORE, 0).getString("deliveredBook", "");
            if (book.isEmpty()) return;
            intent.setAction(Intent.ACTION_MAIN);
            routes.edit().putString("url", "bwise://suggested-wishlist")
                .putString("id", UUID.randomUUID().toString()).putString("book", book).apply();
            return;
        }
        if (!"bwise://new-book".equals(url) && !"bwise://wishlist-book".equals(url) && !"bwise://scan-isbn".equals(url)) return;
        String id = intent.getStringExtra("bwise_request");
        if (id == null) id = UUID.randomUUID().toString();
        intent.setData(null);
        intent.setAction(Intent.ACTION_MAIN);
        if (id.equals(routes.getString("handled", ""))) return;
        routes.edit().putString("url", url).putString("id", id).remove("book").apply();
    }

    private JSObject current() {
        JSObject result = new JSObject();
        result.put("id", routes.getString("id", ""));
        result.put("url", routes.getString("url", ""));
        result.put("book", routes.getString("book", ""));
        return result;
    }

    @PluginMethod public synchronized void pending(PluginCall call) { call.resolve(current()); }

    @PluginMethod public synchronized void acknowledge(PluginCall call) {
        String id = call.getString("id", "");
        if (!id.isEmpty() && id.equals(routes.getString("id", "")))
            routes.edit().remove("url") .remove("id").remove("book").putString("handled", id).apply();
        call.resolve();
    }
}
