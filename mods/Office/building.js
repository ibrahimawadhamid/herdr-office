// Office for Herdr.
// Every space at a glance: one card per space, with how many agents are in each state and a clear
// mark on every space where somebody waits for you. It uses only what the app already holds in memory
// (`spaces()` and `agents()`): no terminal is read and nothing is ever sent to a session.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { spaces, agents, run } from "herdr";
import { scrub, demoSource } from "./space.js";
import { alpha } from "./palette.js";
import { clip } from "./text.js";

const STATES = ["blocked", "error", "working", "done", "idle"];
const GAP = 10;
const CARD_MIN = 240;

// Live data, tolerant of an app version that lacks one of the calls.
const list = (fn) => { try { const v = fn(); return Array.isArray(v) ? v : []; } catch { return []; } };
const live = { spaces: () => list(spaces), agents: () => list(agents) };

const bare = (addr) => String(addr ?? "").split("/").pop();

/**
 * One record per space: who is in it by state, and who waits for you. Spaces that need you come first,
 * then spaces with an error; the rest keep the order Herdr shows them in.
 */
export function floors(src = live) {
  const all = src.spaces();
  const crew = src.agents();
  const rows = all.map((sp, order) => {
    const tabs = new Map((sp.tabs ?? []).map((x) => [x.id, x]));
    const mine = crew.filter((a) => a.space === sp.id || tabs.has(a.tab));
    const perTab = {};
    for (const a of mine) perTab[a.tab] = (perTab[a.tab] ?? 0) + 1;
    const tally = { working: 0, blocked: 0, done: 0, idle: 0, error: 0 };
    const waiting = [];
    const heads = [];
    for (const a of mine) {
      const state = STATES.includes(a.status) ? a.status : "idle";
      tally[state]++;
      heads.push(state);
      if (state !== "blocked") continue;
      const tab = tabs.get(a.tab);
      const name = (perTab[a.tab] === 1 && tab?.named !== false && tab?.name) || a.pane_name || a.title || a.tab_name || bare(a.address);
      waiting.push(clip(scrub(name), 28) || "An agent");
    }
    heads.sort((a, b) => STATES.indexOf(a) - STATES.indexOf(b));
    return { id: sp.id, order, name: String(sp.name ?? "") || "Space", machine: sp.machine ?? null, active: !!sp.active, tabs: tabs.size, total: mine.length, tally, waiting, heads };
  });
  return rows.sort((a, b) => b.tally.blocked - a.tally.blocked || b.tally.error - a.tally.error || a.order - b.order);
}

/** Changes exactly when the picture would. */
export const floorsKey = (rows) => JSON.stringify(rows.map((r) => [r.id, r.name, r.machine, r.active, r.tabs, r.heads.join(), r.waiting]));

const needWord = (n) => `${n} ${n === 1 ? "needs" : "need"} you`;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * The whole view: a header with the totals and a scrolling body, as the children of the root.
 * `o`: width and height of the pane, `tiny` (the small list mode), `shown` (id of the space whose office is
 * open behind this view), the element helpers `chip` and `button`, and what the clicks do:
 * `onOpen(row, cx)`, `onSwitch(row, cx)` (left out where the app cannot be switched), `onBack(cx)`.
 */
export function floorsView(t, rows, o) {
  const sum = { working: 0, blocked: 0, done: 0, idle: 0, error: 0 };
  let total = 0;
  for (const r of rows) { total += r.total; for (const k of STATES) sum[k] += r.tally[k]; }
  const asking = rows.filter((r) => r.tally.blocked).length;
  const label = (text) => div().text_size(11).text_color(t.muted).flex_none().whitespace_nowrap().child(text);
  const tone = { blocked: t.blocked, error: t.blocked, working: t.working, done: t.done, idle: t.idle };
  const lamp = (y) => div().size(9).rounded_full().flex_none().bg(y.blocked ? t.blocked : y.working ? t.working : t.idle)
    .when(y.blocked > 0 || y.working > 0, (el) => el.loop("opacity", { from: 0.35, to: 1, period: y.blocked ? 700 : 1400 }));
  const pill = (text, small) => div().px(small ? 7 : 10).h(small ? 18 : 22).flex().items_center().rounded(11).flex_none().bg(t.blocked).text_color("#ffffff")
    .text_size(small ? 11 : 12).font_bold().whitespace_nowrap().loop("opacity", { from: 0.65, to: 1, period: 900 }).child(text);
  const counts = (y, short) => [
    y.working > 0 ? o.chip(t, `${y.working} working`, t.working) : null,
    y.done > 0 ? o.chip(t, `${y.done} finished`, t.done) : null,
    y.idle > 0 ? o.chip(t, `${y.idle} resting`, t.idle) : null,
    y.error > 0 ? o.chip(t, short ? plural(y.error, "error") : `${y.error} with an error`, t.blocked, true) : null,
  ].filter(Boolean);

  let bar = h_flex().id("vo-all-header").w_full().flex_none().flex_wrap().items_center().gap(10).px(12).py(6).bg(t.chrome).border_b_1().border_color(t.border)
    .child(h_flex().gap(6).items_center().flex_none().child(lamp(sum)).child(div().text_size(14).font_semibold().whitespace_nowrap().child("All spaces")));
  if (sum.blocked) bar = bar.child(pill(`${needWord(sum.blocked)} in ${plural(asking, "space")}`));
  else bar = bar.child(o.chip(t, "Nobody needs you", t.done));
  if (!o.tiny) bar = bar.child(h_flex().gap(5).items_center().flex_none().child(label("Agents")).children(counts(sum)));
  bar = bar.child(label(`${plural(total, "agent")} in ${plural(rows.length, "space")}`));
  if (o.onBack) {
    if (!o.tiny) bar = bar.child(div().flex_1());
    bar = bar.child(o.button(t, "vo-all-back", "Back to the office", o.onBack));
  }

  let body = v_flex().id("vo-all").flex_1().w_full().min_h(0).overflow_y_scrollbar();
  if (!rows.length) {
    return [bar, body.child(div().p(24).text_size(12).text_color(t.muted).child("No spaces to show yet."))];
  }

  if (o.tiny) {
    // the small list mode: one line per space
    return [bar, body.children(rows.map((r, i) => h_flex().id(`vo-floor-${i}`).w_full().flex_none().px(10).py(5).gap(6).items_center()
      .border_b_1().border_color(alpha(t.border, 0.5)).bg(r.id === o.shown ? t.selected : alpha(t.surface, 0)).cursor_pointer().hover((st) => st.bg(t.hover))
      .on_click((_e, cx) => o.onOpen(r, cx))
      .child(lamp(r.tally))
      .child(div().flex_1().min_w(0).text_size(12).font_semibold().truncate().child(`${r.name}${r.machine ? ` · ${r.machine}` : ""}`))
      .when(r.tally.blocked > 0, (el) => el.child(pill(needWord(r.tally.blocked), true)))
      .when(r.tally.error > 0 && !r.tally.blocked, (el) => el.child(o.chip(t, `${r.tally.error} with an error`, t.blocked, true)))
      .child(label(r.total ? `${r.total - r.tally.idle} busy of ${r.total}` : "empty"))))];
  }

  const avail = Math.max(CARD_MIN, (o.width ?? 1000) - 2 * 12 - 12);          // side padding, and room for the scrollbar
  const cols = Math.max(1, Math.floor((avail + GAP) / (CARD_MIN + GAP)));
  const w = Math.floor((avail - GAP * (cols - 1)) / cols);
  const maxHeads = Math.max(4, Math.floor((w - 22 - 26 + 3) / 11));
  const card = (r, i) => {
    const needs = r.tally.blocked > 0;
    const on = r.id === o.shown;
    const extra = r.heads.length - maxHeads;
    return v_flex().id(`vo-floor-${i}`).w(w).flex_none().p(10).gap(6).rounded(8).bg(on ? t.selected : t.surface)
      .border_1().border_color(needs ? t.blocked : on ? t.accent : t.border).cursor_pointer().hover((st) => st.bg(t.hover))
      .tooltip(needs ? `Waiting for you: ${r.waiting.join(", ")}` : "Show the office of this space")
      .on_click((_e, cx) => o.onOpen(r, cx))
      .child(h_flex().w_full().gap(6).items_center()
        .child(lamp(r.tally))
        .child(div().flex_1().min_w(0).text_size(13).font_semibold().truncate().child(r.name))
        .when(!!r.machine, (el) => el.child(o.chip(t, `on ${clip(r.machine, 16)}`, t.muted)))
        .when(r.active, (el) => el.child(o.chip(t, "in front", t.accent))))
      .child(h_flex().w_full().h(22).gap(6).items_center()
        .when(needs, (el) => el.child(pill(needWord(r.tally.blocked))).child(div().flex_1().min_w(0).text_size(11).text_color(t.muted).truncate().child(r.waiting.join(", "))))
        .when(!needs, (el) => el.child(div().text_size(11).text_color(t.dim).child(r.total ? "Nobody needs you" : "No agents here"))))
      .child(h_flex().w_full().h(10).gap(3).items_center().overflow_hidden()
        .children(r.heads.slice(0, extra > 0 ? maxHeads - 1 : maxHeads).map((s) => div().size(8).rounded_full().flex_none().bg(tone[s])))
        .when(extra > 0, (el) => el.child(div().text_size(10).text_color(t.dim).flex_none().child(`+${extra + 1}`))))
      .child(h_flex().w_full().h(18).gap(5).items_center().overflow_hidden().children(counts(r.tally, true)))
      .child(h_flex().w_full().gap(6).items_center()
        .child(div().flex_1().min_w(0).text_size(11).text_color(t.muted).truncate().child(r.total ? `${plural(r.total, "agent")} in ${plural(r.tabs, "tab")}` : plural(r.tabs, "tab")))
        .when(!!o.onSwitch, (el) => el.child(o.button(t, `vo-floor-go-${i}`, "Go to this space", (cx) => o.onSwitch(r, cx)))));
  };
  return [bar, body.child(h_flex().w_full().flex_none().flex_wrap().items_start().gap(GAP).p(12).children(rows.map(card)))];
}

// ------------------------------------------------------------------ how the view joins the office (main.js)
const isTiny = (size) => !!size && (size.width < 380 || size.height < 230);          // the same small list mode as the office

/** Called when the office opens: the state of this view, kept on `view.all`. Safe to call again. */
export function attachSpaces(view) {
  if (view.all) return view.all;
  const demo = !!view.p?.demo;
  return (view.all = { on: view.p?.view === "spaces", demo, src: demo ? demoBuilding() : live, rows: null, key: "" });
}

/**
 * From the office's once-a-second tick, so no timer of its own: while the view is on screen, one `spaces()` and
 * one `agents()` call, and a redraw only when the picture changed.
 */
export function spacesTick(view, cx, visible) {
  const all = view.all;
  if (!all?.on || !visible) return;
  const rows = floors(all.src), key = floorsKey(rows);
  all.rows = rows;
  if (key !== all.key) { all.key = key; cx.notify(); }
}

/** The button in the header of the single-space office that leads here. */
export function spacesButton(view, t) {
  return view.button(t, "vo-all-open", "All spaces", (cx) => { const all = attachSpaces(view); all.on = true; all.rows = null; cx.notify(); });
}

/** The children of the root while the view is shown. */
export function spacesView(view, t) {
  const all = view.all;
  if (!all.rows) { all.rows = floors(all.src); all.key = floorsKey(all.rows); }
  const shown = view.snap?.space?.id ?? null;
  return floorsView(t, all.rows, {
    tiny: isTiny(view.size), width: view.size?.width, shown, chip: (...a) => view.chip(...a), button: (...a) => view.button(...a),
    onOpen: (r, cx) => {
      all.on = false;
      if (r.id === shown) { cx.notify(); return; }
      view.useSpace(r.id, cx, all.demo);
      if (all.demo) { view.board.src = all.src; if (view.ingest(Date.now())) cx.notify(); }          // the invented neighbours live in this source
    },
    onSwitch: all.demo ? null : (r) => run("space.select", { id: r.id }),
    onBack: shown ? (cx) => { all.on = false; cx.notify(); } : null,
  });
}

/** Check only: the cards, the list mode and the empty state, so `herdr-app check` validates them in the real runtime. */
export function spacesCheck(view, t) {
  const o = { width: 1000, shown: "demo-space", chip: (...a) => view.chip(...a), button: (...a) => view.button(...a), onOpen: () => {}, onSwitch: () => {}, onBack: () => {} };
  return [
    ...floorsView(t, floors(demoBuilding(8)), o), ...floorsView(t, floors(demoBuilding()), { ...o, tiny: true }),
    ...floorsView(t, [], { ...o, onBack: null }), spacesButton(view, t),
  ];
}

// ------------------------------------------------------------------ an invented building, for the demo, the check and the preview
const TOWN = [
  ["Website", null, [["Landing page", "working"], ["Copy editor", "blocked"], ["Images", "done"]]],
  ["Mobile app", null, [["Sign-in screen", "working"], ["Store listing", "idle"], ["Crash hunter", "working"], ["Translator", "done"]]],
  ["Data pipeline", "workshop", [["Nightly import", "blocked"], ["Report builder", "blocked"], ["Schema keeper", "working"]]],
  ["Docs", null, [["Guide writer", "done"], ["Link checker", "idle"]]],
  ["Billing", null, [["Invoices", "working"], ["Tax rules", "error"]]],
  ["Playground", null, [["Scratch", null]]],
  ["Research", "workshop", [["Reading list", "idle"], ["Benchmarks", "working"]]],
];
const MORE = ["Atlas", "Harbor", "Orchard", "Lantern", "Quarry", "Meadow", "Foundry", "Compass", "Juniper", "Summit", "Cinder", "Willow", "Beacon hill", "Tidepool", "Granite", "Saffron"];

/**
 * The demo space of `demoSource()` (in front), joined by several invented spaces. `more` adds that many
 * further spaces, to show how the view holds up with a long list.
 */
export function demoBuilding(more = 0) {
  const base = demoSource();
  const t0 = Date.now();
  const town = [...TOWN];
  for (let i = 0; i < more; i++) {
    const n = 1 + (i * 7) % 5;
    town.push([`${MORE[i % MORE.length]}${i >= MORE.length ? ` ${Math.floor(i / MORE.length) + 1}` : ""}`, null,
      Array.from({ length: n }, (_x, k) => [`Agent ${k + 1}`, ["working", "idle", "done", "working", i % 6 === 4 ? "blocked" : "idle"][k]])]);
  }
  const extra = town.map(([name, machine, cast], s) => ({
    space: { id: `demo-space-${s + 2}`, name, machine, active: false, tabs: cast.map(([tab], i) => ({ id: `s${s}tab${i}`, name: tab, named: true, active: i === 0 })) },
    agents: cast.filter((c) => c[1]).map(([tab, status], i) => ({ address: `s${s}t${i}`, space: `demo-space-${s + 2}`, tab: `s${s}tab${i}`, tab_name: tab, status, app: "claude-code", program: { name: "Claude Code" }, title: tab, pane_name: null })),
    terminals: cast.filter((c) => c[1]).map(([tab, status], i) => ({ address: `s${s}t${i}`, cwd: `~/demo/${name.toLowerCase().replace(/\s+/g, "-")}`, state: "live", status, status_ms: t0 - (i + 2) * 140000, turn: 12 + i * 21, created_ms: t0 - 43200000 * (i + 1), report: { msg: status === "blocked" ? "May I go on with the next step?" : status === "working" ? `Working on ${tab.toLowerCase()}` : "" }, records: null, title: tab })),
  }));
  return {
    ...base,
    spaces: () => [...base.spaces(), ...extra.map((x) => x.space)],
    agents: () => [...base.agents(), ...extra.flatMap((x) => x.agents)],
    terminals: () => [...base.terminals(), ...extra.flatMap((x) => x.terminals)],
    read: async () => "● May I go on with the next step?\n❯ ",
  };
}
