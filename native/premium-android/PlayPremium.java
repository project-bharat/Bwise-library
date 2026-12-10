package com.bharatrasve.bwiselibrary;

import android.content.Context;
import com.android.billingclient.api.*;
import java.util.*;
import java.util.concurrent.CompletableFuture;

final class PlayPremium {
    static String setupError(Context context) {
        if (!"true".equals(context.getString(R.string.play_internal_test))) return "billingTestOnly";
        if (Arrays.asList(R.string.play_subscription_id,R.string.play_monthly_id,R.string.play_yearly_id,R.string.play_lifetime_id)
            .stream().anyMatch(id -> context.getString(id).trim().isEmpty())) return "billingProductsMissing";
        if (!"com.android.vending".equals(
            playInstaller(context))) return "billingPlayInstall";
        return "";
    }

    private static String playInstaller(Context context) {
        try {
            if (android.os.Build.VERSION.SDK_INT >= 30)
                return context.getPackageManager().getInstallSourceInfo(context.getPackageName()).getInstallingPackageName();
            return context.getPackageManager().getInstallerPackageName(context.getPackageName());
        } catch (android.content.pm.PackageManager.NameNotFoundException missing) {
            return null;
        }
    }

    static BillingClient client(Context context, PurchasesUpdatedListener listener) {
        return BillingClient.newBuilder(context).setListener(listener)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .build();
    }

    static CompletableFuture<Void> connect(BillingClient client) {
        if (client.isReady()) return CompletableFuture.completedFuture(null);
        CompletableFuture<Void> result = new CompletableFuture<>();
        client.startConnection(new BillingClientStateListener() {
            @Override public void onBillingSetupFinished(BillingResult response) {
                if (ok(response)) result.complete(null);
                else result.completeExceptionally(new IllegalStateException("billingUnavailable"));
            }
            @Override public void onBillingServiceDisconnected() {
                result.completeExceptionally(new IllegalStateException("billingUnavailable"));
            }
        });
        return result;
    }

    static boolean ok(BillingResult response) {
        return response.getResponseCode() == BillingClient.BillingResponseCode.OK;
    }

    static CompletableFuture<List<Purchase>> purchases(BillingClient client, String type) {
        CompletableFuture<List<Purchase>> result = new CompletableFuture<>();
        client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(type).build(),
            (response, items) -> {
                if (ok(response)) result.complete(items);
                else result.completeExceptionally(new IllegalStateException("billingUnavailable"));
            });
        return result;
    }

    static boolean entitled(Context context, Purchase purchase) {
        return purchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED
            && (purchase.getProducts().contains(context.getString(R.string.play_subscription_id)) || purchase.getProducts().contains(context.getString(R.string.play_lifetime_id)));
    }

    static CompletableFuture<Boolean> acknowledge(BillingClient client, Purchase purchase) {
        if (purchase.isAcknowledged()) return CompletableFuture.completedFuture(true);
        CompletableFuture<Boolean> result = new CompletableFuture<>();
        client.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder()
            .setPurchaseToken(purchase.getPurchaseToken()).build(),
            response -> {
                if (ok(response)) result.complete(true);
                else result.completeExceptionally(new IllegalStateException("billingUnavailable"));
            });
        return result;
    }

    static CompletableFuture<String> active(Context context, BillingClient client) {
        if (!setupError(context).isEmpty()) return CompletableFuture.completedFuture("");
        return purchases(client, BillingClient.ProductType.SUBS)
            .thenCombine(purchases(client, BillingClient.ProductType.INAPP), (subscriptions, products) -> {
                List<Purchase> all = new ArrayList<>(subscriptions);
                all.addAll(products);
                return all;
            })
            .thenCompose(items -> {
                List<CompletableFuture<Boolean>> acknowledgements = new ArrayList<>();
                for (Purchase purchase : items) {
                    if (entitled(context,purchase)) acknowledgements.add(acknowledge(client, purchase));
                }
                return CompletableFuture.allOf(acknowledgements.toArray(new CompletableFuture<?>[0]))
                    .thenApply(ignored -> acknowledgements.isEmpty() ? "" : items.stream().anyMatch(purchase ->
                        entitled(context,purchase) && purchase.getProducts().contains(context.getString(R.string.play_lifetime_id))) ? "lifetime" : "subscription");
            });
    }

    static CompletableFuture<List<ProductDetails>> details(BillingClient client, String type, String id) {
        CompletableFuture<List<ProductDetails>> result = new CompletableFuture<>();
        client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(
            Collections.singletonList(QueryProductDetailsParams.Product.newBuilder()
                .setProductType(type).setProductId(id).build())).build(),
            (response, details) -> {
                if (ok(response)) result.complete(details.getProductDetailsList());
                else result.completeExceptionally(new IllegalStateException("billingUnavailable"));
            });
        return result;
    }
}
