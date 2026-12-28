'use strict';
/* 對局畫面收合：道具收進一顆「道具」鈕、小地圖可以收起來；收起來的東西一定留一個寫著字的把手。
   第一局用箭頭泡泡說明在哪裡打開，之後可從選單的「畫面說明」再看一次 */
(function () {
  const RR = window.RR = window.RR || {}, $ = function (id) { return document.getElementById(id); };
  const get = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
  const B = document.body, playing = function () { return B.classList.contains('playing') && !B.classList.contains('race'); }, touch = function () { return B.classList.contains('touch'); };
  const shown = function (e) { if (!e) return false; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 4 && r.height > 4 && c.visibility !== 'hidden' && c.display !== 'none'; };
  const GAD = ['swap', 'smoke', 'bomb', 'wsw'];
  let gad = get('rr_gad') === '1', map = get('rr_map_off') !== '1';
  function draw() {
    B.classList.toggle('gadOff', !gad); B.classList.toggle('mapOff', !map);
    const g = $('gadTab'), m = $('mapTab'); g.setAttribute('aria-expanded', String(gad)); g.setAttribute('aria-label', gad ? '收起道具' : '打開道具：炸彈、煙霧、近戰、換槍'); g.querySelector('.bl').textContent = gad ? '收起' : '道具';
    m.setAttribute('aria-expanded', String(map)); m.setAttribute('aria-label', map ? '收起地圖' : '打開地圖'); m.querySelector('span').textContent = (map ? '收起' : '地圖') + (touch() ? '' : ' N'); place();
  }
  /** 地圖把手跟著小地圖走：打開時貼在下緣，收起時待在地圖原本的左上角 */
  function place() {
    const c = $('mini'), m = $('mapTab'), on = playing() && c && getComputedStyle(c).display !== 'none' && !B.classList.contains('raceMiniOn'); m.classList.toggle('hide', !on); if (!on) return;
    const r = c.getBoundingClientRect(); m.style.left = Math.round(r.left) + 'px'; m.style.top = Math.round(map ? r.bottom - 1 : r.top) + 'px';
  }
  const setMap = function (v) { map = v; set('rr_map_off', v ? '0' : '1'); if (!v) $('mini').classList.remove('big'); draw(); }, setGad = function (v) { gad = v; set('rr_gad', v ? '1' : '0'); draw(); };
  /* ---------- 說明泡泡 ---------- */
  let q = [], cur = null, to = 0;
  function stop() { clearTimeout(to); q = []; cur = null; $('coach').classList.add('hide'); }
  function next() {
    clearTimeout(to); cur = null; const c = $('coach'); if (!playing()) { stop(); return; }
    while (q.length && !shown($(q[0][0]))) q.shift(); if (!q.length) { stop(); return; }
    cur = q.shift(); $('coachT').textContent = cur[1]; $('coachN').textContent = q.length ? '下一個 ›' : '知道了'; c.classList.remove('hide'); c.style.animation = 'none'; void c.offsetWidth; c.style.animation = ''; aimAt(); to = setTimeout(next, 6500);
  }
  /** 泡泡放在目標旁邊有空位的那一側，箭頭指著它 */
  function aimAt() {
    if (!cur) return; const e = $(cur[0]); if (!shown(e)) { next(); return; }
    const c = $('coach'), t = e.getBoundingClientRect(), w = c.offsetWidth, h = c.offsetHeight, W0 = innerWidth, H0 = innerHeight, cx = t.left + t.width / 2, cy = t.top + t.height / 2;
    let s = cx > W0 * 0.62 ? 'l' : cx < W0 * 0.32 ? 'r' : cy > H0 / 2 ? 't' : 'b', x, y;
    if (s === 'l' && t.left - w - 18 < 6) s = cy > H0 / 2 ? 't' : 'b'; if (s === 'r' && t.right + w + 18 > W0 - 6) s = cy > H0 / 2 ? 't' : 'b';
    if (s === 'l') { x = t.left - w - 16; y = cy - h / 2; } else if (s === 'r') { x = t.right + 16; y = cy - h / 2; } else { x = cx - w / 2; y = s === 't' ? t.top - h - 16 : t.bottom + 16; }
    x = Math.max(6, Math.min(W0 - w - 6, x)); y = Math.max(6, Math.min(H0 - h - 6, y)); c.style.left = x + 'px'; c.style.top = y + 'px'; c.dataset.s = s;
    c.style.setProperty('--ax', Math.max(16, Math.min(w - 16, cx - x)) + 'px'); c.style.setProperty('--ay', Math.max(14, Math.min(h - 14, cy - y)) + 'px');
    const o = $('coachO'); o.style.left = t.left - 6 + 'px'; o.style.top = t.top - 6 + 'px'; o.style.width = t.width + 12 + 'px'; o.style.height = t.height + 12 + 'px'; o.style.borderRadius = getComputedStyle(e).borderRadius === '50%' ? '50%' : '14px';
  }
  function coach(full) {
    const T = touch(), a = [];
    if (T) a.push(['gadTab', gad ? '不用時點這裡收起來，畫面比較空' : '炸彈、煙霧、近戰、換槍都收在這裡，點一下打開']);
    a.push(['mapTab', T ? (map ? '地圖擋到畫面就點這裡收起，再點一次打開' : '地圖收在這裡，點一下打開') : '按 N 收起或打開地圖']);
    if (full && map) a.push(['mini', '點地圖可以放大。白色是你，黃色是回收車，紅色是怪物']);
    if (full && T) a.push(['gun', '開槍。數字是剩下的子彈，變紅就快沒了'], ['run', '按住往前衝，會消耗黃色體力'], ['jump', '跳'], ['skill', '角色技能，用完要等倒數']);
    if (full) a.push(['compass', '箭頭指向目標，跟著走就對了']);
    a.push(['hudMore', full ? '暫停、背包、離開都在這裡' : '選單裡有「畫面說明」，忘記了可以再看']); q = a; next();
  }
  RR.Fold = { coach: coach, stop: stop, toggleMap: function () { setMap(!map); }, toggleGad: function () { setGad(!gad); } };
  document.addEventListener('DOMContentLoaded', function () {
    const bind = function (id, fn) { const e = $(id); e.addEventListener('click', function (ev) { ev.stopPropagation(); fn(); if (cur && cur[0] === id) next(); }); };
    bind('gadTab', RR.Fold.toggleGad); bind('mapTab', RR.Fold.toggleMap); $('coach').addEventListener('click', next);
    $('hudTips').addEventListener('click', function () { $('hudMore').click(); setTimeout(function () { coach(true); }, 250); });
    document.addEventListener('keydown', function (e) { if (e.code === 'KeyN' && !e.repeat && playing() && !/INPUT|TEXTAREA/.test((e.target || {}).tagName || '')) RR.Fold.toggleMap(); });
    draw(); let was = false, wait = 0;
    setInterval(function () {
      const p = playing(); if (p !== was) { was = p; draw(); if (!p) stop(); wait = 0; }
      if (!p) return; place(); $('gadTab').classList.toggle('hide', !touch() || !GAD.some(function (i) { return !$(i).classList.contains('hide'); })); if (cur) aimAt();
      const busy = B.classList.contains('hudMenuOn') || !$('loadVeil').classList.contains('hide') || document.querySelector('.modal:not(.hide)') || (touch() && innerHeight > innerWidth); if (busy) { wait = 0; if (cur) stop(); return; }
      if (get('rr_coach') !== '1' && !cur && ++wait > 6) { set('rr_coach', '1'); coach(false); }
    }, 400);
  });
  if (typeof module !== 'undefined') module.exports = RR.Fold;
})();
