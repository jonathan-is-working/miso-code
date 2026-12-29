import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import {
  resolveThreadActivityTimestamp,
  toSortableTimestamp,
} from "@t3tools/client-runtime/state/thread-sort";
import { T, useGT } from "gt-react";
import { ChevronDownIcon } from "lucide-react";

import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { Button } from "../ui/button";
import { Menu, MenuPopup, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "../ui/menu";
import type { SidebarProviderEntry } from "./SidebarThreadRow";
import { resolveSidebarRowLayout } from "./sidebarRowLayout";

export const COMPACT_RECENT_ROW_LAYOUT = resolveSidebarRowLayout({
  top: ["title"],
  middle: [],
  hidden: [
    "time",
    "projectName",
    "projectIcon",
    "agents",
    "environment",
    "branch",
    "terminals",
    "pullRequest",
    "issues",
    "subagents",
  ],
});

type ProviderEntries = ReadonlyMap<string, ReadonlyMap<string, SidebarProviderEntry>>;

export function compactRecentProvider(thread: EnvironmentThreadShell, providers: ProviderEntries) {
  const instanceId = thread.runtime?.providerInstanceId ?? thread.modelSelection.instanceId;
  const entry = providers.get(thread.environmentId)?.get(instanceId) ?? null;
  return {
    key: `${entry?.driverKind ?? ""}:${entry?.acpRegistryAgentId ?? instanceId}`,
    label: entry?.displayName ?? thread.runtime?.providerName ?? instanceId,
    entry,
  };
}

type RecentProvider = ReturnType<typeof compactRecentProvider>;

export function compactRecentProviderOptions(
  threads: readonly EnvironmentThreadShell[],
  providers: ProviderEntries,
): ReadonlyMap<string, RecentProvider> {
  const options = new Map<string, RecentProvider>();
  for (const thread of threads) {
    if (thread.archivedAt !== null) continue;
    const option = compactRecentProvider(thread, providers);
    if (!options.has(option.key)) options.set(option.key, option);
  }
  return options;
}

export function sortCompactRecentThreads(threads: readonly EnvironmentThreadShell[]) {
  return threads
    .map((thread) => ({
      thread,
      timestamp: toSortableTimestamp(resolveThreadActivityTimestamp(thread) ?? undefined) ?? 0,
    }))
    .sort(
      (a, b) =>
        b.timestamp - a.timestamp ||
        a.thread.environmentId.localeCompare(b.thread.environmentId) ||
        a.thread.id.localeCompare(b.thread.id),
    )
    .map(({ thread }) => thread);
}

export function CompactRecentProviderMenu(props: {
  readonly providers: ReadonlyMap<string, RecentProvider>;
  readonly value: string | null;
  readonly onChange: (provider: string | null) => void;
}) {
  const gt = useGT();
  const selected = props.value === null ? undefined : props.providers.get(props.value);
  const label = selected?.label ?? gt`All providers`;
  const options = [...props.providers.values()].sort((a, b) => a.label.localeCompare(b.label));

  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            className="min-w-0"
            size="sm"
            variant="outline"
            aria-label={gt`Filter by provider: ${{ provider: label }}`}
          />
        }
      >
        <CompactRecentFilterLabel label={label} />
      </MenuTrigger>
      <MenuPopup align="start">
        <MenuRadioGroup
          value={props.value ?? ""}
          onValueChange={(value) => props.onChange(value === "" ? null : value)}
        >
          <MenuRadioItem value="" closeOnClick>
            <T>All providers</T>
          </MenuRadioItem>
          {options.map(({ key, label, entry }) => (
            <MenuRadioItem key={key} value={key} closeOnClick>
              <span className="flex min-w-0 items-center gap-2">
                <span aria-hidden className="flex size-4 shrink-0 items-center justify-center">
                  {entry ? (
                    <ProviderInstanceIcon
                      driverKind={entry.driverKind}
                      displayName={entry.displayName}
                      accentColor={entry.accentColor}
                      acpRegistryAgentId={entry.acpRegistryAgentId}
                      acpRegistryIconUrl={entry.acpRegistryIconUrl}
                      size="compact"
                    />
                  ) : null}
                </span>
                <span className="truncate" dir="auto">
                  {label}
                </span>
              </span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
}

export function CompactRecentFilterLabel({ label }: { label: string }) {
  return (
    <span className="flex min-w-0 flex-1 items-center justify-between gap-1.5">
      <span className="truncate text-xs font-normal" dir="auto">
        {label}
      </span>
      <ChevronDownIcon aria-hidden className="size-3.5 shrink-0" />
    </span>
  );
}
