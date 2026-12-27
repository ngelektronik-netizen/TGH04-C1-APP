/**
 * Zero-dependency Web Push (VAPID ES256 + RFC 8291 aes128gcm) implementation
 * using only the standard Web Crypto API (compatible with Cloudflare Workers).
 */

export interface StoredVapidKeys {
  subject: string;
  publicKey: string; // Base64URL uncompressed P-256 point (65 bytes)
  privateJwk: JsonWebKey;
}

export interface PushSubscriptionInput {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

const encoder = new TextEncoder();

function base64UrlEncode(input: Uint8Array | ArrayBuffer): string {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(input: string): Uint8Array {
  const clean = input.replace(/-/g, '+').replace(/_/g, '/');
  const padding = '='.repeat((4 - (clean.length % 4)) % 4);
  const binary = atob(clean + padding);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

export async function generateVapidKeys(subject = 'mailto:admin@tghilgen04.de'): Promise<StoredVapidKeys> {
  const keyPair = (await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  )) as CryptoKeyPair;

  const rawPub = new Uint8Array((await crypto.subtle.exportKey('raw', keyPair.publicKey)) as ArrayBuffer);
  const privateJwk = (await crypto.subtle.exportKey('jwk', keyPair.privateKey)) as JsonWebKey;

  return {
    subject,
    publicKey: base64UrlEncode(rawPub),
    privateJwk,
  };
}

export function buildVapidKeysFromEnv(
  envPublicKey?: string,
  envPrivateKey?: string,
  envSubject?: string
): StoredVapidKeys | null {
  const pub = (envPublicKey || '').trim();
  const priv = (envPrivateKey || '').trim();
  if (!pub || !priv) return null;
  try {
    const pubBytes = base64UrlDecode(pub);
    if (pubBytes.length !== 65 || pubBytes[0] !== 4) return null;
    const x = base64UrlEncode(pubBytes.slice(1, 33));
    const y = base64UrlEncode(pubBytes.slice(33, 65));
    return {
      subject: (envSubject || 'mailto:admin@tghilgen04.de').trim() || 'mailto:admin@tghilgen04.de',
      publicKey: pub,
      privateJwk: {
        kty: 'EC',
        crv: 'P-256',
        x,
        y,
        d: priv,
        ext: true,
        key_ops: ['sign'],
      },
    };
  } catch {
    return null;
  }
}

async function createVapidJwt(
  audience: string,
  keys: StoredVapidKeys,
  expirationSeconds = 12 * 3600
): Promise<string> {
  const header = base64UrlEncode(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const exp = Math.floor(Date.now() / 1000) + expirationSeconds;
  const payload = base64UrlEncode(
    encoder.encode(JSON.stringify({ aud: audience, exp, sub: keys.subject }))
  );
  const unsigned = `${header}.${payload}`;

  const privateKey = await crypto.subtle.importKey(
    'jwk',
    keys.privateJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );

  // Web Crypto ECDSA returns IEEE P1363 raw 64-byte (r || s) signature, which JWT ES256 requires
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    encoder.encode(unsigned) as unknown as BufferSource
  );

  return `${unsigned}.${base64UrlEncode(sig)}`;
}

async function hkdfExtractAndExpand(
  salt: Uint8Array,
  ikm: Uint8Array,
  info: Uint8Array,
  length: number
): Promise<Uint8Array> {
  const saltKey = await crypto.subtle.importKey(
    'raw',
    (salt.length > 0 ? salt : new Uint8Array(32)) as unknown as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const prk = new Uint8Array(
    await crypto.subtle.sign('HMAC', saltKey, ikm as unknown as BufferSource)
  );
  const prkKey = await crypto.subtle.importKey(
    'raw',
    prk as unknown as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const t = new Uint8Array(
    await crypto.subtle.sign(
      'HMAC',
      prkKey,
      concatBytes(info, new Uint8Array([1])) as unknown as BufferSource
    )
  );
  return t.slice(0, length);
}

/**
 * Encrypts a UTF-8 Web Push payload according to RFC 8291 (aes128gcm).
 */
async function encryptWebPushPayload(
  payloadText: string,
  sub: PushSubscriptionInput
): Promise<Uint8Array> {
  const clientPublicBytes = base64UrlDecode(sub.keys.p256dh);
  const authSecret = base64UrlDecode(sub.keys.auth);

  const clientPublicKey = await crypto.subtle.importKey(
    'raw',
    clientPublicBytes as unknown as BufferSource,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const localKeyPair = (await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  )) as CryptoKeyPair;

  const localPublicBytes = new Uint8Array(
    (await crypto.subtle.exportKey('raw', localKeyPair.publicKey)) as ArrayBuffer
  );

  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'ECDH', public: clientPublicKey },
      localKeyPair.privateKey,
      256
    )
  );

  // RFC 8291 §3.3: IKM derivation
  const keyInfo = concatBytes(
    encoder.encode('WebPush: info\0'),
    clientPublicBytes,
    localPublicBytes
  );
  const ikm = await hkdfExtractAndExpand(authSecret, sharedSecret, keyInfo, 32);

  // RFC 8188 §2: Random 16-byte salt, CEK (16 bytes), Nonce (12 bytes)
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdfExtractAndExpand(
    salt,
    ikm,
    encoder.encode('Content-Encoding: aes128gcm\0'),
    16
  );
  const nonce = await hkdfExtractAndExpand(
    salt,
    ikm,
    encoder.encode('Content-Encoding: nonce\0'),
    12
  );

  // Single-record payload padded with delimiter byte 0x02 (last record)
  const plainBytes = encoder.encode(payloadText);
  const padded = concatBytes(plainBytes, new Uint8Array([2]));

  const aesKey = await crypto.subtle.importKey(
    'raw',
    cek as unknown as BufferSource,
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );

  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce as unknown as BufferSource },
      aesKey,
      padded as unknown as BufferSource
    )
  );

  // RFC 8188 header: salt(16) || rs(4, BE) || idlen(1) || keyid(65) || ciphertext
  const rsBytes = new Uint8Array(4);
  new DataView(rsBytes.buffer).setUint32(0, 4096, false);
  const header = concatBytes(salt, rsBytes, new Uint8Array([localPublicBytes.length]), localPublicBytes);

  return concatBytes(header, ciphertext);
}

export async function sendWebPushNotification(
  sub: PushSubscriptionInput,
  payloadJson: string,
  vapidKeys: StoredVapidKeys,
  ttlSeconds = 86400
): Promise<{ ok: boolean; status: number }> {
  const endpointUrl = new URL(sub.endpoint);
  const audience = `${endpointUrl.protocol}//${endpointUrl.host}`;
  const jwt = await createVapidJwt(audience, vapidKeys);
  const body = await encryptWebPushPayload(payloadJson, sub);

  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jwt}, k=${vapidKeys.publicKey}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttlSeconds),
      Urgency: 'high',
    },
    body: body as unknown as BodyInit,
  });

  return {
    ok: res.status >= 200 && res.status < 300,
    status: res.status,
  };
}
