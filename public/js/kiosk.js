(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const NBSP = ' ';

  /* ====================== состояние ====================== */

  let ws = null;
  let wsTries = 0;
  let everOpened = false;
  let currency = '₸';
  let run = 0; // номер текущего сценария: старые циклы сами останавливаются
  let session = null; // то, что прислала касса
  let resultTimer = null;
  let wakeLock = null;
  let merchant = 'Lumen Café';
  let soundOn = true;
  let order = { items: [], total: 0, count: 0 };
  let idleSince = Date.now();

  const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
  const money = (minor, cur = currency) => `${nf.format(minor / 100)}${NBSP}${cur}`;

  const send = (msg) => ws && ws.readyState === 1 && ws.send(JSON.stringify(msg));

  /* ====================== персонаж, подсказки, звук ====================== */

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const lumi = window.Lumi ? window.Lumi.mount($('#lumi'), { mood: 'idle' }) : null;
  let sayTimer = null;

  function say(text) {
    const b = $('#bubble');
    const t = $('#bubbleText');
    if (t.textContent === (text || '')) return;
    b.classList.add('swap');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => {
      t.textContent = text || '';
      b.classList.toggle('empty', !text);
      b.classList.remove('swap');
    }, 150);
  }

  function setStage(size, mood, text) {
    document.body.dataset.stage = size;
    if (lumi && mood) lumi.setMood(mood);
    say(text);
  }

  let audio = null;
  function unlockAudio() {
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
    } catch { /* без звука */ }
  }
  document.addEventListener('pointerdown', unlockAudio, { passive: true });

  function tone(notes, { gap = 0.1, len = 0.34, vol = 0.12, type = 'sine' } = {}) {
    if (!soundOn || !audio || audio.state !== 'running') return;
    const t0 = audio.currentTime + 0.02;
    notes.forEach((f, i) => {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = type;
      o.frequency.value = f;
      const t = t0 + i * gap;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + len + 0.02);
    });
  }
  const chime = {
    ok: () => tone([659.25, 880, 1318.5], { gap: 0.11, len: 0.5 }),
    bad: () => tone([300, 220], { gap: 0.15, len: 0.35, type: 'triangle' }),
    tap: () => tone([988], { len: 0.12, vol: 0.07 }),
    ping: () => tone([784, 1046.5], { gap: 0.08, len: 0.3, vol: 0.09 }),
  };

  const greeting = () => {
    const h = new Date().getHours();
    return h < 5 ? 'Доброй ночи!' : h < 12 ? 'Доброе утро!' : h < 18 ? 'Добрый день!' : 'Добрый вечер!';
  };
  const TIPS = [
    'Платите лицом, подписью или QR-кодом',
    'Я подскажу, что делать',
    'Ваши данные хранятся только на сервере кассы',
    'Фото лица не сохраняются — только цифровой отпечаток',
  ];
  let tipIdx = 0;

  function lineEl(it, cur) {
    const row = el('div', 'line');
    row.append(el('div', 'ic', it.icon || (it.productId ? '🛍️' : '＋')));
    const nm = el('div', 'nm', it.name);
    if (it.qty > 1) nm.append(el('small', '', `${it.qty} × ${money(it.price, cur)}`));
    row.append(nm, el('div', 'sm num', money(it.sum, cur)));
    return row;
  }
  function fillLines(box, items, cur, max) {
    const list = max && items.length > max ? items.slice(0, max) : items;
    box.replaceChildren(...list.map((it, i) => { const r = lineEl(it, cur); r.style.animationDelay = `${Math.min(i, 8) * 45}ms`; return r; }));
    if (list.length < items.length) box.append(el('div', 'line', `и ещё ${items.length - list.length} поз.`));
  }

  function renderIdle() {
    show('idle');
    const has = order.items.length > 0;
    $('#idleBody').classList.toggle('has-order', has);
    $('#liveReceipt').classList.toggle('hidden', !has);
    $('#merchantName').textContent = merchant;
    if (has) {
      fillLines($('#liveList'), order.items, currency);
      $('#liveTotal').textContent = money(order.total);
      $('#liveCount').textContent = `${order.count} шт.`;
      setStage('compact', 'point', 'Проверьте ваш заказ');
      idleSince = Date.now();
    } else {
      setStage('big', 'idle', `${greeting()} Я Люми — помогу с оплатой`);
    }
  }

  function tickClock() {
    $('#clock').textContent = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }
  setInterval(tickClock, 15000);
  tickClock();

  // в ожидании Люми иногда подсказывает и засыпает, если давно никого нет
  setInterval(() => {
    if (!$('#s-idle').classList.contains('active') || order.items.length || !lumi) return;
    if (Date.now() - idleSince > 120000) {
      lumi.setMood('sleep');
      say('Zzz… коснитесь экрана, чтобы разбудить');
      return;
    }
    say(TIPS[tipIdx++ % TIPS.length]);
    lumi.setMood('hello');
    setTimeout(() => $('#s-idle').classList.contains('active') && !order.items.length && lumi.setMood('idle'), 2200);
  }, 9000);
  document.addEventListener('pointerdown', () => {
    if ($('#s-idle').classList.contains('active') && !order.items.length && Date.now() - idleSince > 120000) {
      idleSince = Date.now();
      lumi.wake();
      say(`${greeting()} Я Люми — помогу с оплатой`);
    }
    idleSince = Date.now();
  }, { passive: true });

  /* ====================== экраны ====================== */

  function show(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === `s-${id}`));
    $('#status').classList.toggle('quiet', id !== 'idle' && id !== 'pair');
  }

  function setStatus(kind, text) {
    const el = $('#status');
    el.className = `status ${kind}${el.classList.contains('quiet') ? ' quiet' : ''}`;
    $('#statusText').textContent = text;
  }

  function setHint(el, text, { err = false, swap = true } = {}) {
    if (el.textContent === text && el.classList.contains('err') === err) return;
    const apply = () => {
      el.textContent = text;
      el.classList.toggle('err', err);
      el.classList.remove('swap');
    };
    if (swap) {
      el.classList.add('swap');
      setTimeout(apply, 160);
    } else apply();
  }

  function goIdle() {
    run++;
    clearTimeout(resultTimer);
    stopCamera();
    session = null;
    idleSince = Date.now();
    renderIdle();
  }

  /* ====================== подключение ====================== */

  function readToken() {
    const m = location.hash.match(/t=([\w-]+)/);
    if (m) {
      try { localStorage.setItem('lumen_kiosk_token', m[1]); } catch { /* приватный режим */ }
      history.replaceState(null, '', location.pathname);
      return m[1];
    }
    try { return localStorage.getItem('lumen_kiosk_token'); } catch { return null; }
  }

  function pairScreen(title, text) {
    $('#pairTitle').textContent = title;
    $('#pairText').textContent = text;
    show('pair');
    setStage('none');
  }

  function connect() {
    const token = readToken();
    if (!token) {
      setStatus('off', 'Нет доступа');
      return pairScreen('Киоск не подключён', 'Откройте эту страницу по QR-коду из кассы (кнопка «Подключить киоск»).');
    }
    setStatus('wait', 'Подключение…');
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=kiosk&token=${encodeURIComponent(token)}`);
    ws.onopen = () => {
      wsTries = 0;
      everOpened = true;
      setStatus('on', 'Подключено');
      requestWakeLock();
      preloadModels();
    };
    ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      onMessage(m);
    };
    ws.onclose = (e) => {
      run++;
      stopCamera();
      if (e.code === 4001) {
        try { localStorage.removeItem('lumen_kiosk_token'); } catch { /* ок */ }
        setStatus('off', 'Отключено');
        return pairScreen('Ссылка киоска обновлена', 'Отсканируйте новый QR-код на кассе (кнопка «Подключить киоск»).');
      }
      if (e.code === 4000) {
        setStatus('off', 'Отключено');
        return pairScreen('Киоск открыт на другом устройстве', 'Чтобы вернуть его сюда, откройте ссылку из кассы ещё раз.');
      }
      setStatus('wait', 'Нет связи…');
      wsTries++;
      if (!everOpened && wsTries >= 3) {
        pairScreen('Не удаётся подключиться', 'Проверьте Wi-Fi и откройте ссылку из кассы заново (кнопка «Подключить киоск»).');
      } else if (everOpened && $('#s-idle').classList.contains('active') === false) {
        renderIdle();
      }
      setTimeout(connect, Math.min(5000, 600 * wsTries));
    };
  }

  async function requestWakeLock() {
    try {
      if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen');
    } catch { /* не поддерживается — не страшно */ }
  }
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && requestWakeLock());

  /* ====================== сообщения от кассы ====================== */

  function onMessage(m) {
    switch (m.type) {
      case 'hello':
        currency = m.currency || currency;
        if (m.merchant) merchant = m.merchant;
        if (m.sound !== undefined) soundOn = !!m.sound;
        $('#merchantName').textContent = merchant;
        break;
      case 'order':
        order = m.order || { items: [], total: 0, count: 0 };
        if ($('#s-idle').classList.contains('active')) {
          const had = $('#idleBody').classList.contains('has-order');
          renderIdle();
          if (order.items.length && !had) chime.ping();
        }
        break;
      case 'qr_state': onQrState(m); break;
      case 'choose_error': onChooseError(m); break;
      case 'idle': goIdle(); break;
      case 'enroll_face': startFace('enroll', m); break;
      case 'enroll_signature': startSign('enroll', m); break;
      case 'pay':
        if (m.stage === 'choose') startChoose(m);
        else (m.method === 'face' ? startFace : startSign)('pay', m);
        break;
      case 'identify': (m.method === 'face' ? startFace : startSign)('identify', m); break;
      case 'hold': onHold(m); break;
      case 'retry': onRetry(m); break;
      case 'enroll_retry': onEnrollRetry(m); break;
      case 'result': showResult(m); break;
      default:
    }
  }

  function setupHeader(kind, m, who, title, amountEl, enrollTitle, payTitle, identifyTitle) {
    who.textContent = m.name || '';
    const ttl = kind === 'enroll' ? enrollTitle : kind === 'identify' ? identifyTitle : payTitle;
    title.textContent = ttl;
    setStage('compact', title.id === 'signTitle' ? 'write' : 'look', ttl);
    if (kind === 'pay') {
      amountEl.textContent = money(m.amount, m.currency);
      amountEl.classList.remove('hidden');
      amountEl.style.animation = 'none';
      void amountEl.offsetWidth;
      amountEl.style.animation = '';
    } else amountEl.classList.add('hidden');
  }

  /* ====================== распознавание лица ====================== */

  const video = $('#cam');
  let stream = null;
  let modelsPromise = null;

  function preloadModels() {
    ensureModels().catch(() => {});
  }

  function ensureModels() {
    if (!modelsPromise) {
      modelsPromise = (async () => {
        if (!window.faceapi) throw new Error('face-api не загружен');
        try { await faceapi.tf.setBackend('webgl'); } catch { /* остаётся cpu */ }
        await faceapi.tf.ready();
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri('/models'),
          faceapi.nets.faceLandmark68Net.loadFromUri('/models'),
          faceapi.nets.faceRecognitionNet.loadFromUri('/models'),
        ]);
      })().catch((e) => { modelsPromise = null; throw e; });
    }
    return modelsPromise;
  }

  async function startCamera() {
    if (stream) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw Object.assign(new Error('insecure'), { name: 'InsecureContext' });
    }
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();
  }

  function stopCamera() {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
  }

  const detOpts = () => new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 });
  const detectQuick = () => faceapi.detectSingleFace(video, detOpts()).withFaceLandmarks();
  const detectFull = () => faceapi.detectSingleFace(video, detOpts()).withFaceLandmarks().withFaceDescriptor();

  /**
   * Поворот головы: среднее трёх оценок (по скулам, по нижней челюсти, по внешним уголкам глаз).
   * ≈0 — лицом прямо, знак — сторона поворота. Усреднение гасит «дрожание» модели точек.
   */
  function yawOf(landmarks) {
    const p = landmarks.positions;
    const n = p[30];
    const est = (a, b) => {
      const dl = Math.hypot(n.x - p[a].x, n.y - p[a].y);
      const dr = Math.hypot(n.x - p[b].x, n.y - p[b].y);
      return (dl - dr) / (dl + dr);
    };
    return (est(0, 16) + est(2, 14) / 1.3 + est(36, 45) * 2) / 3;
  }

  function placementProblem(det, needCenter) {
    const rb = det.detection.relativeBox;
    if (rb.width < 0.24) return 'Приблизьтесь к камере';
    if (rb.width > 0.9) return 'Отодвиньтесь чуть дальше';
    if (needCenter) {
      const cx = rb.x + rb.width / 2;
      const cy = rb.y + rb.height / 2;
      if (Math.abs(cx - 0.5) > 0.22 || Math.abs(cy - 0.5) > 0.25) return 'Расположите лицо по центру круга';
    }
    return '';
  }

  /*
   * «Прямо» — с запасом (у многих людей модель точек даёт небольшой перекос), а повороты считаются
   * от личной «прямой» позы человека (base — среднее по кадрам первого этапа).
   */
  const FRONT_ABS = 0.2;
  const TURN_REL = 0.22;
  const BACK_REL = 0.16;
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

  const frontStage = (key, need, hint, rel) => ({
    key, need, hint, center: true,
    test: (y, c) => (rel ? Math.abs(y - c.base) <= BACK_REL : Math.abs(y) <= FRONT_ABS),
    advice: () => 'Повернитесь лицом прямо к камере',
    onDone: (yaws, c) => { if (!rel) c.base = mean(yaws); },
  });
  const turnStage = (key, hint, other) => ({
    key, need: 3, hint, motion: true,
    test: (y, c) => (other ? (y - c.base) * c.sign <= -TURN_REL : Math.abs(y - c.base) >= TURN_REL),
    advice: (y, c) => {
      const d = other ? -(y - c.base) * c.sign : Math.abs(y - c.base);
      if (other && d < -0.08) return 'Поверните голову в другую сторону';
      return d > 0.06 ? 'Ещё немного — поверните голову чуть дальше' : hint;
    },
    onCapture: (y, c) => { if (!other) c.sign = Math.sign(y - c.base) || 1; },
  });

  const stagesEnroll = () => [
    frontStage('front', 4, 'Смотрите прямо в камеру', false),
    turnStage('sideA', 'Медленно поверните голову в сторону', false),
    turnStage('sideB', 'Теперь поверните в другую сторону', true),
    frontStage('front2', 2, 'И снова прямо в камеру', true),
  ];
  const stagesPay = () => [
    frontStage('front', 3, 'Смотрите прямо в камеру', false),
    turnStage('turn', 'Медленно поверните голову в сторону', false),
  ];

  const faceEls = { hint: $('#faceHint'), ring: $('#ringProg'), wrap: $('#camWrap'), motion: $('#motion'), steps: $('#faceSteps') };
  const RING_LEN = 301.6;

  function setProgress(frac) {
    faceEls.ring.style.strokeDashoffset = String(RING_LEN * (1 - Math.min(1, Math.max(0, frac))));
  }

  function renderSteps(el, total, done, cur = -1) {
    el.replaceChildren(...Array.from({ length: total }, (_, i) => {
      const dot = document.createElement('i');
      if (i < done) dot.className = 'done';
      else if (i === cur) dot.className = 'cur';
      return dot;
    }));
  }

  const DEBUG = /[?&]debug/.test(location.search);
  let debugEl = null;
  function debugLine(text) {
    if (!DEBUG) return;
    if (!debugEl) {
      debugEl = document.createElement('div');
      debugEl.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9;font:12px/1.3 monospace;background:#fff;padding:4px 8px;border-radius:8px;border:1px solid #ddd';
      document.body.append(debugEl);
    }
    debugEl.textContent = text;
  }

  /** Проходит этапы (прямо / поворот …) и собирает кадры с дескрипторами. */
  async function captureStages(my, stages) {
    const frames = [];
    const ctx = { base: 0, sign: 1 };
    const total = stages.reduce((a, s) => a + s.need, 0);
    for (let si = 0; si < stages.length; si++) {
      const st = stages[si];
      renderSteps(faceEls.steps, stages.length, si, si);
      faceEls.motion.classList.toggle('on', !!st.motion);
      if (lumi) lumi.lookDir(st.motion ? (st.key === 'sideB' ? 'right' : 'left') : 'center');
      setHint(faceEls.hint, st.hint);
      const stageYaws = [];
      let got = 0;
      let streak = 0;
      let lastAt = 0;
      let lastSeen = performance.now();
      while (got < st.need) {
        if (my !== run) return null;
        let det;
        try { det = await detectQuick(); } catch (e) { console.error(e); await sleep(300); continue; }
        if (my !== run) return null;
        const now = performance.now();
        if (!det) {
          streak = 0;
          debugLine('лицо не найдено');
          setHint(faceEls.hint, now - lastSeen > 4000 ? 'Лицо не найдено. Держите телефон на уровне лица, на свету' : 'Лицо не найдено — посмотрите в камеру');
          await sleep(90);
          continue;
        }
        lastSeen = now;
        const problem = placementProblem(det, st.center);
        if (problem) { streak = 0; setHint(faceEls.hint, problem); await sleep(60); continue; }
        const yaw = yawOf(det.landmarks);
        debugLine(`yaw ${yaw.toFixed(3)} base ${ctx.base.toFixed(3)} · ${st.key} ${got}/${st.need}`);
        if (!st.test(yaw, ctx)) { streak = 0; setHint(faceEls.hint, st.advice(yaw, ctx)); await sleep(30); continue; }
        setHint(faceEls.hint, st.hint);
        streak++;
        if (streak < 2 || now - lastAt < 220) { await sleep(20); continue; }

        let full;
        try { full = await detectFull(); } catch (e) { console.error(e); continue; }
        if (my !== run) return null;
        if (!full) { streak = 0; continue; }
        const fy = yawOf(full.landmarks);
        if (!st.test(fy, ctx)) { streak = 0; continue; }
        frames.push({ descriptor: Array.from(full.descriptor), yaw: Math.round(fy * 1000) / 1000 });
        stageYaws.push(fy);
        if (st.onCapture) st.onCapture(fy, ctx);
        got++;
        lastAt = performance.now();
        setProgress(frames.length / total);
        faceEls.wrap.classList.remove('flash');
        void faceEls.wrap.offsetWidth;
        faceEls.wrap.classList.add('flash');
        if (navigator.vibrate) navigator.vibrate(18);
      }
      if (st.onDone) st.onDone(stageYaws, ctx);
      renderSteps(faceEls.steps, stages.length, si + 1, si + 1);
    }
    return frames;
  }

  function cameraProblemText(e) {
    if (e && e.name === 'InsecureContext') return 'Камера работает только по HTTPS. Откройте ссылку из кассы (https://…)';
    if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) return 'Нет доступа к камере. Разрешите его в настройках браузера и нажмите «Повторить»';
    if (e && e.name === 'NotFoundError') return 'Камера не найдена';
    return 'Не удалось запустить камеру. Нажмите «Повторить»';
  }

  async function startFace(kind, m) {
    const my = ++run;
    clearTimeout(resultTimer);
    session = { ...m, kind };
    stopCamera();
    setupHeader(kind, m, $('#faceWho'), $('#faceTitle'), $('#faceAmount'), 'Добавление лица', 'Подтвердите оплату', 'Посмотрите в камеру');
    setProgress(0);
    faceEls.wrap.classList.remove('ok');
    faceEls.motion.classList.remove('on');
    $('#faceRetry').classList.add('hidden');
    $('#faceBack').classList.toggle('hidden', !m.canBack);
    renderSteps(faceEls.steps, kind === 'enroll' ? 4 : 2, 0, 0);
    faceEls.hint.classList.remove('err');
    faceEls.hint.textContent = 'Загружаем распознавание…';
    show('face');

    try { await ensureModels(); } catch (e) {
      console.error(e);
      if (my === run) failFace('Не удалось загрузить модели распознавания. Нажмите «Повторить»');
      return;
    }
    if (my !== run) return;
    try { await startCamera(); } catch (e) {
      if (my === run) failFace(cameraProblemText(e));
      return;
    }
    if (my !== run) return;
    setHint(faceEls.hint, 'Смотрите прямо в камеру');
    send({ type: 'progress', sessionId: m.sessionId, text: kind === 'enroll' ? 'Клиент проходит съёмку лица…' : kind === 'identify' ? 'Определяем клиента по лицу…' : 'Клиент смотрит в камеру…' });

    const frames = await captureStages(my, kind === 'enroll' ? stagesEnroll() : stagesPay());
    if (!frames || my !== run) return;
    faceEls.motion.classList.remove('on');
    faceEls.wrap.classList.add('ok');
    setHint(faceEls.hint, 'Проверяем…');
    send({ type: kind === 'enroll' ? 'face_enroll' : 'verify_face', sessionId: m.sessionId, frames });
  }

  function failFace(text) {
    setHint(faceEls.hint, text, { err: true });
    $('#faceRetry').classList.remove('hidden');
  }

  $('#faceRetry').addEventListener('click', () => session && startFace(session.kind, session));
  $('#faceCancel').addEventListener('click', cancelSession);
  $('#signCancel').addEventListener('click', cancelSession);
  const goBack = () => {
    if (!session || !session.canBack) return;
    run++;
    stopCamera();
    send({ type: 'back', sessionId: session.sessionId });
  };
  $('#faceBack').addEventListener('click', goBack);
  $('#signBack').addEventListener('click', goBack);

  function cancelSession() {
    const id = session && session.sessionId;
    run++;
    stopCamera();
    if (id) send({ type: 'cancel', sessionId: id });
    goIdle();
  }

  /* ====================== подпись ====================== */

  class SigPad {
    constructor(canvas, onChange) {
      this.c = canvas;
      this.ctx = canvas.getContext('2d');
      this.strokes = [];
      this.cur = null;
      this.pid = null;
      this.t0 = 0;
      this.onChange = onChange;
      canvas.addEventListener('pointerdown', (e) => this.down(e));
      canvas.addEventListener('pointermove', (e) => this.move(e));
      canvas.addEventListener('pointerup', (e) => this.up(e));
      canvas.addEventListener('pointercancel', (e) => this.up(e));
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    }

    resize() {
      const r = this.c.parentElement.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      this.c.width = Math.round(r.width * dpr);
      this.c.height = Math.round(r.height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.redraw();
    }

    style() {
      this.ctx.strokeStyle = '#0b1220';
      this.ctx.fillStyle = '#0b1220';
      this.ctx.lineWidth = 3.4;
      this.ctx.lineCap = 'round';
      this.ctx.lineJoin = 'round';
    }

    redraw() {
      const r = this.c.parentElement.getBoundingClientRect();
      this.ctx.clearRect(0, 0, r.width, r.height);
      this.style();
      for (const s of this.strokes) {
        if (s.length === 1) { this.dot(s[0]); continue; }
        for (let i = 1; i < s.length; i++) this.segment(s, i);
      }
    }

    dot(p) {
      this.ctx.beginPath();
      this.ctx.arc(p[0], p[1], 1.7, 0, Math.PI * 2);
      this.ctx.fill();
    }

    /** Сглаженный отрезок через середины соседних точек. */
    segment(s, i) {
      const a = s[i - 1];
      const b = s[i];
      const ctx = this.ctx;
      ctx.beginPath();
      if (i < 2) {
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      } else {
        const z = s[i - 2];
        ctx.moveTo((z[0] + a[0]) / 2, (z[1] + a[1]) / 2);
        ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      }
      ctx.stroke();
    }

    point(e) {
      const r = this.c.getBoundingClientRect();
      return [Math.round((e.clientX - r.left) * 10) / 10, Math.round((e.clientY - r.top) * 10) / 10, Math.round(performance.now() - this.t0)];
    }

    down(e) {
      if (this.cur || !e.isPrimary || this.locked) return;
      e.preventDefault();
      this.c.setPointerCapture(e.pointerId);
      this.pid = e.pointerId;
      if (!this.t0) this.t0 = performance.now();
      this.cur = [this.point(e)];
      this.strokes.push(this.cur);
      this.style();
      this.dot(this.cur[0]);
      this.onChange();
    }

    move(e) {
      if (!this.cur || e.pointerId !== this.pid) return;
      e.preventDefault();
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      for (const ev of evs.length ? evs : [e]) {
        const p = this.point(ev);
        const last = this.cur[this.cur.length - 1];
        if (last && last[0] === p[0] && last[1] === p[1]) continue;
        this.cur.push(p);
        if (this.cur.length > 1) this.segment(this.cur, this.cur.length - 1);
      }
      this.onChange();
    }

    up(e) {
      if (!this.cur || e.pointerId !== this.pid) return;
      this.cur = null;
      this.pid = null;
      this.onChange();
    }

    clear() {
      this.strokes = [];
      this.cur = null;
      this.t0 = 0;
      this.redraw();
      this.onChange();
    }

    isEmpty() { return this.strokes.length === 0; }

    /** Достаточно ли «настоящая» подпись: точек и длины. */
    enough() {
      let pts = 0;
      let len = 0;
      for (const s of this.strokes) {
        pts += s.length;
        for (let i = 1; i < s.length; i++) len += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]);
      }
      return pts >= 20 && len >= 160;
    }

    snapshot() { return this.strokes.map((s) => s.map((p) => [p[0], p[1], p[2]])); }
  }

  const sig = {
    card: $('#sigCard'),
    next: $('#sigNext'),
    clear: $('#sigClear'),
    hint: $('#signHint'),
    steps: $('#signSteps'),
    busy: $('#sigBusy'),
    kind: 'pay',
    need: 1,
    samples: [],
    waiting: false,
  };
  const pad = new SigPad($('#sigCanvas'), () => {
    sig.card.classList.toggle('inked', !pad.isEmpty());
    sig.next.disabled = pad.isEmpty() || sig.waiting;
  });

  function sigLabel() {
    if (sig.kind !== 'enroll') return 'Подтвердить';
    return sig.samples.length + 1 >= sig.need ? 'Готово' : 'Далее';
  }

  function sigRefresh(message, err = false) {
    sig.next.textContent = sigLabel();
    renderSteps(sig.steps, sig.kind === 'enroll' ? sig.need : 0, sig.samples.length, sig.samples.length);
    sig.steps.classList.toggle('hidden', sig.kind !== 'enroll');
    const text = message
      || (sig.kind === 'enroll'
        ? `Подпись ${sig.samples.length + 1} из ${sig.need} — расписывайтесь так, как обычно`
        : 'Распишитесь так же, как при регистрации');
    setHint(sig.hint, text, { err });
    sig.next.disabled = pad.isEmpty() || sig.waiting;
  }

  function sigLock(on) {
    sig.waiting = on;
    pad.locked = on;
    sig.busy.classList.toggle('hidden', !on);
    sig.clear.disabled = on;
    sig.next.disabled = on || pad.isEmpty();
  }

  function startSign(kind, m) {
    run++;
    clearTimeout(resultTimer);
    stopCamera();
    session = { ...m, kind };
    sig.kind = kind;
    $('#sigBusyText').textContent = 'Проверяем…';
    $('#signBack').classList.toggle('hidden', !m.canBack);
    sig.need = kind === 'enroll' ? m.samplesNeeded || 5 : 1;
    sig.samples = [];
    setupHeader(kind, m, $('#signWho'), $('#signTitle'), $('#signAmount'), 'Добавление подписи', 'Подтвердите оплату подписью', 'Распишитесь');
    show('sign');
    sigLock(false);
    pad.clear();
    sigRefresh();
    if (kind === 'enroll') send({ type: 'progress', sessionId: m.sessionId, text: 'Клиент оставляет образцы подписи…' });
    else send({ type: 'progress', sessionId: m.sessionId, text: kind === 'identify' ? 'Определяем клиента по подписи…' : 'Клиент расписывается на киоске…' });
    // холст мог быть скрыт во время show(): пересчитать размер после перехода
    setTimeout(() => pad.resize(), 60);
    setTimeout(() => pad.resize(), 600);
  }

  sig.clear.addEventListener('click', () => pad.clear());

  sig.next.addEventListener('click', () => {
    if (sig.waiting || pad.isEmpty()) return;
    if (!pad.enough()) {
      sig.card.classList.remove('shake');
      void sig.card.offsetWidth;
      sig.card.classList.add('shake');
      setHint(sig.hint, 'Слишком короткая подпись — распишитесь крупнее', { err: true });
      if (navigator.vibrate) navigator.vibrate(40);
      return;
    }
    const strokes = pad.snapshot();
    if (sig.kind !== 'enroll') {
      sigLock(true);
      send({ type: 'verify_signature', sessionId: session.sessionId, strokes });
      return;
    }
    sig.samples.push(strokes);
    sig.card.classList.remove('done');
    void sig.card.offsetWidth;
    sig.card.classList.add('done');
    if (navigator.vibrate) navigator.vibrate(18);
    pad.clear();
    if (sig.samples.length >= sig.need) {
      sigLock(true);
      renderSteps(sig.steps, sig.need, sig.need, -1);
      send({ type: 'signature_enroll', sessionId: session.sessionId, samples: sig.samples });
    } else sigRefresh();
  });

  /* ====================== выбор способа оплаты ====================== */

  function startChoose(m) {
    run++;
    clearTimeout(resultTimer);
    stopCamera();
    session = { ...m, kind: 'pay', stage: 'choose' };
    const cur = m.currency || currency;
    $('#chooseAmount').textContent = money(m.amount, cur);
    fillLines($('#chooseList'), m.items || [], cur, 6);
    $('#chooseReceipt').classList.toggle('hidden', !(m.items && m.items.length > 1));
    const box = $('#qrCode');
    box.replaceChildren();
    try {
      const doc = new DOMParser().parseFromString(m.qr || '', 'image/svg+xml');
      if (doc.documentElement && doc.documentElement.tagName === 'svg') box.append(document.importNode(doc.documentElement, true));
    } catch { /* без QR остаются лицо и подпись */ }
    $('#qrOver').classList.add('hidden');
    $('#qrOver').classList.remove('done');
    $('#qrCaption').textContent = 'Наведите камеру телефона';
    for (const [id, key] of [['#mFace', 'face'], ['#mSign', 'signature']]) {
      const b = $(id);
      b.disabled = !(m.methods && m.methods[key]);
      b.classList.remove('shake');
    }
    show('choose');
    setStage('compact', 'point', 'Как вам удобнее оплатить?');
    chime.tap();
    send({ type: 'progress', sessionId: m.sessionId, text: 'Клиент выбирает способ оплаты…' });
    if (m.qrClient) onQrState({ sessionId: m.sessionId, state: 'opened', name: m.qrClient });
  }

  function pickMethod(method) {
    if (!session || session.stage !== 'choose') return;
    chime.tap();
    send({ type: 'choose', sessionId: session.sessionId, method });
  }
  $('#mFace').addEventListener('click', () => pickMethod('face'));
  $('#mSign').addEventListener('click', () => pickMethod('signature'));
  $('#chooseCancel').addEventListener('click', cancelSession);

  function onChooseError(m) {
    if (!session || session.sessionId !== m.sessionId) return;
    for (const id of ['#mFace', '#mSign']) {
      $(id).classList.remove('shake');
      void $(id).offsetWidth;
      $(id).classList.add('shake');
    }
    say(m.message);
    if (lumi) lumi.setMood('sad');
    chime.bad();
    setTimeout(() => session && session.stage === 'choose' && setStage('compact', 'point', 'Как вам удобнее оплатить?'), 2600);
  }

  function onQrState(m) {
    if (!session || session.sessionId !== m.sessionId) return;
    const over = $('#qrOver');
    over.classList.remove('hidden');
    if (m.state === 'opened') {
      over.classList.remove('done');
      $('#qrOverTitle').textContent = `${m.name}, здравствуйте!`;
      $('#qrOverText').textContent = 'Нажмите «Оплатить» в приложении на телефоне';
      $('#qrCaption').textContent = 'Ждём подтверждения';
      setStage('compact', 'look', 'Подтвердите оплату в телефоне');
      chime.ping();
    } else if (m.state === 'confirmed') {
      over.classList.add('done');
      $('#qrOverTitle').textContent = 'Подтверждено';
      $('#qrOverText').textContent = 'Проверяем оплату…';
      $('#qrCaption').textContent = 'Проверяем оплату…';
      setStage('compact', 'think', 'Одну секунду…');
    }
  }

  /* ====================== повторные попытки ====================== */

  async function onRetry(m) {
    if (!session || session.sessionId !== m.sessionId) return;
    const my = ++run;
    session.attempt = m.attempt;
    const text = `${m.message} (${m.attempt} из ${m.maxAttempts})`;
    if (session.method === 'face') {
      setProgress(0);
      faceEls.wrap.classList.remove('ok');
      faceEls.motion.classList.remove('on');
      setHint(faceEls.hint, text, { err: true });
      await sleep(1900);
      if (my === run) startFace(session.kind, session);
    } else {
      sigLock(false);
      pad.clear();
      sig.card.classList.remove('shake');
      void sig.card.offsetWidth;
      sig.card.classList.add('shake');
      if (navigator.vibrate) navigator.vibrate([40, 30, 40]);
      sigRefresh(text, true);
    }
  }

  /** Кассир должен принять решение (например, оформить долг) — клиент ждёт. */
  function onHold(m) {
    if (!session || session.sessionId !== m.sessionId) return;
    session.canBack = false;
    $('#faceBack').classList.add('hidden');
    $('#signBack').classList.add('hidden');
    setStage('compact', 'think', m.text);
    if (session.method === 'face') {
      faceEls.motion.classList.remove('on');
      faceEls.wrap.classList.add('ok');
      setHint(faceEls.hint, m.text);
    } else {
      $('#sigBusyText').textContent = m.text;
      sigLock(true);
    }
  }

  async function onEnrollRetry(m) {
    if (!session || session.sessionId !== m.sessionId) return;
    const my = ++run;
    if (session.kind === 'enroll' && !session.samplesNeeded) {
      // лицо
      setProgress(0);
      faceEls.wrap.classList.remove('ok');
      setHint(faceEls.hint, m.message, { err: true });
      await sleep(2600);
      if (my === run) startFace('enroll', session);
    } else {
      sig.samples = [];
      sigLock(false);
      pad.clear();
      sigRefresh(m.message, true);
    }
  }

  /* ====================== результат ====================== */

  function animateNumber(el, to, ms, cur) {
    const t0 = performance.now();
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      const e = 1 - (1 - k) ** 3;
      el.textContent = money(Math.round(to * e), cur);
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function showResult(m) {
    run++;
    clearTimeout(resultTimer);
    stopCamera();
    session = null;
    const screen = $('#s-result');
    screen.classList.remove('ok', 'bad', 'play');
    screen.classList.add(m.ok ? 'ok' : 'bad');
    $('#resTitle').textContent = m.title;
    const amountEl = $('#resAmount');
    amountEl.textContent = m.ok && m.amount ? money(0, m.currency || currency) : '';
    $('#resSub').textContent = m.ok ? m.name || '' : m.message || '';
    const rc = $('#resRcpt');
    const showRcpt = !!(m.ok && m.items && m.items.length);
    rc.classList.toggle('hidden', !showRcpt);
    if (showRcpt) {
      fillLines($('#resList'), m.items, m.currency || currency, 4);
      const how = { qr: 'QR-код', face: 'Лицо', signature: 'Подпись' }[m.method] || '';
      const no = m.receiptNo ? `Чек № ${String(m.receiptNo).padStart(6, '0')}` : 'Чек';
      $('#resMeta').replaceChildren(el('span', '', no), el('span', '', [how, m.merchant].filter(Boolean).join(' · ')));
    }
    show('result');
    if (m.ok) {
      setStage('compact', 'success', 'Спасибо! Хорошего дня');
      chime.ok();
    } else {
      setStage('compact', 'sad', m.message || m.title);
      chime.bad();
    }
    void screen.offsetWidth;
    screen.classList.add('play');
    if (m.ok && m.amount) {
      setTimeout(() => animateNumber(amountEl, m.amount, 900, m.currency || currency), 850);
    }
    if (navigator.vibrate) navigator.vibrate(m.ok ? [30, 50, 30] : [80, 40, 80]);
    resultTimer = setTimeout(goIdle, m.ok ? (showRcpt ? 7500 : 5200) : 6500);
  }

  /* ====================== запуск ====================== */

  // защита от случайных жестов браузера на киоске
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
  renderIdle();
  connect();
})();
