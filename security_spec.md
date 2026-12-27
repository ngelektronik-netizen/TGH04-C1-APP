# Security Specification — TGH04-C1 Firestore Rules

## 1. Data Invariants
1. A `team_sections/{sectionId}` document must have a valid `sectionId` from the fixed allowlist (`events`, `players_public`, `nominations`, `trikotwaesche`, `leibchen`, `announcements`, `officials`, `polls`, `chat`, `carpools`, `kasse`, `presence`), and `sectionType == sectionId`.
2. Every write must originate from a Google-authenticated user with `request.auth.token.email_verified == true`, and `updatedByUid` must equal `request.auth.uid`.
3. `createdAt` is immutable and must equal `request.time` on `create`; `updatedAt` must equal `request.time` on both `create` and `update`.
4. Player PII (`phone`, `parentContact`) is isolated in `team_private/contacts` and is strictly readable/writable only by verified admins (`ngelektronik@gmail.com` or registered `/admins/{uid}`).
5. Collection `list` queries are disabled (`allow list: if false;`) across all `team_sections` and `team_private` collections; clients subscribe only to known document IDs via `get` / `onSnapshot(doc(...))`. Append-only inbox collections (`member_requests`, `chat_inbox`, `kasse_alerts`, `rsvp_alerts`, `presence_pings`, `visitor_pings`, `team_sync_inbox`) allow strictly schema-validated zero-PII `create` with `createdAt == request.time` and `status == 'pending'`, while `get`/`list`/`delete` remain strictly admin-only.
6. Non-admin verified users may only update interactive community sections (`chat`, `polls`, `carpools`, `events`, `presence`), and never `kasse`, `players_public`, `nominations`, `trikotwaesche`, `leibchen`, `announcements`, `officials`, `team_private`, or `player_photo_chunks`.

## 2. Adversarial ("Dirty Dozen") Payloads Verified Blocked
1. **Shadow/Ghost Field Injection**: `{ sectionType: "chat", ..., isAdmin: true }` -> Rejected by `data.keys().hasOnly(...)` & `affectedKeys().hasOnly(...)`.
2. **Identity Spoofing**: `{ updatedByUid: "other-uid" }` -> Rejected by `data.updatedByUid == request.auth.uid`.
3. **Unverified Email Spoof**: User with `email: "ngelektronik@gmail.com"` and `email_verified: false` -> Rejected by `isVerifiedUser()`.
4. **PII Leak Attempt**: Non-admin authenticated user reading `team_private/contacts` -> Rejected by `isAdmin()`.
5. **Collection Scraping**: `getDocs(collection(db, "team_sections"))` -> Rejected by `allow list: if false`.
6. **ID Poisoning**: Document ID > 128 chars or containing spaces/slashes -> Rejected by `isValidId()`.
7. **Timestamp Forgery**: `updatedAt` set to past/future client timestamp -> Rejected by `updatedAt == request.time`.
8. **Immortal Field Tampering**: Updating `createdAt` or `sectionType` -> Rejected by `incoming().createdAt == existing().createdAt && incoming().sectionType == existing().sectionType`.
9. **Privilege Escalation (Non-admin updating Kasse)**: Verified non-admin updating `team_sections/kasse` -> Rejected by `isAdmin()` check on protected sections.
10. **Self-Admin Promotion**: Non-bootstrapped user creating `/admins/{uid}` -> Rejected by `request.auth.token.email == 'ngelektronik@gmail.com'`.
11. **Oversized Array Exhaustion**: `items` list > 500 elements -> Rejected by `data.items.size() <= 500`.
12. **Type Poisoning**: `items: "not-a-list"` or `items: [123]` -> Rejected by `data.items is list` and `data.items[0] is map`.
