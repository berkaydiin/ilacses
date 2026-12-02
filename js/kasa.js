// Şifreli kasa: dolap (ilaçlar, doz kayıtları) ve okutma geçmişi telefonda AES-GCM ile şifreli durur.
//
// Anahtar WebCrypto ile bu cihazda üretilir, dışarı aktarılamaz (extractable: false) ve IndexedDB'de
// CryptoKey nesnesi olarak saklanır: sayfadaki kod onu kullanabilir ama ham baytlarını okuyamaz.
// Neye karşı korur, neye karşı korumaz: docs/tehdit-modeli.md.
//
// Uygulama dolabı eşzamanlı (senkron) okur ve yazar. Bu yüzden kasa açılışta bir kez çözülür, bellekte tutulur;
// her değişiklik sırayla şifrelenip IndexedDB'ye yazılır.
//
// Eski sürümden taşıma kayıpsızdır: düz metin önce şifrelenip yazılır, geri okunup çözülür ve karşılaştırılır;
// ancak birebir aynıysa düz metin silinir. Herhangi bir adım başarısız olursa düz metin yerinde kalır.

export const SECRET_NAMES = ['ilacses.dolap.v1', 'ilacses.gecmis.v1'];
const DB_NAME = 'ilacses-kasa';
const STORE = 'kayit';
const KEY_ID = '__anahtar';
const AAD = new TextEncoder().encode('ilacses-kasa-v1');

function req(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }

function openDb(idb) {
  const r = idb.open(DB_NAME, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  return req(r);
}
const get = (db, k) => req(db.transaction(STORE).objectStore(STORE).get(k));
function put(db, k, v) {
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, 'readwrite');
    t.objectStore(STORE).put(v, k);
    t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
function del(db, k) {
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, 'readwrite');
    t.objectStore(STORE).delete(k);
    t.oncomplete = () => res(); t.onerror = () => rej(t.error);
  });
}

async function getKey(db, subtle) {
  const have = await get(db, KEY_ID);
  if (have) return have;
  const key = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await put(db, KEY_ID, key);
  return key;
}

async function encrypt(subtle, key, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: AAD }, key, new TextEncoder().encode(text));
  return { v: 1, iv, ct: new Uint8Array(ct) };
}
async function decrypt(subtle, key, rec) {
  const pt = await subtle.decrypt({ name: 'AES-GCM', iv: rec.iv, additionalData: AAD }, key, rec.ct);
  return new TextDecoder().decode(pt);
}

/** Şifreleme kullanılamıyorsa (çok eski tarayıcı, IndexedDB kapalı) eski davranış: düz localStorage */
function plainVault(storage) {
  return { encrypted: false, storage, flush: async () => {} };
}

/**
 * Kasayı açar. Döner: { encrypted, storage (getItem/setItem/removeItem, senkron), flush() }
 * idb ve subtle testler için verilebilir.
 */
export async function openVault({ storage = globalThis.localStorage, names = SECRET_NAMES, idb = globalThis.indexedDB, subtle = globalThis.crypto?.subtle } = {}) {
  if (!idb || !subtle) return plainVault(storage);
  let db, key;
  try { db = await openDb(idb); key = await getKey(db, subtle); } catch { return plainVault(storage); }

  const mem = new Map();
  for (const name of names) {
    let plain = null;
    try { plain = storage?.getItem(name) ?? null; } catch { /* yok */ }
    if (plain != null) {
      // Taşıma: yaz, geri oku, çöz, karşılaştır; ancak aynıysa düz metni sil
      try {
        await put(db, name, await encrypt(subtle, key, plain));
        const back = await decrypt(subtle, key, await get(db, name));
        if (back !== plain) throw new Error('doğrulama tutmadı');
        storage.removeItem(name);
      } catch {
        return plainVault(storage);            // hiçbir şey silinmedi; bu açılışta düz metinle devam
      }
      mem.set(name, plain);
      continue;
    }
    const rec = await get(db, name).catch(() => null);
    if (!rec) continue;
    try { mem.set(name, await decrypt(subtle, key, rec)); }
    catch {
      // Çözülemeyen kayıt (bozulma): silme, kenara al; uygulama boş dolapla açılır
      await put(db, `bozuk:${name}:${Date.now()}`, rec).catch(() => {});
      await del(db, name).catch(() => {});
    }
  }

  let chain = Promise.resolve();
  const dirty = new Set();
  const persist = (name) => {
    dirty.add(name);
    chain = chain.then(async () => {
      if (!dirty.delete(name)) return;              // aynı ad için bekleyen yazma birleştirildi
      if (mem.has(name)) await put(db, name, await encrypt(subtle, key, mem.get(name)));
      else await del(db, name);
    }).catch(() => {});
  };
  return {
    encrypted: true,
    storage: {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(k, String(v)); persist(k); },
      removeItem: (k) => { mem.delete(k); persist(k); },
    },
    flush: () => chain,
    /** Test ve tanılama için: diskte düz metin kalmadığını görmek */
    raw: (k) => get(db, k),
  };
}
