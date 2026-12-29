# Security Specification — VibeHub

## 1. Data Invariants
1. **Admin-Only Curation**: Only the verified admin (`lavandung13062007@gmail.com` with `email_verified == true` or a trusted document in `/admins/{uid}`) may create, modify, or delete `/categories` and `/products`.
2. **Public Zero-Barrier Catalog**: `/categories` and `/products` contain zero PII and are publicly readable without login.
3. **One Visit Per Device ID**: A public visitor may increment `products/{productId}.visitCount` by exactly `+1` ONLY in the same atomic batch that creates a new immutable `/products/{productId}/visits/{deviceId}` document whose ID has never existed before.
4. **PII Isolation on Submissions**: `/submissions/{submissionId}` stores `zaloPhone` (PII). Public users may only `create` submissions with `status == 'pending'`. Only admins may `get`, `list`, `update` (status only), or `delete` submissions.
5. **Strict Timestamps & Schema**: All `createdAt` / `updatedAt` timestamps must equal `request.time`. All string fields enforce `size()` bounds and regex patterns synchronized with `firebase-blueprint.json`.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Non-admin creates a category**: `{ "name": "Spam", "type": "app", "order": 1, "createdAt": "SERVER_TIME" }` as anonymous/non-admin.
2. **Non-admin creates a product**: `{ "title": "Hack", "url": "https://evil.test", "type": "app", "categoryId": "app-cong-cu", ... }` as non-admin.
3. **Unverified email spoofing admin**: `auth.token.email == "lavandung13062007@gmail.com"`, `email_verified == false`, attempting to list `/submissions`.
4. **Public reads submissions (PII leak)**: `get` or `list` on `/submissions` without admin auth.
5. **Submission created pre-approved**: `{ "appUrl": "https://ok.test", "zaloPhone": "0912345678", "status": "approved" }`.
6. **Submission shadow field injection**: `{ "appUrl": "https://ok.test", "zaloPhone": "0912345678", "status": "pending", "isVerified": true }`.
7. **Submission invalid Zalo phone**: `{ "appUrl": "https://ok.test", "zaloPhone": "abc", "status": "pending" }`.
8. **Visit count inflation (+100)**: Public `update` on `/products/p1` setting `visitCount: existing + 100`.
9. **Visit count replay without visit doc**: Public `update` on `/products/p1` incrementing `visitCount` by 1 without creating `/visits/{deviceId}` in the same batch.
10. **Duplicate device visit deletion/re-creation**: Public `delete` or `update` on `/products/p1/visits/dev_1`.
11. **Product update tampering title by public**: Public `update` on `/products/p1` changing `title` or `isPinned`.
12. **ID Poisoning**: Creating `/submissions/` with a 500-character invalid ID containing spaces/slashes.
