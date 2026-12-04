// The simulation: where everybody is, where they are going, and the short-lived effects on stage.
// It only decides targets and timings. The motion itself is drawn natively (transitions and loops),
// so nothing here runs per frame.
import { route, seatOf, visitOf, HOME_ROOM } from "./office.js";
import { hash } from "./palette.js";

const SPEED = 46;              // world units per second

export class Sim {
  constructor() {
    this.actors = new Map();
    this.home = new Map();       // member -> { room, idx } (their own desk)
    this.alloc = {};             // spot kind -> Map(member -> index)
    this.prev = {};
    this.effects = [];
    this.banner = null;
    this.office = null;
    this.snap = null;
    this.seq = 0;
  }

  setOffice(office, now) {
    const first = !this.office;
    const changed = this.office && this.office.sig !== office.sig;
    this.office = office;
    if (changed || first) {
      this.home = new Map([...this.home].filter(([k]) => this.actors.has(k)));
      this.alloc = {};
      this.prev = {};
      for (const a of this.actors.values()) { a.goalKey = null; a.snap = true; }
      this.effects = this.effects.filter((e) => e.kind !== "mail");
    }
    if (this.snap) this.sync(this.snap, now, false);
  }

  roomFor(m) {
    const o = this.office;
    return o.rooms[HOME_ROOM[m.team] ?? m.team] ?? o.rooms.command ?? o.list.find((r) => r.kind === "desks") ?? o.rooms.lounge;
  }

  take(kind, n, id) {
    if (n <= 0) return -1;
    const map = (this.alloc[kind] ??= new Map());
    const before = this.prev[kind];
    const used = new Set();
    for (const [k, v] of map) if (k !== id) used.add(v);
    let idx = map.get(id) ?? before?.get(id);
    if (idx == null || idx >= n || used.has(idx)) {
      const held = new Set(used);
      if (before) for (const [k, v] of before) if (k !== id) held.add(v);
      idx = -1;
      for (let i = 0; i < n && idx < 0; i++) if (!held.has(i)) idx = i;
      for (let i = 0; i < n && idx < 0; i++) if (!used.has(i)) idx = i;
      if (idx < 0) idx = hash(id) % n;
    }
    map.set(id, idx);
    return idx;
  }

  homeDesk(m) {
    const room = this.roomFor(m);
    if (!room.desks.length || m.helperOf) return null;
    const cur = this.home.get(m.id);
    if (cur && cur.room === room.key && cur.idx < room.desks.length) return room.desks[cur.idx];
    const used = new Set([...this.home].filter(([k, v]) => k !== m.id && v.room === room.key).map(([, v]) => v.idx));
    for (let i = 0; i < room.desks.length; i++) {
      if (!used.has(i)) { this.home.set(m.id, { room: room.key, idx: i }); return room.desks[i]; }
    }
    return null;
  }

  /** Where a member should be, given what they are doing. */
  goal(m, snap) {
    const o = this.office;
    const home = this.roomFor(m);
    const desk = this.homeDesk(m);
    const at = (room, p, pose, extra = {}) => ({ zone: room ? room.key : "hall", x: p.x, y: p.y, pose, face: p.face ?? "up", ...extra });
    const spot = (room, list, kind, pose = "stand") => {
      if (!room || !list?.length) return null;
      const i = this.take(`${room.key}:${kind}`, list.length, m.id);
      return i < 0 ? null : at(room, list[i], list[i].pose ?? pose, { spot: i });
    };
    const lounge = () => {
      const r = o.rooms.lounge;
      const a = this.actors.get(m.id);
      if (a && a.wander != null && a.wander < r.spots.length) {
        const map = (this.alloc["lounge:spot"] ??= new Map());
        if (![...map].some(([k, v]) => k !== m.id && v === a.wander)) map.set(m.id, a.wander);
        a.wander = null;
      }
      return spot(r, r.spots, "spot");
    };
    const seat = (pose) => {
      if (!desk) return lounge();
      return at(home, { ...seatOf(desk, o.look), face: "up" }, pose, { desk, deskRoom: home.key });
    };
    // a helper stays beside whoever started it
    const boss = m.helperOf && this.actors.get(m.helperOf)?.goal;
    if (boss && snap.members[m.helperOf]) {
      const i = (snap.members[m.helperOf].helpers ?? []).indexOf(m.id);
      return { zone: boss.zone, x: boss.x + 15 + Math.max(0, i) * 11, y: boss.y + 3, pose: "stand", face: "left" };
    }
    let act = m.act;
    switch (act) {
      case "queued": return at(null, o.waitSpots[this.take("wait", o.waitSpots.length, m.id)], "stand");
      case "needs": return spot(o.rooms.waiting, o.rooms.waiting?.spots, "spot") ?? seat("slump");
      case "blocked": case "error": return seat("slump");
      case "plan": return (home.boards.length && spot(home, home.boards, "board", "work")) || seat("sit");
      case "test": {
        const qa = o.rooms.qa;
        return (qa && qa.bench.length && spot(qa, qa.bench, "bench", "work")) || seat("sit");
      }
      case "research": {
        const r = o.rooms.research;
        if (!r || home === r) return seat("sit");
        return spot(r, r.spots, "shelf", "work") ?? seat("sit");
      }
      case "meeting": return spot(o.rooms.meeting, o.rooms.meeting?.spots, "spot") ?? seat("sit");
      case "idle": case "done": return lounge() ?? seat("sit");
      default: return seat("sit");
    }
  }

  /** Brings the cast in line with a new snapshot. `first`: place everyone directly, nobody walks. */
  sync(snap, now, first) {
    this.snap = snap;
    const o = this.office;
    if (!o) return;
    const ids = Object.keys(snap.members).sort();
    for (const id of ids) this.homeDesk(snap.members[id]);
    // Spots are handed out afresh each time, preferring the one a member already had.
    this.prev = this.alloc;
    this.alloc = {};
    const wanted = new Map();
    for (const id of ids) if (!snap.members[id].helperOf) wanted.set(id, this.goal(snap.members[id], snap));
    for (const id of ids) {
      const m = snap.members[id];
      if (!m.helperOf) continue;
      const bg = wanted.get(m.helperOf);
      const i = (snap.members[m.helperOf]?.helpers ?? []).indexOf(id);
      wanted.set(id, bg ? { zone: bg.zone, x: bg.x + 15 + Math.max(0, i) * 11, y: bg.y + 3, pose: "stand", face: "left" } : this.goal(m, snap));
    }
    this.prev = this.alloc;
    for (const id of ids) {
      const g = wanted.get(id) ?? { zone: "hall", ...o.entrance, pose: "stand", face: "down" };
      let a = this.actors.get(id);
      if (!a) {
        const start = first ? g : o.outside;
        a = { id, x: start.x, y: start.y, zone: first ? g.zone : "hall", legs: [], moving: false, dir: "down", order: this.seq++, goalKey: null, nextWander: now + 6000 + (hash(id) % 9000) };
        this.actors.set(id, a);
        if (!first) {
          a.hold = now + 260;
          a.goal = { zone: "hall", x: start.x, y: start.y, pose: "stand", face: "down" };
          continue;
        }
      }
      a.leaving = false;
      a.small = !!snap.members[id].small;
      if (a.hold) continue;        // just arrived at the door: drawn there once, then walks in
      this.aim(a, g, now);
    }
    for (const a of this.actors.values()) {
      if (snap.members[a.id] || a.leaving) continue;
      a.leaving = true;
      a.goal = { zone: "hall", x: o.outside.x, y: o.outside.y, pose: "stand", face: "up" };
      a.goalKey = "out";
      this.walk(a, a.goal, now);
      this.home.delete(a.id);
    }
  }

  posAt(a, now) {
    if (!a.moving || !a.legs.length) return { x: a.x, y: a.y, zone: a.zone };
    const leg = a.legs[0];
    const k = Math.max(0, Math.min(1, (now - a.t0) / Math.max(1, a.dur)));
    return { x: a.x + (leg.x - a.x) * k, y: a.y + (leg.y - a.y) * k, zone: k >= 1 ? leg.zone : (a.zone === leg.zone ? a.zone : "hall") };
  }

  aim(a, g, now) {
    const key = `${g.zone}|${Math.round(g.x)}|${Math.round(g.y)}`;
    const same = a.goalKey === key;
    a.goal = g;
    if (same) return;
    a.goalKey = key;
    a.turn = null;
    if (a.snap) {
      a.snap = false;
      a.x = g.x; a.y = g.y; a.zone = g.zone; a.legs = []; a.moving = false;
      return;
    }
    this.walk(a, g, now);
  }

  walk(a, g, now) {
    const p = this.posAt(a, now);
    a.x = p.x; a.y = p.y; a.zone = p.zone;
    a.legs = route(this.office, p, g);
    a.moving = false;
    a.started = false;
    this.startLeg(a, now);
  }

  startLeg(a, now) {
    while (a.legs.length && Math.hypot(a.legs[0].x - a.x, a.legs[0].y - a.y) < 0.6) a.zone = a.legs.shift().zone;
    if (!a.legs.length) { a.moving = false; return; }
    const leg = a.legs[0];
    const dx = leg.x - a.x, dy = leg.y - a.y;
    a.t0 = now;
    a.dur = Math.max(120, Math.hypot(dx, dy) / SPEED * 1000);
    a.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");
    // ease out of the first step and into the last one; steady in between, so corners do not stutter
    const first = !a.started, last = a.legs.length === 1;
    a.ease = first && last ? "ease-in-out" : first ? "ease-in" : last ? "ease-out" : "linear";
    if (first || last) a.dur *= 1.18;
    a.started = true;
    a.moving = true;
  }

  /** Advances walks and effects. Returns true when something visible changed (then the view redraws). */
  tick(now) {
    let dirty = false;
    for (const a of [...this.actors.values()]) {
      if (a.hold && now >= a.hold) {
        a.hold = 0;
        const who = this.snap?.members[a.id];
        if (who) this.aim(a, this.goal(who, this.snap) ?? a.goal, now);
        dirty = true;
      }
      if (a.moving && now >= a.t0 + a.dur - (a.legs.length > 1 ? 70 : 0)) {
        const leg = a.legs.shift();
        a.x = leg.x; a.y = leg.y; a.zone = leg.zone;
        this.startLeg(a, now);
        dirty = true;
        if (!a.moving && a.leaving) this.actors.delete(a.id);
      } else if (!a.moving && a.leaving) {
        this.actors.delete(a.id);
        dirty = true;
      }
      const m = this.snap?.members[a.id];
      if (m && !a.moving && a.goal?.zone === "lounge" && ["stand", "sofa", "coffee"].includes(a.goal.pose) && now > a.nextWander) {
        const n = this.office.rooms.lounge.spots.length;
        a.nextWander = now + 6000 + (hash(a.id, Math.round(now / 1000)) % 10000);
        if (hash(a.id, Math.round(now / 700)) % 3 && a.goal.pose === "stand") {
          // a fidget: look the other way for a while
          a.turn = ["left", "right", "down"][hash(a.id, Math.round(now / 300)) % 3];
          dirty = true;
        } else if (n > 1) {
          a.wander = hash(a.id, Math.round(now)) % n;
          const g = this.goal(m, this.snap);
          if (g) { this.aim(a, g, now); dirty = dirty || a.moving; }
        }
      }
    }
    const keep = [];
    for (const e of this.effects) {
      if (e.kind === "mail" && !e.sent && now >= e.t0 + 90) { e.sent = true; dirty = true; }
      if (now >= e.until) { dirty = true; continue; }
      keep.push(e);
    }
    this.effects = keep;
    if (this.banner && now >= this.banner.until) { this.banner = null; dirty = true; }
    return dirty;
  }

  /** After the view was out of sight: put everyone where they should be by now, without replaying the walks. */
  settle() {
    for (const a of [...this.actors.values()]) {
      if (a.leaving) { this.actors.delete(a.id); continue; }
      const end = a.legs.length ? a.legs[a.legs.length - 1] : null;
      if (end) { a.x = end.x; a.y = end.y; a.zone = end.zone; }
      a.legs = [];
      a.moving = false;
    }
    this.effects = this.effects.filter((e) => e.kind !== "mail");
  }

  /** Where a named party is right now (a member, or a body like the owner). */
  whereIs(who, now) {
    const o = this.office;
    const a = this.actors.get(who);
    if (a) { const p = this.posAt(a, now); return { x: p.x, y: p.y - 14 }; }
    return { x: o.entrance.x, y: o.entrance.y - 6 };
  }

  flash(room, color, text, now, ms = 7000) {
    this.effects = this.effects.filter((e) => !(e.kind === "flash" && e.room === room));
    this.effects.push({ kind: "flash", id: `f${this.seq++}`, room, color, text, t0: now, until: now + ms });
  }

  /** A journal event that just happened: make it visible on stage. */
  event(e, now) {
    const o = this.office;
    if (!o) return;
    const say = (text, tone = "info", ms = 6000) => { this.banner = { text, tone, until: now + ms }; };
    switch (e.kind) {
      default: break;
    }
  }
}

const cap = (s) => String(s ?? "").charAt(0).toUpperCase() + String(s ?? "").slice(1);
