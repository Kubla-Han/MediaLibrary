const { execFile } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { promisify } = require("node:util");

const execFileAsync = promisify(execFile);

const ROOT_DIR = path.resolve(__dirname);
const WATCH_DIRS = ["frontend", "backend"];
const DEBOUNCE_MS = Number(process.env.GIT_SYNC_DEBOUNCE_MS ?? 20_000);
const COMMIT_MESSAGE = "Auto-commit: update files";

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
  });
}

async function syncChanges() {
  if (isSyncing) {
    pendingAfterSync = true;
    return;
  }

  isSyncing = true;
  try {
    const { stdout: statusOut } = await runGit(["status", "--porcelain"]);
    if (!statusOut.trim()) {
      console.log(`[${timestamp()}] No uncommitted changes detected. Skipping.`);
      return;
    }

    console.log(`[${timestamp()}] Staging changes...`);
    await runGit(["add", "."]);

    console.log(`[${timestamp()}] Creating commit...`);
    await runGit(["commit", "-m", COMMIT_MESSAGE]);

    console.log(`[${timestamp()}] Pushing to remote...`);
    await runGit(["push"]);

    console.log(`[${timestamp()}] Git sync complete.`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[${timestamp()}] Git sync error: ${message}`);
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
