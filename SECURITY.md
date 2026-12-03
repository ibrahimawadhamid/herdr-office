# Security

Office runs inside the Herdr app with the access Herdr gives mods. It is written to need very little
of them:

- It reads Herdr's own live view of your spaces, tabs, panes, agents and terminals (from memory, once a
  second). The all-spaces view reads the spaces and the agents of every space the same way (from memory,
  one read of each per second; no terminal is read for it). For details it calls the read-only herdr-core commands `hc get <terminal>` (when a status
  changes, every 30 seconds for working agents, every 5 minutes otherwise, at most four per four
  seconds, none while its tab is not on screen) and, when an agent starts waiting for you, `hc read`
  once to quote its last line.
- Every line taken from an agent passes a privacy filter before it is drawn: lines that mention a
  secret, password, token or key, or that carry a known credential prefix, are dropped; emails and long
  id-like strings are masked. A filter can miss things, so read an office before you share a screenshot.
  Names are shown as they are: the names of agents, tabs and panes, the name of the project folder and
  worktree, and a ticket key found in them are not filtered.
- It keeps a short history of what it has seen (for the replay bar and the small charts) in memory only,
  per window; it is lost when the view closes, nothing is written to disk and nothing is sent anywhere. It
  holds the same shortened, filtered lines the view already shows.
- It writes no files. Its only stored value is the id of the space a pane without a `space` prop last
  showed, kept in the mod's own local storage under the key `space`.
- It acts only when you click: "Go to terminal" (`pane.focus`, or `agent.focus` for a helper agent),
  "Peek" (`terminal.peek`) and, in the all-spaces view, "Go to this space" (`space.select`, which only
  switches the space in front). Nothing is ever typed, sent or signalled to a terminal.
- It never calls a model, so it costs no tokens.
- It never reaches the network and sends no telemetry. When you click its "Made with ❤️ by Ibrahim Awad"
  credit, it asks the app to open this repository's page, and the app hands the address to your system's
  link opener. The mod starts no program itself.

The installers copy files into Herdr's `mods` folder and change nothing else. In download mode they
fetch the release archive from GitHub over HTTPS, or from the address or file you give them.

## Reporting a problem

Please report security problems privately with GitHub's "Report a vulnerability" button on this
repository's Security tab, not in a public issue. You'll get a reply as soon as possible, and a fix in a
new release with a note in [CHANGELOG.md](CHANGELOG.md).
