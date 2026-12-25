'use strict';
/* 粒子：全場共用一組點，一次畫完（以前每顆火花都是一個物件、各開一個計時器）。
   mix 0＝發光（加色），1＝煙塵（一般混色），同一次繪製就能混用 */
(function () {
  const RR = window.RR = window.RR || {};
  /** 只管數字的粒子池，方便單獨測試 */
  function Pool(n) { this.n = n; this.i = 0; this.live = 0; this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 3); this.s = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.q = new Float32Array(n * 6); this.al = new Float32Array(n); }
  /** q：剩餘壽命、總壽命、重力、阻力、起始大小、放大倍率 */
  Pool.prototype.emit = function (x, y, z, vx, vy, vz, col, size, life, o) {
    const i = this.i, a = i * 3, b = i * 6; this.i = (i + 1) % this.n; o = o || {};
    this.p[a] = x; this.p[a + 1] = y; this.p[a + 2] = z; this.v[a] = vx; this.v[a + 1] = vy; this.v[a + 2] = vz;
    this.c[a] = (col >> 16 & 255) / 255; this.c[a + 1] = (col >> 8 & 255) / 255; this.c[a + 2] = (col & 255) / 255;
    this.q[b] = this.q[b + 1] = life; this.q[b + 2] = o.g || 0; this.q[b + 3] = o.drag || 0; this.q[b + 4] = size; this.q[b + 5] = o.grow || 0; this.s[a] = size; this.s[a + 1] = o.a || 1; this.s[a + 2] = o.mix || 0;
    this.al[i] = o.a || 1; this.live = 1;
  };
  Pool.prototype.step = function (dt) {
    if (!this.live) return false; let any = 0; const p = this.p, v = this.v, q = this.q, s = this.s;
    for (let i = 0; i < this.n; i++) {
      const b = i * 6; if (q[b] <= 0) continue; const a = i * 3; q[b] -= dt; if (q[b] <= 0) { q[b] = 0; s[a] = 0; continue; } any = 1;
      const k = Math.exp(-q[b + 3] * dt); v[a] *= k; v[a + 1] = v[a + 1] * k - q[b + 2] * dt; v[a + 2] *= k; p[a] += v[a] * dt; p[a + 1] += v[a + 1] * dt; p[a + 2] += v[a + 2] * dt;
      if (p[a + 1] < 0.03 && q[b + 2] > 0) { p[a + 1] = 0.03; v[a + 1] *= -0.35; v[a] *= 0.6; v[a + 2] *= 0.6; }   // 火花落地彈一下
      const t = 1 - q[b] / q[b + 1]; s[a] = q[b + 4] * (1 + q[b + 5] * t); s[a + 1] = this.al[i] * (t < 0.12 ? t / 0.12 : 1 - (t - 0.12) / 0.88);
    }
    this.live = any; return true;
  };
  const VS = 'attribute vec3 aC; attribute vec3 aS; uniform float uH; varying vec3 vC; varying vec2 vA; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = aS.x > 0.0 ? min(uH * 0.45, aS.x * uH * projectionMatrix[1][1] * 0.5 / max(0.2, -m.z)) : 0.0; vC = aC; vA = aS.yz; }';
  const FS = 'varying vec3 vC; varying vec2 vA; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0 || vA.x <= 0.0) discard; float s = 1.0 - d; float g = mix(s * s * 0.75 + smoothstep(0.55, 0.0, d) * 0.75, s * s * (3.0 - 2.0 * s) * 0.62, vA.y) * vA.x; vec3 c = mix(vC + vec3(1.0) * smoothstep(0.42, 0.0, d) * 0.55, vC, vA.y); gl_FragColor = vec4(c * g, g * vA.y); }';
  let pool = null, pts = null, off = 0;
  const Pfx = RR.Pfx = {
    Pool: Pool,
    init: function (scene, n) {
      const T = window.THREE; pool = new Pool(n); const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pool.p, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('aC', new T.BufferAttribute(pool.c, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('aS', new T.BufferAttribute(pool.s, 3).setUsage(T.DynamicDrawUsage));
      pts = new T.Points(g, new T.ShaderMaterial({ uniforms: { uH: { value: 400 } }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }));
      pts.frustumCulled = false; pts.renderOrder = 6; pts.name = 'pfx'; scene.add(pts);
    },
    tick: function (dt, h) { if (!pool) return; const r = pool.step(dt); pts.visible = r; if (!r) return; pts.material.uniforms.uH.value = h; const a = pts.geometry.attributes; a.position.needsUpdate = a.aC.needsUpdate = a.aS.needsUpdate = true; },
    less: function (k) { off = k; },   // 低畫質少放一些
    emit: function () { if (pool && !(off && Math.random() < off)) pool.emit.apply(pool, arguments); },
    /** 往四面八方噴：up＝往上的力道 */
    burst: function (x, y, z, n, spd, up, cols, size, life, o) {
      for (let k = 0; k < n; k++) { const a = Math.random() * 6.283, r = spd * (0.35 + Math.random() * 0.65); Pfx.emit(x, y, z, Math.cos(a) * r, up * (0.2 + Math.random()) - (o && o.flat ? 0 : spd * 0.15 * Math.random()), Math.sin(a) * r, cols[k % cols.length], size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.6), o); }
    }
  };
  if (typeof module !== 'undefined') module.exports = Pfx;
})();
