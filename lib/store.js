'use strict';
/**
 * Хранилище на обычных файлах.
 *
 *  data/config.json              — PIN кассира (хеш), токен киоска
 *  data/clients.json             — клиенты и балансы (без биометрии)
 *  data/transactions.jsonl       — журнал операций
 *  data/biometrics/<id>/face.json       — дескрипторы лица (числа, НЕ фотографии)
 *  data/biometrics/<id>/signature.json  — признаки подписи (числа, НЕ картинка)
 *
 * Если задана переменная LUMEN_BIO_KEY, биометрические файлы шифруются AES-256-GCM.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = process.env.LUMEN_DATA
  ? path.resolve(process.env.LUMEN_DATA)
  : path.join(__dirname, '..', 'data');
const BIO = path.join(ROOT, 'biometrics');
const F_CONFIG = path.join(ROOT, 'config.json');
const F_CLIENTS = path.join(ROOT, 'clients.json');
const F_TX = path.join(ROOT, 'transactions.jsonl');
const F_PRODUCTS = path.join(ROOT, 'products.json');

const BIO_KINDS = { face: 'face.json', signature: 'signature.json' };

let clients = new Map();
let products = new Map();
let config = {};
let bioKeyCache = null;

function mkdir(p) {
  fs.mkdirSync(p, { recursive: true, mode: 0o700 });
}

function atomicWrite(file, text) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, text, { mode: 0o600 });
  fs.renameSync(tmp, file);
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return fallback;
    throw e;
  }
}

/* ---------- config / PIN ---------- */

function hashPin(pin, salt) {
  return crypto.scryptSync(String(pin), salt, 32).toString('hex');
}

function init() {
  mkdir(ROOT);
  mkdir(BIO);
  config = readJson(F_CONFIG, {});
  let changed = false;
  let generatedPin = null;
  if (!config.kioskToken) {
    config.kioskToken = crypto.randomBytes(18).toString('base64url');
    changed = true;
  }
  if (!config.currency) {
    config.currency = '₸';
    changed = true;
  }
  if (!config.pinHash) {
    generatedPin = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    config.pinSalt = crypto.randomBytes(16).toString('hex');
    config.pinHash = hashPin(generatedPin, config.pinSalt);
    changed = true;
  }
  if (changed) atomicWrite(F_CONFIG, JSON.stringify(config, null, 2));

  const arr = readJson(F_CLIENTS, []);
  clients = new Map(arr.map((c) => [c.id, c]));

  let plist = readJson(F_PRODUCTS, null);
  if (plist === null) {
    plist = process.env.LUMEN_NO_DEMO ? [] : demoProducts();
    atomicWrite(F_PRODUCTS, JSON.stringify(plist, null, 2));
  }
  products = new Map(plist.map((p) => [p.id, p]));
  return { generatedPin };
}

function demoProducts() {
  const mk = (name, rub, icon, category) => ({
    id: crypto.randomUUID(), name, price: Math.round(rub * 100), icon, category, active: true, sold: 0, createdAt: new Date().toISOString(),
  });
  return [
    mk('Эспрессо', 900, '☕', 'Напитки'),
    mk('Капучино', 1400, '🥛', 'Напитки'),
    mk('Чай', 700, '🍵', 'Напитки'),
    mk('Вода 0,5 л', 500, '💧', 'Напитки'),
    mk('Круассан', 1100, '🥐', 'Выпечка'),
    mk('Чизкейк', 1900, '🍰', 'Десерты'),
    mk('Сэндвич', 2400, '🥪', 'Еда'),
    mk('Шоколад', 800, '🍫', 'Десерты'),
  ];
}

function checkPin(pin) {
  if (typeof pin !== 'string' || pin.length === 0 || pin.length > 64) return false;
  let expected;
  let got;
  if (process.env.LUMEN_PIN) {
    expected = crypto.createHash('sha256').update(String(process.env.LUMEN_PIN)).digest();
    got = crypto.createHash('sha256').update(pin).digest();
  } else {
    expected = Buffer.from(config.pinHash, 'hex');
    got = Buffer.from(hashPin(pin, config.pinSalt), 'hex');
  }
  return expected.length === got.length && crypto.timingSafeEqual(expected, got);
}

const getKioskToken = () => config.kioskToken;
const getCurrency = () => config.currency || '₸';

const STRICTNESS = ['soft', 'normal', 'strict'];

function saveConfig() {
  atomicWrite(F_CONFIG, JSON.stringify(config, null, 2));
}

function getSettings() {
  return {
    currency: getCurrency(),
    debtLimit: Number.isSafeInteger(config.debtLimit) && config.debtLimit > 0 ? config.debtLimit : 0, // 0 — без лимита
    strictness: STRICTNESS.includes(config.strictness) ? config.strictness : 'normal',
    merchant: config.merchant || 'Lumen Café',
    sound: config.sound !== false,
    pinFromEnv: !!process.env.LUMEN_PIN,
  };
}

/** Меняет настройки; бросает Error с понятным текстом, если значение некорректно. */
function updateSettings(patch) {
  if (patch.currency !== undefined) {
    const cur = String(patch.currency).trim();
    if (!cur || [...cur].length > 4) throw new Error('Валюта: от 1 до 4 символов');
    config.currency = cur;
  }
  if (patch.debtLimit !== undefined) {
    const v = patch.debtLimit;
    if (!Number.isSafeInteger(v) || v < 0 || v > 100_000_000_00) throw new Error('Некорректный лимит долга');
    config.debtLimit = v;
  }
  if (patch.merchant !== undefined) {
    const m = String(patch.merchant).trim().replace(/\s+/g, ' ');
    if (!m || [...m].length > 32) throw new Error('Название точки: от 1 до 32 символов');
    config.merchant = m;
  }
  if (patch.sound !== undefined) config.sound = !!patch.sound;
  if (patch.strictness !== undefined) {
    if (!STRICTNESS.includes(patch.strictness)) throw new Error('Некорректный уровень строгости');
    config.strictness = patch.strictness;
  }
  saveConfig();
  return getSettings();
}

function setPin(pin) {
  config.pinSalt = crypto.randomBytes(16).toString('hex');
  config.pinHash = hashPin(pin, config.pinSalt);
  saveConfig();
}

function resetKioskToken() {
  config.kioskToken = crypto.randomBytes(18).toString('base64url');
  saveConfig();
  return config.kioskToken;
}

/* ---------- clients ---------- */

function saveClients() {
  atomicWrite(F_CLIENTS, JSON.stringify([...clients.values()], null, 2));
}

/** Телефон → 7XXXXXXXXXX (пустая строка, если не похоже на номер). */
function normPhone(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
  if (d.length === 10) d = '7' + d;
  return d.length >= 11 && d.length <= 15 ? d : '';
}

const findByPhone = (phone) => {
  const k = normPhone(phone);
  if (!k) return null;
  for (const c of clients.values()) if (normPhone(c.phone) === k) return c;
  return null;
};

function publicClient(c) {
  return {
    id: c.id,
    name: c.name,
    phone: c.phone || '',
    hasAppPin: !!c.appPinHash,
    balance: c.balance,
    hasFace: !!c.face,
    hasSignature: !!c.signature,
    createdAt: c.createdAt,
  };
}

const listClients = () =>
  [...clients.values()]
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
    .map(publicClient);

const getClient = (id) => clients.get(id) || null;

function createClient({ name, phone = '', balance = 0 }) {
  const c = {
    id: crypto.randomUUID(),
    name,
    phone,
    balance,
    createdAt: new Date().toISOString(),
    face: null,
    signature: null,
  };
  clients.set(c.id, c);
  saveClients();
  return c;
}

function updateClient(id, patch) {
  const c = clients.get(id);
  if (!c) return null;
  if (typeof patch.name === 'string') c.name = patch.name;
  if (typeof patch.phone === 'string') c.phone = patch.phone;
  saveClients();
  return c;
}

const newAppPin = () => String(crypto.randomInt(0, 10000)).padStart(4, '0');

/** Выдаёт клиенту новый 4-значный код входа в приложение; возвращает его (хранится только хеш). */
function resetAppPin(id) {
  const c = clients.get(id);
  if (!c) return null;
  const pin = newAppPin();
  c.appPinSalt = crypto.randomBytes(12).toString('hex');
  c.appPinHash = hashPin(pin, c.appPinSalt);
  saveClients();
  return pin;
}

function checkAppPin(c, pin) {
  if (!c || !c.appPinHash || typeof pin !== 'string' || !/^\d{4}$/.test(pin)) return false;
  const a = Buffer.from(c.appPinHash, 'hex');
  const b = Buffer.from(hashPin(pin, c.appPinSalt), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function deleteClient(id) {
  if (!clients.has(id)) return false;
  clients.delete(id);
  saveClients();
  fs.rmSync(path.join(BIO, id), { recursive: true, force: true });
  return true;
}

/** Меняет баланс на delta (в минимальных единицах). Баланс может уходить в минус (долг). */
function adjustBalance(id, delta) {
  const c = clients.get(id);
  if (!c) return null;
  const before = c.balance;
  c.balance = before + delta;
  saveClients();
  return { client: c, before, after: c.balance };
}

/* ---------- biometrics ---------- */

function bioKey() {
  if (!process.env.LUMEN_BIO_KEY) return null;
  if (!bioKeyCache) bioKeyCache = crypto.scryptSync(process.env.LUMEN_BIO_KEY, 'lumen-bio-v1', 32);
  return bioKeyCache;
}

function seal(obj) {
  const key = bioKey();
  if (!key) return JSON.stringify({ enc: 0, data: obj });
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return JSON.stringify({
    enc: 1,
    iv: iv.toString('base64'),
    tag: c.getAuthTag().toString('base64'),
    data: ct.toString('base64'),
  });
}

function unseal(text) {
  const w = JSON.parse(text);
  if (!w.enc) return w.data;
  const key = bioKey();
  if (!key) throw new Error('Биометрия зашифрована — задайте LUMEN_BIO_KEY');
  const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(w.iv, 'base64'));
  d.setAuthTag(Buffer.from(w.tag, 'base64'));
  const plain = Buffer.concat([d.update(Buffer.from(w.data, 'base64')), d.final()]);
  return JSON.parse(plain.toString('utf8'));
}

function bioFile(id, kind) {
  if (!BIO_KINDS[kind]) throw new Error('unknown biometric kind');
  return path.join(BIO, id, BIO_KINDS[kind]);
}

function saveBio(id, kind, obj) {
  const c = clients.get(id);
  if (!c) throw new Error('client not found');
  mkdir(path.join(BIO, id));
  atomicWrite(bioFile(id, kind), seal(obj));
  c[kind] = { enrolledAt: new Date().toISOString() };
  saveClients();
}

function loadBio(id, kind) {
  try {
    return unseal(fs.readFileSync(bioFile(id, kind), 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}

function deleteBio(id, kind) {
  const c = clients.get(id);
  if (!c) return false;
  fs.rmSync(bioFile(id, kind), { force: true });
  c[kind] = null;
  saveClients();
  return true;
}

/* ---------- transactions ---------- */

function addTx(tx) {
  const full = { id: crypto.randomUUID(), ts: new Date().toISOString(), ...tx };
  fs.appendFileSync(F_TX, JSON.stringify(full) + '\n', { mode: 0o600 });
  return full;
}

function listTx({ clientId, limit = 50 } = {}) {
  let text;
  try {
    text = fs.readFileSync(F_TX, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
  const out = [];
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0 && out.length < limit; i--) {
    if (!lines[i]) continue;
    try {
      const t = JSON.parse(lines[i]);
      if (!clientId || t.clientId === clientId) out.push(t);
    } catch {
      /* битая строка — пропускаем */
    }
  }
  return out;
}

function allTx() {
  let text;
  try {
    text = fs.readFileSync(F_TX, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
  const out = [];
  for (const line of text.split('\n')) {
    if (!line) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      /* битая строка */
    }
  }
  return out;
}

function nextReceiptNo() {
  config.receiptSeq = (Number.isSafeInteger(config.receiptSeq) ? config.receiptSeq : 0) + 1;
  saveConfig();
  return config.receiptSeq;
}

/* ---------- products ---------- */

function saveProducts() {
  atomicWrite(F_PRODUCTS, JSON.stringify([...products.values()], null, 2));
}

const listProducts = () =>
  [...products.values()].sort((a, b) => a.category.localeCompare(b.category, 'ru') || a.name.localeCompare(b.name, 'ru'));
const getProduct = (id) => products.get(id) || null;

function createProduct({ name, price, icon = '', category = '' }) {
  const p = { id: crypto.randomUUID(), name, price, icon, category, active: true, sold: 0, createdAt: new Date().toISOString() };
  products.set(p.id, p);
  saveProducts();
  return p;
}

function updateProduct(id, patch) {
  const p = products.get(id);
  if (!p) return null;
  for (const k of ['name', 'price', 'icon', 'category', 'active']) if (patch[k] !== undefined) p[k] = patch[k];
  saveProducts();
  return p;
}

function deleteProduct(id) {
  if (!products.delete(id)) return false;
  saveProducts();
  return true;
}

function bumpSold(items) {
  let any = false;
  for (const it of items) {
    const p = products.get(it.productId);
    if (p) {
      p.sold = Math.max(0, (p.sold || 0) + it.qty);
      any = true;
    }
  }
  if (any) saveProducts();
}

module.exports = {
  init,
  normPhone,
  findByPhone,
  resetAppPin,
  checkAppPin,
  allTx,
  nextReceiptNo,
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  bumpSold,
  checkPin,
  getKioskToken,
  getCurrency,
  getSettings,
  updateSettings,
  setPin,
  resetKioskToken,
  listClients,
  getClient,
  publicClient,
  createClient,
  updateClient,
  deleteClient,
  adjustBalance,
  saveBio,
  loadBio,
  deleteBio,
  addTx,
  listTx,
  paths: { ROOT, BIO },
};
