/* 粒子池：會消失、會落地、滿了會循環、不會產生壞數字 */
'use strict';
const assert = require('assert'); global.window = global; const P = require('../js/pfx.js');
const q = new P.Pool(8); q.emit(0, 1, 0, 1, 2, 0, 0xff8000, 0.1, 0.5, { g: 9 }); assert(q.c[0] === 1 && Math.abs(q.c[1] - 0.5) < 0.01);
for (let i = 0; i < 60; i++) { q.step(1 / 60); assert(q.p[1] >= 0.029, '不能掉到地板下'); } assert(q.live === 0 && q.s[0] === 0, '時間到要消失'); assert(q.step(0.016) === false, '沒有粒子就不用算');
for (let i = 0; i < 50; i++) q.emit(i, 1, 0, 0, 1, 0, 0xffffff, 0.2, 1, { drag: 2, grow: 3, mix: 1 }); assert(q.i === 51 % 8);
for (let i = 0; i < 30; i++) q.step(0.05); [q.p, q.s, q.v].forEach(function (a) { a.forEach(function (v) { assert(Number.isFinite(v)); }); });
console.log('pfx ok');
