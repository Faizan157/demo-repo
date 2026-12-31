# Tiles: a hidden group chat disguised as a puzzle game

## What this is
A private group chat for a few friends (3 people) that looks and works like a normal tile-merging number puzzle (2048-style). It's a single-page web app, installed on iPhones from Safari with "Add to Home Screen" (PWA). It's not on the App Store.

- A secret swipe pattern in the game opens the chat: **up, up, down, down, left, right, left, right** (`UNLOCK` constant, U/D/L/R).
- The chat hides itself (goes back to the game) when you tap "Hide" or leave the app (`visibilitychange` / `pagehide`).
- Messages are end-to-end encrypted in the browser (Web Crypto, AES-GCM). Firebase only stores ciphertext.

## Files
- `index.html`: the whole app (HTML + CSS + JS module, no build step).
- `manifest.json`, `icon-180.png`, `icon-512.png`: home screen icon and name ("Tiles").
- `sw.js`: service worker for notifications only (no fetch handler, caches nothing).
- `notify-worker.js`: Cloudflare Worker that relays Web Push (VAPID + aes128gcm). Pasted into the Cloudflare dashboard, not deployed to Netlify.
- `SETUP-notifications.md`: owner's step-by-step setup for Cloudflare, Firebase rules and phones.
- `PRIVATE-push-key.txt`: VAPID private key (gitignored; goes only into the Worker as a secret).
- `database-rules.json`: Firebase Realtime Database security rules (paste into Firebase console, then Realtime Database, then Rules).
- `testing/`: Playwright tests with a fake in-memory Firebase (`app.js`, `auth.js`, `db.js` mock the gstatic Firebase modules via `page.route`).
  - `test1.js`: main flow (create group, add member, log in, messages, reactions, PIN).
  - `test2.js`: regression tests (offline retry, code screen survives leaving app, emoji sizing, no listener leaks, PIN lockout).
  - `test4.js`: photos (shrink to 1600px JPEG under 700 KB, encrypted, viewer, wiped on hide) and replies (picker Reply, reply bar, quote, jump to original).
  - `test5.js`: voice and video messages and calls, with two browsers (Chromium fake camera/mic); `db.js` copies each page's writes to the other through `__relay`/`__applyRemote`.
  - `test6.js`: multiple chats with two browsers (separate messages, reactions and typing per chat, unread dots, encrypted names, last chat reopens).
  - `test3.js`: notifications (encrypted subscription, who gets pinged, 30s throttle, logout cleanup, sw.js run in a fake worker environment because headless Chromium crashes on real pushes). Overrides `Notification.permission`, which headless Chromium misreports as 'denied'.
  - Run: `cd tiles && python3 -m http.server 8765 &` then `node testing/test2.js`, `test3.js`, `test4.js shots-dir` and `test5.js shots-dir`. Needs `playwright` with Chromium.

## Hosting / backend
- **Hosting:** Netlify (deployed by uploading a zip of `index.html manifest.json sw.js icon-180.png icon-512.png` in Netlify, then Deploys). The owner deploys from their phone. After a deploy, users must fully close the home screen app and reopen it to get the new version (`sw.js` doesn't cache, so this hasn't changed).
- **Notification relay:** Cloudflare Worker (free) running `notify-worker.js`, address in `NOTIFY_URL` in `index.html` (empty = notifications off). Settings: `VAPID_PUBLIC`, `VAPID_PRIVATE` (secret), optional `ALLOWED_ORIGIN`, `VAPID_SUBJECT`. The public key is also `VAPID_PUBLIC` in `index.html`.
- **Backend:** Firebase (free Spark plan), project `project-2684398761616156345`.
  - Anonymous Authentication: **enabled** (required).
  - Realtime Database (US): `https://project-2684398761616156345-default-rtdb.firebaseio.com`
  - Firebase JS SDK 10.12.2 loaded by dynamic import from `https://www.gstatic.com/firebasejs/10.12.2/`.
  - Web config is in `FIREBASE_CONFIG` in `index.html` (the web API key isn't a secret).

## How login and encryption work (v2)
- There's one group, at path `groups/main` (`GROUP` constant).
- **Group key:** random 32 bytes, made when the first person creates the group. All messages, names and the group name are AES-GCM-encrypted with it.
- **Personal login code per member:** 8 characters (`XXXX-XXXX`, alphabet without confusing characters, about 40 bits).
  - `lookup = sha256("tiles-member-v2:" + CODE)[:40]` gives the DB key under `members/`.
  - `KEK = PBKDF2(CODE, salt "tiles-kek-v2:" + lookup, 300k iterations)`. The group key is wrapped with the KEK and stored at `members/{lookup} = { m: memberId, k: {c, iv} }`.
  - Logging in with a code fetches that record, unwraps the group key, and you're in as `memberId`.
- **PIN per phone:** after the first login, the user picks a 4-digit PIN. The group key is wrapped with `PBKDF2(PIN, random salt, 150k)` and kept in `localStorage.sess = { mid, salt, box, tries }`. After 5 wrong PINs, `sess` is deleted and the person must use their login code again.
- **Adding members:** anyone in the chat can tap the group name, type a name, and tap "Create login code". This writes `roster/{mid}` (encrypted `{n: name, c: colorIndex, t}`) plus `members/{lookup}`. The code is shown once.
- **First run:** if `groups/main/meta` doesn't exist, the login screen shows "First time? Create the group".

## Database layout (`groups/main/...`)
| Path | Contents | Rule |
|---|---|---|
| `meta` | encrypted `{name}` + `t` | write once |
| `members/{lookup}` | `{m, k}` wrapped group key | write once |
| `roster/{mid}` | encrypted `{n, c, t}` | write once |
| `messages/{pushId}` | `{c, iv, t}` (plaintext `{u: mid, x: text}` or `{u, s:'sys', x}`) | write once, under 12k chars |
| `presence/{mid}` | server timestamp, refreshed every 30s, removed on disconnect | writable |
| `typing/{mid}` | server timestamp | writable |
| `reactions/{msgKey}/{mid}` | emoji string | writable |
| `images/{id}` | encrypted JPEG bytes `{c, iv}` (base64 under 1M chars) | write once |
| `files/{id}/{n}` | encrypted 600 KB pieces of a voice or video message | write once |
| `call` | encrypted `{id, k: 'audio'\|'video', by}` + `t`: the current call | writable |
| `rtc/{callId}/peers/{mid}` | server timestamp, refreshed every 20s, removed on leave/disconnect | writable |
| `rtc/{callId}/sig/{toMid}/{pushId}` | encrypted `{f, y: offer\|answer\|ice, d}`, deleted once read | write once or delete |
| `push/{deviceId}` | encrypted `{m: mid, s: pushSubscription}` + `t` | writable |
| `chatlist/{chatId}` | encrypted `{n: name, by: mid}` + `t`: the extra chats | write once |
| `last/{chatId}` | server timestamp of the chat's latest message (`main` for the original chat), for unread dots | writable |
| `chats/{chatId}/messages`, `typing`, `reactions`, `call`, `rtc` | same as the top-level paths, for that chat | same rules |

The old v1 path `rooms/...` (shared-password version) is no longer allowed by the rules.

## Chat features (current)
- Multiple chats: the chats button (left of the header) opens the list. "Main" (shown with the group name) is the original chat and keeps the top-level paths; new chats live under `chats/{id}/`. `C(path)` gives the current chat's path, `R(path)` the group's. Members, presence, photos/files and push subscriptions are shared by the group. Everyone in the group can see every chat (they all use the group key). Unread: `last/{id}` vs `localStorage.seen` (blue dot on the button and in the list). The last chat used reopens (`localStorage.chat`). Switching chats ends your call. Chats can't be renamed or deleted yet.
- Colored avatar and name per member, consecutive messages grouped, date separators (Today/Yesterday/date).
- Online status and "X is typing…" (use the server clock via `.info/serverTimeOffset`).
- Press and hold (or right-click, or double-click for ❤️) for reactions: ❤️ 😂 👍 😮 😢 🔥.
- Emoji-only messages show large.
- Members sheet (tap the group name): member list with online status, add someone, log out of this phone.
- iPhone keyboard handling with `visualViewport` (only while the keyboard is open; otherwise the chat uses `inset:0`).
- Photos: camera button in the composer. The phone redraws the photo on a canvas (max 1600px, JPEG, quality stepped down until under 700 KB, which also drops EXIF/location), encrypts it with the group key into `images/{id}`, then sends a message `{u, x:'', p:{id, w, h}}`. Photos load lazily (IntersectionObserver) into memory-only blob URLs; tap for full screen. Hiding revokes every blob URL.
- Replies: swipe a message right, or press and hold → Reply. Messages carry `r: {k: msgKey, u: mid, x: snippet (120 chars)}`; the quote shows above the bubble and tapping it scrolls to and flashes the original (if it's within the loaded 400).
- Composer: "+" (Photo, Video message), text box, mic (shown when the box is empty) or send.
- Voice messages: tap mic, then Send/Cancel (max 3 min, MediaRecorder `audio/mp4` on iPhone, 48 kbps). Video messages: "+" → Video message, record up to 30s (650 kbps), watch back, Send/Retake. Both are split into 600 KB pieces, encrypted at `files/{id}/{n}`; the message carries `a` or `v`: `{id, n, t: mimeType, d: seconds, w, h}`. Played from memory-only blob URLs.
- Calls: phone and camera buttons in the header. `call` says which call is on; everyone in it keeps `rtc/{id}/peers/{mid}` fresh; each pair connects directly with WebRTC (smaller mid sends the offer) and signals through `rtc/{id}/sig`, all encrypted. Others see a "Voice/Video call with …" banner with Join. Mute, camera off, flip, End, and Hide (which ends the call). The last one out deletes `call` and `rtc/{id}`. Starting a call posts a sys message and a "live challenge" alert (`kind: 'call'`, not throttled). Connection servers come from the Worker's `GET /ice`: STUN only unless `TURN_KEY_ID`/`TURN_KEY_TOKEN` are set (Cloudflare Realtime TURN), so calls on mobile data may fail until then.
- Disguised notifications: members sheet → "Turn on notifications". After a send, the sender's phone decrypts `push/`, picks subscriptions of other members who aren't online, and POSTs `{subs}` to the Worker (at most once per 30s per sender). `sw.js` shows "Tiles" plus a random game-style line (tag `tiles`, so alerts replace each other) and sets the app badge. Opening the chat clears both. Logging out deletes this phone's `push/{deviceId}`.

## Bugs already fixed (keep it that way)
1. A login code screen isn't wiped when the app is backgrounded (the user may leave to save the code in Notes). For your own code, Continue re-logs in with the code shown. For a friend's code, it returns to the game.
2. Firebase init survives a failed first sign-in (no "duplicate-app" on retry).
3. `enterChat` checks the `session` counter after each await, so hiding while connecting leaves no listeners.
4. Presence and typing use server time, not the phone's clock.
5. Emoji-only detection ignores digits ("1 😂" isn't big).
6. Roster is write-once (outsiders with the link can't overwrite names).
7. Grouped bubbles overlapped on iPhone: the empty `.reacts` strip (margin-top -6px) pulled the next row up. Empty strips are now hidden (`.reacts:empty`) and rows have a 4px gap.
8. Grey strip under the composer on iPhone: the chat no longer uses `100dvh`, and the `visualViewport` height is cleared when the keyboard closes.

## Status (Dec 19, 2026)
- v2 is live and in use: the group exists with 3 members (seen in a user screenshot).
- The bubble-overlap and grey-strip fixes (7, 8) are in `tiles-deploy.zip` but not confirmed uploaded or checked on an iPhone yet.
- Notification relay is deployed (Dec 21): Worker `tiles-relay` at `https://tiles-relay.tiles-22d676.workers.dev`, with `VAPID_PUBLIC` and secret `VAPID_PRIVATE` set through the Cloudflare API; `NOTIFY_URL` points to it. `ALLOWED_ORIGIN` isn't set (the Netlify address is unknown). Still to do by the owner: publish the new `database-rules.json`, upload `tiles-deploy.zip`, and each person turns notifications on. Not yet confirmed on a real iPhone.

## Known limits / ideas not built yet
- Can't remove a member (needs group key rotation and re-wrapping for remaining members).
- No delete or edit for messages.
- Calls end when the app is left or the screen locks (the chat hides itself), and phones can't ring: people get a disguised alert and swipe in to join. Mesh calls suit 2 to 4 people.
- No TURN yet: the token used for setup lacks Calls permission. Calls may not connect on mobile data until a TURN key is added to the Worker.
- Photos, voice and video count against the free Spark plan: 1 GB stored and 10 GB/month downloaded (roughly 4,000 photos, or 400 thirty-second videos).
- No unread count inside the app (the home screen badge is just on/off).
- Anyone with the Netlify link could create the group first if the owner hasn't, and could spam presence/typing/reaction nodes (they can't read anything).
- The PIN attempt limit is client-side only.
- Anyone with the link can overwrite or delete `push/` records (they can't read them), which could stop someone's alerts until they reopen the chat (it re-saves the subscription on each visit).
