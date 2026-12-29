#!/usr/bin/env node
// Runs the Miso server, and installs a prepared update when the server asks for it.
// A new version that does not start is undone: code, dependencies, build and database.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import {
  applyBlocker,
  DATA,
  git,
  isRunning,
  readState,
  REPO,
  run,
  STAGED_DIST,
  toolEnv,
  UpdateError,
  waitForServer,
  writeState,
} from "./update.mjs";

const args = process.argv.slice(2);
const DIST = NodePath.join(REPO, "apps/server/dist");
const PREVIOUS_DIST = NodePath.join(DATA, "previous-dist");
const NEXT_DIST = NodePath.join(DATA, "next-dist");
const RESTART_FILE = NodePath.join(DATA, "restart");
const BACKUPS = NodePath.join(DATA, "backups");
const USERDATA = NodePath.join(
  process.env.T3CODE_HOME ?? NodePath.join(NodeOS.homedir(), ".t3"),
  "userdata",
);
const DATABASE = "statev2.sqlite";
const DATABASE_FILES = [DATABASE, `${DATABASE}-wal`, `${DATABASE}-shm`];

const say = (text) => console.log(`[miso] ${text}`);

let child = null;
let stopping = false;
// The terminal sends Ctrl+C to the server too, so only signals aimed at this process are passed on.
process.on("SIGINT", () => {
  stopping = true;
});
for (const signal of ["SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    stopping = true;
    child?.kill(signal);
  });
}

function start(extraEnv = {}) {
  child = NodeChildProcess.spawn(process.execPath, [NodePath.join(DIST, "bin.mjs"), ...args], {
    stdio: "inherit",
    env: { ...process.env, MISO_REPO: REPO, MISO_DATA: DATA, ...extraEnv },
  });
  const server = child;
  const exit = new Promise((resolve) => {
    server.once("error", () => resolve(1));
    server.once("exit", (code, signal) => resolve(code ?? (signal === null ? 1 : 130)));
  });
  return { server, exit };
}

function install() {
  const env = toolEnv(REPO);
  const options = ["install", "--frozen-lockfile"];
  if (run(REPO, "pnpm", [...options, "--offline"], { env, allowFailure: true }).code !== 0) {
    run(REPO, "pnpm", options, { env });
  }
}

function move(from, to) {
  try {
    NodeFS.renameSync(from, to);
  } catch (error) {
    if (error.code !== "EXDEV") throw error;
    NodeFS.cpSync(from, to, { recursive: true });
    NodeFS.rmSync(from, { recursive: true, force: true });
  }
}

function backUpDatabase() {
  const directory = NodePath.join(BACKUPS, new Date().toISOString().replaceAll(":", "-"));
  NodeFS.mkdirSync(directory, { recursive: true });
  for (const file of DATABASE_FILES) {
    const source = NodePath.join(USERDATA, file);
    if (NodeFS.existsSync(source)) {
      NodeFS.copyFileSync(
        source,
        NodePath.join(directory, file),
        NodeFS.constants.COPYFILE_FICLONE,
      );
    }
  }
  for (const old of NodeFS.readdirSync(BACKUPS).toSorted().slice(0, -3)) {
    NodeFS.rmSync(NodePath.join(BACKUPS, old), { recursive: true, force: true });
  }
  return directory;
}

function undo({ base, backup }) {
  say("Going back to your previous version…");
  git(REPO, "reset", "--keep", base);
  if (NodeFS.existsSync(PREVIOUS_DIST)) {
    NodeFS.rmSync(DIST, { recursive: true, force: true });
    move(PREVIOUS_DIST, DIST);
  }
  if (backup && NodeFS.existsSync(NodePath.join(backup, DATABASE))) {
    for (const file of DATABASE_FILES) {
      NodeFS.rmSync(NodePath.join(USERDATA, file), { force: true });
      const saved = NodePath.join(backup, file);
      if (NodeFS.existsSync(saved)) NodeFS.copyFileSync(saved, NodePath.join(USERDATA, file));
    }
  }
  install();
}

/** Runs only while the server is stopped. */
function apply() {
  const state = readState();
  const blocker = applyBlocker(state);
  if (blocker !== null) throw new UpdateError(blocker);
  say(`Installing T3 Code ${state.version}…`);
  NodeFS.rmSync(NEXT_DIST, { recursive: true, force: true });
  NodeFS.cpSync(STAGED_DIST, NEXT_DIST, { recursive: true });
  NodeFS.rmSync(PREVIOUS_DIST, { recursive: true, force: true });
  git(REPO, "update-ref", "refs/miso/before-update", state.base);
  // Written before the first change, so a crash from here on is undone at the next start.
  const applying = { ...state, status: "applying", pid: process.pid, backup: backUpDatabase() };
  writeState(applying);
  git(REPO, "merge", "--ff-only", "--quiet", state.commit);
  install();
  move(DIST, PREVIOUS_DIST);
  move(NEXT_DIST, DIST);
  return applying;
}

const fail = (state, message) =>
  writeState({ status: "failed", version: state.version, base: state.base, message });

function serverPort(pid) {
  try {
    const runtime = JSON.parse(
      NodeFS.readFileSync(NodePath.join(USERDATA, "server-runtime.json"), "utf8"),
    );
    return runtime.pid === pid ? runtime.port : null;
  } catch {
    return null;
  }
}

async function isHealthy(server) {
  const alive = () => server.exitCode === null && server.signalCode === null;
  // Database migrations run before the port opens.
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline && alive()) {
    const port = serverPort(server.pid);
    if (port !== null) return waitForServer(port, alive, (deadline - Date.now()) / 1000);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

async function stop({ server, exit }) {
  server.kill("SIGTERM");
  const timer = setTimeout(() => server.kill("SIGKILL"), 20_000);
  await exit;
  clearTimeout(timer);
}

// Other commands (`t3 pair`, an agent's calls) run beside a server, so they must leave its update alone.
const serves =
  !args.some((arg) => ["--help", "-h", "--version", "-v"].includes(arg)) &&
  (args.length === 0 || args[0].startsWith("-") || ["serve", "start"].includes(args[0]));
if (!serves) process.exit(await start().exit);

const interrupted = readState();
if (interrupted.status === "applying" && isRunning(interrupted.pid)) {
  say("An update is being installed. Try again in a minute.");
  process.exit(1);
}
if (interrupted.status === "applying") {
  undo(interrupted);
  fail(interrupted, "The update was interrupted, so your previous version is back.");
}
NodeFS.rmSync(RESTART_FILE, { force: true });

let running = start();
for (;;) {
  const code = await running.exit;
  if (stopping || !NodeFS.existsSync(RESTART_FILE)) {
    process.exitCode = code;
    break;
  }
  NodeFS.rmSync(RESTART_FILE, { force: true });
  const quiet = { T3CODE_NO_BROWSER: "true" };
  const before = readState();
  let applying = null;
  try {
    applying = apply();
  } catch (error) {
    const started = readState();
    if (started.status === "applying") undo(started);
    fail(before, error.message);
    say(error.message);
  }
  running = start(quiet);
  if (applying === null) continue;
  if (await isHealthy(running.server)) {
    const { version, base, commit, kept, restored } = applying;
    writeState({ status: "applied", version, base, commit, kept, restored });
    say(`T3 Code ${version} is installed.`);
  } else if (!stopping) {
    await stop(running);
    undo(applying);
    fail(applying, "The new version did not start, so your previous version is back.");
    running = start(quiet);
  }
}
