// Office for Herdr.
// The two looks of the stage: "2d" (the flat top-down office of 1.1.0, the default) and "3d" (isometric).
// One module picks the drawing functions of a look, so nothing else branches on it. The choice is kept with
// Herdr's shared state (every Office view follows it and it survives a restart); where that is missing
// (Herdr 0.1.16) it lasts for the session.
import * as herdr from "herdr";
import * as iso from "./draw.js";
import * as flat from "./flat.js";

export const LOOKS = ["2d", "3d"];
const KEY = "office.look";
let session = "2d";

/** The look in use: "2d" unless the user chose "3d". */
export function getLook() {
  const v = typeof herdr.shared === "function" ? herdr.shared(KEY) : session;
  return v === "2d" || v === "3d" ? v : "2d";
}

/** Chooses a look. Never writes while `herdr-app check` runs. */
export function setLook(v) {
  if (!LOOKS.includes(v)) return;
  session = v;
  if (typeof herdr.setShared === "function" && !(typeof herdr.checking === "function" && herdr.checking())) herdr.setShared(KEY, v);
}

/** The other look. */
export const otherLook = (v) => (v === "2d" ? "3d" : "2d");

const common = (m) => ({
  geometry: m.geometry, plateRects: m.plateRects, layoutBubbles: m.layoutBubbles, drawBody: m.drawBody, drawTag: m.drawTag,
  drawFlashes: m.drawFlashes, drawEffects: m.drawEffects, drawMood: m.drawMood, drawParty: m.drawParty, stance: m.stance,
});

/** Everything under the people: floors, walls, furniture and room plates, in drawing order. bodies: [{ x, y, el }]. */
const PENS = {
  "3d": {
    ...common(iso),
    stage: (G, o, t, info, seated, bodies, flashes) => [
      iso.drawFloors(G, o, t, info), iso.drawScene(G, o, t, { selRoom: info.selRoom }, seated, bodies), flashes, iso.drawPlates(G, o, t, info),
    ],
  },
  "2d": {
    ...common(flat),
    stage: (G, o, t, info, seated, bodies, flashes) => [
      flat.drawBuilding(G, o, t, info), flat.drawDesks(G, o, seated), flashes, bodies.map((b) => b.el), flat.drawOver(G, o),
    ],
  },
};

/** The drawing functions of a look. */
export const pen = (look) => PENS[look] ?? PENS["2d"];
