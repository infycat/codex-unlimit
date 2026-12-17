#!/usr/bin/env node
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { DEFAULT_HOST, DEFAULT_PORT, startDotAstraServer } from "./lib/http-server.mjs";
import { DEFAULT_PUBLIC_MODEL } from "./lib/models.mjs";

export function rotateLogFileIfNeeded(logFilePath, maxBytes = 5 * 1024 * 1024, backupPath = `${logFilePath}.1`) {
  if (!logFilePath) return false;
  try {
    const st = fs.statSync(logFilePath);
    if (!st.isFile() || st.size < maxBytes) return false;
    try {
      if (fs.existsSync(backupPath)) fs.unlinkSync(backupPath);
    } catch {}
    fs.renameSync(logFilePath, backupPath);
    return true;
  } catch {
    return false;
  }
}

function redirectConsoleToLogFile(logFilePath) {
  rotateLogFileIfNeeded(logFilePath);
  let writeCount = 0;
  const writeLine = (prefix, args) => {
    if (++writeCount % 100 === 0) {
      rotateLogFileIfNeeded(logFilePath);
    }
    const line =
      `[${new Date().toISOString()}]${prefix ? ` ${prefix}` : ""} ` +
      args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" ") +
      "\n";
    try {
      fs.appendFileSync(logFilePath, line, "utf8");
    } catch {}
  };
  console.log = (...args) => writeLine("", args);
  console.error = (...args) => writeLine("[ERROR]", args);
  console.warn = (...args) => writeLine("[WARN]", args);
}

let crashGuardsInstalled = false;

function installServerCrashGuards() {
  if (crashGuardsInstalled) return;
  crashGuardsInstalled = true;
  process.on("uncaughtException", (err) => {
    console.error(
      `[dot-astra-api] Uncaught exception (daemon kept alive): ${err?.stack || err?.message || String(err)}`,
    );
  });
  process.on("unhandledRejection", (reason) => {
    const msg = reason instanceof Error ? reason.stack || reason.message : String(reason);
    console.error(`[dot-astra-api] Unhandled rejection (daemon kept alive): ${msg}`);
  });
}

export async function runServerCli(argv = process.argv.slice(2)) {
  let host = process.env.DOT_ASTRA_HOST || DEFAULT_HOST;
  let port = Number(process.env.DOT_ASTRA_PORT || DEFAULT_PORT);
  let logFile = "";

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-p" || arg === "--port") {
      if (i + 1 >= argv.length || argv[i + 1].startsWith("-")) {
        throw new Error(`Missing port number for ${arg}`);
      }
      port = Number(argv[++i]);
    } else if (arg.startsWith("--port=")) {
      const rawPort = arg.slice("--port=".length).trim();
      if (!rawPort) throw new Error("Missing port number for --port");
      port = Number(rawPort);
    } else if (arg === "--host") {
      if (i + 1 >= argv.length || argv[i + 1].startsWith("-")) {
        throw new Error("Missing host address for --host");
      }
      host = argv[++i];
    } else if (arg.startsWith("--host=")) {
      const rawHost = arg.slice("--host=".length).trim();
      if (!rawHost) throw new Error("Missing host address for --host");
      host = rawHost;
    } else if (arg === "--log-file") {
      if (i + 1 >= argv.length) {
        throw new Error("Missing path for --log-file");
      }
      logFile = argv[++i];
    } else if (arg.startsWith("--log-file=")) {
      logFile = arg.slice("--log-file=".length).trim();
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown server CLI flag: ${arg}`);
    }
  }

  if (logFile) {
    redirectConsoleToLogFile(logFile);
  }

  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid port: ${port}`);
  }

  const started = await startDotAstraServer({ host, port });
  installServerCrashGuards();
  const authStatus = started.authReader.getSafeStatus();

  console.log(`[dot-astra-api] Listening on ${started.url}`);
  console.log(`  Web Workbench   : ${started.url}/`);
  console.log(`  OpenAI Base URL : ${started.url}/v1`);
  console.log(`  Chat Completions: POST ${started.url}/v1/chat/completions`);
  console.log(`  Responses API   : POST ${started.url}/v1/responses`);
  console.log(`  Models List     : GET  ${started.url}/v1/models`);
  console.log(`  Quota Check     : GET  ${started.url}/v1/quota`);
  console.log(`  Health Check    : GET  ${started.url}/healthz`);
  console.log(
    `  Codex Auth      : ${authStatus.authenticated ? `ready (plan=${authStatus.planType || "unknown"}, expiresIn=${authStatus.expiresInSec}s)` : `NOT READY (${authStatus.message})`}`,
  );
  console.log(`  Primary Model   : ${DEFAULT_PUBLIC_MODEL} (0% 5h/7d quota Dot subagent channel)`);

  const shutdown = async (sig) => {
    console.log(`\n[dot-astra-api] Received ${sig}, shutting down...`);
    await started.close();
    process.exit(0);
  };
  process.once("SIGINT", () => void shutdown("SIGINT"));
  process.once("SIGTERM", () => void shutdown("SIGTERM"));

  return started;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runServerCli().catch((err) => {
    console.error(`[dot-astra-api] Fatal startup error: ${err?.message || String(err)}`);
    process.exit(1);
  });
}
