# What Miso Code changes

Miso Code follows [T3 Code](https://github.com/pingdotgg/t3code) and changes the web interface. Everything else, including providers, remote access, and the server, works as described in the [T3 Code docs](./README.md).

## Sidebar

- Projects are folders you can collapse, with their chats underneath. Point at a project and use its pencil button to start another chat there.
- **New chat** starts in your home folder when it is one of your projects.
- Drafts have their own section and color. Chats without a project are under **Chats**.
- Each row shows the agent's logo, and an icon while the agent works.
- The magnifier opens the search. The button beside it collapses the sidebar to a plant icon, which opens it again.
- Pick a project's icon in its settings.

## Chat

- The header shows the project, the chat, and the branch. The window itself is always named **Miso**.
- Messages use Inter with larger text and more space between lines. The prompt uses the same size, and its empty box shows a short meme that changes after each message. Chinese text uses Songti, or Noto Serif when Songti is not installed. Change the interface and code sizes in **Settings > Appearance**.
- Links are underlined, file names use JetBrains Mono with an icon on a tinted background, mentions are `@` pills, and inline code is a plain box. These colors come from your theme.
- File icons use the Nerd Fonts terminal style. Each kind of file has its own color: PDF, document, spreadsheet, slides, notes, code, data, image, video or audio, and folder.
- Tables have a full border and a line between columns.
- Formulas and Markdown source blocks are rendered in the chat.

## Diffs and files

- There is no file tree beside the chat.
- Diffs open side by side. You can switch to a stacked view.
- Diffs, previews, the browser, and pull requests open in floating windows. Close them with `×` or `Escape`.
- On the computer that runs the server, clicking a file in a message opens it in your own apps. Documents, images, videos, and archives open in their default app and are selected in your file manager. Folders open in the file manager, HTML pages in your browser, and everything else in Neovim. `Ctrl`+click previews the file in Miso Code instead.
- Any previewed file can open in a browser tab, or in Neovim if you use the Kitty terminal.

## Themes

- Gruvbox, light and dark, comes with the upstream themes.
- **Kanso Gruvbox** keeps the Gruvbox text and accents on the backgrounds of [Kanso](https://github.com/webhooked/kanso.nvim): Zen in dark, Pearl in light.
- The logo and the favicon take the colors of your theme.

## Updating from T3 Code

The refresh button beside **Usage** brings in the newest T3 Code release, nightlies included, without losing Miso Code's changes.

1. Commit your own changes, then click the button. It merges, checks, builds, and starts the new version in a separate folder. This takes a few minutes, and you can keep working.
2. When a dot appears on the button, click it again to restart. Running agents and terminals stop.

Where both projects changed the same lines, Miso Code's version is kept. If the result does not compile or start, nothing is installed. If the installed version does not start with your data, the previous code, build, and database come back.

The button appears when the server is started with `node miso/launch.mjs`. The log and database backups are in `~/.t3/miso`. The merge stays on your computer until you push it.
