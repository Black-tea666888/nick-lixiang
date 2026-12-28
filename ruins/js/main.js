/* 流程：登入 → 選單 → 大廳 → 遊戲 → 結算；以及房主迴圈、訊息分派、聊天 */
(function () {
'use strict';
const RR = window.RR, W = RR.World, Net = RR.Net, Voice = RR.Voice, Sfx = RR.Sfx, Auth = RR.Auth, Game = RR.Game;
const $ = function (id) { return document.getElementById(id); };
const CSSCOL = ['#ffb84a', '#6ecbff', '#c79bff', '#ff7eb6'];
// 每次更新改這裡：版本號變了，主頁就會跳出一次更新提醒（記在 rr_upd_seen）
const UPD = { v: 'v643', items: ['畫面更空：炸彈、煙霧、近戰、換槍收進「道具」鈕', '地圖縮小，擋到就按「收起」', '第一次開局有箭頭教你在哪裡打開', '選單多了「畫面說明」，隨時可以再看'] };
const SCREENS = ['scrWhack', 'scrMine', 'scrBj', 'scr2048', 'scrOrb', 'scrMj', 'scrLogin', 'scrMenu', 'scrPick', 'scrWheel', 'scrLobby', 'scrResult', 'scrMap', 'scrShop', 'scrClan', 'scrMarket', 'scrLevel', 'scrCard', 'scrHub', 'scrChess', 'scrPlat', 'scrMarble', 'scrXq', 'scrRummi', 'scrGomoku', 'scrC4', 'scrFlight', 'scrPachi', 'scrKangle'];
// 角色資料：技能名、技能說明、屬性
const CINFO = [
  ['鼓舞', '6 公尺內隊友移動加速 5 秒', '均衡型'],
  ['護盾', '4 秒內不會被怪物抓到', '攻擊力高（一下 65）'],
  ['月光波', '7 公尺內怪物暫停 3 秒', '移動速度 +5%'],
  ['潛行', '6 秒內怪物較難發現你', '移動速度 +10%'],
  ['加血', '回復 35 點生命', '揮擊速度較快'],
  ['隱身', '4 秒內怪物看不到你', '平常就較不容易被怪物發現'],
  ['咆哮', '6 公尺內怪物嚇呆 2.5 秒', '移動速度 −3%'],
  ['瞬移', '往前瞬間移動 6 公尺', '體力回復 +15%']
];

const S = { mode: null, pvp: true, map: 0, sim: null, myId: null, hostId: null, roster: [], timers: [], lastHost: 0, seen: {}, tickN: 0, lastTick: 0, chatRate: {}, flags: {} };

function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
/* ---------- 自製下拉選單 ----------
 * 原生 <select> 的選單是手機系統畫的，每台裝置長得不一樣。這裡把畫面上所有 <select> 換成遊戲風格的按鈕＋選單面板；
 * 原本的 <select> 留著（隱藏）負責存值與觸發 change，所以其他程式不用改。之後新加的 <select> 也會自動換掉。 */
const SEL_PROTO = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
const SEL_IDX = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
function fancySelect(sel) {
  if (sel.dataset.fancy) return; sel.dataset.fancy = '1';
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'fsel';
  if (sel.getAttribute('aria-label')) btn.setAttribute('aria-label', sel.getAttribute('aria-label'));
  btn.setAttribute('aria-haspopup', 'listbox');
  const label = function () { const o = sel.options[SEL_IDX.get.call(sel)]; btn.textContent = o ? o.textContent : ''; };
  Object.defineProperty(sel, 'value', { configurable: true, get: function () { return SEL_PROTO.get.call(sel); }, set: function (v) { SEL_PROTO.set.call(sel, v); label(); } });
  Object.defineProperty(sel, 'selectedIndex', { configurable: true, get: function () { return SEL_IDX.get.call(sel); }, set: function (v) { SEL_IDX.set.call(sel, v); label(); } });
  new MutationObserver(label).observe(sel, { childList: true, subtree: true, characterData: true });
  btn.addEventListener('click', function () {
    const ov = document.createElement('div'); ov.className = 'fselOv';
    const panel = document.createElement('div'); panel.className = 'fselPanel'; panel.setAttribute('role', 'listbox'); ov.appendChild(panel);
    Array.prototype.forEach.call(sel.options, function (o, i) {
      const it = document.createElement('button'); it.type = 'button'; it.className = 'fselItem' + (i === SEL_IDX.get.call(sel) ? ' on' : ''); it.setAttribute('role', 'option');
      it.textContent = o.textContent; it.disabled = o.disabled;
      it.addEventListener('click', function () { ov.remove(); if (i === SEL_IDX.get.call(sel)) return; SEL_IDX.set.call(sel, i); label(); sel.dispatchEvent(new Event('change', { bubbles: true })); sel.dispatchEvent(new Event('input', { bubbles: true })); });
      panel.appendChild(it);
    });
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    document.body.appendChild(ov);
    const cur = panel.querySelector('.on'); if (cur) cur.scrollIntoView({ block: 'center' }); (cur || panel.firstChild || panel).focus && (cur || panel.firstChild).focus();
  });
  sel.classList.add('fselNative'); sel.insertAdjacentElement('afterend', btn); label();
}
function fancyAll(root) { Array.prototype.forEach.call((root || document).querySelectorAll('select'), fancySelect); }
new MutationObserver(function (list) { list.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType !== 1) return; if (n.tagName === 'SELECT') fancySelect(n); else if (n.querySelectorAll) fancyAll(n); }); }); }).observe(document.documentElement, { childList: true, subtree: true });
document.addEventListener('DOMContentLoaded', function () { fancyAll(); }); fancyAll();
function lsSet(k, v) { const same = ls(k) === String(v); try { localStorage.setItem(k, v); } catch (e) {} if (!same && RR.Cloud) RR.Cloud.localChanged(k); }
let showMapName = function () {};
// 進首頁後趁空檔先把選單卡片的圖抓好，點進去就不會一張一張跳出來（開省流量時不抓）
setTimeout(function () {
  const cn = navigator.connection; if (cn && (cn.saveData || /2g/.test(cn.effectiveType || ''))) return;
  const l = ['solo', 'hunt', 'escape', 'relic', 'td', 'br'].map(function (m) { return 'img/mode-' + m + '.webp'; }).concat(['ar', 'race', 'marble', 'plat', 'pachi', 'kangle', 'card', 'mj', 'bj', 'rummi', 'g2048', 'orb', 'mine', 'chess', 'xq', 'gomoku', 'c4', 'flight', 'whack'].map(function (m) { return 'img/cas-' + m + '-s.webp'; }), ['img/map-' + myMap() + '.webp', 'img/hero-' + (myLook().c | 0) % 8 + '.webp']);
  const next = function () { const u = l.shift(); if (!u) return; const im = new Image(); im.onload = im.onerror = function () { (window.requestIdleCallback || setTimeout)(next); }; im.src = u; }; next();
}, 3500);
$('scrHub').addEventListener('click', function (e) { if (!e.target.closest('button, a, input')) Game.hubTap(e.clientX, e.clientY); });
// 小遊戲底部的玩法說明：前兩次整段顯示，之後收成一顆「?」，點了再展開
function helpFold(id) {
  const e = $(id) && $(id).querySelector('.cc > .ccEmpty'); if (!e || e.querySelector('[id]') || e.id) return;
  const n = (parseInt(ls('rr_hp_' + id) || '0', 10) || 0) + 1; lsSet('rr_hp_' + id, String(Math.min(n, 9)));
  e.classList.toggle('fold1', n > 2);
  if (!e._hf) { e._hf = 1; e.setAttribute('role', 'button'); e.addEventListener('click', function () { e.classList.toggle('fold1'); }); }
}
function show(id) { { const q = $(id); if (q && q.classList.contains('hide')) helpFold(id); } if (RR.MiniBg) RR.MiniBg.screen(id);
  { const rg = Object.keys(recScr()).find(function (k) { return recScr()[k] === id; }); if (rg) setTimeout(function () { recBadge(rg); }, 0); }
  { const cf = $('clearFx'); if (cf && !cf.classList.contains('hide') && !show.keepFx) { cf.classList.add('hide'); clearTimeout(matchBanner.t); } const dc = $('dailyCard'); if (dc && id !== 'scrHub' && id !== 'scrMenu') dc.classList.remove('show'); }   // 換頁時收掉上一頁的通知
  const tgt = $(id), wasHid = tgt && tgt.classList.contains('hide'); SCREENS.forEach(function (s) { $(s).classList.toggle('hide', s !== id); }); if (wasHid) scrAnim(tgt); $('mailBtn').classList.toggle('hide', id !== 'scrHub'); $('hardReset').classList.toggle('hide', id !== 'scrLogin' && id !== 'scrHub'); bannerHide(); const rh = document.getElementById('raceHud'); if (rh) rh.classList.add('hide'); if (id === 'scrHub') { hubCounts(); hubMe(); hubMeWatch(); hubRecentDraw(); } }
/** 回到大廳：先離開所有休閒模式的在玩紀錄，再更新卡片上的人數 */
function pres(m, on) { if (RR.Cloud) RR.Cloud.presence(m, on); }
function scrAnim(el) {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.classList.add('scrIn');   // 畫面剛從隱藏變成顯示，動畫本來就會從頭播，不必逼瀏覽器先排一次版
  const lv = function (e) { return e.id === 'scrHub' || e.id === 'scrLogin' ? 0 : e.id === 'scrMenu' ? 1 : 2; }, d = lv(el); el.classList.toggle('scrBack', d < (scrAnim.lv || 0)); scrAnim.lv = d;   // 往裡面走：畫面從深處迎上來；往回走：反過來
  clearTimeout(el._scrT); el._scrT = setTimeout(function () { el.classList.remove('scrIn', 'scrBack'); }, 760);
}
// 首頁主視覺：預先畫好的隊伍合照，自己選的角色站中間（img/squad-角色.webp，由 Game.poster 產生）
let hubPc = -1;
let hubLk = null, hubLkT = 0;
RR.hubLook = function () {   // 每 0.3 秒重讀一次就夠
  const t = Date.now(); if (hubLk && t - hubLkT < 300) return hubLk; hubLkT = t;
  const l = myLook(), b = String(prog().arBuddy || '').split(':'); return (hubLk = { c: l.c, h: l.h, o: l.o, w: l.w, gun: l.gun, pet: l.pet, buddy: b.length === 2 ? [b[0] | 0, b[1] | 0] : null });
};
function hubPoster() {
  const c = (myLook().c | 0) % 8, br = $('hubBrand'); if (!br || hubPc === c) return; hubPc = c;
  const im = new Image(); im.className = 'hubSquad'; im.alt = ''; im.onload = function () { if (hubPc !== c) return; const o = br.querySelector('.hubSquad'); if (o) o.remove(); br.appendChild(im); }; im.src = 'img/squad-' + c + '.webp';
}
function hubMe() {
  const br = $('hubBrand'), ka = document.querySelector('#scrLogin .keyArt');
  if (br && ka && !br.querySelector('svg')) {
    const c = ka.cloneNode(true);
    c.removeAttribute('class'); c.setAttribute('aria-hidden', 'true'); c.removeAttribute('role');
    c.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    c.innerHTML = c.innerHTML.replace(/kaHz/g, 'hbHz');
    br.insertBefore(c, br.firstChild);
  }
  hubPoster();
  const nk = $('nick'), av = $('avatar');
  $('hubName').textContent = (nk && nk.value.trim()) || '玩家';
  const lv = $('lvTag') ? $('lvTag').textContent.trim() : '1'; $('hubLv').textContent = /^\d/.test(lv) ? 'Lv.' + lv : lv;
  $('hubCoin').textContent = $('coinTag') ? $('coinTag').textContent : '0';
  if (av) { const cs = getComputedStyle(av); $('hubAv').style.background = cs.backgroundColor; $('hubAv').textContent = av.textContent; }
}
function hubMeWatch() {
  if (hubMeWatch.on || typeof MutationObserver === 'undefined') return; hubMeWatch.on = true;
  const mo = new MutationObserver(function () { if (!$('scrHub').classList.contains('hide')) hubMe(); });
  ['coinTag', 'lvTag', 'avatar'].forEach(function (id) { const el = $(id); if (el) mo.observe(el, { childList: true, characterData: true, subtree: true, attributes: true }); });
}
function hubCounts() {
  if (!RR.Cloud) return;
  ['marble', 'plat', 'chess'].forEach(function (m) { pres(m, false); });
  RR.Cloud.modeCounts(function (e, c) {
    ['marble', 'plat', 'chess'].forEach(function (m) {
      const el = document.querySelector('[data-pc="' + m + '"]');
      if (el) el.textContent = e ? '' : '在玩 ' + (c[m] | 0) + ' 人';
    });
  });
}   // 離開遊戲畫面時一起收起賽車計時
let sayDone = null, askYes = null;
// 裝置不支援 3D（沒有 WebGL）：選單、社群和小遊戲照常可用，只擋下要 3D 畫面的主模式與賽車
let no3D = false;
function need3D() { if (!no3D) return true; say('這台裝置無法顯示 3D 畫面（需要 WebGL），這個模式暫時不能玩；小遊戲可以照常玩。'); return false; }
// 訊息排隊：同時只顯示一則；地區選擇等視窗開著時先等它關掉，不會好幾個彈窗疊在一起
const sayQ = [];
function sayBlocked() { const r = $('regionAsk'); return !$('msg').classList.contains('hide') || (r && !r.classList.contains('hide')); }
function sayShow(text, done) { $('msgText').textContent = text; $('msg').classList.remove('hide'); sayDone = done || null; }
function sayPump() { if (!sayQ.length) return; if (sayBlocked()) { setTimeout(sayPump, 400); return; } const m = sayQ.shift(); sayShow(m[0], m[1]); }
function say(text, done) { if (sayBlocked()) { sayQ.push([text, done]); setTimeout(sayPump, 400); return; } sayShow(text, done); }
function ask(text, onYes) { $('askText').textContent = text; askYes = onYes; $('askDlg').classList.remove('hide'); }
function busy(on, text) { $('busyText').textContent = text || '請稍候…'; $('busy').classList.toggle('hide', !on); if (!on) $('busyCancel').classList.add('hide'); }
// 配對伺服器（Render 免費方案閒置 15 分鐘會休眠，喚醒要 30～60 秒）：開遊戲就先叫醒，連線失敗時自動重試並判斷原因
function peerBase() { const k = RR.CONFIG && RR.CONFIG.peer; if (!k || !k.host) return null; return (k.secure === false ? 'http://' : 'https://') + k.host + (k.port && k.port !== 443 && k.port !== 80 ? ':' + k.port : ''); }
function serverCheck(cb) {
  const b = peerBase(); if (!b || !window.fetch) { cb('unknown'); return; }
  let done = false; const t = setTimeout(function () { if (!done) { done = true; cb('down'); } }, 8000);
  fetch(b + '/relay-health', { cache: 'no-store' }).then(function (r) {
    if (done) return; done = true; clearTimeout(t);
    if (r.status === 404) { cb('old'); return; }
    return r.json().then(function (j) { cb(j && j.ok ? 'ok' : 'old'); }, function () { cb('old'); });
  }, function () { if (!done) { done = true; clearTimeout(t); cb('down'); } });
}
function wakeServer() { serverCheck(function () {}); }
const NO_RETRY = { 'peer-unavailable': 1, 'full': 1, 'browser-incompatible': 1 };
let netCancel = false;
function connectRetry(label, attempt, ok) {
  const t0 = Date.now(); netCancel = false;
  const go = function () {
    attempt(function (err, a, b) {
      if (netCancel) return;
      if (!err) { busy(false); ok(a, b); return; }
      const waited = Math.round((Date.now() - t0) / 1000);
      if (NO_RETRY[err.type] || waited > 75) {
        serverCheck(function (st) {
          busy(false);
          if (NO_RETRY[err.type]) say(netErr(err));
          else if (st === 'old') say('配對伺服器是舊版本，沒有「中繼」功能，所以手機之間常常連不上。請到 Render 後台的 nick-lixiang 服務按「Manual Deploy → Deploy latest commit」（分支 main），等 2～3 分鐘再試。');
          else if (st === 'down') say('配對伺服器一直沒有回應（' + waited + ' 秒）。可能還在喚醒或暫時故障，請稍後再試；也可以先玩單人。');
          else say(netErr(err));
        });
        return;
      }
      $('busyCancel').classList.remove('hide');
      busy(true, label + ' 伺服器喚醒中…已等 ' + waited + ' 秒（免費伺服器閒置會休眠，最多約 1 分鐘）');
      $('busyCancel').classList.remove('hide');
      setTimeout(function () { if (!netCancel) go(); }, 2500);
    });
  };
  busy(true, label); go();
}
function cleanName(n) { return String(n || '').replace(/\s+/g, ' ').trim().slice(0, 12) || '玩家'; }
function myName() { const u = Auth.user(); return cleanName(u ? u.name : '玩家'); }
/* ---------- 配件與寶石 ---------- */
const ACC_COST = [0, 80, 120, 100, 150, 100, 200];
function myEquip(p) {
  let a = []; try { a = JSON.parse(ls('rr_eq') || '[]'); } catch (e) {}
  return (Array.isArray(a) ? a : []).filter(function (v, i, arr) { return p.acc.indexOf(v) >= 0 && arr.indexOf(v) === i; }).slice(0, 2);
}
function pushEquip(eq) {
  lsSet('rr_eq', JSON.stringify(eq));
  if (!S.mode || !S.sim && S.mode !== 'client') return;
  if (S.mode === 'client') Net.send({ t: 'eq', eq: eq, gems: prog().gems });
  else { const me = S.sim.player(S.myId); S.sim.setEquip(S.myId, eq); if (me) me.gems = prog().gems.slice(); hostBroadcast(rosterAny()); }
}
// 寶石等級上限依玩家等級開放（像貓咪大戰爭的等級上限）：一開始 Lv.5，Lv.10／20／35／50／70 各開放 +1，最高 Lv.10
const GEM_TOP = 10, GEM_OPEN = [10, 20, 35, 50, 70];
function gemCap(plv) { return 5 + GEM_OPEN.filter(function (x) { return plv >= x; }).length; }
// 配件圖示與一眼看懂的短效果（完整說明在 title）
const ACC_ART = [null,
  ['<path d="M3 17h18v-2c0-2-2-2.600-4-3.200L13 8 9.500 10.500 7 8H3z"/><path d="M3 14h8M11 11l1.500-1.200M13.500 12.500L15 11.300"/>', '速度 +6%'],
  ['<path d="M6 9h12l1 12H5z"/><path d="M9 9V6a3 3 0 0 1 6 0v3M8.500 14h7v4h-7z"/>', '背包 +1 格'],
  ['<path d="M3 8h15l2 2v2h-7l-1 2H9l-1 5H4l1.500-6H3z"/><path d="M10 14v2.500h2.500V14M20 5l1.500-1.500M21 7.500h2M18 4V2"/>', '射速 +20%'],
  ['<path d="M8 4l4 2 4-2 4 3-2 4v9H6v-9L4 7z"/><path d="M12 6v14M8.500 12h7"/>', '血量 130'],
  ['<path d="M3 17h13v-2c0-2-2-2.600-3.500-3L9.500 8.500 7 10.500 5 8.500H3z"/><path d="M18 9l4 6M22 9l-4 6"/>', '腳步更小聲'],
  ['<path d="M14 4l6 6M17 7l-9 9-3 .8.8-3 9-9M4 20l2-2M11 8l5 5"/>', '掙脫 1 次']
].map(function (a) { return a && [a[0].replace(/(\.\d)00/g, '$1'), a[1]]; });
// 裝備頁與結算共用一張即時 3D 角色畫布；還沒畫好（或沒有 3D）時先顯示預先畫好的照片
let heroCv = null;
function heroLive(el, k) {
  if (!Game.settings || $('setQ').value === 'low') return;
  if (!heroCv) { heroCv = document.createElement('canvas'); heroCv.id = 'heroCv'; heroCv.width = 300; heroCv.height = 330; heroCv.setAttribute('aria-hidden', 'true'); }
  const l = myLook(), key = [k, l.c, l.w, l.h, l.o, l.pet, l.gun].join(); el.appendChild(heroCv); if (k === 'gear' && heroCv._k === key) return;   // 買東西重畫清單時角色不用重建
  heroCv._k = key; heroCv.classList.remove('live'); heroCv.dataset.k = k;
  Game.preview(heroCv, l.c, l.w, l.h, l.o, l.pet, true);
}
function renderGear() {
  const p = prog(), eq = myEquip(p);
  $('coinTag7').textContent = p.coins; $('eqCount').textContent = eq.length;   // 原本和商店共用 coinTag4，id 重複時只更新到商店那個，裝備頁一直顯示 0
  const card = function (cls, art, title, note, tag, pips, fn) {
    const b = mk('button', 'eqCard ' + cls, ''); b.type = 'button';
    const ic = mk('i', 'eqArt', ''); ic.innerHTML = art; b.appendChild(ic); b.appendChild(mk('b', null, title)); b.appendChild(mk('small', null, note));
    if (pips) { const pp = mk('span', 'eqPips', ''); for (let k = 0; k < GEM_TOP; k++) pp.appendChild(mk('u', k < pips[0] ? 'on' : k < pips[1] ? '' : 'lock', '')); b.appendChild(pp); }
    b.appendChild(mk('em', null, tag)); b.addEventListener('click', function () { if (fn() === false) { b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); } }); return b;
  };
  { const st = $('gearStage'); st.textContent = '';
    const im = new Image(); im.alt = ''; im.className = 'gsMe'; im.src = 'img/hero-' + (myLook().c | 0) % 8 + '.webp'; st.appendChild(im); heroLive(st, 'gear');
    const sl = mk('div', 'gsSlots', '');
    [0, 1].forEach(function (k) { const i = eq[k], b = mk('button', 'gsSlot' + (i ? ' on' : ''), ''); b.type = 'button';
      if (i) { b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ACC_ART[i][0] + '</svg>'; b.appendChild(mk('small', null, ACC_ART[i][1])); itemPic(b, 'acc', i); b.setAttribute('aria-label', '卸下' + W.ACCS[i]); b.addEventListener('click', function () { pushEquip(myEquip(prog()).filter(function (v) { return v !== i; })); renderGear(); renderProg(); }); }
      else { b.appendChild(mk('b', null, '＋')); b.setAttribute('aria-label', '空的配件欄'); b.disabled = true; }
      sl.appendChild(b); });
    st.appendChild(sl);
    const gm = mk('div', 'gsGems', ''); [['#e0463a', p.gems[0]], ['#3f86e0', p.gems[1]], ['#f0b92a', p.gems[2]]].forEach(function (q) { const e = mk('span', null, ''); e.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="' + q[0] + '" stroke="#1e1a16" stroke-width="1.6" d="M6.500 4h11L22 9.500 12 21 2 9.500z"/></svg>'; e.appendChild(document.createTextNode(String(q[1] | 0))); gm.appendChild(e); });
    st.appendChild(gm); }
  const al = $('accList'); al.textContent = '';
  for (let i = 1; i < W.ACCS.length; i++) (function (i) {
    const own = p.acc.indexOf(i) >= 0, on = eq.indexOf(i) >= 0, c0 = card((on ? 'on' : own ? 'own' : p.coins < ACC_COST[i] ? 'poor' : ''), '<svg viewBox="0 0 24 24" aria-hidden="true">' + ACC_ART[i][0] + '</svg>', W.ACCS[i], ACC_ART[i][1], on ? '使用中' : own ? '裝備' : '$' + ACC_COST[i], null, function () {
      const q = prog(); let e2 = myEquip(q);
      if (q.acc.indexOf(i) < 0) {
        if (q.coins < ACC_COST[i]) return false;   // 金幣不夠：卡片搖一下，不跳視窗
        q.coins -= ACC_COST[i]; q.acc.push(i); progSave(q);
        if (e2.length < 2) { e2.push(i); pushEquip(e2); }
      } else if (e2.indexOf(i) >= 0) { e2 = e2.filter(function (v) { return v !== i; }); pushEquip(e2); }
      else { if (e2.length >= 2) e2.shift(); e2.push(i); pushEquip(e2); }
      renderGear(); renderProg();
    });
    c0.title = W.ACC_NOTE[i]; al.appendChild(c0); itemPic(c0.querySelector('.eqArt'), 'acc', i);
  })(i);
  const gl = $('gemList'); gl.textContent = '';
  W.GEMS.forEach(function (g, i) {
    const lv = p.gems[i], cost = 40 * (lv + 1), cap = gemCap(levelOf(p.xp)), next = GEM_OPEN[cap - 5], per = [8, 5, 3][i];
    const c1 = card('gem g' + i + (lv >= cap || p.coins < cost ? ' poor' : ''), '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="f" d="M6.500 4h11L22 9.500 12 21 2 9.500z"/><path d="M2 9.500h20M6.500 4l3 5.500L12 21l2.500-11.500 3-5.500M9.500 9.500L12 4l2.500 5.500"/></svg>'.replace(/(\.5)00/g, '$1'), g + ' ' + lv, ['槍傷害 +', '跑步省力 ', '賣出金額 +'][i] + lv * per + '%', lv >= GEM_TOP ? '滿級' : lv >= cap ? 'Lv.' + next + ' 解鎖' : '$' + cost, [lv, cap], function () {
      const q = prog(), c = 40 * (q.gems[i] + 1); if (q.gems[i] >= gemCap(levelOf(q.xp)) || q.coins < c) return false;
      q.coins -= c; q.gems[i]++; progSave(q); pushEquip(myEquip(q)); renderGear(); renderProg();
      const nb = $('gemList').children[i]; if (nb) nb.classList.add('up'); if (RR.Sfx) RR.Sfx.tone(780, 0.16, 'triangle', 0.09, 1560);
    });
    c1.title = W.GEM_NOTE[i]; gl.appendChild(c1); itemPic(c1.querySelector('.eqArt'), 'gem', i);
  });
}
function myLook() {
  const p = prog(), n = function (k) { return parseInt(ls(k) || '0', 10) || 0; }, own = function (cat, v) { return p.own[cat].indexOf(v) >= 0 ? v : 0; };
  const h = n('rr_h');
  return { c: n('rr_c'), w: n('rr_w'), h: p.hats.indexOf(h) >= 0 ? h : 0, o: own('o', n('rr_o')), pet: own('pet', n('rr_pet')), gun: Math.min(W.GUNS.length - 1, n('rr_gun')), eq: myEquip(p), gems: p.gems, bt: W.bagTierOf(levelOf(p.xp)) };
}
// 只影響自己畫面的造型：回收品、怪物、彈道
function applyLocalSkins() {
  const p = prog(), n = function (k) { return parseInt(ls(k) || '0', 10) || 0; }, own = function (cat, v) { return p.own[cat].indexOf(v) >= 0 ? v : 0; };
  Game.settings.itemSkin = own('is', n('rr_is')); Game.settings.fx = own('fx', n('rr_fx')); Game.setGunSkin(own('gs', n('rr_gs')));
  const ms = own('ms', n('rr_ms')); if ((Game.settings.monSkin | 0) !== ms) Game.setMonSkin(ms);
}
const SKIN_NAMES = { is: ['預設', '糖果', '寶石'], ms: ['預設', '骸骨白', '霓虹'], fx: ['金黃', '冰藍', '粉紅', '紫光', '熔岩紅', '星塵銀', '極光綠', '霓虹藍'], gs: ['原廠', '沙漠迷彩', '叢林迷彩', '黃金', '黑金', '霓虹粉', '寒冰', '極地迷彩', '熔岩裂紋', '全息', '鈦合金', '暗夜霓虹'] };
const GEN_FX0 = SKIN_NAMES.fx.length, GEN_GS0 = SKIN_NAMES.gs.length;   // 生成造型從這兩個編號開始
for (let k = 0; k < W.GEN_N; k++) { SKIN_NAMES.fx.push(W.genName((k * 3 + 7) % W.GEN_N) + '彈道'); SKIN_NAMES.gs.push(W.genName(k)); }   // 同一格位的彈道與槍枝名稱不同
// 第二輪才會抽到的造型：不進商店（只能靠轉蛋機）
const WHEEL2_ONLY = { fx: 4, gs: 7 };
const PET_NOTE = ['', '速度 +5%', '偵測 +8m', '賣出 +10%', '體力 +20%', '跑步更省力', '不怕冰凍減速', '射速 +8%', '血量 +15'];
function catNames(cat) { return cat === 'o' ? W.COSTUMES : cat === 'pet' ? W.PETS : cat === 'hat' ? W.HATS : SKIN_NAMES[cat]; }
const CAT_LABEL = { o: '服裝', pet: '寵物', hat: '頭飾', is: '回收品造型', ms: '怪物造型', fx: '彈道特效', gs: '槍枝造型' };
function owns(p, cat, i) { return cat === 'hat' ? p.hats.indexOf(i) >= 0 : p.own[cat].indexOf(i) >= 0; }
/* ---------- 回收抽獎機 ---------- */
const WHEELS = [
  { n: '綜合', cost: 50, seg: [['o'], ['pet'], ['hat'], ['is'], ['coin', 30], ['ms'], ['fx'], ['gs']],
    seg2: [['fx'], ['gs'], ['fx', 4], ['fx', 5], ['fx', 6], ['fx', 7], ['gs', 7], ['gs', 8], ['gs', 9], ['gs', 10], ['gs', 11], ['coin', 50], ['coin', 80], ['coin', 100]] },
  { n: '服裝', cost: 80, seg: [['o', 1], ['o', 2], ['o', 3], ['o', 4], ['o', 5], ['coin', 30], ['coin', 60], ['coin', 100]] },
  { n: '寵物', cost: 80, seg: [['pet', 1], ['coin', 20], ['pet', 2], ['coin', 40], ['pet', 3], ['coin', 60], ['pet', 4], ['coin', 100]],
    seg2: [['pet', 5], ['coin', 30], ['pet', 6], ['coin', 50], ['pet', 7], ['coin', 80], ['pet', 8], ['coin', 100]] },
  { n: '造型特效', cost: 60, seg: [['is', 1], ['is', 2], ['ms', 1], ['ms', 2], ['fx', 1], ['fx', 2], ['fx', 3], ['coin', 50]],
    seg2: [['fx', 4], ['fx', 5], ['fx', 6], ['fx', 7], ['coin', 50], ['coin', 60], ['coin', 80], ['coin', 100]] },
  { n: '槍枝造型', cost: 60, seg: [['gs', 1], ['gs', 2], ['gs', 3], ['gs', 4], ['gs', 5], ['gs', 6], ['coin', 30], ['coin', 60]],
    seg2: [['gs', 7], ['gs', 8], ['gs', 9], ['gs', 10], ['gs', 11], ['coin', 30], ['coin', 60], ['coin', 100]] }
];
let wheelI = 0, wheelBusy = false;
const M_NAME = ['綜合機', '服裝機', '寵物機', '特效機', '槍械機'];
// 吊牌上的手繪圖示（墨線 SVG，不用 emoji）
const ICON = {
  o: '<path d="M8 3 3 6l2 4 3-1v12h8V9l3 1 2-4-5-3c-1 2-2 3-4 3S9 5 8 3z"/>',
  pet: '<ellipse cx="12" cy="16" rx="4.5" ry="3.8"/><circle cx="6" cy="10" r="1.8"/><circle cx="10" cy="6.5" r="1.8"/><circle cx="14" cy="6.5" r="1.8"/><circle cx="18" cy="10" r="1.8"/>',
  hat: '<path d="M5 15c0-5 3-8 7-8s7 3 7 8z"/><path d="M2 15h17l3 2H2z"/>',
  is: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
  ms: '<path d="M5 11a7 7 0 1 1 14 0v3l-2 1v3H7v-3l-2-1z"/><circle cx="9" cy="11" r="1.6"/><circle cx="15" cy="11" r="1.6"/><path d="M10 18v-2M14 18v-2"/>',
  fx: '<path d="M12 2v6M12 16v6M2 12h6M16 12h6M5 5l4 4M15 15l4 4M19 5l-4 4M9 15l-4 4"/>',
  coin: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5"/>',
  bag: '<path d="M6 8h12l1 13H5z"/><path d="M9 8V6a3 3 0 0 1 6 0v2M8 13h8"/>',
  gs: '<path d="M3 9h15l2-2h1v4h-6l-1 2h-3l-1 5H6l1-5H3z"/><path d="M10 13l-1 2"/>'
};
// 商品縮圖：先放圖示，等 3D 模型載好再換成真正的樣子。同一種類一次畫完（每批只開一個 3D 畫布），畫過的留著重用
const itTh = {}, itWait = {}; let itT = 0;
function itemPic(el, kind, id) {
  if (kind === 'fx') { const c = '#' + ('000000' + (Game.fxColor ? Game.fxColor(id) : 0xffd98a).toString(16)).slice(-6), sv = el.querySelector('svg'); if (sv) { sv.outerHTML = '<svg class="itFx" viewBox="0 0 48 36" aria-hidden="true"><path d="M2 26L38 10" stroke="' + c + '" stroke-width="7" stroke-linecap="round" opacity=".35"/><path d="M8 23.5L38 10" stroke="' + c + '" stroke-width="3.5" stroke-linecap="round"/><path d="M39 1l2.2 6 6 2.2-6 2.2-2.2 6-2.2-6-6-2.2 6-2.2z" fill="' + c + '" stroke="#1e1a16" stroke-width="1"/></svg>'; } return; }
  if (['o', 'pet', 'hat', 'gs', 'is', 'ms', 'acc', 'gem'].indexOf(kind) < 0) return;
  const lk = myLook(), me = kind === 'o' ? lk.c | 0 : kind === 'gs' ? lk.gun | 0 : 0, k = kind + me + ':' + id;
  const put = function (u) { const sv = el.querySelector('svg'), im = new Image(); im.className = 'itTh'; im.alt = ''; im.src = u; if (sv) sv.replaceWith(im); };
  if (itTh[k]) { put(itTh[k]); return; }
  const g = kind + '|' + me; itWait[g] = itWait[g] || {}; (itWait[g][id] = itWait[g][id] || []).push(put); clearTimeout(itT); let n = 0;
  const run = function () {
    const gs = Object.keys(itWait); if (!gs.length || document.body.classList.contains('playing')) return;
    const a = gs[0].split('|'), w = itWait[gs[0]];
    if (!Game.thumbs || !Game.thumbs(a[0], Object.keys(w).map(Number), function (i, u) { itTh[a[0] + a[1] + ':' + i] = u; w[i].forEach(function (f) { f(u); }); }, +a[1])) { if (n++ < 20) itT = setTimeout(run, 500); return; }
    delete itWait[gs[0]]; itT = setTimeout(run, 60);
  };
  itT = setTimeout(run, 60);
}
// 捲到看得見才畫縮圖（等級獎勵有近百張卡）
let lazyOb = null;
function lazyPic(card, el, kind, id) {
  if (['o', 'pet', 'hat', 'gs', 'fx', 'is', 'ms', 'acc', 'gem'].indexOf(kind) < 0) return;
  if (!window.IntersectionObserver) return;
  if (!lazyOb) lazyOb = new IntersectionObserver(function (l) { l.forEach(function (e) { if (e.isIntersecting) { lazyOb.unobserve(e.target); if (e.target._pic) e.target._pic(); } }); }, { rootMargin: '120px' });
  card._pic = function () { itemPic(el, kind, id); }; lazyOb.observe(card);
}
const COIN_SVG = '<svg class="coinIc" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="14" rx="9.5" ry="8.5" fill="#a86a08"/><ellipse cx="12" cy="12" rx="9.5" ry="8.5" fill="#ffc928"/><ellipse cx="12" cy="12" rx="6.8" ry="6" fill="#f0a81e"/><path d="M12 7.6l1.3 2.7 2.9.4-2.1 2 .5 2.9L12 14.2l-2.6 1.4.5-2.9-2.1-2 2.9-.4z" fill="#fff0a8"/></svg>';
function iconSvg(k) { if (k === 'coin' || !ICON[k]) return COIN_SVG; return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICON[k] || ICON.coin) + '</svg>'; }
function segLabel(sg) { return sg[0] === 'coin' ? '金幣 +' + sg[1] : sg.length > 1 ? catNames(sg[0])[sg[1]] : CAT_LABEL[sg[0]]; }
function segKind(sg) { return sg[0] === 'coin' ? '金幣' : sg.length > 1 ? CAT_LABEL[sg[0]] : '隨機'; }
function poolStatus(p, sg) {
  if (sg[0] === 'coin') return '';
  const names = catNames(sg[0]);
  if (sg.length > 1) return owns(p, sg[0], sg[1]) ? '已擁有' : '';
  let n = 0; for (let k = 1; k < names.length; k++) if (owns(p, sg[0], k)) n++;
  return '已收集 ' + n + ' / ' + (names.length - 1);
}
// 抽獎機：8 個獎品排成一圈（九宮格，中間是說明），亮框繞圈後停在中獎格；點任何一格就在預覽區看大圖
const RING = [0, 1, 2, 5, 8, 7, 6, 3];   // 九宮格位置，順時針
let dwSel = 0, dwWin = -1, dwOn = -1;
function segTier(sg) { return sg[0] === 'coin' ? 'coin' : sg.length === 1 ? 'rand' : sg[0] === 'gs' ? 'gun' : 'item'; }
function segDesc(sg, p) {
  if (sg[0] === 'coin') return '直接得到 ' + sg[1] + ' 金幣。';
  if (sg.length === 1) return '從「' + CAT_LABEL[sg[0]] + '」裡隨機一件你還沒有的（全部有了就換 25 金幣）。' + poolStatus(p, sg) + '。';
  const own = owns(p, sg[0], sg[1]);
  const extra = sg[0] === 'pet' ? '寵物加成：' + PET_NOTE[sg[1]] + '。' : sg[0] === 'gs' ? '換上後，所有槍都用這個配色。' : sg[0] === 'o' ? '角色的服裝。' : sg[0] === 'fx' ? '開槍彈道的顏色。' : sg[0] === 'is' ? '地圖上回收品的樣子。' : sg[0] === 'ms' ? '怪物的樣子（只有你看得到）。' : '';
  return extra + (own ? '你已經有了，抽到會換成 25 金幣。' : '你還沒有。');
}
/** 這台機器現在的獎品：第一輪全部抽到後自動進第二輪（只有有 seg2 的機器） */
function isWheel2Only(cat, k) { return WHEEL2_ONLY[cat] != null && k >= WHEEL2_ONLY[cat]; }
function catExhausted(p, cat) {
  const names = catNames(cat);
  for (let k = 1; k < names.length; k++) if (!(cat === 'hat' && k === LIMITED_HAT) && !isWheel2Only(cat, k) && !owns(p, cat, k)) return false;
  return true;
}
// 盤數：每台機器從第 1 盤開始，最多到第 100 盤。進入下一盤的條件：這盤的獎品全部收集，或這盤已轉滿 10 次（避免隨機格永遠抽不完而卡住）
const WHEEL_MAX = 100, WHEEL_ROUND_SPINS = 10;
function wheelRound(p, i) { return 1 + ((p.wr && p.wr[i]) | 0); }
// 第 r 盤的獎品：第 1 盤原本的、第 2 盤原本的第二輪；第 3 盤起每盤都有 4 款全新造型（2 款槍枝造型＋2 款彈道特效），金幣也逐盤提高
// 稀有度（像貓咪大戰爭）：基本＝金幣，越稀有越難抽到
const RARE_T = [{ n: '基本', w: 14, c: 'r0' }, { n: '稀有', w: 16, c: 'r1' }, { n: '激稀有', w: 8, c: 'r2' }, { n: '超激稀有', w: 3, c: 'r3' }, { n: '傳說稀有', w: 0.6, c: 'r4' }];
function segRarity(sg) {
  if (sg[0] === 'coin') return 0;
  if (sg.length === 1) return 1;
  const g = sg[0] === 'gs' ? sg[1] - GEN_GS0 : sg[0] === 'fx' ? sg[1] - GEN_FX0 : -1;
  if (g >= 0) { const b = g % 2, fx = sg[0] === 'fx'; return W.genRare(g) ? (b ? 4 : 3) : (b ? (fx ? 3 : 2) : 1); }   // 一般批次：稀有、稀有、激稀有、超激稀有；傳說批次：超激稀有、傳說稀有
  return isWheel2Only(sg[0], sg[1]) ? 2 : 1;
}
function segOdds(seg) { const ws = seg.map(function (sg) { return RARE_T[segRarity(sg)].w; }), t = ws.reduce(function (a, b) { return a + b; }, 0); return ws.map(function (x) { return x / t; }); }
function pickSeg(seg) { const o = segOdds(seg); let r = Math.random(); for (let k = 0; k < o.length; k++) { r -= o[k]; if (r < 0) return k; } return o.length - 1; }
// 每轉一次的價格：一般批次每批貴約 6%，最高 1000；每 10 批一次的極稀有批次 = 批次 × 100（1000～10000）
function wheelRare(r) { return r >= 10 && r % 10 === 0; }
function wheelCostAt(w, r) { return wheelRare(r) ? r * 100 : Math.min(1000, Math.round(w.cost * Math.pow(1.06, r - 1))); }
function wheelCost(p, i) { return wheelCostAt(WHEELS[i], wheelRound(p, i)); }
// 金幣格最多只拿回當次價格的 60%，抽獎不會讓人越抽越有錢
function capCoin(sg, cost) { return sg[0] === 'coin' ? ['coin', Math.min(sg[1], Math.floor(cost * 0.6))] : sg; }
function roundSeg(w, i, r) {
  const cost = wheelCostAt(w, r);
  if (r < 3) return (r < 2 ? w.seg : w.seg2 || w.seg).map(function (sg) { return capCoin(sg, cost); });
  const k = (i * (WHEEL_MAX - 2) + (r - 3)) * 2;
  return [['gs', GEN_GS0 + k], ['coin', Math.floor(cost * 0.2)], ['fx', GEN_FX0 + k], ['coin', Math.floor(cost * 0.3)],
    ['gs', GEN_GS0 + k + 1], ['coin', Math.floor(cost * 0.4)], ['fx', GEN_FX0 + k + 1], ['coin', Math.floor(cost * 0.6)]];
}
// 只讀：目前這一批獎品（不會換批，抽完結果後畫面才不會對不上）
function wheelSeg(p, i) { p.wr = Array.isArray(p.wr) ? p.wr : []; return roundSeg(WHEELS[i], i, wheelRound(p, i)); }
// 按「抽一次」時才檢查要不要換下一批
function wheelAdvance(p, i) {
  const w = WHEELS[i]; p.wr = Array.isArray(p.wr) ? p.wr : []; p.ws = Array.isArray(p.ws) ? p.ws : [];
  const r = wheelRound(p, i);
  if (r < WHEEL_MAX) {
    const done = roundSeg(w, i, r).every(function (sg) { return sg[0] === 'coin' || (sg.length > 1 ? owns(p, sg[0], sg[1]) : catExhausted(p, sg[0])); });
    p.wt = Array.isArray(p.wt) ? p.wt : []; if (!p.wt[i]) p.wt[i] = Date.now();
    // 極稀有批次很貴：轉 3 次或放著超過一天就換回一般批次，不會因為金幣不夠卡住
    const rare = wheelRare(r), stale = rare && Date.now() - p.wt[i] > 864e5;
    if (done || stale || (p.ws[i] | 0) >= (rare ? 3 : WHEEL_ROUND_SPINS)) { p.wr[i] = r; p.ws[i] = 0; p.wt[i] = Date.now(); progSave(p); return true; }   // 不跳通知，獎品直接換新
  }
  return false;
}
/** 隨機格子拿一件當代表圖，不同格、不同天換不同件 */
function segShow(cat, k) { const n = cat === 'gs' || cat === 'fx' ? 40 : catNames(cat).length - 1; return 1 + ((k * 7 + new Date().getDate()) % Math.max(1, n)); }
function dwPreview(i) {
  const p = prog(), sg = wheelSeg(p, wheelI)[i], look = myLook(); dwSel = i;
  Array.prototype.forEach.call($('dwGrid').querySelectorAll('.dwCell'), function (c) { c.classList.toggle('sel', +c.dataset.i === i); });
  $('dwKind').textContent = sg[0] === 'coin' ? '金幣' : sg.length === 1 ? '隨機' + CAT_LABEL[sg[0]] : CAT_LABEL[sg[0]];
  $('dwName').textContent = segLabel(sg); $('dwDesc').textContent = RARE_T[segRarity(sg)].n + '　' + (segOdds(wheelSeg(p, wheelI))[i] * 100).toFixed(1) + '%' + (sg[0] === 'coin' ? '' : sg.length === 1 ? '　' + poolStatus(p, sg) : owns(p, sg[0], sg[1]) ? '　✓ 已有（換 25 金幣）' : '') + (sg[0] === 'pet' && sg.length > 1 ? '　' + PET_NOTE[sg[1]] : '');
  const cv = $('dwCanvas'), ic = $('dwIcon'); let three = false;
  const id = sg.length > 1 ? sg[1] : segShow(sg[0], i);   // 隨機格也直接轉一件代表給你看
  if (sg[0] === 'gs') { Game.gunPreview(cv, look.gun, id); three = true; }
  else if (sg[0] === 'o' || sg[0] === 'pet' || sg[0] === 'hat') { Game.preview(cv, look.c, look.w, sg[0] === 'hat' ? id : look.h, sg[0] === 'o' ? id : look.o, sg[0] === 'pet' ? id : look.pet, true); three = true; }
  cv.classList.toggle('hide', !three); ic.classList.toggle('hide', three); ic.innerHTML = three ? '' : iconSvg(sg[0]); if (!three && sg[0] !== 'coin') itemPic(ic, sg[0], id);
}
function wheelDraw() {
  const wh = WHEELS[wheelI], p = prog(), seg = wheelSeg(p, wheelI);
  const free = wheelI === 0 && p.freeDay !== today() && !wheelRare(wheelRound(p, wheelI));   // 傳說批次不能用每日免費
  $('wheelSpin').querySelector('b').textContent = free ? '免費抽' : '抽一次';
  $('dwGrid').classList.toggle('rareRound', wheelRare(wheelRound(p, wheelI)));   // 極稀有批次：格子換金色
  $('mCost').textContent = free ? '今天免費一次' : wheelCost(p, wheelI) + ' 金幣'; $('mCost11').textContent = (wheelCost(p, wheelI) * 10) + ' 金幣';
  { const pv = Array.isArray(p.pity) ? p.pity[wheelI] | 0 : 0; const pc = Math.min(pv, PITY_N); $('pityFill').style.width = (pc / PITY_N * 100) + '%'; $('pityN').textContent = '保底 ' + pc + '/' + PITY_N; }   // 保底進度
  $('coinTag3').textContent = p.coins;
  $('mName').textContent = M_NAME[wheelI];
  Array.prototype.forEach.call($('wheelSel').children, function (b, k) { b.classList.toggle('on', k === wheelI); b.setAttribute('aria-selected', k === wheelI); });
  const g = $('dwGrid'); g.textContent = '';
  for (let pos = 0; pos < 9; pos++) {
    const ri = RING.indexOf(pos);
    if (ri < 0) {   // 中間：說明
      const c = document.createElement('div'); c.className = 'dwMid';
      c.innerHTML = '<b></b><span></span>'; c.querySelector('b').textContent = M_NAME[wheelI]; c.querySelector('span').textContent = '';
      g.appendChild(c); continue;
    }
    const sg = seg[ri], own = sg.length > 1 && sg[0] !== 'coin' && owns(p, sg[0], sg[1]);
    const c = document.createElement('button'); c.type = 'button'; c.className = 'dwCell t-' + segTier(sg) + (own ? ' own' : '') + (ri === dwWin ? ' won' : ''); c.dataset.i = ri;
    const rt = RARE_T[segRarity(sg)]; c.classList.add(rt.c);
    c.innerHTML = '<em class="rTag"></em>' + iconSvg(sg[0]) + '<b></b><small></small>'; c.querySelector('.rTag').textContent = rt.n;
    c.querySelector('b').textContent = segLabel(sg); c.querySelector('small').textContent = own ? '已擁有' : sg.length === 1 && sg[0] !== 'coin' ? poolStatus(p, sg) : segKind(sg);
    c.addEventListener('click', function () { if (!wheelBusy) dwPreview(ri); });
    g.appendChild(c); if (sg[0] !== 'coin') lazyPic(c, c, sg[0], sg.length > 1 ? sg[1] : segShow(sg[0], ri));
  }
  dwPreview(Math.min(dwSel, seg.length - 1));
}
// 保底：同一台連續 30 次沒抽到超激稀有以上，下一次一定給這盤還沒擁有的最高稀有度
const PITY_N = 30;
function pickWithPity(p, seg) {
  p.pity = Array.isArray(p.pity) ? p.pity : [];
  let idx = pickSeg(seg);
  let forced = false;
  if ((p.pity[wheelI] | 0) >= PITY_N - 1) {
    // 前兩盤沒有超激稀有：改給這盤還沒擁有、稀有度最高的一格，保底才不會落空、進度條也不會超過 30
    let best = -1, br = 0;
    seg.forEach(function (sg, k) { const r = segRarity(sg); if (r > br && sg[0] !== 'coin' && (sg.length === 1 || !owns(p, sg[0], sg[1]))) { br = r; best = k; } });
    if (best >= 0) { idx = best; forced = true; }
  }
  p.pity[wheelI] = forced || segRarity(seg[idx]) >= 3 ? 0 : Math.min(PITY_N - 1, (p.pity[wheelI] | 0) + 1);
  return idx;
}
// 抽獎紀錄：最近 50 次（稀有度、內容）
function logPull(p, r, t) { p.wlog = Array.isArray(p.wlog) ? p.wlog : []; p.wlog.unshift([r, t]); if (p.wlog.length > 50) p.wlog.length = 50; }
function wheelLogShow() {
  const p = prog(), list = Array.isArray(p.wlog) ? p.wlog : [];
  const old = $('dw11List'); if (old) old.remove();
  say(list.length ? '最近 ' + list.length + ' 次' : '還沒有紀錄', function () { const b = $('dw11List'); if (b) b.remove(); });
  if (!list.length) return;
  const box = document.createElement('div'); box.id = 'dw11List';
  list.forEach(function (g) { const i = document.createElement('i'); i.className = 'r' + g[0]; i.textContent = RARE_T[g[0]].n + '　' + g[1]; box.appendChild(i); });
  $('msgText').after(box);
}
// 把一格獎品發給玩家（不存檔）；回傳訊息、是否新到手、實際給的東西
function wheelAward(p, sg) {
  if (sg[0] === 'coin') { p.coins += sg[1]; return { msg: '金幣 +' + sg[1], fresh: false, shown: sg }; }
  const cat = sg[0], names = catNames(cat);
  let pickI = sg[1];
  if (pickI == null) { const r2 = !!((p.wr[wheelI] | 0) && WHEELS[wheelI].seg2), pool = []; for (let k = 1; k < names.length; k++) if (!owns(p, cat, k) && !(cat === 'hat' && k === LIMITED_HAT) && (r2 || !isWheel2Only(cat, k))) pool.push(k); pickI = pool.length ? pool[Math.floor(Math.random() * pool.length)] : 1 + Math.floor(Math.random() * (names.length - 1)); }
  const shown = [cat, pickI];
  if (owns(p, cat, pickI)) { p.coins += 25; return { msg: '「' + names[pickI] + '」已經有了，換成金幣 +25', fresh: false, shown: shown }; }
  if (cat === 'hat') p.hats.push(pickI); else p.own[cat].push(pickI);
  return { msg: '抽到' + CAT_LABEL[cat] + '「' + names[pickI] + '」', fresh: true, shown: shown };
}
// 11 連：付 10 次的價錢抽 11 次（不能用每日免費），結果列成一張表
function wheelSpin11() {
  if (wheelBusy) return;
  const p = prog(); wheelAdvance(p, wheelI); const cost = wheelCost(p, wheelI) * 10;
  if (p.coins < cost) { say('金幣不夠：11 連要 ' + cost + ' 金幣，你有 ' + p.coins + '。'); return; }
  p.coins -= cost;
  const seg = wheelSeg(p, wheelI), got = [];
  for (let n = 0; n < 11; n++) { const idx = pickWithPity(p, seg), sg = seg[idx], a = wheelAward(p, sg), tx = sg[0] === 'coin' ? a.msg : segLabel(a.shown); got.push({ r: segRarity(sg), t: tx, fresh: a.fresh, s: a.shown }); logPull(p, segRarity(sg), tx); }
  p.ws = Array.isArray(p.ws) ? p.ws : []; p.ws[wheelI] = (p.ws[wheelI] | 0) + 11;
  progSave(p); $('coinTag3').textContent = p.coins; wheelDrawKeep();
  got.sort(function (a, b) { return b.r - a.r; });
  const box = document.createElement('div'); box.id = 'dw11List';
  box.className = 'pulls';
  got.forEach(function (g, k) {   // 一張張翻開的獎品卡：真正的樣子、名字、稀有度底色，新到手的有標記
    const i = document.createElement('i'); i.className = 'r' + g.r + (g.fresh ? ' new' : ''); i.style.setProperty('--k', k); i.innerHTML = iconSvg(g.s[0]) + '<b></b>'; i.lastChild.textContent = g.s[0] === 'coin' ? '+' + g.s[1] : catNames(g.s[0])[g.s[1]]; i.setAttribute('aria-label', RARE_T[g.r].n + ' ' + g.t); itemPic(i, g.s[0], g.s[1]); box.appendChild(i);
  });
  const best = got[0].r; Sfx.tone(660, 0.12, 'triangle', 0.14, 880); if (best >= 3) setTimeout(function () { Sfx.tone(990, 0.3, 'triangle', 0.16, 1480); if (RR.FX) RR.FX.confetti(); }, 150);
  const old11 = $('dw11List'); if (old11) old11.remove();
  say('11 連', function () { const b2 = $('dw11List'); if (b2) b2.remove(); }); $('msgText').after(box);
  renderProg(); if (window.RR_refreshWardrobe) window.RR_refreshWardrobe();
}
function wheelSpin() {
  if (wheelBusy) return;
  const wh = WHEELS[wheelI], p = prog(), free = wheelI === 0 && p.freeDay !== today() && !wheelRare(wheelRound(p, wheelI));   // 傳說批次不能用每日免費
  if (wheelAdvance(p, wheelI)) wheelDrawKeep();   // 換新一批：先把格子換掉，再在新格子上轉
  const cost = wheelCost(p, wheelI);
  if (!wheelSeg(p, wheelI).some(function (sg) { return sg[0] === 'coin' || !owns(p, sg[0], sg[1]); })) say('這台的獎品已經全部收集，之後抽到會換成金幣。');
  if (!free && p.coins < cost) { say('金幣不夠：這台一次要 ' + cost + ' 金幣，你有 ' + p.coins + '。過關、每日任務和小遊戲可以賺金幣。'); return; }
  if (free) p.freeDay = today(); else p.coins -= cost;
  const seg = wheelSeg(p, wheelI), idx = pickWithPity(p, seg), sg = seg[idx];   // 依稀有度加權抽（含保底）
  const aw = wheelAward(p, sg), msg = aw.msg, fresh = aw.fresh, shown = aw.shown;
  logPull(p, segRarity(sg), sg[0] === 'coin' ? msg : segLabel(shown));
  p.ws = Array.isArray(p.ws) ? p.ws : []; p.ws[wheelI] = (p.ws[wheelI] | 0) + 1;
  progSave(p); $('coinTag3').textContent = p.coins;
  wheelBusy = true; dwWin = -1; $('wheelSpin').disabled = true; $('wheelWear').classList.add('hide');
  const cells = function () { return $('dwGrid').querySelectorAll('.dwCell'); };
  Array.prototype.forEach.call(cells(), function (c) { c.classList.remove('won', 'sel'); });
  const finish = function () {
    wheelBusy = false; dwWin = idx; $('wheelSpin').disabled = false;
    wheelDrawKeep(); dwPreview(idx);
    if (sg.length === 1 && sg[0] !== 'coin') { $('dwName').textContent = segLabel(shown); }   // 隨機格：顯示實際抽到哪一件
    const won = $('dwGrid').querySelector('.dwCell[data-i="' + idx + '"]');
    if (won && fresh) { const st = document.createElement('i'); st.className = 'stamp'; st.textContent = '新到手'; won.appendChild(st); }
    toastMsg(msg, fresh);
    { const rr = segRarity(sg), gd = $('dwGrid');   // 超激稀有以上：金光；傳說稀有：彩虹外框＋彩帶
      if (rr >= 3 && gd) { gd.classList.remove('revealG', 'revealL'); void gd.offsetWidth; gd.classList.add(rr >= 4 ? 'revealL' : 'revealG');
        if (won && RR.FX) { const r = won.getBoundingClientRect(); RR.FX.burst(r.left + r.width / 2, r.top + r.height / 2, { n: rr >= 4 ? 60 : 34, size: 4, speed: 340, life: 0.9, color: rr >= 4 ? ['#ff5ea8', '#ffd24a', '#5ad1ff', '#fff'] : ['#ffd24a', '#fff3b0', '#fff'] }); }
        if (rr >= 4 && RR.FX) RR.FX.confetti();
        Sfx.tone(784, 0.18, 'triangle', 0.16, 1175); setTimeout(function () { Sfx.tone(1568, 0.35, 'triangle', 0.14, 2093); }, 160); } }
    $('wheelWear').classList.toggle('hide', !fresh || shown[0] === 'coin');
    if (fresh) { Sfx.tone(660, 0.12, 'triangle', 0.14, 880); setTimeout(function () { Sfx.tone(990, 0.22, 'triangle', 0.14, 1320); }, 120); }
    else Sfx.tone(520, 0.15, 'triangle', 0.1, 600);
    renderProg(); if (window.RR_refreshWardrobe) window.RR_refreshWardrobe();
  };
  if ($('dwSkip').checked) { finish(); return; }
  // 亮框繞圈：先快後慢，繞 3 圈再停在中獎格
  const order = RING.map(function (pos, ri) { return ri; });
  const total = order.length * 3 + idx; let step = 0;
  const tick = function () {
    const ri = step % order.length;
    Array.prototype.forEach.call(cells(), function (c) { c.classList.toggle('hl', +c.dataset.i === ri); });
    Sfx.tone(1200 + (step % 2) * 200, 0.025, 'square', 0.03);
    if (step >= total) { setTimeout(function () { Array.prototype.forEach.call(cells(), function (c) { c.classList.remove('hl'); }); finish(); }, 260); return; }
    step++;
    const k = step / total; setTimeout(tick, 45 + Math.pow(k, 3) * 330);
  };
  tick();
}
function toastMsg(m, good) { const el = $('dwDesc'); el.textContent = m + '。'; el.classList.toggle('good', !!good); setTimeout(function () { el.classList.remove('good'); }, 2500); }
function wheelDrawKeep() { const b = wheelBusy; wheelBusy = true; wheelDraw(); wheelBusy = b; }
function mtoast(msg, kind) { const el = $('mtoast'); el.textContent = msg; el.className = 'k-' + (kind || 'info'); void el.offsetWidth; el.classList.add('show'); clearTimeout(mtoast.t); mtoast.t = setTimeout(function () { el.classList.remove('show'); }, Math.min(4200, 1800 + msg.length * 70)); }
/* ---------- 市集：免費補給、每日精選直購 ---------- */
const SHOP_PRICE = { o: 300, pet: 350, gs: 250, fx: 180, is: 150, ms: 150 };
const SUPPLY_MS = 4 * 3600e3;
const FREE = [
  { id: 'gift', n: '每日禮物', give: ['coin', 30], note: '每天一次' },
  { id: 'box', n: '補給箱', give: ['coin', 15], note: '每 4 小時' },
  { id: 'xp', n: '訓練手冊', give: ['xp', 40], note: '每天一次' }
];
function seedRand(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return function () { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** 今天的 6 件精選：第一次打開時決定並存起來（優先挑還沒有的），當天不再變 */
function shopToday(p) {
  if (p.shop && p.shop.d === today() && Array.isArray(p.shop.it)) return p.shop;
  const rnd = seedRand(today() + (RR.Cloud && RR.Cloud.uid() || '')), pool = [];
  Object.keys(SHOP_PRICE).forEach(function (cat) { const names = catNames(cat); for (let i = 1; i < names.length; i++) if (!(WHEEL2_ONLY[cat] && i >= WHEEL2_ONLY[cat])) pool.push([cat, i]); });
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
  const fresh = pool.filter(function (x) { return !owns(p, x[0], x[1]); }), had = pool.filter(function (x) { return owns(p, x[0], x[1]); });
  p.shop = { d: today(), it: fresh.concat(had).slice(0, 6), b: [] };
  return p.shop;
}
function freeLeft(p, f) {
  const fr = p.free || {};
  if (f.id === 'box') return Math.max(0, (fr.box || 0) + SUPPLY_MS - Date.now());
  return fr[f.id] === today() ? msToMidnight() : 0;
}
function msToMidnight() { const d = new Date(); d.setHours(24, 0, 0, 0); return d - Date.now(); }
function hm(ms) { const m = Math.ceil(ms / 60000), h = Math.floor(m / 60); return h ? h + ' 小時 ' + (m % 60) + ' 分' : m + ' 分'; }
function shopCard(cls, icon, title, kind, foot, onClick) {
  const c = mk('button', 'spCard ' + cls); c.type = 'button';
  c.innerHTML = iconSvg(icon); c.appendChild(mk('b', null, title)); c.appendChild(mk('span', 'spKindT', kind)); c.appendChild(mk('span', 'spFoot', foot));
  c.addEventListener('click', onClick); return c;
}
function shopDraw() {
  const p = prog(), sh = shopToday(p); progSave(p);
  $('coinTag4').textContent = p.coins;
  $('spTimer').textContent = '刷新倒數 ' + hm(msToMidnight());
  const fg = $('spFree'); fg.textContent = '';
  FREE.forEach(function (f) {
    const left = freeLeft(p, f), lbl = f.give[0] === 'coin' ? '金幣 +' + f.give[1] : '經驗 +' + f.give[1];
    fg.appendChild(shopCard(left ? 'done' : 'free', f.give[0] === 'coin' ? 'coin' : 'is', f.n, lbl, left ? '再 ' + hm(left) : '免費領取', function () {
      const q = prog(); if (freeLeft(q, f)) { mtoast('還要等 ' + hm(freeLeft(q, f))); return; }
      q.free = q.free || {}; q.free[f.id] = f.id === 'box' ? Date.now() : today();
      if (f.give[0] === 'coin') q.coins += f.give[1]; else q.xp += f.give[1];
      progSave(q); renderProg(); shopDraw(); mtoast('已領取 ' + lbl, 'good'); Sfx.tone(880, 0.1, 'triangle', 0.12, 1180);
    }));
  });
  const dg = $('spDaily'); dg.textContent = '';
  sh.it.forEach(function (x, k) {
    const own = owns(p, x[0], x[1]), bought = sh.b.indexOf(k) >= 0, price = SHOP_PRICE[x[0]];
    const cd = dg.appendChild(shopCard('t-' + (x[0] === 'gs' ? 'gun' : 'item') + (own ? ' done' : ''), x[0], catNames(x[0])[x[1]], CAT_LABEL[x[0]], bought ? '已購買' : own ? '已擁有' : price + ' 金幣', function () { shopAsk(k); })); itemPic(cd, x[0], x[1]);
  });
  $('shopSub').textContent = FREE.some(function (f) { return !freeLeft(p, f); }) ? '有免費補給可領' : '每日精選、免費補給';
}
let spK = -1;
function shopAsk(k) {
  const p = prog(), x = shopToday(p).it[k], own = owns(p, x[0], x[1]), price = SHOP_PRICE[x[0]], look = myLook();
  spK = k;
  $('spKind').textContent = CAT_LABEL[x[0]]; $('spName').textContent = catNames(x[0])[x[1]];
  $('spDesc').textContent = own ? '你已經有了。' : segDesc([x[0], x[1]], p).replace('你還沒有。', '') + '價格 ' + price + ' 金幣，你有 ' + p.coins + '。';
  $('spOk').classList.toggle('hide', own); $('spOk').textContent = '用 ' + price + ' 金幣買';
  const cv = $('spCanvas'), ic = $('spIcon'); let three = false;
  if (x[0] === 'gs') { Game.gunPreview(cv, look.gun, x[1]); three = true; }
  else if (x[0] === 'o' || x[0] === 'pet') { Game.preview(cv, look.c, look.w, look.h, x[0] === 'o' ? x[1] : look.o, x[0] === 'pet' ? x[1] : look.pet, true); three = true; }
  cv.classList.toggle('hide', !three); ic.classList.toggle('hide', three); ic.innerHTML = three ? '' : iconSvg(x[0]);
  $('spModal').classList.remove('hide');
}
function shopBuy() {
  const p = prog(), sh = shopToday(p), x = sh.it[spK]; if (!x) return;
  const price = SHOP_PRICE[x[0]], name = catNames(x[0])[x[1]];
  if (owns(p, x[0], x[1])) { $('spModal').classList.add('hide'); return; }
  if (p.coins < price) { mtoast('金幣不夠：要 ' + price + '，你有 ' + p.coins, 'warn'); return; }
  p.coins -= price; p.own[x[0]].push(x[1]); sh.b.push(spK); progSave(p);
  $('spModal').classList.add('hide'); renderProg(); shopDraw(); if (window.RR_refreshWardrobe) window.RR_refreshWardrobe();
  mtoast('買到' + CAT_LABEL[x[0]] + '「' + name + '」，到出戰角色換上', 'good'); Sfx.tone(660, 0.12, 'triangle', 0.14, 990);
}
/* ---------- 拾荒團聊天 ---------- */
const ASK_CD = 7 * 3600e3;
let ccOff = null, ccRows = [], ccLast = 0, ccTimer = null;
function ccNote(text, btn) {
  const log = $('ccLog'); log.textContent = ''; log.appendChild(mk('p', 'ccEmpty', text));
  if (btn) { const b = mk('button', 'btn primary', btn); b.type = 'button'; b.addEventListener('click', function () { clanFrom = null; clanClose(); socTab = 'clan'; $('scrSocial').classList.remove('hide'); renderSocial(); }); log.appendChild(b); }
}
// 拾荒團未讀：背景監看拾荒團訊息，未讀數顯示在「拾荒團聊天」與「社群」按鈕上
let ccWatch = null, ccWatchClan = '', ccUnread = 0, rankUnread = 0, rankT = 0;
function ccSeen() { return +(ls('rr_cc_seen') || 0); }
function ccBadgeDraw() {
  const ccN = ccUnread + rankUnread;
  [['ccBadge', ccUnread], ['socBadge', ccN]].forEach(function (x) { const el = $(x[0]), n = x[1]; el.textContent = n > 99 ? '99+' : String(n); el.classList.toggle('hide', n <= 0); });
}
// 排行榜被超越提醒：各模式（總榜）記下上次看到的名次，名次變差就算未讀；打開社群時清除
function rankWatch(view) {
  const C = RR.Cloud, uid = C.ready() && C.me() ? C.uid() : '';
  if (!uid) return;
  if (!view && Date.now() - rankT < 600000) return;
  rankT = Date.now();
  let left = C.MODES.length, unread = 0;
  C.MODES.forEach(function (m) {
    C.top(m, 'all', function (err, rows) {
      if (!err && rows) {
        const i = rows.findIndex(function (r) { return r.uid === uid; }), now = i < 0 ? 99 : i + 1, key = 'rr_rank_seen_' + m, seen = +(ls(key) || 0);
        if (view || !seen) { lsSet(key, String(now)); }
        else if (now > seen) { unread++; }
      }
      if (--left === 0) { rankUnread = view ? 0 : unread; ccBadgeDraw(); }
    });
  });
}
function ccWatchStart() {
  const C = RR.Cloud, me = C.me(), clan = me && me.clan ? me.clan : '';
  if (clan === ccWatchClan) return;
  if (ccWatch) ccWatch(); ccWatch = null; ccWatchClan = clan; ccUnread = 0; ccBadgeDraw();
  if (!clan || !C.ready()) return;
  ccWatch = C.clanChat(function (err, rows) {
    if (err || !rows) return;
    if (!$('scrClan').classList.contains('hide') && rows.length) { lsSet('rr_cc_seen', String(rows[0].t || Date.now())); }
    ccUnread = rows.filter(function (r) { return (r.t || 0) > ccSeen() && r.uid !== C.uid(); }).length; ccBadgeDraw();
  });
}
/* ---------- 交易所：世界頻道與玩家掛單 ----------
 * 用金幣買賣造型、頭飾、配件、寶石等級。掛單時先從自己身上扣掉（下架才退回），
 * 有人買下後，買家當場拿到東西，賣家下次打開交易所時收到金幣。 */
let wcOff = null, mkOff = null, wcRows = [], mkRows = [], mkTab = 'chat';
const TRADE_CATS = ['o', 'pet', 'hat', 'is', 'ms', 'fx', 'gs'];
function tradeLabel(kind, it) {
  if (kind === 'skin') return CAT_LABEL[it.cat] + '「' + ((catNames(it.cat) || [])[it.i] || '?') + '」';
  if (kind === 'acc') return '配件「' + (W.ACCS[it.i] || '?') + '」';
  return (W.GEMS[it.i] || '寶石') + ' 1 級';
}
/** 身上可以賣的東西（預設款不能賣） */
function tradeables(p) {
  const out = [];
  TRADE_CATS.forEach(function (cat) { (cat === 'hat' ? p.hats : p.own[cat]).forEach(function (i) { if (i > 0) out.push({ kind: 'skin', item: { cat: cat, i: i } }); }); });
  p.acc.forEach(function (i) { out.push({ kind: 'acc', item: { i: i } }); });
  p.gems.forEach(function (lv, i) { if (lv > 0) out.push({ kind: 'gem', item: { i: i } }); });
  return out;
}
function tradeHas(p, kind, it) {
  if (kind === 'skin') return (it.cat === 'hat' ? p.hats : p.own[it.cat] || []).indexOf(it.i) >= 0;
  if (kind === 'acc') return p.acc.indexOf(it.i) >= 0;
  return p.gems[it.i] > 0;
}
/** 買家能不能收：已經有的造型、配件不能再買；寶石最多到自己等級的上限 */
function tradeCanGet(p, kind, it) {
  if (kind === 'skin') return TRADE_CATS.indexOf(it.cat) >= 0 && !tradeHas(p, kind, it);
  if (kind === 'acc') return it.i > 0 && it.i < W.ACCS.length && p.acc.indexOf(it.i) < 0;
  return it.i >= 0 && it.i < 3 && p.gems[it.i] < gemCap(levelOf(p.xp));
}
function tradeTake(p, kind, it) {
  if (kind === 'skin') { const a = it.cat === 'hat' ? p.hats : p.own[it.cat]; a.splice(a.indexOf(it.i), 1); }
  else if (kind === 'acc') p.acc.splice(p.acc.indexOf(it.i), 1);
  else p.gems[it.i]--;
}
function tradeGive(p, kind, it) {
  if (kind === 'skin') (it.cat === 'hat' ? p.hats : p.own[it.cat]).push(it.i);
  else if (kind === 'acc') p.acc.push(it.i);
  else p.gems[it.i] = Math.min(GEM_TOP, p.gems[it.i] + 1);
}
function mkCoins() { const c = prog().coins; $('coinTag6').textContent = c; renderProg(); }
function marketOpen() {
  show('scrMarket'); mkCoins(); mkSetTab(mkTab);
  mkFillSelect();
  const C = RR.Cloud;
  if (!C || !C.ready()) { $('wcLog').textContent = ''; $('wcLog').appendChild(mk('p', 'ccEmpty', '世界頻道要先登入（Google、Apple、LINE、Facebook 或訪客）並連上網路。')); $('mkList').textContent = ''; $('mkList').appendChild(mk('p', 'ccEmpty', '交易所要先登入並連上網路才能看掛單。')); tmNote('快速組隊要先登入並連上網路。'); return; }
  if (wcOff) wcOff(); if (mkOff) mkOff();
  wcOff = C.worldChat(function (err, rows) { if (err) { mtoast(C.message(err), 'warn'); return; } wcRows = rows; wcDraw(); });
  mkOff = C.marketWatch(function (err, rows) { if (err) { mtoast(C.message(err), 'warn'); return; } mkRows = rows; mkDraw(); });
  if (tmOff) tmOff(); tmOff = C.roomsWatch(function (err, rows) { if (err) { tmNote(C.message(err)); return; } tmRows = rows; tmDraw(); });
  // 收款：自己賣出去的東西
  C.marketPayouts(function (err, rows) {
    if (err || !rows.length) return;
    const q = prog(); let sum = 0; rows.forEach(function (r) { sum += r.price; tradeLogAdd('sell', r.label, r.price, r.buyerName); }); q.coins += sum; progSave(q); mkCoins();
    if (!$('scrMarket').classList.contains('hide')) bannerShow('交易成功：賣出 ' + (rows.length > 1 ? rows.length + ' 件' : rows[0].label), '收到 ' + sum + ' 金幣');   // 已經離開交易所就不跳黃色通知（金幣照樣入帳）
    say('交易所收款：' + rows.map(function (r) { return r.buyerName + ' 買了你的' + r.label + '（' + r.price + ' 金幣）'; }).join('、') + '。共收到 ' + sum + ' 金幣。');
  });
  mkFillSelect();
}
let clanFrom = null, pickFrom = null, mkFrom = null;   // mkFrom：從小遊戲線上面板打開時記住那個小遊戲畫面，返回鍵回到那裡
function marketClose(keep) { if (wcOff) wcOff(); if (mkOff) mkOff(); if (tmOff) tmOff(); wcOff = mkOff = tmOff = null; bannerHide(); if (keep) return; const f = mkFrom; mkFrom = null; if (f && SCREENS.indexOf(f) >= 0) show(f); else showMenu(); }
/* 快速組隊：列出別人公開的房間，點「加入」或「快速加入」直接進房 */
let tmOff = null, tmRows = [];
function tmNote(t) { const l = $('tmList'); l.textContent = ''; l.appendChild(mk('p', 'ccEmpty', t)); }
function tmJoin(code) { mkFrom = null; if (wcOff) wcOff(); if (mkOff) mkOff(); if (tmOff) tmOff(); wcOff = mkOff = tmOff = null; $('scrMarket').classList.add('hide'); $('codeInput').value = code; joinRoom(); }
function tmDraw() {
  const l = $('tmList'); l.textContent = '';
  if (!tmRows.length) { tmNote('目前沒有公開的房間。按「建立房間」開一個，別人就能快速加入。'); return; }
  tmRows.forEach(function (r) {
    const row = mk('div', 'tmRow'), av = mk('span', 'ccAv', (r.hostName || '?').charAt(0)); av.style.background = '#f0c040';
    const info = mk('div', 'tmInfo'); info.appendChild(mk('b', null, (r.hostName || '玩家') + ' 的房間'));
    info.appendChild(mk('span', null, (MODE_NAME[r.mode] || LOBBY_MODE[r.mode] || '組隊回收') + (r.map ? '・' + r.map : '') + (r.play ? '・遊戲中' : '・等待中')));
    statsLink(av, r.host, r.hostName);
    const n = mk('span', 'tmN', (r.n | 0) + '/' + (r.max || 4));
    const bt = mk('button', 'btn primary', '加入'); bt.type = 'button'; bt.addEventListener('click', function () { if (MINI_KEYS.indexOf(r.mode) >= 0) miniJoin(r.mode, r.code); else tmJoin(r.code); });
    row.appendChild(av); row.appendChild(info); row.appendChild(n); row.appendChild(bt); l.appendChild(row);
  });
}
/** 房主：每 30 秒或人數改變時更新公開房間資料 */
let tmPubT = 0, tmPubKey = '';
function tmPublish() {
  if (S.mode !== 'host' || !S.sim || !RR.Cloud || !RR.Cloud.ready()) return;
  const n = S.sim.players.filter(function (p) { return !p.ai; }).length, play = S.sim.phase === 'play', key = n + '|' + play + '|' + S.sim.mode;
  if (key === tmPubKey && Date.now() - tmPubT < 30000) return;
  tmPubKey = key; tmPubT = Date.now();
  RR.Cloud.roomPublish(Net.code(), { mode: S.sim.mode, map: (W.MAPS[S.sim.map | 0] || {}).name || '', n: n, max: S.sim.mode === 'br' ? 6 : 4, play: play });
}
function mkSetTab(t) {
  if (t === 'clan') { marketClose(true); clanFrom = 'market'; clanOpen(); return; }
  mkTab = t;
  document.getElementById('scrMarket').classList.toggle('tmOn', t === 'team');
  Array.prototype.forEach.call(document.querySelectorAll('.mkTabs button'), function (b) { b.classList.toggle('on', b.dataset.tab === t); b.setAttribute('aria-selected', b.dataset.tab === t); });
  $('wcLog').classList.toggle('hide', t !== 'chat' && t !== 'team'); $('wcForm').classList.toggle('hide', t !== 'chat' && t !== 'team');
  $('mkList').classList.toggle('hide', t !== 'shop'); $('mkForm').classList.toggle('hide', t !== 'shop');
}
function wcDraw() {
  const my = RR.Cloud.uid(), log = $('wcLog');
  log.textContent = '';
  if (!wcRows.length) { log.appendChild(mk('p', 'ccEmpty', '世界頻道還沒有人說話。打個招呼，或喊價買賣。')); return; }
  let lastT = 0;
  wcRows.slice().reverse().forEach(function (m) {
    if ((m.t || 0) - lastT > 300000) { const d = new Date(m.t || 0); log.appendChild(mk('div', 'wcTime', String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'))); }
    lastT = m.t || 0;
    const mine = m.uid === my, r = mk('div', 'wcMsg' + (mine ? ' me' : '')), av = mk('span', 'wcAv', (m.name || '?').charAt(0)), body = mk('div', 'wcBody'), head = mk('div', 'wcHead');
    const img = mine ? ls('rr_avatar_img') : '';
    if (img) { av.textContent = ''; av.style.background = 'center / cover no-repeat url(' + img + ')'; } else av.style.background = (mine && ls('rr_avatar')) || ['#f0c040', '#6ad8ff', '#ff8a6a', '#9be564', '#c9a0ff'][((m.name || '').charCodeAt(0) || 0) % 5];
    head.appendChild(mk('b', null, mine ? '你' : (m.name || '玩家'))); if (m.lv) head.appendChild(mk('i', 'wcLv', 'Lv.' + m.lv));
    body.appendChild(head); body.appendChild(mk('div', 'wcText' + (/^【掛單】/.test(m.text) ? ' deal' : ''), m.text));
    statsLink(av, m.uid, m.name); statsLink(head, m.uid, m.name);
    r.appendChild(av); r.appendChild(body); log.appendChild(r);
  });
  log.scrollTop = log.scrollHeight;
}
function mkDraw() {
  const my = RR.Cloud.uid(), list = $('mkList'), p = prog();
  list.textContent = '';
  if (!mkRows.length) { list.appendChild(mk('p', 'ccEmpty', '目前沒有人掛單。用下面的欄位把你多的造型、配件或寶石賣掉。')); tradeLogDraw(list); return; }
  mkRows.forEach(function (o) {
    const mine = o.seller === my, card = mk('div', 'ccReq' + (mine ? ' me' : ''));
    card.appendChild(mk('div', 'ccWho', (mine ? '你' : o.sellerName) + ' 在賣'));
    const body = mk('div', 'ccBody'), info = mk('div', 'mkInfo');
    info.appendChild(mk('b', null, o.label)); info.appendChild(mk('span', null, o.price + ' 金幣')); body.appendChild(info);
    let btn;
    if (mine) {
      btn = mk('button', 'btn', '下架');
      btn.addEventListener('click', function () {
        btn.disabled = true;
        RR.Cloud.marketCancel(o.id, function (err, d) {
          if (err) { mtoast(err.code === 'sold' ? '已經有人買走了' : RR.Cloud.message(err), 'warn'); btn.disabled = false; return; }
          const q = prog(); tradeGive(q, d.kind, d.item); progSave(q); pushEquip(myEquip(q)); mkFillSelect();
          tradeLogAdd('cancel', d.label, 0); bannerShow('已下架：' + d.label, '物品已還給你'); mkDraw();
        });
      });
    } else {
      const ok = tradeCanGet(p, o.kind, o.item || {}), rich = p.coins >= o.price;
      btn = mk('button', 'btn' + (ok && rich ? ' primary' : ''), !ok ? (o.kind === 'gem' ? '已滿級' : '已擁有') : rich ? '買' : '金幣不夠');
      btn.disabled = !ok || !rich;
      btn.addEventListener('click', function () {
        ask('用 ' + o.price + ' 金幣買' + o.label + '？', function () {
          btn.disabled = true;
          RR.Cloud.marketBuy(o.id, function (err, d) {
            if (err) { mtoast(err.code === 'sold' || err.code === 'gone' ? '慢了一步，已經被買走了' : RR.Cloud.message(err), 'warn'); btn.disabled = false; return; }
            const q = prog(); q.coins = Math.max(0, q.coins - (d.price | 0)); if (tradeCanGet(q, d.kind, d.item)) tradeGive(q, d.kind, d.item); progSave(q);
            RR.Cloud.marketGot(o.id); mkCoins(); mkFillSelect();
            tradeLogAdd('buy', d.label, d.price, o.sellerName); bannerShow('交易成功：買到 ' + d.label, '花費 ' + (d.price | 0) + ' 金幣，已放進你的收藏');
          });
        });
      });
    }
    body.appendChild(btn); card.appendChild(body); list.appendChild(card);
  });
  tradeLogDraw(list);
}
/* 交易紀錄（存在本機，最近 50 筆）與成功橫幅 */
const TRADE_TXT = { buy: '買入', sell: '賣出', post: '掛單', cancel: '下架' };
function tradeLogList() { try { return JSON.parse(localStorage.getItem('rr_trades') || '[]'); } catch (e) { return []; } }
function tradeLogAdd(k, label, price, who) {
  lsSet('rr_trades', JSON.stringify([{ t: Date.now(), k: k, label: label || '', price: price | 0, who: who || '' }].concat(tradeLogList()).slice(0, 50)));
}
function tradeLogDel(i) {
  const l = tradeLogList(); l.splice(i, 1);
  lsSet('rr_trades', JSON.stringify(l)); mkDraw();
}
function tradeLogDraw(list) {
  const head = mk('div', 'sec', '交易紀錄');
  if (tradeLogList().length) {
    const clr = mk('button', 'btn', '清空'); clr.type = 'button';
    clr.addEventListener('click', function () { ask('清空所有交易紀錄？（只刪除本機紀錄，不影響物品）', function () { lsSet('rr_trades', '[]'); mkDraw(); }); });
    head.appendChild(clr);
  }
  list.appendChild(head);
  const logs = tradeLogList();
  if (!logs.length) { list.appendChild(mk('p', 'ccEmpty', '還沒有交易紀錄。')); return; }
  logs.forEach(function (x, i) {
    const d = new Date(x.t), tm = (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    const r = mk('div', 'srow'), nm = mk('span', 'nm', TRADE_TXT[x.k] + ' ' + x.label + (x.who ? '（' + x.who + '）' : ''));
    nm.appendChild(mk('small', null, '　' + tm)); r.appendChild(nm);
    r.appendChild(mk('span', 'sc', x.k === 'sell' ? '+' + x.price : x.k === 'buy' ? '-' + x.price : x.k === 'post' ? x.price + ' 金幣' : ''));
    const del = mk('button', 'btn', '刪'); del.type = 'button';
    del.addEventListener('click', function () { tradeLogDel(i); });
    r.appendChild(del);
    list.appendChild(r);
  });
}
/* 房間邀請：好友或同拾荒團的人送來的邀請，頂部橫幅顯示；每秒檢查一次是否過期（90 秒） */
let invRows = [], invOff = null;
const INV_TTL = 90000;
function invWatchStart() { if (invOff) invOff(); invOff = RR.Cloud.invitesWatch(function (rows) { invRows = rows; invRender(); }); }
function invWatchStop() { if (invOff) invOff(); invOff = null; invRows = []; invRender(); }
function invRender() {
  const now = Date.now(), el = $('invBanner');
  if (!el) return;
  invRows.forEach(function (x) { if (now - (Number(x.t) || 0) >= INV_TTL) RR.Cloud.inviteDismiss(x.from); });
  invRows = invRows.filter(function (x) { return x.from && now - (Number(x.t) || 0) < INV_TTL; }).sort(function (a, b) { return (b.t || 0) - (a.t || 0); });
  const x = invRows[0];
  if (!x) { el.classList.add('hide'); return; }
  el.querySelector('b').textContent = (x.fromName || '玩家') + ' 邀請你加入房間';
  el.querySelector('span').textContent = (LOBBY_MODE[x.mode] || '') + '　房間 ' + x.room;
  el.classList.remove('hide');
}
function invAccept() {
  const x = invRows[0]; if (!x) return;
  RR.Cloud.inviteDismiss(x.from); invRows = invRows.slice(1); invRender();
  if (S.mode) leave();
  $('codeInput').value = x.room; joinRoom();
}
function invDecline() {
  const x = invRows[0]; if (!x) return;
  RR.Cloud.inviteDismiss(x.from); invRows = invRows.slice(1); invRender();
}
/* 房間內的「邀請朋友」：列出好友與拾荒團成員，各自按一下送出邀請 */
function invPickOpen() {
  const C = RR.Cloud, room = Net.code && Net.code(), list = $('invList');
  if (!room) { say('先建立或加入房間，才能邀請朋友。'); return; }
  list.textContent = '讀取中…'; $('invPick').classList.remove('hide');
  C.friends(function (err, fr) {
    C.clan(function (e2, cl) {
      list.textContent = ''; const seen = new Set();
      const section = function (title, people, fail) {
        list.appendChild(mk('p', 'note', title));
        if (fail) { list.appendChild(mk('p', 'note', '讀取失敗')); return; }
        if (!people.length) { list.appendChild(mk('p', 'note', '（沒有人）')); return; }
        people.forEach(function (p) {
          if (!p.uid || p.uid === C.uid() || seen.has(p.uid)) return; seen.add(p.uid);
          const r = mk('div', 'srow'); r.appendChild(mk('span', 'nm', p.name || '玩家'));
          const b = mk('button', 'btn primary', '邀請'); b.type = 'button';
          b.addEventListener('click', function () { b.disabled = true; C.inviteSend(p.uid, room, S.gmode, function (e) { b.textContent = e ? '失敗' : '已送出'; }); });
          r.appendChild(b); list.appendChild(r);
        });
      };
      section('好友', err ? [] : fr || [], err);
      section('拾荒團', e2 || !cl || !cl.members ? [] : cl.members, e2);
    });
  });
}
setInterval(invRender, 1000);

let bannerT = null, bannerEnd = 0, bannerWatch = null;
function bannerShow(title, sub) {
  const el = $('banner'); el.querySelector('b').textContent = title; el.querySelector('span').textContent = sub || '';
  el.classList.add('show'); clearTimeout(bannerT); bannerT = setTimeout(bannerHide, 10000);
  bannerEnd = Date.now() + 10000; clearInterval(bannerWatch); bannerWatch = setInterval(function () { if (Date.now() >= bannerEnd) bannerHide(); }, 500);   // 手機背景節流時仍會在期限後收起
}
function bannerHide() { clearTimeout(bannerT); clearInterval(bannerWatch); bannerWatch = null; $('banner').classList.remove('show'); }
function mkFillSelect() {
  const sel = $('mkItem'), list = tradeables(prog());
  sel.textContent = '';
  if (!list.length) { const op = mk('option', null, '沒有可以賣的東西'); op.value = ''; sel.appendChild(op); return; }
  list.forEach(function (t, k) { const op = mk('option', null, tradeLabel(t.kind, t.item)); op.value = String(k); sel.appendChild(op); });
}
/** 掛單價格上限（同時要與 firestore.rules 的 price 上限一致） */
const MARKET_MAX = 1000;
function mkPost() {
  const C = RR.Cloud; if (!C || !C.ready()) { mtoast('要先登入並連上網路', 'warn'); return; }
  const list = tradeables(prog()), t = list[+$('mkItem').value], price = Math.floor(+$('mkPrice').value);
  if (!t) { mtoast('先選要賣的東西', 'warn'); return; }
  if (!(price >= 1 && price <= MARKET_MAX)) { mtoast('價格要在 1～' + MARKET_MAX + ' 金幣之間', 'warn'); return; }
  const label = tradeLabel(t.kind, t.item), q = prog();
  if (!tradeHas(q, t.kind, t.item)) return;
  tradeTake(q, t.kind, t.item); progSave(q); pushEquip(myEquip(q));   // 先扣掉，失敗再還
  C.marketPost(t.kind, t.item, label, price, function (err) {
    if (err) { const q2 = prog(); tradeGive(q2, t.kind, t.item); progSave(q2); mtoast(C.message(err), 'warn'); mkFillSelect(); return; }
    $('mkPrice').value = ''; mkFillSelect(); tradeLogAdd('post', label, price); bannerShow('掛單成功：' + label, price + ' 金幣，等待買家'); mkDraw();
    C.worldSay('【掛單】' + label + '，' + price + ' 金幣，到交易所的「掛單」買', function () {});
  });
}

function clanOpen() {
  lsSet('rr_cc_seen', String(Date.now())); ccUnread = 0; ccBadgeDraw();
  show('scrClan'); $('coinTag5').textContent = prog().coins; ccAskDraw();
  const C = RR.Cloud, me = C.me();
  $('ccName').textContent = me && me.clanName ? me.clanName : '拾荒團聊天';
  if (!C.ready()) { ccNote('拾荒團聊天要先用 Google 或訪客登入並連上網路。'); return; }
  if (!me || !me.clan) { ccNote('你還沒加入拾荒團。', '去加入或建立拾荒團'); return; }
  ccNote('讀取中…');
  if (ccOff) ccOff();
  ccOff = C.clanChat(function (err, rows) { if (err) { ccNote(C.message(err)); return; } ccRows = rows; ccDraw(); });
  clearInterval(ccTimer); ccTimer = setInterval(ccAskDraw, 30000);
}
function clanClose() {
  if (ccOff) ccOff(); ccOff = null; clearInterval(ccTimer);
  const f = clanFrom; clanFrom = null;
  if (f === 'market') { marketOpen(); return; }
  showMenu();
  if (f === 'social') { socTab = 'clan'; $('scrSocial').classList.remove('hide'); renderSocial(); }
}
function ccAskDraw() {
  const left = (prog().askAt || 0) + ASK_CD - Date.now();
  $('ccAsk').disabled = left > 0; $('ccAskT').textContent = left > 0 ? hm(left) : '隊友捐給你';
}
function ccDraw() {
  const C = RR.Cloud, my = C.uid(), log = $('ccLog'), atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  log.textContent = '';
  if (!ccRows.length) { log.appendChild(mk('p', 'ccEmpty', '還沒有人說話。打個招呼，或請求金幣。')); return; }
  ccRows.slice().reverse().forEach(function (m) {
    const mine = m.uid === my;
    if (m.k === 'say') {
      const r = mk('div', 'ccMsg' + (mine ? ' me' : '')), head = mk('div', 'ccHead'), av = mk('span', 'ccAv', (m.name || '?').charAt(0));
      const myImg = mine ? ls('rr_avatar_img') : '';
      if (myImg) { av.textContent = ''; av.style.background = 'center / cover no-repeat url(' + myImg + ')'; } else { av.style.background = m.av || '#f0c040'; }
      head.appendChild(av); head.appendChild(mk('b', null, (mine ? '你' : m.name) + (m.lv ? '　Lv.' + m.lv : ''))); statsLink(head, m.uid, m.name);
      r.appendChild(head); r.appendChild(mk('span', null, m.text)); log.appendChild(r); return;
    }
    if (m.k !== 'req') return;
    const got = m.got | 0, need = m.need | 0, gave = (m.donors && m.donors[my]) | 0;
    const card = mk('div', 'ccReq' + (mine ? ' me' : ''));
    { const who = mk('div', 'ccWho'), av = mk('span', 'ccAv', (m.name || '?').charAt(0)), myImg = mine ? ls('rr_avatar_img') : '';
      if (myImg) { av.textContent = ''; av.style.background = 'center / cover no-repeat url(' + myImg + ')'; } else av.style.background = m.av || '#f0c040';
      who.appendChild(av); who.appendChild(mk('span', null, (mine ? '你' : m.name) + ' 正在請求金幣')); statsLink(who, m.uid, m.name); card.appendChild(who); }
    const body = mk('div', 'ccBody'), bar = mk('div', 'ccMeter'), fill = mk('i');
    fill.style.width = Math.min(100, got / need * 100) + '%'; bar.appendChild(fill); bar.appendChild(mk('span', null, got + ' / ' + need)); body.appendChild(bar);
    let btn;
    if (mine) {
      const n = got - (m.claimed | 0);
      btn = mk('button', 'btn' + (n > 0 ? ' primary' : ''), n > 0 ? '領取 +' + n : got >= need ? '已領完' : '等隊友捐');
      btn.disabled = n <= 0;
      btn.addEventListener('click', function () { btn.disabled = true; C.clanClaim(m.id, function (err, k) { if (err) { mtoast(C.message(err), 'warn'); btn.disabled = false; return; } if (k > 0) { const q = prog(); q.coins += k; progSave(q); renderProg(); $('coinTag5').textContent = q.coins; mtoast('領到金幣 +' + k, 'good'); } }); });
    } else {
      const full = got >= need, max = gave >= C.GIVE_MAX;
      btn = mk('button', 'btn' + (full || max ? '' : ' primary'), full ? '已收滿' : max ? '已捐 ' + gave : '捐 ' + C.GIVE);
      btn.disabled = full || max;
      btn.addEventListener('click', function () {
        const q = prog(); if (q.coins < C.GIVE) { mtoast('金幣不夠捐', 'warn'); return; }
        btn.disabled = true;
        C.clanGive(m.id, function (err) {
          if (err) { mtoast(C.message(err), 'warn'); btn.disabled = false; return; }
          const q2 = prog(); q2.coins -= C.GIVE; q2.xp += 10; progSave(q2); renderProg(); $('coinTag5').textContent = q2.coins;
          mtoast('捐了 ' + C.GIVE + ' 金幣，經驗 +10', 'good');
        });
      });
    }
    body.appendChild(btn); card.appendChild(body); log.appendChild(card);
  });
  if (atEnd || !ccDraw.did) log.scrollTop = log.scrollHeight;
  ccDraw.did = true;
}
function ccSend() {
  const el = $('ccInput'), text = el.value.trim(); if (!text) return;
  if (Date.now() - ccLast < 1500) { mtoast('說慢一點'); return; }
  ccLast = Date.now(); el.value = '';
  RR.Cloud.clanSay(text, function (err) { if (err) mtoast(RR.Cloud.message(err), 'warn'); });
}
function ccAsk() {
  const p = prog(); if ((p.askAt || 0) + ASK_CD > Date.now()) return;
  $('ccAsk').disabled = true;
  RR.Cloud.clanAsk(function (err) {
    if (err) { mtoast(RR.Cloud.message(err), 'warn'); ccAskDraw(); return; }
    const q = prog(); q.askAt = Date.now(); progSave(q); ccAskDraw(); mtoast('已請求，隊友捐了就能領', 'good');
  });
}
/* ---------- 成長系統（存在這台裝置上）：金幣、經驗、每日任務、頭飾 ---------- */
const HAT_COST = [0, 60, 100, 150, 250, 400];
const LIMITED_HAT = 6;   // 冠軍王冠：不進商店、不進轉蛋，只給上週週排行榜各模式前 3 名
const MISSIONS = [['完成 1 天', 1, 30], ['團隊累計賺到 $800', 800, 40], ['拿到一次 3 顆星', 1, 50]];
function today() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
function prog() {
  let p = null; try { p = JSON.parse(ls('rr_prog') || 'null'); } catch (e) {}
  if (!p || typeof p !== 'object') p = {};
  p.coins = Math.max(0, Math.floor(+p.coins || 0)); p.xp = Math.max(0, Math.floor(+p.xp || 0));
  if (!Array.isArray(p.hats)) p.hats = [0];
  if (!p.own || typeof p.own !== 'object') p.own = {};
  ['o', 'pet', 'is', 'ms', 'fx', 'gun', 'gs'].forEach(function (k) { if (!Array.isArray(p.own[k])) p.own[k] = [0]; });
  if (!Array.isArray(p.acc)) p.acc = [];
  if (!Array.isArray(p.gems) || p.gems.length !== 3) p.gems = [0, 0, 0];
  if (p.day !== today() || !Array.isArray(p.m)) { p.day = today(); p.m = [0, 0, 0]; p.done = [false, false, false]; }
  if (!Array.isArray(p.done)) p.done = [false, false, false];
  if (!p.st || typeof p.st !== 'object') p.st = {};
  ['games', 'wins', 'mk', 'brWins', 'coop', 'hunt', 'td'].forEach(function (k) { p.st[k] = Math.max(0, Math.floor(+p.st[k] || 0)); });
  if (!Array.isArray(p.ach)) p.ach = [];
  if (typeof p.region !== 'number') p.region = 0;   // 預設台灣，玩家可自行選擇
  p.region = Math.max(0, Math.min(1, p.region | 0));
  return p;
}
function progSave(p) { lsSet('rr_prog', JSON.stringify(p)); if (RR.Cloud) RR.Cloud.saveSoon(); }
// 等級 1～100：升到 Lv.L 需要的總經驗 = 60 × (L−1)^1.6（越後面越難，但 100 等打得到）
const LV_MAX = 100, LV_POW = 1.6;
function xpAt(lv) { return Math.ceil(60 * Math.pow(Math.max(0, lv - 1), LV_POW)); }
function levelOf(xp) { let lv = Math.min(LV_MAX, 1 + Math.floor(Math.pow(Math.max(0, xp) / 60, 1 / LV_POW) + 1e-9)); while (lv < LV_MAX && xp >= xpAt(lv + 1)) lv++; while (lv > 1 && xp < xpAt(lv)) lv--; return lv; }
/** 等級說明：怎麼拿經驗、每 10 等解鎖什麼 */
/* ---------- 怪物卡牌（js/cards.js）：玩法小選單、結算獎勵 ---------- */
function cardOpts() { let o = null; try { o = JSON.parse(ls('rr_card') || 'null'); } catch (e) {} o = o || {}; return { opp: [1, 2, 3].indexOf(o.opp) >= 0 ? o.opp : 3, hand: o.hand === 5 ? 5 : 7 }; }
function cardOptsText() { const o = cardOpts(); return '對手 ' + o.opp + ' 人・' + (o.hand === 5 ? '快速' : '標準'); }
function cardOptsOpen() {
  const o = cardOpts(), mark = function () {
    const c = cardOpts();
    Array.prototype.forEach.call($('coOpp').children, function (b) { b.classList.toggle('primary', +b.dataset.v === c.opp); });
    Array.prototype.forEach.call($('coHand').children, function (b) { b.classList.toggle('primary', +b.dataset.v === c.hand); });
  };
  void o; mark(); $('cardOpts').classList.remove('hide');
  $('coOpp').onclick = function (e) { const b = e.target.closest('[data-v]'); if (!b) return; const c = cardOpts(); c.opp = +b.dataset.v; lsSet('rr_card', JSON.stringify(c)); mark(); };
  $('coHand').onclick = function (e) { const b = e.target.closest('[data-v]'); if (!b) return; const c = cardOpts(); c.hand = +b.dataset.v; lsSet('rr_card', JSON.stringify(c)); mark(); };
}
/* ---------- 等級獎勵：Lv.2～100 每一等都有獎勵，升級後到這裡領 ----------
 * 每 10 等：新背包（升到就自動得到）；固定幾等送造型；其他等級送金幣（10 + 等級）。造型已經有了就換 25 金幣。 */
const LV_ITEM = { 5: ['hat', 1], 15: ['o', 1], 25: ['pet', 1], 35: ['gs', 1], 45: ['fx', 1], 55: ['is', 1], 65: ['ms', 1], 75: ['o', 3], 85: ['gs', 3], 95: ['hat', 5] };
function lvReward(lv) {
  if (lv % 10 === 0) return lv === 100 ? ['bag', 10, 1000] : ['bag', lv / 10];
  if (LV_ITEM[lv]) return LV_ITEM[lv];
  return ['coin', 10 + lv];
}
function lvRwName(r) { return r[0] === 'bag' ? W.BAG_TIERS[r[1]] + (r[2] ? ' + ' + r[2] + ' 金幣' : '') : r[0] === 'coin' ? r[1] + ' 金幣' : catNames(r[0])[r[1]]; }
function lvGot(p, lv) { const r = lvReward(lv); return r[0] === 'bag' && !r[2] ? levelOf(p.xp) >= lv : (Array.isArray(p.lvc) && p.lvc.indexOf(lv) >= 0); }
function lvCanClaim(p, lv) { return lv >= 2 && levelOf(p.xp) >= lv && !lvGot(p, lv); }
function lvClaimable(p) { let n = 0; for (let l = 2; l <= levelOf(p.xp); l++) if (lvCanClaim(p, l)) n++; return n; }
/** 領一個等級的獎勵（不存檔），回傳文字 */
function lvGive(p, lv) {
  const r = lvReward(lv); if (!Array.isArray(p.lvc)) p.lvc = []; p.lvc.push(lv);
  if (r[0] === 'coin') { p.coins += r[1]; return '+' + r[1] + ' 金幣'; }
  if (r[0] === 'bag') { p.coins += r[2] | 0; return '+' + (r[2] | 0) + ' 金幣'; }
  if (owns(p, r[0], r[1])) { p.coins += 25; return '「' + lvRwName(r) + '」已經有了，換成 25 金幣'; }
  if (r[0] === 'hat') p.hats.push(r[1]); else p.own[r[0]].push(r[1]);
  return '得到「' + lvRwName(r) + '」';
}
let lvSel = 2;
function lvSelect(lv) {
  const p = prog(), r = lvReward(lv); lvSel = lv;
  Array.prototype.forEach.call($('lvsCards').children, function (c) { const on = +c.dataset.lv === lv; c.classList.toggle('sel', on); if (on) c.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
  $('lvsKind').textContent = 'Lv.' + lv + '　' + (r[0] === 'bag' ? '背包' : r[0] === 'coin' ? '金幣' : CAT_LABEL[r[0]]);
  $('lvsName').textContent = lvRwName(r);
  $('lvsDesc').textContent = r[0] === 'bag' ? '背包 ' + (W.BAG_MAX + r[1]) + ' 格，一趟可以多帶回收物。升到 Lv.' + lv + ' 自動得到。' : r[0] === 'coin' ? '直接得到 ' + r[1] + ' 金幣。' : segDesc([r[0], r[1]], p);
  const got = lvGot(p, lv), can = lvCanClaim(p, lv), btn = $('lvsGet');
  btn.disabled = !can; btn.querySelector('b').textContent = got ? '已獲得' : can ? '領取' : '需要 Lv.' + lv;
  btn.classList.toggle('done', got);
  const cv = $('lvsCanvas'), ic = $('lvsIcon'), look = myLook(); let three = false;
  if (r[0] === 'gs') { Game.gunPreview(cv, look.gun, r[1]); three = true; }
  else if (r[0] === 'o' || r[0] === 'pet' || r[0] === 'hat') { Game.preview(cv, look.c, look.w, r[0] === 'hat' ? r[1] : look.h, r[0] === 'o' ? r[1] : look.o, r[0] === 'pet' ? r[1] : look.pet, true); three = true; }
  cv.classList.toggle('hide', !three); ic.classList.toggle('hide', three); ic.innerHTML = three ? '' : iconSvg(r[0] === 'bag' ? 'bag' : r[0]);
}
function lvsDraw(keepSel) {
  const p = prog(), me = levelOf(p.xp), box = $('lvsCards'), sig = me + ':' + (p.lvc || []).length, same = box._sig === sig && box.children.length > 0; if (!same) { box.textContent = ''; box._sig = sig; }
  $('lvsLv').textContent = me >= LV_MAX ? 'Lv.100 滿等' : 'Lv.' + me;
  $('lvsXp').textContent = me >= LV_MAX ? '' : '再 ' + (xpAt(me + 1) - p.xp) + ' 經驗升到 Lv.' + (me + 1);
  const n = lvClaimable(p); $('lvsAll').disabled = !n; $('lvsAll').textContent = n ? '全部領取（' + n + '）' : '全部領取';
  if (!same) for (let l = 2; l <= LV_MAX; l++) {
    const r = lvReward(l), got = lvGot(p, l), can = lvCanClaim(p, l);
    const c = document.createElement('button'); c.type = 'button'; c.dataset.lv = l;
    c.className = 'lvsCard t-' + r[0] + (got ? ' got' : can ? ' can' : ' lock') + (l % 10 === 0 ? ' big' : '');
    c.innerHTML = '<span class="lvsN">Lv.' + l + '</span><span class="lvsIc">' + iconSvg(r[0] === 'bag' ? 'bag' : r[0]) + '</span><span class="lvsNm"></span><span class="lvsSt">' + (got ? '已獲得' : can ? '領取' : '') + '</span>';
    c.querySelector('.lvsNm').textContent = lvRwName(r); lazyPic(c, c.querySelector('.lvsIc'), r[0], r[1]);
    c.addEventListener('click', function () { if (lvSel === l && lvCanClaim(prog(), l)) lvClaim(l); else lvSelect(l); });
    box.appendChild(c);
  }
  // 進度條：寬度跟卡片列一樣，填到目前等級
  const cards = box.children, last = cards[Math.min(cards.length - 1, Math.max(0, me - 2))];
  $('lvsFill').style.width = (me >= LV_MAX ? box.scrollWidth : last ? last.offsetLeft + last.offsetWidth / 2 : 0) + 'px';
  $('lvsTrack').querySelector('.lvsBar').style.width = box.scrollWidth + 'px';
  const first = Array.prototype.find.call(cards, function (c) { return c.classList.contains('can'); });
  const sel = keepSel ? lvSel : first ? +first.dataset.lv : Math.min(LV_MAX, Math.max(2, me + 1));
  lvSelect(sel);
  const sc = box.children[sel - 2]; if (sc && !keepSel) $('lvsTrack').scrollLeft = Math.max(0, sc.offsetLeft - $('lvsTrack').clientWidth / 2 + sc.offsetWidth / 2);
}
function lvClaim(lv) {
  const p = prog(); if (!lvCanClaim(p, lv)) return;
  const t = lvGive(p, lv); progSave(p); renderProg(); Sfx.coin && Sfx.coin(); mtoast('Lv.' + lv + ' 獎勵：' + t, 'good'); lvsDraw(true);
}
function lvClaimAll() {
  const p = prog(); let n = 0, coins0 = p.coins; const items = [];
  for (let l = 2; l <= levelOf(p.xp); l++) if (lvCanClaim(p, l)) { const t = lvGive(p, l); n++; if (t.indexOf('得到') === 0) items.push(t.slice(2)); }
  if (!n) return; progSave(p); renderProg(); Sfx.coin && Sfx.coin();
  mtoast('領了 ' + n + ' 個獎勵：金幣 +' + (p.coins - coins0) + (items.length ? '，' + items.join('、') : ''), 'good'); lvsDraw(true);
}
function lvsOpen() { show('scrLevel'); lvsDraw(false); }
function lvDotDraw() { const d = $('lvDot'); if (d) d.classList.toggle('on', lvClaimable(prog()) > 0); }
/** 等級說明：怎麼拿經驗、每 10 等解鎖什麼 */
function lvInfoOpen() {
  const p = prog(), lv = levelOf(p.xp), body = $('lvBody'); body.textContent = '';
  $('lvNow').textContent = lv >= LV_MAX ? '你已經是滿級 Lv.100！' : '你現在 Lv.' + lv + '，經驗 ' + p.xp + '，再 ' + (xpAt(lv + 1) - p.xp) + ' 升到 Lv.' + (lv + 1) + '。';
  const sec = function (t) { const b = document.createElement('b'); b.className = 'lvSec'; b.textContent = t; body.appendChild(b); };
  const line = function (t) { const d = document.createElement('p'); d.textContent = t; body.appendChild(d); return d; };
  sec('怎麼拿經驗');
  ['每打完一局：拿到的金幣 + 10', '廢墟生存戰：擊倒越多、名次越前面越多', 'AR 抓怪、AR 迷宮：每天有次數上限', '送朋友金幣：+10'].forEach(line);
  sec('每 10 等換一個更好的背包');
  const tbl = document.createElement('div'); tbl.className = 'lvTbl'; body.appendChild(tbl);
  for (let t = 0; t <= 10; t++) {
    const at = t === 0 ? 1 : t * 10;
    const row = document.createElement('div'); row.className = 'lvRow' + (W.bagTierOf(lv) >= t ? ' ok' : '') + (W.bagTierOf(lv) === t ? ' cur' : '');
    const a = document.createElement('span'); a.className = 'lvAt'; a.textContent = 'Lv.' + at;
    const b = document.createElement('span'); b.className = 'lvBag'; b.textContent = W.BAG_TIERS[t] + '　' + (W.BAG_MAX + t) + ' 格';
    const c = document.createElement('small'); c.textContent = (t ? '背包 +1 格' : '起始背包') + '　需要 ' + xpAt(at) + ' 經驗';
    row.appendChild(a); row.appendChild(b); row.appendChild(c); tbl.appendChild(row);
  }
  sec('其他');
  ['回收物有稀有度：地上的光圈灰色普通、綠色優良、藍色稀有、金色傳說，越稀有越值錢', '有些拾荒團要求最低等級才能加入', '滿級 Lv.100 拿到傳說背包'].forEach(line);
  $('lvInfo').classList.remove('hide');
}
/** 金幣數字：變多變少時滾過去，不是瞬間跳 */
function coinRoll(to) {
  const put = function (v) { ['coinTag', 'coinTag2', 'coinTag7'].forEach(function (i) { $(i).textContent = v; }); }, from = coinRoll.v; cancelAnimationFrame(coinRoll.r); clearTimeout(coinRoll.t);
  if (from == null || from === to || document.hidden || Math.abs(to - from) < 2) { coinRoll.v = to; put(to); return; }
  const t0 = performance.now(), D = Math.min(900, 350 + Math.abs(to - from));
  const step = function (t) { const k = Math.max(0, Math.min(1, (t - t0) / D)), e = 1 - Math.pow(1 - k, 3); coinRoll.v = Math.round(from + (to - from) * e); put(coinRoll.v); if (k < 1) coinRoll.r = requestAnimationFrame(step); };
  coinRoll.r = requestAnimationFrame(step); coinRoll.t = setTimeout(function () { cancelAnimationFrame(coinRoll.r); coinRoll.v = to; put(to); }, D + 120);
  ['coinTag', 'coinTag2', 'coinTag7'].forEach(function (i) { const e = $(i); if (e.offsetParent && e.animate) e.animate([{ transform: 'none' }, { transform: 'translateY(-2px) scale(1.18)', offset: 0.3 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' }); });
}
function renderProg() {
  const p = prog(), lv = levelOf(p.xp), lo = xpAt(lv), hi = lv >= LV_MAX ? lo + 1 : xpAt(lv + 1);
  $('lvTag').textContent = lv; lvDotDraw(); coinRoll(p.coins);
  $('bagTag').textContent = W.BAG_TIERS[W.bagTierOf(lv)].replace('背包', '');
  $('xpFill').style.width = (lv >= LV_MAX ? 100 : Math.min(100, (p.xp - lo) / (hi - lo) * 100)) + '%';
  const box = $('missions'); box.textContent = '';
  MISSIONS.forEach(function (m, i) {
    const row = document.createElement('div'); if (p.done[i]) row.className = 'ok';
    const t = document.createElement('span'); t.textContent = (p.done[i] ? '✓ ' : '') + m[0];
    const s = document.createElement('small'); s.textContent = p.done[i] ? '已領 +' + m[2] : Math.min(p.m[i], m[1]) + ' / ' + m[1] + '，金幣 +' + m[2];
    row.appendChild(t); row.appendChild(s); box.appendChild(row);
  });
  { const fm = $('fsMis'); if (fm) fm.textContent = p.done.filter(Boolean).length + ' / ' + MISSIONS.length + ' 完成'; }
}
// 本週主打模式：每週輪一個主玩法，打這個模式金幣 ×1.5（大廳卡片標 ×1.5）
const FEAT_MODES = ['hunt', 'escape', 'td', 'relic', 'coop'];
function featMode() { return FEAT_MODES[((RR.Cloud.weekId() % FEAT_MODES.length) + FEAT_MODES.length) % FEAT_MODES.length]; }
// 星等：過關 1 顆，再依模式加：限時模式看剩餘時間比例、死守看回收車血量、其他看超過目標 30% 和剩 60 秒以上
function starsOf(e) {
  if (!e.win) return 0;
  if (S.gmode === 'escape' || S.gmode === 'relic') { const left = e.time / (e.tm || 150); return 1 + (left >= 0.25 ? 1 : 0) + (left >= 0.5 ? 1 : 0); }
  if (S.gmode === 'td') return 1 + (e.core >= 70 ? 1 : 0) + (e.core >= 100 ? 1 : 0);
  return 1 + (e.money >= e.quota * 1.3 ? 1 : 0) + (e.time >= 60 ? 1 : 0);
}
// 一局結束時結算：回傳要顯示的文字
function progOnResult(e, stars) {
  const p = prog(), fm = (S.gmode || 'coop') === featMode() ? 1.5 : 1;
  const coins = Math.round((e.win ? Math.floor(e.money / 10) + stars * 10 : Math.floor(e.money / 20)) * fm), xp = coins + 10;
  const lv0 = levelOf(p.xp); S.xpFrom = p.xp;
  p.coins += coins; p.xp += xp;
  const bagUp = W.bagTierOf(levelOf(p.xp)) > W.bagTierOf(lv0) ? W.BAG_TIERS[W.bagTierOf(levelOf(p.xp))] : '';
  if (e.win) p.m[0] += 1;
  p.m[1] += e.money; if (stars >= 3) p.m[2] += 1;
  let bonus = 0;
  MISSIONS.forEach(function (m, i) { if (!p.done[i] && p.m[i] >= m[1]) { p.done[i] = true; p.coins += m[2]; bonus += m[2]; } });
  progSave(p);
  const lvUp = levelOf(p.xp) > lv0 ? '，升到 Lv.' + levelOf(p.xp) + '（大廳點等級領獎勵）' : '';
  return '金幣 +' + coins + '，經驗 +' + xp + (bonus ? '，每日任務完成 +' + bonus : '') + (bagUp ? '，解鎖' + bagUp + '（背包 +1 格）' : '') + lvUp;
}
function myMap() { const m = parseInt(ls('rr_map') || '0', 10) || 0; return m >= 0 && m < W.RUIN_N ? m : 0; }
function randMapOn() { return ls('rr_randmap') === '1'; }
function pickRuinMap() { return randMapOn() ? Math.floor(Math.random() * W.RUIN_N) : myMap(); }   // 隨機地圖：每局開始時抽一張廢墟地圖
// 大逃殺單人局：選的是室內圖就改抽一張戶外圖，走廊裡看不到縮圈也看不到空投
function brMap() { const m = pickRuinMap(); if (W.MAPS[m].theme.open) return m; const o = []; for (let i = 0; i < W.RUIN_N; i++) if (W.MAPS[i].theme.open) o.push(i); return o[Math.floor(Math.random() * o.length)]; }
function rosterEntry(id) { for (let i = 0; i < S.roster.length; i++) if (S.roster[i].id === id) return S.roster[i]; return null; }

// 單機小遊戲的金幣：每天最多 60
function miniReward(n, why, el, add) {
  const p = prog(), d = today();
  if (p.miniDay !== d) { p.miniDay = d; p.miniGot = 0; }
  const give = Math.max(0, Math.min(n, 60 - (p.miniGot | 0)));
  const txt = give > 0 ? '金幣 +' + give : '今天小遊戲金幣已經拿滿（每天 60）';
  if (give > 0) { p.miniGot = (p.miniGot | 0) + give; p.coins += give; progSave(p); renderProg(); }
  if (el) el.textContent = add && el.textContent ? el.textContent + '，' + txt : txt;
}
RR.UI = { say: say, miniReward: miniReward };
// 槍的數值條：傷害（單發×顆數）、射速、射程、彈量，用最強的那把當 100%
// 槍的分類（依 W.GUNS 的順序）；之後新增的槍沒寫分類就放「特殊武器」
const GUN_CATS = ['手槍', '突擊步槍', '衝鋒槍', '霰彈槍', '狙擊槍', '機槍', '特殊武器'];
const GUN_CAT = [0, 3, 1, 2, 4, 4, 5, 4, 1, 3, 2, 5, 6, 6, 6, 6, 5, 1, 3, 6, 4, 6, 6, 6];
function gunCat(i) { const c = GUN_CAT[i]; return c == null ? 6 : c; }
function renderGunStats(i) {
  const box = $('gStats'); if (!box) return;
  const G = W.GUNS[i], all = W.GUNS;
  const v = function (g) { return [g.dmg * g.n, 1 / g.cd, g.range, g.clip[1], 1 - Math.min(0.25, g.spread) * 3, 1 / g.reload]; }, mx = [0, 0, 0, 0, 0, 0];
  all.forEach(function (g) { v(g).forEach(function (x, k) { mx[k] = Math.max(mx[k], x); }); });
  const vals = v(G), names = ['傷害', '射速', '射程', '彈量', '命中', '換彈'];
  box.textContent = '';
  const cat = document.createElement('p'); cat.className = 'gCatTag'; cat.textContent = GUN_CATS[gunCat(i)]; box.appendChild(cat);
  const title = document.createElement('p'); title.className = 'gNote';
  title.textContent = G.name + (G.n > 1 ? '：一次 ' + G.n + ' 顆，近距離很強' : G.auto ? '：按住連發' : G.range >= 70 ? '：一發入魂，射得最遠' : '：穩定好用') + '。回收任務每天 ' + G.clip[0] + ' 發，命中讓怪物暈 ' + G.stun + ' 秒。';
  box.appendChild(title);
  vals.forEach(function (x, k) {
    const row = document.createElement('div'); row.className = 'gRow';
    row.innerHTML = '<span></span><i><b></b></i>'; row.firstChild.textContent = names[k];
    row.querySelector('b').style.width = Math.max(6, Math.round(x / mx[k] * 100)) + '%'; box.appendChild(row);
  });
}

/* ---------- 聊天 ---------- */
function chatAdd(name, text, slot) {
  const log = $('chatLog'), line = document.createElement('div');
  if (name == null) { line.className = 'sys'; line.textContent = text; }
  else {
    const b = document.createElement('b'); b.textContent = name + '：'; b.style.color = CSSCOL[(slot || 0) % 4];
    line.appendChild(b); line.appendChild(document.createTextNode(text));
  }
  log.appendChild(line);
  while (log.children.length > 30) log.removeChild(log.firstChild);
  setTimeout(function () { line.classList.add('old'); }, 9000);
}
function chatOpen(on) {
  document.body.classList.toggle('chatting', !!on);
  if (on) { try { if (document.exitPointerLock) document.exitPointerLock(); } catch (e) {} setTimeout(function () { $('chatInput').focus(); }, 30); }
  else $('chatInput').blur();
}
function chatSend() {
  const el = $('chatInput'), text = el.value.replace(/\s+/g, ' ').trim().slice(0, 80);
  el.value = '';
  if (document.body.classList.contains('playing')) chatOpen(false);
  if (!text || !S.mode) return;
  if (S.mode === 'client') Net.send({ t: 'chat', text: text });
  else hostChat(S.myId, text);
}
function hostChat(id, text) {
  if (!S.sim || !S.sim.player(id)) return;
  text = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!text) return;
  const now = Date.now(), r = S.chatRate[id] || (S.chatRate[id] = []);
  while (r.length && now - r[0] > 4000) r.shift();
  if (r.length >= 5) return;            // 防洗頻：4 秒內最多 5 則
  r.push(now);
  hostBroadcast({ t: 'chat', id: id, text: text });
}

/* ---------- 訊息分派（所有模式共用） ---------- */
function dispatch(msg) {
  if (!msg || typeof msg !== 'object') return;
  switch (msg.t) {
    case 'roster':
      S.roster = msg.players || []; S.hostId = msg.hostId; S.pvp = msg.pvp !== false; S.map = msg.map || 0; S.randMap = !!msg.randMap; S.gmode = msg.mode || 'coop'; S.base = msg.base | 0;
      if (!document.body.classList.contains('playing')) Game.showMap(S.map);
      Game.setRoster(S.roster); renderLobby(msg.code); voiceSync();
      break;
    case 'day':
      show(null); Game.setActive(true); Game.onDay(msg); chatOpen(false);
      // 新手教學只給主模式（組隊／單人／清剿／死守／生存）；休閒模式不跳出主模式的玩法說明
      if (!ls('rr_tut') && S.gmode !== 'race' && HUB_CATS.main.indexOf(selMode()) >= 0) tutShow(0);
      break;
    case 's':
      Game.onSnapshot(msg);
      for (let i = 0; i < msg.p.length; i++) S.flags[msg.p[i][0]] = msg.p[i][6];
      break;
    case 'ev':
      Game.onEvent(msg.e);
      if (msg.e.t === 'end') showResult(msg.e);
      break;
    case 'lobby':
      Game.setActive(false); showLobby();
      break;
    case 'chat': {
      const p = rosterEntry(msg.id);
      if (p) { chatAdd(p.name, String(msg.text).slice(0, 80), p.slot); if (msg.id !== S.myId) Sfx.tone(880, 0.05, 'sine', 0.05); }
      break;
    }
    case 'sys':
      chatAdd(null, String(msg.text).slice(0, 60));
      break;
    case 'no':
      leave();
      say(msg.why === 'full' ? '房間已滿（最多 4 人）。' : '這個房間正在遊戲中，請等他們回到大廳再加入。');
      break;
  }
}
// 強化卡：圖示、短效果、這項是加自己（綠）還是削怪物（紅）
const UPG_LOOK = {
  coin: ['<circle cx="12" cy="12" r="8"/><path d="M12 7v10M9.5 9.5h4a1.7 1.7 0 0 1 0 3.4h-3a1.7 1.7 0 0 0 0 3.4h4"/>', '金幣 +15%', 1],
  hp: ['<path d="M12 20S4 15 4 9.5A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 8 1.9C20 15 12 20 12 20z"/><path d="M12 10v5M9.5 12.5h5"/>', '血量 +20', 1],
  time: ['<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l3 2M10 2.5h4M12 2.5v3"/>', '時間 +15 秒', 1],
  hpdown: ['<path d="M5 11a7 7 0 1 1 14 0v3l-2 1v3H7v-3l-2-1z"/><path d="M12 5l-2 4 4 2-2 4"/>', '怪物血量 −15%', 0],
  noarmor: ['<path d="M12 3l7 2.5v6c0 4.5-3 7.5-7 9.5-4-2-7-5-7-9.5v-6z"/><path d="M4 20L20 4"/>', '怪物無護甲', 0],
  slow: ['<path d="M3 17h14a3 3 0 0 0 3-3v-3h-2v2"/><circle cx="10" cy="12" r="5"/><path d="M10 12a2 2 0 1 1 2 2M18 11V8M20 11V8"/>', '怪物速度 −8%', 0],
  sight: ['<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.5"/><path d="M4 20L20 4"/>', '怪物視野 −15%', 0]
};
/** 每日三選一強化（只在主機端顯示；效果由主機模擬套用，全員同步） */
function upgShow(then) {
  if (document.querySelector('.upgOv')) return;   // 連點「下一關」不要疊好幾層
  const sim = S.sim; sim.pendingPick = sim.pickOptions();
  const ov = mk('div', 'upgOv'), box = mk('div', 'upgBox');
  box.appendChild(mk('h2', null, '選一項強化'));
  const row = mk('div', 'upgRow'); box.appendChild(row);
  sim.pendingPick.forEach(function (o) {
    const lv = (sim.upg || {})[o.id] || 0, look = UPG_LOOK[o.id] || UPG_LOOK.coin;
    const b = mk('button', 'upgCard ' + (look[2] ? 'self' : 'foe'), null); b.type = 'button'; b.setAttribute('aria-label', o.name + '，' + o.desc);
    const ic = mk('i', 'upgIc'); ic.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + look[0] + '</svg>'; b.appendChild(ic);
    b.appendChild(mk('b', null, look[1]));
    const pips = mk('span', 'upgPips'); for (let k = 0; k < Math.min(5, lv + 1); k++) pips.appendChild(mk('i', k < lv ? 'on' : 'new')); b.appendChild(pips);
    b.addEventListener('click', function () {
      if (ov.dataset.done) return; ov.dataset.done = '1';
      b.classList.add('pick'); sim.applyUpgrade(o.id); Sfx.tone(660, 0.1, 'triangle', 0.14, 880); setTimeout(function () { Sfx.tone(990, 0.2, 'triangle', 0.14, 1320); }, 90);
      setTimeout(function () { ov.remove(); if (S.sim === sim) then(); }, 380);
    });
    row.appendChild(b);
  });
  ov.appendChild(box); document.body.appendChild(ov);
}
function hostBroadcast(msg) { dispatch(msg); if (S.mode === 'host') Net.broadcast(msg); }
function voiceSync() {
  if (S.mode !== 'host' && S.mode !== 'client') return;
  Voice.sync(S.myId, S.roster.map(function (p) { return p.id; }).filter(function (id) { return id !== S.myId; }));
}

/* ---------- 房主端 ---------- */
function rosterMsg() { return { t: 'roster', code: Net.code(), hostId: S.myId, pvp: S.sim.pvp, map: S.sim.map, randMap: randMapOn(), mode: S.sim.mode, base: S.base | 0, players: S.sim.roster() }; }
function flushEvents() { const evs = S.sim.events.splice(0); for (let i = 0; i < evs.length; i++) hostBroadcast({ t: 'ev', e: evs[i] }); }
function hostRemove(id) {
  const p = S.sim && S.sim.player(id);
  if (!p) return;
  S.sim.removePlayer(id); delete S.seen[id]; delete S.chatRate[id];
  hostBroadcast(rosterMsg()); hostBroadcast({ t: 'sys', text: p.name + ' 離開了' });
  flushEvents();
}
function soloPaused() {
  if (document.hidden) return true;
  const t = $('tut'), m = $('hudMenu'), rh = $('rotateHint');
  return !!((t && !t.classList.contains('hide')) || (m && !m.classList.contains('hide')) || (rh && rh.getClientRects().length));   // 等轉橫式時也暫停
}
function hostTick() {
  const now = Date.now(), dt = Math.min(0.1, (now - S.lastTick) / 1000); S.lastTick = now;
  const sim = S.sim;
  // 單人拾荒打開選單時暫停（多人不能暫停，別人還在玩）
  sim.setInput(S.myId, Game.input());
  if (S.mode === 'solo' && soloPaused()) { if (S.tickN++ % 10 === 0) hostBroadcast(sim.snapshot()); return; }
  sim.step(dt);
  flushEvents();
  S.tickN++;
  if (sim.phase === 'play' ? S.tickN % 2 === 0 : S.tickN % 10 === 0) hostBroadcast(sim.snapshot());
  if (S.mode === 'host' && S.tickN % 30 === 0) {
    sim.players.forEach(function (p) {
      if (p.id !== S.myId && now - (S.seen[p.id] || now) > 8000) { Net.drop(p.id); hostRemove(p.id); }
    });
  }
}
function startHostLoop() {
  S.lastTick = Date.now(); S.tickN = 0;
  S.timers.push(setInterval(hostTick, 33));
}
function rosterAny() { return S.mode === 'solo' ? { t: 'roster', code: null, hostId: 'me', mode: S.sim.mode, base: S.base | 0, players: S.sim.roster() } : rosterMsg(); }
function hostStart(day) { if ((day || 1) === 1) recApply(); const info = S.sim.startDay(day || 1); hostBroadcast(rosterAny()); hostBroadcast(info); }   // 先送名單（廢墟生存戰會加入電腦玩家），再送開局資料

/* ---------- 進入各種模式 ---------- */
// 進場畫面：先蓋上該地圖的實景照再建場景，按下去立刻有反應，不會像當掉
function loadVeil(map, go) {
  const v = $('loadVeil'), m = W.MAPS[map] || W.MAPS[0], im = v.querySelector('img');
  im.style.display = map < W.RUIN_N ? '' : 'none'; if (map < W.RUIN_N) im.src = 'img/map-' + map + '.webp';
  v.querySelector('b').textContent = m.name; v.classList.remove('hide', 'out');
  setTimeout(function () { try { go(); } finally { requestAnimationFrame(function () { requestAnimationFrame(function () { v.classList.add('out'); setTimeout(function () { v.classList.add('hide'); }, 320); }); }); } }, 60);
}
let soloBusy = false;
function startSolo(gmode) {
  if (soloBusy || !need3D()) return;
  Sfx.unlock(); soloBusy = true;
  const map = gmode === 'race' ? raceMapPick() : gmode === 'br' ? brMap() : pickRuinMap();   // 賽車：玩家選的賽道（沒選就隨機）
  loadVeil(map, function () { try { soloGo(gmode, map); } finally { soloBusy = false; } });
}
function soloGo(gmode, map) {
  S.mode = 'solo'; S.myId = 'me'; S.sim = new W.Sim(); S.sim.mode = gmode === 'hunt' || gmode === 'br' || gmode === 'td' || gmode === 'race' || gmode === 'escape' || gmode === 'relic' ? gmode : 'coop'; S.gmode = S.sim.mode; S.base = 0;
  document.body.classList.add('solo');
  S.sim.map = map;
  S.sim.raceAi = Math.max(1, Math.min(6, +ls('rr_raceai') || 3)); S.sim.raceAiLv = aiLv('race');
  S.sim.addPlayer('me', myName(), myLook());
  Game.setMe('me');
  dispatch({ t: 'roster', code: null, hostId: 'me', mode: S.sim.mode, base: S.base | 0, players: S.sim.roster() });
  startHostLoop();
  hostStart(1);
}
function netErr(e) {
  const t = e && e.type;
  if (t === 'peer-unavailable') return '找不到這個房間，請確認代碼。';
  if (t === 'full') return '房間已滿。';
  if (t === 'timeout') return '連線逾時。伺服器可能還在喚醒，請等 10 秒再試一次。';
  if (t === 'browser-incompatible') return '這裡無法使用連線功能。如果你是在 Claude 的預覽頁，預覽頁會擋掉連線與麥克風，只能玩單人；把專案部署到自己的網址（例如 GitHub Pages）後用 Safari 或 Chrome 開啟就能連線。';
  return '無法連線到配對伺服器（' + (t || (e && e.message) || '未知錯誤') + '）。請檢查網路後再試。';
}
/** 大廳換裝備後同步給房主（開局時房主用的是加入房間當下的裝備） */
function pushLoadout() {
  if (!S.myId) return;
  if (S.mode === 'client') Net.send({ t: 'look', look: myLook() });
  else if (S.mode === 'host' && S.sim) S.sim.updateLook(S.myId, myLook());
}
function wireNet() {
  Net.on('join', function (id, meta) {
    if (S.mode !== 'host') return;
    const sim = S.sim;
    if (sim.phase !== 'lobby' || sim.players.length >= W.MAX_PLAYERS) {
      Net.sendTo(id, { t: 'no', why: sim.phase !== 'lobby' ? 'busy' : 'full' });
      setTimeout(function () { Net.drop(id); }, 800);
      return;
    }
    const p = sim.addPlayer(id, cleanName(meta && meta.name), meta || {});
    if (!p) return;
    S.seen[id] = Date.now();
    hostBroadcast(rosterMsg()); hostBroadcast({ t: 'sys', text: p.name + ' 加入了房間' });
  });
  Net.on('leave', function (id) { if (S.mode === 'host') hostRemove(id); });
  Net.on('msg', function (from, d) {
    if (!d || typeof d !== 'object') return;
    if (S.mode === 'host') {
      S.seen[from] = Date.now();
      if (d.t === 'i') S.sim.setInput(from, d);
      else if (d.t === 'look') S.sim.updateLook(from, d.look);
      else if (d.t === 'chat') hostChat(from, d.text);
      else if (d.t === 'atk') S.sim.attack(from, d.yaw);
      else if (d.t === 'gun') S.sim.shoot(from, d.yaw);
      else if (d.t === 'tower') S.sim.buildTower(from);
      else if (d.t === 'bomb') S.sim.bomb(from, d.yaw);
      else if (d.t === 'reload') S.sim.reloadGun(from);
      else if (d.t === 'gunsw') S.sim.switchGun(from);
      else if (d.t === 'air') S.sim.airStrike(from, d.x, d.z);
      else if (d.t === 'eq') { const pl = S.sim.player(from); if (pl && S.sim.setEquip(from, d.eq)) { if (Array.isArray(d.gems)) pl.gems = [0, 1, 2].map(function (k) { return Math.max(0, Math.min(GEM_TOP, d.gems[k] | 0)); }); hostBroadcast(rosterMsg()); } }
      else if (d.t === 'bye') { Net.drop(from); hostRemove(from); }
    } else if (S.mode === 'client') { S.lastHost = Date.now(); dispatch(d); }
  });
  Net.on('call', function (call) { Voice.onIncoming(call); });
  Net.on('hostleft', function () { if (S.mode === 'client') { leave(); say('房主離開了，房間已關閉。'); } });
  Net.on('error', function (e) { console.warn('net', e && e.type); });
}
function micNotice() {
  if (!Voice.hasMic()) chatAdd(null, '麥克風預設關閉。要講話請在遊戲中按右上角「麥克風」。');
}
async function createRoom(gm) {
  if (!need3D()) return;
  const race = gm === 'race';   // 賽車雙人房：先到終點者勝，沒有 AI 車
  Sfx.unlock(); wakeServer();
  await Voice.init(false);   // 不主動要求麥克風（會打斷 Discord 等其他通話）；要講話再按遊戲裡的「麥克風」
  otherRoomsLeave();
  connectRetry('建立房間中…', function (cb) { Net.host(cb); }, function () {
    S.mode = 'host'; S.myId = Net.id(); S.sim = new W.Sim();
    S.sim.map = race ? raceMapPick() : pickRuinMap();
    if (race) { S.sim.mode = 'race'; S.sim.raceAi = 0; }
    S.sim.addPlayer(S.myId, myName(), myLook());
    Game.setMe(S.myId); wireNet();
    enterRoom();
    dispatch(rosterMsg());
    startHostLoop();
    showLobby(); micNotice();
  });
}
async function joinRoom() {
  if (!need3D()) return;
  const code = Net.normalizeCode($('codeInput').value);
  if (code.length !== 5) { say('請輸入 5 碼房間代碼。'); return; }
  Sfx.unlock(); wakeServer();
  await Voice.init(false);   // 不主動要求麥克風（會打斷 Discord 等其他通話）；要講話再按遊戲裡的「麥克風」
  const u = Auth.user();
  const look = myLook();
  const meta = { name: myName(), uid: u ? u.uid : '', c: look.c, w: look.w, h: look.h, o: look.o, pet: look.pet, gun: look.gun, eq: look.eq, gems: look.gems };
  otherRoomsLeave();
  connectRetry('加入房間中…', function (cb) { Net.join(code, meta, cb); }, function (id) {
    S.mode = 'client'; S.myId = id; S.lastHost = Date.now();
    Game.setMe(id); wireNet();
    enterRoom();
    let n = 0;
    S.timers.push(setInterval(function () {
      n++;
      const st = Game.state();
      if (st.phase === 'play' || n % 5 === 0) Net.send(Game.input());
      if (Date.now() - S.lastHost > 12000) { leave(); say('與房主的連線中斷了。'); }
    }, 66));
    showLobby(code); micNotice();
  });
}
function enterRoom() {
  $('chatLog').textContent = '';
  $('chat').classList.remove('hide');
  tmPubKey = ''; S.timers.push(setInterval(function () { voiceSync(); tmPublish(); if (!$('scrLobby').classList.contains('hide')) tickLobby(); }, 400));
}
function leave() {
  document.querySelectorAll('.upgOv').forEach(function (o) { o.remove(); });
  S.timers.forEach(clearInterval); S.timers = [];
  if (S.mode === 'client') Net.send({ t: 'bye' });   // 主動告訴房主我走了，不用等逾時
  if (S.mode === 'host') RR.Cloud.roomClose(Net.code());
  Voice.closeAll(); Net.leave(); RR.Cloud.setRoom(null);
  S.mode = null; S.sim = null; S.myId = null; S.roster = []; S.seen = {}; S.chatRate = {}; S.flags = {};
  Game.setActive(false); Game.setRoster([]);
  document.body.classList.remove('solo');
  $('chat').classList.add('hide'); chatOpen(false);
  $('confirm').classList.add('hide'); $('scrHelp').classList.add('hide'); $('scrGear').classList.add('hide');
  Game.showMap(myMap());
  hubCat = null;   // 離開對戰後回到大廳，先進分類畫面
  if (Auth.user()) showMenu(); else show('scrLogin');
}

/* ---------- 畫面 ---------- */
function refreshPickSummary() {
  const ci = (+ls('rr_c') || 0) % W.CHARS.length, c = W.CHARS[ci], w = W.WEAPONS[((+ls('rr_w') || 0) % W.WEAPONS.length)], m = W.MAPS[myMap()];
  { const ps = $('pickSum'); ps.textContent = c; const sm = document.createElement('small'); sm.textContent = (W.GUNS[myLook().gun] || W.GUNS[0]).name + '・' + (m ? m.name : ''); ps.appendChild(sm); }
  const img = ls('rr_avatar_img');
  if (img) { $('avatar').textContent = ''; $('avatar').style.background = 'center / cover no-repeat url(' + img + ')'; }
  else { $('avatar').textContent = c.charAt(0); $('avatar').style.background = ls('rr_avatar') || 'var(--haz)'; }
}
// 頭像顏色：點頭像選一個底色（記在 rr_avatar）
const AVA_COLORS = ['#f0c040', '#6ecbff', '#c79bff', '#ff7eb6', '#7dffe0', '#9be86a', '#ff8a3d', '#ff5b4d', '#e8dca0', '#8fa3ad', '#f1e6d6', '#2f4f6f'];
function avaDraw() {
  const cur = ls('rr_avatar') || '';
  $('avaGrid').innerHTML = '';
  AVA_COLORS.forEach(function (col) {
    const b = mk('button', col === cur ? 'on' : ''); b.type = 'button'; b.style.background = col;
    b.addEventListener('click', function () { lsSet('rr_avatar', col); try { localStorage.removeItem('rr_avatar_img'); } catch (e) {} refreshPickSummary(); $('avaPick').classList.add('hide'); if (RR.Cloud) RR.Cloud.saveSoon(); });
    $('avaGrid').appendChild(b);
  });
}
/* ---------- 國際象棋（同機雙人） ---------- */
let chessS = null, chessSel = -1, chessMoves = [];
/* 彈珠（休閒）：仿怪物彈珠，拖曳瞄準、放開發射，結束後回到大廳 */
// 彈珠：單人或雙人（雙人時兩人同一組方塊布局，齒輪與回合數即時同步）
let marbleMine = null, marbleTimer = 0;
function marbleRun() {
  clearInterval(marbleTimer);
  const dueling = duel.on && duel.g === 'marble';
  marbleMine = DUEL.marble.start();
  RR.Marble.start($('marbleHost'), function (r) {
    clearInterval(marbleTimer);
    if (dueling) { marbleMine = { score: r.gears, done: true, win: !!r.win, time: r.round }; duelSendProg(); return; }
    RR.Marble.stop(); showMenu();
    recAdd('marble', r.win ? 'win' : 'lose');
    // 彈珠不經過 matchEnd：今日挑戰和獲勝金幣在這裡補上
    if (r.win) miniReward(10, '小遊戲獲勝');
    matchBanner(r.win ? 'win' : 'lose', r.win ? '撐住了！' : '被怪物吞了', dailyCheck('marble', r.win ? 'win' : 'lose', '齒輪 ' + r.gears + '（第 ' + r.round + ' 回合）'), true);
    mtoast(r.win ? '撐住了！齒輪 ' + r.gears : '被怪物吞了，齒輪 ' + r.gears + '（第 ' + r.round + ' 回合）', r.win ? 'good' : '');
  }, dueling ? duel.seed : null);
  if (dueling) marbleTimer = setInterval(function () {
    const st = RR.Marble.state(); if (!st || marbleMine.done) return;
    marbleMine.score = st.gears; marbleMine.time = st.round; duelSendProg();
  }, 300);
}
function marbleOpen() { show('scrMarble'); pres('marble', true); marbleRun(); }
/* 跳關（休閒）：單機橫向跳關，過關或 GAME OVER 後回到大廳 */
// 跳關：單人或雙人（雙人時兩人同一張地圖，齒輪與時間即時同步）
let platMine = null, platTimer = 0;
function platRun() {
  clearInterval(platTimer);
  platMine = DUEL.plat.start();
  RR.Plat.start($('platHost'), function (r) {
    clearInterval(platTimer);
    if (duel.on && duel.g === 'plat') {
      platMine = { score: r.gears, done: true, win: !!r.win, time: r.time || 0 };
      duelSendProg(); return;
    }
    RR.Plat.stop(); showMenu();
    recAdd('plat', r.win ? 'win' : 'lose');
    if (r.win) miniReward(10, '小遊戲獲勝');
    // 最快過關時間記在本機；跳關不經過 matchEnd，今日挑戰也在這裡檢查
    let bestTxt = '';
    if (r.win) { const old = parseFloat(ls('rr_plat_best')); if (!(old > 0) || r.time < old) { lsSet('rr_plat_best', String(r.time)); bestTxt = old > 0 ? '　新紀錄！' : ''; } else bestTxt = '　最快 ' + old.toFixed(1) + ' 秒'; }
    if (r.win) matchBanner('win', '過關！', dailyCheck('plat', 'win', '齒輪 ' + r.gears + '/12，用時 ' + r.time.toFixed(1) + ' 秒' + bestTxt), true);
    else matchBanner('lose', '遊戲結束', '齒輪 ' + r.gears + '/12', true);
    mtoast(r.win ? '過關！齒輪 ' + r.gears + '/12，用時 ' + r.time.toFixed(1) + ' 秒' : '遊戲結束，齒輪 ' + r.gears + '/12', r.win ? 'good' : '');
  });
  if (duel.on && duel.g === 'plat') platTimer = setInterval(function () {
    const st = RR.Plat.state(); if (!st || platMine.done) return;
    platMine.score = st.gears; platMine.time = st.t; duelSendProg();
  }, 300);
}
function platOpen() { show('scrPlat'); pres('plat', true); platRun(); }
function chessOpen() { show('scrChess'); pres('chess', true); if (!chessS) chessS = RR.Chess.start(); chessSel = -1; chessMoves = []; chessDraw(); }
function chessNew() { matchReset('chess'); chessS = RR.Chess.start(); chessSel = -1; chessMoves = []; chessDraw(); }
/* 連線對戰：房主執白，加入者執黑；房主是權威，移動由房主驗證後同步整盤 */
let chessNet = { on: false, host: false, side: 'w', guest: null };
function chessNetUI(msg) { $('chessNetNote').textContent = msg || ''; $('chessCode').textContent = chessNet.on && chessNet.host ? '房間代碼：' + Net.code() : ''; }
function chessNetLeave() { if (chessNet.on) Net.leave(); chessNet = { on: false, host: false, side: 'w', guest: null }; chessNetUI(''); }
function chessHostMove(from, to, who) {
  const C = RR.Chess;
  if (chessS.turn !== who || C.status(chessS).k === 'mate' || C.status(chessS).k === 'stale') return;
  const m = C.legalMoves(chessS, from).filter(function (x) { return x.to === to; })[0];
  if (!m) return;
  chessS = C.apply(chessS, m); chessSel = -1; chessMoves = [];
  if (chessNet.guest) Net.sendTo(chessNet.guest, { t: 'chess', s: chessS });
  chessDraw();
}
function chessNetOnMsg(from, d) {
  if (!d || typeof d !== 'object') return;
  if (chessNet.host) {
    if (d.t === 'hi') {
      if (!chessNet.guest) chessNet.guest = from;
      if (chessNet.guest === from) { Net.sendTo(from, { t: 'chess', s: chessS }); chessNetUI('對手已加入，白方先走。'); }
      else Net.sendTo(from, { t: 'no', why: 'full' });
    } else if (d.t === 'mv' && from === chessNet.guest) chessHostMove(d.from | 0, d.to | 0, 'b');
  } else if (d.t === 'chess') {
    chessS = d.s; chessSel = -1; chessMoves = []; chessDraw();
    chessNetUI('你是黑方' + (chessS.turn === 'b' ? '，輪到你。' : '，等白方走。'));
  }
}
function chessNetOnLeave() { if (chessNet.host) { chessNetUI('對手已離開，換新房號中…'); chessHostCreate(); } else { chessNetUI('房主已離開。'); } }
function chessHostCreate() {
  otherRoomsLeave('chess'); chessNetLeave(); chessNetUI('建立房間中…');
  Net.host(function (err) {
    if (err) { chessNetUI('建立失敗，請稍後再試。'); return; }
    chessNet = { on: true, host: true, side: 'w', guest: null };
    Net.on('msg', chessNetOnMsg); Net.on('leave', chessNetOnLeave);
    chessNetUI('等待對手加入（你是白方）。把代碼給對方。');
  });
}
function chessJoin() {
  const code = Net.normalizeCode($('chessJoinCode').value);
  if (code.length !== 5) { chessNetUI('請輸入 5 碼房間代碼。'); return; }
  otherRoomsLeave('chess'); chessNetLeave(); chessNetUI('加入中…');
  Net.join(code, { name: myName() }, function (err) {
    if (err) { chessNetUI('加入失敗，請確認代碼。'); return; }
    chessNet = { on: true, host: false, side: 'b', guest: null };
    Net.on('msg', chessNetOnMsg); Net.on('leave', chessNetOnLeave);
    Net.send({ t: 'hi' }); chessNetUI('已加入，等待房主同步棋盤。');
  });
}
function chessTapNet(i) {
  const C = RR.Chess, s = chessS, me = chessNet.side;
  if (s.turn !== me) return;
  const hit = chessMoves.filter(function (m) { return m.to === i; });
  if (hit.length) {
    const from = hit[0].from; chessSel = -1; chessMoves = [];
    if (chessNet.host) chessHostMove(from, i, 'w'); else Net.send({ t: 'mv', from: from, to: i });
    chessDraw(); return;
  }
  const p = s.b[i];
  if (p && C.color(p) === me) { chessSel = i; chessMoves = C.legalMoves(s, i); } else { chessSel = -1; chessMoves = []; }
  chessDraw();
}
function chessTap(i) {
  if (oppGate('chess')) return;
  if (botMine('chess')) return;
  const C = RR.Chess, s = chessS, st = C.status(s);
  if (st.k === 'mate' || st.k === 'stale') return;
  if (chessNet.on) return chessTapNet(i);
  const hit = chessMoves.filter(function (m) { return m.to === i; });
  if (hit.length) { chessS = C.apply(s, hit[0]); chessSel = -1; chessMoves = []; chessDraw(); botKick('chess'); return; }
  const p = s.b[i];
  if (p && C.color(p) === s.turn) { chessSel = i; chessMoves = C.legalMoves(s, i); }
  else { chessSel = -1; chessMoves = []; }
  chessDraw();
}
/* 中國象棋（同機雙人）：棋子用中文字，點棋子再點要去的點 */
let xqS = null, xqSel = -1, xqMoves = [];
const XQ_GLYPH = { K: '帥', A: '仕', B: '相', N: '傌', R: '俥', C: '炮', P: '兵', k: '將', a: '士', b: '象', n: '馬', r: '車', c: '砲', p: '卒' };
function xqOpen() { show('scrXq'); if (!xqS) xqS = RR.Xiangqi.start(); xqSel = -1; xqMoves = []; xqDraw(); }
function xqNew() { matchReset('xq'); if (duo.on && duo.g === 'xq') return duoNew(); xqS = RR.Xiangqi.start(); xqSel = -1; xqMoves = []; xqDraw(); }
function xqTap(i) {
  if (oppGate('xq')) return;
  if (botMine('xq')) return;
  const X = RR.Xiangqi, s = xqS, st = X.status(s);
  if (st.k === 'mate' || st.k === 'draw') return;
  const online = duo.on && duo.g === 'xq', mySide = online ? (duo.host ? DUO.xq.hostSide : DUO.xq.guestSide) : s.turn;
  const hit = xqMoves.filter(function (m) { return m.to === i; });
  if (hit.length) {
    if (online) { const from = hit[0].from; xqSel = -1; xqMoves = []; duoTap({ from: from, to: i }); xqDraw(); return; }
    xqS = X.apply(s, hit[0]); xqSel = -1; xqMoves = []; xqDraw(); botKick('xq'); return;
  }
  const p = s.b[i];
  if (p && X.color(p) === s.turn && X.color(p) === mySide) { xqSel = i; xqMoves = X.legalMoves(s, i); }
  else { xqSel = -1; xqMoves = []; }
  xqDraw();
}
function xqDraw() {
  undoTrack('xq', xqS);
  const X = RR.Xiangqi, s = xqS, st = X.status(s), bd = $('xqBoard');
  bd.textContent = '';
  const fresh = xqShownRef !== s, xqFx = fresh ? boardDelta(xqPrevB, s.b) : null; xqShownRef = s; xqPrevB = s.b.slice();
  if (fresh) { xqLast = {}; if (xqFx) xqFx.forEach(function (d) { if (d.to) xqLast.to = d.i; else xqLast.from = d.i; }); }
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), M = 3;
  svg.setAttribute('viewBox', (-M) + ' ' + (-M) + ' ' + (90 + 2 * M) + ' ' + (100 + 2 * M)); svg.setAttribute('aria-hidden', 'true');
  const line = function (x1, y1, x2, y2, cls) { const l = document.createElementNS(NS, 'line'); l.setAttribute('x1', x1); l.setAttribute('y1', y1); l.setAttribute('x2', x2); l.setAttribute('y2', y2); if (cls) l.setAttribute('class', cls); svg.appendChild(l); };
  const PX = function (c) { return 5 + c * 10; }, PY = function (r) { return 5 + r * 10; };
  const rect = document.createElementNS(NS, 'rect'); rect.setAttribute('x', 4); rect.setAttribute('y', 4); rect.setAttribute('width', 82); rect.setAttribute('height', 92); rect.setAttribute('class', 'frame'); svg.appendChild(rect);
  for (let r = 0; r < 10; r++) line(PX(0), PY(r), PX(8), PY(r));
  for (let c = 0; c < 9; c++) {
    if (c === 0 || c === 8) line(PX(c), PY(0), PX(c), PY(9));
    else { line(PX(c), PY(0), PX(c), PY(4)); line(PX(c), PY(5), PX(c), PY(9)); }
  }
  line(PX(3), PY(0), PX(5), PY(2)); line(PX(5), PY(0), PX(3), PY(2));
  line(PX(3), PY(7), PX(5), PY(9)); line(PX(5), PY(7), PX(3), PY(9));
  /* 炮位、兵位的定位記號（棋盤邊上只畫內側那一半） */
  const mark = function (r, c) {
    const x = PX(c), y = PY(r), g = 1, l = 2.2;
    [-1, 1].forEach(function (sx) {
      if ((c === 0 && sx < 0) || (c === 8 && sx > 0)) return;
      [-1, 1].forEach(function (sy) { line(x + sx * g, y + sy * g, x + sx * (g + l), y + sy * g, 'mk'); line(x + sx * g, y + sy * g, x + sx * g, y + sy * (g + l), 'mk'); });
    });
  };
  [[2, 1], [2, 7], [7, 1], [7, 7]].forEach(function (p) { mark(p[0], p[1]); });
  [0, 2, 4, 6, 8].forEach(function (c) { mark(3, c); mark(6, c); });
  bd.appendChild(svg);
  const river = document.createElement('div'); river.className = 'xqRiver'; river.innerHTML = '<span>楚　河</span><span>漢　界</span>'; bd.appendChild(river);
  const tg = {}; xqMoves.forEach(function (m) { tg[m.to] = true; });
  /* 棋盤轉向：線上照自己的方（黑方在下），同機雙人照輪到的那方（下完一步就轉到對手面前） */
  const online = duo.on && duo.g === 'xq', flip = online && (duo.host ? DUO.xq.hostSide : DUO.xq.guestSide) === 'b';   // 同機對下不轉盤：紅方固定在下面；線上時自己那方在下面
  const pos = function (el, i) { const r = Math.floor(i / 9), c = i % 9, dc = flip ? 8 - c : c, dr = flip ? 9 - r : r; el.style.left = ((PX(dc) + M) / (90 + 2 * M) * 100) + '%'; el.style.top = ((PY(dr) + M) / (100 + 2 * M) * 100) + '%'; };
  if (xqLast.from != null && !s.b[xqLast.from]) { const f = mk('i', 'xqFrom', ''); pos(f, xqLast.from); bd.appendChild(f); }
  const chk = (st.k === 'check' || st.k === 'mate') ? s.b.indexOf(s.turn === 'r' ? 'K' : 'k') : -1;
  for (let i = 0; i < 90; i++) {
    const p = s.b[i];
    if (!p && !tg[i]) continue;
    const fx = xqFx && xqFx.find(function (d) { return d.i === i; });
    const cls = 'xqPt' + (p ? ' ' + (X.color(p) === 'r' ? 'r' : 'b') : ' dot') + (i === xqSel ? ' sel' : '') + (p && tg[i] ? ' cap' : '') + (p && i === xqLast.to ? ' last' : '') + (i === chk ? ' chk' : '') + (fx && fx.to ? ' mv' : '');
    const b = mk('button', cls, p ? XQ_GLYPH[p] : '');
    b.type = 'button';
    pos(b, i);
    b.addEventListener('click', (function (k) { return function () { xqTap(k); }; })(i));
    bd.appendChild(b);
  }
  const who = s.turn === 'r' ? '紅方' : '黑方';
  let msg;
  matchTrack('xq', st.k === 'mate' || st.k === 'draw', '中國象棋');
  if (st.k === 'draw') { const why = { long: ['雙方 60 步都沒有吃子，和局。', '60 步沒有吃子'], rep: ['同一局面出現三次，和局。', '同一局面三次'] }[st.why] || ['雙方都沒有車、馬、炮、兵，和局。', '雙方都沒有能進攻的子']; msg = why[0]; matchEnd('xq', 'draw', why[1]); }
  else if (st.k === 'mate') { msg = (st.winner === 'r' ? '紅方' : '黑方') + '獲勝！（對方無子可走）'; matchWin('xq', st.winner, st.winner === 'r' ? '紅方' : '黑方', '對方無子可走'); }
  else if (st.k === 'check') msg = who + '被將軍，輪到' + who + '走';
  else msg = '輪到' + who + '走';
  $('xqStatus').textContent = msg;
}
/* 德國麻將（拉密）：玩家（座位 0）對兩個電腦。
 * 這回合的桌面先在畫面上暫存（rmWT），按「出牌」才一次送進規則檢查。
 * rmLoose 是從桌上拉起來、還沒放回去的散牌。 */
let rmS = null, rmSel = {}, rmWT = [], rmLoose = [], rmBusy = false;
const RM_CLS = ['c0', 'c1', 'c2', 'c3'];
const RM_DUO_LIB = { start: function () { return RR.Rummi.start(undefined, 2); }, move: function () { return { ok: false }; } };
/* 五子棋（同機雙人） */
let gmS = null;
/* 2048（無限板） */
let g2S = null;
function g2Draw(fx) {
  const G = RR.G2048, bd = $('g2048Board'), s = g2S;
  if (!bd || !s) return;
  // 無限板會變成長方形（列數與欄數不同），欄數要用第一列的長度，並讓棋盤比例跟著變，格子才會一樣大
  const nr = s.board.length, nc = s.board[0].length;
  bd.style.gridTemplateColumns = 'repeat(' + nc + ', minmax(0, 1fr))'; bd.style.gridTemplateRows = 'repeat(' + nr + ', minmax(0, 1fr))';
  bd.style.setProperty('--g2c', nc); bd.style.setProperty('--g2r', nr);
  bd.innerHTML = '';
  s.board.forEach(function (row, r) { row.forEach(function (v, c_) {
    const c = document.createElement('div');
    c.className = 'g2Cell' + (v ? ' v' + Math.min(v, 8192) + (v >= 512 ? ' hot' : '') : '') + (String(v).length >= 4 ? ' big' : '')
      + (fx && fx.m[r][c_] ? ' mg' : '') + (fx && fx.s[r][c_] ? ' g2sp' : '');
    c.textContent = v ? String(v) : '';
    bd.appendChild(c);
  }); });
  // 最高分：取同尺寸的歷史紀錄；這局超過標「新紀錄」。每次得分在分數旁跳「+N」
  const best = G.records().filter(function (r) { return r.size === nc; }).reduce(function (m, r) { return Math.max(m, r.score | 0); }, 0);
  $('g2048Status').textContent = '分數 ' + s.score + (s.score > best && best > 0 ? ' ★' : '') + '　最高 ' + Math.max(best, s.score) + '　最大 ' + G.maxTile(s.board) + (s.over ? '　遊戲結束' : '');
  if (g2Draw.ps != null && s.score > g2Draw.ps) { const st = $('g2048Status'), pop = mk('span', 'g2Pop', '+' + (s.score - g2Draw.ps)); pop.setAttribute('aria-hidden', 'true'); pop.style.top = (st.offsetTop - 24) + 'px'; st.parentNode.style.position = 'relative'; st.parentNode.appendChild(pop); setTimeout(function () { pop.remove(); }, 800); }
  g2Draw.ps = s.score;   // 狀態每步都是新物件，上一步分數記在函式上
  const rec = $('g2048Rec'); rec.innerHTML = '';
  G.records().forEach(function (r) { const li = document.createElement('li'); li.textContent = r.date + '　' + r.score + ' 分　最大 ' + r.max + '　' + r.size + '×' + r.size; rec.appendChild(li); });
  matchTrack('g2048', s.over, '方塊合併');
  if (s.over) matchEnd('g2048', 'end', '分數 ' + s.score + '　最大 ' + G.maxTile(s.board), '遊戲結束');
  if (s.over && !s.saved) { s.saved = true; G.saveRecord(s); g2Draw(); }
  if (duel.on && duel.g === 'g2048') duelSendProg();
  g2UndoBtn(); g2SizeBtns();
}
/* 復原：每局最多 3 次，只能退回上一步（雙人對戰時不能用） */
let g2Prev = null, g2UndoLeft = 3;
function g2UndoBtn() { const b = $('g2048Undo'); if (!b) return; const duelOn = duel.on && duel.g === 'g2048'; b.classList.toggle('hide', duelOn); b.disabled = !g2Prev || g2UndoLeft <= 0; b.textContent = '復原一步（剩 ' + g2UndoLeft + '）'; }
function g2Undo() { if (!g2Prev || g2UndoLeft <= 0 || (duel.on && duel.g === 'g2048')) return; g2S = g2Prev; g2Prev = null; g2UndoLeft--; g2Draw(); }
// 滑動動畫：算出每個方塊從哪一格滑到哪一格，用分身滑過去，到了才顯示合併後的數字
function g2Slide(old, d) {
  const bd = $('g2048Board'), R = old.length, C = old[0].length, vert = d === 'U' || d === 'D', back = d === 'R' || d === 'D', L = vert ? R : C;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !bd.animate || g2S.board.length !== R || g2S.board[0].length !== C) return;
  const cells = Array.prototype.slice.call(bd.children), at = function (a, i) { const k = back ? L - 1 - i : i; return vert ? [k, a] : [a, k]; };
  cells.forEach(function (c, i) { c.style.gridArea = (Math.floor(i / C) + 1) + ' / ' + (i % C + 1); });
  const sx = C > 1 ? cells[1].offsetLeft - cells[0].offsetLeft : 0, sy = R > 1 ? cells[C].offsetTop - cells[0].offsetTop : 0, MS = 110;
  for (let a = 0; a < (vert ? C : R); a++) {
    let to = 0, last = 0;
    for (let i = 0; i < L; i++) {
      const f = at(a, i), v = old[f[0]][f[1]]; if (!v) continue;
      let t; if (last === v) { t = to - 1; last = 0; } else { t = to++; last = v; }
      const q = at(a, t), g = document.createElement('div'), dst = cells[q[0] * C + q[1]];
      g.className = 'g2Cell g2Ghost v' + Math.min(v, 8192) + (String(v).length >= 4 ? ' big' : ''); g.textContent = v; g.style.gridArea = (f[0] + 1) + ' / ' + (f[1] + 1); bd.appendChild(g);
      const an = g.animate([{ transform: 'none' }, { transform: 'translate(' + (q[1] - f[1]) * sx + 'px,' + (q[0] - f[0]) * sy + 'px)' }], { duration: MS, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'forwards' });
      an.onfinish = function () { g.remove(); };
      dst.classList.add('g2wait'); setTimeout(function () { dst.classList.remove('g2wait'); }, MS);
    }
  }
}
function g2Move(d) {
  if (!g2S) return;
  const before = g2S, r = RR.G2048.move(g2S, d);
  if (r.ok) {
    g2Prev = before; g2S = r.state; g2Draw(r.fx); if (!r.state.over) g2Slide(before.board, d);
    const gain = r.state.score - before.score, el = $('g2Gain');
    if (gain > 0 && el) { el.textContent = '+' + gain; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }
  }
}
/* 21 點（撲克牌，單人對莊家） */
let bjS = null;
const bjMT = { n: null, play: false };
function bjOpen() { show('scrBj'); if (!bjS || (bjS.limit && !(duel.on && duel.g === 'bj'))) bjS = RR.BJ.start(); bjDraw(); }
function bjCardEl(c, hidden) {
  // 撲克牌：左上與右下角標點數＋花色，中間大花色；暗牌畫牌背花紋
  const el = mk('span', 'bjCard' + (c.s === '♥' || c.s === '♦' ? ' red' : '') + (hidden ? ' back' : ''), null);
  if (hidden) { el.setAttribute('aria-label', '暗牌'); return el; }
  el.setAttribute('aria-label', c.r + c.s);
  const a = mk('i', 'bjIdx', null), b = mk('i', 'bjIdx bjIdx2', null), m = mk('b', 'bjPip', null);
  a.textContent = b.textContent = c.r + '\n' + c.s + '\uFE0E'; m.textContent = c.s + '\uFE0E';
  el.appendChild(a); el.appendChild(m); el.appendChild(b);
  return el;
}
let bjPrev = { d: 0, p: 0, play: false };
function bjLabel(who, v) {
  const b = mk('b', null, who);
  if (v !== '') { const i = mk('i', 'bjVal' + (v > 21 ? ' bust' : v === 21 ? ' bj' : ''), String(v)); b.appendChild(i); }
  return b;
}
/* 21 點基本策略（只有要牌／停牌）：依自己的點數（軟牌＝有 A 當 11）和莊家明牌給建議 */
function bjAdvice(hand, up) {
  let hard = 0, ace = false;
  hand.forEach(function (c) { if (c.r === 'A') { ace = true; hard += 1; } else hard += 'JQK'.indexOf(c.r) >= 0 ? 10 : +c.r; });
  const soft = ace && hard + 10 <= 21, tot = soft ? hard + 10 : hard;
  const d = up.r === 'A' ? 11 : 'JQK'.indexOf(up.r) >= 0 ? 10 : +up.r;
  let hit;
  if (soft) hit = tot <= 17 || (tot === 18 && d >= 9);
  else if (tot <= 11) hit = true;
  else if (tot === 12) hit = d < 4 || d > 6;
  else if (tot <= 16) hit = d > 6;
  else hit = false;
  return hit ? '要牌' : '停牌';
}
function bjDraw() {
  const B = RR.BJ, s = bjS, t = $('bjTable'), playing = s.phase === 'play';
  t.textContent = '';
  // 只有新發的牌播放發牌動畫；莊家暗牌在這一局結束時翻開
  const fromD = s.dealer.length < bjPrev.d ? 0 : bjPrev.d, fromP = s.player.length < bjPrev.p ? 0 : bjPrev.p;
  const flipD = bjPrev.play && !playing;
  const dRow = mk('div', 'bjRow', null); dRow.appendChild(bjLabel('莊家', !s.dealer.length ? '' : playing ? B.value([s.dealer[0]]) + '＋?' : B.value(s.dealer)));
  s.dealer.forEach(function (c, i) { const el = bjCardEl(c, playing && i === 1); if (i >= fromD) el.classList.add('bjIn'); if (flipD && i === 1) el.classList.add('bjFlip'); dRow.appendChild(el); });
  if (!s.dealer.length) for (let i = 0; i < 2; i++) dRow.appendChild(mk('span', 'bjSlot', null));
  t.appendChild(dRow);
  const tip = playing && !(duel.on && duel.g === 'bj') ? bjAdvice(s.player, s.dealer[0]) : '';
  const felt = mk('div', 'bjFelt' + (tip ? ' tip' : ''), tip ? '基本策略建議：' + tip : '莊家 17 點以上停牌　·　超過 21 點爆牌');
  t.appendChild(felt);
  const pRow = mk('div', 'bjRow', null); pRow.appendChild(bjLabel('你', s.player.length ? B.value(s.player) : ''));
  s.player.forEach(function (c, i) { const el = bjCardEl(c, false); if (i >= fromP) el.classList.add('bjIn'); pRow.appendChild(el); });
  if (!s.player.length) for (let i = 0; i < 2; i++) pRow.appendChild(mk('span', 'bjSlot', null));
  t.appendChild(pRow);
  bjPrev = { d: s.dealer.length, p: s.player.length, play: playing };
  // 每次發牌是一局：發牌時跳「對局開始」，勝／負／平的局數增加時跳結果
  const nDone = s.w + s.l + s.t;
  if (bjMT.n === null || nDone < bjMT.n) bjMT.n = nDone;
  if (nDone > bjMT.n) {
    const bj21 = s.player.length === 2 && B.value(s.player) === 21;
    const bjRes = s.msg.indexOf('你贏') >= 0 ? 'win' : s.msg === '平手' ? 'draw' : 'lose';
    recAdd('bj', bjRes);
    // 21 點不經過 matchEnd：單人贏一手也拿獲勝金幣、算今日挑戰（雙人對戰的勝負另外結算）
    let bjSub = '你 ' + B.value(s.player) + ' 點　莊家 ' + B.value(s.dealer) + ' 點';
    if (!(duel.on && duel.g === 'bj')) { if (bjRes === 'win') miniReward(10, '小遊戲獲勝'); bjSub = dailyCheck('bj', bjRes, bjSub); }
    matchBanner(bjRes, bjRes === 'win' ? (bj21 ? '黑傑克！' : '你贏了！') : bjRes === 'draw' ? '平手' : '你輸了', bjSub);
  }
  bjMT.n = nDone; bjMT.play = playing;
  $('bjStatus').textContent = s.msg + '　戰績：勝 ' + s.w + ' / 負 ' + s.l + ' / 平 ' + s.t;
  $('bjDeal').disabled = playing || !!s.done; $('bjHit').disabled = !playing; $('bjStand').disabled = !playing;
  if (duel.on && duel.g === 'bj') duelSendProg();
}
/* 雙人對戰（轉珠、方塊合併）：房主決定種子，兩人用同一組種子開局、各玩各的盤面，分數即時同步 */
const DUEL = {
  orb: { key: 'orb', name: '轉珠', start: function (seed) { return RR.Orb.start(0, seed); }, get: function () { return orbS; }, set: function (v) { orbS = v; }, draw: function () { orbDraw(); }, score: function (s) { return s.score; }, done: function (s) { return !!s.over; } },
  marble: { key: 'marble', name: '彈珠', start: function () { return { score: 0, done: false, win: false, time: 1 }; }, get: function () { return marbleMine; }, set: function (v) { marbleMine = v; }, draw: function () { marbleRun(); }, score: function (s) { return s.score; }, done: function (s) { return !!s.done; }, label: function (s) { return (s.win ? '撐住了 ' : '') + '第 ' + s.time + ' 回合 齒輪 ' + s.score; }, cmp: function (me, o) { if (me.win !== o.win) return me.win ? 1 : -1; if (!me.win && me.time !== o.time) return me.time > o.time ? 1 : -1; if (me.score !== o.score) return me.score > o.score ? 1 : -1; return 0; } },
  plat: { key: 'plat', name: '跳關', start: function () { return { score: 0, done: false, win: false, time: 0 }; }, get: function () { return platMine; }, set: function (v) { platMine = v; }, draw: function () { platRun(); }, score: function (s) { return s.score; }, done: function (s) { return !!s.done; }, label: function (s) { return (s.win ? '過關 ' : '') + '齒輪 ' + s.score + '/12' + (s.win ? '　' + s.time.toFixed(1) + ' 秒' : ''); }, cmp: function (me, o) { if (me.win !== o.win) return me.win ? 1 : -1; if (me.win) return me.time < o.time ? 1 : me.time > o.time ? -1 : 0; return me.score > o.score ? 1 : me.score < o.score ? -1 : 0; } },
  bj: { key: 'bj', name: '21點', start: function (seed) { return RR.BJ.start(seed); }, get: function () { return bjS; }, set: function (v) { bjS = v; }, draw: function () { bjDraw(); }, score: function (s) { return s.score; }, done: function (s) { return !!s.done; }, label: function (s) { return '勝 ' + s.score + ' 負 ' + s.time + ' / ' + RR.BJ.ROUNDS + ' 局'; }, cmp: function (me, o) { if (me.score !== o.score) return me.score > o.score ? 1 : -1; return o.time !== me.time ? (me.time < o.time ? 1 : -1) : 0; } },
  mj: { key: 'mj', name: '麻將', start: function (seed) { return mjDuelStart(seed); }, get: function () { return mjS; }, set: function (v) { mjS = v; }, draw: function () { mjDraw(); }, score: function (s) { return s.score; }, done: function (s) { return !!s.done; }, label: function (s) { return s.win ? '胡了 第 ' + s.time + ' 巡' : s.done ? '未胡' : '第 ' + s.time + ' 巡'; }, cmp: function (me, o) { if (me.win !== o.win) return me.win ? 1 : -1; if (me.win && me.time !== o.time) return me.time < o.time ? 1 : -1; return 0; } },
  card: { key: 'card', name: '怪物卡牌', start: function () { show('scrCard'); return RR.Cards.netStart(duel.host, { hand: cardOpts().hand }); }, get: function () { return RR.Cards._state(); }, set: function () {}, draw: function () { RR.Cards.netReady(); }, score: function (s) { return s && s.over && s.win ? 1 : 0; }, done: function (s) { return !!(s && s.over); }, label: function () { return ''; } },
  g2048: { key: 'g2048', name: '方塊合併', start: function (seed) { return RR.G2048.start(seed); }, get: function () { return g2S; }, set: function (v) { g2S = v; g2Prev = null; }, draw: function () { g2Draw(); }, score: function (s) { return s.score; }, done: function (s) { return !!s.over; } }
};
let duel = { on: false, host: false, g: null, guest: null, seed: 0, opp: null };
function duelNote(msg) { const c = DUEL[duel.g]; if (!c) return; $(c.key + 'DuelNote').textContent = msg || ''; $(c.key + 'DuelCode').textContent = duel.on && duel.host ? '房間代碼：' + Net.code() : ''; }
function duelShow() {
  const c = DUEL[duel.g]; if (!c || !duel.on) return;
  const s = c.get(); if (!s) return;
  const mine = c.done(s), o = duel.opp;
  const lab = c.label ? c.label : function (x) { return x.score + ' 分'; };
  let t = '你 ' + lab(s);
  if (!o) t += '　等待對手…';
  else {
    t += '　對手 ' + lab(o);
    if (mine && o.done) { const r = c.cmp ? c.cmp(s, o) : (c.score(s) > o.score ? 1 : c.score(s) < o.score ? -1 : 0); t += '　' + (r > 0 ? '你贏了！' : r < 0 ? '對手勝' : '平手'); matchEnd('duel-' + duel.g, r > 0 ? 'win' : r < 0 ? 'lose' : 'draw', c.name + '　你 ' + lab(s) + '　對手 ' + lab(o)); }
    else if (mine) t += '　已結束，等待對手';
  }
  $(c.key + 'DuelState').textContent = t;
}
function duelSendProg() {
  if (!duel.on) return;
  const c = DUEL[duel.g], s = c.get(); if (!s) return;
  const msg = { t: 'duel_prog', g: duel.g, score: c.score(s), done: c.done(s), win: !!s.win, time: Number(s.time) || 0 };
  if (duel.host) { if (duel.guest) Net.sendTo(duel.guest, msg); } else Net.send(msg);
  duelShow();
}
// 房主發新種子開新局（開始與重新開始都用這個）
function duelStart(g) {
  const c = DUEL[g]; duel.seed = (Math.random() * 0x7fffffff) | 0;
  c.set(c.start(duel.seed)); duel.opp = null; matchReset('duel-' + g); MT['duel-' + g] = { ended: false };
  if (duel.guest) Net.sendTo(duel.guest, { t: 'duel_start', g: g, seed: duel.seed });
  c.draw(); duelShow();
}
function duelNew(g) { if (!duel.host) { duelNote('請房主按「重新開始」。'); return; } duelStart(g); }
function duelOnMsg(from, d) {
  if (!d || typeof d !== 'object' || !duel.g) return;
  if (duel.g === 'card' && String(d.t).indexOf('card_') === 0) { RR.Cards.netMsg(d); return; }
  if (duel.host) {
    if (d.t === 'hi') {
      if (!duel.guest) { duel.guest = from; Net.sendTo(from, { t: 'duel_start', g: duel.g, seed: duel.seed }); duelNote('對手已加入，雙方同時開始。'); duelSendProg(); if (duel.g === 'card') RR.Cards.netReady(); }
      else Net.sendTo(from, { t: 'no', why: 'full' });
    } else if (d.t === 'duel_prog' && from === duel.guest && d.g === duel.g) { duel.opp = { score: Number(d.score) || 0, done: !!d.done, win: !!d.win, time: Number(d.time) || 0 }; duelShow(); }
  } else if (d.t === 'duel_start' && d.g === duel.g) {
    const c = DUEL[duel.g]; duel.seed = d.seed | 0; c.set(c.start(duel.seed)); duel.opp = null; c.draw(); duelNote('已開局，和房主用同一組盤面。'); duelSendProg();
  } else if (d.t === 'duel_prog' && d.g === duel.g) { duel.opp = { score: Number(d.score) || 0, done: !!d.done, win: !!d.win, time: Number(d.time) || 0 }; duelShow(); }
}
function duelOnLeave() { if (duel.g === 'card') RR.Cards.peerLeft(); if (duel.host) { duelNote('對手已離開，換新房號中…'); duelHostCreate(duel.g); return; } duelNote('房主已離開。'); }
function duelLeave() {
  const oldG = duel.g;
  clearInterval(platTimer); clearInterval(marbleTimer); if (duel.g === 'bj') bjS = null; if (duel.g === 'mj') { clearTimeout(mjTimer); mjS = null; } if (duel.on) Net.leave(); duel = { on: false, host: false, g: null, guest: null, seed: 0, opp: null };
  // 還停在 21 點／麻將畫面（例如建立雙人房間失敗、再按一次）：馬上換回單人新局，按鈕才不會按了沒反應
  if (!bjS && !$('scrBj').classList.contains('hide')) { bjS = RR.BJ.start(); bjDraw(); }
  if (!mjS && !$('scrMj').classList.contains('hide')) mjNew();
  roomTextClear(oldG && DUEL[oldG] ? DUEL[oldG].key : '', 'DuelNote', 'DuelCode');   // 房間關了：不要再顯示舊房號和「等待對手」
}
function duelHostCreate(g) {
  otherRoomsLeave('duel'); duelLeave(); duel.g = g; duelNote('建立房間中…');
  Net.host(function (err) {
    if (err) { duelNote('建立失敗，請稍後再試。'); return; }
    duel = { on: true, host: true, g: g, guest: null, seed: 0, opp: null };
    Net.on('msg', duelOnMsg); Net.on('leave', duelOnLeave);
    duelStart(g); duelNote('等待對手加入。把代碼給對方，對方加入就會同時開局。');
  });
}
function duelJoin(g) {
  const k = DUEL[g].key, code = Net.normalizeCode($(k + 'DuelJoinCode').value);
  if (code.length !== 5) { duel.g = g; duelNote('請輸入 5 碼房間代碼。'); return; }
  otherRoomsLeave('duel'); duelLeave(); duel.g = g; duelNote('加入中…');
  Net.join(code, { name: myName() }, function (err) {
    if (err) { duelNote('加入失敗，請確認代碼。'); return; }
    duel = { on: true, host: false, g: g, guest: null, seed: 0, opp: null };
    Net.on('msg', duelOnMsg); Net.on('leave', duelOnLeave);
    Net.send({ t: 'hi' }); duelNote('已加入，等待房主開局。');
  });
}
// 盤面大小：玩家選 4／5／6，記在本機；雙人對戰固定 4×4，兩邊才公平
function g2Size() { const n = parseInt(lsGet2048(), 10); return RR.G2048.SIZES.indexOf(n) >= 0 ? n : 4; }
function lsGet2048() { try { return localStorage.getItem('rr_2048_n') || '4'; } catch (e) { return '4'; } }
function g2SizeBtns() { const n = g2S ? g2S.board.length : g2Size(), duelOn = duel.on && duel.g === 'g2048'; document.querySelectorAll('#g2Size button').forEach(function (b) { b.classList.toggle('on', +b.dataset.n === n); b.disabled = duelOn; }); }
function g2Open() { show('scr2048'); if (!g2S || g2S.board.length !== g2S.board[0].length) g2S = RR.G2048.start(null, g2Size()); g2Draw(); }
function g2New() { matchReset('g2048'); if (duel.on && duel.g === 'g2048') return duelNew('g2048'); g2S = RR.G2048.start(null, g2Size()); g2Prev = null; g2UndoLeft = 3; g2Draw(); }
document.addEventListener('keydown', function (e) {
  const sc = $('scr2048');
  if (!sc || sc.classList.contains('hide')) return;
  const k = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D' }[e.key];
  if (k) { e.preventDefault(); g2Move(k); }
});
(function () {
  let sx = 0, sy = 0, on = false;
  const bd = document.getElementById('g2048Board');
  if (!bd) return;
  bd.addEventListener('pointerdown', function (e) { sx = e.clientX; sy = e.clientY; on = true; });
  bd.addEventListener('pointerup', function (e) {
    if (!on) return; on = false;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) g2Move(dx > 0 ? 'R' : 'L'); else g2Move(dy > 0 ? 'D' : 'U');
  });
})();
/* 五子棋、四子連珠的線上對戰：房主是權威，驗證移動後同步整盤；加入者按自己的顏色下子 */
const XQW = { start: function () { return RR.Xiangqi.start(); }, move: function (s, mv) {
  if (RR.Xiangqi.status(s).k === 'draw') return { ok: false };   // 和局後不能再走
  const X = RR.Xiangqi, m = X.legalMoves(s, mv.from).filter(function (x) { return x.to === mv.to; })[0];
  return m ? { ok: true, state: X.apply(s, m) } : { ok: false };
} };
// 飛行棋線上（2 人）：房主跑骰子與走子，state 多一個 turn（= cur）給 DUO 共用的輪次判斷
const FL_LIB = {
  start: function () { const s = RR.Flight.start(2); s.turn = s.cur; return s; },
  move: function (s, mv) {
    if (!mv) return { ok: false };
    let r = null;
    if (mv.a === 'roll') r = RR.Flight.roll(s, function () { return 1 + Math.floor(Math.random() * 6); });
    else if (mv.a === 'pick') r = RR.Flight.pick(s, mv.j | 0);
    if (!r || r === s) return { ok: false };
    r.turn = r.cur;
    return { ok: true, state: r };
  }
};
const DUO = {
  fl: { key: 'flight', lib: function () { return FL_LIB; }, get: function () { return flS; }, set: function (v) { flS = v; }, draw: function () { flDraw(); }, hostSide: 0, guestSide: 1, hostName: '紅', guestName: '綠' },
  kg: { key: 'kg', lib: function () { return KG_LIB; }, get: function () { return kgS; }, set: function (v) { kgS = v; }, draw: function () { kgDraw(); }, hostSide: 0, guestSide: 1, hostName: '紅', guestName: '黑' },
  pc: { key: 'pc', lib: function () { return PC_LIB; }, get: function () { return pcOn; }, set: function (v) { pcOn = v; }, draw: function () { pcDraw(); }, hostSide: 0, guestSide: 1, hostName: '紅', guestName: '黑' },
  rm: { key: 'rm', lib: function () { return RM_DUO_LIB; }, get: function () { return rmS; }, set: function (v) { rmS = v; }, draw: function () { if (duo.host) rmBusy = false; rmResetTurn(); rmStartTurn(); rmDraw(); }, view: function (s) { return rmViewFor(s); }, noNote: true, hostSide: 0, guestSide: 1, hostName: '先手', guestName: '後手' },
  xq: { key: 'xq', lib: function () { return XQW; }, get: function () { return xqS; }, set: function (v) { xqS = v; }, draw: function () { xqDraw(); }, hostSide: 'r', guestSide: 'b', hostName: '紅', guestName: '黑' },
  gm: { key: 'gomoku', lib: function () { return RR.Gomoku; }, get: function () { return gmS; }, set: function (v) { gmS = v; }, draw: function () { gmDraw(); }, hostSide: 'b', guestSide: 'w', hostName: '黑', guestName: '白' },
  c4: { key: 'c4', lib: function () { return RR.Connect4; }, get: function () { return c4S; }, set: function (v) { c4S = v; }, draw: function () { c4Draw(); }, hostSide: 'r', guestSide: 'y', hostName: '紅', guestName: '黃' }
};
let duo = { on: false, host: false, g: null, guest: null };
// 2 人對弈：一定要有連線對手（房主要等對方加入）才能下，不再允許同機單人或空房自己下
function oppReady(g) {
  if (g === 'chess') return chessNet.on && (!chessNet.host || !!chessNet.guest);
  return duo.on && duo.g === g && (!duo.host || !!duo.guest);
}
// 線上對戰：房主要等對手加入才能下；沒有連線時可以同機兩人輪流下，或開「電腦對手」
function oppGate(g) {
  if (oppReady(g)) return false;
  const online = g === 'chess' ? chessNet.on : (duo.on && duo.g === g);
  if (!online) return false;
  mtoast('請先建立或加入線上房間，對手加入後才能下', 'warn'); return true;
}
/* 電腦對手：BOT[g] 開啟時，電腦下另一方（線上對戰時不生效） */
const BOT = { gm: false, c4: false, xq: false, chess: false, kg: false };
const BOT_SIDE = { gm: 'w', c4: 'y', xq: 'b', chess: 'b', kg: 1 };
const BOT_NEW_BTN = { gm: 'gomokuNew', c4: 'c4New', xq: 'xqNew', chess: 'chessNew', kg: 'kangleNew' };
const BOT_RESTART = { gm: function () { gmNew(); }, c4: function () { c4New(); }, xq: function () { xqNew(); }, chess: function () { chessNew(); }, kg: function () { kgNew(); } };
const BOT_VAL_XQ = { K: 1000, A: 20, B: 20, N: 40, R: 90, C: 45, P: 10 };
const BOT_VAL_CH = { K: 1000, Q: 90, R: 50, B: 33, N: 32, P: 10 };
const BOT_BUSY = {};
function botOn(g) { return !!BOT[g] && !(duo.on && duo.g === g) && !(g === 'chess' && chessNet.on); }
function botTurn(g) { return g === 'gm' ? gmS.turn : g === 'c4' ? c4S.turn : g === 'xq' ? xqS.turn : g === 'chess' ? chessS.turn : kgS.turn; }
function botOver(g) {
  if (g === 'gm') { const k = RR.Gomoku.status(gmS).k; return k === 'win' || k === 'draw'; }
  if (g === 'c4') { const k = RR.Connect4.status(c4S).k; return k === 'win' || k === 'draw'; }
  if (g === 'xq') { const k = RR.Xiangqi.status(xqS).k; return k === 'mate' || k === 'draw'; }
  if (g === 'chess') { const k = RR.Chess.status(chessS).k; return k === 'mate' || k === 'stale'; }
  return !kgS || kgS.winner !== null || !!kgRaf;
}
function botMine(g) { return botOn(g) && !botOver(g) && botTurn(g) === BOT_SIDE[g]; }
/* 電腦難度：每個遊戲各自記住（rr_ailv_<代號>），0 簡單、1 普通（預設）、2 困難 */
const AI_LV_NAME = ['簡單', '普通', '困難'];
function aiLv(key) { const v = parseInt(ls('rr_ailv_' + key), 10); return v >= 0 && v <= 2 ? v : 1; }
RR.aiLv = aiLv;
// 「電腦難度」按鍵：點一下換下一個難度，插在指定按鍵前面
function aiLvBtn(key, before, onChange) {
  if (!before || $('ailv_' + key)) return;
  const b = mk('button', 'btn aiLvBtn', ''); b.type = 'button'; b.id = 'ailv_' + key;
  const paint = function () { aiFace(b, aiLv(key)); };
  b.addEventListener('click', function () { lsSet('rr_ailv_' + key, String((aiLv(key) + 1) % 3)); paint(); mtoast('電腦難度：' + AI_LV_NAME[aiLv(key)] + (onChange ? '（重新開始一局）' : ''), 'info'); if (onChange) onChange(); });
  paint(); before.parentNode.insertBefore(b, before);
}
function botKick(g) {
  if (!botMine(g) || BOT_BUSY[g]) return;
  BOT_BUSY[g] = true;
  setTimeout(function () { BOT_BUSY[g] = false; botMove(g); }, 450);
}
function botMove(g) {
  if (!botMine(g)) return;
  if (g === 'gm') { const i = botPickGm(gmS); const r = i >= 0 ? RR.Gomoku.move(gmS, i) : { ok: false }; if (r.ok) { gmS = r.state; gmDraw(); } return; }
  if (g === 'c4') { const r = RR.Connect4.move(c4S, botPickC4(c4S)); if (r.ok) { c4S = r.state; c4Draw(); } return; }
  if (g === 'xq') { const m = botBest(RR.Xiangqi, xqS, BOT_VAL_XQ, aiLv(g)); if (m) { xqS = RR.Xiangqi.apply(xqS, m); xqSel = -1; xqMoves = []; xqDraw(); } return; }
  if (g === 'chess') { const m = botBest(RR.Chess, chessS, BOT_VAL_CH, aiLv(g)); if (m) { chessS = RR.Chess.apply(chessS, m); chessSel = -1; chessMoves = []; chessDraw(); } return; }
  const mv = botPickKg(); if (mv) kgPlay(mv);
}
/* 象棋／象棋類：吃子價值高優先，能將死對方更優先，其餘隨機打散 */
// 難度：簡單＝常常亂走、不太會找將死；普通＝吃最大的子、看得到一步將死；困難＝再多想一步，避開走完馬上被吃大子的步
function botBest(lib, s, VAL, lv) {
  if (lv == null) lv = 1;
  const moves = lib.legalMoves(s); if (!moves.length) return null;
  if (lv === 0 && Math.random() < 0.45) return moves[Math.floor(Math.random() * moves.length)];
  const val = function (p) { return p ? (VAL[p.toUpperCase()] || 0) * 10 : 0; };
  let best = null, bs = -1e18;
  moves.forEach(function (m) {
    const next = lib.apply(s, m);
    let sc = val(s.b[m.to]);
    if ((lv > 0 || Math.random() < 0.5) && lib.status(next).k === 'mate') sc += 1e6;
    if (lv === 2) {   // 對手回應：最大能吃回多少
      let worst = 0; lib.legalMoves(next).forEach(function (r) { const v = val(next.b[r.to]); if (v > worst) worst = v; });
      sc -= worst * 0.9;
    }
    sc += Math.random() * (lv === 0 ? 30 : 3);
    if (sc > bs) { bs = sc; best = m; }
  });
  return best;
}
function botLine(b, N, i, side) {
  const r0 = Math.floor(i / N), c0 = i % N; let tot = 0;
  [[0, 1], [1, 0], [1, 1], [1, -1]].forEach(function (d) {
    let n = 1;
    [1, -1].forEach(function (k) {
      let r = r0 + d[0] * k, c = c0 + d[1] * k;
      while (r >= 0 && r < N && c >= 0 && c < N && b[r * N + c] === side) { n++; r += d[0] * k; c += d[1] * k; }
    });
    tot += Math.pow(8, Math.min(n, 5));
  });
  return tot;
}
function botPickGm(s) {
  const N = RR.Gomoku.N, me = BOT_SIDE.gm, op = me === 'w' ? 'b' : 'w', lv = aiLv('gm');
  const DEF = [0.35, 0.9, 1.05][lv], NOISE = [2500, 1, 0.2][lv];   // 簡單：不太擋、很隨性；困難：擋得更積極
  let best = -1, bs = -1e18;
  for (let i = 0; i < N * N; i++) {
    if (s.b[i]) continue;
    const r0 = Math.floor(i / N), c0 = i % N;
    const sc = botLine(s.b, N, i, me) + DEF * botLine(s.b, N, i, op) - (Math.abs(r0 - (N - 1) / 2) + Math.abs(c0 - (N - 1) / 2)) * 0.3 + Math.random() * NOISE;
    if (sc > bs) { bs = sc; best = i; }
  }
  return best;
}
function botPickC4(s) {
  const G = RR.Connect4, lv = aiLv('c4'); let best = -1, bs = -1e18;
  const open = []; for (let col = 0; col < G.COLS; col++) if (G.dropCell(s.b, col) >= 0) open.push(col);
  if (lv === 0 && Math.random() < 0.35 && open.length) return open[Math.floor(Math.random() * open.length)];   // 簡單：常常亂下
  for (let col = 0; col < G.COLS; col++) {
    if (G.dropCell(s.b, col) < 0) continue;
    let sc = (3 - Math.abs(col - 3)) * 2 + Math.random() * (lv === 0 ? 4 : 0.5);
    const mine = G.move(s, col); if (mine.ok && mine.state.win) sc += 1e6;
    const theirs = G.move(Object.assign({}, s, { turn: 'r' }), col); if (theirs.ok && theirs.state.win && (lv > 0 || Math.random() < 0.5)) sc += 5e5;
    if (lv === 2 && mine.ok && !mine.state.win) {   // 困難：不下會讓對手下一步就贏的位置
      for (let c2 = 0; c2 < G.COLS; c2++) { const o = G.move(mine.state, c2); if (o.ok && o.state.win) { sc -= 8e5; break; } }
    }
    if (sc > bs) { bs = sc; best = col; }
  }
  return best;
}
/* 康樂球：隨機試幾十種桿，用物理模擬挑進球最多、失分最少的那一桿 */
function botPickKg() {
  const C = RR.Carrom; let best = null, bs = -1e18;
  const lv = aiLv('kg'), tries = [5, 24, 60][lv];   // 試幾桿再挑：簡單只試幾桿
  for (let t = 0; t < tries; t++) {
    const mv = { x: 60 + Math.random() * (C.W - 120), angle: (Math.random() - 0.5) * 1.2, power: 0.35 + Math.random() * 0.65 };
    const res = C.shoot(kgS, mv.x, mv.angle, mv.power);
    const sc = ((res.state.score[1] - kgS.score[1]) - (res.state.score[0] - kgS.score[0])) * 10 + Math.random() * 0.5;
    if (sc > bs) { bs = sc; best = mv; }
  }
  return best;
}
/* 戰隊徽章：12 個自製圖案，順序和 cloud.js 的 CLAN_BADGES 一致 */
const CLAN_ART = [
  ['#3f7fb8', '<path d="M12 4l6.5 2.300v5.200c0 4-2.700 6.800-6.500 8.500-3.800-1.700-6.500-4.500-6.500-8.500V6.300z"/>'],
  ['#d99a1c', '<path d="M13.500 3L6 13.500h5L10 21l8-11h-5.200z"/>'],
  ['#d2562a', '<path d="M12 3c1 4 5.500 5.800 5.500 11a5.500 5.500 0 0 1-11 0c0-2.200 1.200-3.400 2.200-4.500.4 1.500 1.100 2.100 1.900 2.300C10.400 9 10.400 6 12 3z"/>'],
  ['#5b5f66', '<path d="M12 4a7 7 0 0 0-7 7c0 2.600 1.300 4.200 2.500 5V19h9v-3c1.200-.8 2.500-2.400 2.500-5a7 7 0 0 0-7-7z"/><path class="k" d="M9 10.500h.01M15 10.500h.01M12 13.500v1.200"/>'],
  ['#4c8a3c', '<path d="M7 20l1.500-6L4 9l4 1L9.500 4 12 9l2.500-5L16 10l4-1-4.500 5L17 20l-5-3z"/>'],
  ['#6b6f8a', '<circle cx="7" cy="10" r="1.900"/><circle cx="17" cy="10" r="1.900"/><circle cx="10" cy="6.500" r="1.900"/><circle cx="14" cy="6.500" r="1.900"/><path d="M12 11c3 0 5 3 5 5.500S15 19 12 19s-5 0-5-2.500S9 11 12 11z"/>'],
  ['#8a5a2b', '<path d="M3 8c4 0 6 1 9 5 3-4 5-5 9-5-1 5-4 7-6 7.500L12 20l-3-4.500C7 15 4 13 3 8z"/>'],
  ['#c9921a', '<path d="M12 3.500l2.500 5.500 6 .7-4.400 4 1.200 5.900L12 16.600l-5.300 3 1.200-5.900-4.400-4 6-.7z"/>'],
  ['#a8791a', '<path d="M4 18V8l4.500 4L12 5l3.500 7L20 8v10z"/>'],
  ['#b8322a', '<path class="k2" d="M12 4a8 8 0 1 0 .01 0M12 8.500a3.500 3.500 0 1 0 .01 0"/>'],
  ['#7a8a1c', '<path d="M12 12L8.500 5.500a7.500 7.500 0 0 1 7 0zM12 12h7.500a7.500 7.500 0 0 1-3.600 6.400zM12 12H4.500a7.500 7.500 0 0 0 3.600 6.400z"/>'],
  ['#4a4f9a', '<path d="M15.500 4.500A8 8 0 1 0 19.500 15 7 7 0 0 1 15.500 4.500z"/>']
].map(function (a) { return [a[0], a[1].replace(/(\d\.\d)00/g, '$1').replace(/(-?\.\d)00/g, '$1')]; });
function clanBadgeEl(i) {
  const a = CLAN_ART[i | 0] || CLAN_ART[0], el = mk('span', 'clanBadge', ''); el.style.setProperty('--cb', a[0]);
  el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + a[1] + '</svg>'; return el;
}
/* 小遊戲共用的圖示鍵：重新開始、悔棋、電腦強度（格數＝強度，斜線＝關）、世界頻道、組隊、連線 */
const CAS_IC = {
  redo: '<path d="M5 12a7 7 0 1 0 2.3-5.2M5 4v4h4"/>',
  undo: '<path d="M9 5L4 10l5 5"/><path d="M4 10h10a5.5 5.5 0 0 1 0 11h-3"/>',
  bot: '<rect x="4" y="8" width="16" height="11" rx="3"/><path d="M12 8V4M9 13h.01M15 13h.01"/><circle cx="12" cy="3.5" r="1"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c3 3 3 14 0 17M12 3.500c-3 3-3 14 0 17"/>',
  team: '<circle cx="8.5" cy="8.5" r="3"/><circle cx="16.5" cy="9.5" r="2.3"/><path d="M3 19c0-3.500 2.500-5.500 5.500-5.500S14 15.500 14 19M15.500 14c2.800 0 5 1.800 5 4.500"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>'
};
Object.keys(CAS_IC).forEach(function (k) { CAS_IC[k] = CAS_IC[k].replace(/(\.\d)00/g, '$1'); });
function icBtn(b, k, label, text) {
  b.innerHTML = '<svg class="casIc" viewBox="0 0 24 24" aria-hidden="true">' + CAS_IC[k] + '</svg>' + (text ? '<span></span>' : ''); if (text) b.lastChild.textContent = text;
  b.setAttribute('aria-label', label); b.title = label; b.classList.add('icB'); if (text) b.classList.add('icT');
}
function aiFace(b, lv) {   // lv：-1 關、0～2 強度
  icBtn(b, 'bot', '電腦：' + (lv < 0 ? '關' : AI_LV_NAME[lv])); b.classList.toggle('aiOff', lv < 0);
  const pp = mk('i', 'aiPips'); for (let i = 0; i < 3; i++) pp.appendChild(mk('u', i <= lv ? 'on' : '')); b.appendChild(pp);
}
function casTidy() {
  document.querySelectorAll('.screen .dwTop .btn').forEach(function (b) { const t = b.textContent.trim(); if (t === '重新開始') icBtn(b, 'redo', t); else if (t === '悔棋') icBtn(b, 'undo', t); });
  // 玩法說明：前兩次打開時展開，之後縮成「?」，點一下再展開
  document.querySelectorAll('.screen .cc > p.ccEmpty').forEach(function (p) {
    if (p.querySelector('b') || p.textContent.length < 12) return;
    const sc = p.closest('.screen'), key = 'rr_tip_' + sc.id; p.classList.add('casTip'); p.setAttribute('role', 'button'); p.tabIndex = 0;
    const flip = function () { p.classList.toggle('fold'); }; p.addEventListener('click', flip); p.addEventListener('keydown', function (e) { if (e.key === 'Enter') flip(); });
    let was = true; new MutationObserver(function () { const hid = sc.classList.contains('hide'); if (was && !hid) { const n = +(ls(key) || 0); p.classList.toggle('fold', n >= 2); lsSet(key, String(n + 1)); } was = hid; }).observe(sc, { attributes: true, attributeFilter: ['class'] });
  });
}
function botPaint(b, g) { aiFace(b, BOT[g] ? aiLv(g) : -1); }
function botToggle(g) {
  if ((duo.on && duo.g === g) || (g === 'chess' && chessNet.on)) { mtoast('線上對戰中不能開電腦對手', 'warn'); return; }
  // 點一下依序切換：關 → 簡單 → 普通 → 困難 → 關
  if (!BOT[g]) { BOT[g] = true; lsSet('rr_ailv_' + g, '0'); }
  else if (aiLv(g) < 2) lsSet('rr_ailv_' + g, String(aiLv(g) + 1));
  else BOT[g] = false;
  botPaint($(g + 'BotBtn'), g);
  BOT_RESTART[g]();
  mtoast(BOT[g] ? '電腦對手：' + AI_LV_NAME[aiLv(g)] + '（你先下）' : '已切回同機雙人', 'info');
}
/* 各小遊戲的「建立房間／輸入代碼加入」預設收起來，只留一顆「線上對戰」，畫面上方不會被佔掉一大塊 */
function netFoldInit() {
  Array.prototype.forEach.call(document.querySelectorAll('.duoNet, .chessNet'), function (box) {
    const host = box.querySelector(':scope > .btn[id$="Host"]'), join = box.querySelector(':scope > .row.join');
    if (!host || !join) return;
    const t = mk('button', 'btn netFoldBtn', ''); icBtn(t, 'link', '線上對戰', '連線'); t.type = 'button'; t.setAttribute('aria-expanded', 'false');
    host.classList.add('netFold'); join.classList.add('netFold');
    t.addEventListener('click', function () { t.setAttribute('aria-expanded', String(box.classList.toggle('netOpen'))); });
    box.insertBefore(t, host);
  });
}
/* 麻將牌面圖案：筒子畫圓點、條子畫竹節、萬子上數字下紅色「萬」、字牌依顏色上字（白板畫藍框） */
const MJ_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const MJ_POS = [[[30, 40]], [[30, 22], [30, 58]], [[16, 16], [30, 40], [44, 64]], [[18, 22], [42, 22], [18, 58], [42, 58]],
  [[16, 16], [44, 16], [30, 40], [16, 64], [44, 64]], [[18, 16], [42, 16], [18, 40], [42, 40], [18, 64], [42, 64]],
  [[14, 12], [30, 22], [46, 32], [18, 50], [42, 50], [18, 68], [42, 68]], [[18, 10], [42, 10], [18, 30], [42, 30], [18, 50], [42, 50], [18, 70], [42, 70]],
  [[14, 16], [30, 16], [46, 16], [14, 40], [30, 40], [46, 40], [14, 64], [30, 64], [46, 64]]];
function mjFace(t) {
  const o = '<svg viewBox="0 0 60 80" aria-hidden="true">', e = '</svg>';
  if (t < 9) return o + '<text x="30" y="34" text-anchor="middle" font-size="26" font-weight="900" fill="#1c2b4a">' + MJ_NUM[t] + '</text><text x="30" y="68" text-anchor="middle" font-size="26" font-weight="900" fill="#c2271f">萬</text>' + e;
  if (t < 18) {
    const n = t - 9 + 1;
    if (n === 1) return o + '<rect x="24" y="10" width="12" height="60" rx="5" fill="#2f8a3e"/><circle cx="30" cy="14" r="7" fill="#c2271f"/><path d="M24 30h12M24 46h12M24 62h12" stroke="#bfe5c2" stroke-width="2"/>' + e;
    const r = (n === 2 || n === 3) ? 0.55 : 0.38;
    return o + MJ_POS[n - 1].map(function (p, k) { const c = (n === 5 || n === 7 || n === 9) && k === (n === 7 ? 0 : Math.floor(n / 2)) ? '#c2271f' : '#2f8a3e'; return '<rect x="' + (p[0] - 4) + '" y="' + (p[1] - 26 * r + (n > 6 ? 0 : 0)) + '" width="8" height="' + (52 * r) + '" rx="3" fill="' + c + '"/><path d="M' + (p[0] - 4) + ' ' + p[1] + 'h8" stroke="#bfe5c2" stroke-width="1.5"/>'; }).join('') + e;
  }
  if (t < 27) {
    const n = t - 18 + 1, rad = n === 1 ? 20 : n <= 4 ? 10 : n <= 6 ? 8.5 : 7;
    return o + MJ_POS[n - 1].map(function (p, k) { const c = n === 1 ? '#c2271f' : ['#1f5fae', '#2f8a3e', '#c2271f'][(k + n) % 3]; return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + rad + '" fill="none" stroke="' + c + '" stroke-width="' + (n === 1 ? 5 : 3) + '"/><circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (rad * 0.35) + '" fill="' + c + '"/>'; }).join('') + e;
  }
  if (t === 33) return o + '<rect x="12" y="14" width="36" height="52" rx="3" fill="none" stroke="#1f5fae" stroke-width="4"/>' + e;
  const ch = ['東', '南', '西', '北', '中', '發'][t - 27], col = t === 31 ? '#c2271f' : t === 32 ? '#2f8a3e' : '#1c2b4a';
  return o + '<text x="30" y="52" text-anchor="middle" font-size="36" font-weight="900" fill="' + col + '">' + ch + '</text>' + e;
}
/* 賽車選賽道：每條賽道一張縮圖（場地牆面、地面顏色＋跑道路線），也可以選隨機 */
function raceMapPick() { const k = parseInt(ls('rr_raceMap'), 10); return W.arenaIdx(k >= 0 && k < W.ARENA_N ? k : Math.floor(Math.random() * W.ARENA_N)); }
function raceTrackThumb(k) {
  const m = W.MAPS[W.arenaIdx(k)], R = m.rows, cv = document.createElement('canvas'), cs = 6;
  cv.width = R[0].length * cs; cv.height = R.length * cs;
  const c = cv.getContext('2d'), T = m.theme || {};
  c.fillStyle = T.floor || '#4b5a46'; c.fillRect(0, 0, cv.width, cv.height);
  c.fillStyle = T.wall || '#3a4150';
  R.forEach(function (row, r) { for (let q = 0; q < row.length; q++) if (row[q] === '#') c.fillRect(q * cs, r * cs, cs, cs); });
  const tr = m.track || [];
  if (tr.length > 1) {
    c.strokeStyle = '#2b2e34'; c.lineWidth = cs * 1.4; c.lineJoin = 'round'; c.beginPath();
    tr.forEach(function (q, i) { const x = q[1] * cs + cs / 2, y = q[0] * cs + cs / 2; if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.closePath(); c.stroke();
    c.strokeStyle = '#f2c94c'; c.lineWidth = 1.5; c.setLineDash([4, 3]); c.stroke(); c.setLineDash([]);
    const s0 = tr[0]; c.fillStyle = '#fff'; c.fillRect(s0[1] * cs, s0[0] * cs + cs * 0.2, cs, cs * 0.6);
  }
  return cv;
}
// 選車：每台車的速度、加速、操控、耐久用長條顯示
function raceCarsRender() {
  const box = $('raceCars'); if (!box || typeof RACE_CARS === 'undefined') return;
  box.textContent = '';
  const cur = ls('rr_raceCar') || 'kart', bar = function (v) { return Math.max(1, Math.min(5, Math.round(v))); };
  RACE_CARS.forEach(function (c) {
    const b = mk('button', 'raceCar' + (c.id === cur ? ' on' : ''), null); b.type = 'button';
    const sw = mk('i', 'raceCarSw', ''); sw.style.background = '#' + c.col.toString(16).padStart(6, '0'); b.appendChild(sw);
    b.appendChild(mk('b', null, c.name));
    [['速度', 3 + (c.spd - 1) * 20], ['加速', 3 + (c.acc - 1) * 12], ['操控', 3 + (c.turn - 1) * 9], ['耐久', 3 + (1 - c.armor) * 7]].forEach(function (s) {
      const row = mk('span', 'raceStatRow', ''); row.appendChild(mk('em', null, s[0])); const meter = mk('span', 'raceMeter', ''); meter.style.setProperty('--v', bar(s[1])); row.appendChild(meter); b.appendChild(row);
    });
    b.addEventListener('click', function () { lsSet('rr_raceCar', c.id); raceCarsRender(); });
    box.appendChild(b);
    if (c.id === cur) $('raceCarTip').textContent = c.name + '：' + c.tip;
  });
}
function raceTracksRender() {
  raceCarsRender();
  const box = $('raceTracks'); if (!box) return;
  box.textContent = '';
  const cur = parseInt(ls('rr_raceMap'), 10), sel = cur >= 0 && cur < W.ARENA_N ? cur : -1;
  for (let k = -1; k < W.ARENA_N; k++) {
    const b = mk('button', 'raceTrk' + (k === sel ? ' on' : ''), null); b.type = 'button';
    if (k < 0) { const d = mk('div', 'raceTrkRnd', '?'); b.appendChild(d); } else b.appendChild(raceTrackThumb(k));
    b.appendChild(mk('span', null, k < 0 ? '隨機' : W.MAPS[W.arenaIdx(k)].name));
    if (k >= 0) { const bt = parseFloat(ls('rr_raceBest_' + W.arenaIdx(k))); if (bt > 0) b.appendChild(mk('small', 'raceTrkBest', '最佳 ' + bt.toFixed(1) + ' 秒')); }
    b.addEventListener('click', function () { lsSet('rr_raceMap', String(k)); raceTracksRender(); });
    box.appendChild(b);
  }
}
/* 悔棋：記住每一步之前的盤面。對電腦時一次退回你和電腦各一步，同機對下退一步；線上對戰不能悔棋 */
const UNDO = { gm: { list: [], last: null }, c4: { list: [], last: null }, xq: { list: [], last: null }, chess: { list: [], last: null } };
let undoBusy = false;
function undoTrack(g, s) {
  const u = UNDO[g]; if (!u || undoBusy || !s) return;
  if (u.last && u.last !== s) { u.list.push(u.last); if (u.list.length > 200) u.list.shift(); }
  u.last = s; const b = $(g + 'UndoBtn'); if (b) b.disabled = !u.list.length;
}
const UNDO_IO = {
  gm: { get: function () { return gmS; }, set: function (v) { gmS = v; }, draw: function () { gmDraw(); } },
  c4: { get: function () { return c4S; }, set: function (v) { c4S = v; }, draw: function () { c4Draw(); } },
  xq: { get: function () { return xqS; }, set: function (v) { xqS = v; xqSel = -1; xqMoves = []; }, draw: function () { xqDraw(); } },
  chess: { get: function () { return chessS; }, set: function (v) { chessS = v; chessSel = -1; chessMoves = []; }, draw: function () { chessDraw(); } }
};
function undoMove(g) {
  const online = g === 'chess' ? chessNet.on : (duo.on && duo.g === g);
  if (online) { mtoast('線上對戰不能悔棋', 'warn'); return; }
  const u = UNDO[g], io = UNDO_IO[g]; if (!u || !u.list.length) { mtoast('沒有可以悔的步', 'info'); return; }
  let s = u.list.pop();
  if (botOn(g)) { while (s && s.turn === BOT_SIDE[g] && u.list.length) s = u.list.pop(); }   // 退到輪到你下的那一步
  undoBusy = true; io.set(s); u.last = s; delete MT[g]; MT[g] = { ended: false };
  try { io.draw(); } finally { undoBusy = false; }
  const b = $(g + 'UndoBtn'); if (b) b.disabled = !u.list.length;
}
function botBtnInit() {
  Object.keys(UNDO).forEach(function (g) {
    const nb = $(BOT_NEW_BTN[g]); if (!nb || $(g + 'UndoBtn')) return;
    const b = mk('button', 'btn', '悔棋'); b.type = 'button'; b.id = g + 'UndoBtn'; b.disabled = true;
    b.addEventListener('click', function () { undoMove(g); });
    nb.parentNode.insertBefore(b, nb);
  });
  aiLvBtn('mj', $('mjNew'), function () { mjNew(); });
  aiLvBtn('rm', $('rummiNew'), function () { rmNewGame(); });
  { const row = $('coOpp'); if (row && !$('ailv_card')) { const p = mk('p', null, '電腦難度'); const r = mk('div', 'row optRow', ''); const anchor = mk('span', '', ''); r.appendChild(anchor); row.parentNode.insertBefore(p, row.nextSibling); p.parentNode.insertBefore(r, p.nextSibling); aiLvBtn('card', anchor); } }
  { const t = $('raceTracks'); if (t && !$('ailv_race')) { const r = mk('div', 'row', ''); const anchor = mk('span', '', ''); r.appendChild(anchor); t.parentNode.insertBefore(r, t); aiLvBtn('race', anchor); } }
  Object.keys(BOT_NEW_BTN).forEach(function (g) {
    const nb = $(BOT_NEW_BTN[g]); if (!nb) return;
    const b = mk('button', 'btn', ''); botPaint(b, g); b.type = 'button'; b.id = g + 'BotBtn';
    b.addEventListener('click', function () { botToggle(g); });
    nb.parentNode.insertBefore(b, nb);
  });
}
function duoNote(msg) {
  const c = DUO[duo.g]; if (!c) return;
  $(c.key + 'NetNote').textContent = msg || '';
  $(c.key + 'Code').textContent = duo.on && duo.host ? '房間代碼：' + Net.code() : '';
}
function duoView(s) { const c = DUO[duo.g]; return c.view ? c.view(s) : s; }
function duoSend() { if (duo.host && duo.guest) Net.sendTo(duo.guest, { t: 'duo', g: duo.g, s: duoView(DUO[duo.g].get()) }); }
function duoMove(mv, side) {
  const c = DUO[duo.g], s = c.get();
  if (!s || s.turn !== side) return;
  const r = c.lib().move(s, mv);
  if (!r.ok) return;
  c.set(r.state); duoSend(); c.draw();
}
// 回傳 true 表示已交給線上流程處理（不走本機下子）
function duoTap(mv) {
  if (!duo.on) return false;
  if (duo.host && !duo.guest) { duoNote('等待對手加入後才能下。'); return true; }
  const c = DUO[duo.g], mySide = duo.host ? c.hostSide : c.guestSide;
  if (c.get().turn !== mySide) { duoNote('還沒輪到你。'); return true; }
  if (duo.host) duoMove(mv, mySide); else Net.send({ t: 'duo_mv', g: duo.g, mv: mv });
  return true;
}
function duoNew() {
  const c = DUO[duo.g];
  if (!duo.host) { duoNote('請房主按「重新開始」。'); return; }
  matchReset(duo.g); c.set(c.lib().start()); duoSend(); c.draw();
}
function duoOnMsg(from, d) {
  if (!d || typeof d !== 'object' || !duo.g) return;
  if (duo.host) {
    if (d.t === 'hi') {
      if (!duo.guest) { duo.guest = from; Net.sendTo(from, { t: 'duo', g: duo.g, s: duoView(DUO[duo.g].get()) }); duoNote('對手已加入，' + DUO[duo.g].hostName + '方先走。'); }
      else Net.sendTo(from, { t: 'no', why: 'full' });
    } else if (d.t === 'duo_mv' && from === duo.guest && d.g === duo.g) { if (duo.g === 'kg') return kgRemote(d.mv); if (duo.g === 'rm') return rmRemote(d.mv); duoMove(d.mv && typeof d.mv === 'object' ? Object.assign({}, d.mv, { from: d.mv.from | 0, to: d.mv.to | 0 }) : Number(d.mv) | 0, DUO[duo.g].guestSide); }
  } else if (d.t === 'duo' && d.g === duo.g) {
    DUO[duo.g].set(d.s); DUO[duo.g].draw();
    if (!DUO[duo.g].noNote) duoNote('你是' + DUO[duo.g].guestName + '方' + (d.s.turn === DUO[duo.g].guestSide ? '，輪到你。' : '，等房主下子。'));
  }
}
function duoOnLeave() { if (duo.host) { duoNote('對手已離開，換新房號中…'); duoHostCreate(duo.g); return; } duoNote('房主已離開。'); }
function duoLeave() { const oldG = duo.g; if (duo.on) Net.leave(); duo = { on: false, host: false, g: null, guest: null }; roomTextClear(oldG && DUO[oldG] ? DUO[oldG].key : '', 'NetNote', 'Code'); }
function roomTextClear(k, a, b) { if (!k) return; [a, b].forEach(function (s) { const el = $(k + s); if (el) el.textContent = ''; }); }
/** 同一時間只能開一個線上房間（連線只有一條）：開新房前，先把其他小遊戲的房間正常關掉，畫面才不會留著已經失效的房號 */
function otherRoomsLeave(keep) { if (keep !== 'duel' && duel.on) duelLeave(); if (keep !== 'chess' && chessNet.on) chessNetLeave(); if (keep !== 'duo' && duo.on) duoLeave(); }
function duoHostCreate(g) {
  otherRoomsLeave('duo'); duoLeave(); duo.g = g; duoNote('建立房間中…');
  Net.host(function (err) {
    if (err) { duoNote('建立失敗，請稍後再試。'); return; }
    duo = { on: true, host: true, g: g, guest: null };
    Net.on('msg', duoOnMsg); Net.on('leave', duoOnLeave);
    DUO[g].set(DUO[g].lib().start()); DUO[g].draw();
    duoNote('等待對手加入（你是' + DUO[g].hostName + '方）。把代碼給對方。');
  });
}
function duoJoin(g) {
  const k = DUO[g].key, code = Net.normalizeCode($(k + 'JoinCode').value);
  if (code.length !== 5) { duo.g = g; duoNote('請輸入 5 碼房間代碼。'); return; }
  otherRoomsLeave('duo'); duoLeave(); duo.g = g; duoNote('加入中…');
  Net.join(code, { name: myName() }, function (err) {
    if (err) { duoNote('加入失敗，請確認代碼。'); return; }
    duo = { on: true, host: false, g: g, guest: null };
    Net.on('msg', duoOnMsg); Net.on('leave', duoOnLeave);
    Net.send({ t: 'hi' }); duoNote('已加入，等待房主同步棋盤。');
  });
}
function gmOpen() { show('scrGomoku'); if (!gmS) gmS = RR.Gomoku.start(); gmDraw(); }
function gmNew() { matchReset('gm'); if (duo.on && duo.g === 'gm') return duoNew(); gmS = RR.Gomoku.start(); gmDraw(); }
let gmGhost = -1;
function G_over() { return !!(gmS && (gmS.win || gmS.draw)); }
function gmTap(i) {
  // 觸控：先點一下顯示預覽子，再點同一格才落子（格子小，避免誤觸）
  if (oppGate('gm')) return;
  if (botMine('gm')) return;
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches && !(gmS.b[i]) && !G_over()) { if (gmGhost !== i) { gmGhost = i; gmDraw(); return; } }
  gmGhost = -1;
  if (duo.on && duo.g === 'gm') { duoTap(i); return; }
  const r = RR.Gomoku.move(gmS, i);
  if (r.ok) { gmS = r.state; botKick('gm'); }
  gmDraw();
}
function gmDraw() {
  undoTrack('gm', gmS);
  const G = RR.Gomoku, bd = $('gomokuBoard');
  bd.textContent = '';
  const gmFresh = gmShownRef !== gmS; gmShownRef = gmS;
  const winSet = {};
  if (gmS.win) gmS.win.line.forEach(function (i) { winSet[i] = 1; });
  for (let i = 0; i < G.N * G.N; i++) {
    const p = gmS.b[i];
    const r0 = Math.floor(i / G.N), c0 = i % G.N, E = G.N - 1;
    const star = (r0 === 3 || r0 === 7 || r0 === 11) && (c0 === 3 || c0 === 7 || c0 === 11) && (r0 === 7) === (c0 === 7);
    const cls = 'gmCell' + (p === 'b' ? ' B' : p === 'w' ? ' W' : '') + (winSet[i] ? ' win' : '') + (gmS.last === i ? ' last' : '') + (gmFresh && gmS.last === i ? ' drop' : '')
      + (r0 === 0 ? ' eT' : r0 === E ? ' eB' : '') + (c0 === 0 ? ' eL' : c0 === E ? ' eR' : '') + (star ? ' star' : '') + (!p && gmGhost === i ? ' ghost ' + (gmS.turn === 'w' ? 'gw' : 'gb') : '');
    const cell = mk('button', cls, '');
    cell.type = 'button';
    cell.setAttribute('aria-label', (Math.floor(i / G.N) + 1) + '列' + (i % G.N + 1) + '行' + (p ? (p === 'b' ? '黑子' : '白子') : '空'));
    cell.addEventListener('click', (function (k) { return function () { gmTap(k); }; })(i));
    bd.appendChild(cell);
  }
  const st = G.status(gmS);
  let msg;
  matchTrack('gm', st.k === 'win' || st.k === 'draw', '五子棋');
  if (st.k === 'win') { msg = (st.winner === 'b' ? '黑方' : '白方') + '連成五子，獲勝！'; matchWin('gm', st.winner, st.winner === 'b' ? '黑方' : '白方', '連成五子'); }
  else if (st.k === 'draw') { msg = '棋盤下滿了，和局。'; matchEnd('gm', 'draw', '棋盤下滿了'); }
  else msg = (gmS.turn === 'b' ? '黑方' : '白方') + '下子';
  $('gomokuStatus').textContent = msg;
}
/* 四子連珠（同機雙人） */
let c4S = null;

// ===== 打地鼠（休閒，30 秒）=====
let whS = null, whT = null;
// 地洞分三層：後緣與洞、地鼠（三種各有造型）、前緣土堆與草（蓋住地鼠下半身，看起來才像從洞裡鑽出來）
const WH_BACK = '<svg class="whB" viewBox="0 0 120 110" aria-hidden="true"><ellipse cx="60" cy="74" rx="57" ry="30" fill="#7d5229"/><ellipse cx="60" cy="70" rx="54" ry="27" fill="#a06d3b"/><ellipse cx="60" cy="69" rx="43" ry="19" fill="#5b3a1c"/><ellipse cx="60" cy="71" rx="40" ry="16.5" fill="#170d06"/></svg>';
const WH_FRONT = '<svg class="whF" viewBox="0 0 120 110" aria-hidden="true"><path d="M3 74a57 30 0 0 0 114 0q-3-7-15-9-1 22-42 23Q19 87 18 65 6 67 3 74z" fill="#8f5f31"/><path d="M12 82q18 17 48 17t48-17q-8 14-48 15-39-1-48-15z" fill="#6d4520"/><circle cx="30" cy="87" r="3" fill="#b98551"/><circle cx="84" cy="92" r="4" fill="#b98551"/><circle cx="66" cy="95" r="2.5" fill="#5b3a1c"/><path d="M8 98q2-14-4-20 9 5 9 18 3-12 10-15-6 8-5 19zM96 100q1-13-3-18 8 4 8 16 3-12 11-16-6 9-6 19z" fill="#4f9a34"/><path d="M12 99q2-9 0-14 5 6 4 14zM101 101q2-9 1-13 5 6 3 13z" fill="#7cc85a"/></svg>';
function whMole(k) {
  const f = k === 1 ? ['#e8b324', '#ffd95e', '#fff0b0'] : k === 2 ? ['#4a4650', '#66616e', '#8d8796'] : ['#7d5433', '#9c6d45', '#e2bd8e'], L = 'stroke="#24170c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
  return '<svg class="whM m' + k + '" viewBox="0 0 80 90" aria-hidden="true"><path d="M12 90V46C12 22 24 10 40 10s28 12 28 36v44z" fill="' + f[0] + '" ' + L + '/><path d="M18 90V48c0-20 9-31 22-31s22 11 22 31v42z" fill="' + f[1] + '"/><ellipse cx="40" cy="72" rx="15" ry="19" fill="' + f[2] + '"/>'
    + '<path d="M7 66q-4 8 2 13l9-3-1-13zM73 66q4 8-2 13l-9-3 1-13z" fill="' + f[1] + '" ' + L + '/><path d="M8 78l-1 5M12 78v5M72 78l1 5M68 78v5" ' + L + '/>'
    + (k === 2 ? '<path d="M21 34l12 5M59 34l-12 5" ' + L + '/><circle cx="29" cy="43" r="4.5" fill="#ffdf5a"/><circle cx="51" cy="43" r="4.5" fill="#ffdf5a"/><circle cx="30" cy="43" r="2" fill="#24170c"/><circle cx="50" cy="43" r="2" fill="#24170c"/>'
      : '<circle cx="28" cy="40" r="6" fill="#fff" ' + L + '/><circle cx="52" cy="40" r="6" fill="#fff" ' + L + '/><circle cx="30" cy="41" r="3" fill="#24170c"/><circle cx="50" cy="41" r="3" fill="#24170c"/><circle cx="31" cy="40" r="1" fill="#fff"/><circle cx="51" cy="40" r="1" fill="#fff"/>')
    + '<g class="x">' + '<path d="M23 35l10 10M33 35L23 45M47 35l10 10M57 35L47 45" ' + L + '/></g>'
    + '<ellipse cx="40" cy="51" rx="6.5" ry="4.5" fill="#ef7f8e" ' + L + '/><path d="M37 58h6v6h-6z" fill="#fff" ' + L + '/><path d="M26 53H13M26 57l-12 3M54 53h13M54 57l12 3" stroke="#24170c" stroke-width="1.5" stroke-linecap="round"/>'
    + (k === 1 ? '<path d="M24 14l-3-14 10 7 9-9 9 9 10-7-3 14z" fill="#ffcf2e" ' + L + '/><circle cx="40" cy="8" r="2.5" fill="#e2453a"/>' : '')
    + (k === 2 ? '<path d="M18 26q2-17 22-17t22 17z" fill="#d8402f" ' + L + '/><path d="M40 9q1-8 9-8" fill="none" ' + L + '/><path class="fz" d="M49-5l2 4 4 1-4 2-2 4-2-4-4-2 4-1z" fill="#ffd23a"/>' : '')
    + '</svg>';
}
const WH_TOP = '<span class="whBar"><i></i></span><span class="whN"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.200L12 17l-5.6 3.1 1.2-6.200L3 9.600l6.3-.800z"/></svg><b></b></span><span class="whN c"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 1.5-4 2.5-5.5.5 2 1.5 2.5 2 2.500C11.5 8 10 6 12 2z"/></svg><b></b></span>';
function whackBuild() {
  const g = $('whackGrid'); if (!g || g.childElementCount) return;
  for (let i = 0; i < 9; i++) {
    const b = mk('button', 'whHole', ''); b.type = 'button'; b.setAttribute('aria-label', '第 ' + (i + 1) + ' 個洞'); b.innerHTML = WH_BACK + '<span class="whIn">' + whMole(0) + whMole(1) + whMole(2) + '</span>' + WH_FRONT;
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); whackHammer(e.clientX, e.clientY); whackHit(i); });
    g.appendChild(b);
  }
}
// 槌子：點哪裡就在那裡揮一下（純畫面效果）
const WH_HAMMER = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="21" y="16" width="6" height="30" rx="2" fill="#8a5a2b" stroke="#2a1a0a" stroke-width="2"/><rect x="6" y="4" width="36" height="16" rx="4" fill="#d6463a" stroke="#2a1a0a" stroke-width="2"/><rect x="6" y="4" width="8" height="16" rx="2" fill="#b8352a"/><rect x="34" y="4" width="8" height="16" rx="2" fill="#b8352a"/></svg>';
function whackHammer(x, y) {
  const h = mk('i', 'whHammer', ''); h.innerHTML = WH_HAMMER; h.style.left = x + 'px'; h.style.top = y + 'px';
  document.body.appendChild(h); setTimeout(function () { h.remove(); }, 320);
}
function whackDraw() {
  const g = $('whackGrid'); if (!g || !whS) return;
  const hs = g.children;
  for (let i = 0; i < hs.length; i++) { const u = whS.on === i; if (u) hs[i].dataset.k = whS.kind | 0; hs[i].classList.toggle('up', u); }
  const st = $('whackStatus'); if (!st.querySelector('.whBar')) st.innerHTML = WH_TOP;
  const q = Math.max(0, whS.left / 30), bar = st.querySelector('.whBar'), bs = st.querySelectorAll('b'); bar.firstChild.style.width = (q * 100).toFixed(1) + '%'; bar.classList.toggle('low', whS.left < 6);
  bs[0].textContent = whS.score + ' / 15'; bs[0].parentNode.classList.toggle('ok', whS.score >= 15); bs[1].textContent = whS.combo; bs[1].parentNode.classList.toggle('hot', whS.combo >= 3);
}
function whackOpen() { show('scrWhack'); whackBuild(); if (!whS) { $('whackStatus').textContent = '按「開始」開始一局'; } else whackDraw(); }
function whackNew() {
  matchReset('whack'); whackBuild();
  if (whT) clearInterval(whT);
  whS = { score: 0, combo: 0, best: 0, left: 30, on: -1, ttl: 0, next: 0.5, last: -1, done: false };
  whackDraw(); whT = setInterval(whackTick, 100);
}
function whackTick() {
  if (!whS || whS.done || document.hidden || $('scrWhack').classList.contains('hide')) return;   // 離開畫面就暫停，回來接著打
  whS.left -= 0.1;
  if (whS.left <= 0) {
    whS.left = 0; clearInterval(whT); whS.done = true; whackDraw();
    const win = whS.score >= 15;
    matchEnd('whack', win ? 'win' : 'lose', '得分 ' + whS.score + '　最佳連擊 ' + whS.best, win ? '打得好！' : '再來一局');
    return;
  }
  if (whS.on >= 0) {
    whS.ttl -= 0.1;
    if (whS.ttl <= 0) { if (whS.kind !== 2) whS.combo = 0; whS.on = -1; whS.next = 0.2 + Math.random() * 0.3; }   // 炸彈地鼠放走不算失誤
  } else {
    whS.next -= 0.1;
    if (whS.next <= 0) {
      let i; do { i = Math.floor(Math.random() * 9); } while (i === whS.last);
      whS.last = i; whS.on = i;
      const pace = Math.min(1, (30 - whS.left) / 30);
      whS.ttl = Math.max(0.5, 1.1 - pace * 0.6);
      const rk = Math.random(); whS.kind = rk < 0.12 ? 1 : pace > 0.15 && rk < 0.25 ? 2 : 0;   // 1 金色（+3）、2 炸彈（別打）
    }
  }
  whackDraw();
}
function whackHit(i) {
  if (!whS || whS.done) return;
  const g = $('whackGrid'); const hole = g && g.children[i];
  if (whS.on === i && whS.kind === 2) {   // 打到炸彈地鼠：扣 3 分、連擊歸零、盤面大震
    whS.score = Math.max(0, whS.score - 3); whS.combo = 0; whS.on = -1; whS.next = 0.3;
    if (hole) { const pop = mk('span', 'whPop bad', '-3'); hole.appendChild(pop); setTimeout(function () { pop.remove(); }, 620);
      if (RR.FX) { const r = hole.getBoundingClientRect(); RR.FX.burst(r.left + r.width / 2, r.top + r.height / 2, { n: 26, size: 4, speed: 320, life: 0.6, color: ['#ff4b3a', '#ffb43a', '#333'] }); } }
    const gr = $('whackGrid'); if (gr) { gr.classList.remove('boom'); void gr.offsetWidth; gr.classList.add('boom'); }
    try { Sfx.noise(0.25, 0.3); } catch (e) {}
    whackDraw(); return;
  }
  if (whS.on === i) {
    whS.combo += 1; whS.best = Math.max(whS.best, whS.combo);
    const gold = whS.kind === 1, pts = 1 + Math.min(4, Math.floor(whS.combo / 3)) + (gold ? 3 : 0);
    whS.score += pts;
    whS.on = -1; whS.next = 0.15 + Math.random() * 0.2;
    if (hole) {
      hole.classList.add('hit'); setTimeout(function () { hole.classList.remove('hit'); }, 220);
      const pop = mk('span', 'whPop' + (gold ? ' gold' : ''), '+' + pts);   // 打中時在洞口冒出分數
      if (gold && RR.FX) { const r = hole.getBoundingClientRect(); RR.FX.burst(r.left + r.width / 2, r.top + r.height / 2, { n: 22, size: 4, speed: 280, life: 0.7, color: ['#ffd24a', '#fff3b0', '#fff'] }); }
      hole.appendChild(pop); setTimeout(function () { pop.remove(); }, 620);
      const star = mk('i', 'whStar', ''); hole.appendChild(star); setTimeout(function () { star.remove(); }, 360);   // 打中的星形衝擊
      const gr = $('whackGrid'); if (gr) { gr.classList.remove('thump'); void gr.offsetWidth; gr.classList.add('thump'); }   // 整個盤面輕震
    }
    const st = $('whackStatus'); if (st) { st.classList.remove('pulse'); void st.offsetWidth; if (whS.combo >= 3) st.classList.add('pulse'); }   // 連擊 3 次以上讓狀態列跳一下
  } else {
    whS.combo = 0;
    if (hole) { hole.classList.remove('miss'); void hole.offsetWidth; hole.classList.add('miss'); if (RR.FX) { const r = hole.getBoundingClientRect(); RR.FX.burst(r.left + r.width / 2, r.top + r.height * 0.6, { n: 8, size: 3, speed: 150, life: 0.4, g: 380, glow: false, color: ['#7a5230', '#9a6d42', '#5a3b1f'] }); } }   // 沒打中：揚起一點土
  }
  whackDraw();
}
// ===== 廢墟掃雷（單人）=====
let mnS = null, mnT = null, mnFlagMode = false;
const MN_FLAG = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 3v15" stroke="#2a1a0a" stroke-width="2" stroke-linecap="round"/><path d="M6.5 3.5 15 7l-8.5 3.5z" fill="#d6463a" stroke="#2a1a0a" stroke-width="1.2" stroke-linejoin="round"/></svg>';
const MN_BOMB = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="11" r="5.5" fill="#1d1d1d"/><path d="M10 3v3M3 11h2M15 11h2M5 6l1.5 1.5M15 6l-1.5 1.5" stroke="#1d1d1d" stroke-width="1.8" stroke-linecap="round"/><circle cx="8" cy="9" r="1.4" fill="#fff" opacity=".7"/></svg>';
function mnLvl() { const n = parseInt(ls('rr_mine_lvl') || '0', 10); return n >= 0 && n < RR.Mines.LEVELS.length ? n : 0; }
function mnBest(l) { return +(ls('rr_mine_best_' + l) || 0); }
function mnSecs() { return mnS && mnS.t0 ? Math.max(mnS.over ? 1 : 0, Math.floor(((mnS.t1 || mnS.paused || Date.now()) - mnS.t0) / 1000)) : 0; }   // 結束時至少算 1 秒，最快紀錄才不會是 0（0 會被當成沒紀錄）
function mineBuild() {
  const bd = $('mineBoard'); if (!bd || !mnS) return;
  const N = mnS.w * mnS.h;
  if (bd.childElementCount !== N || +bd.dataset.w !== mnS.w) {
    bd.innerHTML = ''; bd.dataset.w = mnS.w; bd.style.setProperty('--mw', mnS.w); bd.style.setProperty('--mh', mnS.h);   // 列高也要固定平分，不然橫向時上面幾列會被壓扁
    for (let i = 0; i < N; i++) { const b = mk('button', 'mnC', ''); b.type = 'button'; b.dataset.i = i; bd.appendChild(b); }
  }
}
function mineDraw() {
  const bd = $('mineBoard'); if (!bd || !mnS) return; mineBuild();
  const s = mnS, cs = bd.children;
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i], o = !!s.open[i], f = !!s.flag[i], m = s.mine && s.mine[i];
    const showMine = s.over && !s.win && m && !f, wrong = s.over && !s.win && f && !m;
    let cls = 'mnC' + (o ? ' o' : '') + (f ? ' f' : '') + (showMine ? ' m' : '') + (s.boom === i ? ' boom' : '') + (wrong ? ' x' : '') + (o && !m && s.count[i] ? ' n' + s.count[i] : '');
    if (c.className !== cls) c.className = cls;
    const html = f ? MN_FLAG : (showMine || (o && m)) ? MN_BOMB : (o && s.count[i] ? String(s.count[i]) : '');
    if (c._h !== html) { c._h = html; c.innerHTML = html; }
    c.setAttribute('aria-label', (Math.floor(i / s.w) + 1) + '列' + (i % s.w + 1) + '行：' + (f ? '插旗' : !o ? '未翻開' : m ? '雷' : s.count[i] ? s.count[i] : '空'));
    c.disabled = s.over && !showMine && !f;
  }
  const L = RR.Mines.LEVELS[s.lvl], best = mnBest(s.lvl);
  $('mineStatus').textContent = (s.over ? (s.win ? '全部找出來了！' : '踩到未爆彈了') + '　' : '') + '剩餘 ' + Math.max(0, s.n - s.flags) + ' 顆　時間 ' + mnSecs() + ' 秒' + (best ? '　' + L.name + '最快 ' + best + ' 秒' : '');
  document.querySelectorAll('#mineLvl button').forEach(function (b) { b.classList.toggle('on', +b.dataset.l === s.lvl); });
  const fb = $('mineFlag'); if (fb) { fb.textContent = '插旗：' + (mnFlagMode ? '開' : '關'); fb.setAttribute('aria-pressed', mnFlagMode ? 'true' : 'false'); fb.classList.toggle('on', mnFlagMode); }
}
// 離開掃雷畫面時暫停計時（回來再接著算），不然離開期間的時間也算進成績，畫面上的秒數也會停住不動
function minePause() { if (mnT) { clearInterval(mnT); mnT = null; } if (mnS && mnS.t0 && !mnS.over && !mnS.paused) mnS.paused = Date.now(); }
function mineResume() { if (!mnS || mnS.over || !mnS.t0) return; if (mnS.paused) { mnS.t0 += Date.now() - mnS.paused; mnS.paused = 0; } if (!mnT) mnT = setInterval(mineTick, 1000); }
function mineTick() { if (!mnS || mnS.over || !mnS.t0) { clearInterval(mnT); mnT = null; return; } if ($('scrMine').classList.contains('hide')) { minePause(); return; } mineDraw(); }
function mineOpen() { show('scrMine'); if (!mnS || mnS.lvl !== mnLvl()) mnS = RR.Mines.start(mnLvl()); mineResume(); mineDraw(); }
function mineNew() { matchReset('mine'); if (mnT) { clearInterval(mnT); mnT = null; } mnS = RR.Mines.start(mnLvl()); mineDraw(); }
function mineAct(i, wantFlag) {
  const s = mnS; if (!s || s.over || i < 0) return;
  const M = RR.Mines;
  if (wantFlag && !s.open[i]) { if (M.flag(s, i)) { try { Sfx.tone(s.flag[i] ? 740 : 440, 0.05, 'square', 0.05); } catch (e) {} } mineDraw(); return; }
  const n = s.open[i] ? M.chord(s, i) : M.reveal(s, i);
  if (!n) return;
  if (!s.t0) { s.t0 = Date.now(); if (!mnT) mnT = setInterval(mineTick, 1000); }
  matchTrack('mine', s.over, '廢墟掃雷');
  if (s.over) {
    s.t1 = Date.now(); if (mnT) { clearInterval(mnT); mnT = null; }
    const secs = mnSecs(), L = M.LEVELS[s.lvl];
    if (s.win) {
      const best = mnBest(s.lvl), rec = !best || secs < best; if (rec) lsSet('rr_mine_best_' + s.lvl, String(secs));
      mineDraw(); matchEnd('mine', 'win', L.name + '　' + secs + ' 秒' + (rec ? '　新紀錄！' : '　最快 ' + best + ' 秒'), '全部找出來了！');
    } else {
      const bd = $('mineBoard'), c = bd && bd.children[s.boom];
      if (c && RR.FX) { const r = c.getBoundingClientRect(); RR.FX.burst(r.left + r.width / 2, r.top + r.height / 2, { n: 26, size: 4, speed: 320, life: 0.6, color: ['#ff4b3a', '#ffb43a', '#333'] }); }
      if (bd) { bd.classList.remove('boom'); void bd.offsetWidth; bd.classList.add('boom'); }
      try { Sfx.noise(0.3, 0.3); } catch (e) {}
      mineDraw(); matchEnd('mine', 'lose', L.name + '　翻開 ' + s.opened + ' / ' + (s.w * s.h - s.n) + ' 格', '踩到未爆彈了');
    }
    return;
  }
  try { Sfx.tone(560 + Math.min(n, 20) * 12, 0.04, 'triangle', 0.04); } catch (e) {}
  mineDraw();
}
function mineBind() {
  $('mineBtn').addEventListener('click', mineOpen);
  $('mineNew').addEventListener('click', mineNew);
  $('mineBack').addEventListener('click', function () { minePause(); showMenu(); });
  $('mineFlag').addEventListener('click', function () { mnFlagMode = !mnFlagMode; mineDraw(); });
  document.querySelectorAll('#mineLvl button').forEach(function (b) { b.addEventListener('click', function () { if (+b.dataset.l === (mnS && mnS.lvl)) return; lsSet('rr_mine_lvl', b.dataset.l); mineNew(); }); });
  const bd = $('mineBoard'); let lp = null, lpDone = false;
  const cellOf = function (e) { const c = e.target.closest && e.target.closest('.mnC'); return c && bd.contains(c) ? +c.dataset.i : -1; };
  // 長按插旗（手機）：按住 0.4 秒；之後的 click 就不再翻開
  bd.addEventListener('pointerdown', function (e) { if (e.button > 0) return; const i = cellOf(e); lpDone = false; clearTimeout(lp); if (i < 0) return; lp = setTimeout(function () { lpDone = true; mineAct(i, true); if (navigator.vibrate) { try { navigator.vibrate(18); } catch (er) {} } }, 400); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { bd.addEventListener(t, function () { clearTimeout(lp); }); });
  bd.addEventListener('click', function (e) { const i = cellOf(e); if (lpDone) { lpDone = false; return; } mineAct(i, mnFlagMode); });
  bd.addEventListener('contextmenu', function (e) { e.preventDefault(); clearTimeout(lp); if (lpDone) return; mineAct(cellOf(e), true); });
}
function c4Open() { show('scrC4'); if (!c4S) c4S = RR.Connect4.start(); c4Draw(); }
function c4New() { matchReset('c4'); if (duo.on && duo.g === 'c4') return duoNew(); c4S = RR.Connect4.start(); c4Draw(); }
function c4Tap(col) {
  if (oppGate('c4')) return;
  if (botMine('c4')) return;
  if (duo.on && duo.g === 'c4') { duoTap(col); return; }
  const r = RR.Connect4.move(c4S, col);
  if (r.ok) { c4S = r.state; botKick('c4'); }
  c4Draw();
}
let c4ShownRef = null, gmShownRef = null;
function c4Draw() {
  undoTrack('c4', c4S);
  const G = RR.Connect4, bd = $('c4Board');
  bd.textContent = '';
  const c4Fresh = c4ShownRef !== c4S; c4ShownRef = c4S;   // 新的一步才播放落子動畫
  const winSet = {};
  if (c4S.win) c4S.win.line.forEach(function (i) { winSet[i] = 1; });
  const full = c4S.win || c4S.draw;
  for (let col = 0; col < G.COLS; col++) {
    const colBtn = mk('button', 'c4Col', '');
    colBtn.type = 'button';
    colBtn.disabled = !!full || G.dropCell(c4S.b, col) < 0;
    colBtn.setAttribute('aria-label', (col + 1) + '號欄');
    for (let r = 0; r < G.ROWS; r++) {
      const i = r * G.COLS + col, p = c4S.b[i];
      const cls = 'c4Slot' + (p === 'r' ? ' R' : p === 'y' ? ' Y' : '') + (winSet[i] ? ' win' : '') + (c4S.last === i ? ' last' : '') + (c4Fresh && c4S.last === i ? ' drop' : '');
      colBtn.appendChild(mk('span', cls, ''));
    }
    colBtn.addEventListener('click', (function (k) { return function () { c4Tap(k); }; })(col));
    bd.appendChild(colBtn);
  }
  const st = G.status(c4S);
  let msg;
  matchTrack('c4', st.k === 'win' || st.k === 'draw', '四子連珠');
  if (st.k === 'win') { msg = (st.winner === 'r' ? '紅方' : '黃方') + '連成四子，獲勝！'; matchWin('c4', st.winner, st.winner === 'r' ? '紅方' : '黃方', '連成四子'); }
  else if (st.k === 'draw') { msg = '棋盤下滿了，和局。'; matchEnd('c4', 'draw', '棋盤下滿了'); }
  else msg = (c4S.turn === 'r' ? '紅方' : '黃方') + '落子';
  $('c4Status').textContent = msg;
}
/* 飛行棋（同機 2～4 人） */
let flS = null, flShownRef = null, flPrevPl = null;
const FL_COLS = ['紅', '藍', '綠', '黃'];
const FL_CLS = ['c0', 'c1', 'c2', 'c3'];
const FL_PL = '<svg class="flSv" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.500c1.3 0 2 1.6 2 3.500v4l8.5 5v2.500L14 14v4.500l2.5 2v2L12 21.200l-4.5 1.300v-2l2.5-2V14l-8.5 2.500V14L10 9V5c0-1.9.7-3.5 2-3.500z"/></svg>';
function flSvg(e) { e.innerHTML = FL_PL; return e; }
function flOpen() { show('scrFlight'); flDraw(); }
function flSetup() { if (flOnline()) return; flS = null; flDraw(); paintPeople(); }
function flOnline() { return duo.on && duo.g === 'fl'; }
function flNew(n) { matchReset('fl'); if (flOnline()) return; flS = RR.Flight.start(n); flDraw(); }
function flRoll() { if (!flS) return; if (flOnline()) { duoTap({ a: 'roll' }); return; } flS = RR.Flight.roll(flS, function () { return 1 + Math.floor(Math.random() * 6); }); flDraw(); }
function flPick(j) { if (flOnline()) { duoTap({ a: 'pick', j: j }); return; } flS = RR.Flight.pick(flS, j); flDraw(); }
function flPos(ring) {
  const a = -Math.PI / 2 + ring * 2 * Math.PI / RR.Flight.RING;
  return { x: 50 + 42 * Math.cos(a), y: 50 + 42 * Math.sin(a) };
}
function flDraw() {
  const setup = $('flSetup'), board = $('flBoard');
  if (!flS) { setup.classList.remove('hide'); board.classList.add('hide'); $('flightStatus').textContent = '選擇人數開始'; $('flightRoll').disabled = true; return; }
  setup.classList.add('hide'); board.classList.remove('hide');
  const F = RR.Flight, ring = $('flRing');
  ring.textContent = '';
  // 中央終點：四色圓盤
  { const c = mk('span', 'flCenter', ''); c.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.500l2.9 6.1 6.6.8-4.9 4.6 1.3 6.600L12 17.300l-5.9 3.3 1.3-6.600L2.5 9.400l6.6-.8z"/></svg>'; ring.appendChild(c); }
  // 跑道格：四色輪替（每色的起飛格剛好是自己的顏色），起飛格較大並畫飛機
  for (let i = 0; i < F.RING; i++) {
    const pt = flPos(i), safe = F.SAFE.indexOf(i) >= 0, dot = mk('span', 'flCell c' + (i % 4) + (safe ? ' safe' : ''), ''); if (safe) { flSvg(dot); dot.style.setProperty('--rot', (i * 360 / F.RING + 90) + 'deg'); }
    dot.style.left = pt.x + '%'; dot.style.top = pt.y + '%';
    ring.appendChild(dot);
  }
  // 各色的回家跑道（往中心的 5 格）與停機坪（基地裡的飛機）
  for (let q = 0; q < flS.n; q++) {
    const c = flS.col[q], a = -Math.PI / 2 + F.ringOf(c, 51) * 2 * Math.PI / F.RING;
    for (let t = 1; t <= 4; t++) { const r = 42 - t * 6.6, e = mk('span', 'flCell lane c' + c, ''); e.style.left = (50 + r * Math.cos(a)) + '%'; e.style.top = (50 + r * Math.sin(a)) + '%'; ring.appendChild(e); }
    const ab = -Math.PI / 2 + (F.ringOf(c, 0) + 4) * 2 * Math.PI / F.RING, pad = mk('span', 'flBase c' + c, '');
    pad.style.left = (50 + 25 * Math.cos(ab)) + '%'; pad.style.top = (50 + 25 * Math.sin(ab)) + '%';
    const inBase = flS.pl[q].filter(function (x) { return x === -1; }).length, done = flS.pl[q].filter(function (x) { return x === F.HOME; }).length;
    for (let k = 0; k < 4; k++) { const sp = mk('i', k < inBase ? 'in' : k >= 4 - done ? 'done' : '', ''); if (k < inBase) flSvg(sp); else if (k >= 4 - done) sp.textContent = '★'; pad.appendChild(sp); }
    /* 直接點基地起飛：輪到這方挑飛機、且基地裡有可走的飛機時 */
    if (flS.phase === 'pick' && q === flS.cur && flS.win === null) {
      const jb = flS.legal.find(function (j) { return flS.pl[q][j] === -1; });
      if (jb != null) { pad.classList.add('pick'); pad.setAttribute('role', 'button'); pad.setAttribute('aria-label', '從基地起飛'); pad.addEventListener('click', function () { flPick(jb); }); }
    }
    ring.appendChild(pad);
  }
  // 比對上一次的棋子位置：只有一兩步的變化才播放移動與被吃的效果
  const fresh = flShownRef !== flS, prev = fresh ? flPrevPl : null;
  let moves = [], boom = [];
  if (prev && prev.length === flS.n) {
    for (let q = 0; q < flS.n; q++) for (let j = 0; j < 4; j++) {
      const a = prev[q][j], b = flS.pl[q][j];
      if (a !== b) { if (b >= 0 && b <= 50) moves.push(q + ':' + j); if (a >= 0 && a <= 50 && b === -1) boom.push({ col: flS.col[q], p: a, q: q }); }
    }
  }
  if (moves.length + boom.length > 3) moves = [], boom = [];
  flShownRef = flS; flPrevPl = flS.pl.map(function (r) { return r.slice(); });
  // 飛機：依位置放在環上（跑道上的才放）
  for (let q = 0; q < flS.n; q++) {
    for (let j = 0; j < 4; j++) {
      const p = flS.pl[q][j];
      if (p < 0 || p >= F.HOME) continue;
      // 跑道上：放在環上、機頭朝前進方向；回家跑道（51 步以後）：放在往中心的那一排
      let pt, rot;
      if (p <= 50) { const ri = F.ringOf(flS.col[q], p), a = -Math.PI / 2 + ri * 2 * Math.PI / F.RING; pt = flPos(ri); rot = a + Math.PI / 2; }
      else { const a = -Math.PI / 2 + F.ringOf(flS.col[q], 51) * 2 * Math.PI / F.RING, r = 42 - (p - 51) * 6.6; pt = { x: 50 + r * Math.cos(a), y: 50 + r * Math.sin(a) }; rot = a + Math.PI; }
      const tokPick = flS.phase === 'pick' && q === flS.cur && flS.win === null && flS.legal.indexOf(j) >= 0;
      const tok = mk('span', 'flTok ' + FL_CLS[flS.col[q]] + (moves.indexOf(q + ':' + j) >= 0 ? ' mv' : '') + (tokPick ? ' pick' : ''), ''); flSvg(tok);
      if (tokPick) { tok.setAttribute('role', 'button'); tok.setAttribute('aria-label', '移動 ' + (j + 1) + ' 號飛機'); tok.addEventListener('click', (function (k) { return function () { flPick(k); }; })(j)); }
      tok.style.left = (pt.x + (j % 2 ? 1.6 : -1.6) * (j > 1 ? 1 : 0.4)) + '%'; tok.style.top = (pt.y + (j > 1 ? 1.6 : -0.6)) + '%';
      tok.style.setProperty('--rot', (rot * 180 / Math.PI).toFixed(0) + 'deg');
      ring.appendChild(tok);
    }
  }
  // 被吃掉的棋子：在原位置閃一圈
  boom.forEach(function (d) {
    const pt = flPos(F.ringOf(d.col, d.p)), e = mk('span', 'flBoom', '');
    e.style.left = pt.x + '%'; e.style.top = pt.y + '%';
    ring.appendChild(e);
  });
  // 玩家面板
  const list = $('flPlayers');
  list.textContent = '';
  for (let q = 0; q < flS.n; q++) {
    const row = mk('div', 'flRow' + (flS.cur === q && flS.win === null ? ' now' : ''), '');
    row.appendChild(mk('b', FL_CLS[flS.col[q]], FL_COLS[flS.col[q]] + '方'));
    for (let j = 0; j < 4; j++) {
      const p = flS.pl[q][j];
      const label = p === -1 ? '基地' : p === F.HOME ? '終點' : '第 ' + (p + 1) + ' 步';
      const canPick = flS.phase === 'pick' && q === flS.cur && flS.legal.indexOf(j) >= 0;
      const btn = mk('button', 'flPlane ' + FL_CLS[flS.col[q]] + (canPick ? ' pick' : '') + (p === F.HOME ? ' home' : p === -1 ? ' base' : ''), ''); btn.innerHTML = FL_PL + '<u></u>'; btn.lastChild.style.setProperty('--p', Math.max(0, p) / F.HOME * 100 + '%'); btn.setAttribute('aria-label', (j + 1) + ' 號飛機：' + label);
      btn.type = 'button';
      btn.disabled = !canPick;
      if (canPick) btn.addEventListener('click', (function (k) { return function () { flPick(k); }; })(j));
      row.appendChild(btn);
    }
    list.appendChild(row);
  }
  // 骰子：顯示這次擲出的點數
  { let dz = $('flDice'); if (!dz) { dz = mk('span', 'flDice', ''); dz.id = 'flDice'; $('flightRoll').insertAdjacentElement('afterend', dz); }
    // 立體骰子：3×3 格放點，數字一變就翻滾一下
    const PIPS = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]], dv = flS.dice || flS.ld || 0, key = dv ? dv + ':' + (flS.rn | 0) : '';
    if (dz.dataset.k !== key) {
      dz.dataset.k = key; dz.textContent = '';
      if (dv) { for (let i = 0; i < 9; i++) dz.appendChild(mk('i', PIPS[dv - 1].indexOf(i) >= 0 ? 'on' : '', '')); dz.classList.toggle('one', dv === 1); dz.classList.remove('roll'); void dz.offsetWidth; dz.classList.add('roll'); }
    }
    dz.classList.toggle('hide', !dv); dz.classList.toggle('old', !flS.dice); }
  const st = F.status(flS);
  $('flightRoll').disabled = !(flS.phase === 'roll' && st.k === 'play');
  matchTrack('fl', st.k === 'win', '飛行棋');
  if (st.k === 'win') matchWin('fl', st.winner, FL_COLS[flS.col[st.winner]] + '方', '先到終點');
  $('flightStatus').textContent = st.k === 'win' ? FL_COLS[flS.col[st.winner]] + '方獲勝！' : (FL_COLS[flS.col[flS.cur]] + '方' + (flS.phase === 'pick' ? '點一架發光的飛機移動' : '擲骰子')) + (flS.dice ? '（點數 ' + flS.dice + '）' : '') + (flS.msg && flS.msg !== '請選一架飛機移動' ? '　' + flS.msg : '');
}
/* 彈珠台 */
let pcS = null, pcRaf = 0;
// 彈珠台線上（2 人輪流，各 15 顆）：房主依 seed 算出彈道，兩邊用同一個 seed 重播，狀態以房主為準
const PC_LIB = {
  start: function () { return { turn: 0, balls: [15, 15], won: [0, 0], seq: 0, last: null, over: false, msg: '' }; },
  move: function (s, mv) {
    if (!mv || s.over || s.balls[s.turn] <= 0) return { ok: false };
    const angle = Math.max(-0.45, Math.min(0.45, +mv.angle || 0)), power = Math.max(0, Math.min(1, +mv.power || 0));
    const seed = (Math.random() * 0x7fffffff) | 0;
    const r = RR.Pachinko.sim(angle, power, pcRng(seed));
    const me = s.turn, balls = s.balls.slice(), won = s.won.slice();
    balls[me] += r.payout - 1; won[me] += r.payout;
    const over = balls[0] <= 0 && balls[1] <= 0;
    const next = balls[1 - me] > 0 ? 1 - me : me;
    let msg = (me === 0 ? '紅方' : '黑方') + (r.payout ? '回收 ' + r.payout + ' 顆' : '沒有進袋');
    if (over) msg = '彈珠用完了，' + (won[0] === won[1] ? '平手。' : (won[0] > won[1] ? '紅方' : '黑方') + '回收較多，獲勝！');
    return { ok: true, state: { turn: next, balls: balls, won: won, seq: s.seq + 1, last: { seed: seed, angle: angle, power: power }, over: over, msg: msg } };
  }
};
function pcRng(seed) {
  let a = seed >>> 0;
  return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
let pcOn = null, pcA = { path: null, idx: 0, fx: null }, pcSeenSeq = -1;
function pcOnline() { return duo.on && duo.g === 'pc'; }
function pcSyncOnline() {
  if (pcOn.seq === pcSeenSeq) return;
  const first = pcSeenSeq === -1;
  pcSeenSeq = pcOn.seq;
  if (!first && pcOn.last) pcStartAnim(pcOn.last);
}
function pcStartAnim(last) {
  if (pcRaf) cancelAnimationFrame(pcRaf);
  const r = RR.Pachinko.sim(last.angle, last.power, pcRng(last.seed));
  pcA = { path: r.path, idx: 0, fx: null, payout: r.payout, pocket: r.pocket, ts: null, acc: 0 };
  pcRaf = requestAnimationFrame(pcAStep);
}
// 物理每秒 120 步，播放用 0.6 倍速（原本每個畫格跳 3 步，高刷新螢幕會快到看不清）
const PC_PLAY_STEPS_PER_SEC = 120 * 0.6;
function pcAStep(ts) {
  if (!pcA.path) { pcRaf = 0; return; }
  if (pcA.ts == null) pcA.ts = ts;
  const dt = Math.min(0.1, (ts - pcA.ts) / 1000); pcA.ts = ts;
  pcA.acc += dt * PC_PLAY_STEPS_PER_SEC;
  const adv = Math.floor(pcA.acc); pcA.acc -= adv;
  pcA.idx = Math.min(pcA.path.length - 1, pcA.idx + adv);
  pcDraw();
  if (pcA.idx < pcA.path.length - 1) { pcRaf = requestAnimationFrame(pcAStep); return; }
  pcRaf = 0; pcA.path = null;
  const P = RR.Pachinko, pw = P.W / P.PAYOUT.length, cx = pcA.pocket * pw + pw / 2, parts = [];
  for (let i = 0; i < (pcA.pocket === 2 ? 26 : 12); i++) parts.push({ x: cx, y: P.H - 36, vx: (Math.random() - 0.5) * 3.2, vy: -Math.random() * 3.6 - 1, life: 30 + Math.random() * 14 });
  pcA.fx = { pocket: pcA.pocket, payout: pcA.payout, t: 44, parts: parts, jackpot: pcA.pocket === 2 };
  if (pcA.fx.jackpot && pcA.payout && RR.FX) RR.FX.confetti();   // 中大獎撒彩帶
  pcDraw(); pcAFxRun();
}
function pcAFxRun() { pcDraw(); if (pcA.fx && pcA.fx.t > 0) requestAnimationFrame(pcAFxRun); }
function pcOpen() { show('scrPachi'); if (!pcS) pcNew(); else pcDraw(); }
// 彈珠台閒置時也讓跑馬燈慢慢跑（約每秒 8 次重畫，只在彈珠台畫面開著、沒有球在跑時）
setInterval(function () { const s = $('scrPachi'); if (s && !s.classList.contains('hide') && pcS && !pcRaf && !document.hidden) pcDraw(); }, 125);
function pcNew() {
  matchReset('pc');
  if (pcOnline()) { if (duo.host) duoNew(); else duoNote('請房主按「重新開始」。'); return; }
  if (pcRaf) cancelAnimationFrame(pcRaf); pcRaf = 0; pcS = { balls: 30, won: 0, path: null, idx: 0, payout: 0, pocket: -1 }; pcDraw();
}
// 拖曳瞄準：從發射點往想去的方向拉，距離就是力道，放開發射
let pcAim = null, pcDragging = false;
let pcPinFx = null;
function pcPointer(ev) { const P = RR.Pachinko, cv = $('pcCanvas'), r = cv.getBoundingClientRect(); return { x: (ev.clientX - r.left) * P.W / r.width, y: (ev.clientY - r.top) * P.H / r.height }; }
function pcAimAt(p) {
  const P = RR.Pachinko, dx = p.x - P.W / 2, dy = p.y - 14;
  if (dy < 8) return null;
  return { angle: Math.max(-0.45, Math.min(0.45, Math.atan2(dx, dy))), power: Math.max(0, Math.min(1, Math.hypot(dx, dy) / 180)) };
}
function pcCanShoot() {
  if (pcOnline()) return !!pcOn && !pcA.path && !pcOn.over && pcOn.turn === (duo.host ? DUO.pc.hostSide : DUO.pc.guestSide);
  return !!pcS && !pcS.path && pcS.balls > 0;
}
function pcPtrDown(ev) { if (!pcCanShoot()) return; pcDragging = true; ev.target.setPointerCapture(ev.pointerId); pcAim = pcAimAt(pcPointer(ev)); pcDraw(); }
function pcPtrMove(ev) { if (!pcDragging) return; pcAim = pcAimAt(pcPointer(ev)); pcDraw(); }
function pcPtrUp() {
  if (!pcDragging) return;
  pcDragging = false;
  const aim = pcAim; pcAim = null;
  if (aim && aim.power > 0.05) pcFire(aim.angle, aim.power); else pcDraw();
}
function pcFire(angle, power) {
  if (pcOnline()) {
    if (!pcOn || pcA.path || pcOn.over) return;
    duoTap({ angle: angle, power: power });
    return;
  }
  if (!pcS || pcS.path || pcS.balls <= 0) return;
  const r = RR.Pachinko.sim(angle, power, Math.random);
  pcS.balls--; pcS.path = r.path; pcS.idx = 0; pcS.payout = r.payout; pcS.pocket = r.pocket; pcS.ts = null; pcKick = 1; Sfx.tone(150, 0.12, 'square', 0.1, 70);
  pcStep();
}
function pcStep(ts) {
  // 依經過的時間前進，不依畫格數：高刷新率的手機球才不會跑得特別快
  const now = ts || performance.now(); if (pcS.ts == null) { pcS.ts = now; pcS.acc = 0; }
  pcS.acc += Math.min(0.1, Math.max(0, now - pcS.ts) / 1000) * PC_PLAY_STEPS_PER_SEC; pcS.ts = now;
  const adv = Math.floor(pcS.acc); pcS.acc -= adv; pcS.idx = Math.min(pcS.path.length - 1, pcS.idx + adv);
  pcDraw();
  if (pcS.idx < pcS.path.length - 1) { pcRaf = requestAnimationFrame(pcStep); return; }
  pcRaf = 0;
  pcS.balls += pcS.payout; pcS.won += pcS.payout;
  pcS.path = null;
  // 落袋特效：袋子閃光、飄出獲得的顆數，大獎多噴粒子
  const P = RR.Pachinko, pw = P.W / P.PAYOUT.length, cx = pcS.pocket * pw + pw / 2, parts = [];
  for (let i = 0; i < (pcS.pocket === 2 ? 26 : 12); i++) parts.push({ x: cx, y: P.H - 36, vx: (Math.random() - 0.5) * 3.2, vy: -Math.random() * 3.6 - 1, life: 30 + Math.random() * 14 });
  pcS.fx = { pocket: pcS.pocket, payout: pcS.payout, t: 44, parts: parts, jackpot: pcS.pocket === 2 };
  if (pcS.fx.jackpot && pcS.payout && RR.FX) RR.FX.confetti();   // 中大獎撒彩帶
  pcDraw(); pcFxRun();
}
function pcFxRun() {
  pcDraw();
  if (pcS && pcS.fx && pcS.fx.t > 0) requestAnimationFrame(pcFxRun);
}
let pcKick = 0, pcGun = 0, pcBk = null;
// 這一格畫面之間球有沒有經過這根釘子（播放一次跳好幾步，不能只看目前位置）
function pcNear(an, p, P) { for (let k = Math.max(0, an.idx - 3); k < an.idx; k++) if (Math.hypot(an.path[k].x - p.x, an.path[k].y - p.y) < P.PIN_R + P.BALL_R + 1.5) return true; return false; }
/** 機台底圖（畫一次存起來）：木框、放射條紋、齒輪裝飾、五個立體袋口 */
function pcBack(P, sc) {
  const key = Math.round(P.W * sc); if (pcBk && pcBk.width === key) return pcBk;
  const cv = document.createElement('canvas'); cv.width = key; cv.height = Math.round(P.H * sc); const g = cv.getContext('2d'); g.scale(sc, sc);
  const rnd = pcRng(77), W2 = P.W / 2, hall = function () { g.beginPath(); g.moveTo(14, P.H); g.lineTo(14, 66); g.quadraticCurveTo(14, 16, W2, 14); g.quadraticCurveTo(P.W - 14, 16, P.W - 14, 66); g.lineTo(P.W - 14, P.H); g.closePath(); };
  g.fillStyle = '#8a5a2e'; g.fillRect(0, 0, P.W, P.H); for (let k = 0; k < 90; k++) { g.fillStyle = 'rgba(' + (rnd() < 0.5 ? '50,26,8' : '220,160,96') + ',' + (0.05 + rnd() * 0.12).toFixed(2) + ')'; g.fillRect(rnd() * P.W, 0, 1 + rnd() * 2.5, P.H); }
  g.save(); hall(); g.fillStyle = '#17415a'; g.fill(); g.clip();
  for (let k = 0; k < 24; k++) if (k % 2) { g.fillStyle = 'rgba(255,255,255,.055)'; g.beginPath(); g.moveTo(W2, 200); g.arc(W2, 200, 420, k / 24 * 6.283, (k + 1) / 24 * 6.283); g.fill(); }
  const gear = function (x, y, R, n, c) { g.fillStyle = c; g.beginPath(); for (let k = 0; k < n * 4; k++) { const a = k / (n * 4) * 6.283, q = k % 4 < 2 ? R : R * 0.82; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.arc(x, y, R * 0.4, 0, 6.3, true); g.fill(); };
  gear(52, 150, 58, 12, 'rgba(255,190,70,.13)'); gear(252, 250, 66, 14, 'rgba(110,240,200,.1)'); gear(150, 330, 44, 10, 'rgba(255,120,90,.12)'); gear(232, 108, 34, 9, 'rgba(255,190,70,.1)');
  let v = g.createLinearGradient(0, 14, 0, 90); v.addColorStop(0, 'rgba(0,0,0,.45)'); v.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = v; g.fillRect(0, 0, P.W, 90);
  // 袋口
  const pw = P.W / P.PAYOUT.length, mx = Math.max.apply(null, P.PAYOUT);
  P.PAYOUT.forEach(function (n, i) {
    const x = i * pw, big = n === mx, y = P.H - 38; v = g.createLinearGradient(0, y, 0, P.H); v.addColorStop(0, big ? '#c98a10' : n ? '#1f6a56' : '#2a3038'); v.addColorStop(1, big ? '#ffd84a' : n ? '#3fae8a' : '#48515b');
    g.fillStyle = v; g.beginPath(); g.moveTo(x + 4, y); g.lineTo(x + pw - 4, y); g.lineTo(x + pw - 8, P.H); g.lineTo(x + 8, P.H); g.fill(); g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.ellipse(x + pw / 2, y + 1, pw / 2 - 4, 5, 0, 0, 6.3); g.fill();
    for (let k = 0; k < n; k++) { const bx = x + pw / 2 + (k - (n - 1) / 2) * 13; g.fillStyle = '#eef3f7'; g.strokeStyle = '#1b242c'; g.lineWidth = 1.2; g.beginPath(); g.arc(bx, y + 21, 5, 0, 6.3); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(bx - 1.5, y + 19.5, 1.4, 0, 6.3); g.fill(); }
    if (!n) { g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + pw / 2 - 5, y + 16); g.lineTo(x + pw / 2 + 5, y + 26); g.moveTo(x + pw / 2 + 5, y + 16); g.lineTo(x + pw / 2 - 5, y + 26); g.stroke(); g.lineCap = 'butt'; }
  });
  for (let i = 1; i < P.PAYOUT.length; i++) { const x = i * pw; g.fillStyle = '#d9a441'; g.strokeStyle = '#4a2c0c'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - 4, P.H); g.lineTo(x - 3, P.H - 44); g.arc(x, P.H - 44, 3, Math.PI, 0); g.lineTo(x + 4, P.H); g.closePath(); g.fill(); g.stroke(); }
  g.restore(); hall(); g.strokeStyle = '#3c220c'; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#e8b04a'; g.lineWidth = 2; g.stroke();
  pcBk = cv; return cv;
}
function pcDraw() {
  const P = RR.Pachinko, cv = $('pcCanvas'), ctx = cv.getContext('2d');
  // 依螢幕實際像素決定解析度，再用變換把遊戲座標放大，避免手機上糊掉
  const sc = Math.max(1, ((cv.clientWidth || P.W) * Math.min(3, window.devicePixelRatio || 1)) / P.W);
  const bw = Math.round(P.W * sc), bh = Math.round(P.H * sc);
  if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
  ctx.setTransform(bw / P.W, 0, 0, bh / P.H, 0, 0);
  const online = pcOnline() && !!pcOn;
  if (online) pcSyncOnline();
  const an = online ? pcA : pcS;
  ctx.clearRect(0, 0, P.W, P.H);
  ctx.drawImage(pcBack(P, sc), 0, 0, P.W, P.H);
  const tN = performance.now() / 1000, an0 = an.path ? an.path[an.idx] : null, pw = P.W / P.PAYOUT.length, pmax = Math.max.apply(null, P.PAYOUT);
  // 外框燈泡：平常跑馬燈，中獎時全部一起閃
  const win = an.fx && an.fx.t > 0 && an.fx.payout > 0;
  for (let k = 0; k < 30; k++) {
    const a = k / 30, x = a < 0.36 ? 7 : a < 0.64 ? 7 + (a - 0.36) / 0.28 * (P.W - 14) : P.W - 7, y = a < 0.36 ? P.H - 60 - a / 0.36 * (P.H - 120) : a < 0.64 ? 60 - Math.sin((a - 0.36) / 0.28 * Math.PI) * 52 : 60 + (a - 0.64) / 0.36 * (P.H - 120);
    const on = win ? Math.floor(tN * 10) % 2 === 0 : (k + Math.floor(tN * 5)) % 3 === 0, c = ['#ffe066', '#ff7a5c', '#6bf0c8'][k % 3];
    if (on) { ctx.fillStyle = c + '55'; ctx.beginPath(); ctx.arc(x, y, 6.5, 0, 6.3); ctx.fill(); }
    ctx.fillStyle = on ? c : '#5b4a3a'; ctx.beginPath(); ctx.arc(x, y, 3, 0, 6.3); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(x - 0.9, y - 0.9, 0.9, 0, 6.3); ctx.fill();
  }
  // 大獎袋：呼吸光
  { const x = 2 * pw, g = ctx.createLinearGradient(0, P.H - 78, 0, P.H - 30); g.addColorStop(0, 'rgba(255,216,74,0)'); g.addColorStop(1, 'rgba(255,216,74,' + (0.3 + 0.2 * Math.sin(tN * 4)).toFixed(2) + ')'); ctx.fillStyle = g; ctx.fillRect(x + 4, P.H - 78, pw - 8, 48); }
  // 釘子：彩色圓帽的銅釘，碰到會亮、冒光圈並發出越來越高的叮聲
  if (!pcPinFx) pcPinFx = {};
  P.pins().forEach(function (p, k) {
    if (an0 && Math.hypot(an0.x - p.x, an0.y - p.y) < P.PIN_R + P.BALL_R + 1.5 || (an0 && pcNear(an, p, P))) { if (!(pcPinFx[k] > 0.7)) Sfx.tone(620 + p.y * 2.2, 0.06, 'triangle', 0.05, 760 + p.y * 2.2); pcPinFx[k] = 1; }
    const f = pcPinFx[k] || 0, c = ['#ff7a5c', '#ffc53d', '#5fd8a8', '#6bb8ff'][Math.round((p.y - 90) / 36) % 4];
    if (f > 0) { ctx.strokeStyle = 'rgba(255,240,190,' + f.toFixed(2) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, P.PIN_R + 3 + (1 - f) * 13, 0, 6.3); ctx.stroke(); ctx.fillStyle = 'rgba(255,236,160,' + (f * 0.55).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, P.PIN_R + 6 * f, 0, 6.3); ctx.fill(); pcPinFx[k] = Math.max(0, f - 0.05); }
    ctx.fillStyle = '#7a4d20'; ctx.beginPath(); ctx.arc(p.x, p.y, P.PIN_R + 1.4, 0, 6.3); ctx.fill(); ctx.fillStyle = f > 0.3 ? '#fff6cf' : c; ctx.beginPath(); ctx.arc(p.x, p.y, P.PIN_R, 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(p.x - 1.2, p.y - 1.4, 1.2, 0, 6.3); ctx.fill();
  });
  // 發射砲：跟著瞄準方向轉，發射時後座
  pcKick = Math.max(0, pcKick - 0.09);
  if (pcAim) {   // 預測軌跡：照真正的重力算到第一排釘子
    const sp = 260 + pcAim.power * 320, vx = Math.sin(pcAim.angle) * sp, vy = Math.cos(pcAim.angle) * sp;
    for (let k = 1; k < 12; k++) { const t = k * 0.026, x = P.W / 2 + vx * t, y = 14 + vy * t + 450 * t * t; if (y > 210 || x < 8 || x > P.W - 8) break; ctx.fillStyle = 'rgba(255,255,255,' + (0.95 - k * 0.07).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(x, y, 3.2 - k * 0.14, 0, 6.3); ctx.fill(); }
  }
  ctx.save(); ctx.translate(P.W / 2, 14); ctx.rotate(-(pcAim ? pcAim.angle : pcGun)); if (pcAim) pcGun = pcAim.angle; ctx.translate(0, -pcKick * 7);
  ctx.fillStyle = '#23303a'; ctx.strokeStyle = '#12181d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-10, -4, 20, 34, 4) : ctx.rect(-10, -4, 20, 34); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#e8a11c'; ctx.fillRect(-12, 22, 24, 7); ctx.strokeRect(-12, 22, 24, 7);
  if (pcAim) { ctx.fillStyle = pcAim.power > 0.75 ? '#ff5a3f' : '#7be06a'; ctx.fillRect(-4, 18 - 18 * pcAim.power, 8, 18 * pcAim.power); }
  ctx.restore(); ctx.fillStyle = '#c23a2a'; ctx.strokeStyle = '#12181d'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(P.W / 2, 12, 15, 0, 6.3); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(P.W / 2, 12, 5, 0, 6.3); ctx.fill();
  // 球：亮面鋼珠與光尾
  if (an.path) {
    const q = an.path[an.idx];
    for (let t = 8; t >= 1; t--) { const o = an.path[Math.max(0, an.idx - t * 2)]; ctx.fillStyle = 'rgba(255,240,190,' + (0.045 * (9 - t)).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(o.x, o.y, (P.BALL_R + 1.5) * (1 - t * 0.07), 0, 6.3); ctx.fill(); }
    const R = P.BALL_R + 1.5, bg = ctx.createRadialGradient(q.x - R * 0.4, q.y - R * 0.45, 0.4, q.x, q.y, R); bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.45, '#dfe7ee'); bg.addColorStop(1, '#6d7b88');
    ctx.fillStyle = bg; ctx.strokeStyle = '#1b242c'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(q.x, q.y, R, 0, 6.3); ctx.fill(); ctx.stroke();
  }
  // 落袋特效
  const fx = an.fx;
  if (fx && fx.t > 0) {
    const a = fx.t / 44;
    ctx.fillStyle = 'rgba(255,240,150,' + (a * 0.6).toFixed(2) + ')';
    ctx.fillRect(fx.pocket * pw + 2, P.H - 36, pw - 4, 34);
    ctx.fillStyle = 'rgba(255,210,58,' + a.toFixed(2) + ')'; ctx.font = 'bold ' + (fx.jackpot ? 18 : 14) + 'px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('+' + fx.payout, fx.pocket * pw + pw / 2, P.H - 52 - (44 - fx.t) * 0.6);
    ctx.textAlign = 'left';
    fx.parts.forEach(function (q) { q.x += q.vx; q.y += q.vy; q.vy += 0.15; q.life--; if (q.life > 0) { ctx.fillStyle = 'rgba(255,226,122,' + Math.max(0, q.life / 40).toFixed(2) + ')'; ctx.fillRect(q.x, q.y, 3, 3); } });
    fx.t--;
  }
  if (online) {
    $('pcBalls').textContent = '紅 ' + pcOn.balls[0] + '　黑 ' + pcOn.balls[1];
    $('pcWon').textContent = '紅 ' + pcOn.won[0] + '　黑 ' + pcOn.won[1];
    $('pcAngleVal').textContent = $('pcAngle').value + '°';
    $('pcPowerVal').textContent = $('pcPower').value + '%';
    $('pcFire').disabled = !!an.path || pcOn.over || pcOn.turn !== (duo.host ? DUO.pc.hostSide : DUO.pc.guestSide);
    let msg;
    if (an.path) msg = '彈珠滾動中…';
    else if (pcOn.over) msg = pcOn.msg;
    matchTrack('pc', !!pcOn.over, '彈珠台');
    if (pcOn.over && !an.path) { if (pcOn.won[0] === pcOn.won[1]) matchEnd('pc', 'draw', '回收一樣多'); else matchWin('pc', pcOn.won[0] > pcOn.won[1] ? 0 : 1, pcOn.won[0] > pcOn.won[1] ? '紅方' : '黑方', '紅 ' + pcOn.won[0] + '　黑 ' + pcOn.won[1]); }
    else msg = (pcOn.turn === 0 ? '紅方' : '黑方') + '發射' + (pcOn.msg ? '　' + pcOn.msg : '');
    $('pcStatus').textContent = msg;
    return;
  }
  $('pcBalls').textContent = pcS.balls;
  $('pcWon').textContent = pcS.won;
  $('pcAngleVal').textContent = $('pcAngle').value + '°';
  $('pcPowerVal').textContent = $('pcPower').value + '%';
  $('pcFire').disabled = !!pcS.path || pcS.balls <= 0;
  let msg;
  if (pcS.path) msg = '彈珠滾動中…';
  else if (pcS.balls <= 0) msg = '彈珠用完了，按「重新開始」再玩一次。';
  matchTrack('pc', pcS.balls <= 0 && !pcS.path, '彈珠台');
  if (pcS.balls <= 0 && !pcS.path) matchEnd('pc', 'end', '共回收 ' + pcS.won + ' 顆', '彈珠用完');
  else if (pcS.pocket >= 0) msg = pcS.payout === 0 ? '沒有進袋，可惜。' : (pcS.pocket === 2 ? '大獎！' : '') + '回收 ' + pcS.payout + ' 顆';
  else msg = pcAim ? '力道 ' + Math.round(pcAim.power * 100) + '%，放開發射' : '在畫面上往想去的方向拉，放開發射。';
  $('pcStatus').textContent = msg;
}
/* 康樂球（桌上撞擊） */
let kgS = null, kgRaf = 0;
// 康樂球線上（2 人）：棋子物理是確定性的，兩邊各自重算同一桿的畫面，房主的結果為準
const KG_LIB = {
  start: function () { return RR.Carrom.newGame(); },
  move: function (s, mv) {
    if (!mv || s.winner !== null) return { ok: false };
    const r = RR.Carrom.shoot(s, +mv.x || 0, +mv.angle || 0, +mv.power || 0);
    if (!r.frames.length) return { ok: false };
    return { ok: true, state: r.state };
  }
};
function kgOnline() { return duo.on && duo.g === 'kg'; }
function kgOpen() { show('scrKangle'); if (!kgS) kgNew(); else kgDraw(); }
function kgNew() {
  matchReset('kg');
  if (kgOnline()) { if (duo.host) duoNew(); else duoNote('請房主按「重新開始」。'); return; }
  if (kgRaf) cancelAnimationFrame(kgRaf); kgRaf = 0; kgS = RR.Carrom.newGame(); kgDraw();
}
let kgFlash = [];
// 拖曳瞄準：在棋盤上往後（朝自己這邊）拉，射子從拉下的位置出發，往反方向射出，距離就是力道
let kgAim = null, kgDragging = false, kgSx = 200;
function kgShoot(mv) {
  if (oppGate('kg')) return;
  if (botMine('kg')) return;
  if (!kgS || kgRaf || kgS.winner !== null) return;
  if (kgOnline()) {
    const mySide = duo.host ? DUO.kg.hostSide : DUO.kg.guestSide;
    if (kgS.turn !== mySide) { duoNote('還沒輪到你。'); return; }
    if (!duo.host) Net.send({ t: 'duo_mv', g: 'kg', mv: mv });   // 房主收到後會重算並同步結果
  }
  kgPlay(mv);
}
/** 房主收到客人的桿：只接受輪到客人時的合法桿，否則把目前狀態重送一次對齊 */
function kgRemote(mv) {
  if (!duo.host || kgRaf || !kgS || kgS.turn !== DUO.kg.guestSide || kgS.winner !== null || !mv || typeof mv !== 'object') { duoSend(); return; }
  kgPlay({ x: +mv.x || 0, angle: +mv.angle || 0, power: +mv.power || 0 });
}
function kgPlay(mv) {
  const res = RR.Carrom.shoot(kgS, mv.x, mv.angle, mv.power);
  const frames = res.frames;
  let i = 0;
  const finish = function () { kgRaf = 0; kgFlash = []; kgS = res.state; if (duo.on && duo.host) duoSend(); kgDraw(); botKick('kg'); };
  if (!frames.length) { finish(); return; }
  kgRaf = 1; kgFlash = [];
  kgDraw();
  const C = RR.Carrom;
  (function tick() {
    if (i < frames.length) {
      // 比對前後兩格：上一格在洞口附近、這一格找不到的棋子，就是剛進洞，在洞口閃一圈
      if (i > 0) frames[i - 1].forEach(function (b) {
        C.POCKETS.forEach(function (p) {
          if (Math.hypot(b.x - p[0], b.y - p[1]) > C.POCKET_R * 1.8) return;
          const still = frames[i].some(function (q) { return Math.hypot(q.x - b.x, q.y - b.y) < 14; });
          if (!still) kgFlash.push({ x: p[0], y: p[1], t: 18 });
        });
      });
      kgDrawBoard(frames[i]); i++; kgRaf = requestAnimationFrame(tick); return;
    }
    finish();
  })();
}
function kgDrawBoard(list) {
  const C = RR.Carrom, cv = $('kgCanvas'), ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, C.W, C.H);
  if (!kgDrawBoard.bg) {   // 木紋底與中央花紋只畫一次，之後直接貼上
    const bg = document.createElement('canvas'); bg.width = C.W; bg.height = C.H; const g = bg.getContext('2d');
    const gr = g.createRadialGradient(C.W / 2, C.H / 2, 40, C.W / 2, C.H / 2, C.W * 0.75); gr.addColorStop(0, '#e2b06a'); gr.addColorStop(1, '#b47a3c');
    g.fillStyle = gr; g.fillRect(0, 0, C.W, C.H);
    for (let i = 0; i < 60; i++) { g.strokeStyle = 'rgba(110,62,20,' + (0.04 + Math.random() * 0.06).toFixed(3) + ')'; g.lineWidth = 1 + Math.random() * 2; const y = Math.random() * C.H; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(C.W * 0.3, y + (Math.random() - 0.5) * 20, C.W * 0.7, y + (Math.random() - 0.5) * 20, C.W, y + (Math.random() - 0.5) * 10); g.stroke(); }
    g.strokeStyle = 'rgba(90,40,15,.55)'; g.lineWidth = 2;
    g.beginPath(); g.arc(C.W / 2, C.H / 2, 70, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(C.W / 2, C.H / 2, 16, 0, Math.PI * 2); g.stroke();
    [[60, 60, 1, 1], [C.W - 60, 60, -1, 1], [60, C.H - 60, 1, -1], [C.W - 60, C.H - 60, -1, -1]].forEach(function (a) {   // 四角指向洞的箭頭
      g.beginPath(); g.moveTo(a[0] + a[2] * 50, a[1] + a[3] * 50); g.lineTo(a[0] - a[2] * 18, a[1] - a[3] * 18); g.stroke();
      g.beginPath(); g.arc(a[0] + a[2] * 50, a[1] + a[3] * 50, 7, 0, Math.PI * 2); g.stroke();
    });
    // 中央花紋：八角星＋紅金色瓣
    g.save(); g.translate(C.W / 2, C.H / 2);
    for (let k = 0; k < 8; k++) { g.rotate(Math.PI / 4); g.fillStyle = k % 2 ? 'rgba(160,30,30,.55)' : 'rgba(200,150,40,.55)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-9, -30); g.lineTo(0, -58); g.lineTo(9, -30); g.closePath(); g.fill(); }
    g.fillStyle = 'rgba(160,30,30,.8)'; g.beginPath(); g.arc(0, 0, 10, 0, Math.PI * 2); g.fill(); g.restore();
    // 底線兩端的紅圈
    [C.BASE_Y[0], C.BASE_Y[1]].forEach(function (y) { [60, C.W - 60].forEach(function (x) { g.fillStyle = 'rgba(170,30,30,.75)'; g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(60,20,8,.6)'; g.lineWidth = 1.5; g.stroke(); }); });
    // 外框：立體木框＋四角銅片
    const fw = 14, fr = g.createLinearGradient(0, 0, 0, C.H); fr.addColorStop(0, '#6a3a16'); fr.addColorStop(0.5, '#4a2810'); fr.addColorStop(1, '#2e1808');
    g.fillStyle = fr; g.fillRect(0, 0, C.W, fw); g.fillRect(0, C.H - fw, C.W, fw); g.fillRect(0, 0, fw, C.H); g.fillRect(C.W - fw, 0, fw, C.H);
    g.strokeStyle = 'rgba(255,220,170,.25)'; g.lineWidth = 2; g.strokeRect(fw + 1, fw + 1, C.W - fw * 2 - 2, C.H - fw * 2 - 2);
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 3; g.strokeRect(fw - 1, fw - 1, C.W - fw * 2 + 2, C.H - fw * 2 + 2);
    kgDrawBoard.bg = bg;
  }
  ctx.drawImage(kgDrawBoard.bg, 0, 0);
  // 底線
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(60,30,10,.5)';
  [C.BASE_Y[0], C.BASE_Y[1]].forEach(function (y) { ctx.beginPath(); ctx.moveTo(60, y); ctx.lineTo(C.W - 60, y); ctx.stroke(); });
  // 洞
  C.POCKETS.forEach(function (p) {   // 洞：有深度的漸層＋銅圈
    const pg = ctx.createRadialGradient(p[0], p[1], 1, p[0], p[1], C.POCKET_R); pg.addColorStop(0, '#000'); pg.addColorStop(0.7, '#1e120a'); pg.addColorStop(1, '#3a2412');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(p[0], p[1], C.POCKET_R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c8962e'; ctx.lineWidth = 2.5; ctx.stroke();
  });
  // 棋子與射子
  list.forEach(function (b) {
    const isS = b.c === 's';
    const r = isS ? C.STRIKER_R : C.PIECE_R, base = b.c === 'r' ? '#c62828' : b.c === 'b' ? '#262626' : '#f5f0e6';
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.arc(b.x + 1.5, b.y + 2.5, r, 0, Math.PI * 2); ctx.fill();   // 影子
    const gr = ctx.createRadialGradient(b.x - r * 0.35, b.y - r * 0.4, r * 0.1, b.x, b.y, r);
    gr.addColorStop(0, b.c === 'b' ? '#6a6a6a' : '#fff'); gr.addColorStop(0.35, base); gr.addColorStop(1, base);
    ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.fillStyle = gr; ctx.fill();
    ctx.strokeStyle = '#3a2412'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.strokeStyle = b.c === 'b' ? 'rgba(255,255,255,.25)' : 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.arc(b.x, b.y, r * 0.6, 0, Math.PI * 2); ctx.stroke();   // 棋子上的刻紋圈
    if (!isS) { ctx.fillStyle = b.c === 'b' ? 'rgba(255,255,255,.3)' : 'rgba(0,0,0,.22)'; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * r * 0.6, b.y + Math.sin(a) * r * 0.6, 1, 0, Math.PI * 2); ctx.fill(); } }
    else { ctx.strokeStyle = 'rgba(232,180,60,' + (0.6 + 0.4 * Math.sin(performance.now() / 200)).toFixed(2) + ')'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(b.x, b.y, r + 2, 0, Math.PI * 2); ctx.stroke(); }
  });
  // 進洞閃光
  kgFlash.forEach(function (f) {
    const a = f.t / 18;
    ctx.strokeStyle = 'rgba(255,210,58,' + a.toFixed(2) + ')'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(f.x, f.y, C.POCKET_R + (18 - f.t) * 1.2, 0, Math.PI * 2); ctx.stroke();
    f.t--;
  });
  kgFlash = kgFlash.filter(function (f) { return f.t > 0; });
}
function kgPointer(ev) { const cv = $('kgCanvas'), r = cv.getBoundingClientRect(); return { x: (ev.clientX - r.left) * cv.width / r.width, y: (ev.clientY - r.top) * cv.height / r.height }; }
function kgAimAt(sx, p) {
  const C = RR.Carrom, base = C.BASE_Y[kgS.turn], dirY = kgS.turn === 0 ? -1 : 1;
  const Sx = sx - p.x, Sy = base - p.y;
  if (dirY * Sy < 8) return null;
  return { sx: sx, angle: Math.max(-0.698, Math.min(0.698, Math.atan2(Sx, dirY * Sy))), power: Math.max(0, Math.min(1, Math.hypot(Sx, Sy) / 170)) };
}
function kgCanShoot() {
  if (!kgS || kgRaf || kgS.winner !== null) return false;
  if (kgOnline()) return kgS.turn === (duo.host ? DUO.kg.hostSide : DUO.kg.guestSide);
  if (botMine('kg')) return false;
  return true;
}
function kgPtrDown(ev) {
  if (oppGate('kg') || !kgCanShoot()) return;
  kgDragging = true; ev.target.setPointerCapture(ev.pointerId);
  const p = kgPointer(ev); kgSx = Math.max(60, Math.min(RR.Carrom.W - 60, p.x));
  kgAim = kgAimAt(kgSx, p); kgDraw();
}
function kgPtrMove(ev) { if (!kgDragging) return; kgAim = kgAimAt(kgSx, kgPointer(ev)); kgDraw(); }
function kgPtrUp() {
  if (!kgDragging) return;
  kgDragging = false;
  const aim = kgAim; kgAim = null;
  if (aim && aim.power > 0.05) kgShoot({ x: aim.sx, angle: aim.angle, power: aim.power }); else kgDraw();
}
/* 瞄準輔助線：射子沿方向前進，算出第一顆會碰到的棋子，畫出「碰撞點的虛影射子」和「被撞棋子的去向」；
   沒碰到棋子時畫到牆邊並示意一次反彈。長度依力道縮放的部分以實線表示可到達的大約距離 */
function kgGuide(x0, y0, dx, dy, power) {
  const C = RR.Carrom, ctx = $('kgCanvas').getContext('2d'), R = C.STRIKER_R + C.PIECE_R;
  let best = null;
  kgS.pieces.forEach(function (p) {
    if (!p.alive) return;
    const fx = p.x - x0, fy = p.y - y0, t = fx * dx + fy * dy; if (t <= 0) return;
    const d2 = fx * fx + fy * fy - t * t; if (d2 > R * R) return;
    const th = t - Math.sqrt(R * R - d2); if (th > 0 && (!best || th < best.t)) best = { t: th, p: p };
  });
  ctx.save(); ctx.lineCap = 'round';
  const reach = 60 + power * 340;
  const seg = function (ax, ay, bx, by, col, dash) { ctx.strokeStyle = col; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); };
  ctx.lineWidth = 3;
  if (best) {
    const cx = x0 + dx * best.t, cy = y0 + dy * best.t;
    seg(x0, y0, cx, cy, 'rgba(255,230,140,.95)', [6, 6]);
    ctx.setLineDash([]); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, C.STRIKER_R, 0, Math.PI * 2); ctx.stroke();
    const nx = (best.p.x - cx) / R, ny = (best.p.y - cy) / R, L = 26 + power * 70;
    ctx.lineWidth = 3; seg(best.p.x, best.p.y, best.p.x + nx * L, best.p.y + ny * L, best.p.c === 'r' ? 'rgba(255,120,110,.95)' : 'rgba(40,40,40,.9)');
    ctx.fillStyle = ctx.strokeStyle; const ex = best.p.x + nx * L, ey = best.p.y + ny * L;
    ctx.beginPath(); ctx.moveTo(ex + nx * 7, ey + ny * 7); ctx.lineTo(ex - ny * 5, ey + nx * 5); ctx.lineTo(ex + ny * 5, ey - nx * 5); ctx.fill();
  } else {
    const tx = dx > 0 ? (C.W - C.STRIKER_R - x0) / dx : dx < 0 ? (C.STRIKER_R - x0) / dx : Infinity;
    const ty = dy > 0 ? (C.H - C.STRIKER_R - y0) / dy : (C.STRIKER_R - y0) / dy;
    const t = Math.min(tx, ty), wx = x0 + dx * t, wy = y0 + dy * t;
    seg(x0, y0, wx, wy, 'rgba(255,230,140,.95)', [6, 6]);
    const rdx = tx < ty ? -dx : dx, rdy = tx < ty ? dy : -dy;
    ctx.lineWidth = 2; seg(wx, wy, wx + rdx * 40, wy + rdy * 40, 'rgba(255,230,140,.5)', [4, 6]);
  }
  ctx.setLineDash([]); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,210,58,.35)';
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + dx * Math.min(reach, best ? best.t : reach), y0 + dy * Math.min(reach, best ? best.t : reach)); ctx.stroke();
  ctx.restore();
}
function kgDraw() {
  if (!kgS) return;
  const C = RR.Carrom;
  const list = kgS.pieces.filter(function (p) { return p.alive; }).map(function (p) { return { x: p.x, y: p.y, c: p.c }; });
  if (kgS.winner === null) {
    const sx = kgAim ? kgAim.sx : kgSx, base = C.BASE_Y[kgS.turn], dirY = kgS.turn === 0 ? -1 : 1;
    list.push({ x: sx, y: base, c: 's' });
    kgDrawBoard(list);
    if (kgAim) kgGuide(sx, base, Math.sin(kgAim.angle), dirY * Math.cos(kgAim.angle), kgAim.power);
  } else {
    kgDrawBoard(list);
  }
  $('kgScore').textContent = '紅 ' + kgS.score[0] + '　黑 ' + kgS.score[1];
  matchTrack('kg', kgS.winner !== null, '康樂球');
  if (kgS.winner === 'draw') matchEnd('kg', 'draw', '紅 ' + kgS.score[0] + '　黑 ' + kgS.score[1]);
  else if (kgS.winner !== null) matchWin('kg', kgS.winner, kgS.winner === 0 ? '紅方' : '黑方', '紅 ' + kgS.score[0] + '　黑 ' + kgS.score[1]);
  const who = kgS.turn === 0 ? '紅方（下）' : '黑方（上）';
  $('kgStatus').textContent = kgS.winner !== null ? kgS.msg : (kgRaf ? '棋子滑動中…' : kgAim ? '力道 ' + Math.round(kgAim.power * 100) + '%，放開撞擊' : (kgS.msg ? kgS.msg + '　' : '') + who + '：在棋盤上往後拉，放開撞擊');
}
let rmDeadline = 0, rmTimer = null;
const RM_TURN_MS = 60000;   // 每回合 1 分鐘
function rmOpen() { show('scrRummi'); if (!rmS) rmS = RR.Rummi.start(); rmResetTurn(); rmStartTurn(); rmDraw(); if (!rmTimer) rmTimer = setInterval(rmTick, 1000); }
function rmStartTurn() { rmDeadline = Date.now() + RM_TURN_MS; }
/** 每秒檢查：時間到就結束這回合（桌面亂了抽 3 張懲罰，沒動就抽 1 張） */
function rmTick() {
  { const sc = $('scrRummi'); if (!sc || sc.classList.contains('hide')) return; }   // 離開拉密畫面後不再計時，不會跳「超時了」
  if (rmOnline()) {
    if (!duo.host || !rmS || rmS.over || rmBusy) return;
    if (rmS.turn === 1 && Date.now() >= rmDeadline) { const r = RR.Rummi.draw(rmS, 1); if (r.ok) rmS = r.state; rmHostAfter(); return; }   // 客人超時就替他抽一張
  }
  if (!rmS || rmS.over || rmS.turn !== 0 || rmBusy) return;
  const left = Math.ceil((rmDeadline - Date.now()) / 1000);
  if (left > 0) { rmStatus(); return; }   // 只更新文字，不重建牌面，免得點擊被吃掉
  const dirty = rmDirty();
  if (dirty) { rmResetTurn(); mtoast('超時了！桌面還原，抽 3 張懲罰', 'bad'); }
  else mtoast('超時了，抽 1 張', 'bad');
  const r = dirty ? RR.Rummi.penalty(rmS, 0) : RR.Rummi.draw(rmS, 0);
  if (r.ok) { rmS = r.state; rmResetTurn(); rmAfter(); }
}
function rmNewGame() { matchReset('rm'); if (rmOnline()) { if (duo.host) duoNew(); else duoNote('請房主按「重新開始」。'); return; } rmS = RR.Rummi.start(); rmBusy = false; rmResetTurn(); rmStartTurn(); rmDraw(); }
function rmCopyTable() { return rmS.table.map(function (ts) { return ts.slice(); }); }
function rmResetTurn() { rmSel = {}; rmWT = rmCopyTable(); rmLoose = []; }
function rmIdSet(list) { const o = {}; list.forEach(function (t) { o[t.id] = 1; }); return o; }
/** 手上還沒放上桌的牌 */
function rmHand() {
  const old = rmIdSet(rmS.table.reduce(function (a, ts) { return a.concat(ts); }, []));
  const placed = {};
  rmWT.forEach(function (ts) { ts.forEach(function (t) { if (!old[t.id]) placed[t.id] = 1; }); });
  return rmS.hands[0].filter(function (t) { return !placed[t.id]; });
}
/** 這回合有沒有動到桌面（有就不能抽牌） */
function rmDirty() { return rmLoose.length > 0 || JSON.stringify(rmWT.map(function (ts) { return ts.map(function (t) { return t.id; }); })) !== JSON.stringify(rmS.table.map(function (ts) { return ts.map(function (t) { return t.id; }); })) || rmHand().length !== rmS.hands[0].length; }
/* 手牌排序（只影響顯示）：數字優先方便湊同數字、顏色優先方便湊順子；鬼牌放最後 */
let rmSortBy = (function () { try { return localStorage.getItem('rr_rmSort') || 'num'; } catch (e) { return 'num'; } })();
function rmSorted(list) {
  if (rmSortBy === 'none') return list;
  return list.slice().sort(function (a, b) {
    if (a.joker !== b.joker) return a.joker ? 1 : -1;
    if (a.joker) return 0;
    return rmSortBy === 'col' ? (a.color - b.color) || (a.num - b.num) : (a.num - b.num) || (a.color - b.color);
  });
}
function rmSortBtns() { const n = $('rmSortNum'), c = $('rmSortCol'); if (!n) return; n.classList.toggle('on', rmSortBy === 'num'); c.classList.toggle('on', rmSortBy === 'col'); n.setAttribute('aria-pressed', rmSortBy === 'num'); c.setAttribute('aria-pressed', rmSortBy === 'col'); }
function rmSetSort(v) { rmSortBy = v; try { localStorage.setItem('rr_rmSort', v); } catch (e) {} rmDraw(); }
function rmTileBtn(t, cls) {
  const b = mk('button', 'rmTile ' + (t.joker ? 'joker' : RM_CLS[t.color]) + (cls ? ' ' + cls : ''), t.joker ? '鬼' : String(t.num));
  b.type = 'button';
  return b;
}
function rmSelectedTiles() { return rmHand().concat(rmLoose).filter(function (t) { return rmSel[t.id]; }); }
function rmTapHand(t) { if (rmBusy) return; rmSel[t.id] = !rmSel[t.id]; rmDraw(); }
function rmTapLoose(t) { if (rmBusy) return; rmSel[t.id] = !rmSel[t.id]; rmDraw(); }
/** 點桌上的牌：拉起來成為散牌（破冰後才能動桌上的牌） */
function rmPullFromTable(setIdx, t) {
  if (rmBusy) return;
  if (!rmS.opened[0]) { mtoast('破冰前不能動桌上的牌', 'bad'); return; }
  rmWT[setIdx] = rmWT[setIdx].filter(function (x) { return x.id !== t.id; });
  rmWT = rmWT.filter(function (ts) { return ts.length; });
  rmLoose.push(t); rmDraw();
}
function rmRemoveSelectedLoose(tiles) {
  const ids = rmIdSet(tiles);
  rmLoose = rmLoose.filter(function (t) { return !ids[t.id]; });
}
function rmMakeSet() {
  const tiles = rmSelectedTiles();
  if (!tiles.length) { mtoast('先選牌', 'bad'); return; }
  if (!RR.Rummi.setValid(tiles)) { mtoast('這些牌不是合法的組（群組或順組）', 'bad'); return; }
  rmWT.push(tiles.slice()); rmRemoveSelectedLoose(tiles); rmSel = {}; rmDraw();
}
/** 點桌上的組：把選到的牌接上去（破冰前只能接自己這回合新組的組） */
function rmExtendSet(i) {
  if (rmBusy) return;
  const tiles = rmSelectedTiles();
  if (!tiles.length) return;
  const isOld = i < rmS.table.length;   // 破冰前桌面的順序不會變，前面幾組就是舊的
  if (!rmS.opened[0] && isOld) { mtoast('破冰前只能接在自己新組的組上', 'bad'); return; }
  const merged = rmWT[i].concat(tiles);
  if (!RR.Rummi.setValid(merged)) { mtoast('接不上這組', 'bad'); return; }
  rmWT[i] = merged; rmRemoveSelectedLoose(tiles); rmSel = {}; rmDraw();
}
function rmUndo() { if (rmBusy) return; rmResetTurn(); rmDraw(); }
function rmDrawTile() {
  if (rmBusy || rmS.turn !== 0) return;
  if (rmDirty()) { mtoast('先出牌或復原，再抽牌', 'bad'); return; }
  if (rmOnline() && !duo.host) { rmBusy = true; rmNetSend({ a: 'draw' }); rmDraw(); return; }
  const r = RR.Rummi.draw(rmS, 0);
  if (r.ok) { rmS = r.state; rmResetTurn(); rmAfter(); }
}
function rmConfirm() {
  if (rmBusy || rmS.turn !== 0) return;
  if (rmLoose.length) { mtoast('還有散牌沒放上桌', 'bad'); return; }
  if (rmOnline() && !duo.host) {
    const local = rmS.opened[0] ? RR.Rummi.rearrange(rmS, 0, rmWT, rmHandUsed()) : RR.Rummi.play(rmS, 0, rmAddedSets(), []);
    if (!local.ok) { mtoast(local.why, 'bad'); return; }
    rmNetSend(rmS.opened[0] ? { a: 'rearrange', table: rmWT, fromHand: rmHandUsed() } : { a: 'play', sets: rmAddedSets() });
    rmBusy = true; rmDraw();
    return;
  }
  const r = rmS.opened[0]
    ? RR.Rummi.rearrange(rmS, 0, rmWT, rmHandUsed())
    : RR.Rummi.play(rmS, 0, rmAddedSets(), []);
  if (!r.ok) { mtoast(r.why, 'bad'); return; }
  rmS = r.state; rmResetTurn(); rmAfter();
}
/** 還沒破冰時：這回合新加的組（舊的桌面不能動） */
function rmAddedSets() {
  const old = rmS.table.length;
  if (rmWT.length < old || rmWT.slice(0, old).some(function (ts, i) { return ts.length !== rmS.table[i].length; })) return [];
  return rmWT.slice(old);
}
function rmHandUsed() {
  const old = rmIdSet(rmS.table.reduce(function (a, ts) { return a.concat(ts); }, []));
  const out = [];
  rmWT.forEach(function (ts) { ts.forEach(function (t) { if (!old[t.id]) out.push(t); }); });
  return out;
}
/** 玩家出完或抽完牌之後：遊戲結束就結算，否則讓電腦依序走 */
// 德國麻將線上（2 人）：房主持有完整牌局（牌庫與兩人手牌），客人只拿到自己的手牌與對手張數。
// 客人送出動作（抽牌、出牌、整理桌面），房主驗證後套用並同步畫面；客人端的 seat 以 0 顯示（你），對手為 1。
function rmOnline() { return duo.on && duo.g === 'rm'; }
function rmHidden(n, pre) { const out = []; for (let i = 0; i < n; i++) out.push({ id: pre + i, color: 0, num: 1, joker: false, hidden: true }); return out; }
/** 房主的完整狀態 → 客人看到的版本（座位換成客人為 0） */
function rmViewFor(s) {
  return {
    deck: rmHidden(s.deck.length, 'd'),
    hands: [s.hands[1].slice(), s.over ? s.hands[0].slice() : rmHidden(s.hands[0].length, 'h')],
    table: s.table,
    opened: [s.opened[1], s.opened[0]],
    turn: s.turn === 1 ? 0 : 1, over: s.over, winner: s.winner < 0 ? -1 : (s.winner === 1 ? 0 : 1), pass: s.pass, log: s.log
  };
}
function rmNetSend(mv) { Net.send({ t: 'duo_mv', g: 'rm', mv: mv }); }
/** 房主：客人送來的牌必須是房主這邊看過的牌，用 id 對回原本的牌物件 */
function rmResolveList(list) {
  if (!Array.isArray(list)) return null;
  const pool = {};
  rmS.hands[1].forEach(function (t) { pool[t.id] = t; });
  rmS.table.forEach(function (ts) { ts.forEach(function (t) { pool[t.id] = t; }); });
  const out = [];
  for (let i = 0; i < list.length; i++) { const t = list[i] && pool[list[i].id]; if (!t) return null; out.push(t); }
  return out;
}
/** 房主：套用客人的一步（失敗也同步一次，讓客人回到正確的畫面） */
function rmRemote(mv) {
  if (!duo.host || !rmS || rmS.over || rmS.turn !== 1 || !mv || typeof mv !== 'object') { duoSend(); return; }
  const X = RR.Rummi;
  let r = null;
  try {
    if (mv.a === 'draw') r = X.draw(rmS, 1);
    else if (mv.a === 'play') { const sets = Array.isArray(mv.sets) ? mv.sets.map(rmResolveList) : null; if (sets && sets.every(Boolean)) r = X.play(rmS, 1, sets, []); }
    else if (mv.a === 'rearrange') {
      const tbl = Array.isArray(mv.table) ? mv.table.map(rmResolveList) : null, fromHand = rmResolveList(mv.fromHand);
      if (tbl && tbl.every(Boolean) && fromHand) r = X.rearrange(rmS, 1, tbl, fromHand);
    }
  } catch (e) { r = null; }
  if (r && r.ok) rmS = r.state;
  rmHostAfter();
}
/** 房主：每次狀態改變後重置本回合的暫存、重算時間並同步給客人 */
function rmHostAfter() { rmResetTurn(); rmStartTurn(); rmDraw(); duoSend(); }
function rmAfter() {
  if (rmOnline()) { rmHostAfter(); return; }
  if (rmS.over) { rmDraw(); return; }
  if (rmS.turn !== 0) { rmAi(); return; }
  rmStartTurn(); rmDraw();
}
function rmAi() {
  rmBusy = true; rmDraw();
  const step = function () {
    if (rmS.over || rmS.turn === 0) { rmBusy = false; rmStartTurn(); rmDraw(); return; }
    rmS = RR.Rummi.aiMove(rmS, rmS.turn, aiLv('rm')).state;
    rmDraw();
    setTimeout(step, 700);
  };
  setTimeout(step, 500);
}
let rmPrevSetKeys = [];
function rmDraw() {
  const X = RR.Rummi, bd = $('rummiTable'), hd = $('rummiHand');
  // 桌上新組成的牌組（玩家或電腦）播放出現動畫
  const setKeys = rmWT.map(function (ts) { return ts.map(function (t) { return t.id; }).sort().join(','); });
  const newSet = setKeys.map(function (k) { return rmPrevSetKeys.indexOf(k) < 0; });
  rmPrevSetKeys = setKeys;
  const mine = rmS.turn === 0 && !rmS.over && !rmBusy;
  // 電腦的牌（背面）與能抽的牌庫：只顯示張數，不露出牌面
  const foe = $('rummiFoe'), ff = document.createDocumentFragment();
  const seat = function (name, n, on) {
    const b = mk('div', 'rsSeat' + (on ? ' turn' : ''), ''), st = mk('i', 'rsStack', '');
    for (let k = 0; k < Math.min(3, Math.max(1, Math.ceil(n / 5))); k++) st.appendChild(mk('span', 'rmBack', ''));
    b.appendChild(st); b.appendChild(mk('span', 'rsName', name)); b.appendChild(mk('b', 'rsN', String(n))); return b;
  };
  for (let i = 1; i < rmS.hands.length; i++) ff.appendChild(seat(rmOnline() ? '對手' : (i === 1 ? '電腦一' : '電腦二'), rmS.hands[i].length, rmS.turn === i && !rmS.over));
  ff.appendChild(seat('牌庫', rmS.deck.length, false)).classList.add('deck');
  foe.textContent = ''; foe.appendChild(ff);
  // 桌面一次組好再插入，避免逐張插入造成多次重排
  const frag = document.createDocumentFragment();
  rmWT.forEach(function (ts, i) {
    const set = mk('button', 'rsSet' + (newSet[i] ? ' rsNew' : ''), '');
    set.type = 'button';
    ts.forEach(function (t) {
      const b = rmTileBtn(t);
      b.addEventListener('click', function (e) { e.stopPropagation(); rmPullFromTable(i, t); });
      set.appendChild(b);
    });
    set.addEventListener('click', function () { rmExtendSet(i); });
    frag.appendChild(set);
  });
  if (!rmWT.length) frag.appendChild(mk('p', 'ccEmpty', '桌上還沒有牌'));
  bd.textContent = ''; bd.appendChild(frag);
  const loose = $('rummiLoose');
  loose.textContent = '';
  rmLoose.forEach(function (t) {
    const b = rmTileBtn(t, rmSel[t.id] ? 'sel' : '');
    b.addEventListener('click', function () { rmTapLoose(t); });
    loose.appendChild(b);
  });
  loose.classList.toggle('hide', !rmLoose.length);
  hd.textContent = '';
  rmSortBtns();
  rmSorted(rmHand()).forEach(function (t) {
    const b = rmTileBtn(t, rmSel[t.id] ? 'sel' : '');
    b.addEventListener('click', function () { rmTapHand(t); });
    hd.appendChild(b);
  });
  ['rummiMake', 'rummiDraw', 'rummiUndo', 'rummiOk'].forEach(function (id) { $(id).disabled = !mine; });
  $('rummiDraw').textContent = rmS.deck.length ? '抽牌（剩 ' + rmS.deck.length + '）' : '抽牌（牌庫已空）';
  rmStatus();
}
function rmStatus() {
  const X = RR.Rummi, names = rmOnline() ? ['你', '對手'] : ['你', '電腦一', '電腦二'];
  let msg;
  if (rmS.over) {
    const sc = X.score(rmS);
    matchTrack('rm', true, '德國麻將'); matchEnd('rm', rmS.winner === 0 ? 'win' : 'lose', rmS.winner === 0 ? '你先出完手牌' : names[rmS.winner] + '先出完手牌');
    msg = (rmS.winner === 0 ? '你贏了！' : names[rmS.winner] + '贏了') + '　點數：' + sc.map(function (v, i) { return names[i] + ' ' + (v > 0 ? '+' : '') + v; }).join('、');
  } else if (rmBusy || rmS.turn !== 0) msg = names[rmS.turn] + '思考中…';
  if (!rmS.over) matchTrack('rm', false, '德國麻將');
  else msg = (rmS.opened[0] ? '' : '你還沒破冰（需要 ' + X.OPEN_MIN + ' 點以上）。') + '輪到你出牌（剩 ' + Math.max(0, Math.ceil((rmDeadline - Date.now()) / 1000)) + ' 秒）';
  $('rummiStatus').textContent = msg;
}
/* 與上一次畫面的棋盤比較：只有一步棋的變化才回傳變動的格子（新棋子落點與被吃的格子） */
function boardDelta(prev, cur) {
  if (!prev) return null;
  const changed = [];
  for (let i = 0; i < cur.length; i++) if (prev[i] !== cur[i]) changed.push(i);
  if (!changed.length || changed.length > 4) return null;
  return changed.map(function (i) { return { i: i, to: !!cur[i], cap: !!prev[i] && prev[i] !== cur[i] }; });
}
let chShownRef = null, chPrevB = null, xqShownRef = null, xqPrevB = null, chLast = {}, xqLast = {};
const CH_START = { p: 8, n: 2, b: 2, r: 2, q: 1 }, CH_VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };
/* 吃子列：某方吃掉的對方棋子（依價值排）＋子力領先多少 */
function chessCapRow(el, b, eaten, lead) {
  if (!el) return;
  const cnt = {}; b.forEach(function (p) { if (p) cnt[p] = (cnt[p] || 0) + 1; });
  let h = '';
  ['q', 'r', 'b', 'n', 'p'].forEach(function (t) {
    const ch = eaten === 'w' ? t.toUpperCase() : t, miss = Math.max(0, CH_START[t] - (cnt[ch] || 0));
    for (let k = 0; k < miss; k++) h += '<i class="chCapP">' + RR.ChessArt.svg(ch) + '</i>';
  });
  el.innerHTML = h + (lead > 0 ? '<b class="chLead">+' + lead + '</b>' : '');
}
function chessDraw() {
  undoTrack('chess', chessS);
  const C = RR.Chess, s = chessS, st = C.status(s), bd = $('chessBoard');
  bd.textContent = '';
  const fresh = chShownRef !== s, chFx = fresh ? boardDelta(chPrevB, s.b) : null; chShownRef = s; chPrevB = s.b.slice();
  if (fresh) { chLast = {}; if (chFx) chFx.forEach(function (d) { chLast[d.i] = true; }); }
  const tg = {}; chessMoves.forEach(function (m) { tg[m.to] = true; });
  const flip = (chessNet.on && chessNet.side === 'b') || (botOn('chess') && BOT_SIDE.chess === 'w');
  const chkSq = (st.k === 'check' || st.k === 'mate') ? s.b.indexOf(s.turn === 'w' ? 'K' : 'k') : -1;
  const FILES = 'abcdefgh';
  for (let n = 0; n < 64; n++) {
    const i = flip ? 63 - n : n;
    const r = Math.floor(i / 8), c = i % 8, p = s.b[i];
    const fx = chFx && chFx.find(function (d) { return d.i === i; });
    const cls = 'chSq' + ((r + c) % 2 ? ' dk' : '') + (i === chessSel ? ' sel' : '') + (tg[i] ? (p ? ' tgt hit' : ' tgt') : '') + (p ? (C.color(p) === 'w' ? ' pw' : ' pb') : '') + (chLast[i] ? ' last' : '') + (i === chkSq ? ' chk' : '') + (fx && fx.to ? ' mv' : '') + (fx && fx.cap ? ' cap' : '');
    const sq = mk('button', cls, '');
    sq.type = 'button';
    let h = p ? RR.ChessArt.svg(p) : '';
    if (n % 8 === 0) h += '<span class="chCo r">' + (8 - r) + '</span>';
    if (n >= 56) h += '<span class="chCo f">' + FILES[c] + '</span>';
    sq.innerHTML = h;
    sq.setAttribute('aria-label', FILES[c] + (8 - r) + (p ? ' ' + (C.color(p) === 'w' ? '白' : '黑') + ({ k: '王', q: '后', r: '車', b: '象', n: '馬', p: '兵' })[p.toLowerCase()] : ''));
    sq.addEventListener('click', (function (k) { return function () { chessTap(k); }; })(i));
    bd.appendChild(sq);
  }
  let mw = 0, mb = 0; s.b.forEach(function (p) { if (p && p.toLowerCase() !== 'k') { if (C.color(p) === 'w') mw += CH_VAL[p.toLowerCase()]; else mb += CH_VAL[p.toLowerCase()]; } });
  /* 上方列顯示上方那一方吃到的子 */
  const top = flip ? 'w' : 'b', bot = flip ? 'b' : 'w';
  chessCapRow($('chessCapTop'), s.b, top === 'w' ? 'b' : 'w', top === 'w' ? mw - mb : mb - mw);
  chessCapRow($('chessCapBot'), s.b, bot === 'w' ? 'b' : 'w', bot === 'w' ? mw - mb : mb - mw);
  const who = s.turn === 'w' ? '白方' : '黑方';
  let msg;
  matchTrack('chess', st.k === 'mate' || st.k === 'stale', '西洋棋');
  if (st.k === 'mate') { msg = (st.winner === 'w' ? '白方' : '黑方') + '將死，獲勝！'; matchWin('chess', st.winner, st.winner === 'w' ? '白方' : '黑方', '將死'); }
  else if (st.k === 'stale') { const why = { dead: '子力不足', fifty: '50 回合沒有吃子或走兵', rep: '同一局面出現三次' }[st.why] || '逼和'; msg = why + '，和局。'; matchEnd('chess', 'draw', why); }
  else if (st.k === 'check') msg = who + '被將軍，輪到' + who + '走';
  else msg = '輪到' + who + '走';
  $('chessStatus').textContent = msg;
}
/* 選模式頁底部：看過人數與目前在線人數（資料取不到就隱藏） */
function siteBarRefresh() {
  const bar = $('siteBar'); if (!bar || !RR.Cloud) return;
  RR.Cloud.siteVisit(function (e, st) {
    RR.Cloud.siteOnline(function (e2, n) {
      const parts = [];
      if (!e && st) parts.push('看過 ' + st.views + ' 次');
      if (!e2) parts.push('線上 ' + n + ' 人');
      bar.textContent = parts.join('　·　'); bar.classList.toggle('hide', !parts.length);
    });
  });
}
setInterval(function () { if (!$('scrMenu').classList.contains('hide')) siteBarRefresh(); }, 60000);
function showMenu() {
  siteBarRefresh();
  ccWatchStart(); rankWatch(false);
  const u = Auth.user();
  if (!u) { show('scrLogin'); return; }
  if (!ls('rr_region')) $('regionAsk').classList.remove('hide');   // 第一次進選地區
  $('whoProv').textContent = u.providerLabel + ' 登入';
  if (document.activeElement !== $('nick')) $('nick').value = u.name;
  $('nickPen').classList.toggle('pulse', !ls('rr_named') && /^訪客/.test(u.name || ''));
  $('best').textContent = ls('rr_best') || '0';
  if (miniHome) { if (miniHome === 'hub') hubCat = null; miniHome = null; }
  show(hubCat ? 'scrMenu' : 'scrHub');
  refreshPickSummary(); renderProg(); refreshLobby();
  mailAddUpd(); mailDot();
}
/* ---------- 信箱：更新內容存進信箱（最多 30 封，超過就刪掉最舊的） ---------- */
const MAIL_MAX = 30;
function mailList() { try { return JSON.parse(ls('rr_mail') || '[]'); } catch (e) { return []; } }
function mailSave(l) { lsSet('rr_mail', JSON.stringify(l.slice(0, MAIL_MAX))); }   // 新的在前面，超過 30 封就從最舊的截掉
/* 第 600 版：首頁招牌掛獎章（600～609 版期間），第一次看到時放一次彩帶；不跳視窗 */
function v600Show() {
  const n = +UPD.v.slice(1), br = $('hubBrand'); if (n < 600 || n > 609 || !br) return;
  if (!br.querySelector('.v600')) { const m = mk('i', 'v600', ''); m.setAttribute('role', 'img'); m.setAttribute('aria-label', '第 600 版'); m.appendChild(mk('b', null, '600')); br.appendChild(m); }
  if (ls('rr_v600_seen') === '1' || $('scrHub').classList.contains('hide')) return;
  lsSet('rr_v600_seen', '1'); br.classList.add('v600in');
  if (RR.FX && RR.FX.confetti) { RR.FX.confetti(); setTimeout(function () { RR.FX.confetti(); }, 700); }
}
function mailAddUpd() {
  setTimeout(v600Show, 600);
  if (ls('rr_mail_upd') === UPD.v) return;
  mailSave([{ id: 'upd' + UPD.v, t: Date.now(), title: '更新了 ' + UPD.v, body: UPD.items.slice(), read: false }].concat(mailList()));
  lsSet('rr_mail_upd', UPD.v);
}
function mailDot() { const n = mailList().filter(function (m) { return !m.read; }).length; const d = $('mailDot'); d.textContent = n > 9 ? '9+' : String(n); d.classList.toggle('hide', !n); }
function mailRender() {
  const list = $('mailList'); list.textContent = '';
  const mails = mailList();
  if (!mails.length) list.appendChild(mk('li', 'ccEmpty', '信箱是空的。'));
  mails.forEach(function (m) {
    const li = mk('li', 'mailItem' + (m.read ? '' : ' unread'));
    const d = new Date(m.t), tm = (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    li.appendChild(mk('b', null, m.title)); li.appendChild(mk('small', null, '　' + tm));
    const ul = mk('ul', 'mailBody'); (m.body || []).forEach(function (t) { ul.appendChild(mk('li', null, t)); }); li.appendChild(ul);
    list.appendChild(li);
  });
}
$('mailBtn').addEventListener('click', function () {
  mailRender(); $('mailBox').classList.remove('hide');
  mailSave(mailList().map(function (m) { m.read = true; return m; })); mailDot();
});
$('mailClose').addEventListener('click', function () { $('mailBox').classList.add('hide'); });
$('mailClear').addEventListener('click', function () { ask('清空信箱？（已讀與未讀都會刪掉）', function () { mailSave([]); mailRender(); mailDot(); }); });
/* ---------- 回收任務的難度與天數（本機設定，房主開局時套用） ---------- */
const REC_DIFF = { easy: '簡單', normal: '標準', hard: '困難' }, REC_DAYS = [0, 7, 14];
function recCfg() { const d = ls('rr_diff'), n = +ls('rr_days'); return { diff: REC_DIFF[d] ? d : 'normal', days: REC_DAYS.indexOf(n) >= 0 ? n : 0 }; }
function optNameSet() { const b = $('optName'), t = recText().split(' · '); b.textContent = ''; t.forEach(function (x, i) { if (i) b.appendChild(document.createTextNode('・')); const s = document.createElement('i'); s.className = 'nw'; s.textContent = x; b.appendChild(s); }); }
function recText() { const c = recCfg(); return REC_DIFF[c.diff] + ' · ' + (c.days ? c.days + '天' : '無限'); }
function recApply() { if (!S.sim) return; const c = recCfg(); S.sim.diff = c.diff; S.sim.maxDay = S.sim.mode === 'coop' ? c.days : 0; }
function recOptsOpen() {
  const mark = function () { const c = recCfg();
    Array.prototype.forEach.call($('roDiff').children, function (b) { b.classList.toggle('primary', b.dataset.v === c.diff); });
    Array.prototype.forEach.call($('roDays').children, function (b) { b.classList.toggle('primary', +b.dataset.v === c.days); }); };
  mark(); $('recOpts').classList.remove('hide');
  $('roDiff').onclick = function (e) { const b = e.target.closest('[data-v]'); if (!b) return; lsSet('rr_diff', b.dataset.v); mark(); refreshLobby(); };
  $('roDays').onclick = function (e) { const b = e.target.closest('[data-v]'); if (!b) return; lsSet('rr_days', b.dataset.v); mark(); refreshLobby(); };
}
/* ---------- 大廳分類：主玩法（多人） / 休閒模式（AR、卡牌） ---------- */

/* 轉珠（單人關卡）：畫面與拖動，規則在 orb.js */
let orbS = null, orbDrag = null;
function orbOpen() { show('scrOrb'); if (!orbS) orbS = window.RR.Orb.start(0); orbDraw(); }
function orbNew(lv) { matchReset('orb'); if (duel.on && duel.g === 'orb') return duelNew('orb'); orbS = window.RR.Orb.start(lv); orbDraw(); }
function orbDraw(fx) {
  const bd = document.getElementById('orbBoard'), s = orbS, L = window.RR.Orb.LEVELS[s.level];
  bd.innerHTML = '';
  for (let i = 0; i < s.board.length; i++) {
    const c = document.createElement('div');
    const hit = fx && fx.hits && fx.hits.indexOf(i) >= 0, moved = fx && fx.prev && fx.prev[i] !== s.board[i];
    c.className = 'orbCell o' + s.board[i] + (hit ? ' hit' : moved ? ' fall' : '') + (i === orbDrag ? ' drag' : '');
    bd.appendChild(c);
  }
  if (fx && fx.combos >= 2) { const b = document.createElement('div'); b.className = 'orbBanner'; b.textContent = '連鎖 ×' + fx.combos; bd.appendChild(b); }
  document.getElementById('orbStatus').textContent = L.name + '　步數 ' + s.movesLeft + '　消除 ' + s.cleared + ' / ' + s.goal + '　分數 ' + s.score;
  // 目標進度條：消除進度（彩色）＋剩餘步數（剩 3 步以下變紅閃）
  { let pb = $('orbProg'); if (!pb) { pb = mk('div', 'orbProg', ''); pb.id = 'orbProg'; pb.innerHTML = '<div class="opGoal"><i></i></div><div class="opMv"><i></i></div>'; $('orbStatus').insertAdjacentElement('afterend', pb); }
    const gp = Math.min(1, s.cleared / s.goal), mp = Math.max(0, s.movesLeft / (L.moves || 20));
    pb.querySelector('.opGoal i').style.width = (gp * 100) + '%'; pb.querySelector('.opMv i').style.width = (mp * 100) + '%';
    pb.classList.toggle('full', gp >= 1); pb.classList.toggle('low', s.movesLeft <= 3 && gp < 1); }
  matchTrack('orb', s.over, '轉珠　' + L.name);
  if (s.over) { if (s.won) matchEnd('orb', 'win', '消除 ' + s.cleared + ' 顆', s.level < 2 ? '過關！' : '全部通關！'); else matchEnd('orb', 'lose', '步數用完，消除 ' + s.cleared + ' / ' + s.goal); }
  document.getElementById('orbMsg').textContent = s.over
    ? (s.won ? (s.level < 2 ? '過關！按「下一關」繼續。' : '全部通關！') : '步數用完，失敗。按「重新開始」再試一次。')
    : '拖動相鄰的珠子交換，連成 3 顆以上就會消除。';
  document.getElementById('orbNext').classList.toggle('hide', !(s.over && s.won && s.level < 2));
  if (duel.on && duel.g === 'orb') duelSendProg();
}
function orbCellAt(e) {
  const bd = document.getElementById('orbBoard'), r = bd.getBoundingClientRect(), C = window.RR.Orb.COLS, R = window.RR.Orb.ROWS;
  const c = Math.floor((e.clientX - r.left) / (r.width / C)), rr = Math.floor((e.clientY - r.top) / (r.height / R));
  if (c < 0 || c >= C || rr < 0 || rr >= R) return null;
  return rr * C + c;
}
function orbPointer(e) {
  if (!orbS || orbS.over) return;
  const i = orbCellAt(e); if (i == null) return;
  if (e.type === 'pointerdown') { orbDrag = i; orbDraw(); return; }
  if (orbDrag == null || i === orbDrag) return;
  const prev = orbS.board.slice(), res = window.RR.Orb.move(orbS, orbDrag, i);
  if (res) { orbDrag = i; orbDraw({ prev: prev, hits: res.hits, combos: res.combos }); if (res.shuffled) { orbDrag = null; mtoast('沒有能消的珠子了，已重新洗盤（不扣步數）', 'info'); } }
}
function orbBindUp() { if (orbDrag == null) return; orbDrag = null; if (orbS) orbDraw(); }

/* 麻將（對電腦）：畫面與流程，規則在 mahjong.js。mjTurn：you 出牌、cpu 電腦回合、ron 可胡或過、end 結束 */
let mjS = null, mjTurn = 'you', mjTimer = null, mjSel = -1;
let mjPrevD = 0, mjLastMsg = '';
/* 重新觸發一次 CSS 動畫 */
function fxRestart(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
function mjOpen() { show('scrMj'); if (!mjS) mjNew(); else { mjDraw(); if (mjTurn === 'cpu' && !mjS.over) { clearTimeout(mjTimer); mjTimer = setTimeout(mjCpuTurn, 400); } } }   // 離開時電腦正在想：回來接著下，不會卡住
function mjNew() {
  matchReset('mj');
  clearTimeout(mjTimer); mjS = window.RR.Mj.newGame(); mjTurn = 'you';
  if (mjS.over) mjTurn = 'end';
  mjDraw();
}
// 雙人時的開局：同一副牌堆，各自對電腦打，先胡者勝（胡得快的優先）
function mjDuelStart(seed) {
  clearTimeout(mjTimer); const s = window.RR.Mj.newGame(seed); mjTurn = s.over ? 'end' : 'you'; return s;
}
function mjEnd() { if (mjS && !mjS.over) { mjS.over = true; mjS.draw = true; } mjTurn = 'end'; mjDraw(); }   // 結束一定有結果（沒人胡就算流局）
function mjDraw() {
  if (mjS) matchTrack('mj', !!mjS.over, '麻將');
  const M = window.RR.Mj, s = mjS;
  // 手牌排好序；剛摸的那張固定放最右邊（像真的麻將），其他牌不會因為摸牌而整排挪動
  const dr = mjTurn === 'you' && !s.over && s.drawn && s.drawn.who === 'you' ? s.drawn.tile : -1;
  if (dr >= 0) { const k = s.hand.you.lastIndexOf(dr); if (k >= 0) s.hand.you.splice(k, 1); }
  s.hand.you.sort(function (a, b) { return a - b; });
  if (dr >= 0) s.hand.you.push(dr);
  s.score = s.over && s.winner === 'you' ? 1 : 0; s.win = s.over && s.winner === 'you'; s.time = s.turns; s.done = !!s.over;
  const hd = document.getElementById('mjHand'); hd.innerHTML = '';
  // 剛摸進來的牌：排序後標出來（同值取最後一張）
  let fresh = -1;
  if (dr >= 0) fresh = s.hand.you.length - 1;
  if (mjSel >= s.hand.you.length || mjTurn !== 'you') mjSel = -1;
  s.hand.you.forEach(function (t, i) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'mjTile' + (i === fresh ? ' fresh' : '') + (i === mjSel ? ' sel' : '');
    b.innerHTML = mjFace(t); b.setAttribute('aria-label', M.tileName(t) + (i === mjSel ? '（再點一次打出）' : '')); b.title = M.tileName(t); b.disabled = mjTurn !== 'you' || s.over; if (mjTurn === 'cpu') b.classList.add('wait');
    b.addEventListener('click', function () { if (mjSel === i || matchMedia('(hover: hover) and (pointer: fine)').matches) { mjSel = -1; mjPlay(i); } else { mjSel = i; mjDraw(); } });
    hd.appendChild(b);
  });
  // 電腦手牌背面與牌堆
  const cp = document.getElementById('mjCpu'); cp.textContent = '';
  const cpN = document.createElement('span'); cpN.className = 'mjCpuLbl'; cpN.textContent = '電腦 ' + s.hand.cpu.length + ' 張'; cp.appendChild(cpN);
  const backs = document.createElement('i'); backs.className = 'mjBacks';
  for (let k = 0; k < s.hand.cpu.length; k++) backs.appendChild(document.createElement('span'));
  cp.appendChild(backs);
  const wl = document.createElement('span'); wl.className = 'mjWall'; wl.textContent = '牌堆 ' + s.wall.length; cp.appendChild(wl);
  // 牌河：雙方打出的牌（小牌面），最新一張亮框
  const dEl = document.getElementById('mjDiscards'); dEl.textContent = '';
  ['cpu', 'you'].forEach(function (w) {
    const row = document.createElement('div'); row.className = 'mjRiver ' + w;
    const lb = document.createElement('b'); lb.textContent = w === 'cpu' ? '電腦' : '你'; row.appendChild(lb);
    s.discards.forEach(function (t, k) {
      if ((s.who && s.who[k]) !== w && !(!s.who && w === 'you')) return;
      const m = document.createElement('i'); m.className = 'mjMini' + (k === s.discards.length - 1 ? ' last' : ''); m.innerHTML = mjFace(t); m.title = M.tileName(t); row.appendChild(m);
    });
    dEl.appendChild(row);
    row.scrollLeft = row.scrollWidth;   // 牌河固定一行高，打出的牌多了就橫向捲動，永遠看得到最新的一張
  });
  // 桌子中央：剩下的牌堆與輪到誰的指示燈
  { const c = document.createElement('div'); c.className = 'mjMid ' + (s.over ? '' : mjTurn === 'cpu' ? 'cpu' : 'you'); c.innerHTML = '<i></i><b></b><i></i>'; c.children[1].textContent = s.wall.length; c.setAttribute('aria-label', '牌堆剩 ' + s.wall.length + ' 張'); dEl.insertBefore(c, dEl.lastChild); }
  if (s.discards.length !== mjPrevD) { mjPrevD = s.discards.length; const lt = dEl.querySelector('.mjMini.last'); if (lt) fxRestart(lt, 'mjNew'); }
  document.getElementById('mjStatus').textContent = mjTurn === 'you' ? '請出一張牌'
    : mjTurn === 'cpu' ? '電腦思考中…' : mjTurn === 'ron' ? '電腦打出 ' + M.tileName(s.last.tile) + '，要胡嗎？' : '';
  document.getElementById('mjRon').classList.toggle('hide', mjTurn !== 'ron');
  document.getElementById('mjPass').classList.toggle('hide', mjTurn !== 'ron');
  let msg = '';
  if (s.over && s.winner === 'you') msg = '你胡了！';
  else if (s.over && s.winner === 'cpu') msg = '電腦胡了';
  else if (s.over && s.draw) msg = '牌堆空了，流局';
  const mEl = document.getElementById('mjMsg');
  mEl.textContent = msg;
  if (msg !== mjLastMsg) {
    mjLastMsg = msg; mEl.classList.remove('mjWin', 'mjLose');
    if (msg) fxRestart(mEl, s.winner === 'you' ? 'mjWin' : 'mjLose');
    if (s.over) matchEnd('mj', s.winner === 'you' ? 'win' : s.winner === 'cpu' ? 'lose' : 'draw', s.winner === 'you' ? '胡牌！' : s.winner === 'cpu' ? '電腦胡牌' : '流局');
  }
  if (duel.on && duel.g === 'mj') duelSendProg();
}
function mjPlay(i) {
  const M = window.RR.Mj, s = mjS;
  if (mjTurn !== 'you' || s.over) return;
  const t = M.discard(s, 'you', i);
  if (M.canRon(s)) { M.ron(s); mjEnd(); return; }   // 電腦能胡
  mjTurn = 'cpu'; mjDraw();
  mjTimer = setTimeout(mjCpuTurn, 700);
}
function mjCpuTurn() {
  const M = window.RR.Mj, s = mjS;
  if (s.over) return;
  if (M.drawTile(s, 'cpu') == null) { mjEnd(); return; }   // 一萬的編號是 0，不能用「!」判斷牌堆空了
  if (M.winning(s.hand.cpu)) { s.over = true; s.winner = 'cpu'; mjEnd(); return; }
  M.discard(s, 'cpu', M.aiChoose(s.hand.cpu, aiLv('mj')));
  if (M.canRon(s)) { mjTurn = 'ron'; mjDraw(); return; }
  mjYouDraw();
}
function mjYouDraw() {
  const M = window.RR.Mj, s = mjS;
  if (M.drawTile(s, 'you') == null) { mjEnd(); return; }
  s.turns++;
  if (M.winning(s.hand.you)) { s.over = true; s.winner = 'you'; mjEnd(); return; }
  mjTurn = 'you'; mjDraw();
}
function mjRon() { window.RR.Mj.ron(mjS); mjEnd(); }
function mjPass() { if (mjTurn !== 'ron') return; mjYouDraw(); }

/* ---------- 固定導覽列：六個主要頁面一按就到，不必先退回上一頁 ---------- */
const TAB_SCR = { scrHub: 'home', scrMenu: 'main', scrWheel: 'wheel', scrShop: 'shop', scrGear: 'gear', scrPick: 'main' };
/** 現在在哪一頁；不該出現導覽列的時候（對局中、房間裡、小遊戲中）回傳 null */
function tabNow() {
  if (document.body.classList.contains('playing') || !$('loadVeil').classList.contains('hide')) return null;
  const vis = SCREENS.filter(function (s) { return !$(s).classList.contains('hide'); })[0]; if (!TAB_SCR[vis] || ((vis === 'scrPick' || vis === 'scrWheel') && pickFrom)) return null;
  if (!$('scrGear').classList.contains('hide')) return 'gear'; return vis === 'scrMenu' && hubCat === 'casual' ? 'casual' : TAB_SCR[vis];
}
function tabDots() {
  const p = prog(), dot = function (k, v) { const e = document.querySelector('#tabBar [data-tab="' + k + '"] .tDot'); if (e) e.classList.toggle('hide', !v); };
  dot('wheel', p.freeDay !== today()); dot('shop', FREE.some(function (f) { return !freeLeft(p, f); }));
  const n = p.done.filter(Boolean).length; $('misN').textContent = n + '/' + MISSIONS.length; $('misFill').style.transform = 'scaleX(' + n / MISSIONS.length + ')'; $('misTile').classList.toggle('all', n >= MISSIONS.length);
}
function tabSync() {
  const t = tabNow(), bar = $('tabBar'); bar.classList.toggle('hide', !t); document.body.classList.toggle('hasTab', !!t); if (!t) return;
  bar.querySelectorAll('button').forEach(function (b) { const on = b.dataset.tab === t; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }); tabDots();
}
function tabGo(k) {
  if (wheelBusy || k === tabNow()) return; $('moreMenu').classList.add('hide'); $('scrGear').classList.add('hide'); pickFrom = null;
  if (k === 'home') { hubCat = null; show('scrHub'); } else if (k === 'main' || k === 'casual') hubEnter(k); else if (k === 'gear') $('gearOpen').click(); else if (k === 'wheel') $('wheelOpen').click(); else { show('scrShop'); shopDraw(); }
}
function tabInit() {
  $('tabBar').addEventListener('click', function (e) { const b = e.target.closest('button'); if (b) tabGo(b.dataset.tab); });
  $('misTile').addEventListener('click', function () { $('misBtn').click(); }); $('quickGo').addEventListener('click', function () { playNow(quickMode()); });
  let q = 0; const ob = new MutationObserver(function () { if (!q) q = requestAnimationFrame(function () { q = 0; tabSync(); }); });
  SCREENS.concat(['scrGear', 'loadVeil']).forEach(function (s) { const e = $(s); if (e) ob.observe(e, { attributes: true, attributeFilter: ['class'] }); }); ob.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  setInterval(function () { if (!document.hidden && document.body.classList.contains('hasTab')) tabDots(); }, 20000); tabSync();
}
/** 首頁的大按鈕：上次玩的，沒玩過就是單人拾荒 */
function quickMode() { return recentGet()[0] || 'solo'; }
function playNow(m) { const cat = HUB_CATS.main.indexOf(m) >= 0 ? 'main' : 'casual'; lsSet('rr_mode', m); hubEnter(cat); $('goBtn').click(); if (miniVisible()) miniHome = 'hub'; }
const HUB_CATS = { main: ['coop', 'solo', 'hunt', 'td', 'br', 'escape', 'relic'], casual: ['ar', 'card', 'race', 'chess', 'xq', 'rummi', 'gomoku', 'bj', 'g2048', 'orb', 'mj', 'c4', 'flight', 'pachi', 'kangle', 'plat', 'marble', 'whack', 'mine'] };
let hubCat = null;
let miniHome = null;   // 從大廳「最近玩過」直接開的小遊戲：按返回回到大廳，不是休閒選單
// 休閒大廳中間的預覽卡：選中遊戲的圖示放大＋名稱，底色依遊戲類型
const CAS_COL = { whack: '#6b4a2b', mine: '#4f5a2b', ar: '#2b6f5f', card: '#5a2b6f', race: '#8a2b2b', chess: '#3a3f46', xq: '#7a3a1e', rummi: '#2b4f8a', gomoku: '#6b5a2b', bj: '#1f5a3a', g2048: '#8a6a1e', orb: '#5a2b8a', mj: '#1f5a4a', c4: '#2b3f8a', flight: '#2b6a8a', pachi: '#8a2b5a', kangle: '#5a3a1e', plat: '#2b7a3a', marble: '#3a2b8a' };
// 選到的模式卡片（休閒大廳還有大預覽框）反覆播放該模式的玩法小動畫
// 大廳：本週主打模式的卡片加上 ×1.5 標記（回收任務的卡片是「單人拾荒」）
function featMark() {
  const fm = featMode(), key = fm === 'coop' ? 'solo' : fm;
  document.querySelectorAll('#modeStrip .mcard').forEach(function (c) { c.classList.toggle('feat', c.dataset.mode === key); });
}
function modePrevPlay(m) { if (RR.ModePrev) RR.ModePrev.draw(m); }
// 主畫面「最近玩過」：記住最近 4 個從大廳開始的模式，一點就直接開
function recentGet() { try { const a = JSON.parse(ls('rr_recent') || '[]'); return Array.isArray(a) ? a.filter(function (m) { return LOBBY_MODE[m]; }) : []; } catch (e) { return []; } }
function recentAdd(m) { const a = recentGet().filter(function (x) { return x !== m; }); a.unshift(m); lsSet('rr_recent', JSON.stringify(a.slice(0, 4))); }
function hubRecentDraw() {
  const box = $('hubRecent'), row = $('hubRecentRow'); if (!box) return;
  const q = quickMode(), src = HUB_CATS.main.indexOf(q) >= 0 ? 'img/mode-' + q + '.webp' : 'img/cas-' + q + '-s.webp';
  $('qgS').textContent = recentGet().length ? '繼續玩' : '馬上開玩'; $('qgN').textContent = LOBBY_MODE[q]; if ($('qgImg').getAttribute('src') !== src) $('qgImg').src = src;
  const a = recentGet().slice(1); box.classList.toggle('hide', !a.length); row.textContent = '';
  a.forEach(function (m) {
    const card = $('modeStrip').querySelector('.mcard[data-mode="' + m + '"]'), ic = card && card.querySelector('svg');
    const b = document.createElement('button'); b.type = 'button'; b.className = 'hrChip'; b.style.setProperty('--cp', CAS_COL[m] || ({ coop: '#7a5f12', solo: '#3a4a5a', hunt: '#7a2b2b', td: '#2b4a7a', br: '#5a3a2b' })[m] || '#3a3f46');
    const i = document.createElement('i'); if (ic) i.appendChild(ic.cloneNode(true)); b.appendChild(i);
    const t = document.createElement('span'); t.textContent = LOBBY_MODE[m]; b.appendChild(t);
    b.setAttribute('aria-label', '再玩一次：' + LOBBY_MODE[m]);
    b.addEventListener('click', function () { playNow(m); });
    row.appendChild(b);
  });
}
/* 主線與休閒各自記住上次選的模式：從主線回到休閒，仍停在上次玩的那個休閒遊戲（和它所在的那一頁） */
function hubEnter(cat) {
  hubCat = cat;
  if (HUB_CATS[cat].indexOf(selMode()) < 0) { const last = ls('rr_mode_' + cat); lsSet('rr_mode', HUB_CATS[cat].indexOf(last) >= 0 ? last : HUB_CATS[cat][0]); }
  show('scrMenu'); refreshLobby();
  if (cat === 'casual') requestAnimationFrame(function () {
    const m = selMode(), pi = CAS_PAGES.findIndex(function (p) { return p.m.indexOf(m) >= 0; }), strip = $('modeStrip');
    if (pi > 0) strip.scrollTo({ left: pi * strip.clientWidth, behavior: 'instant' });
  });
}
// 大廳：選模式（卡片只選取）、開始鍵顯示模式與地圖、中間的角色
const LOBBY_MODE = { relic: '奪寶', escape: '逃離出口', whack: '打地鼠', mine: '廢墟掃雷', bj: '21點', g2048: '方塊合併', orb: '轉珠', mj: '麻將', coop: '組隊回收', solo: '單人拾荒', hunt: '清剿行動', td: '死守回收車', br: '廢墟生存戰', ar: 'AR 實境', card: '怪物卡牌', race: '賽車', chess: '國際象棋', xq: '中國象棋', rummi: '德國麻將', gomoku: '五子棋', c4: '四子連珠', flight: '飛行棋', pachi: '彈珠台', kangle: '康樂球', plat: '跳關', marble: '彈珠' };
function selMode() { let m = ls('rr_mode') || 'solo'; if (m === 'coop') m = 'solo'; if (LOBBY_MODE[m]) return m; return hubCat && HUB_CATS[hubCat] ? HUB_CATS[hubCat][0] : 'solo'; }   // 組隊回收已移到「建立房間」，大廳預設單人   // 休閒分類下退回該分類第一個模式，不跳回組隊
// 休閒模式的玩法說明（點大廳的「玩法說明」看）
const CAS_HELP = {
  relic: '時限內搶到指定座數的獎盃（按住 E 3 秒，每搶一座下一座換地點）。越後面的關時間越少、要搶越多座。',
  whack: '打中得分，連打加分。\n30 秒內 15 分過關；別打到炸彈。',
  mine: '數字＝周圍 8 格的雷數。\n長按插旗，把沒雷的格子全翻開就贏。',
  ar: '用手機鏡頭找怪物，丟網抓住牠；\n或在眼前的迷宮撿 3 個零件找出口。',
  card: '同色或同數字就能出，先出完手牌的人贏。',
  race: '選賽道和車，跑完 3 圈。\n氮氣加速，撿道具干擾對手。',
  marble: '拖曳瞄準，放開發射。\n撐過 15 回合過關，怪物碰到底就輸。',
  plat: '收集 12 個齒輪，打開終點的門。\n按住跳得更高，衝刺能撞碎石牆。',
  chess: '點棋子再點目標格，將死對方就贏。\n可和電腦下、同機兩人或線上對戰。',
  xq: '點棋子再點目標點，將死對方就贏。\n可和電腦下、同機兩人或線上對戰。',
  rummi: '排出順子或同數字的組合，先出完手牌獲勝。',
  bj: '點數比莊家接近 21 就贏，超過就爆。',
  mj: '湊成 4 組加 1 對就胡，先胡者獲勝。',
  orb: '拖動珠子交換，3 顆以上消除。\n步數內消到目標數就過關。',
  g2048: '滑動合併相同的數字，越大分數越高。',
  gomoku: '先連成五子就贏。\n可和電腦下、同機兩人或線上對戰。',
  c4: '棋子會落到最下面，先連成四子就贏。\n可和電腦下、同機兩人或線上對戰。',
  flight: '擲到 6 才能起飛，踩到對手送他回家。\n先走到終點的人贏。',
  pachi: '往想去的方向拉，放開發射。\n落進中間的袋子分數最高。',
  kangle: '往後拉再放開，把自己顏色的棋子打進洞。\n可和電腦打、同機兩人或線上對戰。',
};
// 自訂房：共用的選遊戲面板；有線上房間的遊戲直接建房，其餘先說明
const ROOM_GAMES = {
  gomoku: { open: function () { gmOpen(); }, host: function () { duoHostCreate('gm'); } },
  c4: { open: function () { c4Open(); }, host: function () { duoHostCreate('c4'); } },
  chess: { open: function () { chessOpen(); }, host: function () { chessHostCreate(); } },
  xq: { open: function () { xqOpen(); }, host: function () { duoHostCreate('xq'); } },
  flight: { open: function () { flOpen(); }, host: function () { duoHostCreate('fl'); } },
  kangle: { open: function () { kgOpen(); }, host: function () { duoHostCreate('kg'); } },
  pachi: { open: function () { pcOpen(); }, host: function () { pcSeenSeq = -1; duoHostCreate('pc'); } },
  rummi: { open: function () { rmOpen(); }, host: function () { duoHostCreate('rm'); } }
};
function roomOpen() {
  const list = $('roomList'); list.textContent = '';
  HUB_CATS.casual.forEach(function (m) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn';
    b.textContent = LOBBY_MODE[m] + (ROOM_GAMES[m] ? '' : '（暫不支援）');
    b.addEventListener('click', function () { roomPick(m); });
    list.appendChild(b);
  });
  $('roomNote').textContent = '選一個遊戲建立線上房間，把代碼給朋友就能一起玩。';
  $('roomM').classList.remove('hide');
}
function roomPick(m) {
  const g = ROOM_GAMES[m];
  if (!g) { $('roomNote').textContent = LOBBY_MODE[m] + ' 還沒有線上房間，目前可以先同機玩。'; return; }
  $('roomM').classList.add('hide');
  g.open(); g.host();
}
let casHelpFromSet = false;
function casSetOpen() {
  $('casSfx').value = $('setSfx').value; $('casMusic').value = $('setMusic').value; $('casFps').checked = ls('rr_fps') === '1';
  $('casSetM').classList.remove('hide');
}
// 休閒模式：遊戲分成三頁並排，可左右滑動切換頁面
const CAS_PAGES = [
  { n: '賽車・動作', m: ['race', 'ar', 'plat', 'marble', 'pachi', 'kangle'] },
  { n: '卡牌・益智', m: ['card', 'mj', 'bj', 'rummi', 'g2048', 'orb', 'mine'] },
  { n: '棋盤・反應', m: ['chess', 'xq', 'gomoku', 'c4', 'flight', 'whack'] }
];
let casOrig = null;   // 所有模式卡的原始順序（離開休閒模式時還原）
function casPagesSync() {
  const strip = $('modeStrip');
  if (!casOrig) casOrig = Array.prototype.slice.call(strip.querySelectorAll('.mcard'));
  const paged = strip.classList.contains('casPaged');
  if (hubCat !== 'casual') {
    if (paged) { strip.classList.remove('casPaged'); strip.textContent = ''; casOrig.forEach(function (c) { strip.appendChild(c); }); }
    return;
  }
  if (paged) return;
  strip.classList.add('casPaged'); strip.textContent = '';
  const placed = [];
  CAS_PAGES.forEach(function (p, i) {
    const pg = document.createElement('section'); pg.className = 'casPage'; pg.setAttribute('aria-label', p.n);
    const hd = document.createElement('div'); hd.className = 'casPageHd';
    const arrow = function (txt, d) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'casArrow'; b.textContent = txt;
      b.setAttribute('aria-label', d < 0 ? '上一頁' : '下一頁');
      b.addEventListener('click', function () { strip.scrollTo({ left: Math.max(0, Math.min(CAS_PAGES.length - 1, i + d)) * strip.clientWidth, behavior: 'smooth' }); });
      return b;
    };
    const lab = document.createElement('span'); lab.textContent = p.n + '　' + (i + 1) + ' / ' + CAS_PAGES.length;
    hd.appendChild(arrow('‹', -1)); hd.appendChild(lab); hd.appendChild(arrow('›', 1));
    const grid = document.createElement('div'); grid.className = 'casGrid';
    p.m.forEach(function (mode) { const c = casOrig.find(function (x) { return x.dataset.mode === mode; }); if (c) { grid.appendChild(c); placed.push(c); } });
    pg.appendChild(hd); pg.appendChild(grid); strip.appendChild(pg);
  });
  casOrig.forEach(function (c) { if (placed.indexOf(c) < 0) strip.appendChild(c); });   // 主玩法卡保留在列內（隱藏）
}
function refreshLobby() {
  featMark();
  { const m0 = selMode(); lsSet('rr_mode_' + (HUB_CATS.main.indexOf(m0) >= 0 ? 'main' : 'casual'), m0); }
  const m = selMode();
  $('scrMenu').classList.toggle('casualLobby', hubCat === 'casual');
  if (RR.MiniBg && !$('scrMenu').classList.contains('hide')) RR.MiniBg.screen('scrMenu');   // 休閒大廳用會動的背景，主玩法大廳維持廢墟   // 休閒模式：隱藏主玩法的角色、抽獎、市集等
  casPagesSync();
  Array.prototype.forEach.call($('modeStrip').querySelectorAll('.mcard'), function (b) { const on = b.dataset.mode === m; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  modePrevPlay(m);
  Array.prototype.forEach.call($('modeStrip').querySelectorAll('.mcard'), function (b) { b.classList.toggle('hide', !!hubCat && HUB_CATS[hubCat].indexOf(b.dataset.mode) < 0); });
  $('optChip').classList.toggle('hide', m !== 'coop');
  $('casHelp').classList.add('hide');   // 玩法說明直接顯示在下方，不用再點按鈕
  { const ci = $('casInline'); ci.classList.toggle('hide', hubCat !== 'casual');
    if (hubCat === 'casual') { ci.textContent = ''; const t = document.createElement('b'); t.textContent = LOBBY_MODE[m]; const d = document.createElement('span'); d.textContent = CAS_HELP[m] || '這個模式的說明還沒寫好。'; ci.appendChild(t); ci.appendChild(d); { const row = mk('div', 'dailyRow', ''); row.appendChild(dailyChip()); const sb = mk('button', 'statChip', '我的戰績'); sb.type = 'button'; sb.addEventListener('click', function () { miniStatsOpen(); }); row.appendChild(sb); ci.appendChild(row); } } }
  $('roomOpen').classList.add('hide');   // 休閒模式不放多人房（兩人對弈在各自頁面建房）
  optNameSet();
  $('startMode').textContent = LOBBY_MODE[m] + (m === 'coop' ? '：建立房間' : '');
  $('mapName').textContent = m === 'card' ? cardOptsText() : m === 'br' && !(W.MAPS[myMap()] || W.MAPS[0]).theme.open ? '戶外隨機' : (W.MAPS[myMap()] || W.MAPS[0]).name;
  $('mapChip').querySelector('span').textContent = m === 'card' ? '玩法' : '地圖';
  $('mapChip').classList.toggle('hide', hubCat === 'casual' && m !== 'card');   // 休閒模式不選地圖
  $('mapChip').classList.toggle('dim', m === 'ar');   // AR 不用選地圖；卡牌模式這格改成選玩法
  const look = myLook();
  $('lbName').textContent = W.CHARS[look.c] + '　' + (W.GUNS[look.gun] || W.GUNS[0]).name;
  { const bd = String(prog().arBuddy || '').split(':'); Game.preview($('lobbyChar'), look.c, look.w, look.h, look.o, look.pet, true, bd.length === 2 ? [bd[0] | 0, bd[1] | 0] : null); }
}
/* ---------- 段位與地圖輪換 ---------- */
const PTIERS = [
  { n: '新秀', min: 0 }, { n: '專家', min: 1000 }, { n: '達人', min: 2000 }, { n: '菁英', min: 3000 },
  { n: '大師', min: 4500 }, { n: '宗師', min: 6000 }, { n: '傳奇', min: 8000 }
];
function ptierOf(s) { let i = 0; for (let k = 0; k < PTIERS.length; k++) if ((s | 0) >= PTIERS[k].min) i = k; return i; }
/** 卡牌、AR 的金幣也計入本週段位積分（與普通模式共用同一個段位） */
function addWeekPts(p, n) { const w = RR.Cloud.weekId(); if (p.wk !== w) { p.wk = w; p.wpts = 0; } p.wpts = (p.wpts | 0) + Math.round(n | 0); }
function myWeekPts() { const p = prog(); return p.wk === RR.Cloud.weekId() ? (p.wpts | 0) : 0; }
/** 本週輪換地圖：依週次固定抽 6 張，全部玩家一致 */
function rotMaps() {
  const N = W.RUIN_N, want = Math.min(6, N), out = [];
  let s = (RR.Cloud.weekId() * 9301 + 49297) % 233280;
  while (out.length < want) { s = (s * 9301 + 49297) % 233280; const i = Math.floor(s / 233280 * N); if (out.indexOf(i) < 0) out.push(i); }
  return out;
}
function openTierInfo() {
  const b = $('tierBody'), C = RR.Cloud, N = W.RUIN_N; b.textContent = '';
  const row = function (name, min, now) { const r = mk('div', 'srow' + (now ? ' me' : '')); r.appendChild(mk('span', 'nm', name)); r.appendChild(mk('span', 'sc', min + ' 分起')); b.appendChild(r); };
  b.appendChild(mk('div', 'sec', '拾荒團段位（本週積分）'));
  C.TIERS.forEach(function (t) { row(t.n, t.min, false); });
  b.appendChild(mk('p', 'note', '每局金幣累積成拾荒團本週積分，每週一重算，歷史最高段位會保留。'));
  b.appendChild(mk('div', 'sec', '個人段位（本週積分）'));
  const mine = myWeekPts(), now = ptierOf(mine);
  PTIERS.forEach(function (t, i) { row(t.n, t.min, i === now); });
  b.appendChild(mk('p', 'note', '你目前：' + PTIERS[now].n + '（本週 ' + mine + ' 分）。每局金幣累積成本週積分，每週一重算。'));
  b.appendChild(mk('div', 'sec', '地圖輪換'));
  b.appendChild(mk('p', 'note', '通用池：全部 ' + N + ' 張地圖隨時可選。'));
  b.appendChild(mk('p', 'note', '本週輪換（' + rotMaps().length + ' 張）：' + rotMaps().map(function (i) { return W.MAPS[i].name; }).join('、') + '。在輪換地圖上的對局，段位積分 +20%，金幣不變。每週一換。'));
  $('scrTier').classList.remove('hide');
}
function renderMapGrid() {
  const g = $('mapGrid'), cur = myMap(), rot = rotMaps(); g.textContent = '';
  W.MAPS.slice(0, W.RUIN_N).forEach(function (mp, i) {
    const T = mp.theme, b = document.createElement('button'); b.type = 'button'; b.className = 'mapCard' + (i === cur ? ' on' : '');
    // 縮圖直接畫出地圖的格子：牆、地板、出生點（綠）、怪物點（紅）
    const cv = document.createElement('canvas'); cv.className = 'mapPrev'; cv.width = mp.rows[0].length * 4; cv.height = mp.rows.length * 4;
    const x = cv.getContext('2d');
    mp.rows.forEach(function (row, r) { for (let c = 0; c < row.length; c++) { const ch = row[c]; x.fillStyle = ch === '#' ? T.wall : ch === 'S' ? '#5fd17a' : ch === 'M' ? '#e0503a' : T.floor; x.fillRect(c * 4, r * 4, 4, 4); } });
    const im = new Image(400, 250); im.className = 'mapShot'; im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.src = 'img/map-' + i + '.webp'; b.appendChild(im); b.appendChild(cv);
    if (rot.indexOf(i) >= 0) { const wk = document.createElement('i'); wk.className = 'mapWk'; wk.textContent = '本週'; b.appendChild(wk); }
    const nm = document.createElement('b'); nm.textContent = mp.name; b.appendChild(nm); b.setAttribute('aria-label', mp.name + (T.open ? '，開放場景' : '，室內') + (i === cur ? '，已選' : ''));
    b.addEventListener('click', function () {
      lsSet('rr_map', String(i)); Game.showMap(i);
      g.querySelectorAll('.mapCard').forEach(function (q) { q.classList.toggle('on', q === b); });
      b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    });
    g.appendChild(b);
  });
}
function shareUrl(code) { return location.origin + location.pathname + '?room=' + code; }
function showLobby(code) {
  if (code || Net.code()) $('roomCode').textContent = code || Net.code();
  const host = S.mode === 'host';
  $('startBtn').classList.toggle('hide', !host);
  $('waitHost').classList.toggle('hide', host);
  $('shareLink').classList.add('hide');
  $('micNote').textContent = Voice.hasMic() ? '' : '沒有麥克風，只能聽';
  renderLobby(); tickLobby();
  if (S.mode !== 'solo') RR.Cloud.setRoom(code || Net.code());
  show('scrLobby');
}
// 房間：四個位置（角色半身像、名字、房主皇冠），空位點了就邀請朋友
const rmTh = {};
function rmThumb(c, img) {
  if (rmTh[c]) { img.src = rmTh[c]; return; }
  let n = 0; (function go() {
    if (rmTh[c]) { img.src = rmTh[c]; return; }
    if (!Game.thumbs || !Game.thumbs('char', [c], function (i, u) { rmTh[c] = u; img.src = u; })) if (n++ < 20) setTimeout(go, 500);
  })();
}
const RM_IC = {
  crown: '<path d="M4 18h16M4.5 15 3 7l5 3.500L12 5l4 5.500L21 7l-1.5 8z"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.500V21"/>', micOff: '<path d="M9 5.500a3 3 0 0 1 6 .5v5M9 9v2a3 3 0 0 0 4.5 2.600M5.5 11a6.5 6.5 0 0 0 10 5.500M12 17.500V21M4 4l16 16"/>',
  coop: '<path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8"/>', hunt: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>', td: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  br: '<path d="M5 4l12 12M19 4L7 16M4 15l5 5M20 15l-5 5"/>', escape: '<path d="M13 4h6v16h-6M4 12h10M10 8l4 4-4 4"/>', relic: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v3M8 20h8"/>', race: '<path d="M5 21V4M5 5h14l-3 4 3 4H5"/>',
  map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>', dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 8.500h.01M15.5 8.500h.01M12 12h.01M8.5 15.500h.01M15.5 15.500h.01"/>',
  base: '<path d="M2 7h12v9H2zM14 10h4l3 3v3h-7M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/>', pvp: '<path d="M5 4l12 12M19 4L7 16M4 15l5 5M20 15l-5 5"/>', peace: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.600A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>'
};
function rmSvg(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + RM_IC[k] + '</svg>'; }
function renderLobby(code) {
  if (code) $('roomCode').textContent = code;
  const el = $('lobbyList'), was = {}; Array.prototype.forEach.call(el.children, function (r) { if (r.dataset.id) was[r.dataset.id] = 1; }); el.textContent = '';
  for (let i = 0; i < Math.max(4, S.roster.length); i++) {
    const p = S.roster[i], row = document.createElement(p ? 'div' : 'button');
    if (!p) {
      row.type = 'button'; row.className = 'seat free'; row.innerHTML = rmSvg('plus'); row.setAttribute('aria-label', '邀請朋友'); row.addEventListener('click', invPickOpen); el.appendChild(row); continue;
    }
    row.className = 'seat' + (p.id === S.myId ? ' me' : '') + (was[p.id] ? '' : ' in'); row.dataset.id = p.id; row.style.setProperty('--c', CSSCOL[p.slot % 4]);
    const im = new Image(); im.alt = ''; rmThumb(p.c | 0, im); row.appendChild(im);
    if (p.id === S.hostId) { const h = document.createElement('i'); h.className = 'host'; h.setAttribute('role', 'img'); h.setAttribute('aria-label', '房主'); h.innerHTML = rmSvg('crown'); row.appendChild(h); }
    const nm = document.createElement('span'); nm.textContent = p.name; row.appendChild(nm); el.appendChild(row);
  }
}
const rmKey = {};
function rmTile(id, icon, big, small, off) {
  const k = icon + big + small + off; if (rmKey[id] === k) return; const first = !rmKey[id]; rmKey[id] = k;
  const b = $(id); b.innerHTML = rmSvg(icon) + '<b></b>'; b.lastChild.textContent = big; b.setAttribute('aria-label', small + '：' + big); b.classList.toggle('off', !!off);
  if (!first) { b.classList.remove('chg'); void b.offsetWidth; b.classList.add('chg'); }
}
function tickLobby() {
  const rows = $('lobbyList').children;
  for (let i = 0; i < rows.length; i++) {
    const id = rows[i].dataset.id; if (!id) continue;
    const talking = id === S.myId ? Voice.level() > 0.035 : !!((S.flags[id] || 0) & 2);
    rows[i].classList.toggle('spk', talking);
  }
  const b = $('lobbyMic'), on = Voice.hasMic() && !Voice.isMuted(), mk = on ? 'mic' : 'micOff';
  if (b.dataset.k !== mk) { b.dataset.k = mk; b.innerHTML = rmSvg(mk); b.setAttribute('aria-label', on ? '麥克風開著，點一下關閉' : '麥克風關著，點一下打開'); }
  b.classList.toggle('off', !on);
  $('scrLobby').classList.toggle('guest', S.mode !== 'host');
  const gm = S.gmode || 'coop', rnd = gm !== 'race' && (S.mode === 'host' ? randMapOn() : S.randMap);
  rmTile('modeBtn', RM_IC[gm] ? gm : 'coop', { coop: '回收', hunt: '清剿', td: '死守', br: '生存戰', escape: '逃離', relic: '奪寶', race: '賽車' }[gm] || '回收', '模式');
  rmTile('mapBtn', rnd ? 'dice' : 'map', rnd ? '隨機' : W.MAPS[S.map || 0].name, '地圖');
  const mb = $('mapBtn'), ms = rnd ? '' : 'url("' + new URL('img/map-' + (S.map || 0) + '.webp', document.baseURI).href + '")'; if (mb.dataset.s !== ms) { mb.dataset.s = ms; mb.style.setProperty('--ms', ms || 'none'); mb.classList.toggle('hasShot', !!ms); }
  rmTile('baseBtn', 'base', W.BASE_STYLES[S.base | 0].n.replace(/（.*?）/g, ''), '基地');
  rmTile('pvpBtn', S.pvp ? 'pvp' : 'peace', S.pvp ? '會誤傷' : '不誤傷', '隊友互相傷害', !S.pvp);
}
// 新手教學：第一次開始遊戲時出現，之後可從「設定與說明」重看
const TUT = [
  ['目標', '在時間內把廢料帶回金色回收車，賺到當天的目標金額。上方的進度條滿了就過關。'],
  ['撿與賣', '走近發亮的廢料就會撿起來，背包容量依等級提升（Lv10 起每 10 等多 1 格）。走回回收車會自動賣掉。跟著畫面上方的箭頭就能找到回收車。'],
  ['怪物', '怪物看得到你，也聽得到跑步聲。聽到心跳聲變快就代表牠在附近。背包滿時牠會被引過來。'],
  ['保命工具', '「技」是角色技能、「煙」是煙霧彈（躲進煙裡怪物看不到你），按鈕上的數字是冷卻秒數。隊友倒地時按住「救」。']
];
let tutI = 0;
function tutShow(i) {
  tutI = i; $('tutN').textContent = (i + 1) + ' / ' + TUT.length; $('tutTitle').textContent = TUT[i][0];
  const gm = S.sim ? S.sim.mode : S.gmode, goal = { escape: '跟著金色光柱找到出口，時限內讓一半以上的人逃出去。逃出去的人就安全了。', relic: '找到地圖上的獎盃，站在旁邊按住 E 3 秒搶走。時限內搶到指定座數就過關。', hunt: '用槍擊倒足夠數量的怪物就過關。', td: '守住回收車，開槍打怪、花錢蓋砲塔。' };
  $('tutText').textContent = i === 0 && goal[gm] ? goal[gm] : TUT[i][1];   // 第一步依模式說明目標
  $('tutNext').textContent = i === TUT.length - 1 ? '開始' : '下一步'; $('tut').classList.remove('hide');
}
function tutDone() { $('tut').classList.add('hide'); lsSet('rr_tut', '1'); }
/* ---------- 成就、每日登入、雲端成績 ---------- */
const ACH = [
  ['first', '初次出勤', '完成第一局', function (t) { return t.games >= 1; }, 20],
  ['win1', '第一桶金', '第一次過關', function (t) { return t.wins >= 1; }, 30],
  ['day5', '老練回收員', '回收任務通過第 5 天', function (t) { return t.coop >= 5; }, 100],
  ['day10', '廢墟傳說', '回收任務通過第 10 天', function (t) { return t.coop >= 10; }, 300],
  ['hunt3', '獵人', '清剿行動通過第 3 關', function (t) { return t.hunt >= 3; }, 100],
  ['td3', '守門員', '死守回收車通過第 3 關', function (t) { return t.td >= 3; }, 100],
  ['br1', '最後生還者', '廢墟生存戰拿到第 1 名', function (t) { return t.brWins >= 1; }, 150],
  ['mk50', '清道夫', '累計擊倒 50 隻怪物', function (t) { return t.mk >= 50; }, 150],
  ['g20', '常客', '玩滿 20 局', function (t) { return t.games >= 20; }, 200],
  ['rich', '小富翁', '同時持有 1000 金幣', function (t, p) { return p.coins >= 1000; }, 100],
  ['mk10', '新手獵手', '累計擊倒 10 隻怪物', function (t) { return t.mk >= 10; }, 50],
  ['mk200', '獵怪大師', '累計擊倒 200 隻怪物', function (t) { return t.mk >= 200; }, 400],
  ['wins10', '常勝軍', '累計過關 10 次', function (t) { return t.wins >= 10; }, 150],
  ['wins50', '過關達人', '累計過關 50 次', function (t) { return t.wins >= 50; }, 300],
  ['g50', '老鳥', '玩滿 50 局', function (t) { return t.games >= 50; }, 300],
  ['g100', '鐵人', '玩滿 100 局', function (t) { return t.games >= 100; }, 500],
  ['coop20', '回收大師', '回收任務通過第 20 天', function (t) { return t.coop >= 20; }, 500],
  ['hunt10', '清剿專家', '清剿行動通過第 10 關', function (t) { return t.hunt >= 10; }, 300],
  ['td10', '死守大師', '死守回收車通過第 10 關', function (t) { return t.td >= 10; }, 300],
  ['br3', '廢墟生存戰常客', '廢墟生存戰拿到第 1 名 3 次', function (t) { return t.brWins >= 3; }, 300],
  ['rich300', '小有積蓄', '同時持有 300 金幣', function (t, p) { return p.coins >= 300; }, 40],
  ['rich5000', '大富豪', '同時持有 5000 金幣', function (t, p) { return p.coins >= 5000; }, 300],
  ['wins3', '穩定輸出', '累計過關 3 次', function (t) { return t.wins >= 3; }, 60],
  ['mk500', '殺戮機器', '累計擊倒 500 隻怪物', function (t) { return t.mk >= 500; }, 600],
  ['mk1000', '屠怪王', '累計擊倒 1000 隻怪物', function (t) { return t.mk >= 1000; }, 800],
  ['wins100', '百戰百勝', '累計過關 100 次', function (t) { return t.wins >= 100; }, 800],
  ['g200', '資深員工', '玩滿 200 局', function (t) { return t.games >= 200; }, 1000],
  ['coop30', '廢墟長老', '回收任務通過第 30 天', function (t) { return t.coop >= 30; }, 800],
  ['hunt20', '清剿老手', '清剿行動通過第 20 關', function (t) { return t.hunt >= 20; }, 500],
  ['td20', '城牆守護者', '死守回收車通過第 20 關', function (t) { return t.td >= 20; }, 500],
  ['br10', '逃殺之王', '廢墟生存戰拿到第 1 名 10 次', function (t) { return t.brWins >= 10; }, 800],
  ['rich10000', '億萬富翁', '同時持有 10000 金幣', function (t, p) { return p.coins >= 10000; }, 800],
  ['esc1', '逃生專家', '逃離出口成功 1 次', function (t) { return (t.esc | 0) >= 1; }, 100],
  ['esc10', '逃脫大師', '逃離出口成功 10 次', function (t) { return (t.esc | 0) >= 10; }, 300],
  ['rel1', '尋寶人', '奪寶成功 1 次', function (t) { return (t.rel | 0) >= 1; }, 100],
  ['rel10', '奪寶王', '奪寶成功 10 次', function (t) { return (t.rel | 0) >= 10; }, 300]
];
// 任務進度：每個成就的（統計欄位, 目標數）；金幣看目前持有量。列表上會顯示「目前 / 目標」
const ACH_GOAL = { first: ['games', 1], win1: ['wins', 1], day5: ['coop', 5], day10: ['coop', 10], hunt3: ['hunt', 3], td3: ['td', 3], br1: ['brWins', 1], mk50: ['mk', 50], g20: ['games', 20], rich: ['coins', 1000], mk10: ['mk', 10], mk200: ['mk', 200], wins10: ['wins', 10], wins50: ['wins', 50], g50: ['games', 50], g100: ['games', 100], coop20: ['coop', 20], hunt10: ['hunt', 10], td10: ['td', 10], br3: ['brWins', 3], rich300: ['coins', 300], rich5000: ['coins', 5000], wins3: ['wins', 3], mk500: ['mk', 500], mk1000: ['mk', 1000], wins100: ['wins', 100], g200: ['games', 200], coop30: ['coop', 30], hunt20: ['hunt', 20], td20: ['td', 20], br10: ['brWins', 10], rich10000: ['coins', 10000] , esc1: ['esc', 1], esc10: ['esc', 10], rel1: ['rel', 1], rel10: ['rel', 10] };
function achProgress(a, p) {
  const g = ACH_GOAL[a[0]]; if (!g) return null;
  const cur = g[0] === 'coins' ? (p.coins | 0) : ((p.st && p.st[g[0]]) | 0);
  return [Math.min(cur, g[1]), g[1]];
}
function dayStr(off) { const d = new Date(Date.now() + (off || 0) * 864e5); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
/** 一局結束：更新統計、解鎖成就、回報排行榜與拾荒團。回傳要加在結算畫面的文字。 */
/* ---------- 歷史戰績 ----------
 * 每局結束記一筆（本機與雲端都只留最近 30 場；登入雲端時存到 users/{uid}/matches，換裝置也看得到，別人點你的頭像也看得到） */
function saveMatch(rec) {
  let a = []; try { a = JSON.parse(ls('rr_hist') || '[]'); } catch (e) {}
  if (!Array.isArray(a)) a = []; a.unshift(rec); lsSet('rr_hist', JSON.stringify(a.slice(0, 30)));
  if (RR.Cloud && RR.Cloud.ready()) RR.Cloud.addMatch(rec);
}
let stRows = [], stMode = 'all', stUid = null, stSeq = 0;
/** 本機與雲端戰績合併，依時間排序，只留 30 場 */
function mergeRows(a, b) {
  const seen = {}, out = [];
  a.concat(b).forEach(function (r) { if (r && !seen[r.t]) { seen[r.t] = 1; out.push(r); } });
  out.sort(function (x, y) { return (y.t || 0) - (x.t || 0); });
  return out.slice(0, 30);
}
/** 打開戰績：uid 省略＝自己 */
function statsOpen(uid, name) {
  const C = RR.Cloud, mine = !uid || (C && uid === C.uid()), seq = ++stSeq;
  stUid = mine ? null : uid; stMode = 'all';
  $('scrStats').classList.remove('hide'); $('stAva').classList.toggle('hide', !mine);
  $('stHead').textContent = ''; $('stSum').textContent = ''; $('stList').textContent = '';
  if (mine) {
    let a = []; try { a = JSON.parse(ls('rr_hist') || '[]'); } catch (e) {}
    const p = prog();
    stHeadDraw({ name: myName(), lv: levelOf(p.xp), clanTag: C && C.me() ? C.me().clanTag : '', code: C && C.me() ? C.me().code : '', bio: p.bio, st: p.st, ach: p.ach, days: p.pdays, since: p.since }, true);
    const local = Array.isArray(a) ? a : [];
    stRows = local; stDraw();
    // 先顯示本機，再拿雲端的戰績合併（換裝置玩的場次也會出現）
    if (C && C.ready()) C.playerStats(C.uid(), function (err, d) {
      if (seq !== stSeq || err) return;
      stRows = mergeRows(d.rows, local); stDraw();
    });
    return;
  }
  stHeadDraw({ name: name || '玩家' }, false);
  $('stList').appendChild(mk('p', 'ccEmpty', '讀取中…'));
  C.playerStats(uid, function (err, d) {
    if (seq !== stSeq) return;
    if (err) { $('stList').textContent = ''; $('stList').appendChild(mk('p', 'ccEmpty', C.message(err))); return; }
    stHeadDraw(Object.assign({ name: name || '玩家' }, d.prof || {}), false);
    stRows = d.rows; stDraw();
  });
}
function stHeadDraw(pf, mine) {
  const h = $('stHead'); h.textContent = '';
  const av = mk('span', 'ccAv stAv', (pf.name || '?').charAt(0));
  const img = mine ? ls('rr_avatar_img') : (pf.avImg || '');
  if (img) { av.textContent = ''; av.style.background = 'center / cover no-repeat url(' + img + ')'; } else av.style.background = (mine ? ls('rr_avatar') : pf.av) || '#f0c040';
  const tx = mk('div', 'stWho'); tx.appendChild(mk('b', null, (pf.name || '玩家') + (mine ? '（你）' : '')));
  tx.appendChild(mk('span', null, (pf.lv ? 'Lv.' + pf.lv : '') + (pf.clanTag ? '　拾荒團 [' + pf.clanTag + ']' : '') + (pf.region ? '　' + (pf.region === 'hk' ? '香港' : '台灣') : '')));
  tx.appendChild(mk('span', 'stId', 'ID ' + (pf.code || '—')));
  { const bits = []; if (pf.days) bits.push('遊玩 ' + pf.days + ' 天'); if (pf.since) bits.push(pf.since + ' 加入'); const sn = mine ? '線上' : seenText(pf.seen); if (sn) bits.push(sn); if (bits.length) tx.appendChild(mk('span', 'stDays', bits.join('　'))); }
  if (mine) {
    const bi = mk('input', 'stBio'); bi.type = 'text'; bi.maxLength = 30; bi.placeholder = '寫一句簡介（30 字內）'; bi.value = pf.bio || '';
    bi.addEventListener('change', function () { const p = prog(); p.bio = bi.value.replace(/[<>]/g, '').trim().slice(0, 30); progSave(p); RR.Cloud.saveSoon(); });
    tx.appendChild(bi);
  } else if (pf.bio) tx.appendChild(mk('span', 'stBioTxt', pf.bio));
  h.appendChild(av); h.appendChild(tx);
  // 成就：點開可以看到這個人完成了哪些（自己和朋友都看得到）
  { const got = Array.isArray(pf.ach) ? pf.ach : [], names = ACH.filter(function (a) { return got.indexOf(a[0]) >= 0; });
    if (pf.ach || mine) {
      const d = mk('details', 'stAch'), s = mk('summary', null, '成就 ' + names.length + ' / ' + ACH.length); d.appendChild(s);
      const box = mk('div', 'stAchList');
      ACH.forEach(function (a) { const ok = got.indexOf(a[0]) >= 0, c = mk('span', ok ? 'on' : '', (ok ? '✓ ' : '') + a[1]); c.title = a[2]; box.appendChild(c); });
      d.appendChild(box); h.appendChild(d);
    } }
  const st = pf.st || {};
  if (st.games) { const t = mk('div', 'stTot'); t.appendChild(mk('span', null, '總場數 ' + (st.games | 0))); t.appendChild(mk('span', null, '勝率 ' + Math.round((st.wins | 0) / Math.max(1, st.games) * 100) + '%')); t.appendChild(mk('span', null, '擊倒 ' + (st.mk | 0))); h.appendChild(t); }
}
// 戰績頁自訂：可以隱藏不想看的欄位與總覽數字（結果欄一定顯示），存在 rr_stats_hide
const ST_SUMS = [['games', '場數'], ['winrate', '勝率'], ['kills', '擊倒'], ['mvp', 'MVP']];
const ST_HIDABLE = [['score', '分數'], ['kd', '擊倒/倒下'], ['mode', '模式'], ['games', '場數（總覽）'], ['winrate', '勝率（總覽）'], ['kills', '擊倒（總覽）'], ['mvp', 'MVP（總覽）']];
function stHidden() { let a = []; try { a = JSON.parse(ls('rr_stats_hide') || '[]'); } catch (e) {} return Array.isArray(a) ? a : []; }
function stCfgOpen() {
  const hid = stHidden(), box = $('stCfgList'); box.textContent = '';
  ST_HIDABLE.forEach(function (x) {
    const lb = mk('label', 'stCfgItem'), cb = mk('input', null, '');
    cb.type = 'checkbox'; cb.checked = hid.indexOf(x[0]) < 0;
    cb.addEventListener('change', function () {
      const cur = stHidden().filter(function (k) { return k !== x[0]; });
      if (!cb.checked) cur.push(x[0]);
      lsSet('rr_stats_hide', JSON.stringify(cur)); stDraw();
    });
    lb.appendChild(cb); lb.appendChild(mk('span', null, x[1]));
    box.appendChild(lb);
  });
  $('stCfg').classList.remove('hide');
}
function stDraw() {
  Array.prototype.forEach.call(document.querySelectorAll('#stTabs button'), function (b) { b.classList.toggle('on', b.dataset.m === stMode); });
  const rows = stRows.filter(function (r) { return stMode === 'all' || r.mode === stMode; }), list = $('stList'), sum = $('stSum');
  const hid = stHidden();
  list.textContent = ''; sum.textContent = '';
  const w = rows.filter(function (r) { return r.win; }).length, k = rows.reduce(function (s, r) { return s + (r.kills | 0); }, 0), mvp = rows.filter(function (r) { return r.mvp; }).length;
  const vals = { games: ['場數', rows.length], winrate: ['勝率', rows.length ? Math.round(w / rows.length * 100) + '%' : '—'], kills: ['擊倒', k], mvp: ['MVP', mvp] };
  const sums = ST_SUMS.filter(function (x) { return hid.indexOf(x[0]) < 0; });
  sum.style.gridTemplateColumns = 'repeat(' + Math.max(1, sums.length) + ', 1fr)';
  sums.forEach(function (x) { const v = vals[x[0]]; const c = mk('div'); c.appendChild(mk('b', null, String(v[1]))); c.appendChild(mk('span', null, v[0])); sum.appendChild(c); });
  if (!rows.length) { list.appendChild(mk('p', 'ccEmpty', stMode === 'all' ? '還沒有戰績。打完一局就會記錄在這裡。' : '這個模式還沒有戰績。')); return; }
  const cols = [['res', '結果', '1.1fr']];
  if (hid.indexOf('score') < 0) cols.push(['score', '分數', '.8fr']);
  if (hid.indexOf('kd') < 0) cols.push(['kd', '擊倒/倒下', '.9fr']);
  if (hid.indexOf('mode') < 0) cols.push(['mode', '模式', '1.6fr']);
  const tpl = cols.map(function (c) { return c[2]; }).join(' ');
  const head = mk('div', 'stRow stTh'); head.style.gridTemplateColumns = tpl;
  cols.forEach(function (c) { head.appendChild(mk('span', null, c[1])); }); list.appendChild(head);
  rows.forEach(function (r) {
    const row = mk('div', 'stRow' + (r.win ? ' win' : '')); row.style.gridTemplateColumns = tpl;
    const cell = {};
    const res = mk('span', 'stRes'); res.appendChild(mk('b', null, r.mode === 'br' ? '第 ' + (r.rank || '?') + ' 名' : r.win ? '勝利' : '失敗'));
    if (r.mvp) res.appendChild(mk('i', 'stMvp', 'MVP'));
    cell.res = res;
    cell.score = mk('span', 'stNum', String(r.score | 0));
    cell.kd = mk('span', 'stNum', (r.kills | 0) + ' / ' + (r.deaths | 0));
    const md = mk('span', 'stMode'); md.appendChild(mk('b', null, (MODE_NAME[r.mode] || r.mode) + (r.mode !== 'br' && r.mode !== 'escape' && r.mode !== 'relic' ? '・第 ' + (r.day | 0) + (r.mode === 'coop' ? ' 天' : ' 關') : '')));
    const d = new Date(r.t || 0); md.appendChild(mk('small', null, (r.map ? r.map + '　' : '') + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')));
    cell.mode = md;
    cols.forEach(function (c) { row.appendChild(cell[c[0]]); });
    list.appendChild(row);
  });
}
/** 讓名字或頭像可以點：打開那個人的戰績 */
function statsLink(el, uid, name) {
  if (!el || !uid) return; el.classList.add('stLink'); el.setAttribute('role', 'button'); el.tabIndex = 0;
  el.addEventListener('click', function (e) { e.stopPropagation(); statsOpen(uid, name); });
}
// 結算的獎勵改成一顆顆標籤：「金幣 +45，經驗 +55，成就：A +20、B +30」→ [金幣 +45] [經驗 +55] [成就 A +20] [成就 B +30]
function gainSet(txt) {
  const el = $('resGain'); el.textContent = ''; el.classList.add('chips');
  String(txt || '').split(/[，,]\s*/).forEach(function (part) {
    part = part.trim().replace(/[。.]$/, ''); if (!part || /^(經驗 \+|升到)/.test(part)) return;   // 經驗和升級由經驗條表現
    const m = part.match(/^([^：:]+)[：:](.+)$/), items = m && m[2].indexOf('、') >= 0 ? m[2].split('、') : [m ? m[2] : part];
    items.forEach(function (it) {
      const c = document.createElement('span'); c.className = 'gch' + (/成就|任務|新紀錄|升級|升到/.test(part) ? ' hl' : '');
      if (m) { const l = document.createElement('small'); l.textContent = m[1]; c.appendChild(l); }
      it = it.trim().replace(/（大廳.*?）/, '');
      if (!m && /^金幣 \+/.test(it)) { c.innerHTML = COIN_SVG; c.setAttribute('aria-label', it); it = it.slice(3); }
      c.appendChild(document.createTextNode(it)); el.appendChild(c);
    });
  });
}
function afterMatch(mode, win, day, myStat, coins, info) {
  const p = prog(), t = p.st;
  info = info || {};
  saveMatch({ mode: mode, win: !!win, day: day | 0, score: Math.max(0, Math.floor(info.score || 0)), kills: (info.kills != null ? info.kills : myStat && myStat.mk) | 0,
    deaths: info.deaths | 0, rank: info.rank | 0, mvp: !!info.mvp, n: info.n | 0, map: (W.MAPS[myMap()] || {}).name || '', t: Date.now() });
  t.games++; if (win) t.wins++;
  t.mk += (myStat && myStat.mk) | 0;
  if (mode === 'br') { if (win) t.brWins++; }
  else if (mode === 'escape' || mode === 'relic') { if (win) { const k = mode === 'escape' ? 'esc' : 'rel'; t[k] = (t[k] | 0) + 1; } }   // 新模式：記成功次數
  else if (win && day > t[mode]) t[mode] = day;
  const got = [];
  ACH.forEach(function (a) { if (p.ach.indexOf(a[0]) < 0 && a[3](t, p)) { p.ach.push(a[0]); p.coins += a[4]; got.push(a[1] + ' +' + a[4]); } });
  // 段位積分：金幣同時累積成個人本週積分（跨週歸零）；輪換地圖 +20%，金幣本身不變
  const w = RR.Cloud.weekId(), pts = Math.round((coins | 0) * (rotMaps().indexOf(myMap()) >= 0 ? 1.2 : 1));
  if (p.wk !== w) { p.wk = w; p.wpts = 0; }
  p.wpts = (p.wpts | 0) + pts;
  progSave(p);
  if (RR.Cloud.ready()) {
    if (mode === 'br') { if (win) RR.Cloud.submit('br', 1); }
    else if (t[mode] > 0) RR.Cloud.submit(mode, t[mode]);
    RR.Cloud.clanAdd(pts);
  }
  return got.length ? '，成就：' + got.join('、') : '';
}
/** 上週排行榜各模式前 3 名：送限定頭飾（每週只結算一次，查詢失敗就下次再試） */
/* ---------- QR code 加好友 ----------
 * QR 內容是遊戲網址加上 ?add=好友代碼；用手機相機掃了會打開遊戲，登入後自動加好友 */
function qrUrl(code) { return location.origin + location.pathname + '?add=' + encodeURIComponent(code); }
function qrShow(name, code) {
  if (!code) { say('還沒有好友代碼，請先登入雲端帳號。'); return; }
  const draw = function () {
    let svg = '';
    try { const q = window.qrcode(0, 'M'); q.addData(qrUrl(code)); q.make(); svg = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch (e) { say('QR code 產生失敗。'); return; }
    $('qrImg').innerHTML = svg; $('qrName').textContent = name || '玩家'; $('qrCode').textContent = code; $('qrBox').classList.remove('hide');
  };
  if (window.qrcode) { draw(); return; }
  const sc = document.createElement('script'); sc.src = 'vendor/qrcode.js'; sc.onload = draw; sc.onerror = function () { say('QR code 載入失敗，請確認網路。'); }; document.head.appendChild(sc);
}
// 掃 QR 打開的網址：記下代碼，登入後再加
(function () {
  try {
    const add = new URLSearchParams(location.search).get('add');
    if (add) { lsSet('rr_pending_add', add.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)); history.replaceState(null, '', location.pathname); }
  } catch (e) {}
})();
function pendingFriend() {
  const code = ls('rr_pending_add'); if (!code || !RR.Cloud.ready()) return;
  try { localStorage.removeItem('rr_pending_add'); } catch (e) {}
  RR.Cloud.addFriend(code, function (err, name) { say(err ? RR.Cloud.message(err) : '已和 ' + name + ' 成為好友。'); });
}
function checkWeekReward() {
  const C = RR.Cloud;
  if (!C || !C.ready()) return;
  const lastW = C.weekId() - 1, uid = C.uid();
  if (prog().rewW === lastW) return;
  let left = C.MODES.length, won = false, failed = false;
  C.MODES.forEach(function (m) {
    C.top(m, 'w' + lastW, function (err, rows) {
      if (err) failed = true;
      else if ((rows || []).slice(0, 3).some(function (r) { return r.uid === uid; })) won = true;
      if (--left === 0) finish();
    });
  });
  function finish() {
    if (failed) return;
    const q = prog();
    if (q.rewW === lastW) return;
    q.rewW = lastW;
    if (won && q.hats.indexOf(LIMITED_HAT) < 0) q.hats.push(LIMITED_HAT);
    progSave(q); renderProg();
    if (won) bannerShow('上週全區前 3 名！', '獲得限定頭飾「冠軍王冠」');
  }
}
/** 遊玩天數：每天第一次打開遊戲 +1（舊玩家第一次用戰績裡不同的日期補算） */
function markPlayDay() {
  const p = prog(), td = dayStr(0);
  if (p.pday === td) return;
  if (p.pdays == null) {
    let h = []; try { h = JSON.parse(ls('rr_hist') || '[]'); } catch (e) {}
    const ds = {}; (Array.isArray(h) ? h : []).forEach(function (r) { if (r && r.t) { const d = new Date(r.t); ds[d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()] = 1; } });
    delete ds[td]; p.pdays = Object.keys(ds).length;
    if (!p.since) { const ts = (Array.isArray(h) ? h : []).map(function (r) { return r && r.t; }).filter(Boolean); const d0 = new Date(ts.length ? Math.min.apply(null, ts) : Date.now()); p.since = d0.getFullYear() + '/' + (d0.getMonth() + 1) + '/' + d0.getDate(); }
  }
  p.pdays = (p.pdays | 0) + 1; p.pday = td;
  if (!p.since) { const d = new Date(); p.since = d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(); }
  progSave(p);
}
/** 上次上線：線上／幾分鐘前／幾小時前／幾天前 */
function seenText(t) {
  t = Number(t) || 0; if (!t) return '';
  const m = Math.floor((Date.now() - t) / 60000);
  if (m < 4) return '線上'; if (m < 60) return m + ' 分鐘前在線'; if (m < 1440) return Math.floor(m / 60) + ' 小時前在線';
  return Math.min(999, Math.floor(m / 1440)) + ' 天前在線';
}
function anyModalOpen() { return Array.prototype.some.call(document.querySelectorAll('.modal'), function (m) { return !m.classList.contains('hide'); }); }
function dailyLogin() {
  const onHome = !$('scrHub').classList.contains('hide') || !$('scrMenu').classList.contains('hide');
  if (anyModalOpen() || document.body.classList.contains('playing') || !onHome) { setTimeout(dailyLogin, 1500); return; }   // 等其他視窗都關掉、回到主畫面（不在任何遊戲裡）再發每日獎勵
  const p = prog(), td = dayStr(0);
  if (p.login && p.login.d === td) return;
  const streak = p.login && p.login.d === dayStr(-1) ? (p.login.s | 0) + 1 : 1, gift = 20 + 10 * Math.min(streak - 1, 6);
  p.login = { d: td, s: streak }; p.coins += gift; progSave(p); renderProg();
  dailyCard(gift, streak);
}
/* 介面按鈕點擊聲＋手機輕震（遊戲進行中的觸控鍵不發聲，避免干擾） */
document.addEventListener('pointerdown', function (e) {
  if (document.body.classList.contains('playing') && !anyModalOpen()) return;
  const b = e.target.closest && e.target.closest('button, .mcard, [role="radio"]');
  if (!b || b.disabled || b.hasAttribute('data-k')) return;
  const back = b.classList.contains('icon') && /返回|關閉/.test(b.getAttribute('aria-label') || '');
  Sfx.ui && Sfx.ui(back ? 'back' : (b.classList.contains('primary') || b.classList.contains('hubCard')) ? 'primary' : 'tap');
  if (e.pointerType === 'touch' && navigator.vibrate) { try { navigator.vibrate(6); } catch (er) {} }
}, true);
/* 每日登入：不擋畫面的獎勵卡（7 天連續格、金幣數），4.5 秒自動收起，點一下也會收起 */
function dailyCard(gift, streak) {
  let el = $('dailyCard');
  if (!el) { el = mk('div', '', ''); el.id = 'dailyCard'; el.setAttribute('role', 'status'); document.body.appendChild(el); el.addEventListener('click', function () { el.classList.remove('show'); }); }
  let dots = '';
  for (let d = 1; d <= 7; d++) dots += '<i class="' + (d < streak ? 'done' : d === streak ? 'now' : '') + '"><b>' + (20 + 10 * (d - 1)) + '</b><span>第 ' + d + ' 天</span></i>';
  el.innerHTML = '<div class="dcHead"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5.5" fill="none"/></svg><div><b>每日登入 +' + gift + ' 金幣</b><span>連續第 ' + streak + ' 天' + (streak < 7 ? '，明天 +' + (20 + 10 * Math.min(streak, 6)) : '，已達每日最高') + '</span></div></div><div class="dcDots">' + dots + '</div>';
  void el.offsetWidth; el.classList.add('show'); if (Sfx && Sfx.coin) Sfx.coin();
  clearTimeout(dailyCard.t); dailyCard.t = setTimeout(function () { el.classList.remove('show'); }, 4500);
}
/* ---------- 回報收件匣（管理員）：讀得到 reports 的帳號才會出現這個入口 ---------- */
let inboxOff = null, inboxRows = [], inboxSeen = 0;
const RP_KIND = { bug: '遊戲錯誤', stuck: '卡住', lag: '畫面卡', idea: '建議' };
function inboxStart() {
  if (inboxOff) { inboxOff(); inboxOff = null; }
  const C = RR.Cloud; if (!C || !C.ready() || !C.reportsWatch) return;
  { const u = C.uid && C.uid(); if (u && $('myUid')) $('myUid').textContent = u + '（點一下複製）'; }
  try { inboxSeen = +localStorage.getItem('rr_inbox_seen') || 0; } catch (e) { inboxSeen = 0; }
  inboxOff = C.reportsWatch(function (err, rows) {
    if (err) { $('inboxOpen').classList.add('hide'); if (inboxOff) { inboxOff(); inboxOff = null; } return; }   // 不是管理員：讀不到就安靜收起
    const fresh = rows.filter(function (r) { return (r.t || 0) > inboxSeen; }).length, before = inboxRows.length;
    inboxRows = rows; $('inboxOpen').classList.remove('hide');
    $('inboxN').textContent = fresh ? String(fresh) : '';
    if (before && rows.length > before && rows[0] && (rows[0].t || 0) > inboxSeen) mtoast('收到新的玩家回報：' + String(rows[0].text || '').slice(0, 24), 'good');
    if (!$('inboxModal').classList.contains('hide')) inboxDraw();
  });
}
function inboxDraw() {
  const box = $('inboxList'); box.textContent = '';
  $('inboxNote').textContent = inboxRows.length ? '共 ' + inboxRows.length + ' 則（最新在上）。處理完按「完成」就會刪掉。' : '目前沒有回報。';
  inboxRows.forEach(function (r) {
    const it = mk('div', 'inboxItem' + ((r.t || 0) > inboxSeen ? ' new' : ''), '');
    const d = new Date(r.t || 0), when = (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    it.appendChild(mk('b', '', (RP_KIND[r.kind] || r.kind || '回報') + '　' + (r.name || '玩家') + '　' + when));
    it.appendChild(mk('p', '', r.text || ''));
    it.appendChild(mk('small', '', [r.ver, r.screen, r.mode, (r.w | 0) + '×' + (r.h | 0), String(r.ua || '').replace(/\(.*?\)/g, '').slice(0, 60)].filter(Boolean).join('　·　')));
    const done = mk('button', 'btn', '完成'); done.type = 'button';
    done.addEventListener('click', function () { done.disabled = true; RR.Cloud.reportDone(r.id, function (err) { if (err) { done.disabled = false; mtoast(RR.Cloud.message(err), 'warn'); } }); });
    it.appendChild(done); box.appendChild(it);
  });
}
function inboxOpen() {
  inboxDraw(); $('inboxModal').classList.remove('hide');
  inboxSeen = inboxRows.reduce(function (m, r) { return Math.max(m, r.t || 0); }, inboxSeen);
  try { localStorage.setItem('rr_inbox_seen', String(inboxSeen)); } catch (e) {}
  $('inboxN').textContent = '';
}
/* ---------- 社群畫面 ---------- */
const MODE_NAME = { coop: '回收任務', hunt: '清剿行動', td: '死守回收車', br: '廢墟生存戰', card: '怪物卡牌', escape: '逃離出口', relic: '奪寶' };
// 小遊戲的線上房：畫面 id → 遊戲代號（代號同時是開啟按鈕 id 前綴，例如 chess → chessBtn）
const MINI_SCR = { scrWhack: 'whack', scrMine: 'mine', scrPlat: 'plat', scrMarble: 'marble', scrBj: 'bj', scrOrb: 'orb', scrMj: 'mj', scr2048: 'g2048', scrGomoku: 'gomoku', scrC4: 'c4', scrFlight: 'flight', scrPachi: 'pachi', scrKangle: 'kangle', scrRummi: 'rummi', scrXq: 'xq', scrChess: 'chess' };
const MINI_KEYS = Object.keys(MINI_SCR).map(function (k) { return MINI_SCR[k]; });
/* 對局開始／結束通知（全部小遊戲共用）
 * 各遊戲重畫時呼叫 matchTrack(代號, 是否已結束, 名稱)：從「已結束」變成「進行中」就跳「對局開始」；
 * 結束時呼叫 matchEnd，同一局只通知一次。按「重新開始」時 matchReset 清掉記錄。 */
const MT = {};
const MATCH_TITLE = { win: '你贏了！', lose: '你輸了', draw: '平手', end: '對局結束' };
const MB_ICON = {
  win: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28" fill="#ffc24a" stroke="#1c1f23" stroke-width="4"/><path d="M18 33 L28 43 L46 22" fill="none" stroke="#1c1f23" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  lose: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28" fill="#ff6b5b" stroke="#1c1f23" stroke-width="4"/><path d="M22 22 L42 42 M42 22 L22 42" stroke="#1c1f23" stroke-width="6" stroke-linecap="round"/></svg>',
  draw: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28" fill="#b8c2cc" stroke="#1c1f23" stroke-width="4"/><path d="M20 26 H44 M20 38 H44" stroke="#1c1f23" stroke-width="6" stroke-linecap="round"/></svg>'
};
function miniVisible() { return Object.keys(MINI_SCR).concat(['scrCard']).some(function (id) { const e = $(id); return e && !e.classList.contains('hide'); }); }
function matchBanner(kind, title, sub, force) {
  const el = $('clearFx'); if (!el) return;
  if (!force && !miniVisible()) return;   // 已經離開那個小遊戲（例如電腦還在背景下完）就不要跳到別的畫面
  el.querySelector('b').textContent = title; el.querySelector('span').textContent = sub || '';
  // 勝負用圖示代替大字：金色勾＝贏、紅色叉＝輸、灰色槓＝平手（標題文字仍保留給螢幕閱讀器）
  let ic = el.querySelector('.mbIcon');
  if (!ic) { ic = document.createElement('i'); ic.className = 'mbIcon'; el.insertBefore(ic, el.firstChild); }
  const icon = MB_ICON[kind] || '';
  ic.innerHTML = icon; ic.style.display = icon ? '' : 'none';
  el.querySelector('b').classList.toggle('iconOnly', !!icon);
  el.className = 'k-' + kind; void el.offsetWidth; el.classList.add('pop');
  if (kind === 'start' && RR.MiniBg) RR.MiniBg.reroll();   // 每局換一版背景
  try {
    if (kind === 'win') {
      Sfx.tone(523, 0.15, 'triangle', 0.2); setTimeout(function () { Sfx.tone(784, 0.2, 'triangle', 0.2); }, 140); setTimeout(function () { Sfx.tone(1047, 0.35, 'triangle', 0.2); }, 290);
      if (RR.FX) RR.FX.confetti();
    } else if (kind === 'lose') { Sfx.tone(392, 0.25, 'triangle', 0.18); setTimeout(function () { Sfx.tone(311, 0.45, 'triangle', 0.18); }, 220); }
    else if (kind === 'start') { Sfx.tone(660, 0.08, 'triangle', 0.14); setTimeout(function () { Sfx.tone(880, 0.12, 'triangle', 0.14); }, 90); }
    else Sfx.tone(587, 0.3, 'triangle', 0.16);
  } catch (e) {}
  clearTimeout(matchBanner.t); matchBanner.t = setTimeout(function () { el.classList.add('hide'); }, kind === 'start' ? 1300 : 2800);
}
function miniClear(title, sub) { matchBanner('win', title, sub); }
function matchReset(g) { delete MT[g]; if (UNDO[g]) UNDO[g] = { list: [], last: null }; }
// 這個遊戲的畫面現在看得到嗎？看不到就不跳它的開始／結束，免得蓋在別的遊戲上
function gameShown(g) { const id = recScr()[g], e = id && $(id); return !e || !e.classList.contains('hide'); }
function matchTrack(g, over, name) {
  const m = MT[g];
  if (!m) { MT[g] = { ended: !!over }; return; }
  if (m.ended && !over) { m.ended = false; }
}
/* 各小遊戲戰績（本機）：勝／負／平，顯示在遊戲標題旁 */
/* 今日挑戰：每天依日期輪到一個對電腦的小遊戲，贏一場就完成（記在本機） */
// 廢墟掃雷從 2026-12-23（本機日期）起才加進輪替：清單變長會讓每一天輪到的遊戲重新排，提早加會讓已經顯示的今日挑戰突然換掉
const DAILY_MINE_FROM = [2026, 12, 23];
function dailyList(d) {
  const L = [['gm', 'gomoku'], ['c4', 'c4'], ['chess', 'chess'], ['xq', 'xq'], ['rm', 'rummi'], ['orb', 'orb'], ['g2048', 'g2048'], ['mj', 'mj'], ['kg', 'kangle'], ['bj', 'bj'], ['plat', 'plat'], ['marble', 'marble']];
  d = d || new Date(); const F = DAILY_MINE_FROM;
  if (d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate() >= F[0] * 10000 + F[1] * 100 + F[2]) L.push(['mine', 'mine']);
  return L;
}
function dailyKey() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
function dailyToday(now) { const d = now || new Date(), n = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 864e5); const L = dailyList(d); return L[((n * 7) % L.length + L.length) % L.length]; }
function dailyDone() { return ls('rr_daily_done') === dailyKey(); }
/* 我的戰績：把各小遊戲在本機的勝負、勝率、連勝整理成一張表
 * （原本也叫 statsOpen，後宣告的蓋掉歷史戰績那個，點頭像、點別人名字都只會跳這張表） */
function miniStatsOpen() {
  const ov = mk('div', 'statOv', ''), box = mk('div', 'statBox', ''), sc = recScr(), names = { gm: 'gomoku', rm: 'rummi', kg: 'kangle', pc: 'pachi', fl: 'flight' };
  box.appendChild(mk('h3', '', '我的戰績'));
  const tb = mk('div', 'statTbl', ''); let any = false, W0 = 0, L0 = 0;
  ['遊戲', '勝', '負', '勝率', '最長連勝'].forEach(function (h) { tb.appendChild(mk('b', '', h)); });
  Object.keys(sc).forEach(function (g) {
    const r = recGet(g), n = r.w + r.l + r.d; if (!n) return; any = true; W0 += r.w; L0 += r.l;
    [LOBBY_MODE[names[g] || g] || g, r.w, r.l, Math.round(r.w / n * 100) + '%', r.bst ? (r.st > 1 ? r.bst + '（連勝 ' + r.st + '）' : r.bst) : '–'].forEach(function (v) { tb.appendChild(mk('span', '', String(v))); });
  });
  box.appendChild(any ? tb : mk('p', 'statNone', '還沒有紀錄。和電腦下一場，結果就會出現在這裡。'));
  if (any) box.appendChild(mk('p', 'statSum', '總計 ' + W0 + ' 勝 ' + L0 + ' 負　今日挑戰' + (dailyDone() ? '已完成' : '未完成')));
  const cl = mk('button', 'btn', '關閉'); cl.type = 'button'; box.appendChild(cl);
  const close = function () { ov.remove(); }; cl.addEventListener('click', close); ov.addEventListener('click', function (ev) { if (ev.target === ov) close(); });
  ov.appendChild(box); document.body.appendChild(ov); cl.focus();
}
// 贏了今天指定的遊戲：記下完成，回傳加上提示的副標
function dailyCheck(g, res, sub) {
  if (res === 'win' && dailyToday()[0] === g && !dailyDone()) { lsSet('rr_daily_done', dailyKey()); const p = prog(); p.coins += 50; p.xp += 20; progSave(p); renderProg(); return (sub ? sub + '　' : '') + '今日挑戰完成 +50 金幣'; }   // 今日挑戰：一天一次 50 金幣
  return sub;
}
function dailyChip() {
  const t = dailyToday(), done = dailyDone(), b = document.createElement('button');
  b.type = 'button'; b.className = 'dailyChip' + (done ? ' done' : '');
  b.innerHTML = '<svg class="casIc" viewBox="0 0 24 24" aria-hidden="true">' + (done ? '<path d="M5 12.5l4.5 4.5L19 7.5"/>' : '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.500"/><circle cx="12" cy="12" r="1"/>'.replace('4.500', '4.5')) + '</svg><span></span>'; b.lastChild.textContent = done ? '今日挑戰完成' : LOBBY_MODE[t[1]] + '　贏 1 場　+50';
  b.addEventListener('click', function () { const c = $('modeStrip').querySelector('.mcard[data-mode="' + t[1] + '"]'); if (c) { c.click(); c.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); } });
  return b;
}
function recScr() { return { whack: 'scrWhack', mine: 'scrMine', xq: 'scrXq', gm: 'scrGomoku', c4: 'scrC4', chess: 'scrChess', fl: 'scrFlight', rm: 'scrRummi', orb: 'scrOrb', g2048: 'scr2048', mj: 'scrMj', kg: 'scrKangle', pc: 'scrPachi', bj: 'scrBj', plat: 'scrPlat', marble: 'scrMarble' }; }   // 用函式宣告（會提升），show() 很早就會用到
function recGet(g) { try { const o = JSON.parse(ls('rr_rec_' + g) || '{}'); return { w: o.w | 0, l: o.l | 0, d: o.d | 0, st: o.st | 0, bst: o.bst | 0 }; } catch (e) { return { w: 0, l: 0, d: 0, st: 0, bst: 0 }; } }
function recAdd(g, res) {
  if (!recScr()[g] || (res !== 'win' && res !== 'lose' && res !== 'draw')) return;
  const r = recGet(g); if (res === 'win') r.w++; else if (res === 'lose') r.l++; else r.d++;
  // 連勝：贏就 +1，輸或平手歸零；順便記最長連勝
  r.st = res === 'win' ? (r.st | 0) + 1 : 0; r.bst = Math.max(r.bst | 0, r.st);
  lsSet('rr_rec_' + g, JSON.stringify(r)); recBadge(g);
}
function recBadge(g) {
  const scr = $(recScr()[g]); if (!scr) return; const t = scr.querySelector('.dwTitle'); if (!t) return;
  let b = t.querySelector('.recBadge'); if (!b) { b = mk('small', 'recBadge', ''); t.appendChild(b); }
  const r = recGet(g), n = r.w + r.l + r.d;
  b.textContent = n ? r.w + '勝 ' + r.l + '負' + (r.d ? ' ' + r.d + '平' : '') + '　勝率 ' + Math.round(r.w / n * 100) + '%' + (r.st > 1 ? '　連勝 ' + r.st : '') + (r.bst > 1 ? '　最長 ' + r.bst : '') : '';
}
function matchEnd(g, res, sub, title) {
  const m = MT[g] || (MT[g] = { ended: false });
  if (m.ended) return; m.ended = true;
  recAdd(g, res);
  if (res === 'win') miniReward(10, '小遊戲獲勝');   // 每贏一場 +10（和其他小遊戲共用每天 60 上限）
  sub = dailyCheck(g, res, sub);
  const st = recScr()[g] ? recGet(g).st | 0 : 0;
  if (res === 'win' && st > 1) sub = (sub ? sub + '　' : '') + st + ' 連勝！' + (st === recGet(g).bst && st > 2 ? '（新紀錄）' : '');
  if (gameShown(g)) matchBanner(res, title || MATCH_TITLE[res], sub);
}
// 我是哪一方：線上對戰看房主／加入者，開電腦對手時是電腦的另一方；同機兩人輪流時回傳 null
function matchSide(g) {
  if (g === 'chess') { if (chessNet.on) return chessNet.side; }
  else if (duo.on && duo.g === g && DUO[g]) return duo.host ? DUO[g].hostSide : DUO[g].guestSide;
  const MINE = { gm: 'b', c4: 'r', xq: 'r', chess: 'w', kg: 0 };
  if (g in MINE && botOn(g)) return MINE[g];
  return null;
}
// 有勝方時：知道我是哪一方就顯示你贏了／你輸了，同機輪流就顯示「某方獲勝！」
function matchWin(g, winner, sideName, sub) {
  const me = matchSide(g);
  if (me === null) matchEnd(g, 'end', sub, sideName + '獲勝！');
  else matchEnd(g, winner === me ? 'win' : 'lose', sub);
}
function miniScreenOf(key) { return Object.keys(MINI_SCR).filter(function (k) { return MINI_SCR[k] === key; })[0] || null; }
/* 小遊戲加入：切到該遊戲、填入房號並按加入（快速組隊與邀請連結共用） */
function miniJoin(key, code) {
  mkFrom = null;
  if (wcOff) wcOff(); if (mkOff) mkOff(); if (tmOff) tmOff(); wcOff = mkOff = tmOff = null;
  const scr = miniScreenOf(key), btn = $(key + 'Btn');
  if (!scr || !btn) { mtoast('找不到這個小遊戲', 'warn'); return; }
  $('scrMarket').classList.add('hide');
  btn.click();
  const box = document.getElementById(scr).querySelector('.duoNet, .chessNet'), inp = box && box.querySelector('input[maxlength="5"]');
  if (!inp) { mtoast('這個遊戲目前不能線上加入', 'warn'); return; }
  inp.value = code.toUpperCase();
  const go = inp.parentElement.querySelector('.btn.primary'); if (go) go.click();
}
let socTab = 'rank', socMode = 'coop', socScope = 'week';
/* 社群排行可選的模式：主玩法（含卡牌）＋休閒的 AR */
const SOC_MODES = ['coop', 'hunt', 'td', 'br', 'card', 'ar'];
function socModeName(m) { return m === 'ar' ? 'AR 抓怪（隻數）' : MODE_NAME[m] + '模式'; }
function mk(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function socNote(text) { const b = $('socBody'); b.appendChild(mk('p', 'note', text)); }
function socSelect(opts, val, onChange) {
  const sel = mk('select'); opts.forEach(function (o) { const x = mk('option', null, o[1]); x.value = o[0]; sel.appendChild(x); }); sel.value = val;
  sel.addEventListener('change', function () { onChange(sel.value); }); return sel;
}
function socRows(rows, unit, emptyText, act) {
  const b = $('socBody'), my = RR.Cloud.uid();
  if (!rows.length) { socNote(emptyText || '還沒有人上榜，快去拿第一名。'); return; }
  rows.forEach(function (r, i) {
    const row = mk('div', 'srow' + (r.uid === my ? ' me' : ''));
    statsLink(row, r.uid, r.name);
    row.appendChild(mk('span', 'rk', String(i + 1)));
    const nm = mk('span', 'nm', r.name || '玩家'); if (r.clan) nm.appendChild(mk('small', null, ' [' + r.clan + ']')); row.appendChild(nm);
    const ab = act ? act(r) : null; if (ab) row.appendChild(ab);   // 操作按鈕放在分數前面
    row.appendChild(mk('span', 'sc', unit(r.score | 0))); b.appendChild(row);
  });
}
function scoreUnit(mode) { return function (v) { return mode === 'ar' ? v + ' 隻' : mode === 'br' || mode === 'card' ? v + ' 勝' : mode === 'coop' ? '第 ' + v + ' 天' : '第 ' + v + ' 關'; }; }
const CLAN_TYPE = { open: '開放加入', approve: '需要批准', invite: '僅限邀請' }, CLAN_REGION = { all: '全球', tw: '台灣', hk: '香港' };
/** 拾荒團名片：徽章、名稱、描述、類型、最低等級、地區、人數（拾荒團頁上方與拾荒團列表共用） */
function clanCard(c, extra) {
  const C = RR.Cloud, box = mk('div', 'clanCard');
  box.appendChild(clanBadgeEl(c.badge));
  const tx = mk('div', 'clanTx'); tx.appendChild(mk('b', null, c.name || '拾荒團'));
  if (c.desc) tx.appendChild(mk('span', 'clanDesc', c.desc));
  const chips = mk('div', 'clanChips');
  [CLAN_TYPE[c.type || 'open'], (c.minLv | 0) ? 'Lv ' + (c.minLv | 0) + ' 以上' : '不限等級', CLAN_REGION[c.region || 'all'], (c.count | 0) + ' / 30 人'].concat(extra || []).forEach(function (t) { chips.appendChild(mk('i', null, t)); });
  tx.appendChild(chips); box.appendChild(tx);
  return box;
}
/** 拾荒團設定表單（團長、副團長） */
function clanSettingsForm(c, done) {
  const C = RR.Cloud, f = mk('div', 'clanSet'), st = { badge: c.badge | 0 };
  f.appendChild(mk('b', null, '拾荒團設定'));
  f.appendChild(mk('span', 'lbl', '徽章'));
  const bg = mk('div', 'clanBadges');
  C.CLAN_BADGES.forEach(function (e, i) { const bt = mk('button', i === st.badge ? 'on' : '', ''); bt.appendChild(clanBadgeEl(i)); bt.setAttribute('aria-label', e); bt.type = 'button'; bt.addEventListener('click', function () { st.badge = i; Array.prototype.forEach.call(bg.children, function (x, k) { x.classList.toggle('on', k === i); }); }); bg.appendChild(bt); });
  f.appendChild(bg);
  f.appendChild(mk('span', 'lbl', '描述（60 字內）'));
  const ds = mk('textarea'); ds.maxLength = 60; ds.rows = 2; ds.value = c.desc || ''; ds.placeholder = '例如：每天上線、一起衝大師'; f.appendChild(ds);
  const sel = function (label, opts, cur) { f.appendChild(mk('span', 'lbl', label)); const s = mk('select'); opts.forEach(function (o) { const op = mk('option', null, o[1]); op.value = o[0]; if (String(o[0]) === String(cur)) op.selected = true; s.appendChild(op); }); f.appendChild(s); return s; };
  const ty = sel('類型', [['open', '開放加入（任何人都能直接加入）'], ['approve', '需要批准（申請後由團長或副團長同意）'], ['invite', '僅限邀請（只能用拾荒團代碼加入）']], c.type || 'open');
  const lv = sel('最低等級', Array.from({ length: 21 }, function (_, i) { return [i * 5, i ? 'Lv ' + i * 5 + ' 以上' : '不限']; }), c.minLv | 0);
  const rg = sel('地區', [['all', '全球'], ['tw', '台灣'], ['hk', '香港']], c.region || 'all');
  const sv = mk('button', 'btn primary', '儲存'); sv.type = 'button';
  sv.addEventListener('click', function () { sv.disabled = true; C.clanSettings({ badge: st.badge, desc: ds.value, type: ty.value, minLv: +lv.value, region: rg.value }, function (err) { sv.disabled = false; if (err) { say(C.message(err)); return; } mtoast('拾荒團設定已儲存'); done(); }); });
  f.appendChild(sv);
  return f;
}
let socRegion = null;   // 賽季頁正在看的地區（all／tw／hk），null＝自己的地區
function renderSocial() {
  const b = $('socBody'), C = RR.Cloud; b.textContent = '';
  renderSocial.token = {};   // 先換掉，上一個分頁還在讀取的資料回來時就不會塞進這一頁
  Array.prototype.forEach.call(document.querySelectorAll('#socTabs button'), function (x) { x.classList.toggle('on', x.dataset.tab === socTab); });
  if (socTab === 'ach') {
    const p = prog();
    socNote('已完成 ' + p.ach.length + ' / ' + ACH.length);
    ACH.forEach(function (a) {
      const ok = p.ach.indexOf(a[0]) >= 0, row = mk('div', 'srow' + (ok ? ' done' : ''));
      row.appendChild(mk('span', 'rk', ok ? '✓' : ''));
      const pr = ok ? null : achProgress(a, p);
      const nm = mk('span', 'nm', a[1]); nm.appendChild(mk('small', null, '　' + a[2] + (pr ? '（' + pr[0] + ' / ' + pr[1] + '）' : ''))); row.appendChild(nm);
      row.appendChild(mk('span', 'sc', '+' + a[4])); b.appendChild(row);
    });
    return;
  }
  if (!C.ready()) { socNote('雲端還沒連上。請用 Google 或訪客登入並確認網路；如果剛登入，等幾秒再打開一次。'); return; }
  const token = {}; renderSocial.token = token;
  const guard = function (fn) { return function (err, data) { if (renderSocial.token !== token) return; const w = b.querySelector('.wait'); if (w) w.remove(); if (err) { socNote(C.message(err)); return; } fn(data); }; };
  const modeSel = socSelect(SOC_MODES.map(function (m) { return [m, socModeName(m)]; }), socMode, function (v) { socMode = v; renderSocial(); });
  if (socTab === 'rank') {
    const mine = myWeekPts();
    const tr = mk('p', 'note', '我的本週段位：' + PTIERS[ptierOf(mine)].n + '（' + mine + ' 分）');
    b.appendChild(mk('p', 'note', '排行榜每週日 24:00（台灣時間）重新計算。上週各模式全區前 3 名，會獲得限定造型「冠軍王冠」。'));
    const tbtn = mk('button', 'btn', '段位與輪換說明'); tbtn.type = 'button'; tbtn.style.margin = '6px 0 10px';
    tbtn.addEventListener('click', openTierInfo); b.appendChild(tr); b.appendChild(tbtn);
    const rankSel = socSelect(SOC_MODES.map(function (m) { return [m, socModeName(m)]; }).concat([['mix', '全部模式']]), socMode, function (v) { socMode = v; renderSocial(); });
    const row = mk('div', 'soc-row'); row.appendChild(rankSel);
    row.appendChild(socSelect([['week', '本週'], ['all', '總榜']], socScope, function (v) { socScope = v; renderSocial(); })); b.appendChild(row);
    b.appendChild(mk('p', 'note wait', '讀取中…'));
    const scope = socScope === 'all' ? 'all' : 'w' + C.weekId();
    if (socMode !== 'mix') { C.top(socMode, scope, guard(function (rows) { socRows(rows, scoreUnit(socMode)); })); }
    else {
      // 全部模式：每個模式依名次給分（第 1 名 20 分，第 20 名 1 分，榜外 0 分），四個模式加總
      const pts = {}, who = {}; let left = C.MODES.length;
      C.MODES.forEach(function (m) {
        C.top(m, scope, function (err, rows) {
          if (renderSocial.token !== token) return;
          if (!err) rows.forEach(function (r, i) { if (!who[r.uid]) who[r.uid] = r; pts[r.uid] = (pts[r.uid] || 0) + (21 - (i + 1)); });
          if (--left > 0) return;
          const w = b.querySelector('.wait'); if (w) w.remove();
          const list = Object.keys(pts).map(function (k) { return Object.assign({}, who[k], { uid: k, score: pts[k] }); }).sort(function (x, y) { return y.score - x.score; }).slice(0, 20);
          socRows(list, function (v) { return v + ' 分'; }, '還沒有人上榜。');
        });
      });
    }
  } else if (socTab === 'season') {
    if (socMode === 'mix') socMode = 'coop';
    const p = prog(), rk = ['tw', 'hk'][p.region];
    // 下拉選單只切換「看哪一區」，不會改你自己的地區（地區在設定裡改）
    // 只看得到自己的賽區和全區；賽區每週只能換一次（週日 24:00 後）
    if (socRegion !== 'all') socRegion = rk;
    const row = mk('div', 'soc-row');
    row.appendChild(socSelect([[rk, C.REGIONS[p.region] + '區'], ['all', '全區']], socRegion, function (v) { socRegion = v; renderSocial(); }));
    row.appendChild(modeSel); b.appendChild(row);
    socNote('每週一換季。上週在自己賽區前 10 名可以領金幣（第 1 名 300、第 2～3 名 200、第 4～10 名 100）。');
    { const canSwap = p.regionW !== C.weekId(), sw = mk('button', 'btn', canSwap ? '換賽區（本週還可以換 1 次）' : '本週已選過賽區，週日 24:00 後才能再換'); sw.type = 'button'; sw.disabled = !canSwap; sw.style.margin = '0 0 10px';
      sw.addEventListener('click', function () { $('regionAsk').classList.remove('hide'); }); b.appendChild(sw); }
    const claim = mk('div'); b.appendChild(claim);
    b.appendChild(mk('p', 'note wait', '讀取中…'));
    C.top(socMode, (socRegion === 'all' ? '' : socRegion + '_') + 'w' + C.weekId(), guard(function (rows) { socRows(rows, scoreUnit(socMode), socRegion === 'all' ? '本週還沒有人上榜。' : '本週這個地區還沒有人上榜。'); }));
    const lastKey = socMode + ':' + rk + ':' + C.weekId(-1);
    if ((p.claimed || []).indexOf(lastKey) < 0) C.top(socMode, rk + '_w' + C.weekId(-1), function (err, rows) {
      if (err || renderSocial.token !== token) return;
      const at = rows.findIndex(function (r) { return r.uid === C.uid(); });
      if (at < 0 || at > 9) return;
      const gift = at === 0 ? 300 : at < 3 ? 200 : 100, btn = mk('button', 'btn primary', '領取上週第 ' + (at + 1) + ' 名獎勵：金幣 +' + gift); btn.type = 'button';
      btn.addEventListener('click', function () { const q = prog(); q.claimed = (q.claimed || []).slice(-30); if (q.claimed.indexOf(lastKey) >= 0) return; q.claimed.push(lastKey); q.coins += gift; progSave(q); renderProg(); btn.remove(); say('已領取金幣 +' + gift); });
      claim.appendChild(btn);
    });
  } else if (socTab === 'friends') {
    b.appendChild(mk('p', 'note', '你的好友代碼（給朋友輸入）'));
    b.appendChild(mk('div', 'bigcode', (C.me() && C.me().code) || '------'));
    { const myQr = mk('button', 'btn', '我的 QR code'); myQr.type = 'button'; myQr.addEventListener('click', function () { qrShow(myName(), C.me() && C.me().code); }); b.appendChild(myQr); }
    // 用名字搜尋玩家：可以直接加好友，或顯示對方的 QR code 讓別人掃
    const srow = mk('div', 'soc-row'), sinp = mk('input'); sinp.type = 'text'; sinp.maxLength = 12; sinp.placeholder = '輸入玩家名字或 6 碼代碼'; sinp.autocomplete = 'off';
    const sbtn = mk('button', 'btn', '搜尋'); sbtn.type = 'button';
    const sres = mk('div');
    const doSearch = function () {
      sres.textContent = ''; sres.appendChild(mk('p', 'ccEmpty', '搜尋中…'));
      const typed = String(sinp.value || '').replace(/\s+/g, ' ').trim().slice(0, 12), asCode = typed.toUpperCase();
      const lookup = /^[A-Z0-9]{6}$/.test(asCode) ? function (cb) { C.findByCode(asCode, cb); } : function (cb) { C.searchUsers(typed, cb); };
      lookup(function (err, rows) {
        sres.textContent = '';
        if (err) { sres.appendChild(mk('p', 'ccEmpty', C.message(err))); return; }
        if (!rows.length) { sres.appendChild(mk('p', 'ccEmpty', asCode.length === 6 && lookup.length && /^[A-Z0-9]{6}$/.test(asCode) ? '找不到這個代碼的玩家。' : '找不到這個名字的玩家。')); return; }
        rows.forEach(function (u) {
          const r = mk('div', 'srow'); r.appendChild(mk('span', 'nm', u.name + (u.lv ? '　Lv.' + u.lv : '')));
          const qb = mk('button', 'btn', 'QR'); qb.type = 'button'; qb.addEventListener('click', function () { qrShow(u.name, u.code); });
          const ab = mk('button', 'btn primary', '加好友'); ab.type = 'button';
          ab.addEventListener('click', function () { ab.disabled = true; C.addFriend(u.code, function (e2, name) { ab.disabled = false; if (e2) { say(C.message(e2)); return; } say('已和 ' + name + ' 成為好友。'); renderSocial(); }); });
          r.appendChild(qb); r.appendChild(ab); sres.appendChild(r);
        });
      });
    };
    sbtn.addEventListener('click', doSearch); sinp.addEventListener('keydown', function (e) { if (e.key === 'Enter') doSearch(); });
    srow.appendChild(sinp); srow.appendChild(sbtn); b.appendChild(srow); b.appendChild(sres);
    const row = mk('div', 'soc-row'), inp = mk('input'); inp.type = 'text'; inp.maxLength = 6; inp.placeholder = '輸入朋友的代碼'; inp.autocapitalize = 'characters'; inp.autocomplete = 'off';
    const add = mk('button', 'btn primary', '加好友'); add.type = 'button';
    add.addEventListener('click', function () { add.disabled = true; C.addFriend(inp.value, function (err, name) { add.disabled = false; if (err) { say(C.message(err)); return; } say('已和 ' + name + ' 成為好友。'); renderSocial(); }); });
    row.appendChild(inp); row.appendChild(add); b.appendChild(row);
    const fl = mk('div'); b.appendChild(fl);
    // 先顯示上次的好友列表，再更新，不用每次都等
    const paint = function (rows) {
      lsSet('rr_friends', JSON.stringify(rows.slice(0, 40).map(function (f) { return { uid: f.uid, name: f.name, lv: f.lv, online: f.online, seen: f.seen, room: f.room, clan: f.clan }; })));
      fl.textContent = '';
      if (!rows.length) { fl.appendChild(mk('p', 'note', '還沒有好友。把上面的代碼傳給朋友，或輸入他的代碼。')); return; }
      rows.forEach(function (f) {
        const r = mk('div', 'srow'); r.appendChild(mk('span', f.online ? 'dotOn' : 'dotOff'));
        const nm = mk('span', 'nm', f.name); statsLink(nm, f.uid, f.name); nm.appendChild(mk('small', null, '　Lv.' + f.lv + (f.clan ? ' [' + f.clan + ']' : '') + (f.online ? (f.room ? '，在房間 ' + f.room : '，線上') : '，' + (seenText(f.seen) || '離線')))); r.appendChild(nm);
        if (f.online && f.room) { const j = mk('button', 'btn primary', '加入'); j.type = 'button'; j.addEventListener('click', function () { $('scrSocial').classList.add('hide'); $('codeInput').value = f.room; joinRoom(); }); r.appendChild(j); }
        if (Net.code && Net.code()) { const iv = mk('button', 'btn', '邀請'); iv.type = 'button'; iv.addEventListener('click', function () { iv.disabled = true; RR.Cloud.inviteSend(f.uid, Net.code(), S.gmode, function (e) { iv.textContent = e ? '失敗' : '已送出'; }); }); r.appendChild(iv); }
        const del = mk('button', 'btn', '刪除'); del.type = 'button'; del.addEventListener('click', function () { C.removeFriend(f.uid, function () { renderSocial(); }); }); r.appendChild(del);
        fl.appendChild(r);
      });
    };
    let cached = null; try { cached = JSON.parse(ls('rr_friends') || 'null'); } catch (e) {}
    if (Array.isArray(cached) && cached.length) { paint(cached); fl.appendChild(mk('p', 'note wait', '更新中…')); }
    else fl.appendChild(mk('p', 'note wait', '讀取中…'));
    C.friends(guard(paint));
  } else if (socTab === 'clan') {
    b.appendChild(mk('p', 'note wait', '讀取中…'));
    C.clan(guard(function (info) {
      if (!info) {
        socNote('加入拾荒團後，每局得到的金幣數會同時累積成拾荒團積分。本週積分決定段位，每週一重算。');
        // 申請中的拾荒團：被批准就自動加入
        const pend = mk('div'); b.appendChild(pend);
        C.checkApply(function (e2, r) {
          if (renderSocial.token !== token || e2 || !r) return;
          if (r.state === 'joined') { say('「' + r.name + '」批准了你的申請，已加入拾荒團。'); renderSocial(); return; }
          if (r.state === 'rejected') { pend.appendChild(mk('p', 'note', '你申請的拾荒團' + (r.name ? '「' + r.name + '」' : '') + '沒有通過，可以再找其他拾荒團。')); return; }
          if (r.state === 'wait') { pend.appendChild(mk('p', 'note', '已申請加入「' + r.name + '」，等待團長或副團長批准。')); const cx = mk('button', 'btn', '取消申請'); cx.type = 'button'; cx.addEventListener('click', function () { C.cancelApply(function () { renderSocial(); }); }); pend.appendChild(cx); }
        });
        const r1 = mk('div', 'soc-row'), tag = mk('input'); tag.type = 'text'; tag.maxLength = 4; tag.placeholder = '邀請代碼（4 碼）'; tag.autocapitalize = 'characters';
        const jb = mk('button', 'btn primary', '加入'); jb.type = 'button';
        jb.addEventListener('click', function () { jb.disabled = true; C.joinClan(tag.value, function (err, c) { jb.disabled = false; if (err) { say(C.message(err)); return; } say('已加入拾荒團「' + c.name + '」。'); renderSocial(); }); });
        r1.appendChild(tag); r1.appendChild(jb); b.appendChild(r1);
        const r2 = mk('div', 'soc-row'), nm = mk('input'); nm.type = 'text'; nm.maxLength = 12; nm.placeholder = '新拾荒團名稱';
        const cb = mk('button', 'btn', '建立（200 金幣）'); cb.type = 'button';
        cb.addEventListener('click', function () {
          const q = prog(); if (q.coins < 200) { say('金幣不夠：建立拾荒團要 200 金幣，你有 ' + q.coins + '。'); return; }
          cb.disabled = true;
          C.createClan(nm.value, function (err, c) { cb.disabled = false; if (err) { say(C.message(err)); return; } const q2 = prog(); q2.coins -= 200; progSave(q2); renderProg(); say('拾荒團「' + c.name + '」建立完成。把代碼 ' + c.tag + ' 傳給朋友就能加入。'); renderSocial(); });
        });
        r2.appendChild(nm); r2.appendChild(cb); b.appendChild(r2);
        // 瀏覽拾荒團：看得到每個拾荒團的設定，依類型直接加入或申請
        b.appendChild(mk('div', 'sec', '尋找拾荒團'));
        const bl = mk('div'); bl.appendChild(mk('p', 'ccEmpty', '讀取中…')); b.appendChild(bl);
        C.browseClans(function (e3, rows) {
          if (renderSocial.token !== token) return; bl.textContent = '';
          if (e3) { bl.appendChild(mk('p', 'ccEmpty', C.message(e3))); return; }
          if (!rows.length) { bl.appendChild(mk('p', 'ccEmpty', '還沒有拾荒團，建立第一個吧。')); return; }
          const myLv = levelOf(prog().xp), pending = C.me() && C.me().pendClan;
          rows.forEach(function (c) {
            const card = clanCard(c), t = c.type || 'open', full = (c.count | 0) >= 30, lowLv = (c.minLv | 0) > myLv;
            const bt = mk('button', 'btn' + (t === 'invite' ? '' : ' primary'), full ? '已滿' : lowLv ? '需要 Lv ' + (c.minLv | 0) : t === 'open' ? '加入' : t === 'approve' ? (pending === c.id ? '已申請' : '申請加入') : '僅限邀請');
            bt.type = 'button'; bt.disabled = full || lowLv || t === 'invite' || (t === 'approve' && !!pending);
            bt.addEventListener('click', function () {
              bt.disabled = true;
              if (t === 'open') C.joinOpenClan(c.id, function (err, cl) { bt.disabled = false; if (err) { say(C.message(err)); return; } say('已加入拾荒團「' + cl.name + '」。'); renderSocial(); });
              else C.applyClan(c.id, function (err) { if (err) { bt.disabled = false; say(C.message(err)); return; } say('已送出申請，團長或副團長批准後就會加入「' + c.name + '」。'); renderSocial(); });
            });
            card.appendChild(bt); bl.appendChild(card);
          });
        });
      } else {
        const wsNow = info.clan.wk === C.weekId() ? (info.clan.wscore | 0) : 0, ti = C.tierOf(wsNow), bi = info.clan.best | 0, TT = C.TIERS;
        b.appendChild(clanCard(Object.assign({}, info.clan, { count: info.members.length }), ['累計 ' + (info.clan.score | 0) + ' 分']));
        const staff = info.clan.owner === RR.Cloud.uid() || (info.clan.deputies || []).indexOf(RR.Cloud.uid()) >= 0;
        if (staff) {
          const setWrap = mk('div'), sb = mk('button', 'btn', '拾荒團設定'); sb.type = 'button'; sb.style.margin = '0 0 8px';
          sb.addEventListener('click', function () { if (setWrap.firstChild) { setWrap.textContent = ''; return; } setWrap.appendChild(clanSettingsForm(info.clan, renderSocial)); });
          b.appendChild(sb); b.appendChild(setWrap);
          // 加入申請
          const rq = mk('div'); b.appendChild(rq);
          C.clanReqs(function (e4, rows) {
            if (renderSocial.token !== token || e4 || !rows.length) return;
            rq.appendChild(mk('div', 'sec', '加入申請（' + rows.length + '）'));
            rows.forEach(function (x) {
              const r = mk('div', 'srow'); r.appendChild(mk('span', 'nm', (x.name || '玩家') + (x.lv ? '　Lv.' + x.lv : '')));
              const ok = mk('button', 'btn primary', '批准'), no = mk('button', 'btn', '拒絕'); ok.type = no.type = 'button';
              ok.addEventListener('click', function () { C.answerReq(x.uid, true, function (err) { if (err) say(C.message(err)); else mtoast('已批准，對方下次打開拾荒團頁就會加入'); renderSocial(); }); });
              no.addEventListener('click', function () { C.answerReq(x.uid, false, function (err) { if (err) say(C.message(err)); renderSocial(); }); });
              r.appendChild(ok); r.appendChild(no); rq.appendChild(r);
            });
          });
        }
        b.appendChild(mk('p', 'note', '邀請代碼（給朋友輸入就能加入）'));
        { const tb2 = mk('button', 'btn', '段位與輪換說明'); tb2.type = 'button'; tb2.style.margin = '0 0 8px'; tb2.addEventListener('click', openTierInfo); b.appendChild(tb2); }
        b.appendChild(mk('p', 'note', '本週 ' + wsNow + ' 分，段位 ' + TT[ti].n + (ti < TT.length - 1 ? '（下一階 ' + TT[ti + 1].n + ' 還差 ' + (TT[ti + 1].min - wsNow) + ' 分）' : '') + '；歷史最高 ' + TT[bi].n));
        b.appendChild(mk('div', 'bigcode', info.clan.tag));
        { const cc = mk('button', 'btn primary', '打開拾荒團聊天'); cc.type = 'button'; cc.style.width = '100%'; cc.style.margin = '6px 0 10px'; cc.addEventListener('click', function () { $('scrSocial').classList.add('hide'); renderSocial.token = null; clanFrom = 'social'; clanOpen(); }); b.appendChild(cc); }
        const isLeader = info.clan.owner === RR.Cloud.uid(), deps = info.clan.deputies || [];
        const roleOf = function (m) { return m.uid === info.clan.owner ? '團長' : deps.indexOf(m.uid) >= 0 ? '副團長' : '團員'; };
        const my = RR.Cloud.uid();
        const amDep = deps.indexOf(my) >= 0;
        // 名單只出現一次：排名列上直接放管理按鈕（踢出、設副團長、轉移團長），放在分數前面
        socRows(info.members.map(function (m) { return Object.assign({}, m, { name: (m.name || '玩家') + ' 〔' + roleOf(m) + '〕' + (seenText(m.seen) ? '・' + seenText(m.seen) : '') }); }), function (v) { return v + ' 分'; }, '', function (r) {
          const m = info.members.find(function (x) { return x.uid === r.uid; });
          if (!m || m.uid === info.clan.owner || m.uid === my || !(isLeader || amDep)) return null;
          const isDep = deps.indexOf(m.uid) >= 0, box = mk('span', 'socAct', null);
          if (isLeader) {
            const bt = mk('button', 'btn', isDep ? '取消副團長' : '設為副團長'); bt.type = 'button';
            bt.addEventListener('click', function (e) { e.stopPropagation(); C.setDeputy(m.uid, !isDep, function (err) { if (err) say(C.message(err)); renderSocial(); }); });
            box.appendChild(bt);
            const tb = mk('button', 'btn', '轉移團長'); tb.type = 'button';
            tb.addEventListener('click', function (e) { e.stopPropagation(); ask('確定把團長轉給「' + (m.name || '玩家') + '」？你會變成團員。', function () { C.transferLeader(m.uid, function (err) { if (err) say(C.message(err)); renderSocial(); }); }); });
            box.appendChild(tb);
          }
          if (isLeader || !isDep) {
            const kb = mk('button', 'btn kickBtn', '踢出'); kb.type = 'button';
            kb.addEventListener('click', function (e) { e.stopPropagation(); ask('確定要把「' + (m.name || '玩家') + '」踢出拾荒團？', function () { C.kickMember(m.uid, function (err) { if (err) say(C.message(err)); renderSocial(); }); }); });
            box.appendChild(kb);
          }
          return box;
        });
        const lv = mk('button', 'btn', '退出拾荒團'); lv.type = 'button'; lv.addEventListener('click', function () { C.leaveClan(function (err) { if (err) say(C.message(err)); renderSocial(); }); }); b.appendChild(lv);
      }
      b.appendChild(mk('div', 'sec', '拾荒團排行榜（本週）'));
      C.topClans(function (err, rows) {
        if (err || renderSocial.token !== token) return;
        if (!rows.length) { socNote('本週還沒有拾荒團得分。'); return; }
        rows.forEach(function (c, i) { const r = mk('div', 'srow' + (C.me() && C.me().clan === c.id ? ' me' : '')); r.appendChild(mk('span', 'rk', String(i + 1))); const nm = mk('span', 'nm', ''); nm.appendChild(clanBadgeEl(c.badge)); nm.appendChild(document.createTextNode(' ' + c.name)); nm.appendChild(mk('small', null, '　' + (c.count | 0) + ' 人・' + CLAN_TYPE[c.type || 'open'])); r.appendChild(nm); r.appendChild(mk('span', 'sc', (c.wscore | 0) + ' 分 · ' + C.TIERS[C.tierOf(c.wscore)].n));
          if (!(C.me() && C.me().clan) && (c.count | 0) < 30 && (c.type || 'open') === 'open') { const j = mk('button', 'btn primary', '+'); j.type = 'button'; j.title = '加入拾荒團'; j.addEventListener('click', function () { j.disabled = true; C.joinOpenClan(c.id, function (err, cl) { j.disabled = false; if (err) { say(C.message(err)); return; } say('已加入拾荒團「' + cl.name + '」。'); renderSocial(); }); }); r.appendChild(j); }
          b.appendChild(r); });
      });
    }));
  }
}
// 結算左側的角色照：贏了亮色加光芒，輸了灰暗；多人局下排是隊友的小照片
function resHero(win) {
  const el = $('resHero'); el.textContent = ''; el.className = win ? 'win' : 'lose';
  const im = new Image(); im.alt = ''; im.src = 'img/hero-' + (myLook().c | 0) % 8 + '.webp'; el.appendChild(im); heroLive(el, win ? 'win' : 'lose');
  const mates = (S.roster || []).filter(function (q) { return q.id !== S.myId; }).slice(0, 3);
  if (S.mode !== 'solo' && mates.length) { const d = mk('div', 'mates'); mates.forEach(function (q) { const m = new Image(); m.alt = ''; m.style.borderColor = CSSCOL[q.slot % 4]; rmThumb(q.c | 0, m); d.appendChild(m); }); el.appendChild(d); }
}
function resStat(icon, txt, label) { const sm = document.createElement('small'); sm.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icon + '</svg>'; sm.appendChild(document.createTextNode(txt)); sm.setAttribute('aria-label', label); return sm; }
const RS_SKULL = '<path d="M12 3a8 8 0 0 0-8 8c0 2.700 1.300 4.700 3 6v3h10v-3c1.700-1.300 3-3.300 3-6a8 8 0 0 0-8-8zM10 20v-2M14 20v-2"/><circle cx="9" cy="11.500" r="1.600"/><circle cx="15" cy="11.500" r="1.600"/>', RS_COIN = '<circle cx="12" cy="12" r="8.500"/><path d="M14.500 9c-.5-1-1.400-1.400-2.500-1.400-1.500 0-2.500.8-2.500 2 0 2.900 5 1.600 5 4.600 0 1.300-1.100 2.200-2.500 2.200-1.300 0-2.200-.5-2.700-1.600M12 6v12"/>';
/* 結算演出：星星一顆顆落下 → 金幣滾動 → 經驗條往前跑，跑滿就升級 */
let rpTO = [], rpRaf = 0;
function resParty(win, stars) {
  rpTO.forEach(clearTimeout); rpTO = []; cancelAnimationFrame(rpRaf); const on = function () { return !$('scrResult').classList.contains('hide'); }, at = function (ms, fn) { rpTO.push(setTimeout(function () { if (on()) fn(); }, ms)); };
  const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, FX = RR.FX, gold = ['#ffe066', '#ffc21a', '#ffffff'];
  $('resStars').querySelectorAll('span').forEach(function (s, k) { at(250 + k * 180, function () { Sfx.tone(520 * Math.pow(1.26, k), 0.16, 'triangle', 0.14, 780 * Math.pow(1.26, k)); if (FX) FX.burstEl(s, { n: 12, size: 4, speed: 260, life: 0.55, color: gold }); }); });
  if (win && stars >= 3) at(820, function () { if (FX) FX.confetti(); });
  const chip = $('resGain').querySelector('.coinIc'), tx = chip && chip.nextSibling, cn = tx ? parseInt(String(tx.textContent).replace(/[^0-9]/g, ''), 10) || 0 : 0;
  const x1 = prog().xp, x0 = Math.min(x1, S.xpFrom == null ? x1 : S.xpFrom), box = $('resXp'); box.classList.toggle('hide', x1 <= x0); if (x1 <= x0) return;
  let lv = levelOf(x0); const T0 = 750, D = Math.min(2200, 900 + (levelOf(x1) - lv) * 450);
  const draw = function (x) {
    const l = levelOf(x), a = xpAt(l), b = l >= LV_MAX ? a + 1 : xpAt(l + 1); $('rxLv').textContent = l; $('rxFill').style.transform = 'scaleX(' + Math.max(0, Math.min(1, l >= LV_MAX ? 1 : (x - a) / (b - a))).toFixed(3) + ')'; $('rxN').textContent = '+' + Math.round(x - x0);
    if (l > lv) { lv = l; const e = $('rxLv'); e.classList.remove('up'); void e.offsetWidth; e.classList.add('up'); [523, 659, 784, 1047].forEach(function (f, i) { setTimeout(function () { Sfx.tone(f, 0.16, 'triangle', 0.13, f * 1.02); }, i * 75); }); if (FX) FX.burstEl(e, { n: 26, size: 5, speed: 380, life: 0.8, color: gold }); }
  };
  if (still) { draw(x1); return; }
  draw(x0); if (tx && cn) tx.textContent = '+0'; const t0 = performance.now(); let tick = 0;
  const step = function (t) {
    if (!on()) { draw(x1); if (tx && cn) tx.textContent = '+' + cn; return; }
    const k = Math.max(0, Math.min(1, (t - t0 - T0) / D)), e = 1 - Math.pow(1 - k, 2.2); draw(x0 + (x1 - x0) * e); if (tx && cn) tx.textContent = '+' + Math.round(cn * Math.min(1, e * 1.25));
    if (k > 0 && k < 1 && t - tick > 70) { tick = t; Sfx.tone(700 + k * 500, 0.03, 'square', 0.025, 760 + k * 500); } if (k < 1) rpRaf = requestAnimationFrame(step);
  };
  rpRaf = requestAnimationFrame(step);
}
function showResultBR(e) {
  const host = S.mode === 'host', solo = S.mode === 'solo';
  const mine = (e.stats || []).filter(function (p) { return p.id === S.myId; })[0] || { rank: e.stats ? e.stats.length : 1, kills: 0 };
  const win = mine.rank === 1, n = e.stats ? e.stats.length : 1;
  $('resTitle').textContent = win ? '第 1 名！你活到最後' : '第 ' + mine.rank + ' 名'; $('resTitle').style.color = '';
  const stars = win ? 3 : mine.rank <= 3 ? 2 : 1, sb = $('resStars'); sb.textContent = '';
  for (let k = 0; k < 3; k++) { const x = document.createElement(k < stars ? 'span' : 'i'); x.textContent = '★'; sb.appendChild(x); }
  $('resText').textContent = '淘汰 ' + (mine.kills || 0) + ' 人';
  const p = prog(), coins = 15 + (mine.kills || 0) * 15 + (win ? 60 : mine.rank <= 3 ? 20 : 0); S.xpFrom = p.xp; p.coins += coins; p.xp += coins + 10; if (win) p.m[0] += 1; progSave(p);
  gainSet('金幣 +' + coins + '，經驗 +' + (coins + 10) + afterMatch('br', win, 1, null, coins, { score: (mine.kills || 0) * 100 + (n - mine.rank + 1) * 50, kills: mine.kills || 0, deaths: win ? 0 : 1, rank: mine.rank, mvp: win, n: n }));
  resHero(win); const st = $('resStats'); st.textContent = '';
  (e.stats || []).slice().sort(function (a, b) { return a.rank - b.rank; }).forEach(function (q) {
    const row = document.createElement('div'); row.className = 'prow' + (q.rank === 1 ? '' : ' dead');
    const dot = document.createElement('i'); dot.style.background = CSSCOL[q.slot % 4];
    const nm = document.createElement('span'); nm.textContent = '#' + q.rank + '　' + q.name; if (q.id === S.myId) row.classList.add('me');
    const sm = resStat(RS_SKULL, String(q.kills || 0), '淘汰 ' + (q.kills || 0));
    row.appendChild(dot); row.appendChild(nm); row.appendChild(sm); st.appendChild(row);
  });
  st.classList.remove('hide');
  $('resNext').classList.add('hide'); $('resRetry').classList.toggle('hide', !solo); $('resLobby').classList.toggle('hide', !host); $('resWait').classList.toggle('hide', host || solo);
  setTimeout(function () { if (S.mode && Game.state().phase !== 'play') { show('scrResult'); resParty(win, stars); } }, 900);
}
function showResult(e) {
  if (S.gmode === 'br') { showResultBR(e); return; }
  const host = S.mode === 'host', solo = S.mode === 'solo';
  if (e.win) { const best = parseInt(ls('rr_best') || '0', 10); if (e.day > best) lsSet('rr_best', String(e.day)); }
  $('resTitle').textContent = e.win ? '第 ' + e.day + ' 天完成！' : '任務失敗';
  $('resTitle').style.color = e.win ? '' : '#b8432b';
  const stars = starsOf(e);   // 畫面上的星星和算獎勵用的是同一套
  const sb = $('resStars'); sb.textContent = '';
  for (let k = 0; k < 3; k++) { const x = document.createElement(k < stars ? 'span' : 'i'); x.textContent = '★'; sb.appendChild(x); }
  { const c0 = prog().coins, txt = progOnResult(e, stars), mine = (e.stats || []).filter(function (q) { return q.id === S.myId; })[0];
    let best = null; (e.stats || []).forEach(function (q) { if (q.earned > 0 && (!best || q.earned > best.earned)) best = q; });
    gainSet(txt + afterMatch(['hunt', 'td', 'escape', 'relic'].indexOf(S.gmode) >= 0 ? S.gmode : 'coop', !!e.win, e.day, mine, prog().coins - c0,
      { score: mine ? (mine.earned | 0) : (e.money | 0), kills: mine ? mine.mk | 0 : 0, deaths: mine && !mine.alive ? 1 : 0, mvp: !!(mine && best && best.id === mine.id && (e.stats || []).length > 1), n: (e.stats || []).length })); }
  let top = null; if (e.stats) e.stats.forEach(function (p) { if (p.earned > 0 && (!top || p.earned > top.earned)) top = p; });
  const hunt = S.gmode === 'hunt', td = S.gmode === 'td';
  if (hunt) $('resTitle').textContent = e.win ? '清剿第 ' + e.day + ' 關完成！' : '清剿失敗';
  const lose = e.why === 'time' ? '時間到' : '全員被抓', upto = '　止步第 ' + e.day + (hunt ? ' 關' : ' 天');
  $('resText').textContent = (hunt ? '擊倒 ' + (e.stats || []).reduce(function (n, q) { return n + (q.mk | 0); }, 0) + ' 隻　$' + e.money + ' / $' + e.quota : '$' + e.money + ' / $' + e.quota) + (e.win ? '　剩 ' + e.time + ' 秒' : '　' + lose + upto);
  if ((S.gmode === 'escape' || S.gmode === 'relic') && e.ec) {   // 逃離出口／奪寶：看人數／座數與剩餘時間
    const esc = S.gmode === 'escape', unit = esc ? ' 人' : ' 座';
    $('resTitle').textContent = e.win ? (esc ? '成功逃出！' : '奪寶成功！') : (esc ? '沒能逃出去' : '奪寶失敗');
    $('resText').textContent = (esc ? '逃出 ' : '搶到 ') + e.ec[0] + ' / ' + e.ec[1] + unit + (e.win ? '　剩 ' + e.time + ' 秒' : '　' + lose);
  }
  if (td) {
    $('resTitle').textContent = e.win ? '死守第 ' + e.day + ' 關守住了！' : '回收車被攻破';
    $('resText').textContent = e.win ? '回收車 ' + e.core + ' / 100' : '止步第 ' + e.day + ' 關';
  }
  if (e.why === 'race') {   // 賽車：完賽看用時，成績上傳排行榜（圈數榜、完賽時間榜）；雙人房只看誰先到
    const duelRace = !solo && !!(e.rr && e.rr.id), rw = duelRace ? e.rr.id === S.myId : !!e.win;
    $('resTitle').textContent = rw ? '完賽！' : duelRace ? '對手先到終點' : '比賽失敗';
    let rtxt = rw && e.rr ? '用時 ' + e.rr.time.toFixed(1) + ' 秒（' + e.rr.laps + ' 圈）。' : duelRace ? e.rr.name + ' 先完賽了。' : '中途被淘汰。';
    if (rw && e.rr && e.rr.n > 1) rtxt = '第 ' + e.rr.rank + ' 名（共 ' + e.rr.n + ' 台）・' + rtxt;
    if (rw && RR.raceLapBest > 1) rtxt += '最快一圈 ' + RR.raceLapBest.toFixed(2) + ' 秒。';
    // 每條賽道記住個人最佳時間（存在這台裝置上）
    if (rw && e.rr && e.rr.map != null) {
      const key = 'rr_raceBest_' + e.rr.map, old = parseFloat(ls(key));
      if (!(old > 0) || e.rr.time < old) { lsSet(key, String(e.rr.time)); rtxt += old > 0 ? '　新紀錄！（舊紀錄 ' + old.toFixed(1) + ' 秒）' : '　這條賽道的第一筆紀錄！'; }
      else rtxt += '　個人最佳 ' + old.toFixed(1) + ' 秒';
    }
    $('resText').textContent = rtxt;
    if (solo && e.win && e.rr && RR.Cloud && RR.Cloud.ready()) { RR.Cloud.submit('race', e.rr.laps); RR.Cloud.submit('racet', 99999 - Math.floor(e.rr.time * 10)); }
  }
  resHero(e.why === 'race' ? $('resTitle').textContent === '完賽！' : !!e.win); const st = $('resStats'); st.textContent = '';
  if (!solo && e.stats) e.stats.forEach(function (p) {
    const row = document.createElement('div'); row.className = 'prow' + (p.alive ? '' : ' dead');
    const dot = document.createElement('i'); dot.style.background = CSSCOL[p.slot % 4];
    const nm = document.createElement('span'); nm.textContent = p.name;
    if (p.id === S.myId) row.classList.add('me');
    row.appendChild(dot); row.appendChild(nm);
    if (top && top.id === p.id) { const mv = document.createElement('span'); mv.className = 'mvp'; mv.textContent = 'MVP'; row.appendChild(mv); }
    if (!hunt && e.why !== 'race') row.appendChild(resStat(RS_COIN, String(p.earned | 0), '賣出 $' + (p.earned | 0)));
    row.appendChild(resStat(RS_SKULL, String(p.mk | 0), '擊倒怪物 ' + (p.mk | 0) + ' 隻')); st.appendChild(row);
  });
  st.classList.toggle('hide', solo || !e.stats);
  $('resNext').classList.toggle('hide', !(e.win && (host || solo)));
  $('resNext').textContent = S.sim && S.sim.maxDay && S.sim.day >= S.sim.maxDay ? '通關，回大廳' : ['coop', undefined].indexOf(S.gmode) >= 0 ? '下一天' : '下一關';
  $('resRetry').classList.toggle('hide', !(!e.win && solo));
  $('resLobby').classList.toggle('hide', !(!e.win && host));
  $('resWait').classList.toggle('hide', host || solo);
  setTimeout(function () { if (S.mode && Game.state().phase !== 'play') { show('scrResult'); resParty(!!e.win, stars); } }, e.win ? 400 : 1000);
}

/* ---------- 綁定 ---------- */
function bind() {
  Array.prototype.forEach.call(document.querySelectorAll('.prov'), function (b) {
    const name = b.dataset.provider;
    if (RR.CONFIG.providers && RR.CONFIG.providers[name] === false) { b.classList.add('hide'); return; }
    if (!Auth.configured()) b.classList.add('off');
    if (name === 'google' && Auth.gisReady()) {   // 加到主畫面：用 Google 官方按鈕取代
      const box = document.createElement('div'); box.className = 'gisBox'; b.parentNode.replaceChild(box, b);
      Auth.gisButton(box, function (e) { say(Auth.message(e)); }); return;
    }
    b.addEventListener('click', function () {
      Sfx.unlock();
      if (name !== 'guest' && Auth.standalone() && !RR.CONFIG.googleClientId) { say('加到主畫面的版本無法用社群登入（iPhone 限制）。請用 Safari 開啟，或先用訪客登入。'); return; }
      Auth.signIn(name).catch(function (e) { if (!e || e.code !== 'auth/popup-closed-by-user') say(Auth.message(e)); });
    });
  });
  if (!Auth.configured()) $('loginNote').textContent = '社群登入尚未設定金鑰（見 README），目前可用訪客登入。';
  $('guestBtn').addEventListener('click', function () { Sfx.unlock(); Auth.guest(); });
  $('logoutBtn').addEventListener('click', function () { Auth.signOut(); });
  $('delData').addEventListener('click', function () {
    ask('確定刪除所有資料？進度、排行榜、好友、拾荒團都會刪除，無法復原。', function () {
      const wipeLocal = function () {
        Object.keys(localStorage).forEach(function (k) { if (/^rr_/.test(k)) { try { localStorage.removeItem(k); } catch (e) {} } });
      };
      const reload = function () { location.reload(); };
      if (!RR.Cloud || !RR.Cloud.ready()) { wipeLocal(); RR.Auth.signOut().then(reload); return; }
      RR.Cloud.deleteMyData(function (e) {
        if (e) { say(e.code === 'owner' ? '你是團長，請先把團長位子轉給別人再刪除資料。' : '刪除失敗：' + (e.code || e.message || '未知錯誤') + '，請再試一次。'); return; }
        RR.Auth.deleteAccount().then(function () { wipeLocal(); say('資料已刪除。', reload); }, function (err) {
          wipeLocal();
          say(err && err.code === 'auth/requires-recent-login' ? '雲端資料已刪除。登入帳號需要重新登入後才能刪除，請先登出、登入一次後再按一次。' : '雲端資料已刪除，但登入帳號刪除失敗：' + ((err && err.code) || '未知錯誤'), reload);
        });
      });
    });
  });
  $('nick').addEventListener('change', function () {
    const v = $('nick').value.trim();
    if (!v) { const u = Auth.user(); $('nick').value = u ? u.name : ''; return; }
    Auth.setNick(v); RR.Cloud.saveSoon();
    const pen = $('nickPen'); pen.textContent = '已儲存'; pen.classList.add('saved'); pen.classList.remove('pulse');
    try { localStorage.setItem('rr_named', '1'); } catch (e) {}
    setTimeout(function () { pen.textContent = '改名'; pen.classList.remove('saved'); }, 2000);
  });
  $('nick').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('nick').blur(); });

  $('soloBtn').addEventListener('click', function () { startSolo('coop'); });
  Array.prototype.forEach.call($('modeStrip').querySelectorAll('.mcard'), function (b) { b.addEventListener('click', function () { lsSet('rr_mode', b.dataset.mode); Sfx.tone(520, 0.04, 'square', 0.04); refreshLobby(); }); });
  // 滑鼠滾輪：模式列與上方功能列都能橫向滑；模式列上滾輪＝上下切換模式
  const wheelX = function (el) { el.addEventListener('wheel', function (e) { if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return; e.preventDefault(); el.scrollLeft += e.deltaY; }, { passive: false }); };
  wheelX(document.querySelector('.lbSide'));
  $('modeStrip').addEventListener('wheel', function (e) {
    e.preventDefault();
    const kids = Array.prototype.slice.call($('modeStrip').querySelectorAll('.mcard')).filter(function (b) { return !b.classList.contains('hide'); }), cur = Math.max(0, kids.findIndex(function (b) { return b.dataset.mode === selMode(); }));
    const next = kids[Math.max(0, Math.min(kids.length - 1, cur + (e.deltaY > 0 || e.deltaX > 0 ? 1 : -1)))];
    if (next && next.dataset.mode !== selMode()) { lsSet('rr_mode', next.dataset.mode); Sfx.tone(520, 0.04, 'square', 0.04); refreshLobby(); }
    if (next) { const pg = next.closest('.casPage'); if (pg) { const strip = $('modeStrip'); strip.scrollTo({ left: Array.prototype.indexOf.call(strip.querySelectorAll('.casPage'), pg) * strip.clientWidth, behavior: 'smooth' }); } }   // 只捲模式列自己，不讓 scrollIntoView 把整個頁面橫向捲走
  }, { passive: false });
  // 大廳角色可用滑鼠或手指左右拖曳轉動
  (function () { const cv = $('lobbyChar'); let lastX = null; cv.addEventListener('pointerdown', function (e) { lastX = e.clientX; cv.setPointerCapture(e.pointerId); }); cv.addEventListener('pointermove', function (e) { if (lastX == null) return; Game.previewSpin(cv, e.clientX - lastX); lastX = e.clientX; }); const up = function () { lastX = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); })();
  $('optChip').addEventListener('click', recOptsOpen);
  $('roOk').addEventListener('click', function () { $('recOpts').classList.add('hide'); refreshLobby(); });
  $('casHelp').addEventListener('click', function () { const k = selMode(); $('casHelpT').textContent = LOBBY_MODE[k] + '玩法'; $('casHelpB').textContent = CAS_HELP[k] || '這個模式的說明還沒寫好。'; $('casHelpM').classList.remove('hide'); });
  $('casHelpX').addEventListener('click', function () { $('casHelpM').classList.add('hide'); if (casHelpFromSet) { casHelpFromSet = false; casSetOpen(); } });   // 從休閒設定點進來的，按完成回到設定
  // 休閒設定：只放休閒相關項目，音量與 FPS 和主設定共用同一組儲存值
  $('roomOpen').addEventListener('click', roomOpen);
  $('roomX').addEventListener('click', function () { $('roomM').classList.add('hide'); });
  $('casSetX').addEventListener('click', function () { $('casSetM').classList.add('hide'); });
  $('casSetHelp').addEventListener('click', function () { $('casSetM').classList.add('hide'); $('casHelp').click(); casHelpFromSet = true; });
  $('casSfx').addEventListener('input', function () { $('setSfx').value = $('casSfx').value; Sfx.setVolume(parseFloat($('casSfx').value)); lsSet('rr_sfx', $('casSfx').value); });
  $('casMusic').addEventListener('input', function () { $('setMusic').value = $('casMusic').value; RR.Music.setVolume(parseFloat($('casMusic').value)); lsSet('rr_music', $('casMusic').value); });
  $('casFps').addEventListener('change', function () { $('setFps').checked = $('casFps').checked; lsSet('rr_fps', $('casFps').checked ? '1' : '0'); Game.settings.showFps = $('casFps').checked; });
  tabInit();
  $('hubMain').addEventListener('click', function () { hubEnter('main'); });
  $('hubCas').addEventListener('click', function () { hubEnter('casual'); });
  $('lbHub').addEventListener('click', function () { hubCat = null; show('scrHub'); });   // 回到分類後，之後各頁按返回也回到大廳
  $('goBtn').addEventListener('click', function () { const m = selMode(), b = $('modeStrip').querySelector('[data-mode="' + m + '"]'); recentAdd(m); if (b) $(b.dataset.go).click(); });
  $('mapChip').addEventListener('click', function () { if (selMode() === 'card') { cardOptsOpen(); return; } if (selMode() === 'race') { raceTracksRender(); $('raceOpts').classList.remove('hide'); return; } renderMapGrid(); show('scrMap'); });
  $('coOk').addEventListener('click', function () { $('cardOpts').classList.add('hide'); refreshLobby(); });
  $('cardOpen').addEventListener('click', function () { if (duel.on && duel.g === 'card') duelLeave(); show('scrCard'); RR.Cards.start(cardOpts()); });
  $('cardDuelHost').addEventListener('click', function () { duelHostCreate('card'); });
  $('cardDuelJoin').addEventListener('click', function () { duelJoin('card'); });
  RR.Cards.hooks({
    back: function () { duelLeave(); showMenu(); },
    open: function () { show('scrCard'); },
    send: function (m) { if (duel.host) { if (duel.guest) Net.sendTo(duel.guest, m); } else Net.send(m); },
    sfx: function (k) { try { if (k === 'play') Sfx.tone(520, 0.05, 'square', 0.05, 700); else if (k === 'draw') Sfx.tone(330, 0.05, 'triangle', 0.05); else if (k === 'win') Sfx.tone(660, 0.25, 'triangle', 0.1, 1320); else if (k === 'lose') Sfx.tone(300, 0.3, 'sawtooth', 0.06, 150); else if (k === 'no') Sfx.tone(160, 0.08, 'square', 0.05); } catch (e) {} },
    award: function (win, opp) {
      const p = prog(), lv0 = levelOf(p.xp), coins = win ? 20 + opp * 10 : 5, xp = coins + 10;
      p.coins += coins; p.xp += xp; p.st.games += 1; if (win) p.st.wins += 1; addWeekPts(p, coins); progSave(p); renderProg();
      if (win && RR.Cloud && RR.Cloud.ready()) RR.Cloud.submit('card', 1);
      return '金幣 +' + coins + '，經驗 +' + xp + (levelOf(p.xp) > lv0 ? '，升到 Lv.' + levelOf(p.xp) + '（大廳點等級領獎勵）' : '');
    }
  });
  // 點一下就收起；捕獲階段處理，遊戲畫面攔截點擊也收得掉
  $('banner').addEventListener('pointerdown', bannerHide, true);
  $('banner').addEventListener('click', bannerHide);
  $('tierInfoMap').addEventListener('click', openTierInfo); $('tierDone').addEventListener('click', function () { $('scrTier').classList.add('hide'); });
  $('mapOk').addEventListener('click', function () { showMenu(); }); $('mapDone').addEventListener('click', function () { showMenu(); });
  $('joinOpen').addEventListener('click', function () { $('joinModal').classList.remove('hide'); setTimeout(function () { $('codeInput').focus(); }, 50); });
  $('joinClose').addEventListener('click', function () { $('joinModal').classList.add('hide'); });
  $('joinBtn').addEventListener('click', function () { $('joinModal').classList.add('hide'); });
  $('misBtn').addEventListener('click', function () { $('misModal').classList.remove('hide'); });
  $('misClose').addEventListener('click', function () { $('misModal').classList.add('hide'); });
  $('coinBtn').addEventListener('click', function () { $('wheelOpen').click(); });
  $('createBtn').addEventListener('click', function () { createRoom(); });
  $('moreCreate').addEventListener('click', function () { createRoom(); });
  $('raceOptsOk').addEventListener('click', function () { $('raceOpts').classList.add('hide'); });
  $('raceSolo').addEventListener('click', function () { $('raceOpts').classList.add('hide'); startSolo('race'); });
  $('raceDuelHost').addEventListener('click', function () { $('raceOpts').classList.add('hide'); createRoom('race'); });
  $('raceDuelJoin').addEventListener('click', function () { $('codeInput').value = $('raceDuelJoinCode').value; $('raceOpts').classList.add('hide'); joinRoom(); });
  $('joinBtn').addEventListener('click', joinRoom);
  $('codeInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') joinRoom(); });
  $('startBtn').addEventListener('click', function () { if (S.mode === 'host') hostStart(1); });
  $('lobbyLeave').addEventListener('click', leave);
  $('mapBtn').addEventListener('click', function () {
    if (S.mode !== 'host') return;
    if (S.sim.mode === 'race') S.sim.map = W.arenaNext(S.sim.map);   // 賽車：只在賽道場地間切換
    else if (randMapOn()) { lsSet('rr_randmap', '0'); S.sim.map = 0; lsSet('rr_map', '0'); }
    else if (S.sim.map >= W.RUIN_N - 1) { lsSet('rr_randmap', '1'); S.sim.map = Math.floor(Math.random() * W.RUIN_N); }   // 循環到最後一張後切成隨機
    else { S.sim.map = (S.sim.map + 1) % W.RUIN_N; lsSet('rr_map', String(S.sim.map)); }
    hostBroadcast(rosterMsg()); tickLobby(); showMapName();
  });
  $('baseBtn').addEventListener('click', function () { if (S.mode !== 'host') return; S.base = ((S.base | 0) + 1) % W.BASE_STYLES.length; S.sim.baseStyle = S.base; hostBroadcast(rosterMsg()); tickLobby(); });
  // 房主切換模式，依序輪：回收→清剿→生存戰→死守→逃離出口→奪寶
  $('modeBtn').addEventListener('click', function () { if (S.mode !== 'host' || S.sim.mode === 'race') return; S.sim.mode = { coop: 'hunt', hunt: 'br', br: 'td', td: 'escape', escape: 'relic' }[S.sim.mode] || 'coop'; hostBroadcast(rosterMsg()); tickLobby(); });
  $('brBtn').addEventListener('click', function () { startSolo('br'); });
  $('tdBtn').addEventListener('click', function () { startSolo('td'); });
  $('raceBtn').addEventListener('click', function () { raceTracksRender(); $('raceOpts').classList.remove('hide'); });   // 先選賽道與單人／線上
  $('chessBtn').addEventListener('click', chessOpen);
  $('xqBtn').addEventListener('click', xqOpen);
  $('rummiBtn').addEventListener('click', rmOpen);
  $('gomokuBtn').addEventListener('click', gmOpen);
  // 重置：重新整理，但停留在同一個頁面（能重新打開的頁面才還原，對局中的頁面回到大廳）
  const REOPEN = { scrMj: function () { mjOpen(); }, scrOrb: function () { orbOpen(); }, scr2048: function () { g2Open(); }, scrBj: function () { bjOpen(); }, scrChess: function () { chessOpen(); }, scrXq: function () { xqOpen(); } };
  $('hudReload').addEventListener('click', function () { $('hardReset').click(); });
  $('moreReload').addEventListener('click', function () { $('hardReset').click(); });
  $('hardReset').addEventListener('click', function () {
    const cur = SCREENS.filter(function (s) { const el = $(s); return el && !el.classList.contains('hide'); })[0];
    try { if (cur) sessionStorage.setItem('rr_restore', cur); } catch (e) {}
    location.reload();
  });
  setTimeout(function () {
    let r = null; try { r = sessionStorage.getItem('rr_restore'); sessionStorage.removeItem('rr_restore'); } catch (e) {}
    if (r && REOPEN[r]) REOPEN[r]();
  }, 300);
  $('bjBtn').addEventListener('click', bjOpen);
  $('bjBack').addEventListener('click', function () { duelLeave(); showMenu(); });
  $('bjDuelHost').addEventListener('click', function () { duelHostCreate('bj'); });
  $('bjDuelJoin').addEventListener('click', function () { duelJoin('bj'); });
  $('bjNew').addEventListener('click', function () { if (duel.on && duel.g === 'bj') return duelNew('bj'); bjS = RR.BJ.start(); bjDraw(); });
  $('bjDeal').addEventListener('click', function () { bjS = RR.BJ.deal(bjS); bjDraw(); });
  $('bjHit').addEventListener('click', function () { bjS = RR.BJ.hit(bjS); bjDraw(); });
  $('bjStand').addEventListener('click', function () { bjS = RR.BJ.stand(bjS); bjDraw(); });
  $('g2048Btn').addEventListener('click', g2Open);
  $('orbBtn').addEventListener('click', orbOpen);
  $('mjBtn').addEventListener('click', mjOpen);
  $('mjBack').addEventListener('click', function () { clearTimeout(mjTimer); duelLeave(); showMenu(); });
  $('mjNew').addEventListener('click', function () { if (duel.on && duel.g === 'mj') return duelNew('mj'); mjNew(); });
  $('mjDuelHost').addEventListener('click', function () { duelHostCreate('mj'); });
  $('mjDuelJoin').addEventListener('click', function () { duelJoin('mj'); });
  $('mjRon').addEventListener('click', mjRon);
  $('mjPass').addEventListener('click', mjPass);
  $('orbBack').addEventListener('click', function () { duelLeave(); showMenu(); });
  $('orbDuelHost').addEventListener('click', function () { duelHostCreate('orb'); });
  $('orbDuelJoin').addEventListener('click', function () { duelJoin('orb'); });
  $('orbNew').addEventListener('click', function () { orbNew(orbS ? orbS.level : 0); });
  $('orbNext').addEventListener('click', function () { orbNew(orbS.level + 1); });
  { const bd = $('orbBoard');
    bd.addEventListener('pointerdown', orbPointer); bd.addEventListener('pointermove', orbPointer);
    bd.addEventListener('pointerup', orbBindUp); bd.addEventListener('pointercancel', orbBindUp); }
  $('g2048Back').addEventListener('click', function () { duelLeave(); showMenu(); });
  $('g2048DuelHost').addEventListener('click', function () { duelHostCreate('g2048'); });
  $('g2048DuelJoin').addEventListener('click', function () { duelJoin('g2048'); });
  $('g2048New').addEventListener('click', g2New);
  document.querySelectorAll('#g2Size button').forEach(function (b) { b.addEventListener('click', function () { if (duel.on && duel.g === 'g2048') return; try { localStorage.setItem('rr_2048_n', b.dataset.n); } catch (e) {} if (!g2S || g2S.board.length !== +b.dataset.n) { matchReset('g2048'); g2S = RR.G2048.start(null, +b.dataset.n); g2Prev = null; g2UndoLeft = 3; g2Draw(); } }); });
  $('g2048Undo').addEventListener('click', g2Undo);
  $('c4Btn').addEventListener('click', c4Open);
  $('whackBtn').addEventListener('click', whackOpen);
  mineBind();
  $('whackNew').addEventListener('click', whackNew);
  $('whackBack').addEventListener('click', function () { if (whT) clearInterval(whT); whS = null; showMenu(); });
  $('flightBtn').addEventListener('click', flOpen);
  $('pachiBtn').addEventListener('click', pcOpen);
  botBtnInit(); netFoldInit();
  $('kangleBtn').addEventListener('click', kgOpen);
  $('kangleBack').addEventListener('click', function () { if (kgOnline()) kgS = null; duoLeave(); showMenu(); });
  $('kangleNew').addEventListener('click', kgNew);
  $('kgHost').addEventListener('click', function () { duoHostCreate('kg'); });
  $('kgJoin').addEventListener('click', function () { duoJoin('kg'); });
  const kgCv = $('kgCanvas'); kgCv.style.touchAction = 'none';
  kgCv.addEventListener('pointerdown', kgPtrDown); kgCv.addEventListener('pointermove', kgPtrMove);
  kgCv.addEventListener('pointerup', kgPtrUp); kgCv.addEventListener('pointercancel', function () { kgDragging = false; kgAim = null; kgDraw(); });
  $('pachiBack').addEventListener('click', function () { if (pcOnline()) { pcOn = null; pcA = { path: null, idx: 0, fx: null }; } duoLeave(); showMenu(); });
  $('pachiNew').addEventListener('click', pcNew);
  $('pcHost').addEventListener('click', function () { pcSeenSeq = -1; duoHostCreate('pc'); });
  $('pcJoin').addEventListener('click', function () { pcSeenSeq = -1; duoJoin('pc'); });
  const pcCv = $('pcCanvas'); pcCv.style.touchAction = 'none';
  pcCv.addEventListener('pointerdown', pcPtrDown); pcCv.addEventListener('pointermove', pcPtrMove);
  pcCv.addEventListener('pointerup', pcPtrUp); pcCv.addEventListener('pointercancel', function () { pcDragging = false; pcAim = null; pcDraw(); });
  $('pcAngle').addEventListener('input', pcDraw);
  $('pcPower').addEventListener('input', pcDraw);
  $('flightBack').addEventListener('click', function () { if (flOnline()) flS = null; duoLeave(); showMenu(); });
  $('flightHost').addEventListener('click', function () { duoHostCreate('fl'); });
  $('flightJoin').addEventListener('click', function () { duoJoin('fl'); });
  $('flightNew').addEventListener('click', flSetup);
  $('flightRoll').addEventListener('click', flRoll);
  document.querySelectorAll('[data-flp]').forEach(function (b) { b.addEventListener('click', function () { const n = +b.getAttribute('data-flp'); if (!flOnline()) { lsSet('rr_people', String(n)); paintPeople(); } flNew(n); }); });   // 記住上次選的人數（原本從沒存，按「新的一局」回來永遠亮著 2 人）
  $('c4Back').addEventListener('click', function () { duoLeave(); showMenu(); });
  $('c4Host').addEventListener('click', function () { duoHostCreate('c4'); });
  $('c4Join').addEventListener('click', function () { duoJoin('c4'); });
  $('c4New').addEventListener('click', c4New);
  $('gomokuBack').addEventListener('click', function () { duoLeave(); showMenu(); });
  $('gomokuHost').addEventListener('click', function () { duoHostCreate('gm'); });
  $('gomokuJoin').addEventListener('click', function () { duoJoin('gm'); });
  $('gomokuNew').addEventListener('click', gmNew);
  $('rummiBack').addEventListener('click', function () { if (rmOnline()) rmS = null; duoLeave(); showMenu(); });
  $('rmHost').addEventListener('click', function () { duoHostCreate('rm'); });
  $('rmJoin').addEventListener('click', function () { duoJoin('rm'); });
  $('rummiNew').addEventListener('click', rmNewGame);
  $('rummiMake').addEventListener('click', rmMakeSet);
  $('rummiDraw').addEventListener('click', rmDrawTile);
  $('rummiUndo').addEventListener('click', rmUndo);
  $('rummiOk').addEventListener('click', rmConfirm);
  $('rmSortNum').addEventListener('click', function () { rmSetSort('num'); });
  $('rmSortCol').addEventListener('click', function () { rmSetSort('col'); });
  $('xqBack').addEventListener('click', function () { duoLeave(); showMenu(); });
  $('xqHost').addEventListener('click', function () { duoHostCreate('xq'); });
  $('xqJoin').addEventListener('click', function () { duoJoin('xq'); });
  $('xqNew').addEventListener('click', xqNew);
  $('platBtn').addEventListener('click', platOpen);
  $('marbleBtn').addEventListener('click', marbleOpen);
  $('marbleBack').addEventListener('click', function () { clearInterval(marbleTimer); duelLeave(); RR.Marble.stop(); showMenu(); });
  $('marbleNew').addEventListener('click', function () { if (duel.on && duel.g === 'marble') return duelNew('marble'); marbleRun(); });
  $('marbleDuelHost').addEventListener('click', function () { duelHostCreate('marble'); });
  $('marbleDuelJoin').addEventListener('click', function () { duelJoin('marble'); });
  $('platBack').addEventListener('click', function () { clearInterval(platTimer); duelLeave(); RR.Plat.stop(); showMenu(); });
  $('platNew').addEventListener('click', function () { if (duel.on && duel.g === 'plat') return duelNew('plat'); platRun(); });
  $('platDuelHost').addEventListener('click', function () { duelHostCreate('plat'); });
  $('platDuelJoin').addEventListener('click', function () { duelJoin('plat'); });
  $('chessBack').addEventListener('click', function () { chessNetLeave(); showMenu(); });
  $('chessNew').addEventListener('click', function () { if (chessNet.on && !chessNet.host) { chessNetUI('連線中由房主重新開始。'); return; } chessNew(); if (chessNet.host && chessNet.guest) Net.sendTo(chessNet.guest, { t: 'chess', s: chessS }); });
  $('chessHost').addEventListener('click', chessHostCreate);
  $('chessJoin').addEventListener('click', chessJoin);
  $('huntBtn').addEventListener('click', function () { startSolo('hunt'); });
  $('escBtn').addEventListener('click', function () { startSolo('escape'); });
  $('relBtn').addEventListener('click', function () { startSolo('relic'); });
  $('pvpBtn').addEventListener('click', function () { if (S.mode !== 'host') return; S.sim.pvp = !S.sim.pvp; hostBroadcast(rosterMsg()); tickLobby(); });
  $('lobbyMic').addEventListener('click', function () { if (Voice.hasMic()) Voice.setMuted(!Voice.isMuted()); else say('沒有麥克風權限。請在瀏覽器允許麥克風後，重新進入房間。'); tickLobby(); });
  $('inviteBtn').addEventListener('click', invPickOpen);
  $('invPickClose').addEventListener('click', function () { $('invPick').classList.add('hide'); });
  $('invJoin').addEventListener('click', invAccept);
  $('invNo').addEventListener('click', invDecline);
  $('copyBtn').addEventListener('click', function () {
    const url = shareUrl($('roomCode').textContent);
    const fallback = function () { const i = $('shareLink'); i.value = url; i.classList.remove('hide'); i.focus(); i.select(); };
    try { navigator.clipboard.writeText(url).then(function () { Game.toast('已複製'); chatAdd(null, '邀請連結已複製'); }, fallback); } catch (e) { fallback(); }
  });
  /* 遊戲內回報：附上目前畫面、遊戲模式與版本；送到 Firebase reports（需登入） */
  $('inboxOpen').addEventListener('click', inboxOpen);
  $('inboxClose').addEventListener('click', function () { $('inboxModal').classList.add('hide'); });
  $('myUid').addEventListener('click', function () { const u = RR.Cloud && RR.Cloud.uid && RR.Cloud.uid(); if (!u) { mtoast('要先登入才有玩家 ID', 'warn'); return; } try { navigator.clipboard.writeText(u); mtoast('已複製玩家 ID', 'good'); } catch (e) { mtoast(u); } });
  $('reportOpen').addEventListener('click', function () { $('rpNote').textContent = ''; $('rpText').value = ''; $('reportModal').classList.remove('hide'); });
  $('rpCancel').addEventListener('click', function () { $('reportModal').classList.add('hide'); });
  $('rpSend').addEventListener('click', function () {
    const text = $('rpText').value.trim(), C = RR.Cloud;
    if (text.length < 3) { $('rpNote').textContent = '請至少寫幾個字，描述發生了什麼。'; return; }
    if (!C || !C.ready()) { $('rpNote').textContent = '要先登入（訪客也可以）並連上網路才能送出。'; return; }
    const cur = Array.prototype.find.call(document.querySelectorAll('.screen'), function (s) { return !s.classList.contains('hide'); });
    $('rpSend').disabled = true;
    C.report({ kind: $('rpKind').value, text: text, screen: cur ? cur.id : '', mode: S.sim ? S.sim.mode : '', ua: navigator.userAgent, ver: UPD.v, w: innerWidth, h: innerHeight }, function (err) {
      $('rpSend').disabled = false;
      if (err) { $('rpNote').textContent = '送出失敗：' + C.message(err); return; }
      $('reportModal').classList.add('hide'); Game.toast('已送出，謝謝回報！');
    });
  });
  /* 小遊戲線上房：每個線上面板都有「世界頻道／快速組隊」；點房號可複製連結（?room=代碼&g=遊戲）；房主建房後自動公開到快速組隊列表 */
  document.querySelectorAll('.duoNet, .chessNet').forEach(function (box) {
    const row = mk('div', 'miniTools');
    const wc = mk('button', 'btn', ''); icBtn(wc, 'globe', '世界頻道', '頻道'); wc.type = 'button'; wc.addEventListener('click', function () { const sc = box.closest('.screen'); mkFrom = sc ? sc.id : null; marketOpen(); mkSetTab('chat'); });
    const tm = mk('button', 'btn', ''); icBtn(tm, 'team', '快速組隊', '組隊'); tm.type = 'button'; tm.addEventListener('click', function () { const sc = box.closest('.screen'); mkFrom = sc ? sc.id : null; marketOpen(); mkSetTab('team'); });
    row.appendChild(wc); row.appendChild(tm); const nf = box.querySelector('.netFoldBtn'); if (nf) row.appendChild(nf); box.insertBefore(row, box.firstChild);
  });
  casTidy();
  const miniKeyOf = function (el) { const sc = el && el.closest && el.closest('.screen'); return sc ? MINI_SCR[sc.id] || null : null; };
  document.addEventListener('click', function (e) {
    const p = e.target.closest && e.target.closest('.duoNet p.note, .chessNet p.note'); if (!p) return;
    const m = /房間代碼：([A-Za-z0-9]{5})/.exec(p.textContent), key = miniKeyOf(p); if (!m || !key) return;
    const url = shareUrl(m[1]) + '&g=' + key;
    const fallback = function () { const i = $('shareLink'); i.value = url; i.classList.remove('hide'); i.focus(); i.select(); };
    try { navigator.clipboard.writeText(url).then(function () { Game.toast('已複製邀請連結'); }, fallback); } catch (err) { fallback(); }
  });
  const miniLive = new Map();   // 目前開著的小遊戲房：房號 → 遊戲代號
  const miniPublish = function () { if (!RR.Cloud || !RR.Cloud.ready()) return; miniLive.forEach(function (key, code) { RR.Cloud.roomPublish(code, { mode: key, map: '', n: 1, max: 2, play: false }); }); };
  const miniScan = function () {
    const live = new Map();
    document.querySelectorAll('.duoNet p.note, .chessNet p.note').forEach(function (p) { const m = /房間代碼：([A-Za-z0-9]{5})/.exec(p.textContent), key = miniKeyOf(p); if (m && key) live.set(m[1], key); });
    miniLive.forEach(function (key, code) { if (!live.has(code) && RR.Cloud) RR.Cloud.roomClose(code); });
    miniLive.clear(); live.forEach(function (key, code) { miniLive.set(code, key); });
    miniPublish();
  };
  let miniT = 0;
  const miniObs = new MutationObserver(function () { clearTimeout(miniT); miniT = setTimeout(miniScan, 300); });
  document.querySelectorAll('.duoNet, .chessNet').forEach(function (box) { miniObs.observe(box, { subtree: true, childList: true, characterData: true }); });
  setInterval(miniPublish, 60000);   // 房間資料每分鐘刷新，免得超過列表的有效時間
  $('resNext').addEventListener('click', function () { if (!S.sim) return; if (S.sim.maxDay && S.sim.day >= S.sim.maxDay) { const days = S.sim.maxDay; leave(); mtoast('通關！恭喜完成 ' + days + ' 天', 'good'); return; } const nd = S.sim.day + 1; if (['coop', 'hunt', 'td'].indexOf(S.sim.mode) >= 0) upgShow(function () { hostStart(nd); }); else hostStart(nd); });
  $('resRetry').addEventListener('click', function () { if (S.sim) hostStart(1); });
  $('resLobby').addEventListener('click', function () { if (S.mode === 'host') { S.sim.toLobby(); hostBroadcast(rosterMsg()); hostBroadcast({ t: 'lobby' }); } });
  $('resLeave').addEventListener('click', leave);
  $('leaveBtn').addEventListener('click', function () { $('confirm').classList.remove('hide'); });
  $('hudMore').addEventListener('click', function () {
    const m = $('hudMenu'), open = m.classList.contains('hide');
    m.classList.toggle('hide', !open); this.setAttribute('aria-expanded', String(open)); document.body.classList.toggle('hudMenuOn', open); $('pauseTag').classList.toggle('hide', !(open && S.mode === 'solo'));
    if (open) { try { if (document.exitPointerLock) document.exitPointerLock(); } catch (e) {} }
  });
  $('hudResume').addEventListener('click', function () { $('hudMore').click(); });
  // 點選單外的暗處也能繼續遊戲
  $('rotLeave').addEventListener('click', function () { $('leaveBtn').click(); });
  $('hudMenu').addEventListener('click', function (e) { if (e.target === this) $('hudMore').click(); });
  // 全螢幕（電腦、桌面版）
  $('setFull').addEventListener('click', function () {
    const el = document.documentElement;
    try { if (document.fullscreenElement) document.exitFullscreen(); else (el.requestFullscreen || el.webkitRequestFullscreen).call(el); } catch (e) {}
  });
  // 電腦按鍵自訂
  const keyName = function (c) { return String(c || '').replace(/^Key/, '').replace(/^Digit/, '').replace('ShiftLeft', '左 Shift').replace('ShiftRight', '右 Shift').replace('ControlLeft', '左 Ctrl').replace('Space', '空白鍵').replace(/^Arrow/, '方向 '); };
  const drawKeys = function () {
    const box = $('keyBinds'); box.textContent = '';
    Game.KEY_ACTIONS.forEach(function (a) {
      const r = mk('button', 'keyRow'); r.type = 'button';
      r.appendChild(mk('span', null, a[0])); const k = mk('b', null, keyName(Game.keyOf(a[1]))); r.appendChild(k);
      r.addEventListener('click', function () { k.textContent = '按一個鍵…（Esc 取消）'; r.classList.add('on'); Game.captureKey(a[1], function () { drawKeys(); }); });
      box.appendChild(r);
    });
  };
  drawKeys();
  $('keyReset').addEventListener('click', function () { Game.resetKeys(); drawKeys(); mtoast('按鍵已恢復預設'); });
  $('lvInfoBtn').addEventListener('click', lvsOpen);
  $('lvsDone').addEventListener('click', showMenu);
  $('lvsHelp').addEventListener('click', lvInfoOpen);
  $('lvsGet').addEventListener('click', function () { lvClaim(lvSel); });
  $('lvsAll').addEventListener('click', lvClaimAll);
  $('lvClose').addEventListener('click', function () { $('lvInfo').classList.add('hide'); });
  $('moreBtn').addEventListener('click', function (e) {
    e.stopPropagation(); $('moreMenu').classList.toggle('hide');
  });
  $('moreMenu').addEventListener('click', function (e) {
    if (e.target.closest('.mItem')) $('moreMenu').classList.add('hide');
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest('#moreMenu') && !e.target.closest('#moreBtn')) $('moreMenu').classList.add('hide');
  });
  $('confirmNo').addEventListener('click', function () { $('confirm').classList.add('hide'); });
  $('confirmYes').addEventListener('click', leave);
  $('msgOk').addEventListener('click', function () { const f = sayDone; sayDone = null; $('msg').classList.add('hide'); if (f) f(); setTimeout(sayPump, 250); });
  $('askNo').addEventListener('click', function () { askYes = null; $('askDlg').classList.add('hide'); });
  $('askYes').addEventListener('click', function () { const f = askYes; askYes = null; $('askDlg').classList.add('hide'); if (f) f(); });
  $('qrClose').addEventListener('click', function () { $('qrBox').classList.add('hide'); });
  // 手機以橫式為主：按開始／加入時進全螢幕並鎖成橫式（Android 支援；iPhone 不能鎖，改用直式時的提示）
  const lockLandscape = function () {
    if (!('ontouchstart' in window)) return;
    const el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
    const lock = function () { try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(function () {}); } catch (e) {} };
    try { if (rq && !document.fullscreenElement) { const pr = rq.call(el, { navigationUI: 'hide' }); if (pr && pr.then) pr.then(lock).catch(lock); else lock(); } else lock(); } catch (e) { lock(); }
  };
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#goBtn, #joinBtn, #startBtn, #tmQuick, #tmCreate, .tmJoin')) lockLandscape(); }, true);
  // 直式提示：支援鎖定方向的手機（Android Chrome）多一顆「一鍵轉成橫向」，不用自己轉手機
  if ($('rotLock') && screen.orientation && typeof screen.orientation.lock === 'function' && !/iPhone|iPad|iPod/.test(navigator.userAgent) && (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)) {
    $('rotLock').classList.remove('hide');
    $('rotLock').addEventListener('click', lockLandscape);
  }
  // AR 抓怪：每天前 10 隻有獎勵（普通 5、稀有 15、傳說 40 金幣）；第一次抓到的外觀記進圖鑑，集滿 32 種送 300 金幣
  const AR_MAX = 10, AR_COIN = [5, 15, 40], AR_XP = [3, 8, 20];
  // 每日 AR 任務：[說明, 統計欄位, 目標, 金幣]
  const AR_MIS = [['抓到 3 隻怪物', 'n', 3, 20], ['抓到 1 隻稀有以上', 'rare', 1, 30], ['Excellent 抓到 1 次', 'ex', 1, 30]];
  const arMisState = function (p) { if (!p.arMis || p.arMis.day !== today()) p.arMis = { day: today(), n: 0, rare: 0, ex: 0, done: [0, 0, 0] }; return p.arMis; };
  const arDex = function () { const p = prog(); return Array.isArray(p.arDex) ? p.arDex : []; };
  const arCounts = function () { const p = prog(); return { today: p.arDay === today() ? p.arToday | 0 : 0, max: AR_MAX, dex: arDex().length }; };
  $('arOpen').addEventListener('click', function () {
    if (!RR.AR || !need3D()) return;   // AR 要 3D：沒有 WebGL 的裝置先說明，不開相機、不疊出按了會壞掉的畫面
    RR.AR.open({
      counts: arCounts, dex: arDex,
      // 迷宮：每天前 3 次逃出 +20 金幣 +10 經驗；記錄最快時間
      onMaze: function (r) {
        const p = prog(); if (p.mzDay !== today()) { p.mzDay = today(); p.mzToday = 0; }
        const parts = [], best = +p.mzBest || 0;
        if (!best || r.time < best) { p.mzBest = Math.round(r.time * 10) / 10; parts.push(best ? '新紀錄！' : '最快紀錄 ' + p.mzBest + ' 秒'); }
        if ((p.mzToday | 0) < 3) { p.mzToday = (p.mzToday | 0) + 1; p.coins += 20; p.xp += 10; parts.push('+20 金幣'); } else parts.push('今天的迷宮獎勵已領完');
        progSave(p); renderProg(); return parts.join('，');
      },
      buddy: function () { return prog().arBuddy || ''; },
      pick: function (k, v) { const p = prog(); p.arBuddy = k + ':' + v; progSave(p); },
      missions: function () { const p = prog(), m = arMisState(p); return AR_MIS.map(function (x, i) { return [x[0], m[x[1]] | 0, x[2], !!m.done[i], x[3]]; }); },
      isNew: function (k, v) { return arDex().indexOf(k + ':' + v) < 0; },
      onCatch: function (c) {
        const p = prog(); if (p.arDay !== today()) { p.arDay = today(); p.arToday = 0; }
        if (!Array.isArray(p.arDex)) p.arDex = [];
        p.arTotal = (p.arTotal | 0) + 1;
        const parts = [];
        if (p.arDex.indexOf(c.k + ':' + c.v) < 0) {
          p.arDex.push(c.k + ':' + c.v); parts.push('圖鑑新增');
          if (p.arDex.length >= RR.AR.TOTAL && !p.arDexDone) { p.arDexDone = 1; p.coins += 300; parts.push('圖鑑集滿 +300 金幣'); }
        }
        const ms = arMisState(p); ms.n++; if (c.rar >= 1) ms.rare++; if (c.g === 2) ms.ex++;
        AR_MIS.forEach(function (x, i) { if (!ms.done[i] && (ms[x[1]] | 0) >= x[2]) { ms.done[i] = 1; p.coins += x[3]; parts.push('任務完成 +' + x[3]); } });
        if (RR.Cloud && RR.Cloud.ready()) RR.Cloud.submit('ar', 1);
        if ((p.arToday | 0) < AR_MAX) { p.arToday = (p.arToday | 0) + 1; p.coins += AR_COIN[c.rar] || 5; addWeekPts(p, AR_COIN[c.rar] || 5); p.xp += AR_XP[c.rar] || 3; parts.push('+' + (AR_COIN[c.rar] || 5) + ' 金幣'); }
        else parts.push('今天的金幣已領完');
        progSave(p); renderProg(); return parts.join('，');
      }
    });
  });
  $('arDexBtn').addEventListener('click', function () { RR.AR.dexToggle(); });
  $('arPickCatch').addEventListener('click', function () { RR.AR.start('catch'); });
  $('arPickMaze').addEventListener('click', function () { RR.AR.start('maze'); });
  $('arAgain').addEventListener('click', function () { RR.AR.again(); });
  { const fb = $('arFwd'), on = function (e) { e.preventDefault(); e.stopPropagation(); RR.AR.fwd(true); fb.classList.add('on'); }, off = function (e) { e.preventDefault(); RR.AR.fwd(false); fb.classList.remove('on'); };
    fb.addEventListener('touchstart', on, { passive: false }); fb.addEventListener('touchend', off, { passive: false }); fb.addEventListener('touchcancel', off, { passive: false });
    fb.addEventListener('mousedown', on); fb.addEventListener('mouseup', off); fb.addEventListener('mouseleave', off); }
  $('arDexClose').addEventListener('click', function () { RR.AR.dexToggle(); });
  $('arClose').addEventListener('click', function () { RR.AR.close(); refreshLobby(); });
  $('arThrow').addEventListener('click', function (e) { e.stopPropagation(); RR.AR.throwNet(); });
  $('chatBtn').addEventListener('click', function () { chatOpen(!document.body.classList.contains('chatting')); });
  $('chatForm').addEventListener('submit', function (e) { e.preventDefault(); chatSend(); });
  $('chatInput').addEventListener('keydown', function (e) { if (e.key === 'Escape') { $('chatInput').value = ''; chatOpen(false); } e.stopPropagation(); });
  $('chatInput').addEventListener('keyup', function (e) { e.stopPropagation(); });
  window.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || !S.mode || S.mode === 'solo') return;
    if (e.target && /INPUT|TEXTAREA|BUTTON/.test(e.target.tagName)) return;
    if (document.body.classList.contains('playing')) { e.preventDefault(); chatOpen(true); }
  });
  // 造型選擇（卡片式）
  const look = myLook();
  const cards = function (box, names, sub, onPick) {
    const out = [];
    names.forEach(function (n, i) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'card';
      const t = document.createElement('b'); t.textContent = n; b.appendChild(t);
      if (sub) { const u = document.createElement('span'); u.textContent = sub(i); b.appendChild(u); }
      b.addEventListener('click', function () { onPick(i); });
      box.appendChild(b); out.push(b);
    });
    return out;
  };
  const mark = function (list, i) { list.forEach(function (b, k) { b.classList.toggle('on', k === i); }); };
  let mapSel = myMap();
  const cBtns = cards($('cGrid'), W.CHARS, function (i) { return CINFO[i] ? CINFO[i][0] : ''; }, function (i) { look.c = i; showLook(); });
  const wBtns = cards($('wGrid'), W.WEAPONS, null, function (i) { look.w = i; showLook(); });
  // 槍：全部免費（造型才要抽）
  const gBtns = cards($('gGrid'), W.GUNS.map(function (g) { return g.name; }), function () { return ''; }, function (i) {
    look.gun = i; lsSet('rr_gun', String(i)); showLook();
  });
  // 槍分類：每一類可以展開選擇，一次只開一類；旁邊（手機是下面）顯示選到的槍的屬性
  const gCatEls = GUN_CATS.map(function (name, ci) {
    const d = document.createElement('details'); d.className = 'gCat';
    const s = document.createElement('summary'); const nb = document.createElement('b'); nb.textContent = name; const em = document.createElement('em'); s.appendChild(nb); s.appendChild(em); d.appendChild(s);
    const grid = document.createElement('div'); grid.className = 'cards c3'; d.appendChild(grid);
    let n = 0; gBtns.forEach(function (b, i) { if (gunCat(i) === ci) { grid.appendChild(b); n++; } });
    d.addEventListener('toggle', function () { if (d.open) gCatEls.forEach(function (o) { if (o.el !== d) o.el.open = false; }); });
    if (n) $('gCats').appendChild(d);
    return { el: d, em: em, n: n };
  });
  const gCatMark = function () {
    const cur = gunCat(look.gun | 0);
    gCatEls.forEach(function (o, ci) { o.el.classList.toggle('has', ci === cur); o.em.textContent = ci === cur ? '使用中：' + W.GUNS[look.gun | 0].name : o.n + ' 把'; });
    if (!gCatEls.some(function (o) { return o.el.open; })) gCatEls[cur].el.open = true;
  };
  // 卡片上的 3D 縮圖：打開選角色頁時才畫，一種只畫一次
  const thMore = [], thDone = {}, thumbs = function (kind, btns) {
    if (thDone[kind] || !Game.thumbs) return;
    thDone[kind] = Game.thumbs(kind, btns.map(function (b, i) { return i; }), function (i, u) { const im = new Image(); im.className = 'cardTh'; im.alt = ''; im.src = u; btns[i].insertBefore(im, btns[i].firstChild); });
  };
  const thumbAll = function () {
    if ($('scrPick').classList.contains('hide')) return;
    [['char', cBtns], ['wep', wBtns], ['gun', gBtns]].concat(thMore).forEach(function (d, k) { setTimeout(function () { thumbs(d[0], d[1]); }, 60 + k * 140); });
    if (!thDone.char) setTimeout(thumbAll, 900);   // 角色模型還在下載：晚點再試
  };
  new MutationObserver(thumbAll).observe($('scrPick'), { attributes: true, attributeFilter: ['class'] });
  const hBtns = cards($('hGrid'), W.HATS.slice(0, LIMITED_HAT), function (i) { return ''; }, function (i) {
    const p = prog();
    if (p.hats.indexOf(i) < 0) {
      if (p.coins < HAT_COST[i]) { say('金幣不夠：「' + W.HATS[i] + '」要 ' + HAT_COST[i] + ' 金幣，你有 ' + p.coins + '。過關和每日任務可以賺金幣。'); return; }
      p.coins -= HAT_COST[i]; p.hats.push(i); progSave(p);
    }
    look.h = i; showLook();
  });
  // 服裝、寵物（隊友看得到）與只影響自己畫面的造型
  const wardrobe = [['o', 'oGrid', 'rr_o'], ['pet', 'petGrid', 'rr_pet'], ['is', 'isGrid', 'rr_is'], ['ms', 'msGrid', 'rr_ms'], ['fx', 'fxGrid', 'rr_fx'], ['gs', 'gsGrid', 'rr_gs']].map(function (d) {
    const cat = d[0], btns = cards($(d[1]), catNames(cat), function () { return ''; }, function (i) {
      if (!owns(prog(), cat, i)) { say('「' + catNames(cat)[i] + '」還沒取得，到「回收抽獎機」抽。'); return; }
      lsSet(d[2], String(i)); if (cat === 'o') look.o = i; if (cat === 'pet') look.pet = i; showLook();
    });
    return { cat: cat, key: d[2], btns: btns };
  });
  [['hat', hBtns], ['pet', wardrobe[1].btns]].forEach(function (d) { thMore.push(d); });
  const showLook = function () {
    look.c = ((look.c % W.CHARS.length) + W.CHARS.length) % W.CHARS.length;
    look.w = ((look.w % W.WEAPONS.length) + W.WEAPONS.length) % W.WEAPONS.length;
    const info = CINFO[look.c] || ['', '', ''];
    $('cName').textContent = W.CHARS[look.c]; $('cSkill').textContent = info[0];
    $('cDesc').textContent = info[1]; $('cAttr').textContent = '屬性：' + info[2];
    mark(cBtns, look.c); mark(wBtns, look.w); mark(hBtns, look.h);
    { look.gun = ((look.gun | 0) % W.GUNS.length + W.GUNS.length) % W.GUNS.length; mark(gBtns, look.gun);
      gBtns.forEach(function (b, i) { b.lastChild.textContent = i === look.gun ? '使用中' : ''; });
      renderGunStats(look.gun); Game.setGun(look.gun); gCatMark(); }
    pushLoadout();
    const pg = prog();
    hBtns.forEach(function (b, i) { const own = pg.hats.indexOf(i) >= 0; b.classList.toggle('lock', !own); b.lastChild.textContent = own ? (i === look.h ? '使用中' : '已擁有') : HAT_COST[i] + ' 金幣'; });
    // 還沒擁有的造型只在抽獎機出現，背包不顯示
    wardrobe.forEach(function (wd) {
      const cur = parseInt(ls(wd.key) || '0', 10) || 0, sel = owns(pg, wd.cat, cur) ? cur : 0;
      wd.btns.forEach(function (b, i) { const own = owns(pg, wd.cat, i); b.hidden = !own && i > 0; b.classList.toggle('lock', !own); b.classList.toggle('on', i === sel); b.lastChild.textContent = !own ? '抽獎機取得' : i === sel ? '使用中' : wd.cat === 'pet' && i ? PET_NOTE[i] : '已擁有'; });
    });
    look.o = owns(pg, 'o', look.o) ? look.o : 0; look.pet = owns(pg, 'pet', look.pet) ? look.pet : 0;
    applyLocalSkins();
    lsSet('rr_c', String(look.c)); lsSet('rr_w', String(look.w)); lsSet('rr_h', String(look.h)); renderProg();
    refreshPickSummary();
    // 收合標題列：顯示目前選的東西
    { const pg1 = prog(), cur = function (cat, key) { const v = parseInt(ls(key) || '0', 10) || 0; return catNames(cat)[owns(pg1, cat, v) ? v : 0]; };
      $('fsChar').textContent = W.CHARS[look.c];
      $('fsArms').textContent = W.WEAPONS[look.w] + '、' + W.GUNS[look.gun].name + (cur('gs', 'rr_gs') !== '原廠' ? '（' + cur('gs', 'rr_gs') + '）' : '');
      $('fsLook').textContent = [look.h ? W.HATS[look.h] : '', look.o ? W.COSTUMES[look.o] : '', look.pet ? W.PETS[look.pet] : ''].filter(Boolean).join('、') || '預設';
      $('fsFx').textContent = cur('fx', 'rr_fx') + '彈道'; }
    Game.preview($('lookPrev'), look.c, look.w, look.h, look.o, look.pet);
  };
  showMapName = function () { mapSel = myMap(); refreshPickSummary(); };
  // 收合狀態記在 rr_fold（預設只展開「角色」）
  { let open = null; try { open = JSON.parse(ls('rr_fold') || 'null'); } catch (e) {} if (!open) open = { char: 1, m_play: 1, m_mis: 1, h_help: 1, g_acc: 1 };
    ['m_play', 'h_help', 'g_acc'].forEach(function (k) { if (open[k] == null) open[k] = 1; });
    Array.prototype.forEach.call(document.querySelectorAll('details.fold'), function (d) { d.open = !!open[d.dataset.fold]; d.addEventListener('toggle', function () { open[d.dataset.fold] = d.open ? 1 : 0; lsSet('rr_fold', JSON.stringify(open)); }); }); }
  showMapName(); Game.showMap(mapSel);
  showLook();
  window.RR_refreshWardrobe = showLook;
  WHEELS.forEach(function (wh, k) {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'tab'); b.textContent = ['綜合', '服裝', '寵物', '特效', '槍械'][k] || wh.n;
    b.addEventListener('click', function () { if (wheelBusy) return; wheelI = k; dwWin = -1; dwSel = 0; $('wheelWear').classList.add('hide'); wheelDraw(); });
    $('wheelSel').appendChild(b);
  });
  $('wheelWear').addEventListener('click', function () { pickFrom = 'wheel'; show('scrPick'); });
  $('dwSkip').checked = ls('rr_skipAnim') === '1'; $('dwSkip').addEventListener('change', function () { lsSet('rr_skipAnim', $('dwSkip').checked ? '1' : '0'); });
  const openGear = function () { renderGear(); $('scrGear').classList.remove('hide'), scrAnim($('scrGear')); $('scrGear').scrollTop = 0; try { if (document.exitPointerLock) document.exitPointerLock(); } catch (e) {} };
  $('gearOpen').addEventListener('click', openGear); $('hudGear').addEventListener('click', openGear);
  $('gearDone').addEventListener('click', function () { $('scrGear').classList.add('hide'); });
  const openWheel = function () { dwWin = -1; $('wheelWear').classList.add('hide'); show('scrWheel'); wheelDraw(); };
  $('wheelOpen').addEventListener('click', openWheel); $('wheelOpen2').addEventListener('click', openWheel);
  $('wheelDone').addEventListener('click', function () { if (!wheelBusy) showMenu(); });
  $('wheelSpin').addEventListener('click', wheelSpin); $('wheelSpin11').addEventListener('click', wheelSpin11); $('wheelLog').addEventListener('click', wheelLogShow);
  $('shopOpen').addEventListener('click', function () { show('scrShop'); shopDraw(); });
  $('shopDone').addEventListener('click', function () { showMenu(); });
  $('spCancel').addEventListener('click', function () { $('spModal').classList.add('hide'); });
  $('spOk').addEventListener('click', shopBuy);
  setInterval(function () { if (!$('scrShop').classList.contains('hide')) shopDraw(); }, 30000);
  $('marketOpen').addEventListener('click', function () { mkFrom = null; mkTab = 'chat'; marketOpen(); });
  $('exOpen').addEventListener('click', function () { mkFrom = null; mkTab = 'shop'; marketOpen(); });
  $('mkDone').addEventListener('click', function () { marketClose(); });
  /* 滑鼠可以橫向滑動大廳的模式／功能列：滾輪轉成橫向、按住拖曳（不用捲軸，避免跳格） */
  document.querySelectorAll('.lbSide, .modeStrip').forEach(function (el) {
    el.addEventListener('wheel', function (e) {
      if (el.scrollWidth <= el.clientWidth + 1) return;
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      el.scrollLeft += d; e.preventDefault();
    }, { passive: false });
    let dragX = null, moved = false;
    el.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') return; dragX = e.clientX; moved = false; });
    el.addEventListener('pointermove', function (e) {
      if (dragX == null) return;
      const dx = e.clientX - dragX; if (Math.abs(dx) > 4) moved = true;
      el.scrollLeft -= dx; dragX = e.clientX;
    });
    const end = function () { dragX = null; };
    el.addEventListener('pointerup', end); el.addEventListener('pointerleave', end);
    el.addEventListener('click', function (e) { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  });
  Array.prototype.forEach.call(document.querySelectorAll('.mkTabs button'), function (b) { b.addEventListener('click', function () { mkSetTab(b.dataset.tab); }); });
  $('wcForm').addEventListener('submit', function (e) {
    e.preventDefault(); const v = $('wcInput').value; if (!v.trim()) return;
    RR.Cloud.worldSay(v, function (err) { if (err) mtoast(RR.Cloud.message(err), 'warn'); else $('wcInput').value = ''; });
  });
  $('mkForm').addEventListener('submit', function (e) { e.preventDefault(); mkPost(); });
  $('tmCreate').addEventListener('click', function () { mkFrom = null; marketClose(); lsSet('rr_mode', 'coop'); createRoom(); });
  $('tmQuick').addEventListener('click', function () {
    const r = tmRows.filter(function (x) { return !x.play; })[0] || tmRows[0];
    if (r) tmJoin(r.code); else mtoast('目前沒有可以加入的房間，先建立一個吧', 'warn');
  });
  $('tmRefresh').addEventListener('click', function () { const C = RR.Cloud; if (!C || !C.ready()) return; if (tmOff) tmOff(); tmOff = C.roomsWatch(function (err, rows) { if (err) { tmNote(C.message(err)); return; } tmRows = rows; tmDraw(); }); });
  $('clanDone').addEventListener('click', clanClose);
  $('ccAsk').addEventListener('click', ccAsk);
  $('ccForm').addEventListener('submit', function (e) { e.preventDefault(); ccSend(); });
  $('ccInput').addEventListener('keydown', function (e) { e.stopPropagation(); });
  $('ccInput').addEventListener('keyup', function (e) { e.stopPropagation(); });
  $('pickBtn').addEventListener('click', function () { pickFrom = null; show('scrPick'); });
  function pickBack() { const f = pickFrom; pickFrom = null; if (f === 'wheel') openWheel(); else if (f === 'lobby') show('scrLobby'); else showMenu(); }
  $('pickDone').addEventListener('click', pickBack);
  // 房間大廳換造型：沿用角色頁，換好後 pushLoadout 會同步給房主
  $('lobbyLook').addEventListener('click', function () { pickFrom = 'lobby'; show('scrPick'); });
  $('pickOk').addEventListener('click', pickBack);
  // 說明頁：主題選單 → 單一主題；遊戲中也能從右上角「說明」打開（蓋在遊戲上，關掉就回到遊戲）
  const helpList = function () { $('helpTopic').classList.add('hide'); document.querySelector('#scrHelp .helpBody').classList.remove('hide'); };
  const helpOpen = function () { helpList(); $('scrHelp').classList.remove('hide'); $('scrHelp').scrollTop = 0; try { if (document.exitPointerLock) document.exitPointerLock(); } catch (e) {} };
  const helpClose = function () { if (!$('helpTopic').classList.contains('hide')) { helpList(); return; } $('scrHelp').classList.add('hide'); };
  $('helpBtn').addEventListener('click', function () { if (hubCat === 'casual') casSetOpen(); else helpOpen(); });
  $('hudHelp').addEventListener('click', helpOpen);
  $('helpDone').addEventListener('click', helpClose);
  $('helpBack').addEventListener('click', helpList);
  Array.prototype.forEach.call(document.querySelectorAll('#helpMenu .hrow'), function (b) {
    b.addEventListener('click', function () {
      Array.prototype.forEach.call(document.querySelectorAll('#helpTopic .htopic'), function (t) { t.classList.toggle('hide', t.dataset.topic !== b.dataset.topic); });
      document.querySelector('#scrHelp .helpBody').classList.add('hide'); $('helpTopic').classList.remove('hide'); $('scrHelp').scrollTop = 0;
    });
  });
  $('tutNext').addEventListener('click', function () { if (tutI < TUT.length - 1) tutShow(tutI + 1); else tutDone(); });
  Array.prototype.forEach.call(document.querySelectorAll('#regionAsk [data-r]'), function (b) { b.addEventListener('click', function () { const q = prog(); if (ls('rr_region') && +b.dataset.r === q.region) { $('regionAsk').classList.add('hide'); return; }   // 選同一區不算換
    if (q.regionW === RR.Cloud.weekId() && ls('rr_region')) { $('regionAsk').classList.add('hide'); say('本週已經選過賽區，週日 24:00 後才能再換。'); return; } q.region = +b.dataset.r; q.regionW = RR.Cloud.weekId(); progSave(q); socRegion = null; if ($('scrSocial') && !$('scrSocial').classList.contains('hide')) setTimeout(renderSocial, 0); if (RR.Cloud) setTimeout(function () { RR.Cloud.cleanRegions(); }, 4000); lsSet('rr_region', '1'); $('regionAsk').classList.add('hide'); }); });
  $('tutSkip').addEventListener('click', tutDone);
  $('avatar').addEventListener('click', function () { statsOpen(); });
  $('stAva').addEventListener('click', function () { avaDraw(); $('avaPick').classList.remove('hide'); });
  $('stDone').addEventListener('click', function () { $('scrStats').classList.add('hide'); stUid = null; });
  $('stCfgBtn').addEventListener('click', stCfgOpen);
  $('stCfgOk').addEventListener('click', function () { $('stCfg').classList.add('hide'); });
  Array.prototype.forEach.call(document.querySelectorAll('#stTabs button'), function (b) { b.addEventListener('click', function () { stMode = b.dataset.m; stDraw(); }); });
  $('avaClose').addEventListener('click', function () { $('avaPick').classList.add('hide'); });
  // 本機照片：縮成 64×64 存在這台裝置，不上傳
  $('avaFile').addEventListener('change', function () {
    const f = this.files && this.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = function () {
      const im = new Image();
      im.onload = function () {
        const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
        const sz = Math.min(im.width, im.height); x.drawImage(im, (im.width - sz) / 2, (im.height - sz) / 2, sz, sz, 0, 0, 64, 64);
        try { lsSet('rr_avatar_img', cv.toDataURL('image/jpeg', 0.8)); } catch (e) {}
        refreshPickSummary(); $('avaPick').classList.add('hide'); if (RR.Cloud) RR.Cloud.saveSoon();
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(f); this.value = '';
  });
  $('avaReset').addEventListener('click', function () { try { localStorage.removeItem('rr_avatar_img'); } catch (e) {} lsSet('rr_avatar', ''); refreshPickSummary(); $('avaPick').classList.add('hide'); if (RR.Cloud) RR.Cloud.saveSoon(); });
  $('updOk').addEventListener('click', function () { lsSet('rr_upd_seen', UPD.v); $('updNote').classList.add('hide'); });
  $('tutAgain').addEventListener('click', function () { tutShow(0); });
  $('miniInfoBtn').addEventListener('click', function () { if (no3D) { say('這台裝置無法顯示 3D 畫面（需要 WebGL），「更多」裡的小遊戲暫時不能玩；休閒模式的小遊戲可以照常玩。'); return; } Game.openMini(); });   // 沒有 3D 時這頁的返回鍵沒有綁上，打開會卡住
  RR.Mini.init();
  // 設定
  const sens = parseFloat(ls('rr_sens') || '1'), sfx = parseFloat(ls('rr_sfx') || '0.8'), vv = parseFloat(ls('rr_voice') || '1');
  $('setQ').value = ls('rr_q') || 'auto'; Game.setQuality($('setQ').value);
  // 隱藏的手機按鈕：存在 rr_hidebtn（逗號分隔），套用成 body 的 hb-xxx class
  const applyHide = function () { const h = (ls('rr_hidebtn') || '').split(',').filter(Boolean); Array.prototype.forEach.call($('btnChks').querySelectorAll('input'), function (c) { const id = c.dataset.btn, off = h.indexOf(id) >= 0; c.checked = !off; document.body.classList.toggle('hb-' + id, off); }); };
  Array.prototype.forEach.call($('btnChks').querySelectorAll('input'), function (c) { c.addEventListener('change', function () { const h = Array.prototype.filter.call($('btnChks').querySelectorAll('input'), function (x) { return !x.checked; }).map(function (x) { return x.dataset.btn; }); lsSet('rr_hidebtn', h.join(',')); applyHide(); }); });
  applyHide();
  $('setLefty').checked = ls('rr_lefty') === '1'; Game.setLefty($('setLefty').checked);
  $('setTap').checked = ls('rr_tap') !== '0';
  $('setTap').addEventListener('change', function () { lsSet('rr_tap', $('setTap').checked ? '1' : '0'); });
  // 選單按鍵回饋：輕點音效＋短震動（遊戲中、操作鍵、輸入框不觸發）
  document.addEventListener('pointerdown', function (e) {
    if (ls('rr_tap') === '0' || document.body.classList.contains('playing')) return;
    const b = e.target.closest && e.target.closest('button, .btn, .tile, .mcard, .mapChip, [role="tab"]');
    if (!b || b.disabled || b.closest('#touch, canvas')) return;
    const big = b.classList.contains('primary') || b.classList.contains('startBtn') || b.id === 'startBtn';
    try { Sfx.tone(big ? 880 : 1320, big ? 0.05 : 0.03, 'triangle', big ? 0.06 : 0.035, big ? 1320 : 1100); } catch (er) {}
    try { if (navigator.vibrate && e.pointerType === 'touch') navigator.vibrate(big ? 12 : 6); } catch (er) {}
  }, { passive: true });
  $('setLefty').addEventListener('change', function () { lsSet('rr_lefty', $('setLefty').checked ? '1' : '0'); Game.setLefty($('setLefty').checked); });
  $('setFps').checked = ls('rr_fps') === '1'; Game.settings.showFps = $('setFps').checked;
  $('setFps').addEventListener('change', function () { lsSet('rr_fps', $('setFps').checked ? '1' : '0'); Game.settings.showFps = $('setFps').checked; });
  $('setQ').addEventListener('change', function () { lsSet('rr_q', $('setQ').value); Game.setQuality($('setQ').value); });
  $('setBtn').value = ls('rr_btn') || '1'; Game.setBtnScale($('setBtn').value);
  $('setBtn').addEventListener('input', function () { lsSet('rr_btn', $('setBtn').value); Game.setBtnScale($('setBtn').value); });
  $('btnEditOpen').addEventListener('click', function () { if (!need3D()) return; $('scrHelp').classList.add('hide'); Game.editButtons(); });   // 按鍵編輯的「完成」要 3D 載入後才有作用
  $('setSens').value = sens; $('setSfx').value = sfx; $('setVoice').value = vv; $('setMusic').value = ls('rr_music') || '0.6';
  // 清晰模式：放大字級、加粗、提高對比；用 body class 讓 CSS 一次處理全部畫面
  document.body.classList.toggle('bigText', ls('rr_big') === '1');
  $('setBig').checked = ls('rr_big') === '1';
  $('setBig').addEventListener('change', function () { const on = $('setBig').checked; lsSet('rr_big', on ? '1' : '0'); document.body.classList.toggle('bigText', on); mtoast(on ? '已開清晰模式' : '已關清晰模式', 'info'); });
  $('setLite').checked = ls('rr_lite') === '1';
  $('setLite').addEventListener('change', function () { lsSet('rr_lite', $('setLite').checked ? '1' : '0'); mtoast($('setLite').checked ? '已開省電模式' : '已關省電模式', 'info'); if (RR.MiniBg && !$('scrMenu').classList.contains('hide')) RR.MiniBg.screen('scrMenu'); });
  $('setBgm').value = ls('rr_bgm') || 'classic'; RR.Music.setStyle($('setBgm').value);
  $('setBgm').addEventListener('change', function () { RR.Music.setStyle($('setBgm').value); lsSet('rr_bgm', $('setBgm').value); });
  Game.settings.sens = sens;
  const apply = function () {
    Game.settings.sens = parseFloat($('setSens').value); lsSet('rr_sens', $('setSens').value);
    Sfx.setVolume(parseFloat($('setSfx').value)); lsSet('rr_sfx', $('setSfx').value);
    Voice.setVolume(parseFloat($('setVoice').value)); lsSet('rr_voice', $('setVoice').value);
    RR.Music.setVolume(parseFloat($('setMusic').value)); lsSet('rr_music', $('setMusic').value);
  };
  ['setSens', 'setSfx', 'setVoice', 'setMusic'].forEach(function (id) { $(id).addEventListener('input', apply); });
  document.addEventListener('click', function once() { document.removeEventListener('click', once); apply(); });
  window.addEventListener('pagehide', function () { if (S.mode === 'client') Net.send({ t: 'bye' }); Net.leave(); RR.Cloud.flush(); });
  // 一開網頁就喚醒伺服器，之後每 4 分鐘再叫一次，避免在選單或大廳等待時又睡著
  Net.warm(); setInterval(function () { if (!document.hidden) Net.warm(); }, 240000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) Net.warm(); else { RR.Cloud.flush(); bannerHide(); } });
}

function boot() {
  if (!Game.init()) { no3D = true; document.body.classList.add('no3d'); say('這台裝置無法顯示 3D 畫面（需要 WebGL），主模式和賽車暫時不能玩；小遊戲可以照常玩。'); }
  bind();
  Game.onAttack = function (yaw) {
    if (S.mode === 'client') Net.send({ t: 'atk', yaw: yaw });
    else if (S.sim) S.sim.attack(S.myId, yaw);
  };
  Game.onReload = function () {
    if (S.mode === 'client') Net.send({ t: 'reload' });
    else if (S.sim) S.sim.reloadGun(S.myId);
  };
  Game.onGunSwitch = function () {
    if (S.mode === 'client') Net.send({ t: 'gunsw' });
    else if (S.sim) S.sim.switchGun(S.myId);
  };
  /** 技能好了的提示文字（依出戰角色） */
  Game.skillText = function () { const c = CINFO[myLook().c % CINFO.length]; return c[0] + '：' + c[1]; };
  Game.onBomb = function (yaw) {
    if (S.mode === 'client') Net.send({ t: 'bomb', yaw: yaw });
    else if (S.sim) S.sim.bomb(S.myId, yaw);
  };
  Game.onTower = function () {
    if (S.mode === 'client') Net.send({ t: 'tower' });
    else if (S.sim) S.sim.buildTower(S.myId);
  };
  Game.onAir = function (x, z) {
    if (S.mode === 'client') Net.send({ t: 'air', x: x, z: z });
    else if (S.sim) S.sim.airStrike(S.myId, x, z);
  };
  Game.onShoot = function (yaw) {
    if (S.mode === 'client') Net.send({ t: 'gun', yaw: yaw });
    else if (S.sim) S.sim.shoot(S.myId, yaw);
  };
  try {
    const m = /[?&]room=([A-Za-z0-9]{5})/.exec(location.search);
    const g = /[?&]g=([a-z0-9]+)/.exec(location.search);
    if (m && g && MINI_KEYS.indexOf(g[1]) >= 0) setTimeout(function () { miniJoin(g[1], m[1]); }, 0);
    else if (m) { $('codeInput').value = m[1].toUpperCase(); $('joinModal').classList.remove('hide'); }
  } catch (e) {}
  RR.Cloud.hooks({ prog: prog, name: myName, level: function () { return levelOf(prog().xp); },
    adopt: function (p) { lsSet('rr_prog', JSON.stringify(p)); renderProg(); if (!S.mode && Auth.user()) { refreshPickSummary(); say('已從雲端取回你的進度。'); } } });
  $('socialOpen').addEventListener('click', function () { $('scrSocial').classList.remove('hide'); $('scrSocial').scrollTop = 0; renderSocial(); rankWatch(true); });
  $('socDone').addEventListener('click', function () { $('scrSocial').classList.add('hide'); renderSocial.token = null; });
  Array.prototype.forEach.call(document.querySelectorAll('#socTabs button'), function (x) { x.addEventListener('click', function () { socTab = x.dataset.tab; renderSocial(); }); });
  let lastUid = null;
  Auth.init(function (user) {
    if (!user) { lastUid = null; invWatchStop(); RR.Cloud.onUser(null); if (S.mode) leave(); else show('scrLogin'); return; }
    if (!S.mode) showMenu();
    markPlayDay();
    if (user.uid !== lastUid) { lastUid = user.uid; RR.Cloud.onUser(user, function () { markPlayDay(); renderProg(); if (!S.mode) dailyLogin(); checkWeekReward(); pendingFriend(); invWatchStart(); inboxStart(); }); }
  });
}
boot();
wakeServer();
$('busyCancel').addEventListener('click', function () { netCancel = true; Net.leave(); busy(false); });
let installEv = null;
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEv = e; const b = document.getElementById('installBtn'); if (b) b.classList.remove('hide'); showInstallTip(); });
window.addEventListener('appinstalled', function () { installEv = null; const b = document.getElementById('installBtn'); if (b) b.classList.add('hide'); hideInstallTip(); });
// 模式選擇頁最下方的「下載到手機」提醒：安卓等 beforeinstallprompt；iPhone Safari 沒有該事件，改顯示加入主畫面的步驟
function isStandaloneApp() { try { return !!(window.navigator.standalone || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)); } catch (e) { return false; } }
function peopleN() { const n = parseInt(ls('rr_people') || '2', 10); return n >= 2 && n <= 4 ? n : 2; }   // 模式選擇頁的預設人數
function paintPeople() { document.querySelectorAll('[data-flp]').forEach(function (b) { b.classList.toggle('on', +b.getAttribute('data-flp') === peopleN()); }); }
function showInstallTip() { const t = $('installTip'); if (!t || isStandaloneApp()) return; t.classList.remove('hide'); }
function hideInstallTip() { const t = $('installTip'); if (t) t.classList.add('hide'); }

paintPeople();
{ const tb = document.getElementById('installTipBtn'), tx = document.getElementById('installTipX');
  if (tb) tb.addEventListener('click', function () {
    if (installEv) { installEv.prompt(); installEv.userChoice.finally(function () { installEv = null; hideInstallTip(); }); return; }
    const tp = document.querySelector('#installTip p'); if (tp) { const keep = tp.innerHTML; tp.textContent = 'iPhone：用 Safari 點分享 →「加入主畫面」'; setTimeout(function () { tp.innerHTML = keep; }, 4000); }
  });
  if (tx) tx.addEventListener('click', function () { hideInstallTip(); });
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) window.addEventListener('load', showInstallTip);
}
{ const ib = document.getElementById('installBtn'); if (ib) ib.addEventListener('click', function () { if (!installEv) return; installEv.prompt(); installEv.userChoice.finally(function () { installEv = null; ib.classList.add('hide'); }); }); }
// 離線快取與「加到主畫面」（只在 https 上啟用；本機測試不註冊）
if ('serviceWorker' in navigator && location.protocol === 'https:') window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
{ const bt = document.getElementById('boot'); if (bt) { bt.classList.add('gone'); setTimeout(function () { bt.remove(); }, 400); } }
})();

/* 除錯面板：網址加 ?dbg=1 會在左下角顯示搖桿與角色狀態（回報「動不了」時用） */
if (/[?&]dbg=1/.test(location.search)) {
  window.addEventListener('load', function () {
    const d = document.createElement('pre');
    d.style.cssText = 'position:fixed;left:4px;bottom:4px;z-index:99;background:rgba(0,0,0,.75);color:#7f7;font:11px/1.3 monospace;padding:4px 6px;margin:0;pointer-events:none;white-space:pre';
    document.body.appendChild(d);
    setInterval(function () {
      const g = window.RR.Game.debugState(), rh = document.getElementById('rotateHint');
      d.textContent = 'ctl:' + g.ctl + ' active:' + g.active + ' phase:' + g.phase + ' alive:' + g.alive + ' edit:' + g.edit +
        '\njoy:' + g.joy + ' j:' + g.j[0].toFixed(2) + ',' + g.j[1].toFixed(2) + ' look:' + g.look +
        '\npos:' + g.pos[0].toFixed(2) + ',' + g.pos[1].toFixed(2) + ' keys:' + g.keys.join(' ') +
        '\nready:' + g.ready + ' win:' + innerWidth + 'x' + innerHeight + ' rot:' + (rh ? getComputedStyle(rh).display : '-') + ' cls:' + document.body.className;
    }, 200);
  });
}
