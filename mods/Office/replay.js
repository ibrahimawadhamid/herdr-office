// Office for Herdr.
// The replay scrubber (a bar at the foot of the office) and the per-agent sparklines of the panel.
// Both draw from History (history.js). Nothing here writes anything or sends anything to a terminal.
import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { alpha } from "./palette.js";
import { fmtSpan } from "./text.js";

const AMBER = "#f0a23a";
const MIN_SPAN = 30;           // seconds of history before the scrubber shows

/** The time a position on the track means: the far right is now, the far left the oldest second kept. */
export function timeAt(frac, now, span) { return now - (1 - Math.max(0, Math.min(1, frac))) * span; }

/**
 * The scrubber. `ui.at` is the moment being shown (null = live). Dragging or clicking the track sets it, "Live" clears it.
 * `change(at, cx)` is told about every change; it redraws. Returns null while there is too little history, unless `force`.
 */
export function replayBar(t, hist, ui, now, width, change, force = false) {
  const span = hist.span(now);
  if (span < MIN_SPAN && !force) return null;
  const total = Math.max(span, MIN_SPAN);
  const trackW = Math.max(60, Math.min(520, width - 270));
  const frac = ui.at == null ? 1 : Math.max(0, Math.min(1, 1 - (now - ui.at) / total));
  const live = ui.at == null;
  const set = (x, w, cx) => {
    const f = w > 0 ? x / w : 1;
    change(f >= 0.985 ? null : timeAt(f, now, total), cx);
  };
  const track = div().id("vo-replay-track").relative().w(trackW).h(20).flex_none().cursor_pointer()
    .on_mouse_down("left", (e, cx) => { if (e.local_position && e.bounds) set(e.local_position.x, e.bounds.width, cx); })
    .on_mouse_move((e, cx) => { if (e.pressed_button === "left" && e.local_position && e.bounds) set(e.local_position.x, e.bounds.width, cx); })
    .tooltip("Drag back through the last hour")
    .child(div().absolute().left(0).top(8).w(trackW).h(4).rounded(2).bg(t.raised))
    .child(div().absolute().left(0).top(8).w(Math.round(trackW * frac)).h(4).rounded(2).bg(live ? alpha(t.muted, 0.5) : AMBER))
    .child(div().absolute().left(Math.round(trackW * frac) - 5).top(4).size(12).rounded_full().bg(live ? t.muted : AMBER).border_1().border_color(t.border));
  const label = live ? `Live · ${fmtSpan(span)} kept` : `${fmtSpan(now - ui.at)} ago`;
  return h_flex().id("vo-replay").absolute().left(0).top(6).w_full().justify_center()
    .child(h_flex().h(30).px(10).gap(8).items_center().rounded(15).bg(t.popover).border_1().border_color(live ? t.border : AMBER).shadow_md()
      .child(div().text_size(11).font_semibold().text_color(live ? t.muted : AMBER).flex_none().whitespace_nowrap().child("Replay"))
      .child(track)
      .child(div().w(86).flex_none().text_size(11).whitespace_nowrap().text_color(live ? t.dim : AMBER).child(label))
      .child(div().id("vo-replay-live").px(8).h(20).flex().items_center().rounded(10).flex_none().text_size(11).cursor_pointer()
        .border_1().border_color(live ? t.border : t.accent).text_color(live ? t.dim : t.foreground).hover((st) => st.bg(t.hover))
        .tooltip("Back to what is happening now").on_click((_e, cx) => change(null, cx)).child("Live")));
}

/** A tiny bar chart of one agent over the history: resting is low, working is tall, waiting for you is tallest and red. */
export function sparkline(t, hist, id, now) {
  const levels = hist.spark(id, now);
  const tone = [t.raised, alpha(t.idle, 0.7), t.working, t.blocked];
  const high = [2, 4, 9, 13];
  return h_flex().flex_none().h(14).gap(1).items_end().tooltip("What this agent did over the time kept: resting, working, waiting for you")
    .children(levels.map((l) => div().w(3).h(high[l]).rounded(1).bg(tone[l])));
}
