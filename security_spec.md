# Firestore Security Specification — Vice City Archives

## 1. Data Invariants
1. **Default-Deny Catch-All**: Any collection or document path not explicitly declared (`archive`, `clubProfiles`, `fullTables`, `cupTournaments`, `admins`) is unconditionally denied for both read and write.
2. **Public Read-Only Sports Data, Zero PII**: Public visitors can read only league records explicitly flagged `isPublic == true` (no user emails, phone numbers, addresses, or auth profiles are stored in public collections).
3. **Verified Admin-Only Writes**: Every `create`, `update`, and `delete` operation on league collections requires an authenticated user with `request.auth.token.email_verified == true` who is either the bootstrapped owner (`benjaminclaveiii@gmail.com`) or has an existing `/admins/{uid}` record.
4. **No Self-Assigned Privileges**: Client writes to `/admins/{adminUid}` are unconditionally denied (`allow write: if false`).
5. **Immutable Ownership & Temporal Integrity**: `ownerUid` and `createdAt` must match `request.auth.uid` and `request.time` on `create`, and must remain strictly unchanged on `update`. `updatedAt` must always equal `request.time`.
6. **Strict Schema & Size Bounds**: Every document enforces exact `hasAll` / `hasOnly` key allowlists, bounded string lengths, regex-validated IDs and hex colors, and bounded array/map sizes.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Anonymous visitor attempts `setDoc(/archive/main, ...)` -> `PERMISSION_DENIED`.
2. **Non-Admin Authenticated Write**: Signed-in non-owner Google user attempts `updateDoc(/archive/main, ...)` -> `PERMISSION_DENIED`.
3. **Email Spoofing (Unverified Email)**: Token carries owner email with `email_verified: false` -> `PERMISSION_DENIED`.
4. **Self-Assigned Admin Escalation**: Attacker attempts `setDoc(/admins/{uid}, { role: 'admin' })` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: Admin sends `{ ..., isVerified: true, secretFlag: 1 }` to `/archive/main` -> `PERMISSION_DENIED` (`hasOnly` rejection).
6. **Identity Spoofing on Create**: Admin creates `/clubProfiles/VICE_FC` with `ownerUid: "someone-else"` -> `PERMISSION_DENIED`.
7. **Immutable Field Tampering on Update**: Admin updates `/fullTables/premier_0` changing `createdAt` or `ownerUid` -> `PERMISSION_DENIED`.
8. **Backdated Client Timestamp**: Admin writes `updatedAt: new Date('2020-01-01')` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
9. **ID Poisoning Attack**: Admin attempts to create `/clubProfiles/../../evil?id=...` or a 200-char ID -> `PERMISSION_DENIED` (`isValidId` regex + length guard).
10. **Denial-of-Wallet Oversized String / Array**: Admin attempts to write `clubsData` with 300 clubs or `customImage` > 300,000 bytes -> `PERMISSION_DENIED`.
11. **Value Poisoning on Allowed Key**: Admin updates `primaryColor` on `/clubProfiles/VICE_FC` to `"not-a-hex"` or a boolean -> `PERMISSION_DENIED` (`isValidClubProfile` regex/type check).
12. **Unscoped List Query / Private Document Scraping**: Visitor runs a `list` query without `where('isPublic', '==', true)` or tries to list `/admins` -> `PERMISSION_DENIED`.
