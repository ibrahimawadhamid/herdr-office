// Office for Herdr.
// Who is waiting for the user: the "needs you" strip, the wait timer above a waiting head, and a quiet toast
// when someone becomes blocked. Everything is drawn from the snapshot the view already holds: nothing is
// read from a terminal and nothing is sent to one. "Go to terminal" is as far as a click goes.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { run, checking } from "herdr";
import { alpha } from "./palette.js";
import { clip } from "./text.js";

const TOAST_MS = 9000;
const TOAST_MAX = 3;
const STRIP_MAX = 6;

/** A wait as plain words, by the minute: no per-second redraws. */
export function waitText(sec) {
  const m = Math.max(0, Math.floor(sec / 60));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

/** The agents waiting for the user, the longest wait first. Space mode only. */
export function waiting(snap, nowSec) {
  if (!snap || snap.mode !== "space") return [];
  return Object.values(snap.members).filter((m) => m.act === "needs")
    .sort((a, b) => (a.since ?? nowSec) - (b.since ?? nowSec) || a.name.localeCompare(b.name))
    .map((m) => ({ id: m.id, name: m.name, helper: !!m.helperOf, term: m.term, text: waitText(nowSec - (m.since ?? nowSec)), line: m.said || m.line || "" }));
}

/** The wait timer text for one head, or null when it is not waiting. */
export function needsWait(view, id) {
  const m = view.snap?.members?.[id];
  if (!m || m.act !== "needs" || view.snap.mode !== "space") return null;
  return waitText(Date.now() / 1000 - (m.since ?? Date.now() / 1000));
}

/** Called after every new snapshot: remember who is blocked, and raise a toast for each newcomer. */
export function needsNote(view, snap, now) {
  const st = (view.needs ??= { prev: null, toasts: [] });
  const cur = new Set(snap.mode === "space" ? Object.values(snap.members).filter((m) => m.act === "needs").map((m) => m.id) : []);
  if (st.prev) {
    for (const id of cur) {
      if (st.prev.has(id)) continue;
      const m = snap.members[id];
      st.toasts.push({ id, name: m.name, line: m.said || m.line || "", term: m.term, helper: !!m.helperOf, until: now + TOAST_MS });
    }
    st.toasts = st.toasts.filter((x) => x.until > now).slice(-TOAST_MAX);
  }
  st.prev = cur;
}

/** Once a second: redraw when a toast has run out, so it fades away by itself. */
export function needsTick(view, cx, visible) {
  const st = view.needs;
  if (!st?.toasts.length) return;
  const now = Date.now();
  const left = st.toasts.filter((x) => x.until > now);
  if (left.length !== st.toasts.length) { st.toasts = left; if (visible) cx.notify(); }
}

const go = (n) => { if (!checking() && n.term) run(n.helper ? "agent.focus" : "pane.focus", { terminal: n.term }); };

/** The strip under the header; an empty list when nobody waits. */
export function needsStrip(view, t) {
  const list = waiting(view.snap, Date.now() / 1000);
  if (!list.length) return [];
  const chip = (n, i) => h_flex().id(`vo-need-${i}`).h(22).px(8).gap(6).items_center().rounded(11).flex_none().cursor_pointer()
    .bg(alpha(t.blocked, 0.2)).border_1().border_color(alpha(t.blocked, 0.7)).text_size(11).whitespace_nowrap()
    .hover((s) => s.bg(alpha(t.blocked, 0.35)))
    .tooltip(`${n.name}: ${n.line || "waiting for you"}\nClick to go to its terminal`)
    .on_click((_e, cx) => { cx.stop_propagation(); go(n); })
    .child(div().font_semibold().child(clip(n.name, 18))).child(div().text_color(t.muted).child(n.text));
  return [h_flex().id("vo-needs-strip").w_full().flex_none().flex_wrap().items_center().gap(6).px(12).py(4).bg(alpha(t.blocked, 0.08)).border_b_1().border_color(t.border)
    .child(div().text_size(11).font_semibold().text_color(t.blocked).flex_none().whitespace_nowrap().child("Needs you"))
    .children(list.slice(0, STRIP_MAX).map(chip))
    .when(list.length > STRIP_MAX, (el) => el.child(div().text_size(11).text_color(t.muted).flex_none().child(`+${list.length - STRIP_MAX} more`)))];
}

/** Toasts inside the stage, top right, newest last. */
export function needsToast(view, t, stage) {
  const st = view.needs;
  if (!st?.toasts.length || !stage) return [];
  const now = Date.now();
  const live = st.toasts.filter((x) => x.until > now);
  if (!live.length) return [];
  return [v_flex().id("vo-needs-toasts").absolute().right(10).top(8).gap(6).max_w(Math.max(160, Math.min(320, stage.width - 20)))
    .children(live.map((n, i) => v_flex().id(`vo-toast-${i}`).px(10).py(6).gap(1).rounded(8).bg(t.popover).border_1().border_color(t.blocked).shadow_md().cursor_pointer()
      .opacity(Math.min(1, (n.until - now) / 1500))
      .on_click((_e, cx) => { cx.stop_propagation(); go(n); })
      .child(div().text_size(12).font_semibold().truncate().child(`${n.name} needs you`))
      .when(!!n.line, (el) => el.child(div().text_size(11).text_color(t.muted).truncate().child(clip(n.line, 60))))))];
}

/** What `herdr-app check` draws: a strip and a toast from the invented space. */
export function needsCheck(view, t) {
  const st = (view.needs ??= { prev: null, toasts: [] });
  const keep = st.toasts;
  const first = Object.values(view.snap?.members ?? {}).find((m) => m.act === "needs");
  if (first) st.toasts = [{ id: first.id, name: first.name, line: first.line, term: first.term, helper: false, until: Date.now() + TOAST_MS }];
  try { return [...needsStrip(view, t), ...needsToast(view, t, { width: 600 })]; } finally { st.toasts = keep; }
}
