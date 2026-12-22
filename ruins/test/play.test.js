// 實際遊玩測試：機器人走路、開槍、搶獎盃，五個主模式的第 1 關都要真的過得了；怪物數值不能是 NaN
const fs = require('fs'), path = require('path'), assert = require('assert');
const dir = path.join(__dirname, '..', 'js');
for (const f of ['race_tracks.js', 'race_arenas.js']) eval.call(global, fs.readFileSync(path.join(dir, f), 'utf8').replace(/^const (RACE_\w+)/m, 'global.$1'));
const W = require(path.join(dir, 'sim.js'));
const CS = W.CS;

// 1. 每個模式、難度、天數：怪物血量與護盾都是正常數字，難度設定不會被改掉
['coop', 'hunt', 'td', 'escape', 'relic'].forEach(function (mode) {
  ['easy', 'normal', 'hard'].forEach(function (df) {
    const S = new W.Sim(); S.mode = mode; S.map = 0; S.diff = df; S.addPlayer('a', 'a', {});
    for (let d = 1; d <= 6; d++) {
      S.startDay(d);
      assert.strictEqual(S.diff, df, mode + ' 第 ' + d + ' 關難度設定被改掉');
      S.monsters.forEach(function (m) {
        ['hp', 'maxHp', 'sh', 'shMax'].forEach(function (k) { assert.ok(Number.isFinite(m[k]), mode + ' ' + df + ' 第 ' + d + ' 關怪物 ' + k + ' = ' + m[k]); });
        if (mode !== 'td') assert.ok(m.hp > 0, mode + ' 第 ' + d + ' 關怪物血量要大於 0');
      });
    }
  });
});

// 2. 沿格子走最短路的機器人
function pathTo(p, x, z) {
  const open = new Set(W.floorCells.map(function (f) { return f[0] + ',' + f[1]; }));
  const s = [Math.floor(p.x / CS), Math.floor(p.z / CS)], g = Math.floor(x / CS) + ',' + Math.floor(z / CS);
  const prev = new Map([[s.join(), null]]), q = [s];
  while (q.length) {
    const c = q.shift(); if (c.join() === g) break;
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { const n = [c[0] + d[0], c[1] + d[1]], k = n.join(); if (open.has(k) && !prev.has(k)) { prev.set(k, c); q.push(n); } });
  }
  if (!prev.has(g)) return null;
  const out = []; let c = g.split(',').map(Number);
  while (c && c.join() !== s.join()) { out.unshift(c); c = prev.get(c.join()); }
  return out;
}
function walk(p, x, z, dist) {   // 走 dist 公尺
  const route = pathTo(p, x, z); assert.ok(route, '走不到目標');
  const n = route.length > 1 ? [route[0][0] * CS + CS / 2, route[0][1] * CS + CS / 2] : [x, z];
  const dx = n[0] - p.x, dz = n[1] - p.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1, dist / d);
  p.x += dx * k; p.z += dz * k;
}
const DT = 0.05, WALK = 4.2;
function aim(S, p) {   // 朝最近、看得到的怪物開槍
  let best = null, bd = 40;
  S.monsters.forEach(function (m) { if (m.dead > 0 || m.under) return; const d = Math.hypot(m.x - p.x, m.z - p.z); if (d < bd) { bd = d; best = m; } });
  if (best) S.shoot(p.id, Math.atan2(-(best.x - p.x), -(best.z - p.z)));
  return best;
}
function play(mode, map, bot, limit, day) {
  const S = new W.Sim(); S.mode = mode; S.map = map; S.addPlayer('a', 'a', {}); S.startDay(day || 1);
  if (mode === 'escape' || mode === 'relic') S.monsters = [];   // 只驗時限與路線；機器人不會躲怪，所以先移掉
  const p = S.player('a'); let t = 0;
  while (S.phase === 'play' && t < limit) { p.hp = 100; bot(S, p); S.step(DT); t += DT; S.events.length > 400 && (S.events.length = 0); }
  return { S: S, t: t };
}
const MAPS = [0, 1, 5, 11, 17];
MAPS.forEach(function (m) {
  const r = play('hunt', m, function (S, p) { const q = aim(S, p); if (!q || Math.hypot(q.x - p.x, q.z - p.z) > 6) { const g = S.monsters.filter(function (x) { return !(x.dead > 0); })[0]; if (g) walk(p, g.x, g.z, WALK * DT); } }, 400);
  assert.strictEqual(r.S.phase, 'won', '清剿 地圖 ' + m + ' 第 1 關打不過（' + r.S.phase + '，收入 ' + r.S.money + '/' + r.S.quota + '）');
  console.log('hunt', W.MAPS[m].name, r.t.toFixed(0) + 's');
});
for (let m = 0; m < W.RUIN_N; m++) {
  const r = play('escape', m, function (S, p) { walk(p, S.exit[0], S.exit[1], WALK * DT); }, 200);
  assert.strictEqual(r.S.phase, 'won', '逃離出口 地圖 ' + m + ' 用走的來不及');
  const q = play('relic', m, function (S, p) { const g = S.trophy; if (Math.hypot(g[0] - p.x, g[1] - p.z) > 0.8) { walk(p, g[0], g[1], WALK * DT); p.rs = false; } else p.rs = true; }, 200);
  assert.strictEqual(q.S.phase, 'won', '奪寶 地圖 ' + m + ' 用走的來不及（' + q.S.relicN + '/3）');
  console.log(W.MAPS[m].name, 'escape', r.t.toFixed(0) + '/' + r.S.timeMax + 's', 'relic', q.t.toFixed(0) + '/' + q.S.timeMax + 's');
}
// 3. 越後面的關越緊，但用走的一定還來得及
let tight = 1;
[4, 8, 12].forEach(function (d) {
  for (let m = 0; m < W.RUIN_N; m++) {
    const r = play('escape', m, function (S, p) { walk(p, S.exit[0], S.exit[1], WALK * DT); }, 300, d);
    assert.strictEqual(r.S.phase, 'won', '逃離出口 第 ' + d + ' 關 地圖 ' + m + ' 用走的來不及（' + JSON.stringify(r.S.events.filter(function (e) { return e.t === 'end' || e.id === 'a'; }).map(function (e) { return e.t + ':' + (e.why || ''); }).slice(-4)) + ' t=' + r.t.toFixed(0) + '/' + r.S.timeMax + ' hp=' + r.S.player('a').hp + '）');
    const q = play('relic', m, function (S, p) { const g = S.trophy; if (Math.hypot(g[0] - p.x, g[1] - p.z) > 0.8) { walk(p, g[0], g[1], WALK * DT); p.rs = false; } else p.rs = true; }, 300, d);
    assert.strictEqual(q.S.phase, 'won', '奪寶 第 ' + d + ' 關 地圖 ' + m + ' 用走的來不及（' + q.S.relicN + '/' + q.S.relicNeed + '，時限 ' + q.S.timeMax + '）');
    tight = Math.min(tight, r.S.time / r.S.timeMax, q.S.time / q.S.timeMax);
  }
});
console.log('最緊的一關走完還剩', (tight * 100).toFixed(0) + '% 時間');
// 4. 死守：會追著怪物打的人前幾關守得住；時間到而回收車還在也算守住
MAPS.forEach(function (m) {
  [1, 3].forEach(function (d) {
    const r = play('td', m, function (S, p) {
      let b = null, bd = 30; S.monsters.forEach(function (q) { if (q.dead > 0 || !(q.hp > 0)) return; const k = Math.hypot(q.x - W.VAN[0], q.z - W.VAN[1]); if (k < bd) { bd = k; b = q; } });
      if (b) { S.shoot(p.id, Math.atan2(-(b.x - p.x), -(b.z - p.z))); if (Math.hypot(b.x - p.x, b.z - p.z) > 5) walk(p, b.x, b.z, WALK * DT); } else walk(p, W.VAN[0], W.VAN[1], WALK * DT);
    }, 400, d);
    assert.strictEqual(r.S.phase, 'won', '死守 地圖 ' + m + ' 第 ' + d + ' 關守不住（回收車 ' + r.S.td.core + '）');
  });
});
{ const S = new W.Sim(); S.mode = 'td'; S.map = 0; S.addPlayer('a', 'a', {}); S.startDay(1); S.time = 0.01; S.step(DT); assert.strictEqual(S.phase, 'won', '死守 時間到、回收車還在要算守住'); }
// 4b. 砲塔升級：站在旁邊再按一次就升級，扣對的錢、傷害變高、滿級與沒錢都不扣
{
  const S = new W.Sim(); S.mode = 'td'; S.map = 0; S.addPlayer('a', 'a', {}); S.startDay(1); S.money = 100; S.buildTower('a');
  assert.strictEqual(S.towers.length, 1); S.buildTower('a'); assert.strictEqual(S.towers[0].lv, 0, '沒錢卻升級了');
  S.money = 1000; S.buildTower('a'); assert.deepStrictEqual([S.towers.length, S.towers[0].lv, S.money], [1, 1, 750]);
  S.buildTower('a'); S.buildTower('a'); assert.deepStrictEqual([S.towers.length, S.towers[0].lv, S.money], [1, 2, 250], '滿級不該再扣錢');
  assert.strictEqual(S.snapshot ? S.snapshot().tw[0][2] : 2, 2);
}
// 5. 回收：撿最近的廢料、滿了就回去賣，第 1 關賺得到目標
MAPS.forEach(function (m) {
  const r = play('coop', m, function (S, p) {
    S.monsters.length = 0; let b = null, bd = Infinity;
    if (p.bag.length < 3) S.items.forEach(function (i) { if (i.taken) return; const q = pathTo(p, i.x, i.z); if (q && q.length < bd) { bd = q.length; b = i; } });
    if (b) walk(p, b.x, b.z, WALK * DT); else walk(p, W.VAN[0], W.VAN[1], WALK * DT);
  }, 300);
  assert.strictEqual(r.S.phase, 'won', '回收 地圖 ' + m + ' 第 1 天賺不到目標');
});
// 5b. 時限固定，所以後期目標要停止增加；清剿第 20、30 關有拿強化就打得完
assert.strictEqual(W.quotaFor(50, 1), W.quotaFor(30, 1), '回收目標 30 關後不該再增加');
assert(W.quotaFor(30, 1) <= 2000, '回收目標太高，時限內撿不到');
[20, 30].forEach(function (d) {
  [0, 5, 17].forEach(function (m) {
    const S = new W.Sim(); S.mode = 'hunt'; S.map = m; S.addPlayer('a', 'a', {}); S.day = 2; S.upg = { coin: 3, time: 3, hpdown: 3, noarmor: 1, slow: 3 }; S.startDay(d);
    const p = S.player('a'); let t = 0;
    while (S.phase === 'play' && t < 500) { p.hp = 100; const q = aim(S, p); if (!q || Math.hypot(q.x - p.x, q.z - p.z) > 6) { const g = S.monsters.filter(function (x) { return !(x.dead > 0); })[0]; if (g) walk(p, g.x, g.z, WALK * DT); } S.step(DT); t += DT; if (S.events.length > 400) S.events.length = 0; }
    assert.strictEqual(S.phase, 'won', '清剿 第 ' + d + ' 關 地圖 ' + m + ' 有強化也打不完（' + S.money + '/' + S.quota + '）');
  });
});
// 6. 每一項強化都真的有作用，疊滿就不再出現
{
  const mk = function (mode, upg) { const S = new W.Sim(); S.mode = mode; S.map = 0; S.rng = (function () { let x = 7; return function () { x = (x * 16807) % 2147483647; return x / 2147483647; }; })(); S.addPlayer('a', 'a', {}); S.startDay(1); S.upg = upg; S.startDay(8); return S; };
  const b = mk('hunt', {}), u = function (id, n) { const o = {}; o[id] = n || 1; return mk('hunt', o); };
  assert(u('hp').players[0].hp === b.players[0].hp + 20, '血量強化沒有作用');
  assert(u('time').time === b.time + 15, '時間強化沒有作用');
  assert(u('coin')._killGold() > b._killGold(), '金幣強化沒有作用');
  assert(u('slow').chaseSpeed < b.chaseSpeed && u('slow').wanderSpeed < b.wanderSpeed, '怪物減速沒有作用');
  assert(u('hpdown').monsters[0].maxHp < b.monsters[0].maxHp, '怪物血量下降沒有作用');
  assert(u('noarmor').monsters[0].shMax === 0 && b.monsters[0].shMax > 0, '移除護甲沒有作用');
  const t0 = mk('td', {}).td, t1 = mk('td', { slow: 1, hpdown: 1 }); assert(t1.td.speed < t0.speed && t1.td.hp < t0.hp, '死守沒有吃到怪物強化');
  assert(mk('td', { noarmor: 1 }).monsters[0].shMax === 0, '死守移除護甲沒有作用');
  const seen = function (n) { const S = mk('hunt', { sight: n }), m = S.monsters[0]; S.monsters = [m]; m.type = 0; m.state = 'wander'; m.path = null; m.cool = 0; m.statue = false; m.under = false; m.ut = 99; const p = S.players[0]; p.x = 1e4; p.z = 1e4; p.run = true; p.bag = [1, 1, 1, 1]; S.step(DT); return m.state === 'chase'; };
  [0, 4, 7, 9].forEach(function (n) { assert(!seen(n), '感知縮短 ' + n + ' 層，很遠的人反而被發現'); });
  const m = b.monsters[0]; b._respawn(m); assert.strictEqual(m.hp, m.maxHp, '重生的怪物血量不對');
  const full = mk('hunt', { noarmor: 1, hpdown: 4, slow: 5, sight: 4 }), tdS = mk('td', {});
  for (let k = 0; k < 50; k++) {
    assert(full.pickOptions().every(function (o) { return ['coin', 'hp', 'time'].indexOf(o.id) >= 0; }), '疊滿的強化還會出現');
    const o = tdS.pickOptions(); assert(o.length === 3 && o.every(function (q) { return q.id !== 'hp' && q.id !== 'sight'; }), '死守出現沒用的強化');
  }
}
// 7. 怪物貼身：不會疊進身體裡，而且一定打得到
{
  const S = new W.Sim(); S.mode = 'hunt'; S.map = 0; S.addPlayer('a', 'a', {}); S.startDay(1);
  const p = S.players[0], c = W.floorCells[Math.floor(W.floorCells.length / 2)], m = S.monsters[0]; S.monsters = [m];
  p.x = c[0] * CS + CS / 2; p.z = c[1] * CS + CS / 2; m.x = p.x; m.z = p.z; m.cool = 9; m.under = false;
  const h0 = m.hp + m.sh; S.shoot('a', 0); assert(m.hp + m.sh < h0, '怪物貼在身上打不到');
  m.x = p.x + 1.5; m.cool = 0; m.type = 0; m.statue = false; let min = 9;
  for (let t = 0; t < 4; t += DT) { p.hp = 100; m.ut = 99; S.step(DT); min = Math.min(min, Math.hypot(m.x - p.x, m.z - p.z)); }
  assert(min > 0.6, '怪物疊進玩家身體裡（' + min.toFixed(2) + ' 公尺）');
}
// 8. 配件都真的有作用
{
  const mk = function (eq, mode) { const S = new W.Sim(); S.mode = mode || 'hunt'; S.map = 0; S.addPlayer('a', 'a', { eq: eq }); const p = S.players[0]; p.eq = eq; S.startDay(1); return S; };
  const rate = function (eq) { const S = mk(eq), p = S.players[0]; let n = 0; S.monsters = []; for (let t = 0; t < 10; t += 0.01) { const g = p.gunCd; S.shoot('a', 0); if (p.gunCd > g) n++; p.gunCd -= 0.01; } return n; };
  assert(rate([3]) > rate([]) * 1.1, '快速扳機沒有作用');
  assert(mk([4]).players[0].hp === 130 && mk([]).players[0].hp === 100, '護甲沒有作用');
}
// 9. 死守：每 5 關最後一隻是魔王、只有一隻；重型在第 4 關後出現
[[3, 0], [5, 1], [6, 0], [10, 1]].forEach(function (q) {
  const S = new W.Sim(); S.mode = 'td'; S.map = 0; S.addPlayer('a', 'a', {}); S.startDay(1); S.startDay(q[0]); let boss = 0, heavy = 0;
  for (let t = 0; t < 230 && S.phase === 'play'; t += DT) { S.td.core = 100; S.step(DT); S.events.splice(0).forEach(function (e) { if (e.t === 'boss') boss++; }); S.monsters.forEach(function (m) { if (!m.idle) { if (m.type === 3) heavy++; m.idle = true; m.dead = 1e9; } }); }
  assert.strictEqual(boss, q[1], '死守第 ' + q[0] + ' 關魔王數量不對'); assert(q[0] < 4 ? heavy === 0 : heavy > 0, '死守第 ' + q[0] + ' 關重型數量不對');
});
// 10. 清剿：每 5 關一隻魔王，打倒抵 5 隻，重生後變回普通怪
{
  const mk = function (d) { const S = new W.Sim(); S.mode = 'hunt'; S.map = 0; S.addPlayer('a', 'a', {}); S.startDay(1); S.startDay(d); return S; };
  assert(!mk(4).monsters.some(function (m) { return m.type === 4; }) && mk(5).monsters.filter(function (m) { return m.type === 4; }).length === 1, '清剿魔王數量不對');
  const S = mk(5), m = S.monsters[0], p = S.players[0], hp = m.maxHp; m.hp = 1; m.sh = 0; m.x = p.x; m.z = p.z; S.monsters.slice(1).forEach(function (q) { q.x = 1e4; });
  S.shoot('a', 0); assert.strictEqual(S.money, S._killGold() * 5, '魔王獎金不對'); S._respawn(m); assert(m.type === 0 && m.maxHp < hp / 4, '魔王重生後沒有變回普通怪');
}
// 9. 寵物加成有作用
{
  const mk = function (pet) { const S = new W.Sim(); S.mode = 'hunt'; S.map = 0; S.addPlayer('a', 'a', { pet: pet }); S.startDay(1); return S; };
  assert.strictEqual(mk(8).players[0].hp, 115, '小幽靈血量沒有作用');
  const a = mk(0), b = mk(7); a.shoot('a', 0); b.shoot('a', 0); assert(b.players[0].gunCd < a.players[0].gunCd, '小飛龍射速沒有作用');
}
console.log('play ok');
