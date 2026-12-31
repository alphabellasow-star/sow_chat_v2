# SowChat Security Specification (Phase 0)

## Data Invariants
1. **Admin Isolation**: Only the verified super-admin email (`abouzhoubayrsow@gmail.com` with `email_verified == true`) or an existing `admin_roles/{uid}` document grants administrative privileges. No user may self-assign `admin_roles` or modify `isVerified`/`isSuspended` on their own public profile.
2. **PII Isolation**: User email, private phone number, and block list live strictly in `users/{uid}/private/info`, accessible only by `uid == request.auth.uid` or verified admins. Public profiles in `users/{uid}` omit raw email and omit phone unless `phoneVisible == true`.
3. **Private Conversation Confidentiality**: Private `conversations/{convId}` and `conversations/{convId}/messages/{messageId}` are readable ONLY by users listed in `participantIds`. Even administrators cannot arbitrarily read private user conversations.
4. **Master Gate Membership**: Messages and typing states require parent conversation existence and active participant membership. Group management requires `role == 'admin'` in `group_members/{groupId}_{uid}`.
5. **Immutable Ownership & Temporal Integrity**: `createdAt`, `senderId`, `authorId`, `reporterId`, and `callerId` cannot be rewritten on update. Timestamps use `request.time`.

## Dirty Dozen Payloads (All Must Fail with PERMISSION_DENIED)
1. Self-assign admin role in `/admin_roles/{uid}` as regular user.
2. Shadow update adding `isAdmin: true` to `/users/{uid}`.
3. Spoofed admin email with `email_verified: false`.
4. Regular user setting `isSuspended: false` to bypass suspension.
5. Reading another user's `/users/{otherUid}/private/info`.
6. Admin attempting to read a private conversation where admin is not in `participantIds`.
7. Creating a message in `/conversations/{convId}/messages/{msgId}` with `senderId != request.auth.uid`.
8. Non-participant reading `/conversations/{convId}/messages/{msgId}`.
9. Non-admin updating `/announcements/{id}` or `/platform_settings/general`.
10. Injecting a 1KB junk document ID into `/users/{junkId}`.
11. Sending a message with `text.size() > 4000` or shadow field `isPinnedByAdmin: true`.
12. Deleting or rewriting another user's `/reports/{reportId}` or `/notifications/{notifId}`.
