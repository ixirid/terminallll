'use strict';
/**
 * Lumen Bank — касса (ПК) + киоск (телефон) с оплатой по лицу и подписи.
 *
 *   Касса:  http://localhost:3000        (PIN при входе)
 *   Киоск:  https://<IP-компьютера>:3443/kiosk   (адрес и QR показывает касса)
 */
const path = require('path');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const express = require('express');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');

const store = require('./lib/store');
const face = require('./lib/face');
const signature = require('./lib/signature');
const { ensureCert, lanAddresses } = require('./lib/tls');

const HTTP_PORT = Number(process.env.PORT || 3000);
const HTTPS_PORT = Number(process.env.HTTPS_PORT || 3443);
const KIOSK_HTTP_PORT = Number(process.env.KIOSK_HTTP_PORT || 3080); // киоск и приложение клиента по http в локальной сети (для iOS-приложения)
const HTTP_HOST = process.env.LUMEN_HTTP_HOST || '127.0.0.1'; // касса по http — только с этого ПК
const MAX_ATTEMPTS = 3; // попыток подтвердить оплату
const LOCK_AFTER = 5; // неудач подряд ...
const LOCK_WINDOW = 10 * 60 * 1000; // ... за 10 минут блокируют оплату клиента
const ANON_LOCK = 8; // неудачных поисков клиента подряд (за то же окно) — поиск блокируется
const ANON = '__anon__';
const DEBT_WAIT = 90 * 1000; // сколько ждём решения кассира про долг
const CHOOSE_TTL = 3 * 60 * 1000; // клиент выбирает способ оплаты
const QR_KEEP = 10 * 60 * 1000; // сколько приложение клиента может узнать итог оплаты
const SESSION_TTL = { enroll_face: 3 * 60 * 1000, enroll_signature: 3 * 60 * 1000, pay: 2 * 60 * 1000, identify: 2 * 60 * 1000 };
const MAX_AMOUNT = 100_000_000_00; // 100 млн в минимальных единицах

const { generatedPin } = store.init();

const NBSP = '\u00A0';
const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const fmt = (minor) => `${nf.format(minor / 100)}${NBSP}${store.getCurrency()}`;

/** Строгость сверки из настроек: множители порогов лица и подписи. */
const STRICT = { soft: { face: 1.1, sig: 1.2 }, normal: { face: 1, sig: 1 }, strict: { face: 0.9, sig: 0.8 } };
function matchOpts() {
  const k = STRICT[store.getSettings().strictness] || STRICT.normal;
  return {
    face: { frameThreshold: face.DEFAULTS.frameThreshold * k.face, meanThreshold: face.DEFAULTS.meanThreshold * k.face },
    sig: { slack: k.sig },
  };
}
const app = express();
app.disable('x-powered-by');

/* ====================== авторизация кассира ====================== */

const sessions = new Map(); // cookie-токен -> время истечения
const loginFails = new Map(); // ip -> { count, until }

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function isAuthed(req) {
  const token = parseCookies(req.headers.cookie).lumen_s;
  const exp = token && sessions.get(token);
  if (!exp) return false;
  if (exp < Date.now()) {
    sessions.delete(token);
    return false;
  }
  return true;
}

const requireAuth = (req, res, next) =>
  isAuthed(req) ? next() : res.status(401).json({ error: 'auth', message: 'Нужно войти' });

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use(express.json({ limit: '100kb' }));

app.get('/api/me', (req, res) => res.json({ authed: isAuthed(req), currency: store.getCurrency() }));

/** Проверка PIN с защитой от перебора: 5 ошибок с одного адреса — минута паузы. */
function pinGate(req, pin) {
  const ip = req.socket.remoteAddress || '?';
  const f = loginFails.get(ip);
  const now = Date.now();
  if (f && f.until > now) return 'locked';
  if (!store.checkPin(String(pin ?? ''))) {
    const prev = f && f.until && f.until <= now ? 0 : (f && f.count) || 0; // счётчик сбрасывается только после окончания паузы
    const n = prev + 1;
    loginFails.set(ip, { count: n, until: n >= 5 ? now + 60_000 : 0 });
    return 'bad';
  }
  loginFails.delete(ip);
  return 'ok';
}

app.post('/api/login', (req, res) => {
  const g = pinGate(req, req.body?.pin);
  if (g === 'locked') return res.status(429).json({ error: 'locked', message: 'Слишком много попыток. Подождите минуту.' });
  if (g === 'bad') return res.status(401).json({ error: 'pin', message: 'Неверный PIN' });
  const token = crypto.randomBytes(24).toString('base64url');
  sessions.set(token, Date.now() + 12 * 3600 * 1000);
  const secure = req.socket.encrypted ? '; Secure' : '';
  res.setHeader('Set-Cookie', `lumen_s=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${secure}`);
  res.json({ ok: true, currency: store.getCurrency() });
});

app.post('/api/logout', (req, res) => {
  sessions.delete(parseCookies(req.headers.cookie).lumen_s);
  res.setHeader('Set-Cookie', 'lumen_s=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
  res.json({ ok: true });
});

/* ====================== клиенты и баланс ====================== */

const cleanName = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, 60) : '');
const cleanPhone = (v) => (typeof v === 'string' ? v.trim().slice(0, 30) : '');
/** Проверка телефона: пусто — можно; иначе нужен нормальный номер, уникальный среди клиентов. */
function phoneProblem(phone, selfId) {
  if (!phone) return null;
  if (!store.normPhone(phone)) return 'Телефон: укажите номер в международном формате, например +7 701 123 45 67';
  const other = store.findByPhone(phone);
  if (other && other.id !== selfId) return `Этот номер уже у клиента «${other.name}»`;
  return null;
}
const isMinor = (v) => Number.isSafeInteger(v) && v > 0 && v <= MAX_AMOUNT;

app.get('/api/clients', requireAuth, (req, res) => res.json({ clients: store.listClients() }));

app.post('/api/clients', requireAuth, (req, res) => {
  const name = cleanName(req.body?.name);
  if (!name) return res.status(400).json({ message: 'Введите имя клиента' });
  const start = req.body?.balance ?? 0;
  if (!Number.isSafeInteger(start) || Math.abs(start) > MAX_AMOUNT) {
    return res.status(400).json({ message: 'Некорректный начальный баланс' });
  }
  const phone = cleanPhone(req.body?.phone);
  const bad = phoneProblem(phone, null);
  if (bad) return res.status(400).json({ message: bad });
  const c = store.createClient({ name, phone, balance: start });
  const appPin = store.resetAppPin(c.id);
  if (start !== 0) {
    store.addTx({ clientId: c.id, type: start > 0 ? 'topup' : 'withdraw', amount: Math.abs(start), balanceAfter: start, note: 'Начальный баланс' });
  }
  broadcastCashiers({ type: 'clients' });
  res.json({ client: store.publicClient(c), appPin });
});

app.post('/api/clients/:id/app-pin', requireAuth, (req, res) => {
  const pin = store.resetAppPin(req.params.id);
  if (!pin) return res.status(404).json({ message: 'Клиент не найден' });
  for (const [t, e] of clientSessions) if (e.clientId === req.params.id) clientSessions.delete(t);
  broadcastCashiers({ type: 'clients' });
  res.json({ appPin: pin });
});

app.patch('/api/clients/:id', requireAuth, (req, res) => {
  const patch = {};
  if (req.body?.name !== undefined) {
    patch.name = cleanName(req.body.name);
    if (!patch.name) return res.status(400).json({ message: 'Имя не может быть пустым' });
  }
  if (req.body?.phone !== undefined) {
    patch.phone = cleanPhone(req.body.phone);
    const bad = phoneProblem(patch.phone, req.params.id);
    if (bad) return res.status(400).json({ message: bad });
  }
  const c = store.updateClient(req.params.id, patch);
  if (!c) return res.status(404).json({ message: 'Клиент не найден' });
  broadcastCashiers({ type: 'clients' });
  res.json({ client: store.publicClient(c) });
});

app.delete('/api/clients/:id', requireAuth, (req, res) => {
  if (active && active.clientId === req.params.id) {
    return res.status(409).json({ message: 'С этим клиентом сейчас идёт операция на киоске' });
  }
  if (!store.deleteClient(req.params.id)) return res.status(404).json({ message: 'Клиент не найден' });
  broadcastCashiers({ type: 'clients' });
  res.json({ ok: true });
});

/** Пополнение/списание на кассе. Баланс может уйти в минус — это долг. */
app.post('/api/clients/:id/balance', requireAuth, (req, res) => {
  const { op, amount, note } = req.body || {};
  if (!['add', 'sub'].includes(op) || !isMinor(amount)) {
    return res.status(400).json({ message: 'Укажите сумму больше нуля' });
  }
  const r = store.adjustBalance(req.params.id, op === 'add' ? amount : -amount);
  if (!r) return res.status(404).json({ message: 'Клиент не найден' });
  const tx = store.addTx({
    clientId: r.client.id,
    type: op === 'add' ? 'topup' : 'withdraw',
    amount,
    balanceAfter: r.after,
    note: typeof note === 'string' ? note.slice(0, 120) : '',
  });
  broadcastCashiers({ type: 'clients' });
  res.json({ client: store.publicClient(r.client), transaction: tx });
});

app.get('/api/clients/:id/transactions', requireAuth, (req, res) => {
  if (!store.getClient(req.params.id)) return res.status(404).json({ message: 'Клиент не найден' });
  res.json({ transactions: store.listTx({ clientId: req.params.id, limit: 30 }) });
});

app.delete('/api/clients/:id/:kind(face|signature)', requireAuth, (req, res) => {
  if (active && active.clientId === req.params.id) {
    return res.status(409).json({ message: 'С этим клиентом сейчас идёт операция на киоске' });
  }
  if (!store.deleteBio(req.params.id, req.params.kind)) return res.status(404).json({ message: 'Клиент не найден' });
  broadcastCashiers({ type: 'clients' });
  res.json({ ok: true });
});

/* ====================== товары и текущий заказ ====================== */

const cleanText = (v, n) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, n) : '');
const cleanIcon = (v) => (typeof v === 'string' ? [...v.trim()].slice(0, 2).join('') : '');

function productInput(b, partial) {
  const out = {};
  if (!partial || b.name !== undefined) {
    out.name = cleanText(b.name, 60);
    if (!out.name) return { error: 'Введите название товара' };
  }
  if (!partial || b.price !== undefined) {
    if (!isMinor(b.price)) return { error: 'Цена должна быть больше нуля' };
    out.price = b.price;
  }
  if (b.icon !== undefined) out.icon = cleanIcon(b.icon);
  if (!partial || b.category !== undefined) out.category = cleanText(b.category, 30) || 'Разное';
  if (b.active !== undefined) out.active = !!b.active;
  return { value: out };
}

app.get('/api/products', requireAuth, (req, res) => res.json({ products: store.listProducts() }));

app.post('/api/products', requireAuth, (req, res) => {
  const r = productInput(req.body || {}, false);
  if (r.error) return res.status(400).json({ message: r.error });
  const p = store.createProduct(r.value);
  broadcastCashiers({ type: 'products' });
  res.json({ product: p });
});

app.patch('/api/products/:id', requireAuth, (req, res) => {
  const r = productInput(req.body || {}, true);
  if (r.error) return res.status(400).json({ message: r.error });
  const p = store.updateProduct(req.params.id, r.value);
  if (!p) return res.status(404).json({ message: 'Товар не найден' });
  broadcastCashiers({ type: 'products' });
  pushOrder();
  res.json({ product: p });
});

app.delete('/api/products/:id', requireAuth, (req, res) => {
  if (!store.deleteProduct(req.params.id)) return res.status(404).json({ message: 'Товар не найден' });
  order.items = order.items.filter((i) => i.productId !== req.params.id);
  broadcastCashiers({ type: 'products' });
  pushOrder();
  res.json({ ok: true });
});

/** Текущий заказ: что кассир набрал. Цены и названия всегда берутся из каталога. */
let order = { items: [], manual: 0 };

function resolveOrder() {
  const lines = [];
  for (const it of order.items) {
    const p = store.getProduct(it.productId);
    if (!p) continue;
    lines.push({ productId: p.id, name: p.name, icon: p.icon, price: p.price, qty: it.qty, sum: p.price * it.qty });
  }
  if (order.manual > 0) lines.push({ productId: null, name: 'Сумма вручную', icon: '', price: order.manual, qty: 1, sum: order.manual });
  return {
    items: lines,
    manual: order.manual,
    total: lines.reduce((a, l) => a + l.sum, 0),
    count: lines.reduce((a, l) => a + l.qty, 0),
  };
}

function pushOrder() {
  const o = resolveOrder();
  broadcastCashiers({ type: 'order', order: o });
  sendKiosk({ type: 'order', order: o });
}

app.get('/api/order', requireAuth, (req, res) => res.json({ order: resolveOrder() }));

app.put('/api/order', requireAuth, (req, res) => {
  if (active) return res.status(409).json({ error: 'busy', message: 'Идёт оплата — завершите или отмените её' });
  const b = req.body || {};
  const manual = b.manual ?? 0;
  if (!Number.isSafeInteger(manual) || manual < 0 || manual > MAX_AMOUNT) return res.status(400).json({ message: 'Некорректная сумма' });
  const merged = new Map();
  for (const it of Array.isArray(b.items) ? b.items.slice(0, 200) : []) {
    if (!it || typeof it.productId !== 'string' || !store.getProduct(it.productId)) continue;
    if (!Number.isSafeInteger(it.qty) || it.qty < 1 || it.qty > 999) return res.status(400).json({ message: 'Количество: от 1 до 999' });
    merged.set(it.productId, Math.min(999, (merged.get(it.productId) || 0) + it.qty));
  }
  const next = { items: [...merged].map(([productId, qty]) => ({ productId, qty })), manual };
  const prev = order;
  order = next;
  if (resolveOrder().total > MAX_AMOUNT) {
    order = prev;
    return res.status(400).json({ message: 'Слишком большая сумма заказа' });
  }
  pushOrder();
  res.json({ order: resolveOrder() });
});

/** Кассир нажал «Оплатить»: киоск показывает чек и просит клиента выбрать способ. */
app.post('/api/checkout', requireAuth, async (req, res) => {
  const o = resolveOrder();
  if (o.total <= 0) return res.status(400).json({ message: 'Добавьте товары или введите сумму' });
  if (!kioskOnline()) return res.status(409).json({ error: 'kiosk_offline', message: 'Киоск не подключён' });
  if (active) return res.status(409).json({ error: 'busy', message: 'На киоске уже идёт операция' });
  const qrToken = crypto.randomBytes(18).toString('base64url');
  const url = `${kioskWs.baseUrl}/app#pay=${qrToken}`;
  const qrSvg = await QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#12172b', light: '#0000' } });
  if (active) return res.status(409).json({ error: 'busy', message: 'На киоске уже идёт операция' });
  if (!kioskOnline()) return res.status(409).json({ error: 'kiosk_offline', message: 'Киоск не подключён' });
  startSession({
    kind: 'pay',
    stage: 'choose',
    method: null,
    clientId: null,
    clientName: null,
    anon: true,
    amount: o.total,
    allowDebt: false,
    items: o.items.map(({ productId, name, icon, price, qty, sum }) => ({ productId, name, icon, price, qty, sum })),
    fromOrder: true,
    qrToken,
    qrSvg,
    challenge: pickChallenge(),
  });
  armTimer(CHOOSE_TTL);
  sendKioskStart();
  res.json({ ok: true, session: publicSession() });
});

/* ====================== сессии на киоске ====================== */

let active = null; // единственная текущая операция на киоске
let kioskWs = null;
const cashierSockets = new Set();
const failures = new Map(); // clientId -> [время неудачной проверки]

const kioskOnline = () => !!kioskWs && kioskWs.readyState === 1;

function send(ws, msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}
const sendKiosk = (msg) => send(kioskWs, msg);
const broadcastCashiers = (msg) => cashierSockets.forEach((ws) => send(ws, msg));

function recentFailures(clientId) {
  const now = Date.now();
  const list = (failures.get(clientId) || []).filter((t) => now - t < LOCK_WINDOW);
  failures.set(clientId, list);
  return list;
}
const isLocked = (key, limit = LOCK_AFTER) => recentFailures(key).length >= limit;
const anonLocked = () => isLocked(ANON, ANON_LOCK);

/** Клиенты, у которых есть эталон выбранного способа (для поиска по лицу/подписи). */
function candidatesFor(method) {
  return store
    .listClients()
    .filter((c) => (method === 'face' ? c.hasFace : c.hasSignature))
    .map((c) => ({ id: c.id, data: store.loadBio(c.id, method) }))
    .filter((c) => c.data);
}

/** Можно ли уйти в долг на такую сумму с учётом лимита из настроек. */
function debtAllowed(client, amount) {
  const limit = store.getSettings().debtLimit;
  return limit === 0 || client.balance - amount >= -limit;
}

/** Что касса знает о текущей операции (никаких биометрических данных). */
function publicSession() {
  if (!active) return null;
  return {
    id: active.id,
    kind: active.kind,
    method: active.method || null,
    stage: active.stage || 'verify',
    clientId: active.clientId,
    clientName: active.clientName,
    anon: !!active.anon,
    pendingDebt: !!active.pendingDebt,
    amount: active.amount || 0,
    attempt: active.attempts + 1,
    maxAttempts: MAX_ATTEMPTS,
  };
}

function startSession(def) {
  active = { id: crypto.randomUUID(), attempts: 0, fails: 0, startedAt: Date.now(), ...def };
  armTimer(SESSION_TTL[def.kind]);
  return active;
}

function armTimer(ms) {
  clearTimeout(active.timer);
  const id = active.id;
  active.timer = setTimeout(() => {
    if (active && active.id === id) endSession({ ok: false, reason: 'timeout', title: 'Время вышло', message: 'Время ожидания истекло', kioskMessage: 'Попросите кассира повторить' });
  }, ms);
}

const pickChallenge = () => 'turn';

function sendKioskStart() {
  const s = active;
  const base = { sessionId: s.id, name: s.clientName };
  if (s.kind === 'enroll_face') sendKiosk({ type: 'enroll_face', ...base });
  else if (s.kind === 'enroll_signature') sendKiosk({ type: 'enroll_signature', ...base, samplesNeeded: 5 });
  else if (s.kind === 'identify') {
    sendKiosk({ type: 'identify', sessionId: s.id, method: s.method, challenge: s.challenge, attempt: s.attempts + 1, maxAttempts: MAX_ATTEMPTS });
  } else if (s.stage === 'choose') {
    const list = store.listClients();
    sendKiosk({
      type: 'pay',
      stage: 'choose',
      sessionId: s.id,
      amount: s.amount,
      items: s.items,
      currency: store.getCurrency(),
      merchant: store.getSettings().merchant,
      methods: { qr: true, face: list.some((c) => c.hasFace), signature: list.some((c) => c.hasSignature) },
      qr: s.qrSvg,
      qrClient: s.qrViewerName || null,
    });
  } else {
    sendKiosk({
      type: 'pay',
      stage: 'verify',
      ...base,
      method: s.method,
      amount: s.amount,
      items: s.items || null,
      canBack: !!s.fromOrder && !s.noBack && !s.pendingDebt,
      currency: store.getCurrency(),
      challenge: s.challenge,
      attempt: s.attempts + 1,
      maxAttempts: MAX_ATTEMPTS,
    });
  }
  broadcastCashiers({ type: 'session', session: publicSession() });
}

/** Завершает операцию: гасит таймер, сообщает кассе и киоску. */
function endSession(result) {
  if (!active) return;
  const s = active;
  clearTimeout(s.timer);
  active = null;
  if (s.qrToken) rememberQr(s, result);

  broadcastCashiers({
    type: 'session_end',
    ok: !!result.ok,
    kind: s.kind,
    method: s.method || null,
    clientId: s.clientId,
    clientName: s.clientName,
    amount: s.amount || 0,
    stage: s.stage || null,
    reason: result.reason || null,
    message: result.message || '',
    transaction: result.transaction || null,
  });
  broadcastCashiers({ type: 'clients' });

  if (result.cancelled) {
    sendKiosk({ type: 'idle' });
  } else {
    sendKiosk({
      type: 'result',
      ok: !!result.ok,
      kind: s.kind,
      title: result.title || (result.ok ? 'Готово' : 'Не удалось'),
      message: result.kioskMessage || '',
      name: s.clientName,
      amount: s.kind === 'pay' && result.ok ? s.amount : null,
      items: s.kind === 'pay' && result.ok ? s.items || null : null,
      method: s.method || null,
      receiptNo: result.transaction?.receiptNo || null,
      merchant: store.getSettings().merchant,
      currency: store.getCurrency(),
    });
  }
}

app.post('/api/clients/:id/enroll/:kind(face|signature)', requireAuth, (req, res) => {
  const c = store.getClient(req.params.id);
  if (!c) return res.status(404).json({ message: 'Клиент не найден' });
  if (!kioskOnline()) return res.status(409).json({ error: 'kiosk_offline', message: 'Киоск не подключён' });
  if (active) return res.status(409).json({ error: 'busy', message: 'На киоске уже идёт операция' });
  startSession({
    kind: req.params.kind === 'face' ? 'enroll_face' : 'enroll_signature',
    clientId: c.id,
    clientName: c.name,
  });
  sendKioskStart();
  res.json({ ok: true, session: publicSession() });
});

app.post('/api/pay', requireAuth, (req, res) => {
  const { clientId, method, allowDebt, useOrder } = req.body || {};
  let amount = req.body && req.body.amount;
  let orderItems = null;
  if (useOrder) { // оплата текущего заказа с кассы выбранным клиентом: сумма и чек берутся из заказа
    const o = resolveOrder();
    amount = o.total;
    orderItems = o.items.map(({ productId, name, icon, price, qty, sum }) => ({ productId, name, icon, price, qty, sum }));
  }
  const anon = !clientId; // клиент не выбран — найдём его по лицу/подписи
  const c = anon ? null : store.getClient(clientId);
  if (!anon && !c) return res.status(404).json({ message: 'Клиент не найден' });
  if (!['face', 'signature'].includes(method)) return res.status(400).json({ message: 'Выберите способ оплаты' });
  if (!isMinor(amount)) return res.status(400).json({ message: 'Введите сумму больше нуля' });
  if (!kioskOnline()) return res.status(409).json({ error: 'kiosk_offline', message: 'Киоск не подключён' });
  if (active) return res.status(409).json({ error: 'busy', message: 'На киоске уже идёт операция' });

  if (anon) {
    const guard = anonGuard(method);
    if (guard) return res.status(guard.status).json(guard.body);
    startSession({ kind: 'pay', method, clientId: null, clientName: null, anon: true, amount, allowDebt: false, challenge: pickChallenge() });
    sendKioskStart();
    return res.json({ ok: true, session: publicSession() });
  }

  if (!c[method]) {
    return res.status(409).json({
      error: 'not_enrolled',
      message: method === 'face' ? 'У клиента не добавлено лицо' : 'У клиента не добавлена подпись',
    });
  }
  if (isLocked(c.id)) {
    return res.status(423).json({ error: 'locked', message: 'Оплата клиента временно заблокирована после неудачных попыток' });
  }
  const short = amount - c.balance;
  if (!allowDebt && short > 0) {
    return res.status(409).json({ error: 'insufficient', message: 'Недостаточно средств', balance: c.balance, shortfall: short, canDebt: debtAllowed(c, amount), debtLimit: store.getSettings().debtLimit });
  }
  if (short > 0 && !debtAllowed(c, amount)) {
    return res.status(409).json({ error: 'debt_limit', message: `Превышен лимит долга (${fmt(store.getSettings().debtLimit)})` });
  }
  startSession({ kind: 'pay', method, clientId: c.id, clientName: c.name, amount, allowDebt: !!allowDebt, challenge: pickChallenge(),
    ...(orderItems ? { items: orderItems, fromOrder: true, noBack: true } : {}) });
  sendKioskStart();
  res.json({ ok: true, session: publicSession() });
});

/** Общие проверки для режимов «найти клиента» (оплата без выбора и «Определить клиента»). */
function anonGuard(method) {
  if (anonLocked()) {
    return { status: 423, body: { error: 'locked', message: 'Поиск клиента временно заблокирован после серии неудач. Выберите клиента вручную или подождите.' } };
  }
  if (!candidatesFor(method).length) {
    return { status: 409, body: { error: 'nobody_enrolled', message: method === 'face' ? 'Ни у одного клиента пока не добавлено лицо' : 'Ни у одного клиента пока не добавлена подпись' } };
  }
  return null;
}

/** «Определить клиента»: клиент расписывается (или смотрит в камеру) — касса открывает его профиль. */
app.post('/api/identify', requireAuth, (req, res) => {
  const method = req.body?.method;
  if (!['face', 'signature'].includes(method)) return res.status(400).json({ message: 'Выберите способ' });
  if (!kioskOnline()) return res.status(409).json({ error: 'kiosk_offline', message: 'Киоск не подключён' });
  if (active) return res.status(409).json({ error: 'busy', message: 'На киоске уже идёт операция' });
  const guard = anonGuard(method);
  if (guard) return res.status(guard.status).json(guard.body);
  startSession({ kind: 'identify', method, clientId: null, clientName: null, anon: true, challenge: pickChallenge() });
  sendKioskStart();
  res.json({ ok: true, session: publicSession() });
});

/** Кассир подтверждает оплату в долг (после «недостаточно средств» при поиске клиента). */
app.post('/api/session/debt', requireAuth, (req, res) => {
  if (!active || !active.pendingDebt) return res.status(409).json({ message: 'Сейчас нечего подтверждать' });
  const c = store.getClient(active.clientId);
  if (!c || !debtAllowed(c, active.amount)) {
    endSession({ ok: false, reason: 'debt_limit', title: 'Оплата отклонена', message: 'Превышен лимит долга', kioskMessage: 'Обратитесь к кассиру' });
    return res.status(409).json({ message: 'Превышен лимит долга' });
  }
  active.allowDebt = true;
  active.pendingDebt = false;
  armTimer(SESSION_TTL.pay);
  finishPayment();
  res.json({ ok: true });
});

app.post('/api/session/cancel', requireAuth, (req, res) => {
  endSession({ ok: false, cancelled: true, reason: 'cancelled', message: 'Операция отменена' });
  res.json({ ok: true });
});

/* ---------- сообщения от киоска ---------- */

function failAttempt(reason, kioskMessage) {
  active.attempts += 1;
  const key = active.clientId || ANON;
  recentFailures(key).push(Date.now());
  if (active.attempts >= MAX_ATTEMPTS || (active.clientId ? isLocked(key) : anonLocked())) {
    const finding = active.kind === 'identify';
    return endSession({
      ok: false,
      reason: 'declined',
      title: finding ? 'Клиент не найден' : 'Оплата отклонена',
      message: finding ? 'Клиент не найден: подпись или лицо не совпали ни с одним профилем' : 'Не удалось подтвердить личность клиента',
      kioskMessage: finding ? 'Попросите кассира повторить' : 'Попросите кассира повторить оплату',
    });
  }
  active.challenge = pickChallenge();
  sendKiosk({
    type: 'retry',
    sessionId: active.id,
    challenge: active.challenge,
    attempt: active.attempts + 1,
    maxAttempts: MAX_ATTEMPTS,
    message: kioskMessage || 'Не получилось подтвердить. Попробуйте ещё раз',
  });
  broadcastCashiers({ type: 'session', session: publicSession(), note: reason });
}

function failEnroll(message) {
  active.fails += 1;
  if (active.fails >= MAX_ATTEMPTS) {
    return endSession({ ok: false, reason: 'enroll_failed', title: 'Не удалось сохранить', message, kioskMessage: 'Попросите кассира повторить' });
  }
  sendKiosk({ type: 'enroll_retry', sessionId: active.id, message });
}

/** Оплата подтверждена личностью клиента: решаем, хватает ли денег и можно ли в долг. */
function settlePayment() {
  const c = store.getClient(active.clientId);
  if (!c) return endSession({ ok: false, reason: 'no_client', title: 'Ошибка', message: 'Клиент удалён' });
  const short = active.amount - c.balance;
  if (short <= 0) return finishPayment();
  if (!debtAllowed(c, active.amount)) {
    return endSession({
      ok: false,
      reason: 'insufficient',
      title: 'Недостаточно средств',
      message: `${c.name}: не хватает ${fmt(short)}, лимит долга превышен`,
      kioskMessage: 'Обратитесь к кассиру',
    });
  }
  if (active.allowDebt) return finishPayment();
  // клиента нашли автоматически — кассир решает, оформлять ли долг
  active.pendingDebt = true;
  armTimer(DEBT_WAIT);
  sendKiosk({ type: 'hold', sessionId: active.id, text: 'Кассир подтверждает оплату…' });
  broadcastCashiers({ type: 'session', session: publicSession() });
  broadcastCashiers({ type: 'debt_needed', session: publicSession(), client: store.publicClient(c), amount: active.amount, shortfall: short });
}

function finishPayment() {
  const c = store.getClient(active.clientId);
  if (!c) return endSession({ ok: false, reason: 'no_client', title: 'Ошибка', message: 'Клиент удалён' });
  if (!active.allowDebt && c.balance < active.amount) {
    return endSession({
      ok: false,
      reason: 'insufficient',
      title: 'Недостаточно средств',
      message: 'За время проверки баланс клиента изменился — средств не хватает',
      kioskMessage: 'Обратитесь к кассиру',
    });
  }
  if (c.balance < active.amount && !debtAllowed(c, active.amount)) {
    return endSession({ ok: false, reason: 'debt_limit', title: 'Оплата отклонена', message: 'Превышен лимит долга', kioskMessage: 'Обратитесь к кассиру' });
  }
  const r = store.adjustBalance(c.id, -active.amount);
  const items = active.items || [{ productId: null, name: 'Оплата', price: active.amount, qty: 1, sum: active.amount }];
  const tx = store.addTx({
    clientId: c.id,
    clientName: c.name,
    type: 'payment',
    method: active.method,
    amount: active.amount,
    items,
    receiptNo: store.nextReceiptNo(),
    balanceBefore: r.before,
    balanceAfter: r.after,
    onCredit: r.after < 0,
    auto: !!active.anon,
  });
  failures.delete(c.id);
  if (active.fromOrder) {
    store.bumpSold(items.filter((i) => i.productId));
    order = { items: [], manual: 0 };
    pushOrder();
  }
  endSession({ ok: true, title: 'Оплата принята', message: 'Оплата прошла успешно', transaction: tx });
}

function onKioskMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'cancel') {
    if (active && msg.sessionId === active.id) endSession({ ok: false, cancelled: true, reason: 'cancelled', message: 'Клиент отменил операцию на киоске' });
    return;
  }
  if (!active || msg.sessionId !== active.id) return;
  try {
    switch (msg.type) {
      case 'progress':
        broadcastCashiers({ type: 'progress', text: String(msg.text || '').slice(0, 80) });
        break;

      case 'choose': {
        if (active.kind !== 'pay' || active.stage !== 'choose') return;
        const m = msg.method;
        if (!['face', 'signature'].includes(m)) return;
        if (anonLocked()) return sendKiosk({ type: 'choose_error', sessionId: active.id, message: 'Этот способ временно недоступен. Выберите другой' });
        if (!candidatesFor(m).length) return sendKiosk({ type: 'choose_error', sessionId: active.id, message: m === 'face' ? 'Оплата по лицу пока никому не подключена' : 'Оплата по подписи пока никому не подключена' });
        active.method = m;
        active.stage = 'verify';
        active.challenge = pickChallenge();
        armTimer(SESSION_TTL.pay);
        return sendKioskStart();
      }

      case 'back': {
        if (active.kind !== 'pay' || active.stage !== 'verify' || !active.fromOrder || active.noBack || active.pendingDebt) return;
        active.method = null;
        active.stage = 'choose';
        armTimer(CHOOSE_TTL);
        return sendKioskStart();
      }

      case 'face_enroll': {
        if (active.kind !== 'enroll_face') return;
        const chk = face.checkEnrollment(msg.frames);
        if (!chk.ok) return failEnroll(chk.reason);
        const others = store
          .listClients()
          .filter((o) => o.id !== active.clientId && o.hasFace)
          .map((o) => ({ id: o.id, descriptors: store.loadBio(o.id, 'face')?.descriptors || [] }))
          .filter((o) => o.descriptors.length);
        const dupId = face.findDuplicate(chk.descriptors, others);
        if (dupId) {
          const other = store.getClient(dupId);
          return endSession({
            ok: false,
            reason: 'duplicate',
            title: 'Лицо уже добавлено',
            message: `Это лицо уже привязано к клиенту «${other ? other.name : '—'}»`,
            kioskMessage: 'Обратитесь к кассиру',
          });
        }
        store.saveBio(active.clientId, 'face', { version: 1, createdAt: new Date().toISOString(), descriptors: chk.descriptors });
        return endSession({ ok: true, title: 'Лицо добавлено', message: 'Лицо сохранено' });
      }

      case 'signature_enroll': {
        if (active.kind !== 'enroll_signature') return;
        const chk = signature.enroll(msg.samples);
        if (!chk.ok) return failEnroll(chk.reason);
        store.saveBio(active.clientId, 'signature', { createdAt: new Date().toISOString(), ...chk.record });
        return endSession({ ok: true, title: 'Подпись добавлена', message: 'Подпись сохранена' });
      }

      case 'verify_face':
      case 'verify_signature': {
        if (active.kind !== 'pay' && active.kind !== 'identify') return;
        if (active.pendingDebt) return;
        const isFace = msg.type === 'verify_face';
        if (isFace !== (active.method === 'face')) return;
        const opts = matchOpts();
        let ok = false;
        let reason = null;

        if (active.clientId) {
          // клиент выбран на кассе — сверяем только с ним
          if (isLocked(active.clientId)) {
            return endSession({ ok: false, reason: 'locked', title: 'Оплата отклонена', message: 'Оплата клиента временно заблокирована', kioskMessage: 'Обратитесь к кассиру' });
          }
          const bio = store.loadBio(active.clientId, isFace ? 'face' : 'signature');
          if (!bio) return endSession({ ok: false, reason: 'not_enrolled', title: 'Ошибка', message: 'Биометрия клиента не найдена' });
          const r = isFace ? face.verify(msg.frames, bio.descriptors, opts.face) : signature.verify(msg.strokes, bio, opts.sig);
          ok = r.ok;
          reason = r.reason;
        } else {
          // клиент не выбран — ищем среди всех
          if (anonLocked()) {
            return endSession({ ok: false, reason: 'locked', title: 'Поиск заблокирован', message: 'Слишком много неудачных попыток поиска клиента', kioskMessage: 'Обратитесь к кассиру' });
          }
          const cands = candidatesFor(active.method);
          const r = isFace
            ? face.identify(msg.frames, cands.map((c) => ({ id: c.id, descriptors: c.data.descriptors })), opts.face)
            : signature.identify(msg.strokes, cands.map((c) => ({ id: c.id, record: c.data })), opts.sig);
          ok = r.ok;
          reason = r.reason;
          if (ok) {
            const found = store.getClient(r.id);
            if (!found) return endSession({ ok: false, reason: 'no_client', title: 'Ошибка', message: 'Клиент удалён' });
            if (isLocked(found.id)) {
              return endSession({ ok: false, reason: 'locked', title: 'Оплата отклонена', message: `Оплата клиента «${found.name}» временно заблокирована`, kioskMessage: 'Обратитесь к кассиру' });
            }
            active.clientId = found.id;
            active.clientName = found.name;
          }
        }

        if (!ok) {
          return failAttempt(reason || 'mismatch', isFace && reason === 'no_turn' ? 'Нужно медленно повернуть голову. Попробуйте ещё раз' : undefined);
        }
        if (active.kind === 'identify') {
          return endSession({ ok: true, title: 'Личность подтверждена', message: `Клиент определён: ${active.clientName}` });
        }
        return settlePayment();
      }

      default:
    }
  } catch (e) {
    console.error('Ошибка обработки сообщения киоска:', e);
    endSession({ ok: false, reason: 'error', title: 'Ошибка', message: 'Внутренняя ошибка сервера' });
  }
}

/* ====================== ссылка для киоска ====================== */

app.get('/api/kiosk-link', requireAuth, async (req, res) => {
  const hosts = process.env.LUMEN_HOST ? [process.env.LUMEN_HOST] : lanAddresses();
  if (!hosts.length) hosts.push('localhost');
  const token = store.getKioskToken();
  const links = await Promise.all(
    hosts.map(async (host) => {
      const url = `https://${host}:${HTTPS_PORT}/kiosk#t=${token}&h=${KIOSK_HTTP_PORT}`;
      return { host, url, qr: await QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: '#0b1220', light: '#ffffff' } }) };
    }),
  );
  res.json({ links, kioskOnline: kioskOnline() });
});

/* ====================== оплата по QR: приложение клиента ====================== */

const clientSessions = new Map(); // cookie -> { clientId, exp }
const qrResults = new Map(); // qrToken -> итог оплаты для приложения
const gates = new Map(); // ключ -> { count, until }

const gateLeft = (key) => Math.max(0, (gates.get(key)?.until || 0) - Date.now());
function gateFail(key, limit, pause) {
  const now = Date.now();
  let g = gates.get(key);
  if (!g || (g.until && g.until <= now)) g = { count: 0, until: 0 };
  g.count += 1;
  if (g.count >= limit) g.until = now + pause;
  gates.set(key, g);
}

function rememberQr(s, result) {
  const now = Date.now();
  for (const [k, v] of qrResults) if (now - v.at > QR_KEEP) qrResults.delete(k);
  qrResults.set(s.qrToken, {
    at: now,
    clientId: s.qrClient || null,
    status: result.ok ? 'paid' : result.cancelled ? 'cancelled' : 'declined',
    message: result.ok ? 'Оплата прошла успешно' : result.kioskMessage || result.message || 'Оплата не прошла',
    title: result.title || '',
    amount: s.amount,
    items: s.items || [],
    receiptNo: result.transaction?.receiptNo || null,
    balanceAfter: result.transaction?.balanceAfter ?? null,
  });
}

const clientOf = (req) => {
  const token = parseCookies(req.headers.cookie).lumen_c;
  const e = token && clientSessions.get(token);
  if (!e) return null;
  if (e.exp < Date.now()) {
    clientSessions.delete(token);
    return null;
  }
  return store.getClient(e.clientId);
};
const requireClient = (req, res, next) => {
  const c = clientOf(req);
  if (!c) return res.status(401).json({ error: 'auth', message: 'Войдите в приложение' });
  req.client = c;
  next();
};

const firstName = (n) => String(n || '').split(' ')[0];

app.post('/api/app/login', (req, res) => {
  const ipKey = `ip:${req.socket.remoteAddress || '?'}`;
  const phone = store.normPhone(req.body?.phone);
  const phKey = phone ? `ph:${phone}` : null;
  const wait = Math.max(gateLeft(ipKey), phKey ? gateLeft(phKey) : 0);
  if (wait) return res.status(429).json({ message: `Слишком много попыток. Подождите ${Math.ceil(wait / 60000)} мин.` });
  const c = phone ? store.findByPhone(phone) : null;
  const pin = String(req.body?.pin ?? '');
  const ok = c ? store.checkAppPin(c, pin) : (store.checkAppPin({ appPinHash: '00'.repeat(32), appPinSalt: 'x' }, pin), false);
  if (!ok) {
    gateFail(ipKey, 20, 5 * 60_000);
    if (phKey) gateFail(phKey, 5, 10 * 60_000);
    return res.status(401).json({ message: 'Неверный телефон или код' });
  }
  gates.delete(phKey);
  const token = crypto.randomBytes(24).toString('base64url');
  clientSessions.set(token, { clientId: c.id, exp: Date.now() + 12 * 3600 * 1000 });
  const secure = req.socket.encrypted ? '; Secure' : '';
  res.setHeader('Set-Cookie', `lumen_c=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${secure}`);
  res.json({ ok: true });
});

app.post('/api/app/logout', (req, res) => {
  clientSessions.delete(parseCookies(req.headers.cookie).lumen_c);
  res.setHeader('Set-Cookie', 'lumen_c=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
  res.json({ ok: true });
});

app.get('/api/app/me', requireClient, (req, res) => {
  const c = req.client;
  const st = store.getSettings();
  res.json({
    client: { name: c.name, phone: c.phone || '', balance: c.balance, hasFace: !!c.face, hasSignature: !!c.signature },
    currency: st.currency,
    merchant: st.merchant,
    operations: store.listTx({ clientId: c.id, limit: 30 }).map(({ id, ts, type, amount, method, items, receiptNo, balanceAfter, note }) => ({ id, ts, type, amount, method, items, receiptNo, balanceAfter, note })),
  });
});

app.get('/api/app/pay/:token', requireClient, (req, res) => {
  const c = req.client;
  const st = store.getSettings();
  const base = { currency: st.currency, merchant: st.merchant, balance: c.balance };
  const s = active && active.qrToken === req.params.token ? active : null;
  if (s) {
    const mine = s.qrClient === c.id;
    const common = { ...base, amount: s.amount, items: s.items };
    if (s.qrClient && !mine) return res.json({ ...common, status: 'busy', message: 'Этот платёж уже подтверждает другой клиент' });
    if (mine) return res.json({ ...common, status: s.pendingDebt ? 'pending_debt' : 'processing' });
    if (s.stage !== 'choose') return res.json({ ...common, status: 'busy', message: 'На киоске выбран другой способ оплаты' });
    if (s.qrViewer !== c.id) {
      s.qrViewer = c.id;
      s.qrViewerName = firstName(c.name);
      sendKiosk({ type: 'qr_state', sessionId: s.id, state: 'opened', name: s.qrViewerName });
    }
    const shortfall = Math.max(0, s.amount - c.balance);
    return res.json({ ...common, status: 'waiting', enough: shortfall === 0, shortfall, debtOk: debtAllowed(c, s.amount) });
  }
  const r = qrResults.get(req.params.token);
  if (r && (!r.clientId || r.clientId === c.id)) {
    const { at, clientId, ...rest } = r;
    return res.json({ ...base, ...rest });
  }
  res.status(404).json({ status: 'expired', message: 'Этот платёж уже закрыт или устарел' });
});

app.post('/api/app/pay/:token/confirm', requireClient, (req, res) => {
  const c = req.client;
  if (!active || active.kind !== 'pay' || active.qrToken !== req.params.token) return res.status(404).json({ status: 'expired', message: 'Этот платёж уже закрыт или устарел' });
  if (active.qrClient === c.id) return res.json({ ok: true, status: active.pendingDebt ? 'pending_debt' : 'processing' });
  if (active.stage !== 'choose' || active.qrClient) return res.status(409).json({ status: 'busy', message: 'Платёж уже обрабатывается другим способом' });
  if (c.balance < active.amount && !debtAllowed(c, active.amount)) {
    return res.status(409).json({ status: 'insufficient', message: 'Недостаточно средств, лимит долга исчерпан. Пополните баланс на кассе' });
  }
  active.method = 'qr';
  active.stage = 'qr';
  active.anon = false;
  active.qrClient = c.id;
  active.clientId = c.id;
  active.clientName = c.name;
  armTimer(SESSION_TTL.pay);
  sendKiosk({ type: 'qr_state', sessionId: active.id, state: 'confirmed', name: firstName(c.name) });
  broadcastCashiers({ type: 'session', session: publicSession() });
  const token = req.params.token;
  settlePayment();
  if (active && active.qrToken === token) return res.json({ ok: true, status: active.pendingDebt ? 'pending_debt' : 'processing' });
  const r = qrResults.get(token);
  res.json({ ok: true, status: r ? r.status : 'processing' });
});

/* ====================== журнал, статистика, возврат ====================== */

const TX_TYPES = ['payment', 'refund', 'topup', 'withdraw'];

function journalRows(all) {
  const refunded = new Set(all.filter((t) => t.type === 'refund' && t.refundOf).map((t) => t.refundOf));
  return all.map((t) => ({
    ...t,
    clientName: store.getClient(t.clientId)?.name || t.clientName || '—',
    refunded: t.type === 'payment' && refunded.has(t.id),
  }));
}

app.get('/api/journal', requireAuth, (req, res) => {
  const type = TX_TYPES.includes(req.query.type) ? req.query.type : null;
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase().slice(0, 60) : '';
  const limit = Math.min(500, Math.max(1, Number.parseInt(req.query.limit, 10) || 100));
  let rows = journalRows(store.allTx()).reverse();
  if (type) rows = rows.filter((t) => t.type === type);
  if (q) {
    const num = q.replace(/^№\s*/, '');
    rows = rows.filter((t) => t.clientName.toLowerCase().includes(q) || String(t.receiptNo || '') === num || (t.items || []).some((i) => i.name.toLowerCase().includes(q)));
  }
  res.json({ transactions: rows.slice(0, limit), total: rows.length });
});

const PERIODS = { today: 0, week: 6, month: 29, all: null };

app.get('/api/stats', requireAuth, (req, res) => {
  const period = Object.hasOwn(PERIODS, req.query.period) ? req.query.period : 'today';
  let since = 0;
  if (PERIODS[period] !== null) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - PERIODS[period]);
    since = d.getTime();
  }
  const rows = store.allTx().filter((t) => Date.parse(t.ts) >= since);
  const pays = rows.filter((t) => t.type === 'payment');
  const refunds = rows.filter((t) => t.type === 'refund');
  const sum = (a) => a.reduce((x, t) => x + t.amount, 0);
  const byMethod = { qr: { count: 0, sum: 0 }, face: { count: 0, sum: 0 }, signature: { count: 0, sum: 0 } };
  const byHour = Array(24).fill(0);
  const top = new Map();
  for (const t of pays) {
    const m = byMethod[t.method];
    if (m) {
      m.count += 1;
      m.sum += t.amount;
    }
    byHour[new Date(t.ts).getHours()] += t.amount;
    for (const i of t.items || []) {
      if (!i.productId) continue;
      const e = top.get(i.name) || { name: i.name, qty: 0, sum: 0 };
      e.qty += i.qty;
      e.sum += i.sum;
      top.set(i.name, e);
    }
  }
  const all = store.listClients();
  res.json({
    period,
    turnover: sum(pays),
    refunds: sum(refunds),
    net: sum(pays) - sum(refunds),
    count: pays.length,
    avg: pays.length ? Math.round(sum(pays) / pays.length) : 0,
    byMethod,
    byHour,
    top: [...top.values()].sort((a, b) => b.sum - a.sum).slice(0, 5),
    clients: { count: all.length, balance: all.reduce((a, c) => a + Math.max(0, c.balance), 0), debt: all.reduce((a, c) => a + Math.max(0, -c.balance), 0) },
  });
});

app.post('/api/transactions/:id/refund', requireAuth, (req, res) => {
  const all = store.allTx();
  const tx = all.find((t) => t.id === req.params.id);
  if (!tx || tx.type !== 'payment') return res.status(404).json({ message: 'Платёж не найден' });
  if (all.some((t) => t.type === 'refund' && t.refundOf === tx.id)) return res.status(409).json({ message: 'Этот платёж уже возвращён' });
  const r = store.adjustBalance(tx.clientId, tx.amount);
  if (!r) return res.status(409).json({ message: 'Клиент удалён — вернуть деньги некому' });
  const refund = store.addTx({
    clientId: tx.clientId,
    clientName: r.client.name,
    type: 'refund',
    method: tx.method,
    amount: tx.amount,
    items: tx.items,
    receiptNo: tx.receiptNo,
    refundOf: tx.id,
    balanceAfter: r.after,
  });
  store.bumpSold((tx.items || []).filter((i) => i.productId).map((i) => ({ productId: i.productId, qty: -i.qty })));
  broadcastCashiers({ type: 'clients' });
  res.json({ transaction: refund, client: store.publicClient(r.client) });
});

/* ====================== настройки ====================== */

app.get('/api/settings', requireAuth, (req, res) => res.json({ settings: store.getSettings() }));

app.patch('/api/settings', requireAuth, (req, res) => {
  const b = req.body || {};
  const patch = {};
  for (const k of ['currency', 'debtLimit', 'strictness', 'merchant', 'sound']) if (b[k] !== undefined) patch[k] = b[k];
  try {
    const settings = store.updateSettings(patch);
    sendKiosk({ type: 'hello', currency: settings.currency, merchant: settings.merchant, sound: settings.sound });
    broadcastCashiers({ type: 'settings', settings });
    res.json({ settings });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

/** Смена PIN: нужен текущий; остальные устройства кассы выходят из системы. */
app.post('/api/settings/pin', requireAuth, (req, res) => {
  if (process.env.LUMEN_PIN) {
    return res.status(409).json({ message: 'PIN задан переменной окружения LUMEN_PIN — измените её и перезапустите сервер' });
  }
  const { current, next } = req.body || {};
  const g = pinGate(req, current);
  if (g === 'locked') return res.status(429).json({ message: 'Слишком много попыток. Подождите минуту.' });
  if (g === 'bad') return res.status(403).json({ message: 'Текущий PIN неверный' });
  if (typeof next !== 'string' || next.length < 4 || next.length > 32 || /\s/.test(next)) {
    return res.status(400).json({ message: 'Новый PIN: от 4 до 32 символов, без пробелов' });
  }
  if (next === current) return res.status(400).json({ message: 'Новый PIN совпадает со старым' });
  store.setPin(next);
  const mine = parseCookies(req.headers.cookie).lumen_s;
  for (const t of [...sessions.keys()]) if (t !== mine) sessions.delete(t);
  cashierSockets.forEach((ws) => ws.token !== mine && ws.close(4002, 'pin changed'));
  res.json({ ok: true });
});

/** Новая ссылка/QR киоска: старая перестаёт работать, подключённый телефон отключается. */
app.post('/api/settings/kiosk-reset', requireAuth, (req, res) => {
  store.resetKioskToken();
  if (active) endSession({ ok: false, cancelled: true, reason: 'cancelled', message: 'Ссылка киоска обновлена — операция прервана' });
  if (kioskWs) {
    const old = kioskWs;
    kioskWs = null; // чтобы обработчик close не считал это обычным обрывом
    old.close(4001, 'reset');
    broadcastCashiers({ type: 'kiosk', online: false });
  }
  res.json({ ok: true });
});

/* ====================== статика ====================== */

const PUB = path.join(__dirname, 'public');
const staticOpts = { index: false, maxAge: '1h' };
app.get('/', (req, res) => res.sendFile(path.join(PUB, 'cashier.html')));
app.get('/kiosk', (req, res) => res.sendFile(path.join(PUB, 'kiosk.html')));
app.get('/app', (req, res) => res.sendFile(path.join(PUB, 'app.html')));
app.use('/models', express.static(path.join(PUB, 'models'), { ...staticOpts, maxAge: '30d' }));
app.use(express.static(PUB, staticOpts));
app.use((req, res) => res.status(404).json({ message: 'Не найдено' }));
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Некорректный JSON' });
  console.error(err);
  res.status(500).json({ message: 'Внутренняя ошибка' });
});

/* ====================== WebSocket ====================== */

const wss = new WebSocketServer({ noServer: true, maxPayload: 512 * 1024 });

function safeEqual(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

/** Базовый адрес сервера, каким его видит киоск (для ссылки в QR-коде). */
function kioskBase(req) {
  const proto = req.socket.encrypted ? 'https' : 'http';
  let host = req.headers.host || `localhost:${HTTPS_PORT}`;
  const m = host.match(/^(.*?)(?::(\d+))?$/);
  if (/^(localhost|127\.|\[::1\])/i.test(m[1])) {
    const ip = process.env.LUMEN_HOST || lanAddresses()[0];
    if (ip) host = `${ip}:${m[2] || HTTPS_PORT}`;
  }
  return `${proto}://${host}`;
}

function onUpgrade(req, socket, head) {
  const url = new URL(req.url, 'http://localhost');
  const role = url.searchParams.get('role');
  const deny = (code, text) => {
    socket.write(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\n\r\n`);
    socket.destroy();
  };
  if (url.pathname !== '/ws') return deny(404, 'Not Found');
  if (role === 'cashier') {
    if (!isAuthed(req)) return deny(401, 'Unauthorized');
  } else if (role === 'kiosk') {
    if (!safeEqual(url.searchParams.get('token') || '', store.getKioskToken())) return deny(401, 'Unauthorized');
  } else return deny(400, 'Bad Request');
  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.role = role;
    ws.upgradeReq = req;
    ws.token = parseCookies(req.headers.cookie).lumen_s;
    wss.emit('connection', ws, req);
  });
}

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => (ws.isAlive = true));

  if (ws.role === 'cashier') {
    cashierSockets.add(ws);
    send(ws, { type: 'hello', kioskOnline: kioskOnline(), session: publicSession(), currency: store.getCurrency(), settings: store.getSettings() });
    ws.on('close', () => cashierSockets.delete(ws));
    return;
  }

  // киоск: подключается один, новый вытесняет старый
  if (kioskWs && kioskWs !== ws) {
    kioskWs.close(4000, 'replaced');
  }
  kioskWs = ws;
  ws.baseUrl = kioskBase(ws.upgradeReq);
  if (active) endSession({ ok: false, cancelled: true, reason: 'kiosk_reconnect', message: 'Киоск переподключился — операция прервана' });
  const st = store.getSettings();
  send(ws, { type: 'hello', currency: st.currency, merchant: st.merchant, sound: st.sound });
  send(ws, { type: 'order', order: resolveOrder() });
  send(ws, { type: 'idle' });
  broadcastCashiers({ type: 'kiosk', online: true });

  ws.on('message', (data) => {
    let msg;
    try {
      msg = JSON.parse(data.toString());
    } catch {
      return;
    }
    onKioskMessage(msg);
  });
  ws.on('close', () => {
    if (kioskWs !== ws) return; // это был вытесненный сокет
    kioskWs = null;
    if (active) endSession({ ok: false, cancelled: true, reason: 'kiosk_offline', message: 'Киоск отключился — операция прервана' });
    broadcastCashiers({ type: 'kiosk', online: false });
  });
});

setInterval(() => {
  wss.clients.forEach((ws) => {
    if (!ws.isAlive) return ws.terminate();
    ws.isAlive = false;
    ws.ping();
  });
}, 20_000).unref();

/* ====================== запуск ====================== */

function start() {
  const ips = lanAddresses();
  const cert = ensureCert(path.join(store.paths.ROOT, 'tls'), ips);

  const httpServer = http.createServer(app);
  httpServer.on('upgrade', onUpgrade);
  httpServer.listen(HTTP_PORT, HTTP_HOST);

  // Узкий http-порт для локальной сети: только киоск и приложение клиента, касса сюда не пускается
  const lite = (req, res, next) => {
    const ok = req.path === '/kiosk' || req.path === '/app' || req.path.startsWith('/api/app/') || /^\/(css|js|models|vendor|fonts|img|icons|assets)\//.test(req.path) || /^\/[\w.-]+\.(png|svg|ico|webmanifest|json|txt)$/.test(req.path);
    if (!ok) return res.status(404).json({ message: 'Не найдено' });
    next();
  };
  const liteApp = express();
  liteApp.disable('x-powered-by');
  liteApp.use(lite, app);
  const liteServer = http.createServer(liteApp);
  liteServer.on('upgrade', onUpgrade);
  liteServer.on('error', (e) => console.log(`  Порт ${KIOSK_HTTP_PORT} для приложения недоступен: ${e.message}`));
  liteServer.listen(KIOSK_HTTP_PORT, '0.0.0.0');

  const httpsServer = https.createServer({ key: cert.key, cert: cert.cert }, app);
  httpsServer.on('upgrade', onUpgrade);
  httpsServer.listen(HTTPS_PORT, '0.0.0.0');

  const line = '─'.repeat(58);
  console.log(`\n${line}\n  Lumen Bank запущен\n${line}`);
  console.log(`  Касса (ПК):   http://localhost:${HTTP_PORT}`);
  console.log(`                https://localhost:${HTTPS_PORT}`);
  for (const ip of process.env.LUMEN_HOST ? [process.env.LUMEN_HOST] : ips) {
    console.log(`  Киоск:        https://${ip}:${HTTPS_PORT}/kiosk   (QR — в кассе, кнопка «Киоск»)`);
  }
  console.log(`  Для iOS-приложения (http, без камеры): порт ${KIOSK_HTTP_PORT} — разрешите его в брандмауэре Windows`);
  if (generatedPin) {
    console.log(`\n  PIN кассира (показан один раз): ${generatedPin}`);
    console.log('  Свой PIN: переменная LUMEN_PIN. Сброс: удалите pinHash из data/config.json.');
  }
  if (!cert.custom) console.log('\n  HTTPS с самоподписанным сертификатом: на телефоне подтвердите предупреждение браузера.');
  if (!process.env.LUMEN_BIO_KEY) console.log('  Совет: задайте LUMEN_BIO_KEY — биометрические файлы будут зашифрованы.');
  console.log(`${line}\n`);
  return { httpServer, httpsServer, liteServer };
}

if (require.main === module) start();
module.exports = { app, start, _test: { qrToken: () => (active ? active.qrToken : null) } };
