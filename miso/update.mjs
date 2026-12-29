#!/usr/bin/env node
// Brings the newest T3 Code release into this fork without touching the running copy.
// `prepare` merges, checks and builds in a separate worktree. launch.mjs installs the result.
// Uses only Node built-ins: node_modules may be half installed while this runs.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeNet from "node:net";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

const UPSTREAM_URL = "https://github.com/pingdotgg/t3code.git";
const TAG_REFS = "refs/miso/upstream";
const TRANSLATIONS = /^apps\/[^/]+\/src\/i18n\/translations\/[^/]+\.json$/;
const TYPECHECKED = ["packages/contracts", "packages/shared", "apps/server", "apps/web"];

export const REPO =
  process.env.MISO_REPO ??
  NodePath.resolve(NodePath.dirname(NodeURL.fileURLToPath(import.meta.url)), "..");
export const DATA = process.env.MISO_DATA ?? NodePath.join(NodeOS.homedir(), ".t3", "miso");
const STAGE = NodePath.join(DATA, "stage");
const STATE_FILE = NodePath.join(DATA, "state.json");
export const LOG_FILE = NodePath.join(DATA, "update.log");

export function readState() {
  try {
    return JSON.parse(NodeFS.readFileSync(STATE_FILE, "utf8"));
  } catch {
    return { status: "idle" };
  }
}

export function writeState(state) {
  NodeFS.mkdirSync(DATA, { recursive: true });
  const next = `${STATE_FILE}.${process.pid}.tmp`;
  NodeFS.writeFileSync(next, JSON.stringify({ ...state, updatedAt: new Date().toISOString() }));
  NodeFS.renameSync(next, STATE_FILE);
}

export function isRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

/** A failure the user can read. */
export class UpdateError extends Error {}

// A server started by an agent or a service passes its own T3 and Git settings on.
export function cleanEnv(extra = {}) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^(T3|VITE_|GIT_|MISO_)/.test(name)),
  );
  return { ...env, CI: "1", ...extra };
}

export function run(cwd, command, args, { env = cleanEnv(), allowFailure = false, input } = {}) {
  const result = NodeChildProcess.spawnSync(command, args, {
    cwd,
    env,
    input,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}${result.error ?? ""}`;
  if (input === undefined && command !== "git") NodeFS.appendFileSync(LOG_FILE, output);
  const code = result.status ?? 1;
  if (code !== 0)
    NodeFS.appendFileSync(LOG_FILE, `\n[exit ${code}] ${command} ${args.join(" ")}\n${output}\n`);
  if (code !== 0 && !allowFailure) {
    throw new UpdateError(`${command} ${args.slice(0, 2).join(" ")} failed. See ${LOG_FILE}`);
  }
  return { code, stdout: result.stdout ?? "", output };
}

export const git = (cwd, ...args) => run(cwd, "git", args).stdout.trim();
const gitTry = (cwd, ...args) => run(cwd, "git", args, { allowFailure: true });

/** Uncommitted work would be missing from the new build, so it stops the update. */
export function uncommittedFiles() {
  const tracked = git(REPO, "diff", "--name-only", "HEAD");
  const untracked = git(
    REPO,
    "ls-files",
    "--others",
    "--exclude-standard",
    "apps",
    "packages",
    "miso",
  );
  return [...tracked.split("\n"), ...untracked.split("\n")].filter(Boolean);
}

function newestRelease() {
  git(REPO, "fetch", "--no-tags", "--quiet", UPSTREAM_URL, `+refs/tags/v*:${TAG_REFS}/v*`);
  const ref = git(
    REPO,
    "-c",
    "versionsort.suffix=-nightly",
    "for-each-ref",
    "--sort=-version:refname",
    "--count=1",
    "--format=%(refname)",
    TAG_REFS,
  );
  if (!ref) throw new UpdateError("T3 Code has no release tags.");
  return { version: NodePath.basename(ref), commit: git(REPO, "rev-parse", `${ref}^{commit}`) };
}

/** The exact pnpm the checkout asks for, kept outside node_modules. */
export function pnpmFor(checkout) {
  const { packageManager = "" } = JSON.parse(
    NodeFS.readFileSync(NodePath.join(checkout, "package.json"), "utf8"),
  );
  const version = /^pnpm@(\d+\.\d+\.\d+)/.exec(packageManager)?.[1];
  if (!version) throw new UpdateError("package.json names no pnpm version.");
  const prefix = NodePath.join(DATA, "tools", `pnpm-${version}`);
  const bin = NodePath.join(prefix, "node_modules", ".bin");
  if (!NodeFS.existsSync(NodePath.join(prefix, "installed"))) {
    NodeFS.mkdirSync(prefix, { recursive: true });
    const flags = ["--ignore-scripts", "--no-audit", "--no-fund"];
    run(prefix, "npm", ["install", "--prefix", prefix, ...flags, `pnpm@${version}`]);
    // Puts pnpm's native binary in place. npm may block install scripts, so it runs here.
    run(NodePath.join(prefix, "node_modules", "pnpm"), process.execPath, ["install.js"]);
    NodeFS.writeFileSync(NodePath.join(prefix, "installed"), "");
  }
  return bin;
}

export function toolEnv(checkout) {
  const path = [
    pnpmFor(checkout),
    NodePath.join(checkout, "node_modules", ".bin"),
    NodePath.dirname(process.execPath),
    process.env.PATH ?? "",
  ].join(NodePath.delimiter);
  return cleanEnv({ PATH: path });
}

function prepareStage(commit) {
  if (NodeFS.existsSync(NodePath.join(STAGE, ".git"))) {
    gitTry(STAGE, "merge", "--abort");
    git(STAGE, "reset", "--hard", "--quiet", commit);
    git(STAGE, "clean", "-fdq");
    git(STAGE, "checkout", "--quiet", "--detach", commit);
    return;
  }
  git(REPO, "worktree", "prune");
  git(REPO, "worktree", "add", "--quiet", "--detach", STAGE, commit);
}

/** Three-way merge by key. Where both sides changed a key, this fork's text wins. */
export function mergeCatalog(base, ours, theirs) {
  const merged = { ...theirs };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const [key, value] of Object.entries(ours)) {
    if (!same(value, base[key])) merged[key] = value;
  }
  return merged;
}

const stageOf = (side, file) => {
  const result = gitTry(STAGE, "show", `:${side}:${file}`);
  return result.code === 0 ? result.stdout : null;
};

function resolveConflict(file) {
  const target = NodePath.join(STAGE, file);
  const [base, ours, theirs] = [1, 2, 3].map((side) => stageOf(side, file));
  if (ours === null) {
    // This fork deleted it.
    git(STAGE, "rm", "--quiet", "--force", "--", file);
    return;
  }
  if (file === "pnpm-lock.yaml" && theirs !== null) {
    git(STAGE, "checkout", "--theirs", "--", file);
  } else if (TRANSLATIONS.test(file) && theirs !== null) {
    const merged = mergeCatalog(JSON.parse(base ?? "{}"), JSON.parse(ours), JSON.parse(theirs));
    NodeFS.writeFileSync(target, `${JSON.stringify(merged, null, 2)}\n`);
  } else if (theirs === null || base === null) {
    git(STAGE, "checkout", "--ours", "--", file);
  } else {
    // Keeps this fork's lines where both changed, and upstream's changes everywhere else.
    const scratch = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "miso-merge-"));
    try {
      const paths = ["ours", "base", "theirs"].map((name) => NodePath.join(scratch, name));
      [ours, base, theirs].forEach((text, index) => NodeFS.writeFileSync(paths[index], text));
      NodeFS.writeFileSync(
        target,
        run(STAGE, "git", ["merge-file", "-p", "--ours", ...paths]).stdout,
      );
    } finally {
      NodeFS.rmSync(scratch, { recursive: true, force: true });
    }
  }
  git(STAGE, "add", "--", file);
}

function merge(release) {
  const result = gitTry(STAGE, "merge", "--no-commit", "--no-ff", "--quiet", release.commit);
  const conflicts = git(STAGE, "diff", "--name-only", "--diff-filter=U")
    .split("\n")
    .filter(Boolean);
  if (result.code !== 0 && conflicts.length === 0) throw new UpdateError("Git could not merge.");
  conflicts.forEach(resolveConflict);
  return conflicts;
}

function install(checkout, env) {
  const frozen = run(checkout, "pnpm", ["install", "--frozen-lockfile"], {
    env,
    allowFailure: true,
  });
  if (frozen.code !== 0) run(checkout, "pnpm", ["install", "--no-frozen-lockfile"], { env });
}

function typeErrors(env) {
  return TYPECHECKED.map((directory) =>
    run(NodePath.join(STAGE, directory), "effect-tsgo", ["tsrs", "--noEmit", "--pretty", "false"], {
      env,
      allowFailure: true,
    }),
  )
    .filter(({ code }) => code !== 0)
    .map(({ output }) => output)
    .join("\n");
}

/**
 * Lines from both sides can disagree with each other. Files that then fail to compile go back to
 * this fork's whole version; first the ones the compiler names, then every conflicting one.
 */
function repairTypes(env, conflicts, base) {
  const code = conflicts.filter((file) => /\.(ts|tsx|css)$/.test(file));
  const restored = new Set();
  let errors = typeErrors(env);
  for (const pick of [(file) => errors.includes(NodePath.basename(file)), () => true]) {
    if (errors === "") break;
    const files = code.filter((file) => !restored.has(file) && pick(file));
    if (files.length === 0) continue;
    for (const file of files) {
      if (gitTry(STAGE, "checkout", base, "--", file).code === 0) restored.add(file);
    }
    errors = typeErrors(env);
  }
  if (errors !== "") {
    const first = errors.split("\n").find((line) => line.includes("error")) ?? "";
    throw new UpdateError(`The merged code does not compile: ${first.trim()}`);
  }
  return [...restored];
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = NodeNet.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

export async function waitForServer(port, alive, seconds) {
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline && alive()) {
    try {
      const url = `http://127.0.0.1:${port}/.well-known/t3/environment`;
      const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
      if (response.ok) return true;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

/** Starts the new build with empty data, so no real thread or agent wakes up. */
async function smokeTest() {
  const home = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "miso-smoke-"));
  const port = await freePort();
  const log = NodeFS.openSync(LOG_FILE, "a");
  const child = NodeChildProcess.spawn(
    process.execPath,
    [
      NodePath.join(STAGE, "apps/server/dist/bin.mjs"),
      "--no-browser",
      "--port",
      String(port),
      "--base-dir",
      NodePath.join(home, ".t3"),
    ],
    { cwd: home, env: cleanEnv({ HOME: home }), stdio: ["ignore", log, log] },
  );
  const exited = new Promise((resolve) => child.once("exit", resolve));
  try {
    if (!(await waitForServer(port, () => child.exitCode === null, 90))) {
      throw new UpdateError(`The new version does not start. See ${LOG_FILE}`);
    }
  } finally {
    child.kill("SIGTERM");
    const timer = setTimeout(() => child.kill("SIGKILL"), 10_000);
    await exited;
    clearTimeout(timer);
    NodeFS.closeSync(log);
    NodeFS.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

/** Why the prepared build cannot be installed now, or null. */
export function applyBlocker(state = readState()) {
  if (state.status !== "ready") return "No update is ready.";
  if (git(REPO, "rev-parse", "HEAD") !== state.base)
    return "Your code changed since. Update again.";
  const files = uncommittedFiles();
  return files.length > 0 ? `Commit your changes first: ${files.slice(0, 3).join(", ")}` : null;
}

async function prepare() {
  const current = readState();
  if (current.status === "running" && current.pid !== process.pid && isRunning(current.pid)) return;
  NodeFS.mkdirSync(DATA, { recursive: true });
  NodeFS.writeFileSync(LOG_FILE, "");
  let details = {};
  const step = (name) =>
    writeState({ status: "running", pid: process.pid, step: name, ...details });
  try {
    step("download");
    const files = uncommittedFiles();
    if (files.length > 0) {
      throw new UpdateError(`Commit your changes first: ${files.slice(0, 3).join(", ")}`);
    }
    const base = git(REPO, "rev-parse", "HEAD");
    const release = newestRelease();
    details = { version: release.version, base };
    if (gitTry(REPO, "merge-base", "--is-ancestor", release.commit, base).code === 0) {
      writeState({ status: "current", ...details });
      return;
    }
    step("merge");
    prepareStage(base);
    const conflicts = merge(release);
    step("install");
    const env = toolEnv(STAGE);
    install(STAGE, env);
    step("check");
    const restored = repairTypes(env, conflicts, base);
    step("build");
    run(STAGE, "vp", ["run", "--filter", "t3", "build"], { env });
    step("test");
    await smokeTest();
    git(STAGE, "add", "--update");
    git(STAGE, "commit", "--quiet", "-m", `chore(upstream): merge t3 code ${release.version}`);
    writeState({
      status: "ready",
      ...details,
      commit: git(STAGE, "rev-parse", "HEAD"),
      kept: conflicts,
      restored,
    });
  } catch (error) {
    const message = error instanceof UpdateError ? error.message : String(error?.stack ?? error);
    writeState({ status: "failed", ...details, message });
    process.exitCode = 1;
  }
}

export const STAGED_DIST = NodePath.join(STAGE, "apps/server/dist");

if (process.argv[1] === NodeURL.fileURLToPath(import.meta.url)) {
  const command = process.argv[2];
  if (command === "prepare") await prepare();
  else if (command === "check") {
    const blocker = applyBlocker();
    if (blocker !== null) {
      console.log(blocker);
      process.exitCode = 1;
    }
  } else console.log(JSON.stringify(readState(), null, 2));
}
