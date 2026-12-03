# datonefeed-plugins

[Tiếng Việt](README.vi.md)

A Claude Code marketplace listing three plugins that work alone and connect through files.

| Plugin | What it does |
|---|---|
| [html-to-code-handoff](https://github.com/datonefeed/html-to-code-handoff) | Parity audit for design handoffs: inventory the design, build against the table, have a **different** role grade it, then open every state and look. |
| [rules-to-tests](https://github.com/datonefeed/rules-to-tests) | Turn a rule people keep forgetting into a source-reading test that runs in CI without a database. |
| [ai-rules-setup](https://github.com/datonefeed/ai-rules-setup) | Organise rules and memory for AI agents in a project: three layers, one source of truth, an indexed memory store. |

This repository holds **only** the marketplace manifest. Each plugin lives in its own repository
and is installed from there.

## Install

Add the marketplace once:

```bash
claude plugin marketplace add datonefeed/claude-plugins
```

Then install the plugins you want:

```bash
claude plugin install html-to-code-handoff@datonefeed-plugins
claude plugin install rules-to-tests@datonefeed-plugins
claude plugin install ai-rules-setup@datonefeed-plugins
```

**There is no single command that installs all plugins in a marketplace.** The official docs
describe `claude plugin install <plugin>` as taking one plugin at a time, and say plainly that no
command updates every plugin at once either. Three lines is the honest version; a wrapper script
that loops would only hide that fact from you.

Inside a Claude Code session the same thing is `/plugin marketplace add …` then `/plugin install …`.

One-step form, without adding the marketplace first (Claude Code 2.1.275 and later):

```bash
claude plugin install html-to-code-handoff --marketplace datonefeed/html-to-code-handoff
```

Note it points at the **plugin's own repository**, not at this one.

## How the three fit together

```
  design file
       │
       ▼
  ① scan      html-to-code-handoff   →  parity-table v1
       ▼
  ② convert   html-to-code-handoff   →  code + @parity trace codes
       ▼
  ③ review    html-to-code-handoff   →  a different role grades it; DIFF.md
       │  ↘ a repeated mistake?
  ④ new       rules-to-tests         →  rules.json v1
       │  ↘ a lesson worth keeping?
  ⑤ memory    ai-rules-setup         →  lessons v1
```

Each arrow is **one two-line suggestion** (what to do next; how to install it and how to turn hints off), never an automatic call. Every plugin runs on its own
with the other two absent. The file formats are specified in `docs/interop.md`, which is identical
in all three repositories.

## Checking this manifest

```bash
claude plugin validate .            # also passes with --strict
```

Do **not** pass `--profile directory` here. That profile checks a *plugin* folder (one with
`.claude-plugin/plugin.json`); this repository is a *marketplace*, so the command fails with
"needs a plugin folder" and checks nothing. Validate the three plugin repositories with that
profile instead.

Also note what validation does **not** do: it reads only files inside this directory. A wrong
`repo` or a tag that does not exist in a plugin's own repository will not show up here — it
surfaces at install time. So test-install at least one plugin after changing this file.

## Pinned versions

Each entry pins `ref` to a release tag, so installing today gives you a known build rather than
whatever happens to be on `main`. **When a plugin releases a new version, bump its `ref` here** —
a stale pin means users silently keep getting the old one.

That used to say "nothing checks this automatically". Now something does:

```bash
node scripts/check-pins.mjs              # asks GitHub (needs gh); this is what CI runs
node scripts/check-pins.mjs --local ..   # reads repos already cloned next to this one
```

**It compares the pin against two things, not one** — the newest release tag, *and* the `version`
inside the repo's `plugin.json`. Comparing against the tag alone is not enough: a repo that has
bumped `plugin.json` to `0.3.0` without tagging still "matches the newest tag", so the tool would
report a pass at exactly the moment marketplace users are getting something older than the repo
ships. That is the bug this script was written for, and the first version of it measured the
wrong thing.

**The two modes read two different things, and they can disagree while both are right:**

| Mode | Reads | Answers |
|---|---|---|
| default (network) | the public repo's tags, and `plugin.json` on its **default branch** | *does someone installing from this marketplace today get what the repo ships?* |
| `--local` | `git tag -l` and `plugin.json` in the **working tree** on disk | *is the branch I have open tagged and pinned?* |

With an unpushed branch checked out, `--local` reports an error and the network mode reports a
pass. Neither is wrong. Each run prints which mode it is in, so two results never get compared
as if they measured the same thing.

It is read-only — it never edits this manifest and never creates a tag. If it cannot read a
repository's tags it says **"CHƯA KIỂM"** and exits non-zero; if it reads the tags but cannot read
`plugin.json` it says **"CHƯA SO ĐƯỢC plugin.json"** and also exits non-zero, because half a check
is not a pass any more than no check is.

## Licence

MIT. Each plugin repository carries its own copy.
