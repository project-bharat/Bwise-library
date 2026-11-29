package com.bharatrasve.bwiselibrary;

import android.content.pm.PackageManager;
import android.view.Gravity;
import android.widget.FrameLayout;
import android.widget.ToggleButton;
import com.journeyapps.barcodescanner.CaptureActivity;
import com.journeyapps.barcodescanner.DecoratedBarcodeView;

public class PortraitShelfCapture extends CaptureActivity {
    @Override protected DecoratedBarcodeView initializeContent() {
        final DecoratedBarcodeView scanner = super.initializeContent();
        scanner.getBarcodeView().setMarginFraction(0.1);
        scanner.getBarcodeView().getCameraSettings().setAutoFocusEnabled(true);
        scanner.getBarcodeView().getCameraSettings().setContinuousFocusEnabled(true);

        if (getPackageManager().hasSystemFeature(PackageManager.FEATURE_CAMERA_FLASH)) {
            final String torchLabel = getIntent().getStringExtra("BWISE_TORCH_LABEL");
            final ToggleButton torch = new ToggleButton(this);
            torch.setTextOn(torchLabel);
            torch.setTextOff(torchLabel);
            torch.setText(torchLabel);
            torch.setOnClickListener(button -> {
                if (torch.isChecked()) scanner.setTorchOn();
                else scanner.setTorchOff();
            });
            scanner.setTorchListener(new DecoratedBarcodeView.TorchListener() {
                @Override public void onTorchOn() { torch.setChecked(true); }
                @Override public void onTorchOff() { torch.setChecked(false); }
            });
            final int margin = Math.round(16 * getResources().getDisplayMetrics().density);
            final FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT,
                    Gravity.TOP | Gravity.END);
            params.setMargins(margin, margin, margin, margin);
            final FrameLayout content = findViewById(android.R.id.content);
            content.addView(torch, params);
        }
        return scanner;
    }
}
