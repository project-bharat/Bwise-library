package com.bharatrasve.bwiselibrary;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

/** Launchers start each shortcut as its own action, even when the library task exists. */
public class ShortcutActivity extends Activity {
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        Uri destination = getIntent().getData();
        if (destination != null && ("bwise://new-book".equals(destination.toString()) ||
                "bwise://wishlist-book".equals(destination.toString()) || "bwise://scan-isbn".equals(destination.toString()))) {
            Intent open = new Intent(Intent.ACTION_VIEW, destination, this, MainActivity.class);
            open.putExtra("bwise_request", java.util.UUID.randomUUID().toString());
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(open);
        }
        finish();
    }
}
