import { FileTree, useFileTree } from "@pierre/trees/react";
import { createRef } from "react";
import { expect, it } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import { createStore } from "zustand";

import { render } from "../../test/render";
import { setCompactWebUi } from "../hooks/useCompactWebUi";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { selectThreadRightPanelState, useRightPanelStore } from "../rightPanelStore";
import { CompactWebUiSwitch, TuiFontSettingsControl } from "./CompactWebUiSwitch";
import { SidebarThreadHeader } from "./sidebar/SidebarThreadHeader";
import { SidebarProvider } from "./ui/sidebar";

it("syncs compact web UI attributes and TUI font areas", async () => {
  setCompactWebUi(true);
  try {
    await using screen = await render(
      <>
        <CompactWebUiSwitch hidden={false} />
        <TuiFontSettingsControl />
      </>,
    );
    expect(document.documentElement.hasAttribute("data-compact-web-ui")).toBe(true);
    await expect
      .element(screen.getByRole("button", { name: "Toggle compact web interface" }))
      .not.toBeInTheDocument();

    document.documentElement.style.setProperty("--primary", "rgb(18, 132, 204)");
    expect(getComputedStyle(document.documentElement).getPropertyValue("--miso-leaf").trim()).toBe(
      "rgb(18, 132, 204)",
    );
    await expect
      .poll(() => document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.getAttribute("href"))
      .toContain(encodeURIComponent("rgb(18, 132, 204)"));
    const cachedFavicon = JSON.parse(localStorage.getItem("miso:favicon:v1") ?? "null") as {
      href?: string;
    } | null;
    const iconEl = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    expect(cachedFavicon?.href).toBe(iconEl?.getAttribute("href"));

    // Unrelated class mutation does not recreate or rewrite the favicon link when colors are unchanged.
    document.documentElement.classList.add("test-unrelated-class");
    await Promise.resolve();
    expect(document.querySelector<HTMLLinkElement>('link[rel="icon"]')).toBe(iconEl);
    document.documentElement.classList.remove("test-unrelated-class");

    document.documentElement.style.removeProperty("--primary");
    localStorage.removeItem("miso:favicon:v1");
    expect(document.documentElement.hasAttribute("data-tui-font-chat")).toBe(false);
    expect(document.documentElement.hasAttribute("data-tui-font-sidebar")).toBe(false);
    expect(document.documentElement.hasAttribute("data-tui-font-options")).toBe(false);
    await screen.getByRole("button", { name: "TUI font" }).click();
    await screen.getByRole("menuitemcheckbox", { name: "Sidebar" }).click();
    expect(document.documentElement.hasAttribute("data-tui-font-sidebar")).toBe(true);
    await userEvent.keyboard("{Escape}");
  } finally {
    setCompactWebUi(false);
    localStorage.removeItem("t3code:compact-web-font-areas");
  }
});

it("renders the Miso header and classic search bar with collapsible filters in compact mode", async () => {
  const highlight = createStore(() => ({
    key: null as string | null,
    isKeyboard: false,
    scrollIntoView: false,
  }));
  await using screen = await render(
    <SidebarProvider>
      <SidebarThreadHeader
        hasProjects
        projectScope={<button type="button">Project filter</button>}
        compactProviderFilter={<button type="button">Provider filter</button>}
        onNewThread={() => {}}
        newThreadDisabled={false}
        newThreadShortcutLabel={null}
        newThreadInProjectShortcutLabel={null}
        showNewThreadInProjectHint={false}
        searchInputRef={createRef<HTMLInputElement>()}
        searchQuery=""
        onSearchQueryChange={() => {}}
        onSearchFocus={() => {}}
        onSearchKeyDown={() => {}}
        isSearching={false}
        searchResultKeys={[]}
        searchHighlight={highlight}
        onClearSearch={() => {}}
      />
    </SidebarProvider>,
  );

  await expect.element(screen.getByText("Recent threads")).not.toBeInTheDocument();
  await expect.element(screen.getByPlaceholder("Search")).toBeVisible();

  const toggle = screen.getByRole("button", { name: "Filters" });
  await expect.element(toggle).toHaveAttribute("aria-expanded", "false");
  await expect
    .element(screen.getByRole("button", { name: "Provider filter" }))
    .not.toBeInTheDocument();
  await expect
    .element(screen.getByRole("button", { name: "Project filter" }))
    .not.toBeInTheDocument();

  await toggle.click();
  await expect.element(toggle).toHaveAttribute("aria-expanded", "true");
  await expect.element(screen.getByRole("button", { name: "Provider filter" })).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "Project filter" })).toBeVisible();

  await toggle.click();
  await expect.element(toggle).toHaveAttribute("aria-expanded", "false");

  (toggle.element() as HTMLElement).focus();
  await userEvent.keyboard("{Enter}");
  await expect.element(toggle).toHaveAttribute("aria-expanded", "true");
  await expect.element(screen.getByRole("button", { name: "Provider filter" })).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "Project filter" })).toBeVisible();
});

it("supports Vim NORMAL/INSERT mode, chat j/k/Ctrl+d/u/gg/G, Tab/Shift+Tab messages, and / search", async () => {
  setCompactWebUi(true);
  try {
    await using screen = await render(
      <>
        <CompactWebUiSwitch hidden={false} />
        <div data-chat-column style={{ height: "240px", display: "flex", flexDirection: "column" }}>
          <div
            data-workspace-focus-default
            data-testid="chat-scroller"
            style={{ height: "200px", overflowY: "auto" }}
          >
            <div data-timeline-row-kind="message" data-testid="msg-1" style={{ height: "300px" }}>
              <div data-user-message-bubble data-testid="msg-1-bubble">
                Message 1
              </div>
            </div>
            <div data-timeline-row-kind="message" data-testid="msg-2" style={{ height: "300px" }}>
              Message 2
            </div>
            <div data-timeline-row-kind="message" data-testid="msg-3" style={{ height: "300px" }}>
              Message 3
            </div>
          </div>
          <div contentEditable suppressContentEditableWarning data-testid="composer" />
        </div>
        <aside data-app-sidebar>
          <input type="search" placeholder="Search" />
        </aside>
      </>,
    );

    const statusline = screen.container.querySelector("[data-vim-statusline]")!;
    expect(statusline.textContent).toBe("NORMALCHAT");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("NORMAL");
    expect(document.documentElement.getAttribute("data-vim-active-pane")).toBe("CHAT");

    const scroller = screen.getByTestId("chat-scroller").element() as HTMLElement;
    const composer = screen.getByTestId("composer").element() as HTMLElement;

    // Auto-focusing composer without i/a/click is rejected in NORMAL mode.
    composer.focus();
    expect(document.activeElement).not.toBe(composer);
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("NORMAL");

    // j / k scroll down and up smoothly on inline-styled overflow-y: auto timeline.
    expect(scroller.scrollTop).toBe(0);
    await userEvent.keyboard("j");
    await expect.poll(() => scroller.scrollTop).toBe(160);
    await userEvent.keyboard("j");
    await expect.poll(() => scroller.scrollTop).toBe(320);
    await userEvent.keyboard("k");
    await expect.poll(() => scroller.scrollTop).toBe(160);

    // Ctrl+d / Ctrl+u page scroll.
    await userEvent.keyboard("{Control>}d{/Control}");
    await expect.poll(() => scroller.scrollTop).toBe(480);
    await userEvent.keyboard("{Control>}u{/Control}");
    await expect.poll(() => scroller.scrollTop).toBe(160);

    // G jumps to bottom, gg jumps to top.
    await userEvent.keyboard("G");
    await expect.poll(() => scroller.scrollTop).toBeGreaterThan(400);
    await userEvent.keyboard("gg");
    await expect.poll(() => scroller.scrollTop).toBe(0);

    // Tab selects the most centered message on screen; user messages highlight the bubble only.
    const msg1 = screen.getByTestId("msg-1").element();
    const msg1Bubble = screen.getByTestId("msg-1-bubble").element();
    const msg2 = screen.getByTestId("msg-2").element();
    // Scroll so msg-2 is centered in the 200px viewport (msg-1: 0..300, msg-2: 300..600 -> scrollTop 350 centers msg-2).
    scroller.scrollTo({ top: 350, behavior: "instant" });
    await userEvent.keyboard("{Tab}");
    expect(msg2.getAttribute("data-vim-focused")).toBe("true");
    // Shift+Tab moves up to msg-1, highlighting its inner user bubble rather than the outer row.
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    expect(msg1.getAttribute("data-vim-focused")).toBeNull();
    expect(msg1Bubble.getAttribute("data-vim-focused")).toBe("true");
    await userEvent.keyboard("{Escape}");
    expect(msg1Bubble.getAttribute("data-vim-focused")).toBeNull();

    // i enters INSERT mode in composer; Escape returns to NORMAL mode.
    await userEvent.keyboard("i");
    expect(document.activeElement).toBe(composer);
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("INSERT");
    composer.textContent = "hello world";
    await userEvent.keyboard("{Escape}");
    expect(document.activeElement).not.toBe(composer);
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("NORMAL");

    // Shift+V enters VISUAL mode and selects all text in the chat composer; Escape returns to NORMAL.
    await userEvent.keyboard("{Shift>}V{/Shift}");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("VISUAL");
    expect(document.activeElement).toBe(composer);
    expect(window.getSelection()?.toString()).toBe("hello world");
    await userEvent.keyboard("{Escape}");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("NORMAL");

    // / focuses sidebar search input and enters INSERT mode.
    await userEvent.keyboard("/");
    expect(document.activeElement).toBe(screen.getByPlaceholder("Search").element());
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("INSERT");
    await userEvent.keyboard("{Escape}");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("NORMAL");
  } finally {
    setCompactWebUi(false);
  }
});

it("switches LEFT/CHAT/RIGHT/BOTTOM panes with auto-open/collapse, Shadow DOM FileTree j/k/h/l/Enter, floating Escape, and Ctrl+K palette Vim mode", async () => {
  setCompactWebUi(true);
  let leftOpen = false;
  let rightOpen = false;
  let terminalOpen = false;
  let clickedThread: string | null = null;
  let clickedFile: string | null = null;
  let closedFloating = false;
  const shadowKeys: string[] = [];
  const paletteArrows: string[] = [];

  try {
    await using screen = await render(
      <>
        <CompactWebUiSwitch hidden={false} />
        <div data-workspace-titlebar-controls>
          <button
            type="button"
            data-right-panel-toggle
            onClick={() => {
              leftOpen = !leftOpen;
              const host = screen.container.querySelector<HTMLElement>("[data-test-left-host]")!;
              host.innerHTML = leftOpen
                ? '<div data-right-panel-tabbar data-active-surface-kind="files"></div><div data-right-panel-surface-content><div data-shadow-tree-host></div></div>'
                : "";
              if (leftOpen) {
                const shadowHost = host.querySelector<HTMLElement>("[data-shadow-tree-host]")!;
                const shadow = shadowHost.attachShadow({ mode: "open" });
                const tree = document.createElement("div");
                tree.setAttribute("role", "tree");
                tree.tabIndex = -1;
                const row1 = document.createElement("button");
                row1.setAttribute("data-item-path", "src/a.ts");
                row1.textContent = "src/a.ts";
                row1.addEventListener("click", () => {
                  clickedFile = "src/a.ts";
                });
                const row2 = document.createElement("button");
                row2.setAttribute("data-item-path", "src/b.ts");
                row2.textContent = "src/b.ts";
                tree.append(row1, row2);
                tree.addEventListener("keydown", (event) => {
                  shadowKeys.push(event.key);
                  if (event.key === "ArrowDown") row2.focus();
                  if (event.key === "ArrowUp") row1.focus();
                });
                shadow.appendChild(tree);
              }
            }}
          />
          <button
            type="button"
            data-terminal-toggle
            aria-pressed="false"
            onClick={(event) => {
              terminalOpen = !terminalOpen;
              event.currentTarget.setAttribute("aria-pressed", String(terminalOpen));
            }}
          />
        </div>
        <div data-test-left-host />
        <div data-chat-column />
        <div data-sidebar-control-right>
          <button
            type="button"
            onClick={() => {
              rightOpen = !rightOpen;
              const sidebar = screen.container.querySelector<HTMLElement>('[data-slot="sidebar"]')!;
              sidebar.dataset.state = rightOpen ? "expanded" : "collapsed";
            }}
          />
        </div>
        <div data-slot="sidebar" data-state="collapsed" data-app-sidebar>
          <div data-slot="sidebar-content">
            <div
              data-sidebar-row="thread-1"
              style={{ height: "32px" }}
              onClick={() => {
                clickedThread = "thread-1";
              }}
            >
              Thread 1
            </div>
            <div
              data-sidebar-row="thread-2"
              style={{ height: "32px" }}
              onClick={() => {
                clickedThread = "thread-2";
              }}
            >
              Thread 2
            </div>
          </div>
        </div>
      </>,
    );

    // Ctrl+l opens RIGHT sidebar, focuses first thread, j/k moves, Enter clicks.
    await userEvent.keyboard("{Control>}l{/Control}");
    expect(document.documentElement.getAttribute("data-vim-active-pane")).toBe("RIGHT");
    expect(rightOpen).toBe(true);
    const t1 = screen.container.querySelector('[data-sidebar-row="thread-1"]')!;
    const t2 = screen.container.querySelector('[data-sidebar-row="thread-2"]')!;
    expect(t1.getAttribute("data-vim-focused")).toBe("true");
    await userEvent.keyboard("j");
    expect(t2.getAttribute("data-vim-focused")).toBe("true");
    await userEvent.keyboard("k");
    expect(t1.getAttribute("data-vim-focused")).toBe("true");
    await userEvent.keyboard("{Enter}");
    expect(clickedThread).toBe("thread-1");

    // Ctrl+h returns to CHAT and auto-collapses RIGHT sidebar.
    await userEvent.keyboard("{Control>}h{/Control}");
    expect(document.documentElement.getAttribute("data-vim-active-pane")).toBe("CHAT");
    expect(rightOpen).toBe(false);

    // Ctrl+h opens LEFT file tree (Shadow DOM), dispatches composed Home/ArrowDown/ArrowUp/ArrowRight/ArrowLeft, Enter clicks.
    await userEvent.keyboard("{Control>}h{/Control}");
    expect(document.documentElement.getAttribute("data-vim-active-pane")).toBe("LEFT");
    expect(leftOpen).toBe(true);
    await userEvent.keyboard("j");
    await userEvent.keyboard("k");
    await userEvent.keyboard("l");
    await userEvent.keyboard("h");
    expect(shadowKeys).toContain("Home");
    expect(shadowKeys).toContain("ArrowDown");
    expect(shadowKeys).toContain("ArrowUp");
    expect(shadowKeys).toContain("ArrowRight");
    expect(shadowKeys).toContain("ArrowLeft");
    await userEvent.keyboard("{Enter}");
    expect(clickedFile).toBe("src/a.ts");

    // Ctrl+l returns to CHAT and auto-collapses LEFT panel.
    await userEvent.keyboard("{Control>}l{/Control}");
    expect(document.documentElement.getAttribute("data-vim-active-pane")).toBe("CHAT");
    expect(leftOpen).toBe(false);

    // Ctrl+j opens BOTTOM terminal; Ctrl+k returns to CHAT and auto-collapses terminal.
    await userEvent.keyboard("{Control>}j{/Control}");
    expect(document.documentElement.getAttribute("data-vim-active-pane")).toBe("BOTTOM");
    expect(terminalOpen).toBe(true);
    await userEvent.keyboard("{Control>}k{/Control}");
    expect(document.documentElement.getAttribute("data-vim-active-pane")).toBe("CHAT");
    expect(terminalOpen).toBe(false);

    // Escape closes a floating window (non-files surface).
    const host = screen.container.querySelector<HTMLElement>("[data-test-left-host]")!;
    host.innerHTML =
      '<div data-right-panel-tabbar data-active-surface-kind="diff"><button type="button" aria-label="Close floating window">x</button></div><div data-right-panel-surface-content></div>';
    host
      .querySelector('button[aria-label="Close floating window"]')!
      .addEventListener("click", () => {
        closedFloating = true;
        host.innerHTML = "";
      });
    await userEvent.keyboard("{Escape}");
    expect(closedFloating).toBe(true);

    // Command palette starts in NORMAL mode: j/k dispatch ArrowDown/ArrowUp, i enters INSERT, Escape returns to NORMAL first.
    const palette = document.createElement("div");
    palette.setAttribute("data-command-palette", "true");
    const paletteInput = document.createElement("input");
    paletteInput.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") paletteArrows.push(event.key);
    });
    palette.appendChild(paletteInput);
    document.body.appendChild(palette);
    try {
      paletteInput.focus();
      await userEvent.keyboard("jk");
      expect(paletteArrows).toEqual(["ArrowDown", "ArrowUp"]);
      expect(paletteInput.value).toBe("");
      await userEvent.keyboard("i");
      expect(document.documentElement.getAttribute("data-vim-mode")).toBe("INSERT");
      await userEvent.keyboard("ab");
      expect(paletteInput.value).toBe("ab");
      await userEvent.keyboard("{Escape}");
      expect(document.documentElement.getAttribute("data-vim-mode")).toBe("NORMAL");
    } finally {
      palette.remove();
    }
  } finally {
    setCompactWebUi(false);
  }
});

function RealPierreFileTreeFixture() {
  const { model } = useFileTree({
    paths: ["src/index.ts", "src/util.ts", "README.md"],
  });
  return (
    <>
      <CompactWebUiSwitch hidden={false} />
      <div data-right-panel-tabbar data-active-surface-kind="files" />
      <div
        data-right-panel-surface-content
        style={{ width: "260px", height: "300px", display: "flex", flexDirection: "column" }}
      >
        <FileTree model={model} className="min-h-0 flex-1 overflow-hidden" />
      </div>
      <div data-chat-column />
    </>
  );
}

it("navigates a real @pierre/trees FileTree in LEFT pane with Ctrl+h, j, k, l, h, G, and gg", async () => {
  setCompactWebUi(true);
  try {
    await using screen = await render(<RealPierreFileTreeFixture />);
    const container = screen.container.querySelector<HTMLElement>(
      "[data-right-panel-surface-content]",
    )!;
    const findShadow = () => {
      for (const el of [container, ...Array.from(container.querySelectorAll<HTMLElement>("*"))]) {
        if (el.shadowRoot) return el.shadowRoot;
      }
      return null;
    };
    await expect.poll(() => findShadow()?.querySelector("button[data-item-path]")).toBeTruthy();

    await userEvent.keyboard("{Control>}h{/Control}");
    expect(document.documentElement.getAttribute("data-vim-active-pane")).toBe("LEFT");

    const focusedPath = () => {
      const shadow = findShadow();
      const active = shadow?.activeElement;
      if (active instanceof HTMLElement && active.dataset.itemPath) return active.dataset.itemPath;
      return (
        shadow?.querySelector<HTMLElement>('[data-item-focused="true"]')?.dataset.itemPath ?? null
      );
    };

    await expect.poll(() => focusedPath()).toBe("src/");
    await userEvent.keyboard("j");
    await expect.poll(() => focusedPath()).toBe("README.md");
    await userEvent.keyboard("k");
    await expect.poll(() => focusedPath()).toBe("src/");
    // l expands src/ directory, then j moves into src/index.ts
    await userEvent.keyboard("l");
    await userEvent.keyboard("j");
    await expect.poll(() => focusedPath()).toBe("src/index.ts");
    // h moves to parent src/ then collapses it
    await userEvent.keyboard("h");
    await expect.poll(() => focusedPath()).toBe("src/");
    // G jumps to last item, gg jumps back to first item
    await userEvent.keyboard("G");
    await expect.poll(() => focusedPath()).toBe("README.md");
    await userEvent.keyboard("gg");
    await expect.poll(() => focusedPath()).toBe("src/");
  } finally {
    setCompactWebUi(false);
  }
});

it("supports Vim scrolling, Ctrl+h/l/j/k, / search, and Escape inside floating windows with a file explorer", async () => {
  setCompactWebUi(true);
  let clickedTreeFile: string | null = null;
  let closed = false;
  try {
    await using screen = await render(
      <>
        <CompactWebUiSwitch hidden={false} />
        <div>
          <div data-right-panel-tabbar data-active-surface-kind="file">
            <button
              type="button"
              aria-label="Close floating window"
              onClick={() => {
                closed = true;
              }}
            >
              x
            </button>
          </div>
          <div
            data-right-panel-surface-content
            style={{ display: "flex", height: "240px", width: "600px" }}
          >
            <aside data-file-explorer-pane style={{ width: "180px", height: "240px" }}>
              <input role="searchbox" placeholder="Search files" />
              <button
                type="button"
                data-testid="float-file-1"
                onClick={() => {
                  clickedTreeFile = "a.ts";
                }}
              >
                a.ts
              </button>
              <button
                type="button"
                data-testid="float-file-2"
                onClick={() => {
                  clickedTreeFile = "b.ts";
                }}
              >
                b.ts
              </button>
            </aside>
            <div
              data-testid="float-content"
              style={{ flex: 1, height: "240px", overflowY: "auto" }}
            >
              <div style={{ height: "900px" }}>Code content</div>
            </div>
          </div>
        </div>
        <div data-chat-column />
      </>,
    );

    const floatContent = screen.getByTestId("float-content").element() as HTMLElement;
    const f1 = screen.getByTestId("float-file-1").element();
    const f2 = screen.getByTestId("float-file-2").element();

    // Pressing j/k/Ctrl+j/Ctrl+k scrolls the floating window's main content (and auto-detects FLOAT).
    await userEvent.keyboard("j");
    expect(document.documentElement.getAttribute("data-vim-active-pane")).toBe("FLOAT");
    await expect.poll(() => floatContent.scrollTop).toBe(160);
    await userEvent.keyboard("{Control>}j{/Control}");
    await expect.poll(() => floatContent.scrollTop).toBe(480);
    await userEvent.keyboard("{Control>}k{/Control}");
    await expect.poll(() => floatContent.scrollTop).toBe(160);

    // Ctrl+h switches to FLOAT_TREE, focuses first file, j/k/Enter navigates, Ctrl+l returns to FLOAT.
    await userEvent.keyboard("{Control>}h{/Control}");
    expect(document.documentElement.getAttribute("data-vim-active-pane")).toBe("FLOAT_TREE");
    expect(f1.getAttribute("data-vim-focused")).toBe("true");
    await userEvent.keyboard("j");
    expect(f2.getAttribute("data-vim-focused")).toBe("true");
    await userEvent.keyboard("{Enter}");
    expect(clickedTreeFile).toBe("b.ts");
    await userEvent.keyboard("{Control>}l{/Control}");
    expect(document.documentElement.getAttribute("data-vim-active-pane")).toBe("FLOAT");

    // / focuses floating window searchbox (INSERT); Escape returns to NORMAL; second Escape closes floating window.
    await userEvent.keyboard("/");
    expect(document.activeElement).toBe(screen.getByPlaceholder("Search files").element());
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("INSERT");
    await userEvent.keyboard("{Escape}");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("NORMAL");
    expect(closed).toBe(false);

    // V in floating window enters VISUAL mode and selects floating content; Escape exits VISUAL without closing.
    await userEvent.keyboard("{Shift>}V{/Shift}");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("VISUAL");
    expect(window.getSelection()?.toString()).toContain("Code content");
    await userEvent.keyboard("{Escape}");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("NORMAL");
    expect(closed).toBe(false);

    await userEvent.keyboard("{Escape}");
    expect(closed).toBe(true);
  } finally {
    setCompactWebUi(false);
  }
});

it("supports Vim VISUAL selection/yank on LLM and user messages and full NORMAL editing operators on composer", async () => {
  setCompactWebUi(true);
  try {
    await using screen = await render(
      <>
        <CompactWebUiSwitch hidden={false} />
        <div data-chat-column style={{ height: "320px", display: "flex", flexDirection: "column" }}>
          <div
            data-workspace-focus-default
            data-testid="chat-scroller"
            style={{ height: "200px", overflowY: "auto" }}
          >
            <div data-timeline-row-kind="message" data-testid="user-msg" style={{ height: "90px" }}>
              <div data-user-message-bubble data-testid="user-bubble">
                My prompt text
              </div>
            </div>
            <div data-timeline-row-kind="message" data-testid="llm-msg" style={{ height: "90px" }}>
              <div className="chat-markdown">LLM output answer</div>
              <button type="button">Copy</button>
            </div>
          </div>
          <textarea data-testid="composer" defaultValue="" />
        </div>
      </>,
    );

    const composer = screen.getByTestId("composer").element() as HTMLTextAreaElement;

    // yy with no focused message and empty composer yanks the centered chat message cleanly (excluding action buttons) and shows YANKED.
    await userEvent.keyboard("yy");
    await expect
      .poll(() => screen.container.querySelector("[data-vim-notice]")?.textContent)
      .toBe("YANKED");
    await userEvent.keyboard("p");
    expect(composer.value).not.toContain("Copy");
    expect(["My prompt text", "LLM output answer"]).toContain(composer.value);
    composer.value = "";

    // Mouse-selected text in chat can be yanked directly with a single y in NORMAL mode.
    const llmMarkdown = screen.container.querySelector<HTMLElement>(".chat-markdown")!;
    const range = document.createRange();
    range.setStart(llmMarkdown.firstChild!, 0);
    range.setEnd(llmMarkdown.firstChild!, 10);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    await userEvent.keyboard("y");
    await userEvent.keyboard("p");
    expect(composer.value).toBe("LLM output");
    composer.value = "";

    // Tab focuses centered message (or first/second), V selects its text in VISUAL mode, y yanks and exits to NORMAL, p pastes into composer.
    await userEvent.keyboard("{Tab}");
    const focused1 = screen.container.querySelector<HTMLElement>('[data-vim-focused="true"]')!;
    const expectedText = (
      focused1.querySelector<HTMLElement>(".chat-markdown") ?? focused1
    ).textContent!.trim();
    await userEvent.keyboard("{Shift>}V{/Shift}");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("VISUAL");
    expect(window.getSelection()?.toString().trim()).toBe(expectedText);
    await userEvent.keyboard("y");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("NORMAL");

    // Step to the other message and verify v starts partial VISUAL selection and extends with w.
    const nextKey =
      focused1.getAttribute("data-testid") === "user-bubble" ? "{Tab}" : "{Shift>}{Tab}{/Shift}";
    await userEvent.keyboard(nextKey);
    await userEvent.keyboard("v");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("VISUAL");
    const firstWordLen = (window.getSelection()?.toString() ?? "").length;
    expect(firstWordLen).toBeGreaterThan(0);
    await userEvent.keyboard("w");
    expect((window.getSelection()?.toString() ?? "").length).toBeGreaterThan(firstWordLen);
    await userEvent.keyboard("{Escape}");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("NORMAL");
    await userEvent.keyboard("{Escape}"); // clear message focus

    // p pastes yanked message into composer!
    await userEvent.keyboard("p");
    expect(composer.value).toBe(expectedText);

    // Prepare known text for all NORMAL editing operators.
    composer.value = "alpha beta gamma";
    composer.setSelectionRange(0, 0);

    // w moves to "beta", D (Shift+D) deletes to EOL -> "alpha ".
    await userEvent.keyboard("w");
    await userEvent.keyboard("{Shift>}D{/Shift}");
    expect(composer.value).toBe("alpha ");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("NORMAL");

    // p pastes "beta gamma" back.
    await userEvent.keyboard("p");
    expect(composer.value).toBe("alpha beta gamma");

    // 0 -> dw deletes first word "alpha " -> "beta gamma".
    await userEvent.keyboard("0");
    await userEvent.keyboard("dw");
    expect(composer.value).toBe("beta gamma");

    // $ -> db deletes last word "gamma" -> "beta ".
    await userEvent.keyboard("$");
    await userEvent.keyboard("db");
    expect(composer.value).toBe("beta ");

    // 0 -> x deletes 'b' -> "eta "; X at end deletes ' ' -> "eta".
    await userEvent.keyboard("0");
    await userEvent.keyboard("x");
    expect(composer.value).toBe("eta ");
    await userEvent.keyboard("$");
    await userEvent.keyboard("{Shift>}X{/Shift}");
    expect(composer.value).toBe("eta");

    // C (Shift+C) at position 1 deletes "ta" and enters INSERT mode.
    await userEvent.keyboard("0");
    await userEvent.keyboard("l");
    await userEvent.keyboard("{Shift>}C{/Shift}");
    expect(composer.value).toBe("e");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("INSERT");
    await userEvent.keyboard("nd");
    expect(composer.value).toBe("end");
    await userEvent.keyboard("{Escape}");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("NORMAL");

    // I inserts at BOL, A appends at EOL.
    await userEvent.keyboard("{Shift>}I{/Shift}");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("INSERT");
    await userEvent.keyboard("start ");
    expect(composer.value).toBe("start end");
    await userEvent.keyboard("{Escape}");
    await userEvent.keyboard("{Shift>}A{/Shift}");
    await userEvent.keyboard("!");
    expect(composer.value).toBe("start end!");
    await userEvent.keyboard("{Escape}");

    // o opens line below in INSERT mode.
    await userEvent.keyboard("o");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("INSERT");
    await userEvent.keyboard("line2");
    expect(composer.value).toBe("start end!\nline2");
    await userEvent.keyboard("{Escape}");

    // dd deletes current line ("line2").
    await userEvent.keyboard("dd");
    expect(composer.value).toBe("start end!\n");

    // V selects composer in VISUAL mode, c deletes selection and enters INSERT mode.
    await userEvent.keyboard("{Shift>}V{/Shift}");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("VISUAL");
    await userEvent.keyboard("c");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("INSERT");
    expect(composer.value).toBe("");
    await userEvent.keyboard("fresh");
    await userEvent.keyboard("{Escape}");

    // S clears line and enters INSERT mode.
    await userEvent.keyboard("{Shift>}S{/Shift}");
    expect(document.documentElement.getAttribute("data-vim-mode")).toBe("INSERT");
    expect(composer.value).toBe("");
  } finally {
    setCompactWebUi(false);
  }
});

it("preserves caret across NORMAL motions and Shift+D/dw/dd on contenteditable composer", async () => {
  setCompactWebUi(true);
  try {
    await using screen = await render(
      <>
        <CompactWebUiSwitch hidden={false} />
        <div data-chat-column>
          <div contentEditable suppressContentEditableWarning data-testid="ce-composer">
            one two three
          </div>
        </div>
      </>,
    );

    const composer = screen.getByTestId("ce-composer").element() as HTMLElement;

    // 0 -> w -> D deletes from "two three" to EOL, leaving "one ".
    await userEvent.keyboard("0");
    await userEvent.keyboard("w");
    await userEvent.keyboard("{Shift>}D{/Shift}");
    expect(composer.textContent?.trim()).toBe("one");

    // p pastes deleted text back.
    await userEvent.keyboard("p");
    expect(composer.textContent).toContain("two");

    // dd deletes the entire line.
    await userEvent.keyboard("dd");
    expect(composer.textContent?.trim()).toBe("");
  } finally {
    setCompactWebUi(false);
  }
});

it("keeps the files tree surface open when opening and closing a file in compact mode", async () => {
  setCompactWebUi(true);
  const ref = scopeThreadRef(EnvironmentId.make("env-compact"), ThreadId.make("thread-compact"));
  try {
    await using _screen = await render(<CompactWebUiSwitch hidden={false} />);
    const store = useRightPanelStore.getState();
    store.open(ref, "files");
    store.openFile(ref, "src/app.ts");

    const opened = selectThreadRightPanelState(useRightPanelStore.getState().byThreadKey, ref);
    expect(opened.isOpen).toBe(true);
    expect(opened.activeSurfaceId).toBe("file:src/app.ts");
    expect(opened.surfaces.map((s) => s.id)).toEqual(["files", "file:src/app.ts"]);

    store.closeSurface(ref, "file:src/app.ts");
    const afterClose = selectThreadRightPanelState(useRightPanelStore.getState().byThreadKey, ref);
    expect(afterClose.isOpen).toBe(true);
    expect(afterClose.activeSurfaceId).toBe("files");
    expect(afterClose.surfaces.map((s) => s.id)).toEqual(["files"]);
  } finally {
    useRightPanelStore.getState().closeAllSurfaces(ref);
    setCompactWebUi(false);
  }
});
