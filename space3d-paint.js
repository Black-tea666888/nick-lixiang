// Procedural surfaces for moons, Ceres and the comet. Used by space3d-worker.js, and by space3d.js where workers are missing.
export class V { constructor(x, y, z) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } dot(o) { return this.x * o.x + this.y * o.y + this.z * o.z; } length() { return Math.sqrt(this.dot(this)); } normalize() { return this.multiplyScalar(1 / (this.length() || 1)); } multiplyScalar(k) { this.x *= k; this.y *= k; this.z *= k; return this; } multiply(o) { this.x *= o.x; this.y *= o.y; this.z *= o.z; return this; } clone() { return new V(this.x, this.y, this.z); } angleTo(o) { return Math.acos(Math.max(-1, Math.min(1, this.dot(o) / (this.length() * o.length() || 1)))); } }
export const hash = (x, y, z) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
export const vnoise = (x, y, z) => { const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    const L = (a, b, t) => a + (b - a) * t; const c = (i, j, k) => hash(xi + i, yi + j, zi + k);
    return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w); };
export const fbm = (x, y, z, o = 4) => { let a = 0.5, f = 1, t = 0; for (let i = 0; i < o; i++) { t += a * vnoise(x * f, y * f, z * f); f *= 2.03; a *= 0.5; } return t; };
export const rnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
export const craters = (n, seed, rMin, rMax) => { const r = rnd(seed); return Array.from({ length: n }, () => { const z = r() * 2 - 1, a = r() * Math.PI * 2, q = Math.sqrt(1 - z * z); const cr = rMin + (rMax - rMin) * Math.pow(r(), 2.5); return [new V(q * Math.cos(a), z, q * Math.sin(a)), cr, Math.cos(Math.min(Math.PI, cr * 1.35))]; }); };
export const craterH = (d, list) => { let h = 0; for (const [c, cr, cmin] of list) { const dt = d.dot(c); if (dt < cmin) continue; const a = Math.acos(Math.min(1, dt)) / cr; if (a < 1.35) h += a < 1 ? -(1 - a * a) * cr * 0.55 : Math.sin((a - 1) / 0.35 * Math.PI) * cr * 0.12; } return h; };
const cl = (v) => Math.max(0, Math.min(255, v)), ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const cr1 = craters(60, 5, 0.03, 0.25), cr2 = craters(90, 9, 0.02, 0.2), cr3 = craters(30, 13, 0.05, 0.4);
const lump = (sd, sx) => (d) => { const n = fbm(d.x * 1.8 + sd, d.y * 1.8, d.z * 1.8, 3); const v = d.multiplyScalar(0.78 + n * 0.45 + craterH(d, cr3) * 0.5); v.x *= sx; return v; };
    const rockFn = (d) => { const n = fbm(d.x * 7, d.y * 7, d.z * 7, 4), h = craterH(d, cr3); const v = 85 + n * 55 + h * 260; return [cl(v * 1.05), cl(v * 0.92), cl(v * 0.8)]; };
const cc0 = craters(160, 7, 0.025, 0.3), occ = new V(0.35, 0.35, 0.87).normalize();
    const ceresH = (d) => fbm(d.x * 3, d.y * 3, d.z * 3, 4) * 0.025 + craterH(d, cc0) * 0.35;
const pits = craters(18, 3, 0.06, 0.22);
export const PAINT = {
  io: (d) => { const w = fbm(d.x * 2, d.y * 2, d.z * 2, 2) * 2, n = fbm(d.x * 4 + w, d.y * 4, d.z * 4, 5), sp = fbm(d.x * 9 + w, d.y * 9 + 3, d.z * 9, 4); let r = 225 + n * 25, g = 195 + n * 35, b = 85 + n * 40; const k1 = ss(0.58, 0.64, sp), k2 = ss(0.66, 0.7, sp), k3 = ss(0.38, 0.3, sp); r = mix(r, 235, k1); g = mix(g, 140, k1); b = mix(b, 60, k1); r = mix(r, 90, k2); g = mix(g, 45, k2); b = mix(b, 25, k2); r = mix(r, 245, k3); g = mix(g, 238, k3); b = mix(b, 200, k3); return [cl(r), cl(g), cl(b)]; },
  europa: (d) => { const n = fbm(d.x * 3, d.y * 3, d.z * 3, 4), l = Math.abs(Math.sin(d.x * 9 + fbm(d.x * 2, d.y * 2, d.z * 2) * 8)) * Math.abs(Math.sin(d.z * 7 + d.y * 5)); const k = ss(0.09, 0.03, l) * 0.85; const v = 215 + n * 30; return [cl(mix(v, 160, k)), cl(mix(v - 5, 100, k)), cl(mix(v - 18 + n * 10, 65, k))]; },
  ganymede: (d) => { const n = fbm(d.x * 3, d.y * 3, d.z * 3, 5), h = craterH(d, cr1); let v = mix(150, 95, ss(0.5, 0.44, fbm(d.x * 3 + 7, d.y * 3, d.z * 3, 5))) + n * 40 + h * 300; return [cl(v), cl(v * 0.95), cl(v * 0.88)]; },
  callisto: (d) => { const n = fbm(d.x * 6, d.y * 6, d.z * 6, 4), h = craterH(d, cr2); const v = 78 + n * 45 + h * 300; return [cl(v), cl(v * 0.92), cl(v * 0.82)]; },
  titan: (d) => { const n = fbm(d.x * 2, d.y * 2, d.z * 2, 3), v = 200 + n * 30 + d.y * 15; return [cl(v + 20), cl(v * 0.72), cl(v * 0.32)]; },
  triton: (d) => { const n = fbm(d.x * 8, d.y * 8, d.z * 8, 3), cap = d.y < -0.2; let v = 190 + n * 45; return cap ? [cl(v + 30), cl(v), cl(v - 10)] : [cl(v), cl(v - 25 + n * 20), cl(v - 30)]; },
  ceres: (d) => {
      const n = fbm(d.x * 5, d.y * 5, d.z * 5, 3), g = fbm(d.x * 40, d.y * 40, d.z * 40, 2), h = craterH(d, cc0); let v = 62 + n * 55 + g * 38 + h * 300; const o = d.angleTo(occ); if (o < 0.05) v += 150 * (1 - o / 0.05); else if (o < 0.07) v += 40;
      v = Math.max(25, Math.min(250, v)); return [v * 1.02, v * 0.98, v * 0.93]; },
  comet: (d) => { const n = fbm(d.x * 8, d.y * 8, d.z * 8, 4), h = craterH(d, pits); const v = Math.max(20, Math.min(180, 48 + n * 60 + h * 200 + (fbm(d.x * 30, d.y * 30, d.z * 30, 2) > 0.62 ? 35 : 0))); return [v, v * 0.96, v * 0.92]; },
  phobos: rockFn, deimos: rockFn,
};
export const SHAPE = {
  ceres: (d) => d.multiplyScalar(1 + ceresH(d)),
  comet: (d) => { const r = 1 + (fbm(d.x * 2.5, d.y * 2.5, d.z * 2.5, 5) - 0.5) * 0.38 + craterH(d, pits) * 0.6; const v = d.multiplyScalar(r); v.x *= 1.55; v.multiplyScalar(1 - 0.22 * Math.exp(-(v.x * v.x) / 0.12)); if (v.x > 0) v.multiplyScalar(1.1); return v; },
  phobos: lump(2, 1.35), deimos: lump(8, 1.2),
};
const _d = new V(0, 0, 0);
export function paintRow(a, y, w, h, fn) { const lat = (0.5 - y / h) * Math.PI; for (let x = 0; x < w; x++) { const lon = x / w * Math.PI * 2; _d.set(-Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)); const c = fn(_d), k = (y * w + x) * 4; a[k] = c[0]; a[k + 1] = c[1]; a[k + 2] = c[2]; a[k + 3] = 255; } }
export function shapePositions(a, r, fn) { for (let i = 0; i < a.length; i += 3) { const p = fn(new V(a[i], a[i + 1], a[i + 2]).normalize()); a[i] = p.x * r; a[i + 1] = p.y * r; a[i + 2] = p.z * r; } }
