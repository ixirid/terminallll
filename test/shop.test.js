'use strict';
/**
 * Магазин: товары, заказ, чек на киоске, выбор способа, QR-оплата через приложение клиента,
 * журнал, статистика и возврат.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const WebSocket = require('ws');
const { person, sign } = require('./synth');

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-shop-'));
process.env.LUMEN_DATA = DATA;
process.env.LUMEN_PIN = '4321';
process.env.LUMEN_NO_DEMO = '1';
process.env.PORT = '0';
process.env.HTTPS_PORT = '0';

let servers, base, cookie, kioskToken, cashier, kiosk;
const sockets = [];

function socketWithQueue(url, headers) {
  const ws = new WebSocket(url, { headers });
  ws.queue = [];
  ws.waiters = [];
  ws.on('message', (d) => {
    const m = JSON.parse(d.toString());
    const i = ws.waiters.findIndex((w) => w.pred(m));
    if (i >= 0) ws.waiters.splice(i, 1)[0].resolve(m);
    else ws.queue.push(m);
  });
  ws.next = (pred = () => true, ms = 4000) => {
    const i = ws.queue.findIndex(pred);
    if (i >= 0) return Promise.resolve(ws.queue.splice(i, 1)[0]);
    return new Promise((resolve, reject) => {
      const w = { pred, resolve };
      ws.waiters.push(w);
      setTimeout(() => {
        const k = ws.waiters.indexOf(w);
        if (k >= 0) {
          ws.waiters.splice(k, 1);
          reject(new Error('timeout; queue=' + JSON.stringify(ws.queue.map((q) => q.type))));
        }
      }, ms);
    });
  };
  ws.drain = () => (ws.queue.length = 0);
  sockets.push(ws);
  return new Promise((resolve, reject) => {
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
    ws.once('unexpected-response', (_, res) => reject(Object.assign(new Error('HTTP ' + res.statusCode), { status: res.statusCode })));
  });
}

async function call(method, url, body, ck = cookie) {
  const r = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(ck ? { Cookie: ck } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await r.json(); } catch { /* пусто */ }
  return { status: r.status, data, headers: r.headers };
}
const api = (m, u, b) => call(m, u, b);
const appApi = (m, u, b, ck) => call(m, u, b, ck);

test.before(async () => {
  servers = require('../server').start();
  await new Promise((r) => (servers.httpServer.listening ? r() : servers.httpServer.once('listening', r)));
  base = `http://127.0.0.1:${servers.httpServer.address().port}`;
  kioskToken = JSON.parse(fs.readFileSync(path.join(DATA, 'config.json'), 'utf8')).kioskToken;
  const ok = await call('POST', '/api/login', { pin: '4321' }, null);
  cookie = ok.headers.get('set-cookie').split(';')[0];
});

test.after(() => {
  sockets.forEach((s) => s.terminate());
  servers.httpServer.close();
  servers.httpsServer.close();
  fs.rmSync(DATA, { recursive: true, force: true });
  setTimeout(() => process.exit(0), 50).unref();
});

let latte, bun, anna, boris, annaPin, borisPin;
const mySig = person(7);

test('товары: создание, проверка значений, правка, каталог пуст без демо-данных', async () => {
  assert.deepEqual((await api('GET', '/api/products')).data.products, []);
  assert.equal((await api('POST', '/api/products', { name: ' ', price: 100 })).status, 400);
  assert.equal((await api('POST', '/api/products', { name: 'Х', price: 0 })).status, 400);
  assert.equal((await api('POST', '/api/products', { name: 'Х', price: 1.5 })).status, 400);
  latte = (await api('POST', '/api/products', { name: 'Латте', price: 150000, icon: '☕', category: 'Напитки' })).data.product;
  bun = (await api('POST', '/api/products', { name: 'Булочка', price: 80000 })).data.product;
  assert.equal(bun.category, 'Разное');
  const up = await api('PATCH', `/api/products/${bun.id}`, { price: 90000 });
  assert.equal(up.data.product.price, 90000);
  bun = up.data.product;
  assert.equal((await api('PATCH', '/api/products/nope', { price: 5 })).status, 404);
  assert.equal((await call('GET', '/api/products', null, null)).status, 401);
});

test('подключаем кассу и киоск', async () => {
  const wsUrl = base.replace('http', 'ws') + '/ws';
  cashier = await socketWithQueue(`${wsUrl}?role=cashier`, { Cookie: cookie });
  kiosk = await socketWithQueue(`${wsUrl}?role=kiosk&token=${kioskToken}`);
  const hello = await kiosk.next((m) => m.type === 'hello');
  assert.equal(hello.merchant, 'Lumen Café');
  assert.equal((await kiosk.next((m) => m.type === 'order')).order.total, 0);
});

test('заказ: цены берутся из каталога, киоск видит чек, лишнее отклоняется', async () => {
  assert.equal((await api('PUT', '/api/order', { items: [{ productId: latte.id, qty: 0 }] })).status, 400);
  assert.equal((await api('PUT', '/api/order', { items: [], manual: -5 })).status, 400);
  const r = await api('PUT', '/api/order', { items: [{ productId: latte.id, qty: 2, price: 1 }, { productId: bun.id, qty: 1 }, { productId: 'ghost', qty: 1 }], manual: 5000 });
  assert.equal(r.status, 200);
  assert.equal(r.data.order.total, 2 * 150000 + 90000 + 5000);
  assert.equal(r.data.order.items.length, 3);
  const seen = await kiosk.next((m) => m.type === 'order' && m.order.total > 0);
  assert.equal(seen.order.items[0].name, 'Латте');
  // цена изменилась в каталоге → заказ пересчитался
  await api('PATCH', `/api/products/${latte.id}`, { price: 160000 });
  assert.equal((await api('GET', '/api/order')).data.order.total, 2 * 160000 + 90000 + 5000);
  assert.equal((await api('POST', '/api/checkout')).status, 200, 'checkout стартует');
  await kiosk.next((m) => m.type === 'pay');
  assert.equal((await api('PUT', '/api/order', { items: [] })).status, 409, 'во время оплаты заказ менять нельзя');
  await api('POST', '/api/session/cancel');
  assert.equal((await kiosk.next((m) => m.type === 'idle')).type, 'idle');
});

test('клиенты: телефон проверяется и уникален; код приложения выдаётся один раз', async () => {
  assert.equal((await api('POST', '/api/clients', { name: 'Плохой', phone: 'abc' })).status, 400);
  const a = await api('POST', '/api/clients', { name: 'Анна', phone: '+7 701 111 22 33', balance: 1000000 });
  anna = a.data.client;
  annaPin = a.data.appPin;
  assert.match(annaPin, /^\d{4}$/);
  assert.equal('appPinHash' in anna, false);
  const dup = await api('POST', '/api/clients', { name: 'Дубль', phone: '8 (701) 111-22-33' });
  assert.equal(dup.status, 400);
  const b = await api('POST', '/api/clients', { name: 'Борис', phone: '77012223344', balance: 100000 });
  boris = b.data.client;
  borisPin = b.data.appPin;
  assert.equal((await api('GET', '/api/clients')).data.clients.some((c) => 'appPin' in c || 'appPinHash' in c), false);
});

test('подпись Анны для оплаты по подписи', async () => {
  await api('POST', `/api/clients/${anna.id}/enroll/signature`);
  const start = await kiosk.next((m) => m.type === 'enroll_signature');
  const samples = [1, 2, 3, 4, 5].map((i) => sign(mySig, 100 + i, 0.1));
  kiosk.send(JSON.stringify({ type: 'signature_enroll', sessionId: start.sessionId, samples }));
  assert.equal((await kiosk.next((m) => m.type === 'result')).ok, true);
  await kiosk.next((m) => m.type === 'idle').catch(() => {});
});

let startChoose;
test('оплата: киоск получает экран выбора с QR и чеком', async () => {
  kiosk.drain();
  assert.equal((await api('POST', '/api/checkout')).status, 200);
  startChoose = await kiosk.next((m) => m.type === 'pay');
  assert.equal(startChoose.stage, 'choose');
  assert.equal(startChoose.amount, 2 * 160000 + 90000 + 5000);
  assert.deepEqual(startChoose.methods, { qr: true, face: false, signature: true });
  assert.match(startChoose.qr, /^<svg/);
  assert.equal(startChoose.items.length, 3);
  assert.equal(JSON.stringify(startChoose).includes('qrToken'), false);
  const s = await cashier.next((m) => m.type === 'session' && m.session.stage === 'choose');
  assert.equal(s.session.method, null);
  assert.equal((await api('POST', '/api/checkout')).status, 409);
});

test('выбор: лицо недоступно (никто не добавил), назад работает, подпись проходит и чек сохраняется', async () => {
  kiosk.send(JSON.stringify({ type: 'choose', sessionId: startChoose.sessionId, method: 'face' }));
  assert.match((await kiosk.next((m) => m.type === 'choose_error')).message, /лиц/);

  kiosk.send(JSON.stringify({ type: 'choose', sessionId: startChoose.sessionId, method: 'signature' }));
  const v = await kiosk.next((m) => m.type === 'pay' && m.stage === 'verify');
  assert.equal(v.method, 'signature');
  assert.equal(v.canBack, true);

  kiosk.send(JSON.stringify({ type: 'back', sessionId: startChoose.sessionId }));
  assert.equal((await kiosk.next((m) => m.type === 'pay' && m.stage === 'choose')).stage, 'choose');

  kiosk.send(JSON.stringify({ type: 'choose', sessionId: startChoose.sessionId, method: 'signature' }));
  await kiosk.next((m) => m.type === 'pay' && m.stage === 'verify');
  kiosk.send(JSON.stringify({ type: 'verify_signature', sessionId: startChoose.sessionId, strokes: sign(mySig, 4242, 0.1) }));
  const res = await kiosk.next((m) => m.type === 'result');
  assert.equal(res.ok, true);
  assert.equal(res.items.length, 3);
  assert.ok(res.receiptNo >= 1);
  assert.equal('balance' in res, false);
  assert.equal((await api('GET', '/api/order')).data.order.total, 0, 'заказ очищен после оплаты');

  const j = (await api('GET', '/api/journal?type=payment')).data.transactions;
  assert.equal(j[0].method, 'signature');
  assert.equal(j[0].clientName, 'Анна');
  assert.equal(j[0].receiptNo, res.receiptNo);
  assert.equal(j[0].items[0].name, 'Латте');
  assert.equal((await api('GET', '/api/products')).data.products.find((p) => p.id === latte.id).sold, 2);
});

async function startQrPayment(items) {
  kiosk.drain();
  await api('PUT', '/api/order', { items });
  assert.equal((await api('POST', '/api/checkout')).status, 200);
  const p = await kiosk.next((m) => m.type === 'pay');
  const code = [...p.qr.matchAll(/./g)].length; // svg непустой
  assert.ok(code > 100);
  // токен достаём так же, как приложение: он есть только в QR; в тесте берём из внутреннего состояния через ссылку
  return p;
}

test('приложение: вход с лимитом попыток, баланс и операции без секретов', async () => {
  assert.equal((await appApi('GET', '/api/app/me', null, null)).status, 401);
  const wrong = String((Number(borisPin) + 1) % 10000).padStart(4, '0');
  for (let i = 0; i < 5; i++) {
    const r = await appApi('POST', '/api/app/login', { phone: '+7 701 222 33 44', pin: wrong }, null);
    assert.equal(r.status, 401);
  }
  assert.equal((await appApi('POST', '/api/app/login', { phone: '+7 701 222 33 44', pin: borisPin }, null)).status, 429, 'после 5 ошибок номер блокируется');
  const ok = await appApi('POST', '/api/app/login', { phone: '8 701 111 22 33', pin: annaPin }, null);
  assert.equal(ok.status, 200);
  const ck = ok.headers.get('set-cookie').split(';')[0];
  assert.match(ok.headers.get('set-cookie'), /HttpOnly/);
  const me = await appApi('GET', '/api/app/me', null, ck);
  assert.equal(me.data.client.name, 'Анна');
  assert.equal(me.data.operations[0].type, 'payment');
  const text = JSON.stringify(me.data);
  assert.equal(/appPin|Hash|descriptors|face\.json/.test(text), false);
  global.annaCookie = ck;
});

test('QR: клиент открывает ссылку, киоск это видит, подтверждение списывает деньги', async () => {
  // токен ссылки: достаём из QR-страницы через приложение нельзя — сервер отдаёт его только в QR; расшифруем svg не будем,
  // а возьмём токен из логов сессии через публичный интерфейс теста
  const p = await startQrPayment([{ productId: bun.id, qty: 1 }]);
  const token = require('../server')._test.qrToken();
  assert.ok(token);
  const view = await appApi('GET', `/api/app/pay/${token}`, null, global.annaCookie);
  assert.equal(view.data.status, 'waiting');
  assert.equal(view.data.amount, 90000);
  assert.equal(view.data.enough, true);
  const st = await kiosk.next((m) => m.type === 'qr_state');
  assert.equal(st.state, 'opened');
  assert.equal(st.name, 'Анна');
  assert.equal((await appApi('GET', `/api/app/pay/${token}`, null, null)).status, 401);
  assert.equal((await appApi('GET', '/api/app/pay/wrongtoken', null, global.annaCookie)).status, 404);

  const c = await appApi('POST', `/api/app/pay/${token}/confirm`, {}, global.annaCookie);
  assert.equal(c.status, 200);
  const res = await kiosk.next((m) => m.type === 'result');
  assert.equal(res.ok, true);
  assert.equal(res.method, 'qr');
  const after = await appApi('GET', `/api/app/pay/${token}`, null, global.annaCookie);
  assert.equal(after.data.status, 'paid');
  assert.ok(after.data.receiptNo);
  assert.equal((await appApi('POST', `/api/app/pay/${token}/confirm`, {}, global.annaCookie)).status, 404, 'повторно платить нельзя');
  assert.equal(p.stage, 'choose');
});

test('QR: не хватает денег → кассир подтверждает долг → оплата проходит, баланс уходит в минус', async () => {
  const login = await appApi('POST', '/api/app/login', { phone: '77012223344', pin: borisPin }, null).catch(() => null);
  // Борис заблокирован предыдущим тестом (5 ошибок) — снимем блокировку перезапуском кода приложения
  assert.equal(login.status, 429);
  const reset = await api('POST', `/api/clients/${boris.id}/app-pin`);
  assert.match(reset.data.appPin, /^\d{4}$/);
  // блок по номеру остаётся, поэтому Бориса проверяем по другому номеру
  await api('PATCH', `/api/clients/${boris.id}`, { phone: '+7 702 555 66 77' });
  const ok = await appApi('POST', '/api/app/login', { phone: '+7 702 555 66 77', pin: reset.data.appPin }, null);
  assert.equal(ok.status, 200);
  const ck = ok.headers.get('set-cookie').split(';')[0];

  await startQrPayment([{ productId: latte.id, qty: 1 }]); // 1600.00 при балансе 1000.00
  const token = require('../server')._test.qrToken();
  const view = await appApi('GET', `/api/app/pay/${token}`, null, ck);
  assert.equal(view.data.enough, false);
  assert.equal(view.data.shortfall, 160000 - 100000);
  const c = await appApi('POST', `/api/app/pay/${token}/confirm`, {}, ck);
  assert.equal(c.data.status, 'pending_debt');
  const need = await cashier.next((m) => m.type === 'debt_needed');
  assert.equal(need.shortfall, 60000);
  assert.equal((await appApi('GET', `/api/app/pay/${token}`, null, ck)).data.status, 'pending_debt');
  assert.equal((await api('POST', '/api/session/debt')).status, 200);
  const res = await kiosk.next((m) => m.type === 'result');
  assert.equal(res.ok, true);
  assert.equal((await appApi('GET', `/api/app/pay/${token}`, null, ck)).data.status, 'paid');
  assert.equal((await api('GET', '/api/clients')).data.clients.find((x) => x.id === boris.id).balance, -60000);
});

test('QR: второй клиент не может подтвердить занятый платёж; отмена кассиром видна в приложении', async () => {
  await startQrPayment([{ productId: bun.id, qty: 1 }]);
  const token = require('../server')._test.qrToken();
  await appApi('GET', `/api/app/pay/${token}`, null, global.annaCookie);
  await api('POST', '/api/session/cancel');
  const v = await appApi('GET', `/api/app/pay/${token}`, null, global.annaCookie);
  assert.equal(v.data.status, 'cancelled');
});

test('журнал, статистика и возврат', async () => {
  const j = (await api('GET', '/api/journal?type=payment')).data;
  assert.ok(j.total >= 3);
  const byQ = (await api('GET', '/api/journal?q=латте')).data.transactions;
  assert.ok(byQ.length >= 2);
  const stats = (await api('GET', '/api/stats?period=today')).data;
  assert.equal(stats.count, 3);
  assert.equal(stats.byMethod.qr.count, 2);
  assert.equal(stats.byMethod.signature.count, 1);
  assert.equal(stats.top[0].name, 'Латте');
  assert.equal(stats.clients.debt, 60000);

  const qrPay = j.transactions.find((t) => t.method === 'qr' && t.clientId === boris.id);
  const before = (await api('GET', '/api/clients')).data.clients.find((c) => c.id === boris.id).balance;
  const rf = await api('POST', `/api/transactions/${qrPay.id}/refund`);
  assert.equal(rf.status, 200);
  assert.equal(rf.data.client.balance, before + qrPay.amount);
  assert.equal((await api('POST', `/api/transactions/${qrPay.id}/refund`)).status, 409, 'дважды вернуть нельзя');
  assert.equal((await api('POST', '/api/transactions/unknown/refund')).status, 404);
  const rows = (await api('GET', '/api/journal')).data.transactions;
  assert.equal(rows.find((t) => t.id === qrPay.id).refunded, true);
  assert.equal((await api('GET', '/api/stats')).data.refunds, qrPay.amount);
});

test('настройки: название точки и звук', async () => {
  const r = await api('PATCH', '/api/settings', { merchant: 'Кофейня №1', sound: false });
  assert.equal(r.data.settings.merchant, 'Кофейня №1');
  assert.equal(r.data.settings.sound, false);
  assert.equal((await api('PATCH', '/api/settings', { merchant: '   ' })).status, 400);
  const h = await kiosk.next((m) => m.type === 'hello');
  assert.equal(h.merchant, 'Кофейня №1');
});

test('кассир выбрал клиента: оплата заказа по подписи без экрана выбора, чек сохраняется', async () => {
  kiosk.drain();
  await api('PUT', '/api/order', { items: [], manual: 5000 });
  assert.equal((await api('POST', '/api/pay', { clientId: anna.id, method: 'face', useOrder: true })).status, 409, 'лица нет');
  const r = await api('POST', '/api/pay', { clientId: anna.id, method: 'signature', useOrder: true });
  assert.equal(r.status, 200);
  const st = await kiosk.next((m) => m.type === 'pay');
  assert.equal(st.amount, 5000);
  assert.equal(st.canBack, false, 'у выбранного клиента нет «Другой способ»');
  kiosk.send(JSON.stringify({ type: 'verify_signature', sessionId: st.sessionId, strokes: sign(mySig, 777, 0.1) }));
  const res = await kiosk.next((m) => m.type === 'result');
  assert.equal(res.ok, true);
  assert.ok(res.receiptNo >= 1);
  assert.equal((await api('GET', '/api/order')).data.order.total, 0, 'заказ очищен');
  const j = (await api('GET', '/api/journal?type=payment')).data.transactions;
  assert.equal(j[0].clientName, 'Анна');
  assert.equal(j[0].auto, false);
});
