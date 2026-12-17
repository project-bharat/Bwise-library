package com.bharatrasve.bwiselibrary;

import android.util.Base64;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.math.BigInteger;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.Signature;
import java.security.cert.CertificateFactory;
import java.util.Locale;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

final class ReviewerAccess {
    private static final String REVIEWER_HASH = "e168359376a7cb8b0c16601b9be0f930e1667b6cf75e100267674bc0215625a8";

    private ReviewerAccess() {}

    static boolean matches(String email) {
        try {
            byte[] input = email.trim().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8);
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(input);
            return REVIEWER_HASH.equals(String.format(Locale.ROOT, "%064x", new BigInteger(1, digest)));
        } catch (Exception invalid) {
            return false;
        }
    }

    static long verify(String token, String client, String nonce) throws Exception {
        String[] parts = token.split("\\.", -1);
        if (parts.length != 3) throw new SecurityException("Invalid Google ID token");
        var header = claims(parts[0]);
        var payload = claims(parts[1]);
        long expires = Math.multiplyExact(payload.getLong("exp"), 1000L);
        String issuer = payload.optString("iss");
        if (!"RS256".equals(header.optString("alg"))
                || !("https://accounts.google.com".equals(issuer) || "accounts.google.com".equals(issuer))
                || !client.equals(payload.optString("aud"))
                || !nonce.equals(payload.optString("nonce"))
                || !matches(payload.optString("email"))
                || !payload.optBoolean("email_verified")
                || payload.optString("sub").isEmpty()
                || expires <= System.currentTimeMillis()) {
            throw new SecurityException("Invalid Google reviewer claims");
        }

        var connection = (HttpsURLConnection) new URL("https://www.googleapis.com/oauth2/v1/certs").openConnection();
        connection.setConnectTimeout(8000);
        connection.setReadTimeout(8000);
        connection.setInstanceFollowRedirects(false);
        try (var stream = connection.getInputStream(); var body = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int size;
            while ((size = stream.read(buffer)) != -1) {
                if (body.size() + size > 65536) throw new SecurityException("Invalid Google certificate response");
                body.write(buffer, 0, size);
            }
            var certificates = new JSONObject(new String(body.toByteArray(), StandardCharsets.UTF_8));
            String pem = certificates.getString(header.getString("kid"));
            var certificate = CertificateFactory.getInstance("X.509")
                .generateCertificate(new ByteArrayInputStream(pem.getBytes(StandardCharsets.UTF_8)));
            var signature = Signature.getInstance("SHA256withRSA");
            signature.initVerify(certificate);
            signature.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
            if (!signature.verify(decode(parts[2]))) throw new SecurityException("Invalid Google signature");
            return expires;
        } finally {
            connection.disconnect();
        }
    }

    private static JSONObject claims(String value) throws Exception {
        return new JSONObject(new String(decode(value), StandardCharsets.UTF_8));
    }

    private static byte[] decode(String value) {
        return Base64.decode(value, Base64.URL_SAFE | Base64.NO_WRAP);
    }
}
