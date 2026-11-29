package com.bharatrasve.bwiselibrary;

import android.graphics.Color;
import android.os.Build;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import java.util.Locale;

final class EdgeLayout {
    private EdgeLayout() {}

    static void install(BridgeActivity activity) {
        Window window = activity.getWindow();
        View decor = window.getDecorView();
        WebView webView = activity.getBridge().getWebView();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        if (Build.VERSION.SDK_INT >= 29) {
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
        }

        // Supply matching CSS insets even on WebView versions without usable safe-area env values.
        int bars = WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout();
        int ime = WindowInsetsCompat.Type.ime();
        ViewCompat.setOnApplyWindowInsetsListener(decor, (view, insets) -> {
            Insets keyboard = insets.getInsets(ime);
            boolean keyboardVisible = insets.isVisible(ime);
            int keyboardHeight = keyboardVisible ? keyboard.bottom : 0;
            if (view.getPaddingBottom() != keyboardHeight) view.setPadding(0, 0, 0, keyboardHeight);
            Insets safe = insets.getInsets(bars);
            applyCss(webView, safe, keyboardVisible);
            // The decor already resizes for the keyboard. The page handles the system bars.
            return new WindowInsetsCompat.Builder(insets).setInsets(bars | ime, Insets.NONE).build();
        });
        activity.getBridge().addWebViewListener(new WebViewListener() {
            @Override public void onPageCommitVisible(WebView view, String url) {
                ViewCompat.requestApplyInsets(decor);
            }
        });
        ViewCompat.requestApplyInsets(decor);
    }

    private static void applyCss(WebView view, Insets safe, boolean keyboardVisible) {
        float density = view.getResources().getDisplayMetrics().density;
        String script = String.format(Locale.US,
            "if (document.documentElement) {" +
            "const style = document.documentElement.style;" +
            "style.setProperty('--bwise-inset-top', '%.2fpx');" +
            "style.setProperty('--bwise-inset-right', '%.2fpx');" +
            "style.setProperty('--bwise-inset-bottom', '%.2fpx');" +
            "style.setProperty('--bwise-inset-left', '%.2fpx');}",
            safe.top / density, safe.right / density, keyboardVisible ? 0f : safe.bottom / density, safe.left / density);
        view.evaluateJavascript(script, null);
    }
}
