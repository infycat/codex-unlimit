import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { DEFAULT_HOST, DEFAULT_PORT } from "./http-server.mjs";

const PROJECT_ROOT = path.resolve(import.meta.dirname, "..");
export const DEFAULT_PID_FILE = path.join(PROJECT_ROOT, ".dot-astra-server.pid");
export const DEFAULT_LOG_FILE = path.join(PROJECT_ROOT, ".dot-astra-server.log");
const SERVER_ENTRY = path.join(PROJECT_ROOT, "server.mjs");

export function resolveDefaultPidFile(port = DEFAULT_PORT) {
  return Number(port) === DEFAULT_PORT
    ? DEFAULT_PID_FILE
    : path.join(PROJECT_ROOT, `.dot-astra-server-${port}.pid`);
}

export function resolveDefaultLogFile(port = DEFAULT_PORT) {
  return Number(port) === DEFAULT_PORT
    ? DEFAULT_LOG_FILE
    : path.join(PROJECT_ROOT, `.dot-astra-server-${port}.log`);
}

async function probeDotAstraHealth(url, timeoutMs = 800) {
  try {
    const res = await fetch(`${url}/healthz`, { signal: AbortSignal.timeout(timeoutMs) });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.service === "dot-astra-api") {
      return { running: true, isDotAstra: true, health: json };
    }
    return { running: true, isDotAstra: false, health: json };
  } catch {
    return { running: false, isDotAstra: false, health: null };
  }
}

async function isTcpPortOccupied(host, port) {
  return new Promise((resolve) => {
    const sock = net.createConnection({ host, port });
    sock.setTimeout(500);
    sock.once("connect", () => {
      sock.destroy();
      resolve(true);
    });
    sock.once("timeout", () => {
      sock.destroy();
      resolve(false);
    });
    sock.once("error", () => {
      sock.destroy();
      resolve(false);
    });
  });
}

function readPidFile(pidFile) {
  try {
    if (!fs.existsSync(pidFile)) return null;
    const parsed = JSON.parse(fs.readFileSync(pidFile, "utf8"));
    return parsed && typeof parsed.pid === "number" ? parsed : null;
  } catch {
    return null;
  }
}

function isNodeProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  if (process.platform === "win32") {
    try {
      const out = execFileSync(
        "tasklist.exe",
        ["/FI", `PID eq ${pid}`, "/FO", "CSV", "/NH"],
        { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
      );
      return out.toLowerCase().includes('"node.exe"');
    } catch {
      return false;
    }
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function findListeningPidOnWindows(port) {
  if (process.platform !== "win32") return null;
  try {
    const out = execFileSync("netstat.exe", ["-ano", "-p", "TCP"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    for (const rawLine of out.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line.startsWith("TCP")) continue;
      const parts = line.split(/\s+/);
      if (parts.length < 5) continue;
      const localAddr = parts[1];
      const state = parts[3];
      const pid = Number(parts[4]);
      if (
        state.toUpperCase() === "LISTENING" &&
        (localAddr.endsWith(`:${port}`) || localAddr === `127.0.0.1:${port}`) &&
        Number.isInteger(pid) &&
        pid > 0
      ) {
        return pid;
      }
    }
  } catch {}
  return null;
}

function spawnWindowsJobFreeProcess({ nodeExe, args, cwd }) {
  const cmdLine = [nodeExe, ...args]
    .map((part) => `"${String(part).replace(/"/g, '\\"')}"`)
    .join(" ");

  const psScript = [
    "$si = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }",
    `$res = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $env:DOT_ASTRA_WMI_CMD; CurrentDirectory = $env:DOT_ASTRA_WMI_CWD; ProcessStartupInformation = $si }`,
    "if ($res.ReturnValue -ne 0 -or -not $res.ProcessId) { throw ('WMI Create failed: ' + $res.ReturnValue) }",
    "[Console]::Out.Write($res.ProcessId)",
  ].join("; ");

  const pidStr = execFileSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", psScript],
    {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        DOT_ASTRA_WMI_CMD: cmdLine,
        DOT_ASTRA_WMI_CWD: cwd,
      },
    },
  ).trim();
  const pid = Number(pidStr);
  if (!Number.isInteger(pid) || pid <= 0) {
    throw new Error(`Unexpected WMI PID output: ${pidStr}`);
  }
  return pid;
}

export async function startBackgroundDaemon({
  host = process.env.DOT_ASTRA_HOST || DEFAULT_HOST,
  port = Number(process.env.DOT_ASTRA_PORT || DEFAULT_PORT),
  pidFile,
  logFile,
} = {}) {
  const resolvedPidFile = pidFile || resolveDefaultPidFile(port);
  const resolvedLogFile = logFile || resolveDefaultLogFile(port);
  const url = `http://${host}:${port}`;
  const resolveAlreadyRunning = async () => {
    const existing = await probeDotAstraHealth(url);
    if (existing.running && existing.isDotAstra) {
      const healthPid = Number.isInteger(existing.health?.pid) ? existing.health.pid : null;
      const saved = readPidFile(resolvedPidFile);
      const detectedPid =
        healthPid ||
        findListeningPidOnWindows(port) ||
        (!saved?.port || saved.port === port ? saved?.pid : null);
      return {
        alreadyRunning: true,
        pid: detectedPid || null,
        url,
        logFile: resolvedLogFile,
        health: existing.health,
      };
    }
    return existing;
  };

  const firstProbe = await resolveAlreadyRunning();
  if (firstProbe.alreadyRunning) return firstProbe;

  const lockFilePath = `${resolvedPidFile}.starting.lock`;
  let lockFd = null;
  const lockWaitDeadline = Date.now() + 15000;
  while (lockFd === null) {
    try {
      lockFd = fs.openSync(lockFilePath, "wx");
      fs.writeFileSync(
        lockFd,
        JSON.stringify({ pid: process.pid, ts: Date.now() }),
        "utf8",
      );
      fs.closeSync(lockFd);
      lockFd = -1;
    } catch (err) {
      if (err?.code !== "EEXIST") break;
      let lockInfo = null;
      try {
        lockInfo = JSON.parse(fs.readFileSync(lockFilePath, "utf8"));
      } catch {
        lockInfo = null;
      }
      const lockAgeMs = lockInfo?.ts ? Date.now() - Number(lockInfo.ts) : 0;
      const lockOwnerAlive = Number.isInteger(lockInfo?.pid) && isNodeProcessAlive(lockInfo.pid);
      if (lockAgeMs >= 25000 || (lockInfo && !lockOwnerAlive)) {
        try {
          fs.unlinkSync(lockFilePath);
        } catch {}
        continue;
      }
      if (Date.now() >= lockWaitDeadline) {
        try {
          fs.unlinkSync(lockFilePath);
        } catch {}
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
      const siblingReady = await resolveAlreadyRunning();
      if (siblingReady.alreadyRunning) return siblingReady;
    }
  }

  try {
    const existing = await resolveAlreadyRunning();
    if (existing.alreadyRunning) return existing;

    if (existing.running && !existing.isDotAstra) {
      throw new Error(
        `Port ${port} on ${host} is already occupied by a different HTTP service. Stop it or set DOT_ASTRA_PORT.`,
      );
    }
    if (await isTcpPortOccupied(host, port)) {
      throw new Error(
        `TCP port ${host}:${port} is already occupied by another process. Stop it or choose another --port.`,
      );
    }

    let spawnedPid = null;
    if (process.platform === "win32") {
      try {
        spawnedPid = spawnWindowsJobFreeProcess({
          nodeExe: process.execPath,
          args: [SERVER_ENTRY, "--host", host, "--port", String(port), "--log-file", resolvedLogFile],
          cwd: PROJECT_ROOT,
        });
      } catch {
        spawnedPid = null;
      }
    }

    if (!spawnedPid) {
      const logFd = fs.openSync(resolvedLogFile, "a");
      try {
        const child = spawn(
          process.execPath,
          [SERVER_ENTRY, "--host", host, "--port", String(port), "--log-file", resolvedLogFile],
          {
            cwd: PROJECT_ROOT,
            detached: true,
            windowsHide: true,
            stdio: ["ignore", logFd, logFd],
            env: process.env,
          },
        );
        child.unref();
        spawnedPid = child.pid;
      } finally {
        fs.closeSync(logFd);
      }
    }

    fs.writeFileSync(
      resolvedPidFile,
      JSON.stringify(
        {
          pid: spawnedPid,
          host,
          port,
          startedAt: new Date().toISOString(),
        },
        null,
        2,
      ) + "\n",
      "utf8",
    );

    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 150));
      const probe = await probeDotAstraHealth(url, 600);
      if (probe.running && probe.isDotAstra) {
        return {
          alreadyRunning: false,
          pid: spawnedPid,
          url,
          logFile: resolvedLogFile,
          health: probe.health,
        };
      }
    }

    let logTail = "";
    try {
      if (fs.existsSync(resolvedLogFile)) {
        logTail = fs.readFileSync(resolvedLogFile, "utf8").trim().split(/\r?\n/).slice(-12).join("\n");
      }
    } catch {}
    throw new Error(
      `Background server failed to respond on ${url}/healthz within 15s.${logTail ? `\nRecent log:\n${logTail}` : ""}`,
    );
  } finally {
    if (lockFd !== null && lockFd > 0) {
      try {
        fs.closeSync(lockFd);
      } catch {}
    }
    try {
      if (fs.existsSync(lockFilePath)) fs.unlinkSync(lockFilePath);
    } catch {}
  }
}

export async function stopBackgroundDaemon({
  host = process.env.DOT_ASTRA_HOST || DEFAULT_HOST,
  port = Number(process.env.DOT_ASTRA_PORT || DEFAULT_PORT),
  pidFile,
  waitForIdleMs = 0,
  requireIdle = false,
  force = false,
} = {}) {
  const resolvedPidFile = pidFile || resolveDefaultPidFile(port);
  const url = `http://${host}:${port}`;
  let probe = await probeDotAstraHealth(url, 2500);
  const saved = readPidFile(resolvedPidFile);

  let targetPid = null;
  if (probe.running && probe.isDotAstra) {
    // 1. Authoritative PID reported directly by the live dot-astra-api /healthz endpoint
    const healthPid = Number.isInteger(probe.health?.pid) ? probe.health.pid : null;
    if (healthPid && isNodeProcessAlive(healthPid)) {
      targetPid = healthPid;
    }
    // 2. OS TCP socket owner listening on `port`
    const portPid = !targetPid ? findListeningPidOnWindows(port) : null;
    if (!targetPid && portPid && isNodeProcessAlive(portPid)) {
      targetPid = portPid;
    }
    // 3. Fallback to saved PID file ONLY when port matches and no conflicting portPid exists
    if (
      !targetPid &&
      saved?.pid &&
      (!saved.port || saved.port === port) &&
      (!portPid || portPid === saved.pid) &&
      isNodeProcessAlive(saved.pid)
    ) {
      targetPid = saved.pid;
    }
  }

  if (!targetPid) {
    if (!probe.running && (!saved?.port || saved.port === port)) {
      try {
        if (fs.existsSync(resolvedPidFile)) fs.unlinkSync(resolvedPidFile);
      } catch {}
    }
    return {
      stopped: false,
      alreadyStopped: true,
      pid: null,
      url,
    };
  }

  const isQueueBusy = (health) =>
    Boolean(health?.queue?.inFlight) || Number(health?.queue?.pending || 0) > 0;

  if (!force && probe.running && probe.isDotAstra && isQueueBusy(probe.health)) {
    const idleBudgetMs = Math.max(0, Number(waitForIdleMs) || 0);
    if (idleBudgetMs > 0) {
      const idleDeadline = Date.now() + idleBudgetMs;
      while (Date.now() < idleDeadline) {
        await new Promise((r) => setTimeout(r, 500));
        probe = await probeDotAstraHealth(url, 2500);
        if (!probe.running || !probe.isDotAstra || !isQueueBusy(probe.health)) {
          break;
        }
      }
    }
    if (requireIdle && probe.running && probe.isDotAstra && isQueueBusy(probe.health)) {
      return {
        stopped: false,
        alreadyStopped: false,
        busy: true,
        pid: targetPid,
        url,
        queue: probe.health?.queue || null,
      };
    }
  }

  try {
    process.kill(targetPid, "SIGTERM");
  } catch {
    if (process.platform === "win32") {
      try {
        execFileSync("taskkill.exe", ["/PID", String(targetPid), "/F"], { stdio: "ignore" });
      } catch {}
    }
  }

  const deadline = Date.now() + 3500;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 120));
    const check = await probeDotAstraHealth(url, 400);
    if (!check.running) break;
  }

  if (!saved?.port || saved.port === port) {
    try {
      if (fs.existsSync(resolvedPidFile)) fs.unlinkSync(resolvedPidFile);
    } catch {}
  }

  return {
    stopped: true,
    alreadyStopped: false,
    pid: targetPid,
    url,
  };
}
