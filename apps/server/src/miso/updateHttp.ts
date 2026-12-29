// oxlint-disable effecttsgo/node-builtin-import -- the updater must outlive this server, so it is spawned detached
import * as NodeChildProcess from "node:child_process";
import { AuthEnvironmentMaintainScope } from "@t3tools/contracts/auth";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as HttpRouter from "effect/http/HttpRouter";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";

import * as EnvironmentAuth from "../auth/EnvironmentAuth.ts";
import * as ProcessRunner from "../processRunner.ts";

const PATH = "/api/miso/update";
// A page on another site cannot send this header without a CORS preflight, which this route refuses.
const INTENT_HEADER = "x-miso-update";

const decodeState = Schema.decodeUnknownEffect(
  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)),
);

/** Set by miso/launch.mjs, the only launcher that can install an update. */
const launcher = Effect.gen(function* () {
  const path = yield* Path.Path;
  const settings = yield* Config.all({
    repo: Config.String("MISO_REPO"),
    data: Config.String("MISO_DATA"),
  }).pipe(Effect.option);
  return Option.map(settings, ({ repo, data }) => ({
    script: path.join(repo, "miso", "update.mjs"),
    state: path.join(data, "state.json"),
    restart: path.join(data, "restart"),
  }));
});

const authorized = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const auth = yield* EnvironmentAuth.EnvironmentAuth;
  const session = yield* auth.authenticateHttpRequest(request).pipe(Effect.option);
  if (Option.isNone(session)) return HttpServerResponse.empty({ status: 401 });
  if (!session.value.scopes.includes(AuthEnvironmentMaintainScope)) {
    return HttpServerResponse.empty({ status: 403 });
  }
  return request.method === "POST" && request.headers[INTENT_HEADER] !== "1"
    ? HttpServerResponse.empty({ status: 403 })
    : null;
});

function isAlive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

const readRoute = HttpRouter.add(
  "GET",
  PATH,
  Effect.gen(function* () {
    const refusal = yield* authorized;
    if (refusal !== null) return refusal;
    const files = yield* launcher;
    if (Option.isNone(files)) return HttpServerResponse.empty({ status: 404 });
    const fs = yield* FileSystem.FileSystem;
    const state = yield* fs.readFileString(files.value.state).pipe(
      Effect.flatMap(decodeState),
      Effect.orElseSucceed(() => ({ status: "idle" })),
    );
    const { status, pid } = state as { readonly status?: unknown; readonly pid?: unknown };
    return yield* HttpServerResponse.json(
      status === "running" && typeof pid === "number" && !isAlive(pid)
        ? { status: "failed", message: "The update stopped before it finished." }
        : state,
    );
  }),
);

const prepareRoute = HttpRouter.add(
  "POST",
  PATH,
  Effect.gen(function* () {
    const refusal = yield* authorized;
    if (refusal !== null) return refusal;
    const files = yield* launcher;
    if (Option.isNone(files)) return HttpServerResponse.empty({ status: 404 });
    yield* Effect.sync(() => {
      const child = NodeChildProcess.spawn(process.execPath, [files.value.script, "prepare"], {
        detached: true,
        stdio: "ignore",
      });
      // Without a listener a failed spawn would crash the server.
      child.once("error", () => {});
      child.unref();
    });
    return HttpServerResponse.empty({ status: 202 });
  }),
);

const restartRoute = HttpRouter.add(
  "POST",
  `${PATH}/restart`,
  Effect.gen(function* () {
    const refusal = yield* authorized;
    if (refusal !== null) return refusal;
    const files = yield* launcher;
    if (Option.isNone(files)) return HttpServerResponse.empty({ status: 404 });
    const fs = yield* FileSystem.FileSystem;
    const runner = yield* ProcessRunner.ProcessRunner;
    const check = yield* runner.run({
      command: process.execPath,
      args: [files.value.script, "check"],
    });
    if (check.code !== 0) {
      return HttpServerResponse.text(check.stdout.trim(), { status: 409 });
    }
    yield* fs.writeFileString(files.value.restart, "");
    // Leaves time for this response to reach the browser.
    yield* Effect.sync(() => process.kill(process.pid, "SIGTERM")).pipe(
      Effect.delay("500 millis"),
      Effect.forkDetach,
    );
    return HttpServerResponse.empty({ status: 202 });
  }),
);

export const layer = Layer.mergeAll(readRoute, prepareRoute, restartRoute);
