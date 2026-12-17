#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { CodexAuthReader } from "./lib/auth.mjs";
import {
  connectCodexConfig,
  DEFAULT_LOCAL_OPENAI_BASE_URL,
  getCodexConnectionStatus,
  resolveDefaultCodexConfigPath,
  restoreCodexConfig,
} from "./lib/codex-config.mjs";
import { getWindowsStartupStatus, runHelperDoctor, setWindowsStartup } from "./lib/codex-desktop.mjs";
import { startBackgroundDaemon, stopBackgroundDaemon } from "./lib/daemon.mjs";
import { DotZeroQuotaClient } from "./lib/dot-client.mjs";
import { DEFAULT_HOST, DEFAULT_PORT, encodeUtf8HeaderValue } from "./lib/http-server.mjs";
import { buildPublicModelsList, DEFAULT_PUBLIC_MODEL, resolveModelAndEffort } from "./lib/models.mjs";
import { readAccountRateLimits } from "./lib/quota.mjs";
import { runServerCli } from "./server.mjs";

function printHelp() {
  console.log(`dot-astra — Zero-tunnel 0%-quota OpenAI Dot / gpt-6.3-astra-ultra CLI & Local API

Usage:
  dot-astra [options] "<prompt>"
  type file.txt | dot-astra [options] "<prompt>"
  dot-astra serve [--port 8787]
  dot-astra daemon-start [--port 8787] [--open]
  dot-astra daemon-stop [--port 8787]
  dot-astra startup [on|off|status] [--port 8787] [--no-start] [--json]
  dot-astra codex-status [--config <path>] [--json]
  dot-astra codex-connect [--config <path>] [--base-url <url>] [--set-model] [--json]
  dot-astra codex-restore [--config <path>] [--from-backup] [--json]
  dot-astra doctor [--probe] [--json]
  dot-astra helper [--port 8787]
  dot-astra quota
  dot-astra models
  dot-astra health

Options:
  -m, --model <slug>       Model ID (default: ${DEFAULT_PUBLIC_MODEL})
                           Examples: gpt-6.3-astra-ultra, gpt-6.3-astra-persistent, gpt-6.3-astra, gpt-6.2-astra, gpt-6.2-sol, dot-direct
  -e, --effort <tier>      Reasoning effort override: low | medium | high | xhigh | max | ultra | persistent
  -s, --system <text>      System / developer instructions
  -f, --file <path>        Embed local text file into prompt context (repeatable)
  -w, --workspace <dir>    Enable Native Local Workspace Agent mode (1-trip direct edit/verify)
      --parallel <n>       Spawn N parallel worker subagents (2-7, or 1 to force off) before integrator
      --spool <mode>       Local Spool zero-truncation mode: auto | on | off (default: off)
      --stdin              Wait until EOF on stdin even for slow upstream pipes
      --direct             Use direct Dot room mode (no child subagent spawn)
      --verify-quota       Check ReadAccountRateLimits before & after turn (prints 5h/7d delta)
      --in-process         Bypass running 127.0.0.1:8787 server and run directly in-process
      --server-url <url>   Local server URL (default: http://127.0.0.1:8787)
      --json               Print structured JSON result
  -q, --quiet              Suppress progress status lines on stderr
  -h, --help               Show this help message
`);
}

async function readStdinIfPiped({ hasPromptOrFiles = false, forceStdin = false } = {}) {
  if (process.stdin.isTTY) return "";
  try {
    const st = fs.fstatSync(0);
    if (st.isCharacterDevice()) return "";
  } catch {
    // Proceed with event-based detection if fd 0 cannot be fstat'd
  }

  return new Promise((resolve) => {
    const chunks = [];
    let sawData = false;
    let settled = false;
    let idleTimer = null;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (idleTimer) clearTimeout(idleTimer);
      process.stdin.removeListener("data", onData);
      process.stdin.removeListener("end", onEnd);
      process.stdin.removeListener("error", onEnd);
      if (!sawData) {
        try {
          process.stdin.pause();
          process.stdin.unref?.();
        } catch {}
      }
      resolve(result);
    };

    const onData = (chunk) => {
      sawData = true;
      if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = null;
      }
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    };

    const onEnd = () => {
      finish(Buffer.concat(chunks).toString("utf8").trim());
    };

    process.stdin.on("data", onData);
    process.stdin.once("end", onEnd);
    process.stdin.once("error", onEnd);
    process.stdin.resume();

    if (!forceStdin) {
      const firstByteTimeoutMs = hasPromptOrFiles ? 120 : 350;
      idleTimer = setTimeout(() => {
        if (!sawData) finish("");
      }, firstByteTimeoutMs);
    }
  });
}

function requireCliFlagValue(argv, index, flagName, { allowLeadingDash = false } = {}) {
  if (index + 1 >= argv.length) {
    throw new Error(`Missing value for CLI flag: ${flagName}`);
  }
  const next = argv[index + 1];
  if (!allowLeadingDash && next.startsWith("-")) {
    throw new Error(`Missing value for CLI flag: ${flagName} (got '${next}')`);
  }
  return next;
}

export function parseCliArgs(argv) {
  const opts = {
    subcommand: null,
    model: DEFAULT_PUBLIC_MODEL,
    effort: null,
    system: "",
    files: [],
    workspace: "",
    parallel: null,
    spool: null,
    stdin: false,
    direct: false,
    verifyQuota: false,
    inProcess: false,
    serverUrl: process.env.DOT_ASTRA_URL || `http://${DEFAULT_HOST}:${DEFAULT_PORT}`,
    json: false,
    quiet: false,
    help: false,
    promptParts: [],
    rawRest: [],
  };

  const knownSubcommands = [
    "serve",
    "daemon-start",
    "daemon-stop",
    "startup",
    "codex-status",
    "codex-connect",
    "codex-restore",
    "doctor",
    "helper",
    "quota",
    "models",
    "health",
  ];
  if (argv.length > 0 && knownSubcommands.includes(argv[0])) {
    opts.subcommand = argv[0];
    opts.rawRest = argv.slice(1);
    if (opts.rawRest.includes("--json")) opts.json = true;
    return opts;
  }

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") {
      opts.help = true;
    } else if (a === "-m" || a === "--model") {
      opts.model = requireCliFlagValue(argv, i, a);
      i++;
    } else if (a.startsWith("--model=")) {
      const v = a.slice("--model=".length).trim();
      if (!v) throw new Error("Missing value for CLI flag: --model");
      opts.model = v;
    } else if (a === "-e" || a === "--effort") {
      opts.effort = requireCliFlagValue(argv, i, a);
      i++;
    } else if (a.startsWith("--effort=")) {
      const v = a.slice("--effort=".length).trim();
      if (!v) throw new Error("Missing value for CLI flag: --effort");
      opts.effort = v;
    } else if (a === "-s" || a === "--system") {
      opts.system = requireCliFlagValue(argv, i, a, { allowLeadingDash: true });
      i++;
    } else if (a.startsWith("--system=")) {
      opts.system = a.slice("--system=".length);
    } else if (a === "-f" || a === "--file") {
      opts.files.push(requireCliFlagValue(argv, i, a));
      i++;
    } else if (a.startsWith("--file=")) {
      const v = a.slice("--file=".length).trim();
      if (!v) throw new Error("Missing value for CLI flag: --file");
      opts.files.push(v);
    } else if (a === "-w" || a === "--workspace") {
      opts.workspace = requireCliFlagValue(argv, i, a);
      i++;
    } else if (a.startsWith("--workspace=")) {
      const v = a.slice("--workspace=".length).trim();
      if (!v) throw new Error("Missing value for CLI flag: --workspace");
      opts.workspace = v;
    } else if (a === "--parallel") {
      const raw = requireCliFlagValue(argv, i, a).trim();
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 1 || n > 7) {
        throw new Error(`Invalid --parallel value '${raw}': expected integer 1-7`);
      }
      opts.parallel = n;
      i++;
    } else if (a.startsWith("--parallel=")) {
      const raw = a.slice("--parallel=".length).trim();
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 1 || n > 7) {
        throw new Error(`Invalid --parallel value '${raw}': expected integer 1-7`);
      }
      opts.parallel = n;
    } else if (a === "--spool") {
      const v = requireCliFlagValue(argv, i, a).trim().toLowerCase();
      if (v !== "auto" && v !== "on" && v !== "off") {
        throw new Error(`Invalid --spool value '${v}': expected auto, on, or off`);
      }
      opts.spool = v;
      i++;
    } else if (a.startsWith("--spool=")) {
      const v = a.slice("--spool=".length).trim().toLowerCase();
      if (v !== "auto" && v !== "on" && v !== "off") {
        throw new Error(`Invalid --spool value '${v}': expected auto, on, or off`);
      }
      opts.spool = v;
    } else if (a === "--stdin" || a === "-") {
      opts.stdin = true;
    } else if (a === "--direct") {
      opts.direct = true;
    } else if (a === "--verify-quota" || a === "--check-quota") {
      opts.verifyQuota = true;
    } else if (a === "--in-process") {
      opts.inProcess = true;
    } else if (a === "--server-url") {
      opts.serverUrl = requireCliFlagValue(argv, i, a);
      i++;
    } else if (a.startsWith("--server-url=")) {
      const v = a.slice("--server-url=".length).trim();
      if (!v) throw new Error("Missing value for CLI flag: --server-url");
      opts.serverUrl = v;
    } else if (a === "--json") {
      opts.json = true;
    } else if (a === "-q" || a === "--quiet") {
      opts.quiet = true;
    } else if (a === "--") {
      opts.promptParts.push(...argv.slice(i + 1));
      break;
    } else if (a.startsWith("-")) {
      throw new Error(`Unknown CLI flag: ${a} (use --help for usage)`);
    } else {
      opts.promptParts.push(a);
    }
  }

  return opts;
}

async function tryCallLocalServer(
  serverUrl,
  { model, forceEffort, system, userContent, workspaceDir = "", parallelAgents = null, spoolMode = null, quiet },
) {
  const base = serverUrl.replace(/\/+$/, "");
  // Quick 600ms probe to check if local dot-astra-api server is listening
  try {
    const h = await fetch(`${base}/healthz`, { signal: AbortSignal.timeout(600) });
    if (!h.ok) return null;
    const hj = await h.json().catch(() => null);
    if (hj?.service !== "dot-astra-api") return null;
  } catch {
    return null;
  }

  if (!quiet) {
    process.stderr.write(`[dot-astra] Connected to local server ${base} (shared FIFO queue)\n`);
  }

  const messages = [];
  if (system) messages.push({ role: "system", content: system });
  messages.push({ role: "user", content: userContent });

  const headers = {
    "Content-Type": "application/json",
    ...(process.env.DOT_ASTRA_API_KEY
      ? { Authorization: `Bearer ${String(process.env.DOT_ASTRA_API_KEY).replace(/[^\x20-\x7e]/g, "").trim()}` }
      : {}),
    ...(forceEffort ? { "X-Force-Reasoning-Effort": encodeUtf8HeaderValue(forceEffort) } : {}),
    ...(workspaceDir ? { "X-Dot-Workspace": encodeUtf8HeaderValue(workspaceDir) } : {}),
    ...(parallelAgents ? { "X-Dot-Parallel-Agents": String(parallelAgents) } : {}),
    ...(spoolMode ? { "X-Dot-Spool-Mode": encodeUtf8HeaderValue(spoolMode) } : {}),
  };

  const res = await fetch(`${base}/v1/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model,
      ...(workspaceDir ? { dot_workspace: workspaceDir } : {}),
      messages,
      stream: true,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Local server returned HTTP ${res.status}: ${errText}`);
  }

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let fullText = "";
  let meta = {};

  while (true) {
    const { value, done } = await reader.read();
    if (value) buf += dec.decode(value, { stream: !done });
    else if (done) buf += dec.decode();
    let nl;
    while ((nl = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      if (line.startsWith(": dot-stage ") && !quiet) {
        process.stderr.write(`[dot-astra] ${line.slice(2)}\n`);
        continue;
      }
      if (line.startsWith(": dot-meta ")) {
        try {
          meta = JSON.parse(line.slice(": dot-meta ".length)) || {};
        } catch {}
        continue;
      }
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (payload === "[DONE]") break;
      const parsed = JSON.parse(payload);
      if (parsed?.error) {
        throw new Error(parsed.error.message || "Stream error from local server");
      }
      const delta = parsed?.choices?.[0]?.delta?.content;
      if (typeof delta === "string") {
        fullText += delta;
      }
    }
    if (done) break;
  }

  return {
    text: fullText,
    via: "local_server",
    model: res.headers.get("x-dot-astra-model") || model,
    effort: res.headers.get("x-dot-astra-effort") || forceEffort || "ultra",
    ...(meta.workerMode ? { workerMode: meta.workerMode } : {}),
    ...(meta.source ? { source: meta.source } : {}),
  };
}

function parseSubcommandFlags(rawRest = [], { allowStartupAction = false } = {}) {
  const flags = {
    configPath: null,
    baseUrl: null,
    host: process.env.DOT_ASTRA_HOST || DEFAULT_HOST,
    port: Number(process.env.DOT_ASTRA_PORT || DEFAULT_PORT),
    setDefaultModel: false,
    fromBackup: false,
    openBrowser: false,
    force: false,
    startupAction: "status",
    noStart: false,
    json: false,
  };
  for (let i = 0; i < rawRest.length; i++) {
    const a = rawRest[i];
    if (a === "--config") {
      flags.configPath = requireCliFlagValue(rawRest, i, a);
      i++;
    } else if (a.startsWith("--config=")) {
      flags.configPath = a.slice("--config=".length).trim();
    } else if (a === "--base-url") {
      flags.baseUrl = requireCliFlagValue(rawRest, i, a);
      i++;
    } else if (a.startsWith("--base-url=")) {
      flags.baseUrl = a.slice("--base-url=".length).trim();
    } else if (a === "--host") {
      flags.host = requireCliFlagValue(rawRest, i, a);
      i++;
    } else if (a.startsWith("--host=")) {
      flags.host = a.slice("--host=".length).trim();
    } else if (a === "-p" || a === "--port") {
      flags.port = Number(requireCliFlagValue(rawRest, i, a));
      i++;
    } else if (a.startsWith("--port=")) {
      flags.port = Number(a.slice("--port=".length).trim());
    } else if (a === "--set-model") {
      flags.setDefaultModel = true;
    } else if (a === "--from-backup") {
      flags.fromBackup = true;
    } else if (a === "--open") {
      flags.openBrowser = true;
    } else if (a === "--force") {
      flags.force = true;
    } else if (a === "--on" || a === "--enable") {
      flags.startupAction = "on";
    } else if (a === "--off" || a === "--disable") {
      flags.startupAction = "off";
    } else if (a === "--status") {
      flags.startupAction = "status";
    } else if (a === "--no-start") {
      flags.noStart = true;
    } else if (a === "--json") {
      flags.json = true;
    } else if (a === "-h" || a === "--help") {
      flags.help = true;
    } else if (
      allowStartupAction &&
      ["on", "enable", "off", "disable", "status"].includes(a.toLowerCase())
    ) {
      const norm = a.toLowerCase();
      flags.startupAction = norm === "enable" ? "on" : norm === "disable" ? "off" : norm;
    } else {
      throw new Error(`Unknown subcommand flag: ${a}`);
    }
  }
  return flags;
}

function printCodexStatusHuman(st, heading = "Codex Connection Status") {
  console.log(`[dot-astra] ${heading}`);
  console.log(`  Status           : ${st.connected ? "CONNECTED to dot-astra-api (0% Quota)" : `NOT CONNECTED (${st.mode})`}`);
  console.log(`  Config Path      : ${st.configPath} (${st.configExists ? "exists" : "not created yet"})`);
  console.log(`  openai_base_url  : ${st.openaiBaseUrl || "(default OpenAI)"}`);
  console.log(`  model_provider   : ${st.modelProvider || "openai (default)"}`);
  console.log(`  model            : ${st.model || "(Codex UI selection)"}`);
  console.log(`  reasoning_effort : ${st.modelReasoningEffort || "(Codex UI selection)"}`);
  console.log(`  Verified Backup  : ${st.backupExists ? st.backupPath : "none yet (created automatically on connect)"}`);
  if (Array.isArray(st.warnings) && st.warnings.length > 0) {
    for (const w of st.warnings) {
      console.log(`  WARNING          : ${w}`);
    }
  }
  console.log(`  Note             : ${st.restartNote}`);
}

export async function runCli(argv = process.argv.slice(2)) {
  const opts = parseCliArgs(argv);

  if (opts.help) {
    printHelp();
    return;
  }

  if (opts.subcommand === "serve") {
    await runServerCli(opts.rawRest);
    return;
  }

  if (opts.subcommand === "daemon-start") {
    const sf = parseSubcommandFlags(opts.rawRest);
    if (sf.help) {
      printHelp();
      return;
    }
    const info = await startBackgroundDaemon({ host: sf.host, port: sf.port });
    if (sf.json || opts.json) {
      console.log(JSON.stringify(info, null, 2));
    } else {
      console.log(
        `[dot-astra] ${info.alreadyRunning ? "Daemon already running" : "Daemon started"} (PID=${info.pid || "n/a"})`,
      );
      console.log(`  Web Workbench   : ${info.url}/`);
      console.log(`  OpenAI Base URL : ${info.url}/v1`);
      console.log(`  Health Check    : ${info.url}/healthz`);
      console.log(`  Log File        : ${info.logFile}`);
    }
    if (sf.openBrowser && process.platform === "win32") {
      const opener = spawn("cmd.exe", ["/d", "/c", "start", "", `${info.url}/`], {
        detached: true,
        windowsHide: true,
        stdio: "ignore",
      });
      opener.unref();
    }
    return;
  }

  if (opts.subcommand === "daemon-stop") {
    const sf = parseSubcommandFlags(opts.rawRest);
    if (sf.help) {
      printHelp();
      return;
    }
    const info = await stopBackgroundDaemon({
      host: sf.host,
      port: sf.port,
      waitForIdleMs: sf.force ? 0 : 15000,
      requireIdle: !sf.force,
      force: sf.force,
    });
    if (sf.json || opts.json) {
      console.log(JSON.stringify(info, null, 2));
      if (info.busy) {
        process.exitCode = 1;
      }
    } else if (info.busy) {
      console.error(
        `[dot-astra] Refusing to stop daemon (PID=${info.pid}) on ${info.url}: active turn is still inFlight (pending=${info.queue?.pending ?? 0}). Pass --force to stop anyway.`,
      );
      process.exitCode = 1;
    } else if (info.alreadyStopped) {
      console.log(`[dot-astra] No running dot-astra-api daemon found on ${info.url}.`);
    } else {
      console.log(`[dot-astra] Stopped dot-astra-api daemon (PID=${info.pid}) on ${info.url}.`);
    }
    return;
  }

  if (opts.subcommand === "startup") {
    const sf = parseSubcommandFlags(opts.rawRest, { allowStartupAction: true });
    if (sf.help) {
      printHelp();
      return;
    }
    const cliDir = path.resolve(import.meta.dirname || ".");
    let startupStatus;
    let daemonInfo = null;
    if (sf.startupAction === "on") {
      startupStatus = await setWindowsStartup({
        enabled: true,
        cliDir,
        host: sf.host,
        port: sf.port,
      });
      if (!sf.noStart) {
        daemonInfo = await startBackgroundDaemon({ host: sf.host, port: sf.port });
      }
    } else if (sf.startupAction === "off") {
      startupStatus = await setWindowsStartup({
        enabled: false,
        cliDir,
      });
    } else {
      startupStatus = getWindowsStartupStatus({ cliDir });
    }
    const payload = daemonInfo ? { ...startupStatus, daemon: daemonInfo } : startupStatus;
    if (sf.json || opts.json) {
      console.log(JSON.stringify(payload, null, 2));
    } else {
      console.log(
        `[dot-astra] Windows Auto-Start: ${startupStatus.supported ? (startupStatus.enabled ? "ENABLED" : "DISABLED") : "UNSUPPORTED"}`,
      );
      if (startupStatus.supported) {
        console.log(`  HKCU Run Key    : ${startupStatus.runRegistryEnabled ? "enabled" : "off"} (${startupStatus.regKey}\\${startupStatus.regValueName})`);
        console.log(`  Startup Shortcut: ${startupStatus.shortcutEnabled ? "enabled" : "off"} (${startupStatus.shortcutPath})`);
        console.log(`  Watchdog Task   : ${startupStatus.scheduledTaskEnabled ? "enabled (5m keepalive)" : "off"} (${startupStatus.taskName || "n/a"})`);
        console.log(`  Hidden Launcher : ${startupStatus.launcherExists ? "present" : "absent"} (${startupStatus.launcherPath})`);
        if (daemonInfo) {
          console.log(`  Live Daemon     : ${daemonInfo.alreadyRunning ? "running" : "started"} (PID=${daemonInfo.pid || "n/a"} · ${daemonInfo.url})`);
        }
      }
    }
    return;
  }

  if (
    opts.subcommand === "codex-status" ||
    opts.subcommand === "codex-connect" ||
    opts.subcommand === "codex-restore"
  ) {
    const sf = parseSubcommandFlags(opts.rawRest);
    if (sf.help) {
      printHelp();
      return;
    }
    const cfgPath = sf.configPath ? path.resolve(sf.configPath) : resolveDefaultCodexConfigPath();
    const expectedBaseUrl =
      sf.baseUrl ||
      (process.env.DOT_ASTRA_PORT
        ? `http://${sf.host}:${process.env.DOT_ASTRA_PORT}/v1`
        : DEFAULT_LOCAL_OPENAI_BASE_URL);

    if (opts.subcommand === "codex-status") {
      const st = getCodexConnectionStatus({ configPath: cfgPath, expectedBaseUrl });
      if (sf.json || opts.json) {
        console.log(JSON.stringify(st, null, 2));
      } else {
        printCodexStatusHuman(st, "Codex Desktop Connection Status");
      }
      return;
    }

    if (opts.subcommand === "codex-connect") {
      const res = connectCodexConfig({
        configPath: cfgPath,
        baseUrl: expectedBaseUrl,
        setDefaultModel: sf.setDefaultModel,
      });
      if (sf.json || opts.json) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        printCodexStatusHuman(
          res,
          res.changed ? "Connected Codex config.toml to dot-astra-api" : "Codex config.toml already connected",
        );
      }
      return;
    }

    const res = restoreCodexConfig({
      configPath: cfgPath,
      expectedBaseUrl,
      fromBackup: sf.fromBackup,
    });
    if (sf.json || opts.json) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      printCodexStatusHuman(
        res,
        res.changed ? `Restored Codex config.toml (${res.restoredMode})` : "Codex config.toml already at default connection",
      );
    }
    return;
  }

  if (opts.subcommand === "helper") {
    const sf = parseSubcommandFlags(opts.rawRest);
    if (sf.help) {
      printHelp();
      return;
    }
    const info = await startBackgroundDaemon({ host: sf.host, port: sf.port });
    const helperUrl = `${info.url}/helper`;
    if (sf.json || opts.json) {
      console.log(JSON.stringify({ ...info, helperUrl }, null, 2));
    } else {
      console.log(`[dot-astra] Codex Unlimit Helper ready at ${helperUrl}`);
    }
    if (process.platform === "win32") {
      const candidates = [
        "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
        "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      ];
      const browserExe = candidates.find((p) => fs.existsSync(p));
      if (browserExe) {
        const child = spawn(browserExe, [`--app=${helperUrl}`, "--window-size=1180,780"], {
          detached: true,
          windowsHide: false,
          stdio: "ignore",
        });
        child.unref();
      } else {
        const opener = spawn("cmd.exe", ["/d", "/c", "start", "", helperUrl], {
          detached: true,
          windowsHide: true,
          stdio: "ignore",
        });
        opener.unref();
      }
    }
    return;
  }

  if (opts.subcommand === "doctor") {
    const probe = opts.rawRest.includes("--probe");
    const reader = new CodexAuthReader();
    const client = probe ? new DotZeroQuotaClient({ authReader: reader }) : null;
    const cfgPath = resolveDefaultCodexConfigPath();
    const doc = await runHelperDoctor({
      authReader: reader,
      codexConfigPath: cfgPath,
      expectedBaseUrl: DEFAULT_LOCAL_OPENAI_BASE_URL,
      dotClient: client,
      probeUpstream: probe,
    });
    if (opts.json) {
      console.log(JSON.stringify(doc, null, 2));
    } else {
      console.log(`Node.js         : ${doc.node.version} (${doc.node.platform}/${doc.node.arch})`);
      console.log(`Codex Desktop   : ${doc.codex.desktopInstalled ? `${doc.codex.desktopVersion} (${doc.codex.desktopRunning ? "running" : "stopped"})` : "not installed"}`);
      console.log(`Codex CLI       : ${doc.codex.cliVersion || "not found"}`);
      console.log(`ChatGPT Auth    : ${doc.auth.authenticated ? `authenticated (${doc.auth.planType})` : "unauthenticated"}`);
      console.log(`Config Mode     : ${doc.config.mode} (${doc.config.configPath})`);
    }
    return;
  }

  const authReader = new CodexAuthReader();

  if (opts.subcommand === "quota") {
    const cred = authReader.getCredentials();
    const quota = await readAccountRateLimits(cred);
    if (opts.json) {
      console.log(JSON.stringify(quota, null, 2));
    } else {
      console.log(`Plan Type        : ${quota.planType || "unknown"}`);
      console.log(
        `5-Hour Window    : ${quota.primary.usedPercent}% used (${100 - quota.primary.usedPercentNumber}% left) · resets ${quota.primary.resetsAtIso || "n/a"}`,
      );
      console.log(
        `7-Day Window     : ${quota.secondary.usedPercent}% used (${100 - quota.secondary.usedPercentNumber}% left) · resets ${quota.secondary.resetsAtIso || "n/a"}`,
      );
    }
    return;
  }

  if (opts.subcommand === "models") {
    const models = buildPublicModelsList();
    if (opts.json) {
      console.log(JSON.stringify(models, null, 2));
    } else {
      for (const m of models) {
        console.log(
          `${m.id.padEnd(28)} -> backend=${m.backend_model.padEnd(15)} effort=${m.reasoning_effort.padEnd(6)} mode=${m.execution_mode}`,
        );
      }
    }
    return;
  }

  if (opts.subcommand === "health") {
    const cred = authReader.getCredentials();
    const client = new DotZeroQuotaClient({ authReader });
    const target = await client.ensureWorkerOrPrimaryDot(cred);
    const threadStatus = await client.getRootThreadStatus(cred, target.rootThreadId);
    const quota = await readAccountRateLimits(cred);
    const summary = {
      ok: true,
      auth: authReader.getSafeStatus(),
      workerMode: target.workerMode,
      isolatedWorker: target.isolated,
      rootThreadStatus: threadStatus.type,
      quota: {
        primaryUsedPercent: quota.primary.usedPercent,
        secondaryUsedPercent: quota.secondary.usedPercent,
      },
    };
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  const argPrompt = opts.promptParts.join(" ").trim();
  const stdinText = await readStdinIfPiped({
    hasPromptOrFiles: Boolean(argPrompt || opts.files.length > 0),
    forceStdin: opts.stdin,
  });
  const fileBlocks = [];

  for (const fp of opts.files) {
    const abs = path.resolve(fp);
    const content = fs.readFileSync(abs, "utf8");
    fileBlocks.push(`<FILE path="${abs}">\n${content}\n</FILE>`);
  }

  const combinedParts = [];
  if (fileBlocks.length > 0) combinedParts.push(fileBlocks.join("\n\n"));
  if (stdinText) combinedParts.push(`<STDIN>\n${stdinText}\n</STDIN>`);
  if (argPrompt) combinedParts.push(argPrompt);

  const userContent = combinedParts.join("\n\n").trim();
  if (!userContent) {
    printHelp();
    process.exitCode = 1;
    return;
  }

  const requestedModel = opts.direct ? "dot-direct" : opts.model;
  let resolvedWorkspace = "";
  if (opts.workspace) {
    resolvedWorkspace = path.resolve(opts.workspace);
    let st = null;
    try {
      st = fs.statSync(resolvedWorkspace);
    } catch {
      st = null;
    }
    if (!st || !st.isDirectory()) {
      throw new Error(`Workspace directory does not exist: ${resolvedWorkspace}`);
    }
  }
  const resolved = resolveModelAndEffort(requestedModel, {
    forceEffort: opts.effort,
  });
  const effectiveMode = resolvedWorkspace ? "workspace" : resolved.mode;

  let quotaBefore = null;
  if (opts.verifyQuota) {
    quotaBefore = await readAccountRateLimits(authReader.getCredentials());
    if (!opts.quiet) {
      process.stderr.write(
        `[dot-astra] Quota BEFORE: 5h=${quotaBefore.primary.usedPercent}% | 7d=${quotaBefore.secondary.usedPercent}%\n`,
      );
    }
  }

  const t0 = Date.now();
  let output = null;

  if (!opts.inProcess) {
    output = await tryCallLocalServer(opts.serverUrl, {
      model: requestedModel,
      forceEffort: opts.effort,
      system: opts.system,
      userContent,
      workspaceDir: resolvedWorkspace,
      parallelAgents: opts.parallel,
      spoolMode: opts.spool,
      quiet: opts.quiet,
    });
  }

  if (!output) {
    if (!opts.quiet) {
      process.stderr.write(
        `[dot-astra] Running ${effectiveMode} turn (model=${resolved.backendModel}, effort=${resolved.effort}${opts.parallel > 1 ? `, parallel=${opts.parallel}` : ""})...\n`,
      );
    }
    const client = new DotZeroQuotaClient({
      authReader,
      ...(opts.spool ? { spoolMode: opts.spool } : {}),
    });
    const res = await client.executeTurn({
      backendModel: resolved.backendModel,
      effort: resolved.effort,
      mode: effectiveMode,
      workspaceDir: resolvedWorkspace,
      ...(opts.spool ? { spoolMode: opts.spool } : {}),
      ...(opts.parallel > 1
        ? { parallel: { agents: opts.parallel, workerModel: "gpt-6.2-sol", workerEffort: "high" } }
        : {}),
      systemInstructions: opts.system,
      turns: [{ role: "user", content: userContent }],
      onProgress: (p) => {
        if (!opts.quiet && p?.stage) {
          const detail = p.preview ? ` (${p.preview.replace(/\s+/g, " ")})` : "";
          process.stderr.write(`[dot-astra] stage=${p.stage}${detail}\n`);
        }
      },
    });
    output = {
      text: res.text,
      via: "direct_in_process",
      model: res.backendModel,
      effort: res.effort,
      workerMode: res.workerMode,
      source: res.source,
    };
  }

  const elapsedMs = Date.now() - t0;
  let quotaAfter = null;
  if (opts.verifyQuota) {
    await new Promise((r) => setTimeout(r, 2500));
    quotaAfter = await readAccountRateLimits(authReader.getCredentials());
    const d5h = quotaAfter.primary.usedPercentNumber - quotaBefore.primary.usedPercentNumber;
    const d7d = quotaAfter.secondary.usedPercentNumber - quotaBefore.secondary.usedPercentNumber;
    if (!opts.quiet) {
      process.stderr.write(
        `[dot-astra] Quota AFTER : 5h=${quotaAfter.primary.usedPercent}% (delta=${d5h >= 0 ? "+" : ""}${d5h}%) | 7d=${quotaAfter.secondary.usedPercent}% (delta=${d7d >= 0 ? "+" : ""}${d7d}%) | ${ (elapsedMs / 1000).toFixed(1) }s\n`,
      );
    }
  }

  if (opts.json) {
    console.log(
      JSON.stringify(
        {
          ...output,
          elapsedMs,
          ...(quotaBefore && quotaAfter ? { quotaBefore, quotaAfter } : {}),
        },
        null,
        2,
      ),
    );
  } else {
    process.stdout.write(output.text.endsWith("\n") ? output.text : `${output.text}\n`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli().catch((err) => {
    console.error(`[dot-astra] Error: ${err?.message || String(err)}`);
    process.exit(1);
  });
}
