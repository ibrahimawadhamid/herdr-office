// Office for Herdr: where this copy lives.
// The folder name is taken from where the mod was loaded, so a copy installed under another name
// (to avoid a clash) still finds its own sprites and its own panes.
export const VERSION = "1.2.0";
export const REPO = "https://github.com/ibrahimawadhamid/herdr-office";
export const SELF = (() => {
  const m = /[\\/]mods[\\/]([^\\/?#]+)[\\/][^\\/?#]+\.js/.exec(new Error().stack || "");
  if (!m) return "Office";
  try { return decodeURIComponent(m[1]); } catch { return m[1]; }
})();
export const S = `mods/${SELF}/sprites/`;
