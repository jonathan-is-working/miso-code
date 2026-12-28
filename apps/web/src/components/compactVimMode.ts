export type VimMode = "NORMAL" | "INSERT" | "VISUAL";
export type VimPane = "LEFT" | "CHAT" | "RIGHT" | "BOTTOM" | "FLOAT" | "FLOAT_TREE";

const PANE_ORDER: ReadonlyArray<Exclude<VimPane, "FLOAT" | "FLOAT_TREE" | "BOTTOM">> = [
  "LEFT",
  "CHAT",
  "RIGHT",
];

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest("[data-thread-terminal-drawer]")) return true;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

function findFloatingRoot(): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    ':has(> [data-right-panel-tabbar][data-active-surface-kind]:not([data-active-surface-kind="files"]):not([data-active-surface-kind="empty"])) [data-right-panel-surface-content]',
  );
}

function isScrollableY(el: HTMLElement): boolean {
  if (el.clientHeight <= 0 || el.scrollHeight <= el.clientHeight + 2) return false;
  const overflowY = getComputedStyle(el).overflowY;
  return overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay";
}

function isScrollableX(el: HTMLElement): boolean {
  if (el.clientWidth <= 0 || el.scrollWidth <= el.clientWidth + 2) return false;
  const overflowX = getComputedStyle(el).overflowX;
  return overflowX === "auto" || overflowX === "scroll" || overflowX === "overlay";
}

function findPaneScrollContainer(pane: VimPane, axis: "y" | "x" = "y"): HTMLElement | null {
  const floating = findFloatingRoot();
  const skipExplorer = Boolean(floating) && pane === "FLOAT";
  const root = floating
    ? pane === "FLOAT_TREE"
      ? (floating.querySelector<HTMLElement>("[data-file-explorer-pane]") ?? floating)
      : floating
    : pane === "LEFT"
      ? document.querySelector<HTMLElement>("[data-right-panel-surface-content]")
      : pane === "RIGHT"
        ? (document.querySelector<HTMLElement>(
            '[data-app-sidebar] [data-slot="sidebar-content"]',
          ) ?? document.querySelector<HTMLElement>("[data-app-sidebar]"))
        : document.querySelector<HTMLElement>("[data-chat-column]");
  if (!root) return null;

  const matches = axis === "y" ? isScrollableY : isScrollableX;

  const primary = Array.from(
    root.querySelectorAll<HTMLElement>(
      '[data-workspace-focus-default], [data-slot="scroll-area-viewport"]',
    ),
  ).find((el) => (!skipExplorer || !el.closest("[data-file-explorer-pane]")) && matches(el));
  if (primary) return primary;
  if (!skipExplorer && matches(root)) return root;

  let best: HTMLElement | null = null;
  let bestArea = 0;
  for (const el of root.querySelectorAll<HTMLElement>("*")) {
    if (skipExplorer && el.closest("[data-file-explorer-pane]")) continue;
    if (isEditableTarget(el) || !matches(el)) continue;
    const area = el.clientWidth * el.clientHeight;
    if (area > bestArea) {
      best = el;
      bestArea = area;
    }
  }
  return best ?? primary ?? root;
}

function findComposer(): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    '[data-chat-column] [contenteditable="true"], [data-chat-column] textarea',
  );
}

function composerText(composer: HTMLElement): string {
  if (composer instanceof HTMLTextAreaElement || composer instanceof HTMLInputElement) {
    return composer.value;
  }
  return composer.textContent ?? "";
}

function selectElementText(el: HTMLElement) {
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    el.select();
    return;
  }
  const range = document.createRange();
  range.selectNodeContents(el);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

function startVisualAtElementStart(el: HTMLElement) {
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    const start = el.selectionStart ?? 0;
    const end = Math.min(el.value.length, start + 1);
    el.setSelectionRange(start, end);
    return;
  }
  const sel = window.getSelection() as SelectionWithModify | null;
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
  sel.modify?.("extend", "forward", "word");
}

let suppressingFocusSync = false;

function fallbackExecCopy(text: string) {
  const active = document.activeElement;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  textarea.style.left = "-9999px";
  suppressingFocusSync = true;
  try {
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
  } catch {
    // Ignore copy failures in non-interactive environments.
  } finally {
    textarea.remove();
    if (active instanceof HTMLElement && active.isConnected) {
      active.focus({ preventScroll: true });
    }
    suppressingFocusSync = false;
  }
}

function copyText(text: string) {
  if (!text) return;
  try {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).catch(() => fallbackExecCopy(text));
      return;
    }
  } catch {
    // Fall through to execCommand copy.
  }
  fallbackExecCopy(text);
}

function messageContentTarget(el: HTMLElement): HTMLElement {
  return el.querySelector<HTMLElement>(".chat-markdown") ?? el;
}

function extractReadableText(el: HTMLElement): string {
  const target = messageContentTarget(el);
  return (target.innerText || target.textContent || "").trim();
}

function findCenteredChatMessage(): HTMLElement | null {
  const messages = Array.from(
    document.querySelectorAll<HTMLElement>('[data-chat-column] [data-timeline-row-kind="message"]'),
  ).filter((el) => el.offsetParent !== null && el.getBoundingClientRect().height > 0);
  if (messages.length === 0) return null;
  const scroller = findPaneScrollContainer("CHAT", "y");
  const bounds = scroller?.getBoundingClientRect();
  const centerY = bounds ? (bounds.top + bounds.bottom) / 2 : window.innerHeight / 2;
  let best: HTMLElement | null = null;
  let bestDist = Infinity;
  for (const row of messages) {
    const r = row.getBoundingClientRect();
    const dist = Math.abs((r.top + r.bottom) / 2 - centerY);
    if (dist < bestDist) {
      bestDist = dist;
      best = row;
    }
  }
  return best;
}

function messageFocusTarget(row: HTMLElement): HTMLElement {
  return row.querySelector<HTMLElement>("[data-user-message-bubble]") ?? row;
}

type SelectionWithModify = Selection & {
  modify?: (
    alter: "move" | "extend",
    direction: "forward" | "backward",
    granularity: "character" | "word" | "line" | "lineboundary" | "documentboundary",
  ) => void;
};

function ensureCaretInComposer(
  composer: HTMLElement,
  savedRange: Range | null,
): SelectionWithModify | null {
  if (composer instanceof HTMLTextAreaElement || composer instanceof HTMLInputElement) return null;
  const sel = window.getSelection() as SelectionWithModify | null;
  if (!sel) return null;
  if (sel.rangeCount === 0 || !composer.contains(sel.anchorNode)) {
    if (savedRange && composer.contains(savedRange.startContainer)) {
      sel.removeAllRanges();
      sel.addRange(savedRange.cloneRange());
      return sel;
    }
    const range = document.createRange();
    range.selectNodeContents(composer);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
  }
  return sel;
}

function captureComposerRange(composer: HTMLElement): Range | null {
  if (composer instanceof HTMLTextAreaElement || composer instanceof HTMLInputElement) return null;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !composer.contains(sel.anchorNode)) return null;
  return sel.getRangeAt(0).cloneRange();
}

function deleteCurrentSelection(composer: HTMLElement): string {
  if (composer instanceof HTMLTextAreaElement || composer instanceof HTMLInputElement) {
    const start = composer.selectionStart ?? 0;
    const end = composer.selectionEnd ?? start;
    const deleted = composer.value.slice(start, end);
    if (end > start) {
      composer.setRangeText("", start, end, "start");
      composer.dispatchEvent(new Event("input", { bubbles: true }));
    }
    return deleted;
  }
  const sel = window.getSelection();
  const deleted = sel?.toString() ?? "";
  if (deleted.length > 0 && sel && sel.rangeCount > 0) {
    const beforeLen = (composer.textContent ?? "").length;
    document.execCommand("delete");
    if ((composer.textContent ?? "").length === beforeLen && sel.rangeCount > 0) {
      sel.getRangeAt(0).deleteContents();
      composer.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }
  return deleted;
}

function insertTextInComposer(composer: HTMLElement, text: string) {
  if (!text) return;
  if (composer instanceof HTMLTextAreaElement || composer instanceof HTMLInputElement) {
    const start = composer.selectionStart ?? composer.value.length;
    composer.setRangeText(text, start, start, "end");
    composer.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  const beforeLen = (composer.textContent ?? "").length;
  document.execCommand("insertText", false, text);
  if ((composer.textContent ?? "").length === beforeLen) {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const node = document.createTextNode(text);
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      composer.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }
}

type ComposerEditOp =
  | "delete-to-eol"
  | "delete-to-bol"
  | "delete-line"
  | "delete-word"
  | "delete-word-back"
  | "delete-char"
  | "delete-char-back"
  | "move-word"
  | "move-word-back"
  | "move-bol"
  | "move-eol"
  | "move-char-forward"
  | "move-char-back"
  | "open-below"
  | "open-above"
  | "paste-after"
  | "paste-before"
  | "undo"
  | "redo";

function applyTextareaOp(el: HTMLTextAreaElement, op: ComposerEditOp, pasteText = ""): string {
  const value = el.value;
  const pos = el.selectionStart ?? value.length;
  const lineStart = value.lastIndexOf("\n", Math.max(0, pos - 1)) + 1;
  const nextNl = value.indexOf("\n", pos);
  const lineEnd = nextNl === -1 ? value.length : nextNl;
  const replace = (from: number, to: number, text = "") => {
    const removed = value.slice(from, to);
    el.setRangeText(text, from, to, "end");
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return removed;
  };
  switch (op) {
    case "delete-to-eol":
      return replace(pos, lineEnd);
    case "delete-to-bol":
      return replace(lineStart, pos);
    case "delete-line":
      return replace(lineStart, nextNl === -1 ? lineEnd : lineEnd + 1);
    case "delete-word": {
      const rest = value.slice(pos);
      const match = rest.match(/^\S+\s*|^\s+/);
      return match ? replace(pos, pos + match[0].length) : "";
    }
    case "delete-word-back": {
      const before = value.slice(0, pos);
      const match = before.match(/\S+\s*$|\s+$/);
      return match ? replace(pos - match[0].length, pos) : "";
    }
    case "delete-char":
      return pos < value.length ? replace(pos, pos + 1) : "";
    case "delete-char-back":
      return pos > 0 ? replace(pos - 1, pos) : "";
    case "move-word": {
      const rest = value.slice(pos);
      const match = rest.match(/^\S+\s*|^\s+/);
      const next = match ? pos + match[0].length : value.length;
      el.setSelectionRange(next, next);
      return "";
    }
    case "move-word-back": {
      const before = value.slice(0, pos);
      const match = before.match(/\S+\s*$|\s+$/);
      const next = match ? pos - match[0].length : 0;
      el.setSelectionRange(next, next);
      return "";
    }
    case "move-bol":
      el.setSelectionRange(lineStart, lineStart);
      return "";
    case "move-eol":
      el.setSelectionRange(lineEnd, lineEnd);
      return "";
    case "move-char-forward": {
      const next = Math.min(value.length, pos + 1);
      el.setSelectionRange(next, next);
      return "";
    }
    case "move-char-back": {
      const next = Math.max(0, pos - 1);
      el.setSelectionRange(next, next);
      return "";
    }
    case "open-below":
      replace(lineEnd, lineEnd, "\n");
      return "";
    case "open-above":
      replace(lineStart, lineStart, "\n");
      el.setSelectionRange(lineStart, lineStart);
      return "";
    case "paste-after": {
      const insertAt = Math.min(value.length, pos < lineEnd ? pos + 1 : pos);
      replace(insertAt, insertAt, pasteText);
      return "";
    }
    case "paste-before":
      replace(pos, pos, pasteText);
      return "";
    case "undo":
      document.execCommand("undo");
      return "";
    case "redo":
      document.execCommand("redo");
      return "";
  }
}

function applyComposerOp(
  composer: HTMLElement,
  op: ComposerEditOp,
  savedRange: Range | null,
  pasteText = "",
): string {
  if (composer instanceof HTMLTextAreaElement) {
    return applyTextareaOp(composer, op, pasteText);
  }
  const sel = ensureCaretInComposer(composer, savedRange);
  if (!sel?.modify) return "";
  switch (op) {
    case "delete-to-eol":
      sel.modify("extend", "forward", "lineboundary");
      return deleteCurrentSelection(composer);
    case "delete-to-bol":
      sel.modify("extend", "backward", "lineboundary");
      return deleteCurrentSelection(composer);
    case "delete-line":
      sel.modify("move", "backward", "lineboundary");
      sel.modify("extend", "forward", "lineboundary");
      return deleteCurrentSelection(composer);
    case "delete-word":
      sel.modify("extend", "forward", "word");
      return deleteCurrentSelection(composer);
    case "delete-word-back":
      sel.modify("extend", "backward", "word");
      return deleteCurrentSelection(composer);
    case "delete-char":
      sel.modify("extend", "forward", "character");
      return deleteCurrentSelection(composer);
    case "delete-char-back":
      sel.modify("extend", "backward", "character");
      return deleteCurrentSelection(composer);
    case "move-word":
      sel.modify("move", "forward", "word");
      return "";
    case "move-word-back":
      sel.modify("move", "backward", "word");
      return "";
    case "move-bol":
      sel.modify("move", "backward", "lineboundary");
      return "";
    case "move-eol":
      sel.modify("move", "forward", "lineboundary");
      return "";
    case "move-char-forward":
      sel.modify("move", "forward", "character");
      return "";
    case "move-char-back":
      sel.modify("move", "backward", "character");
      return "";
    case "open-below":
      sel.modify("move", "forward", "lineboundary");
      insertTextInComposer(composer, "\n");
      return "";
    case "open-above":
      sel.modify("move", "backward", "lineboundary");
      insertTextInComposer(composer, "\n");
      sel.modify("move", "backward", "character");
      return "";
    case "paste-after":
      insertTextInComposer(composer, pasteText);
      return "";
    case "paste-before":
      insertTextInComposer(composer, pasteText);
      return "";
    case "undo":
      document.execCommand("undo");
      return "";
    case "redo":
      document.execCommand("redo");
      return "";
  }
}

function extendVisualSelection(
  key: string,
  visualInComposer: boolean,
  composer: HTMLElement | null,
): boolean {
  if (visualInComposer && composer instanceof HTMLTextAreaElement) {
    const start = composer.selectionStart ?? 0;
    const end = composer.selectionEnd ?? start;
    const val = composer.value;
    if (key === "l" || key === "ArrowRight") {
      composer.setSelectionRange(start, Math.min(val.length, end + 1));
      return true;
    }
    if (key === "h" || key === "ArrowLeft") {
      composer.setSelectionRange(start, Math.max(start, end - 1));
      return true;
    }
    if (key === "w" || key === "e") {
      const rest = val.slice(end);
      const match = rest.match(/^\S+\s*|^\s+/);
      composer.setSelectionRange(start, match ? end + match[0].length : val.length);
      return true;
    }
    if (key === "b") {
      const before = val.slice(0, end);
      const match = before.match(/\S+\s*$|\s+$/);
      composer.setSelectionRange(start, Math.max(start, match ? end - match[0].length : 0));
      return true;
    }
    if (key === "$") {
      const nl = val.indexOf("\n", end);
      composer.setSelectionRange(start, nl === -1 ? val.length : nl);
      return true;
    }
    if (key === "0" || key === "^") {
      const lineStart = val.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
      composer.setSelectionRange(lineStart, end);
      return true;
    }
    return false;
  }
  const sel = window.getSelection() as SelectionWithModify | null;
  if (!sel?.modify) return false;
  if (key === "l" || key === "ArrowRight") {
    sel.modify("extend", "forward", "character");
    return true;
  }
  if (key === "h" || key === "ArrowLeft") {
    sel.modify("extend", "backward", "character");
    return true;
  }
  if (key === "w" || key === "e") {
    sel.modify("extend", "forward", "word");
    return true;
  }
  if (key === "b") {
    sel.modify("extend", "backward", "word");
    return true;
  }
  if (key === "j" || key === "ArrowDown") {
    sel.modify("extend", "forward", "line");
    return true;
  }
  if (key === "k" || key === "ArrowUp") {
    sel.modify("extend", "backward", "line");
    return true;
  }
  if (key === "$") {
    sel.modify("extend", "forward", "lineboundary");
    return true;
  }
  if (key === "0" || key === "^") {
    sel.modify("extend", "backward", "lineboundary");
    return true;
  }
  return false;
}

export function attachCompactVimController(callbacks: {
  readonly enabled: boolean;
  readonly onModeChange: (mode: VimMode) => void;
  readonly onPaneChange: (pane: VimPane) => void;
  readonly onNoticeChange?: (notice: string | null) => void;
}): () => void {
  const { enabled, onModeChange, onPaneChange, onNoticeChange } = callbacks;

  let currentPane: VimPane = "CHAT";
  let currentMode: VimMode = "NORMAL";
  let allowNextInsertFocus = false;
  let paletteInsert = false;
  let autoOpenedLeft = false;
  let autoOpenedRight = false;
  let autoOpenedBottom = false;
  let focusedItem: HTMLElement | null = null;
  let pendingOp: "" | "g" | "d" | "c" | "y" | "w" = "";
  let pendingOpAt = 0;
  let pendingPaneFocusTimer: number | null = null;
  let noticeTimer: number | null = null;
  let visualInComposer = false;
  let yankRegister = "";
  let lastComposerRange: Range | null = null;
  let panePulseTick = 0;

  const flashNotice = (label: string) => {
    if (!onNoticeChange) return;
    if (noticeTimer !== null) window.clearTimeout(noticeTimer);
    onNoticeChange(label);
    noticeTimer = window.setTimeout(() => {
      noticeTimer = null;
      onNoticeChange(null);
    }, 900);
  };

  const yankText = (text: string, notify = true) => {
    if (!text) return;
    yankRegister = text;
    copyText(text);
    if (notify) flashNotice("YANKED");
  };

  const setPendingOp = (op: "" | "g" | "d" | "c" | "y" | "w") => {
    pendingOp = op;
    pendingOpAt = op ? Date.now() : 0;
  };

  const readPendingOp = (): "" | "g" | "d" | "c" | "y" | "w" => {
    if (!pendingOp) return "";
    if (Date.now() - pendingOpAt > 600) {
      pendingOp = "";
      return "";
    }
    return pendingOp;
  };

  const clearFocusedItem = () => {
    if (focusedItem) {
      focusedItem.removeAttribute("data-vim-focused");
      focusedItem = null;
    }
  };

  const setFocusedItem = (el: HTMLElement | null) => {
    clearFocusedItem();
    if (!el) return;
    focusedItem = el;
    el.setAttribute("data-vim-focused", "true");
    el.scrollIntoView({ block: "nearest" });
  };

  const setActivePane = (pane: VimPane) => {
    const changed = currentPane !== pane;
    currentPane = pane;
    onPaneChange(pane);
    document.documentElement.setAttribute("data-vim-active-pane", pane);
    if (changed) {
      panePulseTick += 1;
      document.documentElement.setAttribute(
        "data-vim-pane-pulse",
        panePulseTick % 2 === 0 ? "a" : "b",
      );
    }
  };

  const setActiveMode = (mode: VimMode) => {
    currentMode = mode;
    onModeChange(mode);
    document.documentElement.setAttribute("data-vim-mode", mode);
  };

  const runComposerEdit = (op: ComposerEditOp, enterInsert: boolean, pasteText = "") => {
    const composer = findComposer();
    if (!composer) return false;
    allowNextInsertFocus = true;
    composer.focus();
    const removed = applyComposerOp(composer, op, lastComposerRange, pasteText);
    if (removed) yankText(removed, false);
    lastComposerRange = captureComposerRange(composer);
    if (enterInsert) {
      setActivePane("CHAT");
      setActiveMode("INSERT");
    } else {
      allowNextInsertFocus = false;
      composer.blur();
      setActiveMode("NORMAL");
    }
    return true;
  };

  const getPaneItems = (pane: "LEFT" | "RIGHT" | "FLOAT_TREE"): HTMLElement[] => {
    const selector =
      pane === "RIGHT"
        ? "[data-app-sidebar] [data-sidebar-row]"
        : pane === "FLOAT_TREE"
          ? '[data-right-panel-surface-content] [data-file-explorer-pane] :is([role="treeitem"], [role="tree"] button, [data-slot="scroll-area-viewport"] button, button)'
          : '[data-right-panel-surface-content] :is([role="treeitem"], [role="tree"] button, [data-slot="scroll-area-viewport"] button)';
    return Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
      (el) => el.offsetParent !== null && el.getBoundingClientRect().height > 0,
    );
  };

  const findTreeShadowRoot = (scope?: HTMLElement | null): ShadowRoot | null => {
    const container =
      scope ?? document.querySelector<HTMLElement>("[data-right-panel-surface-content]");
    if (!container) return null;
    for (const el of [container, ...Array.from(container.querySelectorAll<HTMLElement>("*"))]) {
      if (el.shadowRoot) return el.shadowRoot;
    }
    return null;
  };

  const findFileTreeTarget = (pane: "LEFT" | "FLOAT_TREE"): HTMLElement | null => {
    const scope =
      pane === "FLOAT_TREE"
        ? document.querySelector<HTMLElement>(
            "[data-right-panel-surface-content] [data-file-explorer-pane]",
          )
        : document.querySelector<HTMLElement>("[data-right-panel-surface-content]");
    const shadow = findTreeShadowRoot(scope);
    if (shadow) {
      const activeInShadow = shadow.activeElement;
      if (activeInShadow instanceof HTMLElement && activeInShadow.hasAttribute("data-item-path")) {
        return activeInShadow;
      }
      const focusedRow = shadow.querySelector<HTMLElement>(
        'button[data-item-path][data-item-focused="true"], [data-item-path][tabindex="0"], button[data-item-path]',
      );
      if (focusedRow) return focusedRow;
      const tree = shadow.querySelector<HTMLElement>('[role="tree"], [tabindex]');
      if (tree) return tree;
    }
    return scope?.querySelector<HTMLElement>('[role="tree"], [role="treeitem"]') ?? null;
  };

  const dispatchTreeKey = (target: HTMLElement, key: string) => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, composed: true }),
    );
  };

  const focusFirstItemInPane = (pane: "LEFT" | "RIGHT" | "FLOAT_TREE") => {
    if (pendingPaneFocusTimer !== null) {
      window.clearTimeout(pendingPaneFocusTimer);
      pendingPaneFocusTimer = null;
    }
    const pick = () => {
      if (currentPane !== pane) return;
      if (pane === "LEFT" || pane === "FLOAT_TREE") {
        const scope =
          pane === "FLOAT_TREE"
            ? document.querySelector<HTMLElement>(
                "[data-right-panel-surface-content] [data-file-explorer-pane]",
              )
            : document.querySelector<HTMLElement>("[data-right-panel-surface-content]");
        const shadow = findTreeShadowRoot(scope);
        const firstRow = shadow?.querySelector<HTMLElement>("button[data-item-path]");
        if (firstRow) {
          firstRow.focus();
          dispatchTreeKey(firstRow, "Home");
          return;
        }
        const tree = findFileTreeTarget(pane);
        if (tree) {
          tree.focus();
          dispatchTreeKey(tree, "Home");
          return;
        }
      }
      const items = getPaneItems(pane);
      if (items[0]) setFocusedItem(items[0]);
    };
    pick();
    pendingPaneFocusTimer = window.setTimeout(() => {
      pendingPaneFocusTimer = null;
      pick();
    }, 80);
  };

  setActivePane("CHAT");
  if (
    document.activeElement instanceof HTMLElement &&
    isEditableTarget(document.activeElement) &&
    !document.activeElement.closest("[data-thread-terminal-drawer]")
  ) {
    document.activeElement.blur();
  }
  setActiveMode("NORMAL");

  const toggleLeftPanelButton = () =>
    document.querySelector<HTMLButtonElement>(
      "[data-workspace-titlebar-controls] [data-right-panel-toggle]",
    );
  const toggleRightSidebarButton = () =>
    document.querySelector<HTMLButtonElement>("[data-sidebar-control-right] button");
  const toggleTerminalButton = () =>
    document.querySelector<HTMLButtonElement>(
      "[data-workspace-titlebar-controls] [data-terminal-toggle]",
    );
  const isLeftPanelOpen = () => Boolean(document.querySelector("[data-right-panel-tabbar]"));
  const isRightSidebarOpen = () =>
    document.querySelector<HTMLElement>('[data-slot="sidebar"]')?.dataset.state === "expanded";
  const isTerminalOpen = () =>
    toggleTerminalButton()?.getAttribute("aria-pressed") === "true" ||
    Boolean(document.querySelector('[data-thread-terminal-drawer][data-open="true"]'));

  const collapseAutoOpenedBottom = () => {
    if (autoOpenedBottom && isTerminalOpen()) {
      toggleTerminalButton()?.click();
    }
    autoOpenedBottom = false;
  };

  const moveToBottom = () => {
    if (currentPane === "BOTTOM") return;
    clearFocusedItem();
    if (!isTerminalOpen()) {
      toggleTerminalButton()?.click();
      autoOpenedBottom = true;
    }
    setActivePane("BOTTOM");
  };

  const leaveBottomToChat = () => {
    if (currentPane !== "BOTTOM") return;
    collapseAutoOpenedBottom();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setActiveMode("NORMAL");
    setActivePane("CHAT");
  };

  const movePane = (direction: -1 | 1) => {
    const floating = findFloatingRoot();
    if (floating) {
      const hasTree = Boolean(floating.querySelector("[data-file-explorer-pane]"));
      if (direction === -1 && hasTree && currentPane !== "FLOAT_TREE") {
        clearFocusedItem();
        setActivePane("FLOAT_TREE");
        focusFirstItemInPane("FLOAT_TREE");
      } else if (direction === 1 && currentPane === "FLOAT_TREE") {
        clearFocusedItem();
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        setActivePane("FLOAT");
      }
      return;
    }
    if (currentPane === "BOTTOM") collapseAutoOpenedBottom();
    const base =
      currentPane === "FLOAT" || currentPane === "FLOAT_TREE" || currentPane === "BOTTOM"
        ? "CHAT"
        : currentPane;
    const idx = PANE_ORDER.indexOf(base);
    const next = PANE_ORDER[Math.max(0, Math.min(PANE_ORDER.length - 1, idx + direction))]!;
    if (next === base) return;

    if (next === "LEFT") {
      clearFocusedItem();
      if (!isLeftPanelOpen()) {
        toggleLeftPanelButton()?.click();
        autoOpenedLeft = true;
      }
      setActivePane(next);
      focusFirstItemInPane("LEFT");
      return;
    }
    if (next === "RIGHT") {
      clearFocusedItem();
      if (!isRightSidebarOpen()) {
        toggleRightSidebarButton()?.click();
        autoOpenedRight = true;
      }
      setActivePane(next);
      focusFirstItemInPane("RIGHT");
      return;
    }
    clearFocusedItem();
    if (autoOpenedLeft && isLeftPanelOpen()) toggleLeftPanelButton()?.click();
    autoOpenedLeft = false;
    if (autoOpenedRight && isRightSidebarOpen()) toggleRightSidebarButton()?.click();
    autoOpenedRight = false;
    setActivePane("CHAT");
  };

  const handlePointerDown = (event: PointerEvent) => {
    if (isEditableTarget(event.target)) {
      allowNextInsertFocus = true;
    }
    if (event.target instanceof HTMLElement) {
      const floating = findFloatingRoot();
      if (event.target.closest("[data-thread-terminal-drawer]")) {
        setActivePane("BOTTOM");
      } else if (floating?.contains(event.target)) {
        setActivePane(event.target.closest("[data-file-explorer-pane]") ? "FLOAT_TREE" : "FLOAT");
      } else if (event.target.closest("[data-right-panel-surface-content]")) {
        setActivePane("LEFT");
      } else if (event.target.closest("[data-app-sidebar]")) {
        setActivePane("RIGHT");
      } else if (event.target.closest("[data-chat-column]")) {
        setActivePane("CHAT");
      }
    }
  };

  const syncModeFromFocus = () => {
    if (suppressingFocusSync) return;
    const active = document.activeElement;
    const inPalette =
      active instanceof HTMLElement && Boolean(active.closest("[data-command-palette]"));
    const editable = isEditableTarget(active);
    if (inPalette) {
      setActiveMode(paletteInsert ? "INSERT" : "NORMAL");
    } else if (currentMode === "VISUAL") {
      // Keep VISUAL mode while user is selecting text with v/V.
    } else if (editable && !active?.closest("[data-thread-terminal-drawer]")) {
      if (currentMode === "NORMAL" && !allowNextInsertFocus) {
        if (active instanceof HTMLElement) active.blur();
        return;
      }
      allowNextInsertFocus = false;
      setActiveMode("INSERT");
    } else if (!editable) {
      allowNextInsertFocus = false;
      setActiveMode("NORMAL");
    }
    const floating = findFloatingRoot();
    if (floating) {
      if (currentPane !== "FLOAT" && currentPane !== "FLOAT_TREE") {
        setActivePane("FLOAT");
      }
    } else if (currentPane === "FLOAT" || currentPane === "FLOAT_TREE") {
      setActivePane("CHAT");
    }
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (!enabled || event.defaultPrevented) return;

    // 1. Command Palette (Ctrl+K / Ctrl+P) NORMAL / INSERT mode.
    const palette = document.querySelector<HTMLElement>('[data-command-palette="true"]');
    if (palette) {
      const dispatchPaletteArrow = (key: "ArrowDown" | "ArrowUp") => {
        const target = palette.querySelector<HTMLInputElement>("input") ?? palette;
        target.dispatchEvent(
          new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, composed: true }),
        );
      };
      if (
        event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        (event.key === "j" || event.key === "k")
      ) {
        dispatchPaletteArrow(event.key === "j" ? "ArrowDown" : "ArrowUp");
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (paletteInsert) {
        if (event.key === "Escape") {
          paletteInsert = false;
          setActiveMode("NORMAL");
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "i" || event.key === "a") {
        paletteInsert = true;
        setActiveMode("INSERT");
        palette.querySelector<HTMLInputElement>("input")?.focus();
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key === "j" || event.key === "k") {
        dispatchPaletteArrow(event.key === "j" ? "ArrowDown" : "ArrowUp");
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key === "h" || event.key === "l") {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key === "Escape") {
        paletteInsert = false;
        setActiveMode("NORMAL");
        return;
      }
      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    if (paletteInsert) {
      paletteInsert = false;
      if (!isEditableTarget(document.activeElement)) setActiveMode("NORMAL");
    }

    // 2. Sync floating pane state automatically.
    const floatingRoot = findFloatingRoot();
    if (floatingRoot && currentPane !== "FLOAT" && currentPane !== "FLOAT_TREE") {
      clearFocusedItem();
      setActivePane("FLOAT");
    } else if (!floatingRoot && (currentPane === "FLOAT" || currentPane === "FLOAT_TREE")) {
      clearFocusedItem();
      setActivePane("CHAT");
    }

    // 3. Escape: VISUAL -> NORMAL, INSERT -> NORMAL, FLOAT -> close, CHAT message -> clear.
    if (event.key === "Escape") {
      setPendingOp("");
      const hasOverlay = document.querySelector(
        '[data-slot="dialog-popup"], [data-slot="alert-dialog-popup"], [data-slot="popover-popup"], [data-slot="menu-popup"]',
      );
      if (hasOverlay) return;
      if (currentMode === "VISUAL") {
        window.getSelection()?.removeAllRanges();
        if (visualInComposer && document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        visualInComposer = false;
        setActiveMode("NORMAL");
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const active = document.activeElement;
      if (active instanceof HTMLElement && isEditableTarget(active)) {
        if (!active.closest("[data-thread-terminal-drawer]")) {
          if (active === findComposer()) {
            lastComposerRange = captureComposerRange(active);
          }
          active.blur();
          setActiveMode("NORMAL");
          event.preventDefault();
        }
        return;
      }
      const closeFloating = document.querySelector<HTMLButtonElement>(
        '[data-right-panel-tabbar][data-active-surface-kind]:not([data-active-surface-kind="files"]):not([data-active-surface-kind="empty"]) button[aria-label="Close floating window"]',
      );
      if (closeFloating) {
        closeFloating.click();
        setActivePane("CHAT");
        event.preventDefault();
        return;
      }
      if (focusedItem && currentPane === "CHAT") {
        clearFocusedItem();
        event.preventDefault();
      }
      return;
    }

    // 4. VISUAL mode operators (h/j/k/l/w/b/e/0/$ extend selection, y = yank, d/x/c in composer).
    if (currentMode === "VISUAL" && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (event.key === "y") {
        const composer = findComposer();
        const selected =
          visualInComposer &&
          (composer instanceof HTMLTextAreaElement || composer instanceof HTMLInputElement)
            ? composer.value.slice(composer.selectionStart ?? 0, composer.selectionEnd ?? 0)
            : (window.getSelection()?.toString() ?? "");
        const fallback = visualInComposer
          ? composerText(composer ?? document.body)
          : focusedItem
            ? extractReadableText(focusedItem)
            : "";
        yankText(selected || fallback);
        window.getSelection()?.removeAllRanges();
        if (visualInComposer && document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        visualInComposer = false;
        setActiveMode("NORMAL");
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (visualInComposer && (event.key === "d" || event.key === "x" || event.key === "c")) {
        const composer = findComposer();
        if (composer) {
          const removed = deleteCurrentSelection(composer);
          if (removed) yankText(removed, false);
          lastComposerRange = captureComposerRange(composer);
          visualInComposer = false;
          if (event.key === "c") {
            allowNextInsertFocus = true;
            composer.focus();
            setActiveMode("INSERT");
          } else {
            composer.blur();
            setActiveMode("NORMAL");
          }
          event.preventDefault();
          event.stopPropagation();
          return;
        }
      }
      if (event.key === "v" || event.key === "V") {
        window.getSelection()?.removeAllRanges();
        if (visualInComposer && document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        visualInComposer = false;
        setActiveMode("NORMAL");
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (extendVisualSelection(event.key, visualInComposer, findComposer())) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (visualInComposer && event.key.length === 1) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }

    // 5. Ctrl+h/l/j/k pane switching (and floating window scrolling/switching).
    if (event.ctrlKey && !event.metaKey && !event.altKey) {
      if (event.key === "k" && currentPane === "BOTTOM") {
        leaveBottomToChat();
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (!(
        event.target instanceof HTMLElement && event.target.closest("[data-thread-terminal-drawer]")
      )) {
        if (floatingRoot && (event.key === "j" || event.key === "k")) {
          if (currentPane === "FLOAT_TREE") {
            const tree = findFileTreeTarget("FLOAT_TREE");
            if (tree) {
              tree.focus();
              dispatchTreeKey(tree, event.key === "j" ? "ArrowDown" : "ArrowUp");
            } else {
              const items = getPaneItems("FLOAT_TREE");
              const idx = focusedItem ? items.indexOf(focusedItem) : -1;
              const nextIdx =
                idx < 0
                  ? 0
                  : Math.max(0, Math.min(items.length - 1, idx + (event.key === "j" ? 1 : -1)));
              setFocusedItem(items[nextIdx] ?? null);
            }
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          const scroller = findPaneScrollContainer("FLOAT", "y");
          if (scroller) {
            const delta = Math.max(320, Math.round(scroller.clientHeight));
            scroller.scrollBy({ top: event.key === "j" ? delta : -delta, behavior: "smooth" });
            event.preventDefault();
            event.stopPropagation();
            return;
          }
        }
        if (event.key === "j" && !floatingRoot) {
          moveToBottom();
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        if (event.key === "h" || event.key === "l") {
          if (
            document.activeElement instanceof HTMLElement &&
            isEditableTarget(document.activeElement)
          ) {
            document.activeElement.blur();
            setActiveMode("NORMAL");
          }
          movePane(event.key === "h" ? -1 : 1);
          event.preventDefault();
          event.stopPropagation();
          return;
        }
      }
    }

    if (isEditableTarget(event.target)) return;
    if (event.metaKey || event.altKey) return;

    // 6. Pending multi-key operators (Ctrl+w, gg, dd, dw, db, cc, cw, yy).
    const op = readPendingOp();
    if (op === "w") {
      setPendingOp("");
      if (event.key === "h" || event.key === "ArrowLeft") {
        movePane(-1);
        event.preventDefault();
        return;
      }
      if (event.key === "l" || event.key === "ArrowRight") {
        movePane(1);
        event.preventDefault();
        return;
      }
      if (event.key === "j" || event.key === "ArrowDown") {
        moveToBottom();
        event.preventDefault();
        return;
      }
      if (event.key === "k" || event.key === "ArrowUp") {
        leaveBottomToChat();
        event.preventDefault();
        return;
      }
    }
    if (op === "d") {
      setPendingOp("");
      if (event.key === "d") {
        if (runComposerEdit("delete-line", false)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "w" || event.key === "e") {
        if (runComposerEdit("delete-word", false)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "b") {
        if (runComposerEdit("delete-word-back", false)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "$") {
        if (runComposerEdit("delete-to-eol", false)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "0" || event.key === "^") {
        if (runComposerEdit("delete-to-bol", false)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
    }
    if (op === "c") {
      setPendingOp("");
      if (event.key === "c") {
        if (runComposerEdit("delete-line", true)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "w" || event.key === "e") {
        if (runComposerEdit("delete-word", true)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "b") {
        if (runComposerEdit("delete-word-back", true)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "$") {
        if (runComposerEdit("delete-to-eol", true)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "0" || event.key === "^") {
        if (runComposerEdit("delete-to-bol", true)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
    }
    if (op === "y") {
      setPendingOp("");
      if (event.key === "y") {
        const composer = findComposer();
        const centered = !floatingRoot && currentPane === "CHAT" ? findCenteredChatMessage() : null;
        const text =
          (focusedItem ? extractReadableText(focusedItem) : "") ||
          (floatingRoot ? (floatingRoot.innerText || floatingRoot.textContent || "").trim() : "") ||
          (composer ? composerText(composer).trim() : "") ||
          (centered ? extractReadableText(messageFocusTarget(centered)) : "");
        if (text) yankText(text);
        event.preventDefault();
        event.stopPropagation();
        return;
      }
    }

    // 7. Ctrl bindings in NORMAL mode (Ctrl+w, Ctrl+d, Ctrl+u, Ctrl+r).
    if (event.ctrlKey) {
      if (event.key === "w") {
        setPendingOp("w");
        event.preventDefault();
        return;
      }
      if (event.key === "d" || event.key === "u") {
        const scroller = findPaneScrollContainer(currentPane, "y");
        if (!scroller) return;
        const delta = Math.max(320, Math.round(scroller.clientHeight));
        scroller.scrollBy({ top: event.key === "d" ? delta : -delta, behavior: "smooth" });
        event.preventDefault();
        return;
      }
      if (event.key === "r" && currentPane === "CHAT") {
        if (runComposerEdit("redo", false)) {
          event.preventDefault();
          event.stopPropagation();
        }
      }
      return;
    }

    // 8. Pane navigation shortcuts H / L.
    if (event.key === "H") {
      movePane(-1);
      event.preventDefault();
      return;
    }
    if (event.key === "L") {
      movePane(1);
      event.preventDefault();
      return;
    }

    // 9. Standard Vim operators & insert/visual/editing bindings in CHAT.
    if (!floatingRoot && currentPane === "CHAT") {
      if (event.key === "i" || event.key === "a") {
        const composer = findComposer();
        if (composer) {
          clearFocusedItem();
          allowNextInsertFocus = true;
          composer.focus();
          ensureCaretInComposer(composer, lastComposerRange);
          if (event.key === "a") applyComposerOp(composer, "move-char-forward", lastComposerRange);
          lastComposerRange = captureComposerRange(composer);
          setActiveMode("INSERT");
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "I") {
        if (runComposerEdit("move-bol", true)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "A") {
        if (runComposerEdit("move-eol", true)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "o") {
        if (runComposerEdit("open-below", true)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "O") {
        if (runComposerEdit("open-above", true)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "D") {
        if (runComposerEdit("delete-to-eol", false)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "C") {
        if (runComposerEdit("delete-to-eol", true)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "s") {
        if (runComposerEdit("delete-char", true)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "S") {
        if (runComposerEdit("delete-line", true)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "x") {
        if (runComposerEdit("delete-char", false)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "X") {
        if (runComposerEdit("delete-char-back", false)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "Y") {
        const composer = findComposer();
        const centered = findCenteredChatMessage();
        const text =
          (focusedItem ? extractReadableText(focusedItem) : "") ||
          (composer ? composerText(composer).trim() : "") ||
          (centered ? extractReadableText(messageFocusTarget(centered)) : "");
        if (text) yankText(text);
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key === "d" || event.key === "c" || event.key === "y") {
        if (event.key === "y") {
          const activeSelection = window.getSelection()?.toString() ?? "";
          if (activeSelection.length > 0) {
            yankText(activeSelection);
            window.getSelection()?.removeAllRanges();
            event.preventDefault();
            event.stopPropagation();
            return;
          }
        }
        setPendingOp(event.key);
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key === "w" || event.key === "e") {
        if (runComposerEdit("move-word", false)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "b") {
        if (runComposerEdit("move-word-back", false)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "0" || event.key === "^") {
        if (runComposerEdit("move-bol", false)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "$") {
        if (runComposerEdit("move-eol", false)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "u") {
        if (runComposerEdit("undo", false)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "p" || event.key === "P") {
        const pasteOp = event.key === "p" ? "paste-after" : "paste-before";
        if (yankRegister) {
          if (runComposerEdit(pasteOp, false, yankRegister)) {
            event.preventDefault();
            event.stopPropagation();
          }
          return;
        }
        const composer = findComposer();
        if (composer && navigator.clipboard?.readText) {
          void navigator.clipboard
            .readText()
            .then((clip) => {
              if (!clip) return;
              runComposerEdit(pasteOp, false, clip);
            })
            .catch(() => {});
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "v" || event.key === "V") {
        const isLineVisual = event.key === "V";
        // If a chat message (LLM output or user bubble) is focused, select its text in VISUAL mode!
        if (focusedItem) {
          visualInComposer = false;
          const selectTarget = messageContentTarget(focusedItem);
          if (isLineVisual) selectElementText(selectTarget);
          else startVisualAtElementStart(selectTarget);
          setActiveMode("VISUAL");
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        const composer = findComposer();
        if (composer && composerText(composer).length > 0) {
          visualInComposer = true;
          allowNextInsertFocus = true;
          composer.focus();
          if (isLineVisual) {
            selectElementText(composer);
          } else {
            ensureCaretInComposer(composer, lastComposerRange);
            startVisualAtElementStart(composer);
          }
          setActiveMode("VISUAL");
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        const centered = findCenteredChatMessage();
        if (centered) {
          const target = messageFocusTarget(centered);
          setFocusedItem(target);
          visualInComposer = false;
          const selectTarget = messageContentTarget(target);
          if (isLineVisual) selectElementText(selectTarget);
          else startVisualAtElementStart(selectTarget);
          setActiveMode("VISUAL");
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
    }

    // 9b. VISUAL / yank inside floating window content.
    if (floatingRoot && currentPane === "FLOAT") {
      if (event.key === "y") {
        setPendingOp("y");
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key === "v" || event.key === "V") {
        const scroller = findPaneScrollContainer("FLOAT", "y") ?? floatingRoot;
        visualInComposer = false;
        if (event.key === "V") selectElementText(scroller);
        else startVisualAtElementStart(scroller);
        setActiveMode("VISUAL");
        event.preventDefault();
        event.stopPropagation();
        return;
      }
    }

    // 10. i / a from LEFT or RIGHT jumps straight to chat composer INSERT.
    if (!floatingRoot && (event.key === "i" || event.key === "a")) {
      const composer = findComposer();
      if (composer) {
        clearFocusedItem();
        setActivePane("CHAT");
        allowNextInsertFocus = true;
        composer.focus();
        setActiveMode("INSERT");
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }

    // 11. Tab / Shift+Tab in CHAT: pick centered message first, then step down / up; user messages highlight bubble.
    if (event.key === "Tab" && currentPane === "CHAT") {
      const messages = Array.from(
        document.querySelectorAll<HTMLElement>(
          '[data-chat-column] [data-timeline-row-kind="message"]',
        ),
      ).filter((el) => el.offsetParent !== null && el.getBoundingClientRect().height > 0);
      if (messages.length > 0) {
        const idx = focusedItem
          ? messages.findIndex((row) => row === focusedItem || row.contains(focusedItem))
          : -1;
        let nextRow: HTMLElement | null;
        if (idx < 0) {
          nextRow = findCenteredChatMessage() ?? messages[0] ?? null;
        } else {
          const nextIdx = Math.max(
            0,
            Math.min(messages.length - 1, idx + (event.shiftKey ? -1 : 1)),
          );
          nextRow = messages[nextIdx] ?? null;
        }
        const focusTarget = nextRow ? messageFocusTarget(nextRow) : null;
        setFocusedItem(focusTarget);
        focusTarget?.scrollIntoView({ block: "center", behavior: "smooth" });
        event.preventDefault();
        event.stopPropagation();
        return;
      }
    }

    // 12. j / k / h / l / Enter / G / gg / / navigation across all panes.
    if (event.key === "j" || event.key === "k") {
      if (currentPane === "LEFT" || currentPane === "FLOAT_TREE") {
        const tree = findFileTreeTarget(currentPane);
        if (tree) {
          tree.focus();
          dispatchTreeKey(tree, event.key === "j" ? "ArrowDown" : "ArrowUp");
          event.preventDefault();
          event.stopPropagation();
          return;
        }
      }
      if (currentPane === "LEFT" || currentPane === "RIGHT" || currentPane === "FLOAT_TREE") {
        const items = getPaneItems(currentPane);
        if (items.length > 0) {
          const idx = focusedItem ? items.indexOf(focusedItem) : -1;
          const nextIdx =
            idx < 0
              ? 0
              : Math.max(0, Math.min(items.length - 1, idx + (event.key === "j" ? 1 : -1)));
          setFocusedItem(items[nextIdx] ?? null);
          event.preventDefault();
          event.stopPropagation();
          return;
        }
      }
      const scroller = findPaneScrollContainer(currentPane, "y");
      if (!scroller) return;
      scroller.scrollBy({ top: event.key === "j" ? 160 : -160, behavior: "smooth" });
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (
      event.key === "Enter" &&
      (currentPane === "LEFT" || currentPane === "RIGHT" || currentPane === "FLOAT_TREE")
    ) {
      if (currentPane === "LEFT" || currentPane === "FLOAT_TREE") {
        const target = findFileTreeTarget(currentPane);
        if (target) {
          if (target.hasAttribute("data-item-path")) target.click();
          else dispatchTreeKey(target, "Enter");
          event.preventDefault();
          event.stopPropagation();
          return;
        }
      }
      if (focusedItem) {
        focusedItem.click();
        event.preventDefault();
        event.stopPropagation();
        return;
      }
    }
    if (event.key === "h" || event.key === "l") {
      if (currentPane === "LEFT" || currentPane === "FLOAT_TREE") {
        const tree = findFileTreeTarget(currentPane);
        if (tree) {
          tree.focus();
          dispatchTreeKey(tree, event.key === "l" ? "ArrowRight" : "ArrowLeft");
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        if (focusedItem) {
          const expanded = focusedItem.getAttribute("aria-expanded");
          if (
            (event.key === "l" && expanded !== "true") ||
            (event.key === "h" && expanded === "true")
          ) {
            focusedItem.click();
            event.preventDefault();
            event.stopPropagation();
            return;
          }
        }
      }
      const scroller = findPaneScrollContainer(currentPane, "x");
      if (scroller && isScrollableX(scroller)) {
        scroller.scrollBy({ left: event.key === "l" ? 160 : -160 });
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (!floatingRoot && currentPane === "CHAT") {
        if (runComposerEdit(event.key === "l" ? "move-char-forward" : "move-char-back", false)) {
          event.preventDefault();
          event.stopPropagation();
        }
      }
      return;
    }
    if (event.key === "G") {
      if (currentPane === "LEFT" || currentPane === "FLOAT_TREE") {
        const tree = findFileTreeTarget(currentPane);
        if (tree) {
          tree.focus();
          dispatchTreeKey(tree, "End");
          event.preventDefault();
          event.stopPropagation();
          return;
        }
      }
      if (currentPane === "RIGHT" || currentPane === "FLOAT_TREE") {
        const items = getPaneItems(currentPane);
        if (items.length > 0) {
          setFocusedItem(items[items.length - 1] ?? null);
          event.preventDefault();
          event.stopPropagation();
          return;
        }
      }
      const scroller = findPaneScrollContainer(currentPane, "y");
      if (!scroller) return;
      scroller.scrollTo({ top: scroller.scrollHeight, behavior: "smooth" });
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.key === "g") {
      if (op === "g") {
        setPendingOp("");
        if (currentPane === "LEFT" || currentPane === "FLOAT_TREE") {
          const tree = findFileTreeTarget(currentPane);
          if (tree) {
            tree.focus();
            dispatchTreeKey(tree, "Home");
            event.preventDefault();
            event.stopPropagation();
            return;
          }
        }
        if (currentPane === "RIGHT" || currentPane === "FLOAT_TREE") {
          const items = getPaneItems(currentPane);
          if (items.length > 0) {
            setFocusedItem(items[0] ?? null);
            event.preventDefault();
            event.stopPropagation();
            return;
          }
        }
        const scroller = findPaneScrollContainer(currentPane, "y");
        if (!scroller) return;
        scroller.scrollTo({ top: 0, behavior: "smooth" });
        event.preventDefault();
        event.stopPropagation();
      } else {
        setPendingOp("g");
      }
      return;
    }
    if (event.key === "/") {
      const floatingSearch = floatingRoot?.querySelector<HTMLInputElement>(
        'input[type="search"], input[role="searchbox"]',
      );
      const search =
        floatingSearch ??
        document.querySelector<HTMLInputElement>('[data-app-sidebar] input[type="search"]');
      if (search) {
        allowNextInsertFocus = true;
        search.focus();
        setActiveMode("INSERT");
        event.preventDefault();
        event.stopPropagation();
      }
    }
  };

  window.addEventListener("pointerdown", handlePointerDown, true);
  window.addEventListener("keydown", handleKeyDown, true);
  window.addEventListener("focusin", syncModeFromFocus);
  window.addEventListener("focusout", syncModeFromFocus);

  return () => {
    if (pendingPaneFocusTimer !== null) window.clearTimeout(pendingPaneFocusTimer);
    if (noticeTimer !== null) window.clearTimeout(noticeTimer);
    clearFocusedItem();
    window.removeEventListener("pointerdown", handlePointerDown, true);
    window.removeEventListener("keydown", handleKeyDown, true);
    window.removeEventListener("focusin", syncModeFromFocus);
    window.removeEventListener("focusout", syncModeFromFocus);
    document.documentElement.removeAttribute("data-vim-mode");
    document.documentElement.removeAttribute("data-vim-active-pane");
    document.documentElement.removeAttribute("data-vim-pane-pulse");
  };
}
