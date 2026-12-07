package com.bharatrasve.bwiselibrary;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Build;
import android.util.Base64;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import org.json.JSONArray;
import org.json.JSONObject;

public final class SuggestionWorker extends Worker {
    static final String STORE = "bwise-book-suggestions";
    static final String ACTION = "com.bharatrasve.bwiselibrary.suggested_wishlist";
    private static final int ID = 142389;

    public SuggestionWorker(@NonNull Context context, @NonNull WorkerParameters parameters) {
        super(context, parameters);
    }

    @NonNull @Override public Result doWork() {
        Context context = getApplicationContext();
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            return Result.success();
        var preferences = context.getSharedPreferences(STORE, 0);
        try {
            JSONArray candidates = new JSONArray(preferences.getString("books", "[]"));
            JSONObject book = null;
            var delivered = new java.util.HashSet<>(preferences.getStringSet("shown", java.util.Collections.emptySet()));
            String key = "";
            for (int i = 0; i < candidates.length(); i++) {
                JSONObject candidate = candidates.getJSONObject(i);
                key = candidate.optString("isbn");
                if (key.isEmpty()) key = candidate.optString("lookupId", candidate.optString("title"));
                if (!delivered.contains(key)) { book = candidate; break; }
            }
            if (book == null) return Result.success();
            String heading = preferences.getString("heading", "Suggested book");
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            if (Build.VERSION.SDK_INT >= 26)
                manager.createNotificationChannel(new NotificationChannel(STORE, heading, NotificationManager.IMPORTANCE_DEFAULT));
            Intent launch = new Intent(ACTION).setClass(context, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent open = PendingIntent.getActivity(context, ID, launch,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            String metadata = book.optString("notificationMetadata");
            book.remove("notificationMetadata");
            NotificationCompat.Builder notification = new NotificationCompat.Builder(context, STORE)
                .setSmallIcon(R.drawable.ic_stat_bwise).setColor(0xff183531)
                .setContentTitle(book.getString("title")).setContentText(metadata).setSubText(heading)
                .setContentIntent(open).setAutoCancel(true)
                .addAction(0, preferences.getString("action", "+ Add to Wishlist"), open);
            Bitmap cover = cover(book.optString("coverData"));
            if (cover != null) notification.setLargeIcon(cover)
                .setStyle(new NotificationCompat.BigPictureStyle().bigPicture(cover).setSummaryText(metadata));
            else notification.setStyle(new NotificationCompat.BigTextStyle().bigText(metadata));
            delivered.add(key);
            preferences.edit().putString("deliveredBook", book.toString()).putStringSet("shown", delivered).apply();
            manager.notify(ID, notification.build());
        } catch (Exception invalidBook) {
            return Result.failure();
        }
        return Result.success();
    }

    private static Bitmap cover(String value) {
        int comma = value.indexOf(',');
        if (!value.startsWith("data:image/") || comma < 0 || value.length() > 300000) return null;
        try {
            byte[] bytes = Base64.decode(value.substring(comma + 1), Base64.DEFAULT);
            return BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        } catch (IllegalArgumentException invalidImage) {
            return null;
        }
    }
}
