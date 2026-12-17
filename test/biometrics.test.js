'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const face = require('../lib/face');
const signature = require('../lib/signature');
const { person, sign, facePerson, faceFrame } = require('./synth');

/* ---------------- лицо ----------------
 * Шум 0.02 даёт расстояние ≈0.3 между кадрами одного человека — типичное значение face-api;
 * разные люди дают ≈1.0. */

function enrollFrames(base, seed) {
  const yaws = [0, 0, 0, 0, 0.3, 0.32, 0.29, -0.3, -0.31, -0.28, 0.02, 0.0];
  return yaws.map((y, i) => faceFrame(base, seed + i, y, 0.02));
}

test('лицо: запись и проверка того же человека проходят', () => {
  const me = facePerson(1);
  const enr = face.checkEnrollment(enrollFrames(me, 100));
  assert.ok(enr.ok, enr.reason);
  const live = [0, 0, 0, 0.3, 0.29, -0.3].map((y, i) => faceFrame(me, 500 + i, y, 0.02));
  assert.ok(face.verify(live, enr.descriptors).ok);
});

test('лицо: другой человек не проходит', () => {
  const me = facePerson(1);
  const enr = face.checkEnrollment(enrollFrames(me, 100));
  let accepted = 0;
  for (let s = 2; s < 60; s++) {
    const other = facePerson(s);
    const live = [0, 0, 0, 0.3, 0.29, -0.3].map((y, i) => faceFrame(other, 900 + s * 10 + i, y, 0.02));
    if (face.verify(live, enr.descriptors).ok) accepted++;
  }
  assert.equal(accepted, 0);
});

test('лицо: без поворота головы (фото) проверка не проходит', () => {
  const me = facePerson(1);
  const enr = face.checkEnrollment(enrollFrames(me, 100));
  const still = [0, 0.01, 0, 0.02, 0, 0.01].map((y, i) => faceFrame(me, 700 + i, y, 0.02));
  const r = face.verify(still, enr.descriptors);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'no_turn');
});

test('лицо: запись отклоняется, если в кадре были разные люди или не было поворота', () => {
  const a = facePerson(1);
  const b = facePerson(2);
  const mixed = [...enrollFrames(a, 1).slice(0, 6), ...enrollFrames(b, 50).slice(6)];
  assert.equal(face.checkEnrollment(mixed).ok, false);
  const noTurn = Array.from({ length: 12 }, (_, i) => faceFrame(a, 10 + i, 0.01 * (i % 3), 0.02));
  assert.equal(face.checkEnrollment(noTurn).ok, false);
});

test('лицо: мусорные данные отклоняются', () => {
  assert.equal(face.checkEnrollment(null).ok, false);
  assert.equal(face.checkEnrollment([{ descriptor: [1, 2, 3], yaw: 0 }]).ok, false);
  assert.equal(face.verify([{ descriptor: new Array(128).fill(NaN), yaw: 0 }], [[0]]).ok, false);
});

test('лицо: поиск дубликата среди чужих лиц', () => {
  const a = facePerson(1);
  const enrA = face.checkEnrollment(enrollFrames(a, 100));
  const again = face.checkEnrollment(enrollFrames(a, 300));
  assert.equal(face.findDuplicate(again.descriptors, [{ id: 'x', descriptors: enrA.descriptors }]), 'x');
  const b = facePerson(9);
  const enrB = face.checkEnrollment(enrollFrames(b, 300));
  assert.equal(face.findDuplicate(enrB.descriptors, [{ id: 'x', descriptors: enrA.descriptors }]), null);
});

/* ---------------- подпись ---------------- */

test('подпись: свои проходят, чужие нет', () => {
  let genuineOk = 0;
  let genuineAll = 0;
  let impostorOk = 0;
  let impostorAll = 0;
  for (let p = 1; p <= 15; p++) {
    const me = person(p * 7);
    const enr = signature.enroll([1, 2, 3, 4, 5].map((i) => sign(me, p * 100 + i, 0.1)));
    assert.ok(enr.ok, enr.reason);
    for (let t = 0; t < 6; t++) {
      genuineAll++;
      if (signature.verify(sign(me, p * 1000 + t, 0.1), enr.record).ok) genuineOk++;
    }
    for (let q = 1; q <= 6; q++) {
      impostorAll++;
      if (signature.verify(sign(person(p * 7 + q * 1013), q + p * 3000, 0.1), enr.record).ok) impostorOk++;
    }
  }
  assert.ok(genuineOk / genuineAll >= 0.95, `свои: ${genuineOk}/${genuineAll}`);
  assert.equal(impostorOk, 0, `чужие приняты: ${impostorOk}/${impostorAll}`);
});

test('подпись: масштаб и положение на холсте не важны', () => {
  const me = person(21);
  const enr = signature.enroll([1, 2, 3, 4, 5].map((i) => sign(me, i, 0.1)));
  const s = sign(me, 77, 0.1).map((st) => st.map(([x, y, t]) => [x * 1.6 + 300, y * 1.6 - 40, t]));
  assert.ok(signature.verify(s, enr.record).ok);
});

test('подпись: линия, точка и мусор не принимаются', () => {
  const me = person(3);
  const good = [1, 2, 3, 4, 5].map((i) => sign(me, i, 0.1));
  const line = Array.from({ length: 5 }, () => [Array.from({ length: 40 }, (_, i) => [i * 5, 10, i])]);
  assert.equal(signature.enroll(line).ok, false);
  assert.equal(signature.enroll(good.slice(0, 2)).ok, false);
  assert.equal(signature.enroll([[[[1, 1, 0]]], ...good.slice(1)]).ok, false);
  const enr = signature.enroll(good);
  assert.equal(signature.verify(null, enr.record).ok, false);
  assert.equal(signature.verify([[['a', 'b']]], enr.record).ok, false);
  assert.equal(signature.verify([[[0, 0, 0], [50, 0, 10]]], enr.record).ok, false);
});

test('подпись: слишком разные образцы отклоняются при записи', () => {
  const samples = [1, 2, 3, 4, 5].map((i) => sign(person(i * 31), i, 0.1));
  assert.equal(signature.enroll(samples).ok, false);
});

/* ---------------- хранилище ---------------- */

test('хранилище: клиенты, долг, шифрование биометрии', () => {
  const fs = require('fs');
  const os = require('os');
  const path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-test-'));
  process.env.LUMEN_DATA = dir;
  process.env.LUMEN_BIO_KEY = 'test-secret';
  delete require.cache[require.resolve('../lib/store')];
  const store = require('../lib/store');
  const { generatedPin } = store.init();
  assert.match(generatedPin, /^\d{6}$/);
  assert.ok(store.checkPin(generatedPin));
  assert.ok(!store.checkPin('000000x'));

  const c = store.createClient({ name: 'Тест', balance: 1000 });
  assert.equal(store.adjustBalance(c.id, -2500).after, -1500); // уход в долг
  store.addTx({ clientId: c.id, type: 'payment', amount: 2500 });
  assert.equal(store.listTx({ clientId: c.id }).length, 1);

  store.saveBio(c.id, 'face', { descriptors: [[0.1, 0.2]] });
  const raw = fs.readFileSync(path.join(dir, 'biometrics', c.id, 'face.json'), 'utf8');
  assert.ok(!raw.includes('0.1'), 'файл должен быть зашифрован');
  assert.deepEqual(store.loadBio(c.id, 'face'), { descriptors: [[0.1, 0.2]] });
  assert.ok(store.getClient(c.id).face);

  assert.ok(store.deleteClient(c.id));
  assert.equal(fs.existsSync(path.join(dir, 'biometrics', c.id)), false);
  fs.rmSync(dir, { recursive: true, force: true });
  delete process.env.LUMEN_BIO_KEY;
});

/* ---------------- поиск среди всех ---------------- */

test('подпись: identify находит нужного среди нескольких, чужого — нет', () => {
  const people = [11, 12, 13, 14].map((k) => person(k * 977));
  const records = people.map((p, k) => signature.enroll([1, 2, 3, 4, 5].map((i) => sign(p, k * 100 + i, 0.1))).record);
  const cands = records.map((record, k) => ({ id: 'c' + k, record }));
  let hit = 0;
  for (let k = 0; k < people.length; k++) {
    for (let t = 0; t < 5; t++) {
      const r = signature.identify(sign(people[k], 5000 + k * 10 + t, 0.1), cands);
      if (r.ok) { assert.equal(r.id, 'c' + k, 'нашли не того клиента'); hit++; }
    }
  }
  assert.ok(hit >= 18, `нашли ${hit} из 20`);
  for (let q = 0; q < 10; q++) assert.equal(signature.identify(sign(person(900000 + q * 31), q, 0.1), cands).ok, false);
});

test('подпись: две одинаковые подписи у разных клиентов — результат неоднозначный', () => {
  const p = person(77);
  const rec = signature.enroll([1, 2, 3, 4, 5].map((i) => sign(p, i, 0.1))).record;
  const r = signature.identify(sign(p, 99, 0.1), [{ id: 'a', record: rec }, { id: 'b', record: rec }]);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'ambiguous');
});

test('лицо: identify находит нужное, чужое и «фото» без поворота — нет', () => {
  const people = [1, 2, 3, 4, 5].map((s) => facePerson(s));
  const yaws = [0, 0, 0, 0, 0.3, 0.32, 0.29, -0.3, -0.31, -0.28, 0.02, 0];
  const cands = people.map((b, k) => ({ id: 'c' + k, descriptors: face.checkEnrollment(yaws.map((y, i) => faceFrame(b, k * 100 + i, y, 0.02))).descriptors }));
  const live = (b, seed) => [0, 0, 0, 0.3, 0.29, -0.3].map((y, i) => faceFrame(b, seed + i, y, 0.02));
  for (let k = 0; k < people.length; k++) assert.equal(face.identify(live(people[k], 900 + k * 10), cands).id, 'c' + k);
  assert.equal(face.identify(live(facePerson(999), 1), cands).ok, false);
  const still = [0, 0.01, 0, 0.02, 0, 0.01].map((y, i) => faceFrame(people[0], 50 + i, y, 0.02));
  assert.equal(face.identify(still, cands).reason, 'no_turn');
  // два одинаковых эталона — неоднозначно
  const dup = [cands[0], { id: 'x', descriptors: cands[0].descriptors }];
  assert.equal(face.identify(live(people[0], 7), dup).reason, 'ambiguous');
});

/* ---------------- строгость подписи ---------------- */

const { mutate, scribble } = require('./synth');
const enrollSig = (p, base, j = 0.12) => signature.enroll([1, 2, 3, 4, 5].map((i) => sign(p, base + i, j)));

test('подпись: «левые закорючки» (петли, зигзаг, спираль) не проходят ни у кого', () => {
  let accepted = 0;
  for (let k = 1; k <= 15; k++) {
    const rec = enrollSig(person(k * 53 + 7), k * 100).record;
    for (const kind of ['loops', 'zigzag', 'spiral', 'random']) {
      for (let t = 0; t < 3; t++) if (signature.verify(scribble(kind, k * 10 + t), rec).ok) accepted++;
    }
  }
  assert.equal(accepted, 0, `прошло закорючек: ${accepted} из 180`);
});

test('подпись: подделка с лишь слабым сходством формы отклоняется', () => {
  let accepted = 0;
  let total = 0;
  for (let k = 1; k <= 20; k++) {
    const p = person(k * 53 + 7);
    const rec = enrollSig(p, k * 100).record;
    for (let t = 0; t < 4; t++) {
      total++;
      if (signature.verify(sign(mutate(p, 0.6, k * 10 + t), k * 900 + t, 0.1), rec).ok) accepted++;
    }
  }
  assert.ok(accepted <= 2, `слабых подделок принято ${accepted} из ${total}`);
});

test('подпись: другое число штрихов, другие пропорции и отсутствие времени — отказ', () => {
  const p = [3, 5, 8, 9, 11, 13, 17, 19, 23].map((k) => person(k * 53 + 7)).find((x) => x.underline);
  const rec = enrollSig(p, 500).record;
  const own = sign(p, 9999, 0.1);
  assert.ok(signature.verify(own, rec).ok, 'своя подпись должна проходить');
  assert.equal(signature.verify([own[0]], rec).ok, false, 'без второго штриха (подчёркивания)');
  assert.equal(signature.verify(own.map((st) => st.map(([x, y, t]) => [x * 2.4, y, t])), rec).ok, false, 'растянутая по ширине');
  const untimed = signature.verify(own.map((st) => st.map(([x, y]) => [x, y])), rec);
  assert.equal(untimed.ok, false, 'без временных меток ритм проверить нельзя');
  assert.ok(untimed.parts.rhythm > 1);
});

test('подпись: слишком небрежная запись отклоняется с просьбой повторить', () => {
  const r = signature.enroll([1, 2, 3, 4, 5].map((i) => sign(person(71), i, 0.45)));
  assert.equal(r.ok, false);
  assert.match(r.reason, /одинаково/);
});

test('подпись: запись старого формата (без паспорта) продолжает работать, но строже', () => {
  const p = person(1234);
  const rec = enrollSig(p, 700).record;
  const legacy = { version: 1, threshold: rec.threshold, features: rec.features };
  let ok = 0;
  for (let t = 0; t < 10; t++) if (signature.verify(sign(p, 800 + t, 0.1), legacy).ok) ok++;
  assert.ok(ok >= 8, `своих по старой записи принято ${ok}/10`);
  assert.equal(signature.verify(scribble('loops', 5), legacy).ok, false);
});

test('подпись: режимы строгости — «строго» не мягче «стандарта», «мягко» не строже', () => {
  const p = person(4321);
  const rec = enrollSig(p, 900, 0.12).record;
  for (let t = 0; t < 12; t++) {
    const s = sign(mutate(p, 0.3, 40 + t), 1500 + t, 0.1);
    const soft = signature.verify(s, rec, { slack: 1.2 }).ok;
    const normal = signature.verify(s, rec, { slack: 1 }).ok;
    const strict = signature.verify(s, rec, { slack: 0.8 }).ok;
    assert.ok(!strict || normal, 'строгий принял то, что отклонил стандартный');
    assert.ok(!normal || soft, 'стандартный принял то, что отклонил мягкий');
  }
});
