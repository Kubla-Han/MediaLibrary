const { execFile } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { promisify } = require("node:util");

const execFileAsync = promisify(execFile);

const ROOT_DIR = path.resolve(__dirname);
const WATCH_DIRS = ["frontend", "backend"];
const DEBOUNCE_MS = Number(process.env.GIT_SYNC_DEBOUNCE_MS ?? 20_000);
const COMMIT_MESSAGE = "Auto-commit: update files";
const MAX_GIT_BUFFER_BYTES = 10 * 1024 * 1024;

const IGNORED_SEGMENTS = new Set([
  "node_modules",
  "dist",
  ".git",
  ".tmp",
  "uploads",
]);

let debounceTimer = null;
let isSyncing = false;
let pendingAfterSync = false;

function timestamp() {
  return new Date().toISOString();
}

function shouldIgnore(relativePath) {
  if (!relativePath) return false;
  const parts = relativePath.split(/[\\/]+/);
  if (parts.some((part) => IGNORED_SEGMENTS.has(part))) {
    return true;
  }
  const baseName = parts[parts.length - 1] ?? "";
  return (
    baseName === ".env" ||
    baseName.startsWith(".env.") ||
    baseName.endsWith(".log") ||
    baseName.endsWith(".tsbuildinfo")
  );
}

async function runGit(args) {
  return execFileAsync("git", args, {
    cwd: ROOT_DIR,
    windowsHide: true,
    maxBuffer: MAX_GIT_BUFFER_BYTES,
  });
}

async function hasStagedChanges() {
  try {
    await runGit(["diff", "--cached", "--quiet"]);
    return false;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 1) {
      return true;
    }
    throw error;
  }
}

async function getUpstreamBranch() {
  try {
    const { stdout } = await runGit([
      "rev-parse",
      "--abbrev-ref",
      "--symbolic-full-name",
      "@{u}",
    ]);
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

async function getCurrentBranch() {
  const { stdout } = await runGit(["branch", "--show-current"]);
  return stdout.trim() || "main";
}

async function hasUnpushedCommits(upstream) {
  if (!upstream) return true;
  const { stdout } = await runGit([
    "rev-list",
    "--count",
    `${upstream}..HEAD`,
  ]);
  return Number(stdout.trim()) > 0;
}

async function syncChanges() {
  if (isSyncing) {
    pendingAfterSync = true;
    return;
  }

  isSyncing = true;
  try {
    const { stdout: statusOut } = await runGit(["status", "--porcelain"]);
    if (statusOut.trim()) {
      console.log(`[${timestamp()}] Staging changes...`);
      await runGit(["add", "."]);

      if (await hasStagedChanges()) {
        console.log(`[${timestamp()}] Creating commit...`);
        await runGit(["commit", "-m", COMMIT_MESSAGE]);
      } else {
        console.log(`[${timestamp()}] Nothing new to commit after staging.`);
      }
    }

    const upstream = await getUpstreamBranch();
    if (!(await hasUnpushedCommits(upstream))) {
      console.log(`[${timestamp()}] Branch is already up to date with remote.`);
      return;
    }

    console.log(`[${timestamp()}] Pushing to remote...`);
    if (upstream) {
      await runGit(["push"]);
    } else {
      const branch = await getCurrentBranch();
      console.log(
        `[${timestamp()}] Setting upstream and pushing '${branch}' to origin...`,
      );
      await runGit(["push", "-u", "origin", branch]);
    }

    console.log(`[${timestamp()}] Git sync complete.`);
  } catch (error) {
    const stderr =
      error && typeof error === "object" && "stderr" in error && error.stderr
        ? String(error.stderr).trim()
        : "";
    const message = error instanceof Error ? error.message : String(error);
    console.error(
      `[${timestamp()}] Git sync error: ${stderr || message}`,
    );
  } finally {
    isSyncing = false;
    if (pendingAfterSync) {
      pendingAfterSync = false;
      scheduleSync("queued changes during previous sync");
    }
  }
}

function scheduleSync(reason) {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }
  console.log(
    `[${timestamp()}] Change detected (${reason}). Syncing in ${Math.round(DEBOUNCE_MS / 1000)}s...`,
  );
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void syncChanges();
  }, DEBOUNCE_MS);
}

const watchers = [];

for (const dir of WATCH_DIRS) {
  const fullPath = path.join(ROOT_DIR, dir);
  if (!fs.existsSync(fullPath)) {
    console.warn(`[${timestamp()}] Skipping missing directory: ${dir}`);
    continue;
  }

  const watcher = fs.watch(fullPath, { recursive: true }, (_event, filename) => {
    if (typeof filename === "string" && shouldIgnore(filename)) {
      return;
    }
    const label = filename ? `${dir}/${filename}` : dir;
    scheduleSync(label);
  });

  watchers.push(watcher);
  console.log(`[${timestamp()}] Watching ${dir}/ for changes...`);
}

function shutdown(signal) {
  console.log(`\n[${timestamp()}] Received ${signal}, stopping watchers...`);
  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }
  for (const watcher of watchers) {
    watcher.close();
  }
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
