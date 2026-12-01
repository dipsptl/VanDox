# VanDox WiFi Messenger — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Authentication Gate:** Every Firestore read and write requires `request.auth != null`.
2. **Room Isolation & Collision Prevention:** Rooms are keyed by `VDX-[A-Z0-9]{6}`. Only authenticated hosts (`email_verified == true`) can create a room with `hostUid == request.auth.uid`.
3. **Host Approval ("Knock to Join"):** Only `approved` members of `/rooms/{roomId}/members/{uid}` can read or send messages, participate in WebRTC calls, or list room members. Knocking guests (`status == 'knocking'`) can only read/create their own member record and cannot escalate their `role` or `status`.
4. **Spark Plan Quota Caps:** Rooms enforce `memberCount <= 10`, `dailyMessageCount <= 50`, `durationSec <= 30`, and `audioBase64.size() <= 650000`.
5. **Identity & Temporal Integrity:** `senderUid` / `hostUid` / `uid` must match `request.auth.uid` on creation and remain immutable. `createdAt` / `joinedAt` must equal `request.time`.
6. **24-Hour Ephemeral Cleanup:** Approved members may delete their own messages, host may delete any message, and any approved member may purge expired messages older than 24 hours.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Room Read:** `auth: null` reading `/rooms/VDX-9K4M2P`.
2. **Identity Spoofing on Room Create:** User A sets `hostUid: "userB"` when creating `/rooms/VDX-9K4M2P`.
3. **Anonymous Room Creation:** Anonymous user attempts to create a top-level room (only Google-verified Hosts can create rooms).
4. **Privilege Escalation on Join:** Guest creates `/rooms/VDX-9K4M2P/members/{uid}` with `role: "host"` or `status: "approved"` when `requireApproval == true`.
5. **Self-Approval Bypass:** Knocking member updates their own `status` from `"knocking"` to `"approved"`.
6. **Shadow Field Injection:** Member creates a message with an unexpected ghost field `isAdmin: true`.
7. **Unapproved Message Read:** Knocking or non-member user attempts to read `/rooms/VDX-9K4M2P/messages`.
8. **Sender UID Spoofing:** Approved member sends a message with `senderUid` set to another member's UID.
9. **Audio Payload Exhaustion:** Approved member sends a message with `durationSec: 120` or `audioBase64` exceeding 650,000 bytes.
10. **Daily Quota Bypass:** Approved member updates `dailyMessageCount` to `51` on `/rooms/VDX-9K4M2P`.
11. **Member Cap Bypass:** User attempts to increment `memberCount` past `10`.
12. **Cross-Room WebRTC Hijack:** Non-member attempts to read or write `/rooms/VDX-9K4M2P/calls/active` or ICE candidate subcollections.
