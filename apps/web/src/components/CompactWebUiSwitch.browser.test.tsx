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
