package com.bharatrasve.bwiselibrary;

import android.app.Activity;
import android.Manifest;
import android.content.pm.PackageManager;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.journeyapps.barcodescanner.ScanOptions;

@CapacitorPlugin(name = "ShelfScanner", permissions = {
    @com.getcapacitor.annotation.Permission(alias = "camera", strings = { Manifest.permission.CAMERA })
})
public class ShelfScanner extends Plugin {
    @Override @PluginMethod public void requestPermissions(PluginCall call) {
        if (!getContext().getPackageManager().hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) {
            call.resolve();
        } else if (getPermissionState("camera") == PermissionState.GRANTED) {
            checkPermissions(call);
        } else {
            requestPermissionForAlias("camera", call, "cameraPermissionResult");
        }
    }

    @com.getcapacitor.annotation.PermissionCallback
    private void cameraPermissionResult(PluginCall call) {
        checkPermissions(call);
    }

    @PluginMethod public void takeCoverPhoto(PluginCall call) {
        android.content.Intent intent = new android.content.Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE);
        try { startActivityForResult(call, intent, "coverFinished"); }
        catch (Exception e) { call.reject("cameraUnavailable"); }
    }
    @ActivityCallback private void coverFinished(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject response = new JSObject();
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null && result.getData().getExtras() != null) {
            Object photo = result.getData().getExtras().get("data");
            if (photo instanceof android.graphics.Bitmap) {
                java.io.ByteArrayOutputStream bytes = new java.io.ByteArrayOutputStream();
                ((android.graphics.Bitmap) photo).compress(android.graphics.Bitmap.CompressFormat.JPEG, 90, bytes);
                response.put("data", "data:image/jpeg;base64," + android.util.Base64.encodeToString(bytes.toByteArray(), android.util.Base64.NO_WRAP));
            } else { call.reject("cameraUnavailable"); return; }
        }
        call.resolve(response);
    }
    @PluginMethod public void scan(PluginCall call) {
        if ("gallery".equals(call.getString("source"))) {
            android.content.Intent pick = new android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT);
            pick.setType("image/*");
            pick.addCategory(android.content.Intent.CATEGORY_OPENABLE);
            try { startActivityForResult(call, pick, "galleryFinished"); }
            catch (Exception e) { call.reject("galleryUnavailable"); }
            return;
        }
        ScanOptions options = new ScanOptions();
        options.setCaptureActivity(PortraitShelfCapture.class);
        options.setOrientationLocked(false);
        options.setDesiredBarcodeFormats("EAN_13", "CODE_128", "CODE_39");
        options.addExtra("BWISE_TORCH_LABEL", call.getString("torchLabel", "Flashlight"));
        options.addExtra("BWISE_LANGUAGE", call.getString("language", "en"));
        options.setBeepEnabled(false);
        options.setBarcodeImageEnabled(false);
        options.setPrompt("");
        startActivityForResult(call, options.createScanIntent(getContext()), "finished");
    }

    @ActivityCallback private void galleryFinished(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.resolve();
            return;
        }
        android.net.Uri uri = result.getData().getData();
        new Thread(() -> {
            String isbn = PortraitShelfCapture.decodeImage(getContext(), uri);
            if (isbn == null) { call.reject("invalidIsbn"); return; }
            JSObject response = new JSObject();
            response.put("isbn", isbn);
            call.resolve(response);
        }).start();
    }

    @ActivityCallback private void finished(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject response = new JSObject();
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            response.put("isbn", result.getData().getStringExtra("SCAN_RESULT"));
        } else if (result.getData() != null && result.getData().getBooleanExtra("MISSING_CAMERA_PERMISSION", false)) {
            call.reject("cameraUnavailable");
            return;
        }
        call.resolve(response);
    }
}
