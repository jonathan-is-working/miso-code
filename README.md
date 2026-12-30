<div align="center">

<img src="./miso_logo.svg" width="72" height="72" alt="Miso Code logo" />

# Miso Code

**All your coding agents, filed under the project they work on.**

[![License: MIT](https://img.shields.io/badge/license-MIT-51CD68)](./LICENSE) [![Node.js 26.15.1](https://img.shields.io/badge/node-26.15.1-795332)](./package.json)

Miso Code is a calm web interface for the coding agents already on your computer, such as Claude Code, Codex, and Antigravity. It is an unofficial fork of [T3 Code](https://github.com/pingdotgg/t3code) with a new sidebar, roomier chats, and a Gruvbox theme.

![Miso Code in the Kanso Gruvbox theme: chats grouped under three projects in the sidebar, two agents working, and an open chat explaining a bug fix with a diff, a table, and colored file names](./assets/miso-code.png)

<sub>Real interface, sample projects.</sub>

</div>

> **Unofficial fork:** Miso Code is an independent, unofficial fork based on the MIT-licensed source code of [T3 Code](https://github.com/pingdotgg/t3code). It is not affiliated with, endorsed by, or maintained by T3 Tools, Inc. See [Trademarks and attribution](#trademarks-and-attribution).

## Features

- **Every chat has a place** - open a project folder and see all the work you started there.
- **Start three things at once** - run several chats in one project and see which agents are still working.
- **Easy on the eyes** - larger text, Gruvbox colors, and a sidebar that folds down to a small plant.
- **Files you can spot** - each kind has its own color, and a click opens it in your own apps.

![Opening a chat, folding a project, collapsing the sidebar to a plant, typing a prompt, and switching to the TUI style](./assets/miso-code.gif)

### TUI style

Prefer the look of a terminal? Choose **TUI font** in **Settings > Appearance** and apply a monospace font to the chat, the sidebar, or the menus.

![The same chat in the TUI style, with a monospace font in the sidebar and the messages](./assets/miso-code-tui.png)

## Quick Start

You need Node.js 26.15.1, [Vite+](https://viteplus.dev/) (`vp`), and at least one [supported agent](./docs/README.md#providers) installed and signed in. There is no packaged release: you build it from source.

```sh
git clone https://github.com/jonathan-is-working/miso-code.git
cd miso-code
vp i
vp run --filter t3 build
node miso/launch.mjs
```

Your browser opens Miso Code. Add a project folder, then ask for your first change.

Agents can edit files and run commands in your projects: choose a [permission mode](./docs/user/permission-modes.md) first. Miso Code uses the same data folder as T3 Code (`~/.t3`). To keep them apart, add `--base-dir ~/.miso` to the last command.

[What Miso Code changes](./docs/miso-code.md) | [All docs](./docs/README.md) | [Development setup](./docs/operations/00_development.md)

## License

[MIT](./LICENSE), `Copyright (c) 2026 T3 Tools Inc.`

## Trademarks and attribution

This project is an unofficial derivative work based on the MIT-licensed source code of [pingdotgg/t3code](https://github.com/pingdotgg/t3code). The MIT license covers source code only and does not grant rights to T3 Tools, Inc.'s trademarks, logos, or brand assets (see [TRADEMARK.md](./TRADEMARK.md)). Miso Code uses its own name, logo, and favicon and is not affiliated with or endorsed by T3 Tools, Inc.
