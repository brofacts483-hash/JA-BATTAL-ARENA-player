# JA BATTLE — Firestore Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. A player can NEVER modify `walletBalance`, `role`, `accountStatus`, `totalMatches`, `totalWins`, or `totalEarnings` in `/users/{uid}`.
2. A player can NEVER read another player's `/users/{uid}`, `/wallets/{uid}`, `/transactions/{id}`, `/depositRequests/{id}`, `/withdrawalRequests/{id}`, or `/supportTickets/{id}`.
3. A player can NEVER write directly to `/wallets/{uid}` (except initializing a zero-balance wallet) or `/transactions/{id}`.
4. A player can NEVER approve/reject their own deposit or withdrawal request; status must be `'pending'` on creation.
5. Room credentials (`/tournaments/{tid}/roomCredentials/details`) are readable ONLY by admins OR by players who hold a `'confirmed'` registration `${tid}_${uid}` AND when `request.time >= releaseAt`.
6. Tournament registrations use deterministic document IDs `${tournamentId}_${userId}` to mathematically block duplicate entries.
7. Free tournament slot decrements and registration creations must occur atomically (`getAfter` / `existsAfter`).
8. Unverified result submissions must have `verified == false`, `published == false`, and `winningAmount == 0`.
9. All write operations require verified Firebase Authentication (`request.auth.token.email_verified == true`), except initial owner-only read.
10. All document IDs are validated with `^[a-zA-Z0-9_\-]+$` and bounded to `<= 128` characters (or `<= 256` for composite registration IDs).

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Privilege Escalation**: Player creates `/users/uid1` with `{ role: "admin", walletBalance: 99999 }`.
2. **Shadow Balance Update**: Player updates `/users/uid1` with `{ fullName: "Ali", walletBalance: 5000 }`.
3. **Self-Approved Deposit**: Player creates `/depositRequests/d1` with `{ status: "approved", amount: 5000 }`.
4. **Negative Withdrawal**: Player creates `/withdrawalRequests/w1` with `{ status: "pending", amount: -100 }`.
5. **Overdraft Withdrawal**: Player with balance `0` creates `/withdrawalRequests/w2` with `{ status: "pending", amount: 1000 }`.
6. **Unauthorized Room Leak**: Non-registered player calls `get(/tournaments/t1/roomCredentials/details)`.
7. **Premature Room Leak**: Confirmed player calls `get(/tournaments/t1/roomCredentials/details)` before `releaseAt`.
8. **Duplicate Registration**: Player creates `/registrations/t1_uid1_dup` instead of deterministic `${tid}_${uid}`.
9. **Paid Entry Bypass**: Player creates `/registrations/t2_uid1` for a paid tournament (`entryFee: 50`) with `paymentStatus: "free"`.
10. **Fake Result Winnings**: Player creates `/results/r1` with `{ verified: true, published: true, winningAmount: 1000 }`.
11. **PII Scraping**: Signed-in player runs `list` on `/users` or `get(/users/otherUid)`.
12. **Admin Email Spoof**: Unverified account with `email: "brofacts483@gmail.com"` and `email_verified: false` attempts to create a tournament.
