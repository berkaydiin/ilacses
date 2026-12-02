// Parolalı yedek: dolabın yedeği, kullanıcının parolasından türetilen anahtarla AES-GCM ile şifrelenir.
//
// Anahtar türetme: PBKDF2-SHA-256, 600.000 tekrar (OWASP 2023 önerisi), 16 bayt rastgele tuz.
// Dosya bir JSON: biçim adı, sürüm, KDF parametreleri, tuz, IV ve şifreli veri (base64). Parola hiçbir yere yazılmaz.
// Parola unutulursa yedek açılamaz; bunu kullanıcıya söylüyoruz.

export const BACKUP_FORMAT = 'ilacses-yedek';
export const PBKDF2_ITERATIONS = 600000;
export const MIN_PASSWORD = 8;
const AAD = new TextEncoder().encode('ilacses-yedek-v2');

const b64 = (u8) => { let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(password, salt, iterations, subtle) {
  const base = await subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export function isEncryptedBackup(text) {
  try { const j = JSON.parse(text); return j?.bicim === BACKUP_FORMAT && j.surum === 2; } catch { return false; }
}

export async function encryptBackup(plainJson, password, { iterations = PBKDF2_ITERATIONS, subtle = crypto.subtle } = {}) {
  if (!password || password.length < MIN_PASSWORD) throw new Error(`Parola en az ${MIN_PASSWORD} karakter olmalı.`);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, iterations, subtle);
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: AAD }, key, new TextEncoder().encode(plainJson)));
  return JSON.stringify({
    bicim: BACKUP_FORMAT, surum: 2, olusturma: new Date().toISOString().slice(0, 10),
    kdf: { ad: 'PBKDF2', ozet: 'SHA-256', tekrar: iterations, tuz: b64(salt) },
    sifre: { ad: 'AES-GCM', uzunluk: 256, iv: b64(iv) },
    veri: b64(ct),
  });
}

export async function decryptBackup(text, password, { subtle = crypto.subtle } = {}) {
  const j = JSON.parse(text);
  if (!isEncryptedBackup(text)) throw new Error('Bu dosya parolalı bir İlaçSes yedeği değil.');
  if (j.kdf?.ad !== 'PBKDF2' || j.kdf.ozet !== 'SHA-256' || j.sifre?.ad !== 'AES-GCM') throw new Error('Bu yedeğin biçimi tanınmıyor.');
  const key = await deriveKey(password || '', unb64(j.kdf.tuz), j.kdf.tekrar, subtle);
  try {
    const pt = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(j.sifre.iv), additionalData: AAD }, key, unb64(j.veri));
    return new TextDecoder().decode(pt);
  } catch {
    throw new Error('Parola yanlış ya da dosya bozulmuş. Yedek açılamadı.');
  }
}
