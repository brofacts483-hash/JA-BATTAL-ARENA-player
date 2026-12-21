# MASTER PRD & DEVELOPMENT PROMPT
# PROJECT: JA BATTLE — ADMIN PANEL (Connected to Shared Player App Firebase)

You are a senior full-stack developer, UI/UX designer, and Firebase architect.
Build a complete, production-ready **JA BATTLE Admin Panel** that connects directly to the **EXACT SAME Firebase project and named Firestore database** as the existing **JA BATTLE Player App**.

Everything created, updated, approved, or published in this Admin Panel must sync in real time with the Player App.

---

## 1. EXACT FIREBASE CONNECTION DATA (SHARED PROJECT)

Use this exact Firebase Web App configuration — **do NOT create a new Firebase project and do NOT omit `firestoreDatabaseId`**:

```json
{
  "projectId": "gen-lang-client-0077296396",
  "appId": "1:742715085071:web:fcd88d20f82422c3aa2e7a",
  "apiKey": "AIzaSyAHP1qyKXNOWTLxROGrFS6W3Uw9e59MreQ",
  "authDomain": "gen-lang-client-0077296396.firebaseapp.com",
  "firestoreDatabaseId": "ai-studio-89a66bda-14ce-421f-9bd6-90a886b3926e",
  "storageBucket": "gen-lang-client-0077296396.firebasestorage.app",
  "messagingSenderId": "742715085071",
  "measurementId": "",
  "oAuthClientId": "742715085071-09bb89rfp145t7usigaklrj7e5ua6q4a.apps.googleusercontent.com",
  "recaptchaSiteKey": ""
}
```

### Critical Initialization Rule
```ts
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from './firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId); // CRITICAL: named DB, NOT (default)
export const auth = getAuth(app);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
```

### Security Rules Warning
- Do NOT overwrite, weaken, or replace the deployed `firestore.rules` or `storage.rules` from the Player App.
- Never place Firebase Admin SDK private keys or service account JSON files in frontend code.
- If calling Cloud Functions, target `DATABASE_ID = "ai-studio-89a66bda-14ce-421f-9bd6-90a886b3926e"`.

---

## 2. ADMIN AUTHENTICATION & ACCESS CONTROL

The live `firestore.rules` enforce verified admin access:
```javascript
function isAdmin() {
  return isSignedIn() &&
    request.auth.token.email_verified == true && (
      request.auth.token.email == 'brofacts483@gmail.com' ||
      exists(/databases/$(database)/documents/adminUsers/$(request.auth.uid))
    );
}
```

Implement:
- Google Sign-In (`signInWithPopup`) as the primary admin login method.
- Bootstrapped Admin Email: **`brofacts483@gmail.com`** (must be email-verified).
- Additional admins are verified via documents in `/adminUsers/{uid}` (`{ uid, email, displayName?, permissions?, createdAt }`).
- Gate the entire Admin Panel UI behind auth readiness + admin verification; show a clean "Access Denied" screen if a signed-in user is not a verified admin.
- Remember: UI gating is convenience only — `firestore.rules` enforce all security server-side.

---

## 3. SHARED FIRESTORE COLLECTIONS & EXACT FIELD SCHEMAS

**Strict validation rules apply on every write.** Document IDs must match `^[a-zA-Z0-9_\-]+$` (max 128 chars; composite IDs max 256 chars). All `createdAt` / `updatedAt` timestamps must use `serverTimestamp()`. Never send extra/undeclared keys.

### A. `tournaments/{tournamentId}` (Public Catalog — NO Room Passwords Here!)
Required keys:
- `id`: string (must match doc ID)
- `title`: string (3–120 chars)
- `mode`: `"Solo" | "Duo" | "Squad"`
- `map`: `"Bermuda" | "Purgatory" | "Kalahari" | "Alpine" | "NeXTerra"`
- `matchDate`: string (e.g. `"Today"` or `"2026-12-14"`)
- `matchTime`: string (e.g. `"8:30 PM PKT"`)
- `entryFee`: number (`>= 0`)
- `prizePool`: number (`>= 0`)
- `totalSlots`: integer (`2–200`)
- `availableSlots`: integer (`0 <= availableSlots <= totalSlots`)
- `perKillReward`: number (`>= 0`)
- `status`: `"draft" | "upcoming" | "registration_open" | "registration_closed" | "live" | "completed" | "cancelled"`
- `organizerName`: string (1–80 chars)
- `createdAt`: Timestamp (`serverTimestamp()` on create; immutable on update)
- `updatedAt`: Timestamp (`serverTimestamp()`)

Optional keys:
- `imageUrl`: string (max 500)
- `matchTimestamp`: Timestamp
- `rules`: string (max 4000)
- `roomReleaseAt`: Timestamp
- `roomReleased`: boolean
- `cancelDeadlineMinutes`: integer (`>= 0`)
- `tournamentType`: `"standard" | "survivor" | "kill_rush"` (use `"survivor"` for Survivor placement tournaments)
- `positionRewards`: array of `{ position: number, reward: number }` (1st–9th+ position holder rewards, max 20 entries; e.g. `[{ position: 1, reward: 1500 }, { position: 2, reward: 1000 }, ..., { position: 9, reward: 200 }]`) — a map `{ "1": 1500, ..., "9": 200 }` is also accepted by the Player App and rules.

### B. `tournaments/{tournamentId}/roomCredentials/details` (Protected Subcollection)
Exact allowed keys (doc ID **MUST** be `details`):
- `tournamentId`: string (must match parent `{tournamentId}`)
- `roomId`: string (1–40 chars)
- `roomPassword`: string (1–40 chars)
- `releaseAt`: Timestamp (when players are allowed to view credentials)
- `note`: string (optional, max 300)
- `updatedAt`: Timestamp (`serverTimestamp()`)

How the Player App reads it:
- Real-time `onSnapshot` listener. Firestore rules automatically reveal credentials **only** to confirmed registered players (`registrations/{tournamentId}_{uid}.status == 'confirmed'`) when `request.time >= releaseAt`.

### C. `users/{uid}` (Private Player Profiles)
- Fields: `uid`, `fullName`, `username`, `email`, `phoneNumber?`, `freeFireUid?`, `freeFireIgn?`, `photoUrl?`, `fcmToken?`, `role` (`"player"|"admin"`), `accountStatus` (`"active"|"suspended"|"banned"`), `banReason?` (string, max 500), `bannedAt?` (Timestamp), `badges?` (array of up to 12 strings, 1–30 chars each; admin-write only), `walletBalance`, `totalMatches`, `totalWins`, `totalEarnings`, `createdAt`, `updatedAt`.
- Supported preset badges: `"V Badge"` (Golden Crowned V emblem; `"v_badge"`, `"v-badge"`, `"v"` matched case-insensitively), `"Pro Badge"` (Golden Crowned PRO emblem; `"pro_badge"`, `"pro-badge"`, `"pro"` matched case-insensitively), `"Champion"`, `"Top Fragger"`, `"MVP"`, `"Survivor"`, `"Verified Pro"`, `"Kill Rush King"`, `"Rising Star"`, `"Squad Captain"`, `"VIP"`, `"Fair Play"`, plus any custom string badge. When `"V Badge"` or `"Pro Badge"` is awarded, the player app automatically displays their custom golden emblems on separate corners of the player's avatar, beside their name/IGN, and in Badges & Achievements.
- Admin can list players, search by Free Fire UID/IGN/email/badge name, award/edit/remove `badges` (optionally sending a `notifications/{id}` doc with `userId: uid`, `type: "general"` or `"system"`, title `"New Badge Awarded!"` / `"New Badges Awarded!"`), block/unblock (`accountStatus`), attach optional `banReason` + `bannedAt`, and view stats.
- Setting `accountStatus` to `"banned"` or `"suspended"` immediately displays a full-screen Account Banned / Suspended interface on the player's screen in real time (showing `banReason`, `bannedAt`, appeal ticket submission, support links, and Sign Out). Switching `accountStatus` back to `"active"` automatically restores full access.

### D. `registrations/{tournamentId}_{uid}` (Deterministic Composite ID)
- Fields: `id`, `tournamentId`, `userId`, `tournamentTitle`, `playerIgn?`, `playerFfUid?`, `mode`, `teamId?`, `teamName?`, `teammates?` (array max 4 objects: `{ name, freeFireUid, freeFireIgn }`), `entryFee`, `paymentStatus` (`"free"|"paid"|"refunded"`), `status` (`"confirmed"|"cancelled"|"completed"`), `registeredAt`, `updatedAt`.
- Admin can inspect participant rosters per tournament, view Duo/Squad teammates, and export participant lists.

### E. `wallets/{uid}` & `transactions/{txId}` (Financial Ledger)
- `wallets/{uid}`: `userId`, `availableBalance`, `totalDeposited`, `totalWithdrawn`, `totalWinnings`, `totalSpent`, `currency` (`"PKR"`), `updatedAt`.
- `transactions/{txId}` (immutable — create only, never update/delete): `id`, `userId`, `type` (`"deposit"|"withdrawal"|"entry_fee"|"winning"|"refund"`), `amount`, `balanceBefore`, `balanceAfter`, `status` (`"completed"|"pending"|"reversed"`), `referenceId?`, `description`, `createdAt`.
- Always update `wallets/{uid}` AND `users/{uid}.walletBalance` AND insert a `transactions/{txId}` entry **inside a single atomic Firestore `runTransaction`**.

### F. `depositRequests/{requestId}` & `usedTransactionIds/{trxKey}`
- Fields: `id`, `userId`, `userName`, `methodId`, `methodName`, `amount`, `transactionId`, `trxKey?` (uppercase alphanumeric normalized TRX ID), `senderAccount?`, `screenshotUrl?`, `status` (`"pending"|"approved"|"rejected"`), `adminNote?`, `createdAt`, `updatedAt`.
- **Duplicate TRX prevention**: Every deposit atomically reserves `usedTransactionIds/{trxKey}` (`{ id, transactionId, depositRequestId, userId, createdAt }`). Firestore rules strictly block reusing any existing `trxKey` across all players.
- Admin can only transition `status` when `existing.status == 'pending'`. `userId`, `amount`, and `createdAt` are immutable.
- **Approve workflow (atomic transaction)**: update request to `approved`, increment `wallets/{userId}.availableBalance` & `totalDeposited`, sync `users/{userId}.walletBalance`, create immutable `transactions/{txId}` (`type: "deposit"`), write `notifications/{notifId}`, write `auditLogs/{logId}`.
- **Reject workflow**: update request to `rejected` with `adminNote`, notify player, write `auditLogs/{logId}` (do NOT delete `usedTransactionIds/{trxKey}` unless you explicitly want to allow that TRX ID to be resubmitted).

### G. `withdrawalRequests/{requestId}`
- Fields: `id`, `userId`, `userName`, `methodId`, `methodName`, `amount`, `accountTitle`, `accountNumber`, `status` (`"pending"|"approved"|"rejected"`), `adminNote?`, `createdAt`, `updatedAt`.
- **Instant Debit on Submit**: When a player submits a withdrawal request, the Player App atomically deducts `amount` from `wallets/{userId}.availableBalance`, increments `totalWithdrawn`, sets `lastWithdrawalId: requestId`, syncs `users/{userId}.walletBalance`, and creates an immutable `transactions/wd_{requestId}` (`type: "withdrawal"`, `status: "pending"`).
- **Approve workflow**: Do **NOT** deduct the balance again (already debited on submit). Update `withdrawalRequests/{requestId}` to `approved` (with optional `adminNote`), notify player, write `auditLogs/{logId}`.
- **Reject workflow (atomic transaction)**: Update request to `rejected` with `adminNote`, **refund** `amount` back to `wallets/{userId}.availableBalance`, decrement `totalWithdrawn` (floor `0`), sync `users/{userId}.walletBalance`, create immutable `transactions/{txId}` (`type: "refund"`, `status: "completed"`, `referenceId: requestId`), notify player, write `auditLogs/{logId}`.

### H. `results/{tournamentId}_{uid}` (Match Results & Winnings)
- Fields: `id`, `tournamentId`, `tournamentTitle?`, `matchId?`, `userId`, `playerName`, `freeFireIgn?`, `position` (0–200), `kills` (0–100), `killReward?`, `placementReward?`, `winningAmount`, `outcome` (`"pending"|"winner"|"runner_up"|"eliminated"|"disqualified"`), `screenshotUrl?`, `published` (boolean), `verified` (boolean), `submittedAt`, `updatedAt`.
- Review player-submitted proof screenshots from Storage (`results/{userId}/...`).
- **Publish Result workflow (atomic transaction)**:
  1. Set `verified: true`, `published: true`, `position`, `kills`, `killReward`, `placementReward`, `winningAmount`, `outcome`, `updatedAt`.
  2. If `winningAmount > 0`: credit `wallets/{userId}.availableBalance` & `totalWinnings`, sync `users/{userId}.walletBalance`, `totalEarnings`, `totalWins` (if `outcome === "winner"`), and create immutable `transactions/{txId}` (`type: "winning"`).
  3. Upsert public non-PII standing in `leaderboard/{period}_{userId}` for `daily`, `weekly`, `monthly`, and `overall`.
  4. Send player notification (`type: "result_published"`).
  5. Log action in `auditLogs/{logId}`.

### I. `leaderboard/{period}_{uid}` (Non-PII Public Rankings)
- Fields: `id`, `userId`, `playerName`, `freeFireIgn`, `photoUrl?`, `period` (`"daily"|"weekly"|"monthly"|"overall"`), `totalWins`, `totalKills`, `totalEarnings`, `matchesPlayed`, `updatedAt`.

### J. `notifications/{notificationId}`
- Fields: `id`, `userId` (specific Firebase UID or `"all"` for broadcast), `title` (max 120), `message` (max 500), `type` (e.g. `"new_tournament"|"room_released"|"result_published"|"deposit_approved"|"withdrawal_approved"|"announcement"`), `tournamentId?`, `isRead` (boolean), `createdAt`.

### K. `announcements/{announcementId}`
- Fields: `id`, `title`, `body`, `priority` (`"normal"|"high"|"urgent"`), `pinned` (boolean), `active` (boolean), `createdAt`.

### L. `banners/{bannerId}`
- Fields: `id`, `title`, `subtitle`, `imageUrl`, `ctaLabel?`, `targetTournamentId?`, `order` (int), `active` (boolean), `createdAt`.

### M. `paymentMethods/{methodId}`
- Fields: `id`, `name`, `type` (`"deposit"|"withdrawal"|"both"`), `accountTitle`, `accountNumber`, `instructions?`, `minAmount`, `maxAmount`, `active` (boolean), `order` (int).

### N. `supportTickets/{ticketId}`
- Fields: `id`, `userId`, `userName`, `subject`, `category` (`"tournament"|"wallet"|"room"|"account"|"other"`), `message`, `status` (`"open"|"in_progress"|"resolved"|"closed"`), `adminReply?`, `createdAt`, `updatedAt`.

### O. `appSettings/global` (Doc ID must be `global`)
- Exact keys: `appName`, `currencySymbol`, `whatsappSupportUrl?`, `supportEmail?`, `rulesText?`, `faqItems?` (array of `{ question, answer }`, max 30), `minDeposit`, `minWithdrawal`, `cancellationWindowMinutes?`, `allowResultScreenshots` (boolean), `updatedAt` (`serverTimestamp()`).

### P. `auditLogs/{logId}` (Immutable Admin Audit Trail)
- Exact required & allowed keys: `id`, `actorUid` (must equal `request.auth.uid`), `action` (1–100 chars), `targetPath` (1–240 chars), `createdAt` (`serverTimestamp()`).

### Q. `matches/{matchId}` & `teams/{teamId}`
- `matches`: `id`, `tournamentId`, `title`, `mode`, `map`, `matchNumber`, `status`, `scheduledAt?`, `updatedAt`.
- `teams`: read/inspect Duo & Squad rosters (`captainId`, `name`, `mode`, `members`).

---

## 4. REQUIRED ADMIN PANEL MODULES & PAGES

1. **Overview Dashboard**: Live KPIs (Total Players, Open/Live Tournaments, Pending Deposits, Pending Withdrawals, Total Prize Pool Distributed, Open Support Tickets) + quick approval queues + recent audit logs.
2. **Tournament Manager**: Full CRUD (create/edit/delete/publish/status switch), image upload to Storage `tournaments/...`, slot tracking, and participant roster modal (with CSV export).
3. **Room Credentials Manager**: Dedicated screen to set/update `roomId`, `roomPassword`, `releaseAt` datetime picker, and `note` at `/tournaments/{id}/roomCredentials/details`, plus a one-click "Release Now & Notify Players" button.
4. **Deposits Queue**: Filter `pending` / `approved` / `rejected`, preview payment screenshots, atomic Approve (credit wallet + ledger + notification + audit log) and Reject (with reason note).
5. **Withdrawals Queue**: Filter `pending` / `approved` / `rejected`, view player balance & payout account, atomic Approve (deduct wallet + ledger + notification + audit log) and Reject.
6. **Results & Winnings Manager**: Review player-submitted screenshots, enter verified position/kills/killReward/placementReward/winningAmount, publish results atomically, auto-credit winners, and sync `leaderboard/{period}_{uid}`.
7. **Players Directory**: Search/filter players, view individual wallet/transactions/registrations/results history, block/unblock accounts (`accountStatus`), and view stats.
8. **Payment Methods**: CRUD for EasyPaisa, JazzCash, Bank, etc. (`deposit`, `withdrawal`, `both`) with min/max limits, active toggles, and display ordering.
9. **Banners & Announcements**: Manage promotional hero banners (with Storage upload to `banners/...`) and pinned/priority announcements.
10. **Notifications Center**: Send targeted notification to a specific player UID or broadcast (`userId: "all"`) to all players.
11. **Support Tickets**: View open/in-progress/resolved/closed tickets, write `adminReply`, and update status.
12. **App Settings & Admins**: Edit `/appSettings/global` (currency symbol, WhatsApp URL, rules text, FAQ list, min deposit/withdrawal, cancellation window, screenshot toggle) and view `/auditLogs`.

---

## 5. UI/UX DESIGN DIRECTION

- Match **JA BATTLE** esports brand cohesion: sleek dark command-center theme (`#09090D` canvas, `#111118` elevated surfaces, subtle `white/10` hairline borders, royal violet `#7C3AED` primary actions, burnished gold `#EAB308` revenue/prize metrics).
- Typography: `Barlow Condensed` display headings, `Plus Jakarta Sans` body, `JetBrains Mono` (`tabular-nums`) for all financial amounts, UIDs, slot counts, and Room IDs.
- Responsive sidebar layout on desktop, collapsible drawer on mobile/tablet, confirmation dialogs before destructive/financial actions, toast notifications, loading skeletons, and clear empty/error states.

---

## 6. ACCEPTANCE CHECKLIST

1. Admin logs in with Google (`brofacts483@gmail.com`) and sees live tournaments seeded by the Player App.
2. Creating a tournament appears immediately in the Player App.
3. Setting/updating Room ID & Password inside `tournaments/{id}/roomCredentials/details` unlocks in the Player App only for confirmed participants after `releaseAt`.
4. Approving a deposit atomically updates `wallets/{uid}`, `users/{uid}.walletBalance`, creates an immutable `transactions/{txId}` entry, sends a notification, and writes an `auditLogs` entry.
5. Publishing a verified result credits winnings and populates the Player App Leaderboard (`daily`/`weekly`/`monthly`/`overall`).
6. Zero direct client mutations violate `firestore.rules`; every update passes schema validation and uses `serverTimestamp()`.
7. Production build (`npm run build`) and TypeScript check pass with zero errors.
