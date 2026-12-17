import fs from "node:fs";
import path from "node:path";
import { extractTaggedPayload } from "./prompt-protocol.mjs";

export const DEFAULT_SPOOL_DIR = path.resolve(import.meta.dirname, "..", ".spool");
export const MAX_SPOOL_OUTPUT_BYTES = 8 * 1024 * 1024;
export const STALE_SPOOL_AGE_MS = 15 * 60 * 1000;

const SPOOL_FILE_RE =
  /^(?:[0-9a-f]{6,32}\.(?:in\.txt|in\.tmp|out\.txt|out\.tmp|trace\.jsonl)|\.(?:dot-trace|codex-progress)-[0-9a-f]{6,32}\.jsonl)$/i;
const VALID_NONCE_RE = /^[0-9a-f]{6,32}$/i;

const TRACE_KIND_MAP = new Map([
  ["subagent_spawn", "subagent_spawn"],
  ["spawn", "subagent_spawn"],
  ["spawn_agent", "subagent_spawn"],
  ["delegation", "subagent_spawn"],
  ["think", "think"],
  ["thought", "think"],
  ["thinking", "think"],
  ["reasoning", "think"],
  ["plan", "plan"],
  ["planning", "plan"],
  ["exec", "exec"],
  ["command", "exec"],
  ["shell", "exec"],
  ["cmd", "exec"],
  ["tool", "exec"],
  ["edit", "edit"],
  ["file", "edit"],
  ["write", "edit"],
  ["patch", "edit"],
  ["file_change", "edit"],
  ["verify", "verify"],
  ["check", "verify"],
  ["test", "verify"],
  ["critique", "critique"],
  ["review", "critique"],
  ["self_critique", "critique"],
  ["live_status", "live_status"],
  ["status", "live_status"],
  ["computer", "computer"],
  ["note", "note"],
]);

/**
 * Normalizes a subagent thinking/execution trace step record (from NDJSON file,
 * Celsius live push, or extracted `<ASTRA_TRACE>` block). Returns `null` if empty.
 */
export function normalizeTraceStep(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "string") {
    const clean = raw.replace(/\s+/g, " ").trim();
    if (!clean) return null;
    return {
      kind: "think",
      agent: "",
      title: clean.slice(0, 220),
      detail: "",
      command: "",
      file: "",
      status: "",
      stepId: "",
    };
  }
  if (typeof raw !== "object") return null;

  const rawKind = String(raw.kind || raw.type || "think")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  const kind = TRACE_KIND_MAP.get(rawKind) || "note";
  const agent = String(raw.agent || raw.actor || raw.worker || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  const command = String(raw.command || raw.cmd || "")
    .trim()
    .slice(0, 320);
  const file = String(raw.file || raw.path || "")
    .trim()
    .slice(0, 260);
  const detail = String(raw.detail || raw.summary || raw.body || raw.message || raw.output || "")
    .trim()
    .slice(0, 600);

  let title = String(raw.title || raw.heading || raw.step || raw.action || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);
  if (!title) {
    if (command) {
      title = command.replace(/\s+/g, " ").slice(0, 140);
    } else if (file) {
      title = file;
    } else if (detail) {
      title = detail.split(/\r?\n/)[0].trim().slice(0, 180);
    }
  }
  if (!title) return null;

  const rawStatus = String(raw.status || "")
    .trim()
    .toLowerCase();
  const status =
    rawStatus === "running" || rawStatus === "in_progress"
      ? "running"
      : rawStatus === "done" || rawStatus === "completed" || rawStatus === "complete"
        ? "done"
        : rawStatus === "warn" || rawStatus === "warning" || rawStatus === "error" || rawStatus === "failed"
          ? "warn"
          : "";
  const stepId = String(raw.stepId || raw.id || "")
    .trim()
    .slice(0, 80);

  return {
    kind,
    agent,
    title,
    detail,
    command,
    file,
    status,
    stepId,
  };
}

function sleepInterruptible(ms, signal) {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error("Aborted");
      err.name = "AbortError";
      reject(err);
      return;
    }
    let timer = null;
    const onAbort = () => {
      if (timer) clearTimeout(timer);
      const err = new Error("Aborted");
      err.name = "AbortError";
      reject(err);
    };
    timer = setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    timer.unref?.();
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Best-effort removes stale spool files older than `maxAgeMs`.
 */
export function pruneStaleSpoolFiles(spoolDir = DEFAULT_SPOOL_DIR, maxAgeMs = STALE_SPOOL_AGE_MS) {
  if (!spoolDir || !fs.existsSync(spoolDir)) return 0;
  let removed = 0;
  const now = Date.now();
  try {
    const entries = fs.readdirSync(spoolDir);
    for (const name of entries) {
      if (!SPOOL_FILE_RE.test(name)) continue;
      const fullPath = path.join(spoolDir, name);
      try {
        const st = fs.statSync(fullPath);
        if (st.isFile() && now - st.mtimeMs >= maxAgeMs) {
          fs.unlinkSync(fullPath);
          removed++;
        }
      } catch {
        // Ignore concurrent unlink/stat races.
      }
    }
  } catch {
    // Non-fatal if spool dir is inaccessible.
  }
  return removed;
}

/**
 * Atomically stages the full untruncated inner prompt payload to `<spoolDir>/<nonce>.in.txt`
 * and returns the spool paths plus an idempotent cleanup helper.
 */
export function prepareSpoolExchange({
  spoolDir = DEFAULT_SPOOL_DIR,
  nonce,
  payloadText,
  maxAgeMs = STALE_SPOOL_AGE_MS,
}) {
  const safeNonce = String(nonce || "").trim();
  if (!VALID_NONCE_RE.test(safeNonce)) {
    throw new Error(`Invalid spool nonce '${safeNonce}': expected 6-32 hex characters.`);
  }

  const resolvedDir = path.resolve(spoolDir || DEFAULT_SPOOL_DIR);
  fs.mkdirSync(resolvedDir, { recursive: true });
  pruneStaleSpoolFiles(resolvedDir, maxAgeMs);

  const inputTmpPath = path.join(resolvedDir, `${safeNonce}.in.tmp`);
  const inputPath = path.join(resolvedDir, `${safeNonce}.in.txt`);
  const outputTmpPath = path.join(resolvedDir, `${safeNonce}.out.tmp`);
  const outputPath = path.join(resolvedDir, `${safeNonce}.out.txt`);

  // Ensure any stray output file with the same nonce is cleared before posting.
  for (const stalePath of [outputTmpPath, outputPath]) {
    try {
      if (fs.existsSync(stalePath)) fs.unlinkSync(stalePath);
    } catch {}
  }

  fs.writeFileSync(inputTmpPath, String(payloadText ?? ""), "utf8");
  fs.renameSync(inputTmpPath, inputPath);

  const cleanup = () => {
    for (const filePath of [inputTmpPath, inputPath, outputTmpPath, outputPath]) {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch {}
    }
  };

  return {
    spoolDir: resolvedDir,
    inputPath,
    outputTmpPath,
    outputPath,
    cleanup,
  };
}

/**
 * Reads `<outputPath>` only once its size and mtime have settled across `settleMs`,
 * rejecting empty, oversized, or literal `SPOOL_OK` placeholder writes.
 */
export async function readSettledSpoolOutput(
  outputPath,
  { nonce = "", settleMs = 90, signal } = {},
) {
  let firstStat;
  try {
    firstStat = fs.statSync(outputPath);
  } catch {
    return null;
  }
  if (!firstStat.isFile() || firstStat.size <= 0 || firstStat.size > MAX_SPOOL_OUTPUT_BYTES) {
    return null;
  }

  if (settleMs > 0) {
    await sleepInterruptible(settleMs, signal);
    let secondStat;
    try {
      secondStat = fs.statSync(outputPath);
    } catch {
      return null;
    }
    if (
      !secondStat.isFile() ||
      secondStat.size <= 0 ||
      secondStat.size > MAX_SPOOL_OUTPUT_BYTES ||
      secondStat.size !== firstStat.size ||
      secondStat.mtimeMs !== firstStat.mtimeMs
    ) {
      return null;
    }
  }

  let raw;
  try {
    raw = fs.readFileSync(outputPath, "utf8");
  } catch {
    return null;
  }

  if (raw.charCodeAt(0) === 0xfeff) {
    raw = raw.slice(1);
  }

  const trimmed = raw.trim();
  if (!trimmed || trimmed.toUpperCase() === "SPOOL_OK") {
    return null;
  }

  if (nonce) {
    const tagged = extractTaggedPayload(raw, nonce);
    if (tagged !== null) {
      return tagged;
    }
  }

  return raw;
}

/**
 * Watches `outputPath` via `fs.watch` + fast interval fallback, firing `onReady(text)` once
 * when the subagent finishes writing the settled output file.
 */
export function watchSpoolOutput({
  outputPath,
  nonce = "",
  pollMs = 150,
  settleMs = 90,
  signal,
  onReady,
}) {
  let stopped = false;
  let fired = false;
  let checking = false;
  let watcher = null;
  let intervalTimer = null;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (intervalTimer) {
      clearInterval(intervalTimer);
      intervalTimer = null;
    }
    if (watcher) {
      try {
        watcher.close();
      } catch {}
      watcher = null;
    }
    if (signal) {
      try {
        signal.removeEventListener("abort", stop);
      } catch {}
    }
  };

  if (signal?.aborted) {
    stopped = true;
    return stop;
  }

  const runCheck = async () => {
    if (stopped || fired || checking || signal?.aborted) return;
    checking = true;
    try {
      const result = await readSettledSpoolOutput(outputPath, { nonce, settleMs, signal });
      if (!stopped && !fired && result !== null) {
        fired = true;
        stop();
        onReady?.(result);
      }
    } catch {
      // Ignore abort / transient read errors while output is being written.
    } finally {
      checking = false;
    }
  };

  if (signal) {
    signal.addEventListener("abort", stop, { once: true });
  }

  const dir = path.dirname(outputPath);
  const targetName = path.basename(outputPath).toLowerCase();
  try {
    watcher = fs.watch(dir, (_eventType, filename) => {
      if (stopped || fired) return;
      if (!filename || String(filename).toLowerCase() === targetName) {
        void runCheck();
      }
    });
    watcher.on?.("error", () => {
      // Polling fallback continues seamlessly if fs.watch fails.
    });
  } catch {
    watcher = null;
  }

  intervalTimer = setInterval(() => {
    void runCheck();
  }, Math.max(40, pollMs));
  intervalTimer.unref?.();

  void runCheck();
  return stop;
}

/**
 * Stages an empty UTF-8 NDJSON live trace file inside `workspaceDir` when provided
 * (`.dot-trace-<nonce>.jsonl`, staying inside workspace sandbox roots), or falls back
 * to `<spoolDir>/<nonce>.trace.jsonl`.
 */
export function prepareTraceFile({
  spoolDir = DEFAULT_SPOOL_DIR,
  workspaceDir = "",
  nonce,
  maxAgeMs = STALE_SPOOL_AGE_MS,
}) {
  const safeNonce = String(nonce || "").trim();
  if (!VALID_NONCE_RE.test(safeNonce)) {
    throw new Error(`Invalid trace nonce '${safeNonce}': expected 6-32 hex characters.`);
  }

  let useWorkspaceDir = false;
  let resolvedWorkspace = "";
  if (workspaceDir && String(workspaceDir).trim()) {
    try {
      resolvedWorkspace = path.resolve(String(workspaceDir).trim());
      useWorkspaceDir = fs.existsSync(resolvedWorkspace) && fs.statSync(resolvedWorkspace).isDirectory();
    } catch {
      useWorkspaceDir = false;
    }
  }

  const targetDir = useWorkspaceDir ? resolvedWorkspace : path.resolve(spoolDir || DEFAULT_SPOOL_DIR);
  fs.mkdirSync(targetDir, { recursive: true });
  pruneStaleSpoolFiles(targetDir, maxAgeMs);

  const fileName = useWorkspaceDir ? `.codex-progress-${safeNonce}.jsonl` : `${safeNonce}.trace.jsonl`;
  const tracePath = path.join(targetDir, fileName);
  try {
    if (fs.existsSync(tracePath)) fs.unlinkSync(tracePath);
  } catch {}
  fs.writeFileSync(tracePath, "", "utf8");

  const cleanup = () => {
    try {
      if (fs.existsSync(tracePath)) fs.unlinkSync(tracePath);
    } catch {}
  };

  return {
    spoolDir: targetDir,
    tracePath,
    cleanup,
  };
}

/**
 * Tails an incremental NDJSON trace file (`<nonce>.trace.jsonl`) using `fs.watch`
 * plus an interval fallback, emitting normalized trace steps line by line.
 */
export function watchTraceFile({
  tracePath,
  pollMs = 150,
  maxSteps = 240,
  signal,
  onStep,
}) {
  let stopped = false;
  let byteOffset = 0;
  let partial = "";
  let emittedCount = 0;
  let strippedBom = false;
  let watcher = null;
  let intervalTimer = null;

  const emitLine = (rawLine) => {
    if (emittedCount >= maxSteps) return;
    const trimmed = String(rawLine || "").trim();
    if (!trimmed) return;
    let parsed = null;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return;
    }
    const norm = normalizeTraceStep(parsed);
    if (!norm) return;
    emittedCount++;
    try {
      onStep?.(norm);
    } catch {}
  };

  const drainSync = () => {
    if (stopped || !tracePath || emittedCount >= maxSteps) return;
    let st;
    try {
      st = fs.statSync(tracePath);
    } catch {
      return;
    }
    if (!st.isFile() || st.size <= byteOffset) return;
    const toRead = Math.min(256 * 1024, st.size - byteOffset);
    if (toRead <= 0) return;

    let chunk = "";
    let fd = null;
    try {
      const buf = Buffer.allocUnsafe(toRead);
      fd = fs.openSync(tracePath, "r");
      const bytesRead = fs.readSync(fd, buf, 0, toRead, byteOffset);
      if (bytesRead <= 0) return;
      byteOffset += bytesRead;
      chunk = buf.subarray(0, bytesRead).toString("utf8");
    } catch {
      return;
    } finally {
      if (fd !== null) {
        try {
          fs.closeSync(fd);
        } catch {}
      }
    }

    if (!strippedBom) {
      strippedBom = true;
      if (chunk.charCodeAt(0) === 0xfeff) {
        chunk = chunk.slice(1);
      }
    }

    const combined = partial + chunk;
    const lines = combined.split(/\r?\n/);
    partial = lines.pop() ?? "";
    for (const line of lines) {
      if (stopped || emittedCount >= maxSteps) break;
      emitLine(line);
    }
  };

  const flush = () => {
    if (stopped) return;
    drainSync();
    const rem = partial.trim();
    if (rem) {
      partial = "";
      emitLine(rem);
    }
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (intervalTimer) {
      clearInterval(intervalTimer);
      intervalTimer = null;
    }
    if (watcher) {
      try {
        watcher.close();
      } catch {}
      watcher = null;
    }
    if (signal) {
      try {
        signal.removeEventListener("abort", stop);
      } catch {}
    }
  };

  if (signal?.aborted) {
    stopped = true;
    return { stop, flush };
  }
  if (signal) {
    signal.addEventListener("abort", stop, { once: true });
  }

  const dir = path.dirname(tracePath);
  const targetName = path.basename(tracePath).toLowerCase();
  try {
    watcher = fs.watch(dir, (_eventType, filename) => {
      if (stopped) return;
      if (!filename || String(filename).toLowerCase() === targetName) {
        drainSync();
      }
    });
    watcher.on?.("error", () => {});
  } catch {
    watcher = null;
  }

  intervalTimer = setInterval(drainSync, Math.max(40, pollMs));
  intervalTimer.unref?.();

  drainSync();
  return { stop, flush };
}

/**
 * Watches `workspaceDir` at the OS level so real file creates/updates written by a child
 * subagent appear immediately in the thinking timeline even before `.dot-trace` or final reply.
 */
export function watchWorkspaceFiles({
  workspaceDir,
  sinceMs = Date.now(),
  agent = "",
  signal,
  onStep,
}) {
  if (!workspaceDir || typeof onStep !== "function") return () => {};
  let resolvedRoot = "";
  try {
    resolvedRoot = path.resolve(String(workspaceDir));
    if (!fs.existsSync(resolvedRoot) || !fs.statSync(resolvedRoot).isDirectory()) {
      return () => {};
    }
  } catch {
    return () => {};
  }

  let stopped = false;
  let watcher = null;
  const timers = new Map();
  const lastSizeByPath = new Map();

  const shouldIgnoreRel = (relPath) => {
    const clean = String(relPath || "").replace(/\\/g, "/");
    if (!clean) return true;
    const parts = clean.split("/");
    for (const part of parts) {
      if (!part) continue;
      const lower = part.toLowerCase();
      if (
        lower.startsWith(".dot-trace-") ||
        lower.startsWith(".codex-progress-") ||
        lower === ".dot-parallel" ||
        lower === ".git" ||
        lower === "node_modules" ||
        lower.endsWith(".tmp") ||
        lower.endsWith("~")
      ) {
        return true;
      }
    }
    return false;
  };

  const inspectRelFile = (relName) => {
    if (stopped || !relName) return;
    const cleanRel = String(relName).replace(/\\/g, "/").replace(/^\/+/, "");
    if (shouldIgnoreRel(cleanRel)) return;
    const fullPath = path.resolve(resolvedRoot, cleanRel);
    if (!fullPath.startsWith(resolvedRoot)) return;
    let st;
    try {
      st = fs.statSync(fullPath);
    } catch {
      return;
    }
    if (!st.isFile() || st.mtimeMs < sinceMs - 500) return;
    if (lastSizeByPath.get(fullPath) === st.size) return;
    lastSizeByPath.set(fullPath, st.size);
    try {
      onStep({
        kind: "edit",
        agent: String(agent || ""),
        title: `寫入檔案 ${cleanRel} (${st.size} bytes)`,
        file: fullPath.replace(/\\/g, "/"),
      });
    } catch {}
  };

  const scheduleCheck = (relName) => {
    if (stopped || !relName) return;
    const key = String(relName);
    if (timers.has(key)) clearTimeout(timers.get(key));
    const tm = setTimeout(() => {
      timers.delete(key);
      inspectRelFile(key);
    }, 150);
    tm.unref?.();
    timers.set(key, tm);
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    for (const tm of timers.values()) clearTimeout(tm);
    timers.clear();
    if (watcher) {
      try {
        watcher.close();
      } catch {}
      watcher = null;
    }
    if (signal) {
      try {
        signal.removeEventListener("abort", stop);
      } catch {}
    }
  };

  if (signal?.aborted) {
    stopped = true;
    return stop;
  }
  if (signal) {
    signal.addEventListener("abort", stop, { once: true });
  }

  try {
    watcher = fs.watch(resolvedRoot, { recursive: true }, (_ev, filename) => {
      if (!stopped && filename) scheduleCheck(filename);
    });
  } catch {
    try {
      watcher = fs.watch(resolvedRoot, (_ev, filename) => {
        if (!stopped && filename) scheduleCheck(filename);
      });
    } catch {
      watcher = null;
    }
  }
  watcher?.on?.("error", () => {});

  return stop;
}
