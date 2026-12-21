// 21 點：開局兩張 21 點（黑傑克）直接贏、莊家不補牌；只有莊家也是兩張 21 點才平手
const path = require('path'), assert = require('assert');
const B = require(path.join(__dirname, '..', 'js', 'blackjack.js'));
let nat = 0;
for (let seed = 1; seed < 100000 && nat < 500; seed++) {
  const s = B.deal(B.start(seed));
  if (!(s.player.length === 2 && B.value(s.player) === 21)) continue;
  nat++;
  assert.strictEqual(s.dealer.length, 2, '黑傑克時莊家不補牌（種子 ' + seed + '）');
  if (B.value(s.dealer) === 21) assert.strictEqual(s.msg, '平手', '雙方黑傑克平手');
  else assert.ok(s.msg.indexOf('你贏') >= 0, '黑傑克要贏（種子 ' + seed + '）');
}
assert.ok(nat >= 100, '有測到黑傑克');
// 桌上不能出現兩張一模一樣的牌（以前牌局中途換新牌會重複）；雙人同種子兩邊抽到一樣的牌
let hands = 0;
for (let g = 0; g < 200; g++) {
  const s = B.start(g % 2 ? null : g + 1);
  for (let h = 0; h < 60 && !s.done; h++) {
    B.deal(s); while (s.phase === 'play' && B.value(s.player) < (h % 3 === 0 ? 21 : 17)) B.hit(s); B.stand(s); hands++;
    const k = s.player.concat(s.dealer).map(function (c) { return c.r + c.s; });
    assert.strictEqual(new Set(k).size, k.length, '桌上有重複的牌：' + k.join(' '));
  }
}
{ const a = B.start(42), b = B.start(42); for (let h = 0; h < 5; h++) { B.deal(a); B.deal(b); B.stand(a); B.stand(b); assert.deepStrictEqual(a.player.concat(a.dealer), b.player.concat(b.dealer), '同種子要抽到一樣的牌'); } }
console.log('blackjack ok', nat, hands);
