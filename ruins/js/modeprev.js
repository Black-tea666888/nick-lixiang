/* 模式卡片的畫面：主玩法是遊戲實景劇照（img/mode-*.webp），休閒遊戲是真實對局的短片（img/cas-*.webp，靜態版 cas-*-s.webp）。
 * 只有選到的那張會播放，其餘顯示靜態，畫面才不會太亂。 */
(function () {
  'use strict';
  const RR = window.RR = window.RR || {};
  const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const MAIN = { solo: 1, hunt: 1, escape: 1, relic: 1, td: 1, br: 1 };
  const CAS = { ar: 1, race: 1, marble: 1, plat: 1, chess: 1, xq: 1, rummi: 1, gomoku: 1, bj: 1, g2048: 1, orb: 1, mj: 1, c4: 1, flight: 1, pachi: 1, kangle: 1, whack: 1, mine: 1, card: 1 };
  function src(m, play) { return MAIN[m] ? 'img/mode-' + m + '.webp' : 'img/cas-' + m + (play && !reduce ? '' : '-s') + '.webp'; }
  /** 替每張模式卡放上畫面；sel＝目前選到、要播放的模式 */
  function draw(sel) {
    document.querySelectorAll('#modeStrip .mcard[data-mode]').forEach(function (b) {
      const m = b.dataset.mode; if (!MAIN[m] && !CAS[m]) return;
      let im = b.querySelector('.mpost');
      if (!im) { im = new Image(); im.className = 'mpost ' + (MAIN[m] ? 'shot' : 'clip'); im.alt = ''; im.decoding = 'async'; im.loading = 'lazy'; b.insertBefore(im, b.firstChild); }
      const u = src(m, m === sel); if (im.getAttribute('src') !== u) im.src = u;
    });
  }
  RR.ModePrev = { draw: draw };
})();
