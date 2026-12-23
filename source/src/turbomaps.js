// Turbo Drift Arena tracks. Each track is a closed curve (Catmull-Rom spline through control points) with a road
// width; around the road is a dirt run-off, then a barrier. Features sit at a fraction u (0..1) of the lap and a
// sideways offset o (-1 left edge … 1 right edge of the road):
//   boost: speed pads · oil: slicks (spin-out) · ramps: jumps across the road (airborne) · blocks: moving roadblocks
//   boxes: weapon boxes (a row of three) · grip: whole-track grip (snow < 1)
export const TW = 2400, TH = 1500, ROAD = 120, RUNOFF = 64;
export const TRACKS = [
  { id: 0, name: 'City Circuit', icon: '🏙️', blurb: 'Fast city streets with a tight chicane. Great first race.', theme: 'city', grip: 1,
    pts: [[320, 300], [1150, 240], [1750, 300], [2120, 520], [2100, 1050], [1800, 1260], [1250, 1240], [960, 1030], [660, 1240], [330, 1160], [210, 720]],
    boost: [{ u: 0.12, o: 0 }, { u: 0.55, o: -0.4 }], oil: [{ u: 0.36, o: 0.3, r: 26 }], ramps: [], blocks: [], boxes: [0.2, 0.68] },
  { id: 1, name: 'Desert Canyon', icon: '🏜️', blurb: 'Jumps over dunes and long sandy run-offs.', theme: 'desert', grip: 0.95,
    pts: [[300, 750], [520, 260], [1150, 380], [1500, 220], [2150, 380], [2180, 1100], [1700, 1280], [1300, 980], [850, 1300], [380, 1220]],
    boost: [{ u: 0.3, o: 0.3 }], oil: [], ramps: [0.17, 0.48, 0.82], blocks: [], boxes: [0.08, 0.6] },
  { id: 2, name: 'Harbour Sprint', icon: '⚓', blurb: 'Oil slicks on the docks. Hold your line!', theme: 'harbour', grip: 1,
    pts: [[260, 400], [900, 220], [1500, 420], [2150, 260], [2200, 900], [1900, 1300], [1200, 1100], [600, 1300], [250, 1000]],
    boost: [{ u: 0.05, o: 0 }, { u: 0.62, o: 0.4 }], oil: [{ u: 0.22, o: -0.3, r: 30 }, { u: 0.4, o: 0.35, r: 28 }, { u: 0.72, o: 0, r: 30 }, { u: 0.9, o: -0.4, r: 26 }], ramps: [0.52], blocks: [], boxes: [0.15, 0.8] },
  { id: 3, name: 'Neon Night', icon: '🌃', blurb: 'Boost pads and sliding roadblocks under neon lights.', theme: 'neon', grip: 1,
    pts: [[400, 260], [2000, 260], [2200, 470], [1990, 760], [2200, 1050], [2000, 1260], [400, 1260], [200, 1050], [410, 760], [200, 470]],
    boost: [{ u: 0.06, o: -0.4 }, { u: 0.06, o: 0.4 }, { u: 0.5, o: 0 }, { u: 0.75, o: 0 }], oil: [], ramps: [], blocks: [{ u: 0.3, amp: 0.7, period: 2600 }, { u: 0.62, amp: 0.7, period: 3100 }, { u: 0.88, amp: 0.6, period: 2300 }], boxes: [0.18, 0.55] },
  { id: 4, name: 'Snow Peak', icon: '🏔️', blurb: 'Icy roads: everything slides. Drift kings only.', theme: 'snow', grip: 0.7,
    pts: [[280, 1130], [270, 450], [700, 230], [1250, 500], [1780, 230], [2170, 470], [2120, 1160], [1650, 1130], [1200, 1290], [700, 1200]],
    boost: [{ u: 0.45, o: 0 }], oil: [], ramps: [0.25], blocks: [], boxes: [0.1, 0.65] },
  { id: 5, name: 'Grand Prix', icon: '🏁', blurb: 'The long one: jumps, oil, boosts and roadblocks.', theme: 'gp', grip: 1,
    pts: [[420, 230], [1200, 200], [2150, 290], [2200, 700], [2100, 1000], [2010, 1250], [1700, 1310], [1380, 1270], [1090, 1090], [800, 1270], [300, 1260], [230, 900], [250, 500]],
    boost: [{ u: 0.08, o: 0 }, { u: 0.55, o: 0.4 }], oil: [{ u: 0.32, o: -0.35, r: 26 }, { u: 0.78, o: 0.35, r: 26 }], ramps: [0.2, 0.66], blocks: [{ u: 0.45, amp: 0.65, period: 2800 }], boxes: [0.14, 0.5, 0.86] },
];
export const THEMES = {
  city: { ground: '#4d6b3c', ground2: '#47643a', dirt: '#8b7355', road: '#3b3f4a', line: '#f4f6ff', deco: 'building' },
  desert: { ground: '#d9b77a', ground2: '#d2ae70', dirt: '#b98c54', road: '#5a5148', line: '#ffe8b0', deco: 'cactus' },
  harbour: { ground: '#2f6f9e', ground2: '#2b6894', dirt: '#8a8f99', road: '#454a55', line: '#ffd23f', deco: 'crate' },
  neon: { ground: '#141833', ground2: '#121630', dirt: '#2b2550', road: '#22263f', line: '#ff6fa8', deco: 'neon' },
  snow: { ground: '#e8f0f8', ground2: '#e1eaf4', dirt: '#c7d4e2', road: '#6b7686', line: '#ffffff', deco: 'pine' },
  gp: { ground: '#3f7a3a', ground2: '#3b7336', dirt: '#a08a66', road: '#373a43', line: '#ffffff', deco: 'stand' },
};
// sample the closed spline every ~6 px: points, unit tangents, cumulative distance
export function buildTrack(id) {
  const t = TRACKS[id] || TRACKS[0], P = t.pts, n = P.length, raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    const seg = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), steps = Math.max(8, Math.ceil(seg / 6));
    for (let k = 0; k < steps; k++) {
      const s = k / steps, s2 = s * s, s3 = s2 * s;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * s + (2 * a - 5 * b + 4 * c - d) * s2 + (-a + 3 * b - 3 * c + d) * s3);
      raw.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  const N = raw.length, cum = new Float64Array(N + 1), tx = new Float64Array(N), ty = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const a = raw[i], b = raw[(i + 1) % N], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    cum[i + 1] = cum[i] + d; tx[i] = (b[0] - a[0]) / d; ty[i] = (b[1] - a[1]) / d;
  }
  const L = cum[N];
  const at = (u) => { const s = ((u % 1) + 1) % 1 * L; let lo = 0, hi = N; while (lo < hi - 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; } return lo; };
  const place = (u, o) => { const i = at(u); return { i, x: raw[i][0] - ty[i] * o * ROAD / 2, y: raw[i][1] + tx[i] * o * ROAD / 2, tx: tx[i], ty: ty[i] }; };
  const boxes = []; t.boxes.forEach((u) => [-0.55, 0, 0.55].forEach((o) => boxes.push({ k: boxes.length, u, ...place(u, o) })));
  return { ...t, theme: THEMES[t.theme], themeKey: t.theme, pts: raw, N, cum, tx, ty, L, at, place,
    boostPads: t.boost.map((b) => ({ ...b, ...place(b.u, b.o) })), oils: t.oil.map((b) => ({ ...b, ...place(b.u, b.o) })),
    rampList: t.ramps.map((u) => ({ u, s: u * L, ...place(u, 0) })), blockList: t.blocks.map((b) => ({ ...b, ...place(b.u, 0) })), boxes };
}
// nearest centreline sample (searching near a hint index when we have one), and the signed sideways distance
export function nearest(T, x, y, hint) {
  let best = -1, bd = Infinity;
  const scan = (from, to) => { for (let j = from; j <= to; j++) { const i = ((j % T.N) + T.N) % T.N, p = T.pts[i], d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < bd) { bd = d; best = i; } } };
  if (hint != null && hint >= 0) scan(hint - 60, hint + 60);
  if (hint == null || hint < 0 || bd > (ROAD + RUNOFF) ** 2) { best = -1; bd = Infinity; for (let i = 0; i < T.N; i += 2) { const p = T.pts[i], d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < bd) { bd = d; best = i; } } scan(best - 3, best + 3); }
  const p = T.pts[best], side = (x - p[0]) * -T.ty[best] + (y - p[1]) * T.tx[best];
  return { i: best, s: T.cum[best], d: side, dist: Math.sqrt(bd) };
}
// the position of a moving roadblock at a given time (the same on every device)
export function blockPos(T, b, now) { const k = Math.sin((now / b.period) * Math.PI * 2) * b.amp; return { x: b.x - b.ty * k * ROAD / 2, y: b.y + b.tx * k * ROAD / 2 }; }
