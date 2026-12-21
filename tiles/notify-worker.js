// Tiles notification relay: a Cloudflare Worker (free plan).
//
// The chat app POSTs { subs: [pushSubscription, ...] } here after someone sends
// a message. This Worker signs a Web Push request with the VAPID key and sends
// each phone a tiny encrypted push. The phone's service worker (sw.js) then shows
// a puzzle-game style notification. No message text, names or keys pass through
// here, and nothing is stored.
//
// Settings (Cloudflare dashboard > your Worker > Settings > Variables and Secrets):
//   VAPID_PUBLIC   (text)    public key, same as VAPID_PUBLIC in index.html
//   VAPID_PRIVATE  (secret)  private key
//   VAPID_SUBJECT  (text, optional) a mailto: or https: contact, default below
//   ALLOWED_ORIGIN (text, optional) your Netlify address, e.g. https://example.netlify.app
//   TURN_KEY_ID, TURN_KEY_TOKEN (optional) a Cloudflare Realtime TURN key, so calls
//                  connect on mobile data too. Without them, GET /ice returns STUN only.

const PUSH_HOSTS = [/^web\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
const MAX_SUBS = 10;

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = !env.ALLOWED_ORIGIN || origin === env.ALLOWED_ORIGIN;
    const cors = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (new URL(req.url).pathname === '/ice') return Response.json({ iceServers: await iceServers(env) }, { headers: { ...cors, 'Cache-Control': 'no-store' } });
    if (req.method !== 'POST') return new Response('ok', { headers: cors });
    if (!allowed) return new Response('forbidden', { status: 403, headers: cors });

    let body;
    try { body = await req.json(); } catch (e) { return new Response('bad json', { status: 400, headers: cors }); }
    const subs = Array.isArray(body?.subs) ? body.subs.slice(0, MAX_SUBS) : [];

    const results = await Promise.all(subs.map(async s => {
      try {
        const url = new URL(s.endpoint);
        if (url.protocol !== 'https:' || !PUSH_HOSTS.some(r => r.test(url.hostname))) return 'skipped';
        const res = await sendPush(s, JSON.stringify(body.kind === 'call' ? { n: 1, c: 1 } : { n: 1 }), env);
        return res.status === 404 || res.status === 410 ? 'gone' : res.ok ? 'sent' : 'error ' + res.status;
      } catch (e) { return 'error'; }
    }));
    return Response.json({ results }, { headers: cors });
  }
};

/* ---------- Call connection servers ---------- */
async function iceServers(env) {
  const stun = [{ urls: 'stun:stun.cloudflare.com:3478' }];
  if (!env.TURN_KEY_ID || !env.TURN_KEY_TOKEN) return stun;
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { Authorization: `Bearer ${env.TURN_KEY_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: 86400 }),
    });
    const d = await r.json();
    return d.iceServers ? [].concat(d.iceServers) : stun;
  } catch (e) { return stun; }
}

/* ---------- Web Push (RFC 8291 aes128gcm + RFC 8292 VAPID) ---------- */
const te = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const concat = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { out.set(x, i); i += x.length; } return out; };

async function hkdf(salt, ikm, info, len) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, len * 8));
}

export async function encryptPayload(sub, text) {
  const uaPublic = unb64u(sub.keys.p256dh), authSecret = unb64u(sub.keys.auth);
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(te.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(te.encode(text), new Uint8Array([2]))));
  const header = new Uint8Array(21); header.set(salt); new DataView(header.buffer).setUint32(16, 4096); header[20] = 65;
  return concat(header, asPublic, cipher);
}

export async function vapidJwt(endpoint, env) {
  const pub = unb64u(env.VAPID_PUBLIC);
  const jwk = { kty: 'EC', crv: 'P-256', d: env.VAPID_PRIVATE, x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), ext: true };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64u(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u(te.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: env.VAPID_SUBJECT || 'mailto:tiles-push@example.com',
  })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(head + '.' + claims));
  return head + '.' + claims + '.' + b64u(sig);
}

async function sendPush(sub, text, env) {
  const body = await encryptPayload(sub, text);
  return fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${await vapidJwt(sub.endpoint, env)}, k=${env.VAPID_PUBLIC}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      Urgency: 'high',
    },
    body,
  });
}
