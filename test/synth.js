'use strict';
// Генераторы синтетических данных для тестов (детерминированный ГПСЧ).
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r) => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());

/** «Человек» — набор параметров подписи. */
function person(seed) {
  const r = rng(seed);
  return {
    k1: 2 + Math.floor(r() * 3), k2: 5 + Math.floor(r() * 4), k3: 1 + Math.floor(r() * 3), k4: 3 + Math.floor(r() * 4),
    a1: 30 + r() * 30, a2: 12 + r() * 20, a3: 40 + r() * 30, a4: 20 + r() * 25,
    p1: r() * 6.28, p2: r() * 6.28, p3: r() * 6.28, p4: r() * 6.28,
    w: 240 + r() * 120, underline: r() > 0.4,
    rhythm: rhythmOf(seed),
  };
}

/** Личный «ритм» письма: где перо быстрее, где медленнее. */
function rhythmOf(seed) {
  const r2 = rng(seed * 7919 + 13);
  return { rs: 0.25 + r2() * 0.35, rf: 1 + Math.floor(r2() * 3), rp: r2() * 6.28, tempo: 8 + r2() * 10 };
}

/** Время точек: ритм человека + разброс темпа каждый раз (jitter — неаккуратность). */
function timeline(strokes, rh, seed, jitter) {
  const r2 = rng(seed * 104729 + 7);
  const tempo = rh.tempo * Math.exp(gauss(r2) * (0.1 + jitter));
  const wob = gauss(r2) * jitter * 1.2;
  let t = 0;
  return strokes.map((st) => {
    t += 250 + r2() * 300; // пауза между штрихами
    return st.map(([x, y], i) => {
      const u = i / Math.max(1, st.length - 1);
      t += tempo * (1 + rh.rs * Math.sin(2 * Math.PI * rh.rf * u + rh.rp + wob)) * (1 + gauss(r2) * 0.06);
      return [x, y, Math.round(t)];
    });
  });
}

/** Одна роспись человека; jitter — «неаккуратность» (0.1 — обычная, 0.3 — подделка). */
function sign(p, seed, jitter = 0.1) {
  const r = rng(seed);
  const j = (v, rel) => v * (1 + gauss(r) * rel);
  const ph = (v) => v + gauss(r) * jitter * 1.2;
  const q = { ...p, a1: j(p.a1, jitter), a2: j(p.a2, jitter), a3: j(p.a3, jitter), a4: j(p.a4, jitter), p1: ph(p.p1), p2: ph(p.p2), p3: ph(p.p3), p4: ph(p.p4), w: j(p.w, jitter * 0.5) };
  const warpA = gauss(r) * jitter * 0.25, warpP = r() * 6.28;
  const scale = 0.7 + r() * 0.8, rot = gauss(r) * 0.06, ox = r() * 80, oy = r() * 80;
  const pts = [];
  const n = 140 + Math.floor(r() * 80);
  let t0 = 0;
  for (let i = 0; i < n; i++) {
    let t = i / (n - 1);
    t = t + warpA * Math.sin(2 * Math.PI * t + warpP) / (2 * Math.PI);
    const x = q.w * t + q.a1 * Math.sin(2 * Math.PI * q.k1 * t + q.p1) + q.a2 * Math.sin(2 * Math.PI * q.k2 * t + q.p2);
    const y = q.a3 * Math.sin(2 * Math.PI * q.k3 * t + q.p3) + q.a4 * Math.cos(2 * Math.PI * q.k4 * t + q.p4);
    pts.push([x, y]);
  }
  const strokes = [pts];
  if (p.underline) {
    const u = [];
    for (let i = 0; i < 30; i++) u.push([q.w * (0.05 + 0.9 * i / 29), 95 + 6 * Math.sin(i / 5 + q.p1)]);
    strokes.push(u);
  }
  const c = Math.cos(rot), s = Math.sin(rot);
  const moved = strokes.map((st) => st.map(([x, y]) => {
    const xr = (x * c - y * s) * scale + ox + gauss(r) * 1.2;
    const yr = (x * s + y * c) * scale + oy + gauss(r) * 1.2;
    return [xr, yr];
  }));
  return timeline(moved, p.rhythm || rhythmOf(seed), seed, jitter);
}

/** «Подделка по образцу»: форма та же, но размах и фазы изменены на lvl (0.3 — похоже, 0.6 — слабо). */
function mutate(p, lvl, seed) {
  const r = rng(seed * 31 + 5);
  const m = (v) => v * (1 + gauss(r) * lvl);
  return { ...p, a1: m(p.a1), a2: m(p.a2), a3: m(p.a3), a4: m(p.a4), p1: p.p1 + gauss(r) * lvl * 2, p2: p.p2 + gauss(r) * lvl * 2, p3: p.p3 + gauss(r) * lvl * 2, p4: p.p4 + gauss(r) * lvl * 2, w: p.w * (1 + gauss(r) * lvl * 0.5), rhythm: rhythmOf(seed * 17 + 3) };
}

/** Грубые «левые закорючки» — то, что рисуют не глядя на образец. */
function scribble(kind, seed) {
  const r = rng(seed * 977 + 11);
  const w = 200 + r() * 160, A = 20 + r() * 40, B = 20 + r() * 40, k = 3 + Math.floor(r() * 7);
  const pts = [];
  const n = 120 + Math.floor(r() * 80);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    let x, y;
    if (kind === 'loops') { x = w * t + A * Math.sin(2 * Math.PI * k * t); y = B * Math.cos(2 * Math.PI * k * t); }
    else if (kind === 'zigzag') { x = w * t; y = B * (2 * Math.abs(((t * k) % 1) - 0.5) * 2 - 1); }
    else if (kind === 'spiral') { const a = t * 2 * Math.PI * (2 + k / 3); x = (w / 4) * t * Math.cos(a) * 2; y = (w / 4) * t * Math.sin(a) * 2; }
    else { x = w * t + A * Math.sin(2 * Math.PI * (2 + r() * 0.0 + k / 2) * t); y = B * Math.sin(2 * Math.PI * (k - 1) * t + 1); }
    pts.push([x + gauss(r) * 1.5, y + gauss(r) * 1.5]);
  }
  return timeline([pts], rhythmOf(seed * 13 + 1), seed, 0.15);
}

/** «Человек» для лица: базовый дескриптор. Расстояние между разными людьми ≈ 1.0. */
function facePerson(seed) {
  const r = rng(seed);
  return Array.from({ length: 128 }, () => gauss(r) * 0.0625);
}
/** Кадр лица: базовый вектор + шум (≈0.3 от базового). yaw — угол поворота. */
function faceFrame(base, seed, yaw = 0, noise = 0.0265) {
  const r = rng(seed);
  return { descriptor: base.map((v) => v + gauss(r) * noise), yaw };
}

module.exports = { rng, gauss, person, sign, mutate, scribble, facePerson, faceFrame };
