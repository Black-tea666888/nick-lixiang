// index.html 裡的 id 不能重複：重複時 getElementById 只拿到第一個，另一個畫面的數字永遠不會更新
const fs = require('fs'), path = require('path'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const seen = {}, dup = [];
html.replace(/\sid="([^"]+)"/g, function (m, id) { if (seen[id]) dup.push(id); seen[id] = 1; return m; });
assert.deepStrictEqual(dup, [], '重複的 id：' + dup.join(', '));
console.log('ids ok', Object.keys(seen).length);
