/**
 * Optional export encryption: AES-256-GCM, key from PBKDF2-HMAC-SHA256 (310,000
 * iterations, 16-byte random salt), 12-byte random IV.
 * File layout: "LSENC1\n" (7 bytes) | salt (16) | iv (12) | ciphertext+tag.
 * docs/EXPORT_SCHEMA.md contains a 15-line Python decryptor.
 */
export const MAGIC = new TextEncoder().encode('LSENC1\n');
export const ITERATIONS = 310000;

async function key(password: string, salt: Uint8Array, iterations: number) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function encryptBytes(data: Uint8Array, password: string, iterations = ITERATIONS): Promise<Uint8Array> {
  if (password.length < 8) throw new Error('Use a passphrase of at least 8 characters.');
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(password, salt, iterations), data as BufferSource));
  const out = new Uint8Array(MAGIC.length + 28 + ct.length);
  out.set(MAGIC, 0); out.set(salt, 7); out.set(iv, 23); out.set(ct, 35); return out;
}
export async function decryptBytes(data: Uint8Array, password: string, iterations = ITERATIONS): Promise<Uint8Array> {
  if (new TextDecoder().decode(data.subarray(0, 7)) !== 'LSENC1\n') throw new Error('Not a Liber Samekh encrypted export');
  const salt = data.subarray(7, 23), iv = data.subarray(23, 35);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, await key(password, salt, iterations), data.subarray(35) as BufferSource));
}
