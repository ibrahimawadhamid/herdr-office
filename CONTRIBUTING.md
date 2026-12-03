# Contributing to Office

Thanks for helping. Bug reports, ideas, docs fixes and code are all welcome. This guide keeps changes
easy to review and keeps Office quiet, private and fast for everyone who installs it.

## Before you start

- **Found a bug?** Open an issue with the bug form: your OS, your Herdr version (`herdr-app --version`)
  and what you saw. A screenshot of the demo space helps a lot.
- **Have an idea?** Open an issue with the idea form before writing code, so we can agree on the shape
  first. Small fixes can go straight to a pull request.
- **Security problem?** Don't open an issue; see [SECURITY.md](SECURITY.md).

## The rules that keep Office trustworthy

1. **Private.** No network access, no telemetry, no files written, and no programs of its own. It
   reads what Herdr shows and never types into a terminal. A change that needs more must say so in the
   README and SECURITY.md, and will get a hard look.
2. **Quiet.** Only an agent that needs the person's answer is loud. New visual noise needs a strong
   reason.
3. **Generic.** No assumptions about one person's setup: no hard-coded names, spaces, machines or paths.
4. **Fast.** Herdr interrupts slow renders. Keep per-frame work small and do the heavy work once per
   update.
5. **Native.** Use `theme()` colors for the interface (fixed colors only inside the pixel scene), write
   sizes at zoom 1, and animate only what Herdr animates natively.
6. **Compatible.** It must load on Herdr 0.1.16 and later. Guard newer APIs.

## Working on the mod

The mod is the folder `mods/Office/`: `main.js` (the view), `space.js` (reads a space), `office.js`
(floor plan), `sim.js` (who goes where), `draw.js`, `palette.js`, `text.js`, `self.js` (version and own
folder name), `mod.json` and `sprites/`. Herdr reloads a mod the moment you save it, so the quickest
loop is to work on an installed copy:

```sh
sh install.sh                                   # copy your working tree into Herdr
herdr-app check "$HOME/.config/herdr-app/mods/Office"
```

Herdr's own guide for mods is `~/.config/herdr-app/AGENTS.md`, and its APIs are in `herdr.d.ts` and
`gpui-kit.d.ts` in the same folder. The "Office: demo space" entry shows every state without real
agents. Use made-up names only in screenshots and tests.

**Please check before you open a pull request:**

- `herdr-app check "mods/Office"` passes (run it on a copy: it writes `jsconfig.json` and `*.d.ts`).
- `shellcheck -s sh install.sh` is clean, and `install.ps1` passes PSScriptAnalyzer if you touched it.
- You tried it in the app: light and dark, a narrow pane, and the demo space.
- README.md and RECIPE.md still describe what the code does. RECIPE.md is the brief another agent builds
  the mod from, and the Herdr gallery shows its first paragraph, so keep it exact.
- CHANGELOG.md has a line for anything people will notice.

CI runs the installers on Linux, macOS and Windows, loads the mod in Herdr, and checks the documents for
every pull request.

## Pull requests

- **How changes land.** The files in this repository are generated from the maintainer's own private source, so the maintainer ports an accepted change there and publishes it here. Expect a short delay between an approval and the change appearing in `main`.
- One idea per pull request, with a short description of what changes for the person using it.
- Commit messages say what and why, in plain sentences.
- Keep the folder name `mods/Office`: the mod finds its own folder from it.
- By contributing, you agree your work is released under the [MIT license](LICENSE).

## Releases

Keep the version equal in `mods/Office/self.js`, `mods/Office/mod.json`, `install.sh` and `install.ps1`,
add a `## X.Y.Z (date)` section to CHANGELOG.md, then push a signed tag `vX.Y.Z`. The release workflow
checks that they agree and publishes the GitHub release with that changelog section. The installers
download the tag matching their own version, so a release reaches people the moment it is published.

Everyone taking part is expected to follow the [code of conduct](CODE_OF_CONDUCT.md).
