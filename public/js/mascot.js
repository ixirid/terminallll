/*
 * Люми — робот-хранитель света. Inline SVG + немного JS, без зависимостей.
 * API: Lumi.mount(el, {mood}) -> instance
 *   instance.setMood(name[, {side:'left'|'right'}])
 *   instance.lookAt(x, y)         // -1..1
 *   instance.lookDir('left'|'right'|'center')
 *   instance.blink() / celebrate() / sleep() / wake() / destroy()
 * Настроения: idle hello point look write think success sad sleep
 */
(function (global) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var uid = 0;
  var PAL = ['#4a5cff', '#7b6bff', '#12b76a', '#ffc233', '#38d6ff', '#ff7ab6'];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function f(n) { return Math.round(n * 100) / 100; }

  /* ---------- настроения: целевые значения параметров ---------- */
  var D = {
    aL: 12, bL: -10, aR: 12, bR: -10,          // углы рук (наружу +)
    waveR: 0, poke: 0, write: 0,               // осцилляции рук
    bob: 1, bounce: 0, dance: 0,               // парение / прыжки
    tilt: 0, headY: 0, lean: 1, gx: 0, gy: 0, turn: 0,
    open: 1, eyeS: 1, eyeY: 0, happy: 0, sleepy: 0,
    brow: 0, browT: 0, tear: 0,
    mW: 11, mC: 10, mO: 0, mY: 0, cheek: 0,
    r: 94, g: 231, b: 255, glow: 0.8, pf: 0.45, pa: 0.35, pm: 0,
    emb: 1, embA: 0.05, ef: 0.5, ring: 0.75,
    dots: 0, tablet: 0, zs: 0, part: 0,
    dart: 0, wander: 1, breath: 0.01, bf: 1.3
  };
  var KEYS = Object.keys(D);
  var MOODS = {
    idle: {},
    hello: {
      aR: 150, bR: 12, waveR: 1, tilt: -4, eyeS: 1.06, mW: 18, mC: 28, mO: 0.85,
      cheek: 0.85, glow: 1, pf: 1.1, pa: 0.5, bob: 1.2, gx: 0.1
    },
    point: {
      aR: 48, bR: -2, poke: 1, gx: 0.55, gy: 0.75, tilt: 4, mW: 12, mC: 15,
      r: 150, g: 130, b: 255, glow: 0.95, pf: 0.9, pa: 0.4, wander: 0.3
    },
    look: {
      eyeS: 1.16, mW: 8, mC: 7, lean: 1.04, wander: 0, r: 150, g: 242, b: 255,
      glow: 1, pa: 0.12, ring: 1, bob: 0.7
    },
    write: {
      aL: 30, bL: -92, aR: 32, bR: -100, write: 1, tablet: 1, gy: 0.8, tilt: 3,
      mW: 8, mC: 3, eyeS: 0.96, wander: 0.2, r: 130, g: 120, b: 255, glow: 0.85, pf: 0.6, bob: 0.7
    },
    think: {
      aL: 10, bL: -12, aR: 28, bR: -112, tilt: 7, gx: 0.2, dart: 1, mW: 6, mC: -1, mY: 1,
      dots: 1, r: 255, g: 190, b: 70, glow: 1, pf: 1.5, pa: 0.9, pm: 1, wander: 0, eyeS: 0.98
    },
    success: {
      aL: 138, bL: 18, aR: 138, bR: 18, happy: 1, open: 0, dance: 1, bounce: 20, bob: 0.3,
      mW: 19, mC: 34, mO: 1, cheek: 1, r: 18, g: 183, b: 106, glow: 1, pf: 2.6, pa: 0.4,
      part: 1, ef: 1.2, embA: 0.1, ring: 1, breath: 0.004, wander: 0
    },
    sad: {
      aL: 5, bL: -2, aR: 5, bR: -2, tilt: -7, headY: 6, gy: 0.6, open: 0.78, eyeY: 3,
      brow: 1, browT: 1, tear: 1, mW: 10, mC: -15, r: 110, g: 124, b: 180, glow: 0.3,
      pf: 0.22, pa: 0.3, bob: 0.35, ring: 0.3, emb: 0.5, wander: 0, eyeS: 0.92
    },
    sleep: {
      aL: 4, bL: -2, aR: 4, bR: -2, sleepy: 1, open: 0, tilt: 9, headY: 8, bob: 0.3,
      mW: 4, mC: 2, r: 110, g: 130, b: 200, glow: 0.22, pf: 0.2, pa: 0.5, zs: 1,
      ring: 0.22, emb: 0.45, ef: 0.22, breath: 0.03, bf: 1.25, wander: 0
    }
  };
  var SPEED = { open: 16, happy: 12, sleepy: 9, gx: 7, gy: 7, mO: 10, tablet: 6 };

  function target(name) {
    var o = {}, m = MOODS[name] || {}, i;
    for (i = 0; i < KEYS.length; i++) o[KEYS[i]] = m[KEYS[i]] !== undefined ? m[KEYS[i]] : D[KEYS[i]];
    return o;
  }

  /* ---------- разметка ---------- */
  function markup(P) {
    var u = function (n) { return 'url(#' + P + n + ')'; };
    return '' +
'<svg class="lumi-svg" xmlns="' + NS + '" viewBox="0 0 400 460" role="img" aria-label="Люми, робот-помощник" preserveAspectRatio="xMidYMid meet">' +
'<defs>' +
 '<radialGradient id="' + P + 'pearl" cx=".36" cy=".24" r=".95"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#f3f5fc"/><stop offset=".82" stop-color="#dde1f4"/><stop offset="1" stop-color="#bfc6e8"/></radialGradient>' +
 '<linearGradient id="' + P + 'pShade" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#6674d8" stop-opacity="0"/><stop offset="1" stop-color="#5663cf" stop-opacity=".32"/></linearGradient>' +
 '<linearGradient id="' + P + 'rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#4a5cff" stop-opacity=".28"/></linearGradient>' +
 '<radialGradient id="' + P + 'hl"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
 '<linearGradient id="' + P + 'scr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c3274"/><stop offset=".5" stop-color="#151a4d"/><stop offset="1" stop-color="#0a0c2a"/></linearGradient>' +
 '<radialGradient id="' + P + 'scrGlow" cx=".5" cy="1.05" r=".75"><stop offset="0" stop-color="#3fd0ff" stop-opacity=".28"/><stop offset="1" stop-color="#3fd0ff" stop-opacity="0"/></radialGradient>' +
 '<linearGradient id="' + P + 'eye" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d4fcff"/><stop offset=".4" stop-color="#6fe6ff"/><stop offset="1" stop-color="#2f9dff"/></linearGradient>' +
 '<radialGradient id="' + P + 'eyeHalo"><stop offset="0" stop-color="#4fd8ff" stop-opacity=".6"/><stop offset=".55" stop-color="#4fd8ff" stop-opacity=".18"/><stop offset="1" stop-color="#4fd8ff" stop-opacity="0"/></radialGradient>' +
 '<radialGradient id="' + P + 'cheek"><stop offset="0" stop-color="#ff8fc2" stop-opacity=".75"/><stop offset="1" stop-color="#ff8fc2" stop-opacity="0"/></radialGradient>' +
 '<linearGradient id="' + P + 'body" x1=".15" y1="0" x2=".85" y2="1"><stop offset="0" stop-color="#6e6cf8"/><stop offset=".5" stop-color="#5b57f0"/><stop offset="1" stop-color="#3b46d6"/></linearGradient>' +
 '<linearGradient id="' + P + 'bShade" x1="0" y1="0" x2="0" y2="1"><stop offset=".5" stop-color="#14186e" stop-opacity="0"/><stop offset="1" stop-color="#14186e" stop-opacity=".4"/></linearGradient>' +
 '<linearGradient id="' + P + 'neck" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#262a86"/><stop offset="1" stop-color="#3b46d6"/></linearGradient>' +
 '<linearGradient id="' + P + 'arm" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#eceffa"/><stop offset="1" stop-color="#cfd5ee"/></linearGradient>' +
 '<radialGradient id="' + P + 'hand" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#e6e9f7"/><stop offset="1" stop-color="#c7cdea"/></radialGradient>' +
 '<radialGradient id="' + P + 'joint" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#7f7cff"/><stop offset="1" stop-color="#3038b8"/></radialGradient>' +
 '<linearGradient id="' + P + 'ear" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#e4e8f7"/><stop offset="1" stop-color="#c3c9e8"/></linearGradient>' +
 '<radialGradient id="' + P + 'earIn" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="#4a56d0"/><stop offset="1" stop-color="#1c2170"/></radialGradient>' +
 '<radialGradient id="' + P + 'floor"><stop offset="0" stop-color="#3a46c8" stop-opacity=".34"/><stop offset=".6" stop-color="#3a46c8" stop-opacity=".1"/><stop offset="1" stop-color="#3a46c8" stop-opacity="0"/></radialGradient>' +
 '<radialGradient id="' + P + 'hover"><stop offset="0" stop-color="#5ee7ff" stop-opacity=".75"/><stop offset=".5" stop-color="#5ee7ff" stop-opacity=".22"/><stop offset="1" stop-color="#5ee7ff" stop-opacity="0"/></radialGradient>' +
 '<radialGradient id="' + P + 'halo"><stop id="' + P + 'h0" offset="0" stop-color="#5ee7ff" stop-opacity=".75"/><stop id="' + P + 'h1" offset="1" stop-color="#5ee7ff" stop-opacity="0"/></radialGradient>' +
 '<radialGradient id="' + P + 'bulbS" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".5" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></radialGradient>' +
 '<radialGradient id="' + P + 'emH"><stop offset="0" stop-color="#cfe0ff" stop-opacity=".85"/><stop offset=".6" stop-color="#a9b8ff" stop-opacity=".25"/><stop offset="1" stop-color="#a9b8ff" stop-opacity="0"/></radialGradient>' +
 '<linearGradient id="' + P + 'tab" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#e6e9f8"/></linearGradient>' +
 '<clipPath id="' + P + 'clip"><rect x="120" y="106" width="160" height="112" rx="52"/></clipPath>' +
'</defs>' +

/* тень на полу */
'<ellipse id="' + P + 'floorE" cx="200" cy="441" rx="84" ry="12" fill="' + u('floor') + '"/>' +

'<g id="' + P + 'root">' +
 /* подсветка-«подушка» под телом */
 '<ellipse id="' + P + 'hoverE" cx="200" cy="410" rx="62" ry="11" fill="' + u('hover') + '"/>' +

 /* тело */
 '<g id="' + P + 'body">' +
  '<path d="M128 300C128 270 160 260 200 260S272 270 272 300C272 340 262 392 200 404 138 392 128 340 128 300Z" fill="' + u('body') + '"/>' +
  '<path d="M128 300C128 270 160 260 200 260S272 270 272 300C272 340 262 392 200 404 138 392 128 340 128 300Z" fill="' + u('bShade') + '"/>' +
  '<path d="M138 296C140 276 160 266 180 264 160 280 154 330 160 372 142 350 134 320 138 296Z" fill="#fff" opacity=".2"/>' +
  '<path d="M128 300C128 270 160 260 200 260S272 270 272 300" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1.5"/>' +
  '<ellipse cx="200" cy="268" rx="46" ry="12" fill="#10135f" opacity=".28"/>' +
  /* эмблема */
  '<circle cx="200" cy="320" r="38" fill="#fff" opacity=".07"/>' +
  '<circle cx="200" cy="320" r="38" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="1.5"/>' +
  '<circle id="' + P + 'emHalo" cx="200" cy="320" r="46" fill="' + u('emH') + '" opacity=".6"/>' +
  '<g id="' + P + 'emb">' +
   '<circle cx="200" cy="320" r="22" fill="none" stroke="#fff" stroke-width="6.5"/>' +
   '<circle cx="200" cy="320" r="22" fill="none" stroke="#c9d3ff" stroke-width="1.5" opacity=".7" transform="translate(0 -.8)"/>' +
   '<circle id="' + P + 'emDot" cx="200" cy="320" r="7" fill="#5ee7ff"/>' +
   '<circle cx="198" cy="318" r="2.4" fill="#fff" opacity=".85"/>' +
  '</g>' +
  '<rect x="182" y="378" width="36" height="5" rx="2.5" fill="#fff" opacity=".22"/>' +
 '</g>' +

 /* планшет */
 '<g id="' + P + 'tabE" opacity="0">' +
  '<g transform="translate(197 373) rotate(-4)">' +
   '<rect x="-50" y="-26" width="100" height="64" rx="10" fill="#10135f" opacity=".25" transform="translate(2 5)"/>' +
   '<rect x="-50" y="-30" width="100" height="62" rx="10" fill="#2b2f8f"/>' +
   '<rect x="-46" y="-26" width="92" height="54" rx="7" fill="' + u('tab') + '"/>' +
   '<path d="M-36 16H36" stroke="#c5cae8" stroke-width="1.6" stroke-linecap="round"/>' +
   '<path d="M-38 10l5 5m0-5l-5 5" stroke="#c5cae8" stroke-width="1.6" stroke-linecap="round"/>' +
   '<path id="' + P + 'sig" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100" d="M-30 8C-27-14-21-14-19-1-17 11-11-9-6-5 0-1 1 10 7 2 11-4 15-8 19-2 23 4 27-6 34-4" fill="none" stroke="#4a5cff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' +
  '</g>' +
 '</g>' +

 /* руки */
 '<g id="' + P + 'armL">' +
  '<rect x="-11" y="-9" width="22" height="58" rx="11" fill="' + u('arm') + '"/>' +
  '<g id="' + P + 'elL" transform="translate(0 46)">' +
   '<rect x="-10" y="-9" width="20" height="52" rx="10" fill="' + u('arm') + '"/>' +
   '<circle r="11" fill="' + u('hand') + '" stroke="#5663cf" stroke-opacity=".25"/>' +
   '<circle cy="43" r="14.5" fill="' + u('hand') + '"/>' +
   '<path d="M-7 48Q0 55 7 48" fill="none" stroke="#5663cf" stroke-opacity=".3" stroke-width="1.6" stroke-linecap="round"/>' +
  '</g>' +
 '</g>' +
 '<g id="' + P + 'armR">' +
  '<rect x="-11" y="-9" width="22" height="58" rx="11" fill="' + u('arm') + '"/>' +
  '<g id="' + P + 'elR" transform="translate(0 46)">' +
   '<g id="' + P + 'pen" opacity="0"><rect x="-2.6" y="40" width="5.2" height="30" rx="2.6" fill="#2b2f8f"/><path d="M-2.6 66h5.2l-2.6 8z" fill="#5ee7ff"/></g>' +
   '<rect x="-10" y="-9" width="20" height="52" rx="10" fill="' + u('arm') + '"/>' +
   '<circle r="11" fill="' + u('hand') + '" stroke="#5663cf" stroke-opacity=".25"/>' +
   '<circle cy="43" r="14.5" fill="' + u('hand') + '"/>' +
   '<path d="M-7 48Q0 55 7 48" fill="none" stroke="#5663cf" stroke-opacity=".3" stroke-width="1.6" stroke-linecap="round"/>' +
  '</g>' +
 '</g>' +
 /* плечи */
 '<circle cx="134" cy="300" r="14" fill="' + u('joint') + '"/><circle cx="130" cy="296" r="4" fill="#fff" opacity=".35"/>' +
 '<circle cx="266" cy="300" r="14" fill="' + u('joint') + '"/><circle cx="262" cy="296" r="4" fill="#fff" opacity=".35"/>' +

 /* шея */
 '<rect x="172" y="238" width="56" height="30" rx="12" fill="' + u('neck') + '"/>' +

 /* голова */
 '<g id="' + P + 'head">' +
  /* антенна (за головой) */
  '<g id="' + P + 'ant">' +
   '<path d="M200 76C200 58 203 46 200 34" fill="none" stroke="#c4c9e6" stroke-width="4.5" stroke-linecap="round"/>' +
   '<circle id="' + P + 'haloE" cx="200" cy="28" r="36" fill="' + u('halo') + '"/>' +
   '<circle id="' + P + 'bulb" cx="200" cy="28" r="12" fill="#5ee7ff"/>' +
   '<circle cx="200" cy="28" r="12" fill="' + u('bulbS') + '"/>' +
   '<circle cx="196" cy="24" r="3.4" fill="#fff" opacity=".9"/>' +
  '</g>' +
  /* уши-наушники */
  '<g id="' + P + 'earL">' + ear(88, P) + '</g>' +
  '<g id="' + P + 'earR">' + ear(312, P) + '</g>' +
  /* оболочка */
  '<ellipse cx="200" cy="160" rx="112" ry="90" fill="#10135f" opacity=".12" transform="translate(0 5)"/>' +
  '<ellipse cx="200" cy="160" rx="112" ry="90" fill="' + u('pearl') + '"/>' +
  '<ellipse cx="200" cy="160" rx="112" ry="90" fill="' + u('pShade') + '"/>' +
  '<ellipse cx="200" cy="160" rx="109" ry="87" fill="none" stroke="' + u('rim') + '" stroke-width="3"/>' +
  '<ellipse cx="146" cy="100" rx="54" ry="20" fill="' + u('hl') + '" transform="rotate(-24 146 100)"/>' +
  '<ellipse cx="272" cy="226" rx="30" ry="9" fill="#8f9cf0" opacity=".25" transform="rotate(-24 272 226)"/>' +
  '<ellipse cx="200" cy="75" rx="11" ry="4.5" fill="#d3d8ef"/><ellipse cx="200" cy="73.6" rx="8" ry="2.6" fill="#fff" opacity=".8"/>' +
  /* экран-лицо */
  '<g id="' + P + 'scrG">' +
   '<rect x="114" y="100" width="172" height="124" rx="58" fill="#5a67d6" opacity=".16"/>' +
   '<rect x="120" y="106" width="160" height="112" rx="52" fill="' + u('scr') + '"/>' +
   '<g clip-path="' + u('clip') + '">' +
    '<rect x="120" y="106" width="160" height="112" fill="' + u('scrGlow') + '"/>' +
    '<path d="M110 150Q150 96 230 104 168 122 126 190Z" fill="#fff" opacity=".13"/>' +
    '<path d="M250 214Q270 200 284 176L290 220Z" fill="#fff" opacity=".05"/>' +
   '</g>' +
   '<rect x="120.5" y="106.5" width="159" height="111" rx="51.5" fill="none" stroke="#7de9ff" stroke-opacity=".22"/>' +
  '</g>' +
  /* содержимое лица */
  '<g id="' + P + 'face">' +
   '<ellipse id="' + P + 'chL" cx="146" cy="187" rx="14" ry="8" fill="' + u('cheek') + '" opacity="0"/>' +
   '<ellipse id="' + P + 'chR" cx="254" cy="187" rx="14" ry="8" fill="' + u('cheek') + '" opacity="0"/>' +
   eye('L', P) + eye('R', P) +
   '<path id="' + P + 'brL" d="M-13 0H13" stroke="#7de9ff" stroke-width="4.5" stroke-linecap="round" opacity="0"/>' +
   '<path id="' + P + 'brR" d="M-13 0H13" stroke="#7de9ff" stroke-width="4.5" stroke-linecap="round" opacity="0"/>' +
   '<path id="' + P + 'tear" d="M0-7C4-1 6 3 0 6 -6 3 -4-1 0-7Z" fill="#9defff" opacity="0"/>' +
   '<path id="' + P + 'mouth" d="" fill="#6fe6ff" stroke="#6fe6ff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>' +
  '</g>' +
 '</g>' +
'</g>' +

/* эффекты поверх всего */
'<g class="lumi-fx">' +
 '<g id="' + P + 'dots" opacity="0">' +
  '<circle cx="266" cy="52" r="5.5" fill="#7b6bff"/><circle cx="288" cy="52" r="5.5" fill="#7b6bff"/><circle cx="310" cy="52" r="5.5" fill="#7b6bff"/>' +
 '</g>' +
 '<g id="' + P + 'zs"></g>' +
'</g>' +
'<g class="lumi-particles" id="' + P + 'pt"></g>' +
'</svg>';
  }

  function ear(x, P) {
    return '' +
      '<rect x="' + (x - 18) + '" y="126" width="36" height="84" rx="18" fill="#10135f" opacity=".12" transform="translate(0 4)"/>' +
      '<rect x="' + (x - 18) + '" y="126" width="36" height="84" rx="18" fill="url(#' + P + 'ear)"/>' +
      '<rect x="' + (x - 17) + '" y="127" width="34" height="82" rx="17" fill="none" stroke="#fff" stroke-opacity=".8"/>' +
      '<ellipse cx="' + x + '" cy="168" rx="10" ry="27" fill="url(#' + P + 'earIn)"/>' +
      '<ellipse class="lumi-ring" cx="' + x + '" cy="168" rx="13" ry="31" fill="none" stroke="#5ee7ff" stroke-width="7" opacity=".25"/>' +
      '<ellipse class="lumi-ring" cx="' + x + '" cy="168" rx="13" ry="31" fill="none" stroke="#a5f3ff" stroke-width="2.6"/>';
  }

  function eye(s, P) {
    return '' +
      '<g id="' + P + 'eye' + s + '">' +
       '<circle r="36" fill="url(#' + P + 'eyeHalo)"/>' +
       '<g id="' + P + 'eo' + s + '">' +
        '<rect x="-13" y="-19" width="26" height="38" rx="13" fill="url(#' + P + 'eye)"/>' +
        '<ellipse cx="-4" cy="-9" rx="4.6" ry="5.6" fill="#fff" opacity=".95"/>' +
        '<circle cx="5" cy="10" r="2.2" fill="#fff" opacity=".6"/>' +
       '</g>' +
       '<path id="' + P + 'ec' + s + '" d="M-13 6Q0-18 13 6" fill="none" stroke="#8cf0ff" stroke-width="6.5" stroke-linecap="round" opacity="0"/>' +
      '</g>';
  }

  /* ---------- общий цикл ---------- */
  var instances = [];
  var raf = 0, last = 0;
  var mq = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduced() { return !!(mq && mq.matches); }

  function loop(now) {
    raf = 0;
    if (!instances.length) return;
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (!document.hidden) {
      for (var i = 0; i < instances.length; i++) if (instances[i].visible) instances[i]._frame(dt);
    }
    raf = global.requestAnimationFrame(loop);
  }
  function ensureLoop() {
    if (!raf && instances.length) { last = global.performance.now(); raf = global.requestAnimationFrame(loop); }
  }

  /* ---------- экземпляр ---------- */
  function Instance(host, opts) {
    opts = opts || {};
    var P = 'lumi' + (++uid) + '-';
    this.P = P;
    this.host = host;
    var wrap = document.createElement('div');
    wrap.innerHTML = markup(P);
    this.svg = wrap.firstChild;
    host.classList.add('lumi-host');
    host.appendChild(this.svg);
    this.els = {};
    this.mood = MOODS[opts.mood] ? opts.mood : 'idle';
    this.side = 'right';
    host.setAttribute('data-mood', this.mood);
    this.cur = target(this.mood);
    this.tgt = target(this.mood);
    this.t = Math.random() * 10;
    this.cel = 0; this.celBurst = false;
    this.ugx = 0; this.ugy = 0; this.uturn = 0;
    this.sgx = 0; this.sgy = 0; this.sturn = 0;
    this.wx = 0; this.wy = 0; this.wxT = 0; this.wyT = 0; this.wTimer = rnd(1, 3);
    this.dx = 0; this.dy = 0; this.dxT = 0; this.dyT = 0; this.dTimer = 0;
    this.blinkT = rnd(2, 4); this.blinkS = -1; this.dbl = false;
    this.lvl = 0.5; this.emitT = 0; this.zT = 0.5;
    this.visible = true;
    this.timers = [];
    this.parts = []; this.zp = [];
    this._build();
    var self = this;
    if (global.IntersectionObserver) {
      this.io = new IntersectionObserver(function (e) { self.visible = e[e.length - 1].isIntersecting; });
      this.io.observe(host);
    }
    instances.push(this);
    this._frame(0.016);
    ensureLoop();
  }

  var IP = Instance.prototype;

  IP.$ = function (n) {
    var e = this.els[n];
    if (!e) e = this.els[n] = this.svg.querySelector('#' + this.P + n);
    return e;
  };
  function setA(el, a, v) {
    if (el.__c === undefined) el.__c = {};
    if (el.__c[a] !== v) { el.__c[a] = v; el.setAttribute(a, v); }
  }

  IP._build = function () {
    var pt = this.$('pt'), i, g, s, c;
    for (i = 0; i < 30; i++) {
      g = document.createElementNS(NS, 'g');
      c = PAL[i % PAL.length];
      var k = i % 3;
      if (k === 0) s = '<circle r="' + f(rnd(2.6, 4.4)) + '" fill="' + c + '"/>';
      else if (k === 1) s = '<rect x="-4.5" y="-2.2" width="9" height="4.4" rx="1.6" fill="' + c + '"/>';
      else s = '<path d="M0-6.5Q1.2-1.2 6.5 0 1.2 1.2 0 6.5-1.2 1.2-6.5 0-1.2-1.2 0-6.5Z" fill="' + c + '"/>';
      g.innerHTML = s;
      g.setAttribute('visibility', 'hidden');
      pt.appendChild(g);
      this.parts.push({ el: g, on: false, x: 0, y: 0, vx: 0, vy: 0, r: 0, vr: 0, life: 0, max: 1 });
    }
    var zs = this.$('zs');
    for (i = 0; i < 3; i++) {
      g = document.createElementNS(NS, 'g');
      g.innerHTML = '<path d="M-6-6H6L-6 6H6" fill="none" stroke="#8c8fe8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
      g.setAttribute('opacity', '0');
      zs.appendChild(g);
      this.zp.push({ el: g, on: false, age: 0 });
    }
    this.rings = this.svg.querySelectorAll('.lumi-ring');
  };

  IP._retarget = function () {
    var name = this.cel > 0 ? 'success' : this.mood;
    this.tgt = target(name);
    if (name === 'point' && this.side === 'left') { this.tgt.aL = this.tgt.aR; this.tgt.bL = this.tgt.bR; this.tgt.aR = 12; this.tgt.bR = -10; this.tgt.gx = -this.tgt.gx; }
  };

  IP.setMood = function (name, o) {
    if (!MOODS[name]) { if (global.console) console.warn('Lumi: unknown mood ' + name); name = 'idle'; }
    this.side = (o && o.side) || 'right';
    this.mood = name;
    this.host.setAttribute('data-mood', name);
    this._wakeTok = 0;
    this._retarget();
    return this;
  };
  IP.lookAt = function (x, y) {
    this.ugx = clamp(+x || 0, -1, 1); this.ugy = clamp(+y || 0, -1, 1);
    this.uturn = this.ugx * 0.45;
    return this;
  };
  IP.lookDir = function (d) {
    if (d === 'left') { this.ugx = -1; this.uturn = -1; }
    else if (d === 'right') { this.ugx = 1; this.uturn = 1; }
    else { this.ugx = 0; this.uturn = 0; }
    this.ugy = 0;
    return this;
  };
  IP.blink = function () { this.blinkS = 0; return this; };
  IP.celebrate = function () {
    this.cel = 1.5; this._retarget(); this._burst(26);
    return this;
  };
  IP.sleep = function () { return this.setMood('sleep'); };
  IP.wake = function () {
    var self = this, tok = (this._wakeTok = Math.random() + 1);
    this.setMood('hello');
    this._wakeTok = tok;
    var id = setTimeout(function () { if (self._wakeTok === tok) self.setMood('idle'); }, 1500);
    this.timers.push(id);
    return this;
  };
  IP.destroy = function () {
    var i = instances.indexOf(this);
    if (i >= 0) instances.splice(i, 1);
    if (this.io) this.io.disconnect();
    this.timers.forEach(clearTimeout);
    if (this.svg.parentNode) this.svg.parentNode.removeChild(this.svg);
    this.host.classList.remove('lumi-host');
    this.host.removeAttribute('data-mood');
    this.dead = true;
  };

  IP._burst = function (n) {
    if (reduced()) return;
    for (var i = 0; i < n; i++) {
      var p = this._free(); if (!p) return;
      var a = rnd(-Math.PI * 0.95, -Math.PI * 0.05), sp = rnd(110, 280);
      this._spawn(p, 200 + rnd(-40, 40), 150 + rnd(-30, 30), Math.cos(a) * sp, Math.sin(a) * sp);
    }
  };
  IP._free = function () {
    for (var i = 0; i < this.parts.length; i++) if (!this.parts[i].on) return this.parts[i];
    return null;
  };
  IP._spawn = function (p, x, y, vx, vy) {
    p.on = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.r = rnd(0, 360); p.vr = rnd(-420, 420); p.life = 0; p.max = rnd(1.3, 2.2);
    p.el.setAttribute('visibility', 'visible');
  };

  /* ---------- кадр ---------- */
  IP._frame = function (dt) {
    var c = this.cur, m = this.tgt, i, k, rm = reduced();
    this.t += dt;
    var t = this.t;
    if (this.cel > 0) { this.cel -= dt; if (this.cel <= 0) { this.cel = 0; this._retarget(); } }

    for (i = 0; i < KEYS.length; i++) {
      k = KEYS[i];
      c[k] += (m[k] - c[k]) * (1 - Math.exp(-dt * (SPEED[k] || 7)));
    }
    var amp = rm ? 0.2 : 1;
    var sk = 1 - Math.exp(-dt * 7);

    /* взгляд */
    this.sgx += (this.ugx - this.sgx) * sk; this.sgy += (this.ugy - this.sgy) * sk;
    this.sturn += (this.uturn - this.sturn) * (1 - Math.exp(-dt * 5));
    this.wTimer -= dt;
    if (this.wTimer <= 0) { this.wTimer = rnd(1.8, 4); this.wxT = rnd(-0.3, 0.3); this.wyT = rnd(-0.2, 0.15); }
    this.wx += (this.wxT - this.wx) * (1 - Math.exp(-dt * 4));
    this.wy += (this.wyT - this.wy) * (1 - Math.exp(-dt * 4));
    this.dTimer -= dt;
    if (this.dTimer <= 0) { this.dTimer = rnd(0.45, 1); this.dxT = rnd(-0.9, 0.9); this.dyT = rnd(-0.6, 0.3); }
    this.dx += (this.dxT - this.dx) * (1 - Math.exp(-dt * 14));
    this.dy += (this.dyT - this.dy) * (1 - Math.exp(-dt * 14));
    var dart = rm ? 0 : c.dart, wan = rm ? 0 : c.wander;
    var gx = clamp(c.gx + this.sgx + this.wx * wan + this.dx * dart, -1, 1);
    var gy = clamp(c.gy + this.sgy + this.wy * wan + this.dy * dart, -1, 1);
    var turn = clamp(c.turn + this.sturn, -1, 1);

    /* моргание */
    this.blinkT -= dt;
    if (this.blinkT <= 0 && this.blinkS < 0) {
      this.blinkS = 0;
      this.dbl = Math.random() < 0.15;
      this.blinkT = rnd(3, 6);
    }
    var clos = 0;
    if (this.blinkS >= 0) {
      this.blinkS += dt;
      var bl = 0.17;
      if (this.blinkS >= bl) { if (this.dbl) { this.dbl = false; this.blinkS = 0; } else this.blinkS = -1; }
      if (this.blinkS >= 0) clos = Math.sin(Math.PI * this.blinkS / bl);
    }

    /* парение */
    var bob = Math.sin(t * 1.6) * 5 * c.bob * amp;
    var u = t * 4.2, hop = Math.abs(Math.sin(u));
    var bounce = rm ? 0 : -hop * c.bounce;
    var sway = rm ? 0 : Math.cos(u) * c.dance;
    var h = bob + bounce;
    var squash = rm ? 0 : c.dance * Math.max(0, 1 - hop * 6) * 0.05;
    setA(this.$('root'), 'transform', 'translate(0 ' + f(h) + ') rotate(' + f(sway * 3) + ' 200 405)');
    var fl = this.$('floorE'), fs = clamp(1 + h / 90, 0.6, 1.1);
    setA(fl, 'transform', 'translate(200 441) scale(' + f(fs) + ' ' + f(fs) + ') translate(-200 -441)');
    setA(fl, 'opacity', f(clamp(fs, 0, 1)));

    /* тело: дыхание */
    var br = Math.sin(t * c.bf) * c.breath;
    var sy = 1 + br - squash, sx = 1 - br * 0.6 + squash * 0.8;
    setA(this.$('body'), 'transform', 'translate(200 405) scale(' + f(sx) + ' ' + f(sy) + ') translate(-200 -405)');
    var hv = this.lvl;

    /* голова */
    var tilt = c.tilt + sway * 7 + Math.sin(t * 0.7) * 1.2 * amp;
    var hy = c.headY + Math.sin(t * 1.6 - 0.7) * 1.6 * amp + Math.sin(t * c.bf) * c.breath * 80 * (c.sleepy) ;
    var hx = turn * 7 + gx * 3;
    setA(this.$('head'), 'transform', 'translate(' + f(hx) + ' ' + f(hy + gy * 2) + ') rotate(' + f(tilt) + ' 200 245) translate(200 160) scale(' + f(c.lean) + ') translate(-200 -160)');
    var ant = Math.sin(t * 2.1 + 1) * 3 * amp - tilt * 0.4 - sway * 4 + (bounce * 0.15);
    setA(this.$('ant'), 'transform', 'rotate(' + f(ant) + ' 200 76)');

    /* уши (объём при повороте) */
    var tt = Math.abs(turn) * 0.2;
    var eLx = 88, eRx = 312;
    setA(this.$('earL'), 'transform', 'translate(' + eLx + ' 168) scale(' + f(1 - turn * 0.2) + ' 1) translate(-' + eLx + ' -168)');
    setA(this.$('earR'), 'transform', 'translate(' + eRx + ' 168) scale(' + f(1 + turn * 0.2) + ' 1) translate(-' + eRx + ' -168)');
    tt = 0;

    /* экран и лицо */
    var scx = turn * 8 + gx * 2;
    setA(this.$('scrG'), 'transform', 'translate(' + f(scx) + ' 0)');
    var fcx = turn * 16 + gx * 3, fsx = 1 - Math.abs(turn) * 0.08;
    var fcy = gy * 2;
    setA(this.$('face'), 'transform', 'translate(' + f(200 + fcx) + ' ' + f(160 + fcy) + ') scale(' + f(fsx) + ' 1) translate(-200 -160)');

    var closed = clamp(Math.max(c.happy, c.sleepy), 0, 1);
    var openE = Math.max(0.05, c.open * (1 - clos * 0.95));
    var ey = 160 + c.eyeY + gy * 7;
    var ctrl = -18 * c.happy + 12 * c.sleepy, endY = 6 * c.happy - 2 * c.sleepy;
    var sides = ['L', 'R'];
    for (i = 0; i < 2; i++) {
      var sd = i === 0 ? -1 : 1, S = sides[i];
      var ex = 200 + sd * 31 + gx * 11;
      setA(this.$('eye' + S), 'transform', 'translate(' + f(ex) + ' ' + f(ey) + ') scale(' + f(c.eyeS) + ')');
      setA(this.$('eo' + S), 'transform', 'scale(1 ' + f(openE) + ')');
      setA(this.$('eo' + S), 'opacity', f(1 - closed));
      var ecp = this.$('ec' + S);
      setA(ecp, 'd', 'M-13 ' + f(endY) + 'Q0 ' + f(ctrl) + ' 13 ' + f(endY));
      setA(ecp, 'opacity', f(closed));
      /* брови */
      var br2 = this.$('br' + S);
      setA(br2, 'transform', 'translate(' + f(ex) + ' ' + f(ey - 32 - c.eyeS * 3 + (1 - c.brow) * 4) + ') rotate(' + f(sd * 16 * c.browT) + ')');
      setA(br2, 'opacity', f(c.brow * 0.85));
    }
    /* щёки */
    setA(this.$('chL'), 'opacity', f(c.cheek));
    setA(this.$('chR'), 'opacity', f(c.cheek));
    /* слеза */
    var tp = (t * 0.55) % 1;
    setA(this.$('tear'), 'transform', 'translate(' + f(200 - 44 + gx * 8) + ' ' + f(ey + 22 + tp * 20) + ')');
    setA(this.$('tear'), 'opacity', f(c.tear * Math.sin(Math.PI * tp) * 0.9));
    /* рот */
    var w = c.mW, cc = c.mC, mo = c.mO;
    var my = 198 + c.mY * Math.sin(t * 2.4) * 1.2 + gy * 2 - 2;
    var mxo = c.mY * Math.sin(t * 1.3) * 3;
    setA(this.$('mouth'), 'transform', 'translate(' + f(200 + mxo + gx * 3) + ' ' + f(my) + ')');
    setA(this.$('mouth'), 'd', 'M' + f(-w) + ' 0Q0 ' + f(cc * (1 - mo * 0.8)) + ' ' + f(w) + ' 0Q0 ' + f(cc * (1 + mo * 0.3)) + ' ' + f(-w) + ' 0Z');

    /* лампочка */
    var s = Math.sin(t * c.pf * 6.2832);
    var pulse = (0.5 + 0.5 * s) * (1 - c.pm) + (s > 0.1 ? 1 : 0.05) * c.pm;
    var lv = c.glow * (1 - c.pa + c.pa * pulse);
    this.lvl = lv;
    var col = 'rgb(' + (c.r | 0) + ',' + (c.g | 0) + ',' + (c.b | 0) + ')';
    setA(this.$('bulb'), 'fill', col);
    setA(this.$('bulb'), 'opacity', f(0.55 + 0.45 * lv));
    setA(this.$('h0'), 'stop-color', col);
    setA(this.$('h1'), 'stop-color', col);
    setA(this.$('haloE'), 'opacity', f(lv));
    setA(this.$('haloE'), 'transform', 'translate(200 28) scale(' + f(0.85 + 0.3 * lv) + ') translate(-200 -28)');
    setA(this.$('emDot'), 'fill', col);
    var ro = f(c.ring * (0.78 + 0.22 * pulse));
    for (i = 0; i < this.rings.length; i++) setA(this.rings[i], 'opacity', i % 2 ? ro : f(ro * 0.33));
    /* эмблема */
    var es = Math.sin(t * c.ef * 6.2832);
    setA(this.$('emb'), 'transform', 'translate(200 320) scale(' + f(1 + c.embA * es) + ') translate(-200 -320)');
    setA(this.$('emHalo'), 'opacity', f(c.emb * (0.55 + 0.4 * es)));
    setA(this.$('emb'), 'opacity', f(0.5 + 0.5 * c.emb));
    setA(this.$('hoverE'), 'opacity', f(0.35 + 0.65 * c.glow * (0.8 + 0.2 * pulse)));

    /* руки */
    var flut = rm ? 0 : Math.sin(u * 2) * 8 * c.dance;
    var wv = Math.sin(t * 9.5) * c.waveR * amp;
    var aL = c.aL + flut + Math.sin(t * 1.3) * 2 * amp;
    var bL = c.bL + Math.sin(t * 1.3 + 1) * 2 * amp;
    var aR = c.aR - flut + wv * 5 + Math.sin(t * 2.2) * 4 * c.poke * amp + Math.sin(t * 3.2) * 2 * c.write * amp + Math.sin(t * 1.3 + 2) * 2 * amp;
    var bR = c.bR + wv * 30 + Math.sin(t * 14) * 2.5 * c.write * amp + Math.sin(t * 1.3 + 3) * 2 * amp;
    setA(this.$('armL'), 'transform', 'translate(134 300) rotate(' + f(aL) + ')');
    setA(this.$('elL'), 'transform', 'translate(0 46) rotate(' + f(bL) + ')');
    setA(this.$('armR'), 'transform', 'translate(266 300) rotate(' + f(-aR) + ')');
    setA(this.$('elR'), 'transform', 'translate(0 46) rotate(' + f(-bR) + ')');

    /* планшет и подпись */
    var tb = c.tablet;
    setA(this.$('tabE'), 'opacity', f(clamp(tb * 1.2, 0, 1)));
    setA(this.$('pen'), 'opacity', f(clamp(tb * 1.2, 0, 1)));
    var wp = rm ? 1.1 : (t * 0.33) % 1.4;
    setA(this.$('sig'), 'stroke-dashoffset', f(100 - clamp(wp, 0, 1) * 100));
    setA(this.$('sig'), 'opacity', f(wp > 1.2 ? 1 - (wp - 1.2) / 0.2 : 1));

    /* «...» мысли */
    setA(this.$('dots'), 'opacity', f(c.dots));
    if (c.dots > 0.02) {
      var dts = this.$('dots').children;
      for (i = 0; i < 3; i++) {
        var ph = Math.max(0, Math.sin(t * 4 - i * 0.9));
        setA(dts[i], 'transform', 'translate(0 ' + f(-ph * 6) + ')');
        setA(dts[i], 'opacity', f(0.3 + 0.7 * ph));
      }
    }

    /* z */
    if (!rm) {
      this.zT -= dt;
      if (m.zs > 0.5 && this.zT <= 0) {
        this.zT = 1.5;
        for (i = 0; i < 3; i++) if (!this.zp[i].on) { this.zp[i].on = true; this.zp[i].age = 0; break; }
      }
      for (i = 0; i < 3; i++) {
        var z = this.zp[i]; if (!z.on) continue;
        z.age += dt;
        var q = z.age / 3.2;
        if (q >= 1) { z.on = false; setA(z.el, 'opacity', '0'); continue; }
        setA(z.el, 'transform', 'translate(' + f(278 + q * 40 + Math.sin(q * 6) * 4) + ' ' + f(92 - q * 62) + ') scale(' + f(0.6 + q * 0.9) + ')');
        setA(z.el, 'opacity', f(Math.sin(Math.PI * q) * 0.95));
      }
    }

    /* частицы */
    if (!rm && m.part > 0.5) {
      this.emitT -= dt;
      while (this.emitT <= 0) {
        this.emitT += 0.08;
        var p = this._free(); if (!p) break;
        var side = Math.random() < 0.5 ? -1 : 1;
        this._spawn(p, 200 + side * rnd(70, 150), rnd(90, 260), side * rnd(10, 60), -rnd(70, 170));
      }
    }
    for (i = 0; i < this.parts.length; i++) {
      var q2 = this.parts[i]; if (!q2.on) continue;
      q2.life += dt;
      if (q2.life >= q2.max) { q2.on = false; q2.el.setAttribute('visibility', 'hidden'); continue; }
      q2.vy += 230 * dt; q2.vx *= (1 - 0.6 * dt);
      q2.x += q2.vx * dt; q2.y += q2.vy * dt; q2.r += q2.vr * dt;
      var fr = q2.life / q2.max;
      q2.el.setAttribute('transform', 'translate(' + f(q2.x) + ' ' + f(q2.y) + ') rotate(' + f(q2.r) + ') scale(' + f(1 - fr * 0.3) + ')');
      q2.el.setAttribute('opacity', fr > 0.65 ? f(1 - (fr - 0.65) / 0.35) : '1');
    }
  };

  global.Lumi = {
    moods: Object.keys(MOODS),
    mount: function (el, opts) {
      if (typeof el === 'string') el = document.querySelector(el);
      if (!el) throw new Error('Lumi.mount: container not found');
      return new Instance(el, opts);
    }
  };
})(window);
