// Office for Herdr.
// Everything on the stage: floor plan, furniture, people, badges, bubbles and effects.
// Motion is declared, not driven: walking is a native transition on left/top, and limbs, screens,
// lights and marks are native loops, so the script only runs when something actually changes.
import { div, svg, image, PathBuilder, Background } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { K2 as K, deskAt, seatOf } from "./office.js";
import { OFFICE, FLOORS, teamColor, roomName, look, alpha, inkOn, mix } from "./palette.js";
import { actLine, actWord, ACT_ICON, clip } from "./text.js";

import { S } from "./self.js";
const DIR = { up: "back", down: "front", left: "left", right: "right" };
const TONE = { blocked: "blocked", error: "blocked", needs: "blocked", idle: "idle", queued: "idle", asleep: "idle", celebrate: "done", done: "done" };
const ALARM = ["blocked", "error", "needs"];
const TYPING = ["code", "write", "design", "test"];
/** Helpers (sub-agents) are drawn smaller than the people they work for. */
const scaled = (G, a) => (a.small ? { ...G, V: (v) => Math.round(v * G.u * K.CS * 0.72) } : G);

/** World units -> stage pixels, snapped so pixel art stays crisp. V() is the people's own, larger, grid. */
export function geometry(o, zoom) {
  const u = o.u;
  return {
    u, zoom,
    X: (x) => Math.round(o.ox + x * u),
    Y: (y) => Math.round(o.oy + y * u),
    U: (v) => Math.round(v * u),
    P: (v) => Math.max(1, Math.round(v * u)),
    V: (v) => Math.round(v * u * K.CS),
  };
}

const RECT = () => PathBuilder.fill().move_to("0%", "0%").line_to("100%", "0%").line_to("100%", "100%").line_to("0%", "100%").close().build();
function checker(color, size) {
  try {
    return window.paint_path(RECT(), Background.checkerboard(color, Math.max(2, size))).absolute().top(0).left(0).size_full();
  } catch { return null; }
}
const add = (el, child) => (child ? el.child(child) : el);
const box = (G, x, y, w, h, color) => div().absolute().left(G.X(x)).top(G.Y(y)).w(G.X(x + w) - G.X(x)).h(G.Y(y + h) - G.Y(y)).bg(color);
const sprite = (G, name, x, y, w, h) => image(`${S}flat/${name}.svg`).absolute().left(G.X(x)).top(G.Y(y)).w(G.U(w)).h(G.U(h));
const plateFont = (G) => Math.max(9, Math.min(13, Math.round(G.u * 4.2)));

/** Where each room's name plate is, in stage px: bubbles must never cover these. */
export function plateRects(G, o, counts) {
  const fs = plateFont(G);
  return o.list.map((r) => {
    const n = counts[r.key] ?? 0;
    const w = Math.min(G.U(r.w - 8), Math.round(roomName(r.key).length * fs * 0.6 + 12 + (n ? 20 : 0)));
    return { key: r.key, x: G.X(r.x + 4), y: G.Y(r.y + 3), w, h: Math.max(14, G.U(8.5)) };
  });
}

// ------------------------------------------------------------------ the building
export function drawBuilding(G, o, t, info) {
  const out = [];
  const tile = G.U(8) * G.zoom;
  for (const c of o.corridors) out.push(add(box(G, 0, c.y, o.spineX, K.CORR, OFFICE.corridor), checker(OFFICE.corridor2, tile)));
  out.push(add(box(G, o.spineX, 0, K.SPINE, o.worldH, OFFICE.spine), checker(OFFICE.corridor2, tile)));
  // the entrance, at the top of the spine
  out.push(box(G, o.spineX, 0, K.SPINE, K.WALL_T, OFFICE.wallFace));
  out.push(box(G, o.spineX, 0, K.SPINE, 3, OFFICE.wallCap));
  out.push(box(G, o.sx - 10, 0, 20, K.WALL_T, OFFICE.wallCap).id("vo-entrance").tooltip("Entrance: new hires arrive here, retired members leave")
    .child(image(`${S}flat/door.svg`).size_full()));
  out.push(sprite(G, "mat", o.sx - 10, K.WALL_T + 1, 20, 8));
  for (const r of o.list) {
    const [f1, f2, kind] = FLOORS[r.key] ?? ["wood", "wood2", "wood"];
    const U = G.U;
    const rw = G.X(r.x + r.w) - G.X(r.x), rh = G.Y(r.y + r.h) - G.Y(r.y);
    let floor = div().absolute().left(U(K.WALL_S)).top(U(K.WALL_T)).w(rw - 2 * U(K.WALL_S)).h(rh - U(K.WALL_T) - U(K.WALL_S)).bg(OFFICE[f1]).overflow_hidden();
    if (kind === "wood") {
      for (let yy = 7; yy < r.ih; yy += 8) floor = floor.child(div().absolute().left(0).top(U(yy)).w_full().h(G.P(0.5)).bg(OFFICE[f2]));
    } else floor = add(floor, checker(OFFICE[f2], tile));
    const picked = info.selRoom === r.key;
    const dl = G.U(r.door.x - r.x - r.door.w / 2);
    out.push(div().id(`vo-room-${r.key}`).absolute().left(G.X(r.x)).top(G.Y(r.y)).w(rw).h(rh).bg(OFFICE.wallSide).cursor_pointer()
      .on_click((_e, cx) => info.onRoom(r.key, cx))
      .child(floor)
      .child(div().absolute().left(0).top(0).w_full().h(U(K.WALL_T)).bg(OFFICE.wallFace))
      .child(div().absolute().left(0).top(0).w_full().h(U(3)).bg(picked ? t.accent : OFFICE.wallCap))
      .child(div().absolute().left(0).top(U(K.WALL_T) - G.P(1)).w_full().h(G.P(1)).bg(OFFICE.wallCap))
      .child(div().absolute().left(dl).top(rh - U(K.WALL_S)).w(U(r.door.w)).h(U(K.WALL_S)).bg(mix(OFFICE[f1], "#000000", 0.12)))
      // the door leaf: slides open while somebody walks through
      .child(div().id(`vo-door-${r.key}`).absolute().left(dl).top(rh - U(K.WALL_S)).h(U(K.WALL_S)).w(info.open.has(r.key) ? U(3) : U(r.door.w)).bg("#8f5f3a")
        .border_1().border_color("#5f3a20").transition("width", { duration: 260, easing: "ease-out" })));
  }
  for (const r of o.list) for (const it of r.items) if (it.layer === "under") out.push(sprite(G, it.s, it.x, it.y, it.w, it.h));
  const fs = plateFont(G);
  for (const p of plateRects(G, o, info.counts)) {
    const col = teamColor(p.key);
    const n = info.counts[p.key] ?? 0;
    out.push(h_flex().id(`vo-plate-${p.key}`).absolute().left(p.x).top(p.y).h(p.h).max_w(p.w + 8).px(5).gap(4).items_center().rounded(3)
      .bg(col).text_color(inkOn(col)).text_size(fs).font_semibold().whitespace_nowrap().overflow_hidden().cursor_pointer()
      .border_1().border_color(info.selRoom === p.key ? t.foreground : alpha("#000000", 0.3))
      .tooltip(`${roomName(p.key)}: ${n ? `${n} on the team` : "nobody assigned"} · click for details`)
      .on_click((_e, cx) => { cx.stop_propagation(); info.onRoom(p.key, cx); })
      .child(roomName(p.key))
      .when(n > 0, (el) => el.child(div().px(3).rounded(3).bg("#00000030").child(String(n)))));
  }
  return out;
}

// ------------------------------------------------------------------ desks, screens and ambient life
export function drawDesks(G, o, seated) {
  const out = [];
  const led = (x, y, color, period) => div().absolute().left(G.X(x)).top(G.Y(y)).w(G.P(1.4)).h(G.P(1)).bg(color).loop("opacity", { from: 0.15, to: 1, period });
  for (const r of o.list) {
    for (const d of r.desks) {
      const seat = seatOf(d, "2d"), desk = deskAt(d);
      out.push(image(`${S}flat/chair-seat.svg`).absolute().left(G.X(seat.x) - Math.round(G.V(12) / 2)).top(G.Y(d.y + 21)).w(G.V(12)).h(G.V(10)));
      out.push(sprite(G, `desk${d.variant}`, desk.x, desk.y, 28, 16));
      const s = seated.get(`${r.key}:${d.i}`);
      if (!s) continue;
      let screen = div().absolute().left(G.X(desk.x + 9)).top(G.Y(desk.y + 1)).w(G.U(10)).h(G.U(6)).overflow_hidden();
      if (s === "alert") {
        screen = screen.bg("#3a0d12").child(div().absolute().left(0).top(0).size_full().bg("#e5484d").loop("opacity", { from: 0.25, to: 0.95, period: 900 }));
      } else if (s === "sleep") {
        screen = screen.bg("#0b0e1a").child(div().absolute().left(G.U(4)).top(G.U(2)).w(G.P(2)).h(G.P(2)).bg("#39406a").loop("opacity", { from: 0.2, to: 0.8, period: 3200 }));
      } else {
        screen = screen.bg("#0f2233").child(div().absolute().left(0).top(0).size_full().bg("#39b8e8").loop("opacity", { from: 0.12, to: 0.34, period: 2100 }));
        [["#8be3ff", 1, 1100], ["#b8f5c9", 2.7, 1700], ["#ffd98a", 4.4, 2300]].forEach(([c, ly, period], i) => {
          const line = div().absolute().left(G.P(1)).top(G.U(ly)).h(G.P(0.9)).bg(c);
          screen = screen.child(s === "type" ? line.w(G.U(3)).loop("width", { from: G.U(2 + i), to: G.U(8 - i), period, easing: "linear" }) : line.w(G.U(7 - i * 2)));
        });
      }
      out.push(screen);
    }
    if (r.steam) {
      for (let i = 0; i < 2; i++) {
        out.push(div().absolute().left(G.X(r.steam.x + i * 2)).top(G.Y(r.steam.y)).w(G.P(1)).h(G.P(2)).bg("#ffffff")
          .loop("top", { from: G.Y(r.steam.y), to: G.Y(r.steam.y - 5), period: 2600 + i * 700 })
          .loop("opacity", { from: 0.7, to: 0, period: 2600 + i * 700 }));
      }
    }
  }
  return out;
}

export function drawOver(G, o) {
  const out = [];
  for (const r of o.list) for (const it of r.items) if (it.layer === "over") out.push(sprite(G, it.s, it.x, it.y, it.w, it.h));
  return out;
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
    c, left: G.X(p.x) - Math.round(c / 2), top: G.Y(p.y) - G.V(23),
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
  if (st.storm) wrap = wrap.child(div().absolute().left(U(1)).top(U(1)).w(U(22)).h(U(23)).rounded(U(5)).bg("#e5484d").loop("opacity", { from: 0.12, to: 0.55, period: 1100 }));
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
  body = body.child(layer(`c-${st.dir}-skin`, lk.skin))
    .child(layer(`c-${st.dir}-shirt`, lk.shirt))
    .child(pic(`c-${st.dir}-detail`))
    .child(layer(`c-${st.dir}-hair${lk.style}`, lk.hair))
    .child(pic(`c-${st.dir}-hairshade${lk.style}`));
  if (lk.crown) body = body.child(image(`${S}p-crown.svg`).absolute().left(U(st.dir === "left" ? 7 : st.dir === "right" ? 8 : 7.5)).top(U(lk.style === 2 ? -3 : -1)).w(U(9)).h(U(5)));
  if (st.hold === "mug") body = body.child(image(`${S}p-mug.svg`).absolute().left(U(st.dir === "left" ? 2 : 16)).top(U(13.5)).w(U(6)).h(U(4)));
  if (st.hold === "paper") body = body.child(image(`${S}p-paper.svg`).absolute().left(U(st.dir === "right" ? 16 : 3)).top(U(12)).w(U(5)).h(U(5)));
  if (st.hold === "pen") body = body.child(div().absolute().left(U(18)).top(U(9)).w(G.P(1.2)).h(U(4)).bg("#e5484d").loop("top", { from: U(9), to: U(6), period: 900 }));
  wrap = wrap.child(body);
  if (st.chair) wrap = wrap.child(image(`${S}flat/chair-back.svg`).absolute().left(U(6)).top(U(16)).w(U(12)).h(U(7)));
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
