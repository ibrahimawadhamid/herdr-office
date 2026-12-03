// Office for Herdr: a live, animated top-down office of your agents.
//
// With no props it shows the space it is opened in: one character per agent, at a desk while working,
// in the "Waiting for you" room when it needs you, in the break area when it has finished.
//
// Props (all optional):
//   space    the space to show, by id or name (default: the space this pane was opened in)
//   demo     true: an invented space, no agents needed
//   view     "spaces": open on every space at a glance; choosing a space shows its office
// It costs no tokens and never writes to a session. See README.md.
import { View, div, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { props as modProps, theme, settings, spaces, panes, focused, checking, run, window as appWindow } from "herdr";
import { SELF, S, VERSION, REPO } from "./self.js";
import { SpaceBoard, demoSource } from "./space.js";
import { buildOffice, HOME_ROOM } from "./office.js";
import { Sim } from "./sim.js";
import { geometry, plateRects, layoutBubbles, drawFloors, drawScene, drawPlates, drawBody, drawTag, drawFlashes, drawEffects, drawMood, drawParty, stance } from "./draw.js";
import { teamColor, roomName, alpha, inkOn } from "./palette.js";
import { actLine, eventLine, fmtTokens, fmtSpan, clock, clip, eventKey, ACT_ICON } from "./text.js";
import { Camera, goalFor, levelOf, wallView, zoomControl } from "./zoom.js";
import { History, replaySnap } from "./history.js";
import { replayBar, sparkline } from "./replay.js";
import { needsStrip, needsToast, needsWait, needsNote, needsTick, needsCheck } from "./needs.js";
import { attachSpaces, spacesTick, spacesButton, spacesView, spacesCheck } from "./building.js";

const NAME = SELF;
const PANEL_W = 310;

export { VERSION };

export default class Office extends View {
  init(props, cx) {
    this.p = props ?? modProps() ?? {};
    this.sim = new Sim();
    this.board = null;
    this.snap = null;
    this.sig = "";
    this.seen = null;
    this.size = null;
    this.stage = null;
    this.office = null;
    this.rooms = new Set();          // special rooms shown so far: they stay once they appeared
    this.pending = new Set();
    this.loading = false;
    this.noWatch = true;
    this.gen = 0;
    this.sec = 0;
    this.state = "starting";
    this.found = [];
    this.current = null;
    this.ui = { shells: !!this.p.shells, panel: null, sel: null, room: null, hover: null, hi: null, summary: true, at: null, zoom: null, open: { needs: true, crew: true, feed: true } };
    this.hist = new History();
    this.cam = new Camera();
    if (checking()) {
      // `herdr-app check` draws one frame: give it a full office so every element kind is validated.
      this.board = new SpaceBoard(null, NAME, demoSource());
      this.board.shells = true;
      this.board.snapshot(Date.now() / 1000 - 5);
      this.state = "live";
      this.size = { width: 1280, height: 800 };
      this.stage = { width: 970, height: 740 };
      this.ingest(Date.now());
      const now = Date.now();
      this.ui.sel = Object.keys(this.snap.members)[0] ?? null;
      return;
    }
    cx.timer.every(100, (cx) => this.frame(cx));
    cx.timer.every(1000, (cx) => this.second(cx));
    cx.spawn(async (cx) => { await this.open(cx); });
  }

  // ---------------------------------------------------------------- finding and reading the board
  async open(cx) {
    attachSpaces(this);          // every space at a glance (building.js)
    const p = this.p;
    let board = false;
    if (!board) {
      this.useSpace(p.demo ? null : this.homeSpace(), cx, !!p.demo);
      return;
    }
  }

  /**
   * Which space this copy shows when no prop says so: the space its own pane is in. A mod is not told
   * its pane, so: the only space holding an Office pane, else the space in front when it opened, else
   * the one it showed last time.
   */
  homeSpace() {
    if (typeof this.p.space === "string" && this.p.space) return this.p.space;
    if (this.p.overlay) { try { return focused()?.space ?? null; } catch { return null; } }   // opened over the window: the space in front
    let saved = null;
    try { saved = localStorage.getItem("space"); } catch { /* no storage */ }
    let pick = null;
    try {
      const all = spaces();
      const mine = new Set(panes().filter((x) => x.mod === NAME).map((x) => x.tab));
      const hosts = all.filter((s) => s.tabs.some((x) => mine.has(x.id)));
      const front = focused()?.space;
      if (hosts.length === 1) pick = hosts[0].id;
      else if (hosts.some((s) => s.id === front)) pick = front;
      else if (saved && all.some((s) => s.id === saved)) pick = saved;
      else pick = front ?? all.find((s) => s.active)?.id ?? null;
    } catch { pick = saved; }
    if (pick) { try { localStorage.setItem("space", pick); } catch { /* fine */ } }
    return pick;
  }

  useSpace(space, cx, demo = false) {
    this.reset();
    this.board = new SpaceBoard(space, NAME, demo ? demoSource(this.p.crowd) : undefined);
    this.board.shells = this.ui.shells;
    this.current = this.board.dir;
    this.state = "live";
    this.ingest(Date.now());
    cx.notify();
  }


  reset() {
    this.gen++;
    this.needs = null;           // toasts and who was waiting belong to the space just left
    this.seen = null;
    this.snap = null;
    this.sig = "";
    this.sim = new Sim();
    this.office = null;
    this.cast = false;
    this.rooms = new Set();
    this.ui.sel = null; this.ui.room = null; this.ui.hover = null; this.ui.hi = null; this.ui.summary = true; this.ui.pick = false;
    this.idleMax = 0; this.waitMax = 0;
  }


  /** Once a second: apply what changed on disk, and let the clock age activities. No disk when nothing changed. */
  second(cx) {
    this.sec++;
    const visible = this.shown();
    spacesTick(this, cx, visible);
    needsTick(this, cx, visible);
    if (!visible && this.sec % 5) return;
    if (!this.board) return;
    if (this.board instanceof SpaceBoard) {
      // Live data is already in memory; herdr-core is asked for details only now and then, a few agents at a time.
      if (visible && this.sec % 4 === 0) {
        const board = this.board;
        cx.spawn(async (cx) => { let changed = false; try { changed = await board.enrich(); } catch { /* next time */ } if (changed && board === this.board && this.ingest(Date.now())) cx.notify(); });
      }
      if (this.ingest(Date.now()) && visible) cx.notify();
      return;
    }
  }

  /** Raw files -> snapshot -> cast. Returns true when the picture changed. */
  ingest(now) {
    if (!this.board?.ready) return false;
    const live = this.board.snapshot(now / 1000);
    this.hist.record(now / 1000, live);
    const snap = replaySnap(live, this.hist, this.ui.at);
    const first = this.seen === null;
    let fresh = [];
    if (first) this.seen = new Set(snap.events.map(eventKey));
    else {
      fresh = snap.events.filter((e) => !this.seen.has(eventKey(e)));
      for (const e of fresh) this.seen.add(eventKey(e));
      if (this.seen.size > 2000) this.seen = new Set(snap.events.map(eventKey));
    }
    const parts = [snap.status, snap.info.phase, snap.info.milestone, snap.info.title, snap.spent, snap.budget,
      snap.events.length, snap.tasks.map((t) => [t.id, t.status, t.owner, t.title, t.reviewer]), Math.floor((snap.elapsed ?? 0) / 60), snap.report,
      snap.mode === "space" ? Math.floor(now / 60000) : 0, this.ui.at,
      Object.values(snap.members).map((m) => [m.id, m.act, m.note, m.peer, m.status, m.tokens, m.task?.id, m.line, m.name, m.subtasks?.length, m.kind?.key])];
    const sig = JSON.stringify(parts);
    if (sig === this.sig && !fresh.length) return false;
    this.sig = sig;
    this.snap = snap;
    needsNote(this, snap, now);
    if (this.ui.sel && !snap.members[this.ui.sel]) this.ui.sel = null;
    this.layout(now);
    if (this.office) {
      this.sim.sync(snap, now, !this.cast);
      this.cast = true;
      for (const e of fresh.slice(-12)) this.sim.event(e, now);
    }
    return true;
  }

  /** Picks a zoom level. The desk level needs somebody: the one selected, else the first who waits for the user, else the first. */
  zoomTo(level, cx) {
    this.ui.zoom = level;
    if (level === "desk" && (!this.ui.sel || !this.snap?.members[this.ui.sel])) {
      const mem = Object.values(this.snap?.members ?? {}).filter((m) => !m.helperOf);
      this.ui.sel = (mem.find((m) => m.act === "needs") ?? mem[0])?.id ?? null;
    }
    cx.notify();
  }

  /** Shows the space as it was at `at` (seconds), or live when null. Events are re-seeded so nothing replays as news. */
  replayTo(at, cx) {
    if (at === this.ui.at) return;
    this.ui.at = at; this.seen = null; this.sig = "";
    this.ingest(Date.now());
    cx.notify();
  }

  /** (Re)builds the floor plan when the stage size, the teams or the head counts change. */
  layout(now) {
    if (!this.stage || !this.snap) return;
    const mem = Object.values(this.snap.members).filter((m) => !m.helperOf);
    const n = {};
    for (const m of mem) n[m.team] = (n[m.team] ?? 0) + 1;
    const spaceMode = this.snap.mode === "space";
    if (spaceMode) {
      const waiting = Math.ceil(mem.filter((m) => m.act === "needs").length / 3) * 3;
      this.waitMax = Math.max(this.waitMax ?? 0, waiting);
    }
    const teams = Object.keys(n).sort((a, b) => (a !== "command") - (b !== "command") || n[b] - n[a] || a.localeCompare(b)).map((key) => ({ key, count: n[key] }));
    // the break area grows in steps, so one more idle person does not rebuild the office
    const idle = Math.ceil(mem.filter((m) => ["idle", "celebrate", "done"].includes(m.act)).length / 4) * 4;
    this.idleMax = Math.max(this.idleMax ?? 0, idle);
    if (spaceMode) { this.rooms.clear(); }
    const spec = { teams, idle: this.idleMax, waiting: this.waitMax ?? 0, show: { waiting: true, command: false, integration: false } };
    const o = buildOffice(this.stage.width, this.stage.height, spec);
    if (this.office && this.office.sig === o.sig) return;
    this.office = o;
    this.sim.setOffice(o, now);
  }

  /** False while this pane sits in a tab that is not on screen: then nothing here should cost a redraw. */
  shown() {
    if (appWindow()?.visible === false) return false;
    try {
      const mine = panes().filter((p) => p.mod === NAME);
      if (!mine.length) return true;          // placed by a layout or an overlay: always on screen
      const space = spaces().find((s) => s.active);
      const tab = space?.tabs.find((x) => x.active);
      return !tab || mine.some((p) => p.tab === tab.id);
    } catch { return true; }
  }

  frame(cx) {
    if (!this.office) return;
    if (!this.shown() || this.all?.on) { this.away = true; return; }          // also while every space at a glance covers the office
    if (this.away) { this.away = false; this.sim.settle(); cx.notify(); return; }
    const moved = this.cam.step();
    if (this.sim.tick(Date.now()) || moved) cx.notify();
  }

  // ---------------------------------------------------------------- drawing
  render(cx) {
    const t = theme();
    const zoom = Number(settings()?.zoom) || 1;
    const root = v_flex().id("vo-root").size_full().bg(t.canvas).text_color(t.foreground).text_size(12)
      .on_size_change((size, cx) => {
        const s = { width: size.width / zoom, height: size.height / zoom };
        if (!this.size || Math.abs(s.width - this.size.width) > 1 || Math.abs(s.height - this.size.height) > 1) { this.size = s; cx.notify(); }
      });
    if (this.state !== "live" || !this.snap) return root.child(this.emptyState(t, this.state));
    if (this.all?.on) return root.children(spacesView(this, t));
    // The check draws one frame: also draw the screens, cards and poses that frame would not contain.
    if (checking()) {
      // and the space mode: header, panel and agent cards from an invented space
      const keep = this.snap;
      const sb = new SpaceBoard(null, NAME, demoSource());
      sb.shells = true;
      sb.snapshot(Date.now() / 1000 - 5);
      this.snap = sb.snapshot(Date.now() / 1000);
      try {
        root.child(div().w(0).h(0).overflow_hidden().children([this.emptyState(t, "starting"), this.header(t, false, true), this.panel(t, true), ...Object.values(this.snap.members).slice(0, 17).map((x) => this.memberCard(t, x)), this.roomCard(t, "waiting"), wallView(t, this.snap, this.ui, Date.now() / 1000, this.stage ?? { width: 400, height: 300 }, () => {})]));
        root.child(div().w(0).h(0).overflow_hidden().children(needsCheck(this, t)));
      } finally { this.snap = keep; }
      root.child(div().w(0).h(0).overflow_hidden().children(spacesCheck(this, t)));
    }
    const wide = (this.size?.width ?? 1000) >= 820;
    const panel = this.ui.panel ?? wide;
    const tiny = this.size && (this.size.width < 380 || this.size.height < 230);
    const body = div().flex().flex_row().flex_1().w_full().min_h(0);
    if (tiny) return root.child(this.header(t, true)).child(body.child(this.panel(t, true)));
    return root.child(this.header(t, false, panel)).children(needsStrip(this, t))
      .child(body.child(this.stageView(t, zoom)).when(panel, (el) => el.child(this.panel(t, false))));
  }

  emptyState(t, state) {
    const line = (s) => div().text_size(12).text_color(t.muted).child(s);
    const box = v_flex().size_full().items_center().justify_center().gap(8).p(24);
    if (state === "starting") return box.child(line("Opening the office"));
    return box;
  }


  chip(t, text, color, strong, tip) {
    const el = div().px(6).h(18).flex().items_center().rounded(9).flex_none().whitespace_nowrap().text_size(11)
      .bg(strong ? color : alpha(color, 0.16)).text_color(strong ? inkOn(color) : t.foreground)
      .border_1().border_color(alpha(color, 0.55)).child(text);
    return tip ? el.id(`vo-chip-${text}`).tooltip(tip) : el;
  }

  button(t, id, text, onClick, primary) {
    return div().id(id).px(8).h(20).flex().items_center().justify_center().rounded(5).flex_none().border_1().text_size(11).whitespace_nowrap().cursor_pointer()
      .border_color(primary ? t.solid : t.border).bg(primary ? t.solid : alpha(t.surface, 0)).text_color(primary ? t.solid_foreground : t.muted)
      .hover((st) => st.bg(primary ? t.accent : t.hover))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); })
      .child(text);
  }

  /** Space mode: the space, how many are in each state, and how many need the owner. */
  spaceHeader(t, tiny, panelOpen) {
    const s = this.snap, y = s.tally;
    const total = Object.values(s.members).filter((m) => !m.helperOf && !m.shell).length;
    const helpers = Object.values(s.members).filter((m) => m.helperOf).length;
    const narrow = tiny || (this.size?.width ?? 1000) < 520;      // small pane: shorter words, nothing clipped
    const label = (text) => div().text_size(11).text_color(t.muted).flex_none().whitespace_nowrap().child(text);
    let bar = h_flex().id("vo-header").w_full().flex_none().flex_wrap().items_center().gap(narrow ? 6 : 10).px(narrow ? 8 : 12).py(narrow ? 4 : 6).bg(t.chrome).border_b_1().border_color(t.border)
      .child(h_flex().gap(6).items_center().flex_none()
        .child(div().size(9).rounded_full().bg(y.blocked ? t.blocked : y.working ? t.working : t.idle).when(y.blocked > 0 || y.working > 0, (el) => el.loop("opacity", { from: 0.35, to: 1, period: y.blocked ? 700 : 1400 })))
        .child(div().id("vo-space-name").text_size(14).font_semibold().max_w(tiny ? 180 : 360).truncate().cursor_pointer().tooltip("Click to show another space")
          .on_click((_e, cx) => { this.ui.pick = !this.ui.pick; cx.notify(); })
          .child(s.space ? s.space.name : "No space to show"))
        .when(!!s.space?.machine, (el) => el.child(this.chip(t, `on ${s.space.machine}`, t.muted))));
    if (y.blocked) bar = bar.child(div().id("vo-needs").px(10).h(22).flex().items_center().rounded(11).flex_none().bg(t.blocked).text_color("#ffffff").text_size(12).font_bold().whitespace_nowrap()
      .tooltip(Object.values(s.members).filter((m) => m.act === "needs").map((m) => `${m.name}: ${m.line}`).join("\n"))
      .loop("opacity", { from: 0.65, to: 1, period: 900 }).child(`${y.blocked} ${y.blocked === 1 ? "needs" : "need"} you`));
    else bar = bar.child(this.chip(t, "Nobody needs you", t.done));
    bar = bar.child(h_flex().gap(5).items_center().flex_wrap().min_w(0).when(!narrow, (el) => el.child(label("Agents")))
      .child(this.chip(t, `${y.working} working`, t.working))
      .when(y.done > 0, (el) => el.child(this.chip(t, `${y.done} finished`, t.done)))
      .when(y.idle > 0, (el) => el.child(this.chip(t, `${y.idle} resting`, t.idle)))
      .when(y.error > 0, (el) => el.child(this.chip(t, `${y.error} with an error`, t.blocked, true)))
      .child(label(narrow ? `${total}${helpers ? `+${helpers}` : ""}` : `${total} in ${s.space?.tabs ?? 0} tabs${helpers ? ` · ${helpers} helpers` : ""}${s.shells ? ` · ${s.shells} shells` : ""}`)));
    if (!tiny) bar = bar.child(div().flex_1()).child(this.button(t, "vo-shells", narrow ? `Shells${s.shells ? ` ${s.shells}` : ""}` : this.ui.shells ? "Hide shells" : "Show shells", (cx) => { this.ui.shells = !this.ui.shells; if (this.board) this.board.shells = this.ui.shells; this.ingest(Date.now()); cx.notify(); }, narrow && this.ui.shells))
      .child(this.button(t, "vo-toggle", narrow ? "Panel" : panelOpen ? "Hide panel" : "Show panel", (cx) => { this.ui.panel = !panelOpen; cx.notify(); }, narrow && panelOpen));
    if (!tiny && (this.size?.width ?? 1000) >= 520) bar = bar.child(zoomControl(t, this.ui, s, (level, cx) => this.zoomTo(level, cx)));
    bar = bar.child(spacesButton(this, t));
    if (this.ui.pick && !tiny) {
      let all = [];
      try { all = spaces(); } catch { all = []; }
      bar = bar.child(h_flex().w_full().gap(6).items_center().flex_wrap().child(label("Show"))
        .children(all.slice(0, 24).map((sp, i) => {
          const on = sp.id === s.space?.id;
          return div().id(`vo-space-${i}`).px(8).h(20).flex().items_center().rounded(10).flex_none().text_size(11).whitespace_nowrap().cursor_pointer()
            .border_1().border_color(on ? t.accent : t.border).bg(on ? alpha(t.accent, 0.2) : alpha(t.surface, 0)).text_color(on ? t.foreground : t.muted)
            .hover((st) => st.bg(t.hover))
            .on_click((_e, cx) => { this.ui.pick = false; if (!on) { try { localStorage.setItem("space", sp.id); } catch { /* fine */ } this.useSpace(sp.id, cx); } else cx.notify(); })
            .child(`${clip(sp.name, 26)}${sp.machine ? ` · ${sp.machine}` : ""}`);
        })));
    }
    return bar;
  }

  header(t, tiny, panelOpen) {
    return this.spaceHeader(t, tiny, panelOpen);
  }


  stageView(t, zoom) {
    let stage = div().id("vo-stage").flex_1().h_full().min_w(0).relative().overflow_hidden().bg(t.canvas)
      .on_click((_e, cx) => { if (this.ui.sel || this.ui.room) { this.ui.sel = null; this.ui.room = null; cx.notify(); } })
      .on_size_change((size, cx) => {
        const s = { width: size.width / zoom, height: size.height / zoom };
        if (!this.stage || Math.abs(s.width - this.stage.width) > 1 || Math.abs(s.height - this.stage.height) > 1) {
          this.stage = s;
          const had = !!this.office;
          this.layout(Date.now());
          if (!had && this.office && this.snap) { this.sim.sync(this.snap, Date.now(), true); this.cast = true; }
          cx.notify();
        }
      });
    const snap = this.snap, sim = this.sim;
    const o = this.office && this.stage ? this.cam.view(this.office, goalFor(this.office, this.stage, this.ui, snap, sim)) : this.office;
    if (!o || !this.stage) return stage;
    const G = geometry(o, zoom);
    const counts = {};
    for (const m of Object.values(snap.members)) { if (m.helperOf) continue; const k = snap.mode === "space" ? m.team : HOME_ROOM[m.team] ?? m.team; counts[k] = (counts[k] ?? 0) + 1; if (m.act === "needs") counts.waiting = (counts.waiting ?? 0) + 1; }
    const actors = [...sim.actors.values()].sort((a, b) => a.order - b.order);
    const ghost = (a) => snap.members[a.id] ?? { id: a.id, name: snap.names[a.id] ?? a.id, team: "staff", act: "idle", note: "", role: "" };
    // which screens are lit, and which doors stand open
    const seated = new Map();
    const open = new Set();
    for (const a of actors) {
      const g = a.goal, m = snap.members[a.id];
      if (a.moving && a.legs.length && a.legs[0].zone !== a.zone) { open.add(a.zone); open.add(a.legs[0].zone); }
      if (!m || a.moving || !g?.desk) continue;
      seated.set(`${g.deskRoom}:${g.desk.i}`, g.pose === "slump" ? "alert" : g.pose === "sleep" ? "sleep" : stance(a, m).motion === "type" ? "type" : "read");
    }
    const select = (id, cx) => { this.ui.sel = this.ui.sel === id ? null : id; this.ui.room = null; cx.notify(); };
    const hover = (id, on, cx) => { const next = on ? id : (this.ui.hover === id ? null : this.ui.hover); if (next !== this.ui.hover) { this.ui.hover = next; cx.notify(); } };
    const pickRoom = (key, cx) => { this.ui.room = this.ui.room === key ? null : key; this.ui.sel = null; cx.notify(); };
    const focus = new Set([this.ui.hover, this.ui.sel, this.ui.hi].filter(Boolean));
    const bubbles = layoutBubbles(G, actors, ghost, snap, this.stage, plateRects(G, o, counts), focus);
    const compact = G.u < 1.1;
    // focused people are drawn last, so their bubble is on top
    const tagOrder = [...actors].sort((a, b) => focus.has(a.id) - focus.has(b.id));
    const bodies = actors.map((a) => { const p = a.moving && a.legs.length ? a.legs[0] : a; return { x: p.x, y: p.y, el: drawBody(G, a, ghost(a), this.ui.sel === a.id ? "sel" : this.ui.hi === a.id ? "hi" : null, t) }; });
    stage = stage.children(drawFloors(G, o, t, { counts, selRoom: this.ui.room, onRoom: pickRoom, open }))
      .children(drawScene(G, o, t, { selRoom: this.ui.room }, seated, bodies))
      .children(drawFlashes(G, o, sim.effects))
      .children(drawPlates(G, o, t, { counts, selRoom: this.ui.room, onRoom: pickRoom }))
      .children(drawMood(G, o, snap, t, this.stage))
      .children(tagOrder.map((a) => drawTag(G, a, ghost(a), t, {
        compact, onSelect: select, onHover: hover, bubble: bubbles.get(a.id), wait: needsWait(this, a.id),
        star: sim.effects.find((e) => e.kind === "star" && e.who === a.id)?.text,
      })))
      .children(drawEffects(G, o, sim, t, this.stage));
    if (snap.mode === "space" && levelOf(this.ui, snap) === "wall") stage = stage.child(wallView(t, snap, this.ui, Date.now() / 1000, this.stage, (id, cx) => { this.ui.sel = this.ui.sel === id ? null : id; this.ui.room = null; cx.notify(); }));
    const bar = snap.mode === "space" ? replayBar(t, this.hist, this.ui, Date.now() / 1000, this.stage.width, (at, cx) => this.replayTo(at, cx), checking()) : null;
    if (bar) stage = stage.child(bar);
    if (snap.mode === "space" && actors.length === 0) {
      stage = stage.child(h_flex().absolute().left(0).w(this.stage.width).bottom(14).justify_center()
        .child(div().px(12).h(24).flex().items_center().rounded(12).bg(t.popover).border_1().border_color(t.border).text_size(12).text_color(t.muted).whitespace_nowrap()
          .child(snap.space ? "No agents in this space yet. Start one in a tab and it walks in." : "No space to show yet.")));
    }
    stage = stage.children(needsToast(this, t, this.stage));
    if (checking()) stage = stage.children(this.gallery(G, t));
    // floating cards: one person, one room, or the end summary
    const sel = this.ui.sel && snap.members[this.ui.sel];
    const place = (card, right) => div().absolute().bottom(10).when(right, (el) => el.right(10)).when(!right, (el) => el.left(10)).child(card);
    if (sel) {
      const a = sim.actors.get(sel.id);
      const onLeft = a ? G.X((a.moving && a.legs.length ? a.legs[0] : a).x, (a.moving && a.legs.length ? a.legs[0] : a).y) < this.stage.width / 2 : false;
      stage = stage.child(place(this.memberCard(t, sel), onLeft));
    } else if (this.ui.room && o.rooms[this.ui.room]) {
      const r = o.rooms[this.ui.room];
      stage = stage.child(place(this.roomCard(t, this.ui.room), G.X(r.x + r.w / 2, r.y + r.h / 2) < this.stage.width / 2));
    }
    return stage;
  }

  /** Check only: one of every pose and effect, so `herdr-app check` validates them all in the real runtime. */
  gallery(G, t) {
    const poses = [
      { moving: true, dir: "left" }, { moving: true, dir: "right" }, { moving: true, dir: "up" }, { moving: true, dir: "down" },
      { goal: { pose: "sleep", desk: { col: 1 } } }, { goal: { pose: "sleep-front" } }, { goal: { pose: "cheer" } }, { goal: { pose: "slump" } },
      { goal: { pose: "talk", face: "left" } }, { goal: { pose: "work", face: "up" } }, { goal: { pose: "stand", face: "right" } },
      { goal: { pose: "sit", desk: { col: 0 } } }, { moving: true, dir: "up", leaving: true }, { goal: { pose: "sofa" } }, { goal: { pose: "coffee" } },
    ];
    const acts = ["code", "idle", "review", "meeting", "needs", "needs", "done", "error", "meeting", "plan", "queued", "read", "idle", "idle", "idle"];
    const out = [];
    poses.forEach((p, i) => {
      const a = { id: `pose${i}`, x: 20 + i * 26, y: 60, zone: "hall", legs: p.moving ? [{ x: 30 + i * 26, y: 70, zone: "hall" }] : [], dur: 600, ease: ["linear", "ease-in", "ease-out", "ease-in-out"][i % 4], order: i, goal: { zone: "hall", face: "down", ...(p.goal ?? {}) }, moving: !!p.moving, dir: p.dir ?? "down", leaving: !!p.leaving };
      const m = { id: a.id, name: `Pose ${i}`, team: ["command", "staff", "qa", "backend"][i % 4], act: acts[i], note: "", role: "", isHead: i === 0, isLead: i === 1 };
      out.push(drawBody(G, a, m, i === 2 ? "sel" : i === 3 ? "hi" : null, t), drawTag(G, a, m, t, {
        compact: i % 5 === 4, onSelect: () => {}, onHover: () => {}, star: i === 3 ? "T1 done" : null,
        bubble: i % 2 ? { x: 10 + i * 20, y: 30, w: 90, h: 17, text: "A bubble", forced: i === 1 } : null,
      }));
    });
    return out.concat(drawParty(G, this.office, this.stage));
  }

  // ---------------------------------------------------------------- cards
  cardBox(t, color, title, sub, onClose) {
    return v_flex().w(320).max_h(Math.max(160, (this.stage?.height ?? 600) - 30)).rounded(8).bg(t.popover).border_1().border_color(color).shadow_md().overflow_hidden()
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .child(h_flex().w_full().px(10).h(30).gap(8).items_center().flex_none().bg(alpha(color, 0.22)).border_b_1().border_color(alpha(color, 0.5))
        .child(div().w(4).h(16).rounded(2).flex_none().bg(color))
        .child(div().text_size(13).font_semibold().flex_none().child(title))
        .child(div().flex_1().min_w(0).text_size(11).text_color(t.muted).truncate().child(sub ?? ""))
        .child(this.button(t, `vo-close-${title}`, "Close", onClose)));
  }

  row(t, k, v, color) {
    return h_flex().w_full().gap(6).items_start().child(div().w(58).flex_none().text_size(10).text_color(t.dim).child(k))
      .child(div().flex_1().min_w(0).text_size(11).text_color(color ?? t.foreground).child(v));
  }


  /** Space mode: what is known about one agent, without asking it anything. */
  agentCard(t, m) {
    const s = this.snap;
    const now = Date.now() / 1000;
    const word = { working: "Working", blocked: "Waiting for you", done: "Finished", idle: "Resting", error: "Error" }[m.state] ?? m.state;
    const boss = m.helperOf ? s.names[m.helperOf] ?? m.helperOf : null;
    const mine = [];
    for (let i = s.events.length - 1; i >= 0 && mine.length < 5; i--) {
      if (s.events[i].by !== m.id) continue;
      const l = eventLine(s.events[i], s.names);
      if (l) mine.push(h_flex().w_full().gap(6).child(div().w(30).flex_none().text_size(10).text_color(t.dim).child(clock(s.events[i]))).child(div().flex_1().min_w(0).text_size(11).text_color(t.muted).child(l.text)));
    }
    return this.cardBox(t, m.act === "needs" || m.act === "error" ? t.blocked : teamColor(m.team), m.name, boss ? `helper of ${boss}` : m.role, (cx) => { this.ui.sel = null; cx.notify(); })
      .child(v_flex().id(`vo-card-${m.id}`).w_full().p(10).gap(4).overflow_y_scrollbar()
        .child(this.row(t, "Status", m.shell ? "Plain terminal, no agent" : `${word} for ${fmtSpan(now - m.since)}`, m.act === "needs" || m.act === "error" ? t.blocked : null))
        .when(!!m.kind, (el) => el.child(this.row(t, "Kind", m.kind.label)))
        .child(this.row(t, "Now", m.line))
        .when(!!m.said && m.act !== "needs", (el) => el.child(this.row(t, "Last said", m.said)))
        .when(m.subtasks.length > 0, (el) => el.child(this.row(t, "Sub-tasks", m.subtasks.slice(0, 4).map((r) => `${r.title}${r.state === "working" ? "" : ` (${r.state})`}`).join(" · "))))
        .when(m.helpers.length > 0, (el) => el.child(this.row(t, "Helpers", m.helpers.map((h) => `${s.names[h] ?? h}${s.members[h] ? ` (${s.members[h].state})` : ""}`).join(", "))))
        .child(this.row(t, "Where", `${roomName(m.project)}${m.worktree ? ` · worktree ${m.worktree}` : ""}${m.ticket ? ` · ${m.ticket}` : ""}`))
        .child(this.row(t, "Herdr tab", m.tab ? `${s.space?.name ?? ""} / ${m.tab}` : boss ? `No tab: runs under ${boss}` : "Not on screen", m.tab ? null : t.dim))
        .when(!m.shell, (el) => el.child(this.row(t, "Session", `${m.turns != null ? `${m.turns} turns` : "turns unknown"}${m.hired ? ` · started ${fmtSpan(now - m.hired)} ago` : ""} · ${m.role}`)))
        .when(mine.length > 0, (el) => el.child(div().mt(4).text_size(10).font_semibold().text_color(t.dim).child("Seen while this view was open")).children(mine))
        .child(h_flex().w_full().mt(6).gap(6)
          .child(this.button(t, `vo-go-${m.id}`, "Go to terminal", () => run(m.helperOf ? "agent.focus" : "pane.focus", { terminal: m.term }), true))
          .child(this.button(t, `vo-peek-${m.id}`, "Peek", () => run("terminal.peek", { terminal: m.term })))));
  }

  memberCard(t, m) {
    return this.agentCard(t, m);
  }


  roomCard(t, key) {
    const s = this.snap, o = this.office;
    const mem = Object.values(s.members);
    const team = mem.filter((m) => (HOME_ROOM[m.team] ?? m.team) === key);
    const here = [...this.sim.actors.values()].filter((a) => !a.moving && a.zone === key).map((a) => s.members[a.id]).filter(Boolean);
    const visitors = here.filter((m) => !team.includes(m));
    const person = (m, where) => h_flex().id(`vo-rc-${key}-${m.id}`).w_full().gap(6).items_center().cursor_pointer().hover((st) => st.bg(t.hover))
      .on_click((_e, cx) => { cx.stop_propagation(); this.ui.sel = m.id; this.ui.room = null; cx.notify(); })
      .child(image(`${S}i-${ACT_ICON[m.act] ?? "code"}.svg`).w(11).h(10).flex_none())
      .child(div().text_size(11).font_semibold().flex_none().child(m.name))
      .child(div().flex_1().min_w(0).text_size(11).text_color(t.muted).truncate().child(where ?? actLine(m, s)));
    const elsewhere = (m) => { const a = this.sim.actors.get(m.id); const z = a?.goal?.zone; return z && z !== key && z !== "hall" ? `${actLine(m, s)} · in ${roomName(z).toLowerCase()}` : null; };
    const head = (text) => div().mt(4).text_size(10).font_semibold().text_color(t.dim).child(text);
    const aboutKeys = { waiting: "They stopped and wait for your answer", lounge: "Idle members wait here" };
    const about = aboutKeys[key] ?? `${team.length} on the team`;
    let body = v_flex().id(`vo-roomcard-${key}`).w_full().p(10).gap(3).overflow_y_scrollbar();
    if (team.length) body = body.child(head("The team")).children(team.map((m) => person(m, elsewhere(m))));
    if (visitors.length) body = body.child(head("Visiting now")).children(visitors.map((m) => person(m)));
    if (!team.length && !visitors.length) body = body.child(div().text_size(11).text_color(t.dim).child("Nobody is here right now"));
    return this.cardBox(t, teamColor(key), roomName(key), about, (cx) => { this.ui.room = null; cx.notify(); }).child(body);
  }


  // ---------------------------------------------------------------- the panel
  section(t, key, title, count, rows, color) {
    const open = this.ui.open[key];
    return v_flex().w_full().flex_none()
      .child(h_flex().id(`vo-sec-${key}`).w_full().px(10).h(26).gap(6).items_center().bg(t.chrome).border_b_1().border_color(t.border).cursor_pointer()
        .on_click((_e, cx) => { this.ui.open[key] = !open; cx.notify(); })
        .child(div().text_size(10).text_color(t.dim).w(8).child(open ? "▾" : "▸"))
        .child(div().text_size(11).font_semibold().text_color(color ?? t.muted).child(title))
        .child(div().flex_1())
        .child(div().text_size(11).text_color(t.dim).child(String(count))))
      .when(open, (el) => el.children(rows));
  }


  panel(t, full) {
    const s = this.snap;
    const now = Date.now() / 1000;
    const mem = Object.values(s.members).sort((a, b) => (a.team !== "command") - (b.team !== "command") || a.team.localeCompare(b.team) || (b.isLead - a.isLead) || a.id.localeCompare(b.id));
    const spaceMode = s.mode === "space";
    const alarm = (m) => ["blocked", "error", "needs"].includes(m.act);
    const tone = (m) => (alarm(m) ? t.blocked : m.act === "done" ? t.done : ["idle", "queued", "asleep"].includes(m.act) ? t.idle : t.working);
    if (spaceMode) mem.sort((a, b) => alarm(b) - alarm(a) || (a.helperOf ? 1 : 0) - (b.helperOf ? 1 : 0) || a.name.localeCompare(b.name));
    const max = Math.max(1, ...mem.map((m) => m.tokens));
    const line = (c) => alpha(t.border, 0.5);
    const crew = mem.map((m) => {
      const sel = this.ui.sel === m.id;
      return v_flex().id(`vo-crew-${m.id}`).w_full().px(10).py(5).gap(2).border_b_1().border_color(line()).cursor_pointer()
        .bg(sel ? t.selected : alpha(t.surface, 0)).hover((st) => st.bg(t.hover))
        .on_click((_e, cx) => { this.ui.sel = sel ? null : m.id; this.ui.room = null; cx.notify(); })
        .on_hover((on, cx) => { const next = on ? m.id : (this.ui.hi === m.id ? null : this.ui.hi); if (next !== this.ui.hi) { this.ui.hi = next; cx.notify(); } })
        .child(h_flex().w_full().gap(6).items_center()
          .child(div().w(4).h(14).rounded(2).flex_none().bg(teamColor(m.team)))
          .child(div().text_size(12).font_semibold().flex_none().child(m.name))
          .when(m.isHead || m.isLead, (el) => el.child(image(`${S}${m.isHead ? "p-crown" : "p-star"}.svg`).w(9).h(m.isHead ? 5 : 8).flex_none()))
          .child(div().flex_1().min_w(0).text_size(11).text_color(t.muted).truncate().child(spaceMode ? (m.helperOf ? `helper of ${s.names[m.helperOf] ?? ""}` : [m.shell ? "shell" : m.kind?.label, m.ticket, m.worktree ? "worktree" : roomName(m.project)].filter(Boolean).join(" · ")) : (m.title || m.role)))
          .when(!spaceMode, (el) => el.child(div().w(34).h(4).rounded(2).flex_none().bg(t.raised).overflow_hidden().child(div().h_full().w(Math.round(34 * m.tokens / max)).bg(teamColor(m.team))))
            .child(div().w(30).text_size(10).text_color(t.dim).flex_none().child(fmtTokens(m.tokens))))
          .when(spaceMode, (el) => el.child(div().text_size(10).text_color(alarm(m) ? t.blocked : t.dim).flex_none().child(fmtSpan(now - m.since)))))
        .child(h_flex().w_full().gap(5).items_center().pl(10)
          .child(div().size(6).rounded_full().flex_none().bg(tone(m)))
          .child(image(`${S}i-${ACT_ICON[m.act] ?? "code"}.svg`).w(11).h(10).flex_none())
          .child(div().flex_1().min_w(0).text_size(11).text_color(alarm(m) ? t.blocked : t.foreground).truncate().child(actLine(m, s)))
          .when(spaceMode && (this.hist.span(now) >= 30 || checking()), (el) => el.child(sparkline(t, this.hist, m.id, now))));
    });
    const feed = [];
    for (let i = s.events.length - 1; i >= 0 && feed.length < 30; i--) {
      const e = s.events[i];
      const l = eventLine(e, s.names);
      if (!l) continue;
      const who = l.who && s.members[l.who] ? l.who : null;
      feed.push(h_flex().id(`vo-feed-${i}`).w_full().px(10).py(4).gap(6).items_start().border_b_1().border_color(line())
        .bg(who && this.ui.hi === who ? t.hover : alpha(t.surface, 0))
        .on_hover((on, cx) => { const next = on ? who : (this.ui.hi === who ? null : this.ui.hi); if (next !== this.ui.hi) { this.ui.hi = next; cx.notify(); } })
        .child(div().w(30).flex_none().text_size(10).text_color(t.dim).child(clock(e)))
        .child(image(`${S}i-${l.icon}.svg`).w(11).h(10).mt(2).flex_none())
        .child(div().flex_1().min_w(0).text_size(11).text_color(t.foreground).child(clip(l.text, 130))));
    }
    const empty = (text) => [div().px(10).py(6).text_size(11).text_color(t.dim).child(text)];
    return v_flex().id("vo-panel").h_full().flex_none().w(full ? "100%" : PANEL_W).bg(t.surface).border_l_1().border_color(t.border).overflow_y_scrollbar()
      .child(this.section(t, "crew", spaceMode ? "Agents, and how long in that state" : "Crew", mem.length, crew.length ? crew : empty(spaceMode ? "No agents in this space" : "Nobody is on the crew now")))
      .child(this.section(t, "feed", spaceMode ? "What changed while you watched" : "Latest, newest first", feed.length, feed.length ? feed : empty(spaceMode ? "No status changes seen yet" : "Nothing has happened yet")))
      .child(this.credit(t));
  }

  /** The small credit line at the foot of the panel: a click opens the repository. */
  credit(t) {
    return div().id("vo-credit").w_full().flex_none().px(10).py(8).text_size(10).text_color(t.dim).cursor_pointer()
      .hover((st) => st.text_color(t.foreground)).tooltip(REPO)
      .on_click((_e, cx) => { cx.stop_propagation(); cx.open_url(REPO); })
      .child("Made with ❤️ by Ibrahim Awad");
  }
}
