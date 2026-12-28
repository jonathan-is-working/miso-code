import { useLayoutEffect, useState } from "react";
import { TypeIcon } from "lucide-react";
import { useGT } from "gt-react";

import { useCompactWebUi } from "../hooks/useCompactWebUi";
import { attachCompactVimController, type VimMode, type VimPane } from "./compactVimMode";
import { Button } from "./ui/button";
import { Menu, MenuCheckboxItem, MenuPopup, MenuTrigger } from "./ui/menu";
import "./compactWebUi.css";

const fontAreas = ["chat", "sidebar", "options"] as const;
type FontArea = (typeof fontAreas)[number];
const fontStorageKey = "t3code:compact-web-font-areas";
const fontChangeEvent = "miso:tui-font-change";
const faviconStorageKey = "miso:favicon:v1";

function readFontAreas(): ReadonlyArray<FontArea> {
  try {
    const saved = window.localStorage.getItem(fontStorageKey);
    if (saved !== null) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) return fontAreas.filter((area) => parsed.includes(area));
    }
  } catch {
    // Use the default when preferences are unavailable.
  }
  return [];
}

function writeFontAreas(next: ReadonlyArray<FontArea>) {
  try {
    window.localStorage.setItem(fontStorageKey, JSON.stringify(next));
  } catch {
    // The current page still uses the selected preferences.
  }
  window.dispatchEvent(new Event(fontChangeEvent));
}

function resolveCssColor(cssVar: string, fallback: string): string {
  const probe = document.createElement("span");
  probe.style.color = `var(${cssVar}, ${fallback})`;
  probe.style.display = "none";
  document.documentElement.appendChild(probe);
  const resolved = getComputedStyle(probe).color.trim();
  probe.remove();
  return resolved || fallback;
}

function currentFaviconThemeKey(): string {
  const themeId = document.documentElement.dataset.themeId ?? "";
  const appearance = document.documentElement.classList.contains("dark") ? "dark" : "light";
  return `${themeId}:${appearance}`;
}

function readCachedFavicon(): { themeKey: string; href: string } | null {
  try {
    const raw = window.localStorage.getItem(faviconStorageKey);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "themeKey" in parsed &&
      "href" in parsed &&
      typeof parsed.themeKey === "string" &&
      typeof parsed.href === "string" &&
      parsed.href.startsWith("data:image/svg+xml,")
    ) {
      return { themeKey: parsed.themeKey, href: parsed.href };
    }
  } catch {
    // Ignore storage errors and recompute favicon from CSS variables.
  }
  return null;
}

function writeCachedFavicon(themeKey: string, href: string) {
  try {
    window.localStorage.setItem(faviconStorageKey, JSON.stringify({ themeKey, href }));
  } catch {
    // Ignore storage errors; the current document favicon is still updated.
  }
}

function syncMisoFavicon() {
  const themeKey = currentFaviconThemeKey();
  const leaf = resolveCssColor("--miso-leaf", "var(--boot-accent, #fe8019)");
  const soil = resolveCssColor("--miso-soil", "var(--muted-foreground, #bdae93)");
  const svg = `<svg viewBox="1450 1300 3350 3900" fill="none" xmlns="http://www.w3.org/2000/svg"><ellipse cx="3089" cy="4671.01" rx="1394" ry="475" fill="${soil}"/><path d="M1580.05 1642.39C1671.13 1512.38 2142.71 1563.43 2577.96 1868.35C3013.21 2173.28 3307.35 2744.8 3216.27 2874.81C3125.19 3004.82 2412.04 2806.51 2071.18 2607.66C1730.31 2408.81 1488.97 1772.4 1580.05 1642.39Z" fill="${leaf}"/><path d="M4637.49 1445.71C4529.66 1314.33 4031 1406.74 3591.96 1767.07C3152.93 2127.4 2886.31 2760.81 2994.13 2892.18C3101.96 3023.56 3846.1 2754.6 4193.21 2515.03C4540.33 2275.46 4745.31 1577.08 4637.49 1445.71Z" fill="${leaf}"/><rect x="2838" y="2688.01" width="501" height="1983" rx="250.5" fill="${leaf}"/></svg>`;
  const href = `data:image/svg+xml,${encodeURIComponent(svg)}`;

  const cached = readCachedFavicon();
  if (!cached || cached.themeKey !== themeKey || cached.href !== href) {
    writeCachedFavicon(themeKey, href);
  }

  const existing = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]'));
  const svgLink = existing.find((el) => el.type === "image/svg+xml");
  for (const el of existing) {
    if (el !== svgLink) el.remove();
  }
  if (svgLink) {
    if (svgLink.getAttribute("href") === href) return;
    svgLink.setAttribute("href", href);
    return;
  }
  const next = document.createElement("link");
  next.rel = "icon";
  next.type = "image/svg+xml";
  next.href = href;
  document.head.appendChild(next);
}

export function TuiFontSettingsControl() {
  const gt = useGT();
  const [areas, setAreas] = useState(readFontAreas);
  const labels = { chat: gt`Chat`, sidebar: gt`Sidebar`, options: gt`Menus and settings` };
  const setFontArea = (area: FontArea, checked: boolean) => {
    const next = checked ? [...areas, area] : areas.filter((item) => item !== area);
    setAreas(next);
    writeFontAreas(next);
  };

  return (
    <Menu>
      <MenuTrigger render={<Button variant="outline" size="sm" aria-label={gt`TUI font`} />}>
        <TypeIcon aria-hidden />
        {gt`TUI font`}
      </MenuTrigger>
      <MenuPopup align="end">
        {fontAreas.map((area) => (
          <MenuCheckboxItem
            key={area}
            checked={areas.includes(area)}
            onCheckedChange={(checked) => setFontArea(area, checked)}
          >
            {labels[area]}
          </MenuCheckboxItem>
        ))}
      </MenuPopup>
    </Menu>
  );
}

export function CompactWebUiSwitch({ hidden }: { hidden: boolean }) {
  const enabled = useCompactWebUi();
  const [areas, setAreas] = useState(readFontAreas);
  const [vimMode, setVimMode] = useState<VimMode>("NORMAL");
  const [vimPane, setVimPane] = useState<VimPane>("CHAT");
  const [vimNotice, setVimNotice] = useState<string | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the document attribute scopes CSS across the chat and sidebar
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute("data-compact-web-ui", enabled);
    for (const area of fontAreas) {
      document.documentElement.toggleAttribute(
        `data-tui-font-${area}`,
        enabled && areas.includes(area),
      );
    }
    syncMisoFavicon();
    const handleFontChange = () => setAreas(readFontAreas());
    window.addEventListener(fontChangeEvent, handleFontChange);
    const observer = new MutationObserver(syncMisoFavicon);
    observer.observe(document.documentElement, {
      attributeFilter: ["class", "style", "data-theme-id", "data-compact-web-ui"],
    });
    const detachVim = attachCompactVimController({
      enabled,
      onModeChange: setVimMode,
      onPaneChange: setVimPane,
      onNoticeChange: setVimNotice,
    });

    return () => {
      detachVim();
      window.removeEventListener(fontChangeEvent, handleFontChange);
      observer.disconnect();
      document.documentElement.removeAttribute("data-compact-web-ui");
      for (const area of fontAreas) {
        document.documentElement.removeAttribute(`data-tui-font-${area}`);
      }
    };
  }, [areas, enabled]);

  if (hidden || window.desktopBridge || !enabled) return null;
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-2 left-2 z-50 flex items-center overflow-hidden rounded-md border border-border bg-card font-mono text-2xs font-semibold shadow-sm select-none"
      data-vim-statusline
    >
      <span
        className={
          vimMode === "INSERT" || vimMode === "VISUAL"
            ? "bg-primary px-2 py-0.5 text-primary-foreground"
            : "bg-secondary px-2 py-0.5 text-foreground"
        }
      >
        {vimMode}
      </span>
      <span className="px-2 py-0.5 text-muted-foreground">{vimPane}</span>
      {vimNotice ? (
        <span className="border-l border-border px-2 py-0.5 text-primary" data-vim-notice>
          {vimNotice}
        </span>
      ) : null}
    </div>
  );
}
