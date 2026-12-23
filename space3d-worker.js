// Computes surfaces and rock outlines away from the page, so scrolling never waits for them.
import { PAINT, SHAPE, paintRow, shapePositions } from './space3d-paint.js';
onmessage = (e) => { const m = e.data; let a;
  if (m.kind === 'shape') { a = m.a; shapePositions(a, m.r, SHAPE[m.id]); }
  else { a = new Uint8ClampedArray(m.w * m.h * 4); for (let y = 0; y < m.h; y++) paintRow(a, y, m.w, m.h, PAINT[m.id]); }
  postMessage({ n: m.n, a }, [a.buffer]); };
