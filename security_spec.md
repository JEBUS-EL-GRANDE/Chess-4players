# Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: User email addresses reside exclusively in `/users_private/{userId}` and are readable/writable only when `request.auth.uid == userId`. Public profiles in `/players/{playerId}` never contain email, phone, or address fields.
2. **Identity & Initial Rating Integrity**: New player profiles and new bot profiles must initialize `elo == 1500`, `peakElo == 1500`, `gamesPlayed == 0`, and `uid == request.auth.uid` (for players).
3. **Host & Room Membership Gate**: Chat messages under `/rooms/{roomId}/messages/{messageId}` require parent `/rooms/{roomId}` membership (`request.auth.uid in room.memberUids`).
4. **Terminal State Locking**: Once a `/rooms/{roomId}` document reaches `status == 'finished'`, no further updates are permitted on that room.
5. **Atomic Match Finalization**: Transitioning a room to `status == 'finished'` requires atomic creation of `/matches/{roomId}` (`existsAfter`) in the same write batch, and `/matches/{matchId}` records are immutable (`allow update, delete: if false`).
6. **Bounded Elo Adjustments**: Updating another player's or bot's Elo after a match requires proving host authority over a finished room (`lastMatchId`) containing that participant, forbids double-counting (`incoming.lastMatchId != existing.lastMatchId`), and bounds Elo delta to `[-80, +80]`.
7. **Temporal Integrity & Strict Schema**: All `createdAt` and `updatedAt` timestamps must match `request.time`, all document IDs must pass `^[a-zA-Z0-9_\-]+$` with length <= 128, and all fields must pass `hasAll` / `hasOnly` / `affectedKeys().hasOnly()`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **P1 (Identity Spoofing on Player Create)**: User A creates `/players/userB` with `uid: "userB"`. Expected: `PERMISSION_DENIED`.
2. **P2 (Self-Boosted Starting Elo)**: User A creates `/players/userA` with `elo: 2800`. Expected: `PERMISSION_DENIED`.
3. **P3 (Shadow Ghost Field)**: User A creates `/players/userA` with extra field `isAdmin: true`. Expected: `PERMISSION_DENIED`.
4. **P4 (PII Cross-Read)**: User B attempts `get` on `/users_private/userA`. Expected: `PERMISSION_DENIED`.
5. **P5 (Unverified Email Write)**: User with `email_verified: false` attempts to create a room. Expected: `PERMISSION_DENIED`.
6. **P6 (ID Poisoning)**: User attempts `create` on `/rooms/bad$id!!with..invalid*chars`. Expected: `PERMISSION_DENIED`.
7. **P7 (Tampered Timestamp)**: User creates room with backdated `createdAt` != `request.time`. Expected: `PERMISSION_DENIED`.
8. **P8 (Chat Injection by Non-Member)**: User C (not in `room.memberUids`) posts message to `/rooms/room1/messages/m1`. Expected: `PERMISSION_DENIED`.
9. **P9 (List Scraping Private Rooms)**: User C executes `list` query on `/rooms` without membership on private room. Expected: `PERMISSION_DENIED`.
10. **P10 (Post-Finish Room Mutation)**: Host attempts to update `pieces` or `winnerColor` after `room.status == 'finished'`. Expected: `PERMISSION_DENIED`.
11. **P11 (Arbitrary Elo Sabotage)**: User A updates User B's `/players/userB` `elo` to `100` without a valid finished room. Expected: `PERMISSION_DENIED`.
12. **P12 (Match History Forgery / Tampering)**: User A attempts to `update` or `delete` `/matches/room1`. Expected: `PERMISSION_DENIED`.
