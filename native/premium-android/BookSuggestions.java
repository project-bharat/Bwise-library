package com.bharatrasve.bwiselibrary;

import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.TimeUnit;

@CapacitorPlugin(name = "BookSuggestions")
public final class BookSuggestions extends Plugin {
    @PluginMethod public void prepare(PluginCall call) {
        String books = call.getString("books", "[]");
        getContext().getSharedPreferences(SuggestionWorker.STORE, 0).edit()
            .putString("books", books)
            .putString("heading", call.getString("heading", "Suggested book"))
            .putString("action", call.getString("action", "+ Add to Wishlist")).apply();
        WorkManager manager = WorkManager.getInstance(getContext());
        if ("[]".equals(books)) manager.cancelUniqueWork(SuggestionWorker.STORE);
        else manager.enqueueUniquePeriodicWork(SuggestionWorker.STORE, ExistingPeriodicWorkPolicy.KEEP,
            new PeriodicWorkRequest.Builder(SuggestionWorker.class, 7, TimeUnit.DAYS)
                .setInitialDelay(3, TimeUnit.DAYS).build());
        call.resolve();
    }
}
