/* 動態解析度與等速補間：用假的顯示卡跑，看會不會穩在順的畫質、會不會來回跳 */
'use strict';
const assert = require('assert'); global.window = global; const S = require('../js/smooth.js');
const EX = { ultra: 1.5, high: 1.35, mid: 1, low: 0.6 };
// ms = 固定 + 每百萬像素 × 等級係數；螢幕 60Hz
function run(per, fix, opt) {
  opt = opt || {}; const d = new S.Drs(opt.tier || 'high', opt.px || 900, opt.auto); let t = 0, ch = [], f = 0, n = 0;
  while (t < 240) { const mp = d.px * d.px * 2.1 / 1e6, ms = Math.max(opt.cap || 16.67, fix + per * mp * EX[d.tier]); t += ms / 1000; if (d.frame(ms / 1000)) ch.push([Math.round(t), d.tier, d.px]); if (t > 120) { f += ms / 1000; n++; } }
  return { d: d, ch: ch, fps: n / f, late: ch.filter(function (c) { return c[0] > 120; }).length };
}
const fast = run(2, 3); assert(fast.d.tier === 'high' && fast.d.px === 1080 && fast.fps > 59, '快的手機要升到 1080');
const mid = run(6, 4); assert(mid.d.px >= 540 && mid.fps > 55, '中階手機要順 ' + mid.fps + mid.d.px); assert(mid.late <= 6, '不能一直跳 ' + mid.late);
const weak = run(14, 5); assert(weak.fps > 50 && weak.d.tier !== 'high', '弱手機降級後要順 ' + weak.fps + weak.d.tier + weak.d.px);
const cap = run(2, 3, { cap: 33.3 }); assert(cap.d.tier === 'high' && cap.d.px >= 700, '省電模式鎖 30 幀不能一路降畫質 ' + cap.d.tier + cap.d.px);
const man = run(14, 5, { auto: false }); assert(man.d.tier === 'high' && man.d.px >= 540, '自己選的等級不能被改');
const h = new S.Drs('high', 900); for (let i = 0; i < 50; i++) assert(!h.frame(i % 10 ? 0.0166 : 0.3), '偶爾停頓不該降畫質');
const vs = new S.Drs('high', 900); for (let i = 0; i < 200; i++) vs.frame(0.4); assert(vs.tier === 'low', '每秒 2、3 格要一路降到最省 ' + vs.tier + vs.px);
const c1 = new S.Drs('high', 900); c1.screen(390); assert(c1.px === 390); for (let i = 0; i < 80; i++) c1.frame(0.05); assert(c1.px < 330, '小螢幕也要真的降 ' + c1.px);
// 等速補間：每 66ms 給一次位置、60 幀畫，速度起伏要很小
function wob(fn) { const o = { x: 0, z: 0, tx: 0, tz: 0 }; let last = 0, v = [], next = 0; for (let ms = 0; ms < 4000; ms += 1000 / 60) { if (ms >= next) { fn.aim(o, ms * 0.0045); o._ms = ms; next += 66; } fn.step(o, 1 / 60); if (ms > 1500) v.push((o.x - last) * 60); last = o.x; } const a = v.reduce(function (p, q) { return p + q; }) / v.length; return (Math.max.apply(0, v) - Math.min.apply(0, v)) / a; }
let ms = 0; const nw = wob({ aim: function (o, x) { S.aim(o, x, 0, 0, ms = x / 0.0045); }, step: S.step }), old = wob({ aim: function (o, x) { o.tx = x; }, step: function (o, dt) { o.x += (o.tx - o.x) * Math.min(1, dt * 12); } });
assert(nw < old * 0.6, '新的要比舊的平穩 ' + nw + ' ' + old);
const j = { x: 0, z: 0 }; S.aim(j, 30, 0, 0, 100); assert(j.x === 30, '傳送要直接到位');
console.log('smooth ok', JSON.stringify([fast, mid, weak, cap, man].map(function (r) { return [r.d.tier, r.d.px, Math.round(r.fps), r.ch.length, r.late]; })), 'wobble', old.toFixed(2), '→', nw.toFixed(2));
