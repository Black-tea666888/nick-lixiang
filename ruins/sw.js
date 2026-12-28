// 離線快取：第三方套件（vendor/、icons/）先用快取，遊戲本體先抓網路、失敗才用快取，
// 這樣每次更新後重新整理就是最新版，沒網路時也還能開。
// 換了 vendor 檔案時，把 VER 加一。
const VER = 'rr-v2';
const CORE = ['./', 'index.html', 'css/style.css', 'js/config.js', 'js/sim.js', 'js/audio.js', 'js/auth.js', 'js/cloud.js', 'js/net.js', 'js/smooth.js', 'js/fold.js', 'js/bgphoto.js', 'js/pfx.js', 'js/game.js', 'js/minigames.js', 'js/main.js',
  'vendor/three.min.js', 'vendor/peerjs.min.js', 'vendor/firebase-app-compat.js', 'vendor/firebase-auth-compat.js', 'icons/icon-192.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VER).then(function (c) { return c.addAll(CORE); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VER; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;            // Firebase、配對伺服器等外部連線不經過快取
  const isStatic = /\/(vendor|icons)\//.test(url.pathname);
  if (isStatic) {
    e.respondWith(caches.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) { if (res.ok) { const cp = res.clone(); caches.open(VER).then(function (c) { c.put(req, cp); }); } return res; });
    }));
    return;
  }
  // 帶版本號（?v=）的遊戲檔：同一版內容不會變，直接用快取（第二次開啟幾乎瞬間），
  // 抓到新版時順手刪掉同一個檔案的舊版本，快取不會越積越大
  if (url.searchParams.has('v')) {
    e.respondWith(caches.open(VER).then(function (c) {
      return c.match(req).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (res.ok) {
            const cp = res.clone();
            c.keys().then(function (ks) { ks.forEach(function (k) { const u = new URL(k.url); if (u.pathname === url.pathname && u.search !== url.search) c.delete(k); }); });
            c.put(req, cp);
          }
          return res;
        }).catch(function () { return c.match(req, { ignoreSearch: true }); });
      });
    }));
    return;
  }
  // no-cache：每次都向伺服器確認有沒有新版（沒變就回 304，很快），避免手機一直用舊的樣式
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(function (res) {
    if (res.ok) { const cp = res.clone(); caches.open(VER).then(function (c) { c.put(req, cp); }); }
    return res;
  }).catch(function () {
    return caches.match(req, { ignoreSearch: true }).then(function (hit) { return hit || caches.match('index.html'); });
  }));
});
