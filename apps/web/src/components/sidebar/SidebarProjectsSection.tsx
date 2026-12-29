import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { T, useGT } from "gt-react";
import { ChevronRightIcon, FolderIcon, PlusIcon, SquarePenIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { cn } from "~/lib/utils";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { renderExplicitProjectIcon } from "../ProjectFavicon";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { SidebarSectionHeading } from "./SidebarDraftBlock";

const COLLAPSED_STORAGE_KEY = "sidebar_collapsed_projects";

function readCollapsed(): ReadonlySet<string> {
  try {
    const raw = window.localStorage.getItem(COLLAPSED_STORAGE_KEY);
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}

function writeCollapsed(collapsed: ReadonlySet<string>) {
  try {
    window.localStorage.setItem(COLLAPSED_STORAGE_KEY, JSON.stringify([...collapsed]));
  } catch {
    // The folds simply do not persist.
  }
}

const hoverButtonClassName =
  "inline-flex shrink-0 cursor-pointer items-center rounded-md px-1 text-muted-foreground transition-opacity hover:text-foreground focus-visible:opacity-100";

/**
 * Projects as folders: each folds open onto its own conversations, indented beneath it, and its
 * "+" starts another conversation there, so several can run side by side in one folder.
 */
export function SidebarProjectsSection(props: {
  groups: readonly SidebarProjectSnapshot[];
  threadsByGroupKey: ReadonlyMap<string, readonly EnvironmentThreadShell[]>;
  renderThread: (thread: EnvironmentThreadShell) => ReactNode;
  onNewThread: (group: SidebarProjectSnapshot) => void;
  onAddProject: () => void;
}) {
  const gt = useGT();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const groups = props.groups.filter((group) => !group.archived);
  const toggle = (key: string) => {
    const next = new Set(collapsed);
    if (!next.delete(key)) next.add(key);
    setCollapsed(next);
    writeCollapsed(next);
  };
  return (
    <>
      <li
        role="presentation"
        className="flex list-none items-center px-2 pt-4 pb-1.5 text-sm font-medium text-sidebar-muted-foreground"
      >
        <span className="min-w-0 flex-1 truncate">
          <T>Projects</T>
        </span>
        <SharedTooltipTrigger
          render={
            <button
              type="button"
              aria-label={gt`Add project`}
              className={hoverButtonClassName}
              onClick={props.onAddProject}
            />
          }
          label={gt`Add project`}
        >
          <PlusIcon className="size-4" />
        </SharedTooltipTrigger>
      </li>
      {groups.map((group) => {
        const threads = props.threadsByGroupKey.get(group.projectKey) ?? [];
        const open = !collapsed.has(group.projectKey);
        const newLabel = gt`New thread in ${{ project: group.displayName }}`;
        return (
          <li key={group.projectKey} className="list-none">
            <div
              role="button"
              tabIndex={0}
              aria-expanded={open}
              data-testid="sidebar-project-row"
              className="group/sidebar-row flex h-9 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-sm text-sidebar-foreground outline-none select-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              onClick={() => toggle(group.projectKey)}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  toggle(group.projectKey);
                }
              }}
            >
              <ChevronRightIcon
                aria-hidden
                className={cn(
                  "size-3.5 shrink-0 text-muted-foreground transition-transform",
                  open && "rotate-90",
                )}
              />
              {/* Only an icon the user chose: no favicon or monogram guessed from the project. */}
              {renderExplicitProjectIcon(group.projectIcon, "size-4 shrink-0") ?? (
                <FolderIcon aria-hidden className="size-4 shrink-0 text-(--sidebar-icon-color)" />
              )}
              <span className="min-w-0 flex-1 truncate" dir="auto">
                {group.displayName}
              </span>
              <SharedTooltipTrigger
                render={
                  <button
                    type="button"
                    aria-label={newLabel}
                    className={cn(
                      hoverButtonClassName,
                      "opacity-0 group-hover/sidebar-row:opacity-100",
                    )}
                    onClick={(event) => {
                      event.stopPropagation();
                      props.onNewThread(group);
                    }}
                  />
                }
                label={newLabel}
              >
                <SquarePenIcon className="size-4" />
              </SharedTooltipTrigger>
            </div>
            {open && threads.length > 0 ? (
              <ul className="m-0 list-none p-0">
                {threads.map((thread) => props.renderThread(thread))}
              </ul>
            ) : null}
          </li>
        );
      })}
    </>
  );
}

export { SidebarSectionHeading };
