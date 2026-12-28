/* 遊戲核心（房主端權威模擬）。純邏輯、不碰 DOM，可在 Node 測試。 */
(function (root) {
'use strict';

/* 地圖：# 牆、. 地板、S 回收車（起點）、M 怪物出生點（每張至少 3 個） */
const MAPS = [
  { name: '廢棄設施', theme: { wall: '#5a5f58', floor: '#3a3d3f', ceil: '#232527', fog: 0.075, amb: 0x4a5568 }, rows: [
    '#####################',
    '#S..#.....#.....#..M#',
    '#...#.###.#.###.#.#.#',
    '#.....#...#...#...#.#',
    '###.###.#####.#####.#',
    '#...#.........#.....#',
    '#.###.#######.#.###.#',
    '#.....#..M..#...#...#',
    '#.#####.###.#####.###',
    '#...#.....#.....#...#',
    '###.#####.#####.#.#.#',
    '#.....#.......#...#.#',
    '#.###.#.#####.#####.#',
    '#...#...#..........M#',
    '#####################'
  ] },
  { name: '海邊', theme: { wall: '#8f8166', floor: '#c2ae78', ceil: '#000000', fog: 0.012, amb: 0xfff4e0, open: true, sky: 0x8fd0f5, style: 'beach', wallH: 2.3, sun: 0.55, torch: 0.15 }, rows: [
    '#####################',
    '#S........#........M#',
    '#...................#',
    '#..##.....#....##...#',
    '#..#...........#....#',
    '#......##...........#',
    '#......#....##...#..#',
    '#....M......#....#..#',
    '#...........#.......#',
    '#..#....##......##..#',
    '#..##...#........#..#',
    '#...................#',
    '#.....#....##.......#',
    '#M....#....#........#',
    '#####################'
  ] },
  { name: '城市', theme: { wall: '#59616e', floor: '#3b3e44', ceil: '#000000', fog: 0.014, amb: 0xffe6c8, open: true, sky: 0xf2a56b, style: 'city', wallH: 3.6, sun: 0.5, torch: 0.5 }, rows: [
    '#####################',
    '#S..................#',
    '#.##.##.###.##.##.#.#',
    '#.##.##.###.##.##.#.#',
    '#...................#',
    '#.##.#..##.##.#.##..#',
    '#.##.#..##.##.#.##.M#',
    '#.........M.........#',
    '#.##.##.#.##.##.#.#.#',
    '#.##.##.#.##.##.#.#.#',
    '#...................#',
    '#.#.###.##.#.##.##..#',
    '#.#.###.##.#.##.##..#',
    '#M..................#',
    '#####################'
  ] },
  { name: '太空站', theme: { wall: '#66727f', floor: '#3f4854', ceil: '#000000', fog: 0.006, amb: 0xdde8ff, open: true, sky: 0x04060d, style: 'space', wallH: 3.0, sun: 0.45, torch: 1.0 }, rows: [
    '#####################',
    '#S....#.......#.....#',
    '#.....#.......#.....#',
    '#..#.....###.....#..#',
    '#..#.....#M#.....#..#',
    '#...................#',
    '###..##.......##..###',
    '#....#....#....#....#',
    '###..##.......##..###',
    '#...................#',
    '#..#.....#.#.....#..#',
    '#..#.....###.....#..#',
    '#.....#.......#.....#',
    '#M....#.......#....M#',
    '#####################'
  ] },
  { name: '辦公室', theme: { wall: '#b9c2c9', floor: '#5d6f84', ceil: '#cfd2cf', fog: 0.018, amb: 0xffffff, style: 'office', bright: 0.72, torch: 0.3 }, rows: [
    '#####################',
    '#S....#....#....#...#',
    '#.....#....#....#...#',
    '#.##.......#........#',
    '#.....#.........#.M.#',
    '###.###.##.###.######',
    '#...................#',
    '#.##.##.##.##.##.##.#',
    '#...................#',
    '###.####.###.###.####',
    '#.....#....#....#...#',
    '#..M..#.........#...#',
    '#..........#........#',
    '#.....#....#....#..M#',
    '#####################'
  ] },
  { name: '森林營地', theme: { wall: '#4d6b38', floor: '#6d8c47', ceil: '#000000', fog: 0.016, amb: 0xf2ffe6, open: true, sky: 0x9fd3ee, style: 'forest', wallH: 2.6, sun: 0.6, torch: 0.2 }, rows: [
    '#####################',
    '#S.....##.......##..#',
    '#......##...#.......#',
    '#..#........#...##..#',
    '#..##...M.......#...#',
    '#.......##..........#',
    '#...#...##...##..#..#',
    '#...#........##..#..#',
    '#.......#...........#',
    '#..##...#....M..##..#',
    '#..#.........#...#..#',
    '#......##....#......#',
    '#..M...##.........M.#',
    '#...................#',
    '#####################'
  ] },
  { name: '雪地小鎮', theme: {exp: 0.85,  wall: '#7b5b43', floor: '#e6edf3', ceil: '#000000', fog: 0.02, amb: 0xffffff, open: true, sky: 0xc7dbec, style: 'snow', wallH: 2.8, sun: 0.5, torch: 0.25 }, rows: [
    '#####################',
    '#S..................#',
    '#.##..##..##..##.##.#',
    '#.##..##..##..##.##.#',
    '#...................#',
    '#..M....#.....#.....#',
    '#.##.##.#.###.#.##..#',
    '#.##.##...###...##..#',
    '#...........M.......#',
    '#.##..#.##..##.#.##.#',
    '#.##..#.##..##.#.##.#',
    '#...................#',
    '#.###..##.##..###...#',
    '#M.................M#',
    '#####################'
  ] },
  { name: '廢棄遊樂園', theme: { wall: '#c04a38', floor: '#c7b28c', ceil: '#000000', fog: 0.01, amb: 0xffe4cc, open: true, sky: 0xf3a06c, style: 'park', wallH: 2.2, sun: 0.5, torch: 0.4 }, rows: [
    '#####################',
    '#S.......#.........M#',
    '#.######.#.#######..#',
    '#.#......#.......#..#',
    '#.#.###.....###..#..#',
    '#...#.........#.....#',
    '#.#.#..##.##..#.#...#',
    '#.#....#M..#....#...#',
    '#.#.#..##.##..#.#...#',
    '#...#.........#.....#',
    '#.#.###.....###..#..#',
    '#.#..............#..#',
    '#.######.#.#######..#',
    '#M.......#.........M#',
    '#####################'
  ] },
  { name: '建築工地', theme: {exp: 0.85,  wall: '#9c9b93', floor: '#8c7b62', ceil: '#000000', fog: 0.012, amb: 0xfff6e8, open: true, sky: 0x96c6ec, style: 'site', wallH: 3.0, sun: 0.62, torch: 0.2 }, rows: [
    '#####################',
    '#S...#.......#......#',
    '#....#..###..#..##..#',
    '#.##.......#.....#..#',
    '#.##..##...#..M..#..#',
    '#.....##............#',
    '#..........###...##.#',
    '###..#..M..#.....##.#',
    '#....#.....#........#',
    '#.##...##.....#.....#',
    '#.##...##..#..#..##.#',
    '#..........#.....##.#',
    '#...#..........#....#',
    '#M..#....##....#...M#',
    '#####################'
  ] },
  { name: '地下停車場', theme: { wall: '#4a4f57', floor: '#2e3236', ceil: '#1c1e20', fog: 0.09, amb: 0x3a4558, style: 'garage', torch: 0.6 }, rows: [
    '#####################',
    '#S....#.........#...#',
    '#.###.#.#######.#.#.#',
    '#.#...#.#.....#.#.#.#',
    '#.#.###.#.###.#.###.#',
    '#.#.....#.#...#.....#',
    '#.#######.#.#######.#',
    '#.....M...#.........#',
    '#.#####.###.#######.#',
    '#.#...#...........#.#',
    '#.#.#.#####.#.###.#.#',
    '#M#.#.....M.#.#...#M#',
    '#####################'
  ] },
  { name: '夜市', theme: { wall: '#7a3b2e', floor: '#4a4038', ceil: '#000000', fog: 0.02, amb: 0xffd6a0, open: true, sky: 0x1b1f3b, style: 'market', wallH: 3.0, sun: 0.2, torch: 0.9 }, rows: [
    '#####################',
    '#S.......#.......#..#',
    '#.#####..#..###..#..#',
    '#.#...#..#..#.#..#..#',
    '#...#.#.....#.#.....#',
    '###.#.#####.#.#####.#',
    '#.........#...#.....#',
    '#.###.###.#.###.###.#',
    '#M#...#...........#.#',
    '#.#.#.#####.#####.#.#',
    '#...#.....M.......#M#',
    '#####################'
  ] },
  { name: '地鐵隧道', theme: { wall: '#3d4a5c', floor: '#22262c', ceil: '#101214', fog: 0.11, amb: 0x5a6a8a, style: 'subway', torch: 0.4 }, rows: [
    '#####################',
    '#S...#.....#.....#..#',
    '#.###.###.#.###.###.#',
    '#.....#...#...#.....#',
    '#####.#.###.#.#.#####',
    '#...M.#.....#...#.M.#',
    '#.###.#####.###.#.#.#',
    '#.#...........#.....#',
    '#.#.#########.#####.#',
    '#M#.....M.....#....M#',
    '#####################'
  ] },
  { name: '加油站', theme: {exp: 0.75,  wall: '#c9c2b0', floor: '#4f5257', ceil: '#000000', fog: 0.01, amb: 0xfff1d0, open: true, sky: 0x8fc7e8, style: 'station', wallH: 2.6, sun: 0.9 }, rows: [
    '#####################',
    '#S.....#.....#.....M#',
    '#..##..#..##.#..##..#',
    '#..##.....##.....##.#',
    '#.......M.......M...#',
    '#..##..#..##.#..##..#',
    '#..##..#.....#..##..#',
    '#.......M.......M...#',
    '#..##.....##.....##.#',
    '#M.....#.....#.....M#',
    '#####################'
  ] },
  { name: '醫院病房', theme: { wall: '#c7d6d0', floor: '#8fa39c', ceil: '#dfe8e5', fog: 0.06, amb: 0xdfeee8, style: 'hospital', bright: 0.6, torch: 0.3 }, rows: [
    '#####################',
    '#S..................#',
    '#...#...#...#...#...#',
    '#####.#####.#####.###',
    '#...#...#...#...#...#',
    '#...M.......M.......#',
    '#.#####.#####.#####.#',
    '#.....#...#.....#...#',
    '#.###.#.#.#.###.#.#.#',
    '#M....#...........M.#',
    '#####################'
  ] },
  { name: '碼頭倉庫', theme: { wall: '#5b4a3a', floor: '#2d2a26', ceil: '#161412', fog: 0.08, amb: 0x6b5a48, style: 'dock', torch: 0.5 }, rows: [
    '#####################',
    '#S......#.........#.#',
    '###.###.#.#####.#.#.#',
    '#.#...#.#.....#..M#.#',
    '#.#.#.#.#.#.#.#M#.#.#',
    '#...#...#.....#.....#',
    '#.#####.###.#.#####.#',
    '#.#...M..M....#.#..M#',
    '#.#####.###.#.#.#.#.#',
    '#......M......#.....#',
    '#####################'
  ] },
  { name: '高速休息站', theme: {exp: 0.7,  wall: '#8a8f96', floor: '#505459', ceil: '#000000', fog: 0.02, amb: 0xffc890, open: true, sky: 0xf0a060, style: 'rest', wallH: 2.8, sun: 0.6 }, rows: [
    '#####################',
    '#S.......M#........M#',
    '#.#.#####.#.#.#.#.#.#',
    '#...................#',
    '#.#.#########.#.#.#M#',
    '#..........M......#.#',
    '#.#.#.#.#.#.#.#.#.#M#',
    '#...#.........#.....#',
    '#.#M###.#.###.#####.#',
    '#..................M#',
    '#####################'
  ] },
  { name: '摩天輪樂園', theme: {exp: 0.55,  wall: '#e0a0c0', floor: '#7a6a8a', ceil: '#000000', fog: 0.01, amb: 0xfff0f5, open: true, sky: 0x6fb8ff, style: 'fair', wallH: 3.0, sun: 0.8 }, rows: [
    '#####################',
    '#S................#M#',
    '#.#.###.#.#.#.###.#.#',
    '#......MM.#.......#M#',
    '#.#.#.###.#.###.###M#',
    '#.....M.#.#...#.....#',
    '#######.###.#.#.###.#',
    '#.......#...#.......#',
    '#.#.#.#.#.###.#.###.#',
    '#...................#',
    '#####################'
  ] },
  { name: '圖書館', theme: { wall: '#6b4f2a', floor: '#8a6a40', ceil: '#2a1d10', fog: 0.06, amb: 0xffe0a0, style: 'library', torch: 0.7 }, rows: [
    '#####################',
    '#S..#..........M#...#',
    '#.#.#.###M#####.#M#.#',
    '#.#.#..M#.#...#.#...#',
    '#.#.###.#.#.###.#.###',
    '#.#...#.#.#.....#...#',
    '#.###.###.#.#.#####M#',
    '#.......#.#...#...#.#',
    '#.#.###.#.#.#.#.#.#.#',
    '#........M#M....#...#',
    '#####################'
  ] },
  { name: '地下墓穴', theme: { wall: '#55505a', floor: '#2a262c', ceil: '#0c0a0e', fog: 0.12, amb: 0x6a5a88, style: 'crypt', torch: 0.3 }, rows: [
    '#####################',
    '#S......#..M#.....M.#',
    '#.#.###.#M#.#####M#.#',
    '#.....#M..#.....#...#',
    '#.#.#.#.#######.#.#.#',
    '#.#...........#.#M#M#',
    '#.###.#.###.#.#.#.#.#',
    '#.....#.......#...#.#',
    '#.#.#.#.#####.###.#M#',
    '#.......#...........#',
    '#####################'
  ] },
  { name: '校園操場', theme: {exp: 0.65,  wall: '#d8c9a0', floor: '#7fb069', ceil: '#000000', fog: 0.01, amb: 0xffffff, open: true, sky: 0x9ad8ff, style: 'field', wallH: 2.4, sun: 0.9 }, rows: [
    '#####################',
    '#S#.................#',
    '#.#.#.###.#.#.#####.#',
    '#.........M.#...#...#',
    '###.#.#.###.###.#.#.#',
    '#.................#.#',
    '#.#.#.#.#.#######.###',
    '#.....#.......MM....#',
    '#.###.#.###.#.#.#.#.#',
    '#...#.M......M....M.#',
    '#####################'
  ] }
];
// 地圖統一：廢墟地圖一律 21×15 格。不足 15 行的地圖在上下補一圈實心牆（玩家活動範圍不變）
MAPS.forEach(function (mp) {
  if (!mp.rows || mp.track) return;
  const W0 = mp.rows[0].length;
  let top = true;
  while (mp.rows.length < 15) { const row = '#'.repeat(W0); if (top) mp.rows.unshift(row); else mp.rows.push(row); top = !top; }
});
const CS = 4, WH = 3.6;
// 每日強化（關卡生存）：每天開始前三選一，同一項重複抽到會疊加層數
const UPG = {
  p: [{ id: 'coin', name: '金幣加成', desc: '擊倒怪物獲得金幣 +15%／層' }, { id: 'hp', name: '強化血量', desc: '最大血量 +20／層' }, { id: 'time', name: '延長時限', desc: '每天時間 +15 秒／層' }],
  m: [{ id: 'hpdown', name: '怪物血量下降', desc: '怪物血量 -15%／層' }, { id: 'noarmor', name: '移除護甲', desc: '怪物沒有護盾' }, { id: 'slow', name: '怪物減速', desc: '怪物移速 -8%／層' }, { id: 'sight', name: '感知縮短', desc: '怪物感知距離 -15%／層' }]
};
const UPG_MODES = { coop: 1, hunt: 1, td: 1 };   // 有怪物的模式才有強化
const MON_SH = 40;
function slowMul(up) { return Math.max(0.6, 1 - 0.08 * ((up || {}).slow || 0)); }   // 怪物減速：最多慢 40%
const UPG_MAX = { noarmor: 1, hpdown: 4, slow: 5, sight: 4 };   // 疊滿就不再出現
// 怪物血量／護盾（依強化調整）
// 後期關卡的「有效天數」：10 關後每關只算 0.4 關，怪物才不會無止境變厚
function lateDay(day) { return Math.min(day, 10) + 0.4 * Math.max(0, day - 10); }
// 清剿要打倒幾隻：前 7 關每關 +2，之後約每 3 關 +1，最多 25（時限固定，再多就打不完）
function huntNeed(day, n) { return Math.min(25, 5 + 2 * Math.min(day - 1, 6) + Math.floor(0.4 * Math.max(0, day - 7))) + 2 * (n - 1); }
function monStats(up, day, diff) { const lv = (up || {}).hpdown || 0, na = (up || {}).noarmor || 0, dd = Math.max(0, lateDay(day | 0) - 1), k = diff || 1; return { hp: Math.round(100 * Math.max(0.4, 1 - 0.15 * lv) * (1 + 0.15 * dd) * k), sh: na ? 0 : Math.round((MON_SH + 8 * dd) * k) }; }   // 隨天數變強：每多一天血量 +15%、護盾 +8   // 怪物護盾：傷害先扣護盾再扣血；5 秒沒被打就每秒回 10 點
function monHit(m, dmg) { m.shT = 0; const a = Math.min(m.sh || 0, dmg); m.sh = (m.sh || 0) - a; m.hp -= dmg - a; }
// 賽車場地接在廢墟地圖後面（索引 RUIN_N 起）；其他模式只用廢墟地圖
const RUIN_N = MAPS.length;
if (typeof RACE_ARENAS !== 'undefined') MAPS.push.apply(MAPS, RACE_ARENAS);
const ARENA_N = MAPS.length - RUIN_N;
function arenaIdx(k) { return ARENA_N ? RUIN_N + (((+k) || 0) % ARENA_N + ARENA_N) % ARENA_N : 0; }
function arenaNext(m) { return ARENA_N ? (m < RUIN_N ? RUIN_N : RUIN_N + ((m - RUIN_N + 1) % ARENA_N)) : 0; }
function raceTrackOf(m) { return (MAPS[m] && MAPS[m].track) || (typeof RACE_TRACKS !== 'undefined' && RACE_TRACKS[m]) || [[1, 1]]; }
let MAP = MAPS[0].rows, ROWS = MAP.length, COLS = MAP[0].length, mapIndex = -1;
let BROKEN = [];   // 被炸開的牆 [c, r, 炸開時間]
const WALL_REGEN = 40;   // 炸開的牆幾秒後自動長回來
let WALL_CLOCK = 0;      // 牆的計時（每次 step 累加）
let startCell = [1, 1], floorCells = [], VAN = [6, 6], MONSTER_CELLS = [];
const BAG_MAX = 3, DAY_TIME = 240, MAX_PLAYERS = 4;
// 配件（最多同時裝 2 個，對局中可換）與寶石（每顆 0～5 級）
const ACCS = ['', '跑鞋', '大背包', '快速扳機', '護甲', '消音鞋', '急救針'];
const ACC_NOTE = ['', '移動速度 +6%', '背包多 1 格', '射速 +20%', '生命上限 130', '怪物聽到跑步聲的距離 12 → 7 公尺', '被抓到時自動掙脫一次（每天一次）'];
const GEMS = ['紅寶石', '藍寶石', '黃寶石'];
const GEM_NOTE = ['每級：槍傷害 +8%、擊暈 +0.2 秒', '每級：跑步耗體力 −5%', '每級：賣出金額 +3%'];
function cleanEq(a) { const out = []; (Array.isArray(a) ? a : []).forEach(function (v) { v = v | 0; if (v > 0 && v < ACCS.length && out.indexOf(v) < 0 && out.length < 2) out.push(v); }); return out; }
function cleanGems(a) { const out = [0, 0, 0]; if (Array.isArray(a)) for (let i = 0; i < 3; i++) out[i] = Math.max(0, Math.min(10, a[i] | 0)); return out; }
function hasAcc(p, k) { return !!p.eq && p.eq.indexOf(k) >= 0; }
// 背包等級：每 10 等解鎖一個（Lv10～Lv100 共 10 級），每級多 1 格
const BAG_TIERS = ['普通背包', '帆布背包', '皮革背包', '登山背包', '青銅背包', '白銀背包', '黃金背包', '白金背包', '鑽石背包', '紫晶背包', '傳說背包'];
function bagTierOf(level) { return Math.max(0, Math.min(10, Math.floor((level | 0) / 10))); }
const RARITY = ['普通', '優良', '稀有', '傳說'];
function bagCap(p) { return BAG_MAX + (p.bt | 0) + (hasAcc(p, 2) ? 1 : 0) + (p.veh ? 2 : 0); }   // 推車上可以多放 2 件
// 天氣：0 晴朗、1 下雨（開放場景；雨聲蓋過腳步，怪物聽力 ×0.7）、2 濃霧（怪物視線變短）、3 停電（室內；很暗，怪物視線變短）、4 沙塵暴／太陽風暴（開放場景；能見度低、小地圖不顯示怪物）
const WEATHERS = ['晴朗', '下雨', '濃霧', '停電', '風暴'];
const WX_SIGHT = [1, 1.15, 2.1, 1.6, 1.9], WX_HEAR = [1, 0.7, 1, 1, 0.85];
function maxHp(p) { return (hasAcc(p, 4) ? 130 : 100) + (p.hpUp || 0) + (p.pet === 8 ? 15 : 0); }   // hpUp：血量強化，每層 +20
const KINDS = [
  // rar＝稀有度（0 普通、1 優良、2 稀有、3 傳說）：越值錢越稀有，地圖上會用不同顏色的光圈標出來；誰都撿得起來
  { n: '齒輪', lo: 25, hi: 45, rar: 0 }, { n: '電池', lo: 40, hi: 70, rar: 1 }, { n: '銅線圈', lo: 60, hi: 95, rar: 2 },
  { n: '舊收音機', lo: 35, hi: 60, rar: 1 }, { n: '玩具', lo: 20, hi: 40, rar: 0 }, { n: '馬達', lo: 50, hi: 80, rar: 2 },
  { n: '金條', lo: 100, hi: 140, rar: 3 }, { n: '燈泡', lo: 30, hi: 50, rar: 0 }, { n: '電路板', lo: 45, hi: 70, rar: 1 },
  { n: '儀表', lo: 55, hi: 85, rar: 2 }, { n: '鐵罐', lo: 20, hi: 40, rar: 0 }
];

const CHARS = ['回收員', '機器人', '太空人', '貓貓', '南瓜頭', '紙箱人', '恐龍', '外星人'];
const COSTUMES = ['隊伍色', '迷彩', '霓虹', '黃金', '忍者', '雪白'];        // 服裝（純外觀）
const PETS = ['無', '小狗', '貓頭鷹', '小機器人', '史萊姆', '小貓', '企鵝', '小飛龍', '小幽靈'];   // 後四隻：跑步耗體力−12%、不怕冰怪減速、射速+8%、血量+15； 寵物：小狗 速度+5%、貓頭鷹 怪物偵測距離+8 公尺、小機器人 賣出+10%、史萊姆 體力回復+20%
const WEAPONS = ['鐵管', '扳手', '球棒', '平底鍋', '雨傘', '鹹魚'];
// 槍械：dmg＝對怪物（清剿／死守）每顆傷害、pvp＝廢墟生存戰對人傷害、cd＝射擊間隔、clip＝[回收任務每天子彈, 其他模式彈匣]、
// range＝射程、w＝命中寬度、n＝一次幾顆、spread＝散布（弧度）、stun＝回收任務暈眩秒數、reload＝換彈秒數、auto＝按住連發（槍全部免費，造型才要抽）
const GUNS = [
  { name: '手槍', dmg: 34, pvp: 25, cd: 0.22, clip: [6, 12], range: 45, w: 0.8, n: 1, spread: 0, stun: 2.5, reload: 1.4, auto: false, cost: 0 },
  { name: '霰彈槍', dmg: 15, pvp: 11, cd: 0.75, clip: [3, 6], range: 20, w: 1.0, n: 6, spread: 0.1, stun: 2.2, reload: 1.9, auto: false, cost: 0 },
  { name: '步槍', dmg: 22, pvp: 17, cd: 0.13, clip: [12, 24], range: 52, w: 0.7, n: 1, spread: 0.025, stun: 1.6, reload: 1.8, auto: true, cost: 0 },
  { name: '衝鋒槍', dmg: 15, pvp: 11, cd: 0.08, clip: [16, 32], range: 28, w: 0.8, n: 1, spread: 0.07, stun: 1.1, reload: 1.6, auto: true, cost: 0 },
  { name: '狙擊槍', dmg: 95, pvp: 75, cd: 1.1, clip: [3, 5], range: 80, w: 0.45, n: 1, spread: 0, stun: 4.2, reload: 2.3, auto: false, cost: 0 },
  { name: '破甲重狙', dmg: 150, pvp: 120, cd: 1.8, clip: [2, 3], range: 100, w: 0.4, n: 1, spread: 0, stun: 6, reload: 3.2, auto: false, cost: 0 },
  { name: '機關槍', dmg: 18, pvp: 13, cd: 0.1, clip: [20, 40], range: 40, w: 0.8, n: 1, spread: 0.05, stun: 1.3, reload: 2.6, auto: true, cost: 0 },
  { name: '弓弩', dmg: 60, pvp: 45, cd: 0.9, clip: [4, 6], range: 60, w: 0.5, n: 1, spread: 0, stun: 3.5, reload: 1.6, auto: false, cost: 0 },
  { name: '三連發', dmg: 26, pvp: 19, cd: 0.45, clip: [9, 12], range: 40, w: 0.7, n: 3, spread: 0.05, stun: 2, reload: 1.8, auto: false, cost: 0 },
  { name: '雙管霰彈', dmg: 12, pvp: 9, cd: 0.9, clip: [2, 4], range: 15, w: 1.1, n: 10, spread: 0.15, stun: 2.4, reload: 2.2, auto: false, cost: 0 },
  { name: '迷你衝鋒', dmg: 9, pvp: 7, cd: 0.05, clip: [30, 50], range: 22, w: 0.8, n: 1, spread: 0.1, stun: 0.8, reload: 1.4, auto: true, cost: 0 },
  { name: '重機槍', dmg: 28, pvp: 20, cd: 0.16, clip: [30, 60], range: 60, w: 0.7, n: 1, spread: 0.06, stun: 1.8, reload: 4.0, auto: true, cost: 0 },
  { name: '雷射槍', dmg: 40, pvp: 30, cd: 0.35, clip: [8, 14], range: 70, w: 0.5, n: 1, spread: 0.01, stun: 3, reload: 2.0, auto: false, cost: 0 },
  { name: '燃燒槍', dmg: 24, pvp: 18, cd: 0.25, clip: [10, 16], range: 34, w: 0.8, n: 2, spread: 0.08, stun: 2.6, reload: 2.0, auto: false, cost: 0 },
  { name: '魔法杖', dmg: 45, pvp: 34, cd: 0.3, clip: [10, 16], range: 50, w: 0.7, n: 1, spread: 0.02, stun: 2.8, reload: 1.5, auto: false, cost: 0 },
  { name: '旋風巨炮', dmg: 90, pvp: 70, cd: 1.4, clip: [3, 4], range: 55, w: 1.2, n: 1, spread: 0.02, stun: 4.5, reload: 2.8, auto: false, cost: 0 },
  { name: '赤焰雙管', dmg: 20, pvp: 15, cd: 0.12, clip: [18, 30], range: 36, w: 0.7, n: 2, spread: 0.09, stun: 1.5, reload: 2.2, auto: true, cost: 0 },
  { name: '遊騎兵步槍', dmg: 21, pvp: 16, cd: 0.1, clip: [20, 30], range: 48, w: 0.7, n: 1, spread: 0.03, stun: 1.4, reload: 1.7, auto: true, cost: 0 },
  { name: '冰紅茶', dmg: 14, pvp: 10, cd: 0.5, clip: [6, 10], range: 26, w: 1.0, n: 4, spread: 0.2, stun: 3.2, reload: 1.2, auto: false, cost: 0 },
  { name: '水槍', dmg: 5, pvp: 4, cd: 0.04, clip: [40, 60], range: 14, w: 1.2, n: 1, spread: 0.12, stun: 0.6, reload: 1.0, auto: true, cost: 0 },
  { name: '魚槍', dmg: 70, pvp: 50, cd: 1.0, clip: [3, 5], range: 30, w: 0.6, n: 1, spread: 0.03, stun: 3.8, reload: 2.0, auto: false, cost: 0 },
  { name: '貓咪槍', dmg: 16, pvp: 12, cd: 0.3, clip: [8, 12], range: 38, w: 0.8, n: 2, spread: 0.06, stun: 2.0, reload: 1.3, auto: false, cost: 0 },
  { name: '狗狗槍', dmg: 26, pvp: 19, cd: 0.6, clip: [5, 8], range: 30, w: 0.9, n: 1, spread: 0.04, stun: 2.4, reload: 1.6, auto: false, cost: 0 },
  { name: '大蔥槍', dmg: 55, pvp: 40, cd: 0.7, clip: [4, 6], range: 45, w: 0.7, n: 1, spread: 0.02, stun: 3, reload: 2, auto: false, cost: 0 }
];
const HATS = ['無', '安全帽', '頭燈', '天線', '光環', '皇冠', '冠軍王冠'];   // 頭飾（純外觀）；最後一個是限定，只有週排行榜前 3 名能拿到
const pick = (v, n) => { v = Math.floor(+v); return v >= 0 && v < n ? v : 0; };

const isWall = (c, r) => r < 0 || c < 0 || r >= ROWS || c >= COLS || MAP[r][c] === '#';
const cellOf = (x, z) => [Math.floor(x / CS), Math.floor(z / CS)];
const center = (c, r) => [c * CS + CS / 2, r * CS + CS / 2];

function blocked(x, z, rad) {
  return isWall(Math.floor((x - rad) / CS), Math.floor((z - rad) / CS)) ||
         isWall(Math.floor((x + rad) / CS), Math.floor((z - rad) / CS)) ||
         isWall(Math.floor((x - rad) / CS), Math.floor((z + rad) / CS)) ||
         isWall(Math.floor((x + rad) / CS), Math.floor((z + rad) / CS));
}
function los(x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.5);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (isWall(Math.floor((x0 + (x1 - x0) * t) / CS), Math.floor((z0 + (z1 - z0) * t) / CS))) return false;
  }
  return true;
}
function bfs(sc, sr, gc, gr) {
  if (isWall(sc, sr) || isWall(gc, gr)) return null;
  const prev = new Int32Array(COLS * ROWS).fill(-1);
  const start = sr * COLS + sc, goal = gr * COLS + gc;
  const q = [start]; prev[start] = start;
  for (let h = 0; h < q.length; h++) {
    const cur = q[h];
    if (cur === goal) break;
    const c = cur % COLS, r = (cur - c) / COLS;
    const nb = [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]];
    for (let k = 0; k < 4; k++) {
      const nc = nb[k][0], nr = nb[k][1];
      if (isWall(nc, nr)) continue;
      const id = nr * COLS + nc;
      if (prev[id] !== -1) continue;
      prev[id] = cur; q.push(id);
    }
  }
  if (prev[goal] === -1) return null;
  const path = [];
  for (let cur = goal; ; cur = prev[cur]) {
    path.push([cur % COLS, Math.floor(cur / COLS)]);
    if (cur === start) break;
  }
  return path.reverse();
}

let LOCKERS = [], LOCKER_W = [];
// 櫃子裡的近戰攻擊物：拿到後當天換成這把的數值（只對玩家生效，傷害／攻擊冷卻／攻擊距離）
const LWFX = [{ dmg: 65, cd: 0.65, rng: 2.4 }, { dmg: 55, cd: 0.4, rng: 2.0 }, { dmg: 75, cd: 0.85, rng: 2.9 }, { dmg: 45, cd: 0.5, rng: 2.2 }, { dmg: 40, cd: 0.55, rng: 3.3 }, { dmg: 30, cd: 0.45, rng: 2.4 }];
const SPAWN_OFF = [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]];
const r2 = (v) => Math.round(v * 100) / 100;

// 怪物種類（依序）：0 紅＝火（追逐較快）、1 藍＝冰（靠近減速）、2 綠＝毒（緩慢、靠近扣血）、3 紫＝暗影（追逐更快）
const KIND_CHASE = [1.15, 1, 1, 1.08];
const TT_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
function newTT() { return { cells: ['', '', '', '', '', '', '', '', ''], x: null, o: null, turn: 'X', over: null, winner: null, timer: 0 }; }
const DIFF_MUL = { easy: 0.75, normal: 1, hard: 1.3 }, DIFF_SPD = { easy: 0.92, normal: 1, hard: 1.12 };
function quotaFor(day, n) { return 200 + 100 * Math.min(day, 12) + 50 * Math.max(0, Math.min(day, 20) - 12) + 20 * Math.max(0, Math.min(day, 30) - 20) + 120 * (n - 1); }   // 時限固定，目標不能一直等速加：12 關後變慢，30 關後不再加
const ITEM_SWAP = 30;   // 每隔幾秒換掉地上的一件物品（30 秒刷新）

function Sim(rng) {
  this.rng = rng || Math.random;
  this.players = [];
  this.phase = 'lobby'; this.smokes = [];
  this.day = 1; this.money = 0; this.quota = 0; this.time = 0;
  this.diff = 'normal'; this.adapt = 1; this.maxDay = 0;   // 回收任務的難度與天數上限（0＝無限天）
  this.items = []; this.monsters = []; this.events = [];
  this.pvp = true;   // 互相傷害（房主可在大廳開關）
  this.map = 0;      // 地圖編號（房主可在大廳選）
  this.baseStyle = 0;   // 基地造型（房主在大廳選，見 BASE_STYLES）
  this.mode = 'coop'; // coop 回收任務／hunt 清剿行動（用槍擊倒怪物）
}
Sim.prototype.player = function (id) {
  for (let i = 0; i < this.players.length; i++) if (this.players[i].id === id) return this.players[i];
  return null;
};
/** 房間大廳裡換造型／槍：更新這位玩家的裝備（只在大廳有效，開局後不能換） */
Sim.prototype.updateLook = function (id, look) {
  const p = this.player(id);
  if (!p || this.phase !== 'lobby') return;
  look = look || {};
  p.c = pick(look.c, CHARS.length); p.w = pick(look.w, WEAPONS.length); p.h = pick(look.h, HATS.length);
  p.o = pick(look.o, COSTUMES.length); p.pet = pick(look.pet, PETS.length);
  p.gun = pick(look.gun, GUNS.length); p.eq = cleanEq(look.eq); p.gems = cleanGems(look.gems);
  p.clip = GUNS[p.gun].clip[0]; p.ammo = p.clip;
  p.bt = Math.max(0, Math.min(10, look.bt | 0));
};
Sim.prototype.addPlayer = function (id, name, look) {
  if (this.player(id)) return this.player(id);
  if (this.players.length >= MAX_PLAYERS) return null;
  let slot = 0;
  while (this.players.some(function (p) { return p.slot === slot; })) slot++;
  look = look || {};
  const p = { id: id, name: String(name || '玩家').slice(0, 12), slot: slot, bt: Math.max(0, Math.min(10, look.bt | 0)), c: pick(look.c, CHARS.length), w: pick(look.w, WEAPONS.length), h: pick(look.h, HATS.length), o: pick(look.o, COSTUMES.length), pet: pick(look.pet, PETS.length), gun: pick(look.gun, GUNS.length), eq: cleanEq(look.eq), gems: cleanGems(look.gems), x: VAN[0], z: VAN[1], yaw: 0,
    run: false, loud: false, spk: false, alive: true, bag: [], hp: 100, atkCd: 0, hurtT: 99, earned: 0, kills: 0,
    clip: GUNS[pick(look.gun, GUNS.length)].clip[0], ammo: GUNS[pick(look.gun, GUNS.length)].clip[0], gunCd: 0, reload: 0, bombs: 99, smCd: 0 };   // 中途加入也要有子彈、炸藥
  this.players.push(p);
  return p;
};
Sim.prototype.removePlayer = function (id) {
  const p = this.player(id);
  if (!p) return;
  if (this.phase === 'play') this._dropBag(p);
  this.players = this.players.filter(function (q) { return q.id !== id; });
  if (this.phase === 'play' && this.mode !== 'br' && !this.players.some(function (q) { return q.alive; })) this._end(false, 'dead');
};
Sim.prototype.roster = function () {
  return this.players.map(function (p) { return { id: p.id, name: p.name, slot: p.slot, c: p.c, w: p.w, h: p.h || 0, o: p.o || 0, pet: p.pet || 0, gun: p.gun || 0, eq: p.eq || [], gems: p.gems || [0, 0, 0], bt: p.bt | 0 }; });
};

/** 炸開的牆過了 WALL_REGEN 秒就長回來；有人或怪還站在那格附近就等一下，免得把人卡在牆裡 */
/** 每隔一段時間，把地上一件沒人拿的物品換到別的地方（換成另一種）。 */
Sim.prototype._swapItem = function () {
  const alive = this.players.filter(function (p) { return p.alive; });
  const pool = [];
  for (let i = 0; i < this.items.length; i++) if (!this.items[i].taken) pool.push(i);
  if (!pool.length) return;
  const i = pool[Math.floor(this.rng() * pool.length)];
  const cands = floorCells.filter(function (c) {
    if (MONSTER_CELLS.some(function (m) { return m[0] === c[0] && m[1] === c[1]; })) return false;
    const p = center(c[0], c[1]);
    return alive.every(function (q) { return Math.hypot(p[0] - q.x, p[1] - q.z) > 8; });
  });
  if (!cands.length) return;
  const c = cands[Math.floor(this.rng() * cands.length)], p = center(c[0], c[1]);
  const kind = Math.floor(this.rng() * KINDS.length), k = KINDS[kind];
  const it = this.items[i];
  it.x = r2(p[0] + (this.rng() - 0.5) * 2); it.z = r2(p[1] + (this.rng() - 0.5) * 2); it.kind = kind;
  const rare = this.rng() < 0.08;   // 約 8% 稀有掉落：價值 2.5 倍
  it.value = Math.round((k.lo + this.rng() * (k.hi - k.lo)) * (rare ? 2.5 : 1) / 5) * 5;
  this.events.push({ t: 'swap', i: i, x: it.x, z: it.z, kind: kind, value: it.value });
};
Sim.prototype._healWalls = function () {
  const self = this;
  BROKEN.slice().forEach(function (b) {
    if (WALL_CLOCK - b[2] < WALL_REGEN || self._cellBusy(b[0], b[1])) return;
    restoreCell(b[0], b[1]);
    self.events.push({ t: 'heal', c: b[0], r: b[1] });
  });
};
Sim.prototype._cellBusy = function (c, r) {
  const x0 = c * CS - 0.6, x1 = (c + 1) * CS + 0.6, z0 = r * CS - 0.6, z1 = (r + 1) * CS + 0.6;
  const inside = function (x, z) { return x > x0 && x < x1 && z > z0 && z < z1; };
  return this.players.some(function (p) { return inside(p.x, p.z); }) || this.monsters.some(function (m) { return inside(m.x, m.z); });
};

// 天氣抽籤：天數越多，晴天越少、可變因素越多；開放地圖才會有雨與風暴
Sim.prototype._rollWeather = function (day, openMap) {
  const r = this.rng();
  const clear = Math.max(0.1, 0.35 - 0.06 * (day - 2));
  return r < clear ? 0 : r < clear + 0.25 ? 2 : openMap ? (r < clear + 0.47 ? 1 : 4) : 3;
};
Sim.prototype.startDay = function (day) {
  // 依玩家表現調整怪物強度：上一天大家掉血很少（太簡單）就加強，掉血很多（太難）就減弱；目標是大約掉 50% 血
  if (day > 1) {
    const n = Math.max(1, this.players.filter(function (p) { return !p.ai; }).length), ratio = this.mode === 'td' && this.td ? (100 - this.td.core) / 100 : (this.dayHurt || 0) / (100 * n);   // 死守看回收車掉多少血
    this.adapt = Math.max(0.75, Math.min(1.35, (this.adapt || 1) + (ratio < 0.25 ? 0.08 : ratio > 0.9 ? -0.08 : 0)));
  } else this.adapt = 1;   // 自動調整的倍率；和玩家選的難度 this.diff（easy／normal／hard 字串）是兩回事
  this.dayHurt = 0;
  restoreMap();
  if (this.mode === 'race' && this.map < RUIN_N) this.map = arenaIdx(this.map);   // 賽車一律用賽道場地
  this.map = setMap(this.map);
  const self = this, n = Math.max(1, this.players.length);
  this.day = day; this.phase = 'play'; this.money = 0; this.pad = null;
  if (day === 1) this.upg = {};   // 新一局才清空強化
  const U = this.upg || {}, slowK = slowMul(U);
  this.time = DAY_TIME + 15 * (U.time || 0);   // 延長時限
  this.pendingPick = null;   // 三選一在結算畫面產生（見 main.js upgShow）
  this.boardPos = this._spotAt(VAN[0], VAN[1], 2.5, 4) || [VAN[0] + 2.5, VAN[1]];
  this.tt = newTT();
  this.trophy = this._spotAt(VAN[0], VAN[1], 12, 25);   // 搶獎盃：地圖上一座獎盃，按住 E 3 秒的人拿走
  const td = this.mode === 'td', hunt = this.mode === 'hunt' || td, br = this.mode === 'br';   // 死守沿用清剿的槍與彈匣
  this.players = this.players.filter(function (p) { return !p.ai; });   // 上一局的機器人先清掉
  const dm = this.mode === 'coop' ? DIFF_MUL[this.diff] || 1 : 1;   // 回收任務：難度影響目標金額
  this.quota = br ? 0 : hunt ? 50 * huntNeed(day, n) : Math.round(quotaFor(day, n) * dm); this.events = [];   // 清剿：每擊倒一隻 $50
  this.smokes = []; this.swapT = ITEM_SWAP;
  if (this.mode === 'race') { this.time = 99999; this.quota = 0; this._raceInit(); }   // 賽車：沒有時間限制、沒有怪
  if (this.mode === 'escape') this._escapeInit(n);   // 逃離出口：時限內帶到一半以上的人逃出出口
  if (this.mode === 'relic') this._relicInit();   // 奪寶：時限內搶到 3～5 座獎盃（每搶一座，下一座會換地點出現）
  this.players.forEach(function (p) { p.skCd = 0; p.smCd = 0; p.shieldT = 0; p.hideT = 0; p.stealthT = 0; p.rallyT = 0; });   // 每天開始技能冷卻歸零
  // 物品：隨機放在離起點有段距離的格子
  const cands = floorCells.filter(function (c) {
    if (Math.abs(c[0] - startCell[0]) + Math.abs(c[1] - startCell[1]) < 4) return false;
    return !MONSTER_CELLS.some(function (m) { return m[0] === c[0] && m[1] === c[1]; });
  });
  for (let i = cands.length - 1; i > 0; i--) {
    const j = Math.floor(this.rng() * (i + 1)), t = cands[i]; cands[i] = cands[j]; cands[j] = t;
  }
  const count = hunt || br || this.mode === 'race' || this.mode === 'escape' || this.mode === 'relic' ? 0 :   // 逃離出口、奪寶不放廢料：撿滿會冒出傳回基地的傳送陣，反而害人
    Math.min(cands.length, Math.round(floorCells.length / 7) + 2 * n + 2 * day);   // 數量隨天數成長
  this.items = [];
  for (let i = 0; i < count; i++) {
    const p = center(cands[i][0], cands[i][1]);
    const kind = Math.floor(this.rng() * KINDS.length), k = KINDS[kind];
    this.items.push({ x: r2(p[0] + (this.rng() - 0.5) * 2), z: r2(p[1] + (this.rng() - 0.5) * 2), kind: kind,
      value: Math.round((k.lo + this.rng() * (k.hi - k.lo)) / 5) * 5, taken: false });
  }
  // 地圖陷阱：0 彈簧（踩到衝刺）、1 大坑（踩到減速）；每天 2 + 天數 個，不放在物品格上
  this.traps = [];
  if (!hunt && !br && this.mode !== 'race') {
    const tn = Math.min(2 + day, Math.max(0, cands.length - count));
    for (let i = 0; i < tn; i++) { const c = cands[count + i], p = center(c[0], c[1]); this.traps.push([r2(p[0]), r2(p[1]), i % 2]); }
  }
  // 怪物：第 3 天起 2 隻，第 6 天起 3 隻
  const mc = br || td ? 0 : hunt ? Math.min(4, 1 + day) : day >= 6 ? 4 : day >= 3 ? 2 : 1;
  this.monsters = [];
  for (let i = 0; i < mc; i++) {
    const mcell = MONSTER_CELLS[i] || floorCells[Math.floor(this.rng() * floorCells.length)];   // 地圖的怪物點不夠時，隨機放在地板上
    const p = center(mcell[0], mcell[1]);
    const type = day >= 3 && i % 4 === 3 ? 2 : day >= 2 && i % 4 === 1 ? 1 : day >= 4 && i % 4 === 2 ? 3 : 0, st = monStats(this.upg, day, this.adapt), fk = type === 1 ? 0.7 : type === 3 ? 2.2 : 1;   // 3 重型：血厚、走得慢、體型大
    this.monsters.push({ type: type, statue: type === 0 && day >= 4 && i % 2 === 1, x: p[0], z: p[1], rot: 0, state: 'wander', path: null, goal: null, lost: 0, repath: 0, cool: 0, target: null, hp: Math.round(st.hp * fk), maxHp: Math.round(st.hp * fk), sh: st.sh, shMax: st.sh, shT: 0, dead: 0, under: false, ut: 2 + this.rng() * 3 });
  }
  if (this.mode === 'hunt' && day % 5 === 0 && this.monsters[0]) { const b = this.monsters[0]; b.type = 4; b.statue = false; b.maxHp = b.hp = b.maxHp * 6; b.shMax = b.sh = b.shMax * 3; this.events.push({ t: 'boss', x: r2(b.x), z: r2(b.z) }); }   // 清剿每 5 關一隻魔王
  if (hunt || br || this.mode === 'race') this.trophy = null;
  if (this.mode === 'race') this.boardPos = null;   // 賽道上不放圈圈叉叉桌（會擋路）
  this.chaseSpeed = Math.min(3.9 + 0.1 * (day - 1), 4.9);   // 跑步（9）一定甩得掉；走路（4.2）在後期甩不掉
  this.wanderSpeed = Math.min(2.1 + 0.05 * (day - 1), 2.8);
  this.chaseSpeed *= slowK; this.wanderSpeed *= slowK;
  if (this.mode === 'coop') { const sp = DIFF_SPD[this.diff] || 1; this.chaseSpeed *= sp; this.wanderSpeed *= sp; }   // 困難怪物跑得快一點
  let mapCenterSpawn = null;
  if (td) { const cc = COLS / 2, cr = ROWS / 2; let best = null, bd = Infinity; for (const c of floorCells) { const d = Math.hypot(c[0] - cc, c[1] - cr); if (d < bd) { bd = d; best = c; } } if (best) mapCenterSpawn = center(best[0], best[1]); }
  this.players.forEach(function (p) {
    const o = SPAWN_OFF[p.slot % 4];
    p.lk = null; p.lkCd = 0; p.lw = null;
    const sp = td ? mapCenterSpawn : null;   // 死守：出生在地圖正中間（最近的地板）
    p.alive = true; p.bag = []; p.x = (sp ? sp[0] : VAN[0]) + o[0]; p.z = (sp ? sp[1] : VAN[1]) + o[1];
    if (blocked(p.x, p.z, 0.45)) { const f = this._freeNear(p.x, p.z); p.x = f[0]; p.z = f[1]; }   p.yaw = -Math.PI * 0.75;   // 出生點卡在牆裡：找附近空地
    if (self.mode === 'race' && self.race) { const g = raceGrid(self.race.route, p.slot | 0); if (g) { p.x = g[0]; p.z = g[1]; p.yaw = g[2]; } }   // 賽車：站在起跑線上、面向賽道
    p.bombs = 99;   // 炸藥不限量（顯示成 ∞）
    p.run = p.loud = false; p.hpUp = 20 * ((self.upg || {}).hp || 0); p.hp = maxHp(p); p.atkCd = 0; p.hurtT = 99; p.esc = false;
    p.clip = GUNS[p.gun | 0].clip[hunt || br ? 1 : 0]; p.ammo = p.clip; p.gunCd = 0; p.reload = 0;   // 回收任務每天 6 發（擊中讓怪物暈 2.5 秒）；清剿行動彈匣 12 發、自動裝填
    if (day === 1) { p.earned = 0; p.kills = 0; p.mk = 0; }
  });
  this.zone = null; this.pz = null;
  // 死守：怪物一波一波走向回收車（核心），玩家開槍、花錢蓋砲塔守住它
  this.td = null; this.towers = [];
  if (td) {
    const total = Math.min(60, 10 + 4 * (day - 1)) + 3 * (n - 1);
    this.td = { core: 100, total: total, left: total, spawnT: 3, gap: Math.max(0.8, 3.2 - 0.24 * day), boss: day % 5 === 0, hp: Math.round((55 + 15 * lateDay(day) + 1.2 * lateDay(day) * lateDay(day)) * this.adapt * Math.max(0.4, 1 - 0.15 * (U.hpdown || 0))), speed: Math.min(2.4 + 0.15 * day, 4) * slowK };
    this.money = 100; this.quota = 0;   // 開局 $100，剛好蓋一座砲塔；每擊倒一隻 +$50
    for (let i = 0; i < Math.min(12, 6 + Math.floor(day / 2)); i++) this.monsters.push({ x: VAN[0], z: VAN[1], rot: 0, state: 'wander', path: null, goal: null, lost: 0, repath: 0, cool: 0, target: null, hp: 0, maxHp: 100, sh: U.noarmor ? 0 : MON_SH, shMax: U.noarmor ? 0 : MON_SH, shT: 0, dead: 1e9, idle: true });
  }
  // 天氣與天然災害（第 1 天固定晴朗、沒有災害；廢墟生存戰不啟用）
  const openMap = !!MAPS[this.map].theme.open;
  this.weather = 0; this.disT = -1; this.strikes = [];
  this.wxT = 0; this.wxOpen = openMap;
  if (!br && day > 1) {
    this.weather = this._rollWeather(day, openMap);
    this.wxT = 70 + this.rng() * 50;   // 白天每 70～120 秒換一次天氣
    this.disT = 60 + this.rng() * 100;   // 剩餘時間到這個秒數時發生
    this.disKind = this.rng() < 0.5 ? 'quake' : 'strike';
  }
  // 載具：回收車旁的推車（廢墟生存戰沒有）
  this.players.forEach(function (p) { p.veh = false; });
  const vs = br || this.mode === 'race' ? null : this._spotAt(VAN[0], VAN[1], 2.5, 6);   // 賽車也沒有推車（會擋在跑道上）
  this.players.forEach(function (p) { p.ride = false; });
  this.veh = vs ? { x: vs[0], z: vs[1], rider: null, pass: [] } : null;
  if (this.mode === 'race') this.monsters = [];   // 賽車沒有怪
  if (br) this._startBR();
  return self.dayInfo();
};
// 從出生點走到 (x, z) 的實際路程（公尺，沿走廊走，不是直線）
Sim.prototype._walkLen = function (x, z) { const a = cellOf(VAN[0], VAN[1]), b = cellOf(x, z), r = bfs(a[0], a[1], b[0], b[1]); return (r ? r.length : 40) * CS; };
// 限時模式的時間倍率：每過一關少 6%，最少剩 65%
function dayTight(day) { return Math.max(0.65, 1 - 0.06 * (day - 1)); }
// 奪寶的獎盃位置：用實際路程挑（離 (x, z) 走 20～60 公尺），不會直線很近卻要繞一大圈
Sim.prototype._relicSpot = function (x, z) {
  const a = cellOf(x, z), pool = []; let near = null, nd = Infinity;
  floorCells.forEach(function (c) {
    const q = center(c[0], c[1]); if (blocked(q[0], q[1], 0.5) || Math.hypot(q[0] - VAN[0], q[1] - VAN[1]) < 8) return;
    const r = bfs(a[0], a[1], c[0], c[1]); if (!r) return; const d = r.length * CS;
    if (d >= 20 && d <= 60) pool.push(q); else if (d > 60 && d < nd) { nd = d; near = q; }
  });
  return pool.length ? pool[Math.floor(this.rng() * pool.length)] : near;
};
// 奪寶：第 1、2 關 3 座，第 3、4 關 4 座，第 5 關起 5 座；時限依地圖大小
Sim.prototype._relicInit = function () {
  this.relicN = 0; this.relicNeed = Math.min(5, 3 + Math.floor((this.day - 1) / 2)); this.quota = 0;
  this.trophy = this._relicSpot(VAN[0], VAN[1]);
  this.time = this.timeMax = Math.round((15 + 25 * this.relicNeed) * Math.max(0.8, dayTight(this.day)));   // 每座約 25 秒
};
// 逃離出口：出口放在離出生點最遠的幾格之一；時限依走到出口的實際路程（走路時間的 1.9 倍＋20 秒）；需要一半（至少 1 人）到達
Sim.prototype._escapeInit = function (n) {
  const far = floorCells.map(function (c) { const q = center(c[0], c[1]); return [q, Math.hypot(q[0] - VAN[0], q[1] - VAN[1])]; }).sort(function (a, b) { return b[1] - a[1]; });
  this.exit = far.length ? far[Math.floor(this.rng() * Math.min(10, far.length))][0] : null;
  this.time = this.timeMax = this.exit ? Math.round((20 + this._walkLen(this.exit[0], this.exit[1]) / 4.2 * 1.9) * dayTight(this.day)) : 90; this.quota = 0; this.escaped = 0; this.escNeed = Math.max(1, Math.ceil(n / 2));
  this.players.forEach(function (p) { p.out = false; });
};
Sim.prototype.dayInfo = function () {
  const spawns = {};
  const isRace = this.mode === 'race';
  this.players.forEach(function (p) { spawns[p.id] = isRace ? [p.x, p.z, p.yaw] : [p.x, p.z]; });
  return { t: 'day', map: this.map, mode: this.mode, base: this.baseStyle, day: this.day, quota: this.quota, time: this.time, monsters: this.monsters.length, exit: this.exit || null, hpUp: 20 * ((this.upg || {}).hp || 0), kg: this._killGold(), need: this.mode === 'relic' ? this.relicNeed : undefined,
    items: this.items.map(function (i) { return [i.x, i.z, i.kind, i.value]; }), traps: this.traps || [], spawns: spawns, weather: this.weather || 0, zone: this.zone ? [this.zone.x, this.zone.z, this.zone.r0] : null };
};
Sim.prototype.toLobby = function () { this.phase = 'lobby'; this.day = 1; this.events = []; this.zone = null; this.players = this.players.filter(function (p) { return !p.ai; }); };

Sim.prototype.setInput = function (id, m) {
  const p = this.player(id);
  if (!p || !m) return;
  p.spk = !!m.spk;
  p.rs = !!m.rs;   // 按住 E 救援
  if (this.phase !== 'play' || !p.alive || p.out) return;
  if (m.lk !== undefined) this._lockerToggle(p, m.lk);
  if (p.lk) { p.run = p.loud = false; return; }   // 躲在櫃子裡：不能移動
  if (m.sm && (p.smCd || 0) <= 0) { p.smCd = 20; this.smokes.push({ x: p.x, z: p.z, t: 6 }); this.events.push({ t: 'smoke', id: p.id, x: p.x, z: p.z }); }   // 煙霧彈：冷卻 20 秒，不影響金額
  // 太空人技能「月光波」：7 公尺內怪物暫停 3 秒，冷卻 25 秒
  if (m.sk && (p.skCd || 0) <= 0) this._skill(p);
  if (typeof m.tt === 'number') this._ttMove(p, m.tt);
  const x = +m.x, z = +m.z, yaw = +m.yaw;
  if (isFinite(x) && isFinite(z) && !blocked(x, z, 0.3)) { p.x = x; p.z = z; }
  if (isFinite(yaw)) p.yaw = yaw;
  p.run = !!m.run; p.loud = !!m.loud; p.air = !!m.air; if (m.vh) p.vq = true;
};

// 櫃子：靠近按「櫃」進去躲（最多 8 秒、再按一次出來），進去時順便拿到櫃內的攻擊物；出來後冷卻 10 秒
Sim.prototype._lockerToggle = function (p, idx) {
  if (p.lk) { if (idx === -1) this._lockerExit(p); return; }
  if (idx < 0 || (p.lkCd || 0) > 0 || !LOCKERS[idx]) return;
  const k = LOCKERS[idx];
  if (Math.hypot(k[0] - p.x, k[1] - p.z) > 1.8) return;
  p.lk = { i: idx, t: 8 }; p.x = k[0]; p.z = k[1];
  p.lw = LOCKER_W[idx];
  p.shieldT = Math.max(p.shieldT || 0, 4);   // 拿到近戰武器：4 秒護盾（怪物抓不到）
  this.events.push({ t: 'lkw', id: p.id, w: WEAPONS[p.lw] });
  this.events.push({ t: 'shield', id: p.id });
};
Sim.prototype._lockerExit = function (p) {
  p.lk = null; p.lkCd = 10;
  const d = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let i = 0; i < d.length; i++) { const x = p.x + d[i][0] * 1.1, z = p.z + d[i][1] * 1.1; if (!blocked(x, z, 0.3)) { p.x = x; p.z = z; return; } }
};
Sim.prototype._dropBag = function (p) {
  if (!p.bag.length) return;
  const list = [];
  for (let k = 0; k < p.bag.length; k++) {
    const it = this.items[p.bag[k]];
    let x = p.x + (this.rng() - 0.5) * 1.2, z = p.z + (this.rng() - 0.5) * 1.2;
    if (blocked(x, z, 0.3)) { x = p.x; z = p.z; }
    it.x = r2(x); it.z = r2(z); it.taken = false; it.cool = 1.5;
    list.push([p.bag[k], it.x, it.z]);
  }
  p.bag = [];
  this.events.push({ t: 'drop', list: list });
};
Sim.prototype._end = function (win, why) {
  if (this.phase !== 'play') return;
  this.phase = win ? 'won' : 'lost';
  this.events.push({ t: 'end', win: win, why: why, rr: this.raceRes, core: this.td ? this.td.core : undefined, ec: this.mode === 'escape' ? [this.escaped | 0, this.escNeed | 0] : this.mode === 'relic' ? [this.relicN | 0, this.relicNeed | 0] : undefined, tm: this.timeMax || undefined, day: this.day, money: this.money, quota: this.quota, time: Math.max(0, Math.ceil(this.time)),
    stats: this.players.map(function (p) { return { id: p.id, name: p.name, slot: p.slot, earned: p.earned, kills: p.kills, mk: p.mk || 0, alive: p.alive, rank: p.rank || 0, ai: !!p.ai }; }) });
};

/** 對局中更換配件：立刻生效（子彈上限等下一天才變） */
Sim.prototype.setEquip = function (id, eq) {
  const p = this.player(id);
  if (!p) return false;
  p.eq = cleanEq(eq); p.hp = Math.min(p.hp, maxHp(p));
  return true;
};
/** 開槍：依槍種（GUNS）沿面對方向打出一或多顆子彈，每顆打中最近、沒被牆擋住的怪物（廢墟生存戰也會打到人）。
 *  回收任務＝暈眩；清剿／死守＝扣血，歸零擊倒並得 $50。 */
Sim.prototype.shoot = function (id, yaw) {
  const p = this.player(id);
  if (!p || this.phase !== 'play' || !p.alive || p.gunCd > 0 || p.reload > 0) return;
  if (!(p.ammo > 0)) { this.events.push({ t: 'noammo', id: id }); p.gunCd = 0.4; return; }
  if (isFinite(+yaw)) p.yaw = +yaw;
  const G = GUNS[p.gun | 0], td = this.mode === 'td', hunt = this.mode === 'hunt' || td, br = this.mode === 'br';
  const gem = 1 + 0.08 * (p.gems ? p.gems[0] : 0);
  p.gunCd = G.cd * (hasAcc(p, 3) ? 1 / 1.2 : 1) * (p.pet === 7 ? 1 / 1.08 : 1); p.ammo--;
  if (p.ammo <= 0) p.ammo = p.clip || 12;   // 子彈不限量：打完立刻補滿，不用換彈
  for (let k = 0; k < G.n; k++) {
    const a = p.yaw + (G.spread ? (this.rng() - 0.5) * 2 * G.spread : 0), fx = -Math.sin(a), fz = -Math.cos(a);
    let hit = -1, hd = G.range;
    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i];
      if (m.dead > 0 || m.under) continue;
      const dx = m.x - p.x, dz = m.z - p.z, along = dx * fx + dz * fz;
      if (dx * dx + dz * dz < 0.49) { hit = i; hd = 0.01; continue; }   // 貼身（0.7 公尺內）一定打得到
      if (along <= 0 || along > hd || Math.abs(dx * fz - dz * fx) > G.w + (m.type === 4 ? 0.6 : 0)) continue;
      if (!los(p.x, p.z, m.x, m.z)) continue;
      hit = i; hd = along;
    }
    let hitP = null;
    if (br) {
      for (let i = 0; i < this.players.length; i++) {
        const q = this.players[i];
        if (q === p || !q.alive) continue;
        const dx = q.x - p.x, dz = q.z - p.z, along = dx * fx + dz * fz;
        if (along <= 0 || along > hd || Math.abs(dx * fz - dz * fx) > G.w * 0.7) continue;
        if (!los(p.x, p.z, q.x, q.z)) continue;
        hitP = q; hd = along; hit = -1;
      }
    }
    let hx, hz, kill = false, mdS = 0, mdH = 0;
    // 距離衰減：射程 40% 以內全傷害，越遠越低，最遠只剩 35%（遠遠看到輪廓就能打死太簡單）
    const fall = hd <= G.range * 0.4 ? 1 : Math.max(0.35, 1 - (hd - G.range * 0.4) / (G.range * 0.6) * 0.65);
    if (hitP) {
      hx = hitP.x; hz = hitP.z;
      hitP.hp -= G.pvp * (p.boost ? 1.5 : 1) * gem * fall; hitP.hurtT = 0;
      if (hitP.hp <= 0) { kill = true; this._brKill(hitP, p); }
      else this.events.push({ t: 'hit', id: hitP.id, by: p.id, hp: Math.round(hitP.hp) });
    } else if (hit >= 0) {
      const m = this.monsters[hit]; hx = m.x; hz = m.z;
      if (hunt) {
        const s0 = m.sh || 0, h0 = m.hp; monHit(m, G.dmg * gem * fall); m.cool = 0.25; mdS = s0 - (m.sh || 0); mdH = h0 - m.hp;
        if (m.hp <= 0) { kill = true; m.dead = td ? 1e9 : 3; m.idle = td; m.state = 'wander'; m.path = null; this.money += this._reward(m); p.earned += 50; p.mk = (p.mk || 0) + 1; }
        else if (!td) { m.state = 'chase'; m.target = p.id; m.goal = cellOf(p.x, p.z); m.lost = 0; m.repath = 0; }
      } else {
        m.cool = Math.max(m.cool || 0, G.stun + 0.2 * (p.gems ? p.gems[0] : 0));
        // 回收任務：打到血量歸零會暫時倒下，過 12 秒在別處刷新（不給金幣）
        if (!br) { const s0 = m.sh || 0, h0 = m.hp; monHit(m, G.dmg * gem * fall); mdS = s0 - (m.sh || 0); mdH = h0 - m.hp; if (m.hp <= 0) { kill = true; m.dead = 12; m.state = 'wander'; m.path = null; } }
      }
    } else {
      let d = 0; hx = p.x; hz = p.z;
      while (d < G.range && !isWall(Math.floor((p.x + fx * (d + 0.5)) / CS), Math.floor((p.z + fz * (d + 0.5)) / CS))) { d += 0.5; hx = p.x + fx * d; hz = p.z + fz * d; }
    }
    // 第一顆帶聲音與後座力；霰彈其餘顆 q=1 只畫彈道
    this.events.push({ t: 'shot', id: id, g: p.gun | 0, q: k ? 1 : undefined, x: r2(p.x), z: r2(p.z), hx: r2(hx), hz: r2(hz), mi: hit, kill: kill && !hitP, pk: hitP ? hitP.id : undefined, ammo: p.ammo, kg: kill && !hitP && hit >= 0 ? this._reward(this.monsters[hit]) : undefined, md: hit >= 0 && (mdS || mdH) ? [Math.round(mdS), Math.round(mdH)] : undefined });
  }
};
/* ---------- 廢墟生存戰 ---------- */
const BR_TOTAL = 6;   // 真人 + 機器人的總人數
const BOT_NAMES = ['阿鐵', '小綠', '老皮', '閃電', '麻糬', '黑糖', '豆花', '小黃', '阿布', '大熊', '胖虎', '小貓', '阿泰', '鯊魚', '檸檬', '阿福', '小風', '阿龍', '奶茶', '小火', '阿志', '栗子', 'Ace', 'Blaze', 'Cobra', 'Dash', 'Echo', 'Fox', 'Ghost', 'Hawk', 'Ivy', 'Jet', 'Kite', 'Luna', 'Mako', 'Nova', 'Onyx', 'Pixel', 'Quill', 'Rex', 'Sage', 'Tank', 'Ugo', 'Vex', 'Wolf', 'Xena', 'Yeti', 'Zed', 'Bolt', 'Cinder', 'Drift', 'Ember', 'Frost', 'Gale', 'Haze', 'Ion', 'Jinx', 'Koda', 'Lark', 'Mars', 'Neon', 'Orca', 'Pilot', 'Raven', 'Shade', 'Titan', 'Umbra', 'Viper', 'Wren', 'Yuki', 'Zen', 'Bruno', 'Chico', 'Dante', 'Elio', 'Felix', 'Gino', 'Hugo', 'Ivan', 'Jules', 'Kenji', 'Leo', 'Milo', 'Nico', 'Oscar', 'Pablo', 'Quinn', 'Rafa', 'Sami', 'Tomas', 'Uri', 'Vito', 'Waldo', 'Yuto', '小風鈴', '阿哲', '小明', '阿杰', '大頭', '小胖', '阿呆', '小七', '阿光', '小蝦', '阿毛', '小雲', '阿海', '大白', '小丸', '阿怪', '小喵', '阿貝', '大寶', '小果', '阿鷹', '小墨', '阿恩', '大海', '笑點王', '冷笑話', '段子手', '吐槽君', '搞怪哥', '爆笑王', '無厘頭', '冷面笑匠', '包袱哥', '烏龍王', '哈哈長', '逗逗鳥', '笑不停', '大笑喵', '搞笑龍', '憨憨王', '呆萌君', '笑死我', '嘴砲王', '呱呱哥', '滑稽仔', '捧腹獸', '笑哈哈', '老梗王', '冷場王', '爆肝笑匠', '小丑魚', '豆腐笑', '嘻嘻哈', '搞事鬼'];
// 隨機抽一個沒被用過的機器人名字；名字用完才會重複
function pickBotName(sim, i) {
  const pool = BOT_NAMES.filter(function (n) { return !sim.players.some(function (q) { return q.name === n; }); });
  return pool.length ? pool[Math.floor(sim.rng() * pool.length)] : BOT_NAMES[i % BOT_NAMES.length];
}
Sim.prototype._startBR = function () {
  const self = this;
  // 機器人補滿人數
  for (let i = 0; this.players.length < BR_TOTAL; i++) {
    let slot = 0; while (this.players.some(function (q) { return q.slot === slot; })) slot++;
    this.players.push({ id: 'bot' + i, name: pickBotName(this, i), slot: slot, c: Math.floor(this.rng() * CHARS.length), w: Math.floor(this.rng() * WEAPONS.length), h: Math.floor(this.rng() * HATS.length), o: 0, pet: 0, gun: Math.floor(this.rng() * 4), eq: [], gems: [0, 0, 0],
      ai: true, x: 0, z: 0, yaw: 0, run: false, loud: false, spk: false, alive: true, bag: [], hp: 100, atkCd: 0, hurtT: 99, earned: 0, kills: 0, mk: 0, gunCd: 0, reload: 0, clip: 12, ammo: 12 });
    { const b = this.players[this.players.length - 1]; b.clip = b.ammo = GUNS[b.gun].clip[1]; }
  }
  // 出生點：盡量彼此分開
  const used = [];
  this.players.forEach(function (p) {
    let best = null, bd = -1;
    for (let k = 0; k < 30; k++) {
      const fc = floorCells[Math.floor(self.rng() * floorCells.length)], c = center(fc[0], fc[1]);
      let near = 1e9; used.forEach(function (u) { near = Math.min(near, Math.hypot(u[0] - c[0], u[1] - c[1])); });
      if (near > bd) { bd = near; best = c; }
    }
    used.push(best); p.x = best[0]; p.z = best[1]; p.hp = 100; p.alive = true; p.boost = false; p.kills = 0; p.rank = 0; p.path = null; p.think = 0;
  });
  // 安全區：圓心在地圖中段的地板上，半徑從涵蓋全圖縮到 5 公尺
  const W2 = COLS * CS, D2 = ROWS * CS;
  let zc = null, zd = 1e9;
  floorCells.forEach(function (fc) { const c = center(fc[0], fc[1]), d = Math.hypot(c[0] - W2 / 2, c[1] - D2 / 2) + self.rng() * 10; if (d < zd) { zd = d; zc = c; } });
  const r0 = Math.hypot(W2, D2) * 0.62;
  this.zone = this.mode === 'race' ? null : { x: zc[0], z: zc[1], r0: r0, r: r0 };   // 賽車沒有縮圈
  this.time = 210; this.dead = 0;
  // 補給箱：kind 20 急救（+40）、21 護甲（生命上限到 150，+50）、22 火力（傷害 ×1.5）
  const cells = floorCells.slice();
  for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)), t = cells[i]; cells[i] = cells[j]; cells[j] = t; }
  this.items = [];
  if (this.mode !== 'race') for (let i = 0; i < Math.min(12, cells.length); i++) { const c = center(cells[i][0], cells[i][1]); this.items.push({ x: c[0], z: c[1], kind: 20 + (i % 3 === 2 ? (i % 2 ? 22 - 20 : 1) : 0), value: 0, taken: false }); }
  // 空投（kind 23）：第 40、90、140 秒各一個，先放在地圖外，時間到才決定落點
  if (this.mode !== 'race') [40, 90, 140].forEach(function (t) { self.items.push({ x: -999, z: -999, kind: 23, value: 0, taken: true, rt: t }); });
};
Sim.prototype._brKill = function (v, by) {
  if (!v.alive) return;
  v.alive = false; v.hp = 0; v.run = v.loud = false;
  v.rank = this.players.length - this.dead; this.dead++;
  if (by) by.kills = (by.kills || 0) + 1;
  this.events.push({ t: 'brkill', id: v.id, by: by ? by.id : null, rank: v.rank });
};
Sim.prototype._stepBR = function (dt, alive) {
  const self = this, z = this.zone, T = 210 - this.time;
  // 縮圈：20 秒後開始，170 秒時縮到最小
  z.r = T < 20 ? z.r0 : Math.max(5, z.r0 - (z.r0 - 5) * Math.min(1, (T - 20) / 150));
  // 毒圈傷害隨縮小進度提高：圈外每秒 5 點，縮到最小時 25 點
  const prog = Math.max(0, Math.min(1, (z.r0 - z.r) / Math.max(1, z.r0 - 5)));
  const zoneDps = 5 + 20 * prog;
  // 補給箱重生：拿走後 30 秒，在離玩家較遠的空地重新出現
  for (let i = 0; i < this.items.length; i++) {
    const it = this.items[i];
    if (it.fall > 0) { it.fall -= dt; if (it.fall <= 0) { it.fall = 0; it.taken = false; this.events.push({ t: 'drop', list: [[i, it.x, it.z]] }); } continue; }   // 空投落地才撿得到
    if (!it.taken || !(it.rt > 0)) continue;
    it.rt -= dt; if (it.rt > 0) continue;
    it.rt = 0;
    let spot = null;
    for (let t = 0; t < 30 && !spot; t++) {
      const fc = floorCells[Math.floor(this.rng() * floorCells.length)], c = center(fc[0], fc[1]);
      let ok = true;
      for (let k = 0; k < alive.length && ok; k++) if (Math.hypot(alive[k].x - c[0], alive[k].z - c[1]) < (it.kind === 23 ? 5 : 12)) ok = false;
      if (it.kind === 23 && Math.hypot(c[0] - z.x, c[1] - z.z) > Math.max(4, z.r * 0.7)) ok = false;   // 空投一定落在安全區裡
      if (ok) spot = c;
    }
    if (!spot) { it.rt = 2; continue; }   // 找不到空地就 2 秒後再試
    it.x = spot[0]; it.z = spot[1];
    if (it.kind === 23) { it.fall = 6; this.events.push({ t: 'adrop', i: i, x: it.x, z: it.z }); continue; }
    it.taken = false;
    this.events.push({ t: 'drop', list: [[i, it.x, it.z]] });
  }
  for (let k = 0; k < alive.length; k++) {
    const p = alive[k];
    if (!p.alive) continue;
    if (Math.hypot(p.x - z.x, p.z - z.z) > z.r) { p.hp -= zoneDps * dt; p.hurtT = 0; if (p.hp <= 0) { this._brKill(p, null); continue; } }
    // 補給
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (it.taken || Math.hypot(it.x - p.x, it.z - p.z) > 1.5) continue;
      if (it.kind === 20) { if (p.hp >= (p.armor ? 150 : 100)) continue; p.hp = Math.min(p.armor ? 150 : 100, p.hp + 40); }
      else if (it.kind === 21) { p.armor = true; p.hp = Math.min(150, p.hp + 50); }
      else if (it.kind === 23) { p.armor = p.boost = true; p.hp = 150; }
      else p.boost = true;
      it.taken = true; it.rt = it.kind === 23 ? 0 : 30; this.events.push({ t: 'loot', id: p.id, k: it.kind, hp: Math.round(p.hp) });
    }
    if (p.ai) this._bot(p, dt, alive);
  }
  const left = this.players.filter(function (p) { return p.alive; });
  // 真人都被淘汰了：再看 3 秒就結算，不用等電腦打完
  this.brOut = left.some(function (p) { return !p.ai; }) ? 0 : (this.brOut || 0) + dt;
  if (left.length <= 1 || this.time <= 0 || this.brOut > 3) {
    left.sort(function (a, b) { return (b.kills || 0) - (a.kills || 0) || b.hp - a.hp; });
    left.forEach(function (p, i) { p.rank = i + 1; });
    this._end(true, left.length <= 1 ? 'last' : 'time');
  }
};
// 回收任務的毒圈：30 秒後從地圖外圈開始，慢慢往基地漫；毒區內會扣血（最低留 1），基地光圈裡不會
Sim.prototype._stepPoison = function (dt, alive) {
  const elapsed = DAY_TIME - this.time;
  if (elapsed < 30) { this.pz = null; return; }
  const R0 = Math.hypot(MAP[0].length * CS, ROWS * CS), prog = Math.min(1, (elapsed - 30) / (DAY_TIME - 120));   // 縮短時間：毒圈比之前更快鋪開
  this.pz = R0 - (R0 - 1) * prog;
  const dps = 2 + elapsed / 60, self = this;
  alive.forEach(function (p) {
    if (inBase(self, p) || Math.hypot(p.x - VAN[0], p.z - VAN[1]) <= self.pz) return;
    p.hp = Math.max(1, p.hp - dps * dt); p.hurtT = 0;
  });
};

// 機器人：往圈內走、看到人就開槍（有瞄準誤差）、血少會找急救箱
Sim.prototype._bot = function (p, dt, alive) {
  const z = this.zone;
  let tgt = null, td = 20;
  for (let i = 0; i < alive.length; i++) { const q = alive[i]; if (q === p || !q.alive) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < td && los(p.x, p.z, q.x, q.z)) { tgt = q; td = d; } }
  if (tgt) {
    const want = Math.atan2(-(tgt.x - p.x), -(tgt.z - p.z));
    p.yaw = want;
    if (p.gunCd <= 0 && p.reload <= 0) { p.aim = (p.aim || 0) + dt; if (p.aim > 0.7) { p.aim = 0.25; this.shoot(p.id, want + (this.rng() - 0.5) * 0.3); } }
  } else p.aim = 0;
  p.think -= dt;
  const pc = cellOf(p.x, p.z);
  if (!p.path || !p.path.length || p.think <= 0) {
    p.think = 2 + this.rng() * 2;
    let goal = null;
    if (p.hp < 60) { let bd = 1e9; this.items.forEach(function (it) { if (it.taken || it.kind !== 20) return; const d = Math.hypot(it.x - p.x, it.z - p.z); if (d < bd && Math.hypot(it.x - z.x, it.z - z.z) < z.r) { bd = d; goal = cellOf(it.x, it.z); } }); }
    if (!goal && p.ai && this.rng() < 0.45) this.items.forEach(function (it) { if (it.kind === 23 && (it.fall > 0 || !it.taken)) goal = cellOf(it.x, it.z); });   // 有空投就去搶
    if (!goal) {
      for (let k = 0; k < 12 && !goal; k++) { const fc = floorCells[Math.floor(this.rng() * floorCells.length)], c = center(fc[0], fc[1]); if (Math.hypot(c[0] - z.x, c[1] - z.z) < z.r * 0.8) goal = fc; }
      if (!goal) goal = cellOf(z.x, z.z);
    }
    const path = bfs(pc[0], pc[1], goal[0], goal[1]);
    p.path = path ? path.slice(1) : null;
  }
  if (p.path && p.path.length && !(tgt && td < 7)) {
    const c = center(p.path[0][0], p.path[0][1]), dx = c[0] - p.x, dz = c[1] - p.z, d = Math.hypot(dx, dz);
    if (d < 0.3) p.path.shift();
    else { const sp = 4.6 * dt; p.x += dx / d * Math.min(sp, d); p.z += dz / d * Math.min(sp, d); if (!tgt) p.yaw = Math.atan2(-dx, -dz); p.run = false; }
  }
};
// 清剿行動：被擊倒的怪物在離玩家最遠的候選格重生
// 擊倒獎金：魔王抵 5 隻
Sim.prototype._reward = function (m) { return this._killGold() * (m.type === 4 ? 5 : 1); };
Sim.prototype._respawn = function (m) {
  if (m.type === 4) { m.type = 0; m.maxHp = Math.round(m.maxHp / 6); m.shMax = Math.round(m.shMax / 3); }   // 魔王只來一次，之後變回普通怪
  let best = null, bd = -1;
  for (let k = 0; k < 14; k++) {
    const fc = floorCells[Math.floor(this.rng() * floorCells.length)], c = center(fc[0], fc[1]);
    let near = 1e9;
    this.players.forEach(function (p) { if (p.alive) near = Math.min(near, Math.hypot(p.x - c[0], p.z - c[1])); });
    if (near > bd) { bd = near; best = c; }
  }
  m.x = best[0]; m.z = best[1]; m.hp = m.maxHp || 100; m.sh = m.shMax; m.shT = 0; m.dead = 0; m.state = 'wander'; m.path = null; m.goal = null; m.cool = 0.5;
};

/** 近戰攻擊：前方 2.4 公尺、約 110 度扇形內最近的玩家。兩下致死。 */
// 近戰打怪物（清剿／死守／回收）：前方扇形內最近的怪物，傷害先扣護盾；回收任務打中會暈
Sim.prototype._killGold = function () { return Math.round(50 * (1 + 0.15 * ((this.upg || {}).coin || 0))); };
Sim.prototype.pickOptions = function () {
  const own = this.upg || {}, td = this.mode === 'td', out = [];
  const pool = UPG.p.concat(UPG.m).filter(function (o) { return (own[o.id] || 0) < (UPG_MAX[o.id] || 99) && !(td && (o.id === 'hp' || o.id === 'sight')); });   // 死守的怪物只衝回收車，血量和視野用不到
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(this.rng() * pool.length), 1)[0]);
  return out;
};
Sim.prototype.applyUpgrade = function (id) {
  if (!this.pendingPick || !this.pendingPick.some(function (o) { return o.id === id; })) return false;
  this.upg = this.upg || {}; this.upg[id] = (this.upg[id] || 0) + 1; this.pendingPick = null;
  return true;
};
Sim.prototype._meleeMon = function (a, wf) {
  const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), dmg = wf ? wf.dmg : 50;
  let best = null, bd = wf ? wf.rng : 2.4;
  for (let i = 0; i < this.monsters.length; i++) {
    const m = this.monsters[i];
    if (m.idle || m.dead > 0) continue;
    const dx = m.x - a.x, dz = m.z - a.z, d = Math.hypot(dx, dz);
    if (d > bd) continue;
    if (d > 0.3 && (dx * fx + dz * fz) / d < 0.57) continue;
    if (!los(a.x, a.z, m.x, m.z)) continue;
    best = m; bd = d;
  }
  if (!best) return;
  const m = best, td = this.mode === 'td', hunt = this.mode === 'hunt' || td;
  monHit(m, 9999);   // 近戰一刀秒殺怪物（不論武器，護盾也擋不住）
  if (hunt) {
    if (m.hp <= 0) { m.dead = td ? 1e9 : 3; m.idle = td; m.state = 'wander'; m.path = null; this.money += this._reward(m); a.earned += 50; a.mk = (a.mk || 0) + 1; }
    else { m.cool = Math.max(m.cool || 0, 0.25); m.state = 'chase'; m.target = a.id; m.goal = cellOf(a.x, a.z); m.lost = 0; m.repath = 0; }
  } else {
    m.cool = Math.max(m.cool || 0, 1.5);
    if (m.hp <= 0) { m.dead = 12; m.state = 'wander'; m.path = null; }
  }
};
Sim.prototype.attack = function (id, yaw) {
  const a = this.player(id);
  if (!a || this.phase !== 'play' || !a.alive || a.atkCd > 0) return;
  if (isFinite(+yaw)) a.yaw = +yaw;
  const wf = a.lw != null ? LWFX[a.lw] : null;
  a.atkCd = wf ? wf.cd : a.c === 4 ? 0.49 : 0.65;   // 南瓜頭攻擊冷卻 -25%
  this.events.push({ t: 'swing', id: id });
  if (!this.pvp && this.mode !== 'br') { this._meleeMon(a, wf); return; }   // 非對戰模式：近戰打怪物
  const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw);
  let best = null, bd = wf ? wf.rng : 2.4;
  for (let i = 0; i < this.players.length; i++) {
    const p = this.players[i];
    if (p === a || !p.alive) continue;
    const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz);
    if (d > bd) continue;
    if (d > 0.3 && (dx * fx + dz * fz) / d < 0.57) continue;
    if (!los(a.x, a.z, p.x, p.z)) continue;
    best = p; bd = d;
  }
  if (!best) return;
  best.hp -= wf ? wf.dmg : a.c === 1 ? 65 : 50; best.hurtT = 0;   // 機器人攻擊力 +30%
  this.events.push({ t: 'hit', id: best.id, by: id, hp: Math.max(0, best.hp) });
  if (best.hp <= 0 && this.mode === 'br') { this._brKill(best, a); return; }
  if (best.hp <= 0) {
    best.alive = false; best.run = best.loud = false; a.kills++;
    this.events.push({ t: 'killed', id: best.id, by: id });
    this._dropBag(best);
  }
};

// 在離玩家 8～14 公尺的可走地板上找一格放傳送陣
// 角色技能：0 回收員「鼓舞」、1 機器人「護盾」、2 太空人「月光波」、3 貓貓「潛行」、4 南瓜頭「加血」、5 紙箱人「隱身」
Sim.prototype._skill = function (p) {
  const self = this;
  switch (p.c) {
    case 0: {
      const ids = [];
      this.players.forEach(function (q) { if (q.alive && Math.hypot(q.x - p.x, q.z - p.z) < 6) { q.rallyT = 5; ids.push(q.id); } });
      p.skCd = 25; this.events.push({ t: 'rally', id: p.id, ids: ids }); break;
    }
    case 1: p.shieldT = 4; p.skCd = 30; this.events.push({ t: 'shield', id: p.id }); break;
    case 2: {
      p.skCd = 25;
      this.monsters.forEach(function (mo) { if (Math.hypot(mo.x - p.x, mo.z - p.z) < 7) mo.cool = 3; });
      this.events.push({ t: 'moon', id: p.id, x: p.x, z: p.z }); break;
    }
    case 3: p.stealthT = 6; p.skCd = 25; this.events.push({ t: 'stealth', id: p.id }); break;
    case 4: p.hp = Math.min(maxHp(p), p.hp + 35); p.skCd = 25; this.events.push({ t: 'heal', id: p.id, hp: Math.round(p.hp) }); break;
    case 5: p.hideT = 4; p.skCd = 30; this.events.push({ t: 'hide', id: p.id }); break;
    case 6: {   // 恐龍「咆哮」：6 公尺內怪物嚇呆 2.5 秒
      p.skCd = 22;
      this.monsters.forEach(function (mo) { if (!(mo.dead > 0) && Math.hypot(mo.x - p.x, mo.z - p.z) < 6) mo.cool = 2.5; });
      this.events.push({ t: 'roar', id: p.id, x: r2(p.x), z: r2(p.z) }); break;
    }
    case 7: p.skCd = 18; this.events.push({ t: 'blink', id: p.id }); break;   // 外星人「瞬移」：位置由該玩家自己的裝置往前移 6 公尺
  }
};

// 在 (cx, cz) 周圍 lo～hi 公尺的可走地板上隨機找一點
// 找離 (x,z) 最近、不卡牆的位置（螺旋往外找）
Sim.prototype._freeNear = function (x, z) {
  for (let r = 0.5; r <= 8; r += 0.5) for (let a = 0; a < 16; a++) {
    const nx = x + Math.cos(a * Math.PI / 8) * r, nz = z + Math.sin(a * Math.PI / 8) * r;
    if (!blocked(nx, nz, 0.45)) return [nx, nz];
  }
  return [x, z];
};
Sim.prototype._spotAt = function (cx, cz, lo, hi) {
  const pool = [];
  for (let i = 0; i < floorCells.length; i++) {
    const c = center(floorCells[i][0], floorCells[i][1]);
    const d = Math.hypot(c[0] - cx, c[1] - cz);
    if (d >= lo && d <= hi && !blocked(c[0], c[1], 0.5)) pool.push(c);
  }
  if (!pool.length) return null;
  return pool[Math.floor(this.rng() * pool.length)];
};

// 圈圈叉叉：在棋盤旁落子。前兩位落子的玩家分別是 X 與 O，輪流下。
Sim.prototype._ttMove = function (p, idx) {
  const b = this.tt;
  if (!b || b.over || idx < 0 || idx > 8 || b.cells[idx]) return;
  if (!b.x) b.x = p.id;
  else if (!b.o && b.x !== p.id) b.o = p.id;
  const mark = b.x === p.id ? 'X' : b.o === p.id ? 'O' : null;
  if (!mark || b.turn !== mark) return;
  b.cells[idx] = mark;
  b.turn = mark === 'X' ? 'O' : 'X';
  const win = TT_LINES.some(function (l) { return b.cells[l[0]] && b.cells[l[0]] === b.cells[l[1]] && b.cells[l[0]] === b.cells[l[2]]; });
  if (win) { b.over = 'win'; b.winner = mark; this.money += 150; b.timer = 6; this.events.push({ t: 'ttwin', mark: mark }); }
  else if (b.cells.every(function (c) { return c; })) { b.over = 'draw'; b.timer = 6; this.events.push({ t: 'ttdraw' }); }
  this.events.push({ t: 'ttmove', id: p.id, idx: idx, mark: mark });
};

Sim.prototype._padSpot = function (p) {
  const pool = [];
  for (let i = 0; i < floorCells.length; i++) {
    const c = center(floorCells[i][0], floorCells[i][1]);
    const d = Math.hypot(c[0] - p.x, c[1] - p.z);
    if (d >= 8 && d <= 14 && !blocked(c[0], c[1], 0.5)) pool.push(c);
  }
  if (!pool.length) return center(floorCells[0][0], floorCells[0][1]);
  return pool[Math.floor(this.rng() * pool.length)];
};

Sim.prototype._pickWander = function (m) {
  const mc = cellOf(m.x, m.z);
  for (let tries = 0; tries < 20; tries++) {
    const g = floorCells[Math.floor(this.rng() * floorCells.length)];
    if (Math.abs(g[0] - mc[0]) + Math.abs(g[1] - mc[1]) < 5) continue;
    const p = bfs(mc[0], mc[1], g[0], g[1]);
    if (p) { m.path = p; return; }
  }
  m.path = null;
};

/** 空中掃射（連殺 6 次解鎖）：在指定點 7 公尺內的怪物受 120 點傷害；25 秒冷卻；回傳擊倒數由事件告知 */
Sim.prototype.airStrike = function (id, x, z) {
  const p = this.player(id);
  if (!p || this.phase !== 'play' || !p.alive || (p.airCd || 0) > 0) return;
  x = Math.max(0, Math.min(COLS * CS, +x || 0)); z = Math.max(0, Math.min(ROWS * CS, +z || 0));
  p.airCd = 25;
  let kills = 0;
  this.monsters.forEach(function (m) {
    if (kills >= 3 || m.dead > 0 || Math.hypot(m.x - x, m.z - z) > 7) return;   // 一次最多擊倒 3 隻，不會整群清光
    monHit(m, 120);
    if (m.hp <= 0) { kills++; m.dead = 12; m.state = 'wander'; m.path = null; }
  });
  this.events.push({ t: 'air', id: id, x: r2(x), z: r2(z), kills: kills });
};
/** 手動換彈：彈匣沒滿、沒在換彈時開始換 */
Sim.prototype.reloadGun = function (id) {
  const p = this.player(id);
  // 子彈不限量，不需要換彈（保留函式給舊的客戶端呼叫，不做任何事）
  return;
};
/** 換武器：在出戰的主槍與副槍（手槍；主槍就是手槍時副槍是步槍）之間切換，換槍要 0.7 秒 */
Sim.prototype.switchGun = function (id) {
  const p = this.player(id);
  if (!p || this.phase !== 'play' || !p.alive) return;
  if (p.gun1 == null) p.gun1 = p.gun | 0;
  const second = p.gun1 === 0 ? 2 : 0, next = (p.gun | 0) === p.gun1 ? second : p.gun1;
  const hunt = this.mode === 'hunt' || this.mode === 'td' || this.mode === 'br';
  p.gun = next; p.clip = GUNS[next].clip[hunt ? 1 : 0]; p.ammo = p.clip; p.reload = 0.7; p.gunCd = 0;
  this.events.push({ t: 'gunsw', id: id, gun: next });
};
/** 炸藥：炸開面前 3.5 公尺內的第一格牆，地形就此改變（怪物與玩家都能走新開的路）；8 公尺內的怪物暈 2 秒 */
Sim.prototype.bomb = function (id, yaw) {
  const p = this.player(id);
  if (!p || this.phase !== 'play' || !p.alive) return;
  if (isFinite(+yaw)) p.yaw = +yaw;
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  let hit = null;
  for (let d = 0.4; d <= 3.5 && !hit; d += 0.2) {
    const c = Math.floor((p.x + fx * d) / CS), r = Math.floor((p.z + fz * d) / CS);
    if (isWall(c, r)) hit = [c, r];
  }
  // 面前沒有能炸的牆（沒牆、或最外圈）：就在面前 2.5 公尺爆炸，照樣嚇暈附近的怪物
  let cp, broke = false;
  if (hit && breakWall(hit[0], hit[1])) { cp = center(hit[0], hit[1]); broke = true; }
  else { cp = [p.x + fx * 2.5, p.z + fz * 2.5]; }
  this.monsters.forEach(function (m) { if (!(m.dead > 0) && Math.hypot(m.x - cp[0], m.z - cp[1]) < 8) { m.cool = Math.max(m.cool, 2); m.path = null; } });
  if (broke) this.events.push({ t: 'break', id: id, c: hit[0], r: hit[1], n: p.bombs });
  else this.events.push({ t: 'boom', id: id, x: r2(cp[0]), z: r2(cp[1]) });
};
const TOWER_LV = [{ cost: 100, dmg: 25, cd: 0.55 }, { cost: 250, dmg: 45, cd: 0.48 }, { cost: 500, dmg: 75, cd: 0.4 }];
/** 站在 (x, z) 按砲塔鍵會怎樣：升級最近的砲塔，或蓋一座新的 */
function towerPlan(list, x, z) {
  let k = -1, bd = 3; list.forEach(function (t, i) { const d = Math.hypot(t.x - x, t.z - z); if (d < bd) { bd = d; k = i; } });
  if (k >= 0) { const lv = list[k].lv | 0; return lv + 1 < TOWER_LV.length ? { up: k, cost: TOWER_LV[lv + 1].cost } : { why: 'top' }; }
  return list.length >= 6 ? { why: 'max' } : { up: -1, cost: TOWER_LV[0].cost };
}
/** 死守：花 $100 在腳邊蓋一座砲塔（最多 6 座、彼此至少隔 3 公尺）；站在砲塔旁則是升級（最高 3 級） */
Sim.prototype.buildTower = function (id) {
  const p = this.player(id);
  if (!p || this.phase !== 'play' || this.mode !== 'td' || !p.alive) return;
  const q = towerPlan(this.towers, p.x, p.z), why = q.why || (this.money < q.cost ? 'money' : null);
  if (why) { this.events.push({ t: 'notower', id: id, why: why, cost: q.cost }); return; }
  this.money -= q.cost;
  if (q.up >= 0) { const t = this.towers[q.up]; t.lv = (t.lv | 0) + 1; this.events.push({ t: 'tower', id: id, x: t.x, z: t.z, lv: t.lv }); return; }
  this.towers.push({ x: r2(p.x), z: r2(p.z), cd: 0.5, lv: 0 });
  this.events.push({ t: 'tower', id: id, x: r2(p.x), z: r2(p.z) });
};
Sim.prototype._stepTD = function (dt) {
  const T = this.td, self = this;
  // 出怪：從離回收車最遠的幾個點進場
  T.spawnT -= dt;
  if (T.left > 0 && T.spawnT <= 0) {
    const slot = this.monsters.find(function (m) { return m.idle; });
    if (slot) {
      let best = null, bd = -1;
      for (let k = 0; k < 10; k++) {
        const fc = floorCells[Math.floor(this.rng() * floorCells.length)], c = center(fc[0], fc[1]), d = Math.hypot(c[0] - VAN[0], c[1] - VAN[1]) + this.rng() * 6;
        if (d > bd) { bd = d; best = c; }
      }
      // 第 4 關起每 4 隻混一隻重型；每 5 關最後一隻是魔王（血 7 倍、很慢，撞到回收車扣一半）
      const ty = T.boss && T.left === 1 ? 4 : this.day >= 4 && T.left % 4 === 0 ? 3 : 0, hk = ty === 4 ? 7 : ty === 3 ? 1.8 : 1, sb = (this.upg || {}).noarmor ? 0 : MON_SH;
      slot.type = ty; slot.shMax = Math.round(sb * (ty === 4 ? 4 : ty === 3 ? 1.5 : 1));
      if (ty === 4) this.events.push({ t: 'boss', x: r2(best[0]), z: r2(best[1]) });
      slot.x = best[0]; slot.z = best[1]; slot.hp = Math.round(T.hp * hk); slot.maxHp = slot.hp; slot.sh = slot.shMax; slot.shT = 0; slot.dead = 0; slot.idle = false; slot.path = null; slot.repath = 0; slot.cool = 0; slot.state = 'chase';
      T.left--; T.spawnT = T.gap;
    } else T.spawnT = 0.3;
  }
  // 怪物沿最短路走向回收車；走到就扣核心
  for (let i = 0; i < this.monsters.length; i++) {
    const m = this.monsters[i];
    if (!(m.dead > 0) && m.sh < m.shMax) { m.shT = (m.shT || 0) + dt; if (m.shT > 5) m.sh = Math.min(m.shMax, m.sh + 10 * dt); }
    if (m.idle) continue;
    if (m.cool > 0) { m.cool -= dt; continue; }
    if ((this.smokes || []).some(function (k) { return Math.hypot(k.x - m.x, k.z - m.z) < 4; })) { m.path = null; continue; }   // 看到煙就停下
    const mc = cellOf(m.x, m.z);
    m.repath -= dt;
    if (m.repath <= 0 || !m.path) { m.path = bfs(mc[0], mc[1], startCell[0], startCell[1]); m.repath = 1; }
    const pth = m.path;
    if (pth) { while (pth.length > 1 && pth[1][0] === mc[0] && pth[1][1] === mc[1]) pth.shift(); }
    const next = pth ? (pth[1] || pth[0]) : startCell, cp = pth && pth.length > 1 ? center(next[0], next[1]) : VAN;
    const dx = cp[0] - m.x, dz = cp[1] - m.z, dd = Math.hypot(dx, dz), sp = T.speed * KIND_CHASE[i % 4] * (m.type === 4 ? 0.5 : m.type === 3 ? 0.7 : 1);
    if (dd > 0.05) { const st = Math.min(dd, sp * dt); m.x += dx / dd * st; m.z += dz / dd * st; m.rot = Math.atan2(dx, dz); }
    if (Math.hypot(m.x - VAN[0], m.z - VAN[1]) < 1.6) {
      m.idle = true; m.dead = 1e9; T.core = Math.max(0, T.core - (m.type === 4 ? 50 : 15));
      this.events.push({ t: 'leak', core: T.core });
    }
  }
  // 砲塔：自動打 11 公尺內、沒被牆擋住的最近怪物
  this.towers.forEach(function (t) {
    t.cd -= dt;
    if (t.cd > 0) return;
    let best = -1, bd = 11;
    for (let i = 0; i < self.monsters.length; i++) {
      const m = self.monsters[i];
      if (m.idle || m.under) continue;
      const d = Math.hypot(m.x - t.x, m.z - t.z);
      if (d < bd && los(t.x, t.z, m.x, m.z)) { bd = d; best = i; }
    }
    if (best < 0) { t.cd = 0.2; return; }
    const m = self.monsters[best]; const TL = TOWER_LV[t.lv | 0]; t.cd = TL.cd; monHit(m, TL.dmg);
    let kill = false;
    if (m.hp <= 0) { kill = true; m.idle = true; m.dead = 1e9; self.money += self._reward(m); }
    self.events.push({ t: 'tshot', x: t.x, z: t.z, hx: r2(m.x), hz: r2(m.z), mi: best, kill: kill });
  });
  if (T.core <= 0) { this._end(false, 'core'); return; }
  if (T.left <= 0 && this.monsters.every(function (m) { return m.idle; })) { this._end(true, 'quota'); return; }
  if (this.time <= 0) this._end(true, 'hold');   // 時間到、回收車還在＝守住了（大地圖後段怪物走不到，不該算輸）
};
Sim.prototype._monster = function (m, mi, dt, alive) {
  if (m.dead > 0) { m.wind = 0; m.dead -= dt; if (m.dead <= 0) this._respawn(m); return; }
  if (m.cool > 0) { m.wind = 0; m.cool -= dt; return; }   // 被定住、被打昏時，蓄力也會中斷
  // 無眼雕像（第 4 天起，每隔一隻）：只要有人在 15 公尺內看得到牠，就停在原地不動；沒人看就照常追人
  if (m.statue && alive.some(function (p) { return p.alive && Math.hypot(p.x - m.x, p.z - m.z) < 15 && los(m.x, m.z, p.x, p.z); })) return;
  if (m.wind > 0) { this._strike(m, mi, dt, alive); return; }
  if (m.type === 2) { m.ut -= dt; if (m.ut <= 0) { m.under = !m.under; m.ut = m.under ? 4 : 3; } }   // 鑽地：地下 4 秒、地上 3 秒
  let best = null, bd = 1e9, bestSees = false;
  for (let i = 0; i < alive.length; i++) {
    const wx = this.weather || 0, hf = WX_HEAR[wx], sightMul = 1 / (1 - 0.15 * Math.min(4, (this.upg || {}).sight || 0));   // 最多疊 4 層，再多算式會變負數
    const p = alive[i], d = Math.hypot(p.x - m.x, p.z - m.z) * (p.c === 5 ? 1.33 : 1) * (p.stealthT > 0 ? 2 : 1) * WX_SIGHT[wx] * sightMul;   // 紙箱人較難被發現；壞天氣怪物看不遠
    // 躲在櫃子旁（1.4 公尺內、沒有在跑）：怪物看不到，除非牠已經貼到 2.5 公尺內
    const hid = p.lk ? d > 1.0 : !p.run && d > 2.5 && LOCKERS.some(function (k) { return Math.hypot(k[0] - p.x, k[1] - p.z) < 1.4; });
    const inSmoke = (this.smokes || []).some(function (k) { return Math.hypot(k.x - p.x, k.z - p.z) < 3; });   // 站在煙裡怪物看不到
    const sees = !(p.hideT > 0) && !inSmoke && !hid && d < 30 && los(m.x, m.z, p.x, p.z);
    const dh = d / WX_SIGHT[wx];
    const hears = (p.veh && dh < 20 * hf) || (p.run && dh < (hasAcc(p, 5) ? 7 : 12) * hf) || (p.loud && dh < 18 * hf) ||   // 推車很吵
      (p.bag.length >= bagCap(p) && d < 40);   // 身上集滿 3 件會把怪物引過來
    if ((sees || hears) && d < bd && !inBase(this, p)) { best = p; bd = d; bestSees = sees; }   // 在光圈裡的人不會被當成目標
  }
  const mc = cellOf(m.x, m.z);
  if (best) {
    if (m.state !== 'chase') { m.state = 'chase'; m.repath = 0; this.events.push({ t: 'chase', id: best.id, mi: mi }); }
    m.lost = 0; m.target = best.id; m.goal = cellOf(best.x, best.z);
  } else if (m.state === 'chase') {
    m.lost += dt;
    const tp = this.player(m.target);
    if (m.lost < 1.5 && tp && tp.alive) m.goal = cellOf(tp.x, tp.z);
    if (m.lost > 3.5 || !m.goal) { m.state = 'wander'; m.path = null; }
  }

  let tx, tz, direct = false;
  if (m.state === 'chase') {
    m.repath -= dt;
    if (m.repath <= 0 || !m.path) { m.path = bfs(mc[0], mc[1], m.goal[0], m.goal[1]); m.repath = 0.3; }
    if (best && bestSees && bd < CS * 1.3) { tx = best.x; tz = best.z; direct = true; }
  } else if (!m.path || m.path.length <= 1) {
    this._pickWander(m);
  }
  if (!direct) {
    const p = m.path;
    if (p) { while (p.length > 1 && p[1][0] === mc[0] && p[1][1] === mc[1]) p.shift(); }
    const next = p ? (p[1] || p[0]) : mc;
    const cp = center(next[0], next[1]); tx = cp[0]; tz = cp[1];
    if (p && p.length <= 1 && Math.hypot(tx - m.x, tz - m.z) < 0.2) {
      if (m.state === 'chase' && !best) m.lost = Math.max(m.lost, 3.5);
      m.path = null;
    }
  }
  const ddx = tx - m.x, ddz = tz - m.z, dd = Math.hypot(ddx, ddz);
  // 紅色（火）怪物追逐時較快；藍色（冰）怪物的減速光環在客戶端計算
  const sp = (m.state === 'chase' ? this.chaseSpeed * KIND_CHASE[mi % 4] : this.wanderSpeed * (mi % 4 === 2 ? 0.8 : 1)) * (m.type === 1 ? 1.25 : m.type === 3 ? 0.65 : m.type === 4 ? 0.6 : 1) * (m.under ? 1.5 : 1);
  if (m.type === 1) direct = true;   // 飛行：直線飛過牆與障礙
  const near = best ? Math.hypot(best.x - m.x, best.z - m.z) : 99;
  if (near < 0.8) m.rot = Math.atan2(best.x - m.x, best.z - m.z);   // 停在人面前，不要疊進身體裡（會看不到也打不到）
  else if (dd > 0.05) {
    const step = Math.min(dd, sp * dt), mx = ddx / dd * step, mz = ddz / dd * step;
    if (direct && m.type !== 1) {
      if (!blocked(m.x + mx, m.z, 0.4)) m.x += mx;
      if (!blocked(m.x, m.z + mz, 0.4)) m.z += mz;
    } else { m.x += mx; m.z += mz; }
    m.rot = Math.atan2(ddx, ddz);
  }
  // 靠近了不是一碰就扣血：先舉手蓄力，給人時間閃
  for (let i = 0; i < alive.length; i++) {
    const p = alive[i], d = Math.hypot(p.x - m.x, p.z - m.z);
    if (m.under || !this._canHurt(p) || !(d < 1.15 || (p === best && d < STRIKE.start && los(m.x, m.z, p.x, p.z)))) continue;
    m.windMax = m.wind = Math.max(0.5, (m.type === 3 ? 0.88 : m.type === 4 ? 0.98 : 0.66) - 0.012 * (this.day || 1)); m.aim = p.id; m.rot = Math.atan2(p.x - m.x, p.z - m.z);
    this.events.push({ t: 'wind', id: p.id, mi: mi, d: r2(m.wind) }); break;
  }
};
/* 怪物出手：start 多近開始蓄力、reach 撲到的位置多近算打到、side 左右多寬；往前撲的距離隨關卡變長（後期直直後退躲不掉，要往旁邊閃） */
const STRIKE = { start: 2.3, reach: 1.15, side: 0.9 };
function strikeLunge(day) { return Math.min(2.9, 1.5 + 0.13 * ((day || 1) - 1)); }
Sim.prototype._canHurt = function (p) { return p.alive && !(p.shieldT > 0) && !p.air && !((p.monCd || 0) > 0) && !inBase(this, p); };   // 跳在空中、在光圈裡、剛被打過都不會被打
/** 蓄力中：前三成時間還會轉向目標，之後方向鎖定；時間到就往前撲 */
Sim.prototype._strike = function (m, mi, dt, alive) {
  m.wind -= dt; const t = this.player(m.aim);
  if (t && t.alive && m.wind > m.windMax * 0.7) { let da = Math.atan2(t.x - m.x, t.z - m.z) - m.rot; da = Math.atan2(Math.sin(da), Math.cos(da)); m.rot += Math.max(-4 * dt, Math.min(4 * dt, da)); }
  if (m.wind > 0) return;
  m.wind = 0; const sx = Math.sin(m.rot), sz = Math.cos(m.rot), x0 = m.x, z0 = m.z, lg = strikeLunge(this.day), N = 8; let hit = null;
  for (let k = 0; k <= N && !hit; k++) {
    if (k) { const nx = x0 + sx * lg * k / N, nz = z0 + sz * lg * k / N; if (m.type !== 1 && blocked(nx, nz, 0.4)) break; m.x = nx; m.z = nz; }
    for (let i = 0; i < alive.length; i++) { const p = alive[i], dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz); if (this._canHurt(p) && d < STRIKE.reach && (d < 0.45 || (dx * sx + dz * sz > -0.1 * d && Math.abs(dx * sz - dz * sx) < STRIKE.side)) && los(m.x, m.z, p.x, p.z)) { hit = p; break; } }
  }
  if (!hit) { m.cool = 0.75; m.repath = 0; this.events.push({ t: 'whiff', id: m.aim, mi: mi }); return; }   // 撲空：愣一下，是反擊的機會
  const p = hit; m.state = 'wander'; m.path = null;
  if (hasAcc(p, 6) && !p.esc) { p.esc = true; m.cool = 2.5; this.events.push({ t: 'escape', id: p.id }); return; }   // 急救針
  p.monCd = 1.5; p.hp -= 50; p.hurtT = 0;   // 怪物一次扣 50：一般人兩下倒，血量加過的人撐得更久
  if (p.hp > 0) { this.events.push({ t: 'hit', id: p.id, by: null, hp: Math.round(p.hp), mi: mi }); m.cool = 1.5; return; }   // 怪物退開，讓玩家有時間跑
  p.hp = 0; p.alive = false; p.run = p.loud = false;
  this.events.push({ t: 'caught', id: p.id, x: r2(m.x), z: r2(m.z) });
  this._dropBag(p); m.cool = 3;
};

// 回收車的黃色光圈＝安全區：怪物打不到、會回血（廢墟生存戰沒有安全區）
const BASE_R = 2.6;   // 基地光圈加大（原本 1.85 太小，人站不進去）
function inBase(sim, p) { if (p.out) return true; return sim.mode !== 'br' && Math.hypot(p.x - VAN[0], p.z - VAN[1]) < BASE_R; }   // 已逃出去的人怪物追不到
Sim.prototype.step = function (dt) {
  this.players.forEach(function (p) { if (p._ph != null && p.hp < p._ph) this.dayHurt = (this.dayHurt || 0) + (p._ph - p.hp); p._ph = p.hp; }, this);
  if (this.phase !== 'play') return;
  dt = Math.min(dt, 0.1);
  this.time -= dt; WALL_CLOCK += dt;
  if (BROKEN.length) this._healWalls();
  this.swapT -= dt;
  if (this.wxT > 0 && this.mode !== 'race') {   // 白天天氣會中途變化
    this.wxT -= dt;
    if (this.wxT <= 0) { this.weather = this._rollWeather(this.day, this.wxOpen); this.wxT = 70 + this.rng() * 50; this.events.push({ t: 'weather', w: this.weather }); }
  }
  if (this.swapT <= 0) { this.swapT = ITEM_SWAP; this._swapItem(); }
  if (this.smokes && this.smokes.length) { this.smokes.forEach(function (k) { k.t -= dt; }); this.smokes = this.smokes.filter(function (k) { return k.t > 0; }); }
  const alive = this.players.filter(function (p) { return p.alive; });
  for (let k = 0; k < alive.length; k++) {
    const p = alive[k];
    if (p.atkCd > 0) p.atkCd -= dt;
    if ((p.smCd || 0) > 0) p.smCd -= dt;
    if (p.gunCd > 0) p.gunCd -= dt;
    if (p.reload > 0) { p.reload -= dt; if (p.reload <= 0) { p.reload = 0; p.ammo = p.clip || 12; } }
    if ((p.skCd || 0) > 0) p.skCd -= dt;
    if ((p.airCd || 0) > 0) p.airCd -= dt;
    if ((p.lkCd || 0) > 0) p.lkCd -= dt;
    if (p.lk) { p.lk.t -= dt; if (p.lk.t <= 0) this._lockerExit(p); }
    for (const k of ['shieldT', 'hideT', 'stealthT', 'rallyT', 'monCd']) if ((p[k] || 0) > 0) p[k] -= dt;
    p.hurtT += dt;
    if (inBase(this, p)) { if (p.hp < maxHp(p)) p.hp = Math.min(maxHp(p), p.hp + 15 * dt); }   // 光圈裡每秒回 15 血
    else if (this.mode !== 'br' && p.hurtT > 5 && p.hp < maxHp(p)) p.hp = Math.min(maxHp(p), p.hp + 6 * dt);   // 5 秒沒受傷後慢慢回血
  }
  if (this.mode === 'br') { this._stepBR(dt, alive); return; }
  if (this.mode === 'td') { this._stepTD(dt); return; }
  if (this.mode === 'race') { this._stepRace(dt, alive); return; }
  if (this.mode === 'coop') this._stepPoison(dt, alive);
  // 天然災害
  if (this.disT > 0 && this.time <= this.disT) {
    this.disT = -1;
    if (this.disKind === 'quake') {   // 地震：怪物站不穩 3 秒，玩家畫面搖晃並變慢（由各自裝置處理）
      this.monsters.forEach(function (mo) { mo.cool = Math.max(mo.cool, 3); });
      this.events.push({ t: 'quake', dur: 4 });
    } else {                         // 落石／隕石：玩家附近 6 個落點，2.5 秒後砸下
      const pts = [], self2 = this;
      for (let k = 0; k < 6 && alive.length; k++) {
        const q = alive[k % alive.length], sp = this._spotAt(q.x, q.z, k < alive.length ? 0 : 2.5, k < alive.length ? 2.5 : 9) || [q.x, q.z];   // 每位玩家腳邊一顆，其餘散在附近
        pts.push([r2(sp[0]), r2(sp[1])]); self2.strikes.push({ x: sp[0], z: sp[1], t: 2.5 });
      }
      this.events.push({ t: 'strike', pts: pts, delay: 2.5 });
    }
  }
  for (let i = this.strikes.length - 1; i >= 0; i--) {
    const st = this.strikes[i]; st.t -= dt;
    if (st.t > 0) continue;
    this.strikes.splice(i, 1);
    for (let k = 0; k < alive.length; k++) { const p = alive[k]; if (p.alive && !(p.shieldT > 0) && Math.hypot(p.x - st.x, p.z - st.z) < 2.5) { p.hp = Math.max(1, p.hp - 40); p.hurtT = 0; this.events.push({ t: 'hit', id: p.id, by: null, hp: Math.round(p.hp) }); } }
    this.monsters.forEach(function (mo) { if (Math.hypot(mo.x - st.x, mo.z - st.z) < 2.5) mo.cool = Math.max(mo.cool, 3); });
    this.events.push({ t: 'boom', x: r2(st.x), z: r2(st.z) });
  }
  // 載具：按「車」上下推車
  if (this.veh) {
    const v = this.veh;
    for (let k = 0; k < this.players.length; k++) {
      const p = this.players[k];
      v.pass = v.pass || [];
      if (p.veh && !p.alive) { p.veh = false; v.rider = null; }
      if (p.ride && !p.alive) { p.ride = false; v.pass = v.pass.filter(function (q) { return q !== p.id; }); }
      if (!p.vq) continue;
      p.vq = false;
      if (p.veh) { p.veh = false; v.rider = null; this.events.push({ t: 'veh', id: p.id, on: false }); }
      else if (p.ride) { p.ride = false; v.pass = v.pass.filter(function (q) { return q !== p.id; }); this.events.push({ t: 'veh', id: p.id, on: false, pass: true }); }
      else if (p.alive && Math.hypot(p.x - v.x, p.z - v.z) < 2.4) {
        if (!v.rider) { p.veh = true; v.rider = p.id; this.events.push({ t: 'veh', id: p.id, on: true }); }
        else if (v.pass.length < 1) { p.ride = true; v.pass.push(p.id); this.events.push({ t: 'veh', id: p.id, on: true, pass: true }); }   // 有人開車：坐上後座（雙人車：開車的人 + 1 位乘客）
      }
    }
    if (v.rider) { const rp = this.player(v.rider); if (rp && rp.veh) { v.x = rp.x; v.z = rp.z; } else v.rider = null; }
    // 乘客跟著車子走（坐在車子兩側）
    // 乘客坐在車尾（車頭朝向跟著開車的人轉）
    const sim = this, drv = v.rider ? this.player(v.rider) : null, ry = drv ? drv.yaw : 0;
    (v.pass || []).forEach(function (id) { const q = sim.player(id); if (q) { q.x = v.x + Math.sin(ry) * 0.9; q.z = v.z + Math.cos(ry) * 0.9; } });
  }
  // 救援：按住 E 站在倒地隊友 2 公尺內 2 秒，把隊友救起（血量 50，身上廢料留在原地）
  for (let k = 0; k < alive.length; k++) {
    const p = alive[k];
    if (!p.rs) { p.rescT = 0; continue; }
    let t = null;
    for (let q = 0; q < this.players.length; q++) {
      const o = this.players[q];
      if (!o.alive && Math.hypot(o.x - p.x, o.z - p.z) < 2) { t = o; break; }
    }
    if (!t) { p.rescT = 0; continue; }
    p.rescT = (p.rescT || 0) + dt;
    if (p.rescT >= 2) {
      p.rescT = 0; t.alive = true; t.hp = 50; t.hurtT = 0; t.run = t.loud = false;
      this.events.push({ t: 'revive', id: t.id, by: p.id });
    }
  }
  // 搶獎盃：按住 E 3 秒
  if (this.trophy) {
    for (let k = 0; k < alive.length; k++) {
      const p = alive[k];
      if (p.rs && Math.hypot(p.x - this.trophy[0], p.z - this.trophy[1]) < 2.2) {
        p.grabT = (p.grabT || 0) + dt;
        if (p.grabT >= 3) {
          this.money += 120; p.earned += 120; this.trophy = null;
          if (this.mode === 'relic') {
            this.relicN++;
            this.events.push({ t: 'trophy', id: p.id, n: this.relicN });
            if (this.relicN >= this.relicNeed) { this._end(true, 'relic'); return; }
            this.trophy = this._relicSpot(p.x, p.z);   // 換一個地點出現下一座
            break;
          }
          this.events.push({ t: 'trophy', id: p.id });
          break;
        }
      } else p.grabT = 0;
    }
  }
  // 棋盤結束後 6 秒重新開局
  if (this.tt && this.tt.over) {
    this.tt.timer -= dt;
    if (this.tt.timer <= 0) this.tt = newTT();
  }
  // 撿取與賣出
  for (let i = 0; i < this.items.length; i++) {
    const it = this.items[i];
    if (it.cool > 0) { it.cool -= dt; continue; }
    if (it.taken) continue;
    for (let k = 0; k < alive.length; k++) {
      const p = alive[k];
      if (p.bag.length < bagCap(p) && Math.hypot(it.x - p.x, it.z - p.z) < 1.5) {
        it.taken = true; p.bag.push(i);
        this.events.push({ t: 'pickup', id: p.id, i: i });
        break;
      }
    }
  }
  for (let k = 0; k < alive.length; k++) {
    const p = alive[k];
    // 傳送陣：身上集滿 3 件時，在附近隨機出現；踩上去會被傳回基地
    if (!this.pad && p.bag.length >= bagCap(p)) {
      this.pad = this._padSpot(p);
      this.events.push({ t: 'pad', x: this.pad[0], z: this.pad[1] });
    }
    if (this.pad && Math.hypot(this.pad[0] - p.x, this.pad[1] - p.z) < 1.2) {
      p.x = VAN[0]; p.z = VAN[1];
      this.pad = null;
      this.events.push({ t: 'warp', id: p.id, x: VAN[0], z: VAN[1] });
    }
    if (p.bag.length && Math.hypot(VAN[0] - p.x, VAN[1] - p.z) < 1.9) {
      let sum = 0;
      for (let b = 0; b < p.bag.length; b++) sum += this.items[p.bag[b]].value;
      if (p.pet === 3) sum = Math.round(sum * 1.1);
      if (p.gems && p.gems[2]) sum = Math.round(sum * (1 + 0.03 * p.gems[2]));   // 黃寶石   // 寵物小機器人：賣出 +10%
      p.bag = []; this.money += sum; p.earned += sum;
      this.events.push({ t: 'sell', id: p.id, sum: sum });
    }
  }
  if (this.mode !== 'escape' && this.mode !== 'relic' && this.money >= this.quota) { this._end(true, 'quota'); return; }   // 逃離出口、奪寶沒有收入目標
  for (let i = 0; i < this.monsters.length; i++) {
    if (i % 4 !== 2) continue;
    const mo = this.monsters[i];
    if (mo.dead > 0) continue;
    for (let k = 0; k < alive.length; k++) { const p = alive[k]; if (!inBase(this, p) && Math.hypot(p.x - mo.x, p.z - mo.z) < 3) { p.hp = Math.max(1, p.hp - 6 * dt); p.hurtT = 0; } }
  }
  if (this.mode === 'escape' && this.exit) {   // 到出口的人逃出去（安全，怪物不再追）
    const ex = this.exit, sim = this;
    this.players.forEach(function (p) { if (p.alive && !p.out && Math.hypot(p.x - ex[0], p.z - ex[1]) < 2.5) { p.out = true; sim.escaped++; sim.events.push({ t: 'exitok', id: p.id, n: sim.escaped }); } });
    if (this.escaped >= this.escNeed) { this.money += 200 + 40 * (this.day - 1); this._end(true, 'exit'); return; }   // 逃出獎金
    if (!this.players.some(function (p) { return p.alive && !p.out; })) { this._end(false, 'exit'); return; }
  }
  for (let i = 0; i < this.monsters.length; i++) this._monster(this.monsters[i], i, dt, alive);
  if (!this.players.some(function (p) { return p.alive; })) { this._end(false, 'dead'); return; }
  if (this.time <= 0) this._end(false, 'time');
};

/* 賽車：沿著地圖的固定環形路線（RACE_TRACKS）跑 3 圈，依完賽時間排名 */
/* 起跑格位：第 0、1 格在起跑線左右，之後每兩格往後退一個路線點。回傳 [x, z, yaw, AI 下一個目標點, AI 起始圈數] */
function raceGrid(route, slot) {
  const M = route && route.length; if (!M) return null;
  const row = Math.floor(slot / 2), side = slot % 2 ? 1 : -1;
  const idx = (M - row % M) % M, a = route[idx], b = route[(idx + 1) % M];
  let dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
  return [a[0] - dz * 0.8 * side, a[1] + dx * 0.8 * side, Math.atan2(-dx, -dz), (idx + 1) % M, row > 0 ? -1 : 0];
}
/* 名次：已完賽的依完成時間排前面，其餘依「圈數＋這圈跑了多少」排 */
Sim.prototype._raceRanks = function () {
  const R = this.race, out = { _n: 0 }; if (!R) return out;
  const nc = Math.max(1, (R.cps || []).length), nr = Math.max(1, (R.route || []).length), list = [];
  this.players.forEach(function (p) { if (p.rc) list.push({ id: p.id, fin: p.rc.fin || 0, prog: p.rc.lap + ((p.rc.next - 1 + nc) % nc) / nc }); });
  (R.ai || []).forEach(function (a) { list.push({ id: a.id, fin: a.fin || 0, prog: a.lap + ((a.k - 1 + nr) % nr) / nr }); });
  list.sort(function (a, b) { if (a.fin && b.fin) return a.fin - b.fin; if (a.fin) return -1; if (b.fin) return 1; return b.prog - a.prog; });
  list.forEach(function (x, i) { out[x.id] = i + 1; }); out._n = list.length;
  return out;
};
Sim.prototype._raceInit = function () {
  const tr = raceTrackOf(this.map);
  this.race = { t: -3, laps: 3, cps: tr.map(function (q) { return center(q[1], q[0]); }) };
  this.raceRes = null;
  this.players.forEach(function (p) { p.rc = { lap: 0, next: 1, fin: 0 }; });   // 起點就是第 0 個路線點，所以從第 1 點開始計
  // AI 賽車：沿著走廊的路線（相鄰路線點之間用 BFS 找格子路徑，避免穿牆）
  const cells = tr.map(function (q) { return [q[1], q[0]]; }), route = [];
  for (let i = 0; i < cells.length; i++) {
    const a = cells[i], b = cells[(i + 1) % cells.length], path = bfs(a[0], a[1], b[0], b[1]) || [a];
    path.slice(0, -1).forEach(function (c) { route.push(center(c[0], c[1])); });
  }
  this.race.route = route;
  // 終點線：放在起點後的第一段直線上（起點在轉角，從側邊開過來不容易判定），要從後往前越過才算一圈
  { const M = route.length, fi = M > 6 ? 2 : 0, a = route[fi] || [0, 0], b = route[(fi + 1) % Math.max(1, M)] || [1, 0], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    this.race.fin = { i: fi, x: a[0], z: a[1], dx: (b[0] - a[0]) / L, dz: (b[1] - a[1]) / L }; }
  const nAi = this.raceAi === 0 ? 0 : Math.max(1, Math.min(6, this.raceAi || 3));   // AI 賽車數量（0 = 雙人對決沒有 AI；其餘 1～6，預設 3）
  // AI 排在玩家後面的格位（玩家佔第 0、1 格），起點在起跑線後方，所以第一次過線不算一圈（lap 從 -1 起算）
  const self = this;
  this.race.ai = Array.from({ length: nAi }, function (_, i) {
    const g = raceGrid(route, i + 2) || [route[0] ? route[0][0] : 0, route[0] ? route[0][1] : 0, 0];
    return { id: 'ai' + i, x: g[0], z: g[1], yaw: g[2], k: g[3] || 1, lap: g[4] || 0, fin: 0, sp: [7.2, 8.4, 9.6][self.raceAiLv == null ? 1 : self.raceAiLv] + i * 0.6 };   // 電腦難度：簡單／普通／困難
  });
};
Sim.prototype._stepRace = function (dt, alive) {
  const R = this.race, self = this;
  if (!R || this.phase !== 'play') return;
  R.t += dt;
  if (R.t < 0) return;   // 起跑倒數中：電腦車與檢查點都還不動
  const N = R.cps.length;
  alive.forEach(function (p) {
    const rc = p.rc; if (!rc || rc.fin) return;
    const cp = R.cps[rc.next], F = R.fin;
    // 中途檢查點：半徑放大（賽道變寬了）；回到起點那一下改成「越過終點線」
    let hit = rc.next !== 0 && Math.hypot(p.x - cp[0], p.z - cp[1]) < 4.5;
    if (rc.next === 0 && F) {
      const sNow = (p.x - F.x) * F.dx + (p.z - F.z) * F.dz, lat = Math.abs(-(p.x - F.x) * F.dz + (p.z - F.z) * F.dx);
      if (rc.ps != null && rc.ps < 0 && sNow >= 0 && lat < 5) hit = true;
      rc.ps = sNow;
    } else rc.ps = null;
    if (hit) {
      if (rc.next === 0) {
        rc.lap++; self.events.push({ t: 'lap', id: p.id, lap: rc.lap, time: R.t });
        if (rc.lap >= R.laps) { rc.fin = R.t; if (self.phase === 'play') { { const rk = self._raceRanks(); self.raceRes = { time: R.t, laps: R.laps, id: p.id, name: p.name, rank: rk[p.id] || 1, n: rk._n || 1, map: self.map }; } self._end(true, 'race'); } return; }
      }
      rc.next = (rc.next + 1) % N;
    }
  });
  // AI 車沿路線跑；跑完一圈（回到第 0 點）才算一圈
  const route = R.route || [], M = route.length;
  (R.ai || []).forEach(function (a) {
    if (a.fin || !M) return;
    const w = route[a.k], dx = w[0] - a.x, dz = w[1] - a.z, d = Math.hypot(dx, dz);
    const st = Math.min(a.sp * dt, d);
    if (d > 1e-6) { a.x += dx / d * st; a.z += dz / d * st; a.yaw = Math.atan2(-dx, -dz); }
    if (d < 0.4) {
      a.k = (a.k + 1) % M;
      if (a.k === 0) { a.lap++; if (a.lap >= R.laps) { a.fin = R.t; } }
    }
  });
  if (this.phase === 'play' && !alive.length) this._end(false, 'race');
};

Sim.prototype.snapshot = function () {
  let it = '';
  for (let i = 0; i < this.items.length; i++) it += this.items[i].taken ? '1' : '0';
  return { t: 's', zr: this.zone ? r2(this.zone.r) : undefined, pz: this.pz != null ? r2(this.pz) : undefined, ph: this.phase, day: this.day, money: this.money, quota: this.quota, time: Math.round(this.time * 10) / 10,
    p: this.players.map(function (p) {
      return [p.id, r2(p.x), r2(p.z), r2(p.yaw), p.alive ? 1 : 0, p.bag.length, (p.run ? 1 : 0) | (p.spk ? 2 : 0) | (p.loud ? 4 : 0) | (p.air ? 8 : 0) | (p.lk ? 16 : 0), Math.round(p.hp), p.ammo || 0, p.reload > 0 ? 1 : 0, p.bombs || 0];
    }),
    bk: BROKEN.length ? BROKEN : undefined,
    td: this.td ? [this.td.core, this.td.left + this.monsters.filter(function (m) { return !m.idle; }).length, this.td.total] : undefined,
    tw: this.towers && this.towers.length ? this.towers.map(function (t) { return [t.x, t.z, t.lv | 0]; }) : undefined,
    veh: this.veh ? [r2(this.veh.x), r2(this.veh.z), this.veh.rider || 0, (this.veh.pass || []).slice()] : undefined,
    pad: this.pad ? [r2(this.pad[0]), r2(this.pad[1])] : null,
    tr: this.trophy ? [r2(this.trophy[0]), r2(this.trophy[1])] : null,
    ec: this.mode === 'escape' ? [this.escaped | 0, this.escNeed | 0] : this.mode === 'relic' ? [this.relicN | 0, this.relicNeed | 0] : null,   // 逃離出口／奪寶的進度
    bp: this.boardPos ? [r2(this.boardPos[0]), r2(this.boardPos[1])] : null,
    tt: this.tt ? [this.tt.cells.map(function (c) { return c || '.'; }).join(''), this.tt.turn, this.tt.x, this.tt.o, this.tt.over, this.tt.winner] : null,
    m: this.monsters.map(function (m) { return [r2(m.x), r2(m.z), r2(m.rot), m.state === 'chase' ? 1 : 0, m.dead > 0 ? 0 : Math.max(1, Math.round(m.hp)), Math.round(m.sh || 0), m.maxHp || 100, m.shMax || MON_SH, m.type | 0, m.under ? 1 : 0, m.wind > 0 ? r2(1 - m.wind / m.windMax) || 0.01 : 0]; }),
    race: this.race ? [Math.round(this.race.t * 10) / 10, this.race.laps, (function (self) { const rk = self._raceRanks(); return self.players.map(function (p) { return p.rc ? [p.id, p.rc.lap, p.rc.fin ? Math.round(p.rc.fin * 10) / 10 : 0, rk[p.id] || 0, rk._n] : [p.id, 0, 0, 0, rk._n]; }); })(this), this.race.ai.map(function (a) { return [a.id, r2(a.x), r2(a.z), r2(a.yaw), a.lap]; })] : undefined,
    it: it };
};

const BASE_STYLES = [{ n: '回收車（預設）', c: 0xffc24a, sh: 0 }, { n: '信號塔', c: 0x6ad8ff, sh: 1 }, { n: '圓頂營地', c: 0x9dff7a, sh: 2 }, { n: '四柱燈', c: 0xff7ad1, sh: 3 }, { n: '藍色回收車', c: 0x4a9cff, sh: 0 }, { n: '紅色信號塔', c: 0xff5a4a, sh: 1 }, { n: '金色圓頂', c: 0xffe066, sh: 2 }, { n: '紫色四柱燈', c: 0xb07aff, sh: 3 }];
// 抽獎機第 3 盤起的新造型：依編號產生固定的名稱與配色（大廳與遊戲端算出來一樣）
// 5 台機器 × 第 3～100 盤 × 每盤 2 款 = 每類 980 款
const GEN_N = 980;
const GEN_ADJ = ['晨曦', '暮光', '深海', '火山', '極光', '星雲', '霜雪', '沙暴', '雷霆', '幽影', '琉璃', '翡翠', '琥珀', '珊瑚', '鋼鐵', '月光', '烈日', '迷霧', '櫻花', '銀河'];
const GEN_NOUN = ['之刃', '之羽', '之心', '之焰', '之潮', '之風', '之鱗', '之紋', '之光', '之影', '之歌', '之印', '之環', '之晶', '之角', '之徽', '之翼', '之爪', '之牙', '之冠',
  '之鏈', '之盾', '之弦', '之星', '之輪', '之石', '之脈', '之霧', '之雷', '之雨', '之夢', '之息', '之瞳', '之魂', '之殼', '之紗', '之鐘', '之鏡', '之塔', '之門',
  '之橋', '之泉', '之岩', '之林', '之谷', '之峰', '之島', '之河', '之原'];
function genHsl(h, s, l) {
  const a = s * Math.min(l, 1 - l), f = function (n) { const k = (n + h * 12) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return (f(0) << 16) | (f(8) << 8) | f(4);
}
function genName(k) { const a = k % GEN_ADJ.length, q = Math.floor(k / GEN_ADJ.length); return GEN_ADJ[a] + GEN_NOUN[(43 * q + 7 * a) % GEN_NOUN.length]; }   // 980 個名字都不重複，相鄰編號也不同字尾
function genRare(k) { return ((Math.floor(k / 2) % 98) + 3) % 10 === 0; }   // 每 10 批一次的極稀有批次
function genFxCol(k) { return genRare(k) ? genHsl((k * 0.6180339) % 1, 1, 0.72) : genHsl((k * 0.6180339) % 1, 0.75 + (k % 3) * 0.08, 0.6 + (k % 4) * 0.05); }
function genGunSkin(k) {
  const h = (k * 0.6180339 + 0.13) % 1, h2 = (h + 0.08 + (k % 5) * 0.09) % 1, lt = 0.22 + (k % 4) * 0.08;
  const sk = { dark: genHsl(h, 0.55, lt), poly: genHsl(h2, 0.5, lt + 0.1), steel: genHsl(h, 0.25, lt + 0.3), green: genHsl(h2, 0.6, lt + 0.05), wood: genHsl(h, 0.45, lt - 0.06) };
  if (k % 4 === 1) sk.shine = 1;
  if (k % 5 === 2) sk.glow = genHsl(h2, 0.8, 0.12);
  if (genRare(k)) { sk.shine = 1; sk.glow = genHsl(h2, 1, 0.22); sk.steel = genHsl(h, 0.9, 0.7); }   // 極稀有：金屬亮面＋發光
  return sk;
}
const api = { GEN_N: GEN_N, genRare: genRare, genName: genName, genFxCol: genFxCol, genGunSkin: genGunSkin, RUIN_N: RUIN_N, ARENA_N: ARENA_N, arenaIdx: arenaIdx, arenaNext: arenaNext, RARITY: RARITY, BAG_TIERS: BAG_TIERS, bagTierOf: bagTierOf, BASE_STYLES: BASE_STYLES, MAPS: MAPS, CS: CS, WH: WH, BAG_MAX: BAG_MAX, DAY_TIME: DAY_TIME, MAX_PLAYERS: MAX_PLAYERS,
  KINDS: KINDS, CHARS: CHARS, WEAPONS: WEAPONS, GUNS: GUNS, BASE_R: BASE_R, HATS: HATS, COSTUMES: COSTUMES, PETS: PETS, WEATHERS: WEATHERS, ACCS: ACCS, ACC_NOTE: ACC_NOTE, GEMS: GEMS, GEM_NOTE: GEM_NOTE, isWall: isWall, breakWall: breakWall, restoreMap: restoreMap, restoreCell: restoreCell, WALL_REGEN: WALL_REGEN, cellOf: cellOf, center: center, blocked: blocked, los: los, bfs: bfs,
  quotaFor: quotaFor, towerPlan: towerPlan, STRIKE: STRIKE, strikeLunge: strikeLunge, Sim: Sim, setMap: setMap };

/** 切換目前地圖（碰撞、視線、尋路都跟著換）。房主與每位玩家各自呼叫。 */
/** 炸開一格牆（最外圈不能炸）。成功回傳 true。 */
function breakWall(c, r) {
  if (!(r > 0 && c > 0 && r < ROWS - 1 && c < COLS - 1) || MAP[r][c] !== '#') return false;
  MAP[r] = MAP[r].slice(0, c) + '.' + MAP[r].slice(c + 1);
  floorCells.push([c, r]); BROKEN.push([c, r, WALL_CLOCK]);
  return true;
}
/** 把一格炸開的牆長回來（自動恢復與每天開始都用這個）。 */
function restoreCell(c, r) {
  const i = BROKEN.findIndex(function (b) { return b[0] === c && b[1] === r; });
  if (i < 0) return false;
  MAP[r] = MAP[r].slice(0, c) + '#' + MAP[r].slice(c + 1);
  floorCells = floorCells.filter(function (f) { return !(f[0] === c && f[1] === r); });
  BROKEN.splice(i, 1);
  return true;
}
/** 把炸開的牆恢復原狀（每天開始時）。有恢復回傳 true。 */
function restoreMap() {
  if (!BROKEN.length) return false;
  const i = mapIndex; mapIndex = -1; setMap(i);
  return true;
}
function setMap(i) {
  i = pick(i, MAPS.length);
  if (i === mapIndex) return i;
  mapIndex = i; MAP = MAPS[i].rows.slice(); BROKEN = []; ROWS = MAP.length; COLS = MAP[0].length;   // 複製一份：牆可以被炸開，但不能改到原始地圖
  floorCells = []; MONSTER_CELLS = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const ch = MAP[r][c];
    if (ch === '#') continue;
    floorCells.push([c, r]);
    if (ch === 'S') startCell = [c, r];
    if (ch === 'M') MONSTER_CELLS.push([c, r]);
  }
  // 離起點最遠的出生點先用
  MONSTER_CELLS.sort(function (a, b) { return (Math.abs(b[0] - startCell[0]) + Math.abs(b[1] - startCell[1])) - (Math.abs(a[0] - startCell[0]) + Math.abs(a[1] - startCell[1])); });
  VAN = center(startCell[0], startCell[1]);
  // 櫃子（躲藏點）：先放死巷（三面牆），不夠再放轉角（兩面相鄰的牆）；貼牆放、彼此至少隔 3 格、離起點 4 格以上，最多 6 個
  LOCKERS = [];
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]], cellsUsed = [];
  const tryLocker = function (fc, wantOpen) {
    if (LOCKERS.length >= 6) return;
    const c = fc[0], r = fc[1];
    if (MAP[r][c] !== '.' || Math.abs(c - startCell[0]) + Math.abs(r - startCell[1]) < 4) return;
    const open = DIRS.filter(function (d) { return !isWall(c + d[0], r + d[1]); });
    if (open.length !== wantOpen) return;
    if (wantOpen === 2 && open[0][0] === -open[1][0] && open[0][1] === -open[1][1]) return;   // 直走廊不是轉角
    if (cellsUsed.some(function (u) { return Math.abs(u[0] - c) + Math.abs(u[1] - r) < 3; })) return;
    const wd = DIRS.filter(function (d) { return isWall(c + d[0], r + d[1]); })[0], p = center(c, r);
    const back = wantOpen === 1 ? [-open[0][0], -open[0][1]] : wd;
    LOCKERS.push([p[0] + back[0] * (CS / 2 - 0.45), p[1] + back[1] * (CS / 2 - 0.45), Math.atan2(-back[0], -back[1])]);
    cellsUsed.push([c, r]);
  };
  floorCells.forEach(function (fc) { tryLocker(fc, 1); });
  floorCells.forEach(function (fc) { tryLocker(fc, 2); });
  floorCells.forEach(function (fc) { tryLocker(fc, 3); });   // 開放地圖轉角少：貼著單面牆也可以放
  LOCKER_W = LOCKERS.map(function () { return Math.floor(Math.random() * WEAPONS.length); });
  if (MAPS[i].track) LOCKERS.length = 0;   // 賽車場地沒有櫃子
  api.lockers = LOCKERS;
  api.MAP = MAP; api.ROWS = ROWS; api.COLS = COLS; api.VAN = VAN; api.floorCells = floorCells; api.mapIndex = i;
  api.theme = MAPS[i].theme; api.mapName = MAPS[i].name; api.monsterCells = MONSTER_CELLS;
  return i;
}
setMap(0);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else { root.RR = root.RR || {}; root.RR.World = api; }
})(typeof window !== 'undefined' ? window : globalThis);
