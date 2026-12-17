import { execFile, execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { getCodexConnectionStatus, resolveDefaultCodexConfigPath } from "./codex-config.mjs";
import { readAccountRateLimits } from "./quota.mjs";

const execFileAsync = promisify(execFile);
const DISCOVERY_CACHE_TTL_MS = 30_000;
const _discoveryCache = new Map();

function safeExistsFile(filePath) {
  if (!filePath) return false;
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function safeExistsDir(dirPath) {
  if (!dirPath) return false;
  try {
    return fs.statSync(dirPath).isDirectory();
  } catch {
    return false;
  }
}

function runPowerShellJsonSync(psCommand, timeout = 4500) {
  if (process.platform !== "win32") return null;
  try {
    const out = execFileSync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", psCommand],
      { encoding: "utf8", timeout, windowsHide: true, stdio: ["ignore", "pipe", "ignore"] },
    ).trim();
    if (!out) return null;
    return JSON.parse(out);
  } catch {
    return null;
  }
}

function readCodexCliHintsFromConfig(configPath) {
  const hints = { cliPaths: [], installLocations: [] };
  if (!safeExistsFile(configPath)) return hints;
  try {
    const raw = fs.readFileSync(configPath, "utf8");
    const cliMatches = raw.matchAll(/CODEX_CLI_PATH\s*=\s*['"]([^'"]+codex(?:\.exe)?)['"]/gi);
    for (const m of cliMatches) {
      if (m[1]) hints.cliPaths.push(m[1].trim());
    }
    const appMatches = raw.matchAll(/['"]([A-Za-z]:[^'"]*?OpenAI\.Codex_[^'"\\/]+)[\\/]/gi);
    for (const m of appMatches) {
      if (m[1]) hints.installLocations.push(m[1].trim());
    }
  } catch {}
  return hints;
}

function parseAppxDesktopTarget(installLocation, packageFamilyName = "") {
  if (!installLocation) return null;
  const manifestPath = path.join(installLocation, "AppxManifest.xml");
  let executable = "";
  let appId = "";
  try {
    if (safeExistsFile(manifestPath)) {
      const xml = fs.readFileSync(manifestPath, "utf8");
      const appMatch =
        /<Application\b[^>]*\bId=["']([A-Za-z0-9._-]+)["'][^>]*\bExecutable=["']([^"']+)["']/i.exec(xml) ||
        /<Application\b[^>]*\bExecutable=["']([^"']+)["'][^>]*\bId=["']([A-Za-z0-9._-]+)["']/i.exec(xml);
      if (appMatch) {
        const isIdFirst = appMatch[2].includes(".") || appMatch[2].includes("\\") || appMatch[2].includes("/");
        const idVal = isIdFirst ? appMatch[1] : appMatch[2];
        const exeRel = isIdFirst ? appMatch[2] : appMatch[1];
        const fullExe = path.resolve(installLocation, exeRel);
        if (fullExe.toLowerCase().startsWith(path.resolve(installLocation).toLowerCase() + path.sep)) {
          executable = fullExe;
        }
        if (packageFamilyName && idVal) {
          appId = `${packageFamilyName}!${idVal}`;
        }
      }
    }
  } catch {}

  if (!executable) {
    for (const rel of [
      path.join("app", "Codex.exe"),
      path.join("app", "ChatGPT.exe"),
      "Codex.exe",
      "ChatGPT.exe",
    ]) {
      const cand = path.join(installLocation, rel);
      if (safeExistsFile(cand)) {
        executable = cand;
        break;
      }
    }
  }
  if (!appId && packageFamilyName) {
    appId = `${packageFamilyName}!App`;
  }
  const bundledCli = path.join(installLocation, "app", "resources", "codex.exe");
  return {
    executable,
    appId,
    bundledCli: safeExistsFile(bundledCli) ? bundledCli : "",
  };
}

function readCliVersionSync(cliPath) {
  if (!safeExistsFile(cliPath)) return "";
  try {
    const out = execFileSync(cliPath, ["--version"], {
      encoding: "utf8",
      timeout: 3500,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
    return out.split(/\r?\n/)[0]?.trim() || "";
  } catch {
    return "";
  }
}

function queryRunningWindowsCodexProcesses(installLocation = "", desktopExe = "") {
  if (process.platform !== "win32") return [];
  const normInstall = installLocation ? path.resolve(installLocation).toLowerCase() : "";
  const normExe = desktopExe ? path.resolve(desktopExe).toLowerCase() : "";
  const normRuntime = path.resolve(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "OpenAI", "Codex", "bin").toLowerCase();

  const ps = [
    "$sid = (Get-Process -Id $PID).SessionId;",
    "@(Get-Process -Name ChatGPT,Codex -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $sid -and $_.Path } |",
    "Select-Object Id,Name,Path,@{N='HasWindow';E={$_.MainWindowHandle -ne 0}}) | ConvertTo-Json -Compress",
  ].join(" ");
  const raw = runPowerShellJsonSync(ps, 3500);
  const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? [raw] : [];
  return list.filter((p) => {
    const pLower = String(p?.Path || "").toLowerCase();
    if (!pLower) return false;
    if (normExe && pLower === normExe) return true;
    if (normInstall && pLower.startsWith(normInstall + path.sep)) return true;
    if (normRuntime && pLower.startsWith(normRuntime + path.sep) && pLower.endsWith("\\codex.exe")) return true;
    return !normExe && !normInstall && (pLower.includes("\\openai.codex") || pLower.includes("\\codex\\codex.exe"));
  });
}

/**
 * Read-only discovery of Official OpenAI Codex Desktop & bundled `codex` CLI runtime.
 * Never kills processes or modifies any config/auth files.
 */
export function discoverCodexInstallation({
  configPath = resolveDefaultCodexConfigPath(),
  forceRefresh = false,
} = {}) {
  const key = path.resolve(configPath || "default");
  const now = Date.now();
  const cached = _discoveryCache.get(key);
  if (!forceRefresh && cached && now - cached.at < DISCOVERY_CACHE_TTL_MS) {
    return cached.value;
  }

  const hints = readCodexCliHintsFromConfig(configPath);
  let desktopInstalled = false;
  let desktopVersion = "";
  let installLocation = "";
  let packageFamilyName = "";
  let desktopExecutable = "";
  let desktopAppId = "";
  let cliPath = "";
  let cliSource = "";

  if (process.platform === "win32") {
    const appx = runPowerShellJsonSync(
      "Get-AppxPackage -Name 'OpenAI.Codex' -ErrorAction SilentlyContinue | Sort-Object Version -Descending | Select-Object -First 1 Name,Version,InstallLocation,PackageFamilyName | ConvertTo-Json -Compress",
      4500,
    );
    if (appx && appx.InstallLocation) {
      desktopInstalled = true;
      desktopVersion = String(appx.Version || "");
      installLocation = String(appx.InstallLocation || "");
      packageFamilyName = String(appx.PackageFamilyName || "");
      const parsed = parseAppxDesktopTarget(installLocation, packageFamilyName);
      if (parsed) {
        desktopExecutable = parsed.executable || "";
        desktopAppId = parsed.appId || "";
        if (parsed.bundledCli) {
          cliPath = parsed.bundledCli;
          cliSource = "windows_appx_bundled";
        }
      }
    }

    if (!cliPath) {
      for (const hintLoc of hints.installLocations) {
        const cand = path.join(hintLoc, "app", "resources", "codex.exe");
        if (safeExistsFile(cand)) {
          cliPath = cand;
          cliSource = "config_toml_app_hint";
          if (!installLocation) installLocation = hintLoc;
          break;
        }
      }
    }

    if (!cliPath) {
      for (const hintCli of hints.cliPaths) {
        if (safeExistsFile(hintCli)) {
          cliPath = hintCli;
          cliSource = "config_toml_cli_path";
          break;
        }
      }
    }

    if (!cliPath) {
      const binRoot = path.join(
        process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"),
        "OpenAI",
        "Codex",
        "bin",
      );
      if (safeExistsDir(binRoot)) {
        try {
          const candidates = fs
            .readdirSync(binRoot, { withFileTypes: true })
            .filter((d) => d.isDirectory())
            .map((d) => path.join(binRoot, d.name, "codex.exe"))
            .filter((p) => safeExistsFile(p))
            .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
          if (candidates.length > 0) {
            cliPath = candidates[0];
            cliSource = "localappdata_runtime_bin";
          }
        } catch {}
      }
    }

    if (!desktopExecutable) {
      const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
      const progFiles = process.env.ProgramFiles || "C:\\Program Files";
      for (const cand of [
        path.join(localApp, "Programs", "Codex", "Codex.exe"),
        path.join(localApp, "OpenAI", "Codex", "Codex.exe"),
        path.join(progFiles, "Codex", "Codex.exe"),
      ]) {
        if (safeExistsFile(cand)) {
          desktopInstalled = true;
          desktopExecutable = cand;
          break;
        }
      }
    }
  } else if (process.platform === "darwin") {
    for (const appPath of ["/Applications/Codex.app", path.join(os.homedir(), "Applications", "Codex.app")]) {
      if (safeExistsDir(appPath)) {
        desktopInstalled = true;
        desktopExecutable = appPath;
        const macCli = path.join(appPath, "Contents", "Resources", "codex");
        if (safeExistsFile(macCli)) {
          cliPath = macCli;
          cliSource = "macos_app_bundle";
        }
        break;
      }
    }
  }

  if (!cliPath) {
    try {
      const cmd = process.platform === "win32" ? "where.exe" : "which";
      const found = execFileSync(cmd, ["codex"], {
        encoding: "utf8",
        timeout: 2500,
        windowsHide: true,
        stdio: ["ignore", "pipe", "ignore"],
      })
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => safeExistsFile(l));
      if (found) {
        cliPath = found;
        cliSource = "path_lookup";
      }
    } catch {}
  }

  const cliVersion = cliPath ? readCliVersionSync(cliPath) : "";
  const runningProcs = process.platform === "win32" ? queryRunningWindowsCodexProcesses(installLocation, desktopExecutable) : [];

  const result = {
    platform: process.platform,
    arch: process.arch,
    desktopInstalled: Boolean(desktopInstalled || desktopExecutable || desktopAppId),
    desktopRunning: runningProcs.length > 0,
    desktopRunningPids: runningProcs.map((p) => p.Id).filter((n) => Number.isFinite(Number(n))),
    desktopVersion,
    installLocation,
    packageFamilyName,
    desktopExecutable,
    desktopAppId,
    cliInstalled: Boolean(cliPath),
    cliPath,
    cliSource,
    cliVersion,
  };

  _discoveryCache.set(key, { at: now, value: result });
  return result;
}

export function resolveInstalledCodexCliBinary({ configPath, forceRefresh = false } = {}) {
  return discoverCodexInstallation({ configPath, forceRefresh }).cliPath || "";
}

function escapePsSingle(s = "") {
  return `'${String(s || "").replace(/'/g, "''")}'`;
}

/**
 * Safely manages the verified Official OpenAI Codex Desktop app lifecycle (`status`, `open`, `stop`, `restart`).
 * Strictly scopes process stop to the current user's verified OpenAI.Codex install/executable path.
 */
export async function controlCodexDesktop(
  action,
  { forceStop = false, timeoutMs = 12000, configPath = resolveDefaultCodexConfigPath() } = {},
) {
  const act = String(action || "status").trim().toLowerCase();
  if (!["status", "open", "stop", "restart"].includes(act)) {
    throw new Error(`Invalid Codex Desktop action '${action}'. Expected status, open, stop, or restart.`);
  }

  const info = discoverCodexInstallation({ configPath, forceRefresh: true });
  if (act === "status") {
    return {
      ok: true,
      action: "status",
      installed: info.desktopInstalled,
      running: info.desktopRunning,
      pids: info.desktopRunningPids,
      version: info.desktopVersion,
      appId: info.desktopAppId,
    };
  }

  if (!info.desktopInstalled && !info.desktopAppId && !info.desktopExecutable) {
    return {
      ok: false,
      action: act,
      code: "codex_app_not_found",
      message: "Official OpenAI Codex Desktop installation was not detected on this computer.",
      installed: false,
      running: false,
    };
  }

  const stopDesktop = async () => {
    if (process.platform !== "win32") {
      return { ok: false, code: "codex_app_unsupported_os", message: "Desktop stop is automated on Windows only." };
    }
    const procs = queryRunningWindowsCodexProcesses(info.installLocation, info.desktopExecutable);
    if (procs.length === 0) {
      return { ok: true, stoppedCount: 0 };
    }

    const allowedRoot = info.installLocation ? path.resolve(info.installLocation).toLowerCase() : "";
    const allowedExe = info.desktopExecutable ? path.resolve(info.desktopExecutable).toLowerCase() : "";
    const psStopScript = [
      "$sid = (Get-Process -Id $PID).SessionId;",
      `$root = ${escapePsSingle(allowedRoot)};`,
      `$exe = ${escapePsSingle(allowedExe)};`,
      "$targets = @(Get-Process -Name ChatGPT,Codex -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $sid -and $_.Path -and (($exe -and $_.Path.ToLower() -eq $exe) -or ($root -and $_.Path.ToLower().StartsWith($root + '\\'))) });",
      "foreach ($p in $targets) { if ($p.MainWindowHandle -ne 0) { [void]$p.CloseMainWindow() } }",
      `$deadline = [DateTime]::UtcNow.AddMilliseconds(${Math.max(2000, Math.min(20000, timeoutMs))});`,
      "while ([DateTime]::UtcNow -lt $deadline) {",
      "  $rem = @(Get-Process -Name ChatGPT,Codex -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $sid -and $_.Path -and (($exe -and $_.Path.ToLower() -eq $exe) -or ($root -and $_.Path.ToLower().StartsWith($root + '\\'))) });",
      "  if ($rem.Count -eq 0) { break }",
      forceStop
        ? "  if ([DateTime]::UtcNow -gt $deadline.AddMilliseconds(-4000)) { foreach ($r in $rem) { try { Stop-Process -Id $r.Id -Force -ErrorAction SilentlyContinue } catch {} } }"
        : "  Start-Sleep -Milliseconds 250",
      "  Start-Sleep -Milliseconds 200",
      "}",
      "$left = @(Get-Process -Name ChatGPT,Codex -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $sid -and $_.Path -and (($exe -and $_.Path.ToLower() -eq $exe) -or ($root -and $_.Path.ToLower().StartsWith($root + '\\'))) });",
      "@{ remaining = $left.Count; attempted = $targets.Count } | ConvertTo-Json -Compress",
    ].join(" ");

    const stopRes = runPowerShellJsonSync(psStopScript, Math.max(6000, timeoutMs + 3000));
    if (!stopRes || Number(stopRes.remaining) > 0) {
      return {
        ok: false,
        code: "codex_app_close_pending",
        message: "Codex Desktop is still closing (or awaiting unsaved dialog). Save work and close it manually, or enable forceStop.",
        remaining: Number(stopRes?.remaining || 1),
      };
    }
    return { ok: true, stoppedCount: Number(stopRes.attempted || 0) };
  };

  const openDesktop = async () => {
    if (process.platform === "win32") {
      if (info.desktopAppId) {
        const child = spawn("explorer.exe", [`shell:AppsFolder\\${info.desktopAppId}`], {
          detached: true,
          windowsHide: true,
          stdio: "ignore",
        });
        child.unref();
      } else if (safeExistsFile(info.desktopExecutable)) {
        const child = spawn(info.desktopExecutable, [], {
          detached: true,
          windowsHide: false,
          stdio: "ignore",
        });
        child.unref();
      } else {
        return { ok: false, code: "codex_app_not_found", message: "No launch target found for Codex Desktop." };
      }

      const startAt = Date.now();
      while (Date.now() - startAt < Math.min(12000, timeoutMs)) {
        await new Promise((r) => setTimeout(r, 350));
        const runningNow = queryRunningWindowsCodexProcesses(info.installLocation, info.desktopExecutable);
        if (runningNow.length > 0) {
          return { ok: true, pids: runningNow.map((p) => p.Id) };
        }
      }
      return { ok: true, pids: [], launchDispatched: true };
    }

    if (process.platform === "darwin" && info.desktopExecutable) {
      const child = spawn("open", [info.desktopExecutable], { detached: true, stdio: "ignore" });
      child.unref();
      return { ok: true, pids: [], launchDispatched: true };
    }

    return { ok: false, code: "codex_app_unsupported_os", message: "Automated open is supported on Windows and macOS." };
  };

  if (act === "stop") {
    const sr = await stopDesktop();
    return {
      ...sr,
      action: "stop",
      installed: info.desktopInstalled,
      running: !sr.ok,
    };
  }

  if (act === "open") {
    const runningNow = process.platform === "win32"
      ? queryRunningWindowsCodexProcesses(info.installLocation, info.desktopExecutable)
      : [];
    if (runningNow.length > 0) {
      return {
        ok: true,
        action: "open",
        alreadyRunning: true,
        installed: true,
        running: true,
        pids: runningNow.map((p) => p.Id),
      };
    }
    const or = await openDesktop();
    return {
      ...or,
      action: "open",
      installed: info.desktopInstalled,
      running: Boolean(or.ok),
    };
  }

  // restart
  const stopRes = await stopDesktop();
  if (!stopRes.ok) {
    return {
      ...stopRes,
      action: "restart",
      installed: info.desktopInstalled,
      running: true,
    };
  }
  const openRes = await openDesktop();
  return {
    ...openRes,
    action: "restart",
    stoppedCount: stopRes.stoppedCount || 0,
    installed: info.desktopInstalled,
    running: Boolean(openRes.ok),
  };
}

/**
 * Runs a comprehensive 4-domain local environment doctor matching Codex Unlimit Helper (`doctor --json`).
 * Safe & non-destructive; never modifies auth.json or config.toml.
 */
export async function runHelperDoctor({
  authReader,
  codexConfigPath = resolveDefaultCodexConfigPath(),
  expectedBaseUrl = "http://127.0.0.1:8787/v1",
  dotClient = null,
  serverVersion = "2.0.0",
  serverPid = process.pid,
  probeUpstream = false,
  desktopController = null,
} = {}) {
  let auth = { authenticated: false, planType: null, expiresInSec: 0, error: null };
  if (authReader && typeof authReader.getSafeStatus === "function") {
    try {
      auth = authReader.getSafeStatus();
    } catch (err) {
      auth = { authenticated: false, planType: null, expiresInSec: 0, error: err?.message || "auth_unavailable" };
    }
  }

  const config = getCodexConnectionStatus({
    configPath: codexConfigPath,
    expectedBaseUrl,
  });

  const codex = desktopController && typeof desktopController.discover === "function"
    ? await desktopController.discover()
    : discoverCodexInstallation({ configPath: codexConfigPath, forceRefresh: Boolean(probeUpstream) });

  let upstream = {
    probed: Boolean(probeUpstream),
    dotReachable: null,
    workerMode: dotClient?.lastTurnTelemetry?.workerMode || "",
    rootThreadStatus: null,
    computerName:
      (typeof dotClient?.getCachedConnectedComputer === "function"
        ? dotClient.getCachedConnectedComputer()?.name
        : "") || "",
    quota: null,
    error: null,
  };

  if (probeUpstream && dotClient && auth.authenticated && authReader) {
    try {
      const cred = authReader.getCredentials();
      const probeSignal = AbortSignal.timeout(10_000);
      const target = await dotClient.ensureWorkerOrPrimaryDot(cred, { signal: probeSignal });
      const [rt, comp, quota] = await Promise.all([
        typeof dotClient.getRootThreadStatus === "function"
          ? dotClient.getRootThreadStatus(cred, target.rootThreadId, { signal: probeSignal }).catch(() => null)
          : null,
        typeof dotClient.listLocalComputers === "function"
          ? dotClient.listLocalComputers(cred, target.dotId, { signal: probeSignal }).catch(() => null)
          : null,
        readAccountRateLimits(cred).catch(() => null),
      ]);
      upstream = {
        probed: true,
        dotReachable: true,
        workerMode: target.workerMode || "",
        rootThreadStatus: rt?.type || "unknown",
        computerName: comp?.computer?.name || upstream.computerName || "",
        quota: quota
          ? {
              planType: quota.planType || auth.planType || "plus",
              used5h: quota.primary?.usedPercentNumber ?? 0,
              used7d: quota.secondary?.usedPercentNumber ?? 0,
              resets5h: quota.primary?.resetsAtIso || null,
              resets7d: quota.secondary?.resetsAtIso || null,
            }
          : null,
        error: null,
      };
    } catch (err) {
      upstream = {
        ...upstream,
        probed: true,
        dotReachable: false,
        error: err?.message || "upstream_probe_failed",
      };
    }
  }

  const nodeMajor = Number.parseInt(process.versions.node.split(".")[0], 10);
  const nodeOk = Number.isFinite(nodeMajor) && (nodeMajor >= 24 || (nodeMajor === 22 && Number.parseInt(process.versions.node.split(".")[1], 10) >= 15));

  return {
    ok: Boolean(nodeOk && auth.authenticated),
    checkedAt: new Date().toISOString(),
    node: {
      ok: nodeOk,
      version: process.version,
      execPath: process.execPath,
      platform: process.platform,
      arch: process.arch,
    },
    gateway: {
      ok: true,
      service: "dot-astra-api",
      version: String(serverVersion || "2.0.0"),
      pid: serverPid,
      baseUrl: expectedBaseUrl,
      licenseMode: "local_permanent_free",
      zeroExternalUpload: true,
    },
    codex,
    auth: {
      authenticated: Boolean(auth.authenticated),
      planType: auth.planType || null,
      expiresInSec: Number(auth.expiresInSec || 0),
      error: auth.error || null,
    },
    config,
    upstream,
  };
}

const REDACT_PATTERNS = [
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, "***REDACTED_JWT***"],
  [/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}/gi, "$1***REDACTED***"],
  [/\b(sk-[A-Za-z0-9_-]{12,})\b/g, "***REDACTED_KEY***"],
  [/("?(?:access_token|refresh_token|id_token|api_key|authorization|x-api-key)"?\s*[:=]\s*["']?)[^"'\s,}]+/gi, "$1***REDACTED***"],
  [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "***REDACTED_EMAIL***"],
  [/\b(?:acct|account|user|org|sess)-[A-Za-z0-9_-]{6,}\b/gi, "***REDACTED_ID***"],
];

export function redactSensitiveText(input = "") {
  let out = String(input ?? "");
  const home = os.homedir();
  const userName = os.userInfo()?.username || "";
  if (home && home.length > 3) {
    out = out.split(home).join("~");
  }
  if (userName && userName.length > 2) {
    out = out.replace(new RegExp(`([\\\\/]Users[\\\\/])${userName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=[\\\\/]|$)`, "gi"), "$1<user>");
  }
  for (const [re, rep] of REDACT_PATTERNS) {
    out = out.replace(re, rep);
  }
  return out;
}

export function buildSanitizedDiagnostics({
  doctor,
  recentTurns = [],
  logFilePath = "",
  cliDir = "",
} = {}) {
  const idSeed = `${os.hostname()}|${cliDir || import.meta.dirname}`;
  const anonymousInstallId = crypto.createHash("sha256").update(idSeed).digest("hex").slice(0, 12);

  let tailLogs = [];
  if (safeExistsFile(logFilePath)) {
    try {
      const lines = fs.readFileSync(logFilePath, "utf8").split(/\r?\n/).filter(Boolean);
      tailLogs = lines.slice(-40).map((l) => redactSensitiveText(l));
    } catch {}
  }

  const sanitizedTurns = Array.isArray(recentTurns)
    ? recentTurns.slice(0, 10).map((t) => ({
        timestamp: t.timestamp || null,
        backendModel: t.backendModel || "",
        effort: t.effort || "",
        mode: t.mode || "",
        parallelAgents: Number(t.parallelAgents || 1),
        source: t.source || "",
        durationMs: Number(t.durationMs || 0),
        rawChars: Number(t.rawChars || 0),
        sentChars: Number(t.sentChars || 0),
      }))
    : [];

  const rawReport = {
    generatedAt: new Date().toISOString(),
    anonymousInstallId,
    licenseMode: "local_permanent_free",
    doctor: doctor || null,
    recentTurns: sanitizedTurns,
    logTail: tailLogs,
  };
  return JSON.parse(redactSensitiveText(JSON.stringify(rawReport)));
}

const DEFAULT_CLI_DIR = path.resolve(import.meta.dirname, "..");
const DEFAULT_STARTUP_REG_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const DEFAULT_STARTUP_REG_VALUE = "CodexUnlimitAstra";
const DEFAULT_STARTUP_TASK_NAME = "CodexUnlimitAstra";
const STARTUP_APPROVED_RUN_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run";
const STARTUP_APPROVED_FOLDER_KEY =
  "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\StartupFolder";
const STARTUP_SHORTCUT_NAME = "Codex-Unlimit-Astra.lnk";
const STARTUP_LAUNCHER_NAME = "dot-astra-autostart.vbs";

function getStartupShortcutPath(startupDirOverride = "") {
  if (startupDirOverride) {
    return path.join(path.resolve(startupDirOverride), STARTUP_SHORTCUT_NAME);
  }
  const appData = process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
  return path.join(appData, "Microsoft", "Windows", "Start Menu", "Programs", "Startup", STARTUP_SHORTCUT_NAME);
}

function getStartupLauncherPath(cliDir = DEFAULT_CLI_DIR) {
  return path.join(path.resolve(cliDir), STARTUP_LAUNCHER_NAME);
}

function getWscriptPath() {
  const sysRoot = process.env.SystemRoot || process.env.WINDIR || "C:\\Windows";
  return path.join(sysRoot, "System32", "wscript.exe");
}

function escapeVbsString(s = "") {
  return String(s || "").replace(/"/g, '""');
}

export function buildAutoStartVbs({ cliDir = DEFAULT_CLI_DIR, host = "127.0.0.1", port = 8787 } = {}) {
  const resolvedCliDir = path.resolve(cliDir || DEFAULT_CLI_DIR);
  const cliEntry = path.join(resolvedCliDir, "cli.mjs");
  const safeHost = String(host || "127.0.0.1").trim() || "127.0.0.1";
  const safePort = Number.isInteger(Number(port)) && Number(port) > 0 ? Number(port) : 8787;
  const cmd = `"""${escapeVbsString(process.execPath)}"" ""${escapeVbsString(cliEntry)}"" daemon-start --host ${escapeVbsString(safeHost)} --port ${safePort}"`;
  return [
    "Option Explicit",
    "Dim ws",
    'Set ws = CreateObject("WScript.Shell")',
    `ws.CurrentDirectory = "${escapeVbsString(resolvedCliDir)}"`,
    `ws.Run ${cmd}, 0, False`,
    "Set ws = Nothing",
    "",
  ].join("\r\n");
}

function queryRegValueSync(regKey, valueName) {
  try {
    const out = execFileSync("reg.exe", ["query", regKey, "/v", valueName], {
      encoding: "utf8",
      timeout: 2500,
      windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"],
    });
    return out || "";
  } catch {
    return "";
  }
}

function isStartupApprovedEnabledSync(approvedKey, valueName) {
  const out = queryRegValueSync(approvedKey, valueName);
  if (!out) return true;
  const m = /REG_BINARY\s+([0-9A-Fa-f]{2,})/i.exec(out);
  if (!m) return true;
  const firstByte = Number.parseInt(m[1].slice(0, 2), 16);
  if (!Number.isFinite(firstByte)) return true;
  return firstByte % 2 === 0;
}

function queryScheduledTaskExistsSync(taskName) {
  if (!taskName) return false;
  try {
    execFileSync("schtasks.exe", ["/Query", "/TN", taskName], {
      encoding: "utf8",
      timeout: 2500,
      windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"],
    });
    return true;
  } catch {
    return false;
  }
}

async function queryRegValueAsync(regKey, valueName) {
  try {
    const { stdout } = await execFileAsync("reg.exe", ["query", regKey, "/v", valueName], {
      encoding: "utf8",
      timeout: 2500,
      windowsHide: true,
    });
    return stdout || "";
  } catch {
    return "";
  }
}

async function isStartupApprovedEnabledAsync(approvedKey, valueName) {
  const out = await queryRegValueAsync(approvedKey, valueName);
  if (!out) return true;
  const m = /REG_BINARY\s+([0-9A-Fa-f]{2,})/i.exec(out);
  if (!m) return true;
  const firstByte = Number.parseInt(m[1].slice(0, 2), 16);
  if (!Number.isFinite(firstByte)) return true;
  return firstByte % 2 === 0;
}

async function queryScheduledTaskExistsAsync(taskName) {
  if (!taskName) return false;
  try {
    await execFileAsync("schtasks.exe", ["/Query", "/TN", taskName], {
      encoding: "utf8",
      timeout: 2500,
      windowsHide: true,
    });
    return true;
  } catch {
    return false;
  }
}

export async function getWindowsStartupStatusAsync({
  cliDir = DEFAULT_CLI_DIR,
  startupDirOverride = "",
  runRegKey = DEFAULT_STARTUP_REG_KEY,
  regValueName = DEFAULT_STARTUP_REG_VALUE,
  taskName = DEFAULT_STARTUP_TASK_NAME,
  skipScheduledTask = false,
} = {}) {
  if (process.platform !== "win32") {
    return getWindowsStartupStatus({
      cliDir,
      startupDirOverride,
      runRegKey,
      regValueName,
      taskName,
      skipScheduledTask,
    });
  }
  const resolvedCliDir = path.resolve(cliDir || DEFAULT_CLI_DIR);
  const shortcutPath = getStartupShortcutPath(startupDirOverride);
  const launcherPath = getStartupLauncherPath(resolvedCliDir);
  const launcherExists = safeExistsFile(launcherPath);
  const shortcutFileExists = safeExistsFile(shortcutPath);

  const [shortcutApproved, regOut, regApproved, scheduledTaskEnabled] = await Promise.all([
    !startupDirOverride && shortcutFileExists
      ? isStartupApprovedEnabledAsync(STARTUP_APPROVED_FOLDER_KEY, STARTUP_SHORTCUT_NAME)
      : Promise.resolve(true),
    queryRegValueAsync(runRegKey, regValueName),
    runRegKey.toLowerCase() === DEFAULT_STARTUP_REG_KEY.toLowerCase()
      ? isStartupApprovedEnabledAsync(STARTUP_APPROVED_RUN_KEY, regValueName)
      : Promise.resolve(true),
    !skipScheduledTask ? queryScheduledTaskExistsAsync(taskName) : Promise.resolve(false),
  ]);

  const shortcutEnabled = shortcutFileExists && shortcutApproved;
  const regPresent = Boolean(regOut && regOut.toLowerCase().includes(regValueName.toLowerCase()));
  const runRegistryEnabled = regPresent && regApproved;

  return {
    supported: true,
    enabled: Boolean(runRegistryEnabled || shortcutEnabled || scheduledTaskEnabled),
    runRegistryEnabled,
    shortcutEnabled,
    scheduledTaskEnabled,
    launcherExists,
    launcherPath,
    shortcutPath,
    regKey: runRegKey,
    regValueName,
    taskName: skipScheduledTask ? "" : taskName,
  };
}

export function getWindowsStartupStatus({
  cliDir = DEFAULT_CLI_DIR,
  startupDirOverride = "",
  runRegKey = DEFAULT_STARTUP_REG_KEY,
  regValueName = DEFAULT_STARTUP_REG_VALUE,
  taskName = DEFAULT_STARTUP_TASK_NAME,
  skipScheduledTask = false,
} = {}) {
  if (process.platform !== "win32") {
    return {
      supported: false,
      enabled: false,
      runRegistryEnabled: false,
      shortcutEnabled: false,
      scheduledTaskEnabled: false,
      launcherExists: false,
      launcherPath: "",
      shortcutPath: "",
      regKey: "",
      regValueName: "",
      taskName: "",
    };
  }
  const resolvedCliDir = path.resolve(cliDir || DEFAULT_CLI_DIR);
  const shortcutPath = getStartupShortcutPath(startupDirOverride);
  const launcherPath = getStartupLauncherPath(resolvedCliDir);
  const launcherExists = safeExistsFile(launcherPath);

  const shortcutFileExists = safeExistsFile(shortcutPath);
  const shortcutApproved =
    !startupDirOverride && shortcutFileExists
      ? isStartupApprovedEnabledSync(STARTUP_APPROVED_FOLDER_KEY, STARTUP_SHORTCUT_NAME)
      : true;
  const shortcutEnabled = shortcutFileExists && shortcutApproved;

  const regOut = queryRegValueSync(runRegKey, regValueName);
  const regPresent = Boolean(regOut && regOut.toLowerCase().includes(regValueName.toLowerCase()));
  const regApproved =
    regPresent && runRegKey.toLowerCase() === DEFAULT_STARTUP_REG_KEY.toLowerCase()
      ? isStartupApprovedEnabledSync(STARTUP_APPROVED_RUN_KEY, regValueName)
      : true;
  const runRegistryEnabled = regPresent && regApproved;

  const scheduledTaskEnabled = !skipScheduledTask ? queryScheduledTaskExistsSync(taskName) : false;

  return {
    supported: true,
    enabled: Boolean(runRegistryEnabled || shortcutEnabled || scheduledTaskEnabled),
    runRegistryEnabled,
    shortcutEnabled,
    scheduledTaskEnabled,
    launcherExists,
    launcherPath,
    shortcutPath,
    regKey: runRegKey,
    regValueName,
    taskName: skipScheduledTask ? "" : taskName,
  };
}

export async function setWindowsStartup({
  enabled,
  cliDir = DEFAULT_CLI_DIR,
  host = "127.0.0.1",
  port = 8787,
  startupDirOverride = "",
  runRegKey = DEFAULT_STARTUP_REG_KEY,
  regValueName = DEFAULT_STARTUP_REG_VALUE,
  taskName = DEFAULT_STARTUP_TASK_NAME,
  skipScheduledTask = false,
} = {}) {
  if (process.platform !== "win32") {
    return getWindowsStartupStatus();
  }
  const resolvedCliDir = path.resolve(cliDir || DEFAULT_CLI_DIR);
  const shortcutPath = getStartupShortcutPath(startupDirOverride);
  const launcherPath = getStartupLauncherPath(resolvedCliDir);

  if (!enabled) {
    try {
      await execFileAsync("reg.exe", ["delete", runRegKey, "/v", regValueName, "/f"], {
        timeout: 4000,
        windowsHide: true,
      });
    } catch {}
    if (!skipScheduledTask && taskName) {
      try {
        await execFileAsync("schtasks.exe", ["/Delete", "/TN", taskName, "/F"], {
          timeout: 5000,
          windowsHide: true,
        });
      } catch {}
    }
    try {
      if (safeExistsFile(shortcutPath)) fs.unlinkSync(shortcutPath);
    } catch (err) {
      throw new Error(`Failed to remove startup shortcut: ${err?.message || err}`);
    }
    try {
      if (safeExistsFile(launcherPath)) fs.unlinkSync(launcherPath);
    } catch (err) {
      throw new Error(`Failed to remove startup launcher: ${err?.message || err}`);
    }
    return getWindowsStartupStatus({
      cliDir: resolvedCliDir,
      startupDirOverride,
      runRegKey,
      regValueName,
      taskName,
      skipScheduledTask,
    });
  }

  fs.mkdirSync(resolvedCliDir, { recursive: true });
  const vbsSource = buildAutoStartVbs({ cliDir: resolvedCliDir, host, port });
  fs.writeFileSync(launcherPath, Buffer.from("\uFEFF" + vbsSource, "utf16le"));

  const wscriptExe = getWscriptPath();
  const launchCmd = `"${wscriptExe}" //B //Nologo "${launcherPath}"`;

  await execFileAsync(
    "reg.exe",
    ["add", runRegKey, "/v", regValueName, "/t", "REG_SZ", "/d", launchCmd, "/f"],
    { timeout: 5000, windowsHide: true },
  );

  if (runRegKey.toLowerCase() === DEFAULT_STARTUP_REG_KEY.toLowerCase()) {
    try {
      await execFileAsync("reg.exe", ["delete", STARTUP_APPROVED_RUN_KEY, "/v", regValueName, "/f"], {
        timeout: 3000,
        windowsHide: true,
      });
    } catch {}
  }

  const ps = [
    `$sc = ${escapePsSingle(shortcutPath)};`,
    "$dir = Split-Path -Parent $sc;",
    "[IO.Directory]::CreateDirectory($dir) | Out-Null;",
    "$ws = New-Object -ComObject WScript.Shell;",
    "$lnk = $ws.CreateShortcut($sc);",
    `$lnk.TargetPath = ${escapePsSingle(wscriptExe)};`,
    `$lnk.Arguments = ${escapePsSingle(`//B //Nologo "${launcherPath}"`)};`,
    `$lnk.WorkingDirectory = ${escapePsSingle(resolvedCliDir)};`,
    "$lnk.WindowStyle = 7;",
    "$lnk.Description = 'Codex Unlimit Astra Local Gateway';",
    "$lnk.Save();",
    "[Runtime.InteropServices.Marshal]::FinalReleaseComObject($ws) | Out-Null;",
  ].join(" ");
  await execFileAsync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", ps],
    { timeout: 6000, windowsHide: true },
  );

  if (!startupDirOverride) {
    try {
      await execFileAsync("reg.exe", ["delete", STARTUP_APPROVED_FOLDER_KEY, "/v", STARTUP_SHORTCUT_NAME, "/f"], {
        timeout: 3000,
        windowsHide: true,
      });
    } catch {}
  }

  if (!skipScheduledTask && taskName) {
    try {
      await execFileAsync(
        "schtasks.exe",
        ["/Create", "/TN", taskName, "/SC", "MINUTE", "/MO", "5", "/TR", launchCmd, "/F"],
        { timeout: 6000, windowsHide: true },
      );
    } catch {
      // Best-effort keepalive task; HKCU Run + Startup folder remain active if policy restricts schtasks.
    }
  }

  return getWindowsStartupStatus({
    cliDir: resolvedCliDir,
    startupDirOverride,
    runRegKey,
    regValueName,
    taskName,
    skipScheduledTask,
  });
}

export function openPathInExplorer(targetDir) {
  const abs = path.resolve(targetDir);
  if (!safeExistsDir(abs)) {
    throw new Error(`Directory does not exist: ${abs}`);
  }
  if (process.platform === "win32") {
    const child = spawn("explorer.exe", [abs], { detached: true, windowsHide: true, stdio: "ignore" });
    child.unref();
    return { opened: true, path: abs };
  }
  if (process.platform === "darwin") {
    const child = spawn("open", [abs], { detached: true, stdio: "ignore" });
    child.unref();
    return { opened: true, path: abs };
  }
  const child = spawn("xdg-open", [abs], { detached: true, stdio: "ignore" });
  child.unref();
  return { opened: true, path: abs };
}
