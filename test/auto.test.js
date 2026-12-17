'use strict';
/**
 * Сквозные тесты: оплата без выбора клиента, «Определить клиента», запрос долга,
 * лимит долга, настройки (PIN, валюта, строгость, сброс ссылки киоска), блокировки.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const WebSocket = require('ws');
const { person, sign, facePerson, faceFrame } = require('./synth');

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-auto-'));
process.env.LUMEN_DATA = DATA;
process.env.LUMEN_BIO_KEY = 'auto-secret';
process.env.PORT = '0';
process.env.HTTPS_PORT = '0';
delete process.env.LUMEN_PIN;
// заранее задаём PIN 1234, чтобы тест мог входить и менять его
const salt = 'abcdef0123456789abcdef0123456789';
fs.writeFileSync(path.join(DATA, 'config.json'), JSON.stringify({
  pinSalt: salt, pinHash: crypto.scryptSync('1234', salt, 32).toString('hex'), kioskToken: 'tok-initial', currency: '₸',
}));

let servers, base, wsUrl, cookie, cashier, kiosk;
const sockets = [];

function socketWithQueue(url, headers) {
  const ws = new WebSocket(url, { headers });
  ws.queue = []; ws.waiters = [];
  ws.on('message', (d) => {
    const m = JSON.parse(d.toString());
    const i = ws.waiters.findIndex((w) => w.pred(m));
    if (i >= 0) ws.waiters.splice(i, 1)[0].resolve(m); else ws.queue.push(m);
  });
  ws.next = (pred = () => true, ms = 4000) => {
    const i = ws.queue.findIndex(pred);
    if (i >= 0) return Promise.resolve(ws.queue.splice(i, 1)[0]);
    return new Promise((resolve, reject) => {
      const w = { pred, resolve };
      ws.waiters.push(w);
      setTimeout(() => {
        const k = ws.waiters.indexOf(w);
        if (k >= 0) { ws.waiters.splice(k, 1); reject(new Error('timeout; queue=' + JSON.stringify(ws.queue.map((q) => q.type)))); }
      }, ms);
    });
  };
  ws.drain = () => { ws.queue.length = 0; };
  sockets.push(ws);
  return new Promise((resolve, reject) => {
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
    ws.once('unexpected-response', (_, res) => reject(Object.assign(new Error('HTTP ' + res.statusCode), { status: res.statusCode })));
  });
}

async function api(method, url, body, ck = cookie) {
  const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(ck ? { Cookie: ck } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let data = null; try { data = await r.json(); } catch { /* пусто */ }
  return { status: r.status, data, headers: r.headers };
}
const login = async (pin) => {
  const r = await api('POST', '/api/login', { pin }, '');
  return { r, cookie: r.status === 200 ? r.headers.get('set-cookie').split(';')[0] : null };
};
const K = (m) => kiosk.send(JSON.stringify(m));

test.before(async () => {
  servers = require('../server').start();
  await new Promise((r) => (servers.httpServer.listening ? r() : servers.httpServer.once('listening', r)));
  base = `http://127.0.0.1:${servers.httpServer.address().port}`;
  wsUrl = base.replace('http', 'ws') + '/ws';
  cookie = (await login('1234')).cookie;
  cashier = await socketWithQueue(`${wsUrl}?role=cashier`, { Cookie: cookie });
  kiosk = await socketWithQueue(`${wsUrl}?role=kiosk&token=tok-initial`);
  await cashier.next((m) => m.type === 'kiosk');
});
test.after(() => {
  sockets.forEach((s) => s.terminate());
  servers.httpServer.close(); servers.httpsServer.close();
  fs.rmSync(DATA, { recursive: true, force: true });
  setTimeout(() => process.exit(0), 50).unref();
});

/* ---------- подготовка клиентов ---------- */
const anna = { who: person(42), id: null };
const bob = { who: person(4242), id: null };
const carl = { face: facePerson(11), id: null };
const dana = { face: facePerson(12), id: null };
const yaws = [0, 0, 0, 0, 0.3, 0.32, 0.29, -0.3, -0.31, -0.28, 0.02, 0];

async function mkClient(name, balance) {
  return (await api('POST', '/api/clients', { name, balance })).data.client.id;
}
async function enrollSig(c, seed) {
  await api('POST', `/api/clients/${c.id}/enroll/signature`);
  const st = await kiosk.next((m) => m.type === 'enroll_signature');
  K({ type: 'signature_enroll', sessionId: st.sessionId, samples: [1, 2, 3, 4, 5].map((i) => sign(c.who, seed + i, 0.1)) });
  assert.equal((await kiosk.next((m) => m.type === 'result')).ok, true);
  await cashier.next((m) => m.type === 'session_end');
}
async function enrollFace(c, seed) {
  await api('POST', `/api/clients/${c.id}/enroll/face`);
  const st = await kiosk.next((m) => m.type === 'enroll_face');
  K({ type: 'face_enroll', sessionId: st.sessionId, frames: yaws.map((y, i) => faceFrame(c.face, seed + i, y, 0.02)) });
  assert.equal((await kiosk.next((m) => m.type === 'result')).ok, true);
  await cashier.next((m) => m.type === 'session_end');
}
const liveFace = (base_, seed) => [0, 0, 0, 0.3, 0.29, -0.3].map((y, i) => faceFrame(base_, seed + i, y, 0.02));

test('нет эталонов — поиск клиента недоступен', async () => {
  const r = await api('POST', '/api/identify', { method: 'signature' });
  assert.equal(r.status, 409);
  assert.equal(r.data.error, 'nobody_enrolled');
  assert.equal((await api('POST', '/api/pay', { method: 'face', amount: 100 })).data.error, 'nobody_enrolled');
});

test('подготовка: клиенты с подписью и лицом', async () => {
  anna.id = await mkClient('Анна', 100000);
  bob.id = await mkClient('Борис', 5000);
  carl.id = await mkClient('Карл', 50000);
  dana.id = await mkClient('Дана', 50000);
  await enrollSig(anna, 100);
  await enrollSig(bob, 200);
  await enrollFace(carl, 300);
  await enrollFace(dana, 400);
});

test('«Определить клиента» по подписи: касса получает клиента, киоск — нейтральный успех', async () => {
  assert.equal((await api('POST', '/api/identify', { method: 'signature' })).status, 200);
  const st = await kiosk.next((m) => m.type === 'identify');
  assert.equal(st.method, 'signature');
  K({ type: 'verify_signature', sessionId: st.sessionId, strokes: sign(anna.who, 9001, 0.1) });
  const res = await kiosk.next((m) => m.type === 'result');
  assert.equal(res.ok, true);
  assert.equal(res.amount, null);
  const end = await cashier.next((m) => m.type === 'session_end');
  assert.equal(end.kind, 'identify');
  assert.equal(end.clientId, anna.id);
  assert.equal(end.clientName, 'Анна');
  // баланс не тронут
  assert.equal((await api('GET', '/api/clients')).data.clients.find((c) => c.id === anna.id).balance, 100000);
});

test('«Определить клиента»: чужая подпись не находит никого', async () => {
  await api('POST', '/api/identify', { method: 'signature' });
  const st = await kiosk.next((m) => m.type === 'identify');
  const stranger = person(31337);
  for (let i = 0; i < 2; i++) {
    K({ type: 'verify_signature', sessionId: st.sessionId, strokes: sign(stranger, 50 + i, 0.1) });
    await kiosk.next((m) => m.type === 'retry');
  }
  K({ type: 'verify_signature', sessionId: st.sessionId, strokes: sign(stranger, 60, 0.1) });
  assert.equal((await kiosk.next((m) => m.type === 'result')).ok, false);
  const end = await cashier.next((m) => m.type === 'session_end');
  assert.equal(end.ok, false);
  assert.equal(end.clientId, null);
});

test('оплата без выбора клиента по подписи: клиента находят сами и списывают', async () => {
  const r = await api('POST', '/api/pay', { method: 'signature', amount: 30000 });
  assert.equal(r.status, 200);
  assert.equal(r.data.session.anon, true);
  const st = await kiosk.next((m) => m.type === 'pay');
  assert.equal(st.amount, 30000);
  assert.equal('name' in st && st.name, null, 'киоск не должен знать имя заранее');
  K({ type: 'verify_signature', sessionId: st.sessionId, strokes: sign(anna.who, 9002, 0.1) });
  const res = await kiosk.next((m) => m.type === 'result');
  assert.equal(res.ok, true);
  assert.equal(res.amount, 30000);
  const end = await cashier.next((m) => m.type === 'session_end');
  assert.equal(end.clientId, anna.id);
  assert.equal(end.transaction.balanceAfter, 70000);
  assert.equal(end.transaction.auto, true);
});

test('оплата без выбора клиента по лицу: находит нужного из двух', async () => {
  await api('POST', '/api/pay', { method: 'face', amount: 10000 });
  const st = await kiosk.next((m) => m.type === 'pay');
  // «фото» без поворота — просим повторить
  K({ type: 'verify_face', sessionId: st.sessionId, frames: [0, 0.01, 0, 0.02, 0, 0.01].map((y, i) => faceFrame(carl.face, 700 + i, y, 0.02)) });
  await kiosk.next((m) => m.type === 'retry');
  K({ type: 'verify_face', sessionId: st.sessionId, frames: liveFace(dana.face, 800) });
  assert.equal((await kiosk.next((m) => m.type === 'result')).ok, true);
  const end = await cashier.next((m) => m.type === 'session_end');
  assert.equal(end.clientId, dana.id);
  assert.equal(end.transaction.balanceAfter, 40000);
});

test('найденному клиенту не хватает денег: кассир решает — в долг', async () => {
  await api('POST', '/api/pay', { method: 'signature', amount: 20000 }); // у Бориса 5000
  const st = await kiosk.next((m) => m.type === 'pay');
  K({ type: 'verify_signature', sessionId: st.sessionId, strokes: sign(bob.who, 9003, 0.1) });
  const hold = await kiosk.next((m) => m.type === 'hold');
  assert.ok(hold.text);
  const need = await cashier.next((m) => m.type === 'debt_needed');
  assert.equal(need.client.id, bob.id);
  assert.equal(need.shortfall, 15000);
  assert.equal((await api('GET', '/api/clients')).data.clients.find((c) => c.id === bob.id).balance, 5000, 'до решения кассира деньги не трогаем');
  assert.equal((await api('POST', '/api/session/debt', {})).status, 200);
  assert.equal((await kiosk.next((m) => m.type === 'result')).ok, true);
  const end = await cashier.next((m) => m.type === 'session_end');
  assert.equal(end.transaction.balanceAfter, -15000);
  assert.equal(end.transaction.onCredit, true);
});

test('кассир отказал в долге: оплата отменяется, баланс не меняется', async () => {
  await api('POST', '/api/pay', { method: 'signature', amount: 20000 });
  const st = await kiosk.next((m) => m.type === 'pay');
  K({ type: 'verify_signature', sessionId: st.sessionId, strokes: sign(bob.who, 9004, 0.1) });
  await cashier.next((m) => m.type === 'debt_needed');
  await api('POST', '/api/session/cancel');
  assert.equal((await cashier.next((m) => m.type === 'session_end')).reason, 'cancelled');
  assert.equal((await api('GET', '/api/clients')).data.clients.find((c) => c.id === bob.id).balance, -15000);
  assert.equal((await api('POST', '/api/session/debt', {})).status, 409, 'без ожидающего запроса подтверждать нечего');
});

test('настройки: валюта, лимит долга, строгость — с проверкой значений', async () => {
  assert.equal((await api('GET', '/api/settings')).data.settings.strictness, 'normal');
  assert.equal((await api('PATCH', '/api/settings', { currency: '' })).status, 400);
  assert.equal((await api('PATCH', '/api/settings', { currency: 'слишком' })).status, 400);
  assert.equal((await api('PATCH', '/api/settings', { debtLimit: -5 })).status, 400);
  assert.equal((await api('PATCH', '/api/settings', { debtLimit: 1.5 })).status, 400);
  assert.equal((await api('PATCH', '/api/settings', { strictness: 'max' })).status, 400);
  const ok = await api('PATCH', '/api/settings', { currency: '$', debtLimit: 20000, strictness: 'strict' });
  assert.deepEqual(ok.data.settings, { currency: '$', debtLimit: 20000, strictness: 'strict', merchant: 'Lumen Café', sound: true, pinFromEnv: false });
  assert.equal((await kiosk.next((m) => m.type === 'hello' && m.currency === '$')).currency, '$');
  assert.equal((await cashier.next((m) => m.type === 'settings')).settings.currency, '$');
  await api('PATCH', '/api/settings', { strictness: 'normal' });
});

test('лимит долга: нельзя уйти в минус глубже лимита', async () => {
  // у Бориса −15000, лимит 20000 → доступно ещё 5000
  const known = await api('POST', '/api/pay', { clientId: bob.id, method: 'signature', amount: 10000, allowDebt: true });
  assert.equal(known.status, 409);
  assert.equal(known.data.error, 'debt_limit');
  const ins = await api('POST', '/api/pay', { clientId: bob.id, method: 'signature', amount: 10000 });
  assert.equal(ins.data.error, 'insufficient');
  assert.equal(ins.data.canDebt, false);

  // автопоиск: после узнавания — отказ из-за лимита, без запроса долга
  await api('POST', '/api/pay', { method: 'signature', amount: 10000 });
  const st = await kiosk.next((m) => m.type === 'pay');
  K({ type: 'verify_signature', sessionId: st.sessionId, strokes: sign(bob.who, 9005, 0.1) });
  assert.equal((await kiosk.next((m) => m.type === 'result')).ok, false);
  const end = await cashier.next((m) => m.type === 'session_end');
  assert.equal(end.reason, 'insufficient');
  assert.match(end.message, /лимит/i);
  // в пределах лимита — можно
  assert.equal((await api('POST', '/api/pay', { clientId: bob.id, method: 'signature', amount: 3000, allowDebt: true })).status, 200);
  await kiosk.next((m) => m.type === 'pay');
  await api('POST', '/api/session/cancel');
  await cashier.next((m) => m.type === 'session_end');
  await kiosk.next((m) => m.type === 'idle');
  await api('PATCH', '/api/settings', { debtLimit: 0 });
});

test('строгий режим: нормальная подпись всё ещё проходит', async () => {
  await api('PATCH', '/api/settings', { strictness: 'strict' });
  await api('POST', '/api/pay', { clientId: anna.id, method: 'signature', amount: 100 });
  const st = await kiosk.next((m) => m.type === 'pay');
  K({ type: 'verify_signature', sessionId: st.sessionId, strokes: sign(anna.who, 9006, 0.05) });
  assert.equal((await kiosk.next((m) => m.type === 'result')).ok, true);
  await cashier.next((m) => m.type === 'session_end');
  await api('PATCH', '/api/settings', { strictness: 'normal' });
});

test('смена PIN: неверный текущий, слабый новый, успех, выход с других устройств', async () => {
  const other = (await login('1234')).cookie; // второе устройство
  assert.equal((await api('GET', '/api/clients', null, other)).status, 200);
  assert.equal((await api('POST', '/api/settings/pin', { current: 'xxxx', next: '5678' })).status, 403);
  assert.equal((await api('POST', '/api/settings/pin', { current: '1234', next: '12' })).status, 400);
  assert.equal((await api('POST', '/api/settings/pin', { current: '1234', next: '1234' })).status, 400);
  assert.equal((await api('POST', '/api/settings/pin', { current: '1234', next: 'with space' })).status, 400);
  assert.equal((await api('POST', '/api/settings/pin', { current: '1234', next: '5678' })).status, 200);
  assert.equal((await api('GET', '/api/clients', null, other)).status, 401, 'другое устройство вышло');
  assert.equal((await api('GET', '/api/clients')).status, 200, 'текущее осталось');
  assert.equal((await login('1234')).r.status, 401);
  assert.equal((await login('5678')).r.status, 200);
  assert.ok(!fs.readFileSync(path.join(DATA, 'config.json'), 'utf8').includes('5678'), 'PIN хранится только хешем');
});

test('сброс ссылки киоска: старый токен не работает, киоск отключается', async () => {
  const closed = new Promise((r) => kiosk.once('close', (code) => r(code)));
  assert.equal((await api('POST', '/api/settings/kiosk-reset')).status, 200);
  assert.equal(await closed, 4001);
  assert.equal((await cashier.next((m) => m.type === 'kiosk' && m.online === false)).online, false);
  await assert.rejects(socketWithQueue(`${wsUrl}?role=kiosk&token=tok-initial`), (e) => e.status === 401);
  const token = JSON.parse(fs.readFileSync(path.join(DATA, 'config.json'), 'utf8')).kioskToken;
  assert.notEqual(token, 'tok-initial');
  kiosk = await socketWithQueue(`${wsUrl}?role=kiosk&token=${token}`);
  await cashier.next((m) => m.type === 'kiosk' && m.online === true);
});

test('поиск клиента блокируется после серии неудач, ручной выбор работает', async () => {
  const stranger = person(555001);
  let sessions = 0;
  for (;;) {
    const r = await api('POST', '/api/identify', { method: 'signature' });
    if (r.status === 423) break;
    assert.equal(r.status, 200);
    assert.ok(++sessions <= 4, 'блокировка должна наступить');
    const st = await kiosk.next((m) => m.type === 'identify');
    for (let i = 0; ; i++) {
      K({ type: 'verify_signature', sessionId: st.sessionId, strokes: sign(stranger, 1000 + sessions * 10 + i, 0.1) });
      const m = await kiosk.next((x) => x.type === 'retry' || x.type === 'result');
      if (m.type === 'result') break;
    }
    await cashier.next((m) => m.type === 'session_end');
  }
  assert.equal((await api('POST', '/api/pay', { method: 'signature', amount: 100 })).status, 423);
  // выбор клиента вручную не затронут
  assert.equal((await api('POST', '/api/pay', { clientId: anna.id, method: 'signature', amount: 100 })).status, 200);
  await kiosk.next((m) => m.type === 'pay');
  await api('POST', '/api/session/cancel');
});

test('вход по PIN: 5 ошибок — пауза, даже правильный PIN не пускает', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await login('wrong' + i)).r.status, 401);
  const locked = await login('5678');
  assert.equal(locked.r.status, 429);
});
