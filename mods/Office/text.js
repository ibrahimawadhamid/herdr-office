// Plain words for what people are doing, and the small formatting helpers the whole view shares.

const VERB = {
  code: "Coding", read: "Reading", research: "Researching", test: "Testing", review: "Reviewing",
  meeting: "In a meeting", plan: "Planning",
  design: "Designing", write: "Writing", blocked: "Blocked", error: "Session error", idle: "On a break",
  queued: "Waiting for a seat", needs: "Needs you", done: "Finished",
};

export const ACT_ICON = {
  code: "code", read: "read", research: "research", test: "test", review: "review", meeting: "meeting",
  plan: "plan", design: "design", write: "write",
  blocked: "blocked", error: "error", idle: "idle", queued: "queued",
  needs: "blocked", done: "done",
};

export const clip = (s, n) => { s = String(s ?? "").trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; };
export const low = (s) => { s = String(s ?? "").trim(); return s ? s.charAt(0).toLowerCase() + s.slice(1) : s; };


/** One or two words: the activity only. */
export const actWord = (m) => VERB[m.act] ?? (m.act.charAt(0).toUpperCase() + m.act.slice(1));

/** One short line: what this member is doing right now. */
export function actLine(m, snap) {
  if (m.line) return m.line;                 // space mode: the line is made where the data is
  const verb = actWord(m);
  const task = m.task ? `${m.task.id} · ${m.task.title}` : "";
  switch (m.act) {
    case "queued": return verb;
    case "blocked": return m.note ? `Blocked: ${low(m.note)}` : (task ? `Blocked on ${task}` : "Blocked, needs help");
    case "error": return "Session error, needs a restart";
    case "idle": return m.note ? `On a break · ${low(m.note)}` : verb;
    case "meeting": return m.note ? `Meeting: ${low(m.note)}` : verb;
    default: return m.note ? `${verb}: ${low(m.note)}` : (task ? `${verb} ${task}` : verb);
  }
}

export const fmtTokens = (n) => {
  n = Number(n) || 0;
  if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + "M";
  if (n >= 1e3) return Math.round(n / 1e3) + "k";
  return String(n);
};

/** 95 -> "1m 35s", 4000 -> "1h 6m", 200000 -> "2d 7h". */
export const fmtSpan = (sec) => {
  sec = Math.max(0, Math.round(Number(sec) || 0));
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`;
  return `${Math.floor(sec / 86400)}d ${Math.floor((sec % 86400) / 3600)}h`;
};

/**
 * One journal event in plain words: { icon, text, who } (who: the member it is about, for highlighting).
 * Returns null for housekeeping nobody needs to see.
 */
export function eventLine(e, names) {
  const N = (k) => (k ? names[k] ?? (String(k).charAt(0).toUpperCase() + String(k).slice(1)) : "Someone");
  const by = N(e.by);
  const k = e.kind;
  const L = (icon, text, who = e.by) => ({ icon, text, who: who ?? null });
  switch (k) {
    case "agent.status":
      if (e.status === "blocked") return L("blocked", `${by} needs you`);
      if (e.status === "working") return L("code", `${by} ${e.was === "blocked" ? "got an answer and went back to work" : "started working"}`);
      if (e.status === "done") return L("done", `${by} finished`);
      if (e.status === "error") return L("error", `${by} hit an error`);
      return L("idle", `${by} is resting`);
    case "agent.join": return L("walk", `${by} joined`);
    case "agent.leave": return L("walk", `${e.name ?? by} left`, null);
    default: return null;
  }
}

export const clock = (e) => String(e.at ?? "").slice(11, 16);

/** A stable key for one event, so the view can tell the new ones from the ones it has seen. */
export const eventKey = (e) => `${e.ts}|${e.kind}|${e.by ?? ""}|${e.member ?? e.task ?? e.id ?? e.stream ?? e.subject ?? ""}`;
