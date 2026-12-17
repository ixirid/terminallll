/* Lumen Bank — приложение клиента. Vanilla JS, без сборщика, без innerHTML для данных. */
(() => {
  'use strict';

  /* ---------- утилиты ---------- */
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** h('div', {class:'x', onclick:fn, 'aria-label':'..'}, 'текст', child, ...) — всё как textContent / узлы. */
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'text') el.textContent = v;
        else el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    append(el, children);
    return el;
  }
  function append(el, children) {
    for (const c of children) {
      if (c == null || c === false) continue;
      if (Array.isArray(c)) append(el, c);
      else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    }
  }

  const ICONS = {
    qr: ['M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z', 'M14 14h3v3h-3zM20 14v3M14 20h3M20 20h.01'],
    face: ['M12 3a9 9 0 100 18 9 9 0 000-18z', 'M9 10v1.2M15 10v1.2M8.6 14.6c.9 1.2 2 1.8 3.4 1.8s2.5-.6 3.4-1.8'],
    sign: ['M3 17c3-6 5-9 6-6s-2 7 0 6 3-5 5-4 1 3 3 2', 'M3 21h18'],
    bag: ['M6 8h12l-1 12H7z', 'M9 8a3 3 0 016 0'],
    refund: ['M9 14L4 9l5-5', 'M4 9h10a6 6 0 010 12h-3'],
    topup: ['M12 5v14M5 12h14'],
    withdraw: ['M5 12h14'],
    chev: ['M6 9l6 6 6-6'],
    store: ['M4 9l1-5h14l1 5', 'M5 9v11h14V9', 'M9 20v-6h6v6'],
    wallet: ['M4 7a2 2 0 012-2h12v4', 'M4 7v10a2 2 0 002 2h14V9H6a2 2 0 01-2-2z', 'M16 14h2'],
    alert: ['M12 3a9 9 0 100 18 9 9 0 000-18z', 'M12 8v5M12 16.5v.01'],
    clock: ['M12 3a9 9 0 100 18 9 9 0 000-18z', 'M12 7v5l3 2'],
    x: ['M6 6l12 12M18 6L6 18'],
    hand: ['M12 3a9 9 0 100 18 9 9 0 000-18z', 'M8 8l8 8'],
    back: ['M3 12h18M3 12l5-5M3 12l5 5'],
    lock: ['M7 10V8a5 5 0 0110 0v2', 'M5 10h14v10H5z'],
  };
  function icon(name, size = 22, sw = 2) {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('width', size);
    s.setAttribute('height', size);
    s.setAttribute('aria-hidden', 'true');
    for (const d of ICONS[name] || []) {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      p.setAttribute('fill', 'none');
      p.setAttribute('stroke', 'currentColor');
      p.setAttribute('stroke-width', sw);
      p.setAttribute('stroke-linecap', 'round');
      p.setAttribute('stroke-linejoin', 'round');
      s.appendChild(p);
    }
    return s;
  }
  function checkIcon(size) {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 48 48');
    s.setAttribute('width', size);
    s.setAttribute('height', size);
    s.setAttribute('class', 'check');
    s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', 'M12 25l9 9 15-18');
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', '#fff');
    p.setAttribute('stroke-width', '5');
    p.setAttribute('stroke-linecap', 'round');
    p.setAttribute('stroke-linejoin', 'round');
    s.appendChild(p);
    return s;
  }

  /* деньги: целые в минимальных единицах (1/100) */
  const nf = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const NB = ' ';
  let currency = '₸';
  const money = (minor, cur = currency) => `${nf.format((Number(minor) || 0) / 100)}${NB}${cur}`;
  function setHero(el, minor, cur = currency) {
    const s = nf.format((Number(minor) || 0) / 100);
    const i = s.lastIndexOf(',');
    el.replaceChildren(s.slice(0, i), h('small', null, `${s.slice(i)}${NB}${cur}`));
  }

  const dfDay = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });
  const dfTime = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const dfFull = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  function dayLabel(d) {
    const now = new Date();
    if (dayKey(d) === dayKey(now)) return 'Сегодня';
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (dayKey(d) === dayKey(y)) return 'Вчера';
    return dfDay.format(d);
  }

  const vibrate = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch { /* нет вибро */ } };
  const store = {
    get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* приватный режим */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch { /* приватный режим */ } },
  };

  /* ---------- тосты ---------- */
  function toast(msg, ms = 3400) {
    const box = $('toasts');
    for (const t of box.children) if (t.textContent === msg) return;
    const t = h('div', { class: 'toast', role: 'status' }, msg);
    box.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, ms);
  }
  let lastNet = 0;
  function netToast() {
    if (Date.now() - lastNet < 6000) return;
    lastNet = Date.now();
    toast('Нет связи с сервером. Пробуем ещё раз…');
  }

  /* ---------- API ---------- */
  async function api(method, url, body) {
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch(url, {
        method,
        credentials: 'same-origin',
        cache: 'no-store',
        signal: ctl.signal,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      let data = null;
      try { data = await r.json(); } catch { /* не JSON */ }
      return { status: r.status, data: data || {} };
    } catch (e) {
      const err = new Error('network');
      err.net = true;
      throw err;
    } finally {
      clearTimeout(to);
    }
  }

  /* ---------- экраны ---------- */
  const screens = { login: $('s-login'), home: $('s-home'), pay: $('s-pay') };
  let current = null;
  function show(name) {
    if (current === name) return;
    for (const [n, el] of Object.entries(screens)) {
      if (n === name) { el.classList.remove('out'); el.classList.add('active'); }
      else if (el.classList.contains('active')) {
        el.classList.remove('active'); el.classList.add('out');
        setTimeout(() => { if (!el.classList.contains('active')) el.classList.remove('out'); }, 520);
      }
    }
    current = name;
    const sc = screens[name].querySelector('.scroll');
    if (sc && name !== 'home') sc.scrollTop = 0;
  }

  /* ---------- состояние ---------- */
  let me = null; // ответ /api/app/me
  let payToken = null;

  function captureToken() {
    try {
      const m = /(?:^#|&)pay=([\w-]{6,200})/.exec(location.hash);
      if (m) {
        payToken = m[1];
        store.set('lumen_pay', payToken);
        history.replaceState(null, '', location.pathname + location.search);
        return true;
      }
    } catch { /* ignore */ }
    return false;
  }

  function handleAuth(silent) {
    me = null;
    pay.active = false;
    clearTimeout(pay.timer);
    resetPin();
    $('loginErr').textContent = '';
    show('login');
    if (!silent) toast('Сессия закончилась. Войдите снова');
  }

  /* ====================== вход ====================== */
  const phoneEl = $('phone');
  const dotsEl = $('pinDots');
  const loginBtn = $('loginBtn');
  let pin = '';
  let loginBusy = false;
  let prevDigits = '';

  function phoneDigits(raw) {
    // «+7» из маски или из вставленного номера не считаем цифрами номера
    let d = raw.replace(/\+7/g, '').replace(/\D/g, '');
    if (d.length >= 11 && (d[0] === '7' || d[0] === '8')) d = d.slice(1);
    return d.slice(0, 10);
  }
  function fmtPhone(d) {
    if (!d) return '';
    let s = `+7 (${d.slice(0, 3)}`;
    if (d.length >= 3) s += `) ${d.slice(3, 6)}`;
    if (d.length >= 6) s += `-${d.slice(6, 8)}`;
    if (d.length >= 8) s += `-${d.slice(8, 10)}`;
    return s;
  }
  phoneEl.addEventListener('input', (e) => {
    let d = phoneDigits(phoneEl.value);
    if (e.inputType && e.inputType.startsWith('delete') && d === prevDigits) d = d.slice(0, -1);
    prevDigits = d;
    phoneEl.value = fmtPhone(d);
    try { phoneEl.setSelectionRange(phoneEl.value.length, phoneEl.value.length); } catch { /* ignore */ }
    $('loginErr').textContent = '';
    updateLoginBtn();
  });
  phoneEl.addEventListener('focus', () => { if (!phoneEl.value) { phoneEl.value = '+7 ('; } });
  phoneEl.addEventListener('blur', () => { if (!prevDigits) phoneEl.value = ''; });

  function renderDots() {
    [...dotsEl.children].forEach((d, i) => d.classList.toggle('on', i < pin.length));
  }
  function resetPin() { pin = ''; renderDots(); updateLoginBtn(); }
  function updateLoginBtn() { loginBtn.disabled = loginBusy || !(prevDigits.length === 10 && pin.length === 4); }
  function pushDigit(c) {
    if (loginBusy || pin.length >= 4) return;
    pin += c; renderDots(); updateLoginBtn();
    $('loginErr').textContent = '';
    vibrate(8);
    if (pin.length === 4 && prevDigits.length === 10) setTimeout(() => loginBtn.focus({ preventScroll: true }), 0);
  }
  function popDigit() {
    if (loginBusy) return;
    pin = pin.slice(0, -1); renderDots(); updateLoginBtn();
  }

  (function buildKeypad() {
    const pad = $('keypad');
    const mk = (label, onTap, cls, aria) => h('button', { class: `key ${cls || ''}`, type: 'button', 'aria-label': aria, onclick: onTap }, label);
    for (let i = 1; i <= 9; i++) pad.appendChild(mk(String(i), () => pushDigit(String(i))));
    pad.appendChild(mk('', null, 'void'));
    pad.appendChild(mk('0', () => pushDigit('0')));
    pad.appendChild(mk(icon('back', 26), popDigit, 'ghost', 'Стереть'));
  })();

  document.addEventListener('keydown', (e) => {
    if (current !== 'login' || e.target === phoneEl || e.ctrlKey || e.metaKey) return;
    if (/^\d$/.test(e.key)) pushDigit(e.key);
    else if (e.key === 'Backspace') popDigit();
  });

  function loginFail(msg) {
    $('loginErr').textContent = msg;
    dotsEl.classList.remove('shake');
    void dotsEl.offsetWidth;
    dotsEl.classList.add('shake');
    vibrate([40, 60, 40]);
    setTimeout(() => { dotsEl.classList.remove('shake'); resetPin(); }, 520);
  }

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (loginBtn.disabled || loginBusy) return;
    loginBusy = true;
    loginBtn.disabled = true;
    loginBtn.classList.add('loading');
    loginBtn.replaceChildren(h('span', { class: 'spin' }), h('span', { class: 'btn-label' }, 'Входим…'));
    try {
      const r = await api('POST', '/api/app/login', { phone: `+7${prevDigits}`, pin });
      if (r.status === 200 && r.data.ok) {
        const ok = await loadMe({ first: true });
        if (ok) { resetPin(); route(); }
      } else {
        loginFail(r.data.message || (r.status === 429 ? 'Слишком много попыток. Подождите немного' : 'Неверный телефон или код'));
      }
    } catch {
      $('loginErr').textContent = 'Нет связи с сервером. Проверьте интернет и попробуйте снова';
      toast('Нет связи с сервером');
    } finally {
      loginBusy = false;
      loginBtn.classList.remove('loading');
      loginBtn.replaceChildren('Войти');
      updateLoginBtn();
    }
  });

  /* ====================== главная ====================== */
  let homeKey = '';
  const opsEl = $('ops');

  function greeting() {
    const hr = new Date().getHours();
    return hr < 5 ? 'Доброй ночи' : hr < 12 ? 'Доброе утро' : hr < 18 ? 'Добрый день' : 'Добрый вечер';
  }
  const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || 'клиент';

  function skeletonHome() {
    $('balanceHost').replaceChildren(h('div', { class: 'sk sk-balance' }));
    opsEl.replaceChildren(...[0, 1, 2, 3].map(() =>
      h('div', { class: 'sk-row' }, h('div', { class: 'sk sk-ic' }),
        h('div', { class: 'sk-col' }, h('div', { class: 'sk sk-l', style: 'width:55%' }), h('div', { class: 'sk sk-l', style: 'width:35%' })),
        h('div', { class: 'sk sk-l', style: 'width:64px' }))));
  }

  function balanceCard(c) {
    const debt = c.balance < 0;
    const amt = h('div', { class: 'bal-amount num' });
    setHero(amt, Math.abs(c.balance));
    const chip = (ic, label, on) => h('span', { class: `chip${on ? '' : ' off'}` }, icon(ic, 14, 2.2), label);
    return h('div', { class: `balance${debt ? ' debt' : ''}` },
      h('div', { class: 'bal-label' }, debt ? 'Долг' : 'Баланс', debt && h('span', { class: 'bal-tag' }, 'к погашению')),
      amt,
      h('div', { class: 'bal-foot' },
        h('span', { class: 'bal-phone num' }, c.phone || ''),
        h('div', { class: 'chips' }, chip('qr', 'QR', true), chip('face', 'Лицо', c.hasFace), chip('sign', 'Подпись', c.hasSignature))));
  }

  const TYPE = {
    payment: { label: 'Покупка', ic: 'bag', sign: '−', cls: '' },
    refund: { label: 'Возврат', ic: 'refund', sign: '+', cls: 'pos' },
    topup: { label: 'Пополнение', ic: 'topup', sign: '+', cls: 'pos' },
    withdraw: { label: 'Списание', ic: 'withdraw', sign: '−', cls: 'neg-red' },
  };
  const METHOD = { qr: 'QR-код', face: 'Лицо', signature: 'Подпись' };
  const METHOD_ICON = { qr: 'qr', face: 'face', signature: 'sign' };

  function receipt(op, t) {
    const items = Array.isArray(op.items) ? op.items : [];
    const when = dfFull.format(new Date(op.ts));
    const box = h('div', { class: 'receipt' });
    if (items.length) {
      box.append(
        h('div', { class: 'rc-merchant' }, me.merchant || 'Lumen Bank'),
        h('div', { class: 'rc-meta' }, `${op.receiptNo ? `Чек №${op.receiptNo} · ` : ''}${when}${op.method ? ` · ${METHOD[op.method] || ''}` : ''}`),
        h('ul', { class: 'rc-items' }, items.map((it) =>
          h('li', null, h('span', { class: 'nm' }, it.name, h('div', { class: 'q num' }, `${it.qty} × ${money(it.price)}`)), h('span', { class: 'sm num' }, money(it.sum))))),
        h('div', { class: 'rc-total' }, h('span', null, 'Итого'), h('span', { class: 'num' }, money(Math.abs(op.amount)))));
    } else {
      box.append(h('div', { class: 'rc-merchant' }, t.label), h('div', { class: 'rc-meta' }, when));
    }
    if (op.note) box.append(h('div', { class: 'rc-note' }, op.note));
    if (typeof op.balanceAfter === 'number') box.append(h('div', { class: 'rc-after' }, h('span', null, 'Баланс после'), h('span', { class: 'num' }, money(op.balanceAfter))));
    return box;
  }

  function opRow(op, i) {
    const t = TYPE[op.type] || TYPE.payment;
    const d = new Date(op.ts);
    const title = op.type === 'payment' ? (me.merchant || t.label) : t.label;
    const sub = [dfTime.format(d)];
    if (op.type === 'payment' && op.receiptNo) sub.push(`чек №${op.receiptNo}`);
    if (op.type !== 'payment' && op.note) sub.push(op.note);
    const row = h('div', { class: `op ${op.type}`, style: `animation-delay:${Math.min(i, 8) * 35}ms` });
    const head = h('button', { class: 'op-head', type: 'button', 'aria-expanded': 'false' },
      h('div', { class: 'op-ic' }, icon(t.ic, 22)),
      h('div', { class: 'op-main' },
        h('div', { class: 'op-title' }, title),
        h('div', { class: 'op-sub' }, op.method && h('span', { title: METHOD[op.method] || '', style: 'display:flex' }, icon(METHOD_ICON[op.method] || 'qr', 14, 2.2)), h('span', { class: 'num', style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, sub.join(' · ')))),
      h('div', { class: 'op-right' },
        h('div', { class: `op-amt num ${t.cls}` }, `${t.sign}${money(Math.abs(op.amount))}`),
        h('div', { class: 'op-chev' }, icon('chev', 16))));
    const body = h('div', { class: 'op-body' }, h('div', null, receipt(op, t)));
    head.addEventListener('click', () => {
      const open = row.classList.toggle('open');
      head.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    row.append(head, body);
    return row;
  }

  function renderOps(list) {
    if (!list.length) {
      const ill = document.createElementNS(NS, 'svg');
      ill.setAttribute('viewBox', '0 0 64 64'); ill.setAttribute('width', 64); ill.setAttribute('height', 64);
      for (const [d, f] of [['M14 18a4 4 0 014-4h28a4 4 0 014 4v32l-6-4-6 4-6-4-6 4-6-4-6 4z', '#eef0ff'], ['M22 26h20M22 34h12', 'none']]) {
        const p = document.createElementNS(NS, 'path');
        p.setAttribute('d', d); p.setAttribute('fill', f);
        p.setAttribute('stroke', f === 'none' ? '#7b6bff' : '#c9cffd'); p.setAttribute('stroke-width', '3'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
        ill.appendChild(p);
      }
      opsEl.replaceChildren(h('div', { class: 'empty' }, ill, h('b', null, 'Операций пока нет'), h('span', null, 'Здесь появятся ваши покупки и пополнения')));
      return;
    }
    const sorted = [...list].sort((a, b) => new Date(b.ts) - new Date(a.ts));
    const out = [];
    let last = '';
    sorted.forEach((op, i) => {
      const d = new Date(op.ts);
      const k = dayKey(d);
      if (k !== last) { out.push(h('div', { class: 'day' }, dayLabel(d))); last = k; }
      out.push(opRow(op, i));
    });
    opsEl.replaceChildren(...out);
  }

  function renderHome() {
    const c = me.client;
    $('hello').textContent = firstName(c.name);
    $('hello').previousElementSibling.textContent = greeting();
    $('avatar').textContent = firstName(c.name).charAt(0).toUpperCase();
    $('balanceHost').replaceChildren(balanceCard(c));
    // не перерисовываем список, если ничего не изменилось (сохраняем раскрытые чеки)
    const key = JSON.stringify(me.operations || []);
    if (key !== homeKey) { homeKey = key; renderOps(me.operations || []); }
  }

  /** Загрузка профиля. Возвращает true, если вошли. */
  let meLoading = null;
  async function loadMe({ first = false, silent = false } = {}) {
    if (meLoading) return meLoading;
    meLoading = (async () => {
      try {
        const r = await api('GET', '/api/app/me');
        if (r.status === 401) { if (!first) handleAuth(silent); return false; }
        if (r.status !== 200 || !r.data.client) { if (!silent) toast(r.data.message || 'Не удалось загрузить данные'); return !!me; }
        me = r.data;
        currency = me.currency || '₸';
        renderHome();
        return true;
      } catch {
        if (!silent) netToast();
        return !!me;
      } finally {
        meLoading = null;
      }
    })();
    return meLoading;
  }

  const refreshBtn = $('refreshBtn');
  refreshBtn.addEventListener('click', async () => {
    if (refreshBtn.classList.contains('refreshing')) return;
    refreshBtn.classList.add('refreshing');
    const t0 = Date.now();
    const ok = await loadMe();
    setTimeout(() => refreshBtn.classList.remove('refreshing'), Math.max(0, 600 - (Date.now() - t0)));
    if (ok) vibrate(10);
  });

  /* выход */
  const sheet = $('sheet');
  const openSheet = () => { sheet.classList.add('open'); sheet.setAttribute('aria-hidden', 'false'); setTimeout(() => $('sheetYes').focus({ preventScroll: true }), 50); };
  const closeSheet = () => { sheet.classList.remove('open'); sheet.setAttribute('aria-hidden', 'true'); };
  $('logoutBtn').addEventListener('click', openSheet);
  sheet.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
  $('sheetYes').addEventListener('click', async () => {
    closeSheet();
    try { await api('POST', '/api/app/logout'); } catch { /* всё равно выходим локально */ }
    store.del('lumen_pay'); payToken = null;
    me = null; homeKey = '';
    handleAuth(true);
    phoneEl.value = ''; prevDigits = ''; updateLoginBtn();
    toast('Вы вышли из приложения');
  });

  /* ====================== оплата ====================== */
  const payBody = $('payBody');
  const pay = { token: null, timer: 0, active: false, key: '', data: null, busy: false, gen: 0, finished: false };
  const FINAL = new Set(['paid', 'declined', 'cancelled', 'expired']);

  function setView(node) { payBody.replaceChildren(node); }
  const shell = (content, bar) => h('div', { class: 'view' },
    h('div', { class: 'view-scroll' }, content),
    bar && h('div', { class: 'view-bar' }, bar));

  function payLoading() {
    setView(shell([
      h('div', { class: 'sk', style: 'height:46px;width:60%;margin:8px 0 18px' }),
      h('div', { class: 'sk', style: 'height:60px;width:70%;margin:0 auto 18px;border-radius:16px' }),
      h('div', { class: 'sk', style: 'height:150px;border-radius:20px' }),
      h('div', { class: 'sk', style: 'height:64px;border-radius:18px;margin-top:12px' }),
    ]));
  }

  const merchantHead = (d, sub) => h('div', { class: 'merchant' },
    h('div', { class: 'm-ic' }, icon('store', 24)),
    h('div', null, h('div', { class: 'm-name' }, d.merchant || 'Lumen Bank'), h('div', { class: 'm-sub' }, sub)));

  function ticket(d) {
    const items = Array.isArray(d.items) ? d.items : [];
    return h('div', { class: 'ticket' },
      h('h4', null, 'Ваш чек'),
      h('ul', { class: 't-items' }, items.map((it) =>
        h('li', null, h('span', { class: 't-nm' }, it.name, h('span', { class: 't-q num' }, `${it.qty} × ${money(it.price, d.currency)}`)), h('span', { class: 't-sum num' }, money(it.sum, d.currency))))),
      h('div', { class: 't-total' }, h('span', null, 'Итого'), h('span', { class: 'num' }, money(d.amount, d.currency))));
  }

  function viewWaiting(d) {
    const cur = d.currency || currency;
    const due = h('div', { class: 'due-amount num' });
    setHero(due, d.amount, cur);
    const enough = !!d.enough;
    const canDebt = !enough && !!d.debtOk;
    const blocked = !enough && !d.debtOk;
    const content = [
      merchantHead(d, 'Чек к оплате'),
      h('div', { class: 'due' }, h('div', { class: 'due-label' }, 'К оплате'), due),
      ticket(d),
      h('div', { class: 'bal-row' },
        h('div', { class: 'l' }, h('i', null, icon('wallet', 18)), 'Ваш баланс'),
        h('div', { class: `v num${d.balance < 0 ? ' neg' : ''}` }, money(d.balance, cur))),
      canDebt && h('div', { class: 'notice warn', role: 'status' }, icon('alert', 22),
        h('div', null, `Не хватает ${money(d.shortfall, cur)}. Кассир подтвердит оплату в долг`)),
      blocked && h('div', { class: 'notice bad', role: 'alert' }, icon('alert', 22),
        h('div', null, h('b', null, 'Недостаточно средств'), `Не хватает ${money(d.shortfall, cur)}. Пополните баланс на кассе`)),
    ];
    const label = canDebt ? 'Оплатить в долг' : `Оплатить ${money(d.amount, cur)}`;
    const btn = h('button', { class: `btn ${canDebt ? 'warn' : 'primary'} lg block`, type: 'button', disabled: blocked, id: 'confirmBtn' },
      h('span', { class: 'btn-label' }, label));
    btn.addEventListener('click', () => confirmPay(btn, label));
    setView(shell(content, btn));
  }

  const centerView = (orb, title, text, extra, bar) => shell(
    h('div', { class: 'center-view' }, orb, h('h2', null, title), text && h('p', null, text), extra),
    bar);

  function amountLine(d) {
    const a = h('div', { class: 'amt num' }, money(d.amount, d.currency));
    return [a, h('div', { class: 'mer' }, d.merchant || '')];
  }

  function viewProcessing(d) {
    setView(centerView(
      h('div', { class: 'orb spinner' }, h('i', { class: 'ring' }), h('div', { class: 'core' }, icon('lock', 28))),
      'Проверяем оплату…', 'Это займёт пару секунд. Не закрывайте страницу', amountLine(d)));
  }
  function viewPendingDebt(d) {
    setView(centerView(
      h('div', { class: 'orb pulse' }, h('i', { class: 'ring' }), h('i', { class: 'ring r2' }), h('div', { class: 'core' }, icon('clock', 36))),
      'Ждём подтверждения кассира…', 'Кассир подтвердит оплату в долг. Оставайтесь на этой странице', amountLine(d)));
  }
  function closeBtn(label = 'Закрыть', cls = 'soft') {
    return h('button', { class: `btn ${cls} lg block`, type: 'button', onclick: closePay }, label);
  }
  function viewBusy(d) {
    setView(centerView(
      h('div', { class: 'orb info' }, h('div', { class: 'core' }, icon('alert', 44))),
      'Платёж уже обрабатывается', d.message || 'Этот платёж сейчас оплачивает другой клиент или способ', null, closeBtn()));
  }
  function viewFail(d, cancelled) {
    setView(centerView(
      h('div', { class: `orb ${cancelled ? 'gray' : 'fail'}` }, h('div', { class: 'core' }, icon(cancelled ? 'hand' : 'x', 46, 2.6))),
      d.title || (cancelled ? 'Операция отменена' : 'Оплата отклонена'), d.message && d.message !== d.title ? d.message : '',
      d.amount ? amountLine(d) : null, closeBtn()));
  }
  function viewExpired(d) {
    setView(centerView(
      h('div', { class: 'orb gray' }, h('div', { class: 'core' }, icon('clock', 46))),
      'Платёж устарел', 'Попросите кассира выставить заново', d && d.message ? h('div', { class: 'mini' }, d.message) : null, closeBtn()));
  }

  function countUp(el, to, cur) {
    if (reduceMotion() || to <= 0) { setHero(el, to, cur); return; }
    const t0 = performance.now();
    const dur = 1100;
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      setHero(el, Math.round(to * e), cur);
      if (p < 1) requestAnimationFrame(tick);
    };
    setHero(el, 0, cur);
    setTimeout(() => requestAnimationFrame(tick), 450);
  }
  function viewPaid(d) {
    const cur = d.currency || currency;
    const amt = h('div', { class: 'due-amount num', style: 'font-size:40px' });
    countUp(amt, d.amount, cur);
    const rows = [
      d.merchant && h('div', null, h('span', null, 'Получатель'), h('b', null, d.merchant)),
      d.receiptNo != null && h('div', null, h('span', null, 'Чек'), h('b', { class: 'num' }, `№${d.receiptNo}`)),
      typeof d.balanceAfter === 'number' && h('div', null, h('span', null, d.balanceAfter < 0 ? 'Долг' : 'Остаток'), h('b', { class: `num${d.balanceAfter < 0 ? ' neg' : ''}` }, money(Math.abs(d.balanceAfter), cur))),
    ];
    const orb = h('div', { class: 'orb success' },
      h('i', { class: 'ring' }), h('i', { class: 'ring r2' }), h('i', { class: 'ring r3' }),
      h('div', { class: 'core' }, checkIcon(60)));
    setView(shell(
      h('div', { class: 'center-view' }, orb,
        h('div', { class: 'success-text', style: 'display:flex;flex-direction:column;align-items:center;gap:6px;width:100%' },
          h('h2', null, d.title || 'Оплата прошла'),
          amt,
          d.message ? h('p', null, d.message) : h('p', null, 'Спасибо за покупку!'),
          h('div', { class: 'paid-card' }, rows))),
      h('button', { class: 'btn ok lg block', type: 'button', onclick: closePay }, 'Готово')));
  }

  function applyPay(d) {
    pay.data = d;
    const s = d.status;
    const key = s === 'waiting'
      ? JSON.stringify([s, d.amount, d.balance, d.enough, d.debtOk, d.shortfall, d.items])
      : JSON.stringify([s, d.message, d.amount]);
    if (key === pay.key) return;
    pay.key = key;
    if (s === 'waiting') viewWaiting(d);
    else if (s === 'processing') viewProcessing(d);
    else if (s === 'pending_debt') viewPendingDebt(d);
    else if (s === 'busy') viewBusy(d);
    else if (s === 'paid') { viewPaid(d); vibrate([30, 50, 70]); }
    else if (s === 'declined') { viewFail(d, false); vibrate([60, 40, 60]); }
    else if (s === 'cancelled') viewFail(d, true);
    else viewExpired(d);
    if (FINAL.has(s)) finishPay();
    if (d.balance != null && me && s !== 'paid') { /* баланс обновится при возврате на главную */ }
  }

  function finishPay() {
    pay.finished = true;
    pay.active = false;
    clearTimeout(pay.timer);
    store.del('lumen_pay');
    payToken = null;
  }

  function schedulePoll() {
    clearTimeout(pay.timer);
    if (!pay.active || document.hidden) return;
    pay.timer = setTimeout(pollOnce, 1200);
  }

  async function pollOnce() {
    if (!pay.active || !pay.token) return;
    const gen = pay.gen;
    clearTimeout(pay.timer);
    let r;
    try {
      r = await api('GET', `/api/app/pay/${encodeURIComponent(pay.token)}`);
    } catch {
      if (gen === pay.gen) { netToast(); schedulePoll(); }
      return;
    }
    if (gen !== pay.gen || !pay.active) return;
    if (r.status === 401) { handleAuth(false); return; }
    if (r.status === 404) { pay.key = 'expired'; applyPay({ status: 'expired', message: r.data.message }); return; }
    if (r.status === 200 && r.data.status) applyPay(r.data);
    else if (r.status >= 500) netToast();
    if (pay.active) schedulePoll();
  }

  function openPay(token) {
    pay.gen++;
    Object.assign(pay, { token, active: true, key: '', data: null, busy: false, finished: false });
    payLoading();
    show('pay');
    pollOnce();
  }

  function closePay() {
    pay.gen++;
    pay.active = false;
    clearTimeout(pay.timer);
    store.del('lumen_pay');
    payToken = null;
    if (me) { show('home'); loadMe({ silent: true }); } else { show('login'); }
  }
  $('payClose').addEventListener('click', closePay);

  async function confirmPay(btn, label) {
    if (pay.busy || !pay.active) return;
    pay.busy = true;
    btn.disabled = true;
    btn.classList.add('loading');
    btn.replaceChildren(h('span', { class: 'spin' }), h('span', { class: 'btn-label' }, 'Отправляем…'));
    const restore = () => {
      pay.busy = false;
      if (btn.isConnected) { btn.disabled = false; btn.classList.remove('loading'); btn.replaceChildren(h('span', { class: 'btn-label' }, label)); }
    };
    let r;
    try {
      r = await api('POST', `/api/app/pay/${encodeURIComponent(pay.token)}/confirm`, {});
    } catch {
      toast('Нет связи. Платёж не отправлен, попробуйте ещё раз');
      restore();
      return;
    }
    if (r.status === 401) { pay.busy = false; handleAuth(false); return; }
    if (r.status === 404) { pay.busy = false; pay.key = 'expired'; applyPay({ status: 'expired', message: r.data.message }); return; }
    if (r.status === 409) {
      toast(r.data.message || 'Платёж сейчас недоступен');
      vibrate([40, 60, 40]);
      restore();
      pollOnce();
      return;
    }
    if (r.status === 200) {
      vibrate(25);
      const st = r.data.status;
      if (st === 'processing' || st === 'pending_debt') applyPay({ ...(pay.data || {}), status: st });
      pay.busy = false;
      pollOnce();
      return;
    }
    toast(r.data.message || 'Не удалось отправить оплату');
    restore();
  }

  /* ====================== маршрутизация и события ====================== */
  function route() {
    const tok = payToken || store.get('lumen_pay');
    if (tok && me) { payToken = tok; openPay(tok); }
    else if (me) { show('home'); }
    else show('login');
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clearTimeout(pay.timer); return; }
    if (current === 'pay' && pay.active) pollOnce();
    else if (current === 'home' && me) loadMe({ silent: true });
  });
  window.addEventListener('online', () => { if (current === 'pay' && pay.active) pollOnce(); else if (current === 'home') loadMe({ silent: true }); });
  window.addEventListener('hashchange', () => {
    if (captureToken() && me) route();
    else if (payToken && !me) show('login');
  });

  async function boot() {
    captureToken();
    payToken = payToken || store.get('lumen_pay');
    skeletonHome();
    const ok = await loadMe({ first: true });
    if (ok) route();
    else {
      show('login');
      if (payToken) $('loginErr').textContent = '';
    }
  }
  boot();
})();
