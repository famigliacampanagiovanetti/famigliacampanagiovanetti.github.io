// Cifratura AES-GCM nel browser (WebCrypto). La chiave sta nel link riservato (dopo il #),
// quindi non viene mai inviata a nessun server.
const enc = new TextEncoder();
const dec = new TextDecoder();

export function toB64(bytes) {
  bytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
const toB64u = bytes => toB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = s => fromB64(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));

export const newKey = () => toB64u(crypto.getRandomValues(new Uint8Array(32)));
export const randomName = (n = 12) => toB64u(crypto.getRandomValues(new Uint8Array(n))).replace(/[-_]/g, 'x').toLowerCase();

const importKey = k => crypto.subtle.importKey('raw', fromB64u(k), 'AES-GCM', false, ['encrypt', 'decrypt']);

export async function encryptBytes(k, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await importKey(k), bytes));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return out;
}
export async function decryptBytes(k, bytes) {
  bytes = new Uint8Array(bytes);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await importKey(k), bytes.slice(12)));
}
export async function encryptJson(k, obj) {
  return { v: 1, d: toB64(await encryptBytes(k, enc.encode(JSON.stringify(obj)))) };
}
export async function decryptJson(k, o) {
  return JSON.parse(dec.decode(await decryptBytes(k, fromB64(o.d))));
}

// Legge la chiave riservata dal link (#k=...). Ritorna '' se assente.
export function keyFromHash() {
  const m = (location.hash || '').match(/[#&]k=([A-Za-z0-9_-]+)/);
  return m ? m[1] : '';
}
