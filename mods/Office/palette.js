// Colours, names and looks. Everything here is plain data and pure functions.

export const TEAM_COLORS = {
  command: "#e8c45c", staff: "#96a0af",
  frontend: "#ec6e8c", backend: "#5aa0f0",
  mobile: "#fa9646", data: "#50c8be", devops: "#78c86e", qa: "#f0d250", security: "#dc5050",
  design: "#f082dc", docs: "#aabe78", research: "#828cf0", performance: "#fa783c", recon: "#78b4c8",
  systems: "#c8aa78", waiting: "#e5484d", meeting: "#7fb89a", integration: "#b57be0", lounge: "#6f9fd8",
};

export const ROOM_NAMES = {
  command: "Command", staff: "Operations",
  frontend: "Front end", backend: "Back end",
  mobile: "Mobile", data: "Data", devops: "DevOps", qa: "QA lab", security: "Security", design: "Design",
  docs: "Docs", research: "Research and survey", performance: "Performance", systems: "Systems",
  waiting: "Waiting for you", other: "Other projects", home: "Home folder", meeting: "Meeting room", integration: "Integration", lounge: "Break area",
};

// Fixed office palette: pixel art needs its own colours, the chrome around it follows the theme.
export const OFFICE = {
  wallCap: "#262a40", wallFace: "#434a69", wallLight: "#525a7d", wallSide: "#2f3450",
  corridor: "#b9b2a0", corridor2: "#aaa391", spine: "#b3ac9a",
  wood: "#c79a63", wood2: "#b98950", tile: "#cfd3dc", tile2: "#bfc4cf", carpet: "#7d3742", carpet2: "#6f2f3a",
  blue: "#5f84b8", blue2: "#5578aa", green: "#7a9f88", green2: "#6f937c", steel: "#8a93a5", steel2: "#7d8698",
  gold: "#f2c94c",
};

export const FLOORS = {
  lounge: ["blue", "blue2", "tile"],
  research: ["tile", "tile2", "tile"],
  meeting: ["green", "green2", "tile"], integration: ["steel", "steel2", "tile"], devops: ["steel", "steel2", "tile"],
  qa: ["tile", "tile2", "tile"], waiting: ["carpet", "carpet2", "tile"], command: ["wood", "wood2", "wood"],
};

const SKIN = ["#ffdbac", "#f1c27d", "#e0ac69", "#c68642", "#8d5524", "#ffcdb2"];
const HAIR = ["#281e1e", "#5a3825", "#966432", "#d2aa5a", "#78788a", "#a03228", "#1e2846", "#d86a9a"];
const PANTS = ["#323c5a", "#3c3c3c", "#5a4632", "#2f4858"];

export function hash(s, n = 0) {
  let h = 2166136261 ^ n;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return h >>> 0;
}

const EXTRA = ["#5aa0f0", "#50c8be", "#f0d250", "#ec6e8c", "#78c86e", "#fa9646", "#828cf0", "#c8aa78"];
/** Known teams have their colour; any other group (a project folder in space mode) gets a stable one. */
export function teamColor(team) { return TEAM_COLORS[team] ?? (team ? EXTRA[hash(String(team)) % EXTRA.length] : "#aab0bd"); }

export function roomName(key) {
  if (ROOM_NAMES[key]) return ROOM_NAMES[key];
  const s = String(key).replace(/[-_]+/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** How a member looks: stable per id, dressed by team, with role marks. */
export function look(m) {
  const id = m.id;
  const lk = {
    skin: SKIN[hash(id, 1) % SKIN.length],
    hair: HAIR[hash(id, 2) % HAIR.length],
    style: hash(id, 3) % 3,
    shirt: teamColor(m.team),
    pants: PANTS[hash(id, 4) % PANTS.length],
    crown: !!m.isHead, lead: !!m.isLead,
  };
  return lk;
}

export function rgb(hex) {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
const hex2 = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
export function mix(a, b, k) {
  const x = rgb(a), y = rgb(b);
  return "#" + hex2(x[0] + (y[0] - x[0]) * k) + hex2(x[1] + (y[1] - x[1]) * k) + hex2(x[2] + (y[2] - x[2]) * k);
}
export function alpha(hex, a) { return hex.slice(0, 7) + hex2(a * 255); }
export function inkOn(hex) {
  const [r, g, b] = rgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? "#1b1e2e" : "#ffffff";
}
