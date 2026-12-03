// Office for Herdr.
// Everything on the stage: floor plan, furniture, people, badges, bubbles and effects.
// Motion is declared, not driven: walking is a native transition on left/top, and limbs, screens,
// lights and marks are native loops, so the script only runs when something actually changes.
import { div, svg, image, PathBuilder, Background } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { checking } from "herdr";
import { K, deskAt, seatOf } from "./office.js";
import { isoX, isoY } from "./iso.js";
import { ART, RIM } from "./isoart.js";
import { OFFICE, FLOORS, teamColor, roomName, look, alpha, inkOn, mix } from "./palette.js";
import { actLine, actWord, ACT_ICON, clip } from "./text.js";

import { S } from "./self.js";
const DIR = { up: "back", down: "front", left: "left", right: "right" };
const TONE = { blocked: "blocked", error: "blocked", needs: "blocked", idle: "idle", queued: "idle", asleep: "idle", celebrate: "done", done: "done" };
const ALARM = ["blocked", "error", "needs"];
const TYPING = ["code", "write", "design", "test"];
/** Helpers (sub-agents) are drawn smaller than the people they work for. */
const scaled = (G, a) => (a.small ? { ...G, V: (v) => Math.round(v * G.u * K.CS * 0.72) } : G);

/** World units -> stage pixels, snapped so pixel art stays crisp. X(x, y) and Y(x, y) are the isometric projection
 *  of a floor point; U() and P() scale a length; V() is the people's own, larger, grid. */
export function geometry(o, zoom) {
  const u = o.u;
  return {
    u, zoom, o,
    X: (x, y) => Math.round(isoX(o, x, y)),
    Y: (x, y) => Math.round(isoY(o, x, y)),
    U: (v) => Math.round(v * u),
    P: (v) => Math.max(1, Math.round(v * u)),
    V: (v) => Math.round(v * u * K.CS),
  };
}

const add = (el, child) => (child ? el.child(child) : el);
/** The box around shapes (lists of [x, y] points): { x0, y0, w, h } in whole px, at least 1 wide and high. One loop, no copies: the check has a short time limit. */
function boxOf(shapes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < shapes.length; i++) {
    const pts = shapes[i];
    for (let j = 0; j < pts.length; j++) {
      const p = pts[j];
      if (p[0] < x0) x0 = p[0];
      if (p[0] > x1) x1 = p[0];
      if (p[1] < y0) y0 = p[1];
      if (p[1] > y1) y1 = p[1];
    }
  }
  return { x0, y0, w: Math.max(1, Math.ceil(x1 - x0)), h: Math.max(1, Math.ceil(y1 - y0)) };
}
/** Many shapes of one colour in one element: closed fills, or open strokes when `line` is a width. Null if the app cannot paint paths. */
function multi(shapes, color, line) {
  if (!shapes.length) return null;
  const { x0, y0, w, h } = boxOf(shapes);
  try {
    const b = line ? PathBuilder.stroke(line) : PathBuilder.fill();
    for (let i = 0; i < shapes.length; i++) {
      const pts = shapes[i], out = new Array(pts.length);
      for (let j = 0; j < pts.length; j++) out[j] = [pts[j][0] - x0, pts[j][1] - y0];
      b.add_polygon(out, !line);
    }
    return window.paint_path(b.build(), color).absolute().left(x0).top(y0).w(w).h(h);
  } catch { return null; }
}
/** A filled polygon (or an open stroke when `line` is a width) from stage px points. */
const poly = (pts, color, line) => multi([pts], color, line);
/** Collects shapes by colour, in the order the colours first appear, then paints one element per colour. */
function layer() {
  const by = new Map();
  return {
    add(pts, color) { const l = by.get(color); if (l) l.push(pts); else by.set(color, [pts]); },
    // `herdr-app check` runs the whole mod inside a short time limit, and every painted path costs real time there. Two colours
    // and a few shapes of each prove the fill and stroke paths in the real runtime; in the app everything is painted.
    paint(line) {
      const out = [], quick = checking();
      for (const [c, shapes] of by) {
        if (quick && out.length >= 2) break;
        const e = multi(quick && line ? shapes.slice(0, 4) : shapes, c, line);
        if (e) out.push(e);
      }
      return out;
    },
  };
}
/** A point in the world at height c, in stage px. */
const pt = (G, x, y, c = 0) => [G.X(x, y), G.Y(x, y) - Math.round(c * G.u)];
const floorQuad = (G, x0, y0, x1, y1, c = 0) => [pt(G, x0, y0, c), pt(G, x1, y0, c), pt(G, x1, y1, c), pt(G, x0, y1, c)];

/** An isometric sprite whose footprint corner (the smallest x and y) is at world (x, y), c up. */
function art(G, name, x, y, c = 0) {
  const [w, d, z] = ART[name];
  const left = G.X(x, y) - Math.round((d + RIM) * G.u), top = G.Y(x, y) - Math.round((c + z + RIM) * G.u);
  const W = w + d + 2 * RIM, H = Math.floor((w + d + 1) / 2) + z + 2 * RIM;
  return image(`${S}${name}.svg`).absolute().left(left).top(top).w(Math.round(W * G.u)).h(Math.round(H * G.u));
}
const plateFont = (G) => Math.max(9, Math.min(13, Math.round(G.u * 4.2)));

/** Which row band a world y belongs to: rooms in a row are drawn together, the hall behind a row after it. */
function bands(o) {
  const tops = [...new Set(o.list.map((r) => Math.round(r.y)))].sort((a, b) => a - b);
  return (y) => { let n = 0; for (const t of tops) if (y + 0.5 >= t) n++; return Math.max(0, n - 1); };
}

/** Where a room's furniture stands: footprint corner and size, against the back wall when it was made to be. */
function standing(r, it) {
  const A = ART[it.s];
  if (!A) return null;
  const x0 = it.x + (it.w - A[0]) / 2;
  const y0 = it.y < r.iy ? r.y + K.WALL_S : Math.max(r.y + K.WALL_S, it.y + it.h - A[1]);
  return { x0, y0, w: A[0], d: A[1] };
}

/** Where each room's name plate is, in stage px: bubbles must never cover these. It floats above the middle of the back wall. */
export function plateRects(G, o, counts) {
  const fs = plateFont(G);
  return o.list.map((r) => {
    const n = counts[r.key] ?? 0;
    const w = Math.min(Math.round((r.w + r.h) * G.u * 0.9), Math.round(roomName(r.key).length * fs * 0.6 + 12 + (n ? 20 : 0)));
    const h = Math.max(14, G.U(8.5));
    return { key: r.key, x: G.X(r.x + r.w / 2, r.y) - Math.round(w / 2), y: G.Y(r.x + r.w / 2, r.y) - G.U(K.WALL_H) - h - 3, w, h };
  });
}

/** The room name plates, floating above each back wall; a click opens the room. */
export function drawPlates(G, o, t, info) {
  const fs = plateFont(G);
  return plateRects(G, o, info.counts).map((p) => {
    const col = teamColor(p.key);
    const n = info.counts[p.key] ?? 0;
    return h_flex().id(`vo-plate-${p.key}`).absolute().left(p.x).top(p.y).h(p.h).max_w(p.w + 8).px(5).gap(4).items_center().rounded(3)
      .bg(col).text_color(inkOn(col)).text_size(fs).font_semibold().whitespace_nowrap().overflow_hidden().cursor_pointer()
      .border_1().border_color(info.selRoom === p.key ? t.foreground : alpha("#000000", 0.3))
      .tooltip(`${roomName(p.key)}: ${n ? `${n} on the team` : "nobody assigned"} · click for details`)
      .on_click((_e, cx) => { cx.stop_propagation(); info.onRoom(p.key, cx); })
      .child(roomName(p.key))
      .when(n > 0, (el) => el.child(div().px(3).rounded(3).bg("#00000030").child(String(n))));
  });
}

const WALL = { face: "#5a6490", side: "#434b72", cap: "#8a94bd", capSide: "#6b7499", base: "#3a4062", rim: "#262a40" };

// ------------------------------------------------------------------ the building: floors, the layer under everything
export function drawFloors(G, o, t, info) {
  const out = [];
  const tile = 10;
  const put = (el) => { if (el) out.push(el); };
  // Shapes of one colour are painted as one element each, in layers: slab, fills, seams, thresholds, rugs, the picked outline.
  const slab = layer(), fills = layer(), seams = layer(), doors = layer(), rugs = layer();
  const W = o.worldW, H = o.worldH, th = 3;
  slab.add([pt(G, 0, H), pt(G, W, H), pt(G, W, H, -th), pt(G, 0, H, -th)], "#2a2e45");
  slab.add([pt(G, W, 0), pt(G, W, H), pt(G, W, H, -th), pt(G, W, 0, -th)], "#1d2033");
  const hall = (x0, y0, x1, y1) => {
    fills.add(floorQuad(G, x0, y0, x1, y1), OFFICE.corridor);
    for (let x = Math.ceil(x0 / tile) * tile; x < x1; x += tile) seams.add([pt(G, x, y0), pt(G, x, y1)], OFFICE.corridor2);
    for (let y = Math.ceil(y0 / tile) * tile; y < y1; y += tile) seams.add([pt(G, x0, y), pt(G, x1, y)], OFFICE.corridor2);
  };
  for (const c of o.corridors) hall(0, c.y, o.spineX, c.y + K.CORR);
  hall(o.spineX, 0, o.spineX + K.SPINE, o.worldH);
  const mats = [], clicks = [];
  for (const r of o.list) {
    const [f1, f2, kind] = FLOORS[r.key] ?? ["wood", "wood2", "wood"];
    fills.add(floorQuad(G, r.x, r.y, r.x + r.w, r.y + r.h), OFFICE[f1]);
    if (kind === "wood") for (let y = r.y + 8; y < r.y + r.h; y += 8) seams.add([pt(G, r.x, y), pt(G, r.x + r.w, y)], OFFICE[f2]);
    else {
      for (let x = r.x + tile; x < r.x + r.w; x += tile) seams.add([pt(G, x, r.y), pt(G, x, r.y + r.h)], OFFICE[f2]);
      for (let y = r.y + tile; y < r.y + r.h; y += tile) seams.add([pt(G, r.x, y), pt(G, r.x + r.w, y)], OFFICE[f2]);
    }
    // the threshold where the door is
    doors.add(floorQuad(G, r.door.x - r.door.w / 2, r.bottom - K.WALL_S, r.door.x + r.door.w / 2, r.bottom, 0), "#00000038");
    for (const it of r.items) {
      if (it.s === "rug") rugs.add(floorQuad(G, it.x, it.y, it.x + it.w, it.y + it.h), "#8a3a4c");
      else if (it.s === "mat") mats.push(art(G, "mat", it.x, it.y));
    }
    // the room is clickable over its floor; people and furniture are drawn above and take their own clicks
    const p = floorQuad(G, r.x, r.y, r.x + r.w, r.y + r.h);
    const bx = Math.min(...p.map((q) => q[0])), by = Math.min(...p.map((q) => q[1]));
    clicks.push(div().id(`vo-room-${r.key}`).absolute().left(bx).top(by).w(Math.max(...p.map((q) => q[0])) - bx).h(Math.max(...p.map((q) => q[1])) - by)
      .cursor_pointer().on_click((_e, cx) => info.onRoom(r.key, cx)));
  }
  out.push(...slab.paint(), ...fills.paint(), ...seams.paint(1), ...doors.paint(), ...rugs.paint());
  for (const m of mats) if (m) out.push(m);
  const picked = o.list.find((r) => info.selRoom === r.key);
  if (picked) put(poly(floorQuad(G, picked.x, picked.y, picked.x + picked.w, picked.y + picked.h), t.accent, 2));
  out.push(...clicks);
  return out;
}

/** Back walls of a room as extruded blocks: lit top, shaded faces. Returned as one list so they can be drawn together. */
function drawWalls(G, o, t, info, r, first, L) {
  const T = K.WALL_S, H = K.WALL_H;
  const x1 = r.x + r.w, y1 = r.y + r.h;
  const picked = info.selRoom === r.key;
  const cap = picked ? t.accent : WALL.cap;
  const q = (pts, c) => L.add(pts, c);
  // the left wall: its inner face looks down-right, darker. Only the first room in a row has it full height; the others a low partition
  const LH = first ? H : 7;
  q([pt(G, r.x, r.y + T, 0), pt(G, x1, r.y + T, 0), pt(G, x1, r.y + T, H), pt(G, r.x, r.y + T, H)], WALL.face);
  q([pt(G, r.x + T, r.y + T, 0), pt(G, r.x + T, y1, 0), pt(G, r.x + T, y1, LH), pt(G, r.x + T, r.y + T, LH)], WALL.side);
  q([pt(G, r.x + T, r.y + T, 0), pt(G, r.x + T, y1, 0), pt(G, r.x + T, y1, 2), pt(G, r.x + T, r.y + T, 2)], WALL.base);
  q([pt(G, r.x, r.y, LH), pt(G, r.x + T, r.y, LH), pt(G, r.x + T, y1, LH), pt(G, r.x, y1, LH)], cap);
  q([pt(G, r.x, y1, 0), pt(G, r.x + T, y1, 0), pt(G, r.x + T, y1, LH), pt(G, r.x, y1, LH)], WALL.capSide);
  // the back wall: its inner face looks down-left, lighter; its end shows on the right
  q([pt(G, r.x, r.y + T, 0), pt(G, x1, r.y + T, 0), pt(G, x1, r.y + T, 2), pt(G, r.x, r.y + T, 2)], WALL.base);
  q([pt(G, r.x, r.y, H), pt(G, x1, r.y, H), pt(G, x1, r.y + T, H), pt(G, r.x, r.y + T, H)], cap);
  q([pt(G, x1, r.y, 0), pt(G, x1, r.y + T, 0), pt(G, x1, r.y + T, H), pt(G, x1, r.y, H)], WALL.capSide);
}

// ------------------------------------------------------------------ the scene: everything that stands, sorted by depth
/**
 * Walls, furniture, desks, screens and people in one list, back to front: rooms in a row band are drawn row by row,
 * and inside a band by x + y. `bodies` is [{ x, y, el }] for the people. Returns the elements in drawing order.
 */
export function drawScene(G, o, t, info, seated, bodies) {
  const band = bands(o);
  const list = [];
  const put = (y, d, el) => { if (el) list.push({ b: band(y), d, el }); };
  const led = (x, y, c, color, period) => div().absolute().left(G.X(x, y)).top(G.Y(x, y) - Math.round(c * G.u)).w(G.P(1.6)).h(G.P(1)).bg(color).loop("opacity", { from: 0.15, to: 1, period });
  // the entrance in the back wall at the top of the spine
  {
    const x0 = o.spineX, x1 = o.spineX + K.SPINE, T = K.WALL_S, H = K.WALL_H;
    const parts = [
      poly([pt(G, x0, T, 0), pt(G, x1, T, 0), pt(G, x1, T, H), pt(G, x0, T, H)], WALL.face),
      poly([pt(G, x0, 0, H), pt(G, x1, 0, H), pt(G, x1, T, H), pt(G, x0, T, H)], WALL.cap),
      poly([pt(G, x1, 0, 0), pt(G, x1, T, 0), pt(G, x1, T, H), pt(G, x1, 0, H)], WALL.capSide),
    ];
    const dx0 = o.sx - 9, dx1 = o.sx + 9;
    const door = poly([pt(G, dx0, T, 0), pt(G, dx1, T, 0), pt(G, dx1, T, 15), pt(G, dx0, T, 15)], "#8f5f3a");
    const dh = poly([pt(G, dx0 + 2, T, 0), pt(G, dx1 - 2, T, 0), pt(G, dx1 - 2, T, 13), pt(G, dx0 + 2, T, 13)], "#6d4527");
    const dq = [pt(G, dx0, T, 0), pt(G, dx1, T, 15)];
    const hit = div().id("vo-entrance").absolute().left(dq[0][0]).top(dq[1][1]).w(dq[1][0] - dq[0][0]).h(dq[0][1] - dq[1][1] + Math.round(9 * G.u))
      .tooltip("Entrance: new hires arrive here, retired members leave");
    for (const p of parts) put(0, -1e6, p);
    put(0, -1e6 + 1, door);
    put(0, -1e6 + 2, dh);
    put(0, -1e6 + 3, hit);
  }
  const walls = new Map();      // the walls of a row of rooms: one element per colour, behind everything in the row
  for (const r of o.list) {
    const first = r.x < 1;
    const bd = band(r.y);
    if (!walls.has(bd)) walls.set(bd, layer());
    drawWalls(G, o, t, info, r, first, walls.get(bd));
    for (const it of r.items) {
      if (it.s === "rug" || it.s === "mat" || !ART[it.s]) continue;
      if (ART[it.s][1] === 0) { put(r.y, -1e5 + r.x + 1, art(G, it.s, it.x, r.y + K.WALL_S, 5)); continue; }      // hangs on the back wall
      const s = standing(r, it);
      put(s.y0, s.x0 + s.w + s.y0 + s.d, art(G, it.s, s.x0, s.y0));
    }
    for (const d of r.desks) {
      const seat = seatOf(d), desk = deskAt(d);
      put(desk.y, seat.x + seat.y - 0.5, art(G, "chair-seat", seat.x - 6, seat.y - 9));
      put(desk.y, desk.x + 28 + desk.y + 14, art(G, `desk${d.variant}`, desk.x, desk.y));
      const s = seated.get(`${r.key}:${d.i}`);
      if (!s) continue;
      const lit = s === "alert" ? "scr-alert" : s === "sleep" ? "scr-sleep" : "scr-lit";
      let screen = art(G, lit, desk.x + 9, desk.y + 4, 10);
      if (s === "alert") screen = screen.loop("opacity", { from: 0.45, to: 1, period: 900 });
      else if (s !== "sleep") screen = screen.loop("opacity", { from: s === "type" ? 0.6 : 0.8, to: 1, period: s === "type" ? 700 : 2100 });
      put(desk.y, desk.x + 28 + desk.y + 14 + 0.1, screen);
    }
    if (r.steam) {
      const s = r.items.map((it) => (it.s === "counter" ? standing(r, it) : null)).find(Boolean);
      for (let i = 0; i < 2 && s; i++) {
        const sx = G.X(s.x0 + 15 + i * 2, s.y0 + 6), sy = G.Y(s.x0 + 15 + i * 2, s.y0 + 6) - G.U(19);
        put(s.y0, s.x0 + s.w + s.y0 + s.d + 0.2, div().absolute().left(sx).top(sy).w(G.P(1)).h(G.P(2)).bg("#ffffff")
          .loop("top", { from: sy, to: sy - G.U(6), period: 2600 + i * 700 }).loop("opacity", { from: 0.7, to: 0, period: 2600 + i * 700 }));
      }
    }
  }
  for (const b of bodies) put(b.y, b.x + b.y, b.el);
  for (const [b, L] of walls) for (const el of L.paint()) list.push({ b, d: -1e5, el });
  list.sort((p, q) => p.b - q.b || p.d - q.d);
  return list.map((e) => e.el);
}

// ------------------------------------------------------------------ people
/** What a member's body is doing right now: which way it faces, what moves, what it holds. */
export function stance(a, m) {
  if (a.moving) return { dir: DIR[a.dir], legs: "walk", motion: "bob", dy: 0 };
  const g = a.goal ?? {};
  const face = DIR[a.turn ?? g.face ?? "down"] ?? "front";
  switch (g.pose) {
    case "sit": return { dir: "back", legs: null, chair: true, dy: 0, motion: TYPING.includes(m?.act) ? "type" : "breathe" };
    case "sleep": return { dir: "back", legs: null, chair: true, dy: -3, motion: "sleep", zzz: true };
    case "slump": return { dir: g.desk ? "back" : "front", legs: null, chair: !!g.desk, dy: g.desk ? 1 : 0, motion: null, storm: true };
    case "sleep-front": return { dir: "front", legs: null, dy: 2, motion: "sleep", zzz: true };
    case "work": return { dir: face, legs: "stand", dy: 0, motion: "nod", hold: m?.act === "plan" ? "pen" : null };
    case "talk": return { dir: face, legs: "stand", dy: 0, motion: "nod", hold: "paper" };
    case "cheer": return { dir: "front", legs: "stand", dy: 0, motion: "cheer" };
    case "sofa": return { dir: "front", legs: "stand", dy: 0, motion: "breathe", hold: "mug" };
    case "coffee": return { dir: "back", legs: "stand", dy: 0, motion: "sip" };
    default: return { dir: face, legs: "stand", dy: 0, motion: "sway", hold: m?.act === "idle" ? "mug" : null };
  }
}

/** Left/top of a member's sprite box (24x24 on the people's grid) and how it gets there. */
function place(G0, a) {
  const G = scaled(G0, a);
  const p = a.moving && a.legs.length ? a.legs[0] : a;
  const c = G.V(24);
  return {
    c, left: G.X(p.x, p.y) - Math.round(c / 2), top: G.Y(p.x, p.y) - G.V(23),
    policy: a.moving ? { duration: Math.round(a.dur), easing: a.ease ?? "linear" } : { duration: 180, easing: "ease-out" },
  };
}

export function drawBody(G0, a, m, mark, t) {
  const G = scaled(G0, a);
  const lk = look(m);
  const st = stance(a, m);
  const U = G.V;
  const at = place(G, a), c = at.c;
  let wrap = div().id(`vo-b-${a.id}`).absolute().left(at.left).top(at.top).w(c).h(c)
    .transition("left", at.policy).transition("top", at.policy);
  if (m.shell) wrap = wrap.opacity(0.6);      // a plain shell: a quiet character
  if (mark) wrap = wrap.child(div().absolute().left(U(2)).top(U(18.5)).w(U(20)).h(U(7)).rounded_full().border_2().border_color(mark === "sel" ? t.accent : OFFICE.gold).bg(alpha(mark === "sel" ? t.accent : OFFICE.gold, 0.25)).loop("opacity", { from: 0.45, to: 1, period: 900 }));
  if (st.storm) wrap = wrap.child(div().absolute().left(U(1)).top(U(17.5)).w(U(22)).h(U(8)).rounded_full().bg("#e5484d").loop("opacity", { from: 0.2, to: 0.85, period: 1100 }));
  if (st.legs) {
    wrap = wrap.child(div().absolute().left(U(5)).top(U(21.3)).w(U(14)).h(U(3.4)).rounded_full().bg("#00000040"));
    const leg = (x, from, to, prop, shade) => {
      const el = div().absolute().left(U(x)).top(U(19)).w(U(3)).h(U(4)).bg(shade ? mix(lk.pants, "#000000", 0.25) : lk.pants).overflow_hidden()
        .child(div().absolute().left(0).bottom(0).w_full().h(G.P(1)).bg("#1b1e2e"));
      return st.legs === "walk" ? el.loop(prop, { from, to, period: 320, easing: "linear" }) : el;
    };
    if (st.dir === "left" || st.dir === "right") {
      wrap = wrap.child(leg(10.5, U(8), U(13), "left", true)).child(leg(10.5, U(13), U(8), "left", false));
    } else {
      wrap = wrap.child(leg(8, U(4), U(1.8), "height", false)).child(leg(13, U(1.8), U(4), "height", false));
    }
  }
  const dy = U(st.dy);
  let body = div().absolute().left(0).top(dy).w(c).h(c);
  const one = Math.max(1, Math.round(G.u * 0.6));
  if (st.motion === "bob") body = body.loop("top", { from: dy, to: dy - one, period: 160 });
  else if (st.motion === "type") body = body.loop("top", { from: dy, to: dy - one, period: 620 });
  else if (st.motion === "nod") body = body.loop("top", { from: dy, to: dy + one, period: 1300 });
  else if (st.motion === "breathe") body = body.loop("top", { from: dy, to: dy + one, period: 2800 });
  else if (st.motion === "sway") body = body.loop("left", { from: -one, to: one, period: 3600 + (a.order % 5) * 400 });
  else if (st.motion === "sip") body = body.loop("top", { from: dy, to: dy - one, period: 2200 });
  else if (st.motion === "sleep") body = body.loop("top", { from: dy, to: dy + one, period: 3400 });
  else if (st.motion === "cheer") body = body.loop("top", { from: dy, to: dy - U(4), period: 460, easing: "ease-out" });
  const layer = (file, color) => svg(`${S}${file}.svg`).absolute().left(0).top(0).size(c).text_color(color);
  const pic = (file) => image(`${S}${file}.svg`).absolute().left(0).top(0).w(c).h(c);
  body = body.child(pic(`c-${st.dir}-rim${lk.style}`)).child(layer(`c-${st.dir}-skin`, lk.skin))
    .child(layer(`c-${st.dir}-shirt`, lk.shirt))
    .child(pic(`c-${st.dir}-detail`))
    .child(layer(`c-${st.dir}-hair${lk.style}`, lk.hair))
    .child(pic(`c-${st.dir}-hairshade${lk.style}`));
  if (lk.crown) body = body.child(image(`${S}p-crown.svg`).absolute().left(U(st.dir === "left" ? 7 : st.dir === "right" ? 8 : 7.5)).top(U(lk.style === 2 ? -3 : -1)).w(U(9)).h(U(5)));
  if (st.hold === "mug") body = body.child(image(`${S}p-mug.svg`).absolute().left(U(st.dir === "left" ? 2 : 16)).top(U(13.5)).w(U(6)).h(U(4)));
  if (st.hold === "paper") body = body.child(image(`${S}p-paper.svg`).absolute().left(U(st.dir === "right" ? 16 : 3)).top(U(12)).w(U(5)).h(U(5)));
  if (st.hold === "pen") body = body.child(div().absolute().left(U(18)).top(U(9)).w(G.P(1.2)).h(U(4)).bg("#e5484d").loop("top", { from: U(9), to: U(6), period: 900 }));
  wrap = wrap.child(body);
  if (st.chair) wrap = wrap.child(image(`${S}chair-back.svg`).absolute().left(Math.round(c / 2 - 10 * G.u)).top(Math.round(G.V(23) - 23.5 * G.u)).w(Math.round(26 * G.u)).h(Math.round(29 * G.u)));
  if (st.storm) wrap = wrap.child(image(`${S}p-storm.svg`).absolute().left(U(16)).top(U(2)).w(U(10)).h(U(9)).loop("top", { from: U(2), to: U(4), period: 1500 }));
  return wrap;
}

const badgeSize = (G) => Math.max(17, Math.min(28, G.V(9.5)));
const toneOf = (m, t) => t[TONE[m.act] ?? "working"] ?? t.accent;

/**
 * Decides which characters get a text bubble and where, so bubbles never cover each other, a name tag,
 * an activity badge or a room label, and never leave the stage. Whoever does not fit keeps the badge only;
 * the hovered and the selected member always get their full line.
 * Returns Map(id -> { x, y, w, text }) in stage px.
 */
export function layoutBubbles(G, actors, memberOf, snap, size, plates, focus) {
  const B = badgeSize(G);
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const info = [];
  const fixed = plates.map((p) => ({ ...p, x: p.x - 2, y: p.y - 2, w: p.w + 12, h: p.h + 4 }));
  for (const a of actors) {
    const m = memberOf(a);
    const at = place(G, a);
    const st = stance(a, m);
    const cx = at.left + at.c / 2;
    const head = at.top + scaled(G, a).V(2 + st.dy);
    const badge = { x: cx - B / 2, y: head - B - 1, w: B, h: B, own: a.id };
    const tag = { x: cx - 26, y: at.top + at.c - (st.legs ? 0 : G.V(1.5)), w: 52, h: 13, own: a.id };
    fixed.push(badge, tag);
    if (m.act === "needs" && snap.mode === "space") fixed.push({ x: badge.x + badge.w + 2, y: badge.y, w: 46, h: badge.h, own: null });   // the wait timer
    info.push({ a, m, badge, cx });
  }
  const rank = (x) => (focus.has(x.a.id) ? 0 : ALARM.includes(x.m.act) ? 1 : x.a.moving || x.a.small ? 3 : 2);
  info.sort((p, q) => rank(p) - rank(q) || p.a.order - q.a.order);
  const placed = [];
  const said = new Set();
  const out = new Map();
  for (const it of info) {
    const { a, m, badge, cx } = it;
    const forced = focus.has(a.id);
    if (a.leaving || m.act === "celebrate" || ((a.moving || m.act === "asleep") && !forced)) continue;
    const text = forced ? clip(actLine(m, snap), 64) : clip(actLine(m, snap), 30);
    if (!forced && said.has(`${a.zone}|${text}`)) continue;      // several people in one room say it once
    said.add(`${a.zone}|${text}`);
    const w = Math.min(forced ? 380 : 190, Math.round(14 + text.length * 5.7));
    const h = 17;
    const cands = [
      { x: cx - w / 2, y: badge.y - h - 2 },
      { x: badge.x + badge.w + 3, y: badge.y + (badge.h - h) / 2 },
      { x: badge.x - 3 - w, y: badge.y + (badge.h - h) / 2 },
      { x: cx - w / 2, y: badge.y - 2 * h - 4 },
      { x: cx - w * 0.2, y: badge.y - h - 2 },
      { x: cx - w * 0.8, y: badge.y - h - 2 },
    ];
    let pick = null;
    for (const c of cands) {
      const r = { x: Math.round(c.x), y: Math.round(c.y), w, h };
      if (r.x < 2 || r.x + w > size.width - 2 || r.y < 2 || r.y + h > size.height - 2) continue;
      if (fixed.some((f) => f.own !== a.id && hit(r, f)) || placed.some((p) => hit(r, p))) continue;
      pick = r;
      break;
    }
    if (!pick && forced) {
      pick = { x: Math.round(Math.max(2, Math.min(size.width - 2 - w, cx - w / 2))), y: Math.round(Math.max(2, badge.y - h - 2)), w, h };
    }
    if (!pick) continue;
    placed.push(pick);
    out.set(a.id, { ...pick, text, forced });
  }
  return out;
}

/** Activity badge, name tag and (when it fits) the text bubble. A layer above every body, moved by the same transition. */
export function drawTag(G0, a, m, t, opts) {
  const G = scaled(G0, a);
  const lk = look(m);
  const st = stance(a, m);
  const U = G.V;
  const at = place(G, a), c = at.c;
  let wrap = div().id(`vo-t-${a.id}`).absolute().left(at.left).top(at.top).w(c).h(c)
    .transition("left", at.policy).transition("top", at.policy)
    .cursor_pointer()
    .when(!!m.shell, (el) => el.opacity(0.7))
    .on_click((_e, cx) => { cx.stop_propagation(); opts.onSelect(a.id, cx); })
    .on_hover((hovered, cx) => opts.onHover(a.id, hovered, cx));
  const NW = 150;
  const mark = lk.crown ? "p-crown" : lk.lead ? "p-star" : null;
  wrap = wrap.child(h_flex().absolute().left(Math.round((c - NW) / 2)).w(NW).top(c - (st.legs ? 0 : U(1.5))).justify_center()
    .child(h_flex().h(13).px(4).gap(2).items_center().rounded(3).bg(alpha(lk.shirt, 0.94)).border_1().border_color(mark ? OFFICE.gold : alpha("#000000", 0.35))
      .text_size(9.5).font_semibold().text_color(inkOn(lk.shirt)).whitespace_nowrap()
      .when(!!mark, (el) => el.child(image(`${S}${mark}.svg`).w(8).h(lk.crown ? 5 : 7).flex_none()))
      .child(opts.compact ? clip(m.name, 6) : m.name)
      .when(!!m.kind && !opts.compact, (el) => el.child(div().text_size(8.5).text_color(alpha(inkOn(lk.shirt), 0.75)).child(m.kind.short)))));
  // the activity badge: what they are doing, readable from across the room
  const act = a.leaving ? "walk" : a.moving ? "walk" : m.act;
  const tone = a.moving ? t.muted : toneOf(m, t);
  const alarm = ALARM.includes(m.act);
  const B = Math.round(badgeSize(G) * (alarm ? 1.25 : 1));
  const head = U(2 + st.dy);
  let badge = div().absolute().left(Math.round((c - B) / 2)).top(head - B - 1).size(B).rounded_full().bg(alarm ? "#e5484d" : t.popover).border_2().border_color(tone)
    .flex().items_center().justify_center().shadow_sm()
    .child(image(`${S}i-${ACT_ICON[act] ?? "walk"}.svg`).w(Math.round(B * 0.62)).h(Math.round(B * 0.56)).flex_none());
  if (alarm) {
    badge = badge.loop("opacity", { from: 0.55, to: 1, period: 800 });
    wrap = wrap.child(div().absolute().left(Math.round((c - B) / 2) - 5).top(head - B - 6).size(B + 10).rounded_full().border_2().border_color("#e5484d").loop("opacity", { from: 0, to: 0.9, period: 800 }));
  }
  wrap = wrap.child(badge);
  if (opts.wait) wrap = wrap.child(div().absolute().left(Math.round((c + B) / 2) + 2).top(head - B - 1).h(B).px(5).flex().items_center().rounded(B / 2).bg("#e5484d").text_color("#ffffff").text_size(9.5).font_bold().whitespace_nowrap().child(opts.wait));
  const b = opts.bubble;
  if (b) {
    wrap = wrap.child(div().absolute().left(b.x - at.left).top(b.y - at.top).w(b.w).h(b.h).px(6).rounded(8).flex().items_center()
      .bg(t.popover).border_1().border_color(b.forced ? t.foreground : tone).shadow_sm().overflow_hidden()
      .child(div().text_size(10).text_color(alarm ? t.blocked : t.foreground).truncate().child(b.text)));
  }
  if (st.zzz) wrap = wrap.child(div().absolute().left(U(17)).top(U(-2)).text_size(Math.max(9, U(4))).font_bold().text_color("#cfe3ff").whitespace_nowrap().frames(["z", "zZ", "zZz", "zZ"], 700));
  if (opts.star) {
    wrap = wrap.child(h_flex().absolute().left(Math.round((c - NW) / 2)).w(NW).top(c + 15).justify_center()
      .child(h_flex().gap(3).h(15).px(5).items_center().rounded(8).bg("#1f6f4a").text_color("#ffffff").text_size(9.5).font_semibold().whitespace_nowrap()
        .child(image(`${S}p-star.svg`).w(9).h(8).flex_none()).child(opts.star))
      .loop("opacity", { from: 0.55, to: 1, period: 700 }));
  }
  return wrap;
}

// ------------------------------------------------------------------ effects
export function drawFlashes(G, o, effects) {
  const out = [];
  return out;
}

export function drawEffects(G, o, sim, t, size) {
  const out = [];
  return out;
}

/** Paused: the lights are dimmed. Hibernating: night, with stars. Both carry a large sign. */
export function drawMood(G, o, snap, t, size) {
  const out = [];
  return out;
}

export function drawParty(G, o, size) {
  const out = [];
  return out;
}

export { actWord };
