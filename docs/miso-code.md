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

- The header shows the project, the chat, and the branch.
- Messages use Inter with larger text and more space between lines. Change the interface and code sizes in **Settings > Appearance**.
- Formulas and Markdown source blocks are rendered in the chat.

## Diffs and files

- Diffs open side by side. You can switch to a stacked view.
- Diffs, previews, the browser, and pull requests open in floating windows. Close them with `×` or `Escape`.
- Any previewed file can open in a browser tab, or in Neovim if you use the Kitty terminal.

## Themes

- Gruvbox, light and dark, comes with the upstream themes.
- The logo and the favicon take the colors of your theme.
