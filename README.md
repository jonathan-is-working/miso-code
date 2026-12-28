<p align="center">
  <img src="./miso_logo.svg" width="88" height="88" alt="Miso Code logo" />
</p>

<h1 align="center">Miso Code</h1>

<p align="center">
  A Vim-first, colorscheme-native web control plane for coding agents.
</p>

> **Unofficial fork:** Miso Code is an independent, unofficial fork based on the MIT-licensed source code of [T3 Code](https://github.com/pingdotgg/t3code). It is not affiliated with, endorsed by, or maintained by T3 Tools, Inc. See [Trademarks and attribution](#trademarks-and-attribution).

Miso Code runs local coding agents (Claude Code, Codex, OpenCode, Grok Build, Antigravity, Kiro, Pi, Muse Code, fx, GitHub Copilot, and [ACP](./docs/user/providers-acp.md) agents) behind one fast Node WebSocket server, redesigned around keyboard-first Vim navigation, centered floating surfaces, and cohesive theme propagation.

## What Miso Code changes

- **Workspace layout**
  - Swapped sidebars: resizable file tree on the left, chat timeline in the center, and resizable thread list on the right with single-row search and collapsible filters.
  - Centered floating windows for Diff, File Preview, Browser, Pull Requests, Device, and Subagents — with `×` / `Escape` dismissal while preserving the left file tree.
- **Vim-first navigation & editing**
  - Global `NORMAL` / `INSERT` / `VISUAL` modes with a bottom-left statusline and transient neutral pane-focus indicator.
  - `Ctrl+h/j/k/l` pane switching across left file tree (`@pierre/trees` Shadow DOM), chat, right thread list, bottom terminal drawer, and floating windows (auto-opening and auto-collapsing panes on return).
  - Smooth chat scrolling (`j`/`k`, `Ctrl+d`/`Ctrl+u`, `gg`/`G`), centered message targeting (`Tab`/`Shift+Tab`), visual selection and yank (`v`/`V`, `y`/`yy`/`Y`, `p`/`P`, mouse-selection `y`) with clipboard fallback and `YANKED` notice, plus standard composer motions and operators (`i`/`a`/`I`/`A`/`o`/`O`, `D`/`C`/`S`/`s`, `dd`/`dw`/`db`/`d$`/`d0`, `cc`/`cw`/`cb`/`c$`/`c0`, `x`/`X`, `w`/`e`/`b`/`0`/`^`/`$`, `u`/`Ctrl+r`).
  - Vim-modal command palette (`Ctrl+K`) with quick surface launchers at the top and direct file search (`Ctrl+P`).
- **Themes & visual polish**
  - Built-in **Gruvbox** light and dark themes alongside upstream themes.
  - Dynamic colorscheme sync across the Miso logo, cached SVG favicon (`localStorage`), calm sprout-and-wordmark splash screen, dialogs/popovers, and embedded terminal (JetBrainsMono Nerd Font + Venom ANSI palette).
  - KaTeX math rendering with automatic zoom on formulas and CJK characters, plus syntax-highlighted Markdown source blocks.
- **Diff, files & editor workflow**
  - Side-by-side split diff by default with classic `-`/`+` indicators, left file explorer, clickable `+X -Y` change-breakdown popover, and collapsed toolbar options.
  - Open any previewed file (PDF, image, HTML, code, attachments) directly in a new browser tab, or open in **Neovim (Kitty)** (`kitty -e nvim`).

## Build and run from source

Requires Node.js `26.15.1` (see `package.json`) and [Vite+](https://viteplus.dev/) (`vp`).

```bash
git clone https://github.com/jonathan-is-working/miso-code.git
cd miso-code
vp i
```

### Development server

```bash
vp run dev
```

### Production build (web + server bundle)

```bash
vp run --filter t3 build
node apps/server/dist/bin.mjs
```

### Verification

```bash
vp run check apps/web/src/components/compactVimMode.ts apps/web/src/components/CompactWebUiSwitch.tsx
vp test run apps/web/src/components/CompactWebUiSwitch.browser.test.tsx
```

## Documentation

Upstream architecture, provider setup, remote access, and operational guides live in [`./docs/README.md`](./docs/README.md).

## License

The source code in this repository is licensed under the [MIT License](./LICENSE) (`Copyright (c) 2026 T3 Tools Inc.`).

## Trademarks and attribution

This project is an unofficial derivative work based on the MIT-licensed source code of [pingdotgg/t3code](https://github.com/pingdotgg/t3code). The MIT license covers source code only and does not grant rights to T3 Tools, Inc.'s trademarks, logos, or brand assets (see [TRADEMARK.md](./TRADEMARK.md)). Miso Code uses its own name, logo, and favicon and is not affiliated with or endorsed by T3 Tools, Inc.
