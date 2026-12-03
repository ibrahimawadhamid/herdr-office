// Office for Herdr.
// The main data source: an ordinary Herdr space.
// Characters are the agents (terminals that report a status) of one space, and their sub-agents.
// Everything comes from the app's live data and from read-only herdr-core calls (`hc get`, `hc read`):
// no model is called and nothing is ever sent to a session.
import { spaces, agents, terminals, panes, hc } from "herdr";

const MAX_ROOMS = 5;
const TICKET = /\b[A-Z][A-Z0-9]{1,7}-\d{1,6}\b/;
const stateOf = (t) => (typeof t?.status === "string" ? t.status : t?.status?.state) ?? t?.report?.state ?? null;
const bare = (addr) => String(addr ?? "").split("/").pop();

/** Never show anything that looks like a secret, a token, an id blob or an email. */
export function scrub(text) {
  let s = String(text ?? "").replace(/[─-╿▀-▟]/g, " ").replace(/\s+/g, " ").trim();
  if (!s) return "";
  if (/(secret|password|passwd|token|api[_-]?key|authorization|bearer|private key|otp)\b/i.test(s)) return "";
  if (/\b(sk-|ghp_|gho_|xox[abp]-|AKIA|eyJ[A-Za-z0-9_-]{8}|ocid1\.)/.test(s)) return "";
  s = s.replace(/[\w.+-]+(@|%40)[\w-]+\.[\w.-]+/g, "[email]").replace(/\b[A-Za-z0-9_+/=-]{28,}\b/g, "[…]").replace(/\b[0-9a-f]{16,}\b/gi, "[…]");
  return s.length > 110 ? s.slice(0, 109).trimEnd() + "…" : s;
}

/**
 * What kind of agent Herdr says a terminal is, as plain text; null when Herdr says nothing (older apps).
 * Only the name Herdr gives is shown: no logos, nothing guessed.
 */
export function kindOf(program, app) {
  const raw = String(program?.name ?? app ?? "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  if (!raw || /^(agent|shell|terminal)$/i.test(raw)) return null;
  const label = raw.length > 22 ? raw.slice(0, 21) + "…" : raw[0].toUpperCase() + raw.slice(1);
  const short = label.split(" ")[0].slice(0, 7);
  return { key: String(program?.key ?? app ?? raw).toLowerCase(), label, short };
}

/** The last thing the agent said on its screen: the last "●" line above the prompt. */
export function lastSaid(screen) {
  const lines = String(screen ?? "").split("\n");
  for (let i = lines.length - 1; i >= 0 && i > lines.length - 80; i--) {
    const m = /^\s*[●⏺]\s+(.{4,})$/.exec(lines[i]);
    if (m) return scrub(m[1].replace(/\s·\s[\dhms ]+$/, ""));
  }
  return "";
}

/** A short project name and a ticket key from where the agent works. */
export function placeOf(cwd, hint = "") {
  const path = String(cwd ?? "");
  const wt = /^(.*?)\/(?:\.claude\/worktrees|worktrees|wt)\/([^/]+)/.exec(path);
  const root = (wt ? wt[1] : path).replace(/\/+$/, "");
  const project = root.split("/").pop() || "home";
  const ticket = (TICKET.exec(wt ? wt[2] : "") ?? TICKET.exec(hint) ?? [null])[0];
  const isHome = !root || root === "~" || /^(\/home\/[^/]+|\/Users\/[^/]+|\/root|[A-Za-z]:\\Users\\[^\\]+)$/.test(root);
  return { project: isHome ? "home" : project, worktree: wt ? wt[2] : null, ticket };
}

// Live data, tolerant of an app version that lacks one of the calls.
const list = (fn) => { try { const v = fn(); return Array.isArray(v) ? v : []; } catch { return []; } };
const safeLive = {
  spaces: () => list(spaces), agents: () => list(agents), terminals: () => list(terminals), panes: () => list(panes),
  get: async (addr) => JSON.parse((await hc(["get", addr])).stdout),
  read: async (addr) => (await hc(["read", addr])).stdout,
};

export class SpaceBoard {
  /** `spaceId`: the space to show; null: the space this mod's own pane is in. `source`: the data (live by default). */
  constructor(spaceId, modName, source = safeLive) {
    this.spaceId = spaceId || null;
    this.modName = modName;
    this.src = source;
    this.detail = new Map();       // address -> what `hc get` said, and when
    this.prev = new Map();         // address -> last seen status
    this.since = new Map();        // address -> when we saw it enter its status (fallback clock)
    this.events = [];
    this.busy = false;
    this.dir = `space:${spaceId ?? "own"}`;
    this.missing = false;
    this.shells = false;           // also show plain shells (terminals without an agent), quietly
  }

  /** Live data is always at hand: there is nothing to wait for. */
  get ready() { return true; }

  space() {
    const all = this.src.spaces();
    if (this.spaceId) return all.find((s) => s.id === this.spaceId) ?? all.find((s) => s.name === this.spaceId) ?? null;
    return all.find((s) => s.active) ?? null;
  }

  /** The agents of the space and their sub-agents, as plain records. */
  crew() {
    const sp = this.space();
    if (!sp) return { sp: null, list: [] };
    const tabs = new Map(sp.tabs.map((t) => [t.id, t]));
    const terms = new Map(this.src.terminals().map((t) => [t.address, t]));
    const perTab = {};
    const top = this.src.agents().filter((a) => a.space === sp.id || tabs.has(a.tab));
    for (const a of top) perTab[a.tab] = (perTab[a.tab] ?? 0) + 1;
    const list = top.map((a) => {
      const t = terms.get(a.address) ?? {};
      const tab = tabs.get(a.tab);
      const alone = perTab[a.tab] === 1;
      return {
        address: a.address, status: a.status ?? stateOf(t), app: a.program?.name ?? a.app ?? "Agent", tab: tab?.name ?? a.tab_name ?? "",
        name: (alone && tab?.named !== false && tab?.name) || a.pane_name || t.name || a.title || bare(a.address), title: a.title ?? t.title ?? "",
        cwd: t.cwd ?? null, t, parent: null, kind: kindOf(a.program ?? t.program, a.app ?? t.app),
      };
    });
    // sub-agents: terminals started by one of them (and by their helpers), which have no pane of their own
    const known = new Set(list.map((x) => x.address));
    const inSpace = (addr) => known.has(addr) || [...known].some((k) => bare(k) === bare(addr) && String(k).split("/")[0] === String(addr).split("/")[0]);
    for (let round = 0; round < 3; round++) {
      for (const t of terms.values()) {
        if (known.has(t.address) || !t.parent || t.state === "finished") continue;
        const machine = String(t.address).includes("/") ? String(t.address).split("/")[0] + "/" : "";
        const parent = known.has(t.parent) ? t.parent : known.has(machine + bare(t.parent)) ? machine + bare(t.parent) : null;
        if (!parent || !inSpace(parent)) continue;
        const st = stateOf(t);
        if (!st) continue;
        known.add(t.address);
        list.push({ address: t.address, status: st, app: t.program?.name ?? t.agent ?? "Agent", tab: "", name: t.name || t.title || bare(t.address), title: t.title ?? "", cwd: t.cwd ?? null, t, parent, kind: kindOf(t.program, t.agent) });
      }
    }
    if (this.shells) {
      // plain shells: panes of the space that report no agent status; named after their tab, with what they show as their line
      const used = new Set(list.map((x) => x.address));
      const live = new Set([...used].map(bare));
      const perTabShell = {};
      const mine = this.src.panes().filter((p) => (tabs.has(p.tab) || p.space === sp.id) && p.program?.shell === true && p.terminal != null && !used.has(p.terminal) && !live.has(bare(p.terminal)));
      for (const p of mine) perTabShell[p.tab] = (perTabShell[p.tab] ?? 0) + 1;
      for (const p of mine) {
        const tab = tabs.get(p.tab);
        const alone = perTabShell[p.tab] === 1 && !list.some((x) => x.tab === tab?.name);
        const title = scrub(p.title ?? "");
        const shown = scrub(p.name ?? "") || (alone && tab?.named !== false && tab?.name) || (tab?.name ? `${tab.name} shell` : "") || title || p.program?.name || bare(p.terminal);
        list.push({ address: p.terminal, status: null, shell: true, app: p.program?.name ?? "Shell", tab: tab?.name ?? "", name: shown, title, cwd: p.cwd ?? null, t: {}, parent: null, kind: null });
      }
    }
    return { sp, list };
  }

  /** Read-only top-ups from herdr-core, a few per call: the status line, sub-task titles, time in state. */
  async enrich(now = Date.now()) {
    if (this.busy) return false;
    this.busy = true;
    let changed = false;
    try {
      const { list } = this.crew();
      let budget = 4;
      for (const a of list) {
        if (a.shell) continue;
        const d = this.detail.get(a.address);
        const inline = a.t.status_ms != null && (a.t.report?.msg != null || a.t.status?.msg != null || a.t.records != null);
        const age = d ? now - d.at : Infinity;
        const stale = !d || d.state !== a.status || (a.status === "working" && age > 30000) || age > 300000;
        if (inline || !stale || budget <= 0) continue;
        budget--;
        try {
          const g = await this.src.get(a.address);
          const next = { at: now, state: a.status, msg: g.status?.msg ?? null, title: g.title ?? null, since: g.status_ms ?? null, turn: g.turn ?? null, created: g.created_ms ?? null, cwd: g.cwd ?? g.foreground?.cwd ?? null, records: Object.values(g.records ?? {}).map((r) => ({ title: r.title, state: r.state })), said: d?.state === a.status ? d.said : null };
          // Somebody is waiting for the owner: read the screen once to say what about.
          if (a.status === "blocked" && !next.said) { try { next.said = lastSaid(await this.src.read(a.address)); } catch { next.said = ""; } }
          this.detail.set(a.address, next);
          changed = true;
        } catch { this.detail.set(a.address, { ...(d ?? {}), at: now, state: a.status }); }
      }
      for (const k of [...this.detail.keys()]) if (!list.some((a) => a.address === k)) this.detail.delete(k);
    } finally { this.busy = false; }
    return changed;
  }

  /** The one shape the whole view draws from, whatever its source. */
  snapshot(nowSec) {
    const nowMs = nowSec * 1000;
    const { sp, list } = this.crew();
    const members = {};
    const names = {};
    const stamp = (ts) => new Date(ts).toTimeString().slice(0, 8);
    const first = this.prev.size === 0 && this.events.length === 0;
    for (const a of list) {
      const d = this.detail.get(a.address) ?? {};
      const t = a.t;
      const status = a.status ?? "idle";
      if (a.shell) {
        // a plain shell: a quiet character; it has no status, so no events and no place in the tally
        const where = placeOf(a.cwd, a.name);
        names[a.address] = a.name;
        members[a.address] = {
          id: a.address, name: a.name, team: where.project, role: a.app, title: a.app, act: "idle", doing: "idle", line: a.title && a.title !== a.name ? a.title : `${a.app} prompt`,
          note: "", peer: null, mode: "pane", model: a.app, lead: null, status: "active", live: "idle", state: "idle", term: a.address, tokens: 0, hired: null, isHead: false, isLead: false,
          since: nowSec, tab: a.tab, project: where.project, worktree: where.worktree, ticket: where.ticket, turns: null, subtasks: [], helpers: [], helperOf: null, small: false,
          said: "", task: null, reviewing: null, shell: true, kind: null,
        };
        continue;
      }
      if (this.prev.get(a.address) !== status) {
        if (!first) this.events.push({ ts: nowSec, at: `0000-00-00 ${stamp(nowMs)}`, kind: this.prev.has(a.address) ? "agent.status" : "agent.join", by: a.address, status, was: this.prev.get(a.address) ?? null });
        this.prev.set(a.address, status);
        this.since.set(a.address, nowMs);
      }
      const since = (d.state === status ? d.since : null) ?? t.status_ms ?? this.since.get(a.address) ?? nowMs;
      const msg = scrub(d.msg ?? t.report?.msg ?? t.status?.msg ?? "");
      const records = (d.records ?? Object.values(t.records ?? {})).filter((r) => r?.title);
      const running = records.filter((r) => r.state === "working");
      const title = scrub(d.title ?? a.title);
      const where = placeOf(d.cwd ?? a.cwd, `${a.name} ${title}`);
      const kids = list.filter((x) => x.parent === a.address);
      const doing = msg || scrub(running[0]?.title ?? "") || (title && title !== a.name ? title : "");
      let act, line;
      if (status === "blocked") { act = "needs"; line = `Waiting for you${d.said ? `: ${d.said}` : doing ? `: ${doing}` : ""}`; }
      else if (status === "error") { act = "error"; line = "Hit an error, needs a look"; }
      else if (status === "working") { act = "code"; line = doing || "Working"; }
      else if (status === "done") { act = "done"; line = `Finished${doing ? `: ${doing}` : ""}`; }
      else { act = "idle"; line = "Resting"; }
      names[a.address] = a.name;
      members[a.address] = {
        id: a.address, name: a.name, team: a.parent ? "" : where.project, role: a.app, title: a.parent ? "Helper" : a.app, act, doing: act, line,
        note: "", peer: null, mode: a.parent ? "sub" : "pane", model: a.app, lead: a.parent, status: "active", live: status, state: status,
        term: a.address, tokens: 0, hired: (d.created ?? t.created_ms ?? 0) / 1000 || null, isHead: false, isLead: kids.length > 0,
        since: since / 1000, tab: a.tab, project: where.project, worktree: where.worktree, ticket: where.ticket, turns: d.turn ?? t.turn ?? null,
        subtasks: records.map((r) => ({ title: scrub(r.title), state: r.state })).filter((r) => r.title), helpers: kids.map((k) => k.address),
        helperOf: a.parent, small: !!a.parent, said: d.said ?? "", task: null, reviewing: null, shell: false, kind: a.kind ?? null,
      };
    }
    // Many project folders: the busiest get a room each, the rest share one.
    const size = {};
    for (const m of Object.values(members)) if (!m.helperOf) size[m.team] = (size[m.team] ?? 0) + 1;
    const keep = new Set(Object.keys(size).sort((a, b) => size[b] - size[a] || a.localeCompare(b)).slice(0, MAX_ROOMS));
    if (Object.keys(size).length > MAX_ROOMS + 1) for (const m of Object.values(members)) if (!m.helperOf && !keep.has(m.team)) m.team = "other";
    for (const m of Object.values(members)) if (m.helperOf && members[m.helperOf]) m.team = members[m.helperOf].team;
    for (const k of [...this.prev.keys()]) {
      if (members[k]) continue;
      this.events.push({ ts: nowSec, at: `0000-00-00 ${stamp(nowMs)}`, kind: "agent.leave", by: k, name: this.names?.[k] ?? bare(k) });
      this.prev.delete(k); this.since.delete(k);
    }
    this.names = { ...(this.names ?? {}), ...names };
    if (this.events.length > 300) this.events = this.events.slice(-200);
    const tally = { working: 0, blocked: 0, done: 0, idle: 0, error: 0 };
    let shells = 0;
    for (const m of Object.values(members)) { if (m.shell) shells++; else if (!m.helperOf) tally[m.state] = (tally[m.state] ?? 0) + 1; }
    return {
      mode: "space", shells, space: sp ? { id: sp.id, name: sp.name, machine: sp.machine ?? null, tabs: sp.tabs.length } : null, tally,
      info: { title: sp?.name ?? "Space" }, status: "active",
      members, tasks: [], spent: 0, budget: 0,
      events: this.events, elapsed: null, report: null,
      names: this.names,
    };
  }
}

// ------------------------------------------------------------------ an invented space, for the demo, the check and the preview
const CAST0 = [
  ["Reviewer", "shop", "working", "Reviewing the pull request for the checkout flow"],
  ["Release", "shop", "working", "Watching the staging rollout"],
  ["Support", "shop", "done", "Answered the delivery question"],
  ["Website", "website", "idle", ""],
  ["Inbox", "shop", "idle", ""],
  ["Planner", "shop", "blocked", "May I run the migration on the test database now?"],
  ["Bug fixer", "shop", "working", "Tidying the notes on past fixes"],
  ["Operations", "shop", "working", "Pulling 30 days of event logs for the test site"],
  ["Checkout", "shop/.claude/worktrees/ACME-218-cart-fixes", "done", "The cart fixes are pushed"],
  ["Tester", "shop", "error", ""],
  ["Builder", "tools", "working", "Wiring the thin client check"],
  ["Pipelines", "pipelines", "done", "Merged the approved change"],
];

// invented kinds, handed out in turn: Herdr names the program of each agent, and the first has none (older apps)
const KINDS = [["claude-code", { key: "claude-code", name: "Claude Code" }], ["codex", { key: "codex", name: "Codex" }], ["pi", { key: "pi", name: "Pi" }], ["claude-code", { key: "claude-code", name: "Claude Code" }], ["", null]];
const SHELLS = [["Logs", 0, "shop", "tail -f build.log"], ["Scratch", 10, "tools", "zsh"], ["Server", 3, "website", "npm run dev"]];

export function demoSource(crowd = 0) {
  const t0 = Date.now();
  // `crowd`: that many more invented agents, for the badge wall and the previews
  const extra = Array.from({ length: Math.max(0, Number(crowd) || 0) }, (_x, i) => [`${["Scout", "Writer", "Auditor", "Router", "Mapper", "Packer"][i % 6]} ${Math.floor(i / 6) + 1}`, ["shop", "website", "tools", "pipelines"][i % 4], ["working", "working", "idle", "done", "blocked"][i % 5], "Working through the queue"]);
  const CAST = [...CAST0, ...extra];
  const beat = () => Math.floor((Date.now() - t0) / 6000);
  const status = (i, s) => {
    const b = beat();
    if (i === 5) return b % 6 < 4 ? "blocked" : "working";
    if (i === 2) return b % 5 === 2 ? "working" : "done";
    if (i === 3) return b % 4 === 1 ? "working" : "idle";
    if (i === 0) return b % 7 === 5 ? "done" : "working";
    return s;
  };
  const sp = { id: "demo-space", name: "Agents", machine: null, active: true, tabs: CAST.map(([name], i) => ({ id: `tab${i}`, name, named: true, active: i === 0 })) };
  const term = (i) => ({ address: `t${i}`, cwd: `~/demo/${CAST[i][1]}`, state: "live", status: status(i, CAST[i][2]), status_ms: t0 - (i + 1) * 95000, turn: 40 + i * 37, created_ms: t0 - 86400000 * (i + 1), report: { msg: CAST[i][3] }, records: i === 6 ? { a: { title: "Sorting the lessons by area", state: "working" } } : null, title: CAST[i][0] });
  const helpers = () => [
    { address: "t90", parent: "t3", name: "review-lane-2", cwd: "~/demo/website", state: "live", status: "working", status_ms: t0 - 60000, turn: 3, report: { msg: "Reading the diff of the routing module" }, title: "review-lane-2" },
    { address: "t91", parent: "t10", name: "audit-scan", cwd: "~/demo/tools", state: "live", status: beat() % 3 ? "working" : "done", status_ms: t0 - 30000, turn: 1, report: { msg: "Filtering bucket changes" }, title: "audit-scan" },
  ];
  return {
    spaces: () => [sp],
    panes: () => SHELLS.map(([name, tabNo, cwd, title], i) => ({ terminal: `sh${i}`, tab: `tab${tabNo}`, space: sp.id, cwd: `~/demo/${cwd}`, status: null, program: { shell: true, key: "shell", name: "zsh" }, title, name })),
    agents: () => CAST.map(([name], i) => ({ address: `t${i}`, space: sp.id, tab: `tab${i}`, tab_name: name, status: status(i, CAST[i][2]), app: KINDS[i % KINDS.length][0], program: KINDS[i % KINDS.length][1], title: name, pane_name: null })),
    terminals: () => [...CAST.map((_c, i) => term(i)), ...helpers()],
    get: async (addr) => ({}),
    read: async () => "● May I run the migration on the test database now?\n❯ ",
  };
}
