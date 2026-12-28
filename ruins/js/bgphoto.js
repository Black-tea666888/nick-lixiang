'use strict';
/* 選單背景：用所選地圖的實景照，換地圖時淡入淡出、慢慢推鏡頭。只動 transform／opacity，不佔 3D 運算，按鈕和捲動更跟手 */
(function () {
  const RR = window.RR = window.RR || {};
  let box = null, cur = -1, on = false, n = 0, pendT = 0, pendV = false;
  function make() {
    box = document.createElement('div'); box.id = 'bgPhoto'; box.setAttribute('aria-hidden', 'true');
    const c = document.getElementById('c'); if (c) c.insertAdjacentElement('afterend', box); else document.body.prepend(box);
  }
  const P = RR.BgPhoto = {
    ready: false,
    /** 換成第 i 張地圖的照片；載好才換，載不到就維持原本的 */
    set: function (i) {
      i = i | 0; if (i === cur) return; cur = i; if (!box) make(); const my = ++n, im = new Image(); im.alt = '';
      im.onload = function () {
        const go = function () { if (my !== n) return; const old = [].slice.call(box.children); box.appendChild(im); P.ready = true; setTimeout(function () { old.forEach(function (o) { o.remove(); }); }, 700); };
        if (im.decode) im.decode().then(go, go); else go();
      };
      im.onerror = function () { if (my === n) cur = -1; };
      im.src = 'img/map-' + i + '.webp';
    },
    /** 每幀都會呼叫：要換狀態必須持續 0.3 秒才真的換，避免 3D 首頁每幀切換時背景一閃一閃 */
    show: function (v) {
      v = !!v; if (v === on) { pendT = 0; return; }
      const t = performance.now(); if (!pendT || pendV !== v) { pendT = t; pendV = v; return; }
      if (t - pendT < 300) return;
      on = v; pendT = 0; document.body.classList.toggle('bgOn', v);
    }
  };
})();
