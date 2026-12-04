<p align="center">
  <img src="docs/banner.png" alt="Office for Herdr: your agents as people in a pixel office, shown in the flat 2D look and the isometric 3D look, with the 2D / 3D switch of the app header." width="100%">
</p>

<p align="center">
  <a href="https://github.com/ibrahimawadhamid/herdr-office/actions/workflows/check.yml"><img alt="Checks" src="https://github.com/ibrahimawadhamid/herdr-office/actions/workflows/check.yml/badge.svg"></a>
  <a href="https://github.com/ibrahimawadhamid/herdr-office/releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/ibrahimawadhamid/herdr-office?color=e8912a&label=release"></a>
  <a href="https://herdr.dev/mods/ibrahimawadhamid/herdr-office"><img alt="Herdr gallery" src="https://img.shields.io/badge/Herdr-gallery-e8912a"></a>
  <img alt="Herdr 0.1.18 or later" src="https://img.shields.io/badge/Herdr-0.1.18%2B-2b2d31">
  <img alt="macOS, Linux, Windows" src="https://img.shields.io/badge/macOS%20%C2%B7%20Linux%20%C2%B7%20Windows-2b2d31">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-2b2d31"></a>
</p>

<p align="center">
  <b>Your agents as people in a small pixel office, in two looks: flat 2D (the default) or isometric 3D.<br>
  One glance tells you who is working, who has finished, and who is waiting for you.<br>
  Switch looks with the 2D / 3D buttons in the header; the choice is remembered.</b>
</p>

<p align="center">
  <img src="docs/demo.gif" alt="Frames of the app showing the demo space in the flat 2D look, then in the isometric 3D look, then back to 2D, with the 2D / 3D switch in the header changing state. The frames were captured with the look set in the shared state, not by recording a mouse click." width="100%"><br>
  <sub>Frames from the Herdr app showing the demo space in both looks (invented names).</sub>
</p>

Office is a mod for the [Herdr](https://herdr.dev) app. Open it in any space and every agent of that
space gets a character. No setup, no configuration.

## Why you'll like it

- 🧑‍💻 **Working looks like working.** An agent at a desk is typing. One that has finished, or is
  resting, is in the break area.
- 🔴 **Waiting for you is impossible to miss.** An agent that needs your answer stands in the "Waiting
  for you" room at the front with a red pulsing badge, and shows the last thing it said.
- ⛈️ **Errors stand out.** An agent that hit an error sits slumped under a storm cloud.
- 💬 **Each one says what it is doing.** A badge with a status ring above the head, and a text bubble
  where there is room. Hover a character for the full line.
- 🏙️ **Every space at a glance.** One more view shows all your spaces side by side, with the head count
  by state and a red mark on any space where an agent waits for you. Click a space to see its office.
- ⏱️ **Who needs you, and for how long.** A strip under the header lists every agent waiting for you,
  longest wait first, with a wait timer, and a quiet toast tells you when one newly starts waiting.
- ⏪ **Replay.** Drag back through up to the last hour to see who was in which state then.
- 🏢 **Rooms come from your work.** One room per project folder the agents work in, and the office
  scales to the pane.
- 🔒 **Private by design.** No network, no telemetry, no tokens spent. It only reads what Herdr already
  shows you, and it never types into a terminal.

| 2D look (the default) | 3D look |
|---|---|
| ![Office in the flat 2D look, a screenshot of the app showing the demo space](docs/office-2d.png) | ![Office in the isometric 3D look, a screenshot of the app showing the demo space](docs/office-dark.png) |

The 3D look in the light theme:

![Office in the isometric 3D look and the light theme, a screenshot of the app showing the demo space](docs/office-light.png)

<sub>All images are screenshots of the Herdr app showing the demo space (invented names). The look switch is the **2D / 3D** pair of buttons at the top right of the Office header.</sub>

## Install in ten seconds

**macOS and Linux:**

```sh
curl -fsSL https://raw.githubusercontent.com/ibrahimawadhamid/herdr-office/main/install.sh | sh
```

**Windows (PowerShell):**

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/ibrahimawadhamid/herdr-office/main/install.ps1)))
```

That's it. Open the command palette in Herdr and type "Office". The installers copy `mods/Office` into
Herdr's mods folder and touch nothing else: no settings, keys or layouts. Running them again updates
Office in place. Needs the Herdr app 0.1.18 or later; it also loads on 0.1.16 (the app's own check, run on every push).

A mod is loaded by the Herdr app that draws the window, so install it once on every computer you look
at Herdr from. A space on another machine needs nothing on that machine.

<details>
<summary><b>Install by hand, or choose where it goes</b></summary>

Copy the `mods/Office` folder into Herdr's `mods` folder: `~/.config/herdr-app/mods/` (or
`$XDG_CONFIG_HOME/herdr-app/mods/`, or `$HERDR_APP_HOME/mods/`). Keep the folder name. Copy to a
temporary name first and then rename it, so Herdr never sees the folder without its `mod.json`.

| To | Do this |
|---|---|
| Use another Herdr folder | `HERDR_APP_HOME=/path/to/herdr-app` before the command (`-AppHome` on Windows) |
| Install under another name, when "Office" is taken by another mod | `OFFICE_NAME="Office 2"` (`-Name`) |
| Pin a version | `OFFICE_REF=v1.1.0` (`-Ref`) |
| Install from a mirror or a local archive | `OFFICE_URL=https://…/office.tar.gz` (`-Url`) |
| Show the version | `sh install.sh --version` (`-Version`) |
</details>

## Use it

Open the command palette and pick one of four entries:

| Entry | What it does |
|---|---|
| **Office: open for this space** | A tab that stays open and shows the space it lives in |
| **Office: look over this space** | A dialog over the window; Esc closes it |
| **Office: all spaces** | A tab with every space as a card: head counts by state, a red mark where someone waits for you |
| **Office: demo space** | An invented space with made-up agents, so you can see it without running any |

In the all-spaces view, click a card to see that space's office ("All spaces" in its header brings you back), or "Go to this space" to switch the app to it. Click the space name in the header to show another space. Click a character for its card and "Go to
terminal"; click a room to see who is in it.

**From a terminal**, to make the tab yourself (the second line opens the all-spaces view):

```sh
herdr-app do tab.new '{"name":"Office","mod":"Office"}'
herdr-app do tab.new '{"name":"All spaces","mod":"Office","props":{"view":"spaces"}}'
```

**For a particular space**, without leaving where you are:

```sh
herdr-app do tab.new '{"space":"<space id>","name":"Office","mod":"Office","props":{"space":"<space id or name>"},"focus":false}'
```

Without a `space` prop, a pane cannot be told which space it is in, so Office works it out: the only
space holding an Office pane, else the space in front when it first opened. Give `space` when you create
tabs for several spaces from a script.

## What you see

- **Rooms.** "Waiting for you" at the front, one room per project folder the agents work in (the five
  busiest; the rest share "Other projects"), and the break area. Desks match the head count.
- **People** are named after their tab (or pane, or terminal, when a tab holds several agents). Helpers
  an agent started (sub-agents) are smaller and stand beside it.
- **What each is doing.** The line is, in order: what the agent itself reports as its status, the title
  of a running sub-task, the terminal title. For an agent that waits for you, the last thing it said.
- **All spaces.** A header ("N need you in M spaces", or "Nobody needs you", and totals by state) and one card per space: its name, the machine when it is not this one, "in front" on the space you are looking at, one dot per agent, counts by state, and a red "N need you" with the names of those waiting. Spaces where someone waits come first, then spaces with an error.
- **Needs you.** Under the header, every agent waiting for you, longest wait first (up to six, then "+N more"), each with a red wait timer; a click goes to its terminal. A toast in the top right appears for an agent that newly starts waiting and fades after nine seconds.
- **Kinds and shells.** When Herdr names an agent's program, the name shows on the name tag, in the panel and on the card. "Show shells" in the header (or the `shells: true` prop) also shows plain terminals as quieter characters.
- **Look.** The office opens in the flat 2D look. The **2D / 3D** switch in the header changes it to the isometric 3D look (the one in the pictures above) and back; the choice is remembered and shared by every Office view. On a Herdr too old to keep it, it lasts until you close the view.
- **Zoom.** Four buttons in the header choose how close you look: Floor (the whole plan), Room (one room close up: the one you clicked, or the selected agent's, else the busiest), Desk (the selected agent's desk, following them as they walk) and Badges (one small badge per agent, those waiting for you first). The camera moves smoothly. A space with more than 30 agents opens on the badges until you pick a level; Desk with nobody selected picks the first agent waiting for you. The buttons hide on a pane under 520 px wide, and the level lasts only while the view is open.
- **Replay.** A bar at the top goes back through up to the last hour of what the view has seen: drag it or click the track, and "Live" returns to now. Each agent row in the panel has a small chart of the same history.
- **Header.** The space, a pulsing "N need you", and counts of working, finished, resting and failed.
- **Panel.** Every agent with its time in that state, those who need you first, and the status changes
  seen while the view was open.

## Good to know

- Agents are terminals that report a status to Herdr. Plain shells are shown only when you ask ("Show shells"), and have no state.
- Replay shows only what the view saw while it was open, so a fresh view has little to go back through (the bar appears after 30 seconds). It follows one space; switching space starts again.
- The smallest size Office is designed for is 380 by 230 pixels; below that the panel list stays readable.
- Time in a state is exact when Herdr reports it, else counted from when Office first saw it.
- The status feed and the replay history live in memory: they start empty each time the view opens, and nothing is written to disk.
- Motion is limited to what Herdr animates natively (position, size, opacity): no rotation, no sprite
  frames.
- **A privacy filter runs on every line taken from an agent.** Lines that mention a secret, password,
  token or key, or that carry a known credential prefix, are dropped; emails and long id-like strings are
  masked; lines are cut to about 110 characters. A filter can miss things, so read an office before you
  share a screenshot of it.
- What it reads, writes and starts is listed in [SECURITY.md](SECURITY.md).

## Uninstall

```sh
curl -fsSL https://raw.githubusercontent.com/ibrahimawadhamid/herdr-office/main/install.sh | sh -s -- --uninstall
```

On Windows, run the install line with `-Uninstall` added. From a downloaded copy: `sh install.sh --uninstall`
or `.\install.ps1 -Uninstall`.

---

<p align="center">
  Made with ❤️ by <a href="https://github.com/ibrahimawadhamid/herdr-office">Ibrahim Awad</a> · <a href="LICENSE">MIT license</a> · <a href="CHANGELOG.md">Changelog</a> · <a href="RECIPE.md">Build recipe</a>
</p>
