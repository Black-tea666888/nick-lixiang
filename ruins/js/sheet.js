'use strict';
/* 彈窗手勢：點旁邊就關、按住往下拖也能關。需要玩家做決定的視窗（確認、教學、檢舉…）不適用 */
(function () {
  const RR = window.RR = window.RR || {};
  const KEEP = { askDlg: 1, confirm: 1, busy: 1, regionAsk: 1, tut: 1, msg: 1, reportModal: 1, joinModal: 1 };
  const top = function (el) { const l = [].filter.call(document.querySelectorAll('.modal:not(.hide)'), function (m) { return m.getClientRects().length; }); return l.length && l[l.length - 1] === el; };
  function sheetOf(t) {
    const mm = t.closest('.moreMenu'); if (mm) return { box: mm, host: mm };
    const m = t.closest('.modal'); if (!m || KEEP[m.id] || !top(m)) return null; const p = t.closest('.panel'); return p && m.contains(p) ? { box: p, host: m } : null;
  }
  const close = function (h) { if (h.id === 'moreMenu') h.classList.add('hide'); else if (RR.uiBack) RR.uiBack(); };
  // 點視窗外面關閉：要「按下」和「放開」都在外面，從裡面拖出去不算
  let down = null;
  document.addEventListener('pointerdown', function (e) { down = e.target; }, { passive: true, capture: true });
  document.addEventListener('click', function (e) { const m = e.target; if (!m.classList || !m.classList.contains('modal') || down !== m || KEEP[m.id] || !top(m)) return; close(m); });
  /** 從按下的地方往上找，有沒有已經往下捲過的區塊（有的話是要捲動，不是要關） */
  const scrolled = function (t, box) { for (let q = t; q; q = q.parentElement) { if (q.scrollTop > 0) return true; if (q === box) break; } return false; };
  let g = null;
  document.addEventListener('touchstart', function (e) {
    g = null; if (e.touches.length !== 1 || e.target.closest('input, textarea, select, canvas')) return; const s = sheetOf(e.target); if (!s || scrolled(e.target, s.box)) return;
    g = { s: s, x: e.touches[0].clientX, y: e.touches[0].clientY, t: performance.now(), on: false, d: 0 };
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (!g) return; const dx = e.touches[0].clientX - g.x, dy = e.touches[0].clientY - g.y;
    if (!g.on) { if (dy < -6 || Math.abs(dx) > 14) { g = null; return; } if (dy < 12 || dy < Math.abs(dx) * 1.5) return; g.on = true; g.y += 12; g.s.box.style.transition = 'none'; g.s.box.style.animation = 'none'; }
    if (e.cancelable) e.preventDefault(); g.d = Math.max(0, e.touches[0].clientY - g.y); g.s.box.style.transform = 'translateY(' + g.d + 'px)'; g.s.box.style.opacity = String(1 - Math.min(0.5, g.d / 500));
  }, { passive: false });
  function end(ok) {
    const q = g; g = null; if (!q || !q.on) return; const b = q.s.box, v = q.d / Math.max(1, performance.now() - q.t), out = ok && (q.d > 110 || (q.d > 36 && v > 0.55));
    const clean = function () { b.style.transition = b.style.transform = b.style.opacity = b.style.animation = ''; };
    b.style.transition = 'transform .2s cubic-bezier(.2,.8,.2,1), opacity .2s';
    if (out) { b.style.transform = 'translateY(' + (q.d + 260) + 'px)'; b.style.opacity = '0'; setTimeout(function () { clean(); close(q.s.host); }, 170); }
    else { b.style.transform = 'translateY(0)'; b.style.opacity = '1'; setTimeout(clean, 210); }
  }
  document.addEventListener('touchend', function () { end(true); }, { passive: true }); document.addEventListener('touchcancel', function () { end(false); }, { passive: true });
})();
