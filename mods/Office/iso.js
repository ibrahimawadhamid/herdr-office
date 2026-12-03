// Office for Herdr.
// The isometric view, in one place. The floor plan stays a plain top-down grid in world units;
// only drawing maps it: a world point (x, y) lands at ((x - y) u, (x + y) u / 2) from the origin, so
// +x runs down and to the right, +y down and to the left, and bigger x + y is nearer the viewer.
import { K } from "./office.js";

/** Stage pixels of a world point under the office's scale and offset (o: { u, ox, oy }). */
export const isoX = (o, x, y) => o.ox + (x - y) * o.u;
export const isoY = (o, x, y) => o.oy + (x + y) * o.u / 2;

/** Nearness of a world point: what to sort by so the nearer thing is drawn later. */
export const depth = (x, y) => x + y;

/** The scale and offset that frame a world rectangle (walls included) in a W x H box that starts `top` px down. */
export function frameRect(r, W, H, top, pad = 6) {
  const left = r.x - (r.y + r.h), right = r.x + r.w - r.y;
  const up = (r.x + r.y) / 2 - K.WALL_H, down = (r.x + r.w + r.y + r.h) / 2;
  const u = Math.min(W / (right - left + pad), H / (down - up + pad));
  return { u, ox: W / 2 - u * (left + right) / 2, oy: top + H / 2 - u * (up + down) / 2 };
}

/** The offset that puts world point (x, y) at stage px (px, py). */
export const centreOn = (u, x, y, px, py) => ({ ox: px - (x - y) * u, oy: py - (x + y) * u / 2 });
