# JA BATTLE — Admin Panel Integration Guide

This contract connects the separately developed **JA BATTLE Admin Panel** to the EXACT SAME Firebase project and Firestore database used by the Player App.

## 1. Connection Details
- **Firebase Project ID**: `gen-lang-client-0077296396`
- **Firestore Database ID**: `ai-studio-89a66bda-14ce-421f-9bd6-90a886b3926e` *(CRITICAL: do NOT omit this when calling `getFirestore(app, databaseId)`)*
- **Auth Domain**: `gen-lang-client-0077296396.firebaseapp.com`
- **Storage Bucket**: `gen-lang-client-0077296396.firebasestorage.app`
- **Required Web Config Fields**: `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`, `firestoreDatabaseId`

## 2. Admin Authentication & Privileges
The deployed `firestore.rules` enforce:
```javascript
function isAdmin() {
  return isSignedIn() &&
    request.auth.token.email_verified == true && (
      request.auth.token.email == 'brofacts483@gmail.com' ||
      exists(/databases/$(database)/documents/adminUsers/$(request.auth.uid))
    );
}
```
To add additional admins:
1. Create the user in Firebase Authentication and ensure their email is verified.
2. Add a document at `/adminUsers/{uid}` with `{ uid, email, displayName, createdAt }` using the Firebase Console or Admin SDK.
3. For Cloud Functions / backend scripts, configure Google Cloud Application Default Credentials or a server-side secret manager — **never** embed service account JSON files in frontend bundles.

## 3. Exact Admin Workflows (Synced Live with Player App)

### A. Create / Publish Tournament
Write to `/tournaments/{tournamentId}` with all required keys:
`id`, `title`, `mode` (`Solo|Duo|Squad`), `map` (`Bermuda|Purgatory|Kalahari|Alpine|NeXTerra`), `matchDate`, `matchTime`, `entryFee`, `prizePool`, `totalSlots`, `availableSlots`, `perKillReward`, `status` (`draft|upcoming|registration_open|registration_closed|live|completed|cancelled`), `organizerName`, `createdAt`, `updatedAt`.

### B. Release / Update Room Credentials
Write to `/tournaments/{tournamentId}/roomCredentials/details`:
`{ tournamentId, roomId, roomPassword, releaseAt: Timestamp, note, updatedAt: serverTimestamp() }`.
The Player App listens via `onSnapshot` and automatically reveals credentials only to players with a `'confirmed'` registration `${tournamentId}_${uid}` once `request.time >= releaseAt`.

### C. Approve Deposit Request
Run atomically inside a Firestore transaction (via Cloud Function `approveDeposit` or Admin Panel transaction):
1. Verify `depositRequests/{id}.status == 'pending'`.
2. Update `depositRequests/{id}` to `{ status: 'approved', adminNote, updatedAt: serverTimestamp() }`.
3. Update `wallets/{userId}` (`availableBalance += amount`, `totalDeposited += amount`, `updatedAt`).
4. Sync `users/{userId}.walletBalance = newBalance`.
5. Create immutable `transactions/{txId}` (`type: 'deposit'`, `balanceBefore`, `balanceAfter`, `status: 'completed'`, `referenceId: depositId`).
6. Create `notifications/{notifId}` notifying the player.

### D. Approve / Reject Withdrawal Request
- **Approve**: Verify `availableBalance >= amount`, deduct wallet atomically, write immutable `transactions/{txId}` (`type: 'withdrawal'`), update request to `approved`, write notification.
- **Reject**: Update request to `rejected` with `adminNote`, write notification (do NOT alter balance unless reserved beforehand).

### E. Publish Match Results & Credit Winnings
1. Update `results/{tournamentId}_{userId}` with `position`, `kills`, `killReward`, `placementReward`, `winningAmount`, `outcome`, `verified: true`, `published: true`, `updatedAt`.
2. If `winningAmount > 0`, atomically increment `wallets/{userId}.availableBalance`, `wallets/{userId}.totalWinnings`, `users/{userId}.walletBalance`, `users/{userId}.totalEarnings`, `users/{userId}.totalWins` (if winner), and create immutable `transactions/{txId}` (`type: 'winning'`).
3. Upsert public non-PII standing in `leaderboard/{period}_${userId}` (`period`: `daily`, `weekly`, `monthly`, `overall`).

### F. App Settings, Banners, Announcements, Payment Methods
- Global config: `/appSettings/global` (`currencySymbol`, `whatsappSupportUrl`, `rulesText`, `faqItems`, `minDeposit`, `minWithdrawal`, `allowResultScreenshots`).
- Payment accounts: `/paymentMethods/{id}` (`type`: `deposit|withdrawal|both`).
- Notices: `/announcements/{id}` and `/banners/{id}` (`active: true`).

## 4. Security Rules & Indexes
Deploy the shared `firestore.rules`, `storage.rules`, and `firestore.indexes.json` from this folder so both apps stay locked in sync.
