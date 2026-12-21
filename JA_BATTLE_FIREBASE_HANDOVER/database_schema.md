# JA BATTLE — Firestore Database Schema

All timestamps MUST be Firestore `Timestamp` values written with `serverTimestamp()` (`FieldValue.serverTimestamp()` on Admin SDK).

- **Project ID**: `gen-lang-client-0077296396`
- **Firestore Database ID**: `ai-studio-89a66bda-14ce-421f-9bd6-90a886b3926e`
- **Storage Bucket**: `gen-lang-client-0077296396.firebasestorage.app`

## Core Collections
| Collection | Document ID Format | Owner / Read Scope | Client Write Scope |
|---|---|---|---|
| `users/{uid}` | Firebase UID | Owner & Admin | Owner creates safe defaults; edits profile fields only |
| `adminUsers/{uid}` | Firebase UID | Own Admin & Admins | Console / Admin SDK only |
| `tournaments/{tid}` | Alphanumeric slug | Public (non-draft) | Admin only (+ atomic slot step on free join/cancel) |
| `tournaments/{tid}/roomCredentials/details` | Literal `details` | Admin OR confirmed player after `releaseAt` | Admin only |
| `registrations/{tid}_{uid}` | Deterministic composite | Owner & Admin | Atomic free join / cancel only |
| `teams/{teamId}` | Auto/generated ID | Captain & Admin | Captain |
| `matches/{matchId}` | Generated ID | Public | Admin only |
| `results/{tid}_{uid}` | Composite ID | Published OR owner OR Admin | Player submits unverified (`verified: false`, `winningAmount: 0`) |
| `wallets/{uid}` | Firebase UID | Owner & Admin | Owner initializes zero-balance only; mutations backend/admin only |
| `transactions/{txId}` | Generated ID | Owner & Admin | Admin / Cloud Functions create only (immutable) |
| `depositRequests/{id}` | Generated ID | Owner & Admin | Owner creates `pending`; Admin approves/rejects |
| `withdrawalRequests/{id}` | Generated ID | Owner & Admin | Owner creates `pending` (`<= balance`); Admin approves/rejects |
| `notifications/{id}` | Generated ID | Target `uid`, `'all'`, or Admin | Admin creates; Owner marks own `isRead` |
| `announcements/{id}` | Generated ID | Public (`active == true`) | Admin only |
| `banners/{id}` | Generated ID | Public (`active == true`) | Admin only |
| `paymentMethods/{id}` | Generated ID | Signed-in (`active == true`) | Admin only |
| `supportTickets/{id}` | Generated ID | Owner & Admin | Owner creates; Admin replies/closes |
| `appSettings/global` | Literal `global` | Public | Admin only |
| `auditLogs/{id}` | Generated ID | Admin only | Admin create only (immutable) |
| `leaderboard/{id}` | `${period}_${uid}` | Public (non-PII) | Admin only |

## Security Note
Never store `roomId` or `roomPassword` inside `/tournaments/{tid}`. Always store them inside `/tournaments/{tid}/roomCredentials/details` with a valid `releaseAt` Firestore Timestamp.
