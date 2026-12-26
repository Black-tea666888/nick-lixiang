/* 音效 + 語音（麥克風、WebRTC 語音網狀連線、近距離音量） */
(function () {
'use strict';
const RR = window.RR = window.RR || {};

let ac = null, master = null, sfxGain = null, voiceGain = null, droneNodes = null;
function ctx() {
  if (!ac) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    try {
      ac = new C();
      master = ac.createGain(); master.connect(ac.destination);
      sfxGain = ac.createGain(); sfxGain.connect(master);
      voiceGain = ac.createGain(); voiceGain.connect(master);
    } catch (e) { ac = null; return null; }
  }
  if (ac.state !== 'running') { try { ac.resume(); } catch (e) {} }   // iOS 也會出現 interrupted
  return ac;
}

let stepBuf = null;
const noiseBuf = {};
const Sfx = {
  // 腳步聲：低通濾波的短雜音＋一點高頻摩擦，每步音高隨機一點，聽起來不會像機器
  step: function (vol) {
    const c = ctx(); if (!c) return;
    try {
      if (!stepBuf) { stepBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.12), c.sampleRate); const d = stepBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); }
      const t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = stepBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
      f.type = 'lowpass'; f.frequency.value = 520 + Math.random() * 380;
      g.gain.setValueAtTime((vol == null ? 0.22 : vol), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      s.connect(f); f.connect(g); g.connect(sfxGain); s.start(t); s.stop(t + 0.14);
    } catch (e) {}
  },
  unlock: ctx,
  setVolume: function (v) { if (ctx()) sfxGain.gain.value = v; },
  tone: function (freq, dur, type, vol, slideTo) {
    if (!ac) return;
    try {
      const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(sfxGain); o.start(t); o.stop(t + dur + 0.02);
      if (freq < 200) {   // 低音在手機喇叭上聽不到：疊一個高兩個八度的泛音
        const o2 = ac.createOscillator(), g2 = ac.createGain();
        o2.type = 'triangle'; o2.frequency.setValueAtTime(freq * 4, t);
        if (slideTo) o2.frequency.exponentialRampToValueAtTime(slideTo * 4, t + dur);
        g2.gain.setValueAtTime(vol * 0.45, t); g2.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o2.connect(g2); g2.connect(sfxGain); o2.start(t); o2.stop(t + dur + 0.02);
      }
    } catch (e) {}
  },
  noise: function (dur, vol) {
    if (!ac) return;
    try {
      const ck = Math.round(dur * 100); let buf = noiseBuf[ck];   // 同樣長度的噪音做一次就重複用，連射時不用每發重算
      if (!buf || buf.sampleRate !== ac.sampleRate) { const len = Math.max(1, Math.floor(ac.sampleRate * dur)), d = (buf = noiseBuf[ck] = ac.createBuffer(1, len, ac.sampleRate)).getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len); }
      const s = ac.createBufferSource(), g = ac.createGain(); g.gain.value = vol;
      s.buffer = buf; s.connect(g); g.connect(sfxGain); s.start();
    } catch (e) {}
  },
  drone: function (on) {
    if (!ctx()) return;
    try {
      if (on && !droneNodes) {
        const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 130;
        const g = ac.createGain(); g.gain.value = 0.05;
        const os = [49, 51.5].map(function (f) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(); return o; });
        lp.connect(g); g.connect(sfxGain);
        droneNodes = { os: os, g: g };
      } else if (!on && droneNodes) {
        droneNodes.os.forEach(function (o) { try { o.stop(); } catch (e) {} });
        droneNodes.g.disconnect(); droneNodes = null;
      }
    } catch (e) {}
  }
};

/* ---------- 語音 ---------- */
let local = null, hasMic = false, muted = false, analyser = null, abuf = null, micError = null;
const calls = new Map();   // peerId -> { call, el, src, gain, pan, t0 }

const Voice = {
  /** 取得麥克風（失敗就用無聲音軌，仍可聽別人說話）。回傳是否有麥克風。 */
  init: async function (wantMic) {
    if (!ctx()) return false;
    if (local && (hasMic || !wantMic)) return hasMic;
    if (wantMic && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
        local = s; hasMic = true; micError = null;
        const src = ac.createMediaStreamSource(s);
        analyser = ac.createAnalyser(); analyser.fftSize = 512; abuf = new Float32Array(analyser.fftSize);
        src.connect(analyser);
        Voice.setMuted(muted);
      } catch (e) { micError = (e && e.name) || 'Error'; }
    } else if (wantMic) { micError = 'NotSupported'; }
    if (!local) { try { local = ac.createMediaStreamDestination().stream; } catch (e) { local = null; } hasMic = false; }
    return hasMic;
  },
  /** 玩家自己按「麥克風」才要求權限；拿到後把已接通的通話換成真的麥克風音軌 */
  enableMic: async function () {
    if (hasMic) return true;
    const silent = local;
    local = null;
    const ok = await Voice.init(true);
    if (!ok) { if (!local) local = silent; return false; }
    const track = local.getAudioTracks()[0];
    calls.forEach(function (e) {
      try {
        const pc = e.call.peerConnection;
        if (pc) pc.getSenders().forEach(function (sd) { if (sd.track && sd.track.kind === 'audio') sd.replaceTrack(track); });
      } catch (err) {}
    });
    return true;
  },
  hasMic: function () { return hasMic; },
  micError: function () { return micError; },
  isMuted: function () { return muted; },
  setMuted: function (b) {
    muted = !!b;
    if (local && hasMic) local.getAudioTracks().forEach(function (t) { t.enabled = !muted; });
  },
  setVolume: function (v) { if (ctx()) voiceGain.gain.value = v; },
  /** 目前麥克風音量（RMS，0~1） */
  level: function () {
    if (!analyser || muted) return 0;
    try {
      analyser.getFloatTimeDomainData(abuf);
      let s = 0; for (let i = 0; i < abuf.length; i++) s += abuf[i] * abuf[i];
      return Math.sqrt(s / abuf.length);
    } catch (e) { return 0; }
  },
  _attach: function (call) {
    const old = calls.get(call.peer);
    if (old && old.call !== call) { try { old.call.close(); } catch (e) {} Voice._cleanup(call.peer); }
    const entry = { call: call, el: null, src: null, gain: null, pan: null, t0: Date.now() };
    calls.set(call.peer, entry);
    call.on('stream', function (stream) {
      if (entry.src || !ctx()) return;
      try {
        // Chrome 需要把遠端串流掛到媒體元素上，WebAudio 才收得到聲音
        const el = new Audio(); el.muted = true; el.srcObject = stream;
        const pr = el.play(); if (pr && pr.catch) pr.catch(function () {});
        entry.el = el;
        entry.src = ac.createMediaStreamSource(stream);
        entry.gain = ac.createGain(); entry.gain.gain.value = 1;
        entry.src.connect(entry.gain);
        if (ac.createStereoPanner) { entry.pan = ac.createStereoPanner(); entry.gain.connect(entry.pan); entry.pan.connect(voiceGain); }
        else entry.gain.connect(voiceGain);
      } catch (e) {}
    });
    const gone = function () { if (calls.get(call.peer) === entry) Voice._cleanup(call.peer); };
    call.on('close', gone); call.on('error', gone);
  },
  _cleanup: function (id) {
    const e = calls.get(id);
    if (!e) return;
    calls.delete(id);
    try { if (e.src) e.src.disconnect(); if (e.gain) e.gain.disconnect(); if (e.pan) e.pan.disconnect(); } catch (err) {}
    if (e.el) { try { e.el.srcObject = null; } catch (err) {} }
  },
  /** 房主把名單傳來時呼叫：對 ID 比自己大的人撥號，移除已離開的人 */
  sync: function (myId, peerIds) {
    if (!local || !RR.Net) return;
    const now = Date.now();
    peerIds.forEach(function (id) {
      const e = calls.get(id);
      if (e && !e.src && now - e.t0 > 9000) { try { e.call.close(); } catch (err) {} Voice._cleanup(id); }
      if (!calls.has(id) && myId < id) {
        const call = RR.Net.call(id, local);
        if (call) Voice._attach(call);
      }
    });
    Array.from(calls.keys()).forEach(function (id) {
      if (peerIds.indexOf(id) === -1) { const e = calls.get(id); try { e.call.close(); } catch (err) {} Voice._cleanup(id); }
    });
  },
  onIncoming: function (call) {
    if (!local) { try { call.close(); } catch (e) {} return; }
    try { call.answer(local); } catch (e) { return; }
    Voice._attach(call);
  },
  /** 設定某位玩家的聲音大小（0~1）與左右聲道（-1~1） */
  spatial: function (id, gain, pan) {
    const e = calls.get(id);
    if (!e || !e.gain) return;
    try {
      e.gain.gain.setTargetAtTime(gain, ac.currentTime, 0.08);
      if (e.pan) e.pan.pan.setTargetAtTime(pan, ac.currentTime, 0.08);
    } catch (err) {}
  },
  connected: function (id) { const e = calls.get(id); return !!(e && e.src); },
  closeAll: function () {
    Array.from(calls.keys()).forEach(function (id) { const e = calls.get(id); try { e.call.close(); } catch (err) {} Voice._cleanup(id); });
  }
};

/* ---------- 背景音樂（程式即時合成，不需要音檔） ---------- */
const Music = (function () {
  const LEVEL = { off: 0, menu: 0.55, lobby: 0.6, calm: 0.7, tense: 0.85, chase: 1 };
  // 四個和弦進行（Am F G E／G Am C Dm／Am D G F／F Dm G Am），每 4 小節隨機換一組，並隨機移調，避免一直循環同一段
  const PROGS = [
    [[110, 130.81, 164.81], [87.31, 110, 130.81], [98, 123.47, 146.83], [82.41, 103.83, 123.47]],
    [[98, 123.47, 146.83], [110, 130.81, 164.81], [65.41, 82.41, 98], [73.42, 87.31, 110]],
    [[110, 130.81, 164.81], [146.83, 174.61, 220], [98, 123.47, 146.83], [87.31, 110, 130.81]],
    [[87.31, 110, 130.81], [73.42, 92.5, 110], [98, 123.47, 146.83], [110, 130.81, 164.81]],
    [[110, 130.81, 164.81], [87.31, 110, 130.81], [123.47, 146.83, 185], [98, 123.47, 146.83]],   // 新增：Am F B G（小調下行）
    [[73.42, 87.31, 110], [98, 123.47, 146.83], [110, 130.81, 164.81], [65.41, 82.41, 98]],       // 新增：Dm G Am F（小調終止）
    [[130.81, 164.81, 196], [110, 130.81, 164.81], [98, 123.47, 146.83], [123.47, 146.83, 185]],  // 新增：C Am G B（明亮一段）
    [[98, 123.47, 146.83], [82.41, 103.83, 123.47], [110, 130.81, 164.81], [87.31, 110, 130.81]]   // 新增：G Em Am F（循環感較弱）
  ];
  const TRANS = [1, 0.8909, 1.1892, 0.8409, 1.0595, 0.9439, 1.3348, 0.7492];   // 移調更多，同一段進行也聽起來不一樣
  // 恐怖段落的低音根音組：換一組就像換了一段旋律
  const HROOTS = [[55, 51.91, 58.27, 49], [49, 43.65, 51.91, 55], [61.74, 55, 65.41, 58.27], [46.25, 49, 55, 43.65], [65.41, 58.27, 73.42, 61.74]];
  let prog = 0, trans = 1, hset = 0;
  // 背景音樂風格：classic 是原本的廢墟配樂；其他風格用同樣的和弦進行，但換音色、節奏和鼓點
  const STYLES = {
    classic:   { name: '廢墟（預設）', beat: 60 / 76, lpf: 2200 },
    dream:     { name: '夢境', beat: 60 / 58, lpf: 1500, pad: { type: 'sine', vol: 0.05, oct: 2, atk: 3 }, mel: { type: 'sine', vol: 0.06, oct: 4, steps: 2, dur: 2.2, skip: 0.3 } },
    chip:      { name: '像素', beat: 60 / 124, lpf: 3500, mel: { type: 'square', vol: 0.022, oct: 4, steps: 8, dur: 1, skip: 0.1 }, bass: { type: 'triangle', vol: 0.09, n: 8 }, kick: true, hat: true },
    lofi:      { name: '咖啡館', beat: 60 / 84, lpf: 1600, pad: { type: 'triangle', vol: 0.03, oct: 1, atk: 1.5 }, mel: { type: 'sine', vol: 0.07, oct: 4, steps: 4, dur: 1.4, skip: 0.4, swing: 0.3 }, bass: { type: 'sine', vol: 0.12, n: 2 }, kick: 'half', hat: true },
    deep:      { name: '深淵', beat: 60 / 50, lpf: 900, drone: true, pad: { type: 'sine', vol: 0.04, oct: 2, atk: 4 }, mel: { type: 'sine', vol: 0.04, oct: 8, steps: 2, dur: 3, skip: 0.5 } },
    adventure: { name: '冒險', beat: 60 / 104, lpf: 2600, mel: { type: 'triangle', vol: 0.06, oct: 4, steps: 8, dur: 0.8, skip: 0 }, bass: { type: 'sawtooth', vol: 0.03, n: 8 }, kick: 'half', hat: true }
  };
  let BEAT = 60 / 76;
  let style = 'classic';
  let mood = 'off', vol = 0.6, out = null, lpf = null, verb = null, timer = null, step = 0, nextT = 0, noiseBuf = null;

  function ensure() {
    const c = ctx();
    if (!c) return false;
    if (!out) {
      lpf = c.createBiquadFilter(); lpf.type = 'lowpass'; lpf.frequency.value = 2200;
      out = c.createGain(); out.gain.value = 0;
      lpf.connect(out); out.connect(master);
      // 迴響：用衰減雜音做一個假的空間響應，讓恐怖環境音像在空曠廢墟裡
      try {
        const n = Math.floor(c.sampleRate * 2.6), ir = c.createBuffer(2, n, c.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6); }
        verb = c.createConvolver(); verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.55;
        lpf.connect(verb); verb.connect(vg); vg.connect(out);
      } catch (e) { verb = null; }
      nextT = c.currentTime + 0.2;
      timer = setInterval(tick, 120);
    }
    return true;
  }
  function note(f, t, dur, type, v, atk, dest) {
    try {
      const o = ac.createOscillator(), g = ac.createGain();
      const a = Math.min(atk, dur * 0.5);
      o.type = type; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + a);
      g.gain.setValueAtTime(v, t + Math.max(a, dur - 0.4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest || lpf); o.start(t); o.stop(t + dur + 0.05);
    } catch (e) {}
  }
  function kick(t) {
    try {
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
      g.gain.setValueAtTime(0.28, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(g); g.connect(lpf); o.start(t); o.stop(t + 0.32);
    } catch (e) {}
  }
  function hat(t) {
    try {
      if (!noiseBuf) {
        noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.1), ac.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 6000;
      g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + 0.1);
    } catch (e) {}
  }
  // 金屬撞擊聲：遠處管線或鐵門被碰到的聲音（幾個不成和聲的正弦波疊在一起，慢慢衰減）
  function clank(t, v) {
    const base = 180 + Math.random() * 260;
    [1, 2.76, 5.4, 8.93].forEach(function (k, i) { note(base * k, t, 2.2 - i * 0.4, 'sine', v / (i + 1), 0.005); });
  }
  // 遊戲中的恐怖配樂：低頻嗡鳴＋半音不協和長音，偶爾遠處金屬聲；緊張和追逐時加心跳低鼓
  function horrorBar(n, t) {
    const len = BEAT * 4, tense = mood === 'tense' || mood === 'chase', chase = mood === 'chase';
    const root = HROOTS[hset][n % 4] * trans;
    note(root, t, len * 1.3, 'sawtooth', 0.05, 1.8); note(root * 1.5, t, len * 1.3, 'sine', 0.06, 2);
    note(root * 2 * 1.0595, t + len * 0.25, len, 'triangle', tense ? 0.035 : 0.022, 1.5);   // 小二度，聽起來不安
    if (Math.random() < (tense ? 0.55 : 0.35)) clank(t + Math.random() * len, tense ? 0.03 : 0.02);
    if (Math.random() < 0.25) note(root * 8 * (Math.random() < 0.5 ? 1.0595 : 1.4142), t + Math.random() * len, len * 0.8, 'sine', 0.012, 1.2);   // 高音飄過
    if (tense) for (let b = 0; b < 4; b++) { kick(t + b * BEAT); kick(t + b * BEAT + 0.22); }   // 心跳：咚咚
    if (chase) {
      for (let k = 0; k < 8; k++) note(root * 4 * (k % 2 ? 1.0595 : 1), t + k * len / 8, len / 8, 'sawtooth', 0.03, 0.01);
      hat(t + BEAT * 1.5); hat(t + BEAT * 3.5);
    }
  }
  function bar(n, t) {
    if (n % 4 === 0) { prog = Math.floor(Math.random() * PROGS.length); trans = TRANS[Math.floor(Math.random() * TRANS.length)]; hset = Math.floor(Math.random() * HROOTS.length); }
    if (style !== 'classic') return styleBar(n, t);
    if (mood === 'calm' || mood === 'tense' || mood === 'chase') return horrorBar(n, t);
    const ch = PROGS[prog][n % 4].map(function (f) { return f * trans; }), len = BEAT * 4;
    const tense = mood === 'tense' || mood === 'chase', chase = mood === 'chase';
    ch.forEach(function (f) { note(f, t, len * 2, 'triangle', 0.035, 2.5); note(f * 2, t, len * 2, 'triangle', 0.03, 2.5); });   // 鋪底音（加高八度，手機喇叭才聽得到）
    // 中音旋律：分解和弦，手機喇叭聽得到的音域
    // 每小節的旋律都隨機排（和弦音為主、偶爾跳八度、偶爾留白），段落之間有疏密變化
    const stepN = chase ? 8 : tense ? 8 : (n % 8 < 4 ? 4 : 6);
    for (let k = 0; k < stepN; k++) {
      if (!chase && !tense && Math.random() < 0.2) continue;
      const idx = Math.random() < 0.7 ? [0, 2, 1, 2][k % 4] : Math.floor(Math.random() * 3);
      const oct = k % 4 === 0 && Math.random() < 0.4 ? 8 : 4;
      note(ch[idx] * oct, t + k * (len / stepN), (len / stepN) * 1.6, 'triangle', 0.055, 0.03);
    }
    note(ch[0] / 2, t, len, 'sine', 0.14, 0.4); note(ch[0], t, len, 'triangle', 0.05, 0.4);                                        // 低音
    note((n % 2 ? ch[2] : ch[0]) / 2, t + len / 2, len / 2, 'sine', 0.09, 0.3);
    if (tense) for (let b = 0; b < 4; b++) { kick(t + b * BEAT); if (b % 2 === 1) hat(t + b * BEAT + BEAT / 2); }
    if (chase) {                                                                       // 追逐：不協和刺音
      note(ch[1] * 2, t + BEAT * 2, BEAT * 1.6, 'sawtooth', 0.025, 0.05);
      note(ch[1] * 2 * 1.0595, t + BEAT * 2, BEAT * 1.6, 'sawtooth', 0.02, 0.05);
      note(ch[2] * 2, t + BEAT * 3.5, BEAT * 0.4, 'sawtooth', 0.02, 0.02);
    }
  }
  // 其他風格的小節：依照風格設定的墊音、旋律、低音和鼓點來排
  function styleBar(n, t) {
    const S = STYLES[style], len = BEAT * 4, tense = mood === 'tense' || mood === 'chase', chase = mood === 'chase';
    const ch = PROGS[prog][n % 4].map(function (f) { return f * trans; });
    if (S.pad) ch.forEach(function (f) { note(f * S.pad.oct, t, len * 2, S.pad.type, S.pad.vol, S.pad.atk); });
    if (S.drone) { note(ch[0] / 2, t, len * 1.05, 'sawtooth', 0.03, 1.2); note(ch[0] * 0.75, t, len * 1.05, 'sine', 0.025, 1.2); }
    const M = S.mel, sl = len / M.steps;
    for (let k = 0; k < M.steps; k++) {
      if (Math.random() < M.skip) continue;
      const idx = Math.random() < 0.7 ? [0, 2, 1, 2][k % 4] : Math.floor(Math.random() * 3);
      const oct = M.oct * (k % 4 === 0 && Math.random() < 0.3 ? 2 : 1);
      const st = t + k * sl + (M.swing && k % 2 ? sl * M.swing : 0);
      note(ch[idx] * oct, st, sl * M.dur, M.type, M.vol, 0.02);
    }
    if (S.bass) for (let b = 0; b < S.bass.n; b++) note(ch[0] / 2, t + b * len / S.bass.n, (len / S.bass.n) * 0.85, S.bass.type, S.bass.vol, 0.01);
    if (S.kick || tense) for (let b = 0; b < 4; b++) { if (S.kick === 'half' && !tense && b % 2) continue; kick(t + b * BEAT); }
    if (S.hat || chase) for (let b = 0; b < 4; b++) hat(t + b * BEAT + BEAT / 2);
    if (chase) note(ch[1] * 2, t + BEAT * 2, BEAT * 1.6, 'sawtooth', 0.02, 0.05);   // 追逐：不協和刺音
  }
  function tick() {
    if (!ac || !out) return;
    const now = ac.currentTime;
    out.gain.setTargetAtTime(mood === 'off' ? 0 : vol * (LEVEL[mood] || 0) * 0.9, now, 0.5);
    const lp = STYLES[style].lpf;
    lpf.frequency.setTargetAtTime(mood === 'chase' ? lp * 1.45 : mood === 'tense' ? lp * 1.18 : lp, now, 0.8);
    if (nextT < now) nextT = now + 0.1;   // 分頁被暫停後不要一次補播
    while (nextT < now + 0.5) { bar(step, nextT); step++; nextT += BEAT * 4; }
  }

  return {
    setMood: function (m) { mood = m; if (ac) ensure(); },
    kick: function () { ctx(); ensure(); },
    setVolume: function (v) { vol = Math.max(0, Math.min(1, +v)); },
    setStyle: function (k) { style = STYLES[k] ? k : 'classic'; BEAT = STYLES[style].beat; },
    styleList: function () { return Object.keys(STYLES).map(function (k) { return { key: k, name: STYLES[k].name }; }); },
    sting: function (kind) {
      if (!ensure()) return;
      const t = ac.currentTime + 0.05;
      if (kind === 'scare') {   // 驚嚇：高音不協和尖刺＋低音重擊＋雜音湧上
        [1046.5, 1108.7, 1174.7].forEach(function (f) { note(f, t, 0.9, 'sawtooth', 0.05, 0.005, master); });
        note(41.2, t, 1.6, 'sawtooth', 0.16, 0.01, master); note(43.65, t, 1.6, 'square', 0.08, 0.01, master);
        return;
      }
      if (kind === 'win') [220, 277.18, 329.63, 440].forEach(function (f, i) { note(f, t + i * 0.14, 2.4, 'triangle', 0.09, 0.03, master); });
      else { note(55, t, 2.8, 'sawtooth', 0.12, 0.02, master); note(58.27, t, 2.8, 'sawtooth', 0.1, 0.02, master); }
    }
  };
})();
// 介面點擊：很短的木頭「喀」聲（帶通濾波雜音），主要按鈕高一點、返回低一點
let uiBuf = null;
Sfx.ui = function (kind) {
  const c = ctx(); if (!c) return;
  try {
    if (!uiBuf) { uiBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.04), c.sampleRate); const d = uiBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 6); }
    const t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = uiBuf; f.type = 'bandpass'; f.Q.value = 6; f.frequency.value = kind === 'back' ? 900 : kind === 'primary' ? 2600 : 1700;
    g.gain.value = kind === 'primary' ? 0.5 : 0.35;
    s.connect(f); f.connect(g); g.connect(sfxGain); s.start(t); s.stop(t + 0.05);
  } catch (e) {}
};
Sfx.coin = function () { Sfx.tone(1318, 0.08, 'square', 0.05); setTimeout(function () { Sfx.tone(1760, 0.22, 'square', 0.05); }, 75); };   // 拿到金幣：兩聲清脆的「叮叮」
Sfx.drone = function () {};   // 舊的低頻嗡嗡聲改由背景音樂負責
RR.Music = Music;
// 任何一次點擊或觸控都嘗試啟動／恢復聲音（手機瀏覽器要有手勢才會出聲）
['touchend', 'click', 'keydown'].forEach(function (ev) { window.addEventListener(ev, function () { Music.kick(); }, { passive: true }); });
document.addEventListener('visibilitychange', function () { if (!document.hidden && ac) ctx(); });
RR.Sfx = Sfx; RR.Voice = Voice;
})();
