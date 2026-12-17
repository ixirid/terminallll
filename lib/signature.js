'use strict';
/**
 * Сверка подписи.
 *
 * Подпись приходит как штрихи: [[ [x, y, t], ... ], ...] (пиксели холста, миллисекунды).
 *
 * Подпись принимается, только если сошлись ВСЕ условия (каждое со своим личным допуском,
 * который считается по образцам при записи):
 *   1. Форма      — DTW-расстояние по нормированной траектории (позиция + направление пера).
 *   2. Штрихи     — столько же раз отрывали перо, как в образцах.
 *   3. Пропорции  — отношение ширины к высоте подписи.
 *   4. Сложность  — общая «извилистость» линии и её длина относительно размера.
 *   5. Ритм       — где перо ускоряется и замедляется вдоль подписи (темп в целом не важен).
 *
 * Масштаб, положение на холсте и общая скорость письма не важны. В файл сохраняются только
 * числа — картинку подписи восстановить нельзя.
 */

// Настраиваемые параметры (читаются при каждом вызове — это позволяет калибровать их в тестах).
const CFG = {
  N: 96, // точек в нормированной подписи
  BAND: 8, // окно Сакое-Тиба для DTW (насколько можно «растягивать» части подписи)
  W_DIR: 0.25, // вес направления пера
  W_STROKE: 0.15, // вес номера штриха
  thrMulM: 1.35, // порог формы = max(m·thrMulM, m + thrMulSd·σ) по расстояниям между образцами
  thrMulSd: 2.0,
  thrMin: 0.045,
  thrMax: 0.075,
  maxEnrollMean: 0.06, // образцы при записи не должны сильно отличаться друг от друга
  aspectFloor: 0.25, // допуски (в логарифмах): не меньше floor, не больше max
  aspectMax: 0.5,
  turnFloor: 0.3,
  turnMax: 0.6,
  plenFloor: 0.25,
  plenMax: 0.5,
  rhythmFloor: 0.04, // допуск ритма: RMS отклонения «кривой времени»
  rhythmMul: 2.3,
  rhythmMax: 0.12,
};

const LIMITS = {
  minTurning: 2 * Math.PI * 0.8, // «сложность»: линия или точка подписью не считаются
};

/** Проверяет и чистит вход; возвращает массив штрихов [[x, y, t|null], …] или null. */
function clean(strokes) {
  if (!Array.isArray(strokes) || strokes.length === 0 || strokes.length > 20) return null;
  const out = [];
  let total = 0;
  for (const s of strokes) {
    if (!Array.isArray(s)) return null;
    const pts = [];
    for (const p of s) {
      if (!Array.isArray(p) || p.length < 2) return null;
      const x = Number(p[0]);
      const y = Number(p[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 1e5 || Math.abs(y) > 1e5) return null;
      const t = p.length > 2 ? Number(p[2]) : NaN;
      const last = pts[pts.length - 1];
      if (last && last[0] === x && last[1] === y) continue;
      pts.push([x, y, Number.isFinite(t) ? t : null]);
    }
    total += pts.length;
    if (total > 8000) return null;
    if (pts.length >= 2) out.push(pts);
  }
  return out.length ? out : null;
}

/** Равномерная выборка N точек вдоль траектории; заодно «активное время» пера (без пауз между штрихами). */
function resample(strokes) {
  const N = CFG.N;
  let L = 0;
  let T = 0;
  let timed = true;
  const segs = [];
  strokes.forEach((st, si) => {
    for (let i = 1; i < st.length; i++) {
      const len = Math.hypot(st[i][0] - st[i - 1][0], st[i][1] - st[i - 1][1]);
      if (len <= 0) continue;
      let dt = null;
      if (st[i][2] !== null && st[i - 1][2] !== null) dt = st[i][2] - st[i - 1][2];
      if (dt === null || dt < 0) { timed = false; dt = 0; }
      segs.push({ x0: st[i - 1][0], y0: st[i - 1][1], x1: st[i][0], y1: st[i][1], len, s: si, cum: L, dt, tc: T });
      L += len;
      T += dt;
    }
  });
  if (L < 1e-6 || segs.length === 0) return null;
  timed = timed && T > 50; // меньше 50 мс — время ненастоящее
  const pts = [];
  let j = 0;
  for (let k = 0; k < N; k++) {
    const target = (L * k) / (N - 1);
    while (j < segs.length - 1 && segs[j].cum + segs[j].len < target) j++;
    const sg = segs[j];
    const u = Math.min(1, Math.max(0, (target - sg.cum) / sg.len));
    pts.push({ x: sg.x0 + (sg.x1 - sg.x0) * u, y: sg.y0 + (sg.y1 - sg.y0) * u, s: sg.s, tau: timed ? (sg.tc + sg.dt * u) / T : null });
  }
  return { pts, L, timed };
}

/** Строит нормированные признаки подписи и «паспорт» (число штрихов, пропорции, сложность, ритм). */
function prepare(strokes) {
  const N = CFG.N;
  const c = clean(strokes);
  if (!c) return null;
  const rs = resample(c);
  if (!rs) return null;
  const { pts, L, timed } = rs;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const scale = Math.max(maxX - minX, maxY - minY);
  if (scale < 8) return null; // слишком мелкая закорючка
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const norm = pts.map((p) => ({ x: (p.x - cx) / scale, y: (p.y - cy) / scale, s: p.s }));

  // направление пера по соседним точкам (сглаживание ±2)
  const feats = [];
  let turning = 0;
  let prevAngle = null;
  for (let k = 0; k < N; k++) {
    const a = norm[Math.max(0, k - 2)];
    const b = norm[Math.min(N - 1, k + 2)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);
    if (prevAngle !== null && norm[k].s === norm[k - 1].s) {
      let d = ang - prevAngle;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      turning += Math.abs(d);
    }
    prevAngle = ang;
    feats.push([norm[k].x, norm[k].y, (dx / len) * CFG.W_DIR, (dy / len) * CFG.W_DIR, Math.min(norm[k].s, 4) * CFG.W_STROKE]);
  }

  const eps = 0.02 * scale;
  const meta = {
    strokes: c.length,
    aspect: Math.max(-3, Math.min(3, Math.log((maxX - minX + eps) / (maxY - minY + eps)))),
    plen: Math.log(L / scale),
    turn: Math.log(Math.max(turning, 0.1)),
    rhythm: timed ? pts.map((p, k) => p.tau - k / (N - 1)) : null,
  };
  return { feats, turning, meta };
}

function dtw(A, B) {
  const n = A.length;
  const m = B.length;
  const BAND = CFG.BAND;
  const INF = 1e9;
  let prev = new Float64Array(m + 1).fill(INF);
  let cur = new Float64Array(m + 1).fill(INF);
  prev[0] = 0;
  for (let i = 1; i <= n; i++) {
    cur.fill(INF);
    const lo = Math.max(1, i - BAND);
    const hi = Math.min(m, i + BAND);
    for (let j = lo; j <= hi; j++) {
      const a = A[i - 1];
      const b = B[j - 1];
      const d = Math.sqrt(
        (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2 + (a[3] - b[3]) ** 2 + (a[4] - b[4]) ** 2,
      );
      cur[j] = d + Math.min(prev[j], prev[j - 1], cur[j - 1]);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[m] / (n + m);
}

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const sdev = (a) => {
  const m = mean(a);
  return Math.sqrt(mean(a.map((v) => (v - m) ** 2)));
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const rms = (a, b) => Math.sqrt(mean(a.map((v, i) => (v - b[i]) ** 2)));
const round = (v, k = 1e5) => Math.round(v * k) / k;

/** Проверка набора образцов при добавлении подписи. */
function enroll(samples) {
  if (!Array.isArray(samples) || samples.length < 4 || samples.length > 8) {
    return { ok: false, reason: 'Нужно от 4 до 8 образцов подписи.' };
  }
  const prepared = samples.map(prepare);
  if (prepared.some((p) => !p)) {
    return { ok: false, reason: 'Одна из подписей получилась слишком короткой — распишитесь крупнее.' };
  }
  if (prepared.some((p) => p.turning < LIMITS.minTurning)) {
    return { ok: false, reason: 'Подпись слишком простая (почти линия). Распишитесь так, как обычно.' };
  }

  const dists = [];
  for (let i = 0; i < prepared.length; i++) {
    for (let j = i + 1; j < prepared.length; j++) dists.push(dtw(prepared[i].feats, prepared[j].feats));
  }
  const m = mean(dists);
  const sd = sdev(dists);
  if (m > CFG.maxEnrollMean) {
    return { ok: false, reason: 'Образцы слишком отличаются друг от друга. Распишитесь одинаково несколько раз.' };
  }
  const threshold = clamp(Math.max(m * CFG.thrMulM, m + CFG.thrMulSd * sd), CFG.thrMin, CFG.thrMax);

  // Паспорт подписи: допуски по пропорциям, сложности, ритму — из разброса самих образцов.
  const metas = prepared.map((p) => p.meta);
  const tol = (key, floor, max) => {
    const vals = metas.map((x) => x[key]);
    return { mu: mean(vals), lim: clamp(Math.max(floor, 3 * sdev(vals)), floor, max) };
  };
  const passport = {
    strokes: [...new Set(metas.map((x) => x.strokes))],
    aspect: tol('aspect', CFG.aspectFloor, CFG.aspectMax),
    plen: tol('plen', CFG.plenFloor, CFG.plenMax),
    turn: tol('turn', CFG.turnFloor, CFG.turnMax),
    rhythm: null,
  };
  if (metas.every((x) => x.rhythm)) {
    const avg = Array.from({ length: CFG.N }, (_, k) => mean(metas.map((x) => x.rhythm[k])));
    const selfDev = metas.map((x) => rms(x.rhythm, avg));
    passport.rhythm = {
      avg: avg.map((v) => round(v, 1e4)),
      lim: clamp(Math.max(CFG.rhythmFloor, CFG.rhythmMul * mean(selfDev)), CFG.rhythmFloor, CFG.rhythmMax),
    };
  }
  for (const k of ['aspect', 'plen', 'turn']) passport[k] = { mu: round(passport[k].mu, 1e4), lim: round(passport[k].lim, 1e4) };
  if (passport.rhythm) passport.rhythm.lim = round(passport.rhythm.lim, 1e4);

  return {
    ok: true,
    record: {
      version: 2,
      threshold: round(threshold),
      passport,
      features: prepared.map((p) => p.feats.map((f) => f.map((v) => round(v, 1e4)))),
    },
  };
}

/** Паспорт для записей старого формата: число штрихов и пропорции восстанавливаем из признаков. */
function legacyPassport(record) {
  const f = record.features[0];
  const xs = f.map((p) => p[0]);
  const ys = f.map((p) => p[1]);
  const eps = 0.02;
  const aspect = Math.log((Math.max(...xs) - Math.min(...xs) + eps) / (Math.max(...ys) - Math.min(...ys) + eps));
  const strokes = Math.round(Math.max(...f.map((p) => p[4])) / 0.15) + 1;
  return { strokes: [strokes], aspect: { mu: aspect, lim: 0.45 }, plen: null, turn: null, rhythm: null };
}

/**
 * Сравнение подписи с эталоном клиента. Возвращает { ok, ratio, parts }:
 * ratio — худшее из отношений «значение / допуск»; подпись принимается, если оно ≤ 1.
 * slack > 1 смягчает все допуски, < 1 — ужесточает.
 */
function evaluate(p, record, slack = 1) {
  const legacy = record.version !== 2 || !record.passport;
  const pass = legacy ? legacyPassport(record) : record.passport;
  const ds = record.features.map((f) => dtw(p.feats, f)).sort((a, b) => a - b);
  const shape = mean(ds.slice(0, Math.min(3, ds.length)));
  const parts = { shape: shape / (record.threshold * (legacy ? 0.85 : 1) * slack) };
  parts.strokes = pass.strokes.includes(p.meta.strokes) ? 0 : 2;
  parts.aspect = Math.abs(p.meta.aspect - pass.aspect.mu) / (pass.aspect.lim * slack);
  if (pass.plen) parts.plen = Math.abs(p.meta.plen - pass.plen.mu) / (pass.plen.lim * slack);
  if (pass.turn) parts.turn = Math.abs(p.meta.turn - pass.turn.mu) / (pass.turn.lim * slack);
  if (pass.rhythm) {
    // нет времени в запросе — ритм проверить нельзя, это подозрительно
    parts.rhythm = p.meta.rhythm ? rms(p.meta.rhythm, pass.rhythm.avg) / (pass.rhythm.lim * slack) : 2;
  }
  const ratio = Math.max(...Object.values(parts));
  return { ok: ratio <= 1, ratio, parts };
}

const envSlack = () => Number(process.env.LUMEN_SIG_SLACK || 1);

/** Проверка подписи при оплате (клиент известен). opts.slack — множитель допусков (строгость). */
function verify(strokes, record, opts = {}) {
  const p = prepare(strokes);
  if (!p || p.turning < LIMITS.minTurning * 0.6 || !record || !Array.isArray(record.features) || !record.features.length) {
    return { ok: false, reason: 'bad_input' };
  }
  const r = evaluate(p, record, (opts.slack || 1) * envSlack());
  return { ok: r.ok, reason: r.ok ? null : 'mismatch', score: r.ratio, parts: r.parts };
}

const ID_STRICT = 0.92; // при поиске среди всех клиентов — 92% допуска
const ID_GAP = 1.15; // второй по близости клиент должен быть заметно дальше

/**
 * Поиск клиента по подписи среди всех. candidates: [{ id, record }].
 * Каждый клиент оценивается по своим допускам; неоднозначные совпадения отвергаются.
 */
function identify(strokes, candidates, opts = {}) {
  const p = prepare(strokes);
  if (!p || p.turning < LIMITS.minTurning * 0.6 || !Array.isArray(candidates) || !candidates.length) {
    return { ok: false, reason: 'bad_input' };
  }
  const slackK = (opts.slack || 1) * envSlack();
  const ranked = candidates
    .filter((c) => c.record && Array.isArray(c.record.features) && c.record.features.length)
    .map((c) => ({ id: c.id, ratio: evaluate(p, c.record, slackK).ratio }))
    .sort((a, b) => a.ratio - b.ratio);
  if (!ranked.length || ranked[0].ratio > ID_STRICT) return { ok: false, reason: 'mismatch' };
  const [best, second] = ranked;
  if (second && second.ratio <= 1 && second.ratio < best.ratio * ID_GAP) return { ok: false, reason: 'ambiguous' };
  return { ok: true, id: best.id, score: best.ratio };
}

module.exports = { enroll, verify, identify, prepare, dtw, evaluate, LIMITS, CFG };
