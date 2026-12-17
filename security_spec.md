# Security Specification & Payload-First Security TDD — BergamoVicina

## 1. Data Invariants
1. **Default-Deny & Verified Users**: All collections deny access by default (`match /{document=**} { allow read, write: if false; }`). Authenticated mutations require `request.auth != null && request.auth.token.email_verified == true`.
2. **Prevent Self-Assigned Admin/Partner Roles**: On `/users/{userId}` creation, `role` MUST equal `'customer'` unless created by an existing Admin (`isAdmin()`). Users can NEVER promote themselves to `'admin'` or modify `role` on update.
3. **Partner Approval Gate**: On `/providers/{providerId}` creation, `status` MUST be `'in_verifica'` or `'registrato'`. Only `isAdmin()` can transition `status` to `'approvato'`, `'attivo'`, `'sospeso'`, or `'rifiutato'`.
4. **PII & IBAN Isolation**: Customer PII (`/users/{userId}/private/{docId}`) and Partner IBAN/VAT (`/providers/{providerId}/private/{docId}`) are readable ONLY by the document owner (`uid`/`ownerUid`) or `isAdmin()`.
5. **Financial Integrity on Bookings**: Customers can create bookings only with `customerUid == request.auth.uid`, `status == 'in_attesa'`, and positive `customerTotal` / `platformGrossRevenue`. Customers cannot alter `customerTotal`, `platformGrossRevenue`, `providerUid`, or `customerUid` after creation. Terminal status `'completato'` or `'cancellato'` locks updates for non-admins.
6. **Admin Bootstrapped & Protected**: Admin check verifies `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` OR (`request.auth.token.email == 'zanottina97@gmail.com' && request.auth.token.email_verified == true`).
7. **Temporal & ID Hardening**: All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars) and all timestamps match `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Admin Registration**: `create /users/attacker1` with `{ uid: "attacker1", role: "admin", ... }` -> **PERMISSION_DENIED**
2. **Privilege Escalation Update**: `update /users/user1` changing `{ role: "admin" }` -> **PERMISSION_DENIED**
3. **Shadow Field Injection**: `create /bookings/b1` with extra ghost key `{ isFree: true }` -> **PERMISSION_DENIED**
4. **Partner Self-Approval**: `create /providers/p1` with `{ status: "attivo" }` -> **PERMISSION_DENIED**
5. **Partner Commission Tampering**: `update /bookings/b1` by partner attempting to alter `platformGrossRevenue` or `customerTotal` -> **PERMISSION_DENIED**
6. **Cross-Customer PII Read**: `get /users/victim/private/info` by another signed-in user -> **PERMISSION_DENIED**
7. **IBAN Theft Attempt**: `get /providers/p1/private/finance` by customer or rival partner -> **PERMISSION_DENIED**
8. **Blanket Booking Scrape**: `list /bookings` without owner/provider/admin ownership match -> **PERMISSION_DENIED**
9. **ID Poisoning**: `create /bookings/<200-char-invalid-id$%>` -> **PERMISSION_DENIED**
10. **Unverified Email Spoof**: Request with matching admin email string but `email_verified: false` -> **PERMISSION_DENIED**
11. **Terminal State Mutability**: Non-admin attempting `update /bookings/b_completed` after `status == 'completato'` -> **PERMISSION_DENIED**
12. **Client Timestamp Forgery**: `create /bookings/b1` with backdated `createdAt` not equal to `request.time` -> **PERMISSION_DENIED**
