'use strict';
/**
 * Сквозной тест: настоящий сервер, «касса» (HTTP + WS) и «киоск» (WS) — как в жизни.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const WebSocket = require('ws');
const { person, sign, facePerson, faceFrame } = require('./synth');

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-e2e-'));
process.env.LUMEN_DATA = DATA;
process.env.LUMEN_PIN = '4321';
process.env.LUMEN_BIO_KEY = 'e2e-secret';
process.env.PORT = '0';
process.env.HTTPS_PORT = '0';

let servers, base, cookie, kioskToken;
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
          reject(new Error('timeout waiting for message; queue=' + JSON.stringify(ws.queue.map((q) => q.type))));
        }
      }, ms);
    });
  };
  sockets.push(ws);
  return new Promise((resolve, reject) => {
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
    ws.once('unexpected-response', (_, res) => reject(Object.assign(new Error('HTTP ' + res.statusCode), { status: res.statusCode })));
  });
}

async function api(method, url, body) {
  const r = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await r.json(); } catch { /* пусто */ }
  return { status: r.status, data, headers: r.headers };
}

let cashier, kiosk, anna;

test.before(async () => {
  servers = require('../server').start();
  await new Promise((r) => servers.httpServer.listening ? r() : servers.httpServer.once('listening', r));
  base = `http://127.0.0.1:${servers.httpServer.address().port}`;
  kioskToken = JSON.parse(fs.readFileSync(path.join(DATA, 'config.json'), 'utf8')).kioskToken;
});

test.after(() => {
  sockets.forEach((s) => s.terminate());
  servers.httpServer.close();
  servers.httpsServer.close();
  fs.rmSync(DATA, { recursive: true, force: true });
  setTimeout(() => process.exit(0), 50).unref();
});

test('вход: без PIN нельзя, неверный PIN отклоняется', async () => {
  assert.equal((await api('GET', '/api/clients')).status, 401);
  assert.equal((await api('POST', '/api/login', { pin: '0000' })).status, 401);
  const ok = await api('POST', '/api/login', { pin: '4321' });
  assert.equal(ok.status, 200);
  cookie = ok.headers.get('set-cookie').split(';')[0];
  assert.equal((await api('GET', '/api/clients')).status, 200);
});

test('WebSocket: киоск без токена и касса без входа не пускаются', async () => {
  const wsUrl = base.replace('http', 'ws') + '/ws';
  await assert.rejects(socketWithQueue(`${wsUrl}?role=kiosk&token=wrong`), (e) => e.status === 401);
  await assert.rejects(socketWithQueue(`${wsUrl}?role=cashier`), (e) => e.status === 401);
  cashier = await socketWithQueue(`${wsUrl}?role=cashier`, { Cookie: cookie });
  assert.equal((await cashier.next((m) => m.type === 'hello')).kioskOnline, false);
  kiosk = await socketWithQueue(`${wsUrl}?role=kiosk&token=${kioskToken}`);
  assert.equal((await cashier.next((m) => m.type === 'kiosk')).online, true);
});

test('клиент: создание с балансом, оплата без биометрии невозможна', async () => {
  const r = await api('POST', '/api/clients', { name: '  Анна   Петрова ', phone: '+7 700 000 00 00', balance: 100000 });
  assert.equal(r.status, 200);
  anna = r.data.client;
  assert.equal(anna.name, 'Анна Петрова');
  assert.equal(anna.balance, 100000);
  assert.equal((await api('POST', '/api/pay', { clientId: anna.id, method: 'face', amount: 100 })).data.error, 'not_enrolled');
  assert.equal((await api('POST', '/api/clients', { name: ' ' })).status, 400);
});

const mySig = person(42);
const goodSig = (i) => sign(mySig, 9000 + i, 0.1);

test('подпись: добавление через киоск', async () => {
  const r = await api('POST', `/api/clients/${anna.id}/enroll/signature`);
  assert.equal(r.status, 200);
  assert.equal((await api('POST', `/api/clients/${anna.id}/enroll/face`)).data.error, 'busy');
  const start = await kiosk.next((m) => m.type === 'enroll_signature');
  assert.equal(start.name, 'Анна Петрова');
  // сначала слишком мало образцов — киоск получает повторную попытку
  kiosk.send(JSON.stringify({ type: 'signature_enroll', sessionId: start.sessionId, samples: [goodSig(1), goodSig(2)] }));
  await kiosk.next((m) => m.type === 'enroll_retry');
  kiosk.send(JSON.stringify({ type: 'signature_enroll', sessionId: start.sessionId, samples: [1, 2, 3, 4, 5].map(goodSig) }));
  const res = await kiosk.next((m) => m.type === 'result');
  assert.equal(res.ok, true);
  const end = await cashier.next((m) => m.type === 'session_end');
  assert.equal(end.ok, true);
  const list = (await api('GET', '/api/clients')).data.clients;
  assert.equal(list[0].hasSignature, true);
});

async function pay(amount, method, allowDebt = false) {
  const r = await api('POST', '/api/pay', { clientId: anna.id, method, amount, allowDebt });
  if (r.status !== 200) return { r };
  const start = await kiosk.next((m) => m.type === 'pay');
  return { r, start };
}

test('оплата по подписи: баланс списывается, киоск получает успех', async () => {
  const { start } = await pay(50000, 'signature');
  assert.equal(start.amount, 50000);
  kiosk.send(JSON.stringify({ type: 'verify_signature', sessionId: start.sessionId, strokes: sign(mySig, 12345, 0.1) }));
  const res = await kiosk.next((m) => m.type === 'result');
  assert.equal(res.ok, true);
  assert.equal(res.amount, 50000);
  assert.equal('balance' in res, false, 'киоск не должен видеть баланс');
  const end = await cashier.next((m) => m.type === 'session_end');
  assert.equal(end.transaction.balanceAfter, 50000);
});

test('недостаточно средств → кассир оформляет долг → баланс уходит в минус', async () => {
  const denied = await pay(80000, 'signature', false);
  assert.equal(denied.r.status, 409);
  assert.equal(denied.r.data.error, 'insufficient');
  assert.equal(denied.r.data.shortfall, 30000);

  const { start } = await pay(80000, 'signature', true);
  kiosk.send(JSON.stringify({ type: 'verify_signature', sessionId: start.sessionId, strokes: sign(mySig, 777, 0.1) }));
  assert.equal((await kiosk.next((m) => m.type === 'result')).ok, true);
  const end = await cashier.next((m) => m.type === 'session_end');
  assert.equal(end.transaction.balanceAfter, -30000);
  assert.equal(end.transaction.onCredit, true);
  assert.equal((await api('GET', '/api/clients')).data.clients[0].balance, -30000);
});

test('пополнение гасит долг, списание вручную тоже работает', async () => {
  const add = await api('POST', `/api/clients/${anna.id}/balance`, { op: 'add', amount: 200000, note: 'наличные' });
  assert.equal(add.data.client.balance, 170000);
  const sub = await api('POST', `/api/clients/${anna.id}/balance`, { op: 'sub', amount: 270000 });
  assert.equal(sub.data.client.balance, -100000); // минусовой баланс разрешён
  assert.equal((await api('POST', `/api/clients/${anna.id}/balance`, { op: 'add', amount: 0 })).status, 400);
  assert.equal((await api('POST', `/api/clients/${anna.id}/balance`, { op: 'add', amount: 1.5 })).status, 400);
  await api('POST', `/api/clients/${anna.id}/balance`, { op: 'add', amount: 300000 }); // → 200000
});

test('чужая подпись: две повторные попытки, на третьей отказ, без списания', async () => {
  const stranger = person(999);
  const { start } = await pay(1000, 'signature');
  for (let i = 0; i < 2; i++) {
    kiosk.send(JSON.stringify({ type: 'verify_signature', sessionId: start.sessionId, strokes: sign(stranger, 50 + i, 0.1) }));
    const retry = await kiosk.next((m) => m.type === 'retry');
    assert.equal(retry.attempt, i + 2);
  }
  kiosk.send(JSON.stringify({ type: 'verify_signature', sessionId: start.sessionId, strokes: sign(stranger, 60, 0.1) }));
  const res = await kiosk.next((m) => m.type === 'result');
  assert.equal(res.ok, false);
  const end = await cashier.next((m) => m.type === 'session_end');
  assert.equal(end.reason, 'declined');
  assert.equal((await api('GET', '/api/clients')).data.clients[0].balance, 200000);
});

test('блокировка после серии неудач', async () => {
  // 3 неудачи уже есть; ещё 2 → блокировка (5 за 10 минут)
  const stranger = person(998);
  const { start } = await pay(1000, 'signature');
  kiosk.send(JSON.stringify({ type: 'verify_signature', sessionId: start.sessionId, strokes: sign(stranger, 70, 0.1) }));
  await kiosk.next((m) => m.type === 'retry');
  kiosk.send(JSON.stringify({ type: 'verify_signature', sessionId: start.sessionId, strokes: sign(stranger, 71, 0.1) }));
  const res = await kiosk.next((m) => m.type === 'result');
  assert.equal(res.ok, false);
  await cashier.next((m) => m.type === 'session_end');
  const locked = await api('POST', '/api/pay', { clientId: anna.id, method: 'signature', amount: 1000 });
  assert.equal(locked.status, 423);
});

test('лицо: добавление, оплата с поворотом головы проходит, «фото» без поворота — нет', async () => {
  const bob = (await api('POST', '/api/clients', { name: 'Борис', balance: 500000 })).data.client;
  const me = facePerson(5);
  await api('POST', `/api/clients/${bob.id}/enroll/face`);
  const start = await kiosk.next((m) => m.type === 'enroll_face');
  const yaws = [0, 0, 0, 0, 0.3, 0.32, 0.29, -0.3, -0.31, -0.28, 0.02, 0];
  kiosk.send(JSON.stringify({ type: 'face_enroll', sessionId: start.sessionId, frames: yaws.map((y, i) => faceFrame(me, 100 + i, y, 0.02)) }));
  assert.equal((await kiosk.next((m) => m.type === 'result')).ok, true);
  await cashier.next((m) => m.type === 'session_end');

  // дубликат: то же лицо у другого клиента не добавить
  const carl = (await api('POST', '/api/clients', { name: 'Карл' })).data.client;
  await api('POST', `/api/clients/${carl.id}/enroll/face`);
  const s2 = await kiosk.next((m) => m.type === 'enroll_face');
  kiosk.send(JSON.stringify({ type: 'face_enroll', sessionId: s2.sessionId, frames: yaws.map((y, i) => faceFrame(me, 300 + i, y, 0.02)) }));
  const dup = await cashier.next((m) => m.type === 'session_end');
  assert.equal(dup.reason, 'duplicate');
  await kiosk.next((m) => m.type === 'result');

  // оплата: «фото» (нет поворота) → retry; потом живой человек → успех
  await api('POST', '/api/pay', { clientId: bob.id, method: 'face', amount: 12000 });
  const p = await kiosk.next((m) => m.type === 'pay');
  const photo = [0, 0.01, 0, 0.02, 0, 0.01].map((y, i) => faceFrame(me, 500 + i, y, 0.02));
  kiosk.send(JSON.stringify({ type: 'verify_face', sessionId: p.sessionId, frames: photo }));
  await kiosk.next((m) => m.type === 'retry');
  const live = [0, 0, 0, 0.3, 0.29, -0.3].map((y, i) => faceFrame(me, 600 + i, y, 0.02));
  kiosk.send(JSON.stringify({ type: 'verify_face', sessionId: p.sessionId, frames: live }));
  const res = await kiosk.next((m) => m.type === 'result');
  assert.equal(res.ok, true);
  assert.equal((await cashier.next((m) => m.type === 'session_end' && m.ok)).transaction.balanceAfter, 488000);
});

test('биометрия не утекает: ни в API, ни по статике; в файлах зашифрована', async () => {
  const text = JSON.stringify((await api('GET', '/api/clients')).data);
  assert.ok(!/descriptor|features|threshold/i.test(text));
  for (const p of ['/data/config.json', '/data/biometrics', '/../data/clients.json', `/biometrics/${anna.id}/signature.json`]) {
    const r = await fetch(base + p);
    assert.ok(r.status === 404 || r.status === 400, `${p} → ${r.status}`);
  }
  const f = path.join(DATA, 'biometrics', anna.id, 'signature.json');
  assert.ok(fs.existsSync(f));
  assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).enc, 1);
});

test('отмена кассиром и обрыв киоска завершают операцию', async () => {
  const bob = (await api('GET', '/api/clients')).data.clients.find((c) => c.name === 'Борис');
  await api('POST', '/api/pay', { clientId: bob.id, method: 'face', amount: 1000 });
  await kiosk.next((m) => m.type === 'pay');
  await api('POST', '/api/session/cancel');
  assert.equal((await cashier.next((m) => m.type === 'session_end')).reason, 'cancelled');
  await kiosk.next((m) => m.type === 'idle');

  await api('POST', '/api/pay', { clientId: bob.id, method: 'face', amount: 1000 });
  await kiosk.next((m) => m.type === 'pay');
  kiosk.terminate();
  assert.equal((await cashier.next((m) => m.type === 'session_end')).reason, 'kiosk_offline');
  assert.equal((await api('POST', '/api/pay', { clientId: bob.id, method: 'face', amount: 1000 })).data.error, 'kiosk_offline');
});

test('удаление клиента стирает его биометрию', async () => {
  const dir = path.join(DATA, 'biometrics', anna.id);
  assert.ok(fs.existsSync(dir));
  assert.equal((await api('DELETE', `/api/clients/${anna.id}`)).status, 200);
  assert.equal(fs.existsSync(dir), false);
});
