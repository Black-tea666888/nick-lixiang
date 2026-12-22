/* 國際象棋的棋子外型：全部改成我們自己的怪物（規則不變，只換圖）。
   白方：撿荒者這邊的石像與機械（青色標記）；黑方：廢墟怪物（紅眼）。
   王＝石像守衛　后＝幽燈　車＝石堡　象＝獨眼飛怪　馬＝石獸　兵＝碎石獸 */
(function (root) {
  'use strict';
  const BODY = {
    w: { fill: '#eef6f2', stroke: '#1d2b33', accent: '#2bb3a3', eye: '#1d2b33' },
    b: { fill: '#4a4658', stroke: '#15121c', accent: '#ff5a4e', eye: '#ff5a4e' }
  };
  // 棋形照一般西洋棋（看得出是哪一種），保留發光眼睛與底座色條
  const BASE = '<path d="M11 44 v-3.5 q0-2.5 3-2.5 h20 q3 0 3 2.5 v3.5 z"/><rect x="13" y="41" width="22" height="1.8" class="accent"/>';
  const SHAPES = {
    // 兵：圓頭、頸圈、寬底
    p: function () { return '<path d="M16 38 q1-8 5-13 h6 q4 5 5 13 z"/><path d="M16.5 25.5 q0-3 3-3 h9 q3 0 3 3 z"/><circle cx="24" cy="15.5" r="7.5"/><circle cx="21.3" cy="15" r="1.5" class="eye"/><circle cx="26.7" cy="15" r="1.5" class="eye"/>' + BASE; },
    // 車：城垛塔
    r: function () { return '<path d="M15 38 l1.5-18 h15 l1.5 18 z"/><path d="M12 7 h5.5 v4 h4 v-4 h5 v4 h4 v-4 h5.5 v9.5 l-4 4.5 h-16 l-4-4.5 z"/><path d="M21.5 34 v-6 q0-2.5 2.5-2.5 t2.5 2.5 v6 z" class="dark"/>' + BASE; },
    // 馬：側面馬頭、鬃毛、耳朵、鼻孔
    n: function () { return '<path d="M14 38 q-0.5-6 5-12 q3-3.5 2.5-6 q-3.5 3.5-7 4.5 l-2.5 3 q-3 0.5-4.5-3.5 q0.5-5 5-10.5 q3-4 7-5.5 l0.5-5 l4.5 4 q8 1.5 11 10 q2.5 8 1 21 z"/><path d="M27.5 9.5 q6.5 4 7.5 13 q0.5 7-0.5 14 l-2.5 0 q1.5-16-4.5-27 z" class="accent"/><circle cx="19.5" cy="15.5" r="1.9" class="eye"/><circle cx="10.5" cy="22" r="1" class="dark"/>' + BASE; },
    // 象（主教）：尖帽、斜口、頂珠
    b: function () { return '<path d="M16 38 q2-5 3-9 h10 q1 4 3 9 z"/><path d="M16 30 q0-2.8 3-2.8 h10 q3 0 3 2.8 z"/><path d="M24 7.5 q9.5 7.5 8 15 q-1 4.5-4 5 h-8 q-3-0.5-4-5 q-1.5-7.5 8-15 z"/><circle cx="24" cy="5.8" r="2.6" class="accent"/><path d="M25.5 11.5 l3.6 7.2 l-2.2 1.1 l-3.4-6.8 z" class="dark"/><circle cx="21" cy="22" r="1.5" class="eye"/><circle cx="27" cy="22" r="1.5" class="eye"/>' + BASE; },
    // 后：五尖皇冠、每個尖有珠
    q: function () { return '<path d="M15 38 l1.5-9 h15 l1.5 9 z"/><path d="M12.5 30 L8 13 l7 6.5 l2.5-10 l5 9 l1.5-11 l1.5 11 l5-9 l2.5 10 l7-6.5 L35.5 30 z"/><circle cx="8" cy="11.5" r="2.3" class="accent"/><circle cx="17" cy="8" r="2.3" class="accent"/><circle cx="24" cy="5.8" r="2.6" class="accent"/><circle cx="31" cy="8" r="2.3" class="accent"/><circle cx="40" cy="11.5" r="2.3" class="accent"/><circle cx="20.5" cy="25" r="1.6" class="eye"/><circle cx="27.5" cy="25" r="1.6" class="eye"/>' + BASE; },
    // 王：十字架、寬王冠
    k: function () { return '<path d="M15 38 l1.5-8 h15 l1.5 8 z"/><path d="M14.5 31 q-6-8-1.5-13 q5-4.5 11 1.5 q6-6 11-1.5 q4.5 5-1.5 13 z"/><path d="M22.2 17.5 v-5.5 h-4.2 v-3.6 h4.2 v-4.4 h3.6 v4.4 h4.2 v3.6 h-4.2 v5.5 z" class="accent"/><circle cx="19.5" cy="25" r="1.6" class="eye"/><circle cx="28.5" cy="25" r="1.6" class="eye"/>' + BASE; }
  };
  /* p：棋子字母（大寫白方，小寫黑方）；回傳一段靜態 SVG 字串 */
  function svg(p) {
    if (!p) return '';
    const side = p === p.toUpperCase() ? 'w' : 'b', kind = p.toLowerCase(), col = BODY[side];
    const shape = SHAPES[kind];
    if (!shape) return '';
    return '<svg viewBox="0 0 48 48" aria-hidden="true" style="--fill:' + col.fill + ';--stroke:' + col.stroke + ';--accent:' + col.accent + ';--eye:' + col.eye + '">' +
      '<g class="pc">' + shape(side) + '</g></svg>';
  }
  root.RR = root.RR || {};
  root.RR.ChessArt = { svg: svg };
})(typeof window !== 'undefined' ? window : this);
