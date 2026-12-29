import * as Schema from "effect/Schema";
import { useGT } from "gt-react";
import { RefreshCwIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { requestConfirmDialog } from "~/confirmDialog";
import { resolvePrimaryEnvironmentHttpUrl } from "~/environments/primary";
import { SidebarMenuButton, SidebarMenuItem } from "../ui/sidebar";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Spinner } from "../ui/spinner";
import { toastManager } from "../ui/toast";

const UpdateState = Schema.Struct({
  status: Schema.Literals(["idle", "running", "current", "ready", "applying", "applied", "failed"]),
  step: Schema.optional(Schema.String),
  version: Schema.optional(Schema.String),
  message: Schema.optional(Schema.String),
  kept: Schema.optional(Schema.Array(Schema.String)),
});
type UpdateState = typeof UpdateState.Type;
const decodeState = Schema.decodeUnknownSync(UpdateState);

const POLL_MS = 2000;

function send(path: string, method: "GET" | "POST") {
  return fetch(resolvePrimaryEnvironmentHttpUrl(`/api/miso/update${path}`), {
    method,
    credentials: "include",
    ...(method === "POST" ? { headers: { "x-miso-update": "1" } } : {}),
  });
}

/** Null where the server was not started by miso/launch.mjs, or is not reachable. */
async function readState(): Promise<UpdateState | null> {
  try {
    const response = await send("", "GET");
    return response.ok ? decodeState(await response.json()) : null;
  } catch {
    return null;
  }
}

/** Merges the newest T3 Code release into this fork, then restarts into it on a second click. */
export function MisoUpdateButton() {
  const gt = useGT();
  const [state, setState] = useState<UpdateState | null>(null);
  const [waiting, setWaiting] = useState<"prepare" | "restart" | null>(null);
  const waitingRef = useRef(waiting);
  const busy = waiting !== null || state?.status === "running";

  const wait = (next: typeof waiting) => {
    waitingRef.current = next;
    setWaiting(next);
  };

  const report = (next: UpdateState) => {
    const version = next.version ?? "";
    const kept = next.kept?.length ?? 0;
    if (next.status === "current") {
      toastManager.add({ type: "success", title: gt`Already on the newest T3 Code` });
    } else if (next.status === "ready") {
      toastManager.add({
        type: "success",
        title: gt`T3 Code ${{ version }} is ready`,
        description:
          kept > 0
            ? gt`Click the update button again to restart. Your version was kept where both changed the same lines (files: ${{ kept }}).`
            : gt`Click the update button again to restart.`,
      });
    } else if (next.status === "failed") {
      toastManager.add({
        type: "error",
        title: gt`Update not installed. Your version is unchanged.`,
        description: next.message,
      });
    }
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- polls the updater, a process outside this app
  useEffect(() => {
    let stopped = false;
    const poll = async () => {
      const next = await readState();
      if (stopped) return;
      // The server is down while it installs, so a failed read keeps the last state.
      if (next !== null) setState(next);
      if (next === null || next.status === "running" || next.status === "applying") return;
      const awaited = waitingRef.current;
      if (awaited === null) return;
      // Still the state from before the restart.
      if (awaited === "restart" && next.status === "ready") return;
      if (awaited === "restart" && next.status === "applied") {
        window.location.reload();
        return;
      }
      wait(null);
      report(next);
    };
    if (!busy) {
      void poll();
      return () => {
        stopped = true;
      };
    }
    const timer = setInterval(() => void poll(), POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [busy, report, wait]);

  if (state === null) return null;

  const fail = (description: string) => {
    wait(null);
    toastManager.add({ type: "error", title: gt`Could not update`, description });
  };

  const handleClick = async () => {
    if (busy) return;
    const restart = state.status === "ready";
    if (restart) {
      const confirmed = await requestConfirmDialog(
        gt`Restart into T3 Code ${{ version: state.version ?? "" }}? Running agents and terminals stop. If it does not start, your current version comes back.`,
      );
      if (!confirmed) return;
    }
    try {
      const response = await send(restart ? "/restart" : "", "POST");
      if (!response.ok) {
        fail(await response.text());
        // The prepared update no longer fits, so the next click prepares a new one.
        if (response.status === 409) setState({ status: "idle" });
        return;
      }
      if (!restart) setState({ status: "running" });
      wait(restart ? "restart" : "prepare");
    } catch (error) {
      fail(String(error));
    }
  };

  const steps: Record<string, string> = {
    download: gt`Downloading T3 Code…`,
    merge: gt`Merging with your version…`,
    install: gt`Installing dependencies…`,
    check: gt`Checking the code…`,
    build: gt`Building…`,
    test: gt`Testing the new version…`,
  };
  const label =
    waiting === "restart"
      ? gt`Restarting…`
      : busy
        ? (steps[state.step ?? ""] ?? gt`Updating…`)
        : state.status === "ready"
          ? gt`Restart to update T3 Code`
          : gt`Update T3 Code`;

  return (
    <SidebarMenuItem className="min-w-0 *:max-w-full">
      <SharedTooltipTrigger
        render={
          <SidebarMenuButton
            aria-busy={busy}
            aria-label={label}
            onClick={() => void handleClick()}
            size="icon"
          >
            {busy ? <Spinner /> : <RefreshCwIcon />}
            {!busy && state.status === "ready" ? (
              <span
                aria-hidden
                className="absolute right-1 top-1 size-2 rounded-full bg-primary ring-2 ring-sidebar"
              />
            ) : null}
          </SidebarMenuButton>
        }
        label={label}
      />
    </SidebarMenuItem>
  );
}
