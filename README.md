<p align="center">
  <img src="docs/banner.png" alt="Office for Herdr: banner artwork made from the mod's own sprites: your agents as people in a small pixel office." width="100%">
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
  <b>Your agents as people in a small pixel office. One glance tells you who is working,<br>
  who has finished, and who is waiting for you.</b>
</p>

<p align="center">
  <img src="docs/demo.gif" alt="A recording of the app showing the demo space, with characters at desks while they work, a few in the break area, and one standing in the Waiting for you room with a red badge." width="100%"><br>
  <sub>A recording of the Herdr app showing the demo space (invented names).</sub>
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
- 🏢 **Rooms come from your work.** One room per project folder the agents work in, and the office
  scales to the pane.
- 🔒 **Private by design.** No network, no telemetry, no tokens spent. It only reads what Herdr already
  shows you, and it never types into a terminal.

| Dark theme | Light theme |
|---|---|
| ![Office in the dark theme, a screenshot of the app showing the demo space](docs/office-dark.png) | ![Office in the light theme, a screenshot of the app showing the demo space](docs/office-light.png) |

<sub>Both images are screenshots of the Herdr app showing the demo space (invented names).</sub>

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
Office in place. Needs the Herdr app 0.1.18 or later.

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
| Pin a version | `OFFICE_REF=v1.0.0` (`-Ref`) |
| Install from a mirror or a local archive | `OFFICE_URL=https://…/office.tar.gz` (`-Url`) |
| Show the version | `sh install.sh --version` (`-Version`) |
</details>

## Use it

Open the command palette and pick one of three entries:

| Entry | What it does |
|---|---|
| **Office: open for this space** | A tab that stays open and shows the space it lives in |
| **Office: look over this space** | A dialog over the window; Esc closes it |
| **Office: demo space** | An invented space with made-up agents, so you can see it without running any |

Click the space name in the header to show another space. Click a character for its card and "Go to
terminal"; click a room to see who is in it.

**From a terminal**, to make the tab yourself:

```sh
herdr-app do tab.new '{"name":"Office","mod":"Office"}'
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
- **Header.** The space, a pulsing "N need you", and counts of working, finished, resting and failed.
- **Panel.** Every agent with its time in that state, those who need you first, and the status changes
  seen while the view was open.

## Good to know

- Agents are terminals that report a status to Herdr. Plain shells are not shown.
- Time in a state is exact when Herdr reports it, else counted from when Office first saw it.
- The status feed lives in memory: it starts empty each time the view opens.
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
