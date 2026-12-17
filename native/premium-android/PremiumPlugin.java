package com.bharatrasve.bwiselibrary;

import android.app.Activity;
import android.content.ComponentName;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.CancellationSignal;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.work.*;
import com.android.billingclient.api.*;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import java.util.*;
import java.util.concurrent.*;

@CapacitorPlugin(name = "LibraryPremium")
public final class PremiumPlugin extends Plugin {
    private static final String WORK = "bwise-drive-backup";
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final Map<String, BillingFlowParams.ProductDetailsParams> offers = new ConcurrentHashMap<>();
    private BillingClient billing;
    private volatile String activePlan = "";
    private static volatile long reviewUntil;
    private long pendingReviewUntil;
    private CompletableFuture<Void> connection;
    private PluginCall pendingPurchase;
    private PluginCall pendingAuthorization;
    private String authorizingAccount;
    private String displayName, photo;
    private ActivityResultLauncher<IntentSenderRequest> authorizationLauncher;

    private PluginCall pendingAdult;
    private ActivityResultLauncher<android.content.Intent> adultLauncher;

    @SuppressWarnings("deprecation")
    @PluginMethod public void verifyDeviceOwner(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (pendingAdult != null || adultLauncher == null) { call.reject("busy"); return; }
            try {
                android.app.KeyguardManager km = getContext().getSystemService(android.app.KeyguardManager.class);
                android.content.Intent intent = km.createConfirmDeviceCredentialIntent("Bwise Library", "Parent or guardian");
                if (intent == null) { call.reject("screenLockRequired"); return; }
                pendingAdult = call;
                adultLauncher.launch(intent);
            } catch (Exception e) { pendingAdult = null; call.reject("unavailable"); }
        });
    }

    @PluginMethod public void pauseForFamilyShelf(PluginCall call) {
        reviewUntil = 0;
        WorkManager work = WorkManager.getInstance(getContext());
        work.cancelUniqueWork(WORK);
        work.cancelUniqueWork(SuggestionWorker.STORE);
        DriveBackup.prefs(getContext()).edit().putBoolean("auto", false).apply();
        call.resolve();
    }

    @Override public void load() {
        getActivity().runOnUiThread(() -> adultLauncher = getActivity().getActivityResultRegistry()
            .register("bwise-owner", new ActivityResultContracts.StartActivityForResult(), result -> {
                PluginCall call = pendingAdult;
                pendingAdult = null;
                if (call == null) return;
                if (result.getResultCode() == Activity.RESULT_OK) call.resolve();
                else call.reject("cancelled");
            }));
        billing = PlayPremium.client(getContext(), this::purchaseFinished);
        getActivity().runOnUiThread(() -> authorizationLauncher = getActivity().getActivityResultRegistry()
            .register("bwise-drive-authorization", new ActivityResultContracts.StartIntentSenderForResult(), result -> {
                PluginCall call = pendingAuthorization;
                pendingAuthorization = null;
                if (call == null) return;
                if (result.getResultCode() != Activity.RESULT_OK) {
                    call.reject("cancelled");
                    return;
                }
                try {
                    completeLink(call, authorizingAccount,
                        Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(result.getData()));
                } catch (Exception failure) {
                    call.reject("reconnect");
                }
            }));
    }

    private synchronized CompletableFuture<Void> ready() {
        if (billing.isReady()) return CompletableFuture.completedFuture(null);
        if (connection == null || connection.isDone()) connection = PlayPremium.connect(billing);
        return timed(connection);
    }

    private static <T> CompletableFuture<T> timed(CompletableFuture<T> future) {
        android.os.Handler handler = new android.os.Handler(android.os.Looper.getMainLooper());
        Runnable timeout = () -> future.completeExceptionally(new TimeoutException());
        handler.postDelayed(timeout, 30000);
        future.whenComplete((result, failure) -> handler.removeCallbacks(timeout));
        return future;
    }

    static boolean validReviewSession(String account) {
        return reviewUntil > System.currentTimeMillis() && ReviewerAccess.matches(account);
    }

    private boolean hasReviewAccess() {
        return validReviewSession(DriveBackup.prefs(getContext()).getString("account", ""));
    }

    private CompletableFuture<Boolean> active() {
        if (hasReviewAccess()) {
            activePlan = "review";
            return CompletableFuture.completedFuture(true);
        }
        if (!PlayPremium.setupError(getContext()).isEmpty()) {
            activePlan = "";
            return CompletableFuture.completedFuture(false);
        }
        return timed(ready().thenCompose(ignored -> PlayPremium.active(getContext(),billing))).thenApply(plan -> {
            activePlan = plan;
            return !plan.isEmpty();
        });
    }

    private JSObject state(boolean pro) {
        updateLauncherIcon(pro);
        var settings = DriveBackup.prefs(getContext());
        return new JSObject().put("pro", pro).put("plan", pro ? activePlan : "").put("billingSetup",PlayPremium.setupError(getContext())).put("account", settings.getString("account", ""))
            .put("name", settings.getString("name", "")).put("photo", settings.getString("photo", ""))
            .put("reviewer", hasReviewAccess()).put("auto", settings.getBoolean("auto", false)).put("synced", settings.getLong("synced", 0))
            .put("error", settings.getString("error", ""));
    }

    private synchronized void updateLauncherIcon(boolean pro) {
        var context = getContext();
        var prefs = context.getSharedPreferences("launcher", 0);
        prefs.edit().putBoolean("premiumIcon", pro).apply();
        try {
            LibraryShortcuts.refresh(context, pro, prefs.getString("language", "en"));
        } catch (RuntimeException failure) {
            android.util.Log.w("LibraryPremium", "Launcher update deferred", failure);
        }
    }

    @PluginMethod public void setShortcutLanguage(PluginCall call) {
        var prefs = getContext().getSharedPreferences("launcher", 0);
        String language = call.getString("language", "en");
        prefs.edit().putString("language", language).apply();
        try {
            LibraryShortcuts.refresh(getContext(), prefs.getBoolean("premiumIcon", false), language);
            call.resolve();
        } catch (RuntimeException failure) {
            call.reject("shortcutUnavailable", failure);
        }
    }

    @PluginMethod public void status(PluginCall call) {
        active().whenComplete((pro, failure) -> {
            if (failure != null) call.reject("billingUnavailable");
            else call.resolve(state(pro));
        });
    }

    @PluginMethod public void products(PluginCall call) {
        String setup = PlayPremium.setupError(getContext());
        if (!setup.isEmpty()) { call.reject(setup); return; }
        timed(ready().thenCompose(ignored -> PlayPremium.details(billing, BillingClient.ProductType.SUBS, getContext().getString(R.string.play_subscription_id))
            .thenCombine(PlayPremium.details(billing, BillingClient.ProductType.INAPP, getContext().getString(R.string.play_lifetime_id)),
                (subscriptions, lifetime) -> {
                    JSObject products = new JSObject();
                    offers.clear();
                    for (ProductDetails details : subscriptions) {
                        var subscriptionOffers = details.getSubscriptionOfferDetails();
                        if (subscriptionOffers == null) continue;
                        for (var offer : subscriptionOffers) {
                            String base = offer.getBasePlanId();
                            String key = base.equals(getContext().getString(R.string.play_monthly_id)) ? "monthly" :
                                base.equals(getContext().getString(R.string.play_yearly_id)) ? "yearly" : "";
                            if (offer.getOfferId() != null || key.isEmpty()) continue;
                            var prices = offer.getPricingPhases().getPricingPhaseList();
                            if (prices.size() != 1) continue;
                            var price = prices.get(0);
                            if (price.getRecurrenceMode() != ProductDetails.RecurrenceMode.INFINITE_RECURRING
                                || !(key.equals("monthly") ? "P1M" : "P1Y").equals(price.getBillingPeriod())) continue;
                            offers.put(key, BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(details)
                                .setOfferToken(offer.getOfferToken()).build());
                            products.put(key, new JSObject().put("price", price.getFormattedPrice())
                                .put("micros", price.getPriceAmountMicros()).put("currency", price.getPriceCurrencyCode()));
                        }
                    }
                    for (ProductDetails details : lifetime) {
                        var price = details.getOneTimePurchaseOfferDetails();
                        if (price == null) continue;
                        var offer = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(details);
                        if (price.getOfferToken() != null) offer.setOfferToken(price.getOfferToken());
                        offers.put("lifetime", offer.build());
                        products.put("lifetime", new JSObject().put("price", price.getFormattedPrice()));
                    }
                    return products;
                }))).whenComplete((products, failure) -> {
                    if (failure != null) call.reject("billingUnavailable");
                    else call.resolve(products);
                });
    }

    @PluginMethod public void buy(PluginCall call) {
        String setup = PlayPremium.setupError(getContext());
        if (!setup.isEmpty()) { call.reject(setup); return; }
        getActivity().runOnUiThread(() -> {
            var offer = offers.get(call.getString("plan", ""));
            if (pendingPurchase != null || offer == null || !billing.isReady()) {
                call.reject("billingUnavailable");
                return;
            }
            pendingPurchase = call;
            var response = billing.launchBillingFlow(getActivity(), BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(offer)).build());
            if (!PlayPremium.ok(response)) {
                pendingPurchase = null;
                if (response.getResponseCode() == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) status(call);
                else call.reject("billingUnavailable");
            }
        });
    }

    private void purchaseFinished(BillingResult response, List<Purchase> purchases) {
        PluginCall call = pendingPurchase;
        pendingPurchase = null;
        if (call == null) return;
        if (response.getResponseCode() == BillingClient.BillingResponseCode.USER_CANCELED) {
            call.reject("cancelled");
        } else if (response.getResponseCode() == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            status(call);
        } else if (!PlayPremium.ok(response)) {
            call.reject("billingUnavailable");
        } else if (purchases != null && purchases.stream().anyMatch(p -> p.getPurchaseState() == Purchase.PurchaseState.PENDING)
            && purchases.stream().noneMatch(purchase -> PlayPremium.entitled(getContext(),purchase))) {
            call.reject("pending");
        } else {
            status(call);
        }
    }

    @PluginMethod public void clearReviewerAccess(PluginCall call) {
        reviewUntil = 0;
        call.resolve();
    }

    @PluginMethod public void link(PluginCall call) {
        if (getContext().getString(R.string.default_web_client_id).trim().isEmpty()) { call.reject("googleSetup"); return; }
        boolean reviewer = Boolean.TRUE.equals(call.getBoolean("reviewer", false));
        (reviewer ? CompletableFuture.completedFuture(true) : active()).whenComplete((pro, failure) -> {
            if (failure != null || !pro) {
                call.reject(failure != null ? "billingUnavailable" : "requiresPro");
                return;
            }
            getActivity().runOnUiThread(() -> {
                String client = getContext().getString(R.string.default_web_client_id).trim();
                if (client.isEmpty()) {
                    call.reject("googleSetup");
                    return;
                }
                if (pendingAuthorization != null || authorizationLauncher == null) {
                    call.reject("reconnect");
                    return;
                }
                pendingAuthorization = call;
                pendingReviewUntil = 0;
                String nonce = UUID.randomUUID().toString();
                var option = new GetSignInWithGoogleOption.Builder(client);
                if (reviewer) option.setNonce(nonce);
                var request = new GetCredentialRequest.Builder().addCredentialOption(
                    option.build()).build();
                CredentialManager.create(getContext()).getCredentialAsync(getActivity(), request,
                    new CancellationSignal(), androidx.core.content.ContextCompat.getMainExecutor(getActivity()),
                    new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                        @Override public void onResult(GetCredentialResponse response) {
                            try {
                                var identity = GoogleIdTokenCredential.createFrom(response.getCredential().getData());
                                String account = identity.getId();
                                if (!reviewer) {
                                    authorizeDrive(call, identity);
                                    return;
                                }
                                if (!ReviewerAccess.matches(account)) {
                                    pendingAuthorization = null;
                                    call.reject("requiresPro");
                                    return;
                                }
                                io.execute(() -> {
                                    try {
                                        long expires = ReviewerAccess.verify(identity.getIdToken(), client, nonce);
                                        getActivity().runOnUiThread(() -> {
                                            if (pendingAuthorization != call) return;
                                            pendingReviewUntil = expires;
                                            authorizeDrive(call, identity);
                                        });
                                    } catch (Exception invalid) {
                                        getActivity().runOnUiThread(() -> {
                                            if (pendingAuthorization == call) pendingAuthorization = null;
                                            call.reject("reconnect");
                                        });
                                    }
                                });
                            } catch (Exception invalid) {
                                pendingAuthorization = null;
                                call.reject("reconnect");
                            }
                        }
                        @Override public void onError(GetCredentialException error) {
                            pendingAuthorization = null;
                            call.reject(error instanceof androidx.credentials.exceptions.GetCredentialCancellationException ? "cancelled" : "reconnect");
                        }
                    });
            });
        });
    }

    private void authorizeDrive(PluginCall call, GoogleIdTokenCredential identity) {
        String account = identity.getId();
        displayName = identity.getDisplayName();
        photo = identity.getProfilePictureUri() == null ? null : identity.getProfilePictureUri().toString();
        authorizingAccount = account;
        Identity.getAuthorizationClient(getActivity()).authorize(DriveBackup.request(account))
            .addOnSuccessListener(getActivity(), result -> {
                if (result.hasResolution() && result.getPendingIntent() != null) {
                    try {
                        authorizationLauncher.launch(new IntentSenderRequest.Builder(result.getPendingIntent()).build());
                    } catch (RuntimeException invalid) {
                        pendingAuthorization = null;
                        call.reject("reconnect");
                    }
                } else {
                    pendingAuthorization = null;
                    completeLink(call, account, result);
                }
            }).addOnFailureListener(getActivity(), error -> {
                pendingAuthorization = null;
                call.reject("reconnect");
            });
    }

    private void completeLink(PluginCall call, String account, AuthorizationResult result) {
        if (result.getAccessToken() == null || account == null || account.isEmpty()) {
            call.reject("reconnect");
            return;
        }
        long expires = pendingReviewUntil;
        pendingReviewUntil = 0;
        if (expires != 0 && expires <= System.currentTimeMillis()) {
            call.reject("reconnect");
            return;
        }
        io.execute(() -> {
            synchronized (DriveBackup.LOCK) {
                if (expires > System.currentTimeMillis() && ReviewerAccess.matches(account)) {
                    reviewUntil = expires;
                    activePlan = "review";
                }
                var settings = DriveBackup.prefs(getContext());
                if (!account.equals(settings.getString("account", ""))) {
                    WorkManager.getInstance(getContext()).cancelUniqueWork(WORK);
                    settings.edit().clear().putString("account", account).commit();
                } else {
                    settings.edit().remove("error").apply();
                }
            }
            DriveBackup.prefs(getContext()).edit().putString("name", displayName).putString("photo", photo).apply();
            call.resolve(state(true));
        });
    }

    private interface CloudAction { void run(String account) throws Exception; }

    private void withCloud(PluginCall call, CloudAction action) {
        if (getContext().getString(R.string.default_web_client_id).trim().isEmpty()) { call.reject("googleSetup"); return; }
        active().whenComplete((pro, failure) -> {
            if (failure != null || !pro) {
                call.reject(failure != null ? "billingUnavailable" : "requiresPro");
                return;
            }
            io.execute(() -> {
                String account = DriveBackup.prefs(getContext()).getString("account", "");
                if (account.isEmpty()) { call.reject("reconnect"); return; }
                try { action.run(account); }
                catch (Exception error) {
                    String code = error.getMessage();
                    if (Arrays.asList("backupConflict", "noBackup", "reconnect", "tooLarge", "invalidBackup").contains(code == null ? "" : code)) {
                        if ("backupConflict".equals(code) || "reconnect".equals(code)) {
                            DriveBackup.prefs(getContext()).edit().putString("error", code).apply();
                        }
                        call.reject(code);
                    } else call.reject("driveUnavailable");
                }
            });
        });
    }

    @PluginMethod public void autoBackup(PluginCall call) {

        withCloud(call, account -> {
            boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
            WorkManager work = WorkManager.getInstance(getContext());
            DriveBackup.prefs(getContext()).edit().putBoolean("auto", enabled).commit();
            if (enabled) {
                var constraints = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
                work.enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP,
                    new PeriodicWorkRequest.Builder(DriveBackupWorker.class, 12, TimeUnit.HOURS)
                        .setConstraints(constraints).build()).getResult().get(15, TimeUnit.SECONDS);
            } else {
                work.cancelUniqueWork(WORK);
            }
            call.resolve(state(true));
        });
    }

    @PluginMethod public void backupNow(PluginCall call) {
        withCloud(call, account -> {
            DriveBackup.upload(getContext(), account);
            call.resolve(state(true));
        });
    }

    @PluginMethod public void cloudBackup(PluginCall call) {
        withCloud(call, account -> call.resolve(new JSObject()
            .put("backup", DriveBackup.download(getContext(), account)).put("account", account)));
    }

    @PluginMethod public void restored(PluginCall call) {
        withCloud(call, account -> {
            synchronized (DriveBackup.LOCK) {
                if (!account.equals(call.getString("account"))) { call.reject("reconnect"); return; }
                var settings = DriveBackup.prefs(getContext());
                settings.edit().putString("version", call.getString("version"))
                    .putString("hash", DriveBackup.hash(call.getString("serialized")))
                    .putLong("synced", System.currentTimeMillis()).remove("error").commit();
                call.resolve(state(true));
            }
        });
    }

    @PluginMethod public void unlink(PluginCall call) {
        reviewUntil = 0;
        io.execute(() -> {
            synchronized (DriveBackup.LOCK) {
                WorkManager.getInstance(getContext()).cancelUniqueWork(WORK);
                DriveBackup.prefs(getContext()).edit().clear().commit();
            }
            call.resolve();
        });
    }

    @Override protected void handleOnDestroy() {
        if (authorizationLauncher != null) authorizationLauncher.unregister();
        if (billing != null) billing.endConnection();
        io.shutdown();
    }
}
