'use strict';
/**
 * Сверка лица. Браузер киоска (face-api.js) превращает кадр в 128 чисел — «дескриптор».
 * На сервер уходят только эти числа и угол поворота головы (yaw), без изображений.
 * Чем меньше евклидово расстояние между дескрипторами, тем больше они похожи.
 */
const DIM = 128;

const DEFAULTS = {
  frameThreshold: Number(process.env.LUMEN_FACE_FRAME || 0.5), // порог для одного кадра
  meanThreshold: Number(process.env.LUMEN_FACE_MEAN || 0.45), // порог для среднего по кадрам
  minPassShare: 0.75, // доля кадров, прошедших порог
  identifyStrict: 0.93, // при поиске среди всех клиентов пороги ×0.93
  ambiguityGap: 0.04, // два похожих клиента — результат не принимается
  duplicateThreshold: 0.4, // «это лицо уже у другого клиента»
  minTurnSpread: 0.18, // разброс yaw при проверке: этап «прямо» + поворот ≥0.22 от личной прямой позы
  minEnrollSpread: 0.36, // разброс yaw при записи: поворот в обе стороны (≥0.22 от прямой каждый)
};

function isDescriptor(d) {
  return (
    Array.isArray(d) &&
    d.length === DIM &&
    d.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 10)
  );
}

function distance(a, b) {
  let s = 0;
  for (let i = 0; i < DIM; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return Math.sqrt(s);
}

function validFrames(frames, min, max) {
  return (
    Array.isArray(frames) &&
    frames.length >= min &&
    frames.length <= max &&
    frames.every((f) => f && isDescriptor(f.descriptor) && Number.isFinite(f.yaw))
  );
}

const spread = (arr) => Math.max(...arr) - Math.min(...arr);
const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;

/** Проверка набора кадров при добавлении лица. */
function checkEnrollment(frames, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  if (!validFrames(frames, 8, 40)) {
    return { ok: false, reason: 'Не удалось собрать достаточно кадров лица.' };
  }
  const ds = frames.map((f) => f.descriptor);
  let sum = 0;
  let n = 0;
  let max = 0;
  for (let i = 0; i < ds.length; i++) {
    for (let j = i + 1; j < ds.length; j++) {
      const d = distance(ds[i], ds[j]);
      sum += d;
      n++;
      if (d > max) max = d;
    }
  }
  if (sum / n > 0.58 || max > 0.9) {
    return {
      ok: false,
      reason: 'Лицо определялось нестабильно (возможно, в кадре были разные люди). Повторите при хорошем освещении.',
    };
  }
  if (spread(frames.map((f) => f.yaw)) < o.minEnrollSpread) {
    return { ok: false, reason: 'Нужно повернуть голову в обе стороны.' };
  }
  return {
    ok: true,
    descriptors: ds.map((d) => d.map((v) => Math.round(v * 1e5) / 1e5)),
  };
}

/** Есть ли среди чужих лиц очень похожее на новое (защита от дубликатов). */
function findDuplicate(descriptors, others, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  for (const other of others) {
    const mins = descriptors.map((d) => Math.min(...other.descriptors.map((e) => distance(d, e))));
    if (mean(mins) < o.duplicateThreshold) return other.id;
  }
  return null;
}

/** Совпадение набора кадров с одним набором эталонов. k < 1 ужесточает пороги. */
function score(frames, enrolled, o, k = 1) {
  const mins = frames.map((f) => Math.min(...enrolled.map((e) => distance(f.descriptor, e))));
  const passShare = mins.filter((d) => d <= o.frameThreshold * k).length / mins.length;
  const avg = mean(mins);
  return { ok: passShare >= o.minPassShare && avg <= o.meanThreshold * k, avg };
}

const hasTurn = (frames, o) => spread(frames.map((f) => f.yaw)) >= o.minTurnSpread;

/** Проверка лица при оплате (клиент известен). */
function verify(frames, enrolled, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  if (!validFrames(frames, 4, 12) || !Array.isArray(enrolled) || enrolled.length === 0) {
    return { ok: false, reason: 'bad_input' };
  }
  if (!hasTurn(frames, o)) return { ok: false, reason: 'no_turn' };
  const r = score(frames, enrolled, o);
  return { ok: r.ok, reason: r.ok ? null : 'mismatch', score: r.avg };
}

/**
 * Поиск клиента по лицу среди всех. candidates: [{ id, descriptors }].
 * Критерии строже, чем при проверке известного клиента, и «двойное» совпадение отвергается.
 */
function identify(frames, candidates, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  if (!validFrames(frames, 4, 12) || !Array.isArray(candidates) || candidates.length === 0) {
    return { ok: false, reason: 'bad_input' };
  }
  if (!hasTurn(frames, o)) return { ok: false, reason: 'no_turn' };
  const hits = [];
  for (const c of candidates) {
    const r = score(frames, c.descriptors, o, o.identifyStrict);
    if (r.ok) hits.push({ id: c.id, avg: r.avg });
  }
  if (!hits.length) return { ok: false, reason: 'mismatch' };
  hits.sort((a, b) => a.avg - b.avg);
  if (hits[1] && hits[1].avg - hits[0].avg < o.ambiguityGap) return { ok: false, reason: 'ambiguous' };
  return { ok: true, id: hits[0].id, score: hits[0].avg };
}

module.exports = { DIM, DEFAULTS, isDescriptor, distance, checkEnrollment, findDuplicate, verify, identify };
