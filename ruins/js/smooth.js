'use strict';
/* 流暢度：動態解析度（Drs）與其他角色的等速補間（aim / step）。不碰畫面，方便單獨測試。 */
(function () {
  const RR = window.RR = window.RR || {};
  // 各級的「短邊像素」：上限與下限。同一級裡先調解析度，調到底還是卡才降級
  const TIER = { ultra: [1440, 900], high: [1080, 720], mid: [720, 540], low: [540, 400] }, ORDER = ['low', 'mid', 'high', 'ultra'];
  /** 動態解析度：每 0.5 秒看一次幀數，太慢就降像素、穩定了再慢慢加回來 */
  function Drs(tier, px, auto) { this.top = this.tier = TIER[tier] ? tier : 'high'; this.auto = auto !== false; this.px = Math.max(this.floor(), Math.min(TIER[this.tier][0], px || TIER[this.tier][0])); this.reset(); }
  Drs.prototype.floor = function () { return Math.min(this.auto ? TIER[this.tier][1] : Math.min(540, TIER[this.tier][1]), (this.cap || 9999) * 0.72); };
  Drs.prototype.max = function () { return Math.min(TIER[this.tier][0], this.cap || 9999); };
  /** 螢幕短邊實際有幾個像素：超過這個數字沒有意義，要從這裡開始往下降 */
  Drs.prototype.screen = function (n) { this.cap = n; this.px = Math.max(this.floor(), Math.min(this.px, this.max())); };
  Drs.prototype.reset = function () { this.t = this.n = this.slow = this.fast = 0; this.bad = 0; this.badT = 0; this.hold = 0; this.from = null; this.fails = 0; this.skip = 1; };
  /** 傳入這一幀花的秒數；解析度或等級有變就回傳 true */
  Drs.prototype.frame = function (dt) {
    if (!(dt > 0)) return false;
    if (dt > 0.25) { this.lag = (this.lag || 0) + 1; if (this.lag < 4 || dt > 2) return false; } else this.lag = 0;   // 切換畫面、編譯材質造成的偶爾停頓不算；連續四幀都這麼久就是真的慢
    this.t += dt; this.n++; if (this.t < 0.5) return false;
    const fps = this.n / this.t; this.fps = fps; this.t = this.n = 0;
    if (this.skip > 0) { this.skip--; return false; }   // 剛換解析度的那半秒不準
    if (this.badT > 0 && --this.badT === 0) this.bad = 0;
    if (this.hold > 0) { this.hold--; return false; }
    if (fps < 52) { this.fast = 0; this.slow++; } else { this.slow = 0; this.from = null; this.fast = fps > 56 ? this.fast + 1 : 0; }
    if (this.slow >= 2) return this.down(fps);
    if (this.fast >= 16) return this.up();
    return false;
  };
  Drs.prototype.down = function (fps) {
    this.slow = 0;
    // 已經少畫三成以上的像素，幀數卻沒變快：慢的不是畫面（省電模式鎖 30 幀、處理器忙），還原畫質，過一分鐘再看
    if (this.from && this.from.tier === this.tier && this.px < this.from.px * 0.84 && fps < this.from.fps * 1.1 && fps > 24) { this.px = this.from.px; this.from = null; this.hold = 120; this.skip = 1; return true; }
    if (!this.from || this.from.tier !== this.tier) this.from = { tier: this.tier, px: this.px, fps: fps };
    this.bad = this.px; this.badT = 120;
    if (this.px > this.floor() + 1) { this.px = Math.max(this.floor(), Math.round(this.px * Math.max(0.8, Math.min(0.92, Math.sqrt(fps / 58))))); this.skip = 1; return true; }
    const i = ORDER.indexOf(this.tier); if (!this.auto || i <= 0 || this.soft) return false;   // soft：在首頁，只微調解析度，不降級
    if (this.tier !== this.top) this.fails++; this.tier = ORDER[i - 1]; this.px = Math.min(this.px, this.max()); this.lost = (this.lost || 0) + 1; this.skip = 2; return true;
  };
  Drs.prototype.up = function () {
    this.fast = 0; const hi = this.max();
    if (this.px < hi) { const n = Math.min(hi, Math.round(this.px * 1.1)); if (this.bad && n >= this.bad * 0.98) return false; this.px = n; this.skip = 1; return true; }
    const i = ORDER.indexOf(this.tier); if (this.tier === this.top || (this.lost || 0) > 1) return false;   // 升回去又掉下來過一次就不再試，免得畫面一直變
    this.tier = ORDER[i + 1]; this.px = Math.max(this.px, this.floor()); this.skip = 2; return true;
  };
  /** 收到新位置：從現在畫的地方，用「兩次更新的間隔」等速走過去 */
  function aim(o, x, z, r, ms) {
    const gap = ms - (o.sT || 0); o.iv = gap > 20 && gap < 200 ? (o.iv || 66) * 0.85 + gap * 0.15 : (o.iv || 66); o.sT = ms;
    o.tx = x; o.tz = z; if (Math.hypot(x - o.x, z - o.z) > 9) { o.x = x; o.z = z; }   // 傳送：直接到位
    o.px = o.x; o.pz = o.z; o.tt = 0; o.v = Math.hypot(o.tx - o.px, o.tz - o.pz) / (o.iv * 1.15 / 1000); return r;
  }
  function jump(o, x, z) { o.x = o.tx = o.px = x; o.z = o.tz = o.pz = z; o.v = 0; o.tt = 1; }
  function step(o, dt) { if (o.px === undefined) return; o.tt = Math.min(1, o.tt + dt * 1000 / (o.iv * 1.15)); o.x = o.px + (o.tx - o.px) * o.tt; o.z = o.pz + (o.tz - o.pz) * o.tt; }
  RR.Smooth = { Drs: Drs, TIER: TIER, aim: aim, jump: jump, step: step };
  if (typeof module !== 'undefined') module.exports = RR.Smooth;
})();
