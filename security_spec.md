# ShopNexa GH — Firestore Security Specification

## 1. Data Invariants
1. Default-deny catch-all (`/{document=**}`) rejects all unmapped paths.
2. Only verified store administrators (`email == "kusimaxwell419@gmail.com"` with `email_verified == true`, OR an existing `/admins/{uid}` document with `email_verified == true`) can create/update/delete `/products`, view/update all `/orders`, or access `/withdrawals`.
3. Every single-document operation (`get`, `create`, `update`, `delete`) enforces `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars).
4. All strings enforce `.size()` bounds; arrays enforce `.size()` bounds and first-element type checks.
5. `createdAt` is strictly validated against `request.time` on create and immutable on update; `updatedAt` equals `request.time` on create and update.
6. Customer orders contain PII (`customerName`, `phone`, `address`, `gpsCode`) and are strictly readable only by the owning verified user (`resource.data.userId == request.auth.uid`) or a verified admin.
7. Orders and Withdrawals cannot be deleted by clients to preserve financial audit history.
8. Every `allow update` begins with `isValid[Entity](incoming())` and uses explicit `affectedKeys().hasOnly(...)` allowlists.

## 2. Adversarial Payloads Checked (Dirty Dozen)
1. Unverified admin email spoof (`email: "kusimaxwell419@gmail.com"`, `email_verified: false`) -> DENIED.
2. Self-promotion into `/admins/{attackerUid}` -> DENIED.
3. Non-admin creating/modifying/deleting `/products/{id}` -> DENIED.
4. Product shadow field injection (`{ ...validProduct, isVerified: true }`) -> DENIED via `hasOnly()`.
5. Oversized product ID (`150` chars) or invalid characters (`../hack`) -> DENIED via `isValidId()`.
6. Negative or zero product price (`priceGhs: -50`) or negative stock -> DENIED.
7. Invalid product image URL scheme (`javascript:alert(1)`) -> DENIED via URL prefix regex.
8. Non-owner reading another customer's `/orders/{orderId}` PII -> DENIED.
9. Unscoped `list` query on `/orders` by regular shopper -> DENIED (`resource.data.userId == request.auth.uid`).
10. Customer forging another user's `userId` on order creation -> DENIED (`incoming().userId == request.auth.uid`).
11. Customer escalating their own order `status` to `Delivered` -> DENIED (admin-only updates).
12. Non-admin reading/creating `/withdrawals/{id}` or deleting a withdrawal record -> DENIED.
