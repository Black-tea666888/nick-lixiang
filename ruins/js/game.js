/* 畫面與操作：3D 場景、本機玩家移動、其他玩家／怪物的顯示、HUD、近距離語音音量 */
(function () {
'use strict';
const RR = window.RR, W = RR.World, Sfx = RR.Sfx, Voice = RR.Voice;
const CS = W.CS, WH = W.WH;
const FOG_K = 0.6;   // 整體霧量（原本太濃，前方看不清楚）
const $ = function (id) { return document.getElementById(id); };
const COLORS = [0xffb84a, 0x6ecbff, 0xc79bff, 0xff7eb6];
const CSSCOL = ['#ffb84a', '#6ecbff', '#c79bff', '#ff7eb6'];

let renderer, scene, camera, torch, canvas, ready = false;
let myId = null, active = false;
const me = { x: W.VAN[0], z: W.VAN[1], yaw: -Math.PI * 0.75, pitch: 0, stam: 1, tired: false, walkT: 0, running: false, alive: true, bagN: 0, hp: 100 };
let atkT = 0, swingT = 0, pipe = null, hurtFlash = 0;
const view = { phase: 'lobby', day: 1, money: 0, quota: 0, time: 0, players: new Map(), monsters: [], items: [] };
// 角色屬性：0 回收員 1 機器人 2 太空人 3 貓貓 4 南瓜頭 5 紙箱人
const CHAR_SPEED = [1, 1, 1.05, 1.10, 1, 1, 0.97, 1];
const COSTUME_COL = [null, 0x566b3a, 0x39e8ff, 0xffd24a, 0x1d2027, 0xf2f4f8];   // 服裝顏色（0 = 隊伍色）
const FX_COL = [0xfff1b0, 0x6ad8ff, 0xff7eb6, 0xb98cff, 0xff5a2a, 0xdfe8ff, 0x7dffb0, 0x4fa8ff];                          // 彈道特效顏色
function myEq(k) { const pm = view.players.get(myId); return !!(pm && pm.eq && pm.eq.indexOf(k) >= 0); }
function myGem(i) { const pm = view.players.get(myId); return pm && pm.gems ? pm.gems[i] | 0 : 0; }
/* 血條：受傷時白色殘影延遲退去；血少於 30% 閃紅（看 hpBar 寬度變化自動處理，所有改血量的地方都適用） */
(function () {
  const bar = document.getElementById('hpBar'), lag = document.getElementById('hpLag'), box = document.getElementById('hp');
  if (!bar || !lag || !window.MutationObserver) return;
  let last = 100;
  new MutationObserver(function () {
    const v = parseFloat(bar.style.width); if (isNaN(v)) return;
    if (v >= last) { lag.style.transition = 'none'; lag.style.width = v + '%'; void lag.offsetWidth; lag.style.transition = ''; }
    else { lag.style.width = v + '%'; box.classList.remove('hit'); void box.offsetWidth; box.classList.add('hit'); }
    box.classList.toggle('low', v > 0 && v < 30);
    last = v;
  }).observe(bar, { attributes: true, attributeFilter: ['style'] });
})();
function hpPct() { return Math.max(0, Math.min(100, me.hp / ((myEq(4) ? 130 : 100) + (view.hpUp || 0) + (myPet() === 8 ? 15 : 0)) * 100)) + '%'; }
function myPet() { const pm = view.players.get(myId); return pm && pm.pet ? pm.pet : 0; }
// 背包容量：基礎 3 格 + 背包等級（每 10 等 +1，最多 +10）+ 大背包配件 + 推車
function myBt() { const pm = view.players.get(myId); return pm && pm.bt ? pm.bt | 0 : 0; }
function myCap() { const pm = view.players.get(myId); return W.BAG_MAX + (pm && pm.bt ? pm.bt | 0 : 0) + (myEq(2) ? 1 : 0) + (me.riding ? 2 : 0); }
function myC() { const pm = view.players.get(myId); return pm && pm.c ? pm.c : 0; }
// 藍色（冰）怪物附近：減速
function iceNear() {
  for (let i = 1; i < view.monsters.length; i += 4) {
    const m = view.monsters[i];
    if (m.group.visible && Math.hypot(m.x - me.x, m.z - me.z) < 4) return true;
  }
  return false;
}
// 太空人月光波：淡藍光環向外擴散
function showMoon(x, z) {
  const r = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.9, 48), new THREE.MeshBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  r.rotation.x = -Math.PI / 2; r.position.set(x, 0.1, z); scene.add(r);
  let t = 0;
  const id = setInterval(function () {
    t += 0.05; const s = 1 + t * 12; r.scale.set(s, s, s); r.material.opacity = Math.max(0, 0.9 - t * 1.5);
    if (t >= 0.6) { clearInterval(id); scene.remove(r); }
  }, 50);
  Sfx.tone(880, 0.5, 'sine', 0.1, 440);
}
// 煙霧彈：地上一個冒煙的罐子，煙團（柔邊雲朵貼圖）一顆顆冒出、擴散、往上飄，約 7 秒後散掉
function showCloud(x, z) {
  const g = new THREE.Group(), puffs = [], tex = getPuffTex();
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.22, 10), new THREE.MeshLambertMaterial({ color: 0x4a5a3a }));
  can.position.set(0, 0.11, 0); can.rotation.z = Math.PI / 2; g.add(can);
  const N = 26;
  for (let i = 0; i < N; i++) {
    const shade = 0.56 + Math.random() * 0.14, sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(shade, shade, shade), transparent: true, opacity: 0, depthWrite: false, fog: false }));
    const a = Math.random() * 6.283, r = 0.4 + Math.random() * 1.6;
    sp.userData = { born: i * 0.06 + Math.random() * 0.1, x: Math.cos(a) * r, z: Math.sin(a) * r, dx: Math.cos(a), dz: Math.sin(a), y: 0.3 + Math.random() * 1.5, s: 1.6 + Math.random() * 1.4, rise: 0.06 + Math.random() * 0.1, spin: (Math.random() - 0.5) * 0.5, peak: 0.6 + Math.random() * 0.25 };
    sp.position.set(0, 0.2, 0); sp.scale.setScalar(0.1); g.add(sp); puffs.push(sp);
  }
  g.position.set(x, 0, z); scene.add(g);
  const t0 = Date.now(); let last = t0;
  const id = setInterval(function () {
    const now = Date.now(), t = (now - t0) / 1000, dt = (now - last) / 1000; last = now;
    puffs.forEach(function (sp) {
      const u = sp.userData, a = t - u.born; if (a < 0) return;
      const grow = Math.min(1, a / 1.2), ease = 1 - Math.pow(1 - grow, 3);
      const drift = a * 0.22;   // 慢慢往外散開
      sp.position.set(u.x * ease + u.dx * drift, 0.2 + (u.y - 0.2) * ease + a * u.rise, u.z * ease + u.dz * drift);
      sp.scale.setScalar(0.3 + u.s * ease + a * 0.22);
      sp.material.rotation += u.spin * dt;
      sp.material.opacity = (a < 0.4 ? a / 0.4 : t > 6 ? Math.max(0, (8.5 - t) / 2.5) : 1) * u.peak;
    });
    if (t >= 8.5) { clearInterval(id); scene.remove(g); can.geometry.dispose(); can.material.dispose(); puffs.forEach(function (sp) { sp.material.dispose(); }); }
  }, 30);
  Sfx.noise(0.5, 0.14); setTimeout(function () { Sfx.noise(1.6, 0.05); }, 200);   // 噗一聲＋嘶嘶聲
}
function trySmoke() {
  if (!canControl()) return;
  const left = Math.ceil((smEnd - Date.now()) / 1000);
  if (left > 0) { nudge('smoke'); return; }
  smQ = true;
}
// 小遊戲獨立頁面：先選小遊戲，再進圈圈叉叉棋盤
let miniInPlay = false, skEnd = 0, smEnd = 0;
function miniShowList(on) { if (RR.Mini) RR.Mini.showBox(on ? 'miniList' : 'miniTTBox'); else { $('miniList').classList.toggle('hide', !on); $('miniTTBox').classList.toggle('hide', on); } }
function openMini() {
  miniInPlay = canControl();
  miniShowList(true);
  $('scrMini').classList.remove('hide');
  try { if (document.exitPointerLock) document.exitPointerLock(); } catch (err) {}
}
function closeMini() { $('scrMini').classList.add('hide'); miniInPlay = false; if (RR.Mini) RR.Mini.stop(); }
function initMini() {
  const grid = $('ttGrid');
  for (let i = 0; i < 9; i++) {
    const b = document.createElement('button'); b.type = 'button';
    b.addEventListener('click', function () { if (canControl()) ttQ = i; });
    grid.appendChild(b);
  }
  $('miniBtn').addEventListener('click', openMini);
  $('miniClose').addEventListener('click', closeMini);
  $('miniBack').addEventListener('click', function () { miniShowList(true); });
  $('miniTT').addEventListener('click', function () {
    if (!canControl()) { RR.UI.say('隊伍圈圈叉叉要在遊戲中和隊友玩：開始遊戲後按右上角「小遊戲」（電腦按 G）。想現在玩可以選「圈圈叉叉」和電腦下。'); return; }
    miniShowList(false);
  });
}
// 技能：冷卻中按下會提示剩餘秒數
function trySkill() {
  if (!canControl()) return;
  const left = Math.ceil((skEnd - Date.now()) / 1000);
  if (left > 0) { nudge('skill'); return; }
  skQ = true;
}
/** 冷卻中：圖示變淡，上面疊倒數秒數 */
function cdNum(id, left) {
  const el = $(id); if (!el) return;
  let n = el.querySelector('.cdNum'); if (!n) { n = document.createElement('b'); n.className = 'cdNum'; el.appendChild(n); }
  const t = left > 0 ? String(left) : ''; if (n.textContent !== t) { n.textContent = t; el.classList.toggle('cd', left > 0); }
}
/** 技能提示：自動跳出技能名稱與效果，技能鍵閃一下 */
function skillHint(head) {
  const t = RR.Game.skillText ? RR.Game.skillText() : ''; if (!t) return;
  const b = $('skill'); if (b) { b.classList.remove('ready'); void b.offsetWidth; b.classList.add('ready'); setTimeout(function () { b.classList.remove('ready'); }, 2100); }
}
/* 陀螺儀瞄準：轉動手機時把轉速加到視角（依直式／橫式換軸） */
let gyroOn = false, gyroT = 0;
function gyroSet(on) {
  gyroOn = !!on; try { localStorage.setItem('rr_gyro', on ? '1' : '0'); } catch (e) {}
  if (!on) { gyroUnlock(); return; }
  const D = window.DeviceMotionEvent;
  if (D && typeof D.requestPermission === 'function') D.requestPermission().then(function (r) { if (r !== 'granted') { gyroOn = false; const c = $('setGyro'); if (c) c.checked = false; toast('沒有取得動作感應權限，陀螺儀瞄準已關閉'); } }).catch(function () {});
}
/* 賽車用陀螺儀時鎖住目前的螢幕方向：手機一傾斜，自動旋轉不會把畫面轉向（Android 支援；iPhone 不能鎖，請開方向鎖定） */
let gyroLocked = false;
function gyroLock() {
  if (gyroLocked || !gyroOn || view.mode !== 'race') return;
  gyroLocked = true;
  try { const o = screen.orientation; if (o && o.lock) o.lock(o.type).catch(function () {}); } catch (e) {}
}
function gyroUnlock() {
  if (!gyroLocked) return;
  gyroLocked = false;
  try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) {}
}
window.addEventListener('devicemotion', function (e) {
  const now = performance.now(), dt = Math.min(0.05, (now - (gyroT || now)) / 1000); gyroT = now;
  if (gyroLocked && view.mode !== 'race') gyroUnlock();
  if (!gyroOn || !canControl() || !e.rotationRate || me.inLk) return;
  gyroLock();
  const r = e.rotationRate, D2R = Math.PI / 180, k = 1.1 * (settings.sens || 1) * dt * D2R;
  const ang = (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (window.orientation || 0);
  const b = r.beta || 0, g = r.gamma || 0;
  let dy, dp;
  if (ang === 90) { dy = b; dp = -g; } else if (ang === 270 || ang === -90) { dy = -b; dp = g; } else { dy = g; dp = b; }
  me.yaw += dy * k; me.pitch = Math.max(-1.2, Math.min(1.2, me.pitch + dp * k));
});
function renderTT() {
  const skLeft = Math.ceil((skEnd - Date.now()) / 1000);
  if (renderTT.prevSk > 0 && skLeft <= 0 && canControl()) skillHint('技能好了');
  renderTT.prevSk = skLeft;
  cdNum('skill', skLeft);
  cdNum('smoke', Math.ceil((smEnd - Date.now()) / 1000));
  if ($('scrMini').classList.contains('hide')) return;
  if (miniInPlay && !canControl()) { closeMini(); return; }
  if ($('miniTTBox').classList.contains('hide') || !view.tt) return;
  const t = view.tt, cells = $('ttGrid').children;
  for (let i = 0; i < 9; i++) {
    const c = t[0][i]; cells[i].textContent = c === '.' ? '' : c;
    cells[i].disabled = c !== '.' || t[4] !== null;
  }
  const who = t[4] ? (t[4] === 'win' ? (t[5] + ' 獲勝！6 秒後重新開始') : '平手，6 秒後重新開始') : (t[1] + ' 的回合' + (!t[2] ? '（還沒有人落子）' : !t[3] ? '（等另一位玩家加入）' : ''));
  $('ttSub').textContent = who;
}
// 煙霧干擾：畫面模糊 5 秒
function showSmoke() {
  let el = document.getElementById('smokeFx');
  if (!el) {
    el = document.createElement('div'); el.id = 'smokeFx';
    el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:15;opacity:0;transition:opacity .6s;background:radial-gradient(60% 50% at 20% 30%,rgba(150,152,150,.88),rgba(150,152,150,0) 70%),radial-gradient(55% 45% at 80% 25%,rgba(138,140,138,.85),rgba(138,140,138,0) 70%),radial-gradient(70% 60% at 50% 80%,rgba(146,148,146,.9),rgba(146,148,146,0) 75%),rgba(120,122,120,.5)';
    document.body.appendChild(el);
  }
  el.style.opacity = '1'; clearTimeout(smokeT); smokeT = setTimeout(function () { el.style.opacity = '0'; }, 5000);
  Sfx.noise(0.3, 0.12);
}
// 字幕（畫面中央下方，約 2 秒後淡出）
// 字幕改用提示訊息條（紅色）
function showSub(text) { toast(text, 'warn'); }
const keys = {};
let scopeOn = false;   // 狙擊槍開鏡（Z 或「鏡」鍵）
let smQ = false, skQ = false, smokeT = null, padMesh = null, ttQ = null, trophyMesh = null, boardMesh = null;   // Q 丟煙霧彈（按一下送一次）
const touch = { joyId: null, lookId: null, ox: 0, oy: 0, jx: 0, jy: 0, lx: 0, ly: 0, run: false, runLock: false };
const settings = { sens: 1 };
// 手機改用 Lambert 材質（逐頂點打光），GPU 負擔約少一半，畫面差異很小；電腦維持 Phong
const LITE = ('ontouchstart' in window) || !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
// 即時陰影：高畫質（電腦的標準畫質也開）時，手電筒與陽光會投出真的影子
let SHADOWS = false, dust = null, sunTgt = null;
function shadowWanted() { return quality === 'high' || quality === 'ultra' || (quality === 'mid' && !LITE); }
/** 角色、怪物身上的實心零件會投影（描邊外殼與腳下的圓形陰影除外） */
// 從畫面拿掉時順便釋放模型佔的顯示記憶體；共用的模型下次用到會自動重新上傳
function dropObj(o) { if (!o) return; scene.remove(o); o.traverse(function (q) { if (q.geometry) q.geometry.dispose(); }); }
function castAll(g) { g.traverse(function (o) { if (o.isMesh && !o.material.transparent && o.material.side !== THREE.BackSide) o.castShadow = true; }); }
let glowTex = null;
function getGlowTex() {
  if (glowTex) return glowTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); glowTex = new THREE.CanvasTexture(cv); return glowTex;
}
/** 發光光暈（怪物眼睛）：加色混合的小貼片，暗處特別明顯 */
function glowSprite(col, s) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTex(), color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  sp.scale.set(s, s, 1); return sp;
}
/** 空氣中飄的灰塵：圍著鏡頭的一團小點，慢慢飄，超出範圍就從另一邊繞回來 */
function buildDust() {
  const N = LITE ? 160 : 320, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 16; pos[i * 3 + 1] = Math.random() * 3.4; pos[i * 3 + 2] = (Math.random() - 0.5) * 16; vel[i * 3] = (Math.random() - 0.5) * 0.12; vel[i * 3 + 1] = (Math.random() - 0.5) * 0.05; vel[i * 3 + 2] = (Math.random() - 0.5) * 0.12; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xd8d0b8, map: getGlowTex(), size: 0.03, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false; pts.userData.vel = vel; return pts;
}
/* 賽車的車子：玩家自己的車跟著 me 走，其他車（AI）用主機傳來的位置 */
const RACE_COLS = [0xe0b040, 0x3a8fd9, 0x3fae5a, 0xd9573a];
const RACE_PAINT = [0xe0b040, 0x3a8fd9, 0x3fae5a, 0xd9573a, 0xd94a9a, 0x2ac8c8, 0xf2f2f2, 0x333844, 0xff7a1a, 0x8a5adc];
let raceMyCar = null, raceAiCars = new Map();
// 車款：玩家在賽車選單選（記在 rr_raceCar），電腦車隨機
function raceCarDef(id) { const L = typeof RACE_CARS !== 'undefined' ? RACE_CARS : [{ id: 'kart', spd: 1, acc: 1, turn: 1, armor: 1, oil: 1, mud: 1, col: 0xd9573a }]; return L.find(function (c) { return c.id === id; }) || L[0]; }
function myCar() { let id = 'kart'; try { id = localStorage.getItem('rr_raceCar') || 'kart'; } catch (e) {} return raceCarDef(id); }
// 側面輪廓擠出成車身：pts＝[z, y] 的輪廓點（車頭在 -z），w＝寬、bv＝邊角圓潤程度
function carHull(pts, w, bv) {
  const sh = new THREE.Shape(); pts.forEach(function (q, i) { if (i) sh.lineTo(q[0], q[1]); else sh.moveTo(q[0], q[1]); }); sh.closePath();
  const d = w - bv * 2, g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: bv, bevelSize: bv * 0.7, bevelSegments: 3 });
  g.applyMatrix4(M4(0, 0, 0, 0, -Math.PI / 2)); g.translate(d / 2, 0, 0); return g;
}
function buildRaceCar(col, type) {
  const g = new THREE.Group(), P = [], G = [], PI = Math.PI, D = 0x1a2028, CH = 0xcfd6de, GL = 0x243648, c0 = new THREE.Color(col), DK = c0.clone().multiplyScalar(0.62).getHex(), LT = c0.clone().lerp(new THREE.Color(0xffffff), 0.35).getHex();
  const H = function (pts, w, bv, c, x, y) { P.push([carHull(pts, w, bv), M4(x || 0, y || 0, 0), c]); }, B = function (w, h, d, x, y, z, c, rx, ry, rz) { P.push([new THREE.BoxGeometry(w, h, d), M4(x, y, z, rx, ry, rz), c]); };
  const C = function (r1, r2, h, x, y, z, c, rx, rz, n) { P.push([new THREE.CylinderGeometry(r1, r2, h, n || 16), M4(x, y, z, rx, 0, rz), c]); }, S = function (r, x, y, z, c, sx, sy, sz) { P.push([new THREE.SphereGeometry(r, 18, 13), M4(x, y, z, 0, 0, 0, sx, sy, sz), c]); };
  const rod = function (x1, y1, z1, x2, y2, z2, r, c) { const d = new THREE.Vector3(x2 - x1, y2 - y1, z2 - z1), l = d.length(); P.push([new THREE.CylinderGeometry(r, r, l, 8), new THREE.Matrix4().compose(new THREE.Vector3((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)), c]); };
  const glow = function (geo, m, c) { G.push([geo, m, c]); };
  const wheels = function (list, r, w, rim) { list.forEach(function (p) { const q = p[0] < 0 ? -1 : 1; C(r, r, w, p[0], p[1], p[2], 0x15171a, 0, PI / 2, 24); P.push([new THREE.TorusGeometry(r * 0.9, r * 0.14, 8, 24), M4(p[0] + q * w * 0.42, p[1], p[2], 0, PI / 2), 0x1f2226]); C(r * 0.62, r * 0.62, w * 0.2, p[0] + q * w * 0.44, p[1], p[2], rim || CH, 0, PI / 2, 20);
    for (let k = 0; k < 5; k++) { const a = k / 5 * PI * 2; B(w * 0.22, r * 0.52, r * 0.13, p[0] + q * w * 0.47, p[1] + Math.cos(a) * r * 0.3, p[2] + Math.sin(a) * r * 0.3, D, a); } C(r * 0.14, r * 0.14, w * 0.26, p[0] + q * w * 0.5, p[1], p[2], 0xf2c21b, 0, PI / 2, 8); }); };
  // 車手：賽車服、安全帽（條紋、面罩）、手握方向盤
  const driver = function (y, z) {
    S(0.2, 0, y - 0.26, z + 0.05, DK, 1.05, 1.15, 0.8); S(0.205, 0, y + 0.02, z, 0xf6f7f8, 1, 1.04, 1.08); B(0.09, 0.04, 0.4, 0, y + 0.2, z + 0.01, col); S(0.17, 0, y + 0.01, z - 0.085, 0x141a22, 1.06, 0.56, 0.95); [-1, 1].forEach(function (q) { rod(q * 0.19, y - 0.2, z, q * 0.12, y - 0.26, z - 0.32, 0.055, DK); S(0.055, q * 0.12, y - 0.26, z - 0.34, D); });
    P.push([new THREE.TorusGeometry(0.13, 0.02, 7, 20), M4(0, y - 0.25, z - 0.37, -0.5), D]);
  };
  const lamps = function (x, y, z, r, back, bz, by) { [-1, 1].forEach(function (q) { glow(new THREE.SphereGeometry(r, 12, 9), M4(q * x, y, z, 0, 0, 0, 1.2, 0.8, 0.5), 0xfff2c0); if (back) glow(new THREE.BoxGeometry(r * 2.6, r * 0.9, 0.03), M4(q * x, by == null ? y : by, bz), 0xff3326); }); };
  if (type === 'f1') {                                   // 方程式：細長車鼻、側箱、前後大翼、護頭環
    H([[-1.62, 0.2], [-1.6, 0.27], [-0.75, 0.46], [-0.2, 0.52], [0.25, 0.5], [0.35, 0.78], [0.55, 0.8], [1.15, 0.42], [1.2, 0.2]], 0.5, 0.07, col); H([[-0.35, 0.18], [-0.3, 0.42], [0.1, 0.46], [0.95, 0.3], [1.0, 0.18]], 1.12, 0.09, col); B(1.2, 0.035, 2.0, 0, 0.15, 0.1, D); [-1, 1].forEach(function (q) { B(0.02, 0.16, 0.24, q * 0.45, 0.33, -0.36, D); B(0.12, 0.02, 0.9, q * 0.12, 0.53, -0.72, 0xffffff, 0.23); });
    B(1.42, 0.03, 0.24, 0, 0.16, -1.62, col, 0.12); B(1.36, 0.03, 0.16, 0, 0.24, -1.52, 0xffffff, 0.3); B(1.2, 0.035, 0.3, 0, 0.98, 1.12, col, -0.16); B(1.2, 0.03, 0.18, 0, 1.08, 1.22, 0xffffff, -0.4); [-1, 1].forEach(function (q) { B(0.03, 0.22, 0.42, q * 0.71, 0.22, -1.58, DK); B(0.03, 0.46, 0.44, q * 0.6, 0.88, 1.16, DK); [-0.85, 0.85].forEach(function (z) { rod(q * 0.2, 0.36, z, q * 0.62, 0.3, z + 0.08, 0.018, D); rod(q * 0.2, 0.26, z, q * 0.62, 0.28, z - 0.08, 0.018, D); }); }); B(0.06, 0.5, 0.2, 0, 0.66, 1.1, D);
    P.push([new THREE.TorusGeometry(0.25, 0.028, 8, 22, PI), M4(0, 0.76, 0.04, PI / 2, 0, PI), D]); rod(0, 0.78, -0.2, 0, 0.5, -0.32, 0.024, D); glow(new THREE.BoxGeometry(0.1, 0.12, 0.03), M4(0, 0.3, 1.24), 0xff3326); driver(0.68, 0.06); wheels([[-0.68, 0.3, -0.88], [0.68, 0.3, -0.88], [-0.7, 0.33, 0.85], [0.7, 0.33, 0.85]], 0.31, 0.3);
  } else if (type === 'buggy') {                         // 越野車：高底盤、大輪子、防滾籠、備胎
    H([[-1.08, 0.5], [-1.05, 0.66], [-0.35, 0.86], [-0.3, 0.7], [0.45, 0.7], [0.5, 0.88], [0.98, 0.84], [1.02, 0.5]], 0.92, 0.08, col); B(0.8, 0.12, 2.0, 0, 0.45, 0, D); B(0.94, 0.12, 0.1, 0, 0.5, -1.2, D); rod(-0.4, 0.72, -1.2, 0.4, 0.72, -1.2, 0.035, CH); [-1, 1].forEach(function (q) { rod(q * 0.4, 0.5, -1.2, q * 0.4, 0.72, -1.2, 0.035, CH); B(0.14, 0.02, 0.62, q * 0.22, 0.79, -0.72, 0xffffff, 0.28); });
    [-1, 1].forEach(function (q) { rod(q * 0.42, 0.82, -0.36, q * 0.38, 1.5, -0.12, 0.034, D); rod(q * 0.38, 1.5, -0.12, q * 0.38, 1.5, 0.5, 0.034, D); rod(q * 0.38, 1.5, 0.5, q * 0.42, 0.84, 0.92, 0.034, D); rod(q * 0.38, 1.5, 0.5, q * 0.4, 0.74, 0.42, 0.03, D); [-0.68, 0.68].forEach(function (z) { rod(q * 0.34, 0.72, z, q * 0.6, 0.44, z, 0.045, 0xf2c21b); }); }); [-0.12, 0.5].forEach(function (z) { rod(-0.38, 1.5, z, 0.38, 1.5, z, 0.034, D); });
    for (let k = -1; k < 2; k++) { C(0.07, 0.06, 0.07, k * 0.22, 1.57, -0.12, D, PI / 2); glow(new THREE.CircleGeometry(0.056, 14), M4(k * 0.22, 1.57, -0.16, 0, PI), 0xfff2c0); } C(0.27, 0.27, 0.16, 0, 1.0, 0.94, 0x15171a, 1.2, 0, 22); C(0.14, 0.14, 0.17, 0, 1.0, 0.94, CH, 1.2); lamps(0.34, 0.66, -1.1, 0.075, true, 1.06, 0.68); driver(1.02, 0.18); wheels([[-0.7, 0.43, -0.7], [0.7, 0.43, -0.7], [-0.7, 0.43, 0.7], [0.7, 0.43, 0.7]], 0.43, 0.34, 0xf2c21b);
  } else if (type === 'muscle') {                        // 肌肉車：長引擎蓋、斜背車頂、進氣口、雙排氣
    H([[-1.22, 0.24], [-1.24, 0.5], [-1.15, 0.6], [-0.3, 0.66], [0.75, 0.68], [1.16, 0.66], [1.2, 0.3], [1.1, 0.24]], 1.3, 0.1, col); H([[-0.36, 0.66], [0.0, 1.0], [0.42, 1.02], [0.95, 0.68]], 1.06, 0.07, GL); H([[-0.02, 0.98], [0.04, 1.05], [0.4, 1.06], [0.46, 1.0]], 1.02, 0.05, col); [-1, 1].forEach(function (q) { B(0.17, 0.02, 0.86, q * 0.17, 0.715, -0.72, 0xffffff, 0.05); B(0.17, 0.02, 0.44, q * 0.17, 1.1, 0.22, 0xffffff); B(0.17, 0.02, 0.3, q * 0.17, 0.765, 1.0, 0xffffff); rod(q * 0.5, 0.7, -0.3, q * 0.46, 1.0, 0.0, 0.03, col); rod(q * 0.46, 1.02, 0.42, q * 0.5, 0.72, 0.9, 0.05, col); C(0.07, 0.07, 0.22, q * 0.36, 0.26, 1.24, CH, PI / 2); C(0.05, 0.05, 0.225, q * 0.36, 0.26, 1.24, D, PI / 2); B(0.06, 0.1, 0.12, q * 0.68, 0.76, -0.2, col); });
    B(0.36, 0.13, 0.42, 0, 0.77, -0.62, D); B(0.3, 0.06, 0.02, 0, 0.79, -0.835, CH); B(0.96, 0.17, 0.05, 0, 0.44, -1.275, D); for (let k = -3; k < 4; k++) B(0.02, 0.15, 0.06, k * 0.12, 0.44, -1.278, CH); B(1.24, 0.09, 0.1, 0, 0.27, -1.27, CH); B(1.24, 0.04, 0.24, 0, 0.88, 1.12, DK, -0.12); [-0.45, 0.45].forEach(function (x) { B(0.05, 0.14, 0.1, x, 0.79, 1.12, DK); }); lamps(0.5, 0.47, -1.29, 0.085, true, 1.28, 0.54); wheels([[-0.66, 0.32, -0.76], [0.66, 0.32, -0.76], [-0.67, 0.34, 0.72], [0.67, 0.34, 0.72]], 0.34, 0.3);
  } else if (type === 'hover') {                         // 磁浮車：流線水滴車身、玻璃艙、側翼、發光懸浮環
    P.push([new THREE.SphereGeometry(0.75, 30, 20), M4(0, 0.6, 0, 0, 0, 0, 0.82, 0.36, 1.6), col]); P.push([new THREE.SphereGeometry(0.7, 26, 16), M4(0, 0.5, 0.05, 0, 0, 0, 0.98, 0.24, 1.5), D]); P.push([new THREE.SphereGeometry(0.4, 24, 16), M4(0, 0.78, -0.08, 0, 0, 0, 0.86, 0.62, 1.5), 0x8fe4ff]); B(0.1, 0.02, 0.9, 0, 0.865, 0.72, 0xffffff, 0.16);
    [-1, 1].forEach(function (q) { P.push([carHull([[-0.1, 0], [0.55, 0.42], [0.8, 0.42], [0.62, 0]], 0.1, 0.03), M4(q * 0.62, 0.55, 0.35, 0, 0, -q * 0.35), LT]); C(0.17, 0.2, 0.7, q * 0.62, 0.5, 0.55, D, PI / 2); glow(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 18), M4(q * 0.62, 0.5, 0.915, PI / 2), 0x7fe6ff); glow(new THREE.BoxGeometry(0.03, 0.03, 1.5), M4(q * 0.63, 0.56, -0.15), 0x7fe6ff); }); lamps(0.3, 0.6, -1.12, 0.06, false);
    const gl = part(new THREE.TorusGeometry(0.62, 0.1, 10, 36), new THREE.MeshBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0.7, fog: false }), 0, 0.2, 0); gl.rotation.x = PI / 2; gl.scale.y = 1.55; g.add(gl); g.userData.glow = gl;
  } else {                                               // 卡丁車：低底盤、側箱、露出的引擎、尾翼
    H([[-1.3, 0.2], [-1.28, 0.32], [-0.75, 0.5], [-0.35, 0.44], [-0.3, 0.3], [0.9, 0.3], [0.95, 0.2]], 0.7, 0.07, col); B(1.0, 0.06, 1.9, 0, 0.2, 0, D); [-1, 1].forEach(function (q) { P.push([carHull([[-0.4, 0.2], [-0.32, 0.42], [0.4, 0.44], [0.5, 0.2]], 0.26, 0.06), M4(q * 0.46, 0, 0), col]); B(0.2, 0.012, 0.6, q * 0.46, 0.49, 0.04, 0xffffff); rod(q * 0.46, 0.3, -1.12, q * 0.2, 0.3, -1.3, 0.03, CH); B(0.05, 0.42, 0.12, q * 0.42, 0.72, 0.98, D); });
    rod(-0.46, 0.3, -1.12, 0.46, 0.3, -1.12, 0.035, CH); B(0.34, 0.02, 0.34, 0, 0.53, -0.78, 0xffffff, 0.33); H([[0.3, 0.3], [0.38, 0.86], [0.52, 0.88], [0.5, 0.3]], 0.52, 0.05, D); B(0.44, 0.26, 0.3, 0, 0.44, 0.74, 0x59636d); for (let k = 0; k < 4; k++) B(0.47, 0.02, 0.33, 0, 0.36 + k * 0.06, 0.74, CH); C(0.05, 0.05, 0.34, 0.3, 0.42, 0.92, CH, PI / 2); B(1.16, 0.05, 0.3, 0, 0.95, 1.0, col, -0.15); B(1.16, 0.04, 0.12, 0, 1.01, 1.12, 0xffffff, -0.4); [-1, 1].forEach(function (q) { B(0.03, 0.2, 0.36, q * 0.58, 0.96, 1.03, DK); });
    lamps(0.2, 0.36, -1.27, 0.05, true, 1.0, 0.32); driver(0.84, 0.12); wheels([[-0.62, 0.28, -0.74], [0.62, 0.28, -0.74], [-0.64, 0.3, 0.66], [0.64, 0.3, 0.66]], 0.29, 0.27);
  }
  g.add(new THREE.Mesh(mergeGeos(P), litMat({ vertexColors: true, shininess: 85, specular: 0x777777, emissive: 0x101010 }))); if (G.length) g.add(new THREE.Mesh(mergeGeos(G), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
  castAll(g); if (type !== 'hover') addShadow(g, 0.95);
  // 加速火焰（噴射時才顯示）
  const flame = part(new THREE.ConeGeometry(0.32, 1.3, 10), new THREE.MeshBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0.8, depthWrite: false, fog: false }), 0, 0.4, 1.7);
  flame.rotation.x = Math.PI / 2; flame.visible = false; g.add(flame); g.userData.flame = flame;
  g.userData.type = type || 'kart';
  return g;
}
/* 賽車互撞：和 AI 車的距離小於兩車半徑就互相推開；速度夠快時撞掉車況 */
const RACE_CAR_R = 0.9;
function raceCarBump() {
  if (view.mode !== 'race' || !me.alive || me.pauseT > 0) return;
  raceAiCars.forEach(function (m) {
    const dx = me.x - m.position.x, dz = me.z - m.position.z, d = Math.hypot(dx, dz);
    if (d >= RACE_CAR_R || d < 1e-6) return;
    const push = RACE_CAR_R - d, nx = me.x + dx / d * push, nz = me.z + dz / d * push;
    if (!W.blocked(nx, nz, 0.42)) { me.x = nx; me.z = nz; }
    const hit = Math.abs(me.spd || 0);
    me.spd *= 0.5;
    if (hit < 3 || (me.hitCd || 0) > 0) return;
    me.hitCd = 0.3; me.hitFlash = 0.3;
    me.hp = Math.max(0, (me.hp == null ? 100 : me.hp) - Math.min(12, hit * 0.8) * myCar().armor);
    Sfx.noise(0.06, 0.08);
    if (me.hp <= 0) raceExplode();
  });
}
function syncRaceAi(list) {
  const seen = new Set();
  list.forEach(function (a, i) {
    seen.add(a[0]);
    let m = raceAiCars.get(a[0]);
    if (!m) { const L = typeof RACE_CARS !== 'undefined' ? RACE_CARS : [{ id: 'kart' }], t = L[Math.floor(Math.random() * L.length)].id; m = buildRaceCar(RACE_PAINT[Math.floor(Math.random() * RACE_PAINT.length)], t); scene.add(m); raceAiCars.set(a[0], m); }
    m.visible = true; m.position.set(a[1], 0, a[2]); m.rotation.y = a[3];
  });
  raceAiCars.forEach(function (m, id) { if (!seen.has(id)) { scene.remove(m); raceAiCars.delete(id); } });
}
function clearRaceAi() { raceAiCars.forEach(function (m) { scene.remove(m); }); raceAiCars.clear(); }
/* 賽車賽道：在地面畫出該場地的賽道路線（BFS 貼著通道走），並在起點畫白色終點線 */
let raceTrackMesh = null;
/** 靜態網格合併：同一個材質的小網格（路面、路緣、虛線…）合成一個，大幅減少 draw call（手機上很有感） */
function mergeStatic(g, skip) {
  g.updateMatrixWorld(true);
  const buckets = new Map();
  g.children.slice().forEach(function (m) {
    if (!m.isMesh || (skip && skip.has(m)) || !m.geometry.attributes.position) return;
    const k = m.material.uuid; if (!buckets.has(k)) buckets.set(k, { mat: m.material, list: [] }); buckets.get(k).list.push(m);
  });
  buckets.forEach(function (b) {
    if (b.list.length < 2) return;
    const geos = b.list.map(function (m) { const q = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); q.applyMatrix4(m.matrix); return q; });
    const names = ['position', 'normal', 'uv'].filter(function (nm) { return geos.every(function (q) { return q.attributes[nm]; }); });
    const out = new THREE.BufferGeometry();
    names.forEach(function (nm) {
      const sz = geos[0].attributes[nm].itemSize; let n = 0; geos.forEach(function (q) { n += q.attributes[nm].count; });
      const arr = new Float32Array(n * sz); let o = 0;
      geos.forEach(function (q) { arr.set(q.attributes[nm].array, o); o += q.attributes[nm].array.length; });
      out.setAttribute(nm, new THREE.BufferAttribute(arr, sz));
    });
    out.computeBoundingSphere();
    geos.forEach(function (q) { q.dispose(); });
    b.list.forEach(function (m) { g.remove(m); m.geometry.dispose(); });
    g.add(new THREE.Mesh(out, b.mat));
  });
}
function buildRaceTrack(map) {
  if (raceTrackMesh) { scene.remove(raceTrackMesh); raceTrackMesh.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); raceTrackMesh = null; }
  // MAPS、bfs、center 都在 sim.js 的 W 裡（game.js 讀不到 sim.js 的區域變數）
  const MP = W.MAPS;
  if (map < 0 || !MP || !MP[map]) return;
  const tr = MP[map].track || (typeof RACE_TRACKS !== 'undefined' && RACE_TRACKS[map]) || [[1, 1]];
  const cells = tr.map(function (q) { return [q[1], q[0]]; }), pts = [];
  for (let i = 0; i < cells.length; i++) {
    const a = cells[i], b = cells[(i + 1) % cells.length], path = W.bfs(a[0], a[1], b[0], b[1]) || [a];
    path.slice(0, -1).forEach(function (c) { pts.push(W.center(c[0], c[1])); });
  }
  if (pts.length < 2) return;
  const g = new THREE.Group();
  // 路面加寬（6.5 公尺，佔滿大部分場地）＋柏油紋理；路以外鋪草地，一看就知道哪裡是出界
  const RW = RACE_RW;
  const texOf = function (base, spots, n) { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, 128, 128); for (let i = 0; i < n; i++) { x.fillStyle = spots[i % spots.length]; x.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 2, 1 + Math.random() * 2); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const aTex = texOf('#3a3d44', ['#2f3238', '#474b53', '#55595f', '#33363c'], 1400); aTex.repeat.set(2, 2);
  const asphalt = new THREE.MeshBasicMaterial({ map: aTex, fog: false });
  { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; pts.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); });
    const GW = x1 - x0 + 40, GH = z1 - z0 + 40, gTex = texOf('#3f6b34', ['#35602c', '#4a7a3c', '#2e5426', '#558744'], 2600); gTex.repeat.set(GW / 6, GH / 6);
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(GW, GH), new THREE.MeshBasicMaterial({ map: gTex, fog: false })); grass.rotation.x = -Math.PI / 2; grass.position.set((x0 + x1) / 2, 0.012, (z0 + z1) / 2); g.add(grass); }
  const curbR = new THREE.MeshBasicMaterial({ color: 0xd8342c, fog: false }), curbW = new THREE.MeshBasicMaterial({ color: 0xf2f2f2, fog: false });
  const dash = new THREE.MeshBasicMaterial({ color: 0xf7e9a8, fog: false });
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
    if (L < 0.01) continue;
    const rot = new THREE.Euler(-Math.PI / 2, Math.atan2(-dx, -dz), 0, 'YXZ');
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, nx = -dz / L, nz = dx / L;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(RW, L + 0.2), asphalt);
    road.rotation.copy(rot); road.position.set(mx, 0.03, mz); g.add(road);
    // 路緣：左右兩側紅白交替
    [-1, 1].forEach(function (side) {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(0.4, L + 0.2), (i % 2 === 0) ? curbR : curbW);
      c.rotation.copy(rot); c.position.set(mx + nx * (RW / 2 + 0.1) * side, 0.035, mz + nz * (RW / 2 + 0.1) * side); g.add(c);
    });
    // 中線：虛線
    if (i % 4 < 2) {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(0.16, L * 0.8), dash);
      d.rotation.copy(rot); d.position.set(mx, 0.04, mz); g.add(d);
    }
  }
  // 轉角補一塊方形路面，避免兩段直線之間露出地板
  pts.forEach(function (p) { const c = new THREE.Mesh(new THREE.CircleGeometry(RW / 2, 20), asphalt); c.rotation.x = -Math.PI / 2; c.position.set(p[0], 0.028, p[1]); g.add(c); });
  raceSegs = pts.slice();
  // 終點格子旗
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 16;
  const cx = cv.getContext('2d');
  for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) { cx.fillStyle = (x + y) % 2 ? '#111' : '#fff'; cx.fillRect(x * 8, y * 8, 8, 8); }
  const chk = new THREE.CanvasTexture(cv);
  // 終點線：和判定一樣放在起點後第一段直線上，整條路寬的格子線＋終點拱門
  const FI = pts.length > 6 ? 2 : 0, f0 = pts[FI], f1 = pts[(FI + 1) % pts.length], fyaw = Math.atan2(-(f1[0] - f0[0]), -(f1[1] - f0[1]));
  chk.wrapS = THREE.RepeatWrapping; chk.repeat.set(RW / 2.6, 1);
  const fin = new THREE.Mesh(new THREE.PlaneGeometry(RW, 1.0), new THREE.MeshBasicMaterial({ map: chk, fog: false }));
  fin.rotation.set(-Math.PI / 2, fyaw, 0, 'YXZ'); fin.position.set(f0[0], 0.05, f0[1]); g.add(fin);
  { const gate = new THREE.Group(), post = new THREE.MeshLambertMaterial({ color: 0xdfe4ea }), ban = new THREE.MeshBasicMaterial({ map: chk, side: THREE.DoubleSide, fog: false });
    [-1, 1].forEach(function (sd) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.35, 4.2, 0.35), post); m.position.set(sd * (RW / 2 + 0.5), 2.1, 0); gate.add(m); });
    const b = new THREE.Mesh(new THREE.PlaneGeometry(RW + 1.4, 0.9), ban); b.position.set(0, 3.9, 0); gate.add(b);
    gate.position.set(f0[0], 0, f0[1]); gate.rotation.y = fyaw; g.add(gate); raceFinMesh = gate; }
  // 彈跳台：沿路線隔一段放一個；靠牆的那幾個是近道（跳過牆），顏色跟地板很像，不容易發現
  raceRamps = [];
  const rampSc = new THREE.MeshBasicMaterial({ color: 0x6b6257, fog: false }), rampN = new THREE.MeshBasicMaterial({ color: 0xff8a3a, fog: false });
  for (let i = 9, k = 0; i < pts.length - 2; i += 14, k++) {
    const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz) || 1;
    const cell = [Math.floor(p[0] / CS), Math.floor(p[1] / CS)];
    const nearWall = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(function (d) { return W.isWall(cell[0] + d[0], cell[1] + d[1]); });
    const sc = nearWall && k % 2 === 0;
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 1.4), sc ? rampSc : rampN);
    m.position.set(p[0], 0.07, p[1]); m.rotation.y = Math.atan2(-dx, -dz); g.add(m);
    raceRamps.push({ x: p[0], z: p[1], dx: dx / L, dz: dz / L, sc: sc, t: 0 });
  }
  // 道具箱：沿路線每隔一段放一個，拿到後 4 秒重生
  raceBoxes = [];
  // 道具箱：每組一整排橫跨路面（像卡丁車遊戲），哪一線都吃得到
  const boxTex = (function () { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 64, 64); gr.addColorStop(0, '#ffe066'); gr.addColorStop(1, '#ff9f1a'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#fff'; x.lineWidth = 4; x.strokeRect(4, 4, 56, 56); x.fillStyle = '#fff'; x.font = 'bold 40px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', 32, 35); return new THREE.CanvasTexture(c); })();
  const boxMat = new THREE.MeshBasicMaterial({ map: boxTex, transparent: true, opacity: 0.95 });
  for (let i = 5; i < pts.length; i += 10) {
    const p = pts[i], q = pts[(i + 1) % pts.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / L, nz = (q[0] - p[0]) / L;
    [-1, 0, 1].forEach(function (k) { const x = p[0] + nx * k * RW * 0.32, z = p[1] + nz * k * RW * 0.32, m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), boxMat); m.position.set(x, 0.95, z); g.add(m); raceBoxes.push({ x: x, z: z, m: m, on: true, t: 0 }); });
  }
  // 陷阱與機關：每張賽道依地圖編號固定擺放（大家看到的一樣），每張的種類組合不同
  raceHaz = [];
  const skipMerge = new Set(raceBoxes.map(function (b) { return b.m; }));
  { let rs = (map * 7919 + 104729) % 2147483647; const rnd = function () { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
    const kinds = ['oil', 'spike', 'pad', 'mud', 'sweep'], busy = raceRamps.map(function (r) { return [r.x, r.z]; }).concat(raceBoxes.map(function (b) { return [b.x, b.z]; }));
    const oilM = new THREE.MeshBasicMaterial({ color: 0x0d0c10, fog: false }), sheenM = new THREE.MeshBasicMaterial({ color: 0x6a4cff, transparent: true, opacity: 0.35, fog: false });
    const mudM = new THREE.MeshBasicMaterial({ color: 0x5a3a1e, fog: false }), mudD = new THREE.MeshBasicMaterial({ color: 0x3e2812, fog: false });
    const spikeBase = new THREE.MeshBasicMaterial({ color: 0xb02a2a, fog: false }), spikeM = new THREE.MeshLambertMaterial({ color: 0xcfd4da });
    const sweepM = new THREE.MeshLambertMaterial({ color: 0xff8a1e }), sweepS = new THREE.MeshBasicMaterial({ color: 0x1a1a1a });
    const padTex = (function () { const c = document.createElement('canvas'); c.width = 32; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#0a3a4a'; x.fillRect(0, 0, 32, 64); x.fillStyle = '#4ff0ff'; for (let k = 0; k < 2; k++) { x.beginPath(); x.moveTo(4, 30 + k * 32); x.lineTo(16, 18 + k * 32); x.lineTo(28, 30 + k * 32); x.lineTo(28, 38 + k * 32); x.lineTo(16, 26 + k * 32); x.lineTo(4, 38 + k * 32); x.closePath(); x.fill(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
    const padM = new THREE.MeshBasicMaterial({ map: padTex, fog: false });
    for (let i = 6 + Math.floor(rnd() * 3); i < pts.length - 2; i += 6 + Math.floor(rnd() * 5)) {
      const p = pts[i], q = pts[(i + 1) % pts.length], dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz) || 1, fx = dx / L, fz = dz / L, nx = -fz, nz = fx;
      if (busy.some(function (b) { return Math.hypot(b[0] - p[0], b[1] - p[1]) < 2.2; })) continue;
      const kind = kinds[Math.floor(rnd() * kinds.length)], yaw = Math.atan2(-dx, -dz), off = (rnd() - 0.5) * RACE_RW * 0.55;
      const h = { kind: kind, x: p[0] + nx * off, z: p[1] + nz * off, fx: fx, fz: fz, nx: nx, nz: nz, cd: 0, ph: rnd() * 6.28, m: null };
      if (kind === 'pad') { h.x = p[0] + nx * off * 0.7; h.z = p[1] + nz * off * 0.7; } else if (kind === 'spike' || kind === 'sweep') { h.x = p[0]; h.z = p[1]; }
      if (kind === 'oil') {
        const m = new THREE.Mesh(new THREE.CircleGeometry(0.85, 18), oilM); m.rotation.x = -Math.PI / 2; m.position.set(h.x, 0.045, h.z); g.add(m);
        const s2 = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.6, 18), sheenM); s2.rotation.x = -Math.PI / 2; s2.position.set(h.x + 0.15, 0.05, h.z - 0.1); g.add(s2); skipMerge.add(s2);
      } else if (kind === 'mud') {
        const m = new THREE.Mesh(new THREE.CircleGeometry(1.1, 18), mudM); m.rotation.x = -Math.PI / 2; m.position.set(h.x, 0.042, h.z); g.add(m);
        for (let k = 0; k < 4; k++) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.18 + rnd() * 0.15, 10), mudD); d.rotation.x = -Math.PI / 2; d.position.set(h.x + (rnd() - 0.5) * 1.2, 0.046, h.z + (rnd() - 0.5) * 1.2); g.add(d); }
      } else if (kind === 'pad') {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.8), padM); m.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ'); m.position.set(h.x, 0.05, h.z); g.add(m); skipMerge.add(m);
      } else if (kind === 'spike') {
        const base = new THREE.Mesh(new THREE.PlaneGeometry(RACE_RW * 0.62, 0.5), spikeBase); base.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ'); base.position.set(h.x, 0.043, h.z); g.add(base);
        const grp = new THREE.Group(); grp.position.set(h.x, 0, h.z); grp.rotation.y = yaw;
        const sw = RACE_RW * 0.62, sn = Math.round(sw / 0.3); for (let k = 0; k < sn; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.32, 6), spikeM); c.position.set(-sw / 2 + 0.15 + k * 0.3, 0.16, 0); grp.add(c); }
        h.x = p[0] + nx * off * 0.6; h.z = p[1] + nz * off * 0.6; grp.position.set(h.x, 0, h.z); base.position.set(h.x, 0.043, h.z);
        g.add(grp); skipMerge.add(grp); h.m = grp;
      } else {
        const grp = new THREE.Group(); grp.rotation.y = yaw;
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.35), sweepM); b.position.y = 0.28; grp.add(b);
        for (let k = 0; k < 3; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.36), sweepS); st.position.set(-0.3 + k * 0.3, 0.28, 0); st.rotation.z = 0.5; grp.add(st); }
        grp.position.set(h.x, 0, h.z); g.add(grp); skipMerge.add(grp); h.m = grp;
      }
      raceHaz.push(h); busy.push([h.x, h.z]);
    }
    raceHaz.padTex = padTex;
  }
  mergeStatic(g, skipMerge);
  raceTrackMesh = g; scene.add(g);
}
let raceBoxes = [], raceUseQ = false, raceRamps = [], raceHaz = [], raceHazT = 0, raceSegs = [], raceFinMesh = null, raceOffT = 0, raceCkT = 0;
const RACE_RW = 6.5;
const RACE_ITEM = { boost: '加速', shield: '護盾' };
// 賽車圓形圖示鍵：k 圖示、pct 外圈存量（0～1）、n 右上角數量
const RACE_IC = {
  none: '<rect x="4.5" y="7" width="15" height="12.5" rx="2"/><path d="M4.5 11.5h15M12 7v12.5M12 7c-4 0-5-4-2.5-4S12 7 12 7s0-4 2.5-4S16 7 12 7z"/>',
  boost: '<path d="M5 6l6 6-6 6M12 6l6 6-6 6"/>',
  shield: '<path d="M12 3l7 2.5v6c0 4.5-3 7.5-7 9.5-4-2-7-5-7-9.5v-6z"/>',
  nitro: '<path d="M12 3c1 4 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.5 1 2 1.8 2.2C10.5 9 10.5 6 12 3z"/>',
  reset: '<path d="M5 12a7 7 0 1 0 2.3-5.2M5 4v4h4"/>',
  gas: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-6"/><path d="M7 17h.01M17 17h.01"/>'
};
function raceBtn(el, k, pct, n) {
  if (el.dataset.ic !== k) { el.dataset.ic = k; el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + RACE_IC[k] + '</svg><b></b>'; }
  const v = Math.round((pct || 0) * 100) + '%'; if (el._v !== v) { el._v = v; el.style.setProperty('--v', v); }
  const t = n > 1 ? '×' + n : '', b = el.lastChild; if (b.textContent !== t) b.textContent = t;
}
/* 陷阱判定（只影響自己的車；跳在空中時不會中） */
function raceHit(msg, dmg, slow) {
  if (me.shieldT > 0) { me.shieldT = 0; toast('護盾擋下了！'); Sfx.tone(880, 0.12, 'triangle', 0.06, 1320); return false; }
  me.spd *= slow; me.hitFlash = 0.3; toast(msg);
  if (dmg) { me.hp = Math.max(0, (me.hp == null ? 100 : me.hp) - dmg * myCar().armor); Sfx.noise(0.12, 0.12); if (me.hp <= 0) raceExplode(); }
  return true;
}
/* 出界：離開路面就慢下來；連續 2 秒在路外就自動拉回最近的路面（面向前進方向）。在路上時持續記錄復位點 */
function raceNearest() {
  let best = 1e9, bi = 0, bx = 0, bz = 0;
  for (let i = 0; i < raceSegs.length; i++) {
    const a = raceSegs[i], b = raceSegs[(i + 1) % raceSegs.length], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((me.x - a[0]) * dx + (me.z - a[1]) * dz) / L2)), px = a[0] + dx * t, pz = a[1] + dz * t, d = Math.hypot(me.x - px, me.z - pz);
    if (d < best) { best = d; bi = i; bx = px; bz = pz; }
  }
  return { d: best, i: bi, x: bx, z: bz };
}
function raceTrackCheck(dt) {
  if (!raceSegs.length || !me.alive || me.pauseT > 0 || (view.raceT != null && view.raceT < 0)) { me.offTrack = false; return; }
  const n = raceNearest(), air = me.y > groundAt(me.x, me.z) + 0.15;
  me.offTrack = !air && n.d > RACE_RW / 2 + 0.6;
  if (me.offTrack) {
    raceOffT += dt;
    if (raceOffT > 2) {
      raceOffT = 0; const a = raceSegs[n.i], b = raceSegs[(n.i + 1) % raceSegs.length];
      me.x = n.x; me.z = n.z; me.yaw = Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])); me.spd = 0; me.spinT = 0; me.slideAng = 0; me.drifting = false;
      toast('出界！已拉回賽道'); Sfx.tone(300, 0.2, 'triangle', 0.06, 200);
    }
  } else {
    raceOffT = 0; raceCkT -= dt;
    if (raceCkT <= 0 && n.d < RACE_RW / 2) { raceCkT = 0.5; const a = raceSegs[n.i], b = raceSegs[(n.i + 1) % raceSegs.length]; me.ckX = n.x; me.ckZ = n.z; me.ckYaw = Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])); }
  }
  const ow = document.getElementById('raceOff');
  if (ow) ow.classList.toggle('hide', !me.offTrack);
}
/* 賽車小地圖：右上角畫整條賽道，自己金色、其他車白/紅點，道具箱黃點、陷阱紅叉；10fps 就夠 */
let raceMiniT = 0, raceMiniBg = null, raceMiniK = null;
function raceMiniTick(dt) {
  let cv = document.getElementById('raceMini');
  if (!raceSegs.length) { if (cv) cv.classList.add('hide'); document.body.classList.remove('raceMiniOn'); return; }
  if (!cv) { cv = document.createElement('canvas'); cv.id = 'raceMini'; cv.width = cv.height = 120; document.getElementById('hud').appendChild(cv); }
  cv.classList.remove('hide'); document.body.classList.add('raceMiniOn');
  raceMiniT -= dt; if (raceMiniT > 0) return; raceMiniT = 0.1;
  if (!raceMiniBg || raceMiniBg.src !== raceSegs) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    raceSegs.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); });
    const sc = 100 / Math.max(x1 - x0, z1 - z0, 1), ox = 60 - (x0 + x1) / 2 * sc, oz = 60 - (z0 + z1) / 2 * sc;
    raceMiniK = function (x, z) { return [ox + x * sc, oz + z * sc]; };
    const b = document.createElement('canvas'); b.width = b.height = 120; const c = b.getContext('2d');
    c.lineJoin = c.lineCap = 'round';
    [['rgba(0,0,0,.55)', 11], ['#55606e', 7], ['rgba(255,255,255,.25)', 1]].forEach(function (st) {
      c.strokeStyle = st[0]; c.lineWidth = st[1]; c.beginPath();
      raceSegs.forEach(function (q, i) { const k = raceMiniK(q[0], q[1]); if (i) c.lineTo(k[0], k[1]); else c.moveTo(k[0], k[1]); }); c.closePath(); c.stroke();
    });
    const f = raceMiniK(raceSegs[0][0], raceSegs[0][1]); c.fillStyle = '#fff'; c.fillRect(f[0] - 4, f[1] - 1.5, 8, 3);
    raceMiniBg = { c: b, src: raceSegs };
  }
  const x = cv.getContext('2d'); x.clearRect(0, 0, 120, 120); x.drawImage(raceMiniBg.c, 0, 0);
  raceBoxes.forEach(function (bx) { if (!bx.on) return; const k = raceMiniK(bx.x, bx.z); x.fillStyle = '#ffd23c'; x.fillRect(k[0] - 1, k[1] - 1, 2, 2); });
  raceHaz.forEach(function (h) { const k = raceMiniK(h.x, h.z); x.strokeStyle = h.kind === 'pad' ? '#4cf' : '#ff5050'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(k[0] - 2, k[1] - 2); x.lineTo(k[0] + 2, k[1] + 2); x.moveTo(k[0] + 2, k[1] - 2); x.lineTo(k[0] - 2, k[1] + 2); x.stroke(); });
  const dot = function (px, pz, col, r) { const k = raceMiniK(px, pz); x.fillStyle = col; x.beginPath(); x.arc(k[0], k[1], r, 0, 6.3); x.fill(); x.strokeStyle = '#000'; x.lineWidth = 1; x.stroke(); };
  raceAiCars.forEach(function (m) { dot(m.position.x, m.position.z, '#ff6a6a', 2.6); });
  view.players.forEach(function (p) { if (p.id !== myId && p.x != null) dot(p.x, p.z, '#e8f0ff', 2.8); });
  dot(me.x, me.z, '#ffd23c', 3.6);
}
function raceTickHaz(dt) {
  raceHazT += dt;
  if (raceHaz.padTex) raceHaz.padTex.offset.y = (raceHaz.padTex.offset.y - dt * 1.6) % 1;
  const air = me.y > groundAt(me.x, me.z) + 0.15;
  raceHaz.forEach(function (h) {
    if (h.cd > 0) h.cd -= dt;
    let hx = h.x, hz = h.z;
    if (h.kind === 'spike') { h.up = Math.sin(raceHazT * 2.4 + h.ph) > -0.2; h.m.position.y = h.up ? 0 : -0.3; }
    if (h.kind === 'sweep') { const o = Math.sin(raceHazT * 1.9 + h.ph) * RACE_RW * 0.36; hx = h.x + h.nx * o; hz = h.z + h.nz * o; h.m.position.set(hx, 0, hz); }
    if (!me.alive || air || h.cd > 0 || me.pauseT > 0) return;
    const ddx = me.x - hx, ddz = me.z - hz, along = ddx * h.fx + ddz * h.fz, side = ddx * h.nx + ddz * h.nz, dist = Math.hypot(ddx, ddz);
    if (h.kind === 'oil' && dist < 0.85 && myCar().oil > 0) { h.cd = 1.2; if (raceHit('踩到油漬，打滑了！', 0, 0.75)) { me.spinT = 0.9; Sfx.tone(240, 0.3, 'sawtooth', 0.05, 120); } }
    else if (h.kind === 'mud' && dist < 1.1) { me.mudT = 0.12; }
    else if (h.kind === 'pad' && Math.abs(along) < 0.9 && Math.abs(side) < 0.75) { h.cd = 1; me.boostT = Math.max(me.boostT || 0, 1.0); Sfx.tone(700, 0.1, 'triangle', 0.06, 1300); raceFxRestart(document.getElementById('raceStat'), 'raceJump'); }
    else if (h.kind === 'spike' && h.up && Math.abs(along) < 0.32 && Math.abs(side) < RACE_RW * 0.31) { h.cd = 1.2; raceHit('撞上地刺！', 14, 0.3); }
    else if (h.kind === 'sweep' && dist < 0.65) { h.cd = 1; if (raceHit('撞到移動路障！', 10, 0)) { me.spd = -3; } }
  });
}
/* 道具：目前只有「加速」（按 E 或按鈕使用，噴射 1.3 秒）。拿到道具箱就有一個，用掉才會再拿 */
function raceUseItem() {
  if (!me.item) { toast('還沒有道具，去撞黃色道具箱'); return; }
  const it = me.item; me.items = (me.items || []).slice(1); me.item = me.items[0] || null;
  if (it === 'shield') { me.shieldT = 8; toast('護盾開啟：擋下下一個陷阱（8 秒）'); Sfx.tone(600, 0.15, 'triangle', 0.06, 900); return; }
  me.boostT = Math.max(me.boostT || 0, 1.3); Sfx.tone(780, 0.1, 'triangle', 0.06, 1200);
}
function raceTickBoxes(dt) {
  if (!me.alive) return;
  raceBoxes.forEach(function (b) {
    if (!b.on) { b.t -= dt; if (b.t <= 0) { b.on = true; b.m.visible = true; } return; }
    b.m.rotation.y += dt * 1.8; b.m.position.y = 0.95 + Math.sin(raceHazT * 3 + b.x) * 0.12;
    if (me.alive && Math.hypot(me.x - b.x, me.z - b.z) < 1.6 && me.y < groundAt(me.x, me.z) + 1.6) { b.on = false; b.t = 3; b.m.visible = false; me.items = me.items || []; if (me.items.length >= 2) { Sfx.tone(400, 0.05, 'square', 0.03); return; } const it = Math.random() < 0.6 ? 'boost' : 'shield'; me.items.push(it); me.item = me.items[0]; view.itemRoll = 0.7; view.itemRollTk = 0; toast('拿到道具：' + RACE_ITEM[it] + '（按 E 或道具鈕，最多 2 個）'); Sfx.tone(520, 0.08, 'square', 0.05, 880); }
  });
}
document.getElementById('raceUse') && document.getElementById('raceUse').addEventListener('click', function () { if (view.mode === 'race') raceUseItem(); });
// 甩尾火花：集氣時從後輪噴出，越集越亮（白 → 藍 → 橘），放開就停
const sparkPool = []; let sparkGeo = null;
function raceSparks(dt) {
  if (!scene) return;
  if (!sparkGeo) sparkGeo = new THREE.SphereGeometry(0.06, 4, 3);
  sparkPool.forEach(function (m) { if (!m.visible) return; const u = m.userData; u.t += dt; if (u.t > 0.35) { m.visible = false; return; } m.position.x += u.vx * dt; m.position.y += u.vy * dt; m.position.z += u.vz * dt; u.vy -= 9 * dt; });
  if (!(me.drifting && Math.abs(me.spd || 0) > 5)) return;
  const c = me.charge || 0, col = c >= 2.2 ? 0xff8a1a : c >= 0.9 ? 0x4fc3ff : 0xffffff, fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), rx = -fz, rz = fx;
  for (let k = 0; k < 2; k++) {
    let m = sparkPool.find(function (q) { return !q.visible; });
    if (!m) { if (sparkPool.length >= 60) return; m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })); scene.add(m); sparkPool.push(m); }
    const side = k ? 1 : -1; m.visible = true; m.material.color.setHex(col);
    m.position.set(me.x - fx * 0.9 + rx * 0.5 * side, 0.15, me.z - fz * 0.9 + rz * 0.5 * side);
    m.userData = { t: 0, vx: -fx * 2 + (Math.random() - 0.5) * 2 + rx * side * 1.5, vy: 1.5 + Math.random() * 1.5, vz: -fz * 2 + (Math.random() - 0.5) * 2 + rz * side * 1.5 };
  }
}
function tickRaceCars(dt) {
  const on = view.mode === 'race' && me.alive;
  { const cd = myCar(); if (raceMyCar && (raceMyCar.userData.type !== cd.id || !on)) { if (!on && raceMyCar.userData.type === cd.id) { /* 留著 */ } else { scene.remove(raceMyCar); raceMyCar = null; } }
    if (on && !raceMyCar) { raceMyCar = buildRaceCar(cd.col, cd.id); scene.add(raceMyCar); } }
  if (raceMyCar && raceMyCar.userData.glow) raceMyCar.userData.glow.material.opacity = 0.5 + Math.sin(performance.now() / 160) * 0.25;
  if (raceMyCar) {
    raceMyCar.visible = on;
    if (on) {
      // 車身動態：甩尾時往外側傾、加速抬頭煞車點頭，像卡丁車遊戲那樣有重量感
      const ud = raceMyCar.userData, acc = ((me.spd || 0) - (ud.lastSpd || 0)) / Math.max(0.001, dt || 0.016); ud.lastSpd = me.spd || 0;
      ud.roll = (ud.roll || 0) + (((me.slideAng || 0) * 0.55) - (ud.roll || 0)) * Math.min(1, (dt || 0.016) * 8);
      ud.pitch = (ud.pitch || 0) + (Math.max(-0.08, Math.min(0.08, -acc * 0.006)) - (ud.pitch || 0)) * Math.min(1, (dt || 0.016) * 6);
      raceMyCar.position.set(me.x, (me.y || 0) - groundAt(me.x, me.z) > 0.05 ? me.y - groundAt(me.x, me.z) : 0, me.z);
      raceMyCar.rotation.set(ud.pitch, me.yaw, ud.roll, 'YXZ');
      const fl = ud.flame, nit = (me.nitroT || 0) > 0; fl.visible = (me.boostT || 0) > 0 || nit;
      if (fl.visible) { fl.scale.set(1, nit ? 1.7 + Math.random() * 0.4 : 1 + Math.random() * 0.25, 1); fl.material.color.setHex(nit ? 0xffa21a : 0x7fe6ff); }
      raceSparks(dt || 0.016);
    }
  }
  if (!on) { const ow = document.getElementById('raceOff'); if (ow) ow.classList.add('hide'); }
  const ub = document.getElementById('raceUse');
  // 拿到道具時道具鈕先轉 0.7 秒（像轉盤一樣快速換圖示），再停在拿到的道具
  const rolling = (view.itemRoll || 0) > 0;
  if (rolling) { view.itemRoll -= dt || 0.016; view.itemRollTk -= dt || 0.016; if (view.itemRollTk <= 0) { view.itemRollTk = 0.08; view.itemRollI = (view.itemRollI | 0) + 1; Sfx.tone(700 + (view.itemRollI % 2) * 200, 0.03, 'square', 0.02); } if (view.itemRoll <= 0) Sfx.tone(660, 0.12, 'triangle', 0.06, 1320); }
  if (ub) ub.classList.toggle('rolling', rolling);
  if (ub && rolling) { const k = Object.keys(RACE_ITEM)[(view.itemRollI | 0) % 2]; raceBtn(ub, k, 0, 1); ub.classList.remove('hide'); }
  else if (ub) { ub.classList.toggle('hide', !(view.mode === 'race' && me.alive)); raceBtn(ub, me.item || (me.shieldT > 0 ? 'shield' : 'none'), me.shieldT > 0 ? me.shieldT / 8 : 0, (me.items || []).length); ub.disabled = !me.item; }
  if (keys.KeyE && !raceUseQ) { if (view.mode === 'race') raceUseItem(); }
  raceUseQ = !!keys.KeyE;
  if (view.mode === 'race' && me.ckX == null) { me.ckX = me.x; me.ckZ = me.z; me.ckYaw = me.yaw; }   // 復位點：這局開始的位置
  raceTickRamps(dt || 0.016);
  if (view.mode === 'race') { raceTickHaz(dt || 0.016); raceTrackCheck(dt || 0.016); raceMiniTick(dt || 0.016); }
  else { const rm = document.getElementById('raceMini'); if (rm && !rm.classList.contains('hide')) { rm.classList.add('hide'); document.body.classList.remove('raceMiniOn'); } }
  if (keys.KeyN && !raceNitroQ) { if (view.mode === 'race') raceNitro(); }
  raceNitroQ = !!keys.KeyN;
  if (keys.KeyR && !raceResetQ) { if (view.mode === 'race' && me.alive) raceRespawn(false); }
  raceResetQ = !!keys.KeyR;
  const bn = document.getElementById('raceNitro'), br = document.getElementById('raceReset'), st = document.getElementById('raceStat');
  const rOn = view.mode === 'race' && me.alive;
  [bn, br, st].forEach(function (el) { if (el) el.classList.toggle('hide', !rOn); });
  if (bn) { bn.disabled = (me.nitro || 0) < 1; raceBtn(bn, 'nitro', me.nitroT > 0 ? me.nitroT / 2.2 : me.nitro || 0, 0); bn.classList.toggle('full', (me.nitro || 0) >= 1 || me.nitroT > 0); }
  if (br) raceBtn(br, 'reset', 0, 0);
  setIcon('run', view.mode === 'race' ? 'gas' : 'run');
  if (st && rOn) { const tx = me.pauseT > 0 ? '復位中' : me.drifting ? '集氣 ' + Math.min(100, Math.floor((me.charge || 0) / 2.2 * 100)) + '%' : ''; st.textContent = tx; st.classList.toggle('hide', !tx); }
  if (view.mode === 'race' && (me.hitFlash || 0) > 0) { me.hitFlash = Math.max(0, me.hitFlash - dt); const fl = $('flash'); if (fl) fl.style.opacity = (me.hitFlash * 0.8).toFixed(2); }
}
let raceNitroQ = false, raceResetQ = false;
/* 不同角色的彈射力道不一樣（0.9 到 1.15 倍） */
const RACE_LAUNCH_K = [1, 0.95, 1.1, 1, 1.15, 0.9, 1.05, 1];
/* 彈射需要的漂移角度倍率：越小越容易彈射，越大要甩得更開 */
const RACE_SLING_K = [1, 0.9, 1.1, 1, 1.2, 0.85, 1, 1];
/* 彈跳台：在地上、速度夠快經過就彈起來；近道的力道足以跳過牆 */
function raceTickRamps(dt) {
  if (!me.alive || view.mode !== 'race') return;
  const k = RACE_LAUNCH_K[myC() % RACE_LAUNCH_K.length] || 1;
  raceRamps.forEach(function (r) {
    if (r.t > 0) { r.t -= dt; return; }
    if (Math.hypot(me.x - r.x, me.z - r.z) > 0.9 || (me.spd || 0) < 5) return;
    if (me.vy !== 0 || me.y > groundAt(me.x, me.z) + 0.05) return;
    me.vy = (r.sc ? 11 : 6.5) * k; me.air2 = false;
    r.t = 1.5;
    raceFxRestart(document.getElementById('raceStat'), 'raceJump');
    Sfx.tone(r.sc ? 380 : 600, 0.12, 'triangle', 0.08, r.sc ? 500 : 900);
  });
}
document.getElementById('raceNitro') && document.getElementById('raceNitro').addEventListener('click', function () { if (view.mode === 'race') raceNitro(); });
document.getElementById('raceReset') && document.getElementById('raceReset').addEventListener('click', function () { if (view.mode === 'race' && me.alive) raceRespawn(false); });
/* 氮氣：開滿（1 格）才能按，短暫衝到更高速 */
function raceFxRestart(el, cls) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
function raceNitro() { if ((me.nitro || 0) >= 1 && !(me.nitroT > 0) && !(me.pauseT > 0)) { me.nitroT = 2.2; me.nitro = 0; Sfx.tone(300, 0.2, 'sawtooth', 0.06, 900); raceFxRestart(document.getElementById('raceNitro'), 'raceFx'); } }
/* 撞牆：車速大時扣車況、減速；車況 0 就爆炸，停 3 秒後強制復位 */
function raceImpact(bx, bz, dx, dz) {
  const want = Math.hypot(dx, dz), got = Math.hypot(me.x - bx, me.z - bz);
  if (want < 0.05 || got > want * 0.5 || me.pauseT > 0) return;
  const hit = Math.abs(me.spd || 0);
  me.spd *= 0.35;                                  // 撞牆減速
  if (hit < 3 || (me.hitCd || 0) > 0) return;
  me.hitCd = 0.3; me.hitFlash = 0.3;
  me.hp = Math.max(0, (me.hp == null ? 100 : me.hp) - Math.min(18, hit * 1.1) * myCar().armor);
  Sfx.noise(0.08, 0.1);
  if (me.hp <= 0) raceExplode();
}
function raceExplode() {
  me.hp = 0; me.pauseT = 3; me.spd = 0; me.boostT = 0; me.nitroT = 0;
  Sfx.noise(0.5, 0.2); toast('車子爆炸了！3 秒後強制復位');
}
/* 復位：回到這局的起點（爆炸後車況會補滿；手動復位不補） */
function raceRespawn(full) {
  if (me.ckX == null) return;
  me.x = me.ckX; me.z = me.ckZ; me.yaw = me.ckYaw;
  me.spd = 0; me.slideAng = 0; me.drifting = false; me.charge = 0; me.boostT = 0; me.nitroT = 0; me.pauseT = 0; me.spinT = 0; me.mudT = 0;
  if (full) me.hp = 100;
  toast(full ? '已復位，車況補滿' : '已復位');
}
/* 賽車操控（卡丁車）：油門加減速、方向盤轉向；按住「漂移」（Shift）過彎會甩尾並累積氣，放開時依氣量噴射加速 */
const RACE_VMAX = 11;
// 起跑倒數：畫面中央大字 3、2、1、開始！，每秒一聲提示音；倒數期間車子不能動
let raceCdLast = null;
// 每圈完成的提示：畫面中上方大字，最快一圈是金色
function lapFlash(text, best) {
  let el = document.getElementById('raceLap');
  if (!el) { el = document.createElement('div'); el.id = 'raceLap'; document.getElementById('hud').appendChild(el); }
  el.textContent = text; el.className = best ? 'best' : ''; void el.offsetWidth; el.classList.add('show');
  Sfx.tone(best ? 1046 : 784, best ? 0.3 : 0.15, 'triangle', 0.1, best ? 1568 : 988);
  clearTimeout(lapFlash.t); lapFlash.t = setTimeout(function () { el.classList.remove('show'); }, 2200);
}
function raceCountdown(t) {
  let el = document.getElementById('raceCd');
  if (!el) { el = document.createElement('div'); el.id = 'raceCd'; el.className = 'hide'; document.getElementById('hud').appendChild(el); }
  const n = t < 0 ? Math.ceil(-t) : (t < 0.9 ? 0 : -1);
  if (n === raceCdLast) return; raceCdLast = n;
  if (n < 0) { el.classList.add('hide'); return; }
  el.textContent = n > 0 ? String(n) : '開始！'; el.classList.remove('hide', 'pop'); void el.offsetWidth; el.classList.add('pop');
  Sfx.tone(n > 0 ? 520 : 1040, n > 0 ? 0.14 : 0.35, 'square', 0.12);
}
// 甩尾煙：甩尾時從兩個後輪冒出灰白色煙團，慢慢變大變淡
const smokePool = []; let smokeAcc = 0, smokeGeo = null;
function driftSmoke(dt) {
  if (!scene) return;
  if (!smokeGeo) smokeGeo = new THREE.PlaneGeometry(0.7, 0.7);
  smokePool.forEach(function (m) {
    if (!m.visible) return; m.userData.t += dt; const k = m.userData.t / 0.7;
    if (k >= 1) { m.visible = false; return; }
    m.scale.setScalar(1 + k * 2.2); m.position.y += dt * 0.5; m.material.opacity = 0.42 * (1 - k); m.quaternion.copy(camera.quaternion);
  });
  if (!(me.drifting && Math.abs(me.spd || 0) > 4 && me.alive)) return;
  smokeAcc += dt; if (smokeAcc < 0.035) return; smokeAcc = 0;
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), rx = -fz, rz = fx;
  [-1, 1].forEach(function (side) {
    let m = smokePool.find(function (q) { return !q.visible; });
    if (!m) { if (smokePool.length >= 40) return; m = new THREE.Mesh(smokeGeo, new THREE.MeshBasicMaterial({ color: 0xdcdcdc, transparent: true, depthWrite: false, fog: true })); scene.add(m); smokePool.push(m); }
    m.visible = true; m.userData.t = 0; m.scale.setScalar(1);
    m.position.set(me.x - fx * 0.9 + rx * 0.45 * side + (Math.random() - 0.5) * 0.15, 0.2, me.z - fz * 0.9 + rz * 0.45 * side + (Math.random() - 0.5) * 0.15);
  });
}
function raceDrive(f, steer, dt, driftKey) {
  if (view.raceT != null && view.raceT < 0) { f = 0; steer = 0; driftKey = false; }
  if (me.spd == null) me.spd = 0;
  if (me.boostT == null) me.boostT = 0;
  if (me.pauseT > 0) { me.pauseT -= dt; me.spd = 0; if (me.pauseT <= 0) raceRespawn(true); return; }   // 爆炸後停 3 秒
  if (me.hitCd > 0) me.hitCd -= dt;
  if (me.shieldT > 0) me.shieldT -= dt;
  if (me.spinT > 0) { me.spinT -= dt; me.yaw += dt * 7.5; steer = 0; f = Math.min(f, 0.25); driftKey = false; }   // 油漬打滑：原地轉圈、方向盤失靈
  if (me.mudT > 0) me.mudT -= dt;
  me.nitro = Math.min(1, (me.nitro || 0) + (me.nitroT > 0 ? 0 : (me.spd > 6 ? dt * 0.12 : 0) + (me.drifting ? dt * 0.1 : 0)));
  if (me.nitroT > 0) me.nitroT -= dt;
  const boosting = me.boostT > 0 || me.nitroT > 0;
  const CAR = myCar();
  const vmax = RACE_VMAX * CAR.spd * (me.nitroT > 0 ? 1.7 : boosting ? 1.45 : 1) * (me.mudT > 0 ? 1 - 0.5 * CAR.mud : 1) * (me.offTrack ? 0.45 : 1);   // 出界：草地上很慢   // 泥巴：最高速減半（依車款）
  const target = f >= 0 ? vmax * f : 4 * f;                       // 倒車慢慢退
  me.spd += (target - me.spd) * Math.min(1, dt * (target > me.spd ? 2.2 * CAR.acc : 3.5));
  const frac = Math.min(1, Math.abs(me.spd) / RACE_VMAX);
  const canDrift = !!driftKey && Math.abs(steer) > 0.35 && me.spd > 6;
  if (canDrift) { if (!me.drifting) { me.drifting = true; me.charge = 0; } me.charge = (me.charge || 0) + dt * (0.6 + frac); }
  const turn = 2.2 * CAR.turn * (me.drifting ? 1.6 : 0.5 + 0.5 * frac);
  me.yaw -= steer * turn * dt * (me.spd < -0.5 ? -1 : 1);       // 倒車時方向盤反過來，跟真車一樣
  me.slideAng = (me.slideAng || 0) + ((me.drifting ? -steer * 0.45 : 0) - (me.slideAng || 0)) * Math.min(1, dt * 6);
  if (me.drifting && !canDrift) {                                  // 放開漂移
    const c = me.charge || 0, ang = Math.abs(me.slideAng || 0);
    const sling = 0.3 * (RACE_SLING_K[myC() % RACE_SLING_K.length] || 1);   // 每個角色彈射需要的角度不一樣
    if (c >= 0.9 && ang >= sling) {                                // 彈射：角度夠大，放開像彈弓一樣衝出去
      me.boostT = c >= 2.2 ? 1.6 : 0.9;
      me.spd = Math.max(me.spd, RACE_VMAX * 1.35);
      Sfx.tone(660, 0.12, 'square', 0.05, 980);
    } else if (c >= 0.4 && ang >= 0.12) {                          // 小噴：角度較小，只有短暫加速
      me.boostT = Math.max(me.boostT, 0.35);
      Sfx.tone(520, 0.08, 'square', 0.03, 700);
    }
    me.drifting = false; me.charge = 0;
  }
  if (me.boostT > 0) me.boostT = Math.max(0, me.boostT - dt);
}
function tickFx(dt) {
  if (skyDome && skyDome.userData.sky) { skyDome.userData.sky.uTm.value += dt; skyDome.userData.sky.uQ.value = quality === 'low' ? 0 : 1; }
  if (RR.Pfx) { RR.Pfx.less(quality === 'low' ? 0.55 : 0); monAura(dt); tracerTick(dt); RR.Pfx.tick(dt, canvas.height); }
  if (dust) {
    const p = dust.geometry.attributes.position.array, v = dust.userData.vel, cx = camera.position.x, cz = camera.position.z;
    for (let i = 0; i < p.length; i += 3) {
      p[i] += v[i] * dt; p[i + 1] += v[i + 1] * dt; p[i + 2] += v[i + 2] * dt;
      if (p[i] - cx > 8) p[i] -= 16; else if (p[i] - cx < -8) p[i] += 16;
      if (p[i + 2] - cz > 8) p[i + 2] -= 16; else if (p[i + 2] - cz < -8) p[i + 2] += 16;
      if (p[i + 1] > 3.4) p[i + 1] = 0.1; else if (p[i + 1] < 0.05) p[i + 1] = 3.3;
    }
    dust.geometry.attributes.position.needsUpdate = true;
  }
  // 陽光的陰影範圍跟著玩家走（只算附近 30 公尺，影子比較清楚）
  if (sun && sun.castShadow && sunTgt) {
    sunTgt.position.set(camera.position.x, 0, camera.position.z);
    sun.position.set(camera.position.x + 18, 40, camera.position.z + 12);
  }
}
function applyShadows() {
  if (!renderer) return;
  const on = shadowWanted();
  if (on !== SHADOWS) { SHADOWS = on; renderer.shadowMap.enabled = on; if (scene) scene.traverse(function (o) { if (o.material) [].concat(o.material).forEach(function (m) { m.needsUpdate = true; }); }); }
  if (torch) torch.castShadow = on && !(baseLight && baseLight.open);
  if (sun) sun.castShadow = on && !!(baseLight && baseLight.open);
}
// 手機：大面積的地板、天花板、牆若只在頂點打光會出現菱形光斑，手電筒也沒有光圈。
// 中、高畫質改用逐像素材質；掉到低畫質時換回省電的那份（applyQuality 會切換）
let pixLit = [];
function pixMat(mesh, o) {
  if (!LITE) return mesh;
  const lo = mesh.material, hi = new THREE.MeshPhongMaterial(o); pixLit.push([mesh, lo, hi]); mesh.material = quality === 'low' ? lo : hi; return mesh;
}
function litMat(o) {
  if (!LITE) return new THREE.MeshPhongMaterial(o);
  const m = new THREE.MeshLambertMaterial(), p = {};
  Object.keys(o || {}).forEach(function (k) { if (m[k] !== undefined) p[k] = o[k]; });
  m.setValues(p); return m;
}
let specId = null, beatT = 0, toastT = 0, fullHintT = 0, loudT = 0, spk = false, hudT = 0, lastL = me, dragging = false;
let itemGeos = null;

// 飄字（賣出金額、受傷）
// 逃離出口的出口：地上金色圈＋淡金色光柱
function makeExitGate() {
  const g = new THREE.Group(), gold = 0xffc24a;
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.5, 48), new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 64;
  { const bg = cv.getContext('2d'), gr = bg.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#000'); gr.addColorStop(1, '#fff'); bg.fillStyle = gr; bg.fillRect(0, 0, 4, 64); }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 10, 32, 1, true), new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0.25, alphaMap: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 5; g.add(beam);
  // 逃生門：門框、綠色逃生標誌、半開的門、地上的箭頭
  { const P = [], G = [], D = 0x39424b, Y0 = 0xf2b51b, B = function (w, h, d, x, y, z, c, ry, rz) { P.push([new THREE.BoxGeometry(w, h, d), M4(x, y, z, 0, ry || 0, rz || 0), c]); };
    [-1, 1].forEach(function (q) { B(0.2, 2.5, 0.3, q * 0.85, 1.25, 0, D); for (let k = 0; k < 6; k++) B(0.21, 0.13, 0.31, q * 0.85, 0.25 + k * 0.4, 0, Y0); }); B(1.9, 0.22, 0.32, 0, 2.55, 0, D); B(0.68, 2.3, 0.07, -0.55, 1.2, -0.36, 0x2f8f5b, 1.15); B(0.06, 0.06, 0.2, -0.42, 1.15, -0.66, 0xd8dde2, 1.15);
    [-1, 1].forEach(function (z) { G.push([new THREE.BoxGeometry(1.3, 0.42, 0.05), M4(0, 2.9, z * 0.05), 0x19c466]); const W1 = 0xffffff, zz = z * 0.085; G.push([new THREE.SphereGeometry(0.05, 10, 8), M4(-0.22, 3.02, zz, 0, 0, 0, 1, 1, 0.4), W1], [new THREE.BoxGeometry(0.07, 0.17, 0.02), M4(-0.25, 2.89, zz, 0, 0, -0.35), W1], [new THREE.BoxGeometry(0.05, 0.17, 0.02), M4(-0.18, 2.78, zz, 0, 0, 0.6), W1], [new THREE.BoxGeometry(0.05, 0.17, 0.02), M4(-0.34, 2.78, zz, 0, 0, -0.7), W1], [new THREE.BoxGeometry(0.16, 0.04, 0.02), M4(-0.16, 2.92, zz, 0, 0, -0.4), W1], [new THREE.BoxGeometry(0.3, 0.07, 0.02), M4(0.2, 2.9, zz), W1], [new THREE.ConeGeometry(0.12, 0.17, 3), M4(0.42, 2.9, zz, 0, 0, -Math.PI / 2, 1, 1, 0.12), W1]); });
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; G.push([new THREE.ConeGeometry(0.2, 0.34, 3), M4(Math.sin(a) * 1.65, 0.05, Math.cos(a) * 1.65, -Math.PI / 2, 0, a, 1, 1, 0.08), 0xffd24a]); }
    g.add(new THREE.Mesh(mergeGeos(P), litMat({ vertexColors: true, shininess: 40, emissive: 0x1a1a1a })), new THREE.Mesh(mergeGeos(G), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }))); }
  return g;
}
// 倒地的隊友：身上一個隔著牆也看得到的紅色急救標誌，近了縮小；小地圖另外畫紅十字
let sosTex = null;
function canRescue() { return view.mode !== 'br' && view.mode !== 'race' && view.phase === 'play'; }
function downMark(p, on, now) {
  if (!on) { if (p.sos) p.sos.visible = false; return; }
  if (!sosTex) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 96; const g = cv.getContext('2d');
    g.fillStyle = '#e23b2e'; g.beginPath(); g.arc(48, 42, 38, 0, 6.3); g.fill(); g.beginPath(); g.moveTo(34, 74); g.lineTo(62, 74); g.lineTo(48, 95); g.fill(); g.lineWidth = 5; g.strokeStyle = '#fff'; g.beginPath(); g.arc(48, 42, 35, 0, 6.3); g.stroke();
    g.fillStyle = '#fff'; g.fillRect(41, 22, 14, 40); g.fillRect(28, 35, 40, 14); sosTex = new THREE.CanvasTexture(cv);
  }
  if (!p.sos) { p.sos = new THREE.Sprite(new THREE.SpriteMaterial({ map: sosTex, transparent: true, depthTest: false, depthWrite: false, fog: false })); p.sos.renderOrder = 12; scene.add(p.sos); }
  const d = Math.hypot(p.x - camera.position.x, p.z - camera.position.z), z = Math.max(0.42, d * 0.062) * (1 + Math.sin(now * 5) * 0.08);
  p.sos.visible = true; p.sos.scale.set(z, z, 1); p.sos.position.set(p.x, 1.15 + Math.min(1, d * 0.03), p.z);
}
function downNear() { let b = null, bd = 2; if (me.alive && canRescue()) view.players.forEach(function (p) { if (p.id === myId || p.alive) return; const d = Math.hypot(p.x - me.x, p.z - me.z); if (d < bd) { bd = d; b = p; } }); return b; }
// 靠近獎盃：手機的「救」鍵變成「搶」並亮起（單人模式平常沒有這顆鍵，這時會出現）；按住時準星外圍跑一圈進度（3 秒）
let grabP = 0, grabNear = false;
function grabUi(dt, playing) {
  const mate = playing ? downNear() : null, near = !!mate || !!(playing && trophyMesh && me.alive && Math.hypot(me.x - trophyMesh.position.x, me.z - trophyMesh.position.z) < 2.2);
  setIcon('rescue', near && !mate ? 'grab' : 'rescue');
  if (near !== grabNear) { grabNear = near; grabP = 0; document.body.classList.toggle('grab', near); if (!near) keys.KeyE = keys.KeyE && !isTouchDev(); }
  grabP = near && (keys.KeyE || keys.PadRescue) ? Math.min(1, grabP + dt / (mate ? 2 : 3)) : 0;
  let el = $('grabRing');
  if (!near) { if (el) el.style.display = 'none'; return; }
  if (!el) { el = document.createElement('div'); el.id = 'grabRing'; el.appendChild(document.createElement('b')); document.body.appendChild(el); }
  el.style.display = 'block'; el.style.setProperty('--p', (grabP * 360).toFixed(0) + 'deg');
  const tx = isTouchDev() ? (mate ? '✚' : '★') : 'E'; if (el.firstChild.textContent !== tx) el.firstChild.textContent = tx;
}
// 好事發生時（賣出、搶到獎盃、逃出）畫面四周亮一圈淡金光，0.6 秒淡出
function goodGlow() {
  let el = $('goodGlow'); if (!el) { el = document.createElement('div'); el.id = 'goodGlow'; document.body.appendChild(el); }
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
}
// 連續擊倒：4 秒內接連擊倒，準星旁顯示 ×2、×3…，音調一次比一次高
let streakN = 0, streakT = 0;
function killStreak() {
  const now = performance.now(); streakN = now - streakT < 4000 ? streakN + 1 : 1; streakT = now;
  if (streakN < 2) return;
  let el = $('streak'); if (!el) { el = document.createElement('div'); el.id = 'streak'; document.body.appendChild(el); }
  el.textContent = '×' + streakN; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  Sfx.tone(520 + streakN * 120, 0.12, 'triangle', 0.14, 780 + streakN * 160);
}
function floatText(text, bad, cls) {
  const el = document.createElement('span'); el.textContent = text; if (bad) el.className = 'bad'; if (cls) el.classList.add(cls);
  $('floats').appendChild(el); setTimeout(function () { el.remove(); }, 1350);
}
/* ---------- 打擊回饋：數字從目標身上跳出來、受擊方向、淘汰紀錄 ---------- */
const pops = [];
/** 在 3D 位置跳出數字；同一個目標 0.12 秒內的合併（霰彈一次好幾顆） */
function popNum(key, x, z, n, cls, delay) {
  const t = performance.now(), old = pops.filter(function (q) { return q.key === key && t - q.t < 120 + delay; })[0];
  if (old) { old.n += n; old.el.firstChild.textContent = old.pre + old.n; return; }
  if (pops.length > 13) { pops[0].el.remove(); pops.shift(); }
  const el = document.createElement('span'), b = document.createElement('b'), pre = cls === 'kill' ? '+$' : ''; el.className = 'pop ' + cls; b.textContent = pre + n; el.appendChild(b); el.style.visibility = 'hidden'; $('pops').appendChild(el);
  pops.push({ key: key, t: t, at: t + delay, n: n, pre: pre, el: el, x: x, y: cls === 'kill' ? 2.35 : cls === 'sh' ? 2.0 : 1.75, z: z, dx: (Math.random() - 0.5) * 46 });
}
const popV = { v: null };
function popTick() {
  if (!pops.length) return; const t = performance.now(), v = popV.v || (popV.v = new THREE.Vector3()), W0 = innerWidth, H0 = innerHeight;
  for (let i = pops.length - 1; i >= 0; i--) {
    const q = pops[i], a = (t - q.at) / 800; if (a >= 1) { q.el.remove(); pops.splice(i, 1); continue; } if (a < 0) continue;
    v.set(q.x, q.y, q.z).project(camera); if (v.z > 1 || Math.abs(v.x) > 1.2) { q.el.style.visibility = 'hidden'; continue; }
    const d = Math.hypot(q.x - camera.position.x, q.z - camera.position.z), s = Math.max(0.72, Math.min(1.25, 7 / (d + 2))) * (a < 0.12 ? 0.6 + a / 0.12 * 0.75 : a < 0.24 ? 1.35 - (a - 0.12) / 0.12 * 0.35 : 1);
    q.el.style.visibility = ''; q.el.style.opacity = a > 0.65 ? ((1 - a) / 0.35).toFixed(2) : '1';
    q.el.style.transform = 'translate3d(' + ((v.x + 1) / 2 * W0 + q.dx * a).toFixed(1) + 'px,' + Math.max(70, (1 - v.y) / 2 * H0 - 58 * (1 - (1 - a) * (1 - a))).toFixed(1) + 'px,0) translate(-50%,-50%) scale(' + s.toFixed(2) + ')';
  }
}
/* ---------- 怪物出手預告：舉手、頭上驚嘆號、地上紅色範圍慢慢填滿 ---------- */
const TELE = []; let teleGeo = null, teleTex = null;
function teleOf(m) {
  let q = TELE.filter(function (t) { return t.m === m; })[0] || TELE.filter(function (t) { return !t.m; })[0];
  if (!q) {
    if (TELE.length >= 6) return null;
    if (!teleGeo) {
      const sp = new THREE.Shape(); sp.moveTo(-0.5, 0); sp.lineTo(-0.5, -0.72); sp.quadraticCurveTo(-0.5, -1, 0, -1); sp.quadraticCurveTo(0.5, -1, 0.5, -0.72); sp.lineTo(0.5, 0); sp.closePath(); teleGeo = new THREE.ShapeGeometry(sp, 10); teleGeo.rotateX(-Math.PI / 2);   // 往 +z 伸出去的長條，前端是圓的
      const c = document.createElement('canvas'); c.width = 64; c.height = 96; const g = c.getContext('2d'); g.lineJoin = 'round'; g.lineWidth = 14; g.strokeStyle = '#16181a'; g.fillStyle = '#ff3b1e'; g.beginPath(); g.moveTo(20, 12); g.lineTo(44, 12); g.lineTo(38, 58); g.lineTo(26, 58); g.closePath(); g.stroke(); g.fill(); g.beginPath(); g.arc(32, 78, 9, 0, 7); g.stroke(); g.fill(); teleTex = new THREE.CanvasTexture(c);
    }
    const mk = function (o) { const x = new THREE.Mesh(teleGeo, new THREE.MeshBasicMaterial({ color: 0xff2a12, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); x.renderOrder = 3; return x; };
    q = { m: null, g: new THREE.Group(), a: mk(0.26), b: mk(0.55), s: new THREE.Sprite(new THREE.SpriteMaterial({ map: teleTex, transparent: true, depthTest: false, fog: false, toneMapped: false })) }; q.b.position.y = 0.012; q.s.renderOrder = 8; q.g.add(q.a, q.b); scene.add(q.g, q.s); TELE.push(q);
  }
  q.m = m; return q;
}
function windStart(e) {
  const m = view.monsters[e.mi]; if (!m) return; m.wT = 0; m.wD = e.d || 0.6; m.wOn = true; m.lgT = 0; m.wSeen = 0;
  const d = Math.hypot(m.x - me.x, m.z - me.z); if (d < 12) Sfx.tone(150, m.wD, 'sawtooth', 0.13 * (1 - d / 14), 460);
  if (e.id !== myId) return; buzz([25]); const dx = m.x - me.x, dz = m.z - me.z; hurtM = m; hurtTm = m.wD + 0.15; $('hurtDir').classList.add('warn');   // 黃弧指出從哪邊撲過來；靠很近時地上的紅色範圍會在畫面外，靠這個看
 
  const n = +(qGet('rr_dodge') || 0); if (n < 3) { qSet('rr_dodge', String(n + 1)); floatText('往旁邊閃！', false, 'dodge'); }
}
function windEnd(e, hit) {
  const m = view.monsters[e.mi]; if (!m) return; m.wOn = false; m.lgT = 0.3; const d = Math.hypot(m.x - me.x, m.z - me.z); if (d < 12) Sfx.noise(0.14, 0.2 * (1 - d / 14));
  if (RR.Pfx) { const fx = Math.sin(m.trot), fz = Math.cos(m.trot); RR.Pfx.burst(m.tx + fx * 0.6, 0.15, m.tz + fz * 0.6, 8, 1.8, 0.9, [0xb8b0a2, 0x8c857a], 0.34, 0.6, { mix: 1, grow: 1.6, a: 0.55, drag: 2 }); }
  if (!hit && e.id === myId && me.alive) { floatText('閃過！', false, 'dodged'); Sfx.tone(660, 0.12, 'triangle', 0.13, 990); }
}
function teleTick(dt) {
  for (let i = 0; i < view.monsters.length; i++) {
    const m = view.monsters[i]; if (!m.wOn) continue; m.wT += dt; const q = m.group.visible && m.wT < m.wD + 0.35 ? teleOf(m) : null;
    if (!q) { m.wOn = false; continue; }
    const k = Math.min(1, m.wT / m.wD), L = W.strikeLunge(view.day | 0) + W.STRIKE.reach, w = W.STRIKE.side * 2; q.g.position.set(m.x, 0.05, m.z); q.g.rotation.y = m.rot; q.a.scale.set(w, 1, L); q.b.scale.set(w * (0.55 + 0.45 * k), 1, L * k + 0.01); q.b.material.opacity = 0.5 + (k > 0.75 ? 0.35 * Math.abs(Math.sin(m.wT * 40)) : 0);
    const s = (m.wT < 0.1 ? 0.5 + m.wT * 9 : 1.4 - Math.min(0.4, (m.wT - 0.1) * 4)) * 0.42 * Math.min(1, Math.max(0.3, Math.hypot(camera.position.x - m.x, camera.position.z - m.z) / 3.2)); q.s.scale.set(s * 0.67, s, 1); const cd = Math.hypot(camera.position.x - m.x, camera.position.z - m.z); q.s.position.set(m.x, Math.min((m.fly ? 1.5 : 0) + (m.top || 1.9) * (m.sc || 1) + 0.45, camera.position.y + cd * 0.42), m.z);
  }
  TELE.forEach(function (q) { const on = !!(q.m && q.m.wOn); q.g.visible = q.s.visible = on; if (!on) q.m = null; });
}
let hurtX = 0, hurtZ = 0, hurtTm = 0, hurtM = null;
/** 被打：準星外圍一道紅弧指向攻擊者 */
function hurtFrom(by) {
  let x = null, z = null; const p = by && view.players.get(by);
  if (p) { x = p.x; z = p.z; } else if (!by) { let bd = 81; view.monsters.forEach(function (m) { if (!m.group.visible) return; const d = Math.pow(m.x - me.x, 2) + Math.pow(m.z - me.z, 2); if (d < bd) { bd = d; x = m.x; z = m.z; } }); }
  if (x === null) return; hurtM = null; hurtX = x; hurtZ = z; hurtTm = 1.3; $('hurtDir').classList.remove('warn');
}
function hurtTick(dt) {
  const el = $('hurtDir'); if (hurtTm <= 0) return; hurtTm -= dt; if (hurtTm <= 0 || !me.alive) { hurtTm = 0; el.style.opacity = 0; return; }
  if (hurtM) { hurtX = hurtM.x; hurtZ = hurtM.z; }
  const dx = hurtX - me.x, dz = hurtZ - me.z, sy = Math.sin(me.yaw), cy = Math.cos(me.yaw), a = Math.atan2(cy * dx - sy * dz, -sy * dx - cy * dz);
  el.style.transform = 'rotate(' + a.toFixed(3) + 'rad)'; el.style.opacity = Math.min(1, hurtTm * 1.6).toFixed(2);
}
/** 淘汰紀錄：名字 骷髏 名字，不用整句話 */
function feed(by, id) {
  const box = $('feed'), r = document.createElement('div'), n = function (i, c) { const b = document.createElement('b'); b.textContent = nameOf(i); if (i === myId) b.className = 'me'; else if (c) b.className = c; r.appendChild(b); };
  if (by) n(by); r.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-label="淘汰"><path d="M12 3a8 8 0 0 0-8 8c0 2.800 1.400 4.800 3.500 6v3h9v-3c2.100-1.200 3.500-3.200 3.500-6a8 8 0 0 0-8-8z"/><circle cx="9" cy="11.500" r="1.700"/><circle cx="15" cy="11.500" r="1.700"/></svg>'); n(id, 'out');
  box.appendChild(r); while (box.children.length > 4) box.firstChild.remove(); setTimeout(function () { r.classList.add('bye'); setTimeout(function () { r.remove(); }, 320); }, 4200);
}
let ksN = 0, ksT = 0, uavT = 0, airCdT = 0;   // 連殺數、最後擊倒時間、無人機剩餘秒數、空襲冷卻
let stepPh = 0, torchK = 1, torchWall = 1, torchRayN = 0, torchRay = null, TORCH_C = { x: 0, y: 0 }, wasChase = false, scareAt = 0, shakeT = 0, jumpQ = false, dashQ = false, dashT = 0, dashCd = 0, dashDir = [0, 0];
me.y = 0; me.vy = 0;
// 提示訊息條：深色底板＋左側色條（warn 紅、good 綠、info 黃），時間依字數調整
const WARN_RE = /用完|不夠|冷卻|不能|沒子彈|滿了|扣血|被抓|殺了|你被|危險|小心|闖進|發現你|地震|失敗|中斷/;
const GOOD_RE = /獲得|撿到|加血|救起|成功|蓋好|命中|已傳回|掙脫|護盾|隱身|開啟了|完成/;
// 效果小圖示：外圈跟著剩餘時間縮短，時間到就消失（取代文字通知）
const FX_IC = {
  shield: ['<path d="M12 3l7 2.5v6c0 4.5-3 7.5-7 9.5-4-2-7-5-7-9.5v-6z"/>', '護盾', '#5bb7f0'],
  stealth: ['<path d="M5 9l2-5 3 3h4l3-3 2 5v5a7 7 0 0 1-14 0z"/><path d="M9 12h.01M15 12h.01"/>', '潛行', '#a58bf0'],
  hide: ['<path d="M4 8l8-4 8 4v9l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v9"/>', '隱身', '#c99a5b'],
  rally: ['<path d="M6 17l6-6 6 6M6 11l6-6 6 6"/>', '加速', '#f2c230'],
  uav: ['<circle cx="12" cy="12" r="2.5"/><path d="M12 9.5V4M5 19l5-5M19 19l-5-5M8 4h8"/>', '偵察', '#5fd08a'],
  smoke: ['<path d="M7 18a4 4 0 0 1 0-8 5 5 0 0 1 9.5-1.5A4.8 4.8 0 0 1 17 18z"/>', '煙霧', '#b9c2c9']
};
function fxChip(k, sec) {
  const L = FX_IC[k], box = $('fxRow'); if (!L || !box) return;
  let c = box.querySelector('[data-k="' + k + '"]'); if (c) { clearTimeout(c._t); c.remove(); }
  c = document.createElement('i'); c.dataset.k = k; c.setAttribute('role', 'img'); c.setAttribute('aria-label', L[1]); c.style.setProperty('--c', L[2]);
  c.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle class="ring" cx="12" cy="12" r="11" pathLength="100" style="animation-duration:' + sec + 's"/><g transform="translate(4.8 4.8) scale(.6)">' + L[0] + '</g></svg>';
  c._t = setTimeout(function () { c.remove(); }, sec * 1000); box.appendChild(c);
}
// 還不能用：按鈕搖一下
function nudge(id) { const b = $(id); if (!b) return; b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); Sfx.tone(170, 0.08, 'square', 0.05, 120); }
function toast(msg, kind) {
  const el = $('toast');
  kind = kind || (WARN_RE.test(msg) ? 'warn' : GOOD_RE.test(msg) ? 'good' : 'info');
  el.textContent = msg; el.className = 'k-' + kind;
  void el.offsetWidth; el.classList.add('show');
  toastT = Math.min(4.2, 1.8 + msg.length * 0.07);
}
let editing = false;
// 遊戲中保持螢幕常亮（陀螺儀賽車、觀戰時沒有觸控，手機會自己變暗）；切回前景時重新要求
let wakeL = null, wakeWant = false;
function wakeSet(on) {
  wakeWant = on;
  if (!on) { if (wakeL) { try { wakeL.release(); } catch (e) {} wakeL = null; } return; }
  if (wakeL || !navigator.wakeLock || document.hidden) return;
  navigator.wakeLock.request('screen').then(function (l) { wakeL = l; l.addEventListener('release', function () { if (wakeL === l) wakeL = null; }); if (!wakeWant) wakeSet(false); }).catch(function () {});
}
document.addEventListener('visibilitychange', function () { if (!document.hidden && wakeWant) wakeSet(true); });
function canControl() { return active && view.phase === 'play' && me.alive && !editing; }
function nameOf(id) { const p = view.players.get(id); return p ? p.name : '隊友'; }

/* ---------- 建場景 ---------- */
// 窗戶／艙板貼圖：city 是亮燈的窗戶，space 是金屬板加燈條
function makeWinTex(base, windows) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const g = cv.getContext('2d'); g.scale(2, 2);
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  if (windows) {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = Math.random() < 0.55 ? '#ffd98a' : '#27303a'; g.fillRect(8 + x * 30, 8 + y * 30, 20, 18); }
  } else {
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.strokeRect(2, 2, 124, 124); g.strokeRect(10, 10, 108, 50); g.strokeRect(10, 68, 108, 50);
    g.fillStyle = '#6ad8ff'; g.fillRect(14, 60, 100, 4);
    g.fillStyle = 'rgba(255,255,255,.12)'; for (let k = 0; k < 8; k++) g.fillRect(16 + k * 13, 14, 3, 3);
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; return t;
}
// 材質貼圖：512px，柔和的色塊與細顆粒（不要一格一格的雜點），遠看是平滑的牆面／地面
/* 太空站地板：金屬面板格、板縫、倒角反光與鉚釘（取代原本的糊狀斑點） */
function makeSpaceFloorTex(base) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) { g.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '0,0,0' : '255,255,255') + ',' + (Math.random() * 0.05).toFixed(3) + ')'; g.fillRect(Math.random() * 256, Math.random() * 256, 1, 1); }
  for (let k = 0; k < 256; k += 64) {
    g.strokeStyle = 'rgba(180,210,230,.2)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(k + 2, 0); g.lineTo(k + 2, 256); g.moveTo(0, k + 2); g.lineTo(256, k + 2); g.stroke();
    g.strokeStyle = 'rgba(8,12,18,.7)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 256); g.moveTo(0, k); g.lineTo(256, k); g.stroke();
    g.fillStyle = 'rgba(200,220,235,.4)';
    for (let j = 0; j < 256; j += 64) for (const q of [[6, 6], [58, 6], [6, 58], [58, 58]]) { g.beginPath(); g.arc(j + q[0], k + q[1], 1.8, 0, Math.PI * 2); g.fill(); }
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; return t;
}
function makeTex(base, speck, lines) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const g = cv.getContext('2d'); g.scale(4, 4);
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 46; i++) {   // 大片柔和的明暗
    const x = Math.random() * 128, y = Math.random() * 128, r = 10 + Math.random() * 26;
    const gr = g.createRadialGradient(x, y, 0, x, y, r), c = Math.random() < 0.5 ? speck : '255,255,255';
    gr.addColorStop(0, 'rgba(' + c + ',' + (0.05 + Math.random() * 0.07).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + c + ',0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 5000; i++) {  // 很細的顆粒
    g.fillStyle = 'rgba(' + speck + ',' + (Math.random() * 0.07).toFixed(3) + ')';
    g.fillRect(Math.random() * 128, Math.random() * 128, 0.3, 0.3);
  }
  if (lines) {
    g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, 127, 127);
    g.beginPath(); g.moveTo(0, 64); g.lineTo(128, 64); g.stroke();
    // 牆面：下半段積灰、板縫、鉚釘、刮痕（看起來是用過的廢棄設施）
    const grime = g.createLinearGradient(0, 92, 0, 128); grime.addColorStop(0, 'rgba(20,16,12,0)'); grime.addColorStop(1, 'rgba(20,16,12,.55)');
    g.fillStyle = grime; g.fillRect(0, 80, 128, 48);
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 128); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, 96); g.lineTo(128, 96); g.stroke();
    g.fillStyle = 'rgba(255,236,200,.4)';
    [[8, 32], [120, 32], [8, 96], [120, 96], [56, 32], [72, 32], [56, 96], [72, 96]].forEach(function (q) { g.beginPath(); g.arc(q[0], q[1], 2.2, 0, Math.PI * 2); g.fill(); });
    g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 0.6;
    for (let i = 0; i < 8; i++) { const x = Math.random() * 116, y = Math.random() * 124; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 4 + Math.random() * 9, y + (Math.random() - 0.5) * 3); g.stroke(); }
    for (let i = 0; i < 5; i++) {   // 水漬：由上往下淡出
      const x = Math.random() * 120, y = Math.random() * 60, w = 3 + Math.random() * 5, h = 30 + Math.random() * 60;
      const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, 'rgba(60,20,10,.22)'); gr.addColorStop(1, 'rgba(60,20,10,0)');
      g.fillStyle = gr; g.fillRect(x, y, w, h);
    }
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; return t;
}

let maxAniso = 1;
/* ---------- 場景細節：天空漸層、牆面／地面紋理、樹、遠景、地面小物 ---------- */
// 各開放地圖的天空（上方、地平線）與壓頂／地面小物設定
const SKY = { beach: [0x4aa8e8, 0xd6eef9], city: [0x5f4f92, 0xf5ae78], forest: [0x58a4da, 0xd7ecef], snow: [0x8eb2d4, 0xedf3f7], park: [0x76649f, 0xffbf8a], site: [0x4c93d6, 0xd9e9f4], station: [0x6aaee0, 0xcfe9f5], rest: [0xe0865a, 0xf7c99a], fair: [0x6fb8ff, 0xffe6f0], field: [0x9ad8ff, 0xf2fbff], market: [0x141733, 0x3b3366] };
// 有貼圖的地圖樣式（牆、地）
const WALL_STYLES = ['beach', 'forest', 'snow', 'park', 'site', 'hospital', 'garage', 'subway', 'dock', 'library', 'crypt', 'station', 'rest', 'fair', 'field', 'market'];
const FLOOR_STYLES = ['hospital', 'garage', 'subway', 'dock', 'library', 'crypt'];
const CAP = { beach: [0xd9c9a0, 0.12, 0.1], snow: [0xf6f9fc, 0.3, 0.16], park: [0xf1e7d8, 0.1, 0.08], site: [0xb8b6ad, 0.1, 0.08] };
let skyDome = null;
// 把多個幾何（各帶一個矩陣與顏色）合成一個，讓同一種東西只要一次繪製
// 回收品模型：每種東西用幾個小零件組成（顏色寫在頂點上）
let salvageM = null;
function salvageMat() { if (!salvageM) salvageM = litMat({ vertexColors: true }); return salvageM; }
function salvageGeo(k) {
  const P = [], T = function (g, x, y, z, rx, ry, rz, c) { P.push([g, M4(x, y, z, rx || 0, ry || 0, rz || 0), c]); };
  const B = function (sx, sy, sz) { return new THREE.BoxGeometry(sx, sy, sz); }, C = function (r, h) { return new THREE.CylinderGeometry(r, r, h, 14); };
  if (k === 0) {   // 齒輪
    T(new THREE.TorusGeometry(0.3, 0.09, 8, 22), 0, 0, 0, 0, 0, 0, 0xb08d3a);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; T(B(0.13, 0.14, 0.12), Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0, 0, 0, a, 0xb08d3a); }
    T(C(0.13, 0.16), 0, 0, 0, Math.PI / 2, 0, 0, 0x7a5c24);
  } else if (k === 1) {   // 電池
    T(B(0.6, 0.32, 0.3), 0, 0, 0, 0, 0, 0, 0x2a2e33);
    T(B(0.4, 0.33, 0.31), -0.04, 0, 0, 0, 0, 0, 0xd23a2a);
    T(C(0.07, 0.06), 0.3, 0.1, 0.06, Math.PI / 2, 0, 0, 0xf0c020); T(C(0.07, 0.06), 0.3, -0.1, -0.06, Math.PI / 2, 0, 0, 0xc0c0c0);
  } else if (k === 2) {   // 銅線圈
    [-0.12, 0, 0.12].forEach(function (z) { T(new THREE.TorusGeometry(0.3, 0.07, 8, 20), 0, 0, z, 0, 0, 0, 0xc8793a); });
    T(C(0.1, 0.5), 0, 0, 0, Math.PI / 2, 0, 0, 0x9a9a9a);
  } else if (k === 3) {   // 舊收音機
    T(B(0.7, 0.44, 0.3), 0, 0, 0, 0, 0, 0, 0x7a4a2a);
    T(new THREE.CircleGeometry(0.14, 16), 0.12, -0.04, 0.16, 0, 0, 0, 0x2a2420);
    T(B(0.2, 0.12, 0.02), -0.2, 0.1, 0.16, 0, 0, 0, 0xe8dcc0);
    T(C(0.012, 0.6), 0.22, 0.42, 0, 0, 0, -0.5, 0xbfc5cc);
  } else if (k === 4) {   // 玩具積木
    T(B(0.34, 0.32, 0.34), -0.12, -0.14, 0, 0, 0, 0, 0x2a6fb8);
    T(B(0.34, 0.32, 0.34), 0.14, -0.14, 0, 0, 0, 0, 0xf2c12e);
    T(new THREE.SphereGeometry(0.2, 14, 10), 0.0, 0.14, 0, 0, 0, 0, 0xd9423a);
  } else if (k === 5) {   // 馬達
    T(C(0.26, 0.5), 0, 0, 0, 0, 0, Math.PI / 2, 0xb8c0c8);
    T(C(0.27, 0.12), 0.28, 0, 0, 0, 0, Math.PI / 2, 0xc23a2a);
    T(C(0.03, 0.22), -0.36, 0, 0, 0, 0, Math.PI / 2, 0x6a6a6a);
  } else if (k === 6) {   // 金條
    T(B(0.7, 0.24, 0.38), 0, 0, 0, 0, 0, 0, 0xf2c230);
    T(B(0.5, 0.26, 0.2), 0, 0.02, 0, 0, 0, 0, 0xffe27a);
  } else if (k === 7) {   // 燈泡
    T(new THREE.SphereGeometry(0.24, 16, 12), 0, 0.1, 0, 0, 0, 0, 0xfff3c0);
    T(C(0.13, 0.2), 0, -0.2, 0, 0, 0, 0, 0x9a9a9a);
    T(B(0.14, 0.06, 0.14), 0, -0.34, 0, 0, 0, 0, 0x5a5a5a);
  } else if (k === 8) {   // 電路板
    T(B(0.72, 0.05, 0.52), 0, 0, 0, 0, 0, 0, 0x2e7d4a);
    [[-0.2, 0.1], [0.12, -0.08], [0.2, 0.14], [-0.1, -0.16]].forEach(function (q) { T(B(0.16, 0.06, 0.14), q[0], 0.05, q[1], 0, 0, 0, 0x222222); });
    for (let i = 0; i < 6; i++) T(B(0.04, 0.04, 0.12), -0.3 + i * 0.12, 0.04, 0.26, 0, 0, 0, 0xd4a017);
  } else if (k === 9) {   // 儀表
    T(C(0.3, 0.1), 0, 0, 0, Math.PI / 2, 0, 0, 0xf2f2ef);
    T(new THREE.TorusGeometry(0.3, 0.05, 8, 22), 0, 0, 0.05, 0, 0, 0, 0x2a2a2a);
    T(B(0.04, 0.22, 0.02), 0, 0.1, 0.07, 0, 0, 0.6, 0xd23a2a);
  } else {   // 鐵罐
    T(C(0.2, 0.55), 0, 0, 0, 0, 0, 0, 0xa9b0b8);
    T(C(0.205, 0.2), 0, 0, 0, 0, 0, 0, 0xd23a2a);
    T(C(0.19, 0.02), 0, 0.28, 0, 0, 0, 0, 0x8a9098);
  }
  return mergeGeos(P);
}

/** 回收物的真實物品造型：每一種回收物有好幾種長相（同一種的價值一樣），v＝第幾款 */
function realGeo(k, v) {
  const P = [], T = function (g, x, y, z, rx, ry, rz, c) { P.push([g, M4(x, y, z, rx || 0, ry || 0, rz || 0), c]); };
  const B = function (sx, sy, sz) { return new THREE.BoxGeometry(sx, sy, sz); }, C = function (r, h, n) { return new THREE.CylinderGeometry(r, r, h, n || 16); };
  const Cy = function (a, b, h, n) { return new THREE.CylinderGeometry(a, b, h, n || 16); }, S = function (r) { return new THREE.SphereGeometry(r, 16, 12); };
  const Tor = function (R, r, arc) { return new THREE.TorusGeometry(R, r, 8, 24, arc || Math.PI * 2); };
  const H = Math.PI / 2;
  const key = k * 10 + v;
  switch (key) {
    case 1: {   // 腳踏車輪
      T(Tor(0.38, 0.04), 0, 0, 0, 0, 0, 0, 0x1c1c1c); T(Tor(0.34, 0.015), 0, 0, 0, 0, 0, 0, 0xbfc5cc);
      for (let i = 0; i < 12; i++) T(C(0.006, 0.66, 4), 0, 0, 0, 0, 0, i / 12 * Math.PI, 0xd0d4d8);
      T(C(0.05, 0.12), 0, 0, 0, H, 0, 0, 0x8a9098); break; }
    case 2:     // 扳手
      T(B(0.62, 0.08, 0.04), 0, 0, 0, 0, 0, 0.3, 0xa8afb6); T(Tor(0.09, 0.035, Math.PI * 1.5), 0.32, 0.1, 0, 0, 0, 0.3 - 2.3, 0xa8afb6);
      T(Tor(0.07, 0.03), -0.32, -0.1, 0, 0, 0, 0, 0xa8afb6); break;
    case 11:    // 兩顆 3 號電池
      [-0.11, 0.11].forEach(function (x) { T(C(0.1, 0.5), x, 0, 0, 0, 0, 0, 0x1f1f22); T(C(0.102, 0.18), x, 0.12, 0, 0, 0, 0, 0xd9a520); T(C(0.035, 0.04), x, 0.27, 0, 0, 0, 0, 0xc8c8c8); }); break;
    case 12:    // 行動電源
      T(B(0.36, 0.62, 0.12), 0, 0, 0, 0, 0, 0, 0xe8e8ea); T(B(0.3, 0.06, 0.125), 0, 0.2, 0, 0, 0, 0, 0x3a7bd5);
      T(B(0.1, 0.03, 0.04), 0, -0.31, 0, 0, 0, 0, 0x2a2a2a); [0, 1, 2, 3].forEach(function (i) { T(S(0.015), -0.06 + i * 0.04, 0.12, 0.065, 0, 0, 0, i < 3 ? 0x5affa0 : 0x444444); }); break;
    case 21:    // 延長線捲盤
      T(C(0.3, 0.03), 0, 0, -0.16, H, 0, 0, 0xe0442e); T(C(0.3, 0.03), 0, 0, 0.16, H, 0, 0, 0xe0442e);
      T(C(0.22, 0.3), 0, 0, 0, H, 0, 0, 0xf2f2f2); T(B(0.2, 0.12, 0.1), 0, 0.3, 0, 0, 0, 0, 0xe0442e); T(B(0.04, 0.4, 0.04), 0, 0.12, 0.2, 0, 0, 0, 0x2a2a2a); break;
    case 22:    // 耳機
      T(Tor(0.3, 0.035, Math.PI), 0, 0, 0, 0, 0, 0, 0x2a2a2e);
      [-0.3, 0.3].forEach(function (x) { T(C(0.14, 0.1), x, -0.04, 0, 0, 0, H, 0x2a2a2e); T(C(0.12, 0.11), x, -0.04, 0, 0, 0, H, 0xd23a3a); }); break;
    case 31:    // 映像管電視
      T(B(0.7, 0.54, 0.5), 0, 0, 0, 0, 0, 0, 0x5a4636); T(B(0.48, 0.38, 0.02), -0.06, 0.02, 0.26, 0, 0, 0, 0x2d3a3a);
      T(C(0.03, 0.04), 0.27, 0.12, 0.26, H, 0, 0, 0xc8c0a8); T(C(0.03, 0.04), 0.27, -0.02, 0.26, H, 0, 0, 0xc8c0a8);
      T(C(0.008, 0.5), -0.1, 0.45, 0, 0, 0, 0.5, 0xbfc5cc); T(C(0.008, 0.5), 0.1, 0.45, 0, 0, 0, -0.5, 0xbfc5cc); break;
    case 32:    // 錄音帶
      T(B(0.62, 0.4, 0.07), 0, 0, 0, 0, 0, 0, 0x1f1f22); T(B(0.48, 0.18, 0.075), 0, 0.06, 0, 0, 0, 0, 0xf0e2c0);
      [-0.14, 0.14].forEach(function (x) { T(C(0.06, 0.08), x, 0.06, 0, H, 0, 0, 0xfafafa); T(C(0.025, 0.085), x, 0.06, 0, H, 0, 0, 0x3a3a3a); }); break;
    case 41:    // 泰迪熊
      T(S(0.22), 0, -0.08, 0, 0, 0, 0, 0xb07a44); T(S(0.17), 0, 0.24, 0, 0, 0, 0, 0xb07a44); T(S(0.07), 0, 0.2, 0.15, 0, 0, 0, 0xe0c090);
      T(S(0.065), -0.13, 0.38, 0, 0, 0, 0, 0xb07a44); T(S(0.065), 0.13, 0.38, 0, 0, 0, 0, 0xb07a44); T(S(0.025), 0, 0.22, 0.21, 0, 0, 0, 0x1a1a1a);
      T(S(0.02), -0.06, 0.28, 0.15, 0, 0, 0, 0x1a1a1a); T(S(0.02), 0.06, 0.28, 0.15, 0, 0, 0, 0x1a1a1a);
      [[-0.2, -0.02], [0.2, -0.02], [-0.11, -0.28], [0.11, -0.28]].forEach(function (q) { T(S(0.08), q[0], q[1], 0.04, 0, 0, 0, 0xb07a44); }); break;
    case 42:    // 小黃鴨
      T(S(0.24), 0, -0.06, 0, 0, 0, 0, 0xffd21f); T(S(0.15), 0, 0.2, 0.08, 0, 0, 0, 0xffd21f);
      T(Cy(0.02, 0.07, 0.14, 8), 0, 0.18, 0.26, H, 0, 0, 0xff8a1f); T(S(0.025), -0.07, 0.25, 0.2, 0, 0, 0, 0x1a1a1a); T(S(0.025), 0.07, 0.25, 0.2, 0, 0, 0, 0x1a1a1a); break;
    case 43:    // 玩具車
      T(B(0.6, 0.16, 0.3), 0, -0.04, 0, 0, 0, 0, 0xd23a3a); T(B(0.32, 0.14, 0.28), -0.04, 0.1, 0, 0, 0, 0, 0xd23a3a); T(B(0.3, 0.1, 0.285), -0.04, 0.1, 0, 0, 0, 0, 0x9fd8f0);
      [[-0.2, 0.15], [0.2, 0.15], [-0.2, -0.15], [0.2, -0.15]].forEach(function (q) { T(C(0.07, 0.05), q[0], -0.12, q[1], H, 0, 0, 0x1a1a1a); }); break;
    case 51: {  // 電風扇
      T(C(0.2, 0.05), 0, -0.36, 0, 0, 0, 0, 0xf2f2f2); T(C(0.03, 0.4), 0, -0.14, 0, 0, 0, 0, 0xf2f2f2); T(C(0.08, 0.14), 0, 0.12, -0.04, H, 0, 0, 0xf2f2f2);
      T(Tor(0.25, 0.012), 0, 0.12, 0.06, 0, 0, 0, 0xd0d4d8); for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; T(B(0.1, 0.2, 0.01), Math.cos(a) * 0.12, 0.12 + Math.sin(a) * 0.12, 0.06, 0, 0, a + H, 0x6ac8ff); } break; }
    case 52:    // 電鑽
      T(Cy(0.08, 0.1, 0.42), 0, 0.1, 0, 0, 0, H, 0xf2a21f); T(B(0.1, 0.32, 0.12), 0.06, -0.12, 0, 0, 0, -0.2, 0x2a2a2a);
      T(B(0.2, 0.08, 0.16), 0.1, -0.3, 0, 0, 0, 0, 0x2a2a2a); T(C(0.015, 0.2), -0.3, 0.1, 0, 0, 0, H, 0xbfc5cc); break;
    case 61:    // 金錶
      T(C(0.16, 0.05), 0, 0, 0, H, 0, 0, 0xf2c230); T(C(0.13, 0.055), 0, 0, 0, H, 0, 0, 0xfaf6e8);
      T(B(0.12, 0.3, 0.03), 0, 0.28, -0.01, 0, 0, 0, 0xe0b028); T(B(0.12, 0.3, 0.03), 0, -0.28, -0.01, 0, 0, 0, 0xe0b028);
      T(B(0.01, 0.09, 0.01), 0, 0.04, 0.03, 0, 0, 0, 0x1a1a1a); T(B(0.07, 0.01, 0.01), 0.03, 0, 0.03, 0, 0, 0, 0x1a1a1a); break;
    case 62:    // 獎盃
      T(Cy(0.22, 0.08, 0.32, 18), 0, 0.16, 0, 0, 0, 0, 0xf2c230); T(C(0.03, 0.18), 0, -0.08, 0, 0, 0, 0, 0xf2c230);
      T(B(0.28, 0.1, 0.2), 0, -0.22, 0, 0, 0, 0, 0x3a2a1a); T(Tor(0.08, 0.02, Math.PI), -0.22, 0.18, 0, 0, 0, H, 0xf2c230); T(Tor(0.08, 0.02, Math.PI), 0.22, 0.18, 0, 0, 0, -H, 0xf2c230); break;
    case 71:    // 檯燈
      T(C(0.16, 0.04), 0, -0.34, 0, 0, 0, 0, 0x2a2a2e); T(C(0.02, 0.4), 0.04, -0.14, 0, 0, 0, -0.25, 0x2a2a2e); T(C(0.02, 0.3), 0.12, 0.14, 0, 0, 0, 0.8, 0x2a2a2e);
      T(Cy(0.06, 0.16, 0.18, 16), 0.0, 0.24, 0, 0, 0, 2.2, 0x2fa36b); T(S(0.05), -0.04, 0.2, 0, 0, 0, 0, 0xfff3c0); break;
    case 72:    // 手電筒
      T(C(0.07, 0.5), 0, 0, 0, 0, 0, H, 0x2a2a2e); T(Cy(0.12, 0.08, 0.14, 16), -0.3, 0, 0, 0, 0, H, 0x2a2a2e); T(C(0.105, 0.02), -0.37, 0, 0, 0, 0, H, 0xfff3c0);
      T(B(0.06, 0.03, 0.04), 0.05, 0.075, 0, 0, 0, 0, 0xd23a3a); break;
    case 81:    // 智慧型手機
      T(B(0.32, 0.62, 0.05), 0, 0, 0, 0, 0, 0, 0x1a1a1e); T(B(0.29, 0.56, 0.01), 0, 0, 0.026, 0, 0, 0, 0x2a4a7a);
      T(S(0.02), 0, 0.26, 0.03, 0, 0, 0, 0x0a0a0a); T(C(0.03, 0.01), 0.08, 0.22, -0.03, H, 0, 0, 0x3a3a3a); break;
    case 82:    // 筆記型電腦
      T(B(0.62, 0.03, 0.44), 0, -0.2, 0, 0, 0, 0, 0xb8bec4); T(B(0.54, 0.005, 0.24), 0, -0.183, -0.04, 0, 0, 0, 0x2a2a2e);
      T(B(0.62, 0.42, 0.025), 0, 0.0, -0.24, -0.25, 0, 0, 0xb8bec4); T(B(0.56, 0.36, 0.005), 0, 0.0, -0.225, -0.25, 0, 0, 0x2a5a8a); break;
    case 91:    // 鬧鐘
      T(C(0.24, 0.12), 0, 0, 0, H, 0, 0, 0xd23a3a); T(C(0.2, 0.125), 0, 0, 0, H, 0, 0, 0xfaf6e8);
      T(S(0.09), -0.16, 0.24, 0, 0, 0, 0, 0xc8c8c8); T(S(0.09), 0.16, 0.24, 0, 0, 0, 0, 0xc8c8c8);
      T(C(0.02, 0.14), -0.16, -0.26, 0, 0, 0, 0.4, 0x2a2a2a); T(C(0.02, 0.14), 0.16, -0.26, 0, 0, 0, -0.4, 0x2a2a2a);
      T(B(0.015, 0.14, 0.01), 0, 0.05, 0.07, 0, 0, 0, 0x1a1a1a); T(B(0.1, 0.015, 0.01), 0.04, 0, 0.07, 0, 0, 0, 0x1a1a1a); break;
    case 92:    // 相機
      T(B(0.56, 0.36, 0.22), 0, 0, 0, 0, 0, 0, 0x2a2a2e); T(C(0.13, 0.16), 0.02, -0.02, 0.18, H, 0, 0, 0x1a1a1a); T(C(0.09, 0.165), 0.02, -0.02, 0.18, H, 0, 0, 0x3a5a7a);
      T(B(0.12, 0.06, 0.08), -0.18, 0.2, 0, 0, 0, 0, 0x2a2a2e); T(C(0.03, 0.04), 0.18, 0.2, 0, 0, 0, 0, 0xc8c8c8); break;
    case 101:   // 寶特瓶
      T(C(0.13, 0.46), 0, -0.06, 0, 0, 0, 0, 0x8fd0ee); T(Cy(0.05, 0.13, 0.12), 0, 0.23, 0, 0, 0, 0, 0x8fd0ee);
      T(C(0.05, 0.06), 0, 0.32, 0, 0, 0, 0, 0x2a7ad5); T(C(0.132, 0.14), 0, -0.04, 0, 0, 0, 0, 0x3ab06a); break;
    case 102:   // 茶壺
      T(S(0.24), 0, 0, 0, 0, 0, 0, 0xbfc5cc); T(C(0.16, 0.04), 0, 0.2, 0, 0, 0, 0, 0xbfc5cc); T(S(0.04), 0, 0.25, 0, 0, 0, 0, 0x2a2a2a);
      T(Cy(0.03, 0.06, 0.26), 0.27, 0.04, 0, 0, 0, -0.9, 0xbfc5cc); T(Tor(0.13, 0.025, Math.PI), -0.2, 0.06, 0, 0, 0, H, 0x2a2a2a); break;
    case 103:   // 牛奶盒
      T(B(0.3, 0.46, 0.3), 0, -0.04, 0, 0, 0, 0, 0xfafafa); T(B(0.302, 0.16, 0.302), 0, -0.1, 0, 0, 0, 0, 0x3a7bd5);
      T(new THREE.ConeGeometry(0.22, 0.14, 4), 0, 0.26, 0, 0, Math.PI / 4, 0, 0xfafafa); T(B(0.04, 0.06, 0.04), 0.06, 0.32, 0, 0, 0, 0, 0xd23a3a); break;
    default: return salvageGeo(k);
  }
  return mergeGeos(P);
}
/** 每種回收物有幾款造型（第 0 款是原本的） */
const REAL_VARIANTS = [3, 3, 3, 3, 4, 3, 3, 3, 3, 3, 4];

function mergeGeos(list) {
  let n = 0;
  const parts = list.map(function (e) {
    const src = e[0], sh = src.userData && src.userData.shade, g = src.index ? src.toNonIndexed() : src.clone();
    const cnt = g.attributes.position.count, p0 = g.attributes.position.array, shade = new Float32Array(cnt);
    for (let k = 0; k < cnt; k++) shade[k] = sh ? sh(p0, k) : 1;   // 用變形前的座標算明暗
    g.applyMatrix4(e[1]); n += cnt; return [g, new THREE.Color(e[2] == null ? 0xffffff : e[2]), shade];
  });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
  parts.forEach(function (pc) {
    const g = pc[0], c = pc[1], sd = pc[2], cnt = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    for (let k = 0; k < cnt; k++) { col[(o + k) * 3] = c.r * sd[k]; col[(o + k) * 3 + 1] = c.g * sd[k]; col[(o + k) * 3 + 2] = c.b * sd[k]; }
    o += cnt; g.dispose();
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
function M4(x, y, z, rx, ry, rz, sx, sy, sz) { const m = new THREE.Matrix4(); m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(sx || 1, sy || sx || 1, sz || sx || 1)); return m; }
// 一片下垂的棕櫚葉：沿著葉脈往外、兩側往下摺成 V 形
function frondGeo(len, wid, droop) {
  const seg = 9, pos = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, x = t * len, y = -droop * t * t, w = wid * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (1 - t * 0.35);
    pos.push(x, y, 0, x, y - w * 0.35, w, x, y - w * 0.35, -w);
  }
  for (let i = 0; i < seg; i++) { const a = i * 3, b = a + 3; idx.push(a, b, a + 1, a + 1, b, b + 1, a, a + 2, b, a + 2, b + 2, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const treeCache = {};
function palmGeos() {
  if (treeCache.palm) return treeCache.palm;
  const tr = [], lv = []; let x = 0, y = 0, a = 0;
  for (let i = 0; i < 7; i++) {   // 微彎的樹幹，一節一節，深淺交錯
    const h = 0.52, r0 = 0.2 - i * 0.013, cg = new THREE.CylinderGeometry(r0 - 0.012, r0, h, 8);
    a += 0.035; tr.push([cg, M4(x, y + h / 2, 0, 0, 0, -a), i % 2 ? 0x8a6238 : 0x9b7346]);
    x += Math.sin(a) * h; y += Math.cos(a) * h;
  }
  for (let k = 0; k < 3; k++) tr.push([new THREE.SphereGeometry(0.11, 8, 6), M4(x + Math.cos(k * 2.1) * 0.13, y - 0.12, Math.sin(k * 2.1) * 0.13), 0x6b4a22]);
  for (let j = 0; j < 9; j++) {   // 9 片外圈下垂葉＋3 片向上的嫩葉
    const ang = j / 9 * Math.PI * 2 + (j % 2) * 0.2, fg = frondGeo(2.1 + (j % 3) * 0.25, 0.42, 1.0 + (j % 2) * 0.35);
    lv.push([fg, M4(x, y + 0.05, 0, 0, ang, 0.28), j % 3 ? 0x3c9a48 : 0x2f8a3e]);
  }
  for (let j = 0; j < 3; j++) lv.push([frondGeo(1.3, 0.3, 0.2), M4(x, y + 0.1, 0, 0, j * 2.1 + 0.5, 0.9), 0x58b45a]);
  treeCache.palm = [mergeGeos(tr), mergeGeos(lv)]; return treeCache.palm;
}
function pineGeos(snowy) {
  const key = snowy ? 'pineS' : 'pine';
  if (treeCache[key]) return treeCache[key];
  const tr = [[new THREE.CylinderGeometry(0.1, 0.16, 1.2, 7), M4(0, 0.6, 0), 0x6a4a30]], lv = [];
  const tiers = [[1.15, 1.5, 0.9], [0.95, 1.35, 1.6], [0.72, 1.2, 2.3], [0.45, 1.0, 2.95]];
  tiers.forEach(function (t, i) {
    const g = new THREE.ConeGeometry(t[0], t[1], 10); g.userData.shade = function (p, k) { return 0.78 + (p[k * 3 + 1] + t[1] / 2) / t[1] * 0.32; };
    lv.push([g, M4(0, t[2], 0, 0, i * 0.4, 0), i % 2 ? 0x2f6b3a : 0x2a6034]);
    if (snowy) lv.push([new THREE.ConeGeometry(t[0] * 0.62, t[1] * 0.42, 10), M4(0, t[2] + t[1] * 0.3, 0, 0, i * 0.4, 0), 0xf4f8fb]);
  });
  treeCache[key] = [mergeGeos(tr), mergeGeos(lv)]; return treeCache[key];
}
// 同一種樹全部用 InstancedMesh：不管幾棵都只畫兩次
function plantTrees(geos, spots, cellInst) {
  const mat = litMat({ vertexColors: true, side: THREE.DoubleSide }), tm = litMat({ vertexColors: true });
  const a = new THREE.InstancedMesh(geos[0], tm, spots.length), b = new THREE.InstancedMesh(geos[1], mat, spots.length);
  spots.forEach(function (s, i) { const m = M4(s[0], s[1], s[2], 0, s[3], 0, s[4], s[4], s[4]); a.setMatrixAt(i, m); b.setMatrixAt(i, m); if (s[5] != null) { (cellInst[s[5]] = cellInst[s[5]] || []).push([a, i], [b, i]); } });
  a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true; return [a, b];
}
/** 天空：漸層＋太陽光暈＋慢慢飄的雲；晚上換成會閃的星星和月亮。最後才畫，被牆擋住的部分不用算 */
function makeSky(top, hor, o) {
  o = o || {}; const night = o.night ? 1 : 0, u = {
    uT: { value: new THREE.Color(top) }, uB: { value: new THREE.Color(hor) }, uS: { value: new THREE.Color(o.sun || 0xfff2d8) }, uD: { value: new THREE.Vector3(18, night ? 17 : 13, 12).normalize() }, uN: { value: night }, uC: { value: o.cloud == null ? 0.5 : o.cloud }, uTm: { value: 0 }, uQ: { value: 1 } };
  const m = new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uT, uB, uS, uD; uniform float uN, uC, uTm, uQ; varying vec3 vP;
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
float fb(vec2 p){ return ns(p) * 0.55 + ns(p * 2.13 + 7.1) * 0.28 + ns(p * 4.37 + 3.3) * 0.17; }
void main(){
  vec3 d = normalize(vP); float h = clamp(d.y, 0.0, 1.0); vec3 c = mix(uB, uT, pow(h, 0.5)) * 1.12; float s = max(dot(d, uD), 0.0);
  if (uN > 0.5) {
    vec3 aa = abs(d); vec2 g = (aa.y > max(aa.x, aa.z) ? d.xz / aa.y : aa.x > aa.z ? d.zy / aa.x + 5.0 : d.xy / aa.z + 11.0) * 30.0, id = floor(g); float r = h2(id); vec2 q = fract(g) - 0.5 - (vec2(h2(id + 3.7), h2(id + 9.1)) - 0.5) * 0.6;
    float st = smoothstep(0.13, 0.0, length(q)) * step(0.8, r) * (0.55 + 0.45 * sin(uTm * (1.0 + r * 3.0) + r * 40.0)) * smoothstep(0.03, 0.2, h); c += vec3(0.85, 0.92, 1.0) * st;
    float md = smoothstep(0.99895, 0.9991, s); c = mix(c, vec3(1.0, 0.97, 0.86) * (0.86 + 0.14 * ns(d.xy * 60.0)), md); c += vec3(0.55, 0.62, 0.9) * (pow(s, 220.0) * 0.55 + pow(s, 18.0) * 0.2) * (1.0 - md);
  } else c += uS * (smoothstep(0.9979, 0.9990, s) * 4.0 + pow(s, 260.0) * 1.1 + pow(s, 40.0) * 0.4 + pow(s, 7.0) * 0.16);
  if (uQ > 0.5 && d.y > 0.015) {
    vec2 uv = d.xz / (d.y + 0.16) * 1.15 + vec2(uTm * 0.012, uTm * 0.004); float n = fb(uv), k = smoothstep(0.64 - uC * 0.36, 0.84 - uC * 0.3, n) * smoothstep(0.015, 0.2, d.y);
    float lt = clamp((n - fb(uv + uD.xz * 0.16)) * 3.2 + 0.62, 0.0, 1.0); vec3 hi = uN > 0.5 ? vec3(0.34, 0.36, 0.55) : mix(vec3(1.0), uS, 0.45) * (1.55 + pow(s, 6.0) * 0.9), lo = mix(uB, uT, 0.45) * (uN > 0.5 ? 0.9 : 1.02); c = mix(c, mix(lo, hi, lt), k * (uN > 0.5 ? 0.5 : 0.86));
  }
  c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.45), 0.0); gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
}` });
  const q = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 18), m); q.userData.sky = u; return q;
}
// 牆面：依地圖畫不同的材質，再加上「底部變暗、頂部微亮」讓牆像是站在地上
function makeWallTex(style, base) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const g = cv.getContext('2d'); g.scale(4, 4); g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  const R = Math.random, rgba = function (c, a) { return 'rgba(' + c + ',' + a + ')'; };
  if (style === 'beach') {   // 砂岩砌塊
    for (let y = 0; y < 128; y += 16) { const off = (y / 16) % 2 ? 0 : 20; for (let x = -off; x < 128; x += 40) { g.fillStyle = rgba(R() < 0.5 ? '255,240,210' : '60,40,20', (0.05 + R() * 0.08).toFixed(2)); g.fillRect(x + 1, y + 1, 38, 14); } g.fillStyle = 'rgba(60,40,20,.28)'; g.fillRect(0, y, 128, 1); }
    for (let y = 0; y < 128; y += 16) for (let x = ((y / 16) % 2 ? 0 : 20); x < 128; x += 40) { g.fillStyle = 'rgba(60,40,20,.28)'; g.fillRect(x, y, 1, 16); }
  } else if (style === 'forest') {   // 樹籬：很多片葉子
    for (let i = 0; i < 900; i++) { const v = R(); g.fillStyle = v < 0.45 ? 'rgba(20,45,15,.45)' : v < 0.8 ? 'rgba(90,140,60,.4)' : 'rgba(150,190,90,.35)'; g.beginPath(); g.ellipse(R() * 128, R() * 128, 1.2 + R() * 2.2, 0.8 + R() * 1.2, R() * 3, 0, 6.3); g.fill(); }
  } else if (style === 'snow') {   // 木屋：橫的原木
    for (let y = 0; y < 128; y += 14) { const gr = g.createLinearGradient(0, y, 0, y + 14); gr.addColorStop(0, 'rgba(255,220,180,.18)'); gr.addColorStop(0.6, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(30,15,5,.45)'); g.fillStyle = gr; g.fillRect(0, y, 128, 14); for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(40,20,8,.25)'; g.fillRect(R() * 128, y + 3 + R() * 8, 6 + R() * 18, 0.6); } }
  } else if (style === 'park') {   // 紅白直條圍板，舊舊的
    for (let x = 0; x < 128; x += 16) { if ((x / 16) % 2) { g.fillStyle = '#efe6d6'; g.fillRect(x, 0, 16, 128); } g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, 0, 1, 128); }
    for (let i = 0; i < 160; i++) { g.fillStyle = rgba(R() < 0.5 ? '90,60,40' : '255,255,255', (0.08 + R() * 0.15).toFixed(2)); g.fillRect(R() * 128, R() * 128, 1 + R() * 4, 0.6 + R() * 2); }
    g.fillStyle = '#3a3330'; g.fillRect(0, 0, 128, 5); g.fillRect(0, 123, 128, 5);
  } else if (style === 'hospital') {   // 醫院牆：白綠瓷磚、縫線、腰線
    for (let y = 0; y < 128; y += 16) for (let x = 0; x < 128; x += 16) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x, y, 16, 1); g.fillRect(x, y, 1, 16); }
    g.fillStyle = 'rgba(60,140,115,.55)'; g.fillRect(0, 84, 128, 6); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 84, 128, 1);
  } else if (style === 'site') {   // 清水模：模板線、繫桿孔、底部警示條
    for (let x = 0; x <= 128; x += 64) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, 0, 1, 128); }
    g.fillRect(0, 42, 128, 1); g.fillRect(0, 85, 128, 1);
    for (let y = 21; y < 128; y += 42) for (let x = 16; x < 128; x += 32) { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(x, y, 1.4, 0, 6.3); g.fill(); }
    for (let i = 0; i < 40; i++) { const x = R() * 128, y = R() * 128, gr = g.createRadialGradient(x, y, 0, x, y, 8 + R() * 14); gr.addColorStop(0, rgba(R() < 0.5 ? '0,0,0' : '255,255,255', 0.06)); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
    for (let x = -12; x < 140; x += 12) { g.fillStyle = '#e8b400'; g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 6, 128); g.lineTo(x + 14, 118); g.lineTo(x + 8, 118); g.fill(); g.fillStyle = '#1e1a16'; g.beginPath(); g.moveTo(x + 6, 128); g.lineTo(x + 12, 128); g.lineTo(x + 20, 118); g.lineTo(x + 14, 118); g.fill(); }
  }
  if (style === 'garage') {   // 停車場：黃色柱邊、水泥接縫
    for (let x = 0; x < 128; x += 64) { g.fillStyle = 'rgba(230,185,40,.6)'; g.fillRect(x, 0, 6, 128); }
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, 60, 128, 1.2);
  } else if (style === 'subway') {   // 地鐵：白色瓷磚、藍色腰線、塗鴉點
    for (let y = 0; y < 128; y += 8) for (let x = 0; x < 128; x += 8) { g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(x, y, 8, 0.8); g.fillRect(x, y, 0.8, 8); }
    g.fillStyle = 'rgba(30,70,140,.7)'; g.fillRect(0, 100, 128, 6);
    for (let i = 0; i < 14; i++) { g.fillStyle = rgba(R() < 0.5 ? '200,60,40' : '60,160,90', 0.5); g.beginPath(); g.arc(R() * 128, 20 + R() * 60, 1 + R() * 2, 0, 6.3); g.fill(); }
  } else if (style === 'dock') {   // 碼頭：波浪鐵皮
    for (let x = 0; x < 128; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, 'rgba(0,0,0,.25)'); gr.addColorStop(0.5, 'rgba(255,220,170,.12)'); gr.addColorStop(1, 'rgba(0,0,0,.25)'); g.fillStyle = gr; g.fillRect(x, 0, 16, 128); }
    g.fillStyle = 'rgba(40,30,20,.5)'; g.fillRect(0, 118, 128, 4);
  } else if (style === 'library') {   // 圖書館：書架層板、各色書脊
    for (let y = 0; y < 128; y += 32) { g.fillStyle = 'rgba(40,25,10,.55)'; g.fillRect(0, y, 128, 3); for (let x = 2; x < 126; x += 4) { if (R() < 0.8) { g.fillStyle = rgba(['120,40,30', '40,70,110', '60,100,50', '150,120,50', '90,60,100'][Math.floor(R() * 5)], 0.75); g.fillRect(x, y + 6 + R() * 2, 2.5, 22 + R() * 3); } } }
  } else if (style === 'crypt') {   // 墓穴：石磚、苔痕、裂縫
    for (let y = 0; y < 128; y += 16) for (let x = ((y / 16) % 2 ? 0 : 16); x < 128; x += 32) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, y, 1, 16); g.fillRect(x, y, 32, 1); }
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(60,110,70,.3)'; g.beginPath(); g.ellipse(R() * 128, R() * 128, 4 + R() * 6, 2 + R() * 3, R() * 3, 0, 6.3); g.fill(); }
  } else if (style === 'station') {   // 加油站：白色面板、紅色腰線、藍色上緣
    for (let x = 0; x <= 128; x += 32) { g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x, 0, 1, 128); }
    g.fillStyle = 'rgba(200,40,40,.75)'; g.fillRect(0, 108, 128, 8); g.fillStyle = 'rgba(40,120,220,.6)'; g.fillRect(0, 4, 128, 4);
  } else if (style === 'rest') {   // 休息站：金屬壁板、橫向排水線
    for (let y = 0; y < 128; y += 12) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, y, 128, 1.2); const gr = g.createLinearGradient(0, y, 0, y + 12); gr.addColorStop(0, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, y, 128, 12); }
  } else if (style === 'fair') {   // 遊樂園：粉白直條（嘉年華）
    for (let x = 0; x < 128; x += 16) { if ((x / 16) % 2) { g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(x, 0, 8, 128); } }
    g.fillStyle = 'rgba(255,90,160,.5)'; g.fillRect(0, 0, 128, 4);
  } else if (style === 'field') {   // 操場：紅磚、白色踢腳線
    for (let y = 0; y < 128; y += 8) for (let x = ((y / 8) % 2 ? 0 : 8); x < 128; x += 16) { g.fillStyle = 'rgba(120,50,30,.22)'; g.fillRect(x, y, 15, 7); g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x, y + 7, 15, 0.6); }
    g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(0, 118, 128, 5);
  } else if (style === 'market') {   // 夜市：磚牆＋色布招牌條
    for (let y = 0; y < 128; y += 10) for (let x = ((y / 10) % 2 ? 0 : 8); x < 128; x += 16) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, y, 0.8, 10); }
    for (let x = 0; x < 128; x += 24) { g.fillStyle = (x / 24) % 2 ? 'rgba(240,200,80,.7)' : 'rgba(220,60,50,.7)'; g.fillRect(x, 0, 12, 10); }
  }
  for (let i = 0; i < 2500; i++) { g.fillStyle = 'rgba(0,0,0,' + (R() * 0.06).toFixed(3) + ')'; g.fillRect(R() * 128, R() * 128, 0.35, 0.35); }
  const ao = g.createLinearGradient(0, 128, 0, 80); ao.addColorStop(0, 'rgba(0,0,0,.38)'); ao.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = ao; g.fillRect(0, 80, 128, 48);
  const hi = g.createLinearGradient(0, 0, 0, 10); hi.addColorStop(0, 'rgba(255,255,255,.16)'); hi.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = hi; g.fillRect(0, 0, 128, 10);
  const t = new THREE.CanvasTexture(cv); t.anisotropy = maxAniso; return t;
}
// 地面：沙紋、草地、雪地、地磚、工地泥土
function makeFloorTex(style, base) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const g = cv.getContext('2d'); g.scale(4, 4); g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  const R = Math.random;
  for (let i = 0; i < 40; i++) { const x = R() * 128, y = R() * 128, r = 12 + R() * 30, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, R() < 0.5 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.08)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  if (style === 'beach') {
    g.lineWidth = 0.8;
    for (let k = 0; k < 14; k++) { const y0 = k * 9.2 + R() * 3; g.strokeStyle = 'rgba(120,90,40,.16)'; g.beginPath(); for (let x = 0; x <= 128; x += 4) g.lineTo(x, y0 + Math.sin(x * 0.09 + k) * 2.2); g.stroke(); g.strokeStyle = 'rgba(255,250,230,.2)'; g.beginPath(); for (let x = 0; x <= 128; x += 4) g.lineTo(x, y0 + 1.2 + Math.sin(x * 0.09 + k) * 2.2); g.stroke(); }
  } else if (style === 'forest') {
    for (let i = 0; i < 7; i++) { const x = R() * 128, y = R() * 128, r = 6 + R() * 12, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(110,85,50,.5)'); gr.addColorStop(1, 'rgba(110,85,50,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
    for (let i = 0; i < 2600; i++) { const v = R(); g.strokeStyle = v < 0.4 ? 'rgba(40,70,25,.4)' : v < 0.8 ? 'rgba(130,170,80,.35)' : 'rgba(180,200,110,.3)'; g.lineWidth = 0.5; const x = R() * 128, y = R() * 128; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 1.5, y - 1.5 - R() * 2); g.stroke(); }
  } else if (style === 'snow') {
    for (let i = 0; i < 30; i++) { const x = R() * 128, y = R() * 128, r = 8 + R() * 16, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(150,175,205,.18)'); gr.addColorStop(1, 'rgba(150,175,205,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
    for (let i = 0; i < 500; i++) { g.fillStyle = 'rgba(255,255,255,' + (0.4 + R() * 0.6).toFixed(2) + ')'; g.fillRect(R() * 128, R() * 128, 0.5, 0.5); }
  } else if (style === 'park') {
    for (let y = 0; y < 128; y += 32) for (let x = 0; x < 128; x += 32) { g.fillStyle = 'rgba(' + (R() < 0.5 ? '0,0,0' : '255,255,255') + ',' + (0.03 + R() * 0.06).toFixed(2) + ')'; g.fillRect(x + 1, y + 1, 30, 30); }
    g.fillStyle = 'rgba(60,45,30,.35)'; for (let k = 0; k <= 128; k += 32) { g.fillRect(k, 0, 1, 128); g.fillRect(0, k, 128, 1); }
    g.strokeStyle = 'rgba(50,40,30,.3)'; g.lineWidth = 0.5; for (let i = 0; i < 6; i++) { let x = R() * 128, y = R() * 128; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (R() - 0.5) * 10; y += (R() - 0.5) * 10; g.lineTo(x, y); } g.stroke(); }
  } else if (style === 'hospital') {   // 醫院地磚：棋盤格、深色縫
    for (let y = 0; y < 128; y += 32) for (let x = 0; x < 128; x += 32) { if (((x + y) / 32) % 2) { g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(x, y, 32, 32); } }
    g.fillStyle = 'rgba(70,80,75,.35)'; for (let k = 0; k <= 128; k += 32) { g.fillRect(k, 0, 1, 128); g.fillRect(0, k, 128, 1); }
  } else if (style === 'site') {
    for (let i = 0; i < 1400; i++) { g.fillStyle = R() < 0.5 ? 'rgba(60,45,30,.35)' : 'rgba(200,185,160,.3)'; g.fillRect(R() * 128, R() * 128, 0.6 + R(), 0.6 + R()); }
    g.fillStyle = 'rgba(50,38,25,.18)'; g.fillRect(40, 0, 9, 128); g.fillRect(78, 0, 9, 128);
    for (let y = 0; y < 128; y += 4) { g.fillStyle = 'rgba(40,30,20,.12)'; g.fillRect(40, y, 9, 1.5); g.fillRect(78, y, 9, 1.5); }
  }
  if (style === 'garage') {   // 停車格線
    g.fillStyle = 'rgba(255,255,255,.55)'; for (let y = 40; y < 128; y += 44) g.fillRect(0, y, 128, 2);
    for (let x = 0; x < 128; x += 42) g.fillRect(x, 40, 2, 88);
    g.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(R() * 128, R() * 128, 6 + R() * 8, 3 + R() * 4, 0, 0, 6.3); g.fill(); }
  } else if (style === 'subway') {   // 軌道與枕木
    for (let y = 0; y < 128; y += 10) { g.fillStyle = 'rgba(60,40,25,.5)'; g.fillRect(0, y, 128, 3); }
    g.fillStyle = 'rgba(160,168,180,.55)'; g.fillRect(36, 0, 3, 128); g.fillRect(89, 0, 3, 128);
  } else if (style === 'dock') {   // 木板地
    for (let y = 0; y < 128; y += 16) { g.fillStyle = 'rgba(30,18,8,.45)'; g.fillRect(0, y, 128, 1.5); for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(60,35,15,.18)'; g.fillRect(R() * 128, y + 3 + R() * 10, 20 + R() * 30, 0.7); } }
  } else if (style === 'library') {   // 木地板斜紋
    g.strokeStyle = 'rgba(60,35,15,.3)'; g.lineWidth = 1; for (let k = -128; k < 256; k += 16) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 128, 128); g.stroke(); }
  } else if (style === 'crypt') {   // 石板地
    g.fillStyle = 'rgba(0,0,0,.4)'; for (let y = 0; y < 128; y += 32) g.fillRect(0, y, 128, 1.5); for (let x = 0; x < 128; x += 42) g.fillRect(x, 0, 1.5, 128);
    for (let i = 0; i < 10; i++) { g.fillStyle = 'rgba(120,30,30,.12)'; g.beginPath(); g.ellipse(R() * 128, R() * 128, 5 + R() * 6, 3 + R() * 4, 0, 0, 6.3); g.fill(); }
  } else if (style === 'station') {   // 油漬水泥
    for (let i = 0; i < 16; i++) { const x = R() * 128, y = R() * 128, r = 4 + R() * 9, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(20,20,25,.35)'); gr.addColorStop(1, 'rgba(20,20,25,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  } else if (style === 'rest') {   // 停車場柏油與中央虛線
    g.fillStyle = 'rgba(245,200,60,.7)'; for (let y = 0; y < 128; y += 24) g.fillRect(63, y, 2, 12);
  } else if (style === 'fair') {   // 木棧道
    for (let x = 0; x < 128; x += 20) { g.fillStyle = 'rgba(80,50,30,.25)'; g.fillRect(x, 0, 1.2, 128); }
  } else if (style === 'field') {   // 草皮條紋與白線
    for (let x = 0; x < 128; x += 32) { g.fillStyle = (x / 32) % 2 ? 'rgba(255,255,255,.08)' : 'rgba(0,60,0,.08)'; g.fillRect(x, 0, 32, 128); }
    g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(0, 63, 128, 1.5); g.beginPath(); g.arc(64, 64, 14, 0, 6.3); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.5; g.stroke();
  } else if (style === 'market') {   // 石板路
    for (let y = 0; y < 128; y += 16) for (let x = ((y / 16) % 2 ? 0 : 16); x < 128; x += 32) { g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 1; g.strokeRect(x + 1, y + 1, 30, 14); }
  }
  for (let i = 0; i < 3000; i++) { g.fillStyle = 'rgba(0,0,0,' + (R() * 0.05).toFixed(3) + ')'; g.fillRect(R() * 128, R() * 128, 0.3, 0.3); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; return t;
}
let wallsMesh = null, wallIdx = {}, cellTopH = {}, brokenVis = {}, cellInst = {}, brokenSave = {};
// 每格牆的實際高度（外景的牆比室內矮，站在牆上要用這格的高度，不能一律用室內牆高）
function topAt(x, z) { const k = Math.floor(z / CS) * W.COLS + Math.floor(x / CS); return cellTopH[k] != null ? cellTopH[k] : WH; }
// 炸開的牆過一段時間長回來：還原那一格的牆與布景矩陣、重畫小地圖
function healWall(c, r) {
  const key = r * W.COLS + c;
  if (!brokenVis[key]) return;
  brokenVis[key] = false;
  W.restoreCell(c, r);
  (brokenSave[key] || []).forEach(function (q) { q[0].setMatrixAt(q[1], q[2]); q[0].instanceMatrix.needsUpdate = true; });
  delete brokenSave[key];
  buildMini();
}
// 牆被炸開：藏起那一格牆（和它上面的布景）、噴碎塊、重畫小地圖
function showBreak(c, r, quiet) {
  const key = r * W.COLS + c;
  if (brokenVis[key]) return;
  brokenVis[key] = true;
  W.breakWall(c, r);   // 房主／單人已經炸過了，這裡只對其他玩家的地圖生效
  // 記下原本的牆與裝飾矩陣，過一段時間長回來時用
  const save = [], tmp = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  if (wallsMesh && wallIdx[key] != null) { wallsMesh.getMatrixAt(wallIdx[key], tmp); save.push([wallsMesh, wallIdx[key], tmp.clone()]); wallsMesh.setMatrixAt(wallIdx[key], zero); wallsMesh.instanceMatrix.needsUpdate = true; }
  if (level) level.children.filter(function (o) { return o.userData && o.userData.cell === key; }).forEach(function (o) { level.remove(o); });
  (cellInst[key] || []).forEach(function (q) { q[0].getMatrixAt(q[1], tmp); save.push([q[0], q[1], tmp.clone()]); q[0].setMatrixAt(q[1], zero); q[0].instanceMatrix.needsUpdate = true; });
  brokenSave[key] = save;
  // 缺口旁貼牆的木箱、鐵桶一起炸掉（不然會擋住新開的路）
  const bx = c * CS + CS / 2, bz = r * CS + CS / 2, near = function (x, z) { return Math.abs(x - bx) < CS / 2 + 0.9 && Math.abs(z - bz) < CS / 2 + 0.9; };
  solids = solids.filter(function (q) { return q[3] >= 2 || !near(q[0], q[1]); });   // 櫃子（高 2.1，半徑 0.3）留著
  if (level) level.children.filter(function (o) { const t = o.isMesh && !o.isInstancedMesh && o.geometry && o.geometry.type; return (t === 'BoxGeometry' || t === 'CylinderGeometry') && o.position.y < 1.6 && near(o.position.x, o.position.z); }).forEach(function (o) { level.remove(o); });
  buildMini();
  if (quiet) return;
  const cx = bx, cz = bz, bits = [], col = new THREE.Color(W.theme.wall);
  for (let i = 0; i < 16; i++) {
    const s = 0.18 + Math.random() * 0.4, m = part(new THREE.BoxGeometry(s, s, s), new THREE.MeshLambertMaterial({ color: col }), cx + (Math.random() - 0.5) * CS * 0.8, 0.4 + Math.random() * 2, cz + (Math.random() - 0.5) * CS * 0.8);
    m.userData.v = [(Math.random() - 0.5) * 7, 2 + Math.random() * 5, (Math.random() - 0.5) * 7]; scene.add(m); bits.push(m);
  }
  showCloud(cx, cz);
  const t0 = Date.now(); let last = t0;
  const id = setInterval(function () {
    const now = Date.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    bits.forEach(function (m) { const v = m.userData.v; v[1] -= 16 * dt; m.position.x += v[0] * dt; m.position.z += v[2] * dt; m.position.y = Math.max(m.geometry.parameters.height / 2, m.position.y + v[1] * dt); if (m.position.y <= m.geometry.parameters.height / 2 + 0.001) { v[0] *= 0.8; v[2] *= 0.8; } m.rotation.x += v[0] * dt; m.rotation.z += v[2] * dt; });
    if (now - t0 > 2600) { clearInterval(id); bits.forEach(function (m) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); }); }
  }, 30);
  const d = Math.hypot(cx - me.x, cz - me.z);
  Sfx.noise(0.7, Math.max(0.06, 0.45 - d * 0.012)); Sfx.tone(90, 0.5, 'sawtooth', Math.max(0.04, 0.3 - d * 0.008), 30);
  if (d < 14) shakeT = Math.max(shakeT, 0.5 - d * 0.03);
}
let solids = [];   // 擺設的碰撞圓（櫃子、木箱、鐵桶）：[x, z, 半徑, 高度]
// 腳的高度 y 已經高過擺設頂端就不擋（跳上木箱、鐵桶）
function hitSolid(x, z, y) { for (let i = 0; i < solids.length; i++) { const q = solids[i]; if ((y || 0) < (q[3] || 9) - 0.3 && Math.hypot(q[0] - x, q[1] - z) < q[2] + 0.34) return true; } return false; }
// 這個位置腳下的高度：站在擺設上就是它的頂端
function groundAt(x, z) { let g = W.isWall(Math.floor(x / CS), Math.floor(z / CS)) ? topAt(x, z) : 0; /* 站在牆頂 */ for (let i = 0; i < solids.length; i++) { const q = solids[i]; if (q[3] && q[3] < 1.5 && Math.hypot(q[0] - x, q[1] - z) < q[2] + 0.12) g = Math.max(g, q[3]); } return g; }
let vanRing = null, inBaseNow = false;
let level = null, builtMap = -1, ambient = null, hemi = null, sun = null, torchBase = 2.2;

/* ---------- 小地圖（每張地圖自動產生；北方固定朝上，點一下放大） ---------- */
const MC = 10;   // 每格的像素
let mini = null, miniCtx = null, miniBase = null, miniT = 0;
function buildMini() {
  mini = $('mini'); if (!mini) return;
  const COLS = W.COLS, ROWS = W.ROWS;
  mini.width = COLS * MC; mini.height = ROWS * MC; mini.style.aspectRatio = COLS + ' / ' + ROWS;
  miniCtx = mini.getContext('2d');
  miniBase = document.createElement('canvas'); miniBase.width = mini.width; miniBase.height = mini.height;
  const g = miniBase.getContext('2d');
  g.fillStyle = 'rgba(9,13,22,.78)'; g.fillRect(0, 0, mini.width, mini.height);
  g.fillStyle = 'rgba(120,160,230,.28)';
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (W.MAP[r][c] !== '#') g.fillRect(c * MC, r * MC, MC, MC);
  // 回收車
  const v = W.VAN, k = MC / CS;
  g.fillStyle = '#ffd27a'; towerMeshes.forEach(function (t) { g.fillRect(t.position.x * k - MC * 0.3, t.position.z * k - MC * 0.3, MC * 0.6, MC * 0.6); });   // 砲塔
  g.fillStyle = '#5fb4e6'; (W.lockers || []).forEach(function (q) { g.fillRect(q[0] * k - MC * 0.25, q[1] * k - MC * 0.25, MC * 0.5, MC * 0.5); });   // 櫃子
  g.fillStyle = '#ffc24a'; g.fillRect(v[0] * k - MC * 0.45, v[1] * k - MC * 0.45, MC * 0.9, MC * 0.9);
  g.fillStyle = '#1b1305'; g.font = 'bold ' + (MC * 0.8) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('車', v[0] * k, v[1] * k + 0.5);
}
function drawMini(L) {
  if (!miniCtx) return;
  const g = miniCtx, k = MC / CS;
  g.clearRect(0, 0, mini.width, mini.height);
  g.drawImage(miniBase, 0, 0);
  if (view.zone) {   // 廢墟生存戰安全區
    g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.arc(view.zone[0] * k, view.zone[1] * k, Math.max(1, view.zr * k), 0, Math.PI * 2); g.stroke();
    view.items.forEach(function (it) { if (it.kind !== 23 || !it.mesh.visible || it.x < 0) return; const a = MC * (0.7 + 0.15 * Math.sin(Date.now() / 200)), X = it.x * k, Y = it.z * k; g.fillStyle = '#ff7a2a'; g.fillRect(X - a, Y - a, a * 2, a * 2); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.strokeRect(X - a, Y - a, a * 2, a * 2); });   // 空投
  }
  view.players.forEach(function (p) {          // 還活著的隊友（廢墟生存戰不顯示對手）
    if ((p.id === myId && me.alive) || (view.mode === 'br' && uavT <= 0)) return;
    if (!p.alive || p.id === myId) {   // 倒地：閃爍的紅十字
      if (!canRescue()) return;
      const a = MC * (0.62 + 0.12 * Math.sin(Date.now() / 160)), X = p.x * k, Y = p.z * k; g.fillStyle = '#fff'; g.beginPath(); g.arc(X, Y, a * 1.25, 0, 6.3); g.fill(); g.fillStyle = '#e23b2e'; g.fillRect(X - a * 0.28, Y - a * 0.9, a * 0.56, a * 1.8); g.fillRect(X - a * 0.9, Y - a * 0.28, a * 1.8, a * 0.56); return;
    }
    g.fillStyle = CSSCOL[p.slot % 4];
    g.beginPath(); g.arc(p.x * k, p.z * k, MC * 0.38, 0, Math.PI * 2); g.fill();
  });
  // 怪物：靠近（14 公尺內）才顯示；依種類上色（火紅、冰藍、毒綠、暗影紫），追人時外圈閃爍
  const MC_COL = ['#ff5a2a', '#5ad0ff', '#8cff5a', '#b070ff'];
  for (let i = 0; i < view.monsters.length; i++) {
    const m = view.monsters[i];
    if (!m.group.visible || (view.weather === 4 && uavT <= 0) || (uavT <= 0 && view.mode !== 'hunt' && view.mode !== 'td' && Math.hypot(m.x - L.x, m.z - L.z) > (myPet() === 2 ? 22 : 14))) continue;   // 無人機開啟時顯示全圖敵人   // 14 公尺內才顯示
    const mx = m.x * k, my = m.z * k;
    if (m.chase && Math.floor(Date.now() / 250) % 2) { g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.beginPath(); g.arc(mx, my, MC * 0.75, 0, Math.PI * 2); g.stroke(); }
    if (m.sc > 2) {   // 魔王：金底紅圈
      const bp = MC * (0.85 + 0.15 * Math.sin(Date.now() / 160)); g.fillStyle = '#f2b632'; g.strokeStyle = '#c8361b'; g.lineWidth = 2.5; g.beginPath(); g.arc(mx, my, bp, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#1b1b1b'; g.fillRect(mx - bp * 0.45, my - bp * 0.2, bp * 0.3, bp * 0.3); g.fillRect(mx + bp * 0.15, my - bp * 0.2, bp * 0.3, bp * 0.3); continue;
    }
    g.fillStyle = MC_COL[i % 4]; g.strokeStyle = '#000'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(mx, my - MC * 0.55); g.lineTo(mx + MC * 0.5, my + MC * 0.4); g.lineTo(mx - MC * 0.5, my + MC * 0.4); g.closePath(); g.fill(); g.stroke();
  }
  // 自己（或觀戰對象）：箭頭指向面對的方向
  const fx = -Math.sin(L.yaw), fz = -Math.cos(L.yaw), x = L.x * k, y = L.z * k, s = MC * 0.75;
  if (view.pad) {   // 傳送陣：青色脈動圓圈
    const px = view.pad[0] * k, py = view.pad[1] * k, pr = MC * (0.9 + 0.25 * Math.sin(Date.now() / 200));
    g.strokeStyle = '#66e0ff'; g.lineWidth = 2; g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(102,224,255,0.35)'; g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = '#ffffff'; g.strokeStyle = '#000'; g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(x + fx * s, y + fz * s);
  g.lineTo(x - fx * s * 0.6 - fz * s * 0.6, y - fz * s * 0.6 + fx * s * 0.6);
  g.lineTo(x - fx * s * 0.6 + fz * s * 0.6, y - fz * s * 0.6 - fx * s * 0.6);
  g.closePath(); g.fill(); g.stroke();
}
// 基地（回收車）造型：顏色與形狀依房主選的 W.BASE_STYLES 而定；換造型時會重建關卡
let builtBase = -1, baseCol = 0xffc24a;
function buildBase() {
  const st = W.BASE_STYLES[view.base | 0] || W.BASE_STYLES[0], col = st.c, sh = st.sh, VAN = W.VAN;
  baseCol = col; builtBase = view.base | 0;
  const ring = new THREE.Mesh(new THREE.RingGeometry(sh === 3 ? 1.75 : 2.2, sh === 3 ? 2.2 : 2.6, 48), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(VAN[0], 0.03, VAN[1]); level.add(ring); vanRing = ring;
  const bH = sh === 1 ? WH * 1.8 : WH;
  // 光柱：只畫外側（站在裡面抬頭不會看到一個圓），由下往上淡出
  const bcv = document.createElement('canvas'); bcv.width = 4; bcv.height = 64; { const bg = bcv.getContext('2d'), gr = bg.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#000'); gr.addColorStop(1, '#fff'); bg.fillStyle = gr; bg.fillRect(0, 0, 4, 64); }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, bH, 32, 1, true),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, alphaMap: new THREE.CanvasTexture(bcv), side: THREE.FrontSide, depthWrite: false }));
  beam.position.set(VAN[0], bH / 2, VAN[1]); level.add(beam);
  const glow = new THREE.MeshBasicMaterial({ color: col });
  if (sh === 1) {   // 信號塔：細桿＋頂端燈球
    level.add(part(new THREE.CylinderGeometry(0.12, 0.18, bH, 10), new THREE.MeshLambertMaterial({ color: 0x2a3a48 }), VAN[0], bH / 2, VAN[1]));
    level.add(part(new THREE.SphereGeometry(0.28, 14, 10), glow, VAN[0], bH + 0.1, VAN[1]));
  } else if (sh === 2) {   // 圓頂營地：半透明圓頂
    level.add(part(new THREE.ConeGeometry(1.6, 1.1, 28, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }), VAN[0], 2.9, VAN[1]));
  } else if (sh === 3) {   // 四柱燈：四角小柱頂著燈
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (q) {
      level.add(part(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8), new THREE.MeshLambertMaterial({ color: 0x2a3a48 }), VAN[0] + q[0] * 1.35, 1.2, VAN[1] + q[1] * 1.35));
      level.add(part(new THREE.SphereGeometry(0.16, 10, 8), glow, VAN[0] + q[0] * 1.35, 2.5, VAN[1] + q[1] * 1.35));
    });
  }
  const vl = new THREE.PointLight(col, 0.9, 12, 1.6); vl.position.set(VAN[0], 2.4, VAN[1]); level.add(vl);
}
/* 賽道場景：天空 [上, 地平線, 陽光, 護欄主色]，依賽道編號輪流 */
const RACE_SKY = [[0x3f9be6, 0xd8eefb, 0xfff4dc, '#e23b2e'], [0x6a5aa8, 0xffb37a, 0xffc890, '#2f7de0'], [0x54b4d8, 0xfbe9c8, 0xffe9c0, '#f2a71b'], [0x3a4f9a, 0xf3a5b5, 0xffd0c0, '#8a4fe0']];
// 護欄：彩色與白色相間的防撞牆、上緣白線、下緣輪胎
function makeBarrierTex(col) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#f4f4f0' : col; x.fillRect(i * 64, 0, 64, 64); }
  x.fillStyle = 'rgba(255,255,255,.85)'; x.fillRect(0, 0, 256, 5); x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(0, 5, 256, 3);
  for (let i = 0; i < 16; i++) { x.fillStyle = '#1b1d20'; x.beginPath(); x.arc(8 + i * 16, 60, 9, 0, 7); x.fill(); x.fillStyle = '#4a4e54'; x.beginPath(); x.arc(8 + i * 16, 60, 3.5, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function buildRaceScene(hr, tops, ringSpots, hazeMat, Wd, D, sk) {
  const PI = Math.PI, P = [], cx = Wd / 2, cz = D / 2, B = function (w, h, d, x, y, z, c, ry, rx) { P.push([new THREE.BoxGeometry(w, h, d), M4(x, y, z, rx || 0, ry || 0, 0), c]); };
  // 場外草地
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), litMat({ color: 0x5f9c48, shininess: 2 })); gr.rotation.x = -PI / 2; gr.position.set(cx, -0.06, cz); level.add(gr);
  // 太陽、遠山
  level.add(part(new THREE.SphereGeometry(11, 18, 14), new THREE.MeshBasicMaterial({ color: sk[2], fog: false }), cx + 150, 85, cz - 190));
  [[0x5f8f5a, 0.45, 150, 24], [0x6d86a0, 0.62, 215, 46]].forEach(function (q) { const m = [], n = 13; for (let k = 0; k < n; k++) { const a = k / n * 6.283 + hr() * 0.4, R = q[2] + hr() * 30, h = q[3] * (0.7 + hr() * 0.7), w = 40 + hr() * 30; m.push([new THREE.ConeGeometry(w, h, 8), M4(cx + Math.cos(a) * R, h / 2 - 3, cz + Math.sin(a) * R, 0, hr() * 3, 0), 0xffffff]); } level.add(new THREE.Mesh(mergeGeos(m), hazeMat(q[0], q[1]))); });
  // 看台：四邊各一座，階梯座椅、遮陽棚、五顏六色的觀眾
  const ppl = [], stand = function (x, z, ry, L) {
    const c = Math.cos(ry), s = Math.sin(ry), W2 = function (lx, lz) { return [x + lx * c + lz * s, z - lx * s + lz * c]; };
    for (let k = 0; k < 5; k++) { const q = W2(0, -k * 1.3); B(L, 0.9 + k * 0.85, 1.3, q[0], (0.9 + k * 0.85) / 2, q[1], k % 2 ? 0xc9d0d8 : 0xe4e8ec, ry); for (let i = 0; i < L / 0.85 - 1; i++) if (hr() < 0.78) { const u = W2(-L / 2 + 0.8 + i * 0.85, -k * 1.3); ppl.push([u[0], 0.9 + k * 0.85, u[1]]); } }
    const r = W2(0, -3.6); B(L + 1, 0.18, 7, r[0], 7.4, r[1], parseInt(sk[3].slice(1), 16), ry, 0.12); [-1, 0, 1].forEach(function (d) { const q = W2(d * L * 0.46, -6); B(0.25, 7.4, 0.25, q[0], 3.7, q[1], 0x5a636c, ry); });
    for (let i = -2; i < 3; i++) { const q = W2(i * L / 5, 0); B(0.06, 1.7, 0.06, q[0], 8.2, q[1], 0xe8e8e8, ry); B(0.9, 0.5, 0.04, q[0] + c * 0.45, 8.8, q[1] - s * 0.45, [0xe23b2e, 0xf2c21b, 0x2f7de0, 0x35a853, 0xffffff][i + 2], ry); }
  };
  stand(cx - Wd * 0.18, -2.2, 0, Math.min(34, Wd * 0.4)); stand(cx + Wd * 0.2, D + 2.2, PI, Math.min(34, Wd * 0.4)); stand(-2.2, cz, PI / 2, Math.min(26, D * 0.5)); stand(Wd + 2.2, cz, -PI / 2, Math.min(26, D * 0.5));
  if (ppl.length) {
    const bd = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.24, 0.62, 7), litMat({ color: 0xffffff }), ppl.length), hd = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 8, 6), litMat({ color: 0xffffff }), ppl.length), col = new THREE.Color(), cs = [0xe23b2e, 0xf2c21b, 0x2f7de0, 0x35a853, 0xffffff, 0xf07bb0, 0xff8a1e, 0x6c4fd0], sn = [0xf0c8a8, 0xc68e64, 0x8d5a3b, 0xe0b48e];
    ppl.forEach(function (q, i) { bd.setMatrixAt(i, M4(q[0], q[1] + 0.31, q[2])); hd.setMatrixAt(i, M4(q[0], q[1] + 0.76, q[2])); bd.setColorAt(i, col.setHex(cs[Math.floor(hr() * cs.length)])); hd.setColorAt(i, col.setHex(sn[Math.floor(hr() * sn.length)])); });
    level.add(bd, hd);
  }
  // 中島：廣告看板、燈塔、樹叢
  const bush = [], tree = [];
  tops.forEach(function (t, k) {
    const u = hr(); if (u < 0.3) bush.push(t); else if (u < 0.5) tree.push([t[0] + (hr() - 0.5), t[1], t[2] + (hr() - 0.5), hr() * 6.3, 0.5 + hr() * 0.25, t[3]]);
    else if (u < 0.56) { B(0.22, 7, 0.22, t[0], 4.4, t[2], 0x5a636c); B(1.6, 0.7, 0.2, t[0], 8, t[2], 0xfff6d8, hr() * 3); }
  });
  ringSpots(46, 13, 46).forEach(function (q) { tree.push([q[0], 0, q[1], hr() * 6.3, 1.2 + hr() * 0.9]); });
  plantTrees(pineGeos(false), tree, {}).forEach(function (m) { m.userData.keep = true; level.add(m); });
  if (bush.length) { const bm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.62, 10, 7), litMat({ color: 0xffffff }), bush.length * 2), col = new THREE.Color(); bush.forEach(function (t, i) { for (let j = 0; j < 2; j++) { const s0 = 0.6 + hr() * 0.6; bm.setMatrixAt(i * 2 + j, M4(t[0] + (hr() - 0.5) * 2.4, t[1] + 0.2, t[2] + (hr() - 0.5) * 2.4, 0, 0, 0, s0, s0 * 0.75, s0)); bm.setColorAt(i * 2 + j, col.setHex([0x4f8f3c, 0x68a84a, 0xe87fa0, 0xf2d04a][Math.floor(hr() * 4)])); } }); level.add(bm); }
  level.add(new THREE.Mesh(mergeGeos(P), litMat({ vertexColors: true, shininess: 12 })));
  // 熱氣球
  const bl = []; for (let k = 0; k < 5; k++) { const a = k * 1.35 + 0.5, R = 75 + hr() * 45, x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R, y = 34 + hr() * 26, cs = [[0xe23b2e, 0xffffff], [0xf2c21b, 0x2f7de0], [0x35a853, 0xffe9a8], [0xf07bb0, 0xffffff], [0xff8a1e, 0x6c4fd0]][k];
    for (let j = 0; j < 8; j++) bl.push([new THREE.SphereGeometry(5.2, 5, 14, j * PI / 4, PI / 4), M4(x, y, z, 0, 0, 0, 1, 1.12, 1), cs[j % 2]]); bl.push([new THREE.ConeGeometry(3.4, 4.4, 16, 1, true), M4(x, y - 6, z, PI), cs[0]], [new THREE.BoxGeometry(1.6, 1.3, 1.6), M4(x, y - 9.6, z), 0x8a5a30]); }
  level.add(new THREE.Mesh(mergeGeos(bl), litMat({ vertexColors: true, side: THREE.DoubleSide, fog: false, emissive: 0x222222 })));
}
// 回收車：車頭在 +x，綠白車斗、回收標誌、後面的壓縮斗、警示燈
function buildTruck() {
  const g = new THREE.Group(), PI = Math.PI, P = [], G = [], D = 0x23282e, GR = 0x2f8f5b, WT = 0xeef2f0, Y0 = 0xf2a71b, S0 = 0xa9b3bb;
  const B = function (w, h, d, x, y, z, c, rx, ry, rz) { P.push([new THREE.BoxGeometry(w, h, d), M4(x, y, z, rx, ry, rz), c]); };
  B(3.3, 0.14, 0.9, 0, 0.42, 0, D); B(1.9, 1.15, 1.1, -0.35, 1.08, 0, GR); B(1.94, 0.1, 1.14, -0.35, 1.68, 0, WT); B(1.94, 0.14, 1.12, -0.35, 0.72, 0, Y0);
  for (let k = 0; k < 4; k++) [-1, 1].forEach(function (q) { B(0.06, 1.1, 0.03, -1.05 + k * 0.47, 1.1, q * 0.565, 0x277a4d); });
  const hl = carHull([[-0.42, 0], [-0.42, 0.62], [-0.28, 1.12], [0.4, 1.14], [0.4, 0]], 1.08, 0.06); hl.applyMatrix4(M4(0, 0, 0, 0, -PI / 2)); P.push([hl, M4(1.16, 0.46, 0), WT]);
  B(0.03, 0.44, 0.92, 1.545, 1.25, 0, 0x1d3344, 0, 0, 0.29); [-1, 1].forEach(function (q) { B(0.46, 0.36, 0.03, 1.12, 1.26, q * 0.535, 0x1d3344); B(0.12, 0.03, 0.04, 1.0, 0.92, q * 0.555, S0); B(0.05, 0.2, 0.14, 1.52, 1.2, q * 0.66, D); });
  B(0.1, 0.16, 1.12, 1.6, 0.46, 0, S0); B(0.03, 0.16, 0.6, 1.6, 0.74, 0, D);
  const hp = carHull([[-0.3, 0], [-0.3, 1.0], [0.05, 1.05], [0.34, 0.5], [0.3, 0]], 1.0, 0.05); hp.applyMatrix4(M4(0, 0, 0, 0, PI / 2 + PI)); P.push([hp, M4(-1.6, 0.5, 0), 0x3c454e]); B(0.08, 0.1, 1.06, -1.96, 0.5, 0, Y0);
  [[-1.0, 1], [-0.35, 1], [1.12, 1]].forEach(function (q) { [-1, 1].forEach(function (d) { P.push([new THREE.CylinderGeometry(0.29, 0.29, 0.2, 22), M4(q[0], 0.29, d * 0.46, PI / 2), 0x15171a], [new THREE.CylinderGeometry(0.16, 0.16, 0.21, 14), M4(q[0], 0.29, d * 0.46, PI / 2), S0], [new THREE.CylinderGeometry(0.05, 0.05, 0.23, 8), M4(q[0], 0.29, d * 0.46, PI / 2), D]); }); });
  // 車身兩側的回收標誌：三個追著跑的箭頭
  [-1, 1].forEach(function (d) { for (let k = 0; k < 3; k++) { const a = k / 3 * PI * 2; P.push([new THREE.TorusGeometry(0.27, 0.05, 6, 10, 1.45), M4(-0.35, 1.18, d * 0.585, 0, 0, a), 0xffffff]); const e = a + 1.45; P.push([new THREE.ConeGeometry(0.11, 0.17, 3), M4(-0.35 + Math.cos(e) * 0.27, 1.18 + Math.sin(e) * 0.27, d * 0.585, 0, 0, e, 1, 1, 0.4), 0xffffff]); } });
  [-1, 1].forEach(function (q) { G.push([new THREE.BoxGeometry(0.03, 0.12, 0.2), M4(1.605, 0.64, q * 0.4), 0xfff2c0], [new THREE.BoxGeometry(0.03, 0.1, 0.14), M4(-1.985, 0.62, q * 0.42), 0xff3326]); }); G.push([new THREE.CylinderGeometry(0.08, 0.09, 0.12, 14), M4(1.0, 1.68, 0.25), 0xffb020], [new THREE.CylinderGeometry(0.08, 0.09, 0.12, 14), M4(1.0, 1.68, -0.25), 0xffb020]);
  g.add(new THREE.Mesh(mergeGeos(P), litMat({ vertexColors: true, shininess: 50, emissive: 0x181818 })), new THREE.Mesh(mergeGeos(G), new THREE.MeshBasicMaterial({ vertexColors: true })));
  castAll(g); return g;
}
function buildLevel() {
  if (level) {
    scene.remove(level);
    level.traverse(function (o) { if (o.geometry && !o.userData.keep) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
  }
  const raceLvl = !!(W.MAPS && W.MAPS[W.mapIndex] && W.MAPS[W.mapIndex].track);   // MAPS 在 sim.js 的 W 裡，game.js 直接讀不到
  level = new THREE.Group(); lockerMeshes = []; builtMap = W.mapIndex; solids = []; wallIdx = {}; cellTopH = {}; brokenVis = {}; cellInst = {}; brokenSave = {};
  const COLS = W.COLS, ROWS = W.ROWS, MAP = W.MAP, T = W.theme, VAN = W.VAN;
  // 光線：室內也調亮；開放場景（海邊、城市、太空站）沒有天花板，有天空與陽光
  const open = !!T.open || raceLvl, br = T.bright || 1.5, sk = raceLvl ? RACE_SKY[W.mapIndex % RACE_SKY.length] : SKY[T.style], skyC = open ? (sk ? sk[1] : T.sky) : 0x0a0f0d;
  scene.fog.density = (raceLvl ? 0.004 : open ? T.fog : T.fog * 0.7) * FOG_K; scene.fog.color.setHex(skyC); scene.background.setHex(skyC);
  const ex = raceLvl ? 1 : T.exp || 1;   // 每張地圖的曝光倍率（太亮的開放場景調低）
  // 室內恐怖關卡：環境光壓低，讓手電筒成為主要光源，遠處沉進黑暗裡（賽車場地維持明亮）
  const moody = !open && !raceLvl;
  if (ambient) { ambient.color.setHex(raceLvl ? 0xffffff : T.amb); ambient.intensity = (open ? 0.42 : (moody ? 0.26 : 0.78) * br) * ex; }
  // 半球光：天空色從上照、地面色從下反射，開放地圖的明暗比較自然
  if (hemi) { hemi.intensity = (open ? 0.55 : (moody ? 0.14 : 0.38) * br) * ex; hemi.color.setHex(open && sk ? sk[0] : 0xcfd8e6).lerp(new THREE.Color(0xffffff), open ? 0.55 : 0); hemi.groundColor.set(raceLvl ? '#5f8a4a' : open ? T.floor : '#3a3f3a').multiplyScalar(open ? 0.7 : 1); }
  if (sun) { sun.intensity = open ? ((raceLvl ? 0.6 : T.sun || 0.5) + 0.12) * ex : 0; sun.color.setHex(raceLvl ? sk[2] : T.style === 'park' || T.style === 'city' ? 0xffd2a0 : 0xfff2d8); }
  skyDome = null;
  // 戶外總亮度上限：環境光＋半球光＋陽光加起來不超過 1.05，淺色牆面才不會過曝
  if (open && ambient && hemi && sun) {
    const tot = ambient.intensity + hemi.intensity + sun.intensity, cap = 1.05;
    if (tot > cap) { const k = cap / tot; ambient.intensity *= k; hemi.intensity *= k; sun.intensity *= k; }
  }
  if (camera) { camera.far = open ? 600 : 80; camera.updateProjectionMatrix(); }
  // 遠景用：不吃霧，但顏色先往地平線色混，看起來像隔著空氣
  const hazeMat = function (c, k) { return litMat({ color: new THREE.Color(c).lerp(new THREE.Color(skyC), k == null ? 0.5 : k), fog: false }); };
  if (open && sk) { skyDome = makeSky(sk[0], sk[1], { night: T.style === 'market' && !raceLvl, sun: sun ? sun.color.getHex() : 0, cloud: T.style === 'snow' ? 0.8 : T.style === 'beach' ? 0.42 : 0.58 }); skyDome.position.set(W.COLS * CS / 2, 0, W.ROWS * CS / 2); skyDome.renderOrder = 2; level.add(skyDome); }
  // 戶外沒設定手電筒亮度時用 0.2：白天開 2.2 的手電筒，靠近淺色牆會整片反白
  torchBase = T.torch != null ? T.torch : open ? 0.2 : moody ? 2.6 : 2.2;
  baseLight = { fog: scene.fog.density, fogC: skyC, amb: ambient ? ambient.intensity : 1, hemi: hemi ? hemi.intensity : 0.4, sun: sun ? sun.intensity : 0, torch: torchBase, open: open };
  const style = raceLvl ? 'race' : T.style || 'ruin', wallH = T.wallH || WH;
  const floorTex = style === 'space' ? makeSpaceFloorTex(T.floor) : (open || FLOOR_STYLES.indexOf(style) >= 0) && style !== 'city' ? makeFloorTex(style, T.floor) : makeTex(T.floor, '0,0,0', false); floorTex.repeat.set(COLS, ROWS);
  const Wd = COLS * CS, D = ROWS * CS;
  pixLit.forEach(function (q) { q[1].dispose(); q[2].dispose(); }); pixLit = [];
  const flO = { map: floorTex, shininess: style === 'space' ? 40 : 8, specular: 0x0c0c0c }, floor = pixMat(new THREE.Mesh(new THREE.PlaneGeometry(Wd, D, LITE ? COLS * 2 : 1, LITE ? ROWS * 2 : 1), litMat(flO)), flO);
  floor.rotation.x = -Math.PI / 2; floor.position.set(Wd / 2, 0, D / 2); level.add(floor);
  if (!open) {
    const ceilTex = makeTex(T.ceil, '0,0,0', false); ceilTex.repeat.set(COLS, ROWS);
    const ceO = { map: ceilTex, shininess: 2, specular: 0x050505 }, ceil = pixMat(new THREE.Mesh(new THREE.PlaneGeometry(Wd, D, LITE ? COLS : 1, LITE ? ROWS : 1), litMat(ceO)), ceO);
    ceil.rotation.x = Math.PI / 2; ceil.position.set(Wd / 2, WH, D / 2); level.add(ceil);
  }
  const wallTex = raceLvl ? makeBarrierTex(sk[3]) : style === 'city' ? makeWinTex(T.wall, true) : style === 'space' ? makeWinTex(T.wall, false) : WALL_STYLES.indexOf(style) >= 0 ? makeWallTex(style, T.wall) : makeTex(T.wall, '20,20,20', style !== 'office');
  let n = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (MAP[r][c] === '#') n++;
  const waO = { map: wallTex, shininess: style === 'space' ? 50 : 4, specular: 0x0a0a0a }, walls = pixMat(new THREE.InstancedMesh(new THREE.BoxGeometry(CS, 1, CS), litMat(waO), n), waO);
  const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), sc3 = new THREE.Vector3(); let i = 0;
  let hs = 99 + W.mapIndex; const hr = function () { hs = (hs * 16807) % 2147483647; return hs / 2147483647; };
  const tops = [], caps = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (MAP[r][c] === '#') {
    const edge = r === 0 || c === 0 || r === ROWS - 1 || c === COLS - 1;
    let hgt = wallH;
    if (style === 'city') hgt = edge ? 3.6 : 5 + Math.floor(hr() * 4) * 1.8;
    else if (style === 'beach') hgt = edge ? 1.5 : 1.9 + hr() * 0.9;
    else if (style === 'space') hgt = edge ? 1.4 : 3;
    else if (style === 'forest') hgt = edge ? 1.6 : 2.2 + hr() * 0.8;
    else if (style === 'park') hgt = edge ? 1.6 : 2.2;
    else if (style === 'snow') hgt = edge ? 1.6 : 2.6 + hr() * 0.6;
    else if (style === 'site') hgt = edge ? 2.0 : 2.6 + Math.floor(hr() * 3) * 0.6;
    const vh = raceLvl ? 0.95 : hgt;   // 賽道：看起來是矮護欄，碰撞高度不變
    v3.set(c * CS + CS / 2, vh / 2, r * CS + CS / 2); sc3.set(1, vh, 1); m4.compose(v3, q4, sc3); walls.setMatrixAt(i++, m4);
    wallIdx[r * COLS + c] = i - 1; cellTopH[r * COLS + c] = hgt;
    if (!edge) tops.push([c * CS + CS / 2, vh, r * CS + CS / 2, r * COLS + c]);
    caps.push([c * CS + CS / 2, vh, r * CS + CS / 2, r * COLS + c]);
  }
  walls.instanceMatrix.needsUpdate = true; level.add(walls); wallsMesh = walls;
  // 牆頂壓頂（砂岩頂、積雪、圍板頂條、混凝土頂）
  const cp = raceLvl ? [0x5c9a45, 0.08, 0] : CAP[style];
  if (cp) {
    const cm = new THREE.InstancedMesh(new THREE.BoxGeometry(CS + cp[2] * 2, cp[1], CS + cp[2] * 2), litMat({ color: cp[0] }), caps.length);
    caps.forEach(function (t, k) { cm.setMatrixAt(k, M4(t[0], t[1] + cp[1] / 2, t[2])); (cellInst[t[3]] = cellInst[t[3]] || []).push([cm, k]); });
    cm.instanceMatrix.needsUpdate = true; level.add(cm);
  }
  // 地圖外圍一圈的位置（種樹當遠景，讓邊界不會是一片空地）
  const ringSpots = function (n, minD, maxD) { const out = []; for (let k = 0; k < n; k++) { const side = k % 4, t = hr(), d = minD + hr() * (maxD - minD);
    out.push(side === 0 ? [t * Wd, -d] : side === 1 ? [t * Wd, D + d] : side === 2 ? [-d, t * D] : [Wd + d, t * D]); } return out; };
  // 地面小物：石頭、草叢、雪堆、三角錐、紙屑（不擋路，只是畫面）
  const scatterGround = function (style, rr) {
    const spots = [];
    W.floorCells.forEach(function (fc) {
      const c = fc[0], r = fc[1], cx = c * CS + CS / 2, cz = r * CS + CS / 2;
      if (Math.hypot(cx - VAN[0], cz - VAN[1]) < CS * 1.2) return;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { if (W.isWall(c + d[0], r + d[1]) && rr() < 0.55) spots.push([cx + d[0] * (CS / 2 - 0.35) + (d[0] ? 0 : (rr() - 0.5) * 3), cz + d[1] * (CS / 2 - 0.35) + (d[1] ? 0 : (rr() - 0.5) * 3)]); });
    });
    const kinds = { beach: [[new THREE.DodecahedronGeometry(0.22, 0), [0xb8a684, 0x8f8770, 0xe8dcc0], 0.08], [new THREE.BoxGeometry(0.26, 0.12, 0.2), [0xd8c9a6, 0x9c8f74], 0.05], [new THREE.ConeGeometry(0.16, 0.3, 6), [0xe8dcc0, 0xc9b48a], 0.12]],
      forest: [[new THREE.ConeGeometry(0.14, 0.55, 5), [0x3f7a35, 0x5a9a42, 0x2f6a2c], 0.27], [new THREE.DodecahedronGeometry(0.2, 0), [0x6b5a3a, 0x4d4030], 0.1], [new THREE.CylinderGeometry(0.1, 0.12, 0.4, 6), [0x7a5a32, 0x5a4224], 0.2]],
      snow: [[new THREE.SphereGeometry(0.35, 8, 6), [0xf4f8fb, 0xe6eef5], 0.05], [new THREE.DodecahedronGeometry(0.25, 0), [0xdfe9f2, 0xc5d3e0], 0.08], [new THREE.ConeGeometry(0.15, 0.4, 7), [0x9fd0e6, 0xf4f8fb], 0.2]],
      park: [[new THREE.BoxGeometry(0.25, 0.03, 0.18), [0xd94a3a, 0xf2b84b, 0x4a8fd9, 0xffffff], 0.02], [new THREE.CylinderGeometry(0.1, 0.1, 0.05, 12), [0xf2b84b, 0x4a8fd9, 0xd94a3a], 0.03], [new THREE.OctahedronGeometry(0.16), [0xff7ad1, 0x6ad8ff], 0.17]],
      site: [[new THREE.ConeGeometry(0.2, 0.55, 10), [0xf26a1b], 0.27], [new THREE.BoxGeometry(0.4, 0.1, 0.25), [0xf26a1b, 0x333333], 0.06], [new THREE.DodecahedronGeometry(0.2, 0), [0xf2b84b, 0xd94a3a], 0.13]],
      city: [[new THREE.BoxGeometry(0.3, 0.03, 0.2), [0xd8d2c4, 0x9aa0a8], 0.02], [new THREE.CylinderGeometry(0.12, 0.12, 0.2, 8), [0x9aa0a8, 0x6f7680], 0.1], [new THREE.OctahedronGeometry(0.18), [0xd8d2c4, 0xb07a4a], 0.18]], space: null, station: [[new THREE.CylinderGeometry(0.22, 0.22, 0.5, 8), [0xc0392b, 0x2b5fb0, 0x9a9a9a], 0.25]], field: [[new THREE.ConeGeometry(0.14, 0.3, 6), [0xff7a1a, 0xffffff], 0.15]] };
    const vs = kinds[style]; if (!vs) return;
    const groups = vs.map(function () { return []; });
    spots.forEach(function (q) { groups[Math.floor(rr() * vs.length)].push(q); });   // 每個位置隨機挑一種外形
    const col = new THREE.Color(); let m = null;
    vs.forEach(function (k, vi) {
      const g = groups[vi]; if (!g.length) return;
      const im = new THREE.InstancedMesh(k[0], litMat({ color: 0xffffff }), g.length);
      g.forEach(function (q, i) { const s = 0.7 + rr() * 0.7; im.setMatrixAt(i, M4(q[0], k[2] * s, q[1], style === 'park' || style === 'city' ? 0 : (rr() - 0.5) * 0.3, rr() * 6.3, 0, s, style === 'snow' ? s * 0.45 : s, s)); im.setColorAt(i, col.setHex(k[1][Math.floor(rr() * k[1].length)])); });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; level.add(im);
      if (vi === 0) m = im;
    });
    if (style === 'forest' || style === 'beach') {   // 再加一些石頭
      const rk = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.3, 0), litMat({ color: 0x8a8a80 }), 30);
      for (let i = 0; i < 30; i++) { const q = spots[Math.floor(rr() * spots.length)] || [0, 0], s = 0.6 + rr(); rk.setMatrixAt(i, M4(q[0] + (rr() - 0.5), 0.1 * s, q[1] + (rr() - 0.5), rr(), rr() * 6, 0, s, s * 0.6, s)); }
      rk.instanceMatrix.needsUpdate = true; level.add(rk);
    }
    if (style === 'site' && m) {   // 三角錐上的白色反光條
      const band = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.14, 0.08, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }), m.count);
      for (let i = 0; i < m.count; i++) { const mm = new THREE.Matrix4(); m.getMatrixAt(i, mm); const p = new THREE.Vector3(), q4 = new THREE.Quaternion(), sc = new THREE.Vector3(); mm.decompose(p, q4, sc); band.setMatrixAt(i, M4(p.x, p.y + 0.05 * sc.y, p.z, 0, 0, 0, sc.x, sc.y, sc.z)); }
      band.instanceMatrix.needsUpdate = true; level.add(band);
    }
  };
  // 開放場景的布景
  if (style === 'beach') {
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), litMat({ color: 0x2a9fd6, emissive: 0x0a3a5a, shininess: 90 }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(Wd / 2, -0.25, D / 2); level.add(sea);
    const spots = [];
    tops.forEach(function (t, k) { if (k % 2) return; spots.push([t[0] + (hr() - 0.5) * 1.2, t[1], t[2] + (hr() - 0.5) * 1.2, hr() * 6.3, 0.9 + hr() * 0.35, t[3]]); });
    ringSpots(18, 6, 26).forEach(function (q) { spots.push([q[0], 0, q[1], hr() * 6.3, 1.1 + hr() * 0.5]); });
    plantTrees(palmGeos(), spots, cellInst).forEach(function (m) { m.userData.keep = true; level.add(m); });
    const isl = hazeMat(0x4f8a46, 0.45), sand = hazeMat(0xd9c38e, 0.4);
    for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + 0.4, R = 120 + hr() * 40, sx = 16 + hr() * 22; const il = part(new THREE.SphereGeometry(1, 16, 8), isl, Wd / 2 + Math.cos(a) * R, -2, D / 2 + Math.sin(a) * R); il.scale.set(sx, 6 + hr() * 8, sx * 0.7); level.add(il); const sb = part(new THREE.CylinderGeometry(1, 1, 0.5, 20), sand, Wd / 2 + Math.cos(a) * R, -0.2, D / 2 + Math.sin(a) * R); sb.scale.set(sx * 1.15, 1, sx * 0.8); level.add(sb); }
    const sunDisc = part(new THREE.SphereGeometry(9, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff6c0, fog: false }), Wd / 2 + 120, 90, D / 2 - 160); level.add(sunDisc);
  } else if (style === 'city') {
    const sunDisc = part(new THREE.SphereGeometry(14, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd08a, fog: false }), Wd / 2 - 150, 30, D / 2 - 170); level.add(sunDisc);
    const far = new THREE.MeshBasicMaterial({ color: 0x4a3f52, fog: false });
    for (let k = 0; k < 26; k++) { const a = k / 26 * 6.283, hh = 18 + hr() * 40; level.add(part(new THREE.BoxGeometry(10 + hr() * 10, hh, 10), far, Wd / 2 + Math.cos(a) * 130, hh / 2 - 2, D / 2 + Math.sin(a) * 130)); }
    const poleM = pmat(0x2a2e33, 0.05), bulbM = new THREE.MeshBasicMaterial({ color: 0xffe7a8 });
    W.floorCells.forEach(function (fc, k) { if (k % 9) return; const x = fc[0] * CS + CS / 2 + 1.6, z = fc[1] * CS + CS / 2 + 1.6; level.add(part(new THREE.CylinderGeometry(0.05, 0.07, 3.6, 6), poleM, x, 1.8, z), part(new THREE.SphereGeometry(0.16, 8, 8), bulbM, x, 3.65, z)); });
  } else if (style === 'space') {
    const sg = new THREE.BufferGeometry(), pos = new Float32Array(900 * 3);
    for (let k = 0; k < 900; k++) { const a = hr() * 6.283, e = hr() * 1.45 + 0.05, R = 260; pos[k * 3] = Wd / 2 + Math.cos(a) * Math.cos(e) * R; pos[k * 3 + 1] = Math.sin(e) * R; pos[k * 3 + 2] = D / 2 + Math.sin(a) * Math.cos(e) * R; }
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    level.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false })));
    const planet = part(new THREE.SphereGeometry(46, 28, 20), litMat({ color: 0x3a78c8, emissive: 0x0f2a55, shininess: 12, fog: false }), Wd / 2 - 90, 70, D / 2 - 190); level.add(planet);
    level.add(part(new THREE.SphereGeometry(8, 16, 12), new THREE.MeshBasicMaterial({ color: 0xd9d9d0, fog: false }), Wd / 2 + 150, 110, D / 2 + 60));
    const glowM = new THREE.MeshBasicMaterial({ color: 0x6ad8ff });
    tops.forEach(function (t) { const gl = part(new THREE.BoxGeometry(CS * 0.9, 0.06, 0.12), glowM, t[0], t[1] + 0.03, t[2]); gl.userData.cell = t[3]; level.add(gl); });
  }
  else if (style === 'forest' || style === 'snow') {
    const snowy = style === 'snow', spots = [];
    tops.forEach(function (t, k) { if (snowy ? k % 3 : k % 2 === 1) return; spots.push([t[0] + (hr() - 0.5) * 1.6, t[1], t[2] + (hr() - 0.5) * 1.6, hr() * 6.3, 0.8 + hr() * 0.4, t[3]]); });
    ringSpots(snowy ? 26 : 40, 4, 30).forEach(function (q) { spots.push([q[0], 0, q[1], hr() * 6.3, 1.3 + hr() * 1.1]); });
    plantTrees(pineGeos(snowy), spots, cellInst).forEach(function (m) { m.userData.keep = true; level.add(m); });
    // 遠山
    const hillM = hazeMat(snowy ? 0x7d8ca0 : 0x3a6440, 0.5), capM = hazeMat(0xf4f8fb, 0.25);
    for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283 + hr() * 0.4, R = 120 + hr() * 35, h = (snowy ? 45 : 26) + hr() * 30, w = 34 + hr() * 26;
      level.add(part(new THREE.ConeGeometry(w, h, 7), hillM, Wd / 2 + Math.cos(a) * R, h / 2 - 4, D / 2 + Math.sin(a) * R));
      if (snowy) level.add(part(new THREE.ConeGeometry(w * 0.36, h * 0.36, 7), capM, Wd / 2 + Math.cos(a) * R, h - 4 - h * 0.18 + 0.4, D / 2 + Math.sin(a) * R)); }
  } else if (style === 'park' || style === 'fair') {
    // 摩天輪：輪框、輻條、車廂合成一個物件
    const fw = [], R0 = 16, cx = Wd + 26, cz = D * 0.3, gcol = [0xd94a3a, 0xf2b84b, 0x4a8fd9, 0x5cb85c];
    fw.push([new THREE.TorusGeometry(R0, 0.35, 6, 48), M4(0, 0, 0), 0xe9e2d6], [new THREE.TorusGeometry(R0 * 0.55, 0.22, 6, 36), M4(0, 0, 0), 0xe9e2d6]);
    for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; fw.push([new THREE.CylinderGeometry(0.12, 0.12, R0, 5), M4(Math.cos(a) * R0 / 2, Math.sin(a) * R0 / 2, 0, 0, 0, a - Math.PI / 2), 0xd8d0c4], [new THREE.BoxGeometry(1.6, 1.4, 1.4), M4(Math.cos(a) * R0, Math.sin(a) * R0 - 1, 0), gcol[k % 4]]); }
    fw.push([new THREE.CylinderGeometry(0.4, 0.6, R0 + 4, 6), M4(-4, -(R0 + 4) / 2 + 2, 0, 0, 0, -0.25), 0x8a8478], [new THREE.CylinderGeometry(0.4, 0.6, R0 + 4, 6), M4(4, -(R0 + 4) / 2 + 2, 0, 0, 0, 0.25), 0x8a8478]);
    const wheel = new THREE.Mesh(mergeGeos(fw), litMat({ vertexColors: true })); wheel.position.set(cx, R0 + 2, cz); wheel.rotation.y = 1.3; level.add(wheel);
    if (style === 'fair') [[-24, 0.65, 1.9], [0.55, -24, 0.15], [0.35, 1.45, -0.2]].forEach(function (q) { const w2 = new THREE.Mesh(wheel.geometry, wheel.material); w2.position.set(q[0] < 0 ? q[0] : q[0] * Wd, R0 + 2, q[1] < 0 ? q[1] : q[1] * D); w2.rotation.y = q[2]; level.add(w2); });
    // 馬戲帳篷：紅白相間
    const tent = new THREE.ConeGeometry(14, 12, 16, 1, true), tp = tent.attributes.position, tc = new Float32Array(tp.count * 3);
    for (let k = 0; k < tp.count; k++) { const ang = Math.atan2(tp.getZ(k), tp.getX(k)), st = Math.floor((ang + Math.PI) / (Math.PI * 2) * 16) % 2; tc.set(st ? [0.94, 0.9, 0.84] : [0.78, 0.22, 0.18], k * 3); }
    tent.setAttribute('color', new THREE.BufferAttribute(tc, 3));
    const tx = -30, tz = D * 0.72;
    level.add(part(tent, litMat({ vertexColors: true, side: THREE.DoubleSide }), tx, 18, tz), part(new THREE.CylinderGeometry(14, 14, 12, 16, 1, true), litMat({ color: 0xc23a2c, side: THREE.DoubleSide }), tx, 6, tz));
    // 燈泡串的燈桿
    const poleM = pmat(0x3a3330, 0.05), bulbM = new THREE.MeshBasicMaterial({ color: 0xffd98a });
    W.floorCells.forEach(function (fc, k) { if (k % 11) return; const x = fc[0] * CS + CS / 2 + 1.5, z = fc[1] * CS + CS / 2 + 1.5; level.add(part(new THREE.CylinderGeometry(0.05, 0.07, 3.2, 6), poleM, x, 1.6, z), part(new THREE.SphereGeometry(0.18, 8, 8), bulbM, x, 3.25, z)); });
  } else if (style === 'site') {
    // 塔吊：格狀塔身＋吊臂＋配重
    const cr = [], Y = 0xe8b400;
    for (let y = 0; y < 40; y += 2.5) { cr.push([new THREE.BoxGeometry(2.4, 0.15, 0.15), M4(0, y, 1.2), Y], [new THREE.BoxGeometry(2.4, 0.15, 0.15), M4(0, y, -1.2), Y], [new THREE.BoxGeometry(0.15, 0.15, 2.4), M4(1.2, y, 0), Y], [new THREE.BoxGeometry(0.15, 0.15, 2.4), M4(-1.2, y, 0), Y], [new THREE.BoxGeometry(0.1, 3.4, 0.1), M4(0, y + 1.25, 1.2, 0, 0, 0.75), Y], [new THREE.BoxGeometry(0.1, 3.4, 0.1), M4(0, y + 1.25, -1.2, 0, 0, -0.75), Y]); }
    [[1.2, 1.2], [1.2, -1.2], [-1.2, 1.2], [-1.2, -1.2]].forEach(function (q) { cr.push([new THREE.BoxGeometry(0.22, 40, 0.22), M4(q[0], 20, q[1]), Y]); });
    cr.push([new THREE.BoxGeometry(34, 1.2, 1.2), M4(9, 41, 0), Y], [new THREE.BoxGeometry(6, 2.4, 2.2), M4(-6, 40.6, 0), 0x5a5a55], [new THREE.BoxGeometry(2.6, 2.4, 2.6), M4(0, 42.6, 0), 0xdedad0], [new THREE.CylinderGeometry(0.04, 0.04, 22, 4), M4(22, 30, 0), 0x222222], [new THREE.BoxGeometry(1.4, 0.6, 1.4), M4(22, 19, 0), 0x333333]);
    const crane = mergeGeos(cr), cm = litMat({ vertexColors: true });
    const c1 = new THREE.Mesh(crane, cm); c1.position.set(Wd / 2 + 55, 0, D / 2 - 50); c1.rotation.y = 2.4; level.add(c1);
    const c2 = new THREE.Mesh(crane, cm); c2.position.set(Wd / 2 - 70, 0, D / 2 + 40); c2.rotation.y = -0.6; c2.scale.setScalar(0.8); level.add(c2);
    // 蓋到一半的大樓骨架
    const bf = [];
    for (let fl = 0; fl < 7; fl++) { bf.push([new THREE.BoxGeometry(24, 0.5, 16), M4(0, fl * 4, 0), 0xa9a7a0]); if (fl < 6) for (let x = -11; x <= 11; x += 5.5) for (let z = -7; z <= 7; z += 7) bf.push([new THREE.BoxGeometry(0.6, 4, 0.6), M4(x, fl * 4 + 2, z), 0x9a988f]); }
    const bld = mergeGeos(bf);
    [[-60, -80, 0.3], [80, 60, -0.8], [-20, 110, 1.2]].forEach(function (q) { const m = new THREE.Mesh(bld, cm); m.position.set(Wd / 2 + q[0], 0, D / 2 + q[1]); m.rotation.y = q[2]; level.add(m); });
  }
  if (style === 'field') {   // 操場外：校舍（一排排窗戶、時鐘塔）和四座照明塔
    const sb = [], sg = [], wcol = 0xc98f6a;
    sb.push([new THREE.BoxGeometry(46, 13, 10), M4(0, 6.5, 0), wcol], [new THREE.BoxGeometry(47, 0.8, 11), M4(0, 13.2, 0), 0xe8e0d0], [new THREE.BoxGeometry(8, 19, 11), M4(0, 9.5, 0), 0xb97c58], [new THREE.BoxGeometry(8.8, 0.8, 11.8), M4(0, 19.2, 0), 0xe8e0d0], [new THREE.ConeGeometry(5.6, 4, 4), M4(0, 21.6, 0, 0, Math.PI / 4, 0), 0x5a6a7a]);
    [-1, 1].forEach(function (f) { for (let y = 0; y < 3; y++) for (let x = 0; x < 8; x++) { const px = (x < 4 ? -21 : 6.6) + (x % 4) * 4.8; sb.push([new THREE.BoxGeometry(3, 2.4, 0.2), M4(px, 3 + y * 3.8, f * 5.02), 0xf2efe6]); sg.push([new THREE.BoxGeometry(2.6, 2, 0.2), M4(px, 3 + y * 3.8, f * 5.08), 0x8fb8d0]); } sg.push([new THREE.CylinderGeometry(2.1, 2.1, 0.2, 24), M4(0, 15.4, f * 5.55, Math.PI / 2), 0xfdfaf0]); sb.push([new THREE.BoxGeometry(0.22, 1.5, 0.1), M4(0, 16, f * 5.7), 0x23272a], [new THREE.BoxGeometry(1.1, 0.22, 0.1), M4(0.45, 15.4, f * 5.7), 0x23272a]); });
    const bm = litMat({ vertexColors: true }), gm = new THREE.MeshBasicMaterial({ vertexColors: true }), bg = mergeGeos(sb), gg = mergeGeos(sg);
    [[Wd / 2, -30, 0], [-32, D / 2, 1.57], [Wd / 2, D + 32, 0]].forEach(function (q) { [[bg, bm], [gg, gm]].forEach(function (u) { const m = new THREE.Mesh(u[0], u[1]); m.position.set(q[0], 0, q[1]); m.rotation.y = q[2]; level.add(m); }); });
    const tw = [], tl = []; tw.push([new THREE.CylinderGeometry(0.22, 0.4, 15, 8), M4(0, 7.5, 0), 0x8a9298], [new THREE.BoxGeometry(5, 2.6, 0.4), M4(0, 15.6, 0), 0x4c5358]); for (let k = 0; k < 8; k++) tl.push([new THREE.CylinderGeometry(0.5, 0.5, 0.12, 12), M4(-1.8 + (k % 4) * 1.2, 15 + (k > 3 ? 1.2 : 0), 0.26, Math.PI / 2), 0xfff8dc]);
    const tg = mergeGeos(tw), lg = mergeGeos(tl);
    [[-5, -5, 0.78], [Wd + 5, -5, -0.78], [-5, D + 5, 2.36], [Wd + 5, D + 5, -2.36]].forEach(function (q) { [[tg, bm], [lg, gm]].forEach(function (u) { const m = new THREE.Mesh(u[0], u[1]); m.position.set(q[0], 0, q[1]); m.rotation.y = q[2]; level.add(m); }); });
  }
  if (raceLvl) buildRaceScene(hr, tops, ringSpots, hazeMat, Wd, D, sk);
  if (open && !raceLvl) scatterGround(style, hr);
  if (!raceLvl) buildProps(style, hr);
  if (!raceLvl) buildBase();
  // 櫃子（躲藏點）
  const lkMat = litMat({ vertexColors: true, shininess: 50, emissive: 0x0b1318 }), lkGeo = (W.lockers || []).length ? lockerGeo() : null;
  (W.lockers || []).forEach(function (k) {
    const lg = new THREE.Mesh(lkGeo, lkMat); lg.position.set(k[0], 0, k[1]); lg.rotation.y = k[2]; level.add(lg); lockerMeshes.push(lg); solids.push([k[0], k[1], 0.3, 2.1]);
  });
  // 擺設：木箱、鐵桶貼牆放；天花板燈條（固定種子，每張地圖每次都一樣）
  let seed = 1234 + W.mapIndex * 77; const rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const junk = [], lampL = [];   // 全部收集起來，最後分區塊合併
  let lamps = 0; const shafts = [];
  W.floorCells.forEach(function (fc) {
    if (raceLvl) return;   // 賽車場地不放擺設
    const c = fc[0], r = fc[1], cx = c * CS + CS / 2, cz = r * CS + CS / 2;
    if (Math.hypot(cx - VAN[0], cz - VAN[1]) < CS * 1.5) return;
    if ((W.lockers || []).some(function (k) { return Math.hypot(k[0] - cx, k[1] - cz) < CS * 0.75; })) return;
    const walls4 = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(function (d) { return W.isWall(c + d[0], r + d[1]); });
    const roll = rnd();
    if (walls4.length && roll < 0.22) {
      const d = walls4[Math.floor(rnd() * walls4.length)], off = CS / 2 - 0.42, side = (rnd() - 0.5) * 1.6;
      const px = cx + d[0] * off + (d[0] ? 0 : side), pz = cz + d[1] * off + (d[1] ? 0 : side);
      if (roll < 0.12) {
        const sz = 0.55 + rnd() * 0.25, sol = [px, pz, sz * 0.55, sz]; solids.push(sol); crateParts(junk, px, 0, pz, sz, rnd() * 0.5, W.mapIndex);
        if (rnd() < 0.4) { const s2 = sz * 0.7; crateParts(junk, px, sz, pz, s2, rnd(), W.mapIndex + 1); sol[3] = sz + s2; }
      } else {
        solids.push([px, pz, 0.32, 0.92]);
        barrelParts(junk, px, pz, W.mapIndex + c + r);
      }
    }
    if (!open && (c + r * 2) % (/office|hospital/.test(style) ? 3 : 5) === 0 && lamps < 70) {   // 燈條：發光但不投光（省效能）
      lamps++;
      const la = c % 2 ? Math.PI / 2 : 0, ls = Math.sin(la), lc = Math.cos(la);
      junk.push([new THREE.BoxGeometry(1.44, 0.05, 0.3), M4(cx, WH - 0.025, cz, 0, la, 0), 0x5b646a]); [-1, 1].forEach(function (q) { junk.push([new THREE.BoxGeometry(0.06, 0.09, 0.3), M4(cx + lc * q * 0.7, WH - 0.07, cz - ls * q * 0.7, 0, la, 0), 0x3c4449]); lampL.push([new THREE.CylinderGeometry(0.03, 0.03, 1.32, 8), M4(cx + ls * q * 0.07, WH - 0.085, cz + lc * q * 0.07, 0, la, Math.PI / 2), 0xf2fbf6]); });
      shafts.push([cx, cz]);
    }
  });
  addChunks(junk, litMat({ vertexColors: true, shininess: 25, emissive: 0x0c0e0f })); addChunks(lampL, new THREE.MeshBasicMaterial({ vertexColors: true }));
  // 燈下的光柱：上亮下淡的半透明圓錐（加色混合，不算光照，很省）
  if (shafts.length) {
    const hh = WH - 0.06, sg = mergeGeos(shafts.map(function (s) { return [new THREE.CylinderGeometry(0.5, 1.6, hh, 18, 1, true), M4(s[0], hh / 2, s[1]), 0xe6efe8]; }));
    const sp = sg.attributes.position.array, scol = sg.attributes.color.array;
    for (let k = 0; k < sp.length; k += 3) { const f = Math.pow(Math.max(0, sp[k + 1] / hh), 1.8); scol[k] *= f; scol[k + 1] *= f; scol[k + 2] *= f; }
    const sm = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    sm.renderOrder = 2; level.add(sm);
  }
  // 回收車車體（放在光圈旁，緊貼最近的牆）
  const sc0 = W.cellOf(VAN[0], VAN[1]), vw = [[-1, 0], [0, -1], [1, 0], [0, 1]].filter(function (d) { return W.isWall(sc0[0] + d[0], sc0[1] + d[1]); })[0];
  if (vw && !raceLvl) {
    const tg = buildTruck();
    tg.position.set(VAN[0] + vw[0] * (CS / 2 - 0.72), 0, VAN[1] + vw[1] * (CS / 2 - 0.72)); tg.rotation.y = vw[0] ? Math.PI / 2 : 0; level.add(tg);
    for (let k = -1.45; k <= 1.46; k += 0.58) solids.push([tg.position.x + (vw[0] ? 0 : k), tg.position.z + (vw[0] ? k : 0), 0.52, 1.95]);   // 車體會擋人，不能走進車子裡
  }
  // 場景陰影：牆、道具會投影也會接影子；地板、天花板只接影子
  level.traverse(function (o) {
    if (!o.isMesh || !o.material || o === skyDome || !(o.material.isMeshPhongMaterial || o.material.isMeshLambertMaterial)) return;
    o.receiveShadow = true; o.castShadow = o.geometry.type !== 'PlaneGeometry';
  });
  scene.add(level);
  if (dust) dust.visible = !open;
  applyShadows();
  buildMini();
}

// 毒圈：地圖外的黃色區域，內圈半徑由伺服器的 pz 決定（變化超過 0.25 公尺才重建）
let poisonMesh = null, poisonR = -1;
function setPoison(R) {
  if (R == null) { if (poisonMesh) { scene.remove(poisonMesh); poisonMesh.geometry.dispose(); poisonMesh = null; } poisonR = -1; return; }
  if (poisonMesh && Math.abs(R - poisonR) < 0.25) return;
  poisonR = R; if (poisonMesh) { scene.remove(poisonMesh); poisonMesh.geometry.dispose(); }
  const big = 400, sh = new THREE.Shape();
  sh.moveTo(-big, -big); sh.lineTo(big, -big); sh.lineTo(big, big); sh.lineTo(-big, big); sh.closePath();
  const hole = new THREE.Path();
  for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2, x = Math.cos(a) * R, y = Math.sin(a) * R; if (i) hole.lineTo(x, y); else hole.moveTo(x, y); }
  sh.holes.push(hole);
  poisonMesh = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0xd8e83a, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  poisonMesh.rotation.x = -Math.PI / 2; poisonMesh.position.set(W.VAN[0], 0.04, W.VAN[1]); scene.add(poisonMesh);
}
const MON_COL = { fire: [0xff6a1a, 0xff4a10], ice: [0x6ad8ff, 0x3ac8ff], poison: [0x7dff5a, 0x5aff3a], shadow: [0xb070ff, 0x9040ff] };
// 怪物頭上的血量條（紅）與護盾條（藍）；只有受過傷才顯示
function drawMonBar(m) {
  const hp = Math.max(0, m.hpV || 0), mx = m.maxV || 100, sh = Math.max(0, m.shV || 0), shMx = m.shMaxV || 40;
  m.bar.visible = hp < mx || sh < shMx;
  if (!m.bar.visible) return;
  const key = hp + '|' + sh + '|' + mx + '|' + shMx;
  if (key === m.barKey) return; m.barKey = key;
  const c = m.barCv.getContext('2d');
  c.clearRect(0, 0, 128, 24);
  c.fillStyle = 'rgba(0,0,0,.65)'; c.fillRect(0, 0, 128, 24);
  c.fillStyle = '#6ad8ff'; c.fillRect(3, 3, 122 * Math.min(1, sh / shMx), 6);
  c.fillStyle = '#e04848'; c.fillRect(3, 13, 122 * Math.min(1, hp / mx), 8);
  m.barTex.needsUpdate = true;
}

// 飛行怪的翅膀（左右各一片，會拍動）
function makeWings() {
  const g = new THREE.Group(), mat = litMat({ color: 0x1a1020, emissive: 0x20102a, side: THREE.DoubleSide, shininess: 10 });
  [-1, 1].forEach(function (sd) { const w = part(new THREE.BoxGeometry(0.9, 0.03, 0.55), mat, sd * 0.45, 2.1, -0.15); w.geometry.translate(sd * 0.45, 0, 0); w.position.x = 0; w.rotation.y = 0; g.add(w); });
  g.children[0].rotation.z = 0.25; g.children[1].rotation.z = -0.25;
  return g;
}
// 鑽地怪潛入地下後留下的一小堆土
function makeMound() {
  const m = part(new THREE.SphereGeometry(0.45, 14, 10), litMat({ color: 0x4a3a28, shininess: 2 }), 0, 0, 0);
  m.scale.set(1, 0.3, 1); m.visible = false; return m;
}
/* 怪物外形：v 決定物種（0 獵犬、1 蜘蛛、2 巨漢、3 瘦長人、4 幽魂、5 獨眼觸手、6 螳螂、7 角魔），kind 決定顏色與身上的火焰／冰晶／膿包／尖刺。
 * 每隻合併成「身體」「發光」兩個網格＋會動的手腳；形狀只算一次，同款共用。 */
const MON_SHAPE = {};
function monShape(v) {
  if (MON_SHAPE[v]) return MON_SHAPE[v];
  const PI = Math.PI, body = [], glow = [], limbs = [], N = 0xffffff, D = 0x8a8a8a, W0 = 0xe9dfc8;
  const S = function (r, a, b) { return new THREE.SphereGeometry(r, a || 18, b || 13); }, K = function (r, h, n) { return new THREE.ConeGeometry(r, h, n || 7); }, B = function (w, h, d) { return new THREE.BoxGeometry(w, h, d); };
  // 兩點之間的一節肢體（頭粗尾細）
  const seg = function (arr, x1, y1, z1, x2, y2, z2, r1, r2, col) {
    const d = new THREE.Vector3(x2 - x1, y2 - y1, z2 - z1), l = d.length(), m = new THREE.Matrix4();
    m.compose(new THREE.Vector3((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1));
    arr.push([new THREE.CylinderGeometry(r2, r1, l, 9), m, col == null ? N : col]); arr.push([S(r2 * 1.05, 9, 7), M4(x2, y2, z2), col == null ? N : col]);
  };
  const b = function (g, m, c) { body.push([g, m, c == null ? N : c]); }, gl = function (g, m) { glow.push([g, m, N]); };
  const eye = function (x, y, z, r) { gl(S(r, 12, 9), M4(x, y, z)); eyes.push([x, y, z + r * 0.4, r]); }, eyes = [];
  const limb = function (x, y, z, ph, amp, up, fn) { const L = [], G = []; fn(L, G); limbs.push({ p: [x, y, z], ph: ph, amp: amp, up: up, body: mergeGeos(L), glow: G.length ? mergeGeos(G) : null }); };
  let top = 2.6, spots = [];
  if (v === 0) {                    // 獵犬：四腳著地、巨大下顎、背脊尖刺
    b(S(0.42), M4(0, 1.12, 0.32, 0, 0, 0, 1, 1.05, 1.15)); b(S(0.34), M4(0, 1.08, -0.42, 0, 0, 0, 0.9, 0.95, 1.4)); seg(body, 0, 1.3, 0.55, 0, 1.6, 0.95, 0.24, 0.2);
    b(S(0.27), M4(0, 1.66, 1.02, 0, 0, 0, 0.95, 0.9, 1.1)); b(B(0.26, 0.15, 0.5), M4(0, 1.62, 1.36, 0.1)); b(B(0.22, 0.08, 0.46), M4(0, 1.4, 1.3, 0.38), D);
    [-1, 1].forEach(function (q) { b(K(0.09, 0.34, 5), M4(q * 0.17, 1.95, 0.9, -0.5, 0, -q * 0.3)); eye(q * 0.14, 1.76, 1.22, 0.05); for (let k = 0; k < 4; k++) { b(K(0.022, 0.1, 5), M4(q * 0.105, 1.51, 1.2 + k * 0.11, PI), W0); b(K(0.018, 0.08, 5), M4(q * 0.085, 1.45 - k * 0.035, 1.18 + k * 0.1), W0); } });
    for (let k = 0; k < 6; k++) b(K(0.06, 0.3 - Math.abs(k - 2) * 0.03, 5), M4(0, 1.58 - k * 0.045, 0.42 - k * 0.2, -0.55), D); seg(body, 0, 1.15, -0.85, 0, 1.45, -1.3, 0.09, 0.05); seg(body, 0, 1.45, -1.3, 0, 1.85, -1.5, 0.05, 0.015);
    [[-1, 1, 0], [1, 1, PI], [-1, -1, PI], [1, -1, 0]].forEach(function (q) { limb(q[0] * 0.3, 1.0, q[1] > 0 ? 0.42 : -0.62, q[2], 0.5, 0, function (L, G) { seg(L, 0, 0, 0, q[0] * 0.05, -0.45, q[1] > 0 ? 0.08 : -0.16, 0.14, 0.08); seg(L, q[0] * 0.05, -0.45, q[1] > 0 ? 0.08 : -0.16, q[0] * 0.05, -0.93, q[1] > 0 ? 0.02 : 0.04, 0.075, 0.055); for (let k = -1; k < 2; k++) G.push([K(0.025, 0.15, 5), M4(q[0] * 0.05 + k * 0.05, -0.95, 0.12, PI / 2), N]); }); });
    top = 2.15; spots = [[0, 1.6, 0.1, 0.2], [-0.25, 1.4, -0.3, 0.16], [0.26, 1.42, -0.1, 0.16], [0, 1.45, -0.6, 0.15]];
  } else if (v === 1) {             // 蜘蛛：大肚子、八隻彎腳、一堆眼睛
    b(S(0.56, 22, 16), M4(0, 1.12, -0.62, -0.25, 0, 0, 1, 0.88, 1.2)); b(S(0.34), M4(0, 0.95, 0.12, 0, 0, 0, 1.1, 0.8, 1.05)); b(S(0.25), M4(0, 1.0, 0.44)); for (let k = 0; k < 3; k++) b(new THREE.TorusGeometry(0.5 - k * 0.09, 0.025, 6, 20), M4(0, 1.2, -0.62 - k * 0.2, 0.1), D);
    [-1, 1].forEach(function (q) { eye(q * 0.09, 1.07, 0.65, 0.055); eye(q * 0.18, 1.14, 0.56, 0.035); eye(q * 0.055, 1.19, 0.6, 0.03); seg(body, q * 0.1, 0.88, 0.62, q * 0.12, 0.74, 0.76, 0.05, 0.04, D); b(K(0.035, 0.2, 6), M4(q * 0.1, 0.62, 0.78, PI), W0); });
    for (let k = 0; k < 4; k++) [-1, 1].forEach(function (q) { const a = (k - 1.5) * 0.48, c = Math.cos(a) * q, d = Math.sin(a) * -1; limb(q * 0.28, 0.98, 0.18 - k * 0.12, (k + (q > 0 ? 1 : 0)) * PI, 0.22, 0, function (L, G) { seg(L, 0, 0, 0, c * 0.62, 0.62, d * 0.6, 0.075, 0.055); seg(L, c * 0.62, 0.62, d * 0.6, c * 1.18, -0.98, d * 1.15, 0.05, 0.018); G.push([S(0.045, 8, 6), M4(c * 0.62, 0.66, d * 0.6), N]); }); });
    top = 1.8; spots = [[0, 1.6, -0.6, 0.24], [-0.32, 1.4, -0.75, 0.18], [0.32, 1.4, -0.55, 0.18], [0, 1.35, -1.1, 0.18]];
  } else if (v === 2) {             // 巨漢：超寬肩膀、小頭、拖地的大拳頭
    b(S(0.62, 22, 16), M4(0, 1.72, 0.04, 0, 0, 0, 1.12, 0.82, 0.78)); b(S(0.42), M4(0, 1.16, 0, 0, 0, 0, 1, 1, 0.85)); b(S(0.2), M4(0, 2.32, 0.34, 0, 0, 0, 1, 1.05, 1)); b(B(0.3, 0.12, 0.16), M4(0, 2.2, 0.48), D); [-1, 1].forEach(function (q) { b(S(0.3), M4(q * 0.62, 1.98, 0)); b(K(0.05, 0.16, 5), M4(q * 0.1, 2.31, 0.56), W0); eye(q * 0.085, 2.39, 0.51, 0.042);  for (let k = 0; k < 3; k++) b(B(0.26 - k * 0.03, 0.15, 0.1), M4(q * (0.16 - k * 0.012), 1.72 - k * 0.2, 0.44 - k * 0.05, 0.12 + k * 0.1, q * 0.3, q * -0.12), D); });
    [-1, 1].forEach(function (q, i) { limb(q * 0.72, 1.96, 0.02, i * PI, 0.35, 1, function (L, G) { seg(L, 0, 0, 0, q * 0.16, -0.72, 0.06, 0.2, 0.15); seg(L, q * 0.16, -0.72, 0.06, q * 0.06, -1.42, 0.2, 0.17, 0.16); L.push([S(0.23), M4(q * 0.06, -1.52, 0.22), N]); for (let k = -1; k < 2; k++) G.push([K(0.045, 0.2, 5), M4(q * 0.06 + k * 0.1, -1.62, 0.4, 1.9), N]); }); });
    [-1, 1].forEach(function (q, i) { limb(q * 0.24, 0.92, 0, (1 - i) * PI, 0.4, 0, function (L) { seg(L, 0, 0, 0, q * 0.06, -0.45, 0.08, 0.2, 0.15); seg(L, q * 0.06, -0.45, 0.08, q * 0.06, -0.86, 0, 0.14, 0.13); L.push([B(0.26, 0.12, 0.4), M4(q * 0.06, -0.86, 0.08), N]); }); });
    top = 2.6; spots = [[-0.5, 2.2, -0.12, 0.2], [0.5, 2.2, -0.12, 0.2], [0, 2.05, -0.35, 0.22], [0, 1.5, -0.4, 0.18]];
  } else if (v === 3) {             // 瘦長人：細長四肢、沒有五官的臉只有一道直裂的嘴
    seg(body, 0, 1.3, 0, 0, 2.02, 0.05, 0.11, 0.17); b(S(0.19), M4(0, 1.95, 0.02, 0, 0, 0, 1.35, 0.8, 0.8)); for (let k = 0; k < 5; k++) b(new THREE.TorusGeometry(0.17 - k * 0.012, 0.018, 6, 18), M4(0, 1.88 - k * 0.11, 0.03, PI / 2), D); b(S(0.13), M4(0, 1.28, 0, 0, 0, 0, 1.2, 0.8, 0.9)); seg(body, 0, 2.08, 0.04, 0, 2.26, 0.12, 0.06, 0.055);
    b(S(0.18, 20, 16), M4(0, 2.45, 0.14, 0.15, 0, 0, 0.92, 1.4, 0.98)); gl(B(0.035, 0.27, 0.03), M4(0, 2.4, 0.325, 0.12)); eyes.push([0, 2.42, 0.34, 0.06]); for (let k = 0; k < 4; k++) [-1, 1].forEach(function (q) { b(K(0.013, 0.05, 4), M4(q * 0.03, 2.31 + k * 0.06, 0.335, 0, 0, q * PI / 2), W0); });
    [-1, 1].forEach(function (q, i) { limb(q * 0.26, 2.0, 0.03, i * PI, 0.35, 1, function (L, G) { seg(L, 0, 0, 0, q * 0.12, -0.78, -0.04, 0.05, 0.04); seg(L, q * 0.12, -0.78, -0.04, q * 0.07, -1.5, 0.1, 0.04, 0.03); for (let k = -1; k < 3; k++) { seg(L, q * 0.07, -1.5, 0.1, q * 0.07 + (k - 0.5) * 0.06, -1.68, 0.14, 0.018, 0.013); G.push([K(0.016, 0.18, 5), M4(q * 0.07 + (k - 0.5) * 0.07, -1.76, 0.155, PI), N]); } }); });
    [-1, 1].forEach(function (q, i) { limb(q * 0.1, 1.25, 0, (1 - i) * PI, 0.45, 0, function (L) { seg(L, 0, 0, 0, q * 0.05, -0.6, 0.06, 0.07, 0.045); seg(L, q * 0.05, -0.6, 0.06, q * 0.05, -1.2, -0.02, 0.045, 0.035); L.push([B(0.09, 0.05, 0.3), M4(q * 0.05, -1.22, 0.07), N]); }); });
    top = 2.85; spots = [[-0.24, 2.1, -0.05, 0.13], [0.24, 2.1, -0.05, 0.13], [0, 1.8, -0.18, 0.14], [0, 2.75, 0.05, 0.13]];
  } else if (v === 4) {             // 幽魂：飄著的破斗篷、兜帽裡只有兩點光、骨手
    b(new THREE.ConeGeometry(0.52, 1.7, 11, 1, false), M4(0, 1.32, 0)); b(S(0.32), M4(0, 2.0, 0, 0, 0, 0, 1.1, 0.75, 0.85)); b(S(0.3, 18, 14), M4(0, 2.32, 0.02, 0, 0, 0, 1, 1.15, 1.05)); b(K(0.24, 0.5, 9), M4(0, 2.66, -0.14, -0.6)); b(S(0.225, 16, 12), M4(0, 2.29, 0.13, 0, 0, 0, 0.92, 1.1, 0.9), 0x101010);
    for (let k = 0; k < 9; k++) { const a = k / 9 * PI * 2; b(K(0.14, 0.45 + (k % 3) * 0.16, 4), M4(Math.sin(a) * 0.42, 0.42 - (k % 3) * 0.06, Math.cos(a) * 0.42, PI, a, 0), k % 2 ? D : N); } [-1, 1].forEach(function (q) { eye(q * 0.09, 2.34, 0.335, 0.045); }); gl(new THREE.TorusGeometry(0.1, 0.014, 6, 14, PI), M4(0, 2.14, 0.33));
    [-1, 1].forEach(function (q, i) { limb(q * 0.34, 2.0, 0.05, i * PI, 0.25, 1, function (L, G) { L.push([new THREE.ConeGeometry(0.2, 0.95, 8), M4(q * 0.1, -0.42, 0.08, 0.1, 0, q * 0.12), N]); seg(L, q * 0.12, -0.8, 0.1, q * 0.12, -1.0, 0.14, 0.035, 0.03, W0); for (let k = -1; k < 3; k++) { seg(L, q * 0.12, -1.0, 0.14, q * 0.12 + (k - 0.5) * 0.07, -1.22, 0.2, 0.016, 0.012, W0); G.push([K(0.015, 0.12, 4), M4(q * 0.12 + (k - 0.5) * 0.08, -1.28, 0.215, PI), N]); } }); });
    top = 2.95; spots = [[-0.36, 2.1, -0.05, 0.16], [0.36, 2.1, -0.05, 0.16], [0, 1.7, -0.35, 0.16], [0, 1.2, -0.42, 0.15]];
  } else if (v === 5) {             // 獨眼觸手：一顆大眼球，底下一圈擺動的觸手
    b(S(0.6, 26, 20), M4(0, 1.75, 0)); b(S(0.42, 22, 16), M4(0, 1.75, 0.29), W0); gl(S(0.24, 20, 14), M4(0, 1.75, 0.52, 0, 0, 0, 1, 1, 0.8)); b(S(0.11, 14, 10), M4(0, 1.75, 0.68, 0, 0, 0, 0.55, 1.35, 0.6), 0x080808); eyes.push([0, 1.75, 0.6, 0.2]);
    b(new THREE.TorusGeometry(0.42, 0.085, 9, 26), M4(0, 1.75, 0.36), D); for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; b(K(0.05, 0.2, 5), M4(Math.cos(a) * 0.5, 1.75 + Math.sin(a) * 0.5, 0.32, 0, 0, a - PI / 2), W0); }
    [-0.9, -0.3, 0.3, 0.9].forEach(function (a) { seg(body, Math.sin(a) * 0.4, 2.2, -0.05, Math.sin(a) * 0.62, 2.55, -0.12, 0.045, 0.03); eye(Math.sin(a) * 0.62, 2.6, -0.1, 0.05); });
    for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2 + 0.3, c = Math.cos(a), d = Math.sin(a); limb(c * 0.3, 1.3, d * 0.3, k * 1.1, 0.28, 0, function (L, G) { seg(L, 0, 0.1, 0, c * 0.2, -0.4, d * 0.2, 0.11, 0.08); seg(L, c * 0.2, -0.4, d * 0.2, c * 0.1, -0.85, d * 0.1, 0.08, 0.05); seg(L, c * 0.1, -0.85, d * 0.1, c * 0.36, -1.22, d * 0.36, 0.05, 0.02); for (let j = 0; j < 3; j++) G.push([S(0.03, 7, 5), M4(c * (0.26 - j * 0.03), -0.25 - j * 0.24, d * (0.26 - j * 0.03)), N]); }); }
    top = 2.8; spots = [[-0.42, 2.12, -0.2, 0.18], [0.42, 2.12, -0.2, 0.18], [0, 2.1, -0.45, 0.2], [0, 1.6, -0.6, 0.18]];
  } else if (v === 6) {             // 螳螂：三角頭、鐮刀手、細腰、四隻腳
    seg(body, 0, 1.15, -0.1, 0, 2.05, 0.22, 0.12, 0.15); b(S(0.2), M4(0, 2.0, 0.2, 0.3, 0, 0, 1.15, 0.9, 0.8)); b(S(0.3, 18, 12), M4(0, 1.05, -0.72, -0.18, 0, 0, 0.8, 0.65, 1.9)); for (let k = 0; k < 4; k++) b(new THREE.TorusGeometry(0.2 - k * 0.03, 0.02, 6, 16), M4(0, 1.03, -0.55 - k * 0.2), D); [-1, 1].forEach(function (q) { b(B(0.2, 0.02, 1.0), M4(q * 0.13, 1.28, -0.75, -0.12, q * 0.12, q * 0.35), D); });
    b(K(0.24, 0.4, 3), M4(0, 2.32, 0.36, PI + 0.35, 0, 0, 1.15, 1, 0.75)); [-1, 1].forEach(function (q) { gl(S(0.1, 14, 10), M4(q * 0.2, 2.44, 0.36, 0, 0, q * 0.4, 0.75, 1.15, 0.9)); eyes.push([q * 0.2, 2.44, 0.42, 0.08]); seg(body, q * 0.07, 2.5, 0.38, q * 0.24, 2.9, 0.62, 0.014, 0.006); b(K(0.022, 0.12, 5), M4(q * 0.045, 2.1, 0.46, PI), W0); });
    [-1, 1].forEach(function (q, i) { limb(q * 0.24, 2.0, 0.26, i * PI, 0.3, 1, function (L, G) { seg(L, 0, 0, 0, q * 0.14, -0.62, 0.12, 0.07, 0.055); seg(L, q * 0.14, -0.62, 0.12, q * 0.12, -0.22, 0.6, 0.055, 0.045); G.push([K(0.07, 1.0, 4), M4(q * 0.12, -0.66, 0.74, PI - 0.18, 0, 0, 0.45, 1, 1.3), N]); for (let k = 0; k < 3; k++) L.push([K(0.022, 0.1, 4), M4(q * 0.13, -0.46 + k * 0.1, 0.36 + k * 0.1, 2.3), W0]); }); });
    [[-1, 1, 0], [1, 1, PI], [-1, -1, PI], [1, -1, 0]].forEach(function (q) { limb(q[0] * 0.1, 1.15, q[1] > 0 ? 0 : -0.3, q[2], 0.3, 0, function (L) { seg(L, 0, 0, 0, q[0] * 0.48, 0.12, q[1] * 0.2, 0.05, 0.04); seg(L, q[0] * 0.48, 0.12, q[1] * 0.2, q[0] * 0.72, -1.13, q[1] * 0.42, 0.038, 0.015); }); });
    top = 2.75; spots = [[0, 1.3, -0.5, 0.16], [0, 1.28, -0.85, 0.16], [0, 1.22, -1.15, 0.14], [0, 2.1, -0.02, 0.14]];
  } else {                          // 角魔：彎角、厚胸、胸口裂紋、粗尾巴
    b(S(0.48, 20, 15), M4(0, 1.72, 0, 0, 0, 0, 1.05, 0.9, 0.78)); b(S(0.34), M4(0, 1.2, 0, 0, 0, 0, 1, 1.05, 0.85)); b(S(0.24, 18, 14), M4(0, 2.28, 0.14, 0, 0, 0, 0.95, 1.1, 1)); b(B(0.22, 0.13, 0.22), M4(0, 2.17, 0.32), D);
    [-1, 1].forEach(function (q) { seg(body, q * 0.16, 2.42, 0.1, q * 0.46, 2.52, 0.02, 0.085, 0.065, W0); seg(body, q * 0.46, 2.52, 0.02, q * 0.56, 2.82, 0.16, 0.065, 0.012, W0); eye(q * 0.09, 2.33, 0.345, 0.045); b(K(0.024, 0.12, 5), M4(q * 0.075, 2.15, 0.44), W0); b(S(0.21), M4(q * 0.48, 1.98, 0)); b(K(0.07, 0.3, 5), M4(q * 0.56, 2.2, 0, 0, 0, -q * 0.5), W0); });
    for (let k = 0; k < 5; k++) gl(B(0.03, 0.26, 0.03), M4((k - 2) * 0.1, 1.68 + (k % 2) * 0.13, 0.355 - Math.abs(k - 2) * 0.022, 0.05, 0, k % 2 ? 0.55 : -0.55)); seg(body, 0, 1.0, -0.2, 0, 0.55, -0.75, 0.17, 0.12); seg(body, 0, 0.55, -0.75, 0, 0.35, -1.25, 0.12, 0.05); gl(K(0.1, 0.3, 4), M4(0, 0.36, -1.42, -PI / 2));
    [-1, 1].forEach(function (q, i) { limb(q * 0.52, 1.95, 0.02, i * PI, 0.35, 1, function (L, G) { seg(L, 0, 0, 0, q * 0.12, -0.58, 0, 0.14, 0.1); seg(L, q * 0.12, -0.58, 0, q * 0.06, -1.12, 0.14, 0.11, 0.09); L.push([S(0.12), M4(q * 0.06, -1.2, 0.16), N]); for (let k = -1; k < 2; k++) G.push([K(0.032, 0.26, 5), M4(q * 0.06 + k * 0.065, -1.38, 0.2, PI - 0.2), N]); }); });
    [-1, 1].forEach(function (q, i) { limb(q * 0.2, 1.0, 0, (1 - i) * PI, 0.42, 0, function (L) { seg(L, 0, 0, 0, q * 0.06, -0.42, 0.16, 0.17, 0.11); seg(L, q * 0.06, -0.42, 0.16, q * 0.06, -0.75, -0.1, 0.1, 0.07); seg(L, q * 0.06, -0.75, -0.1, q * 0.06, -0.94, 0.02, 0.07, 0.07); L.push([B(0.18, 0.1, 0.24), M4(q * 0.06, -0.95, 0.07), D]); }); });
    top = 2.9; spots = [[-0.3, 2.05, -0.3, 0.2], [0.3, 2.05, -0.3, 0.2], [0, 1.8, -0.4, 0.22], [0, 1.4, -0.36, 0.17]];
  }
  return (MON_SHAPE[v] = { body: mergeGeos(body), glow: mergeGeos(glow), limbs: limbs, eyes: eyes, top: top, spots: spots });
}
// 屬性特徵：火焰、冰晶、膿包、暗影尖刺，長在每種怪物背上的固定位置
const MON_MARK = {};
function monMark(kind, v) {
  const key = kind + v; if (MON_MARK[key]) return MON_MARK[key];
  const out = [];
  monShape(v).spots.forEach(function (q, k) {
    const r = q[3];
    if (kind === 'fire') { out.push([new THREE.ConeGeometry(r * 0.5, r * 2.2, 5), M4(q[0], q[1] + r * 0.7, q[2], -0.35, k, 0), 0xffffff], [new THREE.ConeGeometry(r * 0.32, r * 1.4, 5), M4(q[0] + r * 0.5, q[1] + r * 0.4, q[2], -0.3, k, -0.35), 0xffffff]); }
    else if (kind === 'ice') { out.push([new THREE.OctahedronGeometry(r * 0.75), M4(q[0], q[1] + r * 0.5, q[2], -0.4, k, 0.15 * (k % 2 ? 1 : -1), 0.6, 1.9, 0.6), 0xffffff], [new THREE.OctahedronGeometry(r * 0.5), M4(q[0] + r * 0.55, q[1] + r * 0.2, q[2], -0.3, 0, -0.5, 0.6, 1.7, 0.6), 0xffffff]); }
    else if (kind === 'poison') { out.push([new THREE.SphereGeometry(r * 0.8, 12, 9), M4(q[0], q[1], q[2]), 0xffffff], [new THREE.SphereGeometry(r * 0.45, 10, 7), M4(q[0] + r * 0.75, q[1] - r * 0.4, q[2] + r * 0.2), 0xffffff]); }
    else out.push([new THREE.ConeGeometry(r * 0.28, r * 3, 4), M4(q[0], q[1] + r * 0.7, q[2] - r * 0.6, -0.9, 0, (k % 2 ? 0.25 : -0.25)), 0xffffff]);
  });
  return (MON_MARK[key] = mergeGeos(out));
}
// 沿著法線往外長一點點的外殼：畫反面當描邊
const hullCache = new WeakMap();
function hullGeo(geo, d) {
  if (hullCache.has(geo)) return hullCache.get(geo);
  const g = geo.clone(), p = g.attributes.position.array, n = g.attributes.normal.array;
  for (let i = 0; i < p.length; i++) p[i] += n[i] * d; g.deleteAttribute('color'); hullCache.set(geo, g); return g;
}
// 每一關換一批怪物種類：seed 變了才重建（形狀有快取，很快）
let monSeed = null;
function monRoll(seed, n) {
  if (monSeed === seed && view.monsters.length >= n) return;
  monSeed = seed;
  view.monsters.forEach(function (m) { dropObj(m.group); dropObj(m.mound); dropObj(m.bar); m.barTex.dispose(); m.group.traverse(function (o) { if (o.material) o.material.dispose(); }); });
  view.monsters = []; for (let i = 0; i < n; i++) view.monsters.push(buildMonster(['fire', 'ice', 'poison', 'shadow'][i % 4], (seed + i * 3) % 8));
}
function buildMonster(kind, v) {
  const col = MON_COL[kind] || MON_COL.fire, sh = monShape(v = (v | 0) % 8);
  const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.userData.el = MON_COL[kind] ? kind : 'fire';
  const skinM = RR.Game && RR.Game.settings ? RR.Game.settings.monSkin | 0 : 0;   // 怪物造型：0 預設（黑）、1 骸骨白、2 霓虹
  const deep = new THREE.Color(col[1]);
  const dark = litMat({ vertexColors: true, color: skinM === 1 ? 0xe8e2d0 : skinM === 2 ? 0x101018 : new THREE.Color(0x0b0b0e).lerp(deep, 0.025), shininess: 30, emissive: deep.clone().multiplyScalar(skinM === 2 ? 0.7 : skinM === 1 ? 0.02 : 0.06) });
  const hot = new THREE.MeshBasicMaterial({ color: col[0] }), tint = litMat({ color: col[1], emissive: deep.clone().multiplyScalar(0.5), shininess: 60 }), edge = new THREE.MeshBasicMaterial({ color: deep.clone().multiplyScalar(0.75), side: THREE.BackSide });
  const put = function (to, body, glow) {
    to.add(new THREE.Mesh(body, dark), new THREE.Mesh(hullGeo(body, 0.014), edge)); if (glow) to.add(new THREE.Mesh(glow, hot));
  };
  put(g, sh.body, sh.glow); g.add(new THREE.Mesh(monMark(kind, v), tint));
  const limbs = sh.limbs.map(function (q) { const pv = new THREE.Group(); pv.position.set(q.p[0], q.p[1], q.p[2]); put(pv, q.body, q.glow); g.add(pv); return { g: pv, ph: q.ph, amp: q.amp, up: q.up }; });
  // 不再每隻怪掛一盞點光源：光源數一變，所有材質都要重新編譯（手機會頓一下），怪多時每個像素也要多算一盞光
  castAll(g); addShadow(g, v === 1 || v === 0 ? 0.85 : 0.6);
  // 眼睛的光暈：黑暗中遠遠就看得到
  sh.eyes.slice(0, 3).forEach(function (e) { const gs = glowSprite(col[0], Math.max(0.3, e[3] * 5)); gs.position.set(e[0], e[1], e[2] + 0.04); g.add(gs); });
  g.visible = false; scene.add(g);
  // 血量條＋護盾條：畫在同一張小畫布上，數值變了才重畫
  const barCv = document.createElement('canvas'); barCv.width = 128; barCv.height = 24;
  const barTex = new THREE.CanvasTexture(barCv);
  const bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: barTex, transparent: true, depthTest: false, fog: false }));
  bar.scale.set(1.3, 0.24, 1); bar.position.set(0, sh.top + 0.3, 0); bar.visible = false; bar.renderOrder = 10; g.add(bar);
  return { group: g, limbs: limbs, top: sh.top, x: 0, z: 0, rot: 0, tx: 0, tz: 0, trot: 0, chase: false, fresh: true, bar: bar, barCv: barCv, barTex: barTex, barKey: '' };
}

// 描邊（反面放大的外殼）讓造型輪廓清楚；腳下加一塊圓形陰影
// 角色表面：布料織紋（貼圖，依 UV 鋪在身上）＋亮色部件（盔甲、機器人、太空衣）的金屬光澤；深色不加，保留原本的黑色細節
let clothTex = null;
function getClothTex() {
  if (clothTex) return clothTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d');
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) for (let x = 0; x < 128; x += 4) {
    if (((x + y) / 4) % 2) { c.fillStyle = 'rgba(0,0,0,0.07)'; c.fillRect(x, y, 4, 4); }   // 斜紋交錯
  }
  for (let i = 0; i < 400; i++) { c.fillStyle = 'rgba(0,0,0,' + (Math.random() * 0.12).toFixed(3) + ')'; c.fillRect(Math.random() * 128, Math.random() * 128, 1, 1); }
  clothTex = new THREE.CanvasTexture(cv); clothTex.wrapS = clothTex.wrapT = THREE.RepeatWrapping; clothTex.repeat.set(2, 2);
  return clothTex;
}
function addSurface(group) {
  const seen = new Set();
  group.traverse(function (o) {
    if (!o.isMesh) return; const m = o.material;
    if (!m || seen.has(m) || m.transparent || !(m.isMeshPhongMaterial || m.isMeshLambertMaterial)) return; seen.add(m);
    const lum = (m.color.r + m.color.g + m.color.b) / 3;
    if (lum < 0.12) return;
    if (!m.map) m.map = getClothTex();
    if (lum > 0.5 && m.isMeshPhongMaterial) { m.shininess = 80; m.specular.setHex(0x9a9a9a); }
    m.needsUpdate = true;
  });
}
function addOutline(group, color, k) {
  const om = new THREE.MeshBasicMaterial({ color: color, side: THREE.BackSide }), list = [];
  group.traverse(function (o) { if (o.isMesh && !o.material.transparent && o.material.side !== THREE.DoubleSide) list.push(o); });
  list.forEach(function (o) { const sh = new THREE.Mesh(o.geometry, om); sh.scale.setScalar(k); o.add(sh); });
}
let shadowTex = null;
function addShadow(group, r) {
  if (!shadowTex) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); shadowTex = new THREE.CanvasTexture(cv);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2.4, r * 2.4), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.02; group.add(m);
}
function pmat(col, em) { return litMat({ color: col, emissive: new THREE.Color(col).multiplyScalar(em == null ? 0.22 : em), shininess: 20 }); }
// 寫實道具：依場景放桌椅、床、書架、車、貨櫃等（貼牆或散落在地面，只是畫面，不擋路）
function buildProps(style, hr) {
  const P = [], G = [], VX = W.VAN[0], VZ = W.VAN[1], PI = Math.PI, K = isTouchDev() ? 1.1 : 1.45;   // 手機少放一些
  const pick = function (arr) { return arr[Math.floor(hr() * arr.length)]; };
  const edges = [], free = [];
  W.floorCells.forEach(function (fc) {
    const c = fc[0], r = fc[1], cx = c * CS + CS / 2, cz = r * CS + CS / 2, near = Math.hypot(cx - VX, cz - VZ) < CS * 1.5;
    if (!near) free.push([cx, cz]);
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { if (W.isWall(c + d[0], r + d[1])) edges.push({ cx: cx, cz: cz, d: d, c: c, r: r, near: near, lock: (W.lockers || []).some(function (k) { return Math.hypot(k[0] - cx, k[1] - cz) < CS * 0.75; }) }); });
  });
  // 區域座標：貼牆時原點在牆面、+z 朝外、x 沿著牆；散落時原點在地面
  let T = new THREE.Matrix4(), out = P;
  const bb = new THREE.Box3(), pb = new THREE.Box3(), busy = {};
  const add = function (geo, m, col) {
    out.push([geo, T.clone().multiply(m), col]);
    if (out === P) { geo.computeBoundingBox(); pb.copy(geo.boundingBox).applyMatrix4(m); if (pb.min.y < 1.2 && pb.max.y > 0.42) bb.union(pb); }   // 腰部高度的零件才算擋路
  };
  // 擺一件東西：依實際大小產生碰撞圓。一格最多一件大型物，才不會把通道堵死（重複的整件收回）
  const place = function (key, fn, atWall) {
    const p0 = P.length, g0 = G.length; bb.makeEmpty(); fn();
    if (bb.isEmpty() || (atWall ? bb.max.z < 0.6 : Math.min(bb.max.x - bb.min.x, bb.max.z - bb.min.z) < 0.25)) return;
    if (busy[key]) { P.length = p0; G.length = g0; return; }
    busy[key] = 1;
    const x0 = bb.min.x, x1 = bb.max.x, z0 = Math.max(atWall ? 0 : -9, bb.min.z), z1 = bb.max.z, w = x1 - x0, d = z1 - z0, rr = Math.max(0.12, Math.min(w, d) / 2 - 0.04), n = Math.max(1, Math.ceil((Math.max(w, d) - 2 * rr) / (rr * 1.1)) + 1), v = new THREE.Vector3();
    for (let k = 0; k < n; k++) { const f = n === 1 ? 0.5 : k / (n - 1), a = rr + f * (Math.max(w, d) - 2 * rr); v.set(w >= d ? x0 + a : (x0 + x1) / 2, 0, w >= d ? (z0 + z1) / 2 : z0 + a).applyMatrix4(T); solids.push([v.x, v.z, rr, Math.max(0.5, bb.max.y)]); }
  };
  const B = function (w, h, d, x, y, z, col, rx, ry, rz) { add(new THREE.BoxGeometry(w, h, d), M4(x, y, z, rx, ry, rz), col); };
  const C = function (r1, r2, h, x, y, z, col, rx, rz, n) { add(new THREE.CylinderGeometry(r1, r2, h, n || 10), M4(x, y, z, rx, 0, rz), col); };
  const S = function (r, x, y, z, col, sx, sy, sz) { add(new THREE.SphereGeometry(r, 10, 7), M4(x, y, z, 0, 0, 0, sx, sy, sz), col); };
  const lit = function (fn) { out = G; fn(); out = P; };
  const wall = function (e, t) { T = M4(e.cx + e.d[0] * CS / 2, 0, e.cz + e.d[1] * CS / 2, 0, Math.atan2(-e.d[0], -e.d[1])).multiply(M4(t || 0, 0, 0)); };
  // 每面牆依機率挑一種擺設：list＝[[機率, 函式], …]
  const dress = function (list) { edges.forEach(function (e) { if (e.near || e.lock) return; let q = hr() / K; for (let k = 0; k < list.length; k++) { q -= list[k][0]; if (q < 0) { wall(e, (hr() - 0.5) * (list[k][2] || 0)); place(e.c + ',' + e.r, function () { list[k][1](e); }, true); return; } } }); };
  const scatter = function (p, fn) { free.forEach(function (f) { if (hr() < p * K) { T = M4(f[0] + (hr() - 0.5) * 1.8, 0, f[1] + (hr() - 0.5) * 1.8, 0, hr() * 6.28); place(Math.floor(f[0] / CS) + ',' + Math.floor(f[1] / CS), fn, false); } }); };
  // 正對格線擺在空地中央（雨棚、隔間）：四面都是地板的格子才放，gap＝彼此至少隔幾格
  const plaza = function (n, gap, fn) {
    const has = {}, used = []; free.forEach(function (f) { has[Math.floor(f[0] / CS) + ',' + Math.floor(f[1] / CS)] = 1; });
    const c = free.map(function (f) { return [f[0], f[1], hr()]; }).sort(function (a, b) { return a[2] - b[2]; });
    for (let k = 0; k < c.length && used.length < n; k++) {
      const x = Math.floor(c[k][0] / CS), z = Math.floor(c[k][1] / CS), h = has[(x - 1) + ',' + z] && has[(x + 1) + ',' + z], v = has[x + ',' + (z - 1)] && has[x + ',' + (z + 1)];
      if (!h || !v || used.some(function (u) { return Math.abs(u[0] - x) + Math.abs(u[1] - z) < gap; })) continue;
      used.push([x, z]); T = M4(c[k][0], 0, c[k][1], 0, hr() < 0.5 ? 0 : PI / 2); place(x + ',' + z, fn, false);
    }
  };
  // 沿著整面牆連續的東西（水管、飾條）：同一排的牆都要有才接得起來
  const run = function (fn) { edges.forEach(function (e) { wall(e, 0); fn(e, (e.d[0] ? e.c * 3 + (e.d[0] > 0 ? 1 : 0) : e.r * 5 + (e.d[1] > 0 ? 2 : 0)) % 4); }); };
  const pipe = function (y, z, r, col) { C(r, r, CS + 0.02, 0, y, z, col, 0, PI / 2, 8); [-1.2, 1.2].forEach(function (x) { C(r * 1.35, r * 1.35, 0.1, x, y, z, 0x3a3f44, 0, PI / 2, 8); B(0.05, 0.05, z, x, y + r, z / 2, 0x3a3f44); }); };
  const sign = function (col, y, w, h) { B(w, h, 0.03, 0, y, 0.025, 0x1c2024); B(w - 0.06, h - 0.06, 0.035, 0, y, 0.03, col); };
  const paper = function () { for (let k = 0; k < 3; k++) B(0.21, 0.006, 0.29, (hr() - 0.5) * 1.2, 0.012 + k * 0.004, (hr() - 0.5) * 1.2, pick([0xd9d4c4, 0xc8c2ae, 0xe6e2d6]), 0, hr() * 3); };
  const rubble = function () { for (let k = 0; k < 6; k++) { const r = 0.08 + hr() * 0.17; add(new THREE.DodecahedronGeometry(r, 0), M4((hr() - 0.5) * 1.1, r * 0.6, 0.15 + hr() * 0.55, hr() * 3, hr() * 3), pick([0x6b6e6a, 0x575a57, 0x7c7f7a])); } };
  const drum = function (x, z, col) { C(0.28, 0.28, 0.84, x, 0.42, z, col, 0, 0, 14); [0.16, 0.42, 0.68].forEach(function (y) { C(0.292, 0.292, 0.035, x, y, z, 0x2b2f33, 0, 0, 14); }); C(0.25, 0.25, 0.02, x, 0.85, z, 0x2b2f33, 0, 0, 14); };
  const tyre = function (x, y, z) { add(new THREE.TorusGeometry(0.27, 0.11, 7, 16), M4(x, y, z, PI / 2), 0x191b1d); };
  const cone = function () { B(0.42, 0.04, 0.42, 0, 0.02, 0, 0x22262a); C(0.04, 0.16, 0.56, 0, 0.32, 0, 0xf26a1b, 0, 0, 12); C(0.085, 0.112, 0.12, 0, 0.36, 0, 0xffffff, 0, 0, 12); };
  const vending = function (col) { B(0.95, 1.95, 0.7, 0, 0.98, 0.36, col); B(0.6, 1.2, 0.02, -0.12, 1.2, 0.715, 0x10161c); for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) C(0.045, 0.045, 0.15, -0.33 + k * 0.14, 0.76 + r * 0.28, 0.735, pick([0xe23b2e, 0x2f7de0, 0x35a853, 0xf2c21b, 0xf0f0f0]), 0, 0, 8); B(0.5, 0.16, 0.03, -0.12, 0.34, 0.715, 0x10161c); lit(function () { B(0.62, 0.03, 0.02, -0.12, 1.84, 0.72, 0xe8f6ff); B(0.14, 0.2, 0.02, 0.33, 1.4, 0.72, 0x7dffb0); }); };
  // 超商櫥窗：遮陽棚、玻璃、貨架
  const store = function () {
    B(3.0, 1.75, 0.06, 0, 1.2, 0.03, 0xe8eaea); B(2.8, 1.5, 0.02, 0, 1.2, 0.07, 0x27353f);
    for (let r = 0; r < 3; r++) { B(2.7, 0.03, 0.05, 0, 0.72 + r * 0.42, 0.09, 0xb8bec4); for (let k = 0; k < 13; k++) B(0.13, 0.18 + (k % 3) * 0.05, 0.04, -1.24 + k * 0.205, 0.85 + r * 0.42 + (k % 3) * 0.025, 0.095, pick([0xe23b2e, 0xf2c21b, 0x35a853, 0x2f7de0, 0xf0f0f0, 0xe08a2a])); }
    [-0.7, 0.7].forEach(function (x) { B(0.05, 1.5, 0.05, x, 1.2, 0.11, 0xe8eaea); });
    for (let k = 0; k < 8; k++) B(0.375, 0.05, 0.75, -1.31 + k * 0.375, 2.2, 0.4, k % 2 ? 0xf6f2e8 : 0xd8342c, 0.3);
    lit(function () { B(2.7, 0.04, 0.03, 0, 1.92, 0.1, 0xfff4cf); });
  };
  if (style === 'ruin') {          // 廢棄設施：水管、配電箱、鐵門、層架、碎石、警告牌
    run(function (e, q) { if (q === 0) { pipe(WH - 0.32, 0.17, 0.075, 0x7a4a32); pipe(WH - 0.55, 0.13, 0.045, 0x4f6a5a); } else if (q === 2) { B(CS + 0.01, 0.34, 0.4, 0, WH - 0.24, 0.21, 0x6d757a); B(0.05, 0.38, 0.44, 0, WH - 0.24, 0.21, 0x4c5358); } B(CS, 0.14, 0.03, 0, 0.07, 0.015, 0x2a2d2f); });
    dress([
      [0.09, function () { B(1.5, 2.3, 0.12, 0, 1.15, 0.05, 0x3a4147); B(1.2, 2.1, 0.08, 0, 1.06, 0.12, 0x5d6b70); for (let k = -3; k < 4; k++) B(0.09, 0.24, 0.01, k * 0.17, 0.3, 0.165, k % 2 ? 0x1c1e20 : 0xe0a81e, 0, 0, 0.5); add(new THREE.TorusGeometry(0.17, 0.025, 7, 18), M4(0, 1.2, 0.22), 0xb8412f); C(0.03, 0.03, 0.1, 0, 1.2, 0.19, 0x8a9298, PI / 2); B(0.32, 0.03, 0.025, 0, 1.2, 0.22, 0xb8412f); [0.5, 1.7].forEach(function (y) { B(0.12, 0.2, 0.06, -0.6, y, 0.17, 0x2a2f33); }); lit(function () { B(0.3, 0.07, 0.03, 0, 2.42, 0.07, 0xff4a3a); }); }],
      [0.09, function () { B(0.7, 0.95, 0.2, 0, 1.45, 0.1, 0x6f7a80); B(0.62, 0.86, 0.02, 0, 1.45, 0.21, 0x7d898f); add(new THREE.CylinderGeometry(0.13, 0.13, 0.012, 3), M4(0, 1.6, 0.225, PI / 2, PI, 0), 0xf2c21b); B(0.02, 0.09, 0.01, 0, 1.6, 0.236, 0x1c1e20); B(0.04, 0.14, 0.03, 0.24, 1.4, 0.23, 0x23272a); C(0.03, 0.03, WH - 1.9, -0.2, (WH + 1.9) / 2, 0.06, 0x2b2f33); C(0.03, 0.03, 0.98, 0.2, 0.49, 0.06, 0x2b2f33); lit(function () { B(0.05, 0.05, 0.02, -0.2, 1.28, 0.225, 0x6aff8a); B(0.05, 0.05, 0.02, -0.1, 1.28, 0.225, 0xff5a4a); }); }, 2],
      [0.11, function () { for (let y = 0; y < 3; y++) B(1.7, 0.05, 0.5, 0, 0.35 + y * 0.62, 0.28, 0x59626a); [-0.82, 0.82].forEach(function (x) { [0.06, 0.5].forEach(function (z) { B(0.05, 1.75, 0.05, x, 0.87, z, 0x3d454c); }); }); for (let y = 0; y < 3; y++) for (let k = 0; k < 4; k++) { const u = hr(), x = -0.62 + k * 0.4, h = 0.16 + hr() * 0.2, y0 = 0.375 + y * 0.62; if (u < 0.3) continue; if (u < 0.6) B(0.28, h, 0.3, x, y0 + h / 2, 0.28, pick([0x9a7448, 0x7d5c38, 0x5c6b50]), 0, hr() * 0.3); else C(0.09, 0.09, h, x, y0 + h / 2, 0.28, pick([0xb8412f, 0x3f6f8f, 0xb8952f, 0x8a9298])); } }, 1],
      [0.1, rubble, 2], [0.07, function () { sign(pick([0xe0a81e, 0xb8412f, 0x2f6f9f]), 1.75, 0.62, 0.42); B(0.4, 0.05, 0.04, 0, 1.82, 0.035, 0x1c1e20); B(0.3, 0.04, 0.04, 0, 1.7, 0.035, 0x1c1e20); }, 2],
      [0.06, function () { C(0.075, 0.075, 0.42, 0, 0.95, 0.13, 0xc8281e, 0, 0, 12); S(0.075, 0, 1.16, 0.13, 0xc8281e); B(0.06, 0.08, 0.05, 0, 1.25, 0.13, 0x1c1e20); C(0.012, 0.012, 0.3, 0.08, 1.06, 0.16, 0x1c1e20, 0, 0.3); sign(0xc8281e, 1.62, 0.28, 0.28); }, 2.4],
      [0.07, function () { drum(-0.4, 0.38, 0x4f6a5a); drum(0.26, 0.36, pick([0x9a4a2e, 0x3f5f7a, 0xa8882a])); if (hr() < 0.5) add(new THREE.CylinderGeometry(0.28, 0.28, 0.84, 14), M4(0.05, 0.28, 1.0, PI / 2, 0.6), 0x6d6a3a); }, 1],
      [0.08, function () { C(0.05, 0.05, WH, 0, WH / 2, 0.1, 0x7a4a32); C(0.075, 0.075, 0.12, 0, 1.2, 0.1, 0x3a3f44); add(new THREE.TorusGeometry(0.12, 0.018, 6, 14), M4(0, 1.2, 0.26), 0xc8402e); C(0.015, 0.015, 0.16, 0, 1.2, 0.19, 0x3a3f44, PI / 2); B(0.8, 0.012, 0.5, 0, 0.01, 0.35, 0x2c2419); }, 2.6]
    ]);
    scatter(0.1, paper); scatter(0.06, function () { add(new THREE.CircleGeometry(0.55 + hr() * 0.4, 18), M4(0, 0.012, 0, -PI / 2, 0, 0, 1, 0.7, 1), 0x15191c); });
    scatter(0.05, function () { for (let k = 0; k < 4; k++) C(0.014, 0.014, 0.7 + hr() * 0.5, (hr() - 0.5) * 0.4, WH - 0.4 - k * 0.05, (hr() - 0.5) * 0.4, pick([0x1c1e20, 0x8a2f22, 0x2f4f7a]), (hr() - 0.5) * 0.5, (hr() - 0.5) * 0.5, 5); });   // 垂下的電線
  } else if (style === 'hospital') {   // 病床、點滴、藥櫃、輪椅、候診椅
    run(function () { B(CS, 0.09, 0.05, 0, 0.95, 0.025, 0x8fb8b4); B(CS, 0.12, 0.03, 0, 0.06, 0.015, 0x5d7a78); });
    dress([
      [0.2, function () { B(2.0, 0.1, 0.9, 0, 0.5, 0.52, 0xb9c4c9); B(1.94, 0.16, 0.84, 0, 0.62, 0.52, 0xf4f6f6); B(1.2, 0.07, 0.9, 0.3, 0.72, 0.52, 0x7fb3c8); B(0.42, 0.12, 0.6, -0.7, 0.75, 0.52, 0xffffff); [-1, 1].forEach(function (q) { B(0.05, q < 0 ? 0.75 : 0.5, 0.9, q * 1.0, q < 0 ? 0.75 : 0.62, 0.52, 0x93a3aa); [0.14, 0.9].forEach(function (z) { C(0.03, 0.03, 0.42, q * 0.9, 0.24, z, 0x7d8a90); add(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 10), M4(q * 0.9, 0.06, z, PI / 2), 0x22262a); }); }); B(1.0, 0.03, 0.03, 0.1, 0.92, 0.95, 0xc8d2d6); [-0.35, 0.05, 0.5].forEach(function (x) { B(0.03, 0.3, 0.03, x, 0.78, 0.95, 0xc8d2d6); }); C(0.018, 0.018, 1.95, -1.2, 0.98, 0.3, 0xc8d2d6); C(0.16, 0.18, 0.04, -1.2, 0.03, 0.3, 0x7d8a90); B(0.34, 0.02, 0.02, -1.2, 1.94, 0.3, 0xc8d2d6); B(0.13, 0.22, 0.05, -1.09, 1.76, 0.3, 0xd6ecf4); C(0.006, 0.006, 1.0, -1.06, 1.18, 0.34, 0xe8f4f8, 0, 0.12, 4); }],
      [0.1, function () { B(0.95, 1.7, 0.36, 0, 0.88, 0.19, 0xe6ebec); B(0.42, 0.8, 0.02, -0.23, 1.25, 0.38, 0x9fc4d0); B(0.42, 0.8, 0.02, 0.23, 1.25, 0.38, 0x9fc4d0); B(0.88, 0.55, 0.02, 0, 0.42, 0.38, 0xd2dadc); B(0.07, 0.22, 0.01, 0, 1.25, 0.395, 0xd8342c); B(0.22, 0.07, 0.01, 0, 1.25, 0.395, 0xd8342c); for (let k = 0; k < 5; k++) C(0.035, 0.035, 0.14, -0.32 + k * 0.15, 1.8, 0.2, pick([0xb8692e, 0xffffff, 0x4f8f6a, 0xd8b84a])); }, 1.6],
      [0.08, function () { [-0.6, 0, 0.6].forEach(function (x) { B(0.5, 0.05, 0.46, x, 0.45, 0.32, 0x3f8f96); B(0.5, 0.5, 0.05, x, 0.75, 0.1, 0x3f8f96, -0.15); }); B(1.8, 0.05, 0.05, 0, 0.4, 0.3, 0x59656b); [-0.7, 0.7].forEach(function (x) { B(0.05, 0.4, 0.4, x, 0.2, 0.3, 0x59656b); }); }],
      [0.07, function () { [-1, 1].forEach(function (q) { add(new THREE.TorusGeometry(0.29, 0.03, 6, 20), M4(q * 0.3, 0.3, 0.6, 0, PI / 2), 0x23282c); add(new THREE.TorusGeometry(0.09, 0.025, 6, 12), M4(q * 0.24, 0.1, 1.02, 0, PI / 2), 0x23282c); B(0.03, 0.03, 0.4, q * 0.27, 0.7, 0.62, 0x9aa6ac); C(0.018, 0.018, 0.75, q * 0.24, 0.72, 0.36, 0x9aa6ac); }); B(0.5, 0.05, 0.44, 0, 0.48, 0.62, 0x2c4f73); B(0.5, 0.5, 0.05, 0, 0.78, 0.38, 0x2c4f73, -0.1); B(0.4, 0.03, 0.18, 0, 0.12, 1.06, 0x59656b); }, 1.6],
      [0.07, function () { sign(0xf4f6f6, 1.75, 0.7, 0.4); B(0.06, 0.24, 0.04, -0.18, 1.75, 0.035, 0xd8342c); B(0.24, 0.06, 0.04, -0.18, 1.75, 0.035, 0xd8342c); B(0.24, 0.05, 0.04, 0.15, 1.8, 0.035, 0x2f6f9f); B(0.24, 0.05, 0.04, 0.15, 1.7, 0.035, 0x2f6f9f); }, 2]
    ]); scatter(0.09, paper);
  } else if (style === 'library') {   // 書架一本一本的書、閱覽桌燈、書堆
    const bc = [0x8a3226, 0x2e4f72, 0x3c6e3a, 0x96762f, 0x5c3f74, 0xa8562e, 0x2a5f5a, 0xc8b48a];
    dress([[0.38, function () { B(3.1, 0.08, 0.46, 0, 2.56, 0.24, 0x4a2e17); B(3.0, 2.5, 0.03, 0, 1.28, 0.03, 0x3a2412); [-1.52, 0, 1.52].forEach(function (x) { B(0.06, 2.56, 0.44, x, 1.28, 0.23, 0x5b3a1e); }); for (let y = 0; y < 5; y++) { B(3.0, 0.045, 0.42, 0, 0.12 + y * 0.49, 0.22, 0x6b4626); let x = -1.44; while (x < 1.4) { const w = 0.07 + hr() * 0.09, h = 0.27 + hr() * 0.13; if (hr() < 0.88 && Math.abs(x + w / 2) > 0.07) B(w - 0.008, h, 0.28, x + w / 2, 0.145 + y * 0.49 + h / 2, 0.24, pick(bc)); x += w * (isTouchDev() ? 1.25 : 1.05); } } }],
      [0.05, function () { for (let k = 0; k < 8; k++) B(0.3, 0.06, 0.22, 0, 0.03 + k * 0.062, 0.3, pick(bc), 0, (hr() - 0.5) * 0.5); }, 2.4]]);
    scatter(0.06, function () { B(1.6, 0.06, 0.85, 0, 0.75, 0, 0x7a5228); [-0.7, 0.7].forEach(function (x) { [-0.34, 0.34].forEach(function (z) { B(0.07, 0.74, 0.07, x, 0.37, z, 0x4a2e17); }); }); B(0.36, 0.04, 0.26, -0.3, 0.8, 0.1, pick(bc), 0, 0.3); B(0.36, 0.04, 0.26, -0.3, 0.84, 0.1, pick(bc), 0, -0.2); C(0.07, 0.09, 0.03, 0.5, 0.79, 0, 0x9a7a2e); C(0.012, 0.012, 0.3, 0.5, 0.94, 0, 0x9a7a2e); B(0.32, 0.08, 0.13, 0.5, 1.1, 0, 0x1f6b45); lit(function () { B(0.28, 0.01, 0.1, 0.5, 1.055, 0, 0xffe7a8); }); B(0.4, 0.04, 0.4, 0, 0.46, 0.75, 0x6b4626); B(0.4, 0.5, 0.04, 0, 0.72, 0.94, 0x6b4626); [-0.17, 0.17].forEach(function (x) { [0.58, 0.92].forEach(function (z) { B(0.04, 0.45, 0.04, x, 0.23, z, 0x4a2e17); }); }); }); scatter(0.05, paper);
  } else if (style === 'garage') {   // 停好的車、輪胎堆、工具櫃、三角錐
    run(function (e, q) { for (let k = 0; k < 4; k++) B(CS / 8, 0.22, 0.02, -CS / 2 + CS / 8 * (k * 2 + 1) - CS / 16, 0.5, 0.012, 0xe0a81e, 0, 0, 0); if (q === 0) pipe(WH - 0.3, 0.16, 0.06, 0xb8412f); });
    const car = function (col) { const z0 = 0.98, ad = function (g, c) { add(g, M4(0, 0, z0, 0, PI / 2), c); }; ad(carHull([[-1.7, 0.3], [-1.72, 0.62], [-0.85, 0.78], [1.25, 0.8], [1.7, 0.72], [1.72, 0.3]], 1.55, 0.1), col); ad(carHull([[-0.8, 0.76], [-0.3, 1.24], [0.8, 1.25], [1.3, 0.78]], 1.34, 0.08), 0x1b2731); ad(carHull([[-0.28, 1.2], [-0.2, 1.3], [0.76, 1.31], [0.84, 1.21]], 1.26, 0.04), col); [-1.05, 1.08].forEach(function (x) { [-0.74, 0.74].forEach(function (z) { C(0.31, 0.31, 0.2, x, 0.31, z0 + z, 0x17191b, PI / 2, 0, 16); C(0.17, 0.17, 0.21, x, 0.31, z0 + z, 0xa9b3bb, PI / 2, 0, 10); }); }); [-0.5, 0.5].forEach(function (z) { B(0.05, 0.12, 0.26, -1.74, 0.6, z0 + z, 0xe8e2c8); B(0.05, 0.1, 0.26, 1.75, 0.62, z0 + z, 0xb8241a); }); B(0.05, 0.1, 0.4, -1.76, 0.42, z0, 0xdfe3e6); };
    dress([[0.17, function () { car(pick([0x9aa4ae, 0x9a2a22, 0x2a4f8f, 0xd8d8d2, 0x33373b, 0x3f6f4f])); }], [0.08, function () { for (let k = 0; k < 4; k++) tyre(-0.3 + (hr() - 0.5) * 0.06, 0.11 + k * 0.21, 0.42); tyre(0.42, 0.11, 0.45); tyre(0.42, 0.32, 0.45); }, 1.6],
      [0.09, function () { B(1.1, 0.95, 0.5, 0, 0.52, 0.27, 0xb8291f); for (let k = 0; k < 4; k++) { B(1.0, 0.18, 0.02, 0, 0.18 + k * 0.21, 0.53, 0x9a1f17); B(0.5, 0.025, 0.03, 0, 0.23 + k * 0.21, 0.55, 0xc8ccd0); } B(1.14, 0.04, 0.54, 0, 1.01, 0.27, 0x23272a); B(1.2, 0.8, 0.03, 0, 1.65, 0.03, 0x59626a); for (let k = 0; k < 6; k++) B(0.04, 0.24 + hr() * 0.2, 0.03, -0.45 + k * 0.18, 1.65, 0.06, pick([0xc8ccd0, 0xe0a81e, 0x8a9298])); }, 1.4]]);
    scatter(0.05, cone); scatter(0.05, function () { add(new THREE.CircleGeometry(0.5 + hr() * 0.3, 16), M4(0, 0.012, 0, -PI / 2), 0x121416); });
  } else if (style === 'subway') {   // 候車椅、路線圖、售票機、販賣機
    run(function () { B(CS, 0.24, 0.02, 0, 2.2, 0.012, 0x2a5ea8); B(CS, 0.04, 0.025, 0, 2.06, 0.014, 0xffffff); B(CS, 0.12, 0.03, 0, 0.06, 0.015, 0x2b2f33); });
    dress([[0.14, function () { [-0.75, -0.25, 0.25, 0.75].forEach(function (x) { B(0.44, 0.05, 0.42, x, 0.45, 0.34, 0xe07b2a); B(0.44, 0.42, 0.05, x, 0.72, 0.13, 0xe07b2a, -0.12); }); B(2.0, 0.06, 0.07, 0, 0.39, 0.33, 0x8a9298); [-0.8, 0.8].forEach(function (x) { B(0.06, 0.38, 0.36, x, 0.19, 0.33, 0x8a9298); }); }, 1],
      [0.1, function () { sign(0xf2f4f5, 1.45, 1.5, 0.85); [[0xd8342c, 0.2], [0x2f7de0, 0], [0x35a853, -0.2]].forEach(function (q) { B(1.2, 0.035, 0.04, 0, 1.45 + q[1], 0.035, q[0]); for (let k = 0; k < 5; k++) C(0.035, 0.035, 0.05, -0.55 + k * 0.27, 1.45 + q[1], 0.04, 0xffffff, PI / 2, 0, 10); }); }, 1.4],
      [0.07, function () { vending(pick([0xd23a3a, 0x2a6fb8, 0x2e8b57])); }, 1.8], [0.06, function () { B(0.8, 1.7, 0.5, 0, 0.85, 0.26, 0x3f4f5c); B(0.5, 0.36, 0.03, 0, 1.3, 0.52, 0x10161c, -0.2); B(0.3, 0.05, 0.03, 0, 0.95, 0.52, 0x10161c); B(0.36, 0.14, 0.03, 0, 0.55, 0.52, 0x10161c); lit(function () { B(0.44, 0.3, 0.01, 0, 1.3, 0.54, 0x4aa8e8, -0.2); B(0.7, 0.12, 0.02, 0, 1.6, 0.52, 0xf2c21b); }); }, 1.8]]);
    scatter(0.05, function () { C(0.24, 0.2, 0.7, 0, 0.35, 0, 0x59656b, 0, 0, 14); C(0.26, 0.26, 0.06, 0, 0.72, 0, 0x2b2f33, 0, 0, 14); }); scatter(0.06, paper);
  } else if (style === 'dock') {   // 貨櫃波浪板、棧板貨物、油桶
    dress([[0.22, function () { const c = pick([0xb83a2a, 0x2a5ea8, 0x3d8b4a, 0xd08a2a, 0x6f7f88]), dk = new THREE.Color(c).multiplyScalar(0.72).getHex(); B(3.8, 2.4, 1.7, 0, 1.24, 0.88, c); for (let k = 0; k < 18; k++) B(0.09, 2.14, 0.04, -1.7 + k * 0.2, 1.24, 1.74, dk); [0.08, 2.4].forEach(function (y) { B(3.86, 0.13, 1.76, 0, y, 0.88, dk); }); [-1.88, 1.88].forEach(function (x) { B(0.12, 2.44, 0.12, x, 1.24, 1.72, dk); }); B(0.7, 0.3, 0.02, 0.9, 1.9, 1.765, 0xf0f0ec); for (let k = 0; k < 4; k++) B(0.08, 0.16, 0.025, 0.68 + k * 0.14, 1.9, 1.77, 0x23272a); }],
      [0.12, function () { for (let k = 0; k < 3; k++) B(1.2, 0.03, 0.18, 0, 0.13, 0.25 + k * 0.32, 0xa8824e); [-0.5, 0, 0.5].forEach(function (x) { B(0.1, 0.1, 0.9, x, 0.06, 0.55, 0x8a6a40); }); for (let y = 0; y < 2; y++) for (let k = 0; k < 2; k++) if (y === 0 || hr() < 0.7) { B(0.52, 0.42, 0.7, -0.28 + k * 0.56, 0.36 + y * 0.43, 0.55, pick([0xb8925c, 0xa67f4a])); B(0.08, 0.425, 0.71, -0.28 + k * 0.56, 0.36 + y * 0.43, 0.55, 0xd9c08a); } }, 1.4], [0.09, function () { drum(-0.35, 0.36, pick([0x2f6f9f, 0xb8412f])); drum(0.32, 0.4, pick([0xe0a81e, 0x4f6a5a])); }, 1.6]]);
    scatter(0.04, cone); scatter(0.04, function () { add(new THREE.TorusGeometry(0.3, 0.05, 7, 20), M4(0, 0.05, 0, PI / 2), 0xa8905a); add(new THREE.TorusGeometry(0.2, 0.05, 7, 18), M4(0, 0.11, 0, PI / 2), 0xa8905a); });
  } else if (style === 'crypt') {   // 石棺、壁上火把、骷髏堆、石柱、蠟燭
    const torchW = function () { B(0.12, 0.24, 0.06, 0, 1.65, 0.04, 0x2b2622); C(0.03, 0.025, 0.42, 0, 1.78, 0.16, 0x4a3018, 0.35); C(0.07, 0.045, 0.1, 0, 1.98, 0.23, 0x2b2622, 0.35); lit(function () { add(new THREE.ConeGeometry(0.075, 0.26, 8), M4(0, 2.13, 0.26), 0xff8a2a); add(new THREE.ConeGeometry(0.04, 0.16, 7), M4(0, 2.1, 0.27), 0xffe07a); }); };
    dress([[0.16, function () { B(2.1, 0.12, 0.95, 0, 0.06, 0.54, 0x55515c); B(1.96, 0.55, 0.8, 0, 0.4, 0.54, 0x716c78); for (let k = -2; k < 3; k++) B(0.05, 0.42, 0.84, k * 0.45, 0.4, 0.54, 0x5f5a66); B(2.12, 0.13, 0.94, hr() < 0.4 ? 0.3 : 0, 0.74, 0.54, 0x827c8a, 0, hr() < 0.4 ? 0.12 : 0); B(0.62, 0.05, 0.12, 0, 0.825, 0.54, 0x9a94a2); B(0.12, 0.05, 0.4, -0.12, 0.825, 0.54, 0x9a94a2); }], [0.14, torchW, 2],
      [0.09, function () { for (let k = 0; k < 7; k++) { const x = (hr() - 0.5) * 0.7, y = 0.11 + (k > 4 ? 0.17 : 0), z = 0.2 + hr() * 0.3; S(0.105, x, y, z, 0xd8cfb8, 0.9, 1, 1.05); [-1, 1].forEach(function (q) { S(0.028, x + q * 0.038, y + 0.01, z + 0.09, 0x14100c); }); B(0.09, 0.05, 0.06, x, y - 0.08, z + 0.06, 0xc8bea4); } }, 2], [0.08, function () { C(0.24, 0.28, 0.24, 0, 0.12, 0.3, 0x67626e, 0, 0, 8); C(0.17, 0.19, WH - 0.5, 0, WH / 2, 0.3, 0x7a7582, 0, 0, 8); C(0.28, 0.2, 0.24, 0, WH - 0.12, 0.3, 0x67626e, 0, 0, 8); }, 2]]);
    scatter(0.06, function () { for (let k = 0; k < 4; k++) { const x = (hr() - 0.5) * 0.5, z = (hr() - 0.5) * 0.5, h = 0.1 + hr() * 0.16; C(0.035, 0.04, h, x, h / 2, z, 0xe8dcc0, 0, 0, 8); lit(function () { add(new THREE.ConeGeometry(0.018, 0.07, 6), M4(x, h + 0.04, z), 0xffb84a); }); } });
  } else if (style === 'station') {   // 加油機、輪胎堆、油桶
    const pumpU = function () { B(1.3, 0.12, 0.8, 0, 0.06, 0, 0x9aa0a4); B(0.8, 1.5, 0.5, 0, 0.87, 0, 0xd8342c); B(0.82, 0.22, 0.52, 0, 1.68, 0, 0xf4f4f0); B(0.56, 0.36, 0.02, 0, 1.3, 0.26, 0x10161c); [-0.17, 0.17].forEach(function (x) { B(0.1, 0.16, 0.08, x, 0.95, 0.29, 0x23272a); add(new THREE.TorusGeometry(0.16, 0.018, 6, 12, PI), M4(x, 0.78, 0.3, 0, 0, PI), 0x17191b); }); lit(function () { B(0.46, 0.09, 0.01, 0, 1.38, 0.275, 0x7dffb0); B(0.46, 0.07, 0.01, 0, 1.24, 0.275, 0xffd24a); }); };
    // 雨棚：白頂紅藍邊、嵌燈、兩根柱子，底下一座加油機
    plaza(6, 4, function () {
      const t0 = T.clone(), H = WH + 0.9; pumpU(); T = t0.clone().multiply(M4(0, 0, 0, 0, PI)); pumpU(); T = t0;
      B(3.9, 0.34, 3.9, 0, H, 0, 0xf1f1ec); B(3.96, 0.14, 3.96, 0, H - 0.04, 0, 0xd8342c); B(3.95, 0.05, 3.95, 0, H - 0.15, 0, 0x2a6fb8);
      [-1.05, 1.05].forEach(function (x) { B(0.2, H, 0.2, x, H / 2, 0, 0xe4e6e6); B(0.26, 0.5, 0.26, x, 0.25, 0, 0xe0a81e); });
      lit(function () { [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]].forEach(function (q) { B(0.6, 0.02, 0.6, q[0], H - 0.19, q[1], 0xfff4cf); }); });
    });
    // 路邊高招牌：油滴圖案＋油價板，圍牆外也看得到
    [[-7, 0.25, 0.9], [1.12, 0.3, -1.2], [0.45, -7, 0.2]].forEach(function (q) {
      const x = q[0] < 0 ? q[0] : q[0] * W.COLS * CS, z = q[1] < 0 ? q[1] : q[1] * W.ROWS * CS; T = M4(x, 0, z, 0, q[2]);
      C(0.22, 0.28, 9, 0, 4.5, 0, 0xb8bec4, 0, 0, 10); B(4.2, 3.2, 0.5, 0, 9.4, 0, 0xd8342c); B(4.3, 0.3, 0.56, 0, 7.75, 0, 0x2a6fb8);
      B(3.4, 2.1, 0.4, 0, 6.4, 0, 0x1b2026);
      lit(function () { [-1, 1].forEach(function (f) { add(new THREE.SphereGeometry(0.72, 14, 10), M4(0, 9.15, f * 0.2, 0, 0, 0, 1, 1, 0.35), 0xfff6e0); add(new THREE.ConeGeometry(0.62, 1.25, 14), M4(0, 10.05, f * 0.2, 0, 0, 0, 1, 1, 0.35), 0xfff6e0); for (let k = 0; k < 3; k++) { B(0.9, 0.34, 0.02, -0.9, 7.0 - k * 0.6, f * 0.21, [0x7dffb0, 0xffd24a, 0xff7a5a][k]); for (let m = 0; m < 3; m++) B(0.3, 0.4, 0.02, 0.15 + m * 0.45, 7.0 - k * 0.6, f * 0.21, 0xf4f4f0); } }); });
    });
    dress([[0.13, store], [0.08, function () { for (let k = 0; k < 4; k++) tyre(0, 0.11 + k * 0.21, 0.42); }, 2], [0.08, function () { drum(-0.32, 0.36, 0xd8342c); drum(0.32, 0.36, 0x2f6f9f); }, 1.6], [0.06, function () { vending(0x2a6fb8); }, 1.8]]); scatter(0.04, cone);
  } else if (style === 'rest') {   // 野餐桌、販賣機、垃圾桶、盆栽
    // 高速公路的綠底路牌門架，圍牆外看得到
    [[-9, 0.4, 1.57], [0.5, -9, 0], [1.1, 0.55, -1.57], [0.5, 1.2, 3.14]].forEach(function (q) {
      T = M4(q[0] < 0 ? q[0] : q[0] * W.COLS * CS, 0, q[1] < 0 ? q[1] : q[1] * W.ROWS * CS, 0, q[2]);
      [-7, 7].forEach(function (x) { C(0.25, 0.3, 9, x, 4.5, 0, 0xaab0b4); }); B(14.6, 0.3, 0.3, 0, 8.9, 0, 0xaab0b4); B(14.6, 0.3, 0.3, 0, 7.9, 0, 0xaab0b4);
      [-3.6, 3.6].forEach(function (x, k) { B(6.2, 3.6, 0.2, x, 8.3, 0.25, 0xf4f4f0); B(5.9, 3.3, 0.22, x, 8.3, 0.26, 0x1f7a4a);
        B(0.42, 1.9, 0.04, x - 1.9, 8.1, 0.39, 0xffffff); add(new THREE.ConeGeometry(0.75, 0.9, 3), M4(x - 1.9, 9.3, 0.39, 0, 0, 0, 1, 1, 0.1), 0xffffff);
        if (k) { B(1.9, 0.9, 0.04, x + 0.9, 8.3, 0.39, 0xffffff); B(0.8, 0.6, 0.04, x + 2.1, 8.15, 0.39, 0xffffff); [0.35, 1.4, 2.1].forEach(function (u) { C(0.24, 0.24, 0.05, x + u, 7.8, 0.41, 0x1f7a4a, PI / 2); }); }
        else { B(0.16, 1.7, 0.04, x + 0.5, 8.3, 0.39, 0xffffff); [-0.18, 0, 0.18].forEach(function (u) { B(0.07, 0.6, 0.04, x + 0.5 + u, 9.1, 0.39, 0xffffff); }); B(0.16, 1.7, 0.04, x + 1.6, 8.3, 0.39, 0xffffff); add(new THREE.SphereGeometry(0.32, 10, 8), M4(x + 1.6, 9, 0.39, 0, 0, 0, 1, 1.5, 0.1), 0xffffff); } });
    });
    scatter(0.05, function () { for (let k = 0; k < 4; k++) B(1.8, 0.05, 0.19, 0, 0.76, -0.33 + k * 0.22, 0xb08550); [-1, 1].forEach(function (q) { B(1.8, 0.05, 0.28, 0, 0.45, q * 0.75, 0xb08550); B(0.08, 0.9, 0.08, q * 0.6, 0.4, 0.3, 0x7a5a32, 0.5); B(0.08, 0.9, 0.08, q * 0.6, 0.4, -0.3, 0x7a5a32, -0.5); B(0.07, 0.07, 1.6, q * 0.6, 0.4, 0, 0x7a5a32); }); });
    dress([[0.17, store], [0.12, function () { vending(pick([0xd23a3a, 0x2a6fb8, 0x2e8b57])); }, 1.8], [0.08, function () { [[-0.35, 0x2f7de0], [0.0, 0x35a853], [0.35, 0xe0a81e]].forEach(function (q) { B(0.32, 0.75, 0.34, q[0], 0.38, 0.25, q[1]); B(0.34, 0.06, 0.36, q[0], 0.78, 0.25, 0x23272a); B(0.2, 0.05, 0.02, q[0], 0.62, 0.43, 0x10161c); }); }, 1.8], [0.08, function () { C(0.26, 0.2, 0.42, 0, 0.21, 0.35, 0xa8562e, 0, 0, 12); for (let k = 0; k < 6; k++) S(0.2, Math.sin(k * 1.05) * 0.16, 0.55 + (k % 3) * 0.15, 0.35 + Math.cos(k * 1.05) * 0.16, k % 2 ? 0x3f7a35 : 0x5a9a42); }, 2]]); scatter(0.04, paper);
  } else if (style === 'field') {   // 階梯看台、板凳、球、計分牌
    const net = function (w, h, x, y, z, ry, rx) { const n = Math.round(w / 0.24), m = Math.round(h / 0.24), t0 = T.clone(); T = t0.clone().multiply(M4(x, y, z, rx || 0, ry || 0)); for (let k = 0; k <= n; k++) B(0.012, h, 0.012, -w / 2 + k * w / n, 0, 0, 0xeef1f2); for (let k = 0; k <= m; k++) B(w, 0.012, 0.012, 0, -h / 2 + k * h / m, 0, 0xeef1f2); T = t0; };
    plaza(4, 4, function () { [-1.5, 1.5].forEach(function (x) { C(0.05, 0.05, 1.9, x, 0.95, 0.5, 0xffffff); C(0.03, 0.03, 2.1, x, 0.95, 0.03, 0xffffff, 0.45); }); C(0.05, 0.05, 3.1, 0, 1.9, 0.5, 0xffffff, 0, PI / 2); net(3, 2.1, 0, 0.95, 0.03, 0, 0.45); });
    dress([[0.17, function () { for (let k = 0; k < 3; k++) { B(3.6, 0.05, 0.34, 0, 0.42 + (2 - k) * 0.36, 0.2 + k * 0.42, 0x2a5aa0); B(3.6, 0.05, 0.3, 0, 0.18 + (2 - k) * 0.36, 0.42 + k * 0.42, 0xb8bec4); } [-1.6, 0, 1.6].forEach(function (x) { for (let k = 0; k < 3; k++) B(0.06, 0.42 + (2 - k) * 0.36, 0.06, x, (0.42 + (2 - k) * 0.36) / 2, 0.2 + k * 0.42, 0x8a9298); }); }],
      [0.08, function () { B(1.5, 1.0, 0.06, 0, 2.35, 0.55, 0xf6f8f8); B(1.56, 0.05, 0.07, 0, 2.86, 0.55, 0xd8342c); B(1.56, 0.05, 0.07, 0, 1.84, 0.55, 0xd8342c); [-0.76, 0.76].forEach(function (x) { B(0.05, 1.05, 0.07, x, 2.35, 0.55, 0xd8342c); }); [[0, 2.42, 0.5, 0.04], [0, 2.02, 0.5, 0.04], [-0.24, 2.22, 0.04, 0.44], [0.24, 2.22, 0.04, 0.44]].forEach(function (q) { B(q[2], q[3], 0.01, q[0], q[1], 0.585, 0xd8342c); }); B(0.09, 0.09, 0.52, 0, 2.3, 0.26, 0x6a7278); add(new THREE.TorusGeometry(0.23, 0.02, 6, 20), M4(0, 1.98, 0.84, PI / 2), 0xf26a1b); for (let k = 0; k < 10; k++) C(0.006, 0.006, 0.36, Math.sin(k * 0.628) * 0.19, 1.8, 0.84 + Math.cos(k * 0.628) * 0.19, 0xffffff); }, 1.6],
      [0.05, function () { B(1.7, 1.0, 0.1, 0, 1.75, 0.07, 0x17301f); lit(function () { B(0.3, 0.36, 0.01, -0.45, 1.75, 0.125, 0xffd24a); B(0.3, 0.36, 0.01, 0.45, 1.75, 0.125, 0xff5a4a); B(0.05, 0.05, 0.01, 0, 1.82, 0.125, 0xffffff); B(0.05, 0.05, 0.01, 0, 1.68, 0.125, 0xffffff); }); }, 1.6]]);
    scatter(0.05, function () { S(0.15, 0, 0.15, 0, 0xf4f4f0); for (let k = 0; k < 5; k++) S(0.05, Math.sin(k * 1.26) * 0.115, 0.15 + (k % 2 ? 0.06 : -0.05), Math.cos(k * 1.26) * 0.115, 0x1c1e20); }); scatter(0.04, cone);
  } else if (style === 'market') {   // 攤位：條紋棚、水果、紙箱、燈泡
    // 橫跨走道的紅燈籠串
    free.forEach(function (f) {
      const c = Math.floor(f[0] / CS), q = Math.floor(f[1] / CS), h = W.isWall(c - 1, q) && W.isWall(c + 1, q), v = W.isWall(c, q - 1) && W.isWall(c, q + 1);
      if ((!h && !v) || hr() < 0.35) return; T = M4(f[0], 0, f[1], 0, h ? 0 : PI / 2); const y0 = WH - 0.12;
      for (let k = 0; k < 8; k++) { const a0 = -CS / 2 + k * CS / 8, a1 = a0 + CS / 8, y = function (x) { return y0 - 0.32 * (1 - Math.pow(x / (CS / 2), 2)); }; B(Math.hypot(CS / 8, y(a1) - y(a0)) + 0.01, 0.02, 0.02, (a0 + a1) / 2, (y(a0) + y(a1)) / 2, 0, 0x2b2622, 0, 0, Math.atan2(y(a1) - y(a0), CS / 8)); }
      [-1.3, -0.45, 0.45, 1.3].forEach(function (x) { const y = y0 - 0.32 * (1 - Math.pow(x / (CS / 2), 2)) - 0.26; lit(function () { add(new THREE.SphereGeometry(0.2, 8, 6), M4(x, y, 0, 0, 0, 0, 1, 0.86, 1), 0xd8200c); [0.1, -0.1].forEach(function (z) { add(new THREE.OctahedronGeometry(0.13, 0), M4(x, y, z), 0xff7a20); }); }); C(0.09, 0.09, 0.05, x, y + 0.18, 0, 0xe0a81e, 0, 0, 5); C(0.09, 0.09, 0.05, x, y - 0.18, 0, 0xe0a81e, 0, 0, 5); C(0.02, 0.035, 0.16, x, y - 0.28, 0, 0xe0a81e, 0, 0, 4); });
    });
    // 霓虹招牌：只有圖案（湯碗、飲料杯、烤串）
    const neon = function () {
      const c = pick([0xff4f9a, 0x4fe0ff, 0x7dff8a, 0xffd24a]), k = pick([0, 1, 2]); B(1.3, 1.3, 0.1, 0, 1.75, 0.06, 0x1a1622);
      lit(function () {
        [[0, 2.36, 1.2, 0.05], [0, 1.14, 1.2, 0.05], [-0.6, 1.75, 0.05, 1.22], [0.6, 1.75, 0.05, 1.22]].forEach(function (q) { B(q[2], q[3], 0.04, q[0], q[1], 0.13, c); });
        if (k === 0) { add(new THREE.TorusGeometry(0.36, 0.035, 6, 18, PI), M4(0, 1.78, 0.13, 0, 0, PI), 0xffffff); B(0.84, 0.06, 0.05, 0, 1.79, 0.13, 0xffffff); [-0.2, 0, 0.2].forEach(function (x) { B(0.04, 0.24, 0.04, x, 2.02, 0.13, 0xffb060, 0, 0, 0.25); }); }
        else if (k === 1) { B(0.05, 0.56, 0.05, -0.2, 1.66, 0.13, 0xffffff, 0, 0, 0.12); B(0.05, 0.56, 0.05, 0.2, 1.66, 0.13, 0xffffff, 0, 0, -0.12); B(0.34, 0.05, 0.05, 0, 1.39, 0.13, 0xffffff); B(0.52, 0.05, 0.05, 0, 1.94, 0.13, 0xffffff); B(0.05, 0.4, 0.05, 0.08, 2.08, 0.13, 0xff7ab8, 0, 0, -0.25); [-0.09, 0.06, -0.02].forEach(function (x, i) { S(0.045, x, 1.5 + (i % 2) * 0.09, 0.14, 0xffb060); }); }
        else [-0.24, 0.1].forEach(function (x) { B(0.03, 0.95, 0.04, x, 1.75, 0.13, 0xffe7a8, 0, 0, -0.2); [0.24, 0, -0.24].forEach(function (y, i) { B(0.17, 0.15, 0.05, x + y * 0.2, 1.8 + y, 0.14, i === 1 ? 0x7dff8a : 0xff7a4a, 0, 0, -0.2); }); });
      });
    };
    scatter(0.07, function () { const c = pick([0xd9423a, 0x2f8f5b, 0x2f6fb8, 0xe08a2a]); for (let k = 0; k < 7; k++) { B(0.36, 0.05, 1.7, -1.08 + k * 0.36, 2.3, 0, k % 2 ? 0xf6f2e8 : c, 0.14); B(0.36, 0.2, 0.03, -1.08 + k * 0.36, 2.09, 0.84, k % 2 ? 0xf6f2e8 : c); } [[-1.15, -0.75], [1.15, -0.75], [-1.15, 0.75], [1.15, 0.75]].forEach(function (q) { C(0.035, 0.035, 2.3, q[0], 1.15, q[1], 0x5a4632); }); B(2.2, 0.06, 1.1, 0, 0.8, 0.1, 0x9a7448); B(2.2, 0.7, 0.04, 0, 0.42, 0.62, 0x7d5c38);
      for (let k = 0; k < 4; k++) { const col = pick([0xe23b2e, 0xf28a1e, 0x6aa83a, 0xf2d04a, 0x7a3f8f]), x = -0.78 + k * 0.52; B(0.44, 0.1, 0.7, x, 0.88, 0.12, 0xb8925c); for (let i = 0; i < 9; i++) add(new THREE.SphereGeometry(0.075, 6, 5), M4(x - 0.12 + (i % 3) * 0.12, 0.96, -0.1 + Math.floor(i / 3) * 0.21), col); } lit(function () { S(0.05, -0.5, 2.0, 0.2, 0xffe7a8); S(0.05, 0.5, 2.0, 0.2, 0xffe7a8); }); });
    dress([[0.2, neon, 1.4], [0.12, function () { for (let k = 0; k < 4; k++) { const x = -0.35 + (k % 2) * 0.6, y = k > 1 ? 0.6 : 0.2; B(0.52, 0.38, 0.44, x + (k > 1 ? 0.1 : 0), y, 0.32, pick([0xb8925c, 0xa67f4a, 0xc8a468]), 0, (hr() - 0.5) * 0.3); B(0.07, 0.385, 0.45, x + (k > 1 ? 0.1 : 0), y, 0.32, 0xe0c890); } }, 1.4]]); scatter(0.05, paper);
  }
  else if (style === 'office') {   // 辦公桌與螢幕、飲水機、檔案櫃、影印機、白板、盆栽
    const desk = function () { B(1.5, 0.05, 0.75, 0, 0.74, 0.4, 0xc9b48e); [-0.7, 0.7].forEach(function (x) { B(0.05, 0.72, 0.7, x, 0.37, 0.4, 0x59656b); }); B(0.36, 0.5, 0.6, 0.48, 0.45, 0.4, 0x8a959b); for (let k = 0; k < 3; k++) B(0.16, 0.02, 0.02, 0.48, 0.3 + k * 0.17, 0.71, 0x2b2f33); B(0.56, 0.36, 0.04, -0.15, 1.05, 0.24, 0x1b1e21); C(0.025, 0.025, 0.14, -0.15, 0.83, 0.24, 0x1b1e21); B(0.24, 0.02, 0.16, -0.15, 0.775, 0.26, 0x1b1e21); B(0.44, 0.02, 0.15, -0.15, 0.775, 0.52, 0x2b2f33); B(0.3, 0.02, 0.22, 0.42, 0.775, 0.4, 0xf0eee6, 0, 0.3); C(0.035, 0.03, 0.09, 0.2, 0.81, 0.5, 0xd8342c); if (hr() < 0.5) lit(function () { B(0.51, 0.31, 0.01, -0.15, 1.05, 0.265, pick([0x4aa8e8, 0x2f5f7a, 0x7dffb0])); });
      const cx = -0.15 + (hr() - 0.5) * 0.4; B(0.46, 0.08, 0.44, cx, 0.48, 1.05, 0x2c3f55); B(0.44, 0.5, 0.06, cx, 0.8, 1.28, 0x2c3f55, 0.1); C(0.03, 0.03, 0.36, cx, 0.27, 1.05, 0x59656b); for (let k = 0; k < 5; k++) B(0.05, 0.04, 0.27, cx + Math.sin(k * 1.257) * 0.13, 0.07, 1.05 + Math.cos(k * 1.257) * 0.13, 0x23272a, 0, k * 1.257); };
    run(function (e, q) { B(CS, 0.1, 0.03, 0, 0.05, 0.015, 0x3a4147); if (q === 1) { B(2.3, 1.25, 0.05, 0, 1.75, 0.025, 0xeef1f2); lit(function () { B(2.14, 1.1, 0.01, 0, 1.75, 0.053, 0xbfdcec); }); for (let k = 0; k < 9; k++) B(2.16, 0.035, 0.05, 0, 1.26 + k * 0.122, 0.075, 0xf6f8f8, 0.5); B(2.4, 0.05, 0.16, 0, 1.1, 0.08, 0xd8dcdc); } });
    // 隔間：布面矮屏風圍出兩個座位
    plaza(9, 3, function () {
      const c = pick([0x4f7f9c, 0x5f8f78, 0x8f6f5a]), t0 = T.clone();
      B(3.0, 1.15, 0.07, 0, 0.62, 0, c); B(3.04, 0.05, 0.1, 0, 1.21, 0, 0xd8dcdc); [-1.5, 0, 1.5].forEach(function (x) { B(0.06, 1.2, 0.1, x, 0.6, 0, 0xd8dcdc); });
      [-1.5].forEach(function (x) { B(0.07, 1.15, 1.5, x, 0.62, 0, c); B(0.1, 0.05, 1.54, x, 1.21, 0, 0xd8dcdc); });
      T = t0.clone().multiply(M4(-0.55, 0, 0.02)); desk(); T = t0.clone().multiply(M4(0.55, 0, -0.02, 0, PI)); desk(); T = t0;
    });
    dress([[0.2, desk, 1], [0.09, function () { [-0.24, 0.24].forEach(function (x) { B(0.46, 1.35, 0.55, x, 0.68, 0.29, 0x8a959b); for (let k = 0; k < 4; k++) { B(0.41, 0.29, 0.02, x, 0.2 + k * 0.325, 0.575, 0x9ba6ac); B(0.12, 0.025, 0.025, x, 0.25 + k * 0.325, 0.6, 0x2b2f33); } }); B(0.3, 0.2, 0.25, -0.2, 1.46, 0.3, 0xb8925c); }, 1.8], [0.06, function () { B(0.34, 0.95, 0.34, 0, 0.48, 0.24, 0xeef1f2); C(0.14, 0.14, 0.34, 0, 1.18, 0.24, 0x8fc8e8, 0, 0, 14); C(0.06, 0.06, 0.08, 0, 0.98, 0.24, 0xeef1f2); B(0.05, 0.05, 0.05, -0.07, 0.8, 0.43, 0x2f6fd0); B(0.05, 0.05, 0.05, 0.07, 0.8, 0.43, 0xd8342c); }, 2.2], [0.07, function () { B(1.6, 1.0, 0.04, 0, 1.6, 0.03, 0x8a959b); B(1.52, 0.92, 0.045, 0, 1.6, 0.035, 0xf6f8f8); for (let k = 0; k < 4; k++) B(0.3 + hr() * 0.6, 0.025, 0.05, -0.3 + hr() * 0.2, 1.85 - k * 0.15, 0.035, pick([0x2f6fd0, 0xd8342c, 0x23272a])); B(0.6, 0.03, 0.1, 0, 1.08, 0.07, 0x8a959b); }, 1.6],
      [0.06, function () { B(0.75, 0.9, 0.6, 0, 0.46, 0.32, 0xd8dcdc); B(0.8, 0.14, 0.64, 0, 0.98, 0.32, 0x59656b); B(0.3, 0.05, 0.4, 0.5, 0.75, 0.32, 0xeef1f2); lit(function () { B(0.2, 0.1, 0.02, -0.2, 1.0, 0.65, 0x5fe3ff); }); }, 2], [0.06, function () { C(0.2, 0.15, 0.36, 0, 0.18, 0.32, 0xeef1f2, 0, 0, 12); for (let k = 0; k < 8; k++) add(new THREE.ConeGeometry(0.06, 0.75, 4), M4(Math.sin(k * 0.8) * 0.13, 0.68, 0.32 + Math.cos(k * 0.8) * 0.13, Math.cos(k * 0.8) * 0.35, 0, -Math.sin(k * 0.8) * 0.35), k % 2 ? 0x3f8a45 : 0x5aa850); }, 2.4]]); scatter(0.12, paper);
  } else if (style === 'city') {   // 街道：人行道、店面、路燈、垃圾桶、消防栓、腳踏車、報箱、停放的車
    run(function () { B(CS, 0.12, 0.62, 0, 0.06, 0.31, 0x9a9ca0); B(CS, 0.13, 0.08, 0, 0.065, 0.64, 0xc4c6c8); B(0.02, 0.004, 0.6, 0, 0.122, 0.31, 0x74767a); });
    const lampPost = function () { C(0.1, 0.13, 0.3, 0, 0.27, 0.45, 0x23282c, 0, 0, 10); C(0.045, 0.06, 3.3, 0, 1.9, 0.45, 0x2f353a, 0, 0, 8); B(0.05, 0.05, 0.75, 0, 3.52, 0.8, 0x2f353a); B(0.22, 0.09, 0.42, 0, 3.5, 1.15, 0x23282c); lit(function () { B(0.17, 0.02, 0.36, 0, 3.445, 1.15, 0xffe9b0); }); };
    const shop = function () { const c = pick([0xb8412f, 0x2f6f5a, 0x2f5f9f, 0xb8862a, 0x7a4a8a]); B(2.9, 2.6, 0.08, 0, 1.42, 0.04, 0x2a2f34); B(2.9, 0.42, 0.14, 0, 2.62, 0.09, c); for (let k = 0; k < 5; k++) B(0.22, 0.2, 0.03, -0.6 + k * 0.3, 2.62, 0.17, 0xf4ecd8); for (let k = 0; k < 8; k++) B(0.36, 0.03, 0.8, -1.27 + k * 0.363, 2.22, 0.46, k % 2 ? 0xf0e8d4 : c, 0.38); B(0.85, 1.95, 0.03, 0.95, 1.1, 0.095, 0x4a3524); B(0.6, 1.1, 0.03, 0.95, 1.4, 0.11, 0x9fc4d0); C(0.02, 0.02, 0.3, 0.62, 1.05, 0.14, 0xd8b84a); B(1.6, 0.35, 0.06, -0.5, 0.35, 0.1, c); lit(function () { B(1.6, 1.3, 0.02, -0.5, 1.25, 0.095, 0xffdf9a); }); B(0.05, 1.3, 0.04, -0.5, 1.25, 0.11, 0x2a2f34); for (let k = 0; k < 5; k++) B(0.16, 0.2 + hr() * 0.3, 0.05, -1.15 + k * 0.32, 0.8, 0.13, pick([0x8a3226, 0x2e4f72, 0x3c6e3a, 0x96762f])); };
    dress([[0.2, shop], [0.13, lampPost, 2],
      [0.07, function () { const c = pick([0x2f6b45, 0x35506b]); B(1.5, 0.95, 0.85, 0, 0.68, 0.62, c); B(1.56, 0.07, 0.5, 0, 1.2, 0.42, 0x1f2428, 0.12); B(1.56, 0.07, 0.48, 0, 1.17, 0.86, 0x1f2428, -0.05); [-0.6, 0.6].forEach(function (x) { B(0.07, 0.8, 0.04, x, 0.68, 1.06, new THREE.Color(c).multiplyScalar(0.7).getHex()); C(0.08, 0.08, 0.06, x, 0.2, 0.95, 0x17191b, 0, PI / 2); }); S(0.24, 1.05, 0.33, 0.5, 0x22262a, 1, 0.9, 1); S(0.2, 1.3, 0.3, 0.7, 0x2c3136, 1, 0.9, 1); }, 1],
      [0.07, function () { C(0.1, 0.13, 0.5, 0, 0.37, 0.4, 0xc8301e, 0, 0, 12); S(0.105, 0, 0.64, 0.4, 0xc8301e); C(0.035, 0.035, 0.07, 0, 0.76, 0.4, 0xe0b83a); C(0.055, 0.055, 0.34, 0, 0.5, 0.4, 0xe0b83a, 0, PI / 2); C(0.15, 0.15, 0.05, 0, 0.15, 0.4, 0x8a1f14, 0, 0, 12); }, 2.4],
      [0.07, function () { [-0.5, 0.5].forEach(function (x) { add(new THREE.TorusGeometry(0.3, 0.025, 6, 20), M4(x, 0.44, 0.32), 0x1c1e20); C(0.03, 0.03, 0.06, x, 0.44, 0.32, 0x9aa6ac, PI / 2); }); const c = pick([0x2f7de0, 0xe23b2e, 0x2fa86a]); C(0.02, 0.02, 0.62, -0.05, 0.82, 0.32, c, 0, PI / 2); C(0.02, 0.02, 0.6, -0.14, 0.62, 0.32, c, 0, -0.42); C(0.02, 0.02, 0.62, 0.1, 0.62, 0.32, c, 0, -0.75); C(0.018, 0.018, 0.55, 0.42, 0.7, 0.32, c, 0, 0.28); B(0.24, 0.05, 0.13, -0.28, 0.97, 0.32, 0x22262a); C(0.014, 0.014, 0.42, 0.33, 1.02, 0.32, 0x9aa6ac, PI / 2); }, 1.4],
      [0.06, function () { B(0.5, 0.75, 0.42, 0, 0.72, 0.36, pick([0x2f5f9f, 0xc8301e, 0xe0a81e])); B(0.4, 0.32, 0.02, 0, 0.86, 0.575, 0xd8dcd8); B(0.06, 0.24, 0.06, 0, 0.24, 0.36, 0x2f353a); B(0.4, 0.04, 0.04, 0, 0.58, 0.585, 0x23282c); }, 2.2]]);
    scatter(0.05, paper); scatter(0.05, function () { C(0.34, 0.34, 0.012, 0, 0.012, 0, 0x4a4e52, 0, 0, 20); C(0.28, 0.28, 0.014, 0, 0.013, 0, 0x5c6165, 0, 0, 20); });   // 人孔蓋
  } else if (style === 'space') {   // 太空站：控制台、管線、電池櫃、植物艙、舷窗、太空衣、貨箱
    run(function (e, q) { B(CS, 0.1, 0.1, 0, 0.05, 0.05, 0x59636d); if (q % 2) { C(0.05, 0.05, CS, 0, 0.32, 0.09, 0xc8d0d6, 0, PI / 2, 8); C(0.035, 0.035, CS, 0, 0.46, 0.07, 0xe08a2a, 0, PI / 2, 8); } lit(function () { B(CS * 0.9, 0.025, 0.02, 0, 0.13, 0.1, 0x59d0ff); }); });
    dress([
      [0.12, function () { B(1.7, 0.75, 0.5, 0, 0.38, 0.28, 0xc4ccd2); B(1.74, 0.06, 0.62, 0, 0.82, 0.32, 0x59636d, 0.3); B(1.7, 0.75, 0.1, 0, 1.4, 0.1, 0x3a434b); lit(function () { [[-0.54, 0x59d0ff], [0, 0x7dffb0], [0.54, 0xffb84a]].forEach(function (q) { B(0.46, 0.55, 0.02, q[0], 1.42, 0.16, new THREE.Color(q[1]).multiplyScalar(0.34).getHex()); for (let k = 0; k < 4; k++) B(0.1 + hr() * 0.26, 0.03, 0.02, q[0] - 0.05, 1.25 + k * 0.1, 0.17, q[1]); }); for (let k = 0; k < 10; k++) B(0.06, 0.02, 0.05, -0.7 + k * 0.155, 0.87, 0.36, pick([0xff6a5a, 0x59d0ff, 0xffd34a, 0x7dffb0])); }); }],
      [0.09, function () { add(new THREE.TorusGeometry(0.62, 0.09, 8, 28), M4(0, 1.6, 0.05), 0xc4ccd2); add(new THREE.CircleGeometry(0.6, 28), M4(0, 1.6, 0.03), 0x060a18); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; C(0.025, 0.025, 0.03, Math.cos(a) * 0.62, 1.6 + Math.sin(a) * 0.62, 0.14, 0x59636d, PI / 2); } lit(function () { for (let k = 0; k < 14; k++) { const a = hr() * 6.28, d = Math.sqrt(hr()) * 0.54; B(0.018, 0.018, 0.01, Math.cos(a) * d, 1.6 + Math.sin(a) * d, 0.04, 0xffffff); } add(new THREE.CircleGeometry(0.19, 20), M4(0.2, 1.48, 0.045), 0x4a8fd0); add(new THREE.CircleGeometry(0.1, 14), M4(0.16, 1.53, 0.05), 0x6fbf7a); }); }, 1],
      [0.08, function () { [-0.42, 0.42].forEach(function (x) { C(0.33, 0.33, 0.14, x, 0.07, 0.4, 0x59636d, 0, 0, 18); C(0.33, 0.33, 0.14, x, 1.86, 0.4, 0x59636d, 0, 0, 18); C(0.05, 0.05, 1.7, x, 0.95, 0.12, 0xc4ccd2); for (let k = 0; k < 7; k++) S(0.13, x + (hr() - 0.5) * 0.24, 0.4 + k * 0.16, 0.4 + (hr() - 0.5) * 0.2, pick([0x3f8f4a, 0x58ab52, 0x2f7340]), 1, 0.6, 1); C(0.28, 0.28, 0.16, x, 0.2, 0.4, 0x4a3524, 0, 0, 16); lit(function () { C(0.27, 0.27, 0.02, x, 1.78, 0.4, 0xff9ae0, 0, 0, 18); }); }); }, 0.8],
      [0.08, function () { B(0.95, 1.9, 0.12, 0, 1.0, 0.06, 0x3a434b); C(0.15, 0.14, 0.3, -0.12, 0.3, 0.3, 0xe8ecee); C(0.15, 0.14, 0.3, 0.12, 0.3, 0.3, 0xe8ecee); B(0.46, 0.62, 0.32, 0, 0.98, 0.3, 0xf2f5f6); C(0.09, 0.08, 0.6, -0.31, 1.0, 0.3, 0xe8ecee, 0, -0.12); C(0.09, 0.08, 0.6, 0.31, 1.0, 0.3, 0xe8ecee, 0, 0.12); S(0.23, 0, 1.52, 0.3, 0xf2f5f6); S(0.18, 0, 1.52, 0.38, 0xd89a2a, 1, 0.8, 0.9); B(0.22, 0.16, 0.05, 0, 1.05, 0.48, 0x59636d); B(0.48, 0.05, 0.34, 0, 0.72, 0.3, 0xe05a2a); lit(function () { B(0.05, 0.04, 0.02, -0.05, 1.08, 0.51, 0xff5a4a); B(0.05, 0.04, 0.02, 0.05, 1.08, 0.51, 0x7dffb0); }); }, 1.6],
      [0.11, function () { const crate = function (x, y, z, c) { B(0.8, 0.6, 0.6, x, y, z, c); [-0.37, 0.37].forEach(function (u) { B(0.08, 0.64, 0.64, x + u, y, z, 0x59636d); }); B(0.3, 0.08, 0.02, x, y + 0.1, z + 0.31, 0x23282c); lit(function () { B(0.12, 0.03, 0.02, x, y - 0.12, z + 0.31, 0x59d0ff); }); }; crate(-0.3, 0.32, 0.4, 0xd8dde0); if (hr() < 0.6) crate(0.55, 0.32, 0.42, 0xe08a2a); if (hr() < 0.6) crate(-0.2, 0.96, 0.38, 0x8a98a4); }, 0.8]]);
    scatter(0.06, function () { B(1.3, 0.02, 1.3, 0, 0.012, 0, 0x4a545e); for (let k = 0; k < 6; k++) B(1.1, 0.012, 0.08, 0, 0.026, -0.5 + k * 0.2, 0x1c2228); });   // 通風格柵
  } else if (style === 'beach') {   // 海灘：陽傘躺椅、救生圈、衝浪板、沙堡、海灘球、冰桶、漂流木
    dress([[0.12, function () { const c = [[0xe23b2e, 0xffffff], [0x2f7de0, 0xffe9a8], [0x2fa86a, 0xffffff]][Math.floor(hr() * 3)]; for (let k = -1; k < 2; k++) { const x = k * 1.0, h = 2.05 + hr() * 0.25; add(new THREE.SphereGeometry(1, 14, 10), M4(x, h / 2, 0.16, -0.1, 0, 0, 0.26, h / 2, 0.04), k ? c[0] : c[1]); add(new THREE.SphereGeometry(1, 14, 10), M4(x, h / 2, 0.2, -0.1, 0, 0, 0.07, h / 2 * 0.97, 0.03), k ? c[1] : c[0]); } }],
      [0.09, function () { for (let k = 0; k < 8; k++) { const q = new THREE.TorusGeometry(0.34, 0.1, 8, 8, PI / 4); add(q, M4(0, 1.4, 0.12, 0, 0, k * PI / 4), k % 2 ? 0xffffff : 0xe23b2e); } add(new THREE.TorusGeometry(0.46, 0.012, 5, 24), M4(0, 1.4, 0.14), 0xd8c9a6); }, 2.2],
      [0.08, function () { B(0.75, 0.42, 0.45, 0, 0.23, 0.45, 0x2f7de0); B(0.79, 0.1, 0.49, 0, 0.48, 0.45, 0xf4f6f6); C(0.018, 0.018, 0.6, 0, 0.62, 0.45, 0xd8dcde, 0, PI / 2); [-0.6, 0.62].forEach(function (x) { C(0.05, 0.04, 0.2, x, 0.1, 0.55, pick([0xe23b2e, 0x2fa86a, 0xf2c21b])); }); }, 2]]);
    scatter(0.09, function () { const c = pick([0xe23b2e, 0x2f7de0, 0xf2a21b, 0x2fa86a]); C(0.03, 0.03, 2.3, 0, 1.15, 0, 0xf0ece0, 0.06, 0, 8); for (let k = 0; k < 8; k++) add(new THREE.ConeGeometry(1.25, 0.45, 3, 1, true, k * PI / 4, PI / 4), M4(0, 2.2, 0.13, 0.06), k % 2 ? 0xffffff : c); S(0.05, 0, 2.45, 0.14, c); B(0.62, 0.07, 1.3, 0.95, 0.3, 0.1, c); B(0.62, 0.07, 0.7, 0.95, 0.56, -0.8, c, 0.85); for (let k = 0; k < 4; k++) B(0.63, 0.075, 0.12, 0.95, 0.302, -0.3 + k * 0.3, 0xffffff); [-0.4, 0.6].forEach(function (z) { [0.68, 1.22].forEach(function (x) { C(0.02, 0.02, 0.3, x, 0.15, z, 0xd8dcde); }); }); });
    scatter(0.05, function () { [[0, 0, 0.3, 0.5], [-0.42, 0.3, 0.17, 0.38], [0.42, 0.3, 0.17, 0.38], [-0.42, -0.3, 0.17, 0.38], [0.42, -0.3, 0.17, 0.38]].forEach(function (q) { C(q[2] * 0.85, q[2], q[3], q[0], q[3] / 2, q[1], 0xd9be8a, 0, 0, 12); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28; B(0.07, 0.07, 0.07, q[0] + Math.cos(a) * q[2] * 0.75, q[3] + 0.03, q[1] + Math.sin(a) * q[2] * 0.75, 0xc9ab74, 0, -a); } }); B(0.9, 0.22, 0.1, 0, 0.11, 0.3, 0xd0b27c); B(0.9, 0.22, 0.1, 0, 0.11, -0.3, 0xd0b27c); C(0.01, 0.01, 0.35, 0, 0.67, 0, 0x7a5a32); B(0.16, 0.1, 0.01, 0.08, 0.78, 0, 0xe23b2e); });
    scatter(0.05, function () { for (let k = 0; k < 6; k++) add(new THREE.SphereGeometry(0.24, 6, 12, k * PI / 3, PI / 3), M4(0, 0.24, 0, 0.5, 0, 0.3), [0xe23b2e, 0xffffff, 0x2f7de0, 0xffffff, 0xf2c21b, 0xffffff][k]); }); scatter(0.05, function () { C(0.08, 0.12, 1.5, 0, 0.1, 0, 0x9a8468, 0, PI / 2 + 0.05, 8); C(0.03, 0.05, 0.5, 0.3, 0.28, 0.05, 0x8a7458, 0.3, -0.7, 6); });
  } else if (style === 'forest') {   // 森林營地：帳篷、營火、原木、香菇、柴堆、路標、睡袋
    dress([[0.12, function () { for (let y = 0; y < 3; y++) for (let k = 0; k < 6 - y; k++) { add(new THREE.CylinderGeometry(0.12, 0.12, 0.6, 9), M4(-0.66 + k * 0.25 + y * 0.125, 0.12 + y * 0.215, 0.45, PI / 2), 0x6b4a2a); add(new THREE.CylinderGeometry(0.1, 0.1, 0.61, 9), M4(-0.66 + k * 0.25 + y * 0.125, 0.12 + y * 0.215, 0.45, PI / 2), 0xc8a06a); } }, 1.4],
      [0.12, function () { for (let k = 0; k < 5; k++) { const x = (hr() - 0.5) * 1.2, z = 0.3 + hr() * 0.4, h = 0.12 + hr() * 0.2, c = pick([0xc8301e, 0xb8762a, 0xd8c8a0]); C(0.035, 0.05, h, x, h / 2, z, 0xeae2cc); add(new THREE.SphereGeometry(0.12, 12, 6, 0, 6.3, 0, PI / 2), M4(x, h - 0.01, z), c); for (let q = 0; q < 3; q++) S(0.018, x + Math.cos(q * 2.1) * 0.06, h + 0.09, z + Math.sin(q * 2.1) * 0.06, 0xffffff); } }, 1.8],
      [0.12, function () { for (let k = 0; k < 9; k++) { const a = (k - 4) * 0.28; add(new THREE.ConeGeometry(0.05, 0.75, 4), M4(Math.sin(a) * 0.3, 0.32, 0.3 + (k % 3) * 0.08, 0.35, 0, -a * 0.9), k % 2 ? 0x3f8a3a : 0x5aa84a); } [0xf2d21b, 0xe87aa8, 0xffffff].forEach(function (c, k) { S(0.045, -0.3 + k * 0.3, 0.62, 0.42, c); }); }, 2.4]]);
    scatter(0.06, function () { const c = pick([0xe08a2a, 0x2f7f9f, 0x4f8f4a]), dk = new THREE.Color(c).multiplyScalar(0.72).getHex(); [-1, 1].forEach(function (q) { B(0.04, 1.75, 2.3, q * 0.6, 0.72, 0, q > 0 ? c : dk, 0, 0, q * 0.72); }); add(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6), M4(0, 1.4, 0, PI / 2), 0xd8dcde); add(new THREE.CylinderGeometry(1.2, 1.2, 0.03, 3), M4(0, 0.5, -1.05, PI / 2, PI, 0, 1, 1, 0.78), dk); B(0.9, 0.06, 1.7, 0, 0.05, 0, 0x33507a); B(0.5, 0.12, 0.3, 0, 0.13, -0.65, 0xe8e2d0); });
    scatter(0.06, function () { for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283; add(new THREE.DodecahedronGeometry(0.12, 0), M4(Math.cos(a) * 0.48, 0.07, Math.sin(a) * 0.48, a, a), k % 2 ? 0x77786f : 0x5f6059); } for (let k = 0; k < 5; k++) add(new THREE.CylinderGeometry(0.045, 0.055, 0.7, 7), M4(Math.cos(k * 1.256) * 0.14, 0.24, Math.sin(k * 1.256) * 0.14, Math.sin(k * 1.256) * -0.75, 0, Math.cos(k * 1.256) * 0.75), 0x4a2f18); lit(function () { [[0, 0.42, 0, 0.17, 0.75, 0xff8a2a], [0.05, 0.36, 0.03, 0.1, 0.5, 0xffd34a], [-0.1, 0.32, 0.05, 0.09, 0.45, 0xff6a1a]].forEach(function (q) { add(new THREE.ConeGeometry(q[3], q[4], 7), M4(q[0], q[1], q[2]), q[5]); }); }); [-1, 1].forEach(function (q) { add(new THREE.CylinderGeometry(0.17, 0.19, 1.3, 10), M4(q * 1.15, 0.18, 0, PI / 2), 0x6b4a2a); add(new THREE.CylinderGeometry(0.14, 0.14, 1.31, 10), M4(q * 1.15, 0.18, 0, PI / 2), 0xc8a06a); }); });
    scatter(0.04, function () { C(0.06, 0.07, 1.9, 0, 0.95, 0, 0x6b4a2a); [[1.6, 0.3, 0], [1.3, -0.4, 0.9]].forEach(function (q) { add(new THREE.BoxGeometry(0.85, 0.2, 0.04), M4(q[1] * 0.6, q[0], 0.06, 0, q[2]), 0xa87a48); B(0.4, 0.03, 0.03, q[1] * 0.6, q[0], 0.09, 0x3a2412, 0, q[2]); }); });
  } else if (style === 'snow') {   // 雪地：雪人、雪橇、滑雪板、冰磚、煤油燈、柴堆
    run(function () { S(0.5, (hr() - 0.5) * 2, 0, 0.1, 0xf0f5f9, 2.6, 0.55, 0.9); });
    dress([[0.12, function () { const c = pick([0xe23b2e, 0x2f7de0, 0xf2a21b]); [-0.3, -0.08, 0.3, 0.52].forEach(function (x, k) { B(0.09, 1.75, 0.025, x, 0.95, 0.14 + (k % 2) * 0.02, k < 2 ? c : 0x23282c, -0.07, 0, (k % 2 ? 1 : -1) * 0.03); B(0.09, 0.2, 0.025, x, 1.88, 0.12, k < 2 ? c : 0x23282c, 0.35); }); [0.1, 0.8].forEach(function (x) { C(0.012, 0.012, 1.3, x, 0.7, 0.2, 0xc8ccd0, -0.08); C(0.06, 0.06, 0.012, x, 0.16, 0.24, 0x23282c); }); }, 1.6],
      [0.1, function () { for (let y = 0; y < 3; y++) for (let k = 0; k < 3 - y; k++) B(0.5, 0.3, 0.42, -0.52 + k * 0.52 + y * 0.26, 0.15 + y * 0.31, 0.42, (k + y) % 2 ? 0xb8e0f0 : 0xcfecf7); }, 1.4],
      [0.1, function () { C(0.03, 0.03, 1.5, 0, 0.75, 0.35, 0x4a3524); B(0.05, 0.05, 0.4, 0, 1.5, 0.5, 0x4a3524); C(0.09, 0.1, 0.05, 0, 1.15, 0.68, 0x23282c); C(0.1, 0.05, 0.06, 0, 1.4, 0.68, 0x23282c); lit(function () { C(0.07, 0.07, 0.2, 0, 1.27, 0.68, 0xffc25a); }); }, 2.4]]);
    scatter(0.07, function () { S(0.42, 0, 0.36, 0, 0xf4f8fb); S(0.31, 0, 0.93, 0, 0xf4f8fb); S(0.22, 0, 1.36, 0, 0xf4f8fb); add(new THREE.ConeGeometry(0.04, 0.24, 8), M4(0, 1.35, 0.3, PI / 2), 0xf2821b); [-0.08, 0.08].forEach(function (x) { S(0.025, x, 1.43, 0.2, 0x14171a); }); [0.8, 0.93, 1.06].forEach(function (y) { S(0.028, 0, y, 0.3, 0x14171a); }); add(new THREE.TorusGeometry(0.2, 0.055, 7, 18), M4(0, 1.17, 0, PI / 2), 0xe23b2e); B(0.1, 0.32, 0.05, 0.12, 1.0, 0.27, 0xe23b2e, -0.2); C(0.17, 0.17, 0.26, 0, 1.68, 0, 0x1c1e20, 0, 0, 14); C(0.27, 0.27, 0.03, 0, 1.55, 0, 0x1c1e20, 0, 0, 16); C(0.175, 0.175, 0.05, 0, 1.59, 0, 0xe23b2e, 0, 0, 14); [-1, 1].forEach(function (q) { C(0.018, 0.024, 0.6, q * 0.5, 1.06, 0, 0x5a3d22, 0, -q * 1.05, 6); }); });
    scatter(0.05, function () { [-0.26, 0.26].forEach(function (x) { B(0.05, 0.05, 1.3, x, 0.05, 0, 0x8a9298); add(new THREE.TorusGeometry(0.18, 0.025, 6, 10, PI / 2), M4(x, 0.23, 0.65, 0, -PI / 2, -PI / 2), 0x8a9298); [-0.4, 0.4].forEach(function (z) { B(0.04, 0.24, 0.04, x, 0.18, z, 0x7a4a26); }); }); for (let k = 0; k < 4; k++) B(0.13, 0.03, 1.2, -0.23 + k * 0.153, 0.32, -0.05, k % 2 ? 0xc8301e : 0xa8261a); B(0.4, 0.3, 0.4, 0, 0.49, -0.3, 0xa87a48); C(0.13, 0.13, 0.5, 0, 0.47, 0.18, 0x4f6f9f, 0, PI / 2); });
  } else if (style === 'site') {   // 工地：鷹架、鋼筋、水泥袋、手推車、水泥管、圍欄、施工燈
    dress([[0.12, function () { [-1.2, 0, 1.2].forEach(function (x) { [0.12, 0.75].forEach(function (z) { C(0.03, 0.03, 2.7, x, 1.35, z, 0x9aa6ac, 0, 0, 7); }); [0.9, 1.8, 2.6].forEach(function (y) { B(0.04, 0.04, 0.66, x, y, 0.43, 0x9aa6ac); }); }); [0.9, 1.8, 2.6].forEach(function (y) { C(0.022, 0.022, 2.44, 0, y, 0.75, 0x9aa6ac, 0, PI / 2, 6); }); C(0.02, 0.02, 1.5, -0.6, 1.35, 0.76, 0xe0a81e, 0, 0.92, 6); C(0.02, 0.02, 1.5, 0.6, 1.35, 0.76, 0xe0a81e, 0, -0.92, 6); [0.3, 0.56].forEach(function (z) { B(2.5, 0.05, 0.24, 0, 1.84, z, 0xa87a48); }); C(0.14, 0.11, 0.24, 0.7, 1.99, 0.45, 0x4f6a8a); }],
      [0.1, function () { for (let y = 0; y < 4; y++) for (let k = 0; k < 2; k++) { B(0.7, 0.15, 0.42, -0.37 + k * 0.74, 0.18 + y * 0.155, 0.42, y % 2 ? 0xc8c2b2 : 0xb8b2a2, 0, (hr() - 0.5) * 0.12); B(0.3, 0.02, 0.2, -0.37 + k * 0.74, 0.26 + y * 0.155, 0.42, 0x2f6f9f); } B(1.6, 0.1, 0.6, 0, 0.05, 0.42, 0x8a6238); }, 1.2],
      [0.09, function () { for (let k = 0; k < 9; k++) C(0.022, 0.022, 2.6, 0, 0.05 + Math.floor(k / 4) * 0.05, 0.25 + (k % 4) * 0.07, k % 2 ? 0x8a4a2c : 0x74402a, 0, PI / 2, 6); [-0.8, 0.8].forEach(function (x) { B(0.06, 0.04, 0.4, x, 0.02, 0.35, 0x8a6238); }); }, 0.6],
      [0.1, function () { for (let k = 0; k < 2; k++) for (let y = 0; y < 2 - k; y++) add(new THREE.CylinderGeometry(0.36, 0.36, 1.3, 18, 1, true), M4(-0.38 + y * 0.76 + k * 0.38, 0.37 + k * 0.64, 0.75, PI / 2), 0xa8a69c); for (let k = 0; k < 2; k++) for (let y = 0; y < 2 - k; y++) add(new THREE.TorusGeometry(0.33, 0.045, 7, 20), M4(-0.38 + y * 0.76 + k * 0.38, 0.37 + k * 0.64, 1.4), 0xbab8ae); }, 1]]);
    scatter(0.08, function () { for (let k = 0; k < 2; k++) B(1.5, 0.22, 0.05, 0, 0.62 + k * 0.34, 0, 0xf4f0e4); for (let k = 0; k < 5; k++) { B(0.15, 0.225, 0.056, -0.6 + k * 0.3, 0.62, 0, 0xe05a1b); B(0.15, 0.225, 0.056, -0.6 + k * 0.3, 0.96, 0, 0xe05a1b); } [-0.62, 0.62].forEach(function (x) { [-1, 1].forEach(function (q) { B(0.05, 1.12, 0.05, x, 0.54, q * 0.16, 0x59626a, -q * 0.28); }); lit(function () { S(0.075, x, 1.17, 0, 0xffa92a); }); }); });
    scatter(0.05, function () { add(new THREE.CylinderGeometry(0.46, 0.26, 0.34, 4), M4(0, 0.55, 0, 0, PI / 4, 0, 1, 1, 1), 0x2f7f4f); add(new THREE.CylinderGeometry(0.4, 0.4, 0.03, 4), M4(0, 0.71, 0, 0, PI / 4), 0x8a7a62); C(0.19, 0.19, 0.09, 0, 0.19, 0.6, 0x191b1d, 0, PI / 2, 16); [-1, 1].forEach(function (q) { B(0.045, 0.045, 1.7, q * 0.24, 0.42, -0.2, 0xa87a48, 0.13); B(0.04, 0.36, 0.04, q * 0.24, 0.18, -0.4, 0x59626a); }); }); scatter(0.05, cone);
  } else if (style === 'park') {   // 廢棄樂園：生鏽旋轉咖啡杯、售票亭、破氣球、碰碰車、褪色招牌
    dress([[0.1, function () { const c = pick([0xb8412f, 0x2f7f9f]); B(1.3, 1.0, 0.8, 0, 0.5, 0.45, 0xe0d4b4); for (let k = 0; k < 6; k++) B(0.108, 1.0, 0.02, -0.54 + k * 0.216, 0.5, 0.86, k % 2 ? c : 0xe8dcc0); B(1.4, 0.06, 0.95, 0, 1.03, 0.5, 0x6b4a2a); [-0.6, 0.6].forEach(function (x) { B(0.08, 1.1, 0.08, x, 1.6, 0.8, 0x8a7a5a); }); B(1.3, 1.1, 0.05, 0, 1.6, 0.08, 0x3a3228); add(new THREE.ConeGeometry(1.1, 0.6, 4), M4(0, 2.45, 0.48, 0, PI / 4, 0, 1, 1, 0.75), c); B(0.7, 0.2, 0.04, 0, 2.05, 0.86, 0xf2d48a); for (let k = 0; k < 4; k++) B(0.09, 0.12, 0.05, -0.24 + k * 0.16, 2.05, 0.865, 0x3a2412); }, 1],
      [0.1, function () { const c = pick([0xb8412f, 0x2f6f9f, 0xb8902a, 0x5a8f4a]); add(new THREE.CylinderGeometry(0.62, 0.66, 0.2, 18), M4(0, 0.22, 0.85, 0, 0, 0, 0.85, 1, 1.15), 0x22262a); add(new THREE.CylinderGeometry(0.5, 0.58, 0.34, 18), M4(0, 0.48, 0.85, 0, 0, 0, 0.85, 1, 1.15), c); B(0.6, 0.14, 0.4, 0, 0.62, 0.7, 0x1a1512); B(0.6, 0.4, 0.09, 0, 0.75, 0.45, 0x3a2a22, -0.15); add(new THREE.TorusGeometry(0.13, 0.02, 6, 16), M4(0, 0.82, 1.05, -0.9), 0x1c1e20); C(0.015, 0.015, 2.0, 0, 1.5, 0.35, 0x8a4a2c); B(0.14, 0.05, 0.3, 0.3, 0.6, 1.4, 0xe8dcc0); }, 1.4],
      [0.1, function () { B(1.7, 0.75, 0.06, 0, 1.8, 0.05, 0x6b3a2a, 0, 0, (hr() - 0.5) * 0.16); B(1.55, 0.6, 0.02, 0, 1.8, 0.09, pick([0xc89a4a, 0x5a8a8f, 0xb8604a])); add(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 5), M4(-0.5, 1.8, 0.11, PI / 2), 0xf2e2b0); for (let k = 0; k < 3; k++) B(0.6 - k * 0.12, 0.06, 0.02, 0.2, 1.94 - k * 0.14, 0.11, 0xf2e2b0); lit(function () { for (let k = 0; k < 9; k++) if (hr() < 0.55) S(0.028, -0.76 + k * 0.19, 2.16, 0.11, 0xffd97a); }); }, 1]]);
    scatter(0.06, function () { const c = pick([0xb8604a, 0x5a8a8f, 0xb8902a]); C(0.75, 0.82, 0.08, 0, 0.04, 0, 0x6b5a4a, 0, 0, 22); add(new THREE.CylinderGeometry(0.66, 0.5, 0.6, 20, 1, true), M4(0, 0.4, 0), c); add(new THREE.CylinderGeometry(0.62, 0.48, 0.58, 20), M4(0, 0.37, 0), 0x3a2a22); add(new THREE.TorusGeometry(0.66, 0.045, 7, 24), M4(0, 0.7, 0, PI / 2), 0xe8dcc0); add(new THREE.TorusGeometry(0.2, 0.05, 7, 16), M4(0.72, 0.42, 0), c); C(0.03, 0.03, 0.4, 0, 0.75, 0, 0x8a4a2c); C(0.22, 0.22, 0.03, 0, 0.95, 0, 0x8a9298, 0, 0, 18); });
  } else if (style === 'fair') {   // 遊樂園：爆米花車、氣球、射擊攤、旋轉木馬的馬、長椅
    const flags = [0xe23b2e, 0xf2c21b, 0x2f7de0, 0x35a853, 0xf07bb0];
    run(function () { for (let k = 0; k < 8; k++) add(new THREE.ConeGeometry(0.15, 0.3, 3), M4(-CS / 2 + CS / 16 * (k * 2 + 1), 1.95 - Math.sin(k / 7 * PI) * 0.18, 0.05, PI, 0, 0, 1, 1, 0.1), flags[k % 5]); });
    scatter(0.05, function () { B(1.0, 0.7, 0.65, 0, 0.75, 0, 0xd8342c); B(1.02, 0.08, 0.67, 0, 1.12, 0, 0xf2c21b); B(0.94, 0.6, 0.6, 0, 1.46, 0, 0xcfe8f2); for (let k = 0; k < 14; k++) S(0.09, (hr() - 0.5) * 0.7, 1.22 + hr() * 0.16, (hr() - 0.5) * 0.62, 0xfff2c4); B(1.15, 0.08, 0.8, 0, 1.8, 0, 0xd8342c); add(new THREE.ConeGeometry(0.62, 0.32, 4), M4(0, 2.0, 0, 0, PI / 4, 0, 1, 1, 0.72), 0xf6f2e8); [-0.38, 0.38].forEach(function (z) { add(new THREE.TorusGeometry(0.3, 0.035, 7, 20), M4(-0.2, 0.32, z), 0xf2c21b); for (let k = 0; k < 4; k++) B(0.56, 0.025, 0.025, -0.2, 0.32, z, 0xf2c21b, 0, 0, k * PI / 4); }); });
    scatter(0.045, function () { for (let k = 0; k < 5; k++) { const a = k * 1.26, x = Math.sin(a) * 0.32, z = Math.cos(a) * 0.32, y = 1.9 + (k % 3) * 0.24; S(0.19, x, y, z, flags[k], 1, 1.2, 1); C(0.006, 0.006, y, x / 2, y / 2, z / 2, 0xe8e8e8, z / 2.1, -x / 2.1, 4); } B(0.2, 0.2, 0.2, 0, 0.1, 0, 0x6c4fd0); });
    dress([[0.1, function () { [-0.26, 0, 0.26].forEach(function (y) { B(1.7, 0.05, 0.12, 0, 0.47, 0.35 + y * 0.6, 0x2f8f8a); }); [0.72, 0.9].forEach(function (y) { B(1.7, 0.12, 0.04, 0, y, 0.13, 0x2f8f8a); }); [-0.75, 0.75].forEach(function (x) { B(0.06, 0.95, 0.06, x, 0.48, 0.14, 0x23272a); B(0.06, 0.46, 0.06, x, 0.23, 0.5, 0x23272a); }); }, 1.4], [0.09, function () { C(0.24, 0.2, 0.75, 0, 0.38, 0.32, 0x6c4fd0, 0, 0, 14); S(0.25, 0, 0.78, 0.32, 0xf2c21b, 1, 0.6, 1); B(0.22, 0.12, 0.05, 0, 0.84, 0.52, 0x23272a); }, 2.4], [0.09, function () { const y = 1.1; C(0.03, 0.03, 2.3, 0, 1.15, 0.5, 0xf2c21b); S(0.24, 0, y, 0.5, 0xf6f2e8, 1.9, 0.95, 0.9); C(0.1, 0.13, 0.5, 0.42, y + 0.26, 0.5, 0xf6f2e8, 0, -0.5); S(0.12, 0.6, y + 0.5, 0.5, 0xf6f2e8, 1.5, 0.85, 0.8); B(0.3, 0.12, 0.44, -0.02, y + 0.2, 0.5, 0xd8342c); [[-0.32, 0.4], [0.3, -0.5]].forEach(function (q) { [-0.12, 0.12].forEach(function (z) { C(0.045, 0.035, 0.5, q[0], y - 0.35, 0.5 + z, 0xf6f2e8, 0, q[1]); }); }); add(new THREE.ConeGeometry(0.07, 0.45, 6), M4(-0.55, y, 0.5, 0, 0, 2.5), 0xf2a71b); C(0.5, 0.55, 0.1, 0, 0.05, 0.5, 0x6c4fd0, 0, 0, 18); }, 1.6]]); scatter(0.04, paper);
  }
  // 每 16 公尺切一塊各自合併：看不到的區塊整塊不畫
  const flush = function (list, mat) {
    const ch = {}; list.forEach(function (q) { const e = q[1].elements, k = Math.floor(e[12] / 16) + ',' + Math.floor(e[14] / 16); (ch[k] = ch[k] || []).push(q); });
    Object.keys(ch).forEach(function (k) { const o = new THREE.Mesh(mergeGeos(ch[k]), mat); o.userData.far = k; level.add(o); });
  };
  flush(P, litMat({ vertexColors: true, shininess: 22 })); flush(G, new THREE.MeshBasicMaterial({ vertexColors: true }));
}
function part(geo, m, x, y, z) { const o = new THREE.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); return o; }

/** 角色造型（純外觀）：寫實比例的士兵（約 1.8 公尺、頭身比約 1:7.5），正面朝 +z。
 * 每個角色都是真人，用頭盔、面罩、塗裝表現主題；以後新增角色也照這個身體做，只換 THEME 裡的裝備。
 * 隊伍色（或服裝顏色）用在防彈背心上。 */
const SKIN = [0xc68e64, 0xe0b48e, 0x8d5a3b, 0xf0c8a8];   // 依隊伍位置換膚色
/* ---------- 寫實士兵模型（models/Soldier-lite.glb：由 Soldier.glb 精簡面數而來，three.js 範例裡的 Mixamo 角色，有待機／走路／跑步動畫） ----------
 * 模型載入前先用程式畫的士兵（buildCharCode）；載好之後所有角色與預覽自動換成模型。
 * 每個角色用不同的塗裝顏色分辨，服裝（金色、霓虹…）會蓋過角色顏色。 */
let SOLDIER = null, SOLDIER_K = 1, soldierLoading = false;
const CHAR_TINT = [0x8a9a6a, 0x9aa6ae, 0xf0f2f4, 0x4a4a52, 0xe0782a, 0xb8915c, 0x5f8f45, 0x5fb8a0];   // 回收員、機器人、太空人、貓貓、南瓜頭、紙箱人、恐龍、外星人
// 士兵模型 2 MB：網頁載入完、瀏覽器閒下來再下載，登入畫面更快出現（下載好會自動換掉畫面上的替代模型）
let soldierSoon = false;
function loadSoldierSoon() {
  if (soldierSoon) return; soldierSoon = true;
  const go = function () { if (window.requestIdleCallback) requestIdleCallback(loadSoldier, { timeout: 2500 }); else setTimeout(loadSoldier, 600); };
  if (document.readyState === 'complete') setTimeout(go, 400); else window.addEventListener('load', function () { setTimeout(go, 400); });
}
function loadSoldier() {
  if (SOLDIER || soldierLoading || !THREE.GLTFLoader || !THREE.SkeletonUtils) return;
  soldierLoading = true;
  new THREE.GLTFLoader().load('models/Soldier-lite.glb', function (gl) {
    gl.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gl.scene), h = box.max.y - box.min.y;
    SOLDIER_K = h > 0.1 ? 1.8 / h : 1;
    gl.scene.traverse(function (o) { if (o.isMesh && o.material && o.material.map) { o.material.map.encoding = THREE.LinearEncoding; o.material.needsUpdate = true; } });
    SOLDIER = gl;
    // 已經在畫面上的角色與預覽換成模型
    view.players.forEach(function (p) {
      if (!p.avatar) return; const vis = p.avatar.visible, pos = p.avatar.position.clone(), rot = p.avatar.rotation.y;
      scene.remove(p.avatar); p.avatar = buildAvatar(p); p.avatar.visible = vis; p.avatar.position.copy(pos); p.avatar.rotation.y = rot;
    });
    pvs.forEach(function (pv) { if (!pv.gun && pv.args) RR.Game.preview.apply(null, [pv.canvas].concat(pv.args)); });
  }, undefined, function () { soldierLoading = false; });
}
/* 每個角色的專屬頭套與背部裝備（單位公尺，掛在骨頭上；整組合併成一個網格，多人時不會變慢）
 * head＝頭、glow＝頭上會發光的部分、back＝背後、top＝頭飾要再往上移多少 */
const KIT = {};
function charKit(c) {
  if (KIT[c] !== undefined) return KIT[c];
  const hd = [], gl = [], bk = []; let top = 0;
  const S = function (r, a, b) { return new THREE.SphereGeometry(r, a || 20, b || 14); }, B = function (w, h, d) { return new THREE.BoxGeometry(w, h, d); };
  const Y = function (r1, r2, h, n) { return new THREE.CylinderGeometry(r1, r2, h, n || 16); }, K = function (r, h, n) { return new THREE.ConeGeometry(r, h, n || 14); };
  const H = function (g, m, col) { hd.push([g, m, col]); }, L = function (g, m, col) { gl.push([g, m, col]); }, BK = function (g, m, col) { bk.push([g, m, col]); };
  const PI2 = Math.PI / 2;
  if (c === 1) {          // 機器人：方形金屬頭、發光護目條、耳罩、天線
    H(B(0.32, 0.28, 0.3), M4(0, 0.1, 0.01), 0xa9b4bc); H(B(0.34, 0.05, 0.32), M4(0, 0.23, 0.01), 0x76828b); H(B(0.24, 0.07, 0.04), M4(0, 0.0, 0.16), 0x59646c);
    for (let k = -1; k < 2; k++) H(B(0.015, 0.05, 0.02), M4(k * 0.06, 0, 0.18), 0x22282c);
    [-1, 1].forEach(function (q) { H(Y(0.065, 0.065, 0.05), M4(q * 0.18, 0.1, 0.01, 0, 0, PI2), 0xf5a623); });
    H(Y(0.01, 0.01, 0.14, 8), M4(0.1, 0.32, 0), 0x59646c); L(S(0.028, 12, 8), M4(0.1, 0.4, 0), 0xff5a4a); L(B(0.26, 0.07, 0.03), M4(0, 0.12, 0.16), 0x5fe3ff); BK(B(0.3, 0.32, 0.14), M4(0, 0.02, -0.2), 0x87949c); top = 0.12;
  } else if (c === 2) {   // 太空人：圓頭盔、金色面罩、維生背包
    H(S(0.225, 28, 20), M4(0, 0.1, 0), 0xf4f6f8); H(new THREE.TorusGeometry(0.15, 0.022, 10, 30), M4(0, 0.1, 0.15), 0xc3cbd2); H(Y(0.15, 0.17, 0.05, 22), M4(0, -0.1, 0), 0xc3cbd2);
    [-1, 1].forEach(function (q) { H(Y(0.05, 0.05, 0.05), M4(q * 0.22, 0.1, 0, 0, 0, PI2), 0xd8433a); });
    L(S(0.155, 24, 16), M4(0, 0.1, 0.128, 0, 0, 0, 1, 0.95, 0.85), 0xf2a81e); L(S(0.03, 10, 8), M4(-0.06, 0.16, 0.236, 0, 0, 0, 1.4, 0.8, 0.4), 0xfff2c4); BK(B(0.36, 0.44, 0.18), M4(0, 0, -0.22), 0xe6eaee); BK(B(0.1, 0.06, 0.02), M4(0.08, 0.1, -0.32), 0xd8433a); BK(B(0.1, 0.06, 0.02), M4(-0.08, 0.1, -0.32), 0x2f6fd0); top = 0.13;
  } else if (c === 3) {   // 貓貓：黑貓頭、尖耳、綠眼、鬍鬚
    H(S(0.19, 24, 18), M4(0, 0.1, 0.01, 0, 0, 0, 1.08, 0.95, 0.98), 0x33343c); H(S(0.075, 16, 12), M4(0, 0.045, 0.165, 0, 0, 0, 1.25, 0.8, 0.8), 0xf0ece6); H(S(0.018, 10, 8), M4(0, 0.075, 0.225), 0xf08a9a);
    [-1, 1].forEach(function (q) { H(K(0.075, 0.16, 4), M4(q * 0.115, 0.29, 0, 0, Math.PI / 4, -q * 0.2), 0x33343c); H(K(0.045, 0.1, 4), M4(q * 0.112, 0.28, 0.028, 0, Math.PI / 4, -q * 0.2), 0xf08a9a);
      L(S(0.042, 14, 10), M4(q * 0.082, 0.13, 0.155, 0, 0, 0, 1, 1.1, 0.6), 0x9dff6a); H(B(0.012, 0.055, 0.01), M4(q * 0.082, 0.13, 0.184), 0x0a0c0d); for (let k = 0; k < 2; k++) H(B(0.13, 0.006, 0.006), M4(q * 0.15, 0.055 - k * 0.028, 0.19, 0, q * 0.3, q * (0.12 - k * 0.24)), 0xf0ece6); });
    for (let k = 0; k < 7; k++) BK(S(0.038, 10, 8), M4(Math.sin(k * 0.55) * 0.07, -0.34 + k * 0.05, -0.16 - Math.sin(k * 0.5) * 0.16), k === 6 ? 0xf0ece6 : 0x33343c); top = 0.1;
  } else if (c === 4) {   // 南瓜頭：一瓣一瓣的南瓜、發光的眼睛與鋸齒嘴
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; H(S(0.13, 14, 12), M4(Math.sin(a) * 0.1, 0.1, Math.cos(a) * 0.1, 0, 0, 0, 1, 1.45, 1), k % 2 ? 0xe87817 : 0xf58a22); }
    H(Y(0.02, 0.035, 0.1, 8), M4(0.01, 0.32, 0, 0, 0, -0.25), 0x4f7a2e); H(S(0.05, 10, 6), M4(0.07, 0.29, 0.02, 0, 0, 0.3, 1.2, 0.25, 0.8), 0x5f9238);
    [-1, 1].forEach(function (q) { L(K(0.05, 0.08, 3), M4(q * 0.085, 0.15, 0.2, PI2 * 0, 0, 0, 1, 1, 0.5), 0xffe45c); }); L(B(0.2, 0.03, 0.03), M4(0, 0.03, 0.222), 0xffe45c); for (let k = -1; k < 2; k++) L(B(0.03, 0.045, 0.03), M4(k * 0.065, 0.055, 0.222), 0xffe45c); top = 0.12;
  } else if (c === 5) {   // 紙箱人：紙箱頭、封箱膠帶、掀開的蓋子
    H(B(0.38, 0.34, 0.36), M4(0, 0.11, 0), 0xc99a62); H(B(0.07, 0.345, 0.345), M4(0, 0.112, -0.012), 0xe6cf9e); H(B(0.19, 0.012, 0.34), M4(-0.24, 0.32, 0, 0, 0, 0.7), 0xb58850); H(B(0.19, 0.012, 0.34), M4(0.24, 0.32, 0, 0, 0, -0.7), 0xb58850);
    [-1, 1].forEach(function (q) { H(B(0.07, 0.09, 0.01), M4(q * 0.095, 0.14, 0.182), 0x1c1712); L(B(0.025, 0.03, 0.012), M4(q * 0.085, 0.155, 0.184), 0xffffff); }); H(B(0.1, 0.018, 0.01), M4(0, 0.02, 0.184), 0x1c1712); BK(B(0.36, 0.38, 0.16), M4(0, 0, -0.21), 0xc99a62); BK(B(0.07, 0.385, 0.165), M4(0, 0, -0.21), 0xe6cf9e); top = 0.12;
  } else if (c === 6) {   // 恐龍：長吻、牙齒、黃眼、背刺
    H(S(0.185, 22, 16), M4(0, 0.12, -0.01, 0, 0, 0, 1, 1, 1.05), 0x5fa343); H(B(0.2, 0.09, 0.2), M4(0, 0.1, 0.2), 0x6bb24d); H(B(0.18, 0.05, 0.17), M4(0, 0.02, 0.18, 0.12), 0xcfe08a);
    [-1, 1].forEach(function (q) { H(S(0.055, 12, 10), M4(q * 0.1, 0.24, 0.08), 0x5fa343); L(S(0.036, 12, 10), M4(q * 0.108, 0.25, 0.115), 0xffd83a); H(S(0.017, 8, 6), M4(q * 0.112, 0.253, 0.148), 0x0a0c0d); H(S(0.013, 8, 6), M4(q * 0.045, 0.145, 0.3), 0x2f5a20); for (let k = 0; k < 3; k++) H(K(0.013, 0.035, 5), M4(q * 0.085, 0.048, 0.14 + k * 0.06, Math.PI), 0xffffff); });
    for (let k = 0; k < 3; k++) H(K(0.045, 0.1, 4), M4(0, 0.31 - k * 0.075, -0.06 - k * 0.075, -0.5 - k * 0.45), 0xf08a32); for (let k = 0; k < 4; k++) BK(K(0.06, 0.13, 4), M4(0, 0.2 - k * 0.14, -0.2, -PI2), 0xf08a32); top = 0.12;
  } else if (c === 7) {   // 外星人：倒蛋形大頭、黑亮大眼、觸角
    H(S(0.2, 26, 20), M4(0, 0.18, -0.01, 0, 0, 0, 1.12, 1.05, 1.05), 0x7fd8b4); H(S(0.13, 20, 14), M4(0, 0.03, 0.03, 0, 0, 0, 1, 1.05, 1), 0x7fd8b4);
    [-1, 1].forEach(function (q) { H(S(0.075, 18, 14), M4(q * 0.092, 0.13, 0.15, 0, q * 0.35, q * 0.5, 0.8, 1.2, 0.55), 0x10131c); L(S(0.015, 8, 6), M4(q * 0.075, 0.17, 0.2), 0xffffff); H(Y(0.008, 0.01, 0.15, 6), M4(q * 0.1, 0.43, 0, 0, 0, -q * 0.35), 0x7fd8b4); L(S(0.03, 12, 8), M4(q * 0.127, 0.51, 0), 0xc6ff5a); }); H(B(0.06, 0.01, 0.01), M4(0, 0.01, 0.16), 0x2c6b55); top = 0.2;
  }
  return (KIT[c] = hd.length ? { head: mergeGeos(hd), glow: gl.length ? mergeGeos(gl) : null, back: bk.length ? mergeGeos(bk) : null, top: top } : null);
}
/** 士兵材質：模型自帶的是最耗效能的 PBR；這裡沒有環境反射，用 Phong 看起來幾乎一樣，手機省下一大半 */
function soldierMat(m) {
  if (!m.isMeshStandardMaterial) return m.clone();
  const q = new THREE.MeshPhongMaterial({ map: m.map, normalMap: m.normalMap, color: m.color, specular: 0x101010, shininess: 14, skinning: true, side: m.side }); if (m.normalScale) q.normalScale.copy(m.normalScale); q.name = m.name; return q;
}
function buildSoldier(c, slot, h, o, pet) {
  const g = new THREE.Group(), m = THREE.SkeletonUtils.clone(SOLDIER.scene);
  m.scale.multiplyScalar(SOLDIER_K); m.rotation.y = Math.PI;   // 模型原本面向 -z，轉成面向 +z
  const tint = new THREE.Color(o && COSTUME_COL[o] ? COSTUME_COL[o] : CHAR_TINT[c] || CHAR_TINT[0]), glowO = o === 2 || o === 3;
  m.traverse(function (x) {
    if (!x.isMesh) return;
    x.frustumCulled = false; x.castShadow = true;
    x.material = soldierMat(x.material);
    if (/visor/i.test(x.name)) { x.material.emissive = new THREE.Color(c === 1 || c === 7 ? 0x6ad8ff : 0x223344); x.material.emissiveIntensity = c === 1 || c === 7 ? 0.8 : 0.3; }
    else { x.material.color = tint.clone().lerp(new THREE.Color(0xffffff), 0.18); if (glowO) { x.material.emissive = tint.clone().multiplyScalar(0.25); } }
  });
  g.add(m);
  const mixer = new THREE.AnimationMixer(m), acts = {};
  SOLDIER.animations.forEach(function (a) { acts[a.name] = mixer.clipAction(a); });
  if (acts.Idle) { acts.Idle.play(); acts.Idle.time = Math.random() * 2; }
  mixer.update(0.01);
  g.userData.mixer = mixer; g.userData.acts = acts; g.userData.cur = 'Idle';
  g.updateMatrixWorld(true);
  const bone = function (n) { return m.getObjectByName('mixamorig' + n); };
  const head = bone('Head'), hand = bone('RightHand');
  g.userData.handBone = hand;
  const arms = ['RightArm', 'RightForeArm', 'RightHand', 'LeftArm', 'LeftForeArm', 'LeftHand'].map(bone); if (arms.every(Boolean)) g.userData.arms = arms;
  if (hand) { const v = new THREE.Vector3(); hand.getWorldPosition(v); g.worldToLocal(v); g.userData.hand = [v.x, v.y, v.z]; }
  // 頭飾掛在頭的骨頭上（骨頭有 0.01 的縮放，要放大回來）
  const hat = buildHat(h || 0), kit = charKit(c), ws = new THREE.Vector3();
  if (kit && head) {
    head.getWorldScale(ws); const km = litMat({ vertexColors: true, shininess: 45 });
    const put = function (geo, mat, b) { if (!geo || !b) return; const q = new THREE.Mesh(geo, mat); q.scale.setScalar(1 / ws.x); q.castShadow = true; b.add(q); };
    put(kit.head, km, head); put(kit.glow, new THREE.MeshBasicMaterial({ vertexColors: true }), head); put(kit.back, km, bone('Spine2'));
  }
  if (hat && head) { head.getWorldScale(ws); hat.scale.setScalar(0.62 / ws.x); hat.position.set(0, (0.2 + (kit ? kit.top : 0)) / ws.x, 0.01 / ws.x); head.add(hat); }
  addShadow(g, 0.36);
  const pm = buildPet(pet || 0); if (pm) { pm.position.set(-0.75, 0, -0.25); g.add(pm); g.userData.pet = pm; }
  return g;
}
/** 換動畫：待機／走路／跑步之間淡入淡出 */
function soldierAnim(g, name) {
  const a = g.userData.acts; if (!a || g.userData.cur === name || !a[name]) return;
  const from = a[g.userData.cur]; a[name].reset().play(); if (from) a[name].crossFadeFrom(from, 0.25, false);
  g.userData.cur = name;
}
/** 武器跟著模型的右手走（模型有動畫，手的位置每格都會變） */
const _hv = new THREE.Vector3();
function followHand(g) {
  const hb = g.userData.handBone, w = g.userData.weapon; if (!hb || !w) return;
  hb.getWorldPosition(_hv); g.worldToLocal(_hv); w.position.set(_hv.x - 0.04, _hv.y - 0.02, _hv.z + 0.16); w.rotation.z = 0.35;   // 握在手前面、往外斜，不會被身體擋住
}
function buildChar(c, slot, h, o, pet) { return SOLDIER ? buildSoldier(c, slot, h, o, pet) : buildCharCode(c, slot, h, o, pet); }
function buildCharCode(c, slot, h, o, pet) {
  const g = new THREE.Group();
  const vest = o && COSTUME_COL[o] ? litMat({ color: COSTUME_COL[o], emissive: new THREE.Color(COSTUME_COL[o]).multiplyScalar(o === 2 ? 0.45 : o === 3 ? 0.25 : 0.08), shininess: o === 3 ? 90 : 18 })
    : pmat(new THREE.Color(COLORS[slot % 4]).lerp(new THREE.Color(0x3a4032), 0.55).getHex(), 0.08);   // 隊伍色混軍綠，比較像真的裝備
  // 主題：[軍服, 頭盔, 面罩/皮膚露出, 護目鏡]
  const TH = [
    { cloth: 0x3c4a3a, helm: 0x4a5640, face: 'skin', goggle: 0x1a1f22 },   // 回收員：露臉、反光條、回收背包
    { cloth: 0x50585e, helm: 0x8a949a, face: 'visor', goggle: 0x6ad8ff },  // 機器人：金屬外骨骼、發光面罩
    { cloth: 0xd8dde2, helm: 0xe8eef2, face: 'visor', goggle: 0x1c2a3a },  // 太空人：白色防護服、大面罩
    { cloth: 0x3a3a40, helm: 0x2c2c32, face: 'mask', goggle: 0x1a1f22 },   // 貓貓：頭盔上的貓耳、貓臉面罩
    { cloth: 0x3d3a30, helm: 0xd9711c, face: 'mask', goggle: 0x1a1f22 },   // 南瓜頭：橘色頭盔、南瓜面罩
    { cloth: 0x6e5a3e, helm: 0x9a7a50, face: 'mask', goggle: 0x1a1f22 },   // 紙箱人：紙箱色裝甲
    { cloth: 0x3f5a36, helm: 0x4f7a3a, face: 'mask', goggle: 0x1a1f22 },   // 恐龍：綠迷彩、恐龍下顎面罩、背脊
    { cloth: 0x2e3a3a, helm: 0x2a3434, face: 'alien', goggle: 0x050608 }   // 外星人：青色皮膚、大黑護目鏡
  ][c] || null;
  const T = TH || { cloth: 0x3c4a3a, helm: 0x4a5640, face: 'skin', goggle: 0x1a1f22 };
  const cloth = pmat(T.cloth, 0.06), clothD = pmat(new THREE.Color(T.cloth).multiplyScalar(0.7).getHex(), 0.05);
  const gear = pmat(0x24282a, 0.04), strapM = pmat(0x1a1d1e, 0.03), helm = pmat(T.helm, c === 1 ? 0.14 : 0.06);
  const skin = pmat(c === 7 ? 0x7fc8b0 : SKIN[slot % 4], 0.12), black = new THREE.MeshBasicMaterial({ color: 0x0a0c0d });
  const glass = litMat({ color: T.goggle, emissive: new THREE.Color(T.goggle).multiplyScalar(c === 1 ? 0.9 : 0.15), shininess: 120 });
  const add = function (o2) { g.add(o2); return o2; };
  const flat = function (m, sz) { m.scale.z = sz; return m; };
  // --- 軀幹 ---
  add(part(new THREE.BoxGeometry(0.33, 0.16, 0.2), clothD, 0, 0.95, 0));                                   // 骨盆
  add(flat(part(new THREE.CylinderGeometry(0.155, 0.16, 0.24, 20), cloth, 0, 1.12, 0), 0.74));            // 腹部
  add(flat(part(new THREE.CylinderGeometry(0.23, 0.17, 0.3, 24), cloth, 0, 1.35, 0), 0.7));                // 胸
  add(part(new THREE.CylinderGeometry(0.048, 0.056, 0.1, 14), skin, 0, 1.53, 0));                          // 脖子
  // 防彈背心：前後板、側邊、彈匣袋
  add(part(new THREE.BoxGeometry(0.4, 0.36, 0.09), vest, 0, 1.3, 0.12));
  add(part(new THREE.BoxGeometry(0.4, 0.38, 0.08), vest, 0, 1.31, -0.12));
  add(part(new THREE.BoxGeometry(0.07, 0.28, 0.22), vest, -0.19, 1.27, 0)); add(part(new THREE.BoxGeometry(0.07, 0.28, 0.22), vest, 0.19, 1.27, 0));
  for (let k = 0; k < 3; k++) add(part(new THREE.BoxGeometry(0.085, 0.12, 0.05), gear, -0.11 + k * 0.11, 1.2, 0.18));
  add(part(new THREE.BoxGeometry(0.1, 0.07, 0.04), gear, 0.11, 1.38, 0.175));                                // 無線電
  add(part(new THREE.BoxGeometry(0.05, 0.12, 0.02), strapM, -0.13, 1.47, 0.08)); add(part(new THREE.BoxGeometry(0.05, 0.12, 0.02), strapM, 0.13, 1.47, 0.08));   // 肩帶
  // 腰帶與腰包
  add(part(new THREE.BoxGeometry(0.36, 0.05, 0.22), strapM, 0, 1.0, 0));
  add(part(new THREE.BoxGeometry(0.07, 0.09, 0.06), gear, -0.19, 0.97, 0.06)); add(part(new THREE.BoxGeometry(0.08, 0.1, 0.07), gear, 0.19, 0.96, -0.02));
  // 背包
  add(part(new THREE.BoxGeometry(0.3, 0.34, 0.14), pmat(c === 0 ? 0x2a6a3a : 0x3a4034, 0.05), 0, 1.3, -0.23));
  add(part(new THREE.CylinderGeometry(0.05, 0.05, 0.28, 12), clothD, 0, 1.5, -0.23)).rotation.z = Math.PI / 2;   // 捲起的睡墊
  // --- 頭 ---
  const head = add(part(new THREE.SphereGeometry(0.105, 28, 22), T.face === 'skin' || T.face === 'alien' ? skin : black, 0, 1.665, 0.005)); head.scale.set(0.9, 1.12, 1);
  if (T.face === 'skin' || T.face === 'alien') {
    add(part(new THREE.BoxGeometry(0.03, 0.05, 0.03), skin, 0, 1.655, 0.1));                                 // 鼻子
    add(part(new THREE.BoxGeometry(0.06, 0.012, 0.01), pmat(0x6a3a2a, 0.1), 0, 1.612, 0.098));              // 嘴
    add(part(new THREE.SphereGeometry(0.075, 18, 12, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), c === 7 ? skin : pmat(0x2a1e18, 0.05), 0, 1.63, 0.01)).scale.set(1, 1.2, 1.25);   // 下巴（鬍渣）
  } else if (T.face === 'mask') {
    add(part(new THREE.BoxGeometry(0.14, 0.07, 0.04), gear, 0, 1.6, 0.09));                                  // 防護面罩
  }
  // 頭盔＋護目鏡
  const dome = add(part(new THREE.SphereGeometry(0.13, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), helm, 0, 1.69, 0)); dome.scale.set(1, 0.95, 1.08);
  add(part(new THREE.CylinderGeometry(0.135, 0.135, 0.035, 28, 1, true), helm, 0, 1.7, 0));
  add(part(new THREE.BoxGeometry(0.06, 0.04, 0.03), gear, 0, 1.76, 0.125));                                 // 夜視鏡座
  if (T.face === 'visor') { add(part(new THREE.SphereGeometry(0.11, 24, 16, -Math.PI * 0.4, Math.PI * 0.8, Math.PI * 0.3, Math.PI * 0.4), glass, 0, 1.66, 0.01)); }
  else {
    const gw = T.face === 'alien' ? 0.19 : 0.17;
    add(part(new THREE.BoxGeometry(gw, 0.05, 0.04), glass, 0, 1.68, 0.095));
    add(part(new THREE.TorusGeometry(0.115, 0.01, 6, 28), strapM, 0, 1.68, 0)).rotation.x = Math.PI / 2;
  }
  // --- 主題裝備 ---
  if (c === 0) {      // 回收員：反光條
    const hv = litMat({ color: 0xd9f23a, emissive: 0x4a5a08, shininess: 60 });
    add(part(new THREE.BoxGeometry(0.41, 0.025, 0.1), hv, 0, 1.38, 0.125)); add(part(new THREE.BoxGeometry(0.41, 0.025, 0.09), hv, 0, 1.38, -0.125));
  } else if (c === 1) {   // 機器人：肩甲、胸口能量核心
    add(part(new THREE.SphereGeometry(0.03, 14, 10), new THREE.MeshBasicMaterial({ color: 0x5dff8a }), 0, 1.33, 0.17));
    [-1, 1].forEach(function (s) { add(part(new THREE.BoxGeometry(0.12, 0.05, 0.16), helm, s * 0.28, 1.5, 0)).rotation.z = s * -0.3; });
  } else if (c === 2) {   // 太空人：氧氣管
    add(part(new THREE.TorusGeometry(0.09, 0.015, 8, 20, Math.PI), pmat(0x9aa3a8, 0.1), 0.12, 1.45, 0.05)).rotation.y = Math.PI / 2;
  } else if (c === 3) {   // 貓貓：頭盔上的貓耳
    [-1, 1].forEach(function (s) { const e = add(part(new THREE.ConeGeometry(0.035, 0.08, 4), helm, s * 0.08, 1.82, 0)); e.rotation.z = -s * 0.25; });
    add(part(new THREE.BoxGeometry(0.02, 0.006, 0.006), new THREE.MeshBasicMaterial({ color: 0xdddddd }), -0.08, 1.6, 0.112));
    add(part(new THREE.BoxGeometry(0.02, 0.006, 0.006), new THREE.MeshBasicMaterial({ color: 0xdddddd }), 0.08, 1.6, 0.112));
  } else if (c === 4) {   // 南瓜頭：面罩上刻南瓜臉、頭盔頂蒂頭
    add(part(new THREE.CylinderGeometry(0.012, 0.018, 0.05, 8), pmat(0x4f7a3a, 0.2), 0, 1.83, 0));
    add(part(new THREE.BoxGeometry(0.1, 0.012, 0.005), new THREE.MeshBasicMaterial({ color: 0xffa53a }), 0, 1.592, 0.112));
  } else if (c === 5) {   // 紙箱人：背心外面再綁紙箱板
    add(part(new THREE.BoxGeometry(0.34, 0.24, 0.02), pmat(0xb98a55, 0.15), 0, 1.3, 0.175));
    add(part(new THREE.BoxGeometry(0.34, 0.03, 0.025), pmat(0xd9c3a0, 0.2), 0, 1.3, 0.187));
  } else if (c === 6) {   // 恐龍：下顎面罩上的牙、背上一排脊刺
    for (let k = 0; k < 4; k++) add(part(new THREE.ConeGeometry(0.008, 0.02, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), -0.045 + k * 0.03, 1.575, 0.112)).rotation.x = Math.PI;
    for (let k = 0; k < 4; k++) add(part(new THREE.ConeGeometry(0.025, 0.07, 5), pmat(0x6a9a3a, 0.15), 0, 1.8 - k * 0.14, -0.13 - (k ? 0.14 : 0))).rotation.x = -0.5;
  } else if (c === 7) {   // 外星人：耳後的發光觸鬚
    [-1, 1].forEach(function (s) { add(part(new THREE.SphereGeometry(0.014, 10, 8), new THREE.MeshBasicMaterial({ color: 0x7dffe0 }), s * 0.1, 1.64, -0.02)); });
  }
  // --- 手（以肩膀為軸）：上臂、手肘、前臂、手套 ---
  const glove = pmat(0x1e2022, 0.04);
  const mkArm = function (s) {
    const pv = new THREE.Group(); pv.position.set(s * 0.27, 1.45, 0);
    pv.add(part(new THREE.SphereGeometry(0.08, 16, 12), cloth, 0, 0, 0));
    pv.add(part(new THREE.CylinderGeometry(0.07, 0.058, 0.29, 14), cloth, 0, -0.15, 0));
    pv.add(part(new THREE.SphereGeometry(0.058, 14, 10), clothD, 0, -0.3, 0));
    const fa = new THREE.Group(); fa.position.set(0, -0.3, 0); fa.rotation.x = -0.25; pv.add(fa);
    fa.add(part(new THREE.CylinderGeometry(0.056, 0.046, 0.26, 14), cloth, 0, -0.13, 0));
    fa.add(part(new THREE.BoxGeometry(0.085, 0.1, 0.055), glove, 0, -0.3, 0.01));
    const tip = new THREE.Object3D(); tip.position.set(0, -0.3, 0.01); fa.add(tip); pv.userData.tip = tip;
    return pv;
  };
  // --- 腳（以髖關節為軸）：大腿、護膝、小腿、軍靴 ---
  const mkLeg = function (s) {
    const pv = new THREE.Group(); pv.position.set(s * 0.105, 0.93, 0);
    pv.add(part(new THREE.CylinderGeometry(0.1, 0.076, 0.44, 14), clothD, 0, -0.22, 0));
    pv.add(part(new THREE.BoxGeometry(0.06, 0.12, 0.08), gear, s * 0.095, -0.2, 0.01));                 // 大腿口袋
    pv.add(part(new THREE.BoxGeometry(0.1, 0.1, 0.05), gear, 0, -0.45, 0.06));                          // 護膝
    pv.add(part(new THREE.CylinderGeometry(0.072, 0.056, 0.38, 14), clothD, 0, -0.64, 0));
    pv.add(part(new THREE.BoxGeometry(0.12, 0.13, 0.27), pmat(0x2a2420, 0.04), 0, -0.86, 0.035));      // 軍靴
    pv.add(part(new THREE.BoxGeometry(0.13, 0.03, 0.29), black, 0, -0.915, 0.035));
    return pv;
  };
  const aL = mkArm(-1), aR = mkArm(1), fL = mkLeg(-1), fR = mkLeg(1);
  aR.rotation.x = -0.45;   // 右手往前握著攻擊物
  g.add(aL, aR, fL, fR);
  g.userData.limbs = [aL, aR, fL, fR];
  // 角色身形：每個角色體型不同（高矮、胖瘦、駝背），再加上專屬配件，不只換衣服
  const SIL = [[1, 1, 1, 0], [1.18, 1.0, 1.1, 0], [1.12, 1.02, 1.12, 0], [0.92, 0.9, 0.92, 0], [1.05, 0.95, 1.05, 0], [1.14, 0.98, 1.1, 0], [1.08, 0.96, 1.12, -0.12], [0.9, 1.12, 0.9, 0]][c] || [1, 1, 1, 0];
  g.scale.set(SIL[0], SIL[1], SIL[2]); g.rotation.x = SIL[3];
  if (c === 1) { const an = part(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), skin, 0.12, 1.98, 0); an.rotation.z = -0.2; add(an); add(part(new THREE.SphereGeometry(0.035, 10, 8), glass, 0.15, 2.16, 0)); }   // 機器人：天線與燈
  if (c === 6) { const tl = part(new THREE.ConeGeometry(0.1, 0.9, 8), cloth, 0, 0.95, -0.42); tl.rotation.x = -Math.PI / 2 + 0.5; add(tl); }   // 恐龍：尾巴
  if (c === 7) { [-1, 1].forEach(function (sd) { add(part(new THREE.CylinderGeometry(0.01, 0.01, 0.3, 6), black, sd * 0.1, 2.0, 0.02)); add(part(new THREE.SphereGeometry(0.03, 8, 6), glass, sd * 0.1, 2.17, 0.02)); }); }   // 外星人：觸角
  if (c === 3) { const tl = part(new THREE.CylinderGeometry(0.025, 0.02, 0.6, 8), cloth, 0, 0.55, -0.22); tl.rotation.x = -1.1; add(tl); }   // 貓貓：尾巴
  // 右手手心的位置（武器握在這裡）
  g.updateMatrixWorld(true);
  const hp = new THREE.Vector3(); aR.userData.tip.getWorldPosition(hp); g.userData.hand = [hp.x + 0.02, hp.y - 0.04, hp.z];
  const hat = buildHat(h || 0); if (hat) { hat.scale.setScalar(0.62); hat.position.y = 1.85; g.add(hat); }
  addSurface(g);
  castAll(g);
  addShadow(g, 0.36);   // 不加卡通描邊，看起來比較寫實
  const pm = buildPet(pet || 0); if (pm) { pm.position.set(-0.75, 0, -0.25); g.add(pm); g.userData.pet = pm; }
  return g;
}
/* 寵物：1 小狗、2 貓頭鷹、3 小機器人、4 史萊姆、5 小貓、6 企鵝、7 小飛龍、8 小幽靈
 * 身體、發光各合成一個網格，腳、翅膀、尾巴是會動的零件；形狀只算一次。 */
const PET_SHAPE = {};
function petShape(k) {
  if (PET_SHAPE[k]) return PET_SHAPE[k];
  const PI = Math.PI, bd = [], gw = [], mv = [], K0 = 0x15181a, WH = 0xffffff;
  const S = function (r, a, b) { return new THREE.SphereGeometry(r, a || 18, b || 13); }, K = function (r, h, n) { return new THREE.ConeGeometry(r, h, n || 8); }, B = function (w, h, d) { return new THREE.BoxGeometry(w, h, d); }, Y = function (a, b, h, n) { return new THREE.CylinderGeometry(a, b, h, n || 12); };
  const b = function (g, m, c) { bd.push([g, m, c]); }, gl = function (g, m, c) { gw.push([g, m, c]); };
  // 會動的零件：kind＝leg 腳、wing 翅膀、tail 尾巴
  const mov = function (kind, x, y, z, ph, list) { mv.push({ kind: kind, p: [x, y, z], ph: ph, side: x < 0 ? -1 : 1, geo: mergeGeos(list) }); };
  const eyes = function (x, y, z, r) { [-1, 1].forEach(function (q) { b(S(r, 12, 9), M4(q * x, y, z), K0); gl(S(r * 0.35, 7, 5), M4(q * x + r * 0.3, y + r * 0.35, z + r * 0.8), WH); }); };
  const four = function (x, y, z1, z2, r, h, c, paw) { [[-1, z1, 0], [1, z1, PI], [-1, z2, PI], [1, z2, 0]].forEach(function (q) { mov('leg', q[0] * x, y, q[1], q[2], [[Y(r, r * 0.85, h), M4(0, -h / 2, 0), c], [S(r * 1.2, 10, 8), M4(0, -h, 0.02, 0, 0, 0, 1, 0.65, 1.3), paw]]); }); };
  let fly = 0, squash = 0;
  if (k === 1) {          // 小狗：柴犬色、白肚子、捲尾巴、紅項圈
    const F = 0xd98f3e, C = 0xfff0d8; b(S(0.17), M4(0, 0.33, 0.02, 0, 0, 0, 1, 0.95, 1.45), F); b(S(0.14), M4(0, 0.29, 0.08, 0, 0, 0, 0.9, 0.85, 1.35), C); b(S(0.17, 20, 15), M4(0, 0.56, 0.26, 0, 0, 0, 1.05, 0.98, 0.98), F); b(S(0.095), M4(0, 0.51, 0.39, 0, 0, 0, 1.15, 0.85, 0.95), C); b(S(0.028, 10, 8), M4(0, 0.54, 0.48), K0); [-1, 1].forEach(function (q) { b(K(0.065, 0.13, 4), M4(q * 0.105, 0.73, 0.23, -0.1, PI / 4, -q * 0.22), F); b(K(0.035, 0.08, 4), M4(q * 0.103, 0.72, 0.252, -0.1, PI / 4, -q * 0.22), 0xf2b8a0); b(S(0.025, 8, 6), M4(q * 0.065, 0.645, 0.4), C); });
    eyes(0.072, 0.585, 0.405, 0.024); b(new THREE.TorusGeometry(0.115, 0.022, 8, 20), M4(0, 0.44, 0.2, PI / 2 - 0.5), 0xd8332a); gl(S(0.026, 10, 8), M4(0, 0.4, 0.31), 0xffd23a); four(0.085, 0.22, 0.17, -0.13, 0.042, 0.18, F, C); mov('tail', 0, 0.42, -0.2, 0, [[new THREE.TorusGeometry(0.075, 0.038, 8, 14, PI * 1.4), M4(0, 0.06, -0.02, 0, PI / 2, 0), F], [S(0.04, 8, 6), M4(0, 0.1, 0.045), C]]);
  } else if (k === 2) {   // 貓頭鷹：大眼睛、拍翅膀
    const F = 0x8a5f3c, L = 0xd9b88a; fly = 1.25; b(S(0.2, 20, 15), M4(0, 0, 0, 0, 0, 0, 1, 1.2, 0.95), F); b(S(0.16), M4(0, -0.05, 0.075, 0, 0, 0, 0.9, 1.1, 0.8), L); for (let r = 0; r < 3; r++) for (let q = -1; q < 2; q++) b(K(0.022, 0.05, 4), M4(q * 0.05, -0.02 - r * 0.06, 0.2 - r * 0.012, PI), F);
    [-1, 1].forEach(function (q) { b(S(0.092, 16, 12), M4(q * 0.082, 0.12, 0.125, 0, q * 0.3, 0, 1, 1, 0.5), L); gl(S(0.062, 14, 10), M4(q * 0.082, 0.12, 0.158, 0, 0, 0, 1, 1, 0.5), 0xffc62e); b(S(0.034, 10, 8), M4(q * 0.08, 0.12, 0.186, 0, 0, 0, 1, 1, 0.5), K0); b(K(0.045, 0.13, 4), M4(q * 0.12, 0.27, 0.03, 0, 0, -q * 0.35), F); b(S(0.03, 8, 6), M4(q * 0.06, -0.25, 0.04, 0, 0, 0, 1, 0.6, 1.4), 0xf0a030); mov('wing', q * 0.17, 0.05, 0, 0, [[S(0.13, 12, 9), M4(q * 0.13, -0.02, -0.02, 0, 0, q * -0.25, 1.4, 0.28, 0.85), F], [S(0.09, 10, 8), M4(q * 0.26, -0.05, -0.05, 0, 0, q * -0.4, 1.3, 0.24, 0.8), 0x6d4729]]); }); b(K(0.03, 0.07, 6), M4(0, 0.075, 0.2, PI * 0.62), 0xf0a030);
  } else if (k === 3) {   // 小機器人：圓頭、螢幕臉、履帶
    const M = 0xe8edf1, D = 0x39424a; b(B(0.3, 0.22, 0.24), M4(0, 0.3, 0), M); b(B(0.31, 0.04, 0.25), M4(0, 0.25, 0), 0xf5a623); b(S(0.18, 20, 14), M4(0, 0.53, 0, 0, 0, 0, 1.1, 0.8, 0.9), M); b(B(0.27, 0.13, 0.06), M4(0, 0.53, 0.142), K0); [-1, 1].forEach(function (q) { gl(B(0.05, 0.06, 0.02), M4(q * 0.065, 0.54, 0.176), 0x5fe3ff); b(Y(0.045, 0.045, 0.04), M4(q * 0.2, 0.53, 0, 0, 0, PI / 2), 0xf5a623); b(B(0.09, 0.13, 0.32), M4(q * 0.17, 0.09, 0), D); for (let j = -1; j < 2; j++) b(Y(0.045, 0.045, 0.1), M4(q * 0.17, 0.08, j * 0.1, 0, 0, PI / 2), 0x8c98a2); mov('leg', q * 0.18, 0.34, 0.02, q > 0 ? 0 : PI, [[Y(0.025, 0.025, 0.14), M4(q * 0.03, -0.06, 0.03, -0.4), D], [S(0.04, 9, 7), M4(q * 0.03, -0.13, 0.06), 0xf5a623]]); }); gl(B(0.09, 0.012, 0.02), M4(0, 0.49, 0.176), 0x5fe3ff); b(Y(0.008, 0.008, 0.12, 6), M4(0, 0.72, 0), D); gl(S(0.03, 10, 8), M4(0, 0.79, 0), 0xff5a4a);
  } else if (k === 4) {   // 史萊姆：半透明果凍、一彈一彈
    squash = 1; b(S(0.26, 26, 18), M4(0, 0.2, 0, 0, 0, 0, 1, 0.82, 1), 0x4fc8f0); b(S(0.1, 12, 9), M4(0, 0.4, 0, 0, 0, 0, 0.7, 0.9, 0.7), 0x4fc8f0); [-1, 1].forEach(function (q) { b(S(0.03, 10, 8), M4(q * 0.14, 0.17, 0.215), 0xf7a0b4); }); gl(S(0.045, 10, 8), M4(-0.1, 0.33, 0.13, 0, 0, 0.5, 1.3, 0.8, 0.6), WH); eyes(0.075, 0.23, 0.232, 0.03); b(new THREE.TorusGeometry(0.028, 0.008, 6, 12, PI), M4(0, 0.195, 0.255, 0, 0, PI), K0);
  } else if (k === 5) {   // 小貓：橘白貓、豎尾巴
    const F = 0xf2a24a, C = 0xffffff, T = 0xc9772a; b(S(0.145), M4(0, 0.3, 0, 0, 0, 0, 0.95, 0.95, 1.5), F); b(S(0.12), M4(0, 0.27, 0.07, 0, 0, 0, 0.9, 0.85, 1.4), C); for (let j = 0; j < 3; j++) b(new THREE.TorusGeometry(0.137, 0.012, 6, 16, PI), M4(0, 0.305, -0.1 + j * 0.09), T); b(S(0.16, 20, 15), M4(0, 0.52, 0.24, 0, 0, 0, 1.12, 0.95, 0.95), F); b(S(0.07), M4(0, 0.475, 0.36, 0, 0, 0, 1.3, 0.8, 0.8), C); b(S(0.016, 8, 6), M4(0, 0.5, 0.42), 0xf08a9a);
    [-1, 1].forEach(function (q) { b(K(0.065, 0.13, 4), M4(q * 0.105, 0.68, 0.22, 0, PI / 4, -q * 0.2), F); b(K(0.036, 0.08, 4), M4(q * 0.103, 0.672, 0.245, 0, PI / 4, -q * 0.2), 0xf7b0b8); gl(S(0.034, 12, 9), M4(q * 0.075, 0.55, 0.365, 0, 0, 0, 1, 1.1, 0.6), 0x8fe05a); b(B(0.01, 0.045, 0.01), M4(q * 0.075, 0.55, 0.39), K0); for (let j = 0; j < 2; j++) b(B(0.11, 0.005, 0.005), M4(q * 0.13, 0.485 - j * 0.025, 0.38, 0, q * 0.3, q * (0.1 - j * 0.2)), C); }); four(0.075, 0.2, 0.15, -0.14, 0.034, 0.17, F, C); mov('tail', 0, 0.36, -0.2, 0, [[Y(0.026, 0.034, 0.3), M4(0, 0.13, -0.03, -0.25), F], [S(0.036, 9, 7), M4(0, 0.28, -0.07), C]]);
  } else if (k === 6) {   // 企鵝：圍巾、搖搖擺擺
    const F = 0x26323f, C = 0xffffff, O = 0xffa62b; b(S(0.2, 20, 15), M4(0, 0.3, 0, 0, 0, 0, 1, 1.25, 0.92), F); b(S(0.17), M4(0, 0.27, 0.06, 0, 0, 0, 0.88, 1.2, 0.85), C); b(S(0.165, 20, 15), M4(0, 0.6, 0.01), F); [-1, 1].forEach(function (q) { b(S(0.075), M4(q * 0.06, 0.6, 0.105, 0, 0, 0, 1, 1.15, 0.65), C); mov('wing', q * 0.18, 0.42, 0, 0, [[S(0.11, 12, 9), M4(q * 0.05, -0.13, 0, 0, 0, q * 0.3, 0.32, 1.25, 0.75), F]]); mov('leg', q * 0.085, 0.08, 0.05, q > 0 ? 0 : PI, [[S(0.065, 10, 8), M4(0, -0.05, 0.04, 0, 0, 0, 1, 0.4, 1.4), O]]); }); eyes(0.062, 0.63, 0.142, 0.024); b(K(0.036, 0.1, 6), M4(0, 0.565, 0.2, PI / 2), O); b(new THREE.TorusGeometry(0.145, 0.034, 8, 22), M4(0, 0.47, 0.01, PI / 2), 0xe03a3a); b(B(0.07, 0.17, 0.03), M4(0.09, 0.37, 0.18, -0.12, 0.2, 0.12), 0xe03a3a);
  } else if (k === 7) {   // 小飛龍：紅色圓肚小龍
    const F = 0xd8453a, C = 0xffd9a0, H = 0xfff0cf; fly = 1.15; b(S(0.18, 20, 15), M4(0, 0, 0, 0, 0, 0, 1, 1.12, 1), F); b(S(0.15), M4(0, -0.03, 0.065, 0, 0, 0, 0.85, 1.05, 0.85), C); b(S(0.16, 20, 15), M4(0, 0.25, 0.07, 0, 0, 0, 1.05, 0.92, 1), F); b(S(0.1), M4(0, 0.2, 0.19, 0, 0, 0, 1.1, 0.75, 0.95), F); [-1, 1].forEach(function (q) { b(S(0.012, 6, 5), M4(q * 0.035, 0.23, 0.28), K0); b(K(0.032, 0.13, 7), M4(q * 0.085, 0.42, 0.02, -0.45, 0, -q * 0.2), H); b(S(0.05, 9, 7), M4(q * 0.09, -0.2, 0.06, 0, 0, 0, 1, 0.8, 1.3), F); mov('wing', q * 0.12, 0.08, -0.12, 0, [[K(0.2, 0.36, 3), M4(q * 0.2, 0.04, -0.02, 0, 0, q * -PI / 2, 1, 1, 0.12), 0xf08a3a], [Y(0.012, 0.018, 0.34, 6), M4(q * 0.18, 0.09, 0, 0, 0, q * -1.35), F]]); }); eyes(0.078, 0.3, 0.2, 0.032); for (let j = 0; j < 4; j++) b(K(0.03, 0.08, 4), M4(0, 0.36 - j * 0.11, -0.1 - (j === 1 ? 0.06 : j === 2 ? 0.09 : j === 3 ? 0.06 : 0), -0.9), H);
    mov('tail', 0, -0.1, -0.14, 0, [[K(0.07, 0.3, 8), M4(0, -0.03, -0.14, -PI / 2 - 0.25), F], [K(0.05, 0.1, 4), M4(0, 0.01, -0.31, -PI / 2), 0xf08a3a]]);
  } else {                // 小幽靈：白色、腮紅、下襬飄動
    fly = 1.2; b(S(0.2, 22, 16), M4(0, 0.06, 0, 0, 0, 0, 1, 1.05, 0.95), 0xf2f6ff); b(Y(0.2, 0.225, 0.2, 20), M4(0, -0.06, 0, 0, 0, 0, 1, 1, 0.95), 0xf2f6ff); for (let j = 0; j < 8; j++) { const a = j / 8 * PI * 2; b(S(0.075, 9, 7), M4(Math.sin(a) * 0.155, -0.17 - (j % 2) * 0.03, Math.cos(a) * 0.145, 0, 0, 0, 1, 1.1, 1), 0xe2eaff); } [-1, 1].forEach(function (q) { b(S(0.034, 12, 9), M4(q * 0.07, 0.1, 0.17, 0, 0, 0, 0.85, 1.35, 0.6), 0x20243a); gl(S(0.012, 6, 5), M4(q * 0.07 + 0.01, 0.125, 0.192), WH); b(S(0.028, 9, 7), M4(q * 0.115, 0.045, 0.155, 0, 0, 0, 1.2, 0.7, 0.5), 0xffb0c4); mov('wing', q * 0.19, 0.0, 0.04, 0, [[S(0.055, 10, 8), M4(q * 0.04, 0, 0.02, 0, 0, 0, 1.4, 0.9, 0.9), 0xf2f6ff]]); }); b(S(0.026, 9, 7), M4(0, 0.03, 0.188, 0, 0, 0, 1, 1.2, 0.5), 0x20243a);
  }
  return (PET_SHAPE[k] = { body: mergeGeos(bd), glow: gw.length ? mergeGeos(gw) : null, mv: mv, fly: fly, squash: squash });
}
let petMat = null, petGlow = null, slimeMat = null;
function buildPet(k) {
  if (!k) return null;
  const sh = petShape(k), g = new THREE.Group(), rig = new THREE.Group();
  if (!petMat) { petMat = litMat({ vertexColors: true, shininess: 30, emissive: 0x1c1c1c }); petGlow = new THREE.MeshBasicMaterial({ vertexColors: true }); slimeMat = litMat({ vertexColors: true, shininess: 110, specular: 0xffffff, emissive: 0x0e3a55, transparent: true, opacity: 0.88 }); }
  const m = k === 4 ? slimeMat : petMat; rig.position.y = sh.fly || 0; rig.add(new THREE.Mesh(sh.body, m)); if (sh.glow) rig.add(new THREE.Mesh(sh.glow, petGlow));
  g.userData.mv = sh.mv.map(function (q) { const pv = new THREE.Group(); pv.position.set(q.p[0], q.p[1], q.p[2]); pv.add(new THREE.Mesh(q.geo, m)); rig.add(pv); return { g: pv, k: q.kind, ph: q.ph, sd: q.side }; });
  g.userData.rig = rig; g.userData.fly = !!sh.fly; g.userData.squash = sh.squash; g.userData.kind = k;
  g.add(rig); addShadow(g, sh.fly ? 0.18 : 0.26);
  return g;
}
/** 寵物動畫：sp＝移動速度 0～1 */
function petAnim(g, now, sp) {
  const u = g.userData; if (!u.mv) return;
  for (let i = 0; i < u.mv.length; i++) {
    const q = u.mv[i];
    if (q.k === 'leg') q.g.rotation.x = Math.sin(now * 13 + q.ph) * 0.75 * sp;
    else if (q.k === 'tail') q.g.rotation.y = Math.sin(now * (6 + sp * 8)) * 0.45;
    else q.g.rotation.z = q.sd * (u.fly && u.kind !== 8 ? Math.sin(now * 14) * 0.6 : (0.15 + Math.sin(now * (4 + sp * 9)) * 0.22));
  }
  if (u.squash) { const w = Math.sin(now * (4 + sp * 7)), y = 1 + w * (0.06 + sp * 0.14); u.rig.scale.set(1 / Math.sqrt(y), y, 1 / Math.sqrt(y)); u.rig.position.y = Math.max(0, w) * 0.16 * sp; }
  else if (u.kind === 6) u.rig.rotation.z = Math.sin(now * 9) * 0.16 * sp;
}
// 自己的寵物：跟在身邊跑（只有自己看得到這一隻；隊友看到的是跟著角色的那隻）
let ownPet = null, ownPetK = 0;
function ownPetTick(now, dt) {
  const k = active && me.alive && view.mode !== 'race' && !me.riding && view.phase !== 'lobby' ? myPet() : 0;
  if (k !== ownPetK) { if (ownPet) scene.remove(ownPet); ownPet = k ? buildPet(k) : null; ownPetK = k; if (ownPet) { ownPet.scale.setScalar(1.05); ownPet.userData.x = null; scene.add(ownPet); } }
  if (!ownPet) return;
  const u = ownPet.userData, sy = Math.sin(me.yaw), cy = Math.cos(me.yaw); let tx = me.x, tz = me.z;
  // 站的位置：左前方，會卡牆就換右前方、左邊、身後
  const sp0 = [u.fly ? [-1.35, 2.9] : [-1.45, 3.9], [-1.1, 2.3], [1.2, 2.3], [-0.9, 0.9], [0.9, 0.9], [0, -1]];
  for (let i = 0; i < sp0.length; i++) { const a = sp0[i][0], b = sp0[i][1], x = me.x + cy * a - sy * b, z = me.z - sy * a - cy * b; if (!W.blocked(x, z, 0.25) && !hitSolid(x, z, 0)) { tx = x; tz = z; break; } }
  if (u.x == null || Math.hypot(u.x - me.x, u.z - me.z) > 9) { u.x = tx; u.z = tz; u.sp = 0; u.r = me.yaw + Math.PI; }
  const dx = tx - u.x, dz = tz - u.z, d = Math.hypot(dx, dz), go = d > (u.sp > 0.1 ? 0.15 : 0.6), v = go ? Math.min(d * 3.2, 11) : 0;
  if (v) { u.x += dx / d * v * dt; u.z += dz / d * v * dt; }
  u.sp = (u.sp || 0) + (Math.min(1, v / 3) - (u.sp || 0)) * Math.min(1, dt * 10);
  u.r = lerpAngle(u.r, go && d > 0.3 ? Math.atan2(dx, dz) : Math.atan2(me.x - u.x, me.z - u.z), Math.min(1, dt * 7));
  ownPet.position.set(u.x, u.fly ? Math.sin(now * 3) * 0.07 : u.squash ? 0 : Math.abs(Math.sin(now * 13)) * 0.05 * u.sp, u.z); ownPet.rotation.y = u.r;
  petAnim(ownPet, now, u.sp);
}
/** 頭飾（純外觀）：1 安全帽、2 頭燈、3 天線、4 光環、5 皇冠 */
function buildHat(h) {
  if (!h) return null;
  const g = new THREE.Group();
  if (h === 1) {
    const dome = part(new THREE.SphereGeometry(0.29, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), pmat(0xffc928, 0.3), 0, -0.1, 0);
    g.add(dome, part(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 32), pmat(0xffc928, 0.3), 0, -0.09, 0.04));
  } else if (h === 2) {
    g.add(part(new THREE.TorusGeometry(0.25, 0.025, 12, 36), pmat(0x30363a, 0.1), 0, -0.14, 0), part(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 20), new THREE.MeshBasicMaterial({ color: 0xfff6c8 }), 0, -0.14, 0.26));
    g.children[0].rotation.x = Math.PI / 2; g.children[1].rotation.x = Math.PI / 2;
  } else if (h === 3) {
    g.add(part(new THREE.CylinderGeometry(0.012, 0.012, 0.38, 16), pmat(0xb8c0c4, 0.2), 0, 0.17, 0), part(new THREE.SphereGeometry(0.05, 20, 16), new THREE.MeshBasicMaterial({ color: 0x7dffb0 }), 0, 0.38, 0));
  } else if (h === 4) {
    const r = part(new THREE.TorusGeometry(0.2, 0.025, 12, 36), new THREE.MeshBasicMaterial({ color: 0xfff3a0 }), 0, 0.18, 0); r.rotation.x = Math.PI / 2; g.add(r);
  } else if (h === 6) {   // 冠軍王冠：金色大光環、上面五顆紅寶石
    const gold = pmat(0xffd24a, 0.45), red = new THREE.MeshBasicMaterial({ color: 0xff3b3b });
    g.add(part(new THREE.TorusGeometry(0.22, 0.03, 12, 36), gold, 0, 0.02, 0));
    g.children[0].rotation.x = Math.PI / 2;
    for (let k = 0; k < 5; k++) g.add(part(new THREE.SphereGeometry(0.035, 10, 8), red, Math.cos(k * 1.2566 + 1.57) * 0.22, 0.02, Math.sin(k * 1.2566 + 1.57) * 0.22));
  } else {
    const gold = pmat(0xffd24a, 0.45); gold.side = THREE.DoubleSide;
    g.add(part(new THREE.CylinderGeometry(0.2, 0.18, 0.1, 24, 1, true), gold, 0, 0.0, 0));
    for (let k = 0; k < 6; k++) g.add(part(new THREE.ConeGeometry(0.045, 0.13, 4), gold, Math.cos(k * 1.047) * 0.19, 0.1, Math.sin(k * 1.047) * 0.19));
  }
  return g;
}

/** 攻擊物造型（純外觀，傷害相同）。握把在原點，往 +y 延伸。 */
const wepGeo = [];
/** 近戰武器：握把在原點附近，往 +y 長。形狀只算一次 */
function buildWeapon(w) {
  w = Math.max(0, Math.min(5, w | 0));
  if (!wepGeo[w]) {
    const P = [], PI = Math.PI, ST = 0x9aa3aa, DK = 0x2a2f34, C = function (r1, r2, h, x, y, z, c, rx, rz, n) { P.push([new THREE.CylinderGeometry(r1, r2, h, n || 14), M4(x, y, z, rx, 0, rz), c]); }, B = function (a1, b1, c1, x, y, z, c, rx, ry, rz) { P.push([new THREE.BoxGeometry(a1, b1, c1), M4(x, y, z, rx, ry, rz), c]); }, S = function (r, x, y, z, c, sx, sy, sz) { P.push([new THREE.SphereGeometry(r, 16, 12), M4(x, y, z, 0, 0, 0, sx, sy, sz), c]); }, R = function (r, t, x, y, z, c, rx) { P.push([new THREE.TorusGeometry(r, t, 7, 18), M4(x, y, z, rx == null ? PI / 2 : rx), c]); };
    if (w === 0) {          // 鐵管：接頭、螺紋、纏布握把、鏽斑
      C(0.025, 0.025, 0.78, 0, 0.3, 0, ST); C(0.037, 0.037, 0.1, 0, 0.66, 0, 0x7b858c, 0, 0, 8); for (let k = 0; k < 4; k++) R(0.026, 0.004, 0, 0.57 + k * 0.012, 0, 0x6a7278); [[0.2, 0.05], [0.42, 0.07], [0.33, 0.03]].forEach(function (q) { C(0.0258, 0.0258, q[1], 0, q[0] + 0.05, 0, 0x8a5636); }); for (let k = 0; k < 6; k++) R(0.027, 0.008, 0, -0.06 + k * 0.026, 0, k % 2 ? 0xb8a888 : 0xa8966f, PI / 2 + 0.2);
    } else if (w === 1) {   // 扳手：開口頭、梅花尾、凹槽
      B(0.05, 0.52, 0.024, 0, 0.24, 0, ST); B(0.024, 0.36, 0.03, 0, 0.24, 0, 0x757e85); C(0.085, 0.085, 0.034, 0, 0.56, 0, ST, PI / 2, 0, 20); B(0.064, 0.13, 0.05, 0, 0.62, 0, DK, 0, 0, 0.12); [-1, 1].forEach(function (q) { B(0.036, 0.09, 0.034, q * 0.056, 0.63, 0, ST, 0, 0, -q * 0.15); }); R(0.05, 0.018, 0, -0.05, 0, ST, 0); B(0.054, 0.12, 0.028, 0, 0.08, 0, 0xd8412f);
    } else if (w === 2) {   // 球棒：木紋環、球桿膠帶、底部圓頭
      C(0.057, 0.034, 0.42, 0, 0.5, 0, 0xc08a50, 0, 0, 18); S(0.057, 0, 0.71, 0, 0xc08a50, 1, 0.45, 1); C(0.034, 0.022, 0.26, 0, 0.17, 0, 0xb57f46, 0, 0, 16); [0.36, 0.42].forEach(function (y) { C(0.044 + (y - 0.36) * 0.06, 0.043 + (y - 0.36) * 0.06, 0.012, 0, y, 0, 0x7a4a26, 0, 0, 18); }); C(0.0265, 0.0255, 0.22, 0, 0.0, 0, 0x23272b); for (let k = 0; k < 7; k++) R(0.0258, 0.0035, 0, -0.09 + k * 0.03, 0, 0x3d444a, PI / 2 + 0.25); S(0.036, 0, -0.12, 0, 0xb57f46, 1, 0.5, 1);
    } else if (w === 3) {   // 平底鍋：鍋身、鍋沿、鉚釘、木柄
      C(0.2, 0.17, 0.055, 0, 0.56, 0, 0x33393f, PI / 2, 0, 26); C(0.178, 0.16, 0.02, 0, 0.56, 0.022, 0x1d2125, PI / 2, 0, 26); R(0.198, 0.009, 0, 0.56, 0.028, 0x6d767d, 0); B(0.05, 0.16, 0.018, 0, 0.32, 0, 0x8a9298); [0.29, 0.37].forEach(function (y) { S(0.011, 0, y, 0.012, 0xc8ced2); }); C(0.026, 0.02, 0.28, 0, 0.12, 0, 0x6b4226); C(0.028, 0.028, 0.02, 0, 0.26, 0, 0xb8912f); R(0.016, 0.005, 0, -0.03, 0, 0x8a9298, 0);
    } else if (w === 4) {   // 雨傘：收合的傘面有摺痕、彎勾木柄
      C(0.01, 0.01, 0.98, 0, 0.4, 0, ST, 0, 0, 8); for (let k = 0; k < 8; k++) { const an = k / 8 * PI * 2; P.push([new THREE.ConeGeometry(0.032, 0.58, 5), M4(Math.cos(an) * 0.03, 0.48, Math.sin(an) * 0.03, Math.sin(an) * 0.05, 0, -Math.cos(an) * 0.05), k % 2 ? 0xff7eb6 : 0xe85a9a]); } R(0.05, 0.01, 0, 0.36, 0, 0xffffff); C(0.005, 0.012, 0.1, 0, 0.88, 0, DK); C(0.018, 0.018, 0.2, 0, 0.0, 0, 0x8a5a30); P.push([new THREE.TorusGeometry(0.055, 0.018, 9, 16, PI), M4(0.055, -0.1, 0, PI, 0, 0), 0x8a5a30]);
    } else {                // 鹹魚：身體、魚鱗、魚鰭、魚尾、死魚眼、嘴
      S(0.1, 0, 0.44, 0, 0x9fb7c9, 1.05, 3.1, 0.5); S(0.085, 0.022, 0.44, 0, 0xdfe7ea, 0.95, 2.9, 0.52); [-1, 1].forEach(function (q) { P.push([new THREE.ConeGeometry(0.06, 0.17, 4), M4(q * 0.05, 0.06, 0, 0, 0, q * 2.6, 1, 1, 0.22), 0x6f889b]); S(0.02, 0.028, 0.65, q * 0.04, 0xffffff, 1, 1, 0.5); S(0.01, 0.028, 0.65, q * 0.05, 0x0a0c0e, 1, 1, 0.5); for (let r = 0; r < 4; r++) for (let k = 0; k < 2; k++) P.push([new THREE.TorusGeometry(0.02, 0.0035, 4, 8, PI), M4(-0.035 + k * 0.045 + (r % 2) * 0.02, 0.3 + r * 0.07, q * 0.047, 0, 0, PI), 0x7f98ab]); P.push([new THREE.TorusGeometry(0.03, 0.004, 5, 8, 1.4), M4(0.05, 0.6, q * 0.035, 0, 0, 1.8), 0x5f788b]); });
      P.push([new THREE.ConeGeometry(0.05, 0.2, 4), M4(-0.11, 0.46, 0, 0, 0, 1.1, 1, 1, 0.22), 0x6f889b]); C(0.036, 0.03, 0.12, 0, 0.13, 0, 0x8fa8ba); B(0.02, 0.012, 0.05, 0.06, 0.735, 0, 0xc86a6a);
    }
    wepGeo[w] = mergeGeos(P);
  }
  const g = new THREE.Group(); g.add(new THREE.Mesh(wepGeo[w], litMat({ vertexColors: true, shininess: 60, specular: 0x777777, emissive: 0x15171a }))); return g;
}
// 第一人稱握近戰武器的手：拳頭、手指、護腕、前臂（袖子用角色顏色）
function meleeHand() {
  const P = [], pm = view.players.get(myId), slv = CHAR_TINT[pm ? pm.c | 0 : 0] || CHAR_TINT[0], GL = 0x2c3138, KN = 0xe08a2a, S = function (r, x, y, z, sx, sy, sz, c) { P.push([new THREE.SphereGeometry(r, 14, 10), M4(x, y, z, 0, 0, 0, sx, sy, sz), c]); };
  S(0.05, 0.012, 0.02, 0.02, 0.95, 1.15, 0.95, GL); for (let k = 0; k < 4; k++) S(0.02, -0.004, 0.065 - k * 0.029, -0.034, 1.75, 0.75, 1, k % 2 ? GL : 0x3a4048); S(0.019, -0.034, 0.075, 0.005, 0.9, 1, 1.7, GL); S(0.022, 0.03, 0.03, 0.055, 0.9, 1.2, 0.5, KN);
  const d = new THREE.Vector3(0.34, -0.62, 0.72).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d), o = new THREE.Vector3(1, 1, 1), at = function (t) { return new THREE.Vector3(0.015, -0.01, 0.03).addScaledVector(d, t); };
  P.push([new THREE.CylinderGeometry(0.064, 0.042, 0.42, 14), new THREE.Matrix4().compose(at(0.28), q, o), slv], [new THREE.CylinderGeometry(0.052, 0.05, 0.04, 14), new THREE.Matrix4().compose(at(0.075), q, o), KN], [new THREE.CylinderGeometry(0.062, 0.062, 0.022, 14), new THREE.Matrix4().compose(at(0.22), q, o), new THREE.Color(slv).multiplyScalar(0.7).getHex()]);
  return new THREE.Mesh(mergeGeos(P), litMat({ vertexColors: true, shininess: 14, emissive: 0x15171a }));
}

// 別人看到的槍：同一組槍身模型。角色的正面是本地 +z，槍模型的槍口是 -z，所以外層多包一層轉 180 度
/** 第 i 把槍套上造型 k 的零件清單 */
function skinGun(i, k) { const gp = gunParts(i)[0], sk = GUN_SKIN[k | 0]; if (sk) gp.forEach(function (e) { for (const q in GM) if (e[2] === GM[q] && sk[q] != null) { e[2] = sk[q]; break; } }); return gp; }
function buildGunProp(i) {
  const gp = gunParts(i | 0), geo = mergeGeos(gp[0]); bevelGun(geo);
  geo.computeBoundingBox(); const c = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-c.x, -c.y, -c.z);
  const g = new THREE.Group(), body = new THREE.Mesh(geo, litMat({ vertexColors: true, shininess: 70, specular: 0x666666 }));
  const L0 = geo.boundingBox.max.z - geo.boundingBox.min.z, len = Math.max(0.34, Math.min(0.95, L0 * 1.35));   // 手槍約 34 公分、長槍最長 95 公分
  body.rotation.y = Math.PI; body.scale.setScalar(len / L0); g.add(body);
  g.userData.len = len; g.userData.h = (geo.boundingBox.max.y - geo.boundingBox.min.y) * len / L0; return g;
}
// 雙手持槍：動畫算完後，用兩段骨頭的 IK 把右手拉到握把、左手拉到槍身前段（短槍兩手都在握把）
const _ik = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), t: new THREE.Vector3(), d: new THREE.Vector3(), n: new THREE.Vector3(), e: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Quaternion(), p: new THREE.Quaternion() };
function boneAim(bone, from, to, dir) {   // 轉動 bone，讓 from→to 的方向變成 dir（世界座標）
  _ik.e.subVectors(to, from).normalize(); _ik.q.setFromUnitVectors(_ik.e, dir);
  bone.getWorldQuaternion(_ik.w); bone.parent.getWorldQuaternion(_ik.p);
  bone.quaternion.copy(_ik.p.invert().multiply(_ik.q).multiply(_ik.w)); bone.updateMatrixWorld(true);
}
function armIK(up, fore, hand, target, pole) {
  const k = _ik; up.getWorldPosition(k.a); fore.getWorldPosition(k.b); hand.getWorldPosition(k.c);
  const l1 = k.a.distanceTo(k.b), l2 = k.b.distanceTo(k.c); k.d.subVectors(target, k.a);
  const D = Math.min(k.d.length(), (l1 + l2) * 0.995); k.d.normalize();
  const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  k.n.copy(pole).addScaledVector(k.d, -pole.dot(k.d)).normalize();
  k.t.copy(k.d).multiplyScalar(x).addScaledVector(k.n, y).normalize(); boneAim(up, k.a, k.b, k.t);
  fore.getWorldPosition(k.b); hand.getWorldPosition(k.c); k.t.copy(k.a).addScaledVector(k.d, D).sub(k.b).normalize(); boneAim(fore, k.b, k.c, k.t);
}
const _gp = new THREE.Vector3(), _pole = new THREE.Vector3();
function holdGun(g, kick) {
  const gn = g.userData.gun, A = g.userData.arms; if (!gn) return;
  const len = gn.userData.len, long = len > 0.5;
  if (!A) { gn.rotation.x = -(kick || 0) * 0.35; return; }   // 簡易角色：槍固定在右手前方
  gn.position.set(-0.13, 1.33, (long ? 0.36 : 0.46) - (kick || 0) * 0.07); gn.rotation.x = -(kick || 0) * 0.2;
  g.updateMatrixWorld(true);
  _gp.set(0, -gn.userData.h * 0.25, long ? -len * 0.22 : -len * 0.25); gn.localToWorld(_gp);
  _pole.set(-0.7, -1, -0.2).transformDirection(g.matrixWorld); armIK(A[0], A[1], A[2], _gp, _pole);
  _gp.set(long ? 0.02 : 0.05, -gn.userData.h * 0.25, long ? len * 0.16 : -len * 0.2); gn.localToWorld(_gp);
  _pole.set(0.7, -1, -0.2).transformDirection(g.matrixWorld); armIK(A[3], A[4], A[5], _gp, _pole);
}
function buildAvatar(p) {
  const g = buildChar(p.c || 0, p.slot, p.h || 0, p.o || 0, p.pet || 0);
  const wg = buildWeapon(p.w || 0), hd = g.userData.hand || [0.37, 0.67, 0.3]; wg.position.set(hd[0], hd[1], hd[2]); wg.rotation.x = 0.5; wg.rotation.z = -0.4; g.add(wg);   // 握在右手上
  const gn = buildGunProp(p.gun | 0); gn.position.set(hd[0], hd[1] + 0.03, hd[2] + gn.userData.len * 0.25); g.add(gn); g.userData.gun = gn; wg.visible = false;   // 平常拿槍，揮近戰的那一下才換成近戰武器
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
  const c = cv.getContext('2d');
  c.font = 'bold 30px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,.85)'; c.strokeText(p.name, 128, 32);
  c.fillStyle = CSSCOL[p.slot % 4]; c.fillText(p.name, 128, 32);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
  label.scale.set(1.7, 0.42, 1); label.position.y = 2.3;
  const talk = part(new THREE.SphereGeometry(0.07, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, 2.62, 0); talk.visible = false;
  g.add(label, talk);
  g.userData.talk = talk; g.userData.weapon = wg; g.userData.label = label;
  scene.add(g);
  return g;
}

let viewW = -1;
function setViewWeapon(w) {
  if (w === viewW && pipe) return;
  if (pipe) camera.remove(pipe);
  pipe = buildWeapon(w); viewW = w; pipe.add(meleeHand());
  pipe.position.set(0.32, -0.34, -0.6); pipe.rotation.set(-0.5, 0, -0.25);
  camera.add(pipe);
  if (renderer) resize();
}
// 開槍（電腦 X 或滑鼠右鍵、手機「槍」）：實際命中由房主判定
let gunT = 0, gunMesh = null, gunHeld = false;
// 開火鍵：單擊射擊（近戰模式則揮砍）；切槍／近戰由旁邊的「切槍」鍵負責
let wpnMode = 'gun';
function gunPress() {
  if (wpnMode === 'melee') attack(); else shoot();
}
/* 射擊鍵（電腦 X、右鍵、手把 RT）：近戰狀態下會先自動切回槍再開槍，不用多按一次切槍 */
function fireInput() {
  if (!canControl()) return;
  if (wpnMode === 'melee') weaponPress();
  shoot();
}
// 連殺：自己擊倒怪物或玩家就 +1；15 秒沒有擊倒或死亡就歸零
function addKill() {
  ksN++; ksT = Date.now();
  if (ksN === 3) toast('連殺 3！「偵」無人機可用（看全圖敵人）');
  if (ksN === 6) toast('連殺 6！「空」空中掃射可用');
}
function useUav() { if (ksN >= 3 && uavT <= 0 && canControl()) { uavT = 15; fxChip('uav', 15); } }
function useAir() {
  if (ksN < 6 || airCdT > 0 || !canControl() || !me.alive) return;
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
  if (RR.Game.onAir) RR.Game.onAir(me.x + fx * 12, me.z + fz * 12);
  ksN -= 6; airCdT = 25; toast('呼叫空中掃射…');
}
function reloadPress() { if (canControl() && RR.Game.onReload) RR.Game.onReload(); }
function weaponPress() { if (canControl() && RR.Game.onGunSwitch) { if (wpnMode === 'melee') swapPress(); RR.Game.onGunSwitch(); } }
function swapPress() {
  wpnMode = wpnMode === 'gun' ? 'melee' : 'gun';
}
function shoot() {
  if (!canControl() || gunT > 0) return;
  if (me.riding) { toast('在推車上不能開槍'); return; }
  gunT = (W.GUNS[settings.gun | 0] || W.GUNS[0]).cd / (myEq(3) ? 1.2 : 1) / (myPet() === 7 ? 1.08 : 1);
  if (RR.Game.onShoot) RR.Game.onShoot(Math.round(me.yaw * 100) / 100);
}
let zoneMesh = null, outT = 0, poisonT = 0;
let lkSend = undefined, lkPos = null, lkIdx = -1, lockerMeshes = [];   // 櫃子：要送給房主的請求（-1＝出來）、躲在櫃子裡時的位置
function takeLk() { const v = lkSend; lkSend = undefined; return v; }
// 按「櫃」：靠近櫃子就進去（先在本機鎖定位置，房主回應若拒絕，下一次快照會讓你出來）；躲著再按一次就出來
function lockerPress() {
  if (!canControl() || !me.alive) return;
  if (me.inLk) { lkSend = -1; return; }
  let best = -1, bd = 1.8;
  (W.lockers || []).forEach(function (k, i) { const d = Math.hypot(k[0] - me.x, k[1] - me.z); if (d < bd) { bd = d; best = i; } });
  if (best < 0) { toast('靠近櫃子再按'); return; }
  lkSend = best; lkPos = [W.lockers[best][0], W.lockers[best][1]]; me.inLk = true; lkIdx = best;
  me.yaw = (W.lockers[best][2] || 0) + Math.PI; me.pitch = 0;   // 躲進去後面向櫃門，從門縫往外看
}
// 出來：在櫃子旁找一個沒被擋住的位置
function lkExitSpot() {
  const base = lkPos || [me.x, me.z], d = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let i = 0; i < d.length; i++) { const x = base[0] + d[i][0] * 1.1, z = base[1] + d[i][1] * 1.1; if (!W.blocked(x, z, 0.3) && !hitSolid(x, z, 0)) { me.x = x; me.z = z; return; } }
}
/* ---------- 天氣、災害、載具 ---------- */
let exitMesh = null;
let baseTip = false, baseLight = null, rain = null, quakeT = 0, vhQ = false, cartMesh = null, cartView = null, cartOne = null, cartTwo = null, cartHop = 0;
const rings = [];   // 落石警示圈
const WX_IC = ['', '<path d="M7 14a4 4 0 0 1 0-8 5 5 0 0 1 9.5-1.5A4.75 4.75 0 0 1 17 14zM8 17l-1 3M12 17l-1 3M16 17l-1 3"/>', '<path d="M4 7h16M6 11h14M3 15h15M7 19h12"/>', '<path d="M13 2L5 13h6l-1 9 8-12h-6z"/><path d="M3 21L21 3"/>', '<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7a2 2 0 1 1-2 2"/>'];
function applyWeather(w) {
  view.weather = w | 0;
  const b = baseLight; if (!b) return;
  const fogK = [1, 1.4, 1, 1.2, b.open ? 2.6 : 1.7][view.weather], lightK = [1, 0.8, 0.85, 0.32, 0.75][view.weather];
  // 濃霧（2）：能見度約 10～15 米（原本只有 1 米，前方完全看不到）；其他天氣依倍率加霧
  scene.fog.density = view.weather === 2 ? (b.open ? 0.07 : 0.11) : b.fog * fogK;
  const fc = view.weather === 4 ? (b.open ? 0xb58a5a : 0x3a2f28) : view.weather === 2 ? (b.open ? 0xc4ccd4 : 0x4a5258) : view.weather === 1 ? 0x6f7f90 : b.fogC;
  scene.fog.color.setHex(fc); scene.background.setHex(fc);
  if (skyDome) skyDome.visible = !view.weather;
  if (ambient) ambient.intensity = b.amb * lightK; if (hemi) hemi.intensity = b.hemi * lightK; if (sun) sun.intensity = b.sun * (view.weather ? 0.45 : 1);
  torchBase = view.weather === 3 ? Math.max(b.torch, 2.4) : b.torch;
  if (rain) { camera.remove(rain); rain.geometry.dispose(); rain.material.dispose(); rain = null; }
  if (view.weather === 1 || view.weather === 4) {
    const wet = view.weather === 1;
    if (wet) {   // 雨絲：每一滴是一條短斜線
      const n2 = 420, q = new Float32Array(n2 * 6);
      for (let i = 0; i < n2; i++) { const x = (Math.random() - 0.5) * 16, y = (Math.random() - 0.5) * 9, z = -0.8 - Math.random() * 13; q.set([x, y, z, x + 0.03, y + 0.34, z], i * 6); }
      const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(q, 3));
      rain = new THREE.LineSegments(g2, new THREE.LineBasicMaterial({ color: 0xcfe2f4, transparent: true, opacity: 0.38, fog: false }));
      camera.add(rain);
    }
    const n = wet ? 0 : 500, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 16; pos[i * 3 + 1] = (Math.random() - 0.5) * 9; pos[i * 3 + 2] = -Math.random() * 14; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (!wet) rain = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xd9b98a, size: 0.07, transparent: true, opacity: 0.75, fog: false }));
    if (!wet) camera.add(rain);
  }
  const chip = $('wx'); chip.innerHTML = view.weather ? '<svg viewBox="0 0 24 24" aria-hidden="true">' + WX_IC[view.weather] + '</svg>' : ''; chip.setAttribute('aria-label', W.WEATHERS[view.weather] || ''); chip.classList.toggle('hide', !view.weather);
}
/** 傳送陣：大圓環 + 柔和的光柱（上亮下淡）+ 一圈光點由上往下慢慢飄落，不再是幾條硬線。 */
function makePadFx() {
  const g = new THREE.Group(), col = 0x66e0ff;
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.4, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 64;
  { const bg = cv.getContext('2d'), gr = bg.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#000'); gr.addColorStop(1, '#fff'); bg.fillStyle = gr; bg.fillRect(0, 0, 4, 64); }
  const column = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.1, 9, 32, 1, true),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.2, alphaMap: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
  column.position.y = 4.5; g.add(column); g.userData.column = column;
  g.userData.motes = [];
  for (let i = 0; i < 14; i++) { const s = glowSprite(col, 0.32); g.add(s); g.userData.motes.push({ s: s, a: i * 2.4, o: i / 14 }); }
  g.userData.t = 0; scene.add(g); return g;
}
function tickPad(dt) {
  if (!padMesh) return;
  const ud = padMesh.userData; ud.t += dt;
  ud.column.material.opacity = 0.16 + 0.07 * Math.sin(ud.t * 2.2);   // 光柱呼吸
  ud.motes.forEach(function (m) {
    const ph = (ud.t * 0.18 + m.o) % 1, r = 1.25 + 0.5 * Math.sin(ph * Math.PI);   // 螺旋往下飄，慢慢變暗
    m.s.position.set(Math.cos(m.a + ud.t * 0.9) * r, 8.5 - ph * 8.5, Math.sin(m.a + ud.t * 0.9) * r);
    m.s.material.opacity = 0.9 * (1 - ph);
  });
}
function tickWeather(dt) {
  if (rain) {
    const a = rain.geometry.attributes.position, storm = view.weather === 4;
    const st = storm ? 1 : 2, vy = storm ? 2 : 15, vx = storm ? 9 : -1.3;   // 雨絲兩個端點要一起搬，否則會拉成長線
    for (let i = 0; i < a.count; i += st) {
      let y = a.getY(i) - vy * dt, x = a.getX(i) + vx * dt;
      if (y < -4.9) y += 9.5; if (x > 8) x -= 16; else if (x < -8) x += 16;
      a.setY(i, y); a.setX(i, x);
      if (st === 2) { a.setY(i + 1, y + 0.34); a.setX(i + 1, x + 0.03); }
    }
    a.needsUpdate = true;
    if (Math.random() < dt * 5) Sfx.noise(0.25, storm ? 0.035 : 0.022);
  }
  if (quakeT > 0) { quakeT -= dt; shakeT = Math.max(shakeT, 0.25); if (Math.random() < dt * 6) Sfx.tone(46 + Math.random() * 14, 0.3, 'sawtooth', 0.12, 34); }
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i]; r.t -= dt; const k = 1 + Math.sin(Date.now() / 90) * 0.12; r.mesh.scale.set(k, k, k); r.mesh.material.opacity = 0.45 + Math.sin(Date.now() / 90) * 0.25;
    if (r.t <= -0.3) { scene.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh.material.dispose(); rings.splice(i, 1); }
  }
}
function showBoom(x, z) {
  const m = part(new THREE.SphereGeometry(0.6, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffa24a, transparent: true, opacity: 0.9, fog: false }), x, 0.8, z);
  const rock = part(new THREE.DodecahedronGeometry(0.55, 0), litMat({ color: 0x5a4a40, emissive: 0x301808 }), x, 0.4, z);
  scene.add(m, rock);
  if (RR.Pfx) { const P = RR.Pfx; P.emit(x, 1, z, 0, 0, 0, 0xffe0a0, 6, 0.22); P.burst(x, 0.8, z, 30, 6.5, 5, [0xffb03a, 0xff6a1a, 0xfff0b0], 0.55, 0.9, { g: 8, drag: 1.2 }); P.burst(x, 0.9, z, 12, 2.2, 2.4, [0x2a2420, 0x4a4038, 0x6a5e52], 1.3, 1.8, { mix: 1, grow: 1.7, a: 0.8, drag: 1.5 }); muzzleFlashLight(new THREE.Vector3(x, 1.6, z), true, 0xffa040); }
  const t0 = Date.now(), id = setInterval(function () {
    const k = (Date.now() - t0) / 500; m.scale.setScalar(1 + k * 3.5); m.material.opacity = Math.max(0, 0.9 - k);
    if (k >= 1) { clearInterval(id); scene.remove(m); m.geometry.dispose(); m.material.dispose(); setTimeout(function () { scene.remove(rock); rock.geometry.dispose(); rock.material.dispose(); }, 8000); }
  }, 30);
  const d = Math.hypot(x - me.x, z - me.z);
  Sfx.noise(0.5, Math.max(0.05, 0.4 - d * 0.02)); Sfx.tone(90, 0.5, 'sawtooth', Math.max(0.03, 0.25 - d * 0.012), 40);
  if (d < 10) shakeT = Math.max(shakeT, 0.5 - d * 0.04);
}
// 推車：電動工程車。一人（短車、後面載貨）／雙人（加長、多一排座位）。車頭在 -z
function cartParts(two) {
  const P = [], G = [], PI = Math.PI, Y0 = 0xf2a71b, D = 0x23282e, S0 = 0xa8b2ba, SE = 0x39424c, L = two ? 0.42 : 0;   // L：雙人車車尾往後加長
  const B = function (w, h, d, x, y, z, c, rx, ry, rz) { P.push([new THREE.BoxGeometry(w, h, d), M4(x, y, z, rx, ry, rz), c]); }, C = function (r, h, x, y, z, c, rx, rz, n) { P.push([new THREE.CylinderGeometry(r, r, h, n || 14), M4(x, y, z, rx, 0, rz), c]); };
  B(0.82, 0.12, 1.5 + L, 0, 0.27, L / 2, D);                                              // 底盤
  B(0.78, 0.26, 0.46, 0, 0.45, -0.52, Y0); B(0.74, 0.05, 0.44, 0, 0.6, -0.5, Y0, 0.12); B(0.8, 0.12, 0.08, 0, 0.3, -0.79, D); B(0.44, 0.1, 0.02, 0, 0.45, -0.757, D); for (let k = -2; k < 3; k++) B(0.012, 0.09, 0.03, k * 0.08, 0.45, -0.762, S0);   // 車頭、保險桿、水箱罩
  [-1, 1].forEach(function (q) {
    C(0.075, 0.04, q * 0.3, 0.46, -0.76, D, PI / 2); G.push([new THREE.CylinderGeometry(0.058, 0.058, 0.02, 14), M4(q * 0.3, 0.46, -0.785, PI / 2), 0xfff3c0]);   // 大燈
    G.push([new THREE.BoxGeometry(0.1, 0.05, 0.02), M4(q * 0.32, 0.42, 0.765 + L), 0xff3b2a]);   // 尾燈
    B(0.05, 0.1, 0.62 + L, q * 0.4, 0.38, 0.02 + L / 2, Y0);                              // 側踏板
    [-0.5, 0.5 + L].forEach(function (z) { P.push([new THREE.TorusGeometry(0.25, 0.045, 8, 16, PI), M4(q * 0.42, 0.22, z, 0, PI / 2, 0, 1, 1, 2.2), Y0]); C(0.2, 0.15, q * 0.43, 0.2, z, 0x15181b, 0, PI / 2, 20); C(0.1, 0.16, q * 0.432, 0.2, z, S0, 0, PI / 2, 8); for (let k = 0; k < 10; k++) { const a = k / 10 * PI * 2; B(0.15, 0.035, 0.05, q * 0.43, 0.2 + Math.sin(a) * 0.2, z + Math.cos(a) * 0.2, 0x0c0e10, -a); } });
    C(0.022, 0.86, q * 0.36, 0.98, -0.28, D, -0.14); C(0.022, 0.84, q * 0.36, 0.98, 0.3 + L, D); C(0.02, 0.62 + L, q * 0.36, 1.4, 0.0 + L / 2, D, PI / 2);   // 防滾架
  });
  C(0.02, 0.72, 0, 1.4, -0.34, D, 0, PI / 2); C(0.02, 0.72, 0, 1.4, 0.3 + L, D, 0, PI / 2); B(0.78, 0.03, 0.66 + L, 0, 1.43, -0.01 + L / 2, Y0); G.push([new THREE.BoxGeometry(0.4, 0.05, 0.05), M4(0, 1.4, -0.39), 0xfff3c0]);   // 車頂與燈條
  B(0.7, 0.2, 0.05, 0, 0.7, -0.3, D, -0.25); C(0.018, 0.24, 0.16, 0.76, -0.2, S0, -0.9); P.push([new THREE.TorusGeometry(0.115, 0.018, 8, 20), M4(0.16, 0.84, -0.12, -0.6), 0x111417]);   // 儀表板、方向盤
  const seat = function (z) { B(0.7, 0.1, 0.28, 0, 0.5, z, SE); B(0.7, 0.34, 0.08, 0, 0.7, z + 0.15, SE, -0.12); }; seat(0.12); if (two) seat(0.54);
  B(0.8, 0.04, 0.44, 0, 0.4, 0.52 + L, S0); [-1, 1].forEach(function (q) { B(0.03, 0.16, 0.44, q * 0.39, 0.48, 0.52 + L, Y0); }); B(0.8, 0.16, 0.03, 0, 0.48, 0.74 + L, Y0); for (let k = -2; k < 3; k++) B(0.07, 0.165, 0.032, k * 0.16, 0.48, 0.742 + L, k % 2 ? Y0 : D, 0, 0, 0.5);   // 貨斗、警示斜紋
  B(0.28, 0.24, 0.28, -0.2, 0.54, 0.54 + L, 0x9a6b3a, 0, 0.12); B(0.29, 0.04, 0.29, -0.2, 0.56, 0.54 + L, 0xe6cf9e, 0, 0.12); C(0.1, 0.26, 0.2, 0.55, 0.52 + L, 0x3f7f5a);   // 車上的貨
  return { body: mergeGeos(P), glow: mergeGeos(G) };
}
function buildCart(two) {
  const g = new THREE.Group(), q = cartParts(two);
  g.add(new THREE.Mesh(q.body, litMat({ vertexColors: true, shininess: 55, emissive: 0x141414 })), new THREE.Mesh(q.glow, new THREE.MeshBasicMaterial({ vertexColors: true })));
  castAll(g); addShadow(g, two ? 1.1 : 0.9);
  g.scale.setScalar(1.6);   // 推車模型放大（底部仍貼地）
  return g;
}
// 圈圈叉叉桌：木桌、發光格線、上面擺著幾顆 O 和 X
function buildBoard() {
  const g = new THREE.Group(), P = [], G = [], PI = Math.PI, W0 = 0x8a5a30;
  P.push([new THREE.BoxGeometry(1.3, 0.09, 1.3), M4(0, 0.78, 0), W0], [new THREE.BoxGeometry(1.14, 0.03, 1.14), M4(0, 0.835, 0), 0x22303c]);
  [-1, 1].forEach(function (x) { [-1, 1].forEach(function (z) { P.push([new THREE.CylinderGeometry(0.05, 0.035, 0.74, 10), M4(x * 0.55, 0.37, z * 0.55), 0x5f3c1e]); }); P.push([new THREE.BoxGeometry(0.05, 0.05, 1.1), M4(x * 0.55, 0.22, 0), 0x5f3c1e], [new THREE.BoxGeometry(0.34, 0.06, 0.34), M4(x * 0.98, 0.46, 0), W0], [new THREE.CylinderGeometry(0.04, 0.06, 0.44, 8), M4(x * 0.98, 0.22, 0), 0x5f3c1e]); G.push([new THREE.BoxGeometry(0.025, 0.012, 1.04), M4(x * 0.175, 0.855, 0), 0xffd23a], [new THREE.BoxGeometry(1.04, 0.012, 0.025), M4(0, 0.855, x * 0.175), 0xffd23a]); });
  [[0, 0], [-1, 1], [1, 1]].forEach(function (q) { G.push([new THREE.TorusGeometry(0.095, 0.024, 8, 22), M4(q[0] * 0.35, 0.87, q[1] * 0.35, PI / 2), 0x4fd0ff]); });
  [[1, -1], [-1, -1], [0, 1]].forEach(function (q) { [-1, 1].forEach(function (d) { G.push([new THREE.BoxGeometry(0.25, 0.03, 0.045), M4(q[0] * 0.35, 0.87, q[1] * 0.35, 0, d * PI / 4), 0xff5a4a]); }); });
  g.add(new THREE.Mesh(mergeGeos(P), litMat({ vertexColors: true, shininess: 30 })), new THREE.Mesh(mergeGeos(G), new THREE.MeshBasicMaterial({ vertexColors: true })));
  castAll(g); addShadow(g, 0.8); return g;
}
// 死守：砲塔模型與射擊
const towerMeshes = [];
// 砲塔：三腳架底座、旋轉座、雙管機槍、彈藥箱、感測燈（砲口朝 +z）
function buildTower(lv) {
  lv = lv | 0;
  const g = new THREE.Group(), PI = Math.PI, P = [], Q = [], G = [], D = 0x2b3138, M = 0x59646f, Y0 = 0xf2a71b, S0 = 0xa9b3bb;
  P.push([new THREE.CylinderGeometry(0.34, 0.4, 0.12, 8), M4(0, 0.1, 0), D], [new THREE.CylinderGeometry(0.13, 0.2, 0.66, 12), M4(0, 0.48, 0), M], [new THREE.CylinderGeometry(0.24, 0.24, 0.1, 18), M4(0, 0.83, 0), Y0], [new THREE.CylinderGeometry(0.25, 0.25, 0.03, 18), M4(0, 0.77, 0), D]);
  for (let k = 0; k < 4; k++) { const a = k * PI / 2 + PI / 4, c = Math.cos(a), s0 = Math.sin(a); P.push([new THREE.BoxGeometry(0.12, 0.1, 0.5), M4(c * 0.42, 0.12, s0 * 0.42, 0, PI / 2 - a, 0), M], [new THREE.CylinderGeometry(0.1, 0.13, 0.06, 10), M4(c * 0.66, 0.03, s0 * 0.66), D], [new THREE.CylinderGeometry(0.028, 0.028, 0.5, 8), M4(c * 0.3, 0.36, s0 * 0.3, s0 * 0.7, 0, -c * 0.7), S0]); }
  Q.push([carHull([[-0.42, -0.16], [-0.38, 0.16], [0.1, 0.22], [0.3, 0.12], [0.34, -0.14]], 0.44, 0.05), M4(0, 0.04, 0), Y0], [new THREE.BoxGeometry(0.46, 0.05, 0.3), M4(0, 0.18, -0.16), D], [new THREE.BoxGeometry(0.2, 0.28, 0.3), M4(-0.34, 0.0, -0.08), 0x4c5a3c], [new THREE.BoxGeometry(0.21, 0.04, 0.31), M4(-0.34, 0.08, -0.08), Y0], [new THREE.CylinderGeometry(0.09, 0.09, 0.12, 14), M4(0.27, 0.02, 0, 0, 0, PI / 2), M]);
  for (let k = 0; k < 5; k++) Q.push([new THREE.BoxGeometry(0.045, 0.46, 0.05), M4(-0.18 + k * 0.09, 0.02, 0.352, 0, 0, 0.5, 1, 0.45, 0.4), k % 2 ? D : Y0]);
  [-1, 1].forEach(function (q) { Q.push([new THREE.CylinderGeometry(0.045, 0.05, 0.8, 14), M4(q * 0.11, 0.03, 0.68, PI / 2), D], [new THREE.CylinderGeometry(0.065, 0.065, 0.18, 14), M4(q * 0.11, 0.03, 1.02, PI / 2), M], [new THREE.CylinderGeometry(0.075, 0.075, 0.1, 14), M4(q * 0.11, 0.03, 0.4, PI / 2), S0]); for (let k = 0; k < 3; k++) Q.push([new THREE.TorusGeometry(0.056, 0.012, 6, 14), M4(q * 0.11, 0.03, 0.56 + k * 0.12), S0]); });
  Q.push([new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), M4(0.16, 0.36, -0.28), S0]); G.push([new THREE.SphereGeometry(0.035, 10, 8), M4(0.16, 0.53, -0.28), 0xff4a3a], [new THREE.BoxGeometry(0.2, 0.05, 0.03), M4(0, 0.16, 0.24, -0.5), 0x5fe3ff]);
  const BX = function (L, w, h, d, x, y, z, c, rx, ry, rz) { L.push([new THREE.BoxGeometry(w, h, d), M4(x, y, z, rx, ry, rz), c]); };
  if (lv >= 1) {   // 2 級：前護盾板、加粗砲管、側邊彈鼓
    [-1, 1].forEach(function (q) { BX(Q, 0.34, 0.62, 0.05, q * 0.36, 0.06, 0.4, 0x3f5f86, 0, q * 0.5, 0); BX(Q, 0.36, 0.05, 0.06, q * 0.36, 0.36, 0.4, Y0, 0, q * 0.5, 0); BX(Q, 0.07, 0.07, 0.02, q * 0.38, 0.16, 0.435, S0, 0, q * 0.5, 0); Q.push([new THREE.CylinderGeometry(0.075, 0.075, 0.34, 14), M4(q * 0.11, 0.03, 0.72, PI / 2), 0x3f5f86], [new THREE.CylinderGeometry(0.16, 0.16, 0.16, 16), M4(q * 0.44, 0.02, -0.12, 0, 0, PI / 2), 0x3f5f86]); });
    for (let k = 0; k < 6; k++) { const a = k * PI / 3; BX(P, 0.24, 0.22, 0.05, Math.sin(a) * 0.4, 0.26, Math.cos(a) * 0.4, k % 2 ? 0x3f5f86 : 0x4a6c96, -0.25, a, 0); }
  }
  if (lv >= 2) {   // 3 級：頂上兩具飛彈莢艙、藍色能量環
    [-1, 1].forEach(function (q) { BX(Q, 0.3, 0.26, 0.5, q * 0.3, 0.42, -0.08, 0x8a2f2a); BX(Q, 0.32, 0.05, 0.52, q * 0.3, 0.56, -0.08, D); for (let k = 0; k < 4; k++) { const x = q * 0.3 + (k % 2 ? 0.07 : -0.07), y = 0.36 + (k >> 1) * 0.12; Q.push([new THREE.CylinderGeometry(0.048, 0.048, 0.03, 12), M4(x, y, 0.18, PI / 2), D], [new THREE.ConeGeometry(0.036, 0.09, 10), M4(x, y, 0.21, PI / 2), 0xf4efe2]); } });
    G.push([new THREE.TorusGeometry(0.3, 0.022, 8, 28), M4(0, -0.24, 0, PI / 2), 0x5fe3ff], [new THREE.TorusGeometry(0.062, 0.014, 7, 16), M4(0.11, 0.03, 1.1), 0x5fe3ff], [new THREE.TorusGeometry(0.062, 0.014, 7, 16), M4(-0.11, 0.03, 1.1), 0x5fe3ff]);
  }
  const mat = litMat({ vertexColors: true, shininess: 60, emissive: 0x141414 }), head = new THREE.Group(); head.position.y = 1.08; head.add(new THREE.Mesh(mergeGeos(Q), mat), new THREE.Mesh(mergeGeos(G), new THREE.MeshBasicMaterial({ vertexColors: true })));
  g.add(new THREE.Mesh(mergeGeos(P), mat), head); g.userData.head = head; g.userData.lv = lv; if (lv) g.scale.setScalar(1 + lv * 0.08); castAll(g); addShadow(g, 0.75); return g;
}
function syncTowers(list) {
  list = list || [];
  for (let i = 0; i < Math.min(towerMeshes.length, list.length); i++) if (towerMeshes[i].userData.lv !== (list[i][2] | 0)) {   // 升級：換模型，砲口方向保留
    const o = towerMeshes[i], n = buildTower(list[i][2]); n.position.copy(o.position); n.userData.head.rotation.y = o.userData.head.rotation.y; scene.remove(o); scene.add(n); towerMeshes[i] = n;
  }
  while (towerMeshes.length > list.length) dropObj(towerMeshes.pop());
  for (let i = towerMeshes.length; i < list.length; i++) {
    const g = buildTower(list[i][2]);
    g.position.set(list[i][0], 0, list[i][1]); scene.add(g); towerMeshes.push(g);
  }
}
// 砲塔鍵：直接顯示價格；站在砲塔旁變成升級箭頭。買不起或滿級時變暗
let towerKey = '';
function towerBtn(money, list) {
  const q = W.towerPlan((list || []).map(function (t) { return { x: t[0], z: t[1], lv: t[2] }; }), me.x, me.z), txt = q.why ? (q.why === 'top' ? '★★★' : '6/6') : (q.up >= 0 ? '▲' : '') + '$' + q.cost, off = !!q.why || money < q.cost, k = txt + off;
  if (k === towerKey) return;
  towerKey = k; const b = $('tower'); b.dataset.p = txt; b.classList.toggle('off', off); b.classList.toggle('up', !off && q.up >= 0);
}
function showTowerShot(e) {
  const tm = towerMeshes.find(function (t) { return Math.hypot(t.position.x - e.x, t.position.z - e.z) < 0.5; });
  if (tm) tm.userData.head.rotation.y = Math.atan2(e.hx - e.x, e.hz - e.z);
  showShot({ id: null, x: e.x, z: e.z, hx: e.hx, hz: e.hz, mi: e.mi, ty: 1.1 });
}
/* ---------- 槍：第一人稱模型、開槍特效 ---------- */
const GM = { dark: 0x2a2e33, steel: 0x50565e, poly: 0x1c1f23, wood: 0x7a4b28, brass: 0xc9a24a, glass: 0x3a7fa8, green: 0x3e4a32 };
const B = function (w, h, d, x, y, z, c, rx, ry, rz) { return [new THREE.BoxGeometry(w, h, d), M4(x, y, z, rx, ry, rz), c]; };
const C = function (r, l, x, y, z, c, r2, seg) { return [new THREE.CylinderGeometry(r2 == null ? r : r2, r, l, seg || 12), M4(x, y, z, Math.PI / 2, 0, 0), c]; };
// 每把槍都是一個合成的網格（一次繪製），muzzle＝槍口位置（相機座標）
const gunFix = {};
/** 槍的零件；有些槍的槍管和槍身中間有空隙（看起來像浮在空中），這裡自動補一段鋼管接起來 */
function gunParts(i) {
  const r = gunPartsRaw(i), list = r[0];
  if (!gunFix[i]) {
    const iv = list.map(function (e) { const b = new THREE.Box3().setFromBufferAttribute((e[0].index ? e[0].toNonIndexed() : e[0].clone()).applyMatrix4(e[1]).attributes.position); return [b.min.z, b.max.z, (b.min.y + b.max.y) / 2, (b.max.y - b.min.y) / 2]; }).sort(function (a, b) { return a[0] - b[0]; });
    const fx = []; let end = iv[0][1], cur = iv[0];
    iv.slice(1).forEach(function (v) { if (v[0] - end > 0.003) fx.push([end - 0.01, v[0] + 0.02, cur[2], Math.min(0.02, Math.max(0.009, cur[3] * 0.9))]); if (v[1] > end) { end = v[1]; cur = v; } });
    gunFix[i] = fx;
  }
  gunFix[i].forEach(function (f) { list.push([new THREE.CylinderGeometry(f[3], f[3], f[1] - f[0], 12), M4(0, f[2], (f[0] + f[1]) / 2, Math.PI / 2), GM.steel]); });
  return r;
}
function gunPartsRaw(i) {
  const p = [];
  if (i === 1) {   // 霰彈槍：長槍管、管狀彈倉、木製護木與槍托
    p.push(B(0.05, 0.07, 0.2, 0, 0, 0.02, GM.dark), C(0.014, 0.5, 0, 0.018, -0.32, GM.steel), C(0.012, 0.38, 0, -0.016, -0.26, GM.dark),
      C(0.024, 0.15, 0, -0.016, -0.2, GM.wood), B(0.042, 0.075, 0.24, 0, -0.03, 0.2, GM.wood, 0.18), B(0.035, 0.09, 0.045, 0, -0.07, 0.08, GM.wood, 0.35),
      B(0.006, 0.012, 0.008, 0, 0.034, -0.56, GM.brass), B(0.012, 0.018, 0.05, 0, -0.045, 0.03, GM.dark));
    return [p, [0, 0.018, -0.58]];
  }
  if (i === 2) {   // 步槍：機匣、護木、彎彈匣、槍托、紅點瞄具
    p.push(B(0.05, 0.065, 0.26, 0, 0, 0, GM.dark), B(0.056, 0.056, 0.2, 0, -0.004, -0.22, GM.poly), C(0.008, 0.16, 0, 0.004, -0.4, GM.steel), C(0.014, 0.04, 0, 0.004, -0.48, GM.dark),
      B(0.03, 0.09, 0.05, 0, -0.07, -0.04, GM.dark, -0.2), B(0.03, 0.06, 0.05, 0, -0.13, -0.06, GM.dark, -0.45),
      B(0.035, 0.09, 0.045, 0, -0.07, 0.08, GM.poly, 0.3), B(0.04, 0.07, 0.2, 0, -0.02, 0.22, GM.poly), B(0.045, 0.085, 0.04, 0, -0.025, 0.33, GM.poly),
      B(0.03, 0.012, 0.2, 0, 0.038, -0.02, GM.steel), B(0.03, 0.035, 0.05, 0, 0.06, -0.02, GM.poly), C(0.011, 0.012, 0, 0.062, -0.047, GM.glass));
    return [p, [0, 0.004, -0.5]];
  }
  if (i === 3) {   // 衝鋒槍：短小、長直彈匣、前握把、折疊槍托
    p.push(B(0.048, 0.065, 0.2, 0, 0, 0, GM.dark), C(0.01, 0.1, 0, 0.008, -0.15, GM.steel), C(0.016, 0.05, 0, 0.008, -0.2, GM.dark),
      B(0.028, 0.17, 0.04, 0, -0.11, -0.05, GM.dark, -0.08), B(0.03, 0.08, 0.035, 0, -0.07, -0.13, GM.poly, -0.2), B(0.033, 0.085, 0.04, 0, -0.07, 0.06, GM.poly, 0.3),
      B(0.008, 0.008, 0.18, 0.018, -0.005, 0.18, GM.steel), B(0.008, 0.008, 0.18, -0.018, -0.005, 0.18, GM.steel), B(0.045, 0.05, 0.012, 0, -0.01, 0.27, GM.steel),
      B(0.006, 0.016, 0.006, 0, 0.042, -0.08, GM.steel), B(0.02, 0.012, 0.012, 0, 0.04, 0.07, GM.steel));
    return [p, [0, 0.008, -0.23]];
  }
  if (i === 4) {   // 狙擊槍：長槍管＋制退器、瞄準鏡、槍機拉柄、迷彩綠槍托、腳架
    p.push(B(0.05, 0.06, 0.3, 0, 0, 0, GM.dark), C(0.011, 0.55, 0, 0.006, -0.42, GM.dark), B(0.03, 0.03, 0.06, 0, 0.006, -0.71, GM.steel),
      C(0.022, 0.28, 0, 0.065, -0.02, GM.poly), C(0.03, 0.06, 0, 0.065, -0.17, GM.poly, 0.022), C(0.027, 0.05, 0, 0.065, 0.13, GM.poly, 0.022), C(0.022, 0.004, 0, 0.065, -0.2, GM.glass), C(0.019, 0.004, 0, 0.065, 0.155, GM.glass),
      B(0.01, 0.025, 0.02, 0, 0.04, -0.08, GM.steel), B(0.01, 0.025, 0.02, 0, 0.04, 0.06, GM.steel), C(0.006, 0.05, 0.03, 0.01, 0.06, GM.steel), [new THREE.SphereGeometry(0.01, 8, 6), M4(0.055, 0.01, 0.06), GM.steel],
      B(0.045, 0.09, 0.26, 0, -0.035, 0.24, GM.green, 0.1), B(0.04, 0.05, 0.12, 0, -0.03, -0.2, GM.green), B(0.035, 0.09, 0.045, 0, -0.08, 0.1, GM.green, 0.35),
      B(0.006, 0.1, 0.006, 0.012, -0.05, -0.3, GM.steel, 1.2), B(0.006, 0.1, 0.006, -0.012, -0.05, -0.3, GM.steel, 1.2), B(0.028, 0.05, 0.05, 0, -0.06, 0.0, GM.dark));
    return [p, [0, 0.006, -0.75]];
  }
  // 以下是 W.GUNS 第 5 種起的各槍造型（索引對應 sim.js 的 GUNS）
  if (i === 5) {   // 破甲重狙：粗重槍管、大型消音器、瞄準鏡、綠色機身
    p.push(B(0.06, 0.08, 0.3, 0, 0, 0, GM.dark), C(0.016, 0.7, 0, 0.005, -0.5, GM.steel), C(0.026, 0.09, 0, 0.005, -0.85, GM.dark),
      B(0.05, 0.06, 0.16, 0, 0, 0.2, GM.green), C(0.024, 0.2, 0, 0.07, -0.05, GM.dark), B(0.03, 0.08, 0.06, 0, -0.08, 0.04, GM.poly));
    return [p, [0, 0.005, -0.9]];
  }
  if (i === 6) {   // 機關槍：方形機匣、綠色彈箱、長槍管、提把
    p.push(B(0.07, 0.09, 0.36, 0, 0, 0, GM.dark), C(0.013, 0.4, 0, 0, -0.46, GM.steel), B(0.06, 0.1, 0.12, 0, -0.09, 0.02, GM.green),
      B(0.02, 0.04, 0.12, 0, 0.07, 0.05, GM.steel), B(0.035, 0.07, 0.12, 0, -0.04, 0.22, GM.poly));
    return [p, [0, 0, -0.68]];
  }
  if (i === 7) {   // 弓弩：木製槍身、左右弓臂、導軌、握把
    p.push(B(0.03, 0.04, 0.45, 0, 0, 0, GM.wood), B(0.25, 0.02, 0.02, -0.12, 0, -0.22, GM.dark, 0, 0.45, 0), B(0.25, 0.02, 0.02, 0.12, 0, -0.22, GM.dark, 0, -0.45, 0),
      B(0.01, 0.01, 0.3, 0, 0.03, -0.05, GM.steel), B(0.035, 0.09, 0.05, 0, -0.07, 0.1, GM.wood, 0.2));
    return [p, [0, 0.01, -0.25]];
  }
  if (i === 8) {   // 三連發：三根並排的槍管（三角排列）
    p.push(B(0.07, 0.07, 0.2, 0, 0, 0, GM.dark), C(0.011, 0.34, -0.022, 0, -0.3, GM.steel), C(0.011, 0.34, 0.022, 0, -0.3, GM.steel), C(0.011, 0.34, 0, 0.024, -0.3, GM.steel),
      B(0.035, 0.1, 0.05, 0, -0.09, 0.07, GM.poly, 0.2));
    return [p, [0, 0.008, -0.48]];
  }
  if (i === 9) {   // 雙管霰彈：兩根短槍管、木製槍托
    p.push(B(0.07, 0.06, 0.16, 0, 0, 0, GM.wood), C(0.014, 0.32, -0.02, 0.01, -0.26, GM.steel), C(0.014, 0.32, 0.02, 0.01, -0.26, GM.steel),
      B(0.035, 0.09, 0.05, 0, -0.07, 0.1, GM.wood, 0.25));
    return [p, [0, 0.01, -0.43]];
  }
  if (i === 10) {   // 迷你衝鋒：小機匣、頂上圓形彈鼓、短槍管
    p.push(B(0.06, 0.07, 0.16, 0, 0, 0, GM.dark), C(0.012, 0.1, 0, 0, -0.2, GM.steel), C(0.04, 0.1, 0, 0.06, 0, GM.poly), B(0.03, 0.05, 0.12, 0, -0.01, 0.14, GM.poly));
    return [p, [0, 0, -0.28]];
  }
  if (i === 11) {   // 重機槍：寬大機身、側邊彈箱、兩腳架、長槍管
    p.push(B(0.09, 0.1, 0.34, 0, 0, 0, GM.green), C(0.015, 0.5, 0, 0, -0.5, GM.dark), B(0.14, 0.1, 0.12, 0.09, -0.01, 0, GM.steel),
      B(0.01, 0.12, 0.01, -0.03, -0.11, -0.42, GM.steel, 0, 0, 0.25), B(0.01, 0.12, 0.01, 0.03, -0.11, -0.42, GM.steel, 0, 0, -0.25));
    return [p, [0, 0, -0.76]];
  }
  if (i === 12) {   // 雷射槍：流線機身、藍色發射口
    p.push(B(0.06, 0.07, 0.26, 0, 0, 0, GM.poly), B(0.04, 0.04, 0.2, 0, 0.05, 0, GM.glass), C(0.02, 0.08, 0, 0, -0.2, GM.glass), C(0.03, 0.05, 0, 0, -0.22, GM.steel),
      B(0.035, 0.09, 0.05, 0, -0.08, 0.08, GM.poly, 0.2));
    return [p, [0, 0, -0.27]];
  }
  if (i === 13) {   // 燃燒槍：背上的燃料桶、短寬噴嘴
    p.push(B(0.05, 0.06, 0.2, 0, 0, 0, GM.dark), C(0.04, 0.28, -0.06, 0.02, 0.1, GM.steel), C(0.02, 0.14, 0, 0, -0.2, GM.steel));
    return [p, [0, 0, -0.29]];
  }
  if (i === 14) {   // 魔法杖：木杖、頂端發光水晶球
    p.push(C(0.014, 0.6, 0, 0, -0.15, GM.wood), B(0.03, 0.09, 0.05, 0, -0.07, 0.1, GM.wood, 0.2), [new THREE.SphereGeometry(0.035, 12, 10), M4(0, 0, -0.5), GM.glass]);
    return [p, [0, 0, -0.52]];
  }
  if (i === 15) {   // 旋風巨炮：粗砲管、前方護盾板
    p.push(C(0.05, 0.55, 0, 0, -0.2, GM.green), C(0.06, 0.06, 0, 0, -0.48, GM.dark), B(0.12, 0.16, 0.02, 0, 0, 0.12, GM.steel), B(0.03, 0.09, 0.05, 0, -0.09, 0.12, GM.poly, 0.2));
    return [p, [0, 0, -0.51]];
  }
  if (i === 16) {   // 赤焰雙管：紅色機身、橘色雙角、長槍管
    p.push(B(0.06, 0.08, 0.22, 0, 0, 0, 0x7a1d12), B(0.045, 0.045, 0.12, 0, 0, -0.16, 0x9a2a18), C(0.012, 0.01, -0.03, 0.02, -0.22, 0xffe066), C(0.012, 0.01, 0.03, 0.02, -0.22, 0xffe066), C(0.018, 0.12, -0.035, 0.06, 0.02, 0xffb040, 0), C(0.018, 0.12, 0.035, 0.06, 0.02, 0xffb040, 0), C(0.014, 0.22, 0, 0, -0.2, GM.steel),
      B(0.035, 0.09, 0.05, 0, -0.07, 0.1, 0x7a1d12, 0.2));
    return [p, [0, 0, -0.33]];
  }
  if (i === 17) {   // 遊騎兵步槍：提把式機匣、彎彈匣、折疊槍托
    p.push(B(0.05, 0.06, 0.3, 0, 0, 0, GM.dark), B(0.03, 0.02, 0.2, 0, 0.04, 0, GM.poly), B(0.03, 0.09, 0.035, 0, -0.09, 0.02, GM.poly, 0.1), B(0.04, 0.07, 0.2, 0, -0.01, 0.24, GM.poly), C(0.009, 0.2, 0, 0, -0.35, GM.steel));
    return [p, [0, 0, -0.46]];
  }
  if (i === 18) {   // 冰紅茶：圓罐造型、藍色罐身、噴嘴
    p.push(C(0.05, 0.2, 0, 0, 0, 0x3fa9e0), C(0.035, 0.03, 0, 0, -0.11, GM.steel), C(0.012, 0.06, 0, 0, -0.15, GM.steel), B(0.04, 0.1, 0.05, 0, -0.1, 0.08, GM.poly, 0.2));
    return [p, [0, 0, -0.18]];
  }
  if (i === 19) {   // 水槍：玩具手槍外型、透明水箱、粉色噴嘴
    p.push(B(0.04, 0.05, 0.14, 0, 0.02, 0, 0x3fd0ff), B(0.05, 0.12, 0.06, 0, 0.09, 0.03, 0xdffaff), B(0.03, 0.08, 0.05, 0, -0.06, 0.05, 0x3fd0ff, 0.25), C(0.01, 0.08, 0, 0.02, -0.14, 0xff5a8a));
    return [p, [0, 0.02, -0.2]];
  }
  if (i === 20) {   // 魚槍：深藍槍身、長矛、捲線輪
    p.push(B(0.05, 0.05, 0.24, 0, 0, 0, 0x2a6ab0), C(0.008, 0.5, 0, 0, -0.45, GM.steel), B(0.03, 0.02, 0.1, 0, 0.04, 0.1, 0x2a6ab0), C(0.025, 0.04, 0, 0.05, 0.06, GM.brass));
    return [p, [0, 0, -0.7]];
  }
  if (i === 21) {   // 貓咪槍：橘色貓頭、貓耳、綠色眼睛
    p.push(B(0.06, 0.06, 0.2, 0, 0, 0, 0xffb347), B(0.02, 0.04, 0.02, -0.03, 0.05, -0.08, 0xffb347, 0, 0, 0.2), B(0.02, 0.04, 0.02, 0.03, 0.05, -0.08, 0xffb347, 0, 0, -0.2), C(0.012, 0.2, 0, 0, -0.25, GM.dark), C(0.008, 0.01, -0.02, 0.01, -0.1, GM.green), C(0.008, 0.01, 0.02, 0.01, -0.1, GM.green));
    return [p, [0, 0, -0.36]];
  }
  if (i === 23) {   // 大蔥槍：白色蔥白、綠色蔥葉，像一根大蔥
    p.push(C(0.03, 0.22, 0, 0, -0.02, 0xf4f8ef), C(0.024, 0.32, 0, 0, -0.3, 0x3c9a3a), C(0.02, 0.1, 0, 0, -0.52, 0x2f7d2b, 0.005), B(0.035, 0.09, 0.05, 0, -0.07, 0.1, GM.poly, 0.2));
    return [p, [0, 0, -0.6]];
  }
  if (i === 22) {   // 狗狗槍：棕色狗頭、垂耳、黑色鼻頭
    p.push(B(0.06, 0.06, 0.2, 0, 0, 0, 0xc98a4b), B(0.03, 0.06, 0.02, -0.04, -0.02, -0.04, 0x6b3f1f), B(0.03, 0.06, 0.02, 0.04, -0.02, -0.04, 0x6b3f1f), C(0.012, 0.2, 0, 0, -0.25, GM.dark));
    return [p, [0, 0, -0.36]];
  }
  // 手槍：滑套（後方防滑紋）、槍身、前後準星、斜握把、扳機護弓
  p.push(B(0.044, 0.048, 0.2, 0, 0.022, 0, GM.dark), B(0.04, 0.03, 0.17, 0, -0.016, 0.005, GM.poly), C(0.009, 0.02, 0, 0.022, -0.105, GM.steel),
    B(0.006, 0.01, 0.008, 0, 0.051, -0.09, GM.steel), B(0.02, 0.01, 0.008, 0, 0.051, 0.09, GM.steel),
    B(0.038, 0.115, 0.05, 0, -0.075, 0.07, GM.poly, 0.26), B(0.04, 0.012, 0.055, 0, -0.13, 0.085, GM.dark, 0.26),
    B(0.008, 0.006, 0.05, 0, -0.04, -0.01, GM.poly), B(0.008, 0.03, 0.006, 0, -0.03, -0.035, GM.poly), B(0.004, 0.02, 0.006, 0, -0.03, 0.005, GM.steel, 0.3));
  for (let k = 0; k < 5; k++) p.push(B(0.046, 0.04, 0.003, 0, 0.022, 0.06 + k * 0.009, 0x1a1d20));
  return [p, [0, 0.022, -0.115]];
}
let flashTex = null, puffTex = null;
function radialTex(stops, size) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size || 64; const g = cv.getContext('2d'), r = cv.width / 2;
  const gr = g.createRadialGradient(r, r, 0, r, r, r); stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); }); g.fillStyle = gr; g.fillRect(0, 0, cv.width, cv.width);
  return new THREE.CanvasTexture(cv);
}
// 槍口火光：星形，加亮混色
function getFlashTex() {
  if (flashTex) return flashTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(0.25, 'rgba(255,210,120,.9)'); gr.addColorStop(1, 'rgba(255,120,30,0)');
  g.fillStyle = gr; g.beginPath();
  for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, rr = k % 2 ? 9 : 31; g.lineTo(32 + Math.cos(a) * rr, 32 + Math.sin(a) * rr); }
  g.fill(); flashTex = new THREE.CanvasTexture(cv); return flashTex;
}
function getPuffTex() {
  if (puffTex) return puffTex;
  // 煙：柔邊灰色雲團。直接寫像素（RGB 固定白、只算透明度），不用 canvas 半透明繪圖：
  // iPhone 上 canvas 的低透明度像素會被預乘成彩色雜點
  const N = 64, data = new Uint8Array(N * N * 4), blobs = [];
  let sd = 7; const rr = function () { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let k = 0; k < 9; k++) blobs.push([0.5 + (rr() - 0.5) * 0.4, 0.5 + (rr() - 0.5) * 0.4, 0.16 + rr() * 0.14]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / N, v = (y + 0.5) / N; let a = 0;
    blobs.forEach(function (b) { const d = Math.hypot(u - b[0], v - b[1]) / b[2]; if (d < 1) a += (1 - d * d) * 0.5; });
    const edge = Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) / 0.5);
    a = Math.min(1, a) * Math.min(1, edge * 2.2);
    const o = (y * N + x) * 4; data[o] = data[o + 1] = data[o + 2] = 255; data[o + 3] = Math.round(a * 255);
  }
  puffTex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat); puffTex.magFilter = puffTex.minFilter = THREE.LinearFilter; puffTex.needsUpdate = true;
  return puffTex;
}
// 槍枝造型：替換配色（原廠、沙漠迷彩、叢林迷彩、黃金、黑金、霓虹粉、寒冰）
const GUN_SKIN = [null,
  { dark: 0x9c845e, poly: 0xb79c72, steel: 0x6b5a40, green: 0xa8915f, wood: 0x8a6a40 },
  { dark: 0x3f4f2e, poly: 0x556b3a, steel: 0x3a3f33, green: 0x4a5e33, wood: 0x5a4a2a },
  { dark: 0xd4ad52, poly: 0xb38a2e, steel: 0xf0d27a, green: 0xb38a2e, wood: 0x8a5a20, shine: 1 },
  { dark: 0x111214, poly: 0x18191c, steel: 0xc9a24a, green: 0x111214, wood: 0x1e1a16, shine: 1 },
  { dark: 0xe0559f, poly: 0x2a1630, steel: 0x7ad8ff, green: 0xe0559f, wood: 0x6a2a5a, glow: 0x3a0a28 },
  { dark: 0xc4e6f4, poly: 0x7fb6d6, steel: 0xffffff, green: 0x9fd0e8, wood: 0x9fd0e8, shine: 1 },
  // 第二輪槍枝：極地迷彩、熔岩裂紋、全息、鈦合金、暗夜霓虹
  { dark: 0xc9d3d8, poly: 0xe8eef2, steel: 0x9aa6ad, green: 0xbfcbd1, wood: 0x7d8c94 },
  { dark: 0x1a1412, poly: 0x2e1a14, steel: 0x3b2a22, green: 0xff5a2a, wood: 0x4a1e10, glow: 0x3a0a08 },
  { dark: 0x7fd6ff, poly: 0xc89cff, steel: 0xe8f7ff, green: 0x9dffe1, wood: 0xffc6f0, shine: 1 },
  { dark: 0x4a5058, poly: 0x6a7078, steel: 0xb8c0c8, green: 0x8a9099, wood: 0x2c3036, shine: 1 },
  { dark: 0x0c0f16, poly: 0x151b26, steel: 0x1f2736, green: 0x2de0ff, wood: 0x0a0d12, glow: 0x0a2a3a }];
for (let k = 0; k < W.GEN_N; k++) { FX_COL.push(W.genFxCol(k)); GUN_SKIN.push(W.genGunSkin(k)); }   // 抽獎機新造型
// 槍身立體感：不用貼圖，改依法線調整頂點色——頂面較亮、底面較暗、側面有反光，避免像貼紙一樣平
function bevelGun(geo) {
  const nor = geo.attributes.normal.array, col = geo.attributes.color.array;
  for (let k = 0; k < nor.length / 3; k++) {
    const nx = nor[k * 3], ny = nor[k * 3 + 1];
    const f = 0.7 + 0.3 * Math.max(0, ny) + (ny > 0.9 ? 0.08 : 0) - (ny < -0.5 ? 0.15 : 0) + 0.08 * Math.abs(nx);
    col[k * 3] *= f; col[k * 3 + 1] *= f; col[k * 3 + 2] *= f;
  }
  geo.attributes.color.needsUpdate = true;
}
// 第一人稱的雙手：右手握槍把、長槍再加左手托護木；袖子用角色的顏色
function gunHands(list, muz) {
  const P = [], bx = list.map(function (e) { const g = e[0].clone().applyMatrix4(e[1]); g.computeBoundingBox(); return g.boundingBox; });
  // 槍把＝扳機後方、往下長的零件裡最高的那一個
  let grip = null; bx.forEach(function (b) { const h = b.max.y - b.min.y, cz = (b.min.z + b.max.z) / 2; if (cz > -0.03 && b.min.y < -0.05 && b.max.z - b.min.z < 0.14 && h > 0.05 && (!grip || h > grip.max.y - grip.min.y)) grip = b; });
  if (!grip) grip = new THREE.Box3(new THREE.Vector3(-0.02, -0.11, 0.05), new THREE.Vector3(0.02, -0.02, 0.1));
  const pm = view.players.get(myId), slv = CHAR_TINT[pm ? pm.c | 0 : 0] || CHAR_TINT[0], gz = (grip.min.z + grip.max.z) / 2, gy = grip.min.y + (grip.max.y - grip.min.y) * 0.5, GL = 0x2c3138, KN = 0xe08a2a;
  const S = function (r, x, y, z, sx, sy, sz, c) { P.push([new THREE.SphereGeometry(r, 14, 10), M4(x, y, z, 0, 0, 0, sx, sy, sz), c]); };
  const arm = function (x1, y1, z1, x2, y2, z2) {
    const d = new THREE.Vector3(x2 - x1, y2 - y1, z2 - z1), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const at = function (t) { return new THREE.Vector3(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, z1 + (z2 - z1) * t); }, one = new THREE.Vector3(1, 1, 1), put = function (r1, r2, h, t, c) { P.push([new THREE.CylinderGeometry(r2, r1, h, 14), new THREE.Matrix4().compose(at(t), q, one), c]); };
    put(0.034, 0.05, l * 0.86, 0.57, slv); put(0.042, 0.042, 0.035, 0.12, KN); put(0.05, 0.05, 0.02, 0.4, new THREE.Color(slv).multiplyScalar(0.7).getHex());
  };
  // 握把手：手掌＋四根手指＋拇指
  S(0.042, 0, gy, gz + 0.018, 0.95, 1.15, 0.85, GL); for (let k = 0; k < 4; k++) S(0.0165, -0.012, gy + 0.03 - k * 0.021, gz - 0.026, 1.9, 0.75, 1.1, k ? GL : 0x3a4048); S(0.016, 0.03, gy + 0.045, gz - 0.005, 0.8, 0.8, 2.1, GL); S(0.02, 0, gy + 0.016, gz + 0.05, 1.15, 0.6, 0.35, KN);
  arm(0, gy - 0.02, gz + 0.045, -0.13, gy - 0.26, gz + 0.36);
  if (muz[2] < -0.34) {   // 長槍：另一隻手托在前面
    const z = Math.max(-0.3, muz[2] * 0.5); let low = 9; bx.forEach(function (b) { if (b.min.z < z + 0.02 && b.max.z > z - 0.02) low = Math.min(low, b.min.y); }); if (low > 1) low = -0.03; low = Math.max(low, -0.09);
    S(0.04, 0.004, low - 0.018, z, 1.05, 0.75, 1.25, GL); for (let k = 0; k < 4; k++) S(0.015, -0.032, low + 0.004, z - 0.034 + k * 0.022, 0.8, 1.7, 0.75, GL); S(0.016, 0.036, low + 0.008, z + 0.005, 0.8, 1.5, 1.1, GL); S(0.026, 0.01, low - 0.04, z, 1.1, 0.5, 1.1, KN);
    arm(0.01, low - 0.035, z + 0.02, 0.24, low - 0.27, z + 0.4);
  }
  return new THREE.Mesh(mergeGeos(P), litMat({ vertexColors: true, shininess: 14, emissive: 0x15171a }));
}
function buildGunView(i) {
  if (gunMesh) { camera.remove(gunMesh); gunMesh.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
  const gp = gunParts(i | 0), sk = GUN_SKIN[settings.gunSkin | 0];
  if (sk) gp[0].forEach(function (e) { for (const k in GM) if (e[2] === GM[k] && sk[k] != null) { e[2] = sk[k]; break; } });
  gunMesh = new THREE.Group();
  const bodyGeo = mergeGeos(gp[0]); bevelGun(bodyGeo);
  const body = new THREE.Mesh(bodyGeo, litMat({ vertexColors: true, shininess: sk && sk.shine ? 120 : 70, specular: sk && sk.shine ? 0xbbbbbb : 0x8a8a8a, emissive: sk && sk.glow ? sk.glow : 0x1d2024 }));
  gunMesh.add(body, gunHands(gp[0], gp[1]));
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), new THREE.MeshBasicMaterial({ map: getFlashTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  const fl2 = fl.clone(); fl2.rotation.y = Math.PI / 2; fl.add(fl2);
  fl.position.set(gp[1][0], gp[1][1], gp[1][2] - 0.05); fl.visible = false; gunMesh.add(fl);
  gunMesh.userData = { kick: 0, flash: fl, muzzle: new THREE.Vector3(gp[1][0], gp[1][1], gp[1][2]), kind: i | 0, up: gp[1][2] < -0.34 ? 0.015 : 0.07 };   // 短槍抬高一點，看得到握槍的手
  gunMesh.position.set(-0.26, -0.27, -0.5); camera.add(gunMesh);
}
// 彈殼：從槍側邊彈出，受重力掉落（相機座標，只給自己看）
function ejectShell() {
  if (!gunMesh || gunMesh.userData.kind === 1) return;
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.022, 6), new THREE.MeshLambertMaterial({ color: GM.brass, emissive: 0x3a2a08 }));
  sh.position.copy(gunMesh.position).add(new THREE.Vector3(0.03, 0.04, 0.02)); camera.add(sh);
  const v = new THREE.Vector3(0.6 + Math.random() * 0.3, 0.8 + Math.random() * 0.4, 0.2), t0 = Date.now(); let last = t0;
  const id = setInterval(function () { const now = Date.now(), dt = (now - last) / 1000; last = now; v.y -= 4 * dt; sh.position.addScaledVector(v, dt); sh.rotation.x += 14 * dt; sh.rotation.z += 9 * dt;
    if (now - t0 > 500) { clearInterval(id); camera.remove(sh); sh.geometry.dispose(); sh.material.dispose(); } }, 16);
}
// 擊中點：火花＋小煙塵
// 撿起廢料：一圈金色光點往上飄散（稀有物品顏色依稀有度）
function pickupFx(it, mine) {
  if (!scene || !RR.Pfx) return;
  const rar = W.KINDS[it.kind].rar | 0, col = [0xffd34a, 0x7ad7ff, 0xc88bff, 0xffa63a][Math.min(3, rar)] || 0xffd34a;
  RR.Pfx.burst(it.x, 0.5, it.z, mine ? 18 : 8, 1.5, 2.6, [col, 0xffffff, col], 0.17, 0.7, { g: 4.5, drag: 1.2 });
  for (let k = 0; k < (mine ? 10 : 4); k++) { const a = k / 10 * 6.283; RR.Pfx.emit(it.x + Math.cos(a) * 0.4, 0.15, it.z + Math.sin(a) * 0.4, -Math.sin(a) * 1.3, 1.9, Math.cos(a) * 1.3, col, 0.22, 0.75, { drag: 0.6 }); }   // 一圈光往上轉
}
/** 怪物的元素色：打中、擊倒、身上飄的火星都用同一組 */
const EL_FX = { fire: [0xff7a1e, 0xffc23a, 0xff3a10], ice: [0x7fe0ff, 0xd8f6ff, 0x3aa8ff], poison: [0x8dff5a, 0xd8ff8a, 0x3ad83a], shadow: [0xb070ff, 0xe0c0ff, 0x7a3aff] };
function elOf(mi) { const m = view.monsters[mi]; return m && EL_FX[m.group.userData.el] || EL_FX.shadow; }
function impactFx(to, hitMon, mi, cols) {
  if (!RR.Pfx) return; const B = RR.Pfx.burst;
  if (cols) { RR.Pfx.emit(to.x, to.y, to.z, 0, 0, 0, cols[1], 0.9, 0.12); B(to.x, to.y, to.z, 10, 3, 2.6, cols, 0.18, 0.5, { g: 7, drag: 1.2 }); if (!hitMon) return; }   // 特殊槍：用自己的顏色濺開
  if (hitMon) { const c = mi >= 0 ? elOf(mi) : [0xffb070, 0xff6a3a, 0xffe0b0]; RR.Pfx.emit(to.x, to.y, to.z, 0, 0, 0, c[1], 1.1, 0.13); B(to.x, to.y, to.z, 13, 3.4, 2.6, c, 0.2, 0.42, { g: 8, drag: 1.5 }); B(to.x, to.y, to.z, 3, 0.5, 0.6, [0x2a2430], 0.34, 0.5, { mix: 1, grow: 1.6, a: 0.6 }); }
  else { RR.Pfx.emit(to.x, to.y, to.z, 0, 0, 0, 0xffe2a0, 0.5, 0.1); B(to.x, to.y, to.z, 9, 3.2, 2.4, [0xffe2a0, 0xffb04a], 0.11, 0.4, { g: 9.5, drag: 0.8 }); B(to.x, to.y, to.z, 4, 0.5, 0.7, [0xb8b0a2, 0x9a948a], 0.3, 0.75, { mix: 1, grow: 2.2, a: 0.6, drag: 2 }); }
}
// 怪物被擊倒：元素色爆開、地上一圈光擴散、黑煙散掉、光點慢慢往上飄，旁邊的牆跟著亮一下
function deathFx(x, z, mi) {
  const c = mi >= 0 ? elOf(mi) : EL_FX.shadow, P = RR.Pfx;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.32, 32), new THREE.MeshBasicMaterial({ color: c[0], transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.06, z); scene.add(ring);
  if (P) {
    P.emit(x, 1.1, z, 0, 0, 0, c[1], 3.4, 0.2); P.burst(x, 1.1, z, 28, 4.6, 3.8, c, 0.34, 0.85, { g: 7, drag: 1.4 }); P.burst(x, 0.9, z, 8, 1.3, 1.1, [0x18141c, 0x2c2632], 0.75, 1.1, { mix: 1, grow: 1.5, a: 0.75, drag: 1.6 });
    for (let k = 0; k < 14; k++) { const a = Math.random() * 6.283, r = Math.random() * 0.6; P.emit(x + Math.cos(a) * r, 0.2 + Math.random() * 1.3, z + Math.sin(a) * r, 0, 0.7 + Math.random() * 1.1, 0, c[k % 3], 0.24, 1.2 + Math.random() * 0.7, { drag: 0.3 }); }
  }
  muzzleFlashLight(new THREE.Vector3(x, 1.4, z), true, c[0]);
  const t0 = Date.now(), id = setInterval(function () { const t = (Date.now() - t0) / 1000; ring.scale.setScalar(1 + t * 9); ring.material.opacity = Math.max(0, 0.9 - t * 1.6); if (t > 0.58) { clearInterval(id); scene.remove(ring); ring.geometry.dispose(); ring.material.dispose(); } }, 16);
}
let auraT = 0;
/** 附近怪物身上持續飄出的東西：火星往上、寒氣往下、毒泡慢慢浮、暗影四散 */
function monAura(dt) {
  if (!active || (auraT += dt) < 0.05) return; auraT = 0;
  for (let i = 0; i < view.monsters.length; i++) {
    const m = view.monsters[i]; if (!m.group.visible) continue; const d = Math.hypot(m.x - me.x, m.z - me.z); if (d > 16 || Math.random() > (m.chase ? 0.62 : 0.4) * (d > 9 ? 0.5 : 1)) continue;
    const el = m.group.userData.el, c = EL_FX[el], s = m.sc || 1, a = Math.random() * 6.283, r = 0.36 * s, x = m.x + Math.cos(a) * r, z = m.z + Math.sin(a) * r, y = m.group.position.y + (0.3 + Math.random() * 1.35) * s, col = c[(Math.random() * 3) | 0], w = (Math.random() - 0.5) * 0.4;
    if (el === 'fire') RR.Pfx.emit(x, y, z, w, 0.9 + Math.random() * 0.8, w, col, 0.17 * s, 0.8, { drag: 0.4 });
    else if (el === 'ice') RR.Pfx.emit(x, y, z, w, -0.35, -w, Math.random() < 0.5 ? 0xcfeeff : col, Math.random() < 0.4 ? 0.46 : 0.14, 0.95, { grow: 0.8, a: 0.55 });
    else if (el === 'poison') RR.Pfx.emit(x, y * 0.7, z, w * 0.4, 0.45, w * 0.4, col, 0.2 * s, 1, { a: 0.8 });
    else RR.Pfx.emit(x, y, z, Math.cos(a) * 0.5, 0.25, Math.sin(a) * 0.5, col, 0.3 * s, 0.75, { grow: 0.9, a: 0.6 });
  }
  if (rain && view.weather === 1 && baseLight && baseLight.open) for (let k = 0; k < 3; k++) { const a = Math.random() * 6.283, r = 1 + Math.random() * 6, x = me.x + Math.cos(a) * r, z = me.z + Math.sin(a) * r; RR.Pfx.burst(x, 0.05, z, 2, 0.5, 1.1, [0xbcd4ea], 0.045, 0.28, { g: 7, a: 0.6 }); }   // 雨滴落地
}
// 地圖小物件：木箱、鐵桶、置物櫃。都是「零件清單」，由 addChunks 依 16 公尺一塊合併（看不到的區塊不畫）
function addChunks(list, mat) {
  const by = {}; list.forEach(function (q) { const e = q[1].elements, k = Math.floor(e[12] / 16) + ',' + Math.floor(e[14] / 16); (by[k] = by[k] || []).push(q); });
  for (const k in by) { const o = new THREE.Mesh(mergeGeos(by[k]), mat); o.userData.far = k; level.add(o); }
}
function crateParts(L, x, y, z, s, a, n) {
  const C = [[0x8a6238, 0x6a4826], [0x9a7a4a, 0x7a5c32], [0x5f6b52, 0x454f3b], [0x77583a, 0x573e27]][Math.abs(n | 0) % 4], h = s / 2, t = s * 0.1, sn = Math.sin(a), cs = Math.cos(a);
  const B = function (w, hh, d, u, v, q, c, rx, rz) { L.push([new THREE.BoxGeometry(w, hh, d), new THREE.Matrix4().multiplyMatrices(M4(x, y + h, z, 0, a, 0), M4(u, v, q, rx || 0, 0, rz || 0)), c]); };
  for (let k = 0; k < 4; k++) B(s * 0.94, s * 0.215, s * 0.94, 0, (k - 1.5) * s * 0.235, 0, k % 2 ? C[0] : new THREE.Color(C[0]).multiplyScalar(0.9).getHex()); B(s * 0.9, s * 0.9, s * 0.9, 0, 0, 0, 0x1a120a);   // 四層木板，縫隙是暗的
  [-1, 1].forEach(function (p) { [-1, 1].forEach(function (q) { B(t, s, t, p * (h - t / 2), 0, q * (h - t / 2), C[1]); B(s, t, t, 0, p * (h - t / 2), q * (h - t / 2), C[1]); B(t, t, s, p * (h - t / 2), q * (h - t / 2), 0, C[1]); }); B(s * 1.12, t * 0.9, t * 0.5, 0, 0, p * (h - t * 0.35), C[1], 0, p * 0.785); B(t * 0.5, t * 0.9, s * 1.12, p * (h - t * 0.35), 0, 0, C[1], p * 0.785); });
  if (n % 3 === 0) B(s * 0.34, s * 0.22, 0.01, s * 0.12, s * 0.2, h - t * 0.1, 0xe8e0cc);   // 貨運標籤
}
function barrelParts(L, x, z, n) {
  const c = [0x3f6a8a, 0x5a6b45, 0x9a4a2c, 0xb8902a, 0x4a5258][Math.abs(n | 0) % 5], dk = new THREE.Color(c).multiplyScalar(0.62).getHex(), Y = function (r1, r2, h, y, q) { L.push([new THREE.CylinderGeometry(r1, r2, h, 16), M4(x, y, z), q]); };
  Y(0.285, 0.285, 0.88, 0.45, c); [0.03, 0.31, 0.6, 0.885].forEach(function (y) { Y(0.305, 0.305, 0.045, y, dk); }); Y(0.27, 0.27, 0.01, 0.9, dk);
  L.push([new THREE.CylinderGeometry(0.045, 0.045, 0.03, 10), M4(x + 0.14, 0.915, z + 0.05), 0xaab2b8]); if (n % 2 === 0) Y(0.288, 0.288, 0.13, 0.455, 0xe6d9a8);
}
// 置物櫃（躲藏點）：雙門、門縫、上下百葉、門把、鎖頭、腳座，綠色燈表示可以躲
function lockerGeo() {
  const P = [], M = 0x35596f, D = 0x274355, K = 0x0b151b, B = function (w, h, d, x, y, z, c, rx) { P.push([new THREE.BoxGeometry(w, h, d), M4(x, y, z, rx || 0, 0, 0), c]); };
  B(1.0, 2.0, 0.56, 0, 1.08, -0.02, D); B(1.06, 0.06, 0.64, 0, 2.1, 0, 0x4d7288); B(0.94, 0.08, 0.5, 0, 0.04, -0.02, K);
  [-1, 1].forEach(function (s) {
    B(0.47, 1.86, 0.04, s * 0.247, 1.08, 0.275, M); B(0.4, 1.0, 0.012, s * 0.247, 0.98, 0.298, 0x3e667e); for (let k = 0; k < 5; k++) { B(0.28, 0.022, 0.03, s * 0.247, 1.62 + k * 0.055, 0.29, K); B(0.28, 0.012, 0.03, s * 0.247, 1.6 + k * 0.055, 0.302, 0x5a849b, 0.5); } for (let k = 0; k < 3; k++) B(0.28, 0.02, 0.03, s * 0.247, 0.26 + k * 0.055, 0.285, K);
    B(0.035, 0.2, 0.04, s * 0.07, 1.1, 0.315, 0xb8c2c8); B(0.05, 0.05, 0.02, s * 0.07, 0.92, 0.3, 0x8a949a); [0.35, 1.08, 1.8].forEach(function (y) { B(0.03, 0.1, 0.03, s * 0.487, y, 0.29, 0x8a949a); }); B(0.14, 0.07, 0.01, s * 0.247, 1.5, 0.3, 0xe8e2cf);
  });
  B(0.012, 1.86, 0.05, 0, 1.08, 0.275, K); B(0.2, 0.05, 0.03, 0, 2.16, 0.26, 0x7dffb0); B(0.24, 0.07, 0.02, 0, 2.16, 0.245, K);
  return mergeGeos(P);
}
// 怪物倒地：複製一份身體，往被打的反方向倒下（撞地彈一下），躺一會兒沉進地面。光點與血條不帶，眼睛熄掉
let corpses = [], deadEye = null;
function monFall(m) {
  if (corpses.length >= 5) scene.remove(corpses.shift().o);   // 同時最多 5 具，手機才不會累積太多
  if (!deadEye) deadEye = new THREE.MeshBasicMaterial({ color: 0x1c1a20 });
  const o = new THREE.Group(), b = m.group.clone(true), R = b.userData.reach = Math.max(1, m.top * (m.sc || 1));
  b.visible = true; b.position.set(0, 0, 0); b.rotation.set(0, m.rot, 0, 'YXZ');
  b.traverse(function (q) { if (q.isSprite || (q.material && q.material.transparent)) q.visible = false; else if (q.isMesh && q.material.isMeshBasicMaterial && q.material.side !== THREE.BackSide) q.material = deadEye; });
  o.add(b); o.position.set(m.x, m.group.position.y, m.z); scene.add(o);
  let a = m.hitA != null ? m.hitA : Math.atan2(m.x - me.x, m.z - me.z);
  for (let k = 0; k < 4; k++) {   // 那個方向有牆就換一邊，不要倒進牆裡
    const w = a + [0, 1.57, -1.57, 3.14][k];
    if (!W.isWall(Math.floor((m.x + Math.sin(w) * R * 0.8) / W.CS), Math.floor((m.z + Math.cos(w) * R * 0.8) / W.CS))) { a = w; break; }
  }
  corpses.push({ o: o, b: b, t: 0, y: m.group.position.y, ax: new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), thud: false, low: m.top < 1.5 });
}
function corpseTick(dt) {
  for (let i = corpses.length - 1; i >= 0; i--) {
    const c = corpses[i]; c.t += dt;
    const k = Math.min(1, c.t / 0.42), hop = c.t > 0.42 && c.t < 0.62 ? Math.sin((c.t - 0.42) / 0.2 * Math.PI) * 0.09 : 0, sink = Math.max(0, c.t - 1.15);
    c.o.setRotationFromAxisAngle(c.ax, (c.low ? 2.5 : 1.5) * k * k - hop);
    c.o.position.y = c.y * (1 - k * k) + (c.low ? 0.5 : 0.2) * k - sink * 1.3;
    if (k >= 1 && !c.thud) { c.thud = true; const d = Math.hypot(c.o.position.x - me.x, c.o.position.z - me.z); if (d < 16) Sfx.noise(0.12, 0.16 * (1 - d / 16)); }
    if (c.t > 1.9) { scene.remove(c.o); corpses.splice(i, 1); }
  }
}
/* 每種槍的樣子。k：b 子彈、s 狙擊（氣流尾巴）、l 雷射、f 火焰、m 魔法、c 巨炮、w 液體、a 箭與魚、p 可愛彈
   w 粗細、fl 槍口火光大小、kk 後座、sm 槍口冒煙、sp 槍口火星、c 固定顏色、hit 打中時的顏色、snd [噪音長, 音量, 起音, 落音, 波形, 噪音比例] */
const GUN_FX = [
  { k: 'b', w: 0.03, fl: 1, kk: 1, sp: 3, snd: [0.09, 0.22, 520, 140] },
  { k: 'b', w: 0.022, fl: 1.7, kk: 1.7, sp: 12, sm: 3, big: 1, snd: [0.22, 0.32, 220, 60] },
  { k: 'b', w: 0.028, fl: 1, kk: 0.9, sp: 3, snd: [0.07, 0.2, 620, 180] },
  { k: 'b', w: 0.024, fl: 0.8, kk: 0.6, sp: 2, snd: [0.05, 0.15, 720, 220] },
  { k: 's', w: 0.045, fl: 1.6, kk: 1.9, sp: 6, sm: 3, big: 1, snd: [0.32, 0.36, 160, 40] },
  { k: 's', w: 0.075, fl: 2.1, kk: 2.5, sp: 12, sm: 5, big: 1, ring: 1, snd: [0.42, 0.4, 110, 28] },
  { k: 'b', w: 0.034, fl: 1.2, kk: 0.8, sp: 4, sm: 1, snd: [0.07, 0.21, 430, 130] },
  { k: 'a', w: 0.05, fl: 0, kk: 0.9, c: 0xd8b27a, snd: [0.05, 0.16, 300, 700, 'triangle', 0.35] },
  { k: 'b', w: 0.03, fl: 1.1, kk: 1, sp: 4, snd: [0.08, 0.21, 580, 150] },
  { k: 'b', w: 0.024, fl: 2.1, kk: 2.2, sp: 18, sm: 5, big: 1, snd: [0.28, 0.36, 170, 45] },
  { k: 'b', w: 0.02, fl: 0.7, kk: 0.45, sp: 1, snd: [0.04, 0.13, 860, 300] },
  { k: 'b', w: 0.045, fl: 1.5, kk: 1.2, sp: 6, sm: 2, snd: [0.12, 0.27, 260, 80] },
  { k: 'l', w: 0.05, fl: 1.1, kk: 0.5, c: 0x4fe0ff, hit: [0x4fe0ff, 0xe8fcff, 0x2a8cff], snd: [0.05, 0.2, 1500, 260, 'sawtooth', 0.12] },
  { k: 'f', fl: 1.3, kk: 0.7, sm: 1, c: 0xff8a2a, hit: [0xff8a1e, 0xffd23a, 0xff4a10], snd: [0.24, 0.2, 170, 90, 'sawtooth', 1.1] },
  { k: 'm', w: 0.2, fl: 1.1, kk: 0.5, c: 0xc07aff, hit: [0xc07aff, 0xffd6ff, 0x7aa8ff], snd: [0.05, 0.17, 760, 1500, 'triangle', 0.15] },
  { k: 'c', w: 0.42, fl: 2.2, kk: 2.4, sm: 6, big: 1, ring: 1, c: 0x9fe8ff, hit: [0x9fe8ff, 0xffffff, 0x5ab8ff], snd: [0.4, 0.38, 120, 30] },
  { k: 'b', w: 0.032, fl: 1.4, kk: 0.9, sp: 7, c: 0xff6a3a, hit: [0xff6a3a, 0xffc04a, 0xff3a1a], snd: [0.09, 0.22, 380, 120] },
  { k: 'b', w: 0.03, fl: 1.1, kk: 0.8, sp: 4, snd: [0.07, 0.2, 560, 170] },
  { k: 'w', fl: 0, kk: 0.6, n: 7, c: 0xd08a3a, c2: 0xcdeeff, hit: [0xd08a3a, 0xf0c080, 0xcdeeff], snd: [0.12, 0.15, 420, 180, 'sine', 0.8] },
  { k: 'w', fl: 0, kk: 0.15, n: 5, c: 0x5ab8ff, c2: 0xd6f0ff, hit: [0x5ab8ff, 0xd6f0ff, 0xffffff], snd: [0.07, 0.09, 900, 700, 'sine', 1] },
  { k: 'a', w: 0.13, fl: 0, kk: 1.2, c: 0x7ac8e0, fish: 1, snd: [0.08, 0.2, 240, 520, 'sine', 0.6] },
  { k: 'p', w: 0.15, fl: 0.8, kk: 0.6, c: 0xffa0c8, hit: [0xffa0c8, 0xffffff, 0xffd86a], snd: [0.03, 0.16, 900, 1300, 'triangle', 0.15] },
  { k: 'p', w: 0.2, fl: 0.9, kk: 0.9, c: 0xe0a060, hit: [0xe0a060, 0xffffff, 0xffd86a], snd: [0.05, 0.2, 340, 200, 'square', 0.25] },
  { k: 'a', w: 0.09, fl: 0, kk: 1.1, c: 0x8fd45a, hit: [0x8fd45a, 0xf4ffe0, 0x4a9a30], snd: [0.07, 0.2, 260, 620, 'triangle', 0.5] }
];
/* 飛行中的彈道：固定 26 條輪流用，連射時不會一直建新物件 */
const TRC = []; let trcI = 0, trcGeo = null;
function tracer(from, to, col, w, seg, fly, o) {
  if (!trcGeo) { trcGeo = [new THREE.BoxGeometry(1, 1, 1), new THREE.SphereGeometry(0.5, 10, 8)]; for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(trcGeo[0], new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.visible = false; m.frustumCulled = false; scene.add(m); TRC.push({ m: m, t: 9, fly: 1, from: new THREE.Vector3(), dir: new THREE.Vector3() }); } }
  const q = TRC[trcI = (trcI + 1) % TRC.length]; q.from.copy(from); q.dir.copy(to).sub(from); q.len = Math.max(0.01, q.dir.length()); q.dir.divideScalar(q.len); q.t = 0; q.fly = fly / 1000; q.seg = seg; q.w = w; q.o = o || {}; q.at = 0; q.col = col;
  q.m.geometry = trcGeo[q.o.ball ? 1 : 0]; q.m.material.color.setHex(col); q.m.material.blending = q.o.solid ? THREE.NormalBlending : THREE.AdditiveBlending; q.m.position.copy(from); q.m.lookAt(to); q.m.visible = true; tracerStep(q, 0);
}
function tracerStep(q, dt) {
  q.t += dt; const k = Math.min(1, q.t / q.fly), o = q.o, m = q.m, P = RR.Pfx;
  if (o.beam) { if (k >= 1) { m.visible = false; return; } m.position.copy(q.from).addScaledVector(q.dir, q.len / 2); m.scale.set(q.w * (1 - k), q.w * (1 - k), q.len); m.material.opacity = 1 - k * 0.6; return; }
  const head = k * q.len, tail = Math.max(0, head - q.seg); m.position.copy(q.from).addScaledVector(q.dir, o.ball ? head : (head + tail) / 2); if (o.ball) m.scale.setScalar(q.w * (1 + 0.15 * Math.sin(q.t * 60))); else m.scale.set(q.w, q.w * (o.flat || 1), Math.max(0.01, head - tail));
  m.material.opacity = k < 0.7 || o.solid ? 1 : Math.max(0, (1 - k) / 0.3);
  if (o.trail && P) for (; q.at < head; q.at += o.gap || 0.5) { const x = q.from.x + q.dir.x * q.at, y = q.from.y + q.dir.y * q.at, z = q.from.z + q.dir.z * q.at; o.trail(x, y, z, q); }
  if (k >= 1) m.visible = false;
}
function tracerTick(dt) { for (let i = 0; i < TRC.length; i++) if (TRC[i].m.visible) tracerStep(TRC[i], dt); }
/** 開火：槍口的火光、火星、煙，加上這把槍自己的彈道 */
function fireFx(F, from, to, col, mine, extra) {
  const P = RR.Pfx, d = to.clone().sub(from), L = Math.max(0.01, d.length()); d.divideScalar(L); const rnd = function (s) { return (Math.random() - 0.5) * s; }, S = mine ? 0.45 : 1;
  if (P && !extra) {
    for (let k = 0; k < (F.sp || 0); k++) { const v = 5 + Math.random() * 7; P.emit(from.x, from.y, from.z, d.x * v + rnd(3.2), d.y * v + rnd(3.2), d.z * v + rnd(3.2), k % 3 ? 0xffc050 : 0xfff0c0, 0.06 * S + 0.02, 0.16 + Math.random() * 0.14, { drag: 5 }); }
    for (let k = 0; k < (F.sm || 0); k++) P.emit(from.x + d.x * 0.1, from.y, from.z + d.z * 0.1, d.x * (0.5 + Math.random()) + rnd(0.3), 0.35 + Math.random() * 0.3, d.z * (0.5 + Math.random()) + rnd(0.3), 0xb4b0a8, 0.16 * S + 0.05, 0.7 + Math.random() * 0.4, { mix: 1, grow: 2.4, a: 0.4, drag: 1.8 });
    if (!mine && F.fl) P.emit(from.x, from.y, from.z, 0, 0, 0, F.c || 0xffd080, 0.55 * F.fl, 0.08);
    if (F.ring) for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283, ux = -d.z, uz = d.x, c = Math.cos(a) * 3.2, s = Math.sin(a) * 3.2; P.emit(from.x + d.x * 0.5, from.y, from.z + d.z * 0.5, ux * c, s, uz * c, F.c || 0xffe6b0, 0.12 * S + 0.03, 0.22, { drag: 4 }); }
  }
  if (F.k === 's') tracer(from, to, col, F.w, 3.5, 90, { gap: 0.75, trail: function (x, y, z) { P.emit(x, y, z, rnd(0.12), 0.05, rnd(0.12), 0xdfe6ee, 0.1, 0.7, { mix: 1, grow: 2.2, a: 0.32 }); } });
  else if (F.k === 'l') { tracer(from, to, col, F.w * 1.5, 0, 210, { beam: 1 }); tracer(from, to, 0xffffff, F.w * 0.5, 0, 170, { beam: 1 }); if (P) for (let a = 0.8; a < Math.min(L, 26); a += 1.1) P.emit(from.x + d.x * a, from.y + d.y * a, from.z + d.z * a, rnd(0.8), rnd(0.8), rnd(0.8), col, 0.1, 0.3, { drag: 2 }); }
  else if (F.k === 'f') { if (P) for (let k = 0; k < 12; k++) { const T = 0.18 + Math.random() * 0.24, v = Math.min(L, 14) / T * (0.5 + Math.random() * 0.5); P.emit(from.x + d.x * 0.3, from.y, from.z + d.z * 0.3, d.x * v + rnd(2.4), d.y * v + rnd(1.6) + 0.5, d.z * v + rnd(2.4), [0xff7a1e, 0xffc23a, 0xff4a10][k % 3], 0.22 + 0.14 * S, T * 1.25, { grow: 3.4, a: 0.9 }); } }
  else if (F.k === 'm') tracer(from, to, col, F.w, 0, 170, { ball: 1, gap: 0.42, trail: function (x, y, z, q) { const a = q.at * 5; P.emit(x - d.z * Math.cos(a) * 0.16, y + Math.sin(a) * 0.16, z + d.x * Math.cos(a) * 0.16, 0, 0.1, 0, q.at % 0.84 < 0.42 ? col : 0xfff0ff, 0.13, 0.45, {}); } });
  else if (F.k === 'c') tracer(from, to, col, F.w, 0, 210, { ball: 1, gap: 0.45, trail: function (x, y, z, q) { const a = q.at * 3; P.emit(x - d.z * Math.cos(a) * 0.35, y + Math.sin(a) * 0.35, z + d.x * Math.cos(a) * 0.35, 0, 0, 0, 0xe6f8ff, 0.24, 0.5, { mix: 1, grow: 1.4, a: 0.5 }); } });
  else if (F.k === 'w') { if (P) for (let k = 0; k < F.n; k++) { const T = 0.2 + Math.random() * 0.06, v = L / T; P.emit(from.x, from.y, from.z, d.x * v + rnd(1.4), d.y * v + 1 + rnd(1), d.z * v + rnd(1.4), k % 3 ? F.c : F.c2, 0.17 + 0.1 * Math.random(), T, { mix: k % 3 ? 1 : 0, g: 9 }); } }
  else if (F.k === 'a') { tracer(from, to, col, F.w, F.fish ? 0.5 : 0.85, 190, { solid: 1, flat: F.fish ? 1.7 : 1, gap: 0.7, trail: function (x, y, z) { P.emit(x, y, z, 0, 0, 0, F.fish ? 0xbfeaff : 0xffffff, F.fish ? 0.12 : 0.05, 0.3, F.fish ? { g: 3 } : { a: 0.5 }); } }); }
  else if (F.k === 'p') tracer(from, to, col, F.w, 0, 170, { ball: 1, gap: 0.6, trail: function (x, y, z) { P.emit(x, y, z, rnd(0.4), 0.3, rnd(0.4), Math.random() < 0.5 ? 0xffffff : col, 0.12, 0.45, {}); } });
  else tracer(from, to, col, F.w, 0.9, 110);
}
function showShot(e) {
  const mine = e.id === myId, sy = Math.sin(me.yaw), cy = Math.cos(me.yaw);
  let from;
  // 先更新槍與相機的世界矩陣，槍口位置才是這一刻的（否則會用上一幀的位置，彈道從錯的地方出發）
  if (mine && gunMesh) { camera.updateMatrixWorld(true); from = gunMesh.userData.muzzle.clone(); gunMesh.localToWorld(from); }
  else {
    from = new THREE.Vector3(e.x, e.ty || 1.25, e.z);
    const q = view.players.get(e.id), gn = q && q.avatar && q.avatar.visible && q.avatar.userData.gun;
    if (gn) { q.kickT = 1; q.avatar.updateMatrixWorld(true); from.set(0, 0, gn.userData.len / 2); gn.localToWorld(from); }   // 隊友：槍後座，彈道從他的槍口出發
  }
  const to = new THREE.Vector3(e.hx, e.mi >= 0 ? 1.4 : 1.2 + Math.random() * 0.4, e.hz);
  const F = GUN_FX[e.g | 0] || GUN_FX[0], col = F.c || (mine ? FX_COL[RR.Game.settings.fx | 0] || 0xfff1b0 : 0xfff1b0);
  fireFx(F, from, to, col, mine, !!e.q);
  impactFx(to, e.mi >= 0 || !!e.pk, e.mi, F.hit);
  if (e.kill) deathFx(e.hx, e.hz, e.mi);
  if (e.q) return;   // 霰彈的其他顆：只畫彈道
  const snd = F.snd, d = Math.hypot(e.x - me.x, e.z - me.z), v = mine ? snd[1] : Math.max(0.03, snd[1] - d * 0.006);
  Sfx.noise(snd[0], v * (snd[5] || 1)); Sfx.tone(snd[2], snd[4] ? 0.13 : 0.07, snd[4] || 'square', v * 0.6, snd[3]);
  if (mine) {
    shakeT = Math.max(shakeT, F.big ? 0.14 : F.kk < 0.5 ? 0 : 0.06); me.ammo = e.ammo;
    if (gunMesh) { gunMesh.userData.kick = F.kk; const fl = gunMesh.userData.flash; fl.visible = F.fl > 0; if (fl.material) fl.material.color.setHex(F.c || 0xffffff); fl.rotation.z = Math.random() * 6.3; fl.scale.setScalar(F.fl * (0.85 + Math.random() * 0.3)); setTimeout(function () { fl.visible = false; }, 45); }
    if (F.k === 'b' || F.k === 's') ejectShell();
    const big = !!F.big;
    if (F.fl) { muzzleFlashLight(from, big, F.c); if (F.c) muzzleT = 0.07; } buzz(big ? 22 : 10);
    if (e.mi >= 0) hitMarker();
  }
  if (e.mi >= 0 && view.monsters[e.mi]) { view.monsters[e.mi].hitT = 0.18; view.monsters[e.mi].hitA = Math.atan2(e.hx - e.x, e.hz - e.z); }
}
// 手機震動（不支援的裝置會略過）
function buzz(ms) { try { if (navigator.vibrate && isTouchDev()) navigator.vibrate(ms); } catch (e) {} }
// 開槍閃光：一盞跟著槍口的點光源，只亮一瞬間，暗的走廊會被照一下
let muzzleLight = null, muzzleT = 0;
function muzzleFlashLight(pos, strong, col) {
  if (!scene) return;
  if (!muzzleLight) { muzzleLight = new THREE.PointLight(0xffc870, 0, 9, 2); scene.add(muzzleLight); }
  muzzleLight.color.setHex(col || 0xffc870); muzzleLight.position.copy(pos); muzzleT = col ? 0.16 : strong ? 0.09 : 0.06; muzzleLight.intensity = strong ? 4.5 : 3;
}
// 命中提示：準星閃一下紅色 X
let hitMarkTO = 0;
function hitMarker(kill) {
  const a = document.getElementById('aim'); if (!a) return;
  a.classList.remove('hitm', 'killm'); void a.offsetWidth; a.classList.add('hitm'); if (kill) a.classList.add('killm');
  clearTimeout(hitMarkTO); hitMarkTO = setTimeout(function () { a.classList.remove('hitm', 'killm'); }, kill ? 340 : 160);
}
function isTouchDev() { return ('ontouchstart' in window) || !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); }
// 畫質：等級決定影子、材質與可視距離；解析度由 smooth.js 依實際幀數微調（短邊像素），學到的值下次直接用
let quality = 'high', drs = null, drsSave = 0, qDone = '';
const qGet = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, qSet = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
function applyQuality() {
  if (!renderer) return;
  if (!drs) drs = new RR.Smooth.Drs(quality, 0, false);
  quality = drs.tier;
  const W0 = window.innerWidth, H0 = window.innerHeight, sh = Math.max(1, Math.min(W0, H0)), dpr = window.devicePixelRatio || 1; drs.screen(sh * dpr); const pr = Math.max(0.5, Math.min(dpr, drs.px / sh));
  const w = Math.floor(W0 * pr), h = Math.floor(H0 * pr); if (canvas.width !== w || canvas.height !== h || renderer.getPixelRatio() !== pr) renderer.setDrawingBufferSize(W0, H0, pr);   // 一次設好，不重複配置
  if (qDone === quality) return;
  qDone = quality; pixLit.forEach(function (q) { q[0].material = quality === 'low' ? q[1] : q[2]; });
  applyShadows();
}
/** 設定選的畫質：auto 會自己找順的等級；其他是固定等級，只微調解析度 */
function pickQuality(q) {
  const auto = !RR.Smooth.TIER[q], weak = LITE && navigator.deviceMemory && navigator.deviceMemory < 4;
  let sv = null; try { sv = JSON.parse(qGet('rr_drs') || 'null'); } catch (e) {}
  const same = sv && sv.q === q && RR.Smooth.TIER[sv.t];
  const top = auto ? (weak ? 'mid' : LITE ? 'high' : 'ultra') : q;
  drs = new RR.Smooth.Drs(same && auto ? sv.t : top, same ? sv.px : auto ? (LITE ? 900 : 1080) : 0, auto); drs.skip = 8; drs.top = top; drs.q = q; quality = drs.tier; applyQuality();
}
function aaWanted() {
  if (isTouchDev() && navigator.deviceMemory && navigator.deviceMemory < 4) return false;
  try { const v = JSON.parse(qGet('rr_drs') || 'null'); return !(v && (v.t === 'mid' || v.t === 'low')); } catch (e) { return true; }
}
function fpsWatch(raw, on) {
  if (!drs) return;
  if (!on || document.hidden) { drs.t = drs.n = drs.slow = 0; return; }
  drs.soft = !active;
  if (drs.frame(raw)) { applyQuality(); clearTimeout(drsSave); drsSave = setTimeout(function () { qSet('rr_drs', JSON.stringify({ q: drs.q, t: drs.tier, px: drs.px })); }, 1500); }
  let el = document.getElementById('fpsBox');
  if (settings.showFps && active) {
    if (!el) { el = document.createElement('div'); el.id = 'fpsBox'; document.body.appendChild(el); }
    if (drs.fps && el._f !== drs.fps) { el._f = drs.fps; el.style.display = ''; el.textContent = Math.round(drs.fps) + ' FPS  ' + canvas.width + '×' + canvas.height; }
  } else if (el && el.style.display !== 'none') { el.style.display = 'none'; el._f = 0; }
}
/* ---------- 手機按鈕：位置與大小可自訂（直式、橫式各存一份） ---------- */
const BTN = { gadTab: [334, 374, 50], reload: [154, 392, 46], wsw: [334, 62, 46], locker: [334, 140, 52], swap: [244, 378, 52], uav: [334, 218, 52], air: [334, 296, 52], scope: [58, 348, 58], bomb: [154, 314, 58], tower: [244, 296, 58], veh: [244, 218, 46], run: [64, 84, 76], atk: [154, 66, 64], gun: [154, 150, 58], rescue: [154, 232, 58], jump: [58, 184, 58], dash: [58, 266, 58], skill: [244, 62, 58], smoke: [244, 140, 58] };   // [離右邊, 離底部, 直徑]
// 橫式：畫面矮，改成 4 欄 × 3 列，避免按鍵疊到上方的資訊和按鈕
// 開槍在拇指正下方、最大顆；常用的（跳、跑、技能）繞著它，道具在內側一欄，武器卡在最下面中間
const BTN_L = { gun: [82, 82, 96], jump: [172, 54, 62], run: [58, 182, 64], atk: [170, 130, 58], scope: [138, 200, 56], skill: [58, 256, 60],
  gadTab: [240, 46, 54], swap: [240, 112, 50], smoke: [240, 175, 54], bomb: [240, 239, 54], rescue: [374, 118, 60], tower: [306, 110, 58], veh: [306, 176, 50],
  uav: [132, 266, 50], air: [306, 238, 50], dash: [172, 54, 62], reload: [306, 44, 46], locker: [374, 184, 52], wsw: [332, 38, 44] };
const BTN_W = { wsw: 2.3 };   // 武器卡是橫的：寬是高的幾倍
function btnMap() { return window.innerWidth > window.innerHeight ? BTN_L : BTN; }
// 按鍵區太高、畫面放不下時自動縮小（上方留 84px 給資訊列）
function fitScale(map) {
  let ext = 0; Object.keys(map).forEach(function (k) { ext = Math.max(ext, map[k][1] + map[k][2] / 2); });
  return Math.max(0.6, Math.min(1, (window.innerHeight - 84) / (ext * btnScale)));
}
let btnScale = 1, dragBtn = null;
// 左手模式：按鍵整組左右對調（記在 rr_lefty；自訂位置也一起對調）
function isLefty() { try { return localStorage.getItem('rr_lefty') === '1'; } catch (e) { return false; } }
function layoutKey() { return 'rr_layout_' + (window.innerWidth > window.innerHeight ? 'l' : 'p'); }
function loadLayout() { try { return JSON.parse(localStorage.getItem(layoutKey()) || 'null') || {}; } catch (e) { return {}; } }
function layoutButtons() {
  const Wv = window.innerWidth, Hv = window.innerHeight, saved = loadLayout(), map = btnMap(), k = btnScale * fitScale(map);
  Object.keys(map).forEach(function (id) {
    const el = $(id), d = map[id], size = d[2] * k, sv = saved[id];
    let cx = sv ? sv[0] * Wv : Wv - d[0] * k, cy = sv ? sv[1] * Hv : Hv - d[1] * k;
    if (isLefty()) cx = Wv - cx;
    const wd = size * (BTN_W[id] || 1); cx = Math.max(wd / 2, Math.min(Wv - wd / 2, cx)); cy = Math.max(size / 2, Math.min(Hv - size / 2, cy));
    el.style.width = wd + 'px'; el.style.height = size + 'px'; el.style.fontSize = Math.round(size * 0.29) + 'px';
    el.style.left = (cx - wd / 2) + 'px'; el.style.top = (cy - size / 2) + 'px'; el.style.right = 'auto'; el.style.bottom = 'auto';
  });
}
function setEditing(on) {
  editing = on; document.body.classList.toggle('btnedit', on); $('btnEdit').classList.toggle('hide', !on);
  if (on) { for (const k in keys) keys[k] = false; touch.run = false; layoutButtons(); }
}
function initLayout() {
  Object.keys(BTN).forEach(function (id) {
    const el = $(id);
    el.addEventListener('pointerdown', function (e) {
      if (!editing) return;
      e.preventDefault(); e.stopPropagation(); dragBtn = { id: id, el: el };
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
    }, true);
    el.addEventListener('pointermove', function (e) {
      if (!editing || !dragBtn || dragBtn.id !== id) return;
      const size = el.offsetHeight, wd = el.offsetWidth;
      el.style.left = Math.max(0, Math.min(window.innerWidth - wd, e.clientX - wd / 2)) + 'px';
      el.style.top = Math.max(0, Math.min(window.innerHeight - size, e.clientY - size / 2)) + 'px';
    });
    const drop = function (e) {
      if (!dragBtn || dragBtn.id !== id) return;
      dragBtn = null;
      const size = el.offsetHeight, saved = loadLayout();
      const cxN = parseFloat(el.style.left) + el.offsetWidth / 2, cxS = isLefty() ? window.innerWidth - cxN : cxN;
      saved[id] = [cxS / window.innerWidth, (parseFloat(el.style.top) + size / 2) / window.innerHeight];
      try { localStorage.setItem(layoutKey(), JSON.stringify(saved)); } catch (err) {}
    };
    el.addEventListener('pointerup', drop); el.addEventListener('pointercancel', drop);
  });
  $('btnEditDone').addEventListener('click', function () { setEditing(false); });
  $('btnEditReset').addEventListener('click', function () { try { localStorage.removeItem(layoutKey()); } catch (e) {} layoutButtons(); });
  window.addEventListener('resize', layoutButtons);
  layoutButtons();
}
function attack() {
  if (!canControl() || atkT > 0) return;
  if (me.riding) return;
  atkT = 0.7; swingT = 0.28;
  Sfx.noise(0.12, 0.1);
  if (RR.Game.onAttack) RR.Game.onAttack(Math.round(me.yaw * 100) / 100);
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  applyQuality(); camera.aspect = w / h; camera.updateProjectionMatrix();
  if (pipe) pipe.position.x = Math.min(0.32, 0.422 * (w / h) * 0.7);   // 直式螢幕把鐵管往內收，才看得到
}

/* ---------- 輸入 ---------- */
function lockPointer() {
  if (document.body.classList.contains('touch')) return;
  try { const p = canvas.requestPointerLock && canvas.requestPointerLock(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
}
let gunSway = 0;   // 槍身左右擺動（視角轉動時槍會跟著往反方向晃）
function look(dx, dy, k) {
  gunSway = Math.max(-0.12, Math.min(0.12, gunSway - dx * k * 0.6));
  me.yaw -= dx * k * settings.sens;
  me.pitch = Math.max(-1.2, Math.min(1.2, me.pitch - dy * k * settings.sens));
}
function nextSpec() {
  const ids = []; view.players.forEach(function (p) { if (p.id !== myId && p.alive) ids.push(p.id); });
  if (!ids.length) { specId = null; return; }
  specId = ids[(ids.indexOf(specId) + 1) % ids.length];
}
function releaseTouch() {
  touch.joyId = touch.lookId = null; touch.jx = touch.jy = 0; touch.run = false;
  $('joy').style.display = $('knob').style.display = 'none'; $('run').classList.remove('on');
}
/* 觸控按鍵圖示（白色線條，不寫字）；狀態改變時換圖示 */
const ICONS = {
  run: '<path d="M13 4.5a1.8 1.8 0 1 0 0-.1"/><path d="M9 21l2.5-5.5 3 2.5v4"/><path d="M6 12l3-3.5 4 1 2.5 3.5 3 .5"/><path d="M11.5 15.5l1.5-6"/>',
  atk: '<path d="M14.5 3.5l6 6-9 9-3-3z"/><path d="M8.5 15.5l-5 5"/><path d="M6 13l5 5"/>',
  knife: '<path d="M4 20l9-9"/><path d="M13 11c2-4 5-6 8-7-1 3-3 6-7 8z"/><path d="M6 16l2 2"/>',
  gun: '<path d="M8 21h8v-3H8z"/><path d="M8 18V9c0-3 1.8-5.5 4-6.5 2.2 1 4 3.5 4 6.5v9"/><path d="M8 12h8"/>',
  reload: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>',
  swap: '<path d="M4 9h13l-3.5-3.5"/><path d="M20 15H7l3.5 3.5"/>',
  uav: '<path d="M12 4v16"/><path d="M3 11l9-2 9 2"/><path d="M8 19l4-1.5 4 1.5"/><circle cx="12" cy="6" r="1.3"/>',
  air: '<path d="M12 2.5c1 1 1.4 3 1.4 5v3.5l8 4.5v2l-8-2.5V19l2.5 2v1.2L12 21.4l-3.9.8V21l2.5-2v-4l-8 2.5v-2l8-4.5V7.5c0-2 .4-4 1.4-5z"/>',
  tower: '<path d="M6 21h12"/><path d="M8 21l1.5-7h5L16 21"/><path d="M8 14h8l-1-4H9z"/><path d="M12 10V4l6 2"/>',
  bomb: '<circle cx="10" cy="14" r="6.5"/><path d="M14.5 9.5l2-2"/><path d="M17 5l1.5-1.5M19 7.5h2M16.5 3V1.5"/>',
  veh: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2"/><path d="M3.8 10.5c5 1.5 11.4 1.5 16.4 0"/><path d="M12 14v6.5"/>',
  exit: '<path d="M10 4H5v16h5"/><path d="M14 8l4 4-4 4"/><path d="M18 12H9"/>',
  jump: '<path d="M6 13l6-6 6 6"/><path d="M6 19l6-6 6 6"/>',
  dash: '<path d="M5 6l6 6-6 6"/><path d="M12 6l6 6-6 6"/>',
  rescue: '<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z"/>',
  grab: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3"/><path d="M12 14v3M8 20h8M9.5 17h5"/>',
  locker: '<rect x="6" y="3" width="12" height="18" rx="1"/><path d="M12 3v18"/><path d="M8.5 6.5h2M13.5 6.5h2M8.5 8.5h2M13.5 8.5h2"/><path d="M10.5 13v2M13.5 13v2"/>',
  smoke: '<path d="M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 8.5a4.5 4.5 0 0 1 0 9.5z"/>',
  scope: '<circle cx="12" cy="12" r="7.5"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/><circle cx="12" cy="12" r="1"/>',
  skill: '<path d="M13 2L5 13.5h6L10 22l9-12.5h-6z"/>',
  wsw: '<path d="M3 10h12l2-2h3v5h-4l-1 1H9l-1 3H5l1-4H3z"/><path d="M7 20h10l-2.5-2.5"/>'
};
function setIcon(id, name) {
  const el = $(id); if (!el || el.dataset.icon === name) return;
  el.dataset.icon = name;
  el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || RACE_IC[name]) + '</svg>' + (BTN_TIP[id] ? '<span class="bl" aria-hidden="true">' + BTN_TIP[id] + '</span>' : '');
}
/** 前五局在按鍵下面標字，熟了就收起來，只留圖示和顏色 */
const BTN_TIP = { jump: '跳', run: '跑', skill: '技能', smoke: '煙霧', bomb: '炸彈', swap: '近戰', scope: '瞄準', rescue: '救人', atk: '打', tower: '砲塔', veh: '開車', uav: '偵察', air: '空襲', locker: '躲', wsw: '換槍' };
let ammoK = '';
/** 開槍鍵上的子彈數、武器卡上的槍圖：有變才更新 */
function ammoHud() {
  const gi = settings.gun | 0, G = W.GUNS[gi] || W.GUNS[0], mel = wpnMode === 'melee', cap = G.clip[view.mode === 'hunt' || view.mode === 'br' || view.mode === 'td' ? 1 : 0], n = Math.max(0, me.ammo | 0), k = [gi, mel, n, cap, !!me.reloading].join(); if (k === ammoK) return; ammoK = k;
  const g = $('gun'), w = $('wsw'); g.dataset.am = mel ? '' : me.reloading ? '' : String(n); g.classList.toggle('low', !mel && !me.reloading && n > 0 && n <= Math.max(1, Math.ceil(cap * 0.25)));
  let p = w.querySelector('.wPic'); if (!p) { w.textContent = ''; w.dataset.icon = 'wsw'; p = document.createElement('i'); p.className = 'wPic'; w.appendChild(p); w.appendChild(document.createElement('b')).className = 'wAm'; const l = document.createElement('span'); l.className = 'bl'; l.textContent = BTN_TIP.wsw; w.appendChild(l); }
  if (w._gi !== gi) { if (w._gi !== undefined) { w.classList.remove('swp'); void w.offsetWidth; w.classList.add('swp'); } w._gi = gi; }
  p.style.backgroundPosition = (gi / (W.GUNS.length - 1) * 100).toFixed(3) + '% 0'; w.querySelector('.wAm').textContent = n + '/' + Math.max(cap, n); w.classList.toggle('mel', mel); w.setAttribute('aria-label', '換武器，現在是' + G.name);
  setIcon('swap', mel ? 'gun' : 'knife'); const bl = $('swap').querySelector('.bl'); if (bl) bl.textContent = mel ? '拿槍' : '近戰';
}
function initIcons() {
  ['run', 'atk', 'gun', 'swap', 'uav', 'air', 'tower', 'bomb', 'veh', 'jump', 'dash', 'rescue', 'locker', 'smoke', 'scope', 'skill', 'reload', 'wsw'].forEach(function (id) {
    const el = $(id); if (!el) return;
    if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', el.textContent.trim());
    el.title = el.getAttribute('aria-label'); setIcon(id, id);
  });
  // 設定裡的「手機上顯示的按鈕」勾選框也改用同一套圖示（不再顯示舊的文字）
  Array.prototype.forEach.call(document.querySelectorAll('#btnChks .btnChk'), function (lb) {
    const inp = lb.querySelector('input'), sp = lb.querySelector('span'), id = inp && inp.dataset.btn;
    if (!sp || !id || !ICONS[id]) return;
    sp.textContent = ''; sp.setAttribute('aria-label', (lb.dataset.label || id));
    sp.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[id] + '</svg>';
  });
}
function bindInput() {
  initIcons();
  { const g = $('setGyro'); let saved = false; try { saved = localStorage.getItem('rr_gyro') === '1'; } catch (e) {} gyroOn = saved; if (g) { g.checked = saved; g.addEventListener('change', function () { gyroSet(g.checked); }); } }
  window.addEventListener('keydown', function (e) {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (keyCapture) { e.preventDefault(); const cb = keyCapture; keyCapture = null; cb(e.code); return; }   // 設定頁正在改按鍵
    if (e.code === 'Escape' && active) { const mb = $('hudMore'); if (mb) mb.click(); return; }
    const kc = keyCode(e.code);
    keys[kc] = true;
    if (canControl() && kc.indexOf('Arrow') === 0) e.preventDefault();
    if (active && kc === 'KeyM') RR.Game.toggleMic();
    if (kc === 'KeyQ' && !e.repeat) trySmoke();
    if (kc === 'KeyE' && !e.repeat && canControl()) swapPress();
    if (kc === 'KeyU' && !e.repeat) useUav();
    if (kc === 'KeyH' && !e.repeat) reloadPress();
    if (kc === 'KeyK' && !e.repeat) weaponPress();
    if (kc === 'KeyJ' && !e.repeat) useAir();
    if (kc === 'KeyR' && !e.repeat) trySkill();
    if (kc === 'KeyY' && !e.repeat && canControl()) { e.preventDefault(); lockerPress(); }
    if (kc === 'KeyG' && !e.repeat && canControl() && !(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) { if ($('scrMini').classList.contains('hide')) openMini(); else closeMini(); }
    if (kc === 'KeyF') { if (canControl()) { e.preventDefault(); attack(); } }
    if (kc === 'Space') { if (canControl()) { e.preventDefault(); if (!e.repeat) jumpQ = true; } }
    if (kc === 'KeyC' && !e.repeat && canControl()) dashQ = true;
    if (kc === 'KeyX' && canControl()) { gunHeld = true; if (!e.repeat) fireInput(); }
    if (kc === 'KeyB' && !e.repeat && canControl() && RR.Game.onBomb) RR.Game.onBomb(Math.round(me.yaw * 100) / 100);
    if (kc === 'KeyZ' && !e.repeat && canControl()) scopeOn = !scopeOn;
    if (kc === 'KeyT' && !e.repeat && canControl() && view.mode === 'td' && RR.Game.onTower) RR.Game.onTower();
    if (kc === 'KeyV' && !e.repeat && canControl()) vhQ = true;
  });
  window.addEventListener('keyup', function (e) { const kc = keyCode(e.code); keys[kc] = false; if (kc === 'KeyX') gunHeld = false; });
  window.addEventListener('blur', function () { for (const k in keys) keys[k] = false; });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  canvas.addEventListener('mousedown', function (ev) {
    if (active && view.phase === 'play' && !me.alive) { nextSpec(); return; }
    if (!canControl()) return;
    if (ev.button === 2) { gunHeld = true; fireInput(); return; }
    dragging = true;
    if (document.pointerLockElement !== canvas) lockPointer(); else attack();   // 鎖定滑鼠後，左鍵 = 揮擊
  });
  window.addEventListener('mouseup', function () { dragging = false; gunHeld = false; });
  window.addEventListener('mousemove', function (e) {
    if (!canControl()) return;
    if (document.pointerLockElement === canvas || dragging) look(e.movementX || 0, e.movementY || 0, 0.0024);
  });
  const enableTouch = function () { document.body.classList.add('touch'); };
  if (('ontouchstart' in window) || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)) enableTouch();
  window.addEventListener('touchstart', enableTouch, { passive: true });
  // 手指已經離開但沒收到結束事件時（例如手指先放在按鈕上再離開），搖桿／視角會被「卡住」，之後的觸控全都進不來；
  // 每次有新觸控時，先用 e.touches（目前所有還在按著的手指）把已經不存在的 id 清掉
  const dropStaleTouch = function (e) {
    const alive = {};
    for (let i = 0; i < e.touches.length; i++) alive[e.touches[i].identifier] = true;
    if (touch.joyId !== null && !alive[touch.joyId]) { touch.joyId = null; touch.jx = touch.jy = 0; $('joy').style.display = $('knob').style.display = 'none'; }
    if (touch.lookId !== null && !alive[touch.lookId]) touch.lookId = null;
  };
  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    dropStaleTouch(e);
    if (active && view.phase === 'play' && !me.alive) { nextSpec(); return; }
    if (!canControl()) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.clientX < window.innerWidth / 2 && touch.joyId === null) {
        touch.joyId = t.identifier; touch.ox = t.clientX; touch.oy = t.clientY; touch.jx = touch.jy = 0;
        const j = $('joy'), k = $('knob');
        j.style.left = k.style.left = t.clientX + 'px'; j.style.top = k.style.top = t.clientY + 'px';
        j.style.display = k.style.display = 'block';
      } else if (touch.lookId === null) { touch.lookId = t.identifier; touch.lx = t.clientX; touch.ly = t.clientY; }
    }
  }, { passive: false });
  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === touch.joyId) {
        let dx = t.clientX - touch.ox, dy = t.clientY - touch.oy;
        const d = Math.hypot(dx, dy), R = 50;
        if (d > R) { dx *= R / d; dy *= R / d; }
        touch.jx = dx / R; touch.jy = dy / R;
        $('knob').style.left = (touch.ox + dx) + 'px'; $('knob').style.top = (touch.oy + dy) + 'px';
      } else if (t.identifier === touch.lookId) {
        if (canControl()) look(t.clientX - touch.lx, t.clientY - touch.ly, 0.006);
        touch.lx = t.clientX; touch.ly = t.clientY;
      }
    }
  }, { passive: false });
  const touchEnd = function (e) {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === touch.joyId) { touch.joyId = null; touch.jx = touch.jy = 0; $('joy').style.display = $('knob').style.display = 'none'; }
      if (t.identifier === touch.lookId) touch.lookId = null;
    }
  };
  canvas.addEventListener('touchend', touchEnd); canvas.addEventListener('touchcancel', touchEnd);
  // 整個頁面也聽一次結束事件：手指如果在別的元素上放開，canvas 收不到，這裡負責清掉
  window.addEventListener('touchend', dropStaleTouch, { passive: true });
  window.addEventListener('touchcancel', dropStaleTouch, { passive: true });
  const runBtn = $('run');
  // 跑步鍵：按住跑；點一下切換「自動連續跑」（再點一下關掉）
  let runDownT = 0;
  runBtn.addEventListener('touchstart', function (e) { e.preventDefault(); touch.run = true; runDownT = Date.now(); runBtn.classList.add('on'); }, { passive: false });
  const runOff = function (e) {
    e.preventDefault(); touch.run = false; runBtn.classList.remove('on');
    if (e.type === 'touchend' && Date.now() - runDownT < 250) { touch.runLock = !touch.runLock; runBtn.classList.toggle('lock', touch.runLock); toast(touch.runLock ? '自動跑步：開' : '自動跑步：關'); }
  };
  runBtn.addEventListener('touchend', runOff, { passive: false }); runBtn.addEventListener('touchcancel', runOff, { passive: false });
  runBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  $('micBtn').addEventListener('click', function () { RR.Game.toggleMic(); });
  $('mini').addEventListener('click', function () { $('mini').classList.toggle('big'); });
  [['jump', function () { jumpQ = true; }], ['dash', function () { dashQ = true; }], ['gun', gunPress], ['swap', swapPress], ['uav', useUav], ['air', useAir], ['reload', reloadPress], ['wsw', weaponPress], ['bomb', function () { if (RR.Game.onBomb) RR.Game.onBomb(Math.round(me.yaw * 100) / 100); }], ['veh', function () { vhQ = true; }], ['tower', function () { if (view.mode === 'td' && RR.Game.onTower) RR.Game.onTower(); }]].forEach(function (q) {
    const b = $(q[0]);
    b.addEventListener('touchstart', function (e) { e.preventDefault(); if (q[0] === 'gun') gunHeld = wpnMode === 'gun'; if (canControl()) q[1](); }, { passive: false });
    if (q[0] === 'gun') { const up = function (e) { e.preventDefault(); gunHeld = false; }; b.addEventListener('touchend', up, { passive: false }); b.addEventListener('touchcancel', up, { passive: false }); }
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  });
  const atkBtn = $('atk');
  atkBtn.addEventListener('touchstart', function (e) { e.preventDefault(); attack(); }, { passive: false });
  atkBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  // 手機：救援（按住）與煙霧彈（按一下）
  const lockerBtn = $('locker');
  lockerBtn.addEventListener('touchstart', function (e) { e.preventDefault(); lockerPress(); }, { passive: false });
  const rescueBtn = $('rescue');
  const rescueOff = function (e) { e.preventDefault(); keys.KeyE = false; rescueBtn.classList.remove('on'); };
  rescueBtn.addEventListener('touchstart', function (e) { e.preventDefault(); keys.KeyE = true; rescueBtn.classList.add('on'); }, { passive: false });
  rescueBtn.addEventListener('touchend', rescueOff, { passive: false }); rescueBtn.addEventListener('touchcancel', rescueOff, { passive: false });
  rescueBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  $('scope').addEventListener('click', function () { scopeOn = !scopeOn; });
  const smokeBtn = $('smoke');
  smokeBtn.addEventListener('touchstart', function (e) { e.preventDefault(); trySmoke(); }, { passive: false });
  smokeBtn.addEventListener('click', trySmoke);
  smokeBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  const skillBtn = $('skill');
  skillBtn.addEventListener('touchstart', function (e) { e.preventDefault(); trySkill(); }, { passive: false });
  skillBtn.addEventListener('click', trySkill);
  skillBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  initMini(); initLayout();
}

/* ---------- 電腦按鍵自訂 ----------
 * 程式裡都用預設按鍵判斷；玩家改了按鍵，就把新按鍵翻譯成預設按鍵（keyCode），原本的預設按鍵則停用，避免一鍵兩用。 */
const KEY_ACTIONS = [['前進', 'KeyW'], ['後退', 'KeyS'], ['左移', 'KeyA'], ['右移', 'KeyD'], ['跑步', 'ShiftLeft'], ['跳', 'Space'], ['衝刺', 'KeyC'],
  ['開槍', 'KeyX'], ['近戰攻擊', 'KeyF'], ['切近戰／救人', 'KeyE'], ['換槍', 'KeyK'], ['開鏡', 'KeyZ'], ['煙霧彈', 'KeyQ'], ['技能', 'KeyR'], ['炸藥', 'KeyB'],
  ['躲櫃子', 'KeyY'], ['上車', 'KeyV'], ['無人機', 'KeyU'], ['空中掃射', 'KeyJ'], ['蓋塔（死守）', 'KeyT'], ['小遊戲', 'KeyG'], ['麥克風', 'KeyM'], ['氮氣（賽車）', 'KeyN']];
let keyMap = {}, keyBack = {}, keyCapture = null;
function keyLoad() {
  keyMap = {}; keyBack = {};
  let saved = {}; try { saved = JSON.parse(localStorage.getItem('rr_keys') || '{}') || {}; } catch (e) {}
  KEY_ACTIONS.forEach(function (a) { const cur = saved[a[1]]; if (cur && cur !== a[1]) { keyMap[cur] = a[1]; keyBack[a[1]] = cur; } });
}
function keyCode(c) { if (keyMap[c]) return keyMap[c]; if (keyBack[c]) return '_off_' + c; return c; }
keyLoad();
// 電腦：玩家按 Esc 讓滑鼠離開鎖定時（瀏覽器吃掉 Esc，頁面收不到），自動打開選單；程式自己解除鎖定時不算
let codeUnlock = false;
if (document.exitPointerLock) { const _ex = document.exitPointerLock.bind(document); document.exitPointerLock = function () { codeUnlock = true; setTimeout(function () { codeUnlock = false; }, 300); return _ex(); }; }
document.addEventListener('pointerlockchange', function () {
  if (document.pointerLockElement || codeUnlock || !active) return;
  const m = document.getElementById('hudMenu'); if (m && m.classList.contains('hide')) { const mb = document.getElementById('hudMore'); if (mb) mb.click(); }
});
/* ---------- 遊戲手把（Xbox／PS 標準配置，Steam Deck 也一樣） ----------
 * 左搖桿移動、右搖桿轉視角、RT 開槍（按住連射）、LT 開鏡、A 跳、B 衝刺、X 切近戰／救人（按住）、Y 換槍、
 * LB 煙霧彈、RB 技能、L3 切換跑步、R3 近戰攻擊、十字鍵：上 UAV、下 櫃子、左 炸藥、右 空中掃射、Back 上車、Start 選單 */
const pad = { x: 0, y: 0, prev: [], run: false, shoot: false, scope: false, on: false };
function padDead(v) { return Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82; }
function pollPad(dt) {
  const gps = navigator.getGamepads ? navigator.getGamepads() : null, gp = gps && Array.prototype.find.call(gps, function (g) { return g && g.connected; });
  if (!gp) { pad.x = pad.y = 0; if (pad.shoot) { pad.shoot = false; gunHeld = false; } return; }
  if (RR.PadNav && RR.PadNav.owns()) { pad.x = pad.y = 0; if (pad.shoot) { pad.shoot = false; gunHeld = false; } pad.prev = gp.buttons.map(function (b) { return !!(b && (b.pressed || b.value > 0.5)); }); return; }   // 選單開著：手把交給選單
  pad.on = true;
  const ax = gp.axes, bt = function (i) { const b = gp.buttons[i]; return b ? (typeof b === 'object' ? b.value > 0.5 || b.pressed : b > 0.5) : false; };
  const down = function (i) { const now = bt(i), was = !!pad.prev[i]; pad.prev[i] = now; return now && !was; };
  pad.x = padDead(ax[0] || 0); pad.y = padDead(ax[1] || 0);
  const rx = padDead(ax[2] || 0), ry = padDead(ax[3] || 0);
  if ((rx || ry) && canControl()) look(rx * Math.abs(rx) * dt * 1100, ry * Math.abs(ry) * dt * 760, 0.0024);
  if (!canControl()) { pad.prev = gp.buttons.map(function (_, i) { return bt(i); }); return; }
  if (down(0)) jumpQ = true;
  if (down(1)) dashQ = true;
  if (down(2)) swapPress(); keys.PadRescue = bt(2);
  if (down(3)) weaponPress();
  if (down(4)) trySmoke();
  if (down(5)) trySkill();
  const lt = bt(6); if (lt !== pad.scope) { pad.scope = lt; scopeOn = lt; }
  const rt = bt(7); if (rt && !pad.shoot) { pad.shoot = true; gunHeld = true; fireInput(); } else if (!rt && pad.shoot) { pad.shoot = false; gunHeld = false; }
  if (down(8)) vhQ = true;
  if (down(9)) { const mb = document.getElementById('hudMore'); if (mb) mb.click(); }
  if (down(10)) { pad.run = !pad.run; toast(pad.run ? '跑步：開' : '跑步：關'); }
  if (down(11)) attack();
  if (down(12)) useUav();
  if (down(13)) lockerPress();
  if (down(14) && RR.Game.onBomb) RR.Game.onBomb(Math.round(me.yaw * 100) / 100);
  if (down(15)) { if (view.mode === 'td' && RR.Game.onTower) RR.Game.onTower(); else useAir(); }
}
window.addEventListener('gamepadconnected', function (e) { toast('已連接手把：' + String(e.gamepad.id || '').slice(0, 24)); });
window.addEventListener('gamepaddisconnected', function () { toast('手把已中斷'); pad.x = pad.y = 0; });
/* 回收物稀有度：地上一圈顏色光圈（灰 普通、綠 優良、藍 稀有、金 傳說），稀有以上加一道光柱，遠遠就看得出哪個值錢 */
const RAR_COL = [0xd8d2c4, 0x5ee07a, 0x4aa8ff, 0xffc63a];
const rarGeo = { ring: new THREE.RingGeometry(0.34, 0.5, 28), beam: new THREE.CylinderGeometry(0.05, 0.12, 2.6, 10, 1, true) };
function rarFx(x, z, kind) {
  const kd = W.KINDS[kind]; if (!kd) return null;
  const r = kd.rar | 0, col = RAR_COL[r], g = new THREE.Group();
  const ring = new THREE.Mesh(rarGeo.ring, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; g.add(ring);
  if (r >= 2) { const bm = new THREE.Mesh(rarGeo.beam, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: r === 3 ? 0.4 : 0.26, blending: THREE.AdditiveBlending, depthWrite: false })); bm.position.y = 1.3; g.add(bm); }
  g.position.set(x, 0, z); scene.add(g); return g;
}
/** 依照 [x, z, 種類, 價值] 做出一件地上物品（開局與換物品共用）。 */
const supplyGeo = [];
// 補給箱：綠 急救十字、藍 盾牌、紅 子彈
function buildSupply(k) {
  k = Math.max(0, Math.min(2, k | 0));
  if (!supplyGeo[k]) {
    const P = [], PI = Math.PI, c = [0x2fa45c, 0x3a7fe0, 0xd8412f][k], D = 0x252a30, B = function (w, h, d, x, y, z, q, rz) { P.push([new THREE.BoxGeometry(w, h, d), M4(x, y, z, 0, 0, rz), q]); };
    B(0.66, 0.34, 0.46, 0, -0.04, 0, c); B(0.68, 0.12, 0.48, 0, 0.19, 0, 0xf2f4f5); B(0.7, 0.03, 0.5, 0, 0.125, 0, D); [-1, 1].forEach(function (x) { [-1, 1].forEach(function (z) { B(0.08, 0.5, 0.08, x * 0.31, 0.01, z * 0.21, D); }); B(0.1, 0.1, 0.03, x * 0.16, 0.12, 0.25, 0xf2c21b); }); P.push([new THREE.TorusGeometry(0.1, 0.02, 7, 14, PI), M4(0, 0.25, 0), D]);
    [-1, 1].forEach(function (z) { const zz = z * 0.236; if (k === 0) { B(0.07, 0.2, 0.02, 0, -0.05, zz, 0xffffff); B(0.2, 0.07, 0.02, 0, -0.05, zz, 0xffffff); } else if (k === 1) { P.push([new THREE.CylinderGeometry(0.1, 0.02, 0.2, 5), M4(0, -0.06, zz, 0, 0, 0, 1, 1, 0.15), 0xffffff]); } else for (let i = -1; i < 2; i++) { B(0.045, 0.12, 0.02, i * 0.075, -0.08, zz, 0xf2c21b); P.push([new THREE.ConeGeometry(0.024, 0.07, 8), M4(i * 0.075, 0.015, zz, 0, 0, 0, 1, 1, 0.5), 0xffffff]); } });
    supplyGeo[k] = mergeGeos(P);
  }
  return new THREE.Mesh(supplyGeo[k], litMat({ vertexColors: true, shininess: 50, emissive: [0x0f3a20, 0x10284a, 0x451510][k] }));
}
// 回收品造型：糖果（包裝紙糖）、寶石（一叢水晶）。同色只做一次
const skinG = {};
function skinItemGeo(kind, col) {
  const k = kind + ':' + col; if (skinG[k]) return skinG[k];
  const P = [], PI = Math.PI, c = new THREE.Color(col), dk = c.clone().multiplyScalar(0.72).getHex(), lt = c.clone().lerp(new THREE.Color(0xffffff), 0.6).getHex();
  if (kind === 1) {
    P.push([new THREE.SphereGeometry(0.2, 20, 14), M4(0, 0, 0, 0, 0, 0, 1.12, 1, 1), col]);
    for (let q = 0; q < 4; q++) P.push([new THREE.TorusGeometry(0.203, 0.018, 7, 26, PI * 1.02), M4(0, 0, 0, q * PI / 2 + 0.4, 0, 0, 1.12, 1, 1), 0xffffff]);
    [-1, 1].forEach(function (d) { P.push([new THREE.TorusGeometry(0.05, 0.022, 7, 14), M4(d * 0.225, 0, 0, 0, PI / 2), dk]); for (let q = 0; q < 6; q++) P.push([new THREE.ConeGeometry(0.075, 0.2, 4), M4(d * 0.32, Math.sin(q * 1.047) * 0.055, Math.cos(q * 1.047) * 0.055, q * 1.047, 0, d * PI / 2, 1, 1, 0.35), q % 2 ? lt : col]); });
  } else {
    [[0, 0.06, 0, 0.12, 0.5, 0, 0], [0.13, -0.03, 0.03, 0.085, 0.34, 0, -0.42], [-0.13, -0.04, 0.02, 0.08, 0.3, 0.1, 0.48], [0.03, -0.05, 0.13, 0.07, 0.27, 0.5, -0.06], [-0.03, -0.05, -0.12, 0.075, 0.3, -0.5, 0.1]].forEach(function (q, i) {
      const m = function (y) { return new THREE.Matrix4().multiplyMatrices(M4(q[0], q[1], q[2], q[5], 0, q[6]), M4(0, y, 0)); }, h = q[4];
      P.push([new THREE.CylinderGeometry(q[3], q[3] * 0.86, h * 0.62, 6), m(0), i % 2 ? col : dk], [new THREE.CylinderGeometry(0.004, q[3], h * 0.32, 6), m(h * 0.47), lt]);
    });
    P.push([new THREE.CylinderGeometry(0.2, 0.24, 0.08, 9), M4(0, -0.23, 0), 0x4a4650]);
  }
  return (skinG[k] = mergeGeos(P));
}
function skinItemMat(kind) { return litMat({ vertexColors: true, shininess: kind === 2 ? 130 : 80, specular: 0xaaaaaa, emissive: kind === 2 ? 0x1c1c26 : 0x000000, flatShading: kind === 2 }); }
/** 空投：黃黑警示木箱＋降落傘＋落點光柱（光柱留到被撿走為止，遠遠就看得到） */
function buildAirdrop() {
  const P = [], C = [], PI = Math.PI, B = function (L, w, h, d, x, y, z, c, rx, ry, rz) { L.push([new THREE.BoxGeometry(w, h, d), M4(x, y, z, rx, ry, rz), c]); };
  B(P, 1.15, 0.86, 1.15, 0, 0.47, 0, 0xc23a24); [-1, 1].forEach(function (x) { [-1, 1].forEach(function (z) { B(P, 0.14, 0.96, 0.14, x * 0.54, 0.48, z * 0.54, 0x2a2e33); }); });
  [0.06, 0.9].forEach(function (y) { [-1, 1].forEach(function (s) { B(P, 1.2, 0.1, 0.1, 0, y, s * 0.55, 0x2a2e33); B(P, 0.1, 0.1, 1.2, s * 0.55, y, 0, 0x2a2e33); }); });
  for (let f = 0; f < 4; f++) { const a = f * PI / 2; for (let k = 0; k < 6; k++) B(P, 0.15, 0.2, 0.02, Math.sin(a) * 0.585 + Math.cos(a) * (k - 2.5) * 0.15, 0.47, Math.cos(a) * 0.585 - Math.sin(a) * (k - 2.5) * 0.15, k % 2 ? 0x1c2024 : 0xf2c21b, 0, a, 0); }
  B(P, 0.5, 0.05, 0.16, 0, 0.96, 0, 0xffffff); B(P, 0.16, 0.05, 0.5, 0, 0.962, 0, 0xffffff);
  for (let k = 0; k < 8; k++) C.push([new THREE.SphereGeometry(2.1, 5, 7, k * PI / 4, PI / 4, 0, PI * 0.42), M4(0, 2.7, 0, 0, 0, 0, 1, 0.82, 1), k % 2 ? 0xf4efe2 : 0xe8542e]);
  for (let k = 0; k < 8; k++) { const a = k * PI / 4, x = Math.sin(a) * 2, z = Math.cos(a) * 2, len = Math.hypot(2 - 0.5, 2.1), m = new THREE.Matrix4().makeRotationY(a).multiply(M4(0, 2.05, 1.25, Math.atan2(1.5, 2.2))); C.push([new THREE.CylinderGeometry(0.014, 0.014, len, 4), m, 0xe8e2d0]); }
  const g = new THREE.Group(), box = new THREE.Mesh(mergeGeos(P), litMat({ vertexColors: true, shininess: 30, emissive: 0x141010 })), ch = new THREE.Mesh(mergeGeos(C), litMat({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x201c18 }));
  const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.75, 44, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false })); bm.position.y = 22;
  const drop = new THREE.Group(); drop.add(box); drop.add(ch); g.add(drop); g.add(bm); g.userData = { drop: drop, ch: ch, bm: bm };
  return g;
}
function stepAirdrops(dt) {
  for (let i = 0; i < view.items.length; i++) {
    const it = view.items[i]; if (it.kind !== 23 || !it.mesh.visible) continue;
    const u = it.mesh.userData; u.bm.material.opacity = 0.2 + 0.09 * Math.sin(performance.now() / 260);
    if (it.air > 0) { it.air = Math.max(0, it.air - dt); u.drop.position.y = it.air * 5; u.drop.rotation.set(Math.sin(it.air * 2.2) * 0.1, it.air * 0.35, Math.cos(it.air * 1.7) * 0.1); if (!it.air) { u.drop.rotation.set(0, 0, 0); u.ch.visible = false; if (Math.hypot(me.x - it.x, me.z - it.z) < 25) { Sfx.noise(0.35, 0.35); shakeT = Math.max(shakeT, 0.25); } } }
  }
}
function makeItem(a) {
  const isk = RR.Game.settings.itemSkin | 0;   // 回收品造型：0 預設、1 糖果（圓球粉彩）、2 寶石（八面體亮色）
  const icol = isk === 1 ? [0xffb3d1, 0xb3e5ff, 0xfff0a8, 0xd5b8ff, 0xb8ffd9][a[2] % 5] : isk === 2 ? [0xff4a6a, 0x4ac8ff, 0x6aff8a, 0xffd24a, 0xc86aff][a[2] % 5] : [0xffd166, 0x6ecbff, 0xff9f5a, 0xc9a0ff, 0xff7eb6, 0x9be564, 0xffe94a, 0xfff3b0, 0x5affc9, 0xffb86b, 0xbfc7d1][a[2] % 11];
  if (a[2] === 23) { const am = buildAirdrop(); am.position.set(a[0], 0, a[1]); scene.add(am); return { x: a[0], z: a[1], kind: 23, value: 0, taken: false, mesh: am, air: 0 }; }
  if (a[2] >= 20) {   // 廢墟生存戰補給箱：綠 急救、藍 護甲、紅 火力
    const lm = buildSupply(a[2] - 20);
    lm.position.set(a[0], 0.45, a[1]); scene.add(lm);
    return { x: a[0], z: a[1], kind: a[2], value: 0, taken: false, mesh: lm };
  }
  const mesh = new THREE.Mesh(isk ? skinItemGeo(isk, icol) : (function () { const vs = itemGeos[a[2] % itemGeos.length]; return vs[Math.abs(Math.floor(a[0] * 7 + a[1] * 13)) % vs.length]; })(), isk ? skinItemMat(isk) : salvageMat());
  mesh.position.set(a[0], 0.75, a[1]); scene.add(mesh);
  return { x: a[0], z: a[1], kind: a[2], value: a[3], taken: false, mesh: mesh, fx: rarFx(a[0], a[1], a[2]) };
}
/* 地圖陷阱：彈簧（綠色彈簧圈，踩到衝刺）、大坑（深色坑洞，踩到減速） */
let trapMeshes = [];
function clearTraps() { trapMeshes.forEach(function (m) { scene.remove(m); }); trapMeshes = []; }
const trapGeo = [];
/** 陷阱模型：0 彈跳板（底座、彈簧、警示踏板、箭頭）、1 塌陷的地板（深洞、裂開的地磚、碎石、露出的鋼筋）。[實體, 發光] */
function trapParts(k) {
  if (trapGeo[k]) return trapGeo[k];
  const P = [], G = [], PI = Math.PI, B = function (L, w, h, d, x, y, z, c, rx, ry, rz) { L.push([new THREE.BoxGeometry(w, h, d), M4(x, y, z, rx, ry, rz), c]); };
  if (k === 0) {
    B(P, 1.15, 0.05, 1.15, 0, 0.025, 0, 0x3a4148); [-1, 1].forEach(function (x) { [-1, 1].forEach(function (z) { P.push([new THREE.CylinderGeometry(0.045, 0.045, 0.03, 8), M4(x * 0.49, 0.06, z * 0.49), 0xa9b3bb]); for (let t = 0; t < 4; t++) P.push([new THREE.TorusGeometry(0.09, 0.016, 6, 14), M4(x * 0.3, 0.07 + t * 0.045, z * 0.3, PI / 2 + 0.12), 0xc8d0d6]); }); });
    B(P, 0.98, 0.05, 0.98, 0, 0.27, 0, 0x2f8f56); for (let q = 0; q < 4; q++) { const a = q * PI / 2; for (let t = 0; t < 6; t++) B(P, 0.082, 0.054, 0.09, Math.cos(a) * 0.45 + Math.sin(a) * (t - 2.5) * 0.164, 0.271, Math.sin(a) * 0.45 - Math.cos(a) * (t - 2.5) * 0.164, t % 2 ? 0x1c2024 : 0xf2c21b, 0, a, 0); }
    [-0.14, 0.12].forEach(function (z) { [-1, 1].forEach(function (x) { B(G, 0.32, 0.01, 0.08, x * 0.1, 0.302, z, 0x8dffb4, 0, x * 0.75, 0); }); });
  } else {
    P.push([new THREE.CircleGeometry(0.84, 22), M4(0, 0.02, 0, -PI / 2), 0x050607], [new THREE.RingGeometry(0.5, 0.86, 22), M4(0, 0.024, 0, -PI / 2), 0x17140f]);
    for (let q = 0; q < 13; q++) { const a = q / 13 * PI * 2, w = 0.3 + (q * 7 % 5) * 0.05, o = 0.93 + (q * 5 % 4) * 0.045; B(P, w, 0.07, 0.28, Math.sin(a) * o, 0.035 + (q % 3) * 0.012, Math.cos(a) * o, [0x6f6a60, 0x837d70, 0x5d594f][q % 3], 0.2 + (q % 3) * 0.12, a, (q % 2 ? 1 : -1) * 0.09); }
    for (let q = 0; q < 9; q++) { const a = q * 2.4, d = 1.08 + (q % 3) * 0.12, z = 0.05 + (q % 4) * 0.02; P.push([new THREE.DodecahedronGeometry(z, 0), M4(Math.sin(a) * d, z * 0.6, Math.cos(a) * d, a, a), q % 2 ? 0x77716a : 0x5d594f]); }
    for (let q = 0; q < 5; q++) { const a = q * 1.256 + 0.4; P.push([new THREE.CylinderGeometry(0.014, 0.014, 0.5, 6), M4(Math.sin(a) * 0.68, 0.06, Math.cos(a) * 0.68, PI / 2 - 0.25, a, 0), 0x9a4a2c]); }
    for (let q = 0; q < 6; q++) { const a = q * 1.047 + 0.2; B(P, 0.022, 0.006, 0.42 + (q % 3) * 0.12, Math.sin(a) * 1.3, 0.012, Math.cos(a) * 1.3, 0x14110e, 0, a + (q % 2 ? 0.25 : -0.2), 0); }
  }
  return (trapGeo[k] = [mergeGeos(P), G.length ? mergeGeos(G) : null]);
}
function buildTraps() {
  clearTraps(); const m = litMat({ vertexColors: true, shininess: 30, emissive: 0x0c0e0f }), gm = new THREE.MeshBasicMaterial({ vertexColors: true });
  (view.traps || []).forEach(function (t, i) {
    const q = trapParts(t[2] ? 1 : 0), g = new THREE.Mesh(q[0], m); if (q[1]) g.add(new THREE.Mesh(q[1], gm));
    g.position.set(t[0], 0, t[1]); g.rotation.y = t[2] ? i * 1.7 : 0; scene.add(g); trapMeshes.push(g);
  });
}
// 看不到的就不畫。從玩家往四周射線，記下每一格「要多高才看得到」：室內牆到天花板，牆後一律看不到；
// 戶外連牆高一起算，只有比視線矮的擺設才不畫（棕櫚樹、路燈露出牆頭的照畫）。外加一格邊界，轉彎時才不會突然冒出來
let cullN = 0;
function farCull(x, z) {
  if (--cullN > 0 || !level) return; cullN = 7;
  const open = !!(baseLight && baseLight.open), fd = scene.fog && scene.fog.density ? scene.fog.density : 0, ey = camera.position.y;
  const R = fd > 0.02 ? Math.min(open ? 150 : 80, 3 / fd) : quality === 'low' ? 38 : quality === 'mid' ? 64 : 150;
  let cell = null, ch = null;
  if (!raceLvlNow() && (open || (ey < WH && !W.isWall(Math.floor(x / CS), Math.floor(z / CS))))) {
    cell = {}; ch = {};
    const mark = function (c, r, h) {
      const k = c + ',' + r; if (cell[k] && cell[k][1] <= h) return; if (cell[k]) cell[k][1] = h; else cell[k] = [h, h];
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const q = (c + a) + ',' + (r + b), e = cell[q]; if (!e) cell[q] = [h, 1e9]; else if (h < e[0]) e[0] = h; const g = Math.floor((c + a) * CS / 16) + ',' + Math.floor((r + b) * CS / 16); if (ch[g] == null || h < ch[g]) ch[g] = h; }
    };
    const N = 240, st = 1, far = Math.min(R, 130);
    for (let k = 0; k < N; k++) {
      const dx = Math.sin(k * Math.PI * 2 / N), dz = Math.cos(k * Math.PI * 2 / N); let lc = -1, lr = -1, sl = -1e3;   // sl＝目前被擋住的最高仰角（斜率）
      for (let d = 0; d < far; d += st) {
        const c = Math.floor((x + dx * d) / CS), r = Math.floor((z + dz * d) / CS); if (c === lc && r === lr) continue; lc = c; lr = r;
        if (c < 0 || r < 0 || c >= W.COLS || r >= W.ROWS) break;
        if (W.isWall(c, r)) { if (!open) break; if (d > 0) sl = Math.max(sl, (topAt(x + dx * d, z + dz * d) - ey) / (d + CS * 1.42)); continue; }
        mark(c, r, sl < -900 ? -1e3 : ey + sl * d);
      }
    }
  }
  const see = function (px, pz, h) { if (Math.hypot(px - x, pz - z) >= R) return false; if (!cell) return true; const e = cell[Math.floor(px / CS) + ',' + Math.floor(pz / CS)]; return !!e && Math.min(e[0], e[1]) < h; };
  level.children.forEach(function (c) { const f = c.userData.far; if (!f) return; const g = c.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingSphere; c.visible = Math.hypot(b.center.x - x, b.center.z - z) - b.radius < R && (!ch || (ch[f] != null && ch[f] < g.boundingBox.max.y)); });
  view.items.forEach(function (it) { if (!it.taken) itemVis(it, it.kind === 23 || see(it.x, it.z, 2.7)); }); trapMeshes.forEach(function (m) { m.visible = see(m.position.x, m.position.z, 0.5); });
}
function raceLvlNow() { return view.mode === 'race'; }
/** 站在陷阱上的速度倍率：彈簧衝刺 1.2 秒（冷卻 1.5 秒），大坑減速。 */
function trapMul(dt) {
  if (!view.traps || !view.traps.length || me.riding || me.passenger || !me.alive) return 1;
  me.springCd = Math.max(0, (me.springCd || 0) - dt); me.springT = Math.max(0, (me.springT || 0) - dt);
  let m = 1;
  view.traps.forEach(function (t) {
    const d = Math.hypot(t[0] - me.x, t[1] - me.z);
    if (t[2] === 0 && d < 1.0 && me.springCd <= 0) { me.springT = 1.2; me.springCd = 1.5; }
    if (t[2] === 1 && d < 1.0) m *= 0.45;
  });
  if (me.springT > 0) m *= 1.8;
  return m;
}
function itemVis(it, v) { it.mesh.visible = v; if (it.fx) it.fx.visible = v; }
/* ---------- 每幀更新 ---------- */
function updateMe(dt) {
  pollPad(dt);
  if (keys.ArrowLeft) me.yaw += 2.2 * dt;
  if (keys.ArrowRight) me.yaw -= 2.2 * dt;
  if (me.inLk) { if (lkPos) { me.x = lkPos[0]; me.z = lkPos[1]; } return; }   // 躲在櫃子裡不能移動
  if (me.passenger && view.veh) {   // 坐後座：跟著車子走，可以轉頭、開槍
    let vx = view.veh[0], vz = view.veh[1], ry = 0; const rp = view.players.get(view.veh[2]); if (rp) { vx = rp.x; vz = rp.z; ry = rp.yaw || 0; }
    me.x = vx + Math.sin(ry) * 0.9; me.z = vz + Math.cos(ry) * 0.9; return;   // 車尾座位
  }
  let f = 0, s = 0;
  if (keys.KeyW || keys.ArrowUp) f += 1;
  if (keys.KeyS || keys.ArrowDown) f -= 1;
  if (keys.KeyD) s += 1;
  if (keys.KeyA) s -= 1;
  f -= touch.jy + pad.y; s += touch.jx + pad.x;
  let mag = Math.hypot(f, s);
  if (mag > 1) { f /= mag; s /= mag; mag = 1; }
  // 賽車：開車，前後是油門、左右是方向盤（轉向），不能跑步
  let raceMove = false;
  if (view.mode === 'race') { const steer = Math.max(-1, Math.min(1, s)), dk = keys.ShiftLeft || keys.ShiftRight || touch.run || pad.run; raceDrive(Math.max(-0.4, Math.min(1, f)), steer, dt, dk); s = 0; f = Math.max(-0.4, Math.min(1, f)); mag = Math.abs(f); raceMove = true; }
  const moving = mag > 0.15;
  const wantRun = (keys.ShiftLeft || keys.ShiftRight || touch.run || touch.runLock || pad.run) && moving && !me.tired && !me.riding && view.mode !== 'race';
  if (wantRun) { me.stam -= 0.15 * (1 - 0.05 * myGem(1)) * (myPet() === 5 ? 0.88 : 1) * dt; if (me.stam <= 0) { me.stam = 0; me.tired = true; } }
  else { me.stam = Math.min(1, me.stam + 0.28 * (myPet() === 4 ? 1.2 : 1) * (myC() === 7 ? 1.15 : 1) * dt); if (me.tired && me.stam > 0.2) me.tired = false; }
  if (me.rallyT > 0) me.rallyT -= dt;
  const speed0 = (wantRun ? 9.0 : 4.2) * (me.bagN ? 1 - 0.07 * me.bagN : 1.05) * CHAR_SPEED[myC()] * (myPet() === 1 ? 1.05 : 1) * (myEq(1) ? 1.06 : 1) * (iceNear() && myPet() !== 6 ? 0.75 : 1) * (me.rallyT > 0 ? 1.2 : 1);   // 靠近藍色（冰）怪物減速 25%
  const speed = (view.mode === 'race' ? 11 : me.riding ? 11.5 * (iceNear() ? 0.75 : 1) : speed0) * (quakeT > 0 ? 0.6 : 1) * trapMul(dt);   // 推車：固定高速、不受背包影響；地震時變慢
  const sy = Math.sin(me.yaw), cy = Math.cos(me.yaw);
  // 跳：耗 18% 體力，在空中時怪物抓不到；衝刺：往移動方向（沒動就往前）瞬間衝約 4 公尺，耗 25% 體力，冷卻 2.5 秒
  if (me.riding) { jumpQ = false; dashQ = false; }   // 推車上不能跳、衝
  if (jumpQ) { jumpQ = false; const g0 = groundAt(me.x, me.z), fx0 = -Math.sin(me.yaw), fz0 = -Math.cos(me.yaw);
    if (me.vy === 0 && me.y <= g0 + 0.01 && !me.tired && me.stam >= 0.18) { me.vy = 6.2; me.y += 0.001; me.stam -= 0.18; me.air2 = false; Sfx.tone(300, 0.12, 'triangle', 0.08, 520); }
    // 空中再按一次：靠著牆按就會往上爬到牆頂（3.6 公尺）；一般的二段跳高 1.3 公尺左右
    else if (me.y > g0 + 0.05 && !me.air2 && !me.tired && me.stam >= 0.18) { me.air2 = true; const wall = W.blocked(me.x + fx0 * 0.9, me.z + fz0 * 0.9, 0.2); me.vy = wall ? Math.sqrt(30 * Math.max(0.6, WH + 0.3 - me.y)) : 6.2; me.stam -= 0.18; Sfx.tone(420, 0.1, 'triangle', 0.08, 640); } }
  if (dashCd > 0) dashCd -= dt;
  if (dashQ) { dashQ = false; if (dashCd <= 0 && !me.tired && me.stam >= 0.25) {
    const df = moving ? f / mag : 1, ds = moving ? s / mag : 0;
    dashDir = [-sy * df + cy * ds, -cy * df - sy * ds]; dashT = 0.18; dashCd = 2.5; me.stam -= 0.25; Sfx.noise(0.14, 0.12); Sfx.tone(520, 0.14, 'sawtooth', 0.05, 180);
  } else nudge('dash'); }
  let dx = (-sy * f + cy * s) * speed * dt, dz = (-cy * f - sy * s) * speed * dt;
  if (raceMove) { const hh = me.yaw + (me.slideAng || 0); dx = -Math.sin(hh) * me.spd * dt; dz = -Math.cos(hh) * me.spd * dt; }
  if (dashT > 0) { dashT -= dt; dx += dashDir[0] * 22 * dt; dz += dashDir[1] * 22 * dt; }
  const R = 0.42;
  if (editing) { dx = 0; dz = 0; }   // 調整按鈕位置時不移動
  const bx0 = me.x, bz0 = me.z;
  // 人在牆上（怪物打不到）超過 5 秒就跳警告，離開牆頂就重算
  const inS = hitSolid(me.x, me.z, me.y);   // 萬一已經卡在擺設裡就放行，讓玩家走得出來
  const onTop = me.y >= topAt(me.x, me.z) - 0.25 && (W.isWall(Math.floor(me.x / CS), Math.floor(me.z / CS)) || W.blocked(me.x, me.z, 1.1));   // 在牆頂（或牆邊起跳上牆）才可以走過牆；空中飄在空地上不行
  if (onTop && me.alive) { me.wallT = (me.wallT || 0) + dt; if (me.wallT > 5 && !me.wallWarned) { me.wallWarned = true; toast('在牆上太久會被發現，快下來', 'bad'); Sfx.tone(180, 0.25, 'square', 0.1); } }
  else { me.wallT = 0; me.wallWarned = false; }
  const inW = W.blocked(me.x, me.z, R);   // 萬一掉進牆體裡（例如從牆頂墜落），放行讓玩家走出來
  if ((onTop || inW || !W.blocked(me.x + dx, me.z, R)) && (inS || !hitSolid(me.x + dx, me.z, me.y))) me.x += dx;
  if ((onTop || inW || !W.blocked(me.x, me.z + dz, R)) && (inS || !hitSolid(me.x, me.z + dz, me.y))) me.z += dz;
  if (raceMove) raceImpact(bx0, bz0, dx, dz);
  if (raceMove) raceCarBump();
  // 重力：腳下是地板或擺設頂端；走出箱子邊緣會掉下來
  { const gnd = groundAt(me.x, me.z);
    if (me.y > gnd || me.vy > 0) { me.vy -= 15 * dt; me.y += me.vy * dt; if (me.y <= gnd) { if (me.vy < -2) Sfx.noise(0.05, 0.06); me.y = gnd; me.vy = 0; me.air2 = false; } }
    else { me.y = gnd; me.vy = 0; me.air2 = false; }
    me.gnd = gnd; }
  if (moving) {
    const before = Math.floor(me.walkT / Math.PI);
    me.walkT += dt * (wantRun ? 13 : 8.5) * mag;
    if (Math.floor(me.walkT / Math.PI) !== before) { Sfx.tone(wantRun ? 85 : 70, 0.06, 'sine', wantRun ? 0.09 : 0.045); Sfx.noise(0.035, wantRun ? 0.05 : 0.028); }
  }
  me.running = wantRun;
  if (uavT > 0) uavT -= dt;
  if (airCdT > 0) airCdT -= dt;
  if (ksN && (!me.alive || Date.now() - ksT > 15000)) ksN = 0;
  { const u = $('uav'), a = $('air'); if (u) u.classList.toggle('hide', !(ksN >= 3 && me.alive)); if (a) a.classList.toggle('hide', !(ksN >= 6 && me.alive)); }
  // 跑步時視野變寬，讓速度感更明顯
  const sniping = scopeOn && (settings.gun | 0) === 4;
  // 賽車：視野隨車速變寬，氮氣／加速時再寬一點，速度感更明顯
  const raceSp = view.mode === 'race' ? Math.min(1.7, Math.abs(me.spd || 0) / RACE_VMAX) : 0, raceBoost = view.mode === 'race' && ((me.nitroT || 0) > 0 || (me.boostT || 0) > 0);
  const fovT = view.mode === 'race' ? 68 + raceSp * 14 + (raceBoost ? 8 : 0) : sniping ? 24 : dashT > 0 ? 96 : wantRun ? 88 : 75;
  { const sf2 = $('speedFx'); if (sf2) sf2.style.opacity = view.mode === 'race' && (me.nitroT || 0) > 0 ? '0.8' : '0'; }   // 白色速度線只在氮氣加速時出現
  if (view.mode === 'race') driftSmoke(dt);
  { const sb = $('scope'); if (sb) { sb.classList.toggle('hide', (settings.gun | 0) !== 4); sb.classList.toggle('on', sniping); } const sf = $('scopeFx'); if (sf) sf.classList.toggle('on', sniping);
    const ai = $('aim'); if (ai) ai.classList.toggle('hide', !(canControl() && me.alive && wpnMode === 'gun' && !sniping && !me.riding)); }   // 推車上不能開槍，準星與槍鍵都隱藏
  if (Math.abs(camera.fov - fovT) > 0.1) { camera.fov += (fovT - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix(); }
  if (gunT > 0) gunT -= dt;
  // 回收車光圈＝安全區：走進去提示一次，光圈變綠、會呼吸發亮
  if (vanRing && view.phase === 'play') {
    const inB = view.mode !== 'br' && me.alive && Math.hypot(me.x - W.VAN[0], me.z - W.VAN[1]) < (W.BASE_R || 2.6);
    if (inB && !inBaseNow && view.mode !== 'race' && !baseTip) { baseTip = true; toast('光圈裡怪物打不到你，還會回血', 'good'); }
    inBaseNow = inB;
    const t = performance.now() / 1000; vanRing.material.color.setHex(inB ? 0x5fd37a : baseCol); vanRing.scale.setScalar(inB ? 1 + Math.sin(t * 4) * 0.03 : 1);
  }
  if (view.pz != null && view.mode === 'coop' && me.alive && view.phase === 'play') {
    const dv = Math.hypot(me.x - W.VAN[0], me.z - W.VAN[1]);
    if (dv > view.pz && dv > (W.BASE_R || 2.6)) { poisonT -= dt; if (poisonT <= 0) { poisonT = 3; toast('你在毒圈裡！往基地光圈跑'); } hurtFlash = Math.max(hurtFlash, 0.2); }
    else poisonT = 0;
  }
  tickWeather(dt); tickPad(dt);
  if (view.zone) stepAirdrops(dt);
  if (view.zone && me.alive && Math.hypot(me.x - view.zone[0], me.z - view.zone[1]) > view.zr) { outT -= dt; if (outT <= 0) { outT = 2.5; toast('你在安全區外，正在扣血！往白圈裡跑'); Sfx.tone(300, 0.15, 'square', 0.08); } hurtFlash = Math.max(hurtFlash, 0.35); }
  if (gunMesh) { const kk = gunMesh.userData.kick || 0, tt = performance.now() / 1000, mv = (keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD || Math.abs(touch.jx) + Math.abs(touch.jy) > 0.1) ? 1 : 0.25;
    gunMesh.userData.kick = Math.max(0, kk - dt * 8); gunSway *= Math.max(0, 1 - dt * 6); gunMesh.position.set(-0.26 + gunSway + Math.sin(tt * 5) * 0.006 * mv, -0.27 + (gunMesh.userData.up || 0) + kk * 0.025 + Math.abs(Math.cos(tt * 5)) * 0.008 * mv, -0.5 - (gunMesh.userData.up || 0) * 1.4 + kk * 0.06); gunMesh.rotation.x = kk * 0.18; gunMesh.rotation.z = Math.sin(tt * 2.5) * 0.01 * mv; }
  if (gunHeld && gunT <= 0 && wpnMode === 'gun') shoot();   // 每一種槍按住都會連續射擊（速度依各槍的射擊間隔）
  if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
  if (muzzleLight && muzzleT > 0) { muzzleT -= dt; if (muzzleT <= 0) muzzleLight.intensity = 0; }
  const sk2 = shakeT * 0.22;
  if (view.mode === 'race') {   // 賽車：跟在車後面的追車視角（看得到自己的車）
    const ry = me.yaw + (me.slideAng || 0) * 0.5, sy2 = Math.sin(ry), cy2 = Math.cos(ry);
    // 鏡頭往車後拉，遇到牆就停在牆前（窄道或轉角時不會卡進牆裡只看到牆）
    let back = 5.2;
    for (let d = 0.6; d <= 5.2; d += 0.2) { const cx = me.x + sy2 * d, cz = me.z + cy2 * d; if (W.isWall(Math.floor(cx / W.CS), Math.floor(cz / W.CS))) { back = Math.max(4.2, d - 0.5); break; } }   // 護欄很矮，鏡頭可以越過去
    camera.position.set(me.x + sy2 * back, 2.6 + (5.2 - back) * 0.35, me.z + cy2 * back);
    camera.lookAt(me.x - sy2 * 2, 0.9, me.z - cy2 * 2);
    if (gunMesh) gunMesh.visible = false;
  } else {
    if (me.riding && gunMesh) gunMesh.visible = false;
    // 腳步聲：鏡頭晃動每到最低點踩一步
    { const ph = Math.floor(me.walkT * 2 / Math.PI); if (moving && me.vy === 0 && ph !== stepPh) Sfx.step(0.2); stepPh = ph; }
    camera.position.set(me.x + (Math.random() - 0.5) * sk2, 1.65 + me.y + (moving && me.vy === 0 ? Math.sin(me.walkT * 2) * 0.045 : 0) + (Math.random() - 0.5) * sk2, me.z + (Math.random() - 0.5) * sk2);
    camera.rotation.set(me.pitch, me.yaw, 0);
  }
  $('stamBar').style.width = (me.stam * 100).toFixed(0) + '%';
  $('stam').className = me.tired ? 'tired' : '';
  // 背包滿的提示
  fullHintT -= dt;
  if (me.bagN >= myCap() && fullHintT <= 0) {
    for (let i = 0; i < view.items.length; i++) {
      const it = view.items[i];
      if (!it.taken && Math.hypot(it.x - me.x, it.z - me.z) < 1.5) { toast('背包滿了，先回回收車賣掉'); fullHintT = 3; break; }
    }
  }
}

let specD = 0.3;
function spectate() {
  let t = specId ? view.players.get(specId) : null;
  if (!t || !t.alive) { nextSpec(); t = specId ? view.players.get(specId) : null; }
  if (!t) { $('spec').classList.add('hide'); return lastL; }
  // 跟在隊友身後看：往後退到 2.6 公尺，碰到牆就停在牆前
  const bx = Math.sin(t.yaw), bz = Math.cos(t.yaw); let bd = 0.3; while (bd < 2.6 && !W.blocked(t.x + bx * (bd + 0.2), t.z + bz * (bd + 0.2), 0.25)) bd += 0.2;
  specD += (bd - specD) * 0.2; if (specD > bd) specD = bd;
  camera.position.set(t.x + bx * specD, 1.6 + specD * 0.22, t.z + bz * specD); camera.rotation.set(-0.05 * specD, t.yaw, 0);
  // 可以被救的模式：最近的隊友離我多遠
  let near = 1e9; if (canRescue()) view.players.forEach(function (q) { if (q.id !== myId && q.alive) near = Math.min(near, Math.hypot(q.x - me.x, q.z - me.z)); });
  const sosTxt = near < 1e9 ? '✚ ' + Math.round(near) + ' m' : ''; if ($('specSos').textContent !== sosTxt) $('specSos').textContent = sosTxt; $('specSos').classList.toggle('close', near < 6);
  $('spec').classList.remove('hide');
  $('specName').textContent = t.name;
  return t;
}

function lerpAngle(a, b, k) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}
const camF = window.THREE ? new THREE.Vector3() : null;
function interpolate(dt, now) {
  const mv = RR.Smooth.step; camera.getWorldDirection(camF);
  view.players.forEach(function (p) {
    if (p.id === myId) { p.x = me.x; p.z = me.z; p.yaw = me.yaw; return; }
    mv(p, dt); p.yaw = lerpAngle(p.yaw, p.tyaw, 1 - Math.exp(-dt * 13));
    if (p.avatar) {
      const dn = !p.alive && canRescue();
      p.avatar.visible = (p.alive || dn) && view.phase !== 'lobby' && !(specId === p.id && !me.alive && specD < 1.1);
      if (p.avatar.visible && !(SHADOWS && baseLight && baseLight.open)) {   // 在背後的人不畫也不算動作（有太陽影子時例外，影子可能在前面）
        const bx = p.x - camera.position.x, bz = p.z - camera.position.z; if (bx * camF.x + bz * camF.z < -2.2) p.avatar.visible = false;
      }
      p.downT = dn ? Math.min(1, (p.downT || 0) + dt / 0.45) : Math.max(0, (p.downT || 0) - dt / 0.5);   // 倒下 0.45 秒、被救起時站起來 0.5 秒
      const dk = p.downT * p.downT; p.avatar.rotation.order = 'YXZ'; p.avatar.rotation.x = -1.5 * dk;
      p.avatar.position.set(p.x - Math.sin(p.yaw) * 0.8 * dk, 0.16 * dk, p.z - Math.cos(p.yaw) * 0.8 * dk); p.avatar.rotation.y = p.yaw + Math.PI; downMark(p, dn, now);
      p.avatar.userData.talk.visible = !!(p.flags & 2);
      { const lb = p.avatar.userData.label, d = Math.hypot(p.x - camera.position.x, p.z - camera.position.z), z = d < 4 ? Math.max(0.28, d / 4) : Math.min(2.2, d / 11 < 1 ? 1 : d / 11); if (lb) { lb.scale.set(1.7 * z, 0.42 * z, 1); lb.position.y = d < 4 ? 2.02 + 0.07 * d : 2.3; } }   // 名牌：太近縮小不擋畫面，太遠放大才看得到
      if (p.swingT > 0) p.swingT = Math.max(0, p.swingT - dt);
      p.avatar.userData.weapon.rotation.x = 0.5 + (p.swingT > 0 ? Math.sin((1 - p.swingT / 0.28) * Math.PI) * 1.5 : 0);
      p.spd = (p.spd || 0) + ((p.tt < 1 ? p.v || 0 : 0) - (p.spd || 0)) * Math.min(1, dt * 10); const sp = p.spd < 0.15 ? 0 : Math.min(1, p.spd * 0.18); p.walk = (p.walk || 0) + dt * (5 + sp * 9) * (sp > 0.05 ? 1 : 0);
      const L = p.avatar.userData.limbs, sw = Math.sin(p.walk) * sp;
      if (p.avatar.userData.mixer && p.avatar.visible) { soldierAnim(p.avatar, sp > 0.6 ? 'Run' : sp > 0.05 ? 'Walk' : 'Idle'); p.avatar.userData.mixer.update(dt); }
      const melee = p.swingT > 0; p.avatar.userData.weapon.visible = melee; p.avatar.userData.gun.visible = !melee && !(p.downT > 0);
      p.kickT = Math.max(0, (p.kickT || 0) - dt * 7);
      if (melee) { if (p.avatar.userData.mixer) followHand(p.avatar); } else if (p.avatar.visible && !(p.downT > 0)) holdGun(p.avatar, p.kickT);
      if (L) { L[0].rotation.x = sw * 0.9; L[1].rotation.x = -0.45 - sw * 0.25 - (p.swingT > 0 ? Math.sin((1 - p.swingT / 0.28) * Math.PI) * 1.1 : 0); L[2].rotation.x = -sw * 0.7; L[3].rotation.x = sw * 0.7; }
      p.airY = (p.airY || 0) + (((p.flags & 8) ? 0.75 : 0) - (p.airY || 0)) * Math.min(1, dt * 10);
      p.avatar.position.y = Math.abs(Math.sin(p.walk)) * 0.04 * sp + p.airY + 0.16 * dk;
      p.avatar.scale.y = 1 + Math.sin(now * 2.1 + (p.walk || 0)) * 0.012 * (1 - sp);   // 站著時微微呼吸
      const pt = p.avatar.userData.pet; if (pt) { pt.position.y = (pt.userData.fly ? Math.sin(now * 3) * 0.08 : 0) - p.airY; petAnim(pt, now, sp); }
    }
  });
  ownPetTick(now, dt); corpseTick(dt);
  for (let i = 0; i < view.monsters.length; i++) {
    const m = view.monsters[i];
    if (!m.group.visible) { m.bar.visible = false; continue; }
    drawMonBar(m);
    mv(m, dt); m.rot = lerpAngle(m.rot, m.trot, 1 - Math.exp(-dt * 9));
    m.group.position.set(m.x, m.fly ? 1.5 + Math.sin(now * 6 + i) * 0.12 : Math.sin(now * (m.chase ? 14 : 5) + i) * 0.05, m.z);
    m.group.rotation.y = m.rot; const wk = m.wOn ? Math.min(1, m.wT / m.wD) : 0; if (m.lgT > 0) m.lgT -= dt; const lg = m.lgT > 0 ? m.lgT / 0.3 : 0; m.group.rotation.x = (m.hitT > 0 ? -m.hitT * 1.3 : 0) - 0.34 * Math.sin(wk * 1.57) + 0.5 * lg;   // 中彈往後仰一下
    if (m.wings) { const fl = Math.sin(now * (m.chase ? 22 : 12) + i) * 0.5; m.wings.children[0].rotation.z = 0.25 + fl; m.wings.children[1].rotation.z = -0.25 - fl; }
    if (m.mound && m.mound.visible) m.mound.position.set(m.x, 0.03, m.z);
    { const sc = m.sc || 1; let hs = sc; if (m.hitT > 0) { m.hitT -= dt; hs = sc * (1 + Math.max(0, m.hitT) * 1.2); } m.group.scale.x = hs; m.group.scale.z = hs; }
    // 手腳：走路時前後擺，追人時擺得更快；會攻擊的手往前舉
    for (let q = 0; q < m.limbs.length; q++) { const L = m.limbs[q], sw = Math.sin(now * (m.chase ? 12 : 4) + i + L.ph); L.g.rotation.x = L.up && wk > 0 ? -1.15 - 1.55 * Math.sin(wk * 1.57) + Math.sin(now * 46) * 0.06 * wk : L.up && lg > 0 ? -0.35 - 0.5 * (1 - lg) : L.up && m.chase ? -1.15 + sw * 0.25 : sw * L.amp * (m.chase ? 1.25 : 0.7); }
  }
  for (let i = 0; i < view.items.length; i++) {
    const it = view.items[i];
    if (it.taken) continue;
    if (it.kind === 23) continue;
    it.mesh.rotation.y += dt * 1.6; it.mesh.rotation.x += dt * 0.5;
    it.mesh.position.set(it.x, 0.75 + Math.sin(now * 2 + i) * 0.08, it.z);
    if (it.fx) { it.fx.position.set(it.x, 0, it.z); it.fx.children[0].rotation.z += dt * 0.8; const pu = 0.75 + Math.sin(now * 3 + i) * 0.2; it.fx.children[0].material.opacity = pu * 0.8; }
  }
}

function atmosphere(L, dt) {
  const hidNow = me.alive && !me.running && (W.lockers || []).some(function (q) { return Math.hypot(q[0] - me.x, q[1] - me.z) < 1.4; });
  $('hideTag').classList.toggle('hide', !hidNow);
  // 「櫃」鍵只在櫃子旁邊（或已經躲在裡面）才出現；躲著時改成「出」
  const lkNear = me.alive && (me.inLk || (W.lockers || []).some(function (q) { return Math.hypot(q[0] - me.x, q[1] - me.z) < 1.8; }));
  document.body.classList.toggle('lk-near', !!lkNear);
  setIcon('locker', me.inLk ? 'exit' : 'locker');
  $('lkView').classList.toggle('hide', !me.inLk);
  if (!me.inLk) lkIdx = -1;
  lockerMeshes.forEach(function (g, i) { g.visible = i !== lkIdx; });   // 躲在裡面時隱藏自己那個櫃子，才不會看到櫃子內壁
  let dist = 1e9, chase = false;
  for (let i = 0; i < view.monsters.length; i++) {
    const m = view.monsters[i];
    if (!m.group.visible) continue;
    const d = Math.hypot(m.x - L.x, m.z - L.z);
    if (d < dist) { dist = d; chase = m.chase; }
  }
  let danger = Math.max(0, 1 - dist / 30);
  if (chase && danger > 0) danger = Math.min(1, danger + 0.35);
  // 怪物靠近：恐怖低鳴；非常近且追逐時顯示字幕並播放音效
  view.scareT = Math.max(0, (view.scareT || 0) - dt); view.subT = Math.max(0, (view.subT || 0) - dt);
  if (dist < 12 && view.scareT <= 0 && me.alive) { Sfx.tone(44, 1.2, 'sawtooth', 0.05, 30); view.scareT = 6; }
  if (dist < 5 && chase && view.subT <= 0 && me.alive && view.mode !== 'td') {
    Sfx.tone(92, 0.35, 'square', 0.16, 46); view.subT = 4;
    showSub('發現你了！');
  }
  // 剛被追上的那一刻：驚嚇音效＋畫面震一下＋紅色閃光（同一次追逐只觸發一次，間隔至少 8 秒）
  if (chase && !wasChase && view.mode !== 'td' && me.alive && performance.now() - scareAt > 8000) {
    scareAt = performance.now(); RR.Music.sting('scare'); shakeT = Math.max(shakeT, 0.35); hurtFlash = Math.max(hurtFlash, 0.35); buzz(80);
  }
  wasChase = chase;
  RR.Music.setMood(chase ? 'chase' : danger > 0.4 ? 'tense' : 'calm');
  $('vig').style.opacity = (danger * danger * 0.9).toFixed(2);
  beatT -= dt;
  if (danger > 0.12 && beatT <= 0) { Sfx.tone(58, 0.16, 'sine', 0.1 + danger * 0.3, 38); beatT = 1.15 - danger * 0.8; }
  // 貼近牆時手電筒自動變暗：沿視線往前找最近的牆，越近越暗，避免一整片白
  // 用鏡頭正前方的射線找最近的東西（牆、建築、道具都算），每 5 幀測一次
  if (--torchRayN <= 0 && level) {
    torchRayN = 5;
    if (!torchRay) { torchRay = new THREE.Raycaster(); torchRay.far = 2.6; }
    torchRay.setFromCamera(TORCH_C, camera);
    const hit = torchRay.intersectObject(level, true).filter(function (h) { return h.object.isMesh && !(h.object.material && h.object.material.transparent); })[0];
    torchWall = hit ? 0.35 + 0.65 * Math.max(0, hit.distance - 0.3) / 2.3 : 1;
  }
  const wallK = torchWall;
  torchK += (wallK - torchK) * Math.min(1, dt * 8);
  torch.intensity = (dist < 9 ? torchBase * (Math.random() < 0.25 ? 0.25 : 1) : torchBase) * torchK;
  // 指南針：一般指向回收車；逃離出口指向出口、奪寶指向目前的獎盃，標籤只顯示圖示＋距離
  let tx = W.VAN[0], tz = W.VAN[1], lbl = '回收車';
  if (view.mode === 'escape' && exitMesh) { tx = exitMesh.position.x; tz = exitMesh.position.z; lbl = '出口 ' + Math.round(Math.hypot(tx - L.x, tz - L.z)) + 'm'; }
  else if (view.mode === 'relic' && trophyMesh) { tx = trophyMesh.position.x; tz = trophyMesh.position.z; lbl = '獎盃 ' + Math.round(Math.hypot(tx - L.x, tz - L.z)) + 'm'; }
  const rel = Math.atan2(-(tx - L.x), -(tz - L.z)) - L.yaw;
  $('arrow').style.transform = 'rotate(' + (-rel).toFixed(3) + 'rad)';
  const cl = document.querySelector('#compass em'); if (cl && cl.textContent !== lbl) cl.textContent = lbl;
  // 清剿不用回車上賣東西：只有缺血要回去補時才指路，平常不擋視線
  $('compass').classList.toggle('hide', view.mode === 'hunt' && parseFloat(hpPct()) > 60);
}

function voiceSpatial(playing, L) {
  view.players.forEach(function (p) {
    if (p.id === myId) return;
    let g = 1, pan = 0;
    if (playing) {
      if (!me.alive) g = 0.9;                 // 死掉後聽得到所有人
      else if (!p.alive) g = 0;               // 活人聽不到死人
      else {
        g = 1; pan = 0;   // 活著的隊友音量固定，不隨距離或牆壁改變，方便溝通
      }
    }
    Voice.spatial(p.id, g, pan);
  });
}

function updateHud() {
  if (view.mode === 'br') { let al = 0; view.players.forEach(function (p) { if (p.id === myId ? me.alive : p.alive) al++; }); $('money').textContent = al; $('quota').textContent = view.players.size + ' 人'; }
  else if (view.mode === 'td' && view.td) { $('money').textContent = '$' + view.money; $('quota').textContent = '車 ' + view.td[0] + '　剩 ' + view.td[1]; }
  else if ((view.mode === 'escape' || view.mode === 'relic') && view.ec) { $('money').textContent = view.ec[0]; $('quota').textContent = view.ec[1] + (view.mode === 'escape' ? ' 人' : ' 座'); }
  else { $('money').textContent = '$' + view.money; $('quota').textContent = '$' + view.quota; }
  $('bag').textContent = me.bagN;
  const gb = $('gun'); setIcon('gun', wpnMode === 'melee' ? 'knife' : me.reloading ? 'reload' : 'gun'); gb.classList.toggle('cd', !!me.reloading || !(me.ammo > 0)); gb.classList.toggle('hide', !!me.riding);
  ammoHud();
  // 近戰模式下「槍」鍵已經是近戰攻擊，攻擊鍵隱藏避免兩顆一樣
  $('atk').classList.toggle('hide', wpnMode === 'melee');
  const qf = $('qfill'), pct = view.mode === 'td' && view.td ? view.td[0] : view.ec ? Math.min(100, view.ec[0] / Math.max(1, view.ec[1]) * 100) : view.quota ? Math.min(100, view.money / view.quota * 100) : 0;
  qf.style.width = pct + '%'; qf.classList.toggle('done', pct >= 100);
  const cap = myCap(), pp = $('pips'); while (pp.children.length < 16) pp.appendChild(document.createElement('i')); if ($('bagCap').textContent !== String(cap)) $('bagCap').textContent = cap;
  for (let i = 0; i < 16; i++) { pp.children[i].className = i < me.bagN ? 'on' : ''; pp.children[i].style.display = i < cap ? '' : 'none'; } pp.className = (me.bagN >= cap ? 'full' : '') + (cap > 6 ? ' many' : '');
  $('day').textContent = view.day; { const du = view.mode === 'coop' ? '天' : '關', de = $('dayUnit'); if (de.textContent !== du) de.textContent = du; }
  const s = Math.max(0, Math.ceil(view.time)), mm = Math.floor(s / 60), ss = s % 60;
  // 賽車沒有時間限制（內部用 99999 秒當作無限），不顯示倒數，避免看起來像有時限
  const noLimit = view.mode === 'race', tb = $('timer').parentElement;
  if (tb) tb.classList.toggle('hide', noLimit);
  $('timer').textContent = mm + ':' + (ss < 10 ? '0' : '') + ss;
  $('timer').className = s <= 10 && s > 0 ? 'low crit' : s <= 30 ? 'low' : '';
  if (s <= 10 && s > 0) { const t = $('timer'); t.classList.remove('tick'); void t.offsetWidth; t.classList.add('tick'); }   // 最後 10 秒每秒跳一下
}
function buildPlist() {
  const el = $('plist'); el.textContent = '';
  view.players.forEach(function (p) {
    const row = document.createElement('div'); row.className = 'prow';
    const dot = document.createElement('i'); dot.style.background = CSSCOL[p.slot % 4];
    const nm = document.createElement('span'); nm.textContent = p.name + (p.id === myId ? '（你）' : '');
    row.appendChild(dot); row.appendChild(nm); el.appendChild(row); p.row = row;
  });
  plDirty = 3;
}
let rlT = 0; const cdV = {};
/** 按鍵外圈的冷卻進度：k 從 1 倒數到 0，歸零時亮一下 */
function cdRing(id, k) {
  k = Math.round(k * 40) / 40; if (cdV[id] === k) return; const b = $(id), was = cdV[id] || 0; cdV[id] = k; if (!b) return;
  b.classList.toggle('cdOn', k > 0); b.style.setProperty('--cdk', ((1 - k) * 360).toFixed(0) + 'deg'); if (!k && was > 0) { b.classList.remove('cdDone'); void b.offsetWidth; b.classList.add('cdDone'); }
}
let plDirty = 0;   // 名單變動後，把小地圖排到名單下面（多人時才不會蓋住隊友的名字）
function tickHud() {
  if (plDirty > 0) { const r = $('plist').getBoundingClientRect(); if (r.height) { document.body.style.setProperty('--plb', Math.round(r.bottom + 4) + 'px'); plDirty--; } }
  view.players.forEach(function (p) {
    if (!p.row) return;
    const talking = p.id === myId ? spk : !!(p.flags & 2);
    p.row.className = 'prow' + (p.alive ? '' : ' dead') + (talking ? ' spk' : '');
  });
  const b = $('micBtn');
  document.body.classList.toggle('lowHp', active && me.alive && me.hp > 0 && parseFloat(hpPct()) <= 35);
  cdRing('dash', dashCd > 0 ? dashCd / 2.5 : 0);
  if (me.reloading && !rlT) rlT = performance.now(); else if (!me.reloading) rlT = 0;
  { const rq = W.GUNS && W.GUNS[settings.gun | 0], k = rlT && rq ? Math.max(0, 1 - (performance.now() - rlT) / 1000 / (rq.reload || 1.5)) : 0; cdRing('reload', k); cdRing('gun', k); }
  b.className = !Voice.hasMic() ? 'nomic' : Voice.isMuted() ? 'muted' : loudT > 0 ? 'loud' : spk ? 'spk' : '';
  b.textContent = !Voice.hasMic() ? '開麥克風' : Voice.isMuted() ? '麥克風 關' : loudT > 0 ? '太大聲！' : '麥克風 開';
}

// 選單後面的 3D 要不要畫：最上層畫面的背景不透明就完全不畫；看得到時也只要一半幀數（鏡頭轉很慢，看不出差別）。省電、不發燙、按鈕更跟手
/* 配件與寶石的實物模型（裝備頁縮圖用） */
function accModel(i) {
  const L = [], PI = Math.PI, B = function (w, h, d, x, y, z, c, rx, ry, rz) { L.push([new THREE.BoxGeometry(w, h, d), M4(x, y, z, rx, ry, rz), c]); }, C = function (a, b, h, x, y, z, c, rx, ry, rz, n) { L.push([new THREE.CylinderGeometry(a, b, h, n || 18), M4(x, y, z, rx, ry, rz), c]); }, S = function (q, x, y, z, c, sx, sy, sz) { L.push([new THREE.SphereGeometry(q, 18, 12), M4(x, y, z, 0, 0, 0, sx, sy, sz), c]); };
  if (i === 1 || i === 5) {
    const q = i === 1, m = q ? 0xe8432e : 0x3c4250, m2 = q ? 0xffffff : 0x8a93a8, sole = q ? 0xf6f6f2 : 0xb9a2e8;
    B(0.92, 0.09, 0.32, 0, 0.05, 0, sole); C(0.16, 0.16, 0.09, 0.46, 0.05, 0, sole); C(0.16, 0.16, 0.09, -0.46, 0.05, 0, sole); if (!q) for (let k = 0; k < 7; k++) S(0.09, -0.5 + k * 0.165, 0.02, 0.1 - (k % 2) * 0.2, 0xcdb9f2, 1, 0.7, 1);
    B(0.62, 0.05, 0.33, 0.02, 0.11, 0, q ? 0x23282c : 0x565e70); S(0.2, 0.4, 0.13, 0, m, 1.15, 0.85, 0.82); S(0.24, 0.08, 0.17, 0, m, 1.6, 0.85, 0.66); S(0.21, -0.38, 0.24, 0, m, 0.95, 1.15, 0.76); C(0.15, 0.18, 0.18, -0.34, 0.42, 0, m2, 0, 0, 0.12); C(0.115, 0.115, 0.19, -0.345, 0.425, 0, 0x15181b, 0, 0, 0.12);
    B(0.32, 0.03, 0.16, 0.06, 0.375, 0, m2, 0, 0, -0.38); for (let k = 0; k < 4; k++) B(0.03, 0.02, 0.22, -0.06 + k * 0.085, 0.425 - k * 0.034, 0, q ? 0xffd23c : 0xd9d2f0, 0, 0, -0.38);
    [-1, 1].forEach(function (f) { B(0.3, 0.05, 0.02, -0.02, 0.2, f * 0.158, m2, 0, 0, 0.5); B(0.22, 0.05, 0.02, 0.08, 0.17, f * 0.16, m2, 0, 0, 0.5); });
  } else if (i === 2) {
    B(0.72, 0.72, 0.36, 0, 0.4, 0, 0x4d7a4a); C(0.18, 0.18, 0.72, 0, 0.76, 0, 0x4d7a4a, 0, 0, PI / 2); B(0.52, 0.34, 0.14, 0, 0.26, 0.23, 0x3b6139); B(0.54, 0.07, 0.16, 0, 0.42, 0.235, 0x2d4a2c); B(0.08, 0.09, 0.03, 0, 0.38, 0.325, 0xf2c21b);
    [-1, 1].forEach(function (x) { B(0.16, 0.36, 0.26, x * 0.42, 0.26, 0, 0x3b6139); B(0.06, 0.74, 0.03, x * 0.22, 0.5, 0.195, 0x6b4a2a); C(0.13, 0.13, 0.03, x * 0.37, 0.97, 0, 0x8a5a34, 0, 0, PI / 2); }); C(0.12, 0.12, 0.74, 0, 0.97, 0, 0xc98a4a, 0, 0, PI / 2); L.push([new THREE.TorusGeometry(0.09, 0.025, 8, 16, PI), M4(0, 1.08, -0.08), 0x2d3a2c]);
  } else if (i === 3) {
    gunParts(0)[0].forEach(function (e) { const m = new THREE.Matrix4().makeScale(3.4, 3.4, 3.4).premultiply(new THREE.Matrix4().makeRotationY(PI / 2)); m.multiply(e[1]); L.push([e[0], m, e[2]]); });
    [[0.02, 0.62, -0.5], [0.1, 0.5, 0.95], [0.06, 0.36, -0.5]].forEach(function (q) { B(0.07, 0.24, 0.07, q[0] - 0.42, q[1] - 0.1, 0.2, 0xffd21e, 0, 0, q[2]); });
  } else if (i === 4) {
    B(0.7, 0.62, 0.3, 0, 0.42, 0, 0x4a5a72); [-1, 1].forEach(function (x) { B(0.17, 0.3, 0.3, x * 0.24, 0.84, 0, 0x4a5a72, 0, 0, x * -0.12); B(0.1, 0.5, 0.32, x * 0.37, 0.36, 0, 0x36445a); });
    B(0.46, 0.36, 0.08, 0, 0.5, 0.18, 0x8fa0b8); B(0.38, 0.28, 0.05, 0, 0.5, 0.225, 0xb9c6d8); B(0.06, 0.18, 0.03, 0, 0.5, 0.26, 0xe8432e); B(0.18, 0.06, 0.03, 0, 0.5, 0.262, 0xe8432e); for (let k = 0; k < 4; k++) B(0.13, 0.17, 0.1, -0.24 + k * 0.16, 0.19, 0.19, k % 2 ? 0x36445a : 0x2c3a50);
  } else {
    const t = new THREE.Matrix4().makeRotationZ(-0.85), n0 = L.length; C(0.15, 0.15, 0.7, 0, 0, 0, 0xe9f4f8); C(0.156, 0.156, 0.4, 0, -0.13, 0, 0xe23b4a); C(0.17, 0.17, 0.04, 0, 0.36, 0, 0xc3ccd2); B(0.5, 0.045, 0.12, 0, 0.39, 0, 0x8f9aa2); C(0.05, 0.05, 0.3, 0, 0.55, 0, 0xd5dce0); C(0.13, 0.13, 0.05, 0, 0.72, 0, 0x8f9aa2); C(0.07, 0.1, 0.1, 0, -0.39, 0, 0xc3ccd2); C(0.012, 0.018, 0.36, 0, -0.6, 0, 0xb4bec5); for (let k = 0; k < 5; k++) B(0.1, 0.014, 0.02, 0.03, 0.22 - k * 0.1, 0.153, 0x23282c);
    B(0.06, 0.18, 0.02, 0, -0.13, 0.16, 0xffffff); B(0.18, 0.06, 0.02, 0, -0.13, 0.162, 0xffffff); L.slice(n0).forEach(function (e) { e[1].premultiply(t); });
  }
  return new THREE.Mesh(mergeGeos(L), litMat({ vertexColors: true, shininess: 50 }));
}
function gemModel(i) {
  const c = [0xe0322a, 0x2f7df0, 0xf2b81e][i] || 0xffffff, g = new THREE.Group(), m = new THREE.MeshPhongMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(0.28), specular: 0xffffff, shininess: 110, flatShading: true });
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.56, 0.2, 8), m)); const b = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.62, 8), m); b.rotation.x = Math.PI; b.position.y = -0.41; g.add(b); g.rotation.x = 0.3; return g;
}
/* ---------- 首頁 3D 場景：隊員圍在回收車前的火堆旁，視角跟著手指、滑鼠或手機傾斜 ---------- */
let HUB = null, hubL = 0, hubOff = false, hubSlow = 0;
function hubBuild() {
  const PI = Math.PI, sc = new THREE.Scene(), P = [], G = [], rnd = (function () { let q = 7; return function () { q = (q * 16807) % 2147483647; return q / 2147483647; }; })();
  sc.background = new THREE.Color(0x16233c); sc.fog = new THREE.FogExp2(0x1d2f50, 0.02);
  const B = function (L, w, h, d, x, y, z, c, rx, ry, rz) { L.push([new THREE.BoxGeometry(w, h, d), M4(x, y, z, rx, ry, rz), c]); };
  const FX = 2.3, FZ = -0.75;   // 兩個火桶的位置
  // 地面：水泥板接縫、警示線、碎石
  const gg = new THREE.PlaneGeometry(64, 52, 96, 78).rotateX(-PI / 2).translate(0, 0, -14), gp = gg.attributes.position, gc = new Float32Array(gp.count * 3), c0 = new THREE.Color(0x232a33), cw = new THREE.Color(0xc8662a), cl = new THREE.Color(0x4d5f80), ct = new THREE.Color();
  for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), z = gp.getZ(i), f = Math.exp(-Math.pow(Math.hypot(x - FX, z - FZ), 2) / 2.2) + Math.exp(-Math.pow(Math.hypot(x + FX, z - FZ), 2) / 2.2), k = Math.exp(-(x * x + (z - 0.9) * (z - 0.9)) / 7); ct.copy(c0).lerp(cl, 0.75 * k).lerp(cw, Math.min(0.85, 0.7 * f)).multiplyScalar(0.92 + rnd() * 0.16); gc[i * 3] = ct.r; gc[i * 3 + 1] = ct.g; gc[i * 3 + 2] = ct.b; }   // 火光與腳下的光直接烤進地面顏色，不用多打燈
  gg.setAttribute('color', new THREE.BufferAttribute(gc, 3)); sc.add(new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ vertexColors: true })));
  for (let k = -5; k < 6; k++) { B(P, 0.05, 0.012, 60, k * 3, 0.004, -16, 0x171c23); B(P, 70, 0.012, 0.05, 0, 0.005, 3 - (k + 5) * 3, 0x171c23); }
  for (let k = 0; k < 16; k++) B(P, 0.34, 0.012, 0.2, -5.3 + k * 0.7, 0.012, -1.75, k % 2 ? 0x1c2024 : 0xe8b81a, 0, 0.5);
  for (let k = 0; k < 60; k++) { const x = (rnd() - 0.5) * 22, z = -rnd() * 14 + 2.5; if (Math.abs(x) < 2.6 && z > -1) continue; const q = 0.05 + rnd() * 0.16; P.push([new THREE.DodecahedronGeometry(q, 0), M4(x, q * 0.5, z, rnd() * 3, rnd() * 3, 0), [0x59626a, 0x6b747b, 0x474e55][k % 3]]); }
  // 斷牆、鋼筋、木箱、油桶、輪胎
  [[-6.2, -4.2, 0.35], [6.4, -4.6, -0.4]].forEach(function (q) { for (let k = 0; k < 5; k++) { const h = 1.1 + rnd() * 2.6; B(P, 1.05, h, 0.35, q[0] + (k - 2) * 1.02, h / 2, q[1] + (k - 2) * -q[2], 0x7c8790, 0, q[2]); B(P, 0.03, 0.6, 0.03, q[0] + (k - 2) * 1.02 + 0.2, h + 0.25, q[1] + (k - 2) * -q[2], 0x8a4a2a, 0, 0, 0.3); } });
  [[-3.6, 0.45, -1.6, 0.9, 0.3], [-3.5, 1.24, -1.65, 0.65, 0.7], [3.9, 0.4, -1.3, 0.8, -0.4]].forEach(function (q) { const w = q[3]; B(P, w, w, w, q[0], q[1], q[2], 0xb0804a, 0, q[4]); [-1, 1].forEach(function (f) { B(P, w * 1.03, w * 0.12, w * 1.03, q[0], q[1] + f * w * 0.44, q[2], 0x7d5830, 0, q[4]); }); });
  [[4.7, -2.0, 0xc23a24], [5.2, -1.5, 0x2f6fb0]].forEach(function (q) { P.push([new THREE.CylinderGeometry(0.32, 0.32, 0.95, 18), M4(q[0], 0.475, q[1]), q[2]]); [0.02, 0.32, 0.62, 0.93].forEach(function (y) { P.push([new THREE.TorusGeometry(0.325, 0.022, 6, 20), M4(q[0], y, q[1], PI / 2), 0x23282c]); }); });
  for (let k = 0; k < 3; k++) P.push([new THREE.TorusGeometry(0.3, 0.12, 8, 18), M4(-4.6, 0.12 + k * 0.23, -0.9, PI / 2), 0x1a1c1f]);
  // 遠方樓群：亮著零星的窗
  for (let k = 0; k < 26; k++) { const x = -26 + k * 2.1 + rnd(), h = 5 + rnd() * 13, z = -17 - rnd() * 9, w = 1.7 + rnd() * 1.6; B(P, w, h, 2, x, h / 2, z, [0x22314c, 0x1b2842, 0x283a58][k % 3]); for (let y = 1; y < h - 1; y += 1.05) for (let c = 0; c < 3; c++) if (rnd() < 0.2) B(G, 0.24, 0.4, 0.04, x - w * 0.3 + c * w * 0.3, y, z + 1.02, rnd() < 0.7 ? 0xffc766 : 0x8fd0ff); }
  G.push([new THREE.SphereGeometry(1.9, 24, 18), M4(9, 17, -34), 0xfff0cc]);
  sc.add(new THREE.Mesh(mergeGeos(P), litMat({ vertexColors: true, shininess: 12 })), new THREE.Mesh(mergeGeos(G), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
  const tk = buildTruck(); tk.scale.setScalar(1.75); tk.position.set(0.3, 0, -3.6); tk.rotation.y = 0.12; sc.add(tk);
  sc.add(new THREE.HemisphereLight(0x7f9fd8, 0x2b2622, 0.55));
  const key = new THREE.DirectionalLight(0xffe2b8, 0.95); key.position.set(2.5, 3.5, 5); sc.add(key); const rim = new THREE.DirectionalLight(0x6fa4ff, 1.1); rim.position.set(-3, 4, -4); sc.add(rim);
  // 火桶：紅鐵桶、三層火舌、火星
  const gt = (function () { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.35, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })();
  const spr = function (c, o) { return new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); };
  const fires = [-FX, FX].map(function (x) {
    const g = new THREE.Group(), L = []; L.push([new THREE.CylinderGeometry(0.29, 0.26, 0.72, 16, 1, true), M4(0, 0.36, 0), 0x7a3a22], [new THREE.CylinderGeometry(0.25, 0.25, 0.02, 16), M4(0, 0.6, 0), 0xff7a1e]); [0.03, 0.36, 0.71].forEach(function (y) { L.push([new THREE.TorusGeometry(0.29, 0.02, 6, 18), M4(0, y, 0, PI / 2), 0x3a2418]); });
    g.add(new THREE.Mesh(mergeGeos(L), litMat({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x2a0e04 })));
const fl = []; for (let k = 0; k < 11; k++) { const m = spr(0xffffff, 1); g.add(m); fl.push(m); } const gl = spr(0xff6a1e, 0.42); gl.scale.setScalar(3.2); gl.position.y = 1; g.add(gl);
    const li = new THREE.PointLight(0xff8a36, 1.5, 7, 2); li.position.set(0, 1.2, 0.3); g.add(li); g.position.set(x, 0, FZ); sc.add(g); return { fl: fl, li: li, gl: gl };
  });
  const N = 46, ep = new Float32Array(N * 3), eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
  const em = new THREE.Points(eg, new THREE.PointsMaterial({ color: 0xffa040, size: 0.045, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); em.frustumCulled = false; sc.add(em);
  // 躲在樓群前的怪物，只看得到輪廓和眼睛
  const mon = [[-5.6, -9.5, 'fire', 0], [6.8, -10.5, 'ice', 3]].map(function (q) { const o = buildMonster(q[2], q[3]); scene.remove(o.group); scene.remove(o.bar); o.group.visible = true; o.group.traverse(function (x) { if (x.isSprite) x.visible = false; }); o.group.position.set(q[0], 0, q[1]); o.group.scale.multiplyScalar(1.7); sc.add(o.group); return o.group; });
  return { sc: sc, cam: new THREE.PerspectiveCamera(36, 1, 0.1, 90), chars: [], who: '', fires: fires, em: em, mon: mon, x: 0, y: 0, rt: 0, rc: null, t: 0, v: null, menu: false };
}
/** 依玩家的造型排出隊伍：自己在中間 */
function hubSquad(look) {
  const key = [look.c, look.h, look.o, look.gun, look.w, look.pet, look.buddy].join(); if (HUB.who === key) return; HUB.who = key;
  HUB.chars.forEach(function (q) { HUB.sc.remove(q.g); });
  const me0 = (look.c | 0) % 8, rest = [1, 2, 3, 4, 5, 6, 7, 0].filter(function (c) { return c !== me0; }), who = [me0, rest[0], rest[1], rest[3], rest[2]], X = [0, -0.92, 0.92, -1.72, 1.72], Z = [0.75, 0.2, 0.2, -0.45, -0.45], GN = [look.gun | 0, 0, 3, 2, 4];
  HUB.chars = who.map(function (c, i) {
    const g = buildChar(c, i, i ? 0 : look.h | 0, i ? 0 : look.o | 0, i ? 0 : look.pet | 0), gn = buildGunProp(GN[i]);
    if (!i && look.buddy) { const m = buildMonster(['fire', 'ice', 'poison', 'shadow'][look.buddy[0] | 0], look.buddy[1] | 0); scene.remove(m.group); scene.remove(m.bar); m.group.visible = true; m.group.scale.multiplyScalar(0.33); m.group.position.set(-0.62, 0, 0.35); m.group.rotation.y = 0.4; g.add(m.group); }
    g.add(gn); g.userData.gun = gn; if (g.userData.mixer) g.userData.mixer.update(i * 0.7);
    g.rotation.y = -X[i] * 0.2; HUB.sc.add(g); return { g: g, x: X[i], z: Z[i], ry: -X[i] * 0.2, hop: 0, in: 0.75 + i * 0.12 };
  });
}
/** 首頁要不要用 3D：有顯示、模型載好、畫質不是低 */
function hubDue() {
  const e = $('scrHub'), mn = $('scrMenu'), menu = !!mn && !mn.classList.contains('hide') && !mn.classList.contains('casualLobby') && !document.body.classList.contains('miniBgOn'), on = !active && !!e && (menu || !e.classList.contains('hide')) && !!SOLDIER && quality !== 'low' && !hubOff && !bdCover;
  if (HUB && HUB.menu !== menu) { HUB.menu = menu; HUB.rt = 0; }
  if (!on && document.body.classList.contains('hub3d') && (!e || quality === 'low' || hubOff)) document.body.classList.remove('hub3d');
  return on;
}
function hubFrame(dt, now) {
  if (!HUB) { try { HUB = hubBuild(); } catch (e) { HUB = null; hubOff = true; throw e; } }
  hubSquad(RR.hubLook ? RR.hubLook() : { c: 0 });
  if (HUB.t > 2) { hubSlow = Math.max(0, hubSlow + (dt >= 0.1 ? 1 : -2)); if (hubSlow > 60) hubOff = true; }   // 連續每秒不到 10 格：這支手機太吃力，退回靜態圖
  const D = RR.Depth || { x: 0, y: 0 }, W0 = innerWidth, H0 = innerHeight, H = HUB; H.t += dt;
  H.x += (D.x - H.x) * Math.min(1, dt * 5); H.y += (D.y - H.y) * Math.min(1, dt * 5);
  if (now - H.rt > 0.4 || !H.rc) { H.rt = now; const b = (H.menu ? document.querySelector('.lbStage') : $('hubBrand')).getBoundingClientRect(); if (b.width > 20) H.rc = H.menu ? [b.left + b.width / 2, b.top + b.height * 0.47, b.width, b.height] : [b.left + b.width / 2, b.top + b.height * (W0 < H0 ? 0.64 : 0.55), b.width, b.height]; }
  const rc = H.rc || [W0 / 2, H0 * 0.3, W0, H0 * 0.5], c = H.cam, tan = Math.tan(18 * Math.PI / 180);
  // 讓隊伍剛好填滿 hubBrand 那一塊：由寬與高各算一次距離，取遠的
  // 選單只看自己、首頁看全隊；兩者之間鏡頭滑過去，不是切換背景
  const m1 = H.menu, want = [rc[0], rc[1], Math.max((m1 ? 1.5 : 4.7) * H0 / (2 * tan * rc[2]), (m1 ? 2.25 : 2.5) * H0 / (2 * tan * rc[3])), m1 ? 0.75 : 0, m1 ? 1.0 : 1.35], f = H.v ? 1 - Math.exp(-dt * 5.5) : 1;
  if (!H.v || H.vw !== W0) { H.v = want.slice(); H.vw = W0; } else H.v = H.v.map(function (q, k) { return q + (want[k] - q) * f; });
  const v = H.v, dist = v[2], a = H.x * (m1 ? 0.55 : 0.42) + Math.sin(now * 0.22) * 0.07;
  H.sc.fog.density = 0.3 / (dist + 6); c.aspect = W0 / H0; c.position.set(Math.sin(a) * dist, v[4] - H.y * 0.85 + Math.sin(now * 0.31) * 0.05, v[3] + Math.cos(a) * dist); c.lookAt(0, 0.98, v[3]);
  c.setViewOffset(W0, H0, W0 / 2 - v[0], H0 / 2 - v[1], W0, H0); c.updateProjectionMatrix();
  const lp = pvs.filter(function (q) { return q.canvas.id === 'lobbyChar'; })[0]; H.spin = (H.spin || 0) + (((H.menu && lp ? lp.spin || 0 : 0)) - (H.spin || 0)) * Math.min(1, dt * 10);
  H.chars.forEach(function (q, qi) {
    const u = q.g.userData; if (q.in > 0) { q.in = Math.max(0, q.in - dt * 0.62); soldierAnim(q.g, q.in > 0 ? 'Run' : 'Idle'); }
    if (u.mixer) u.mixer.update(dt); if (q.hop > 0) q.hop = Math.max(0, q.hop - dt * 1.5);
    const k = 1 - q.hop, e = q.hop > 0 ? 1 - Math.pow(1 - k, 2) : 0;
    q.g.position.set(q.x * (1 + q.in * 0.4), Math.sin(k * Math.PI) * (q.hop > 0 ? 0.55 : 0), q.z - q.in * 5.5); q.g.rotation.y = q.ry + e * Math.PI * 2 + (qi ? 0 : H.spin); if (u.pet) petAnim(u.pet, now, 0.25);
    q.g.updateMatrixWorld(true); holdGun(q.g, 0);
  });
  H.fires.forEach(function (f, i) { const n = 0.85 + 0.15 * Math.sin(H.t * 11 + i * 2) + 0.1 * Math.sin(H.t * 23 + i); f.li.intensity = 1.5 * n; f.gl.material.opacity = 0.42 * n;
    f.fl.forEach(function (m, j) { const l = (H.t * (0.95 + (j % 3) * 0.16) + j / 11) % 1, z = (1 - l) * (0.62 - (j % 3) * 0.1) + 0.08; m.position.set(Math.sin(j * 4.1 + H.t * 3) * 0.1 * (1 - l * 0.4), 0.62 + l * 0.95, Math.cos(j * 2.7) * 0.08); m.scale.set(z, z * 1.45, 1); m.material.color.setRGB(1, 0.72 - l * 0.55, 0.28 - l * 0.26); m.material.opacity = Math.min(1, l * 6) * (1 - l) * 0.95; }); });
  const p = H.em.geometry.attributes.position; for (let k = 0; k < p.count; k++) { const l = (H.t * (0.32 + (k % 7) * 0.05) + k * 0.137) % 1, s = k % 2 ? 1 : -1; p.setXYZ(k, s * 2.3 + Math.sin(k * 5.1 + H.t * 1.4) * 0.35 * l, 0.8 + l * 2.6, -0.75 + Math.cos(k * 3.3 + H.t) * 0.3 * l); } p.needsUpdate = true;
  H.mon.forEach(function (m, i) { m.rotation.y = -m.position.x * 0.06 + Math.sin(H.t * 0.5 + i * 2) * 0.35; m.position.y = Math.abs(Math.sin(H.t * 0.9 + i)) * 0.1; });
  renderer.render(H.sc, c); if (!document.body.classList.contains('hub3d')) document.body.classList.add('hub3d');
}
/** 點到隊員：跳起來轉一圈 */
function hubTap(px, py) {
  if (!HUB || !hubDue() || !HUB.rc) return false; let best = null, bd = 60; const v = new THREE.Vector3();
  HUB.chars.forEach(function (q) { v.set(q.g.position.x, 1.0, q.g.position.z).project(HUB.cam); const X = (v.x + 1) / 2 * innerWidth, Y = (1 - v.y) / 2 * innerHeight, d = Math.abs(X - px); if (Math.abs(Y - py) < innerHeight * 0.2 && d < bd) { bd = d; best = q; } });
  if (!best || best.hop > 0) return false; best.hop = 1; Sfx.tone(520 + Math.random() * 260, 0.09, 'square', 0.05); setTimeout(function () { Sfx.noise(0.08, 0.12); }, 620); return true;
}
let progN = 0, bdT = 0, bdSee = true, bdOdd = false, bdOpq = [];
let bdCover = false, bdFreeT = 0;
function pvSeen(c) {
  if (c.id === 'lobbyChar' && HUB && document.body.classList.contains('hub3d')) return false;   // 選單的角色已經在 3D 場景裡   // 被不透明畫面蓋住的角色預覽也不用畫；結果記 0.2 秒，不必每幀問版面
  const t = performance.now(); if (c._seeT > t) return c._see;
  c._seeT = t + 200; return (c._see = !!c.offsetParent && (!bdOpq.length || bdOpq.some(function (e) { return e.contains(c); })));
}
function backdropDue(ms) {
  if (ms - bdT > 200) {
    bdT = ms; bdOpq = [];
    document.querySelectorAll('.screen:not(.hide)').forEach(function (e) { const c = getComputedStyle(e).backgroundColor; if (/^rgb\(/.test(c)) bdOpq.push(e); }); bdSee = !bdOpq.length;
  }
  bdOdd = !bdOdd; return bdSee && bdOdd;
}
let last = 0, pvs = [], shOdd = false, hubOn = false;
function frame(nowMs) {
  requestAnimationFrame(frame);
  const raw = (nowMs - last) / 1000, dt = Math.min(0.05, Math.max(0, raw)); last = nowMs;
  const now = nowMs / 1000;
  const lvl = Voice.level();
  spk = lvl > 0.035;
  if (lvl > 0.16) loudT = 0.6; else loudT = Math.max(0, loudT - dt);
  const playing = active && view.phase === 'play';
  fpsWatch(raw, playing || (!active && hubOn)); grabUi(dt, playing);
  if (atkT > 0) atkT -= dt;
  if (cartHop > 0) cartHop = Math.max(0, cartHop - dt);
  if (cartMesh) { const hk = cartHop / 0.45, up = cartHop > 0 ? Math.sin(hk * Math.PI) : 0; cartMesh.position.y = up * 0.3; cartMesh.rotation.x = -up * 0.1; }   // 上下車／換車：車子跳一下
  if (swingT > 0) swingT = Math.max(0, swingT - dt);
  if (pipe) {
    const k = Math.sin((1 - swingT / 0.28) * Math.PI) * (swingT > 0 ? 1 : 0);
    pipe.rotation.x = -0.5 - k * 1.5; pipe.rotation.z = -0.25 + k * 0.5;
    // 一次只拿一把：近戰模式（或用槍時按「打」揮一下）只顯示近戰武器，用槍時只顯示槍
    const meleeUp = wpnMode === 'melee' || !gunMesh || swingT > 0;
    pipe.visible = active && me.alive && meleeUp;
    if (gunMesh) gunMesh.visible = active && me.alive && !meleeUp && !me.riding;
  }
  if (hurtFlash > 0) { hurtFlash = Math.max(0, hurtFlash - dt * 1.6); if (me.alive) $('flash').style.opacity = (hurtFlash * 0.5).toFixed(2); }
  if (playing) {
    let L; popTick(); hurtTick(dt); teleTick(dt);
    renderTT();
    document.body.classList.toggle('downed', !me.alive);
    if (me.alive) { updateMe(dt); L = me; $('spec').classList.add('hide'); }
    else L = spectate();
    lastL = L;
    interpolate(dt, now);
    atmosphere(L, dt); farCull(L.x, L.z);
    miniT -= dt; if (miniT <= 0) { miniT = 0.08; drawMini(L); }
  } else if (active) {
    interpolate(dt, now);
    RR.Music.setMood('lobby');
  } else {
    RR.Music.setMood('menu');
    camera.position.set(W.VAN[0], 1.65, W.VAN[1]);
    camera.rotation.set(0, -Math.PI * 0.75 + Math.sin(now * 0.3) * 0.5, 0);
    torch.intensity = torchBase;
  }
  voiceSpatial(playing, lastL);
  hudT -= dt; if (hudT <= 0) { hudT = 0.15; tickHud(); }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('show'); }
  if (!playing) pvs.forEach(function (pv) { if (pv.model && pv.model.userData.pet && pvSeen(pv.canvas)) petAnim(pv.model.userData.pet, now, 0.25); if (pv.hero === undefined && pv.model && pv.model.userData.mixer && pvSeen(pv.canvas)) { pv.model.userData.mixer.update(dt); if (pv.model.userData.gun) holdGun(pv.model, 0); else followHand(pv.model); } });
  if (!playing) pvs.forEach(function (pv) { if (pv.hero === undefined && pv.model && pvSeen(pv.canvas)) { pv.model.rotation.y = (pv.gun ? Math.PI / 2 + Math.sin(now * 0.7) * 0.6 : pv.sway ? -0.35 + Math.sin(now * 0.6) * 0.3 : now * 0.9) + (pv.spin || 0); pv.model.rotation.x = pv.gun ? 0.15 : 0; pv.r.render(pv.sc, pv.cam); } });
  if (!playing) pvs.forEach(function (pv) {   // 結算：贏了蹦跳、輸了垂頭；裝備頁：慢慢左右轉
    if (pv.hero === undefined || !pv.model || !pvSeen(pv.canvas)) return; const g = pv.model, t = (performance.now() - pv.t0) / 1000;
    if (g.userData.mixer) g.userData.mixer.update(dt);
    if (pv.hero === 'win') { const q = t % 1.9; g.position.y = q < 0.55 ? Math.sin(q / 0.55 * Math.PI) * 0.26 : 0; g.rotation.y = -0.3 + (q < 0.55 && t < 1 ? q / 0.55 * Math.PI * 2 : 0) + Math.sin(t * 1.1) * 0.12; }
    else if (pv.hero === 'lose') { g.rotation.x = Math.min(0.2, t * 0.25); g.rotation.y = -0.3 + Math.sin(t * 0.8) * 0.06; g.position.y = -Math.min(0.12, t * 0.12); }
    else g.rotation.y = -0.3 + Math.sin(t * 0.7) * 0.45 + (RR.Depth ? RR.Depth.x * 0.4 : 0) + (pv.spin || 0);
    g.updateMatrixWorld(true); holdGun(g, 0); pv.r.render(pv.sc, pv.cam); pv.canvas.classList.add('live');
  });
  tickFx(dt);
  tickRaceCars(dt);
  if (view.mode === 'race') raceTickBoxes(dt);
  // 小遊戲與休閒大廳有自己的不透明背景，蓋住的 3D 廢墟就不用畫（省下整個畫面的 GPU，減少卡頓）
  if (!active && (document.body.classList.contains('miniBgOn') || document.body.classList.contains('arOn'))) { hubOn = false; if (RR.BgPhoto) RR.BgPhoto.show(false); return; }
  if (!active && nowMs - bdT > 200) { let cv = false; document.querySelectorAll('.screen:not(.hide)').forEach(function (e) { if (e.id !== 'scrHub' && e.id !== 'scrMenu' && /^rgb\(/.test(getComputedStyle(e).backgroundColor)) cv = true; }); if (cv) { bdCover = true; bdFreeT = nowMs; } else if (nowMs - bdFreeT > 1000) bdCover = false; if (hubDue()) bdT = nowMs; }   // 被裝備頁等不透明畫面蓋住就不畫；遮蓋要連續 1 秒都沒有才解除，免得每幾幀在 3D 首頁和廢墟之間切換（一閃一閃）
  // 社群等不透明面板蓋住首頁時：背景改成固定深藍色、停掉 3D 首頁和背景動畫，不再每幾秒閃一次
  if (!active && bdCover) { document.body.classList.add('hubFrozen'); if (RR.BgPhoto) RR.BgPhoto.show(false); return; }
  document.body.classList.remove('hubFrozen');
  hubOn = hubDue(); if (hubOn) { bdOdd = !bdOdd; if (bdOdd || !HUB || HUB.t < 3 || (RR.Depth && nowMs - RR.Depth.touched < 2500) || HUB.chars.some(function (q) { return q.hop > 0; })) hubFrame(Math.min(0.1, (nowMs - hubL) / 1000), now); else return; hubL = nowMs; }
  if (RR.BgPhoto) { const ph = !active && !hubOn && RR.BgPhoto.ready; RR.BgPhoto.show(ph); if (ph) return; }
  if (!hubOn) { if (active) bdOpq = []; else if (!backdropDue(nowMs)) return; if (LITE && SHADOWS) { renderer.shadowMap.autoUpdate = false; shOdd = !shOdd; if (shOdd) renderer.shadowMap.needsUpdate = true; } renderer.render(scene, camera); }   // 手機的影子每兩幀更新一次，省下的力氣拿去提高解析度
  // 編過的著色器留著：短暫特效（煙、爆炸、火花）一消失 three 就會丟掉它的著色器，下次又重編，每用一次就頓一下
  const pg = renderer.info.programs; if (pg && pg.length !== progN) { pg.forEach(function (q) { if (!q.rrKeep) { q.rrKeep = true; q.usedTimes++; } }); progN = pg.length; }
}

/* ---------- 對外介面 ---------- */
RR.Game = {
  /** 正在遊戲中、可以控制角色（手把選單用來判斷要不要接管） */
  controlling: function () { return canControl(); },
  /** 除錯面板用：目前的遊戲狀態（game.js 是獨立範圍，外面讀不到這些變數） */
  debugState: function () {
    return { ctl: canControl(), active: active, phase: view.phase, alive: me.alive, edit: editing, ready: ready,
      joy: touch.joyId, j: [touch.jx, touch.jy], look: touch.lookId, pos: [me.x, me.z],
      keys: Object.keys(keys).filter(function (k) { return keys[k]; }) };
  },
  buildMonster: buildMonster,   // AR 抓怪借用怪物模型
  KEY_ACTIONS: KEY_ACTIONS,
  /** 目前每個動作綁的按鍵（預設按鍵 → 實際按鍵） */
  keyOf: function (def) { return keyBack[def] || def; },
  /** 等玩家按下一個鍵，綁到這個動作；cb(新按鍵) */
  captureKey: function (def, cb) {
    keyCapture = function (code) {
      if (code === 'Escape') { cb(null); return; }
      let saved = {}; try { saved = JSON.parse(localStorage.getItem('rr_keys') || '{}') || {}; } catch (e) {}
      // 新按鍵已經被別的動作用了：兩個動作互換
      const prev = keyBack[def] || def;
      KEY_ACTIONS.forEach(function (a) { if (a[1] !== def && (saved[a[1]] || a[1]) === code) saved[a[1]] = prev; });
      saved[def] = code;
      try { localStorage.setItem('rr_keys', JSON.stringify(saved)); } catch (e) {}
      keyLoad(); cb(code);
    };
  },
  resetKeys: function () { try { localStorage.removeItem('rr_keys'); } catch (e) {} keyLoad(); },
  dbg: function () { return { pvs: pvs, scene: scene, renderer: renderer, camera: camera, cloud: showCloud, me: me, solids: solids, groundAt: groundAt }; },
  stats: function () { const i = renderer.info; let n = 0, lights = 0, outl = 0; scene.traverse(function (o) { if (o.isMesh && o.visible) n++; if (o.isLight) lights++; if (o.userData && o.userData.outline) outl++; }); return { calls: i.render.calls, tris: i.render.triangles, geo: i.memory.geometries, tex: i.memory.textures, progs: i.programs ? i.programs.length : 0, meshes: n, lights: lights, outl: outl, pr: renderer.getPixelRatio() }; },
  openMini: openMini,
  init: function () {
    if (ready) return true;
    if (!window.THREE) return false;
    canvas = $('c');
    // 手機的顯示晶片做反鋸齒很便宜；記憶體很小、或上次玩已經降到標準以下的機型才關掉
    try { renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: aaWanted(), powerPreference: 'high-performance' }); } catch (e) { return false; }
    // 電影色調映射：亮部不會一片死白、暗部保留層次，整體更接近主機遊戲的畫面
    // 對比、飽和度直接算在材質裡（以前是整張畫面再套一次濾鏡，手機很吃力）；加一點點抖動，暗處漸層不會一圈一圈
    THREE.ShaderChunk.tonemapping_fragment = '#if defined( TONE_MAPPING )\n\tvec3 rrC = toneMapping( gl_FragColor.rgb );\n\trrC = ( rrC - 0.5 ) * 1.06 + 0.5;\n\trrC = mix( vec3( dot( rrC, vec3( 0.2126, 0.7152, 0.0722 ) ) ), rrC, 1.1 );\n\tgl_FragColor.rgb = clamp( rrC + ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5 ) / 255.0, 0.0, 1.0 );\n#endif';
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
    applyQuality();
    try { maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()); } catch (e) {}
    scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000);
    scene.fog = new THREE.FogExp2(0x0a0f0d, 0.04);
    camera = new THREE.PerspectiveCamera(75, 1, 0.1, 80); camera.rotation.order = 'YXZ'; scene.add(camera); if (RR.Pfx) RR.Pfx.init(scene, LITE ? 320 : 640);
    ambient = new THREE.AmbientLight(0x4a5568, 0.95); scene.add(ambient);
    hemi = new THREE.HemisphereLight(0xcfd8e6, 0x3a3f3a, 0.45); scene.add(hemi);
    sun = new THREE.DirectionalLight(0xfff2d8, 0); sun.position.set(30, 60, 20); scene.add(sun);
    muzzleLight = new THREE.PointLight(0xffc870, 0, 9, 2); scene.add(muzzleLight);   // 一開始就放好（亮度 0）：等第一槍才加燈，燈數改變會讓所有材質重新編譯，畫面頓一下
    torch = new THREE.SpotLight(0xfff0cc, 2.2, 42, 0.78, 0.8, 1.15);
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    torch.shadow.mapSize.set(LITE ? 1024 : 2048, LITE ? 1024 : 2048); torch.shadow.camera.near = 0.3; torch.shadow.camera.far = 30; torch.shadow.bias = -0.0008;   // 高畫質：手電筒影子更清楚
    sun.shadow.mapSize.set(LITE ? 1024 : 2048, LITE ? 1024 : 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
    { const sc = sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 120; }
    sunTgt = new THREE.Object3D(); scene.add(sunTgt); sun.target = sunTgt;
    dust = buildDust(); scene.add(dust);
    loadSoldierSoon();
    buildGunView(settings.gun | 0);
    cartView = new THREE.Group();
    { const P = [[new THREE.BoxGeometry(1.25, 0.16, 0.8), M4(0, -0.92, -1.75, 0.06), 0xf2a71b], [new THREE.BoxGeometry(0.16, 0.03, 0.8), M4(0, -0.83, -1.75, 0.06), 0x23282e], [new THREE.BoxGeometry(1.7, 0.2, 0.16), M4(0, -0.8, -1.12, -0.35), 0x23282e], [new THREE.TorusGeometry(0.2, 0.021, 10, 34), M4(0, -0.56, -0.9, -0.6), 0x15181b], [new THREE.CylinderGeometry(0.022, 0.022, 0.24, 8), M4(0, -0.66, -1.0, -0.75), 0x8c98a2], [new THREE.BoxGeometry(0.38, 0.035, 0.02), M4(0, -0.56, -0.9, -0.6), 0x23282e]];
      [-1, 1].forEach(function (q) { P.push([new THREE.CylinderGeometry(0.02, 0.02, 2.6, 8), M4(q * 1.32, 0.2, -1.3, -0.12), 0x23282e], [new THREE.SphereGeometry(0.046, 12, 9), M4(q * 0.19, -0.55, -0.87), 0x2c3138], [new THREE.CylinderGeometry(0.036, 0.05, 0.42, 12), M4(q * 0.27, -0.66, -0.7, 1.0, 0, q * 0.5), 0x8a9a6a], [new THREE.CylinderGeometry(0.042, 0.042, 0.04, 12), M4(q * 0.215, -0.585, -0.82, 1.0, 0, q * 0.5), 0xe08a2a]); });
      const G = [[new THREE.CircleGeometry(0.05, 22), M4(-0.42, -0.755, -1.02, -0.35), 0x5fe3ff], [new THREE.CircleGeometry(0.05, 22), M4(0.42, -0.755, -1.02, -0.35), 0xffd23a]];
      cartView.add(new THREE.Mesh(mergeGeos(P), litMat({ vertexColors: true, shininess: 50, emissive: 0x141414 })), new THREE.Mesh(mergeGeos(G), new THREE.MeshBasicMaterial({ vertexColors: true }))); }
    cartView.visible = false; camera.add(cartView);
    torch.position.set(0.25, -0.2, 0); camera.add(torch); camera.add(torch.target); torch.target.position.set(0, -0.6, -14);   // 照向準星遠處略低的地方；目標太近會讓光錐歪向一邊
    // 地圖和怪物等真的開局（onDay）才建：開網頁時不必先算一次用不到的
    setViewWeapon(0);
    itemGeos = REAL_VARIANTS.map(function (n, k) { const out = []; for (let v = 0; v < n; v++) out.push(realGeo(k, v)); return out; });
    window.addEventListener('resize', resize); resize(); applyShadows();
    bindInput();
    ready = true;
    requestAnimationFrame(frame);
    return true;
  },
  settings: settings,
  setGun: function (i) { i = i | 0; if (settings.gun === i && gunMesh) return; settings.gun = i; if (camera) buildGunView(i); },
  setGunSkin: function (k) { k = k | 0; if (settings.gunSkin === k) return; settings.gunSkin = k; if (camera) buildGunView(settings.gun | 0); },
  /** 選單／大廳換地圖時，背景跟著換 */
  showMap: function (i) { if (active) return; if (RR.BgPhoto) RR.BgPhoto.set(i); if (!ready) return; W.setMap(i); if (!RR.BgPhoto && builtMap !== W.mapIndex) buildLevel(); },   // 選單背景用照片，真的開局才建 3D 地圖
  /** 選單裡的造型預覽 */
  // 角色預覽：每張畫布各有一個（出戰角色、大廳），大小照畫布的 width／height；sway＝大廳用的輕微左右擺動
  // 拖曳轉動預覽角色（滑鼠或手指左右拖）
  previewSpin: function (canvas, dx) { const pv = pvs.filter(function (q) { return q.canvas === canvas; })[0]; if (pv) pv.spin = (pv.spin || 0) + dx * 0.012; },
  preview: function (canvas, c, w, h, o, pet, sway, buddy) {
    if (!ready) return;
    loadSoldierSoon();
    let pv = pvs.filter(function (q) { return q.canvas === canvas; })[0];
    if (!pv) {
      try {
        const W0 = canvas.width || 150, H0 = canvas.height || 170;
        const r = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
        r.outputEncoding = THREE.sRGBEncoding;   // v350：輸出 sRGB 伽瑪，材質與燈光更接近現代 3D 遊戲的層次
        r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); r.setSize(W0, H0, false);
        const sc = new THREE.Scene();
        sc.add(new THREE.AmbientLight(0xffffff, 0.7));
        const d = new THREE.DirectionalLight(0xfff2dc, 0.95); d.position.set(2, 4, 3); sc.add(d);
        const d2 = new THREE.DirectionalLight(0x9fc4ff, 0.35); d2.position.set(-3, 2, -2); sc.add(d2);
        const cam = new THREE.PerspectiveCamera(35, W0 / H0, 0.1, 20); cam.position.set(0, 1.3, 4.7); cam.lookAt(0, 1.08, 0);
        pv = { r: r, sc: sc, cam: cam, canvas: canvas, model: null, sway: !!sway }; pvs.push(pv);
      } catch (e) { return; }
    }
    if (pv.model) pv.sc.remove(pv.model);
    pv.gun = false; pv.args = [c, w, h, o, pet, sway, buddy]; pv.cam.position.set(0, 1.3, 4.7); pv.cam.lookAt(0, 1.08, 0);
    const g = buildChar(c, 0, h || 0, o || 0, pet || 0), wg = buildWeapon(w);
    const hd = g.userData.hand || [0.37, 0.67, 0.3]; wg.position.set(hd[0], hd[1], hd[2]); wg.rotation.x = 0.5; wg.rotation.z = -0.4; g.add(wg);
    // 大廳展示：AR 抓到的怪物站在角色旁邊（buddy＝[屬性, 外觀]）
    if (buddy) { const m = buildMonster(['fire', 'ice', 'poison', 'shadow'][buddy[0] | 0], buddy[1] | 0); m.group.visible = true; m.group.scale.multiplyScalar(0.33); m.group.position.set(-0.85, 0, -0.2); m.group.rotation.y = 0.5; if (m.bar) m.bar.visible = false; g.add(m.group); }
    g.userData.weapon = wg; pv.model = g; pv.sc.add(g);
    if (canvas.id === 'heroCv') {   // 裝備頁、結算：腰部以上、雙手持槍
      const gn = buildGunProp(settings.gun | 0); g.add(gn); g.userData.gun = gn; wg.visible = false; pv.hero = canvas.dataset.k || ''; pv.t0 = performance.now(); pv.cam.position.set(0.1, 1.3, pv.hero === 'gear' ? 3.1 : 3.3); pv.cam.lookAt(0, 1.28, 0);
    }
    if (canvas.id === 'lobbyChar') {   // 主選單：鏡頭拉近、手上拿目前選的槍
      pv.cam.position.set(0, 1.15, 3.55); pv.cam.lookAt(0, 0.98, 0);
      const gn = buildGunProp(settings.gun | 0); g.add(gn); g.userData.gun = gn; wg.visible = false; pv.gunK = settings.gun | 0;
    }
  },
  // 槍的 3D 預覽（抽獎機看槍枝造型用）：同一張畫布可以在角色和槍之間切換
  gunPreview: function (canvas, gi, skin) {
    if (!ready) return;
    RR.Game.preview(canvas, 0, 0, 0, 0, 0, true);
    const pv = pvs.filter(function (q) { return q.canvas === canvas; })[0]; if (!pv) return;
    pv.sc.remove(pv.model);
    const gp = gunParts(gi | 0), sk = GUN_SKIN[skin | 0];
    if (sk) gp[0].forEach(function (e) { for (const k in GM) if (e[2] === GM[k] && sk[k] != null) { e[2] = sk[k]; break; } });
    const m = new THREE.Mesh(mergeGeos(gp[0]), litMat({ vertexColors: true, shininess: sk && sk.shine ? 120 : 70, specular: sk && sk.shine ? 0xbbbbbb : 0x666666, emissive: sk && sk.glow ? sk.glow : 0x000000 }));
    const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    m.position.sub(ctr); const g = new THREE.Group(); g.add(m); g.scale.setScalar(2.6 / Math.max(size.z, 0.3)); g.position.set(0, 1.1, 0);
    pv.model = g; pv.gun = true; pv.sc.add(g);
  },
  /** 小縮圖（選角色、武器、槍用）：畫一次存成圖片，不佔用長駐的 3D 畫布。模型還沒載好先回傳 null */
  fxColor: function (i) { const c = FX_COL[i | 0]; return c == null ? 0xffd98a : typeof c === 'number' ? c : c[0] != null ? c[0] : 0xffd98a; },
  /* kind 另有 'o'（服裝：me 角色穿第 i 套）、'gs'（槍枝造型：me 這把槍套第 i 種） */
  thumbs: function (kind, list, cb, me) {
    if (kind === 'is' || kind === 'ms') list = list.filter(function (i) { return i > 0; });
    if (!ready || ((kind === 'char' || kind === 'o') && !SOLDIER)) return false;
    let r; try { const cv = document.createElement('canvas'); cv.width = 168; cv.height = 128; r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch (e) { return false; }
    r.outputEncoding = THREE.sRGBEncoding; r.setPixelRatio(1); r.setSize(168, 128, false);
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 168 / 128, 0.1, 20); sc.add(new THREE.AmbientLight(0xffffff, 0.42));
    const d = new THREE.DirectionalLight(0xfff2dc, 0.8); d.position.set(2, 3, 3); sc.add(d);
    list.forEach(function (i) {
      let g;
      if (kind === 'char') { g = buildChar(i, 0, 0, 0, 0); g.rotation.y = -0.42; g.position.x = -0.03; cam.position.set(0, 1.66, 1.55); cam.lookAt(0, 1.63, 0); }
      else if (kind === 'o') { g = buildChar(me | 0, 0, 0, i, 0); if (g.userData.mixer) g.userData.mixer.update(0.5); g.rotation.y = -0.35; cam.position.set(0, 1.35, 2.75); cam.lookAt(0, 1.2, 0); }
      else if (kind === 'ms') { const was = settings.monSkin; settings.monSkin = i; const o = buildMonster('fire', 7); settings.monSkin = was; scene.remove(o.group); scene.remove(o.bar); o.group.visible = true; g = o.group; g.traverse(function (q) { if (q.isSprite) q.visible = false; }); g.rotation.y = -0.3; cam.position.set(0, 1.7, 4.4); cam.lookAt(0, 1.62, 0); }
      else {
        const gp = kind === 'gun' ? gunParts(i)[0] : kind === 'gs' ? skinGun(me | 0, i) : null, flat = kind === 'acc' || kind === 'gem' || kind === 'pet' || kind === 'hat' || kind === 'is', m = kind === 'acc' ? accModel(i) : kind === 'gem' ? gemModel(i) : gp ? new THREE.Mesh(mergeGeos(gp), litMat({ vertexColors: true, shininess: 70, emissive: kind === 'gs' && GUN_SKIN[i] && GUN_SKIN[i].glow ? GUN_SKIN[i].glow : 0x000000 })) : kind === 'pet' ? buildPet(i) : kind === 'hat' ? buildHat(i) : kind === 'is' ? new THREE.Mesh(skinItemGeo(i, i === 1 ? 0xf0508c : 0x2aa8f0), skinItemMat(i)) : buildWeapon(i);
        if (!m) return; if (kind === 'pet') { m.children.slice(1).forEach(function (q) { m.remove(q); }); petAnim(m, 0.4, 0); }
        const o = new THREE.Group(); o.add(m); if (gp) o.rotation.y = Math.PI / 2; else if (flat) { o.rotation.y = -0.35; if (kind === 'hat') o.rotation.x = 0.35; } else o.rotation.z = -0.95; g = new THREE.Group(); g.add(o); g.updateMatrixWorld(true);
        const bx = new THREE.Box3().setFromObject(g), sz = bx.getSize(new THREE.Vector3()), ct = bx.getCenter(new THREE.Vector3()), k = Math.min(1.25 / Math.max(sz.x, 0.05), 0.9 / Math.max(sz.y, 0.05));
        g.scale.setScalar(k); g.position.copy(ct).multiplyScalar(-k); cam.position.set(0, 0, 2.3); cam.lookAt(0, 0, 0);
      }
      sc.add(g); r.render(sc, cam); let u = ''; try { u = r.domElement.toDataURL('image/png'); } catch (e) {} sc.remove(g); if (u) cb(i, u);
    });
    r.dispose(); if (r.forceContextLoss) r.forceContextLoss();
    return true;
  },
  /** 首頁主視覺：用遊戲裡的模型畫一次、存成圖片：'squad' 隊伍合照（me＝自己選的角色站中間） */
  poster: function (kind, me0, w, h) {
    if (!ready || !SOLDIER) return null;
    let r; try { const cv = document.createElement('canvas'); r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch (e) { return null; }
    r.outputEncoding = THREE.sRGBEncoding; r.setPixelRatio(1); r.setSize(w, h, false);
    const mk = function (k, v) { const o = buildMonster(k, v); scene.remove(o.group); scene.remove(o.bar); o.group.visible = true; return o.group; };   // 只借模型，不留在遊戲場景裡
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, w / h, 0.1, 30), L = function (c, i, x, y, z) { const d = new THREE.DirectionalLight(c, i); d.position.set(x, y, z); sc.add(d); };
    if (kind === 'squad') {
      sc.add(new THREE.AmbientLight(0xbfd0ff, 0.34)); L(0xffe6bd, 0.95, 2.5, 2.5, 4); L(0x6fa8ff, 0.8, -3, 3, -3);
      const rest = [1, 2, 3, 4, 5, 6, 7, 0].filter(function (c) { return c !== me0; }), who = [rest[3], rest[0], me0, rest[1], rest[2]], X = [-1.9, -1.0, 0, 1.0, 1.9], Z = [-0.75, -0.25, 0.3, -0.25, -0.75], G = [2, 0, 1, 3, 4];
      who.forEach(function (c, i) { const g = buildChar(c, i, 0, 0, 0), gn = buildGunProp(G[i]); g.add(gn); g.userData.gun = gn; if (g.userData.mixer) g.userData.mixer.update(0.4 + i * 0.7); g.position.set(X[i], 0, Z[i]); g.rotation.y = -X[i] * 0.2; sc.add(g); holdGun(g, 0); });
      [[-1.45, 0], [1.5, 6]].forEach(function (q, i) { const m = mk(i ? 'poison' : 'fire', q[1]); m.position.set(q[0], 0, -3.2); m.scale.multiplyScalar(1.12); m.rotation.y = -q[0] * 0.12; sc.add(m); });
      cam.position.set(0, 1.55, 5.7); cam.lookAt(0, 1.12, 0);
    } else if (kind === 'hero') {   // 結算用單人照：腰部以上、低角度
      sc.add(new THREE.AmbientLight(0xcfdcff, 0.42)); L(0xffeccb, 1.05, 2, 2.5, 4); L(0x7fb0ff, 0.9, -3, 3, -3);
      const g = buildChar(me0, 0, 0, 0, 0), gn = buildGunProp(1); g.add(gn); g.userData.gun = gn; if (g.userData.mixer) g.userData.mixer.update(0.6); g.rotation.y = -0.38; sc.add(g); holdGun(g, 0);
      cam.position.set(0.1, 1.25, 3.5); cam.lookAt(0, 1.3, 0);
    }
    sc.traverse(function (o) { if (o.isSprite) o.visible = false; });
    let u = null; try { r.render(sc, cam); u = r.domElement.toDataURL('image/png'); } catch (e) { u = null; }
    r.dispose(); if (r.forceContextLoss) r.forceContextLoss(); return u;
  },
  hubTap: function (x, y) { return hubTap(x, y); },
  setMe: function (id) { myId = id; },
  state: function () { const others = {}; view.players.forEach(function (p) { if (p.id !== myId) others[p.id] = [p.x, p.z, p.alive, !!(p.avatar && p.avatar.visible)]; }); return { phase: view.phase, alive: me.alive, x: me.x, z: me.z, others: others, spec: specId, players: view.players.size, items: view.items.length, monsters: view.monsters.filter(function (m) { return m.group.visible; }).length }; },
  setActive: function (b) {
    active = !!b; wakeSet(active);
    document.body.classList.toggle('playing', active); if (!active) document.body.classList.remove('allowPortrait');
    { const hm = $('hudMenu'), mb = $('hudMore'); if (hm) hm.classList.add('hide'); if (mb) mb.setAttribute('aria-expanded', 'false'); document.body.classList.remove('hudMenuOn'); }   // 開局與離開時選單一律收起
    if (!active) { clearTraps(); view.traps = []; }   // 每局重新提醒轉橫式
    $('hud').classList.toggle('hide', !active);
    if (!active) {
      view.mode = 'coop';   // 離開對局：賽車 HUD（氮氣、復位、車況、道具）跟著收起來
      view.raceT = null; raceCdLast = null; view.lapN = null; view.lapLast = null; { const lp = document.getElementById('raceLap'); if (lp) lp.classList.remove('show'); } smokePool.forEach(function (m) { m.visible = false; }); ['raceNitro', 'raceReset', 'raceStat', 'raceUse', 'raceHud', 'raceCd'].forEach(function (id) { const el = document.getElementById(id); if (el) el.classList.add('hide'); });
      if (miniInPlay) closeMini();
      releaseTouch(); Sfx.drone(false);
      try { if (document.exitPointerLock) document.exitPointerLock(); } catch (e) {}
      $('vig').style.opacity = 0; $('flash').style.opacity = 0; $('spec').classList.add('hide');
      view.monsters.forEach(function (m) { m.group.visible = false; }); view.players.forEach(function (p) { if (p.sos) p.sos.visible = false; p.downT = 0; });
      view.items.forEach(function (it) { itemVis(it, false); });
      view.players.forEach(function (p) { if (p.avatar) p.avatar.visible = false; });
      view.phase = 'lobby';
    }
  },
  setRoster: function (list) {
    const seen = {};
    list.forEach(function (r) {
      seen[r.id] = true;
      let p = view.players.get(r.id);
      if (p && (p.name !== r.name || p.slot !== r.slot || p.c !== r.c || p.w !== r.w || (p.h || 0) !== (r.h || 0) || (p.o || 0) !== (r.o || 0) || (p.pet || 0) !== (r.pet || 0) || (p.gun | 0) !== (r.gun | 0))) { if (p.avatar) scene.remove(p.avatar); view.players.delete(r.id); p = null; }
      if (!p) {
        p = { id: r.id, name: r.name, slot: r.slot, c: r.c || 0, w: r.w || 0, gun: r.gun | 0, h: r.h || 0, o: r.o || 0, pet: r.pet || 0, bt: r.bt | 0, eq: r.eq || [], gems: r.gems || [0, 0, 0], swingT: 0, x: W.VAN[0], z: W.VAN[1], yaw: 0, tx: W.VAN[0], tz: W.VAN[1], tyaw: 0, alive: true, bagN: 0, flags: 0, avatar: null, row: null, fresh: true };
        if (r.id !== myId) { p.avatar = buildAvatar(p); p.avatar.visible = false; }
        else setViewWeapon(p.w);
        view.players.set(r.id, p);
      }
      p.eq = r.eq || []; p.gems = r.gems || [0, 0, 0];   // 配件可在對局中更換
    });
    Array.from(view.players.keys()).forEach(function (id) {
      if (!seen[id]) { const p = view.players.get(id); if (p.avatar) scene.remove(p.avatar); if (p.sos) scene.remove(p.sos); view.players.delete(id); }
    });
    buildPlist();
  },
  onDay: function (info) {
    skEnd = 0; smEnd = 0; me.bombs = 2; ammoK = ''; { const n = +(qGet('rr_btips') || 0); document.body.classList.toggle('btnTips', n < 5); if (n < 5) qSet('rr_btips', String(n + 1)); }
    W.setMap(info.map || 0); W.restoreMap();
    view.base = info.base | 0;
    if (builtMap !== W.mapIndex || builtBase !== view.base || Object.keys(brokenVis).length) buildLevel();   // 前一天炸開的牆恢復原狀
    view.items.forEach(function (it) { if (it.kind === 23) dropObj(it.mesh); else scene.remove(it.mesh); if (it.fx) scene.remove(it.fx); });
    view.items = info.items.map(makeItem);
    view.traps = info.traps || []; buildTraps();
    view.hpUp = info.hpUp || 0; view.kg = info.kg || 50; monRoll((info.day | 0) * 3 + (info.map | 0), Math.max(6, view.monsters.length, Math.min(12, info.monsters | 0))); view.mode = info.mode || 'coop'; document.body.classList.toggle('td', view.mode === 'td'); syncTowers([]); view.td = null;
    buildRaceTrack(view.mode === 'race' ? (info.map || 0) : -1);
    if (view.mode === 'race') { me.spd = 0; me.boostT = 0; me.charge = 0; me.slideAng = 0; me.drifting = false; me.item = null; me.ckX = null; me.hp = 100; me.nitro = 0; me.nitroT = 0; me.pauseT = 0; me.hitCd = 0; }
    document.body.classList.toggle('timed', view.mode === 'escape' || view.mode === 'relic');   // 限時模式沒有廢料，不顯示背包
    document.body.classList.toggle('hunt', view.mode === 'hunt'); document.body.classList.toggle('br', view.mode === 'br'); document.body.classList.toggle('race', view.mode === 'race');
    applyWeather(info.weather || 0); quakeT = 0; me.riding = false; rings.forEach(function (r) { scene.remove(r.mesh); }); rings.length = 0;
    setTimeout(function () { if (canControl() && view.mode !== 'br' && view.mode !== 'race') skillHint('你的技能'); }, info.weather ? 7000 : 3500);
    view.zone = info.zone || null; view.zr = info.zone ? info.zone[2] : 0; outT = 0;
    if (exitMesh) { dropObj(exitMesh); exitMesh = null; }
    if (info.exit) { exitMesh = makeExitGate(); exitMesh.position.set(info.exit[0], 0, info.exit[1]); const ec = Math.floor(info.exit[0] / CS), er = Math.floor(info.exit[1] / CS); exitMesh.rotation.y = (W.isWall(ec, er - 1) ? 0 : 1) + (W.isWall(ec, er + 1) ? 0 : 1) >= (W.isWall(ec - 1, er) ? 0 : 1) + (W.isWall(ec + 1, er) ? 0 : 1) ? 0 : Math.PI / 2; scene.add(exitMesh); }   // 門面向走道   // 出口：金色光柱＋地上的圈
    if (zoneMesh) { dropObj(zoneMesh); zoneMesh = null; }
    setPoison(null);
    if (view.zone) {
      zoneMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 30, 64, 1, true), new THREE.MeshBasicMaterial({ color: 0x8fd0ff, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false, fog: false }));
      zoneMesh.position.set(view.zone[0], 15, view.zone[1]); zoneMesh.scale.set(view.zr, 1, view.zr); scene.add(zoneMesh);
    }
    $('moneyLbl').textContent = view.mode === 'td' || view.mode === 'hunt' ? '' : view.mode === 'br' ? '存活' : view.mode === 'escape' ? '逃出' : view.mode === 'relic' ? '奪寶' : ''; me.ammo = view.mode === 'coop' ? 6 : 12; me.reloading = false;
    view.phase = 'play'; view.day = info.day; view.quota = info.quota; view.time = info.time; view.money = 0;
    view.players.forEach(function (p) {
      const s = info.spawns[p.id] || W.VAN;
      p.alive = true; p.bagN = 0; p.flags = 0; RR.Smooth.jump(p, s[0], s[1]); p.yaw = p.tyaw = s[2] != null ? s[2] : -Math.PI * 0.75;
    });
    view.monsters.forEach(function (m) { m.group.visible = false; m.fresh = true; m.chase = false; });
    let sp = info.spawns[myId] || W.VAN;
    if (hitSolid(sp[0], sp[1], 0)) { let b = null, bd = 9; for (let a = 0; a < 6.28; a += 0.26) for (let d = 0.3; d < 3; d += 0.3) { const x = sp[0] + Math.sin(a) * d, z = sp[1] + Math.cos(a) * d; if (d < bd && !hitSolid(x, z, 0) && !W.blocked(x, z, 0.4)) { bd = d; b = [x, z, sp[2]]; } } if (b) sp = b; }   // 出生點剛好在車子裡：挪到旁邊
    me.x = sp[0]; me.z = sp[1]; me.yaw = sp[2] != null ? sp[2] : -Math.PI * 0.75; me.pitch = 0; me.stam = 1; me.tired = false; me.alive = true; me.bagN = 0; me.running = false; me.y = 0; me.vy = 0; dashT = 0; dashCd = 0; me.hp = 100; atkT = 0; swingT = 0; hurtFlash = 0;
    $('hpBar').style.width = '100%';
    specId = null; beatT = 0; lastL = me;
    $('flash').style.opacity = 0; $('warn').style.opacity = 0; $('spec').classList.add('hide');
    Sfx.drone(true);
    updateHud();
    toast(view.mode === 'race' ? '3 圈　撞黃箱拿道具' : view.mode === 'td' ? '死守 ' + info.day + '　守住回收車' : view.mode === 'br' ? '活到最後　白圈外扣血' : view.mode === 'hunt' ? '清剿 ' + info.day + '　擊倒 ' + (info.quota / 50) + ' 隻' : view.mode === 'escape' ? '找金色光柱　' + Math.round(info.time) + ' 秒' : view.mode === 'relic' ? '搶 ' + (info.need || 3) + ' 座獎盃（' + (isTouchDev() ? '按住手掌鍵' : '按住 E') + '）' : '第 ' + info.day + ' 天　目標 $' + info.quota);
    try { renderer.compile(scene, camera); } catch (e) {}   // 開局先把所有材質編譯好，轉頭或遇到新東西時才不會頓一下
    lockPointer();
  },
  onSnapshot: function (s) {
    const prevSec = Math.ceil(view.time), prevMoney = view.money, prevBag = me.bagN, prevEc = view.ec ? view.ec.join() : '';
    // 搶獎盃與圈圈叉叉棋盤
    view.ec = s.ec || null;
    if (s.tr && !trophyMesh) {
      // 獎盃：底座＋杯腳＋杯身＋兩個把手，慢慢轉；上方一道細金光柱，遠遠就看得到
      const gold = litMat({ color: 0xffc83a, emissive: 0x553300, shininess: 90 }), dark = litMat({ color: 0x5a3a1a, shininess: 30 });
      trophyMesh = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.42), dark); base.position.y = -0.34; trophyMesh.add(base);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.26, 10), gold); stem.position.y = -0.15; trophyMesh.add(stem);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.1, 0.36, 16, 1, true), gold); cup.position.y = 0.16; trophyMesh.add(cup);
      [-1, 1].forEach(function (sd) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 6, 12, Math.PI), gold); h.position.set(sd * 0.26, 0.18, 0); h.rotation.z = sd * -Math.PI / 2; trophyMesh.add(h); });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 8, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
      beam.position.y = 4.4; trophyMesh.add(beam); trophyMesh.userData.beam = beam;
      scene.add(trophyMesh);
    }
    if (s.tr) { trophyMesh.position.set(s.tr[0], 0.6, s.tr[1]); trophyMesh.rotation.y += 0.06; const bd = Math.hypot(s.tr[0] - me.x, s.tr[1] - me.z); trophyMesh.userData.beam.material.opacity = 0.18 * Math.max(0, Math.min(1, (bd - 1.5) / 4)); }   // 走近時光柱淡掉，不要糊住畫面
    if (!s.tr && trophyMesh) { dropObj(trophyMesh); trophyMesh = null; }
    if (s.bp && !boardMesh) {
      boardMesh = buildBoard();
      scene.add(boardMesh);
    }
    if (s.bp) boardMesh.position.set(s.bp[0], 0, s.bp[1]);   // 換地圖時跟著移位
    else if (boardMesh) { dropObj(boardMesh); boardMesh = null; }   // 賽車沒有這張桌子
    if (s.bp && s.tt) view.bp = s.bp;
    if (s.tt) view.tt = s.tt;
    else view.tt = null;
    // 傳送陣的顯示
    // 推車
    if (s.bk) s.bk.forEach(function (q) { showBreak(q[0], q[1], true); });   // 補上漏掉的（例如中途才連上）
    if (s.td) view.td = s.td;
    if (s.race && s.race[3]) syncRaceAi(s.race[3]); else clearRaceAi();
    if (s.race) {   // 賽車 HUD：圈數與時間
      const mineR = s.race[2].filter(function (x) { return x[0] === myId; })[0] || [myId, 0, 0];
      const hud = document.getElementById('raceHud');
      view.raceT = s.race[0]; raceCountdown(s.race[0]);
      // 每圈時間：圈數一增加就算出這一圈花多久；比這張賽道的最快一圈還快就跳「最快一圈！」
      if (view.lapN == null || mineR[1] < view.lapN) { view.lapN = mineR[1]; view.lapT0 = Math.max(0, s.race[0]); view.lapLast = null; RR.raceLapBest = 0; }
      if (mineR[1] > view.lapN) {
        const lt = s.race[0] - view.lapT0, key = 'rr_bestLap_' + (W.mapIndex | 0); let best = 0; try { best = parseFloat(localStorage.getItem(key)) || 0; } catch (e) {}
        view.lapN = mineR[1]; view.lapT0 = s.race[0]; view.lapLast = lt; if (lt > 1 && (!RR.raceLapBest || lt < RR.raceLapBest)) RR.raceLapBest = lt;   // 這場比賽最快的一圈，結算畫面用
        if (lt > 1) {
          if (!best || lt < best) { try { localStorage.setItem(key, lt.toFixed(2)); } catch (e) {} lapFlash('最快一圈！ ' + lt.toFixed(2) + ' 秒', true); }
          else lapFlash('第 ' + mineR[1] + ' 圈 ' + lt.toFixed(2) + ' 秒（最快 ' + best.toFixed(2) + '）', false);
        }
      }
      if (hud) { hud.classList.remove('hide'); const tt = Math.max(0, mineR[2] || s.race[0]); hud.textContent = (mineR[3] && mineR[4] > 1 ? '第 ' + mineR[3] + ' 名 / ' + mineR[4] + '　' : '') + '第 ' + Math.min(mineR[1] + 1, s.race[1]) + ' / ' + s.race[1] + ' 圈　' + tt.toFixed(1) + ' 秒' + (view.lapLast ? '　上圈 ' + view.lapLast.toFixed(1) : ''); }
    } else { const hud0 = document.getElementById('raceHud'); if (hud0) hud0.classList.add('hide'); }
    if (view.mode === 'td') { syncTowers(s.tw); towerBtn(s.money, s.tw); }
    if (s.veh) {
      const rid = s.veh[2]; me.riding = rid === myId && me.alive;
      const ps = s.veh[3] || []; me.passIdx = me.alive ? ps.indexOf(myId) : -1; me.passenger = me.passIdx >= 0;
      // 車子外觀跟人數變：一人是短車，開車的人加上乘客就換成雙人車（換車時跳一下）
      const twoNow = ((rid ? 1 : 0) + ps.length) >= 2;
      if (!cartOne) { cartOne = buildCart(false); scene.add(cartOne); }
      if (!cartTwo) { cartTwo = buildCart(true); scene.add(cartTwo); }
      if (cartMesh && cartMesh !== (twoNow ? cartTwo : cartOne)) { cartHop = 0.45; cartMesh.visible = false; }
      cartMesh = twoNow ? cartTwo : cartOne;
      let cx = s.veh[0], cz = s.veh[1], cyaw = cartMesh.rotation.y;
      if (rid && rid !== myId) { const rp = view.players.get(rid); if (rp) { cx = rp.x; cz = rp.z; cyaw = rp.yaw; } }
      // 沒人開的推車若落在箱子、櫃子裡，就移到附近的空地（最多 1.5 格，玩家仍在上車距離內）
      if (!rid && hitSolid(cx, cz, 0)) {
        let fixed = null;
        for (let r = 0.5; r <= 1.5 && !fixed; r += 0.5) for (let a = 0; a < 16 && !fixed; a++) {
          const x = cx + Math.cos(a * Math.PI / 8) * r, z = cz + Math.sin(a * Math.PI / 8) * r;
          if (!hitSolid(x, z, 0) && !W.blocked(x, z, 0.4)) fixed = [x, z];
        }
        if (fixed) { cx = fixed[0]; cz = fixed[1]; }
      }
      cartMesh.visible = rid !== myId && (me.passenger || Math.hypot(cx - me.x, cz - me.z) > 1.15); cartMesh.position.set(cx, 0, cz); cartMesh.rotation.y = cyaw;
      (twoNow ? cartOne : cartTwo).visible = false;
      view.veh = [cx, cz, s.veh[2], s.veh[3]];
    } else { if (cartOne) cartOne.visible = false; if (cartTwo) cartTwo.visible = false; view.veh = null; me.riding = false; me.passenger = false; }
    if (cartView) cartView.visible = !!me.riding;
    const seatFree = !view.veh || !view.veh[2] || (view.veh[3] || []).length < 2;   // 沒人開車可以開；有人開車可以坐後座（最多 2 人）
    const nearV = view.veh && me.alive && (me.riding || me.passenger || (seatFree && Math.hypot(view.veh[0] - me.x, view.veh[1] - me.z) < 2.4));
    document.body.classList.toggle('nearveh', !!nearV); setIcon('veh', me.riding || me.passenger ? 'exit' : 'veh');
    if (s.pad && !padMesh) padMesh = makePadFx();
    view.pad = s.pad || null;
    view.pz = s.pz != null ? s.pz : null; setPoison(view.pz);
    if (s.pad && padMesh) padMesh.position.set(s.pad[0], 0, s.pad[1]);
    if (!s.pad && padMesh) { dropObj(padMesh); padMesh = null; }
    view.phase = s.ph; view.day = s.day; view.money = s.money; view.quota = s.quota; view.time = s.time;
    for (let i = 0; i < s.p.length; i++) {
      const a = s.p[i], p = view.players.get(a[0]);
      if (!p) continue;
      p.alive = !!a[4]; p.bagN = a[5]; p.flags = a[6];
      if (a[0] === myId) {
        const inLk = !!(a[6] & 16);
        if (inLk !== !!me.inLk) { if (!inLk) lkExitSpot(); }
        me.inLk = inLk; if (!inLk) lkPos = null;
        me.bagN = a[5]; if (s.ph === 'play' && !a[4]) me.alive = false;
        if (s.zr != null) { view.zr = s.zr; if (zoneMesh) zoneMesh.scale.set(s.zr, 1, s.zr); }
        if (a[8] != null) { me.ammo = a[8]; me.reloading = !!a[9]; }
        if (a[7] != null && a[7] !== me.hp) { me.hp = a[7]; $('hpBar').style.width = hpPct(); }
        continue;
      }
      if (p.fresh) RR.Smooth.jump(p, a[1], a[2]); RR.Smooth.aim(p, a[1], a[2], 0, performance.now()); p.tyaw = a[3];
      if (p.fresh) { p.x = p.tx; p.z = p.tz; p.yaw = p.tyaw; p.fresh = false; }
    }
    for (let i = 0; i < view.monsters.length; i++) {
      const m = view.monsters[i], a = s.m[i];
      if (!a || s.ph === 'lobby') { m.group.visible = false; continue; }
      if (m.fresh) RR.Smooth.jump(m, a[0], a[1]); RR.Smooth.aim(m, a[0], a[1], 0, performance.now()); m.trot = a[2]; m.chase = !!a[3]; if (m.wOn && !a[10] && m.wT > 0.25) { if (++m.wSeen > 3) m.wOn = false; } else m.wSeen = 0; m.hpV = a[4]; m.shV = a[5] || 0; m.maxV = a[6] || 100; m.shMaxV = a[7] || 40;
      if (m.fresh) { m.x = m.tx; m.z = m.tz; m.rot = m.trot; m.fresh = false; }
      if (a[4] === 0 && m.group.visible && !m.fresh) monFall(m);
      m.group.visible = a[4] !== 0;   // 清剿行動：被擊倒的怪物先消失，重生後再出現
      if (!m.group.visible) m.fresh = true;
      // 怪物種類：1 飛行（有翅膀、浮在空中）、2 鑽地（地下時只剩一堆土，看不到本體）
      const ty = a[8] | 0, un = !!a[9];
      if (ty === 1 && !m.wings) { m.wings = makeWings(); m.wings.position.y = m.top * 0.72 - 2.1; m.group.add(m.wings); }
      if (ty === 2 && !m.mound) { m.mound = makeMound(); scene.add(m.mound); }
      m.sc = ty === 4 ? 2.1 : ty === 3 ? 1.45 : 1; m.group.scale.y = m.sc > 1 && !(baseLight && baseLight.open) ? 1.12 : m.sc;   // 室內天花板矮，只加寬不加高
      if (ty >= 3 && !m.armor) {   // 重型：體型放大＋肩甲與胸甲（深色鐵片＋鉚釘），一眼看得出不一樣
        const iron = litMat({ color: 0x3a3f46, shininess: 60, specular: 0x888888 }), rivet = litMat({ color: 0xc9a14a, shininess: 90 }), arm = new THREE.Group();
        const chest = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.46, 0.12), iron); chest.position.set(0, 1.72, 0.3); arm.add(chest);
        [-1, 1].forEach(function (sd) {
          const sh = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.34), iron); sh.position.set(sd * 0.32, 2.08, 0); sh.rotation.z = sd * -0.35; arm.add(sh);
          const rv = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), rivet); rv.position.set(sd * 0.2, 1.86, 0.37); arm.add(rv);
        });
        arm.position.set(0, m.top - 2.6, m.top < 2.3 ? 0.35 : 0.12); m.armor = arm; m.group.add(arm);
      }
      if (ty === 4 && !m.crown) {   // 魔王：金色尖冠＋腳下紅圈
        const gold = litMat({ color: 0xf2b632, shininess: 110, specular: 0xffffff }), cr = new THREE.Group();
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.25, 0.1, 14, 1, true), gold); gold.side = THREE.DoubleSide; band.position.y = 2.78; cr.add(band);
        for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, sp = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.2, 5), gold); sp.position.set(Math.cos(a) * 0.26, 2.92, Math.sin(a) * 0.26); cr.add(sp); }
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.74, 32), new THREE.MeshBasicMaterial({ color: 0xff3b2a, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05 - (m.top - 2.75); cr.add(ring); cr.position.y = m.top - 2.75;
        m.crown = cr; m.group.add(cr);
      }
      if (m.armor) m.armor.visible = ty >= 3; if (m.crown) m.crown.visible = ty === 4;
      m.fly = ty === 1; m.under = un && ty === 2;
      if (m.under) m.group.visible = false;
      if (m.mound) m.mound.visible = m.under && a[4] !== 0;
    }
    if (s.it && s.it.length === view.items.length) {
      for (let i = 0; i < view.items.length; i++) {
        const it = view.items[i]; it.taken = s.it[i] === '1'; itemVis(it, !it.taken || it.air > 0);
      }
    }
    const sec = Math.ceil(view.time);
    if (sec !== prevSec || view.money !== prevMoney || me.bagN !== prevBag || (view.ec ? view.ec.join() : '') !== prevEc) {   // 逃出／奪寶進度變了也要更新
      updateHud();
      if (sec !== prevSec && s.ph === 'play' && sec <= 10 && sec > 0) Sfx.tone(880, 0.05, 'square', 0.05);
    }
  },
  onEvent: function (e) {
    if (e.t === 'pickup') {
      const it = view.items[e.i];
      if (it) { it.taken = true; itemVis(it, false); }
      if (it) pickupFx(it, e.id === myId);
      if (e.id === myId && it) { Sfx.tone(660, 0.09, 'triangle', 0.12, 990); if (W.KINDS[it.kind].rar) setTimeout(function () { Sfx.tone(1320, 0.25, 'sine', 0.1, 1760); }, 90); floatText('+$' + it.value); toast('撿到' + (W.KINDS[it.kind].rar ? W.RARITY[W.KINDS[it.kind].rar] + '的' : ' ') + W.KINDS[it.kind].n + '（$' + it.value + '）'); }
    } else if (e.t === 'sell') {
      Sfx.tone(523, 0.12, 'triangle', 0.14); setTimeout(function () { Sfx.tone(784, 0.2, 'triangle', 0.14); }, 110);
      toast((e.id === myId ? '賣出' : nameOf(e.id) + ' 賣出') + ' +$' + e.sum); floatText('+$' + e.sum); if (e.id === myId) goodGlow();
    } else if (e.t === 'weather') {
      applyWeather(e.w);
    } else if (e.t === 'swap') {
      const old = view.items[e.i];
      if (old) { scene.remove(old.mesh); if (old.kind === 23) dropObj(old.mesh); if (old.fx) scene.remove(old.fx); view.items[e.i] = makeItem([e.x, e.z, e.kind, e.value]); }
    } else if (e.t === 'drop') {
      e.list.forEach(function (a) { const it = view.items[a[0]]; if (it) { it.x = a[1]; it.z = a[2]; it.taken = false; itemVis(it, true); if (it.kind === 23) { it.mesh.position.set(a[1], 0, a[2]); it.air = Math.min(it.air, 0.12); } } });
    } else if (e.t === 'adrop') {
      const it = view.items[e.i];
      if (it) { it.x = e.x; it.z = e.z; it.air = 6; it.taken = true; it.mesh.position.set(e.x, 0, e.z); it.mesh.userData.ch.visible = true; it.mesh.visible = true; }
      toast('空投來了！看橘色光柱'); Sfx.tone(740, 0.18, 'square', 0.08); setTimeout(function () { Sfx.tone(740, 0.18, 'square', 0.08); }, 260);
    } else if (e.t === 'caught') {
      const p = view.players.get(e.id); if (p) p.alive = false;
      if (e.id === myId) {
        me.alive = false; me.running = false; releaseTouch();
        Sfx.noise(0.8, 0.5); Sfx.tone(220, 0.8, 'sawtooth', 0.25, 55); shakeT = 0.6;
        $('flash').style.opacity = 0.85; setTimeout(function () { $('flash').style.opacity = 0; }, 900);
        toast('你被抓到了');
      } else { Sfx.tone(90, 0.5, 'sawtooth', 0.12, 45); toast(nameOf(e.id) + ' 被抓走了，身上的廢料掉在原地'); }
    } else if (e.t === 'pad') {
      toast('出現傳送陣！快去踩上去回基地');
      Sfx.tone(660, 0.4, 'sine', 0.12, 990);
    } else if (e.t === 'lkw') { if (e.id === myId) toast('櫃子裡有「' + e.w + '」，已經拿到了！'); } else if (e.t === 'warp') {
      if (e.id === myId) { me.x = e.x; me.z = e.z; toast('已傳回基地'); }
      else { const p = view.players.get(e.id); if (p) { RR.Smooth.jump(p, e.x, e.z); } }
    } else if (e.t === 'trophy') {
      if (e.id === myId) goodGlow();
      toast((e.id === myId ? '搶到獎盃！+120' : nameOf(e.id) + ' 搶到獎盃！') + (e.n ? '（' + e.n + '/' + (view.ec ? view.ec[1] : 3) + '）' : ''));
      Sfx.tone(523, 0.2, 'triangle', 0.15, 784); Sfx.tone(784, 0.4, 'triangle', 0.15, 1046);
    } else if (e.t === 'ttmove') {
      Sfx.tone(e.mark === 'X' ? 440 : 330, 0.12, 'square', 0.1);
    } else if (e.t === 'ttwin') {
      toast((e.mark === 'X' ? 'X' : 'O') + ' 連線獲勝！團隊 +150');
      Sfx.tone(523, 0.2, 'triangle', 0.15, 784); Sfx.tone(784, 0.4, 'triangle', 0.15, 1046);
    } else if (e.t === 'ttdraw') {
      toast('圈圈叉叉平手，下一局開始');
    } else if (e.t === 'rally') {
      if (e.ids.indexOf(myId) >= 0 && e.id !== myId) { me.rallyT = 5; fxChip('rally', 5); }
      else if (e.id === myId) { me.rallyT = 5; skEnd = Date.now() + 25000; fxChip('rally', 5); }
      Sfx.tone(600, 0.2, 'triangle', 0.12, 900);
    } else if (e.t === 'shield') {
      if (e.id === myId) skEnd = Date.now() + 30000;
      if (e.id === myId) fxChip('shield', 4); Sfx.tone(700, 0.3, 'sine', 0.1, 1000);
    } else if (e.t === 'stealth') {
      if (e.id === myId) skEnd = Date.now() + 25000;
      if (e.id === myId) fxChip('stealth', 6); Sfx.tone(300, 0.3, 'sine', 0.08, 220);
    } else if (e.t === 'heal' && e.c != null) {
      // 炸開的牆長回來（和加血技能同名，用有沒有 c 分辨；原本這個分支寫在後面，永遠輪不到，牆在畫面上一直是缺口）
      healWall(e.c, e.r);
    } else if (e.t === 'heal') {
      if (e.id === myId) skEnd = Date.now() + 25000;
      if (e.id === myId) { me.hp = e.hp; $('hpBar').style.width = hpPct(); floatText('+35'); goodGlow(); } Sfx.tone(660, 0.2, 'sine', 0.1, 880);
    } else if (e.t === 'hide') {
      if (e.id === myId) skEnd = Date.now() + 30000;
      if (e.id === myId) fxChip('hide', 4); Sfx.tone(180, 0.4, 'sine', 0.08, 120);
    } else if (e.t === 'moon') {
      if (e.id === myId) { skEnd = Date.now() + 25000; }
      showMoon(e.x, e.z);
    } else if (e.t === 'quake') {
      quakeT = e.dur || 4; toast('地震！所有人變慢，怪物也站不穩'); Sfx.tone(50, 1.2, 'sawtooth', 0.2, 30);
    } else if (e.t === 'strike') {
      toast(baseLight && baseLight.open ? '隕石來襲！離開紅圈' : '天花板落石！離開紅圈'); Sfx.tone(880, 0.5, 'square', 0.1, 440);
      (e.pts || []).forEach(function (q) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.9, 2.5, 40), new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, fog: false }));
        ring.rotation.x = -Math.PI / 2; ring.position.set(q[0], 0.06, q[1]); scene.add(ring); rings.push({ mesh: ring, t: e.delay || 2.5 });
      });
    } else if (e.t === 'boom') {
      // 炸藥沒炸到牆、或落石落地：爆炸畫面和聲音在 showBoom，自己丟的或附近有人丟的再跳提示
      showBoom(e.x, e.z);
      if (e.id === myId) toast('轟！附近的怪物暈了'); else if (e.id != null && me.alive && Math.hypot(e.x - me.x, e.z - me.z) < 10) toast(nameOf(e.id) + ' 丟了炸藥');
    } else if (e.t === 'gunsw') {
      if (e.id === myId) { RR.Game.setGun(e.gun); toast('換成' + ((W.GUNS[e.gun] || {}).name || '槍')); }
    } else if (e.t === 'reload') {
      if (e.id === myId) { Sfx.tone(180, 0.08, 'square', 0.05, 120); }
    } else if (e.t === 'exitok') {
      if (e.id === myId) { goodGlow(); toast('你逃出去了！'); Sfx.tone(660, 0.12, 'triangle', 0.12, 990); } else toast(nameOf(e.id) + ' 逃出了出口');
    } else if (e.t === 'veh') {
      cartHop = 0.45;   // 上車／下車：車子跳一下
      if (e.id === myId) toast(e.pass ? (e.on ? '坐上推車後座：隊友開車，你可以開槍掩護' : '下車了') : e.on ? '推上推車：速度快、多放 2 件，但很吵，不能跳、衝、開槍；隊友可以坐後座' : '下車了');
      else if (e.on && e.pass && view.veh && view.veh[2] === myId) toast(nameOf(e.id) + ' 坐上你的推車');
      Sfx.tone(e.on ? 300 : 220, 0.12, 'triangle', 0.1, e.on ? 450 : 160);
    } else if (e.t === 'brkill') {
      const vp = view.players.get(e.id); if (vp) vp.alive = false;
      if (e.id === myId) {
        me.alive = false; me.running = false; releaseTouch(); Sfx.noise(0.6, 0.4);
        $('flash').style.opacity = 0.85; setTimeout(function () { $('flash').style.opacity = 0; }, 900);
        toast((e.by ? '你被 ' + nameOf(e.by) + ' 淘汰' : '你倒在安全區外') + '，第 ' + e.rank + ' 名');
      } feed(e.by, e.id);
      if (e.by === myId) { hitMarker(true); Sfx.tone(520, 0.2, 'triangle', 0.14, 880); }
    } else if (e.t === 'loot') {
      if (e.id === myId) { me.hp = e.hp; $('hpBar').style.width = Math.min(100, me.hp) + '%'; toast(e.k === 20 ? '急救箱：生命 +40' : e.k === 21 ? '護甲：生命上限 150' : e.k === 23 ? '空投：滿血護甲＋火力 ×1.5' : '火力強化：傷害 ×1.5'); Sfx.tone(660, 0.12, 'triangle', 0.12, 990); }
    } else if (e.t === 'escape') {
      if (e.id === myId) { toast('急救針發動！掙脫了，快跑'); shakeT = 0.4; hurtFlash = 0.6; } else toast(nameOf(e.id) + ' 用急救針掙脫了');
      Sfx.tone(700, 0.2, 'triangle', 0.14, 1200);
    } else if (e.t === 'roar') {
      if (e.id === myId) { skEnd = Date.now() + 22000; }
      Sfx.tone(140, 0.6, 'sawtooth', 0.22, 70); Sfx.noise(0.4, 0.15); if (Math.hypot(e.x - me.x, e.z - me.z) < 8) shakeT = Math.max(shakeT, 0.35);
    } else if (e.t === 'blink') {
      if (e.id === myId) {
        skEnd = Date.now() + 18000;
        const sy = Math.sin(me.yaw), cy = Math.cos(me.yaw); let d = 0;
        while (d < 6 && !W.blocked(me.x - sy * (d + 0.5), me.z - cy * (d + 0.5), 0.42) && !hitSolid(me.x - sy * (d + 0.5), me.z - cy * (d + 0.5))) d += 0.5;
        me.x -= sy * d; me.z -= cy * d;
      }
      Sfx.tone(900, 0.25, 'sine', 0.12, 1800);
    } else if (e.t === 'break') {
      showBreak(e.c, e.r); if (e.id === myId) { }
    } else if (e.t === 'nobomb') {
      if (e.id === myId) toast('炸藥沒有炸開東西');
    } else if (e.t === 'tshot') {
      showTowerShot(e); if (e.kill) { floatText('+$' + (view.kg || 50)); deathFx(e.hx, e.hz, e.mi); }
    } else if (e.t === 'boss') {
      shakeT = Math.max(shakeT, 0.8); hurtFlash = Math.max(hurtFlash, 0.35); Sfx.tone(70, 1.4, 'sawtooth', 0.24, 38); Sfx.noise(0.9, 0.2); setTimeout(function () { Sfx.tone(58, 1, 'sawtooth', 0.2, 30); }, 500);
    } else if (e.t === 'leak') {
      toast('怪物闖進回收車！核心剩 ' + e.core); shakeT = Math.max(shakeT, 0.35); Sfx.tone(140, 0.3, 'sawtooth', 0.16, 60);
    } else if (e.t === 'tower') {
      Sfx.tone(520, 0.1, 'triangle', 0.1, 780); deathFx(e.x, e.z); if (e.lv) { Sfx.tone(780, 0.18, 'triangle', 0.12, 1180); if (e.id === myId) buzz(18); }
    } else if (e.t === 'notower') {
      if (e.id === myId) toast(e.why === 'money' ? '還差一點：$' + e.cost : e.why === 'max' ? '最多 6 座，站到砲塔旁可以升級' : '這座已經最高級');
    } else if (e.t === 'shot') {
      showShot(e);
      if (e.kill && e.id === myId) addKill();
      // 命中回饋：藍字＝打掉護盾、紅字＝打到血；準星閃一下
      if (e.md && e.id === myId) {
        if (e.md[0] > 0) popNum(e.mi + 's', e.hx, e.hz, e.md[0], 'sh', 70);
        if (e.md[1] > 0) popNum(e.mi + 'h', e.hx, e.hz, e.md[1], 'hp', 90);
        hitMarker();
      }
      if (e.kill) { Sfx.tone(180, 0.35, 'sawtooth', 0.14, 60); if (e.id === myId) { popNum('k' + e.mi, e.hx, e.hz, e.kg || view.kg || 50, 'kill', 130); hitMarker(true); } if (e.kg > (view.kg || 50) * 2) { shakeT = Math.max(shakeT, 0.9); goodGlow(); Sfx.noise(0.8, 0.3); Sfx.tone(90, 0.9, 'sawtooth', 0.2, 40); [523, 659, 784, 1046].forEach(function (f, i) { setTimeout(function () { Sfx.tone(f, 0.22, 'triangle', 0.14, f); }, 260 + i * 110); }); }   // 打倒魔王
        if (e.id === myId) killStreak(); }
      else if (e.mi >= 0 && e.id === myId && view.mode !== 'hunt' && !e.md) hitMarker();
    } else if (e.t === 'air') {
      Sfx.noise(0.5, 0.5); shakeT = Math.max(shakeT, 0.6);
      if (e.id === myId) { for (let k = 0; k < (e.kills | 0); k++) addKill(); toast(e.kills ? '空中掃射擊倒 ' + e.kills + ' 隻！' : '空中掃射沒有命中'); }
      else toast(nameOf(e.id) + ' 呼叫了空中掃射');
    } else if (e.t === 'noammo') {
      if (e.id === myId) { toast('沒子彈了'); Sfx.tone(900, 0.04, 'square', 0.06); }
    } else if (e.t === 'smoke') {
      showCloud(e.x, e.z);
      if (e.id === myId) { smEnd = Date.now() + 20000; fxChip('smoke', 6); }
      else if (me.alive && Math.hypot(e.x - me.x, e.z - me.z) < 6) showSmoke();
    } else if (e.t === 'revive') {
      const p = view.players.get(e.id); if (p) p.alive = true;
      if (e.id === myId) { me.alive = true; me.hp = 50; hurtFlash = 0; Sfx.tone(520, 0.3, 'sine', 0.15, 780); toast('被隊友救起來了'); }
      else toast(nameOf(e.by) + ' 救起了 ' + nameOf(e.id));
    } else if (e.t === 'swing') {
      if (e.id !== myId) { const p = view.players.get(e.id); if (p) { p.swingT = 0.28; if (Math.hypot(p.x - lastL.x, p.z - lastL.z) < 14) Sfx.noise(0.1, 0.05); } }
    } else if (e.t === 'wind') { windStart(e);
    } else if (e.t === 'whiff') { windEnd(e, false);
    } else if (e.t === 'hit') {
      if (e.mi >= 0 && !e.by) windEnd(e, true);
      if (e.id === myId) { hurtFlash = 1; shakeT = 0.3; buzz([40, 30, 60]); Sfx.tone(160, 0.25, 'square', 0.2, 70); hurtFrom(e.by); }
      else if (e.by === myId) Sfx.tone(240, 0.12, 'square', 0.12, 120);
    } else if (e.t === 'killed') {
      const p = view.players.get(e.id); if (p) p.alive = false;
      if (e.id === myId) {
        me.alive = false; me.running = false; releaseTouch();
        Sfx.noise(0.6, 0.4); hurtFlash = 0;
        $('flash').style.opacity = 0.85; setTimeout(function () { $('flash').style.opacity = 0; }, 900);
        toast('你被 ' + nameOf(e.by) + ' 殺了');
      } feed(e.by, e.id);
    } else if (e.t === 'chase') {
      if (e.id === myId) {
        Sfx.tone(110, 0.9, 'sawtooth', 0.12, 330);
        $('warn').style.opacity = 1; setTimeout(function () { $('warn').style.opacity = 0; }, 1400);
      } else Sfx.tone(110, 0.6, 'sawtooth', 0.04, 220);
    } else if (e.t === 'end') {
      view.phase = e.win ? 'won' : 'lost'; RR.Music.sting(e.win ? 'win' : 'lose'); releaseTouch();
      try { if (document.exitPointerLock) document.exitPointerLock(); } catch (err) {}
      $('vig').style.opacity = 0;
    }
  },
  input: function () {
    const vh = vhQ; vhQ = false;
    const sm = smQ; smQ = false; const sk = skQ; skQ = false; const tt = ttQ; ttQ = null;
    return { t: 'i', x: Math.round(me.x * 100) / 100, z: Math.round(me.z * 100) / 100, yaw: Math.round(me.yaw * 100) / 100,
      vh: vh || undefined, run: me.running && me.alive, air: me.y - (me.gnd || 0) > 0.25 && me.alive, loud: loudT > 0 && me.alive, spk: spk, rs: !!(keys.KeyE || keys.PadRescue) && me.alive, lk: takeLk(), sm: sm, sk: sk, tt: tt === null ? undefined : tt };
  },
  setMonSkin: function (v) {
    RR.Game.settings.monSkin = v | 0;
    if (!ready) return;
    view.monsters.forEach(function (m) { dropObj(m.group); dropObj(m.bar); });
    const sd = monSeed | 0; monSeed = null; monRoll(sd, Math.max(6, view.monsters.length));
  },
  setQuality: function (q) { pickQuality(q); },
  drs: function () { return drs; },
  setBtnScale: function (v) { btnScale = Math.max(0.7, Math.min(1.5, +v || 1)); layoutButtons(); },
  setLefty: function (on) { try { localStorage.setItem('rr_lefty', on ? '1' : '0'); } catch (e) {} layoutButtons(); },
  editButtons: function () { setEditing(true); },
  toggleMic: function () {
    if (!Voice.hasMic()) {
      toast('正在開啟麥克風…');
      Voice.enableMic().then(function (ok) { if (ok) { Voice.setMuted(false); toast('麥克風已開啟'); } else RR.UI.say('無法開啟麥克風。請在瀏覽器允許麥克風權限後再按一次。'); tickHud(); });
      return;
    }
    Voice.setMuted(!Voice.isMuted()); tickHud();
  },
  toast: toast
};
})();
