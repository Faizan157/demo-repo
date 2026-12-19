# Turning on notifications (one-time setup, about 10 minutes, all from your phone)

When someone sends a message, everyone else who isn't in the chat gets an alert like this:

> **Tiles**
> 🧩 A new puzzle is waiting for you

It never shows who wrote or what they wrote. Tapping it opens the game, and you swipe in as usual.

## 1. Update the Firebase rules
Firebase console → Realtime Database → **Rules** → replace everything with the contents of `database-rules.json` → **Publish**.
(It adds a `push` section. Everything else is unchanged.)

## 2. Create the free relay (Cloudflare Worker)
A phone can't send a notification to another phone directly, so a tiny free relay does it. It stores nothing and never sees messages.

1. Go to **dash.cloudflare.com** and sign up (free, no card needed).
2. **Workers & Pages** → **Create** → **Create Worker** (the "Hello World" starter). Name it something plain like `tiles-relay` → **Deploy**.
3. **Edit code** → delete everything → paste the whole of `notify-worker.js` → **Deploy**.
4. Go back to the Worker → **Settings** → **Variables and Secrets** → add these, then **Deploy**:

| Type | Name | Value |
|---|---|---|
| Text | `VAPID_PUBLIC` | `BJWUYcwK8zptIpufNRECNV64rwUPhxCw4fbNtAnbSVI_syrix2pxXGcBLS6Cd4ebu6PdIxnm2QUwabOQC-bH7NM` |
| **Secret** | `VAPID_PRIVATE` | the key in `PRIVATE-push-key.txt` |
| Text | `ALLOWED_ORIGIN` | your Netlify address, like `https://your-site.netlify.app` (no `/` at the end) |

5. Copy the Worker's address shown at the top (like `https://tiles-relay.yourname.workers.dev`).

Keep `PRIVATE-push-key.txt` private. Don't upload it to Netlify or share it. If it ever leaks, ask for a new key pair.

## 3. Put the relay address in the app
Send the Worker address to Claude to build a new zip, or set it yourself in `index.html`:
`const NOTIFY_URL = 'https://tiles-relay.yourname.workers.dev';`

## 4. Upload to Netlify
Upload the zip in Netlify → Deploys. The zip has 5 files now: `index.html manifest.json sw.js icon-180.png icon-512.png`.

## 5. Each person, on their phone
1. Fully close Tiles (swipe it away) and reopen it from the Home Screen.
2. Swipe into the chat → tap the group name at the top → **Turn on notifications** → **Allow**.

Needs iOS 16.4 or newer, and Tiles must be opened from the Home Screen icon (not a Safari tab).

## How it behaves
- People who are in the chat right now don't get pinged.
- At most one ping per sender every 30 seconds, so a burst of messages gives one alert.
- New alerts replace the old one instead of piling up, and the app icon gets a badge. Both clear when you open the chat.
- To stop: tap the group name → **Notifications: on (tap to turn off)**. Logging out of a phone also turns them off for that phone.
