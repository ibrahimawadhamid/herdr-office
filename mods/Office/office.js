// The floor plan: rooms sized to the crew, desks, spots and walking routes, in world units
// (1 unit = 1 art pixel of the furniture). Positions of people are their feet (bottom centre).

export const K = {
  WALL_T: 12, WALL_S: 3, CORR: 22, SPINE: 30, SLOT_W: 40, SLOT_H: 38, WALK: 8, AISLE: 16, WALL_H: 20,
  CS: 1.6,          // people are drawn larger than the furniture grid, so they read first
};
const K3 = K;
/** The layout numbers of the flat 2D look (the 1.1.0 office); K above is the isometric 3D look. */
export const K2 = { WALL_T: 14, WALL_S: 3, CORR: 22, SPINE: 30, SLOT_W: 40, SLOT_H: 50, WALK: 14, AISLE: 16, CS: 1.4 };
const SPECIAL = ["lounge", "waiting"];
export const HOME_ROOM = {};

/**
 * The stage is drawn isometric (2:1): a world point (x, y) lands at screen ((x - y) u, (x + y) u / 2).
 * The floor plan then fills a diamond; this is the scale that makes the diamond and the wall height fit W x H.
 */
export function isoScale(W, H, ww, hh) {
  return Math.max(0.4, Math.min(4.6, Math.min(W / (ww + hh), H / ((ww + hh) / 2 + K.WALL_H))));
}
/** Offsets that centre the diamond below the headroom: the world's top corner (0, 0) is at (ox, oy). */
export function isoPlace(W, H, top, u, ww, hh) {
  const w = (ww + hh) * u, h = ((ww + hh) / 2 + K.WALL_H) * u;
  return { ox: (W - w) / 2 + hh * u, oy: top + K.WALL_H * u + Math.max(0, (H - h) / 2) };
}

/** Every way to cut `n` rooms (kept in order) into `rows` runs. */
function partitions(n, rows) {
  const out = [];
  const walk = (start, left, cuts) => {
    if (left === 1) { out.push([...cuts, n]); return; }
    for (let end = start + 1; end <= n - (left - 1); end++) walk(end, left - 1, [...cuts, end]);
  };
  walk(0, rows, []);
  return out;
}

/**
 * spec: { teams: [{ key, count }], idle, waiting, show: { waiting, command, integration } }.
 * W, H0: stage size in px. Rooms exist only for the teams present; desks only for the seats needed.
 */
export function buildOffice(W, H0, spec, look = "3d") {
  const flat = look === "2d";
  const K = flat ? K2 : K3;
  const TOP = 42;                 // headroom above the top wall for activity badges and bubbles
  const H = Math.max(60, H0 - TOP);
  const rooms = [];
  const seen = new Set();
  const desks = (key, need) => {
    if (seen.has(key)) return;
    seen.add(key);
    let seats = Math.max(2, need + 1);
    const cols = seats <= 4 ? seats : Math.ceil(seats / 2);
    const rows = Math.ceil(seats / cols);
    rooms.push({ key, kind: "desks", need, cols, rows, w: Math.max(104, cols * K.SLOT_W + K.AISLE + 2 * K.WALL_S + 6), h: K.WALL_T + K.WALK + rows * K.SLOT_H + 2 + K.WALL_S });
  };
  const count = Object.fromEntries(spec.teams.map((t) => [t.key, t.count]));
  // space mode: the people who wait for the owner stand in one room right at the front
  if (spec.show.waiting) rooms.push({ key: "waiting", kind: "waiting", need: spec.waiting ?? 0, w: 96 + Math.min(6, spec.waiting ?? 0) * 12, h: K.WALL_T + 62 });
  if (spec.show.command !== false) desks("command", count.command ?? 0);
  for (const t of spec.teams) {
    if (HOME_ROOM[t.key] === "research" || SPECIAL.includes(t.key)) continue;
    desks(t.key, t.count);
  }
  rooms.push({ key: "lounge", kind: "lounge", w: 132 + Math.min(4, Math.ceil(spec.idle / 2)) * 16, h: K.WALL_T + 84 });

  let best = null;
  for (let R = 1; R <= Math.min(rooms.length, 5); R++) {
    for (const cuts of partitions(rooms.length, R)) {
      const rows = cuts.map((end, i) => rooms.slice(i ? cuts[i - 1] : 0, end));
      const widths = rows.map((row) => row.reduce((a, r) => a + r.w, 0));
      const heights = rows.map((row) => Math.max(...row.map((r) => r.h)) + K.CORR);
      const ww = Math.max(...widths) + K.SPINE, hh = heights.reduce((a, b) => a + b, 0);
      const u = flat ? Math.min(W / ww, H / hh) : isoScale(W, H, ww, hh);
      const score = u * (1 - 0.3 * (Math.max(...widths) - Math.min(...widths)) / Math.max(...widths));
      if (!best || score > best.score) best = { score, u, rows, widths, heights, ww, hh };
    }
  }
  const widest = Math.max(...best.widths);
  let u, worldW, worldH, fullW, fy, fit;
  if (flat) {
    u = Math.max(0.4, Math.min(4.6, best.u));
    fullW = Math.min(W / u - K.SPINE, widest * 1.35);                 // rooms stretch a little to share one right edge
    fy = Math.max(1, Math.min(1.22, (H / u) / best.hh));
    worldW = fullW + K.SPINE; worldH = best.hh * fy;
    fit = { ox: Math.max(0, (W - worldW * u) / 2), oy: TOP + Math.max(0, (H - worldH * u) / 2) };
  } else {
    fullW = widest;                                                   // rooms stretch to share one right edge
    fy = 1;
    worldW = fullW + K.SPINE; worldH = best.hh * fy;
    u = isoScale(W, H, worldW, worldH);
    fit = isoPlace(W, H, TOP, u, worldW, worldH);
  }
  const office = {
    look, u, worldW, worldH, ox: fit.ox, oy: fit.oy,
    rooms: {}, list: [], corridors: [], spineX: fullW, sx: fullW + K.SPINE / 2,
    sig: `${look}:${Math.round(W)}x${Math.round(H0)}:${rooms.map((r) => `${r.key}${r.need ?? ""}`).join(",")}:${rooms.find((r) => r.key === "lounge").w}`,
  };
  let y = 0;
  best.rows.forEach((row, ri) => {
    const rh = (best.heights[ri] - K.CORR) * fy;
    const fx = fullW / best.widths[ri];
    let x = 0;
    office.corridors.push({ y: y + rh, cy: y + rh + K.CORR - 5 });
    for (const r of row) {
      const room = makeRoom(r, x, y, r.w * fx, rh, ri, K);
      room.cy = y + rh + K.CORR - 5;
      office.rooms[r.key] = room;
      office.list.push(room);
      x += r.w * fx;
    }
    y += rh + K.CORR;
  });
  office.entrance = { x: office.sx, y: K.WALL_T + 8, zone: "hall" };
  office.outside = { x: office.sx, y: K.WALL_T - 2, zone: "hall" };
  office.waitSpots = [];
  for (let i = 0; i < 6; i++) office.waitSpots.push({ x: office.sx + (i % 2 ? 5 : -5), y: 60 + i * 20, zone: "hall", face: "left" });
  return office;
}

function makeRoom(spec, x, y, w, h, row, K) {
  const r = {
    key: spec.key, kind: spec.kind, x, y, w, h, row, desks: [], spots: [], items: [], boards: [], bench: [],
    ix: x + K.WALL_S, iy: y + K.WALL_T, iw: w - 2 * K.WALL_S, ih: h - K.WALL_T - K.WALL_S, bottom: y + h,
  };
  r.door = { x: x + w / 2, w: 20 };
  const item = (s, ix, iy, iw, ih, layer = "under") => { const it = { s, x: ix, y: iy, w: iw, h: ih, layer }; r.items.push(it); return it; };
  const wallY = y + 1;
  if (r.kind === "desks") {
    const { cols, rows } = spec;
    const left = Math.ceil(cols / 2);
    const total = cols * K.SLOT_W + K.AISLE;
    const x0 = r.ix + (r.iw - total) / 2;
    r.aisleX = x0 + left * K.SLOT_W + K.AISLE / 2;
    r.door.x = r.aisleX;
    const y0 = r.iy + K.WALK + Math.max(0, (r.ih - K.WALK - rows * K.SLOT_H) / 3);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        r.desks.push({ x: x0 + i * K.SLOT_W + (i >= left ? K.AISLE : 0), y: y0 + j * K.SLOT_H, col: i, row: j, i: r.desks.length });
      }
    }
    for (const d of r.desks) d.variant = (Math.abs(Math.round(d.x * 7 + d.y * 13)) + r.key.length) % 4;
    let board = "whiteboard", bw = 30, wall = true;
    const bx = x + w - K.WALL_S - bw - 4;
    if (wall) {
      item(board, bx, wallY, bw, 12);
      r.boards.push({ x: bx + bw / 2, y: r.iy + K.WALK - 1, face: "up" }, { x: bx + bw / 2 - 20, y: r.iy + K.WALK - 1, face: "right" });
    }
    if (x0 - r.ix > 15) item("plant", r.ix + 2, r.bottom - K.WALL_S - 19, 12, 18);
  }
  else if (r.kind === "waiting") {
    const n = Math.max(4, spec.need + 1);
    const per = Math.max(1, Math.floor((r.iw - 16) / 24));
    for (let i = 0; i < n; i++) r.spots.push({ x: r.ix + 16 + (i % per) * 24, y: r.iy + 40 + Math.floor(i / per) * 22, face: "down" });
    item("waitbench", x + w / 2 - 13, r.iy + 1, 26, 9);
  }
  else {
    const sofa = { x: r.ix + 4, y: r.iy + 6 };
    item("sofa", sofa.x, sofa.y, 36, 16);
    item("coffee-table", sofa.x + 10, sofa.y + 34, 16, 10);
    const cxr = x + w - K.WALL_S;
    item("vending", cxr - 16, r.iy - 13, 14, 20);
    item("cooler", cxr - 27, r.iy - 11, 8, 18);
    const counter = { x: Math.max(sofa.x + 44, cxr - 66), y: r.iy - 7 };
    item("counter", counter.x, counter.y, 30, 14);
    r.steam = { x: counter.x + 5, y: counter.y - 2 };
    r.spots.push({ x: sofa.x + 10, y: sofa.y + 27, face: "down", pose: "sofa" }, { x: sofa.x + 27, y: sofa.y + 27, face: "down", pose: "sofa" });
    r.spots.push({ x: counter.x + 7, y: r.iy + 40, face: "up", pose: "coffee" }, { x: cxr - 12, y: r.iy + 42, face: "up", pose: "coffee" });
    const faces = ["down", "left", "right", "down"];
    for (let yy = r.iy + 62, j = 0; yy <= r.bottom - 5; yy += 24, j++) {
      for (let xx = sofa.x + 52 + (j % 2) * 10, k = 0; xx <= cxr - 12; xx += 28, k++) r.spots.push({ x: xx, y: yy, face: faces[(k + j) % 4] });
    }
    if (r.iw > 190) item("plant", cxr - 44, r.bottom - K.WALL_S - 19, 12, 18);
  }
  r.doorIn = { x: r.door.x, y: r.bottom - 4 };
  return r;
}

export const deskAt = (d) => ({ x: d.x + 6, y: d.y });                // the desk's footprint corner (28 wide, 14 deep); the flat desk is 28x16
export const seatOf = (d, look = "3d") => ({ x: d.x + 20, y: d.y + (look === "2d" ? 46 : 25) });
export const visitOf = (d, look = "3d") => ({ x: d.x + 37, y: d.y + (look === "2d" ? 49 : 27) });

/** Waypoints from one place to another: through doors, along corridors and the spine. */
export function route(office, from, to) {
  const pts = [];
  const push = (x, y, zone) => {
    const last = pts.length ? pts[pts.length - 1] : from;
    if (Math.hypot(last.x - x, last.y - y) > 0.6) pts.push({ x, y, zone });
    else if (pts.length) pts[pts.length - 1].zone = zone;
  };
  const A = office.rooms[from.zone], B = office.rooms[to.zone];
  if (A && A === B) {
    if (A.aisleX != null && Math.abs(from.x - to.x) > 24 && Math.abs(from.y - to.y) > 6) {
      push(A.aisleX, from.y, A.key);
      push(A.aisleX, to.y, A.key);
    }
    push(to.x, to.y, to.zone);
    return pts;
  }
  let cur;
  if (A) {
    if (A.aisleX != null) push(A.aisleX, from.y, A.key);
    push(A.door.x, A.doorIn.y, A.key);
    push(A.door.x, A.cy, "hall");
    cur = { x: A.door.x, y: A.cy };
  } else {
    cur = { x: from.x, y: from.y };
    if (Math.abs(cur.x - office.sx) > 9) {
      let best = office.corridors[0].cy;
      for (const c of office.corridors) if (Math.abs(c.cy - cur.y) < Math.abs(best - cur.y)) best = c.cy;
      push(cur.x, best, "hall");
      cur.y = best;
    }
  }
  const target = B ? { x: B.door.x, y: B.cy } : { x: to.x, y: to.y };
  const onSpine = (p) => Math.abs(p.x - office.sx) <= 9;
  if (Math.abs(cur.y - target.y) > 1 || !B) {
    if (!onSpine(cur)) push(office.sx, cur.y, "hall");
    if (B || !onSpine(target)) push(office.sx, target.y, "hall");
  }
  push(target.x, target.y, "hall");
  if (B) {
    push(B.door.x, B.doorIn.y, B.key);
    if (B.aisleX != null && Math.abs(to.x - B.aisleX) > 1) push(B.aisleX, to.y, B.key);
    push(to.x, to.y, B.key);
  }
  return pts;
}
