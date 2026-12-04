# Changelog

## 1.3.0 (2026-12-04)

- New: **a 2D / 3D switch** in the header. The flat top-down office of 1.1.0 is back as the default look;
  the isometric office of 1.2.0 is one click away. The choice is remembered across restarts and shared by
  every Office view. Everything on stage works in both looks.

## 1.2.0 (2026-12-03)

- New: **an isometric office.** The office is now drawn in three-quarter pixel art: floors, walls, desks,
  furniture and characters, with their status poses, in every view and at every zoom level. Everything
  that worked before still works.
- New: a remade banner, screenshots (dark and light), demo clip and a social preview image, all from the
  new art.

## 1.1.0 (2026-12-03)

- New: **Office: all spaces**, a view of every space at a glance. One card per space with its head count
  by state and a red mark on any space where an agent waits for you. Click a card to see that space's
  office, or "Go to this space" to switch to it. Open it from the palette, or with the `view: "spaces"`
  prop. The demo space now has invented neighbours to show it.
- New: **plain terminals on request.** "Show shells" in the header (or the `shells: true` prop) also shows
  terminals that run no agent, as quieter characters. They have no state, so they are not counted as
  working, finished or resting.
- New: **agent kinds.** When Herdr names an agent's program (for example Claude Code or Codex), its name
  appears on the name tag, in the panel and on the card. Nothing is shown where Herdr gives no name.
- New: **small panes.** The header uses shorter words and wraps instead of clipping under 520 px wide;
  the stated minimum is 380 by 230, below which the panel list stays readable.
- New: **who needs you, and for how long.** A strip under the header lists every agent waiting for you,
  the longest wait first, each with a wait timer; a quiet toast appears when an agent newly starts
  waiting. Clicking either goes to that agent's terminal.
- New: **zoom.** Four buttons in the header choose the view: Floor (the whole plan, as before), Room
  (one room close up), Desk (the selected agent's desk, following them as they walk) and Badges (one
  small badge per agent, those waiting for you first). A space with more than 30 agents opens on the
  badges by itself. The level is not stored.
- New: **replay.** A bar at the top of the office goes back through up to the last hour of what the view
  has seen, and each agent row in the panel has a small chart of its history. The history stays in
  memory and is lost when the view closes.
- Loads on Herdr 0.1.16 (the app's own check on the lowest supported version and on the newest runs on
  every push, on Linux and macOS).

## 1.0.0 (2026-12-03)

- First public version: the office of any Herdr space, with no configuration. Every agent of the space
  is a small pixel character: at a desk while it works, in the break area when it has finished or rests,
  under a storm cloud after an error, and in the "Waiting for you" room with a pulsing red badge when it
  needs your answer.
- Three palette entries: open the office for this space as a tab, look over this space in a dialog, and
  a demo space with invented agents.
- Installers for macOS and Linux (`install.sh`) and Windows (`install.ps1`), one line each.
