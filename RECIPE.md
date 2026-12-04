# Office

Your agents as people in a small pixel office. Open Office in any Herdr space and every agent of that space becomes a character: at a desk typing while it works, in the break area when it has finished or rests, slumped under a storm cloud after an error, and standing in the "Waiting for you" room with a red pulsing badge when it needs your answer. No setup, no configuration, no network, no tokens.

![Office](docs/office-dark.png)

## Install

macOS and Linux:

```sh
curl -fsSL https://raw.githubusercontent.com/ibrahimawadhamid/herdr-office/main/install.sh | sh
```

Windows (PowerShell):

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/ibrahimawadhamid/herdr-office/main/install.ps1)))
```

Both put the mod in Herdr's `mods` folder and check that it loads. The README says more (update, uninstall, options).

## What you see

The mod fills its pane (a tab, or a dialog over the window). Top to bottom:

1. **Header.** The space's name (click it to switch to another space), a pulsing "N need you" pill in the blocked colour when anyone waits, and counts of working, finished, resting and failed agents. Colours come from the Herdr theme (`theme()`), light or dark.
2. **The stage.** A pixel-art floor plan scaled to fit the pane, drawn in a fixed office palette (the pixel scene keeps its own colours; everything around it follows the theme). Rooms, from the front:
   - **Waiting for you**: only when someone is blocked. Carpet floor, a bench, a red pulsing badge on each person.
   - **One room per project folder** the agents work in, with desks to match the head count (at least two). The five busiest folders get a room each; the rest share "Other projects". Agents working in the home folder go to "Home folder". A project is the last part of the agent's working folder; a worktree folder (`.claude/worktrees/<name>`, `worktrees/<name>`, `wt/<name>`) belongs to its parent project.
   - **Break area**: sofa, coffee table, vending machine, water cooler. Finished and resting agents stand here.
   The plan is laid out by trying every way to cut the rooms into one to five rows and keeping the one that scales biggest.
3. **People.** 24-px sprites on a grid 1.4 times the furniture grid, stable per agent: skin, hair and hairstyle come from a hash of the address, the shirt from the project's colour. Four facings, a walking loop, a typing loop. Helpers (sub-agents) are drawn smaller and stand beside the agent that started them; an agent with helpers wears a small star.
4. **Tags.** Above each head: an activity badge (code, done, error, blocked, idle) in a status-coloured ring, a name tag, and a text bubble when there is room. Bubbles never cover each other or a room's name plate; hovering a person shows the full line.
5. **All spaces** (palette entry "Office: all spaces", or the `view: "spaces"` prop): a header ("All spaces", a pulsing red "N need you in M spaces" or "Nobody needs you", totals by state, "X agents in Y spaces") and one card per space: name, machine when not this one, "in front" on the active space, red "N need you" with the names (the privacy filter applies; a filtered name shows as "An agent"), one dot per agent, counts by state, and a "Go to this space" button (`space.select`). Spaces that need you come first, then spaces with an error, then Herdr's own order. Clicking a card shows that space's office in the same view, with "All spaces" in its header to come back. Many spaces wrap and the body scrolls; under 380 wide or 230 high each space is one line.
6. **Zoom.** Four header buttons: Floor (the whole plan), Room (the clicked room, else the selected agent's, else the busiest), Desk (the selected agent's desk, following them as they walk) and Badges (one small badge per agent, waiting ones first). The camera changes only position and size, smoothly. A space with more than 30 agents opens on Badges until a level is picked; Desk with nobody selected picks the first agent waiting for you. Hidden under 520 px wide. Nothing is stored and there is no prop or palette entry for it.
7. **Needs you strip, timers and toast.** Under the header, every agent waiting for you, longest wait first (up to six, then "+N more"); a red chip beside the head of a waiting agent shows its wait by the minute ("9 min", "1 h 5 min"). When an agent newly becomes blocked (not those already waiting when the view opened) a quiet card appears in the top right and fades after nine seconds. A click goes to the terminal; nothing is typed. Space mode only, nothing written to disk.
8. **Replay.** A "Replay" bar at the top goes back through up to the last hour of what the view has seen; drag it or click the track, "Live" returns to now. Each agent row in the panel has a small chart of the same history (resting, working, waiting for you). The history is kept in memory only, per window, and is lost when the view closes; it stores the same shortened, filtered lines the view already shows. It appears after 30 seconds and follows one space.
9. **Panel** (a "Hide panel" / "Show panel" button in the header; open by default on a wide pane, the only view on a very small one): every agent with its time in that state, those who need you first, then the status changes seen while the view was open. Clicking a person opens a card with a "Go to terminal" button and a "Peek" button; clicking a room lists who is in it.
10. **Footer credit**: a small clickable line "Made with ❤️ by Ibrahim Awad" that opens the repository page.

While the view starts it says "Opening the office". The header chip reads "Nobody needs you" when no one waits. A space with no agents shows "No agents in this space yet. Start one in a tab and it walks in."; with no space to show it says "No space to show yet."

## How it behaves

- **Which space.** The `space` prop (id or name) wins. Without it: when opened as a dialog over the window, the space in front; otherwise the only space holding an Office pane, else the space in front, else the one stored last time (`localStorage` key `space`), else the active space.
- **Who is shown.** The agents of that space (terminals that report a status to Herdr) plus their sub-agents: terminals with a parent that is already shown, a state, and no pane of their own, up to three levels deep. Plain shells (panes that report no agent status) are shown only on request, with the `shells` prop or the "Show shells" button, as quieter characters named after their pane or tab, with the terminal's title as their line; they have no state, so they are not counted. Where Herdr names an agent's program, that name is shown on the name tag, in the panel row and in a "Kind" row on the card; where it does not, nothing is shown. A tab with a single agent names the person after the tab; with several, after the pane, then the terminal, then the title.
- **Status to place.**
  - `blocked`: "Waiting for you" room, badge pulsing, line "Waiting for you: <last thing it said>".
  - `error`: slumped under a storm cloud, "Hit an error, needs a look".
  - `working`: at a desk typing, line is what the agent reports; else the title of a running sub-task; else the terminal title; else "Working".
  - `done`: break area, "Finished: <line>".
  - anything else: break area, "Resting".
- **Data and cadence.** Once a second the mod reads Herdr's live spaces, tabs, panes, agents and terminals from memory. It tops up with the read-only herdr-core call `hc get <address>` when a status changes, every 30 seconds for working agents and every 5 minutes otherwise, at most four calls per four seconds, none for a tab that is not on screen. When an agent turns blocked, one `hc read <address>` quotes its last line: the last line beginning with "●" or "⏺" in the final 80 lines of its screen. Time in a state comes from the terminal's own `status_ms` when present, else from when the view first saw the state. The status feed (join, change, leave) lives in memory and starts empty.
- **Privacy filter** (`scrub`, applied to every line from an agent): control and box-drawing characters become spaces, whitespace collapses; a line mentioning secret, password, passwd, token, api key, authorization, bearer, private key or otp is dropped entirely; a line with a known credential prefix (`sk-`, `ghp_`, `gho_`, `xox[abp]-`, `AKIA`, `eyJ` plus eight characters, `ocid1.`) is dropped; emails (also `%40`) become `[email]`; runs of 28 or more id-like characters and hex runs of 16 or more become `[…]`; lines over 110 characters are cut to 109 plus an ellipsis.
- **Motion** is declared, never driven by a timer: walking is a native transition on `left` and `top`, and limbs, screens, lights, the pulsing pill and badges are native `loop`s on opacity or position. The script only runs when something changes. No rotation, no sprite frames.
- **Actions.** "Go to terminal" runs `pane.focus` (or `agent.focus` for a helper) with the terminal address; "Peek" runs `terminal.peek`. Nothing is ever typed or sent to a terminal.
- **Storage.** The only stored value is the last space shown. The mod writes no files and starts no program; the credit line calls the app's `open_url`.
- **Demo space.** Props `{source:"space", demo:true}` replace the live data with an invented space named "Agents": twelve agents with made-up names in four project folders, two helpers, and statuses that change every six seconds (one agent keeps asking a question, one finishes and starts again, one rests). It needs no agents and is what the images in `docs/` show (screenshots and a recording of the app showing the demo space, with invented names).
- **Zoom and size.** Sizes are written at zoom 1 and divided by the app's zoom setting. The stage scales to the pane; a narrow pane shrinks the plan, never scrolls it.

## Built from

A Herdr mod: ES modules for the app's gpui-kit (QuickJS on the UI thread). No npm, no build step. The bare imports `gpui-kit`, `gpui-base` and `herdr` are provided by the app. Folder `mods/Office/` (never rename it: `self.js` finds its own name from where it was loaded, so a copy installed under another name still finds its sprites and panes):

| File | Job |
|---|---|
| `mod.json` | The manifest (below) |
| `self.js` | `VERSION`, the folder name `SELF`, the sprite folder `S` |
| `main.js` | The view: starts with the comment "Office for Herdr." (the installers recognise their own copy by it); props, state, one-second tick, header, stage, cards, panel, footer credit, and a `checking()` branch that draws every pose and state for `herdr-app check` |
| `building.js` | The all-spaces view: `floors` (the data: spaces joined with their agents), `floorsView` (the cards), `attachSpaces` (the few hooks `main.js` calls), `demoBuilding` (the demo's neighbours) |
| `zoom.js` | The zoom levels (Floor, Room, Desk, Badges), the smooth camera and the badge wall |
| `needs.js` | The needs-you strip, the wait chips and the toast |
| `history.js` | What the view has seen, in memory only (the last hour): the data of the replay bar and the sparklines |
| `replay.js` | The replay bar and the panel's small charts |
| `space.js` | `SpaceBoard`: reads the space, finds sub-agents, calls `hc get` / `hc read`, builds the snapshot the view draws; `scrub`, `lastSaid`, `placeOf`; `demoSource()` |
| `office.js` | The floor plan: room sizes from the head count, row partitions, desks, spots, walking routes, in world units |
| `sim.js` | Where each person is and is going, with short-lived effects; decides targets and timings only |
| `draw.js` | Building, furniture, bodies, tags, bubbles, effects |
| `palette.js` | Team colours, room names, the fixed office palette, stable look per agent, colour helpers |
| `text.js` | Small text helpers: clip, durations, clock, token counts, status words, activity icons |
| `sprites/*.svg` | The art: furniture, rooms' items, activity icons (`i-*`), props (`p-*`), and character layers `c-<front|back|left|right>-<skin|hair0..2|hairshade0..2|shirt|detail>` that are tinted per person |

`mod.json`, verbatim:

```json
{
  "place": "none",
  "title": "Office",
  "version": "1.3.0",
  "overlay": { "kind": "dialog", "width": 0.92, "height": 0.9 },
  "palette": [
    { "title": "Office: open for this space", "command": "tab.new", "args": { "mod": "Office", "name": "Office" }, "words": "agents office who is doing what status" },
    { "title": "Office: look over this space", "command": "mod.open", "args": { "name": "Office" }, "words": "agents office peek" },
    { "title": "Office: all spaces", "command": "tab.new", "args": { "mod": "Office", "name": "All spaces", "props": { "view": "spaces" } }, "words": "agents office every space overview who needs me waiting" },
    { "title": "Office: demo space", "command": "tab.new", "args": { "mod": "Office", "name": "Office demo", "props": { "source": "space", "demo": true } }, "words": "office demo preview" }
  ]
}
```

Props (all optional): `space` (id or name of the space to show), `view` (`"spaces"` for the all-spaces view), `source` (`"space"`, the only value), `shells` (`true` to show plain terminals from the start), `demo` (`true` for the invented space, which has seven invented neighbour spaces for the all-spaces view).

Herdr calls used: `spaces()`, `agents()`, `terminals()`, `panes()`, `focused()`, `settings()`, `theme()`, `hc([...])`, `run(command, args)` with `pane.focus`, `agent.focus`, `terminal.peek`, `localStorage`, and gpui-kit's `transition` and `loop`. Needs a Herdr app with mod panes (`tab.new` with `mod`) and native motion; checked by the app itself on 0.1.16 and the newest.

## Watch out

- **Keep the folder name `Office`.** `self.js` reads it from the stack trace; the installers rewrite the palette entries with plain text matches, so keep `"mod": "Office"` and `"name": "Office"` written exactly as above.
- **Guard every live call.** Older or newer apps may lack a record or a call: wrap `spaces()`, `agents()`, `terminals()`, `panes()` and `hc` so a missing one gives an empty list, never an error.
- **Never write to a session.** No typing, no signals. Reads of a screen happen once, only for a blocked agent.
- **Run no side effects while checking.** `herdr-app check` calls the view's `checking()` path: draw everything, start no timers and no `hc` calls there.
- **`herdr-app check` writes `jsconfig.json` and `*.d.ts`** into the folder it checks. Run it on a copy, and keep them out of git.
- **Bubbles.** Lay them out so none covers another bubble, a name plate or a label; hovering a person shows the full line. Cut lines to about 110 characters.
- **Stable looks.** Skin, hair and style depend only on the agent's address, so a person never changes looks between updates.
- **Pixel art stays crisp.** Snap world units to whole stage pixels; people use their own, larger grid (1.4 times).
- **The version lives in five places** that must agree: `self.js` (`export const VERSION = "1.3.0";`), `mod.json`, `install.sh` (`VERSION=1.2.0`), `install.ps1` (`$OfficeVersion = "1.2.0"`), and the heading in `CHANGELOG.md`.
- **Sentence case** in everything the person reads. Demo and test data use made-up names only.
- **A filter can miss things.** Say so in the README; do not promise a screenshot is safe.

## Done when

- `herdr-app check "mods/Office"` passes.
- `mod.open {name: "Office"}` opens a dialog over the window showing the space in front, with its agents as people.
- `tab.new {mod: "Office"}` opens a tab that shows the space it lives in; with props `{space: "<id>"}` it shows that space.
- The palette lists the four entries "Office: open for this space", "Office: look over this space", "Office: all spaces" and "Office: demo space", and the last opens an invented space of twelve agents and two helpers with no agents running.
- An agent reporting `blocked` stands in the "Waiting for you" room with a pulsing red badge, the header says "1 needs you", and its bubble quotes its last line; one reporting `done` is in the break area; one reporting `error` sits under a storm cloud; one reporting `working` is at a desk.
- An agent that started a helper wears a star, and the helper is drawn smaller beside it.
- A line containing "password" is not shown at all; one with an email shows `[email]`; a 200-character line is cut to 110 characters.
- `tab.new {mod: "Office", props: {view: "spaces"}}` shows every space as a card, spaces where someone waits first and marked red; clicking a card shows that space's office and "All spaces" returns; with the demo, seven neighbours are shown.
- With `shells: true` (or "Show shells"), a plain terminal appears as a quiet character named after its pane or tab, and is not counted as working, finished or resting.
- An agent that waits for you appears in the strip under the header with a wait timer; a newly waiting agent raises a toast that fades after nine seconds.
- After a minute the replay bar goes back through what the view has seen, and "Live" returns to now; nothing is written to disk.
- At 380 by 230 pixels, and at 520 pixels wide, the header wraps or shortens instead of clipping.
- The four zoom buttons switch between the whole plan, one room, one desk and a badge wall; a space with more than 30 agents opens on the badges.
- Clicking a person opens a card; "Go to terminal" focuses that terminal; "Peek" peeks it.
- With more than six project folders, the five busiest have their own room and the rest share "Other projects".
- The stage scales to a narrow pane and to a wide one without scrolling; zoom 67% changes the size, not the layout.
- Clicking the credit opens `https://github.com/ibrahimawadhamid/herdr-office`.
- The installers' marker comment "Office for Herdr" is the first comment of `main.js`.
- The mod writes no file and starts no program.
