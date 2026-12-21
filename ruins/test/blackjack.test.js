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
console.log('blackjack ok', nat);
