// 棋牌規則回歸測試：西洋棋、象棋走法數（perft）、四子棋／五子棋判勝、麻將胡牌、拉密和飛行棋整局能結束、2048 合併
const path = require('path'), assert = require('assert');
const J = function (f) { return path.join(__dirname, '..', 'js', f); };
global.window = global;
let seed = 99; const rnd = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

// 西洋棋：起始局面 perft 到 3 層、Kiwipete 到 2 層（含易位、吃過路兵）
const C = require(J('chess.js'));
function perft(L, s, d) { if (!d) return 1; let n = 0; L.legalMoves(s).forEach(function (m) { n += perft(L, L.apply(s, m), d - 1); }); return n; }
assert.strictEqual(perft(C, C.start(), 3), 8902, '西洋棋起始 3 層走法數');
function fen(f) { const a = f.split(' '), b = []; a[0].split('/').forEach(function (row) { row.split('').forEach(function (ch) { if (/[1-8]/.test(ch)) for (let i = 0; i < +ch; i++) b.push(null); else b.push(ch); }); }); return { b: b, turn: a[1], cr: a[2] === '-' ? '' : a[2], ep: -1, log: [] }; }
assert.strictEqual(perft(C, fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -'), 2), 2039, '西洋棋 Kiwipete 2 層');

// 象棋：起始局面 perft 到 3 層
const X = require(J('xiangqi.js'));
assert.strictEqual(perft(X, X.start(), 3), 79666, '象棋起始 3 層走法數');

// 四子棋、五子棋：直線、斜線判勝
const C4 = require(J('connect4.js'));
let c4 = C4.start(); [0, 1, 0, 1, 0, 1, 0].forEach(function (col) { c4 = C4.move(c4, col).state; });
assert.ok(c4.win && c4.win.color === 'r', '四子棋直線四子要贏');
c4 = C4.start(); [0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3].forEach(function (col) { c4 = C4.move(c4, col).state; });
assert.ok(c4.win && c4.win.color === 'r', '四子棋斜線四子要贏');
const GM = require(J('gomoku.js'));
let gm = GM.start(); [0, 20, 16, 40, 32, 60, 48, 80].forEach(function (i) { gm = GM.move(gm, i).state; });
assert.ok(!gm.win, '四子還不能贏');
gm = GM.move(gm, 64).state; assert.ok(gm.win && gm.win.color === 'b', '五子棋斜線五子要贏');

// 麻將：4 組 + 1 對才胡
require(J('mahjong.js')); const MJ = window.RR.Mj;
assert.ok(MJ.winning([0, 1, 2, 3, 4, 5, 9, 9, 9, 18, 19, 20, 27, 27]), '順子、刻子加一對要胡');
assert.ok(!MJ.winning([0, 1, 2, 3, 4, 5, 9, 9, 9, 18, 19, 21, 27, 27]), '缺一張不能胡');
assert.ok(!MJ.winning([7, 8, 9, 0, 1, 2, 3, 4, 5, 18, 19, 20, 27, 27]), '八萬九萬一條不是順子');

// 拉密：電腦打到結束
const RM = require(J('rummi.js'));
for (let g = 0; g < 40; g++) { let s = RM.start(rnd, 3), t = 0; while (!s.over && t < 2000) { t++; s = RM.aiMove(s, s.turn, g % 3).state; } assert.ok(s.over, '拉密第 ' + g + ' 局要能結束'); }
{ // 拉密電腦：桌上永遠合法；困難會用百搭湊組破冰；破冰後一回合把能出的都出
  for (let g = 0; g < 60; g++) { let s = RM.start(rnd, 3), t = 0; while (!s.over && t < 2000) { t++; s = RM.aiMove(s, s.turn, 2).state; assert.ok(s.table.every(RM.setValid), '拉密桌上每組都合法'); } }
  const T = function (id, c, n) { return { id: id, color: c, num: n, joker: n === 0 }; };
  const base = RM.start(rnd, 2);
  const h = [T(900, 0, 10), T(901, 0, 11), T(902, -1, 0), T(903, 1, 2), T(904, 2, 5)];
  const st = Object.assign({}, base, { hands: [h, base.hands[1]], opened: [false, false], turn: 0, table: [] });
  const r = RM.aiMove(st, 0, 2); assert.ok(r.state.opened[0] && r.state.hands[0].length === 2, '紅 10、11 加百搭破冰（33 點）');
  const st2 = Object.assign({}, base, { hands: [[T(910, 3, 4), T(911, 3, 5), T(912, 3, 6), T(913, 1, 9), T(914, 2, 9), T(915, 0, 9), T(916, 0, 1)], base.hands[1]], opened: [true, false], turn: 0, table: [[T(920, 2, 1), T(921, 2, 2), T(922, 2, 3)]] });
  const r2 = RM.aiMove(st2, 0, 2); assert.strictEqual(r2.state.hands[0].length, 1, '破冰後兩組一起出，只剩接不上的紅 1');
}

// 飛行棋：隨機擲骰到結束
const FL = require(J('flight.js'));
for (let g = 0; g < 200; g++) { let s = FL.start(2 + g % 3), k = 0; while (s.win === null && k < 20000) { k++; s = s.phase === 'roll' ? FL.roll(s, function () { return 1 + Math.floor(rnd() * 6); }) : FL.pick(s, s.legal[Math.floor(rnd() * s.legal.length)]); } assert.ok(s.win !== null, '飛行棋第 ' + g + ' 局要能結束'); }

// 2048：一次滑動每顆只合併一次
require(J('g2048.js')); const G2 = window.RR.G2048;
const g2 = G2.start(1, 4); g2.board = [[2, 2, 4, 4], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]; g2.score = 0;
const r2 = G2.move(g2, 'L'); assert.deepStrictEqual(r2.state.board[0], [4, 8, 0, 0], '2 2 4 4 往左是 4 8'); assert.strictEqual(r2.state.score, 12);
// 西洋棋和棋：子力不足、50 回合、半回合計數
{
  const B = function (pcs) { const b = new Array(64).fill(null); Object.keys(pcs).forEach(function (k) { b[+k] = pcs[k]; }); return { b: b, turn: 'w', cr: '', ep: -1, log: [], hm: 0 }; };
  assert.strictEqual(C.status(B({ 60: 'K', 4: 'k' })).why, 'dead', '只剩兩王是和棋');
  assert.strictEqual(C.status(B({ 60: 'K', 4: 'k', 30: 'N' })).why, 'dead', '王馬對王是和棋');
  assert.strictEqual(C.status(B({ 60: 'K', 4: 'k', 2: 'b', 61: 'B' })).why, 'dead', '同色格的象是和棋');   // 2 與 61 同色
  assert.notStrictEqual(C.status(B({ 60: 'K', 4: 'k', 2: 'b', 58: 'B' })).k, 'stale', '不同色格的象還能將死');
  assert.notStrictEqual(C.status(B({ 60: 'K', 4: 'k', 30: 'R' })).k, 'stale', '王車對王不是和棋');
  assert.notStrictEqual(C.status(B({ 60: 'K', 4: 'k', 52: 'P' })).k, 'stale', '還有兵不是和棋');
  const f = B({ 60: 'K', 4: 'k', 63: 'R', 0: 'r' }); f.hm = 99; assert.notStrictEqual(C.status(f).k, 'stale');
  const m = C.legalMoves(f, 63).filter(function (x) { return x.to === 62; })[0]; const f2 = C.apply(f, m);
  assert.strictEqual(f2.hm, 100); assert.strictEqual(C.status(f2).why, 'fifty', '50 回合沒吃子沒走兵是和棋');
  const cap = C.legalMoves(f2, 0).filter(function (x) { return x.to === 7 || x.to === 56; });
  const s0 = C.start(); const e4 = C.legalMoves(s0, 52).filter(function (x) { return x.to === 36; })[0];
  assert.strictEqual(C.apply(s0, e4).hm, 0, '走兵歸零'); const nf3 = C.legalMoves(s0, 62)[0]; assert.strictEqual(C.apply(s0, nf3).hm, 1, '走馬 +1');
  // 三次重複局面：雙方的馬來回跳，回到開局局面第三次時和棋
  {
    let r = C.start(); const mv = function (f, t) { const m = C.legalMoves(r, f).filter(function (x) { return x.to === t; })[0]; assert.ok(m, f + '→' + t); r = C.apply(r, m); };
    for (let k = 0; k < 2; k++) { assert.notStrictEqual(C.status(r).k, 'stale', '第 ' + (k + 1) + ' 次還不是和棋'); mv(62, 45); mv(6, 21); mv(45, 62); mv(21, 6); }
    assert.strictEqual(C.status(r).why, 'rep', '開局局面第三次出現是和棋');
    let q = C.start(); [[62, 45], [6, 21], [45, 62], [21, 6], [52, 36]].forEach(function (x) { q = C.apply(q, C.legalMoves(q, x[0]).filter(function (m) { return m.to === x[1]; })[0]); });
    assert.strictEqual(q.ps.length, 0, '走兵之後清空記錄');
  }
  // 隨機對下：一定會結束（以前只剩兩王時會永遠下不完）
  let seed = 5; const rnd = function (n) { seed = (seed * 16807) % 2147483647; return seed % n; };
  let ended = 0;
  for (let g = 0; g < 60; g++) {
    let s = C.start(), plies = 0;
    while (plies < 2000) { const st = C.status(s); if (st.k === 'mate' || st.k === 'stale') break; const ms = C.legalMoves(s); s = C.apply(s, ms[rnd(ms.length)]); plies++; }
    const st = C.status(s); assert.ok(st.k === 'mate' || st.k === 'stale', '隨機對下 2000 半回合內要結束（第 ' + g + ' 局）'); ended++;
  }
  console.log('chess draws ok', ended);
}
// 中國象棋：雙方都沒有車馬炮兵時判和局；隨機對下一定會結束
{
  const X = require(J('xiangqi.js'));
  const s0 = X.start(); const E = function (keep) { const s = { b: s0.b.map(function (p) { return p && keep.test(p) ? p : null; }), turn: 'r' }; return Object.assign({}, s0, s); };
  assert.strictEqual(X.status(E(/[KkAaBb]/)).k, 'draw', '只剩將帥士象是和局');
  assert.notStrictEqual(X.status(E(/[KkAaBbP]/)).k, 'draw', '還有兵不是和局');
  let seed = 7; const rnd = function (n) { seed = (seed * 16807) % 2147483647; return seed % n; };
  let unf = 0;
  for (let g = 0; g < 40; g++) { let s = X.start(), p = 0; while (p < 3000) { const k = X.status(s).k; if (k === 'mate' || k === 'draw') break; const ms = X.legalMoves(s); s = X.apply(s, ms[rnd(ms.length)]); p++; } const k = X.status(s).k; if (k !== 'mate' && k !== 'draw') unf++; }
  assert.strictEqual(unf, 0, '隨機對下 3000 半回合內要結束');
  // 三次重複局面、60 步沒吃子
  let r = X.start(); const mv = function (f, t) { const m = X.legalMoves(r, f).filter(function (x) { return x.to === t; })[0]; assert.ok(m, '象棋 ' + f + '→' + t); r = X.apply(r, m); };
  for (let k = 0; k < 2; k++) { assert.strictEqual(['play', 'check'].indexOf(X.status(r).k) >= 0, true, '第 ' + (k + 1) + ' 次還不是和局'); mv(82, 65); mv(1, 20); mv(65, 82); mv(20, 1); }
  assert.strictEqual(X.status(r).why, 'rep', '象棋開局局面第三次出現是和局');
  const L = Object.assign({}, X.start(), { hm: 119 }); assert.notStrictEqual(X.status(L).k, 'draw');
  const L2 = X.apply(L, X.legalMoves(L, 82).filter(function (x) { return x.to === 65; })[0]); assert.strictEqual(L2.hm, 120); assert.strictEqual(X.status(L2).why, 'long', '60 步沒吃子是和局');
  console.log('xiangqi draw ok');
}
console.log('rules ok');
