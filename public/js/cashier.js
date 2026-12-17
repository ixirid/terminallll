(() => {
  'use strict';

  /* ====================== утилиты ====================== */

  const $ = (sel, root = document) => root.querySelector(sel);
  const NBSP = ' ';

  const ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    face: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M9 10v1.2M15 10v1.2M9.6 15c.7.7 1.5 1 2.4 1s1.7-.3 2.4-1"/>',
    sign: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M10 11v6M14 11v6"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3M21 14v.01M14 21h3M21 17v4"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16Z"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    down: '<path d="M12 5v14M5 12l7 7 7-7"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18h2"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c1.9.7 3.1 2.5 3.5 5.2"/>',
    lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    alert: '<path d="M12 8v5M12 16.5v.01"/><path d="M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.01"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7Z"/>',
    scan: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10"/>',
    bag: '<path d="M6 7h12l1 13H5Z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    back: '<path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1Z"/><path d="m13 10 4 4M17 10l-4 4"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  };

  function icon(name, size = 20) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('width', size);
    s.setAttribute('height', size);
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.9');
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[name] || '';
    return s;
  }

  /** Создание DOM без innerHTML: текст всегда экранируется. */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'value') el.value = v;
      else if (k === 'html') el.innerHTML = OK_SVG;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }

  const OK_SVG = '<svg viewBox="0 0 52 52" width="52" height="52" aria-hidden="true"><circle class="okc" cx="26" cy="26" r="24" fill="#12b76a"/><path class="okt" d="M15 27l8 8 14-16" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const LOGO = () => {
    const wrap = document.createElement('div');
    wrap.innerHTML =
      '<svg class="logo" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a5cff"/><stop offset="1" stop-color="#7b6bff"/></linearGradient></defs><rect width="40" height="40" rx="12" fill="url(#lg)"/><circle cx="20" cy="20" r="8" fill="none" stroke="#fff" stroke-width="3.4"/><circle cx="20" cy="20" r="2.6" fill="#fff"/></svg>';
    return wrap.firstChild;
  };


  /* ====================== состояние ====================== */

  const state = {
    currency: '₸',
    tab: 'pos',
    clients: [],
    selectedId: null,
    search: '',
    kioskOnline: false,
    session: null,
    progress: '',
    tx: [],
    authed: false,
    settings: { currency: '₸', debtLimit: 0, strictness: 'normal', merchant: 'Lumen Café', sound: true, pinFromEnv: false },
    debtInfo: null,
    debtModal: null,
    flashId: null,
    // касса
    products: [],
    cart: [], // [{ productId, qty }]
    manualText: '',
    payClient: null, // клиент, выбранный кассиром для оплаты заказа
    cat: 'Все',
    pq: '',
    // журнал
    period: 'today',
    jType: '',
    jQ: '',
    journal: { transactions: [], total: 0 },
    stats: null,
  };

  const nf = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const money = (minor) => `${nf.format(minor / 100)}${NBSP}${state.currency}`;
  const signed = (minor) => (minor < 0 ? `−${money(-minor)}` : money(minor));

  function parseMoney(str) {
    const s = String(str || '').replace(/[\s ]/g, '').replace(',', '.');
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
    const v = Math.round(parseFloat(s) * 100);
    return v > 0 && Number.isSafeInteger(v) ? v : null;
  }

  const selected = () => state.clients.find((c) => c.id === state.selectedId) || null;

  async function api(method, url, body) {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
    let data = null;
    try { data = await res.json(); } catch { /* пустой ответ */ }
    if (res.status === 401 && url !== '/api/login') {
      showLogin();
      throw Object.assign(new Error('Нужно войти'), { status: 401 });
    }
    if (!res.ok) throw Object.assign(new Error((data && data.message) || 'Ошибка запроса'), { status: res.status, data });
    return data;
  }

  /* ====================== уведомления и окна ====================== */

  function toast(text, kind = 'info', ms = 4200) {
    const ic = kind === 'ok' ? 'check' : kind === 'bad' ? 'x' : kind === 'warn' ? 'alert' : 'info';
    const el = h('div', { class: `toast ${kind}`, role: 'status' }, h('span', { class: 't-ic' }, icon(ic, 16)), h('span', null, text));
    $('#toasts').append(el);
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 320);
    }, ms);
  }

  function openModal({ title, lead, content, actions = [], wide = false }) {
    const prevFocus = document.activeElement;
    const close = () => {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      if (prevFocus && prevFocus.focus) prevFocus.focus();
    };
    const onKey = (e) => e.key === 'Escape' && close();
    const modal = h(
      'div',
      { class: `modal${wide ? ' wide' : ''}`, role: 'dialog', 'aria-modal': 'true' },
      h('h2', null, title),
      lead ? h('p', { class: 'lead' }, lead) : null,
      content,
      actions.length
        ? h('div', { class: 'actions' }, actions.map((a) => h('button', { class: `btn ${a.kind || ''}`, type: 'button', onclick: () => a.onClick({ close }) }, a.label)))
        : null,
    );
    const overlay = h('div', { class: 'overlay', onmousedown: (e) => e.target === overlay && close() }, modal);
    document.body.append(overlay);
    document.addEventListener('keydown', onKey);
    const first = modal.querySelector('input');
    if (first) setTimeout(() => first.focus(), 30);
    return { close, modal };
  }

  /* ====================== аватар ====================== */

  const PALETTE = [
    ['#eef0ff', '#4a5cff'], ['#e6f8ee', '#0a8a4e'], ['#fff3dd', '#a96100'],
    ['#fdeceb', '#c62828'], ['#e6f3fd', '#0b6fb3'], ['#f4ebff', '#7b36c4'],
  ];
  function avatar(name, size = 44) {
    let n = 0;
    for (const ch of name) n = (n * 31 + ch.codePointAt(0)) >>> 0;
    const [bg, fg] = PALETTE[n % PALETTE.length];
    const ini = name.split(' ').filter(Boolean).slice(0, 2).map((w) => [...w][0].toUpperCase()).join('');
    return h('div', { class: 'avatar', style: { width: `${size}px`, height: `${size}px`, background: bg, color: fg, fontSize: `${Math.round(size * 0.38)}px` } }, ini);
  }

  /* ====================== вход ====================== */

  function showLogin() {
    state.authed = false;
    const root = $('#root');
    const err = h('div', { class: 'err', role: 'alert' });
    const input = h('input', { class: 'input', type: 'password', inputmode: 'numeric', autocomplete: 'current-password', placeholder: '••••••', maxlength: '64', 'aria-label': 'PIN кассира' });
    const card = h(
      'div', { class: 'card login-card' },
      LOGO(),
      h('h1', null, 'Lumen Bank'),
      h('p', null, 'Введите PIN кассира'),
      input, err,
      h('button', { class: 'btn primary lg block', type: 'submit' }, 'Войти'),
    );
    const form = h('form', { class: 'login' }, card);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.textContent = '';
      try {
        const r = await api('POST', '/api/login', { pin: input.value });
        state.currency = r.currency || state.currency;
        await boot();
      } catch (ex) {
        err.textContent = ex.message;
        card.classList.remove('shake');
        void card.offsetWidth;
        card.classList.add('shake');
        input.select();
      }
    });
    root.replaceChildren(form);
    setTimeout(() => input.focus(), 30);
  }

  /* ====================== каркас и вкладки ====================== */

  const TABS = [
    ['pos', 'Касса', 'card'],
    ['products', 'Товары', 'bag'],
    ['clients', 'Клиенты', 'users'],
    ['journal', 'Журнал', 'chart'],
  ];

  function mountShell() {
    const root = $('#root');
    root.replaceChildren(
      h(
        'header', { class: 'topbar' },
        h('div', { class: 'brand' }, LOGO(), h('div', null, 'Lumen Bank', h('small', { id: 'merchantLbl' }, state.settings.merchant))),
        h('nav', { class: 'tabs', id: 'tabs', role: 'tablist' }),
        h(
          'div', { class: 'top-actions' },
          h('button', { class: 'pill', id: 'kioskPill', type: 'button', onclick: openKioskModal }),
          h('button', { class: 'icon-btn', type: 'button', title: 'Настройки', 'aria-label': 'Настройки', onclick: openSettings }, icon('gear')),
          h('button', { class: 'icon-btn', type: 'button', title: 'Выйти', 'aria-label': 'Выйти', onclick: logout }, icon('logout')),
        ),
      ),
      h('main', { class: 'view', id: 'view' }),
      h('div', { id: 'dockHost' }),
    );
    renderPill();
    renderTabs();
  }

  function renderTabs() {
    const box = $('#tabs');
    if (!box) return;
    box.replaceChildren(...TABS.map(([id, label, ic]) =>
      h('button', { class: `tab${state.tab === id ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': state.tab === id ? 'true' : 'false', onclick: () => setTab(id) }, icon(ic, 18), h('span', null, label))));
  }

  function setTab(t) {
    if (!TABS.some(([id]) => id === t)) t = 'pos';
    const changed = state.tab !== t;
    state.tab = t;
    if (location.hash.slice(1) !== t) history.replaceState(null, '', `#${t}`);
    renderTabs();
    renderView(changed);
    renderDock();
  }

  function renderView(fresh = true) {
    const v = $('#view');
    if (!v) return;
    if (state.tab === 'pos') viewPos(fresh);
    else if (state.tab === 'products') viewProducts(fresh);
    else if (state.tab === 'clients') viewClients(fresh);
    else viewJournal(fresh);
  }

  function startView(cls, fresh) {
    const v = $('#view');
    v.className = `view ${cls}${fresh ? ' fresh' : ''}`;
    v.replaceChildren();
    return v;
  }

  const busy = () => !!state.session;
  const enrolledCount = (m) => state.clients.filter((c) => (m === 'face' ? c.hasFace : c.hasSignature)).length;
  const METHOD = { face: 'лицо', signature: 'подпись', qr: 'QR-код' };
  const METHOD_ICON = { face: 'face', signature: 'sign', qr: 'qr' };
  const padNo = (n) => String(n || 0).padStart(6, '0');
  const fmtDate = (iso) => new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const fmtFull = (iso) => new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const fmtInput = (minor) => String(minor / 100).replace('.', ',');

  /* ====================== КАССА: заказ ====================== */

  const productById = (id) => state.products.find((p) => p.id === id);

  function parseManual(str) {
    const s = String(str || '').replace(',', '.');
    if (!s || s === '.') return 0;
    const v = Math.round(parseFloat(s) * 100);
    return Number.isSafeInteger(v) && v > 0 ? v : 0;
  }

  function orderLines() {
    const lines = [];
    for (const it of state.cart) {
      const p = productById(it.productId);
      if (p) lines.push({ productId: p.id, name: p.name, icon: p.icon, price: p.price, qty: it.qty, sum: p.price * it.qty });
    }
    const m = parseManual(state.manualText);
    if (m > 0) lines.push({ productId: null, name: 'Сумма вручную', icon: '', price: m, qty: 1, sum: m });
    return lines;
  }
  const orderTotal = () => orderLines().reduce((a, l) => a + l.sum, 0);

  let sendTimer = null;
  let dirty = false;

  function queueOrder() {
    dirty = true;
    clearTimeout(sendTimer);
    sendTimer = setTimeout(flushOrder, 160);
  }

  async function flushOrder() {
    clearTimeout(sendTimer);
    sendTimer = null;
    if (!dirty) return;
    dirty = false;
    try {
      await api('PUT', '/api/order', { items: state.cart, manual: parseManual(state.manualText) });
    } catch (e) {
      if (e.status !== 401) toast(e.message, e.status === 409 ? 'warn' : 'bad');
    }
  }

  function syncOrderFromServer(o) {
    if (dirty || sendTimer) return;
    state.cart = (o.items || []).filter((i) => i.productId).map((i) => ({ productId: i.productId, qty: i.qty }));
    if (parseManual(state.manualText) !== (o.manual || 0)) state.manualText = o.manual ? fmtInput(o.manual) : '';
    if (state.tab === 'pos') { renderGrid(); renderPanel(); }
  }

  function addItem(id, d = 1) {
    if (busy()) return toast('Идёт оплата — завершите или отмените её', 'warn');
    const it = state.cart.find((x) => x.productId === id);
    if (it) {
      it.qty += d;
      if (it.qty > 999) it.qty = 999;
      if (it.qty <= 0) state.cart = state.cart.filter((x) => x !== it);
    } else if (d > 0) state.cart.push({ productId: id, qty: d });
    renderGrid();
    renderPanel();
    queueOrder();
  }

  function clearOrder() {
    if (busy()) return;
    state.cart = [];
    state.manualText = '';
    renderGrid();
    renderPanel();
    queueOrder();
  }

  function keyPress(k) {
    if (busy()) return;
    let t = state.manualText;
    if (k === 'back') t = t.slice(0, -1);
    else if (k === ',') { if (!t.includes(',')) t = `${t || '0'},`; }
    else if (t === '0') t = k;
    else {
      const [i, f] = t.split(',');
      if (f !== undefined ? f.length >= 2 : i.length >= 9) return;
      t += k;
    }
    state.manualText = t;
    renderPanel();
    queueOrder();
  }

  async function checkout() {
    if (orderTotal() <= 0) return toast('Добавьте товары или введите сумму', 'warn');
    if (!state.kioskOnline) return toast('Киоск не подключён — нажмите «Подключить киоск» сверху', 'warn');
    try {
      dirty = true;
      await flushOrder();
      const { session } = await api('POST', '/api/checkout');
      state.session = session;
      state.progress = '';
      renderPanel();
      renderDock();
    } catch (e) { toast(e.message, e.status === 409 || e.status === 423 ? 'warn' : 'bad'); }
  }

  /* ====================== КАССА: экран ====================== */

  function viewPos(fresh) {
    const v = startView('pos', fresh);
    const search = h('input', { class: 'input', id: 'pq', placeholder: 'Поиск товара', 'aria-label': 'Поиск товара', value: state.pq, oninput: (e) => { state.pq = e.target.value; renderGrid(); } });
    v.append(
      h(
        'section', { class: 'pos-left' },
        h('div', { class: 'pos-tools' }, h('div', { class: 'search' }, icon('search', 18), search), h('div', { class: 'cats', id: 'cats' })),
        h('div', { class: 'prod-grid', id: 'prodGrid' }),
      ),
      h('aside', { class: 'pos-right', id: 'posPanel' }),
    );
    renderGrid();
    renderPanel();
  }

  function renderGrid() {
    const grid = $('#prodGrid');
    if (!grid) return;
    const active = state.products.filter((p) => p.active);
    const cats = ['Все', ...new Set(active.map((p) => p.category))];
    if (!cats.includes(state.cat)) state.cat = 'Все';
    $('#cats').replaceChildren(...cats.map((c) => h('button', { class: `chip${state.cat === c ? ' on' : ''}`, type: 'button', onclick: () => { state.cat = c; renderGrid(); } }, c)));
    const q = state.pq.trim().toLowerCase();
    const list = active.filter((p) => (state.cat === 'Все' || p.category === state.cat) && (!q || p.name.toLowerCase().includes(q)));
    if (!list.length) {
      grid.replaceChildren(h(
        'div', { class: 'empty grid-empty' },
        h('div', { class: 'big' }, icon('bag', 28)),
        h('b', null, active.length ? 'Ничего не найдено' : 'Товаров пока нет'),
        active.length ? 'Попробуйте другой запрос' : 'Добавьте их на вкладке «Товары» — или вводите сумму цифрами справа',
        active.length ? null : h('div', { style: { marginTop: '14px' } }, h('button', { class: 'btn primary', type: 'button', onclick: () => setTab('products') }, icon('plus', 18), 'Добавить товары')),
      ));
      return;
    }
    grid.replaceChildren(...list.map((p) => {
      const inCart = state.cart.find((x) => x.productId === p.id);
      return h(
        'button', { class: `prod${inCart ? ' in' : ''}`, type: 'button', onclick: () => addItem(p.id, 1), title: p.name },
        inCart ? h('span', { class: 'qty-badge num' }, inCart.qty) : null,
        h('span', { class: 'prod-ic' }, p.icon || '🛍️'),
        h('span', { class: 'prod-nm' }, p.name),
        h('span', { class: 'prod-pr num' }, money(p.price)),
      );
    }));
  }

  const KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', ',', '0', 'back'];

  function renderPanel() {
    const box = $('#posPanel');
    if (!box) return;
    const lines = orderLines();
    const total = lines.reduce((a, l) => a + l.sum, 0);
    const count = lines.reduce((a, l) => a + l.qty, 0);
    const s = state.session && state.session.kind === 'pay' ? state.session : null;
    const typing = !!state.manualText;

    const display = h(
      'div', { class: 'display' },
      h('div', { class: 'disp-row' }, h('span', null, 'К оплате'), h('span', { class: `kiosk-chip${state.kioskOnline ? ' on' : ''}` }, h('i'), state.kioskOnline ? 'Киоск на связи' : 'Киоск не подключён')),
      h('div', { class: `disp-amount num${total ? '' : ' zero'}` }, nf.format(total / 100), h('span', { class: 'cur' }, state.currency)),
      h('div', { class: 'disp-sub num' }, typing ? [icon('edit', 14), `Ввод: ${state.manualText} ${state.currency}`] : count ? `${count} шт. · ${lines.filter((l) => l.productId).length} поз.` : 'Выберите товары или наберите сумму'),
    );

    const cart = h('div', { class: 'cart' }, lines.length ? lines.map((l) => {
      if (!l.productId) {
        return h('div', { class: 'cl manual' }, h('span', { class: 'cl-ic' }, icon('edit', 16)), h('div', { class: 'cl-nm' }, 'Сумма вручную'), h('div', { class: 'cl-sum num' }, money(l.sum)), h('button', { class: 'icon-btn sm', type: 'button', title: 'Убрать', 'aria-label': 'Убрать сумму', disabled: !!s, onclick: () => { state.manualText = ''; renderPanel(); queueOrder(); } }, icon('x', 16)));
      }
      return h(
        'div', { class: 'cl' },
        h('span', { class: 'cl-ic' }, l.icon || '🛍️'),
        h('div', { class: 'cl-nm' }, l.name, h('small', { class: 'num' }, money(l.price))),
        h('div', { class: 'stepper' }, h('button', { type: 'button', disabled: !!s, 'aria-label': 'Меньше', onclick: () => addItem(l.productId, -1) }, icon('minus', 14)), h('b', { class: 'num' }, l.qty), h('button', { type: 'button', disabled: !!s, 'aria-label': 'Больше', onclick: () => addItem(l.productId, 1) }, icon('plus', 14))),
        h('div', { class: 'cl-sum num' }, money(l.sum)),
      );
    }) : [h('div', { class: 'cart-empty' }, icon('card', 22), 'Чек пуст')]);

    const keypad = h('div', { class: 'keypad' }, KEYS.map((k) => h('button', { class: `key${k === 'back' ? ' fn' : ''}`, type: 'button', disabled: !!s, 'aria-label': k === 'back' ? 'Стереть' : k, onclick: () => keyPress(k) }, k === 'back' ? icon('back', 24) : k)));

    let bottom;
    if (s) {
      let title = 'Ждём клиента';
      let sub = 'Клиент выбирает способ оплаты на киоске';
      if (s.pendingDebt) { title = 'Не хватает средств'; sub = 'Клиент ждёт вашего решения'; }
      else if (s.stage === 'choose') { title = 'Клиент выбирает способ'; sub = 'На киоске: QR-код, лицо или подпись'; }
      else if (s.method === 'qr') { title = 'Оплата по QR-коду'; sub = s.clientName ? `${s.clientName} подтверждает в приложении` : 'Клиент подтверждает в приложении'; }
      else if (s.method) { title = `Подтверждение: ${METHOD[s.method]}`; sub = `${s.clientName ? `${s.clientName} · ` : ''}клиент подтверждает на киоске${s.attempt > 1 ? ` · попытка ${s.attempt} из ${s.maxAttempts}` : ''}`; }
      bottom = h(
        'div', { class: 'pay-wait', role: 'status' },
        h('div', { class: 'spinner' }, h('div', { class: 'core' }, icon(s.pendingDebt ? 'alert' : s.method ? METHOD_ICON[s.method] : 'scan', 20))),
        h('div', { class: 'pw-txt' }, h('b', null, title), h('small', null, state.progress || sub)),
        h('div', { class: 'pw-btns' },
          s.pendingDebt && state.debtInfo ? h('button', { class: 'btn primary', type: 'button', onclick: () => askDebtFound(state.debtInfo) }, 'Решить') : null,
          h('button', { class: 'btn', type: 'button', onclick: cancelSession }, 'Отменить')),
      );
    } else {
      bottom = h(
        'div', { class: 'pos-bottom' },
        payClientBlock(total),
        h('div', { class: 'pos-actions' },
        h('button', { class: 'btn ghost clear', type: 'button', disabled: !lines.length, onclick: clearOrder }, icon('trash', 18), 'Очистить'),
        h('button', { class: 'btn primary pay-go', type: 'button', disabled: total <= 0, onclick: checkout }, icon('check', 22), 'Оплатить')),
      );
    }

    box.replaceChildren(...[
      display,
      cart,
      s ? null : keypad,
      bottom,
      !s && !state.kioskOnline ? h('div', { class: 'hint warn' }, icon('info', 16), 'Киоск не подключён. ', h('button', { class: 'link', type: 'button', onclick: openKioskModal }, 'Подключить')) : null,
    ].filter(Boolean));
    box.classList.toggle('waiting', !!s);
  }

  document.addEventListener('keydown', (e) => {
    if (!state.authed || state.tab !== 'pos' || document.querySelector('.overlay')) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^\d$/.test(e.key)) { e.preventDefault(); keyPress(e.key); }
    else if (e.key === ',' || e.key === '.') { e.preventDefault(); keyPress(','); }
    else if (e.key === 'Backspace') { e.preventDefault(); keyPress('back'); }
    else if (e.key === 'Enter' && !busy()) { e.preventDefault(); checkout(); }
    else if (e.key === 'Escape' && !busy()) clearOrder();
  });

  async function logout() {
    try { await api('POST', '/api/logout'); } catch { /* уже вышли */ }
    if (ws) { ws.onclose = null; ws.close(); }
    showLogin();
  }

  /* ====================== индикатор киоска + QR ====================== */

  function renderPill() {
    const pill = $('#kioskPill');
    if (!pill) return;
    pill.replaceChildren(h('span', { class: `dot${state.kioskOnline ? ' on' : ''}` }), state.kioskOnline ? 'Киоск подключён' : 'Подключить киоск', icon('phone', 16));
  }

  async function openKioskModal() {
    const body = h('div', null, h('p', { class: 'lead' }, 'Загрузка…'));
    const { modal } = openModal({ title: 'Киоск на телефоне', content: body, wide: true, actions: [{ label: 'Готово', kind: 'primary', onClick: ({ close }) => close() }] });
    try {
      const { links } = await api('GET', '/api/kiosk-link');
      const draw = (link) => {
        const copy = h('button', { class: 'icon-btn', type: 'button', title: 'Скопировать', onclick: async () => { try { await navigator.clipboard.writeText(link.url); toast('Ссылка скопирована', 'ok', 1800); } catch { toast('Не удалось скопировать', 'warn', 2000); } } }, icon('copy', 18));
        const sel = links.length > 1
          ? h('select', { class: 'input', style: { marginBottom: '12px' }, onchange: (e) => draw(links[+e.target.value]) }, links.map((l, i) => h('option', { value: String(i), selected: l === link }, l.host)))
          : null;
        body.replaceChildren(
          h(
            'div', { class: 'qr-box' },
            h('img', { src: link.qr, alt: 'QR-код для киоска', width: '200', height: '200' }),
            h(
              'div', null,
              sel,
              h(
                'ol', { class: 'steps-list' },
                h('li', null, 'Телефон и этот компьютер должны быть в одной Wi-Fi сети.'),
                h('li', null, 'Отсканируйте QR камерой телефона.'),
                h('li', null, 'Браузер предупредит о сертификате — нажмите «Дополнительно → Перейти». Это нужно для доступа к камере.'),
                h('li', null, 'Разрешите доступ к камере. Готово!'),
              ),
              state.kioskOnline ? h('span', { class: 'tag ok' }, icon('check', 14), 'Киоск уже подключён') : null,
            ),
          ),
          h('div', { class: 'url' }, h('span', { style: { flex: 1 } }, link.url), copy),
        );
      };
      draw(links[0]);
    } catch (e) {
      body.replaceChildren(h('p', { class: 'lead' }, e.message));
    }
    return modal;
  }

  /* ====================== список клиентов ====================== */

  /* ====================== список клиентов ====================== */

  function renderList() {
    const box = $('#clientList');
    if (!box) return;
    const q = state.search.trim().toLowerCase();
    const items = state.clients.filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q));
    const rows = items.length
      ? items.map((c) =>
        h(
          'button', { class: `client${c.id === state.selectedId ? ' active' : ''}${c.id === state.flashId ? ' found' : ''}`, type: 'button', onclick: () => selectClient(c.id) },
          avatar(c.name),
          h('div', { style: { minWidth: 0 } }, h('div', { class: 'nm' }, c.name), h('div', { class: `bal num${c.balance < 0 ? ' neg' : ''}` }, c.balance < 0 ? `Долг ${money(-c.balance)}` : money(c.balance))),
          h('div', { class: 'badges' }, h('span', { class: c.hasFace ? 'on' : '', title: c.hasFace ? 'Лицо добавлено' : 'Лицо не добавлено' }, icon('face', 18)), h('span', { class: c.hasSignature ? 'on' : '', title: c.hasSignature ? 'Подпись добавлена' : 'Подпись не добавлена' }, icon('sign', 18))),
        ))
      : [h('div', { class: 'empty' }, h('div', { class: 'big' }, icon('users', 28)), h('b', null, q ? 'Никого не найдено' : 'Клиентов пока нет'), q ? 'Попробуйте другой запрос' : 'Нажмите «Новый клиент», чтобы начать')];
    box.replaceChildren(...rows);
  }

  /* ====================== карточка клиента ====================== */

  let animateNext = true; // анимация появления карточек — только при смене клиента

  function renderDetail() {
    const box = $('#detail');
    if (!box) return;
    const c = selected();
    if (c) box.replaceChildren(heroCard(c), payCard(c), h('div', { class: 'main-grid' }, bioCard(c), appCard(c)), historyCard());
    else box.replaceChildren(emptyDetail());
    if (!animateNext) box.querySelectorAll('.rise').forEach((el) => el.classList.remove('rise'));
    animateNext = false;
  }

  function heroCard(c) {
    const neg = c.balance < 0;
    return h(
      'section', { class: 'card hero rise' },
      h(
        'div', { class: 'who' },
        avatar(c.name, 60),
        h('div', { style: { minWidth: 0 } }, h('h2', null, c.name), h('div', { class: 'ph' }, c.phone || 'Телефон не указан')),
        h('div', { class: 'who-actions' },
          h('button', { class: 'icon-btn', type: 'button', title: 'Изменить', 'aria-label': 'Изменить клиента', onclick: () => openClientModal(c) }, icon('edit', 18)),
          h('button', { class: 'icon-btn danger', type: 'button', title: 'Удалить клиента', 'aria-label': 'Удалить клиента', onclick: () => confirmDeleteClient(c) }, icon('trash', 18))),
      ),
      h(
        'div', { class: 'balance' },
        h('div', { class: 'lbl' }, neg ? 'Долг' : 'Баланс', neg ? h('span', { class: 'tag bad' }, icon('alert', 13), 'в минусе') : null),
        h('div', { class: `val num${neg ? ' neg' : ''}` }, signed(c.balance)),
      ),
      h(
        'div', { class: 'hero-btns' },
        h('button', { class: 'btn ok-soft', type: 'button', onclick: () => openBalanceModal(c, 'add') }, icon('plus', 18), 'Пополнить'),
        h('button', { class: 'btn', type: 'button', onclick: () => openBalanceModal(c, 'sub') }, icon('minus', 18), 'Списать'),
      ),
    );
  }

  function payCard(c) {
    const amt = moneyField(`Сумма, ${state.currency}`);
    return h('section', { class: 'card card-pad rise', style: { animationDelay: '60ms' } },
      h('div', { class: 'card-head' }, h('div', null, h('h3', null, 'Быстрая оплата'), h('div', { class: 'sub' }, 'Клиент подтверждает на киоске лицом или подписью'))),
      amt.el,
      payButtons(c, () => ({ amount: parseMoney(amt.input.value) })),
    );
  }

  function bioCard(c) {
    const row = (kind, ic, title, has, enrolledLabel) => {
      const disabled = busy() || !state.kioskOnline;
      return h(
        'div', { class: 'bio-row' },
        h('div', { class: `bio-ic${has ? ' on' : ''}` }, icon(ic, 24)),
        h('div', null, h('b', null, title), h('span', { class: `tag ${has ? 'ok' : 'mute'}`, style: { marginTop: '4px' } }, has ? [icon('check', 13), enrolledLabel] : 'Не добавлено')),
        h(
          'div', { class: 'bio-actions', style: { gridColumn: '2' } },
          h('button', { class: `btn sm ${has ? '' : 'soft'}`, type: 'button', disabled, title: !state.kioskOnline ? 'Киоск не подключён' : '', onclick: () => startEnroll(c, kind) }, icon(has ? 'edit' : 'plus', 16), has ? 'Обновить' : kind === 'face' ? 'Добавить лицо' : 'Добавить подпись'),
          has ? h('button', { class: 'icon-btn danger', type: 'button', title: 'Удалить', 'aria-label': `Удалить ${kind === 'face' ? 'лицо' : 'подпись'}`, onclick: () => confirmDeleteBio(c, kind) }, icon('trash', 18)) : null,
        ),
      );
    };
    return h(
      'section', { class: 'card card-pad rise', style: { animationDelay: '120ms' } },
      h('div', { class: 'card-head' }, h('div', null, h('h3', null, 'Биометрия'), h('div', { class: 'sub' }, 'Добавляется на киоске, самим клиентом'))),
      row('face', 'face', 'Лицо', c.hasFace, 'Добавлено'),
      row('signature', 'sign', 'Подпись', c.hasSignature, 'Добавлена'),
      h('div', { class: 'privacy' }, icon('lock', 18), h('span', null, 'Данные хранятся только в файлах сервера в виде чисел и нигде не отображаются — ни на кассе, ни на сайте.')),
    );
  }

  /* ====================== КЛИЕНТЫ ====================== */

  function viewClients(fresh) {
    const v = startView('clients', fresh);
    v.append(
      h(
        'div', { class: 'layout' },
        h(
          'aside', { class: 'card sidebar' },
          h(
            'div', { class: 'side-top' },
            h('div', { class: 'search' }, icon('search', 18), h('input', { class: 'input', id: 'search', placeholder: 'Поиск клиента', 'aria-label': 'Поиск клиента', value: state.search, oninput: (e) => { state.search = e.target.value; renderList(); } })),
            h('div', { class: 'side-btns' },
              h('button', { class: 'btn primary', type: 'button', onclick: () => openClientModal() }, icon('plus', 18), 'Новый клиент'),
              h('button', { class: 'btn soft', type: 'button', onclick: openIdentifyModal }, icon('scan', 18), 'Определить клиента')),
          ),
          h('div', { class: 'client-list', id: 'clientList' }),
        ),
        h('div', { class: 'main', id: 'detail' }),
      ),
    );
    animateNext = true;
    renderList();
    renderDetail();
    loadTx();
  }

  function emptyDetail() {
    return h(
      'section', { class: 'card card-pad rise' },
      h('div', { class: 'empty' }, h('div', { class: 'big' }, icon('users', 28)), h('b', null, 'Выберите клиента слева'), 'Или нажмите «Определить клиента»: он распишется на киоске, и профиль откроется сам.'),
      h('div', { class: 'privacy' }, icon('card', 18), h('span', null, 'Оплата теперь на вкладке «Касса»: клиент сам выбирает на киоске QR-код, лицо или подпись.')),
    );
  }

  /** Вход клиента в приложение (QR-оплата): телефон + 4-значный код. */
  function appCard(c) {
    return h(
      'section', { class: 'card card-pad rise', style: { animationDelay: '150ms' } },
      h('div', { class: 'card-head' }, h('div', null, h('h3', null, 'Приложение клиента'), h('div', { class: 'sub' }, 'Для оплаты по QR-коду с телефона'))),
      h(
        'div', { class: 'bio-row' },
        h('div', { class: `bio-ic${c.phone && c.hasAppPin ? ' on' : ''}` }, icon('phone', 24)),
        h('div', null, h('b', null, 'Вход по телефону'), h('span', { class: `tag ${c.phone ? 'ok' : 'mute'}`, style: { marginTop: '4px' } }, c.phone || 'Телефон не указан')),
        h(
          'div', { class: 'bio-actions', style: { gridColumn: '2' } },
          c.phone ? h('button', { class: 'btn sm soft', type: 'button', onclick: () => resetAppPin(c) }, icon('lock', 16), 'Выдать новый код') : h('button', { class: 'btn sm soft', type: 'button', onclick: () => openClientModal(c) }, icon('edit', 16), 'Указать телефон'),
        ),
      ),
      h('div', { class: 'privacy' }, icon('lock', 18), h('span', null, 'Код из 4 цифр показывается только один раз — при выдаче. После 5 ошибок вход блокируется на 10 минут.')),
    );
  }

  function showAppPin(c, pin) {
    const digits = h('div', { class: 'pin-digits' }, [...pin].map((d) => h('b', { class: 'num' }, d)));
    openModal({
      title: 'Код для приложения',
      lead: `${c.name}${c.phone ? ` · ${c.phone}` : ''}`,
      content: h(
        'div', null,
        digits,
        h('p', { class: 'hint', style: { justifyContent: 'center', textAlign: 'center' } }, 'Покажите клиенту. Больше этот код нигде не отображается.'),
        h('ol', { class: 'steps-list', style: { marginTop: '14px' } },
          h('li', null, 'На киоске клиент наводит камеру телефона на QR-код оплаты.'),
          h('li', null, 'Открывается приложение: вход по номеру телефона и этому коду.'),
          h('li', null, 'Остаётся нажать «Оплатить».')),
      ),
      actions: [{ label: 'Скопировать код', onClick: async () => { try { await navigator.clipboard.writeText(pin); toast('Код скопирован', 'ok', 1600); } catch { toast('Не удалось скопировать', 'warn', 1800); } } }, { label: 'Готово', kind: 'primary', onClick: ({ close }) => close() }],
    });
  }

  function resetAppPin(c) {
    openModal({
      title: 'Выдать новый код?',
      lead: `Старый код «${c.name}» перестанет работать, а вход в приложении на всех его устройствах завершится.`,
      content: h('div'),
      actions: [
        { label: 'Отмена', onClick: ({ close }) => close() },
        { label: 'Выдать', kind: 'primary', onClick: async ({ close }) => {
          try { const { appPin } = await api('POST', `/api/clients/${c.id}/app-pin`); close(); showAppPin(c, appPin); await loadClients(); } catch (e) { toast(e.message, 'bad'); }
        } },
      ],
    });
  }

  function historyCard() {
    const list = state.tx.length
      ? state.tx.map((t) => {
          const isIn = t.type === 'topup' || t.type === 'refund';
          const isPay = t.type === 'payment';
          const title = isPay ? `Оплата${t.method ? `: ${METHOD[t.method]}` : ''}` : t.type === 'refund' ? 'Возврат' : isIn ? 'Пополнение' : 'Списание';
          const what = (t.items || []).map((i) => (i.qty > 1 ? `${i.name} ×${i.qty}` : i.name)).join(', ');
          const clickable = isPay || t.type === 'refund';
          return h(
            clickable ? 'button' : 'div', { class: `tx${clickable ? ' click' : ''}`, type: clickable ? 'button' : null, onclick: clickable ? () => openReceipt({ ...t, clientName: selected() ? selected().name : '' }) : null },
            h('div', { class: `tx-ic${isIn ? ' in' : t.onCredit ? ' debt' : ''}` }, icon(t.type === 'refund' ? 'undo' : isIn ? 'up' : isPay ? (METHOD_ICON[t.method] || 'card') : 'down', 20)),
            h('div', null, h('b', null, title, t.receiptNo ? h('span', { class: 'jr-no num' }, `№ ${padNo(t.receiptNo)}`) : null, t.onCredit ? h('span', { class: 'tag bad', style: { marginLeft: '8px' } }, 'в долг') : null), h('small', null, [fmtDate(t.ts), what, t.note, t.auto ? 'найден автоматически' : ''].filter(Boolean).join(' · '))),
            h('div', { class: `amt num${isIn ? ' in' : ''}` }, `${isIn ? '+' : '−'}${money(t.amount)}`, h('small', null, `баланс ${signed(t.balanceAfter)}`)),
          );
        })
      : [h('div', { class: 'empty', style: { padding: '24px' } }, 'Операций пока нет')];
    return h('section', { class: 'card card-pad rise', style: { animationDelay: '180ms' } }, h('div', { class: 'card-head' }, h('h3', null, 'История операций')), ...list);
  }

  /* ====================== действия ====================== */

  async function loadClients() {
    const { clients } = await api('GET', '/api/clients');
    state.clients = clients;
    if (state.selectedId && !clients.some((c) => c.id === state.selectedId)) state.selectedId = null;
    renderList();
    renderDetail();
  }

  async function loadTx() {
    if (!state.selectedId) { state.tx = []; return; }
    try {
      const id = state.selectedId;
      const { transactions } = await api('GET', `/api/clients/${id}/transactions`);
      if (id === state.selectedId) { state.tx = transactions; renderDetail(); }
    } catch { /* история не критична */ }
  }

  function selectClient(id) {
    state.selectedId = id || null;
    state.tx = [];
    animateNext = true;
    renderList();
    renderDetail();
    loadTx();
  }

  function moneyField(label, opts = {}) {
    const input = h('input', { class: 'input num', type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0', style: { fontSize: '22px', fontWeight: '700' }, ...opts });
    return { input, el: h('label', { class: 'field' }, h('span', null, label), input) };
  }

  function openClientModal(client) {
    const editing = client && client.id;
    const name = h('input', { class: 'input', placeholder: 'Например, Анна Петрова', maxlength: '60', value: editing ? client.name : '' });
    const phone = h('input', { class: 'input', placeholder: '+7 …', maxlength: '30', inputmode: 'tel', value: editing ? client.phone : '' });
    const start = moneyField(`Начальный баланс, ${state.currency}`);
    const content = h('div', null, h('label', { class: 'field' }, h('span', null, 'Имя'), name), h('label', { class: 'field' }, h('span', null, 'Телефон (необязательно)'), phone), editing ? null : start.el);
    const save = async ({ close }) => {
      if (!name.value.trim()) { name.focus(); return toast('Введите имя клиента', 'warn'); }
      try {
        if (editing) {
          await api('PATCH', `/api/clients/${client.id}`, { name: name.value, phone: phone.value });
        } else {
          const raw = start.input.value.trim();
          const bal = raw ? parseMoney(raw) : 0;
          if (raw && !bal) return toast('Некорректная сумма', 'warn');
          const { client: created, appPin } = await api('POST', '/api/clients', { name: name.value, phone: phone.value, balance: bal || 0 });
          state.selectedId = created.id;
          state.tx = [];
          loadTx();
          created.pin = appPin;
          setTimeout(() => created.phone && showAppPin(created, appPin), 250);
        }
        close();
        await loadClients();
      } catch (e) { toast(e.message, 'bad'); }
    };
    const m = openModal({
      title: editing ? 'Изменить клиента' : 'Новый клиент',
      lead: editing ? null : 'Лицо и подпись можно добавить на следующем шаге.',
      content,
      actions: [{ label: 'Отмена', onClick: ({ close }) => close() }, { label: editing ? 'Сохранить' : 'Создать', kind: 'primary', onClick: save }],
    });
    content.addEventListener('keydown', (e) => e.key === 'Enter' && save({ close: m.close }));
  }

  function openBalanceModal(c, op) {
    const add = op === 'add';
    const amt = moneyField(`Сумма, ${state.currency}`);
    const note = h('input', { class: 'input', placeholder: 'Комментарий (необязательно)', maxlength: '120' });
    const preview = h('div', { class: 'hint' });
    const update = () => {
      const v = parseMoney(amt.input.value);
      const after = v ? c.balance + (add ? v : -v) : null;
      preview.className = `hint${after !== null && after < 0 ? ' warn' : ''}`;
      preview.replaceChildren(...(after === null ? [] : [icon(after < 0 ? 'alert' : 'info', 16), `Баланс станет ${signed(after)}${after < 0 ? ' — это долг' : ''}`]));
    };
    amt.input.addEventListener('input', update);
    const submit = async ({ close }) => {
      const v = parseMoney(amt.input.value);
      if (!v) { amt.input.focus(); return toast('Введите сумму больше нуля', 'warn'); }
      try {
        const r = await api('POST', `/api/clients/${c.id}/balance`, { op, amount: v, note: note.value });
        close();
        toast(`${add ? 'Пополнено' : 'Списано'} ${money(v)} · баланс ${signed(r.client.balance)}`, 'ok');
        await loadClients();
        loadTx();
      } catch (e) { toast(e.message, 'bad'); }
    };
    const content = h('div', null, amt.el, h('label', { class: 'field' }, h('span', null, 'Комментарий'), note), preview);
    const m = openModal({
      title: add ? 'Пополнить баланс' : 'Списать с баланса',
      lead: `${c.name} · сейчас ${signed(c.balance)}`,
      content,
      actions: [{ label: 'Отмена', onClick: ({ close }) => close() }, { label: add ? 'Пополнить' : 'Списать', kind: add ? 'primary' : 'warn', onClick: submit }],
    });
    amt.input.addEventListener('keydown', (e) => e.key === 'Enter' && submit({ close: m.close }));
  }

  function confirmDeleteClient(c) {
    openModal({
      title: 'Удалить клиента?',
      lead: `«${c.name}» будет удалён вместе с лицом и подписью. Баланс (${signed(c.balance)}) и история пропадут. Это нельзя отменить.`,
      content: h('div'),
      actions: [
        { label: 'Отмена', onClick: ({ close }) => close() },
        { label: 'Удалить', kind: 'danger-soft', onClick: async ({ close }) => { try { await api('DELETE', `/api/clients/${c.id}`); close(); state.selectedId = null; toast('Клиент удалён', 'ok'); await loadClients(); } catch (e) { toast(e.message, 'bad'); } } },
      ],
    });
  }

  function confirmDeleteBio(c, kind) {
    const what = kind === 'face' ? 'лицо' : 'подпись';
    openModal({
      title: `Удалить ${what}?`,
      lead: `У клиента «${c.name}» будет стёрт сохранённый образец (${what}). Оплата этим способом станет недоступна, пока его не добавят снова.`,
      content: h('div'),
      actions: [
        { label: 'Отмена', onClick: ({ close }) => close() },
        { label: 'Удалить', kind: 'danger-soft', onClick: async ({ close }) => { try { await api('DELETE', `/api/clients/${c.id}/${kind}`); close(); toast(`${what[0].toUpperCase()}${what.slice(1)} удалено`, 'ok'); await loadClients(); } catch (e) { toast(e.message, 'bad'); } } },
      ],
    });
  }

  async function startEnroll(c, kind) {
    try {
      const { session } = await api('POST', `/api/clients/${c.id}/enroll/${kind}`);
      state.session = session;
      state.progress = '';
      renderDock();
      renderDetail();
    } catch (e) { toast(e.message, e.status === 409 ? 'warn' : 'bad'); }
  }

  async function startIdentify(method) {
    if (busy()) return toast('На киоске уже идёт операция', 'warn');
    if (!state.kioskOnline) return toast('Киоск не подключён — нажмите «Подключить киоск» сверху', 'warn');
    try {
      const { session } = await api('POST', '/api/identify', { method });
      state.session = session;
      state.progress = '';
      renderDock();
      renderPanel();
    } catch (e) {
      toast(e.message, e.status === 409 || e.status === 423 ? 'warn' : 'bad');
    }
  }

  function openIdentifyModal() {
    const opt = (m, ic, title) => {
      const n = enrolledCount(m);
      return h(
        'button', { class: 'seg', type: 'button', disabled: !n, onclick: () => { modal.close(); startIdentify(m); } },
        h('span', { class: 'ic' }, icon(ic, 20)),
        h('span', null, h('b', null, title), h('small', null, n ? `Среди ${n}` : 'Нет клиентов')),
      );
    };
    const modal = openModal({
      title: 'Определить клиента',
      lead: 'Клиент расписывается или смотрит в камеру на киоске — и мы откроем его профиль.',
      content: h('div', { class: 'segs', style: { marginBottom: 0 } }, opt('signature', 'sign', 'По подписи'), opt('face', 'face', 'По лицу')),
      actions: [{ label: 'Отмена', onClick: ({ close }) => close() }],
    });
  }

  const rowsOf = (list) => h('div', { class: 'rows' }, list.map(([label, value, strong]) => h('div', { class: strong ? 'strong' : '' }, h('span', null, label), h('b', null, value))));

  function closeDebtModal() {
    if (state.debtModal) { state.debtModal.close(); state.debtModal = null; }
  }

  /** Клиент найден автоматически, но денег не хватает — киоск ждёт решения кассира. */
  /* ====================== оплата выбранным клиентом ====================== */

  async function payClient(c, method, { useOrder = false, amount = 0, allowDebt = false } = {}) {
    if (busy()) return toast('На киоске уже идёт операция', 'warn');
    if (!state.kioskOnline) return toast('Киоск не подключён — нажмите «Подключить киоск» сверху', 'warn');
    if (useOrder) { dirty = true; try { await flushOrder(); } catch (e) { return toast(e.message, 'bad'); } }
    try {
      const { session } = await api('POST', '/api/pay', { clientId: c.id, method, allowDebt, ...(useOrder ? { useOrder: true } : { amount }) });
      state.session = session;
      state.progress = '';
      renderDock(); renderPanel(); renderDetail();
    } catch (e) {
      const d = e.data || {};
      if (e.status === 409 && d.error === 'insufficient') {
        openModal({
          title: 'Недостаточно средств',
          content: h('div', null,
            h('p', { class: 'lead' }, d.canDebt ? 'Можно оформить оплату в долг — баланс клиента уйдёт в минус.' : 'Превышен лимит долга, оплата в долг невозможна.'),
            rowsOf([['Баланс клиента', signed(d.balance)], ['Не хватает', money(d.shortfall), true]])),
          actions: [
            { label: 'Отмена', onClick: ({ close }) => close() },
            ...(d.canDebt ? [{ label: 'В долг', kind: 'warn', onClick: ({ close }) => { close(); payClient(c, method, { useOrder, amount, allowDebt: true }); } }] : []),
          ],
        });
      } else toast(e.message, e.status === 409 || e.status === 423 ? 'warn' : 'bad');
    }
  }

  function payButtons(c, opts) {
    const dis = busy() || !state.kioskOnline;
    const one = (m, ic, label, has) => h('button', { class: 'btn soft', type: 'button', disabled: dis || !has, title: has ? '' : (m === 'face' ? 'У клиента нет лица' : 'У клиента нет подписи'), onclick: () => payClient(c, m, opts()) }, icon(ic, 18), label);
    return h('div', { class: 'pay-btns' }, one('face', 'face', 'По лицу', c.hasFace), one('signature', 'sign', 'По подписи', c.hasSignature));
  }

  function openClientPicker() {
    const list = h('div', { class: 'pick-list' });
    const q = h('input', { class: 'input', placeholder: 'Поиск клиента по имени или телефону', 'aria-label': 'Поиск клиента' });
    let m;
    const draw = () => {
      const t = q.value.trim().toLowerCase();
      const items = state.clients.filter((c) => !t || c.name.toLowerCase().includes(t) || (c.phone || '').toLowerCase().includes(t));
      list.replaceChildren(...(items.length ? items.map((c) => h('button', { class: 'pick-row', type: 'button', onclick: () => { state.payClient = c.id; m.close(); renderPanel(); } },
        avatar(c.name, 36), h('div', null, h('b', null, c.name), h('small', null, c.phone || 'без телефона')), h('span', { class: `num${c.balance < 0 ? ' neg' : ''}` }, signed(c.balance)))) : [h('div', { class: 'empty' }, 'Никого не найдено')]));
    };
    q.addEventListener('input', draw);
    m = openModal({ title: 'Выбрать клиента', content: h('div', null, q, list), actions: [{ label: 'Закрыть', onClick: ({ close }) => close() }] });
    draw();
    q.focus();
  }

  function payClientBlock(total) {
    const c = state.clients.find((x) => x.id === state.payClient);
    if (!c) {
      return h('button', { class: 'btn soft pick-client', type: 'button', onclick: openClientPicker }, icon('users', 18), 'Выбрать клиента (необязательно)');
    }
    return h('div', { class: 'pay-client' },
      h('div', { class: 'pc-head' }, avatar(c.name, 34), h('div', null, h('b', null, c.name), h('small', { class: 'num' }, `Баланс ${signed(c.balance)}`)),
        h('button', { class: 'icon-btn sm', type: 'button', title: 'Сменить', 'aria-label': 'Сменить клиента', onclick: openClientPicker }, icon('edit', 16)),
        h('button', { class: 'icon-btn sm', type: 'button', title: 'Убрать', 'aria-label': 'Убрать клиента', onclick: () => { state.payClient = null; renderPanel(); } }, icon('x', 16))),
      total > 0 ? payButtons(c, () => ({ useOrder: true })) : null);
  }

  function askDebtFound(info) {
    closeDebtModal();
    state.debtInfo = info;
    const c = info.client;
    state.debtModal = openModal({
      title: 'Недостаточно средств',
      content: h(
        'div', null,
        h('div', { class: 'found-row' }, avatar(c.name, 48), h('div', null, h('b', { style: { fontSize: '17px' } }, c.name), h('div', { class: 'ph', style: { color: 'var(--muted)', fontSize: '13px' } }, 'Клиент определён автоматически'))),
        h('p', { class: 'lead' }, 'Можно оформить оплату в долг — баланс клиента уйдёт в минус. Клиент ждёт на киоске.'),
        rowsOf([['Баланс клиента', signed(c.balance)], ['К оплате', money(info.amount)], ['Будет в долг', money(info.shortfall), true]]),
      ),
      actions: [
        { label: 'Отменить оплату', onClick: async ({ close }) => { close(); await cancelSession(); } },
        { label: 'В долг', kind: 'warn', onClick: async ({ close }) => { close(); try { await api('POST', '/api/session/debt', {}); } catch (e) { toast(e.message, 'bad'); } } },
      ],
    });
  }

  async function cancelSession() {
    try { await api('POST', '/api/session/cancel'); } catch (e) { toast(e.message, 'bad'); }
  }

  /* ====================== панель текущей операции ====================== */

  function renderDock() {
    const host = $('#dockHost');
    if (!host) return;
    const s = state.session;
    // на вкладке «Касса» оплату показывает сама касса
    if (!s || (s.kind === 'pay' && state.tab === 'pos')) { host.replaceChildren(); return; }
    let title;
    let sub;
    let ic;
    if (s.kind === 'enroll_face') { title = 'Добавляем лицо'; sub = `${s.clientName} проходит съёмку на киоске`; ic = 'face'; }
    else if (s.kind === 'enroll_signature') { title = 'Добавляем подпись'; sub = `${s.clientName} расписывается на киоске`; ic = 'sign'; }
    else if (s.kind === 'identify') {
      title = 'Определяем клиента';
      sub = `${s.method === 'face' ? 'Клиент смотрит в камеру' : 'Клиент расписывается'} на киоске${s.attempt > 1 ? ` · попытка ${s.attempt} из ${s.maxAttempts}` : ''}`;
      ic = 'scan';
    } else if (s.pendingDebt) {
      title = 'Ждём вашего решения';
      sub = `${s.clientName} · не хватает средств`;
      ic = 'alert';
    } else {
      title = `Оплата ${money(s.amount)}`;
      sub = s.stage === 'choose' ? 'Клиент выбирает способ на киоске' : `${s.clientName || 'Клиент'} · ${METHOD[s.method] || ''}`;
      ic = s.method ? METHOD_ICON[s.method] : 'card';
    }
    host.replaceChildren(
      h(
        'div', { class: 'dock' },
        h(
          'div', { class: 'inner', role: 'status' },
          h('div', { class: 'spinner' }, h('div', { class: 'core' }, icon(ic, 20))),
          h('div', null, h('b', null, title), h('small', null, state.progress || sub)),
          h('div', { style: { display: 'flex', gap: '8px' } },
            s.pendingDebt && state.debtInfo ? h('button', { class: 'btn sm primary', type: 'button', onclick: () => askDebtFound(state.debtInfo) }, 'Решить') : null,
            h('button', { class: 'btn sm', type: 'button', onclick: cancelSession }, 'Отменить')),
        ),
      ),
    );
  }

  function onSessionEnd(m) {
    state.session = null;
    state.progress = '';
    closeDebtModal();
    state.debtInfo = null;
    if (m.ok && m.kind === 'pay') state.payClient = null;
    renderDock();
    renderPanel();
    const name = m.clientName || 'клиент';
    if (m.ok) {
      if (m.kind === 'pay' && m.transaction) {
        openReceipt({ ...m.transaction, clientName: m.clientName }, { fresh: true });
      } else if (m.kind === 'identify') toast(`Клиент определён — ${name}`, 'ok');
      else if (m.kind === 'enroll_face') toast(`Лицо добавлено — ${name}`, 'ok');
      else toast(`Подпись добавлена — ${name}`, 'ok');
    } else if (m.reason === 'cancelled') {
      toast(m.message || 'Операция отменена', 'info');
    } else if (m.reason === 'declined') {
      toast(m.kind === 'identify' ? 'Клиент не найден — подпись или лицо не совпали ни с кем'
        : m.clientName ? `Оплата отклонена — личность ${name} не подтверждена` : 'Оплата отклонена — клиента определить не удалось', 'bad', 6000);
    } else {
      toast(m.message || 'Операция не выполнена', 'bad', 6000);
    }
    loadClients().then(() => {
      if (m.ok && m.kind === 'identify' && m.clientId) {
        state.search = '';
        state.flashId = m.clientId;
        state.selectedId = m.clientId;
        state.tx = [];
        if (state.tab !== 'clients') setTab('clients');
        else { renderList(); renderDetail(); }
        loadTx();
        setTimeout(() => $('.client.active')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 50);
        setTimeout(() => { state.flashId = null; renderList(); }, 2200);
      } else loadTx();
    });
    if (state.tab === 'journal') { loadJournal(); loadStats(); }
  }

  /* ====================== ТОВАРЫ ====================== */

  const EMOJI = ['☕', '🥛', '🍵', '💧', '🧃', '🥐', '🍰', '🍪', '🍫', '🥪', '🍕', '🍔', '🍟', '🥗', '🍎', '🍌', '🍦', '🍺', '🎁', '📦', '🛍️', '✂️', '💊', '📚'];

  async function loadProducts() {
    const { products } = await api('GET', '/api/products');
    state.products = products;
    state.cart = state.cart.filter((c) => products.some((p) => p.id === c.productId));
    if (state.tab === 'pos') { renderGrid(); renderPanel(); }
    if (state.tab === 'products') renderProductList();
  }

  function viewProducts(fresh) {
    const v = startView('products', fresh);
    const search = h('input', { class: 'input', placeholder: 'Поиск по названию', 'aria-label': 'Поиск товара', oninput: (e) => { state.pq2 = e.target.value; renderProductList(); } });
    v.append(
      h(
        'div', { class: 'page-head' },
        h('div', null, h('h1', null, 'Товары'), h('p', { class: 'muted' }, 'Каталог для кассы. Клиент видит выбранные позиции и цену в чеке на киоске.')),
        h('div', { class: 'page-tools' }, h('div', { class: 'search' }, icon('search', 18), search), h('button', { class: 'btn primary', type: 'button', onclick: () => openProductModal() }, icon('plus', 18), 'Новый товар')),
      ),
      h('div', { id: 'prodList' }),
    );
    renderProductList();
  }

  function renderProductList() {
    const box = $('#prodList');
    if (!box) return;
    const q = (state.pq2 || '').trim().toLowerCase();
    const list = state.products.filter((p) => !q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q));
    if (!list.length) {
      box.replaceChildren(h('div', { class: 'card card-pad' }, h('div', { class: 'empty' }, h('div', { class: 'big' }, icon('bag', 28)), h('b', null, q ? 'Ничего не найдено' : 'Каталог пуст'), q ? 'Попробуйте другой запрос' : 'Нажмите «Новый товар» и задайте название и цену')));
      return;
    }
    const groups = new Map();
    for (const p of list) groups.set(p.category, [...(groups.get(p.category) || []), p]);
    box.replaceChildren(...[...groups].map(([cat, items]) =>
      h(
        'section', { class: 'card pgroup rise' },
        h('div', { class: 'pgroup-head' }, h('h3', null, cat), h('span', { class: 'muted' }, `${items.length} шт.`)),
        h('div', { class: 'plist' }, items.map((p) =>
          h(
            'div', { class: `prow${p.active ? '' : ' off'}` },
            h('div', { class: 'prod-ic big' }, p.icon || '🛍️'),
            h('div', { class: 'prow-main' }, h('b', null, p.name), h('small', null, p.sold ? `Продано: ${p.sold} шт.` : 'Ещё не продавался')),
            h('div', { class: 'prow-price num' }, money(p.price)),
            h('button', { class: `switch${p.active ? ' on' : ''}`, type: 'button', role: 'switch', 'aria-checked': p.active ? 'true' : 'false', title: p.active ? 'В продаже' : 'Скрыт с кассы', onclick: async () => { try { await api('PATCH', `/api/products/${p.id}`, { active: !p.active }); await loadProducts(); } catch (e) { toast(e.message, 'bad'); } } }, h('i')),
            h('button', { class: 'icon-btn', type: 'button', title: 'Изменить', 'aria-label': 'Изменить товар', onclick: () => openProductModal(p) }, icon('edit', 18)),
            h('button', { class: 'icon-btn danger', type: 'button', title: 'Удалить', 'aria-label': 'Удалить товар', onclick: () => confirmDeleteProduct(p) }, icon('trash', 18)),
          ))),
      )));
  }

  function openProductModal(p) {
    const editing = !!p;
    let ic = editing ? p.icon : '☕';
    const name = h('input', { class: 'input', placeholder: 'Например, Капучино', maxlength: '60', value: editing ? p.name : '' });
    const price = moneyField(`Цена, ${state.currency}`, { value: editing ? fmtInput(p.price) : '' });
    const cat = h('input', { class: 'input', placeholder: 'Например, Напитки', maxlength: '30', list: 'catList', value: editing ? p.category : state.cat !== 'Все' ? state.cat : '' });
    const dl = h('datalist', { id: 'catList' }, [...new Set(state.products.map((x) => x.category))].map((c) => h('option', { value: c })));
    const custom = h('input', { class: 'input', maxlength: '4', placeholder: '😀', value: '', 'aria-label': 'Свой значок', style: { width: '64px', textAlign: 'center', fontSize: '20px' } });
    const preview = h('div', { class: 'prod-ic xl' }, ic || '🛍️');
    const grid = h('div', { class: 'emoji-grid' });
    const paint = () => {
      preview.textContent = ic || '🛍️';
      grid.replaceChildren(...EMOJI.map((e) => h('button', { class: `emo${e === ic ? ' sel' : ''}`, type: 'button', onclick: () => { ic = e; custom.value = ''; paint(); } }, e)));
    };
    custom.addEventListener('input', () => { ic = [...custom.value.trim()].slice(0, 2).join(''); preview.textContent = ic || '🛍️'; grid.querySelectorAll('.emo').forEach((x) => x.classList.remove('sel')); });
    paint();
    const save = async ({ close }) => {
      const v = parseMoney(price.input.value);
      if (!name.value.trim()) { name.focus(); return toast('Введите название товара', 'warn'); }
      if (!v) { price.input.focus(); return toast('Введите цену больше нуля', 'warn'); }
      try {
        const body = { name: name.value, price: v, icon: ic, category: cat.value };
        if (editing) await api('PATCH', `/api/products/${p.id}`, body);
        else await api('POST', '/api/products', body);
        close();
        toast(editing ? 'Товар сохранён' : 'Товар добавлен', 'ok', 2400);
        await loadProducts();
      } catch (e) { toast(e.message, 'bad'); }
    };
    const content = h('div', null, h('div', { class: 'ic-pick' }, preview, h('div', { style: { flex: 1, minWidth: 0 } }, h('span', { class: 'lbl' }, 'Значок'), grid), custom), h('label', { class: 'field' }, h('span', null, 'Название'), name), price.el, h('label', { class: 'field' }, h('span', null, 'Категория'), cat, dl));
    const m = openModal({ title: editing ? 'Изменить товар' : 'Новый товар', content, wide: true, actions: [{ label: 'Отмена', onClick: ({ close }) => close() }, { label: editing ? 'Сохранить' : 'Добавить', kind: 'primary', onClick: save }] });
    content.addEventListener('keydown', (e) => e.key === 'Enter' && e.target.tagName === 'INPUT' && save({ close: m.close }));
  }

  function confirmDeleteProduct(p) {
    openModal({
      title: 'Удалить товар?',
      lead: `«${p.name}» исчезнет из каталога и из текущего чека. Старые чеки в журнале не изменятся.`,
      content: h('div'),
      actions: [
        { label: 'Отмена', onClick: ({ close }) => close() },
        { label: 'Удалить', kind: 'danger-soft', onClick: async ({ close }) => { try { await api('DELETE', `/api/products/${p.id}`); close(); toast('Товар удалён', 'ok', 2000); await loadProducts(); } catch (e) { toast(e.message, 'bad'); } } },
      ],
    });
  }

  /* ====================== ЧЕК ====================== */

  function receiptSheet(tx, { fresh = false } = {}) {
    const items = tx.items && tx.items.length ? tx.items : [{ name: 'Оплата', qty: 1, price: tx.amount, sum: tx.amount }];
    const refund = tx.type === 'refund';
    return h(
      'div', { class: 'sheet' },
      fresh ? h('div', { class: 'ok-badge', html: true }) : null,
      h('div', { class: 'sh-merchant' }, state.settings.merchant),
      h('div', { class: 'sh-no' }, refund ? 'Возврат по чеку' : 'Чек', ` № ${padNo(tx.receiptNo)}`),
      h('div', { class: 'sh-date num' }, fmtFull(tx.ts)),
      h('div', { class: 'sh-lines' }, items.map((i) => h('div', { class: 'sh-line' }, h('span', { class: 'sh-n' }, (i.icon ? `${i.icon} ` : ''), i.name, i.qty > 1 ? h('small', { class: 'num' }, `${i.qty} × ${money(i.price)}`) : null), h('b', { class: 'num' }, money(i.sum))))),
      h('div', { class: 'sh-total' }, h('span', null, refund ? 'Возвращено' : 'Итого'), h('b', { class: 'num' }, money(tx.amount))),
      h('div', { class: 'sh-meta' },
        h('div', null, h('span', null, 'Клиент'), h('b', null, tx.clientName || '—')),
        tx.method ? h('div', null, h('span', null, 'Способ'), h('b', null, METHOD[tx.method] || tx.method)) : null,
        tx.balanceAfter !== undefined ? h('div', null, h('span', null, 'Баланс после'), h('b', { class: 'num' }, signed(tx.balanceAfter))) : null,
        tx.onCredit ? h('div', null, h('span', null, 'Оплата'), h('b', null, 'в долг')) : null),
    );
  }

  function openReceipt(tx, { fresh = false } = {}) {
    const actions = [];
    if (tx.type === 'payment' && !tx.refunded && !fresh) actions.push({ label: 'Вернуть деньги', kind: 'danger-soft', onClick: ({ close }) => { close(); confirmRefund(tx); } });
    actions.push({ label: 'Печать', onClick: () => window.print() });
    actions.push({ label: fresh ? 'Новый заказ' : 'Закрыть', kind: 'primary', onClick: ({ close }) => close() });
    const m = openModal({ title: fresh ? 'Оплата принята' : tx.type === 'refund' ? 'Возврат' : 'Чек', content: h('div', null, tx.refunded ? h('div', { class: 'tag bad', style: { marginBottom: '12px' } }, 'Деньги возвращены') : null, receiptSheet(tx, { fresh })), actions });
    m.modal.classList.add('receipt-modal');
    return m;
  }

  function confirmRefund(tx) {
    openModal({
      title: 'Вернуть деньги?',
      lead: `${money(tx.amount)} вернутся на баланс клиента «${tx.clientName}». Чек № ${padNo(tx.receiptNo)} будет отмечен как возвращённый.`,
      content: h('div'),
      actions: [
        { label: 'Отмена', onClick: ({ close }) => close() },
        { label: 'Вернуть', kind: 'warn', onClick: async ({ close }) => {
          try { await api('POST', `/api/transactions/${tx.id}/refund`); close(); toast(`Возвращено ${money(tx.amount)}`, 'ok'); if (state.tab === 'journal') loadJournal(); loadClients(); } catch (e) { toast(e.message, 'bad'); }
        } },
      ],
    });
  }

  /* ====================== ЖУРНАЛ ====================== */

  const PERIODS = [['today', 'Сегодня'], ['week', '7 дней'], ['month', '30 дней'], ['all', 'Всё время']];
  const M_COL = { qr: '#4a5cff', face: '#12b6a6', signature: '#a78bfa' };

  function viewJournal(fresh) {
    const v = startView('journal', fresh);
    const seg = h('div', { class: 'segbar', id: 'periodBar' });
    const search = h('input', { class: 'input', placeholder: 'Клиент, товар или № чека', 'aria-label': 'Поиск по журналу', value: state.jQ, oninput: (e) => { state.jQ = e.target.value; clearTimeout(viewJournal.t); viewJournal.t = setTimeout(loadJournal, 220); } });
    v.append(
      h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Журнал'), h('p', { class: 'muted' }, 'Выручка, чеки и все операции по клиентам.')), seg),
      h('div', { id: 'statsBox' }),
      h(
        'section', { class: 'card card-pad rise' },
        h('div', { class: 'jhead' }, h('h3', null, 'Операции'), h('div', { class: 'page-tools' }, h('div', { class: 'chips', id: 'typeChips' }), h('div', { class: 'search' }, icon('search', 18), search), h('button', { class: 'btn', type: 'button', title: 'Скачать CSV для Excel', onclick: exportCsv }, icon('download', 18), 'CSV'))),
        h('div', { id: 'jList' }),
      ),
    );
    renderPeriodBar();
    loadStats();
    loadJournal();
  }

  function renderPeriodBar() {
    const bar = $('#periodBar');
    if (bar) bar.replaceChildren(...PERIODS.map(([k, l]) => h('button', { class: state.period === k ? 'on' : '', type: 'button', onclick: () => { state.period = k; renderPeriodBar(); loadStats(); } }, l)));
    const tc = $('#typeChips');
    if (tc) tc.replaceChildren(...[['', 'Все'], ['payment', 'Оплаты'], ['refund', 'Возвраты'], ['topup', 'Пополнения'], ['withdraw', 'Списания']].map(([k, l]) => h('button', { class: `chip${state.jType === k ? ' on' : ''}`, type: 'button', onclick: () => { state.jType = k; renderPeriodBar(); loadJournal(); } }, l)));
  }

  async function loadStats() {
    try {
      const st = await api('GET', `/api/stats?period=${state.period}`);
      state.stats = st;
      renderStats();
    } catch { /* не критично */ }
  }

  function kpi(label, value, sub, cls = '') {
    return h('div', { class: `kpi card rise ${cls}` }, h('div', { class: 'kpi-l' }, label), h('div', { class: 'kpi-v num' }, value), h('div', { class: 'kpi-s' }, sub));
  }

  function renderStats() {
    const box = $('#statsBox');
    const s = state.stats;
    if (!box || !s) return;
    const total = Object.values(s.byMethod).reduce((a, m) => a + m.sum, 0);
    const bar = h('div', { class: 'mbar' }, total ? Object.entries(s.byMethod).filter(([, m]) => m.sum).map(([k, m]) => h('i', { style: { width: `${(m.sum / total) * 100}%`, background: M_COL[k] }, title: METHOD[k] })) : h('i', { class: 'none' }));
    const legend = h('div', { class: 'mleg' }, Object.entries(s.byMethod).map(([k, m]) => h('div', null, h('i', { style: { background: M_COL[k] } }), h('span', null, METHOD[k][0].toUpperCase() + METHOD[k].slice(1)), h('b', { class: 'num' }, `${m.count}`), h('small', { class: 'num' }, money(m.sum)))));
    const topMax = Math.max(1, ...s.top.map((t) => t.sum));
    const hourMax = Math.max(1, ...s.byHour);
    const first = s.byHour.findIndex((x) => x > 0);
    const last = s.byHour.length - 1 - [...s.byHour].reverse().findIndex((x) => x > 0);
    const hours = first < 0 ? [] : s.byHour.slice(first, last + 1).map((v, i) => h('div', { class: 'hb', title: `${first + i}:00 — ${money(v)}` }, h('i', { style: { height: `${Math.max(4, (v / hourMax) * 100)}%`, opacity: v ? 1 : 0.25 } }), h('small', null, first + i)));
    box.replaceChildren(
      h('div', { class: 'kpis' },
        kpi('Выручка', money(s.net), s.refunds ? `оборот ${money(s.turnover)} · возвраты ${money(s.refunds)}` : `оборот ${money(s.turnover)}`, 'accent'),
        kpi('Чеков', String(s.count), s.count ? `средний ${money(s.avg)}` : 'пока пусто'),
        kpi('Долги клиентов', money(s.clients.debt), `на балансах ${money(s.clients.balance)}`, s.clients.debt ? 'warnk' : ''),
        kpi('Клиентов', String(s.clients.count), 'в базе'),
      ),
      h('div', { class: 'stat-grid' },
        h('section', { class: 'card card-pad rise' }, h('h3', null, 'Способы оплаты'), bar, legend),
        h('section', { class: 'card card-pad rise' }, h('h3', null, 'Топ товаров'), s.top.length ? h('div', { class: 'toplist' }, s.top.map((t) => h('div', { class: 'top-row' }, h('div', { class: 'top-n' }, h('span', null, t.name), h('small', { class: 'num' }, `${t.qty} шт. · ${money(t.sum)}`)), h('div', { class: 'top-b' }, h('i', { style: { width: `${(t.sum / topMax) * 100}%` } }))))) : h('div', { class: 'muted pad' }, 'Продаж товаров за период нет')),
        h('section', { class: 'card card-pad rise' }, h('h3', null, 'Выручка по часам'), hours.length ? h('div', { class: 'hours' }, hours) : h('div', { class: 'muted pad' }, 'Нет данных')),
      ),
    );
  }

  async function loadJournal() {
    try {
      const q = new URLSearchParams({ limit: '200' });
      if (state.jType) q.set('type', state.jType);
      if (state.jQ.trim()) q.set('q', state.jQ.trim());
      state.journal = await api('GET', `/api/journal?${q}`);
      renderJournal();
    } catch { /* не критично */ }
  }

  const TX_TITLE = { payment: 'Оплата', refund: 'Возврат', topup: 'Пополнение', withdraw: 'Списание' };

  function renderJournal() {
    const box = $('#jList');
    if (!box) return;
    const rows = state.journal.transactions;
    if (!rows.length) { box.replaceChildren(h('div', { class: 'empty' }, h('div', { class: 'big' }, icon('chart', 28)), h('b', null, 'Операций не найдено'), 'Измените фильтр или проведите первую оплату на вкладке «Касса»')); return; }
    box.replaceChildren(...rows.map((t) => {
      const clickable = t.type === 'payment' || t.type === 'refund';
      const items = (t.items || []).map((i) => (i.qty > 1 ? `${i.name} ×${i.qty}` : i.name)).join(', ');
      const isIn = t.type === 'payment' || t.type === 'topup';
      return h(
        clickable ? 'button' : 'div', { class: `jrow${clickable ? ' click' : ''}`, type: clickable ? 'button' : null, onclick: clickable ? () => openReceipt(t) : null },
        h('div', { class: `tx-ic${t.type === 'refund' ? ' debt' : isIn ? ' in' : ''}` }, icon(t.type === 'payment' ? (METHOD_ICON[t.method] || 'card') : t.type === 'refund' ? 'undo' : t.type === 'topup' ? 'up' : 'down', 20)),
        h('div', { class: 'jr-main' }, h('b', null, TX_TITLE[t.type] || t.type, t.receiptNo ? h('span', { class: 'jr-no num' }, `№ ${padNo(t.receiptNo)}`) : null, t.refunded ? h('span', { class: 'tag bad' }, 'возвращён') : null, t.onCredit ? h('span', { class: 'tag bad' }, 'в долг') : null), h('small', null, [t.clientName, items || t.note].filter(Boolean).join(' · '))),
        h('div', { class: 'jr-meta' }, t.method ? h('span', { class: 'tag mute' }, METHOD[t.method]) : null, h('small', { class: 'num' }, fmtDate(t.ts))),
        h('div', { class: `jr-amt num${t.type === 'refund' ? ' neg' : isIn ? ' in' : ''}` }, `${t.type === 'refund' || t.type === 'withdraw' ? '−' : '+'}${money(t.amount)}`),
      );
    }));
  }

  function exportCsv() {
    const rows = state.journal.transactions;
    if (!rows.length) return toast('Нечего экспортировать', 'warn');
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [['Дата', 'Тип', 'Чек', 'Клиент', 'Способ', 'Сумма', 'Позиции'].join(';')];
    for (const t of rows) {
      lines.push([fmtFull(t.ts), TX_TITLE[t.type] || t.type, t.receiptNo || '', t.clientName, t.method ? METHOD[t.method] : '', (t.amount / 100).toFixed(2).replace('.', ','), (t.items || []).map((i) => `${i.name} x${i.qty}`).join(', ')].map(esc).join(';'));
    }
    const blob = new Blob([`﻿${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
    const a = h('a', { href: URL.createObjectURL(blob), download: `lumen-journal-${new Date().toISOString().slice(0, 10)}.csv` });
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ====================== WebSocket ====================== */

  let ws = null;
  let wsTries = 0;
  let clientsTimer = null;

  function connectWs() {
    if (!state.authed) return;
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=cashier`);
    ws.onopen = () => { wsTries = 0; };
    ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      switch (m.type) {
        case 'hello':
          state.kioskOnline = m.kioskOnline;
          state.session = m.session;
          state.currency = m.currency || state.currency;
          if (m.settings) state.settings = m.settings;
          if (m.settings) { $('#merchantLbl') && ($('#merchantLbl').textContent = m.settings.merchant); }
          renderPill(); renderDock(); renderPanel();
          break;
        case 'order':
          syncOrderFromServer(m.order);
          break;
        case 'products':
          loadProducts().catch(() => {});
          break;
        case 'debt_needed':
          askDebtFound(m);
          break;
        case 'settings':
          applySettings(m.settings);
          break;
        case 'kiosk':
          state.kioskOnline = m.online;
          if (!m.online) toast('Киоск отключился', 'warn');
          else toast('Киоск подключён', 'ok', 2200);
          renderPill(); renderPanel();
          break;
        case 'session':
          state.session = m.session;
          state.progress = '';
          renderDock(); renderPanel();
          if (m.note) toast('Не удалось подтвердить — клиент пробует ещё раз', 'warn', 3000);
          break;
        case 'progress':
          state.progress = m.text;
          renderDock();
          renderPanel();
          break;
        case 'session_end':
          onSessionEnd(m);
          break;
        case 'clients':
          clearTimeout(clientsTimer);
          clientsTimer = setTimeout(() => loadClients().catch(() => {}), 80);
          break;
        default:
      }
    };
    ws.onclose = async () => {
      if (!state.authed) return;
      try {
        const me = await api('GET', '/api/me');
        if (!me.authed) return showLogin();
      } catch { /* сервер перезапускается */ }
      setTimeout(connectWs, Math.min(5000, 400 * 2 ** wsTries++));
    };
  }

  /* ====================== настройки ====================== */

  function applySettings(st) {
    state.settings = st;
    state.currency = st.currency;
    const lbl = $('#merchantLbl');
    if (lbl) lbl.textContent = st.merchant;
    renderView(false);
  }

  function openSettings() {
    const st = state.settings;
    const cur = h('input', { class: 'input', maxlength: '4', value: st.currency, 'aria-label': 'Валюта', style: { maxWidth: '120px', fontWeight: '700', fontSize: '18px', textAlign: 'center' } });
    const limit = h('input', { class: 'input num', inputmode: 'decimal', placeholder: '0 — без ограничения', value: st.debtLimit ? String(st.debtLimit / 100).replace('.', ',') : '', 'aria-label': 'Лимит долга' });
    const merch = h('input', { class: 'input', maxlength: '32', value: st.merchant, 'aria-label': 'Название точки' });
    let sound = st.sound !== false;
    const soundBtn = h('button', { class: `switch${sound ? ' on' : ''}`, type: 'button', role: 'switch', 'aria-checked': String(sound), onclick: () => { sound = !sound; soundBtn.classList.toggle('on', sound); soundBtn.setAttribute('aria-checked', String(sound)); } }, h('i'));
    let strict = st.strictness;
    const levels = [['soft', 'Мягко', 'Реже отказывает'], ['normal', 'Стандарт', 'Рекомендуется'], ['strict', 'Строго', 'Максимум защиты']];
    const segs = h('div', { class: 'segs3' }, levels.map(([k, t, d]) =>
      h('button', {
        class: `seg${strict === k ? ' sel' : ''}`, type: 'button',
        onclick: () => { strict = k; segs.querySelectorAll('.seg').forEach((x, i) => x.classList.toggle('sel', levels[i][0] === k)); },
      }, h('span', null, h('b', null, t), h('small', null, d)))));

    const saveGeneral = async () => {
      const raw = limit.value.trim();
      const zero = /^0+([.,]0+)?$/.test(raw);
      const v = !raw || zero ? 0 : parseMoney(raw);
      if (v === null) return toast('Некорректный лимит долга', 'warn');
      try {
        const { settings } = await api('PATCH', '/api/settings', { currency: cur.value, debtLimit: v, strictness: strict, merchant: merch.value, sound });
        applySettings(settings);
        toast('Настройки сохранены', 'ok');
      } catch (e) { toast(e.message, 'bad'); }
    };

    const pin0 = h('input', { class: 'input', type: 'password', autocomplete: 'current-password', placeholder: 'Текущий PIN', maxlength: '32', disabled: st.pinFromEnv });
    const pin1 = h('input', { class: 'input', type: 'password', autocomplete: 'new-password', placeholder: 'Новый PIN (от 4 символов)', maxlength: '32', disabled: st.pinFromEnv });
    const pin2 = h('input', { class: 'input', type: 'password', autocomplete: 'new-password', placeholder: 'Повторите новый PIN', maxlength: '32', disabled: st.pinFromEnv });
    const savePin = async () => {
      if (pin1.value !== pin2.value) return toast('Новые PIN не совпадают', 'warn');
      try {
        await api('POST', '/api/settings/pin', { current: pin0.value, next: pin1.value });
        pin0.value = pin1.value = pin2.value = '';
        toast('PIN изменён. С других устройств выполнен выход.', 'ok', 5000);
      } catch (e) { toast(e.message, e.status === 403 ? 'warn' : 'bad'); }
    };

    const resetKiosk = () => {
      openModal({
        title: 'Сбросить ссылку киоска?',
        lead: 'Подключённый телефон отключится, старый QR-код перестанет работать. Потом нужно будет отсканировать новый.',
        content: h('div'),
        actions: [
          { label: 'Отмена', onClick: ({ close }) => close() },
          { label: 'Сбросить', kind: 'danger-soft', onClick: async ({ close }) => {
            try { await api('POST', '/api/settings/kiosk-reset'); close(); toast('Ссылка обновлена', 'ok'); openKioskModal(); } catch (e) { toast(e.message, 'bad'); }
          } },
        ],
      });
    };

    const sec = (title, sub, ...kids) => h('section', { class: 'set-sec' }, h('h3', null, title), sub ? h('div', { class: 'sub' }, sub) : null, ...kids);
    openModal({
      title: 'Настройки',
      wide: true,
      content: h(
        'div', null,
        sec('Точка продаж', 'Название на чеках и на экране киоска',
          h('label', { class: 'field' }, h('span', null, 'Название'), merch),
          h('div', { class: 'set-row', style: { alignItems: 'center', justifyContent: 'space-between' } }, h('div', null, h('b', null, 'Звуки на киоске'), h('div', { class: 'sub', style: { margin: 0 } }, 'Мелодия при успешной оплате')), soundBtn)),
        sec('Деньги', 'Валюта и допустимый долг клиента',
          h('div', { class: 'set-row' }, h('label', { class: 'field' }, h('span', null, 'Валюта'), cur), h('label', { class: 'field', style: { flex: 1 } }, h('span', null, `Лимит долга, ${st.currency}`), limit)),
          h('div', { class: 'hint' }, icon('info', 16), 'Лимит — на сколько клиент может уйти в минус при оплате. Пусто или 0 — без ограничения.')),
        sec('Строгость проверки', 'Насколько похожими должны быть лицо и подпись', segs),
        h('div', { class: 'set-save' }, h('button', { class: 'btn primary', type: 'button', onclick: saveGeneral }, 'Сохранить')),
        sec('Смена PIN', st.pinFromEnv ? 'PIN задан переменной LUMEN_PIN — измените её и перезапустите сервер.' : 'После смены остальные устройства кассы выйдут из системы',
          h('div', { class: 'set-pins' }, pin0, pin1, pin2),
          h('div', { class: 'set-save' }, h('button', { class: 'btn', type: 'button', disabled: st.pinFromEnv, onclick: savePin }, icon('lock', 16), 'Сменить PIN'))),
        sec('Киоск', 'Если телефон потерян или ссылку увидел посторонний',
          h('div', { class: 'set-save', style: { justifyContent: 'flex-start' } }, h('button', { class: 'btn danger-soft', type: 'button', onclick: resetKiosk }, icon('phone', 16), 'Сбросить ссылку киоска'))),
      ),
      actions: [{ label: 'Готово', kind: 'primary', onClick: ({ close }) => close() }],
    });
  }

  /* ====================== запуск ====================== */

  async function boot() {
    state.authed = true;
    try { state.settings = (await api('GET', '/api/settings')).settings; state.currency = state.settings.currency; } catch { /* возьмём по умолчанию */ }
    mountShell();
    const hash = location.hash.slice(1);
    state.tab = TABS.some(([id]) => id === hash) ? hash : 'pos';
    renderTabs();
    await Promise.all([loadProducts().catch(() => {}), loadClients().catch(() => {})]);
    try { syncOrderFromServer((await api('GET', '/api/order')).order); } catch { /* пустой чек */ }
    renderView(true);
    if (ws) { ws.onclose = null; ws.close(); }
    connectWs();
  }

  window.addEventListener('hashchange', () => {
    const t = location.hash.slice(1);
    if (state.authed && t !== state.tab && TABS.some(([id]) => id === t)) setTab(t);
  });

  (async () => {
    try {
      const me = await fetch('/api/me', { credentials: 'same-origin' }).then((r) => r.json());
      state.currency = me.currency || state.currency;
      if (me.authed) await boot();
      else showLogin();
    } catch {
      $('#root').replaceChildren(h('div', { class: 'login' }, h('div', { class: 'card login-card' }, h('h1', null, 'Нет связи с сервером'), h('p', null, 'Запустите сервер и обновите страницу.'))));
    }
  })();
})();
