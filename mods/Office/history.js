// Office for Herdr.
// What the view has seen of a space, kept in memory only: nothing is written to disk and nothing leaves the window.
// Each agent keeps a short list of its changes (state, what it said, its name); the last hour is kept, older entries are dropped.
// The scrubber shows the office as it was from this list, and the panel's sparklines are drawn from it.

const HOUR = 3600;
const MAX_ROWS = 600;           // changes kept per agent
/** What one agent was doing, as one of: 0 not there, 1 resting or finished, 2 working, 3 waiting for the user or in error. */
export const levelOf = (m) => (!m ? 0 : m.act === "needs" || m.act === "error" ? 3 : ["idle", "done", "asleep", "queued"].includes(m.act) ? 1 : 2);

export class History {
  constructor(cap = HOUR) {
    this.cap = cap;
    this.space = null;
    this.rows = new Map();      // address -> [{ t, m }] oldest first; m null = the agent left
    this.start = null;          // when the first sample was taken
  }

  /** Takes one snapshot of the space. Only changes are stored. Another space starts a new history. */
  record(now, snap) {
    if (snap?.mode !== "space") return;
    const id = snap.space?.id ?? null;
    if (id !== this.space) { this.space = id; this.rows.clear(); this.start = null; }
    this.start ??= now;
    const same = (a, b) => a.act === b.act && a.line === b.line && a.name === b.name && a.team === b.team && a.helperOf === b.helperOf;
    for (const m of Object.values(snap.members)) {
      const r = this.rows.get(m.id) ?? [];
      const last = r[r.length - 1];
      if (!last || !last.m || !same(last.m, m)) {
        r.push({ t: now, m });
        if (r.length > MAX_ROWS) r.splice(0, r.length - MAX_ROWS);
      }
      this.rows.set(m.id, r);
    }
    for (const [k, r] of this.rows) {
      const last = r[r.length - 1];
      if (!snap.members[k] && last?.m) r.push({ t: now, m: null });
      // drop what is older than the cap, but keep the last entry before the cut: it says where the hour began
      const cut = now - this.cap;
      let i = 0;
      while (i + 1 < r.length && r[i + 1].t <= cut) i++;
      if (i > 0) r.splice(0, i);
      if (r.length === 1 && !r[0].m && r[0].t < cut) this.rows.delete(k);
    }
  }

  /** Seconds of history there is to go back through (0 until something was seen for a while). */
  span(now) { return this.start == null ? 0 : Math.min(this.cap, Math.max(0, now - this.start)); }

  /** The agents that were there at time `t`, as the view saw them: address -> member record. */
  at(t) {
    const out = {};
    for (const [k, r] of this.rows) {
      let e = null;
      for (let i = r.length - 1; i >= 0; i--) if (r[i].t <= t) { e = r[i]; break; }
      if (e?.m) out[k] = { ...e.m, since: e.t };
    }
    return out;
  }

  /** The level of one agent in each of `n` equal slices of the last `window` seconds. */
  spark(id, now, n = 24, window = null) {
    const w = window ?? Math.max(60, this.span(now));
    const r = this.rows.get(id) ?? [];
    const out = [];
    for (let b = 0; b < n; b++) {
      const t0 = now - w + (b * w) / n, t1 = t0 + w / n;
      const time = [0, 0, 0, 0];
      for (let i = 0; i < r.length; i++) {
        const from = Math.max(r[i].t, t0), to = Math.min(r[i + 1]?.t ?? now, t1);
        if (to > from) time[levelOf(r[i].m)] += to - from;
      }
      // waiting beats working when it filled a fifth of the slice; then resting if it filled more than not being there
      const slice = w / n;
      out.push(time[3] > slice * 0.2 ? 3 : time[2] > slice * 0.2 ? 2 : time[1] > time[0] ? 1 : 0);
    }
    return out;
  }
}

/** The snapshot as it was at time `t`; the live one when `t` is empty, or when nothing is known for that moment. */
export function replaySnap(snap, hist, t) {
  if (t == null || snap?.mode !== "space" || hist.space !== (snap.space?.id ?? null)) return snap;
  const members = hist.at(t);
  if (!Object.keys(members).length) return snap;
  const tally = { working: 0, blocked: 0, done: 0, idle: 0, error: 0 };
  for (const m of Object.values(members)) if (!m.helperOf) tally[m.state] = (tally[m.state] ?? 0) + 1;
  return { ...snap, members, tally, events: snap.events.filter((e) => e.ts <= t), replay: t };
}
