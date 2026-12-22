// 行尾註解後面不能還有程式：曾經把 COLS 的更新和影子設定吃掉，語法檢查抓不到
const fs = require('fs'), path = require('path'), assert = require('assert');
const dir = path.join(__dirname, '..', 'js');
fs.readdirSync(dir).filter(function (f) { return /\.js$/.test(f) && !/\.min\./.test(f); }).forEach(function (f) {
  fs.readFileSync(path.join(dir, f), 'utf8').split('\n').forEach(function (l, i) {
    const m = l.match(/(?:^|[^:])\/\/[^'"`]*\s[A-Za-z_][\w.[\]]* = [^;]+;/);
    assert(!m, f + ':' + (i + 1) + ' 註解後面還有程式：' + (m && m[0].slice(0, 120)));
  });
});
console.log('行尾註解沒有吃掉程式');
