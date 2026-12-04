// Office for Herdr.
// Zoom levels for a space: the floor plan, one room, one desk, and a badge wall for a crowd.
// The camera only changes where the office is drawn (its scale and offset), so people, desks and bubbles keep working as they are.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { alpha, teamColor } from "./palette.js";
import { clip, fmtSpan } from "./text.js";
import { frameRect, centreOn } from "./iso.js";

export const LEVELS = [["floor", "Floor"], ["room", "Room"], ["desk", "Desk"], ["wall", "Badges"]];
export const CROWD = 30;           // more agents than this and the badge wall opens by itself, until the user picks a level
const TOP = 42;                    // headroom above the top wall, as in office.js
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** The level on show: the user's choice, else the badge wall for a crowd, else the floor plan. */
export function levelOf(ui, snap) {
  if (ui.zoom) return ui.zoom;
  const n = Object.values(snap?.members ?? {}).filter((m) => !m.helperOf && !m.shell).length;
  return n > CROWD ? "wall" : "floor";
}

/** Which room the room level shows: the one picked, else the selected agent's, else the one with most agents. */
function roomKey(o, ui, snap, sim) {
  if (ui.room && o.rooms[ui.room]) return ui.room;
  const a = ui.sel ? sim.actors.get(ui.sel) : null;
  if (a && o.rooms[a.zone]) return a.zone;
  const n = {};
  for (const m of Object.values(snap.members)) if (!m.helperOf && o.rooms[m.team]) n[m.team] = (n[m.team] ?? 0) + 1;
  return Object.keys(n).sort((x, y) => n[y] - n[x])[0] ?? Object.keys(o.rooms)[0] ?? null;
}

/** Where the camera should be for the level: { u, ox, oy } in the office's own terms. */
export function goalFor(o, stage, ui, snap, sim) {
  const floor = { u: o.u, ox: o.ox, oy: o.oy };
  const level = levelOf(ui, snap);
  const W = stage.width, H = stage.height - TOP;
  if (level === "room") {
    const r = o.rooms[roomKey(o, ui, snap, sim)];
    if (!r) return floor;
    if (o.look === "2d") {
      const u = clamp(Math.min(W / (r.w + 12), H / (r.h + 12)), o.u, 6);
      return { u, ox: (W - r.w * u) / 2 - r.x * u, oy: TOP + (H - r.h * u) / 2 - r.y * u };
    }
    const f = frameRect(r, W, H, TOP, 12);
    const u = clamp(f.u, o.u, 6);
    return u === f.u ? f : { u, ...centreOn(u, r.x + r.w / 2, r.y + r.h / 2, W / 2, TOP + H / 2) };
  }
  if (level === "desk") {
    const who = (ui.sel && sim.actors.get(ui.sel)) ?? [...sim.actors.values()].sort((a, b) => a.order - b.order)[0];
    if (!who) return floor;
    if (o.look === "2d") {
      const u = clamp(Math.min(W / 70, H / 56), o.u, 7);
      const at = who.moving && who.legs.length ? who.legs[0] : sim.posAt(who, Date.now());
      return { u, ox: W * 0.36 - at.x * u, oy: TOP + H * 0.52 - at.y * u };
    }
    const u = clamp(Math.min(W / 96, H / 72), o.u, 7);
    const at = who.moving && who.legs.length ? who.legs[0] : sim.posAt(who, Date.now());   // where they are drawn: a walker at the end of the leg, as the cards do
    return { u, ...centreOn(u, at.x, at.y - 10, W * 0.36, TOP + H * 0.52) };   // left of centre: the agent card opens on the right
  }
  return floor;
}

/** Moves smoothly toward the goal, a step per frame; jumps when the floor plan is rebuilt. */
export class Camera {
  constructor() { this.cur = null; this.goal = null; this.sig = null; }

  /** The office as the camera sees it: the same rooms, a different scale and offset. */
  view(o, goal) {
    this.goal = goal;
    if (!this.cur || o.sig !== this.sig) { this.sig = o.sig; this.cur = { ...goal }; }
    return { ...o, u: this.cur.u, ox: this.cur.ox, oy: this.cur.oy };
  }

  /** One step of the move; true while it is still moving, so the view keeps redrawing. */
  step() {
    if (!this.cur || !this.goal) return false;
    let moving = false;
    for (const k of ["u", "ox", "oy"]) {
      const d = this.goal[k] - this.cur[k];
      if (Math.abs(d) > (k === "u" ? 0.004 : 0.6)) { this.cur[k] += d * 0.4; moving = true; } else this.cur[k] = this.goal[k];
    }
    return moving;
  }
}

/** The four level buttons for the header. `pick(level, cx)` is told which one was clicked. */
export function zoomControl(t, ui, snap, pick) {
  const on = levelOf(ui, snap);
  return h_flex().id("vo-zoom").flex_none().h(22).items_center().rounded(11).border_1().border_color(t.border).overflow_hidden()
    .children(LEVELS.map(([key, name]) => div().id(`vo-zoom-${key}`).px(9).h_full().flex().items_center().text_size(11).whitespace_nowrap().cursor_pointer()
      .bg(key === on ? alpha(t.accent, 0.28) : alpha(t.surface, 0)).text_color(key === on ? t.foreground : t.muted).hover((st) => st.bg(t.hover))
      .tooltip({ floor: "The whole floor plan", room: "One room, close up", desk: "One agent's desk, close up", wall: "A badge for every agent, for a crowd" }[key])
      .on_click((_e, cx) => pick(key, cx)).child(name)));
}

/** The look switch for the header: "2D" and "3D". `pick(look, cx)` is told which one was clicked. */
export function lookControl(t, look, pick) {
  return h_flex().id("vo-look").flex_none().h(22).items_center().rounded(11).border_1().border_color(t.border).overflow_hidden()
    .children([["2d", "2D", "The flat top-down office"], ["3d", "3D", "The isometric office"]].map(([key, name, tip]) => div().id(`vo-look-${key}`).px(9).h_full().flex().items_center().text_size(11).whitespace_nowrap().cursor_pointer()
      .bg(key === look ? alpha(t.accent, 0.28) : alpha(t.surface, 0)).text_color(key === look ? t.foreground : t.muted).hover((st) => st.bg(t.hover))
      .tooltip(tip).on_click((_e, cx) => pick(key, cx)).child(name)));
}

const ORDER = { needs: 0, error: 1, code: 2, done: 3, idle: 4 };

/** The badge wall: one small badge per agent, the ones waiting for you first. Sits over the office. */
export function wallView(t, snap, ui, now, stage, pick) {
  const mem = Object.values(snap.members).filter((m) => !m.helperOf && !m.shell)
    .sort((a, b) => (ORDER[a.act] ?? 3) - (ORDER[b.act] ?? 3) || a.team.localeCompare(b.team) || a.name.localeCompare(b.name));
  const waiting = mem.filter((m) => m.act === "needs").length;
  const tone = (m) => (m.act === "needs" || m.act === "error" ? t.blocked : ["idle", "done"].includes(m.act) ? t.idle : t.working);
  const badge = (m) => {
    const sel = ui.sel === m.id, c = tone(m);
    return h_flex().id(`vo-badge-${m.id}`).w(152).h(46).flex_none().gap(7).px(7).items_center().rounded(8).cursor_pointer()
      .bg(sel ? t.selected : t.surface).border_1().border_color(m.act === "needs" ? t.blocked : sel ? t.accent : t.border).hover((st) => st.bg(t.hover))
      .on_click((_e, cx) => pick(m.id, cx))
      .child(div().size(26).flex_none().flex().items_center().justify_center().rounded_full().bg(teamColor(m.team)).text_size(12).font_semibold().text_color("#101216").child(String(m.name).charAt(0).toUpperCase()))
      .child(v_flex().flex_1().min_w(0)
        .child(div().text_size(11).font_semibold().truncate().child(m.name))
        .child(h_flex().gap(4).items_center().min_w(0)
          .child(div().size(6).rounded_full().flex_none().bg(c))
          .child(div().flex_1().min_w(0).text_size(10).text_color(m.act === "needs" ? t.blocked : t.muted).truncate().child(`${m.act === "needs" ? "Waiting" : m.act === "error" ? "Error" : m.act === "code" ? "Working" : m.act === "done" ? "Finished" : "Resting"} ${fmtSpan(now - m.since)}`))));
  };
  return v_flex().id("vo-wall").absolute().left(0).top(0).w(stage.width).h(stage.height).bg(t.canvas).overflow_y_scrollbar()
    .child(div().w_full().flex_none().h(44))
    .child(div().px(14).py(4).text_size(12).text_color(t.muted).child(`${mem.length} agents${waiting ? ` · ${waiting} waiting for you` : " · nobody is waiting for you"}`))
    .child(h_flex().w_full().flex_wrap().gap(8).px(14).py(6).children(mem.map(badge)))
    .when(mem.length === 0, (el) => el.child(div().px(14).text_size(12).text_color(t.dim).child(clip("No agents in this space yet.", 60))));
}
