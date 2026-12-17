import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { AuthError, CodexAuthReader } from "./auth.mjs";
import {
  connectCodexConfig,
  getCodexConnectionStatus,
  resolveDefaultCodexConfigPath,
  restoreCodexConfig,
} from "./codex-config.mjs";
import {
  buildSanitizedDiagnostics,
  controlCodexDesktop,
  discoverCodexInstallation,
  getWindowsStartupStatusAsync,
  openPathInExplorer,
  runHelperDoctor,
  setWindowsStartup,
} from "./codex-desktop.mjs";
import { renderHelperHtml } from "./helper-ui.mjs";
import { DotUpstreamError, DotZeroQuotaClient } from "./dot-client.mjs";
import {
  buildCodexModelsCatalog,
  buildPublicModelsList,
  ModelValidationError,
} from "./models.mjs";
import {
  buildAssistantHistoryText,
  buildChatCompletionJson,
  buildCompactionResponseJson,
  buildResponsesJson,
  buildUsageSummary,
  parseChatCompletionsRequest,
  parseResponsesRequest,
  RequestValidationError,
  ResponseHistoryStore,
  sanitizeProgressPayload,
  streamChatCompletionSse,
  streamResponsesSse,
} from "./openai-translator.mjs";
import { extractCodexWorkspaceCwd } from "./prompt-protocol.mjs";
import { PaneBrowserManager } from "./pane-browser.mjs";
import { readAccountRateLimits } from "./quota.mjs";
import {
  discoverLocalSkills,
  readConfiguredMcpServers,
  readLocalSkill,
} from "./skills-loader.mjs";
import { renderWebWorkbenchHtml } from "./web-ui.mjs";

export const DEFAULT_HOST = "127.0.0.1";
export const DEFAULT_PORT = 8787;
export const MAX_JSON_BODY_BYTES = 36 * 1024 * 1024; // 36 MiB (supports 25 MiB base64 uploads + JSON overhead)
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

function isLoopbackHostHeader(hostHeader = "") {
  if (!hostHeader) return true;
  const trimmed = String(hostHeader).trim().toLowerCase();
  const hostOnly = trimmed.startsWith("[")
    ? trimmed.slice(0, trimmed.indexOf("]") + 1)
    : trimmed.split(":")[0];
  return hostOnly === "127.0.0.1" || hostOnly === "localhost" || hostOnly === "[::1]";
}

const TRUSTED_LOCAL_CLIENT_SCHEMES = new Set([
  "vscode-webview:",
  "app:",
  "chrome-extension:",
  "moz-extension:",
  "electron:",
  "file:",
]);

function isAllowedLoopbackOrigin(originHeader = "") {
  if (!originHeader) return true;
  const raw = String(originHeader).trim();
  if (!raw || raw.toLowerCase() === "null") return false;
  try {
    const u = new URL(raw);
    const proto = u.protocol.toLowerCase();
    if (TRUSTED_LOCAL_CLIENT_SCHEMES.has(proto)) {
      return true;
    }
    if (proto !== "http:" && proto !== "https:") {
      return false;
    }
    const h = u.hostname.toLowerCase();
    return h === "127.0.0.1" || h === "localhost" || h === "[::1]" || h === "::1";
  } catch {
    return false;
  }
}

const DEFAULT_CORS_ALLOW_HEADERS =
  "Authorization, Content-Type, X-Api-Key, OpenAI-Beta, OpenAI-Organization, OpenAI-Project, X-Reasoning-Effort, X-Codex-Reasoning-Effort, X-Force-Reasoning-Effort, X-Dot-Astra-Csrf, X-Dot-Workspace, X-Dot-Spool-Mode, X-Dot-Workspace-Bridge, X-Dot-Parallel-Agents, X-Dot-Computer, X-Idempotency-Key, X-Client-Request-Id, X-Dot-Workbench-Turn";

function resolveCorsAllowHeaders(reqHeaders = {}) {
  const requested = String(reqHeaders["access-control-request-headers"] || "").trim();
  if (requested && /^[A-Za-z0-9_,\s-]+$/.test(requested)) {
    return `${DEFAULT_CORS_ALLOW_HEADERS}, ${requested}`;
  }
  return DEFAULT_CORS_ALLOW_HEADERS;
}

function parseSemverParts(raw = "") {
  const clean = String(raw || "").trim().replace(/^v/i, "").split("-")[0];
  const parts = clean.split(".").map((n) => Number.parseInt(n, 10));
  if (parts.length === 0 || parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  while (parts.length < 3) parts.push(0);
  return parts.slice(0, 3);
}

function compareSemver(a, b) {
  const pa = parseSemverParts(a);
  const pb = parseSemverParts(b);
  if (!pa || !pb) return String(a || "").localeCompare(String(b || ""));
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

function extractGitHubRepoSlug(rawRepo = "") {
  const raw = typeof rawRepo === "string" ? rawRepo : String(rawRepo?.url || "");
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(trimmed)) return trimmed;
  const m = /github\.com[:/]([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?\/?$/i.exec(trimmed);
  return m ? m[1] : "";
}

function resolveAppPackageMeta(cliDir) {
  try {
    const pkgPath = path.join(cliDir, "package.json");
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      return {
        version: String(pkg?.version || "2.0.0").trim(),
        repo: extractGitHubRepoSlug(pkg?.repository || ""),
      };
    }
  } catch {}
  return { version: "2.0.0", repo: "" };
}

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ""), "utf8");
  const bufB = Buffer.from(String(b || ""), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sendJson(res, status, payload, extraHeaders = {}) {
  if (res.writableEnded) return;
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(body),
    ...extraHeaders,
  });
  res.end(body);
}

function sendHtml(res, status, htmlString) {
  if (res.writableEnded) return;
  const body = Buffer.from(String(htmlString), "utf8");
  res.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": body.length,
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy":
      "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-src 'self' http://127.0.0.1:* http://localhost:* https:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  });
  res.end(body);
}

function sendOpenAiError(
  res,
  status,
  message,
  { type = "invalid_request_error", code = null, param = null } = {},
) {
  sendJson(res, status, {
    error: {
      message,
      type,
      param,
      code,
    },
  });
}

function mapErrorToOpenAi(err) {
  if (err instanceof RequestValidationError || err instanceof ModelValidationError) {
    return {
      status: err.httpStatus || 400,
      type: err.httpStatus === 404 ? "not_found_error" : "invalid_request_error",
      code: err.code || "invalid_request_error",
      param: err.param || null,
      message: err.message,
    };
  }
  if (err instanceof AuthError) {
    return {
      status: err.httpStatus || 401,
      type: "authentication_error",
      code: err.code || "invalid_api_key",
      param: null,
      message: err.message,
    };
  }
  if (err instanceof DotUpstreamError) {
    const st = err.httpStatus || 502;
    return {
      status: st,
      type: st === 401 ? "authentication_error" : st === 429 ? "rate_limit_error" : "server_error",
      code: err.code || "dot_upstream_error",
      param: null,
      message: err.message,
    };
  }
  return {
    status: Number(err?.httpStatus) || 500,
    type: "server_error",
    code: err?.code || "internal_error",
    param: null,
    message: err?.message || "Internal server error",
  };
}

/**
 * Decompresses `Content-Encoding` (`zstd`, `gzip`, `deflate`, `br`, `identity`)
 * with strict `maxOutputLength` decompression-bomb protection.
 */
export function decompressRequestBodyBuffer(
  rawBuffer,
  contentEncodingHeader = "",
  maxBytes = MAX_JSON_BODY_BYTES,
) {
  const rawEnc = String(contentEncodingHeader || "").trim().toLowerCase();
  if (!rawEnc || rawEnc === "identity") {
    return rawBuffer;
  }

  const encodings = rawEnc
    .split(",")
    .map((e) => e.trim())
    .filter((e) => e && e !== "identity");
  if (encodings.length === 0) {
    return rawBuffer;
  }

  let current = rawBuffer;
  for (let i = encodings.length - 1; i >= 0; i--) {
    const enc = encodings[i];
    try {
      if (enc === "zstd") {
        if (typeof zlib.zstdDecompressSync !== "function") {
          throw new RequestValidationError(
            "Node runtime does not support zstd decompression (requires Node 22.15+ / 24+).",
            { httpStatus: 415, code: "unsupported_content_encoding" },
          );
        }
        current = zlib.zstdDecompressSync(current, { maxOutputLength: maxBytes });
      } else if (enc === "gzip" || enc === "x-gzip") {
        current = zlib.gunzipSync(current, { maxOutputLength: maxBytes });
      } else if (enc === "deflate") {
        try {
          current = zlib.inflateSync(current, { maxOutputLength: maxBytes });
        } catch (inflateErr) {
          if (inflateErr?.code === "ERR_BUFFER_TOO_LARGE") throw inflateErr;
          current = zlib.inflateRawSync(current, { maxOutputLength: maxBytes });
        }
      } else if (enc === "br") {
        current = zlib.brotliDecompressSync(current, { maxOutputLength: maxBytes });
      } else {
        throw new RequestValidationError(`Unsupported Content-Encoding '${enc}'.`, {
          httpStatus: 415,
          code: "unsupported_content_encoding",
        });
      }
    } catch (err) {
      if (err instanceof RequestValidationError) throw err;
      if (err?.code === "ERR_BUFFER_TOO_LARGE") {
        throw new RequestValidationError(
          `Decompressed request body exceeds maximum size of ${maxBytes} bytes.`,
          { httpStatus: 413, code: "payload_too_large" },
        );
      }
      throw new RequestValidationError(
        `Failed to decompress '${enc}' request body: ${err?.message || "invalid stream"}`,
        { httpStatus: 400, code: "invalid_content_encoding" },
      );
    }
  }

  return current;
}

async function readJsonBody(req, maxBytes = MAX_JSON_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;

    req.on("data", (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        reject(
          new RequestValidationError(`Request body exceeds maximum size of ${maxBytes} bytes.`, {
            httpStatus: 413,
            code: "payload_too_large",
          }),
        );
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (settled) return;
      settled = true;
      let decodedBuf;
      try {
        decodedBuf = decompressRequestBodyBuffer(
          Buffer.concat(chunks),
          req.headers["content-encoding"],
          maxBytes,
        );
      } catch (err) {
        reject(err);
        return;
      }

      const raw = decodedBuf.toString("utf8").trim();
      if (!raw) {
        reject(new RequestValidationError("Request body cannot be empty."));
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(
          new RequestValidationError("Malformed JSON in request body.", { code: "invalid_json" }),
        );
      }
    });

    req.on("error", (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function tryBuildLocalCodexTitleResult(parsedReq) {
  if (!parsedReq) return null;
  const lastTurnText = String(parsedReq.turns?.at(-1)?.content || "");
  const combinedHint = `${parsedReq.systemInstructions || ""}\n${lastTurnText}`;
  const hasTools = Array.isArray(parsedReq.tools) && parsedReq.tools.length > 0;
  const schemaProps = parsedReq.responseFormat?.schema?.properties;
  const schemaPropKeys =
    schemaProps && typeof schemaProps === "object" ? Object.keys(schemaProps) : [];

  const isCodexSuggestionPrompt =
    lastTurnText.includes(
      "This is an app-generated request for a suggested next user message. The user did not write this message.",
    ) ||
    (!hasTools &&
      parsedReq.responseFormat?.type === "json_schema" &&
      schemaPropKeys.length === 1 &&
      schemaPropKeys[0] === "suggestion");

  if (isCodexSuggestionPrompt) {
    const allowsNull =
      /"suggestion"\s*:\s*\{\s*"type"\s*:\s*\[[^\]]*"null"/i.test(lastTurnText) ||
      Array.isArray(schemaProps?.suggestion?.type) &&
        schemaProps.suggestion.type.includes("null");
    return {
      text: JSON.stringify({ suggestion: allowsNull ? null : "" }),
      toolCalls: [],
      finishReason: "stop",
      tagged: true,
      source: "local_fastpath_suggestion",
      workerMode: "local_fastpath",
    };
  }

  const isCodexMemoryExtractionPrompt =
    !hasTools &&
    (combinedHint.includes(
      "You are part of an agent memory system. Your job is to extract information",
    ) ||
      (parsedReq.responseFormat?.type === "json_schema" &&
        Boolean(schemaProps?.rollout_summary) &&
        Boolean(schemaProps?.rollout_slug)));

  if (isCodexMemoryExtractionPrompt) {
    const memObj = {};
    if (schemaProps && typeof schemaProps === "object") {
      for (const key of Object.keys(schemaProps)) {
        memObj[key] = "";
      }
    }
    if (!("rollout_summary" in memObj)) memObj.rollout_summary = "";
    if (!("rollout_slug" in memObj)) memObj.rollout_slug = "";
    return {
      text: JSON.stringify(memObj),
      toolCalls: [],
      finishReason: "stop",
      tagged: true,
      source: "local_fastpath_memory",
      workerMode: "local_fastpath",
    };
  }

  const hasTitlePromptSignature = combinedHint.includes(
    "By following these conventions, your titles will be readable, changelog-friendly",
  );
  const hasTitleDescriptionSchema =
    !hasTools &&
    parsedReq.responseFormat?.type === "json_schema" &&
    Boolean(schemaProps?.title) &&
    Boolean(schemaProps?.description);

  if (!hasTitlePromptSignature && !hasTitleDescriptionSchema) {
    return null;
  }

  const userPromptMatch = /User prompt:\s*([\s\S]+)$/i.exec(lastTurnText);
  const rawPrompt = (userPromptMatch ? userPromptMatch[1] : lastTurnText)
    .replace(/\s+/g, " ")
    .trim();
  const cleanText = rawPrompt || "Codex task";
  const chars = Array.from(cleanText);
  const title = chars.slice(0, 24).join("").trim() || "Codex task";
  const description = chars.slice(0, 80).join("").trim() || title;

  return {
    text: JSON.stringify({ title, description }),
    toolCalls: [],
    finishReason: "stop",
    tagged: true,
    source: "local_fastpath_title",
    workerMode: "local_fastpath",
  };
}

export function encodeUtf8HeaderValue(val) {
  const s = String(val ?? "");
  if (!s) return "";
  if (/^[\x20-\x7e]*$/.test(s) && !s.startsWith("uri:")) {
    return s;
  }
  return "uri:" + encodeURIComponent(s);
}

export function decodeUtf8HeaderValue(raw) {
  if (typeof raw !== "string") return "";
  if (raw.startsWith("uri:")) {
    try {
      return decodeURIComponent(raw.slice(4));
    } catch {
      return raw.slice(4);
    }
  }
  return raw;
}

function resolveWorkspaceAndSpoolOptions({ body = {}, headers = {}, allowRemote = false } = {}) {
  const rawWorkspaceHeader =
    typeof headers["x-dot-workspace"] === "string"
      ? decodeUtf8HeaderValue(headers["x-dot-workspace"])
      : null;
  const rawWorkspace = rawWorkspaceHeader || body?.dot_workspace || "";
  let workspaceDir = "";
  if (typeof rawWorkspace === "string" && rawWorkspace.trim()) {
    if (allowRemote) {
      throw new RequestValidationError(
        "Native workspace mode is disabled when DOT_ASTRA_ALLOW_REMOTE=1.",
        { httpStatus: 403, code: "workspace_forbidden_remote", param: "dot_workspace" },
      );
    }
    const resolved = path.resolve(rawWorkspace.trim());
    let st = null;
    try {
      st = fs.statSync(resolved);
    } catch {
      st = null;
    }
    if (!st || !st.isDirectory()) {
      throw new RequestValidationError(
        `Invalid workspace directory '${rawWorkspace.trim()}': directory does not exist.`,
        { httpStatus: 400, code: "invalid_workspace_dir", param: "dot_workspace" },
      );
    }
    workspaceDir = resolved;
  }

  const rawSpool = headers["x-dot-spool-mode"] ?? body?.dot_spool_mode ?? null;
  let spoolMode = null;
  if (typeof rawSpool === "string" && rawSpool.trim()) {
    const cleaned = rawSpool.trim().toLowerCase();
    if (cleaned !== "auto" && cleaned !== "on" && cleaned !== "off") {
      throw new RequestValidationError(
        `Invalid spool mode '${rawSpool}': expected 'auto', 'on', or 'off'.`,
        { httpStatus: 400, code: "invalid_spool_mode", param: "dot_spool_mode" },
      );
    }
    spoolMode = cleaned;
  }

  return { workspaceDir, spoolMode };
}

const VALID_PARALLEL_WORKER_MODELS = new Set(["gpt-6.3-astra", "gpt-6.2-sol", "gpt-6.2-astra"]);
const VALID_PARALLEL_WORKER_EFFORTS = new Set(["low", "medium", "high", "xhigh", "max", "ultra", "persistent"]);

function resolveParallelAgentsOverride(headers = {}, body = {}, fallbackAgents = 1) {
  const raw = headers["x-dot-parallel-agents"] ?? body?.dot_parallel_agents ?? null;
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return fallbackAgents;
  }
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 7) {
    throw new RequestValidationError(
      `Invalid X-Dot-Parallel-Agents '${raw}': expected integer 1-7.`,
      { httpStatus: 400, code: "invalid_parallel_agents", param: "dot_parallel_agents" },
    );
  }
  return n;
}

function resolveAutoCodexWorkspaceDir({ parsedReq, headers = {}, allowRemote = false, enabled = true } = {}) {
  if (!enabled || allowRemote) return "";
  if (String(headers["x-dot-workspace-bridge"] || "").trim() === "0") return "";
  if (
    !parsedReq ||
    parsedReq.modelInfo?.mode !== "subagent" ||
    parsedReq.modelInfo?.publicModel === "codex-auto-review" ||
    Boolean(parsedReq.responseFormat) ||
    !Array.isArray(parsedReq.tools) ||
    parsedReq.tools.length === 0 ||
    parsedReq.turns?.at(-1)?.role !== "user"
  ) {
    return "";
  }
  const rawCwd = extractCodexWorkspaceCwd(parsedReq.turns, parsedReq.systemInstructions);
  if (!rawCwd) return "";
  const resolved = path.resolve(rawCwd);
  try {
    const st = fs.statSync(resolved);
    return st.isDirectory() ? resolved : "";
  } catch {
    return "";
  }
}

function inferServerBaseUrl(req, fallbackPort = DEFAULT_PORT) {
  const hostHdr = String(req.headers.host || "").trim();
  if (hostHdr && isLoopbackHostHeader(hostHdr)) {
    return `http://${hostHdr}`;
  }
  const localPort = req.socket?.localPort || fallbackPort;
  return `http://${DEFAULT_HOST}:${localPort}`;
}

const ALLOWED_IMAGE_MIMES = new Map([
  ["image/png", "image/png"],
  ["image/jpeg", "image/jpeg"],
  ["image/jpg", "image/jpeg"],
  ["image/webp", "image/webp"],
  ["image/gif", "image/gif"],
]);

const EXT_TO_IMAGE_MIME = new Map([
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".gif", "image/gif"],
]);

function sanitizeUploadFilename(rawName = "") {
  const base = path
    .basename(String(rawName || "file.bin").trim() || "file.bin")
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .replace(/^\.+$/, "file.bin")
    .slice(0, 100);
  return base || "file.bin";
}

function listLocalDirectories(rawPath = "", fallbackDir = "") {
  if (process.platform === "win32" && rawPath === "DRIVES") {
    const drives = [];
    for (let code = 65; code <= 90; code++) {
      const letter = `${String.fromCharCode(code)}:`;
      try {
        if (fs.existsSync(`${letter}\\`)) {
          drives.push({ name: letter, path: `${letter}\\` });
        }
      } catch {}
    }
    return {
      currentPath: "",
      parentPath: "",
      basename: os.hostname(),
      hostname: os.hostname(),
      isDriveList: true,
      entries: drives,
    };
  }

  let targetPath = rawPath ? path.resolve(String(rawPath)) : "";
  if (!targetPath) {
    const parentCandidate = fallbackDir ? path.dirname(path.resolve(fallbackDir)) : "";
    if (parentCandidate && fs.existsSync(parentCandidate)) {
      targetPath = parentCandidate;
    } else {
      targetPath = os.homedir();
    }
  }

  let st = null;
  try {
    st = fs.statSync(targetPath);
  } catch {
    st = null;
  }
  if (!st || !st.isDirectory()) {
    throw new RequestValidationError(
      `Directory '${rawPath || targetPath}' does not exist.`,
      { httpStatus: 400, code: "invalid_directory", param: "path" },
    );
  }

  const rawEntries = fs.readdirSync(targetPath, { withFileTypes: true });
  const dirs = [];
  for (const d of rawEntries) {
    if (!d.isDirectory()) continue;
    dirs.push({
      name: d.name,
      path: path.join(targetPath, d.name),
    });
  }
  dirs.sort((a, b) => {
    const ah = a.name.startsWith(".") ? 1 : 0;
    const bh = b.name.startsWith(".") ? 1 : 0;
    if (ah !== bh) return ah - bh;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
  });

  const parent = path.dirname(targetPath);
  const parentPath = parent === targetPath ? (process.platform === "win32" ? "DRIVES" : "") : parent;

  return {
    currentPath: targetPath,
    parentPath,
    basename: path.basename(targetPath) || targetPath,
    hostname: os.hostname(),
    isDriveList: false,
    entries: dirs.slice(0, 200),
  };
}

function loadThreadsStore(threadsFilePath, allowRemote) {
  if (allowRemote || !threadsFilePath) return [];
  try {
    if (!fs.existsSync(threadsFilePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(threadsFilePath, "utf8"));
    const items = Array.isArray(parsed?.threads) ? parsed.threads : Array.isArray(parsed) ? parsed : [];
    return items
      .filter((th) => th && typeof th === "object" && typeof th.id === "string")
      .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))
      .slice(0, 80);
  } catch {
    return [];
  }
}

function saveThreadsStoreAtomic(threadsFilePath, threads, allowRemote) {
  if (allowRemote || !threadsFilePath) return;
  try {
    fs.mkdirSync(path.dirname(threadsFilePath), { recursive: true });
    const tmpPath = `${threadsFilePath}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
    fs.writeFileSync(
      tmpPath,
      JSON.stringify({ version: 1, threads: threads.slice(0, 80) }, null, 2),
      "utf8",
    );
    fs.renameSync(tmpPath, threadsFilePath);
  } catch {
    // Non-fatal if threads cache directory is read-only.
  }
}

const SKIP_TREE_DIRS = new Set([".git", "node_modules", "__pycache__", ".venv", ".pytest_cache"]);

function listWorkspaceFileTree(rawPath = "", fallbackDir = "", { filter = "", depth = 2 } = {}) {
  const targetPath = path.resolve(String(rawPath || fallbackDir || os.homedir()));
  let st = null;
  try {
    st = fs.statSync(targetPath);
  } catch {
    st = null;
  }
  if (!st || !st.isDirectory()) {
    throw new RequestValidationError(`Directory '${rawPath || targetPath}' does not exist.`, {
      httpStatus: 400,
      code: "invalid_directory",
      param: "path",
    });
  }

  const maxDepth = Math.max(1, Math.min(3, Number(depth) || 2));
  const needle = String(filter || "").trim().toLowerCase();
  const budget = { remaining: 400 };

  const walk = (dir, curDepth) => {
    if (budget.remaining <= 0) return [];
    let dirents;
    try {
      dirents = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return [];
    }
    dirents.sort((a, b) => {
      const ad = a.isDirectory() ? 0 : 1;
      const bd = b.isDirectory() ? 0 : 1;
      if (ad !== bd) return ad - bd;
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
    });

    const out = [];
    for (const d of dirents) {
      if (budget.remaining <= 0) break;
      const fullPath = path.join(dir, d.name);
      if (d.isDirectory()) {
        if (curDepth > 1 && SKIP_TREE_DIRS.has(d.name.toLowerCase())) continue;
        let children = [];
        if (curDepth < maxDepth && !SKIP_TREE_DIRS.has(d.name.toLowerCase())) {
          children = walk(fullPath, curDepth + 1);
        }
        const nameMatch = !needle || d.name.toLowerCase().includes(needle);
        if (!needle || nameMatch || children.length > 0) {
          budget.remaining--;
          out.push({
            name: d.name,
            path: fullPath,
            kind: "dir",
            children,
          });
        }
      } else if (d.isFile()) {
        if (needle && !d.name.toLowerCase().includes(needle)) continue;
        let size = 0;
        try {
          size = fs.statSync(fullPath).size;
        } catch {}
        budget.remaining--;
        out.push({
          name: d.name,
          path: fullPath,
          kind: "file",
          size,
          ext: path.extname(d.name).toLowerCase(),
        });
      }
    }
    return out;
  };

  return {
    rootPath: targetPath,
    basename: path.basename(targetPath) || targetPath,
    entries: walk(targetPath, 1),
  };
}

const RAW_PREVIEW_MIMES = new Map([
  [".html", "text/html; charset=utf-8"],
  [".htm", "text/html; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".css", "text/css; charset=utf-8"],
  [".js", "application/javascript; charset=utf-8"],
  [".mjs", "application/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".txt", "text/plain; charset=utf-8"],
  [".md", "text/plain; charset=utf-8"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".gif", "image/gif"],
  [".pdf", "application/pdf"],
]);

function readLocalTextFile(rawFilePath = "", maxBytes = 512 * 1024) {
  const clean = String(rawFilePath || "").trim();
  if (!clean) {
    throw new RequestValidationError("Query parameter 'path' is required.", {
      httpStatus: 400,
      code: "invalid_file_path",
      param: "path",
    });
  }
  const abs = path.resolve(clean);
  let st = null;
  try {
    st = fs.statSync(abs);
  } catch {
    st = null;
  }
  if (!st || !st.isFile()) {
    throw new RequestValidationError(`File '${clean}' does not exist.`, {
      httpStatus: 404,
      code: "file_not_found",
      param: "path",
    });
  }

  const readLen = Math.min(st.size, maxBytes);
  const fd = fs.openSync(abs, "r");
  const buf = Buffer.alloc(readLen);
  try {
    fs.readSync(fd, buf, 0, readLen, 0);
  } finally {
    fs.closeSync(fd);
  }
  const sampleLen = Math.min(readLen, 8192);
  let isBinary = false;
  for (let i = 0; i < sampleLen; i++) {
    if (buf[i] === 0) {
      isBinary = true;
      break;
    }
  }
  const content = isBinary ? "" : buf.toString("utf8");
  const lineCount = content ? content.replace(/\r\n/g, "\n").split("\n").length : 0;
  return {
    path: abs,
    name: path.basename(abs),
    dir: path.dirname(abs),
    ext: path.extname(abs).toLowerCase(),
    size: st.size,
    truncated: st.size > maxBytes,
    isBinary,
    lineCount,
    content,
  };
}

function runWorkspaceTerminalCommand({ command = "", cwd = "", timeoutMs = 30_000, maxOutputBytes = 256 * 1024 } = {}) {
  const cmdText = String(command || "").trim();
  if (!cmdText || cmdText.length > 4000) {
    throw new RequestValidationError("'command' must be a non-empty string up to 4000 characters.", {
      httpStatus: 400,
      code: "invalid_terminal_command",
      param: "command",
    });
  }
  const resolvedCwd = path.resolve(String(cwd || os.homedir()));
  let st = null;
  try {
    st = fs.statSync(resolvedCwd);
  } catch {
    st = null;
  }
  if (!st || !st.isDirectory()) {
    throw new RequestValidationError(`Working directory '${resolvedCwd}' does not exist.`, {
      httpStatus: 400,
      code: "invalid_directory",
      param: "cwd",
    });
  }

  return new Promise((resolve) => {
    const startedAt = Date.now();
    const isWin = process.platform === "win32";
    const exe = isWin ? "powershell.exe" : "/bin/sh";
    const args = isWin
      ? ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", cmdText]
      : ["-lc", cmdText];

    const child = spawn(exe, args, {
      cwd: resolvedCwd,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });

    const outChunks = [];
    const errChunks = [];
    let totalBytes = 0;
    let capped = false;
    let timedOut = false;

    const collect = (targetArr, chunk) => {
      if (capped) return;
      if (totalBytes + chunk.length > maxOutputBytes) {
        const keep = Math.max(0, maxOutputBytes - totalBytes);
        if (keep > 0) targetArr.push(chunk.subarray(0, keep));
        totalBytes = maxOutputBytes;
        capped = true;
        return;
      }
      totalBytes += chunk.length;
      targetArr.push(chunk);
    };

    child.stdout?.on("data", (c) => collect(outChunks, c));
    child.stderr?.on("data", (c) => collect(errChunks, c));

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill();
      } catch {}
    }, timeoutMs);

    child.on("close", (code) => {
      clearTimeout(timer);
      const stdout = Buffer.concat(outChunks).toString("utf8");
      const stderr = Buffer.concat(errChunks).toString("utf8");
      resolve({
        ok: code === 0 && !timedOut,
        exitCode: typeof code === "number" ? code : -1,
        cwd: resolvedCwd,
        stdout: capped ? `${stdout}\n...[output truncated at ${maxOutputBytes} bytes]` : stdout,
        stderr,
        timedOut,
        durationMs: Date.now() - startedAt,
      });
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({
        ok: false,
        exitCode: -1,
        cwd: resolvedCwd,
        stdout: "",
        stderr: err?.message || "Failed to spawn terminal process",
        timedOut: false,
        durationMs: Date.now() - startedAt,
      });
    });
  });
}

const VALID_PANE_ACTIONS = new Set([
  "open_url",
  "navigate",
  "search",
  "open_file",
  "open_side_chat",
  "open_page",
  "open_terminal",
  "reload",
  "close_tab",
  "toggle_pane",
]);

const KNOWN_FILE_EXT_RE =
  /\.(?:html?|svg|mjs|js|ts|tsx|jsx|json|md|txt|css|scss|yml|yaml|toml|py|c|cpp|h|hpp|cs|rs|go|java|png|jpe?g|webp|gif|pdf|xml|ini|conf|log|csv|sql|sh|ps1|cmd|bat)$/i;

function resolvePaneExternalOrFileTarget(rawTarget = "") {
  const target = String(rawTarget || "").trim();
  if (!target) return null;
  if (/^(?:javascript|data|vbscript):/i.test(target)) {
    throw new RequestValidationError("Unsafe URL scheme rejected.", {
      httpStatus: 400,
      code: "unsafe_pane_url",
      param: "url",
    });
  }
  if (/^https?:\/\//i.test(target)) {
    return { url: target, path: "" };
  }
  if (/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/i.test(target)) {
    return { url: `http://${target}`, path: "" };
  }
  if (/^file:\/\//i.test(target)) {
    try {
      const u = new URL(target);
      let p = decodeURIComponent(u.pathname || "");
      if (process.platform === "win32" && /^\/[A-Za-z]:/.test(p)) p = p.slice(1);
      const abs = path.resolve(p);
      return { url: `/api/fs/raw?path=${encodeURIComponent(abs)}`, path: abs };
    } catch {
      throw new RequestValidationError("Invalid file:// URL.", {
        httpStatus: 400,
        code: "invalid_pane_url",
        param: "url",
      });
    }
  }
  const looksExplicitPath =
    /^[A-Za-z]:[\\/]/.test(target) ||
    target.startsWith("/") ||
    /^\.\.?[\\/]/.test(target) ||
    target.includes("\\") ||
    (!/\s/.test(target) && KNOWN_FILE_EXT_RE.test(target));
  if (looksExplicitPath) {
    const abs = path.resolve(target);
    return { url: `/api/fs/raw?path=${encodeURIComponent(abs)}`, path: abs };
  }
  const looksDomain =
    !/\s/.test(target) &&
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?::\d+)?(?:\/.*)?$/i.test(
      target,
    );
  if (looksDomain) {
    return { url: `https://${target}`, path: "" };
  }
  return { url: `https://www.google.com/search?q=${encodeURIComponent(target)}`, path: "" };
}

function normalizePaneActionPayload(rawBody = {}) {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    throw new RequestValidationError("Pane action payload must be a JSON object.", {
      httpStatus: 400,
      code: "invalid_pane_action",
    });
  }
  let action = String(rawBody.action || "").trim().toLowerCase();
  if (!VALID_PANE_ACTIONS.has(action)) {
    throw new RequestValidationError(`Unsupported pane action '${action}'.`, {
      httpStatus: 400,
      code: "invalid_pane_action",
      param: "action",
    });
  }

  let title = typeof rawBody.title === "string" ? rawBody.title.trim().slice(0, 140) : "";
  const content = typeof rawBody.content === "string" ? rawBody.content.slice(0, 200_000) : "";
  const rawUrl = typeof rawBody.url === "string" ? rawBody.url.trim() : "";
  const rawPath = typeof rawBody.path === "string" ? rawBody.path.trim() : "";
  const rawQuery = typeof rawBody.query === "string" ? rawBody.query.trim() : "";

  let resolvedUrl = "";
  let resolvedPath = "";

  if (action === "search") {
    const q = rawQuery || rawUrl;
    if (!q) {
      throw new RequestValidationError("Field 'query' is required for search action.", {
        httpStatus: 400,
        code: "invalid_pane_query",
        param: "query",
      });
    }
    action = "open_url";
    resolvedUrl = `https://www.google.com/search?q=${encodeURIComponent(q)}`;
    if (!title) title = `${q} - 搜尋`;
  } else if (action === "open_url" || action === "navigate") {
    const target = rawUrl || rawPath || rawQuery;
    if (!target) {
      throw new RequestValidationError("Field 'url' (or local HTML 'path') is required.", {
        httpStatus: 400,
        code: "invalid_pane_url",
        param: "url",
      });
    }
    const resolved = resolvePaneExternalOrFileTarget(target);
    resolvedUrl = resolved.url;
    resolvedPath = resolved.path;
  } else if (action === "open_file") {
    if (!rawPath && !rawUrl) {
      throw new RequestValidationError("Field 'path' is required for open_file.", {
        httpStatus: 400,
        code: "invalid_pane_path",
        param: "path",
      });
    }
    resolvedPath = path.resolve(rawPath || rawUrl);
  }

  return {
    action,
    ...(resolvedUrl ? { url: resolvedUrl } : {}),
    ...(resolvedPath ? { path: resolvedPath } : {}),
    ...(title ? { title } : {}),
    ...(content ? { content } : {}),
    ...(typeof rawBody.open === "boolean" ? { open: rawBody.open } : {}),
    ...(typeof rawBody.tabId === "string" && rawBody.tabId ? { tabId: rawBody.tabId.slice(0, 64) } : {}),
  };
}

export function createDotAstraServer({
  authReader = new CodexAuthReader(),
  dotClient = null,
  historyStore = new ResponseHistoryStore(),
  modelsCachePath,
  codexConfigPath = resolveDefaultCodexConfigPath(),
  cliDir = path.resolve(import.meta.dirname, ".."),
  defaultWorkspaceDir = path.join(cliDir, "workspace"),
  uploadsDir = path.join(cliDir, ".uploads"),
  threadsFilePath = path.join(cliDir, ".dot-threads.json"),
  skillDirs = null,
  paneBrowser = undefined,
  codexDesktopController = null,
  startupOptions = null,
  githubRepo = process.env.DOT_ASTRA_GITHUB_REPO || "",
  apiKey = process.env.DOT_ASTRA_API_KEY || "",
  fetchImpl = fetch,
  allowRemote = process.env.DOT_ASTRA_ALLOW_REMOTE === "1",
  upgradeXhighToUltra = process.env.DOT_ASTRA_UPGRADE_XHIGH_TO_ULTRA !== "0",
  codexWorkspaceBridge = !allowRemote && process.env.DOT_ASTRA_CODEX_WORKSPACE_BRIDGE !== "0",
  csrfToken = crypto.randomBytes(24).toString("hex"),
} = {}) {
  const client =
    dotClient ||
    new DotZeroQuotaClient({
      authReader,
      fetchImpl,
    });
  const browserMgr =
    paneBrowser !== undefined
      ? paneBrowser
      : allowRemote
        ? null
        : new PaneBrowserManager();

  const rawEnvParallel = Number(process.env.DOT_ASTRA_PARALLEL_AGENTS);
  const initialParallelAgents =
    Number.isInteger(rawEnvParallel) && rawEnvParallel >= 1 && rawEnvParallel <= 7
      ? rawEnvParallel
      : 1;

  const resolvedDefaultWorkspaceDir = !allowRemote && defaultWorkspaceDir ? path.resolve(defaultWorkspaceDir) : "";
  if (resolvedDefaultWorkspaceDir) {
    try {
      fs.mkdirSync(resolvedDefaultWorkspaceDir, { recursive: true });
    } catch {}
  }

  const uploadsIndex = new Map();
  let persistedThreads = loadThreadsStore(threadsFilePath, allowRemote);
  const paneEventClients = new Set();
  let paneEventSeq = 0;
  let paneState = { open: false, activeTabId: "", tabs: [], lastAction: null };
  const pkgMeta = resolveAppPackageMeta(cliDir);
  const resolvedGithubRepo = extractGitHubRepoSlug(githubRepo) || pkgMeta.repo || "";
  let updateCache = { checkedAt: 0, repo: resolvedGithubRepo, payload: null };

  const readStartupStatus = (extra = {}) =>
    getWindowsStartupStatusAsync({
      cliDir,
      ...(startupOptions && typeof startupOptions === "object" ? startupOptions : {}),
      ...extra,
    });

  const writeStartupStatus = async (enabled) => {
    const addr = server.address();
    const listenPort =
      (typeof addr === "object" && addr && Number.isInteger(addr.port) && addr.port > 0
        ? addr.port
        : Number(process.env.DOT_ASTRA_PORT || DEFAULT_PORT)) || DEFAULT_PORT;
    const rawAddr = typeof addr === "object" && addr && addr.address ? String(addr.address) : "";
    const listenHost =
      rawAddr && rawAddr !== "0.0.0.0" && rawAddr !== "::"
        ? rawAddr
        : String(process.env.DOT_ASTRA_HOST || DEFAULT_HOST);
    return setWindowsStartup({
      enabled: Boolean(enabled),
      cliDir,
      host: listenHost,
      port: listenPort,
      ...(startupOptions && typeof startupOptions === "object" ? startupOptions : {}),
    });
  };

  const REPLAY_TTL_MS = 60_000;
  const MAX_REPLAY_ENTRIES = 16;
  const replayCache = new Map();

  const resolveReplayKey = (req, routeTag) => {
    const raw = String(req.headers["x-idempotency-key"] || req.headers["x-client-request-id"] || "").trim();
    if (!raw || raw.length < 8 || raw.length > 128) return "";
    return `${routeTag}:${raw}`;
  };

  const getCachedReplay = (key) => {
    if (!key) return null;
    const hit = replayCache.get(key);
    if (!hit) return null;
    if (Date.now() > hit.expiresAt) {
      replayCache.delete(key);
      return null;
    }
    return hit;
  };

  const saveCachedReplay = (key, payload, headers = {}) => {
    if (!key) return;
    const now = Date.now();
    for (const [k, v] of replayCache.entries()) {
      if (now > v.expiresAt) replayCache.delete(k);
    }
    if (replayCache.size >= MAX_REPLAY_ENTRIES) {
      const oldest = replayCache.keys().next().value;
      if (oldest) replayCache.delete(oldest);
    }
    replayCache.set(key, {
      payload,
      headers,
      expiresAt: now + REPLAY_TTL_MS,
    });
  };

  const desktopController = codexDesktopController || {
    discover: () => discoverCodexInstallation({ configPath: codexConfigPath }),
    control: (action, opts = {}) =>
      controlCodexDesktop(action, { ...opts, configPath: codexConfigPath }),
  };

  const buildHelperChecks = (doctor) => {
    const models = buildCodexModelsCatalog({ modelsCachePath });
    const hasAstra63 = models.some((m) => m.slug === "gpt-6.3-astra");
    const c = doctor.codex || {};
    const cfg = doctor.config || {};
    return [
      {
        id: "runtime",
        ok: Boolean(doctor.node?.ok && doctor.gateway?.ok),
        label: `環境體檢: Node.js ${doctor.node?.version || ""} / Dot-Astra Gateway (${doctor.gateway?.baseUrl || ""})`,
      },
      {
        id: "codex_cli",
        ok: Boolean(c.desktopInstalled || c.cliInstalled),
        label: c.desktopInstalled
          ? `官方 Codex: Desktop ${c.desktopVersion || ""} · ${c.cliVersion || "CLI 就緒"}`
          : c.cliInstalled
            ? `官方 CLI: ${c.cliVersion || c.cliPath}`
            : "官方 Codex 桌面端未安裝（仍可透過內建 Web 工作台與 API 使用）",
      },
      {
        id: "auth_catalog",
        ok: Boolean(doctor.auth?.authenticated && hasAstra63),
        label: doctor.auth?.authenticated
          ? `帳戶與模型: 已登入 ChatGPT (${doctor.auth.planType || "plus"}) · gpt-6.3-astra 目錄就緒`
          : `帳戶與模型: 未登入或憑證過期 (${doctor.auth?.error || "auth_required"})`,
      },
      {
        id: "config",
        ok: Boolean(cfg.connected),
        label: cfg.connected
          ? `連接配置: ~/.codex/config.toml 已接管至 ${cfg.openaiBaseUrl}`
          : "連接配置: 尚未接管（目前為官方預設連線）",
      },
    ];
  };

  const runtimeSettings = {
    upgradeXhighToUltra: Boolean(upgradeXhighToUltra),
    codexWorkspaceBridge: allowRemote ? false : Boolean(codexWorkspaceBridge),
    spoolMode: typeof client.spoolMode === "string" ? client.spoolMode : "off",
    spoolMinChars:
      typeof client.spoolMinChars === "number" && Number.isFinite(client.spoolMinChars)
        ? client.spoolMinChars
        : 12_000,
    parallelAgents: initialParallelAgents,
    parallelWorkerModel: "gpt-6.3-astra",
    parallelWorkerEffort: "ultra",
    persistentModeEnabled: true,
    selectedComputerId: "",
    selectedComputerName: "",
  };

  const getCachedComputers = () =>
    typeof client.getCachedLocalComputers === "function"
      ? client.getCachedLocalComputers()
      : [];

  const getCachedComputer = () => {
    const cachedList = getCachedComputers();
    const selId = String(runtimeSettings.selectedComputerId || "").trim().toLowerCase();
    const selName = String(runtimeSettings.selectedComputerName || "").trim().toLowerCase();
    if ((selId || selName) && cachedList.length > 0) {
      const hit = cachedList.find(
        (c) =>
          (selId &&
            (String(c.id || "").toLowerCase() === selId ||
              String(c.installationId || "").toLowerCase() === selId ||
              String(c.environmentId || "").toLowerCase() === selId)) ||
          (selName && String(c.name || "").toLowerCase() === selName),
      );
      if (hit) return hit;
    }
    return typeof client.getCachedConnectedComputer === "function"
      ? client.getCachedConnectedComputer()
      : null;
  };

  const getLastTurn = () => client.lastTurnTelemetry || null;
  const getRecentTurns = () => (Array.isArray(client.recentTurns) ? client.recentTurns : []);

  const WORKBENCH_TURN_TTL_MS = 30 * 60 * 1000;
  const WORKBENCH_DISCONNECT_GRACE_MS = 15 * 1000;
  const MAX_WORKBENCH_TURNS = 40;
  const workbenchTurns = new Map();

  const clearWorkbenchGraceTimer = (entry) => {
    if (entry?.graceTimer) {
      clearTimeout(entry.graceTimer);
      entry.graceTimer = null;
    }
  };

  const pruneWorkbenchTurns = () => {
    const now = Date.now();
    for (const [id, entry] of workbenchTurns.entries()) {
      if (entry.status !== "running" && now - entry.updatedAt > WORKBENCH_TURN_TTL_MS) {
        clearWorkbenchGraceTimer(entry);
        workbenchTurns.delete(id);
      }
    }
    while (workbenchTurns.size > MAX_WORKBENCH_TURNS) {
      let candidateId = null;
      for (const [id, entry] of workbenchTurns.entries()) {
        if (entry.status !== "running") {
          candidateId = id;
          break;
        }
      }
      if (!candidateId) {
        candidateId = workbenchTurns.keys().next().value;
      }
      if (!candidateId) break;
      const evicted = workbenchTurns.get(candidateId);
      clearWorkbenchGraceTimer(evicted);
      workbenchTurns.delete(candidateId);
    }
  };

  const scheduleWorkbenchIdleAbort = (entry) => {
    if (!entry || entry.status !== "running" || !entry.sseClosed) return;
    clearWorkbenchGraceTimer(entry);
    const timer = setTimeout(() => {
      entry.graceTimer = null;
      if (entry.status !== "running" || !entry.sseClosed) return;
      const lastTouch = Math.max(entry.closedAt || 0, entry.lastPolledAt || 0);
      if (Date.now() - lastTouch >= WORKBENCH_DISCONNECT_GRACE_MS - 400) {
        entry.status = "cancelled";
        entry.error = "Client disconnected";
        entry.updatedAt = Date.now();
        entry.abortCtl?.abort();
      } else {
        scheduleWorkbenchIdleAbort(entry);
      }
    }, WORKBENCH_DISCONNECT_GRACE_MS);
    timer.unref?.();
    entry.graceTimer = timer;
  };

  const server = http.createServer(async (req, res) => {
    try {
      // 1. Loopback DNS-rebinding & Multi-Layer Cross-Origin Browser CSRF guard
      if (!allowRemote && !isLoopbackHostHeader(req.headers.host)) {
        sendOpenAiError(res, 403, "Forbidden Host header on loopback gateway.", {
          type: "permission_error",
          code: "forbidden_host",
        });
        return;
      }

      const origin = req.headers.origin;
      if (origin && !allowRemote && !isAllowedLoopbackOrigin(origin)) {
        sendOpenAiError(
          res,
          403,
          "Cross-origin browser requests from external origins are blocked.",
          { type: "permission_error", code: "forbidden_origin" },
        );
        return;
      }

      const secFetchSite = String(req.headers["sec-fetch-site"] || "").trim().toLowerCase();
      if (!allowRemote && secFetchSite === "cross-site") {
        sendOpenAiError(res, 403, "Cross-site browser requests are blocked (CSRF protection).", {
          type: "permission_error",
          code: "forbidden_cross_site",
        });
        return;
      }

      const referer = req.headers.referer;
      if (referer && !allowRemote && !isAllowedLoopbackOrigin(referer)) {
        sendOpenAiError(
          res,
          403,
          "Cross-origin Referer header blocked on loopback gateway.",
          { type: "permission_error", code: "forbidden_referer" },
        );
        return;
      }

      if (origin && (allowRemote || isAllowedLoopbackOrigin(origin))) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", resolveCorsAllowHeaders(req.headers));
        res.setHeader(
          "Access-Control-Expose-Headers",
          "X-Dot-Astra-Model, X-Dot-Astra-Effort, X-Dot-Astra-Worker-Mode, X-Dot-Astra-Mode, X-Dot-Astra-Parallel, X-Dot-Astra-Source, X-Dot-Astra-Upgraded-From",
        );
      }

      if (req.method === "OPTIONS") {
        res.writeHead(204);
        res.end();
        return;
      }

      const parsedUrl = new URL(req.url || "/", "http://127.0.0.1");
      const pathname = parsedUrl.pathname.replace(/\/+$/, "") || "/";

      // 2. Local Web Workbench (`GET /`) & Codex Unlimit Helper (`GET /helper`) — zero CDN dependencies
      if (req.method === "GET" && (pathname === "/" || pathname === "/index.html")) {
        const serverBaseUrl = inferServerBaseUrl(req);
        sendHtml(
          res,
          200,
          renderWebWorkbenchHtml({
            csrfToken,
            serverBaseUrl,
            cliDir,
            defaultWorkspaceDir: resolvedDefaultWorkspaceDir,
            hostname: os.hostname(),
            requiresApiKey: Boolean(apiKey),
            acceptLanguage: String(req.headers["accept-language"] || ""),
          }),
        );
        return;
      }

      if (req.method === "GET" && pathname === "/helper") {
        const serverBaseUrl = inferServerBaseUrl(req);
        const acceptLang = String(req.headers["accept-language"] || "").toLowerCase();
        const qLang = String(parsedUrl.searchParams.get("lang") || "").trim();
        const helperLang =
          qLang ||
          (acceptLang.includes("zh-tw") || acceptLang.includes("zh-hk") || acceptLang.includes("zh-hant")
            ? "zh-Hant"
            : acceptLang.includes("zh")
              ? "zh-Hans"
              : "zh-Hant");
        sendHtml(
          res,
          200,
          renderHelperHtml({
            serverBaseUrl,
            openAiBaseUrl: `${serverBaseUrl}/v1`,
            csrfToken,
            version: pkgMeta.version,
            initialLang: helperLang,
          }),
        );
        return;
      }

      // 3. Public health check (no secrets / emails / tokens exposed)
      if (req.method === "GET" && (pathname === "/healthz" || pathname === "/health")) {
        const authStatus = authReader.getSafeStatus();
        sendJson(res, 200, {
          ok: authStatus.authenticated,
          service: "dot-astra-api",
          pid: process.pid,
          channel: "calpico-dot-zero-quota",
          auth: authStatus,
          settings: { ...runtimeSettings },
          computer: getCachedComputer(),
          computers: getCachedComputers(),
          lastTurn: getLastTurn(),
          queue: {
            inFlight: client.queue.inFlight,
            pending: client.queue.pendingCount,
          },
        });
        return;
      }

      // 4. Optional local API key guard when DOT_ASTRA_API_KEY is configured
      if (apiKey) {
        const authHdr = String(req.headers.authorization || "").trim();
        const bearer = authHdr.toLowerCase().startsWith("bearer ")
          ? authHdr.slice(7).trim()
          : "";
        const xApiKey = String(req.headers["x-api-key"] || "").trim();
        const provided = bearer || xApiKey;
        if (!provided || !timingSafeEqualStr(provided, apiKey)) {
          sendOpenAiError(res, 401, "Invalid or missing local DOT_ASTRA_API_KEY.", {
            type: "authentication_error",
            code: "invalid_api_key",
          });
          return;
        }
      }

      // 5. Codex Desktop connection status & CSRF-protected connect/restore APIs
      if (req.method === "GET" && pathname === "/api/codex/status") {
        const expectedBaseUrl = `${inferServerBaseUrl(req)}/v1`;
        const status = getCodexConnectionStatus({
          configPath: codexConfigPath,
          expectedBaseUrl,
        });
        sendJson(res, 200, status);
        return;
      }

      if (
        req.method === "POST" &&
        (pathname === "/api/codex/connect" || pathname === "/api/codex/restore")
      ) {
        const providedCsrf = String(req.headers["x-dot-astra-csrf"] || "").trim();
        if (!providedCsrf || !timingSafeEqualStr(providedCsrf, csrfToken)) {
          sendOpenAiError(
            res,
            403,
            "Missing or invalid X-Dot-Astra-Csrf token for local Codex config update.",
            { type: "permission_error", code: "invalid_csrf_token" },
          );
          return;
        }

        const body = await readJsonBody(req);
        if (!body || body.confirm !== true) {
          sendOpenAiError(
            res,
            400,
            "Explicit confirmation ('{\"confirm\": true}') is required to modify config.toml.",
            { code: "confirmation_required", param: "confirm" },
          );
          return;
        }

        const expectedBaseUrl = `${inferServerBaseUrl(req)}/v1`;
        if (pathname === "/api/codex/connect") {
          const updated = connectCodexConfig({
            configPath: codexConfigPath,
            baseUrl: body.baseUrl || expectedBaseUrl,
            setDefaultModel: Boolean(body.setDefaultModel),
          });
          sendJson(res, 200, updated);
          return;
        }

        const restored = restoreCodexConfig({
          configPath: codexConfigPath,
          expectedBaseUrl,
          fromBackup: Boolean(body.fromBackup),
        });
        sendJson(res, 200, restored);
        return;
      }

      // 5.1 Codex Unlimit Helper APIs (`/api/helper/*` — local zero-key-card deploy, self-test & diagnostics)
      if (req.method === "GET" && pathname === "/api/helper/doctor") {
        const serverBaseUrl = inferServerBaseUrl(req);
        const probeUpstream = parsedUrl.searchParams.get("probe") === "1";
        const doctor = await runHelperDoctor({
          authReader,
          codexConfigPath,
          expectedBaseUrl: `${serverBaseUrl}/v1`,
          dotClient: client,
          serverVersion: pkgMeta.version,
          serverPid: process.pid,
          probeUpstream,
          desktopController,
        });
        sendJson(res, 200, doctor);
        return;
      }

      if (req.method === "GET" && pathname === "/api/helper/diagnostics") {
        const serverBaseUrl = inferServerBaseUrl(req);
        const doctor = await runHelperDoctor({
          authReader,
          codexConfigPath,
          expectedBaseUrl: `${serverBaseUrl}/v1`,
          dotClient: client,
          serverVersion: pkgMeta.version,
          serverPid: process.pid,
          probeUpstream: false,
          desktopController,
        });
        const recentTurns = Array.isArray(client.recentTurns) ? client.recentTurns : [];
        const logFilePath = path.join(cliDir, ".dot-astra-server.log");
        const diagnostics = buildSanitizedDiagnostics({
          doctor,
          recentTurns,
          logFilePath,
          cliDir,
        });
        sendJson(res, 200, {
          ok: true,
          startup: await readStartupStatus(),
          diagnostics,
        });
        return;
      }

      if (req.method === "POST" && pathname.startsWith("/api/helper/")) {
        if (allowRemote) {
          sendOpenAiError(res, 403, "Helper desktop control routes are disabled in remote mode.", {
            type: "permission_error",
            code: "helper_disabled_remote",
          });
          return;
        }
        const providedCsrf = String(req.headers["x-dot-astra-csrf"] || "").trim();
        if (!providedCsrf || !timingSafeEqualStr(providedCsrf, csrfToken)) {
          sendOpenAiError(res, 403, "Missing or invalid X-Dot-Astra-Csrf token.", {
            type: "permission_error",
            code: "invalid_csrf_token",
          });
          return;
        }
        const body = await readJsonBody(req);
        if (!body || body.confirm !== true) {
          sendOpenAiError(res, 400, "Explicit confirmation ('{\"confirm\": true}') is required.", {
            code: "confirmation_required",
            param: "confirm",
          });
          return;
        }

        const serverBaseUrl = inferServerBaseUrl(req);
        const expectedBaseUrl = `${serverBaseUrl}/v1`;

        if (pathname === "/api/helper/self-test") {
          const doctor = await runHelperDoctor({
            authReader,
            codexConfigPath,
            expectedBaseUrl,
            dotClient: client,
            serverVersion: pkgMeta.version,
            serverPid: process.pid,
            probeUpstream: Boolean(body.probeUpstream),
            desktopController,
          });
          const checks = buildHelperChecks(doctor);
          const coreOk = checks.slice(0, 3).every((c) => c.ok);
          sendJson(res, 200, {
            ok: Boolean(coreOk && doctor.config?.connected),
            readyWithoutConnect: coreOk,
            doctor,
            checks,
          });
          return;
        }

        if (pathname === "/api/helper/deploy") {
          const updated = connectCodexConfig({
            configPath: codexConfigPath,
            baseUrl: body.baseUrl || expectedBaseUrl,
            setDefaultModel: body.setDefaultModel !== false,
            defaultModel: body.defaultModel || "gpt-6.3-astra",
            defaultEffort: body.defaultEffort || "ultra",
          });
          let desktopAction = { attempted: false };
          if (body.restartDesktop === true) {
            try {
              const r = await desktopController.control("restart", { forceStop: Boolean(body.forceStop) });
              desktopAction = { attempted: true, ...r };
            } catch (err) {
              desktopAction = { attempted: true, ok: false, message: err?.message || String(err) };
            }
          }
          const doctor = await runHelperDoctor({
            authReader,
            codexConfigPath,
            expectedBaseUrl,
            dotClient: client,
            serverVersion: pkgMeta.version,
            serverPid: process.pid,
            probeUpstream: false,
            desktopController,
          });
          sendJson(res, 200, {
            ok: Boolean(updated.connected),
            config: updated,
            desktopAction,
            doctor,
            checks: buildHelperChecks(doctor),
          });
          return;
        }

        if (pathname === "/api/helper/restore") {
          const restored = restoreCodexConfig({
            configPath: codexConfigPath,
            expectedBaseUrl,
            fromBackup: Boolean(body.fromBackup),
          });
          let desktopAction = { attempted: false };
          if (body.restartDesktop === true) {
            try {
              const r = await desktopController.control("restart", { forceStop: Boolean(body.forceStop) });
              desktopAction = { attempted: true, ...r };
            } catch (err) {
              desktopAction = { attempted: true, ok: false, message: err?.message || String(err) };
            }
          }
          const doctor = await runHelperDoctor({
            authReader,
            codexConfigPath,
            expectedBaseUrl,
            dotClient: client,
            serverVersion: pkgMeta.version,
            serverPid: process.pid,
            probeUpstream: false,
            desktopController,
          });
          sendJson(res, 200, {
            ok: !restored.connected,
            config: restored,
            desktopAction,
            doctor,
            checks: buildHelperChecks(doctor),
          });
          return;
        }

        if (pathname === "/api/helper/codex-app") {
          const act = String(body.action || "status").trim().toLowerCase();
          if (!["status", "open", "stop", "restart"].includes(act)) {
            sendOpenAiError(res, 400, "Invalid action. Expected status, open, stop, or restart.", {
              param: "action",
            });
            return;
          }
          const result = await desktopController.control(act, {
            forceStop: Boolean(body.forceStop),
          });
          sendJson(res, 200, result);
          return;
        }

        if (pathname === "/api/helper/startup") {
          const st = await writeStartupStatus(Boolean(body.enabled));
          sendJson(res, 200, st);
          return;
        }

        if (pathname === "/api/helper/open-codex-dir") {
          const dirToOpen = path.dirname(path.resolve(codexConfigPath));
          fs.mkdirSync(dirToOpen, { recursive: true });
          const out = openPathInExplorer(dirToOpen);
          sendJson(res, 200, out);
          return;
        }

        sendOpenAiError(res, 404, `Unknown helper endpoint '${pathname}'.`, { code: "not_found" });
        return;
      }

      // 5.3a Resumable Web Workbench turn status & cancel routes (`/api/turns/*`)
      if (req.method === "GET" && pathname === "/api/turns/status") {
        const turnId = String(parsedUrl.searchParams.get("id") || "").trim();
        const entry = turnId ? workbenchTurns.get(turnId) : null;
        if (!entry) {
          sendJson(res, 200, { found: false, id: turnId });
          return;
        }
        entry.lastPolledAt = Date.now();
        if (entry.status === "running" && entry.sseClosed) {
          scheduleWorkbenchIdleAbort(entry);
        }
        sendJson(res, 200, {
          found: true,
          id: entry.id,
          status: entry.status,
          backendModel: entry.backendModel,
          effort: entry.effort,
          workerMode: entry.workerMode,
          source: entry.source,
          stages: entry.stages.slice(),
          text: entry.status === "completed" ? entry.text : "",
          ...(entry.error ? { error: entry.error } : {}),
          createdAt: entry.createdAt,
          updatedAt: entry.updatedAt,
        });
        return;
      }

      if (req.method === "POST" && pathname === "/api/turns/cancel") {
        const providedCsrf = String(req.headers["x-dot-astra-csrf"] || "").trim();
        if (!providedCsrf || !timingSafeEqualStr(providedCsrf, csrfToken)) {
          sendOpenAiError(res, 403, "Missing or invalid X-Dot-Astra-Csrf token.", {
            type: "permission_error",
            code: "invalid_csrf_token",
          });
          return;
        }
        const body = await readJsonBody(req);
        const turnId = String(body?.id || "").trim();
        const entry = turnId ? workbenchTurns.get(turnId) : null;
        if (!entry) {
          sendJson(res, 200, { ok: true, cancelled: false });
          return;
        }
        clearWorkbenchGraceTimer(entry);
        let cancelled = false;
        if (entry.status === "running") {
          entry.status = "cancelled";
          entry.error = "Cancelled by user";
          entry.updatedAt = Date.now();
          entry.abortCtl?.abort();
          cancelled = true;
        }
        sendJson(res, 200, { ok: true, cancelled });
        return;
      }

      // 5.4 Connected Dot computers discovery (`GET /api/computers`)
      if (req.method === "GET" && pathname === "/api/computers") {
        let computers = getCachedComputers();
        let defaultComp = getCachedComputer();
        if (
          (parsedUrl.searchParams.get("probe") === "1" || computers.length === 0) &&
          typeof client.ensureWorkerOrPrimaryDot === "function"
        ) {
          try {
            const cred = authReader.getCredentials();
            const probeSignal = AbortSignal.timeout(12000);
            const target = await client.ensureWorkerOrPrimaryDot(cred, { signal: probeSignal });
            if (typeof client.listLocalComputers === "function") {
              let resList = await client.listLocalComputers(cred, target.dotId, {
                signal: probeSignal,
                forceRefresh: parsedUrl.searchParams.get("probe") === "1",
              });
              if (resList?.staleTarget) {
                const freshTarget = await client.ensureWorkerOrPrimaryDot(cred, {
                  signal: probeSignal,
                  forceRefresh: true,
                });
                resList = await client.listLocalComputers(cred, freshTarget.dotId, {
                  signal: probeSignal,
                  forceRefresh: true,
                });
              }
              computers = resList.computers || [];
              defaultComp = resList.computer || defaultComp;
            } else if (typeof client.getConnectedLocalComputer === "function") {
              defaultComp = await client.getConnectedLocalComputer(cred, target.dotId, {
                signal: probeSignal,
                forceRefresh: true,
              });
              computers = defaultComp ? [defaultComp] : [];
            }
          } catch {
            // Keep cached list if probe fails.
          }
        }
        sendJson(res, 200, {
          computers,
          computer: getCachedComputer() || defaultComp,
          selectedComputerId: runtimeSettings.selectedComputerId,
          selectedComputerName: runtimeSettings.selectedComputerName,
          hostname: os.hostname(),
        });
        return;
      }

      // 5.5 Runtime optimization settings & live telemetry (`/api/settings`)
      if (req.method === "GET" && pathname === "/api/settings") {
        let computer = getCachedComputer();
        let computers = getCachedComputers();
        if (
          parsedUrl.searchParams.get("probe") === "1" &&
          typeof client.ensureWorkerOrPrimaryDot === "function"
        ) {
          try {
            const cred = authReader.getCredentials();
            const probeSignal = AbortSignal.timeout(12000);
            const target = await client.ensureWorkerOrPrimaryDot(cred, { signal: probeSignal });
            if (typeof client.listLocalComputers === "function") {
              let resList = await client.listLocalComputers(cred, target.dotId, {
                signal: probeSignal,
                forceRefresh: true,
              });
              if (resList?.staleTarget) {
                const freshTarget = await client.ensureWorkerOrPrimaryDot(cred, {
                  signal: probeSignal,
                  forceRefresh: true,
                });
                resList = await client.listLocalComputers(cred, freshTarget.dotId, {
                  signal: probeSignal,
                  forceRefresh: true,
                });
              }
              computers = resList.computers || [];
              computer = getCachedComputer() || resList.computer || null;
            } else if (typeof client.getConnectedLocalComputer === "function") {
              computer = await client.getConnectedLocalComputer(cred, target.dotId, {
                signal: probeSignal,
                forceRefresh: true,
              });
              computers = computer ? [computer] : [];
            }
          } catch {
            // Keep cached/null computer state if upstream probe fails.
          }
        }
        sendJson(res, 200, {
          settings: { ...runtimeSettings },
          startup: await readStartupStatus({ skipScheduledTask: true }),
          computer,
          computers,
          lastTurn: getLastTurn(),
          recentTurns: getRecentTurns(),
        });
        return;
      }

      if (req.method === "GET" && pathname === "/api/startup") {
        sendJson(res, 200, { ok: true, startup: await readStartupStatus() });
        return;
      }

      if (req.method === "POST" && pathname === "/api/startup") {
        if (allowRemote) {
          sendOpenAiError(res, 403, "Startup control routes are disabled in remote mode.", {
            type: "permission_error",
            code: "startup_disabled_remote",
          });
          return;
        }
        const providedCsrf = String(req.headers["x-dot-astra-csrf"] || "").trim();
        if (!providedCsrf || !timingSafeEqualStr(providedCsrf, csrfToken)) {
          sendOpenAiError(res, 403, "Missing or invalid X-Dot-Astra-Csrf token.", {
            type: "permission_error",
            code: "invalid_csrf_token",
          });
          return;
        }
        const body = await readJsonBody(req);
        if (!body || typeof body !== "object" || typeof body.enabled !== "boolean") {
          sendOpenAiError(res, 400, "'enabled' boolean is required.", {
            code: "invalid_startup_payload",
            param: "enabled",
          });
          return;
        }
        const st = await writeStartupStatus(body.enabled);
        sendJson(res, 200, { ok: true, startup: st });
        return;
      }

      if (req.method === "POST" && pathname === "/api/settings") {
        const providedCsrf = String(req.headers["x-dot-astra-csrf"] || "").trim();
        if (!providedCsrf || !timingSafeEqualStr(providedCsrf, csrfToken)) {
          sendOpenAiError(
            res,
            403,
            "Missing or invalid X-Dot-Astra-Csrf token for runtime settings update.",
            { type: "permission_error", code: "invalid_csrf_token" },
          );
          return;
        }

        const body = await readJsonBody(req);
        if (!body || typeof body !== "object" || Array.isArray(body)) {
          sendOpenAiError(res, 400, "Settings payload must be a JSON object.", {
            code: "invalid_settings",
          });
          return;
        }

        if (body.upgradeXhighToUltra !== undefined) {
          if (typeof body.upgradeXhighToUltra !== "boolean") {
            sendOpenAiError(res, 400, "'upgradeXhighToUltra' must be a boolean.", {
              code: "invalid_settings",
              param: "upgradeXhighToUltra",
            });
            return;
          }
          runtimeSettings.upgradeXhighToUltra = body.upgradeXhighToUltra;
        }

        if (body.persistentModeEnabled !== undefined) {
          if (typeof body.persistentModeEnabled !== "boolean") {
            sendOpenAiError(res, 400, "'persistentModeEnabled' must be a boolean.", {
              code: "invalid_settings",
              param: "persistentModeEnabled",
            });
            return;
          }
          runtimeSettings.persistentModeEnabled = body.persistentModeEnabled;
        }

        if (body.codexWorkspaceBridge !== undefined) {
          if (typeof body.codexWorkspaceBridge !== "boolean") {
            sendOpenAiError(res, 400, "'codexWorkspaceBridge' must be a boolean.", {
              code: "invalid_settings",
              param: "codexWorkspaceBridge",
            });
            return;
          }
          if (body.codexWorkspaceBridge === true && allowRemote) {
            sendOpenAiError(
              res,
              403,
              "Codex Desktop Native Workspace Bridge is disabled when DOT_ASTRA_ALLOW_REMOTE=1.",
              { type: "permission_error", code: "workspace_forbidden_remote", param: "codexWorkspaceBridge" },
            );
            return;
          }
          runtimeSettings.codexWorkspaceBridge = body.codexWorkspaceBridge;
        }

        if (body.spoolMode !== undefined) {
          const nextMode = String(body.spoolMode || "").trim().toLowerCase();
          if (nextMode !== "auto" && nextMode !== "on" && nextMode !== "off") {
            sendOpenAiError(res, 400, "'spoolMode' must be 'auto', 'on', or 'off'.", {
              code: "invalid_settings",
              param: "spoolMode",
            });
            return;
          }
          runtimeSettings.spoolMode = nextMode;
          if ("spoolMode" in client) client.spoolMode = nextMode;
        }

        if (body.spoolMinChars !== undefined) {
          const n = Number(body.spoolMinChars);
          if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
            sendOpenAiError(res, 400, "'spoolMinChars' must be a non-negative integer.", {
              code: "invalid_settings",
              param: "spoolMinChars",
            });
            return;
          }
          runtimeSettings.spoolMinChars = n;
          if ("spoolMinChars" in client) client.spoolMinChars = n;
        }

        if (body.parallelAgents !== undefined) {
          const pa = Number(body.parallelAgents);
          if (!Number.isInteger(pa) || pa < 1 || pa > 7) {
            sendOpenAiError(res, 400, "'parallelAgents' must be an integer between 1 and 7.", {
              code: "invalid_settings",
              param: "parallelAgents",
            });
            return;
          }
          runtimeSettings.parallelAgents = pa;
        }

        if (body.parallelWorkerModel !== undefined) {
          const wm = String(body.parallelWorkerModel || "").trim().toLowerCase();
          if (!VALID_PARALLEL_WORKER_MODELS.has(wm)) {
            sendOpenAiError(
              res,
              400,
              "'parallelWorkerModel' must be 'gpt-6.3-astra', 'gpt-6.2-sol', or 'gpt-6.2-astra'.",
              { code: "invalid_settings", param: "parallelWorkerModel" },
            );
            return;
          }
          runtimeSettings.parallelWorkerModel = wm;
        }

        if (body.parallelWorkerEffort !== undefined) {
          const we = String(body.parallelWorkerEffort || "").trim().toLowerCase();
          if (!VALID_PARALLEL_WORKER_EFFORTS.has(we)) {
            sendOpenAiError(
              res,
              400,
              "'parallelWorkerEffort' must be low, medium, high, xhigh, max, ultra, or persistent.",
              { code: "invalid_settings", param: "parallelWorkerEffort" },
            );
            return;
          }
          runtimeSettings.parallelWorkerEffort = we;
        }

        if (body.selectedComputerId !== undefined) {
          if (typeof body.selectedComputerId !== "string") {
            sendOpenAiError(res, 400, "'selectedComputerId' must be a string.", {
              code: "invalid_settings",
              param: "selectedComputerId",
            });
            return;
          }
          runtimeSettings.selectedComputerId = body.selectedComputerId.trim().slice(0, 160);
        }

        if (body.selectedComputerName !== undefined) {
          if (typeof body.selectedComputerName !== "string") {
            sendOpenAiError(res, 400, "'selectedComputerName' must be a string.", {
              code: "invalid_settings",
              param: "selectedComputerName",
            });
            return;
          }
          runtimeSettings.selectedComputerName = body.selectedComputerName.trim().slice(0, 160);
        }

        sendJson(res, 200, {
          ok: true,
          settings: { ...runtimeSettings },
          computer: getCachedComputer(),
          computers: getCachedComputers(),
          lastTurn: getLastTurn(),
        });
        return;
      }

      // 5.6 Local Uploads (`POST /api/uploads`, `GET /api/uploads/:id`)
      if (req.method === "POST" && pathname === "/api/uploads") {
        const providedCsrf = String(req.headers["x-dot-astra-csrf"] || "").trim();
        if (!providedCsrf || !timingSafeEqualStr(providedCsrf, csrfToken)) {
          sendOpenAiError(
            res,
            403,
            "Missing or invalid X-Dot-Astra-Csrf token for local file upload.",
            { type: "permission_error", code: "invalid_csrf_token" },
          );
          return;
        }
        if (allowRemote) {
          sendOpenAiError(
            res,
            403,
            "Local file upload staging is disabled when DOT_ASTRA_ALLOW_REMOTE=1.",
            { type: "permission_error", code: "uploads_forbidden_remote" },
          );
          return;
        }
        const body = await readJsonBody(req);
        const rawB64 = typeof body?.dataBase64 === "string" ? body.dataBase64.trim() : "";
        if (!rawB64) {
          sendOpenAiError(res, 400, "Field 'dataBase64' is required.", {
            code: "invalid_upload",
            param: "dataBase64",
          });
          return;
        }
        const cleanB64 = rawB64.replace(/^data:[^;]+;base64,/i, "");
        const buf = Buffer.from(cleanB64, "base64");
        if (buf.length > MAX_UPLOAD_BYTES) {
          sendOpenAiError(
            res,
            413,
            `Uploaded file exceeds maximum size of ${MAX_UPLOAD_BYTES} bytes.`,
            { code: "payload_too_large" },
          );
          return;
        }
        const safeName = sanitizeUploadFilename(body?.name);
        const ext = path.extname(safeName).toLowerCase();
        const rawMime = String(body?.mime || "").trim().toLowerCase();
        const safeMime =
          ALLOWED_IMAGE_MIMES.get(rawMime) ||
          EXT_TO_IMAGE_MIME.get(ext) ||
          (rawMime && /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(rawMime) ? rawMime : "application/octet-stream");
        const isImage = ALLOWED_IMAGE_MIMES.has(safeMime);

        const id = crypto.randomBytes(6).toString("hex");
        const resolvedUploadsDir = path.resolve(uploadsDir);
        fs.mkdirSync(resolvedUploadsDir, { recursive: true });
        const absPath = path.join(resolvedUploadsDir, `${id}-${safeName}`);
        fs.writeFileSync(absPath, buf);

        const record = {
          id,
          name: safeName,
          path: absPath,
          size: buf.length,
          mime: safeMime,
          isImage,
          previewUrl: `/api/uploads/${id}`,
        };
        uploadsIndex.set(id, record);
        sendJson(res, 201, record);
        return;
      }

      if (req.method === "GET" && pathname.startsWith("/api/uploads/")) {
        if (allowRemote) {
          sendOpenAiError(
            res,
            403,
            "Local upload preview is disabled when DOT_ASTRA_ALLOW_REMOTE=1.",
            { type: "permission_error", code: "uploads_forbidden_remote" },
          );
          return;
        }
        const uploadId = decodeURIComponent(pathname.slice("/api/uploads/".length)).trim();
        if (!/^[0-9a-f]{12}$/.test(uploadId)) {
          sendOpenAiError(res, 404, "Upload not found.", {
            type: "not_found_error",
            code: "upload_not_found",
          });
          return;
        }
        let rec = uploadsIndex.get(uploadId) || null;
        if (!rec || !fs.existsSync(rec.path)) {
          const resolvedUploadsDir = path.resolve(uploadsDir);
          if (fs.existsSync(resolvedUploadsDir)) {
            const matchName = fs
              .readdirSync(resolvedUploadsDir)
              .find((entry) => entry.startsWith(`${uploadId}-`));
            if (matchName) {
              const abs = path.join(resolvedUploadsDir, matchName);
              const origName = matchName.slice(13);
              const ext = path.extname(origName).toLowerCase();
              const mime = EXT_TO_IMAGE_MIME.get(ext) || "application/octet-stream";
              rec = {
                id: uploadId,
                name: origName,
                path: abs,
                mime,
                isImage: ALLOWED_IMAGE_MIMES.has(mime),
              };
              uploadsIndex.set(uploadId, rec);
            }
          }
        }
        if (!rec || !fs.existsSync(rec.path)) {
          sendOpenAiError(res, 404, "Upload not found.", {
            type: "not_found_error",
            code: "upload_not_found",
          });
          return;
        }
        const data = fs.readFileSync(rec.path);
        const contentType = ALLOWED_IMAGE_MIMES.get(rec.mime) || "application/octet-stream";
        res.writeHead(200, {
          "Content-Type": contentType,
          "Content-Length": data.length,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, max-age=3600",
          ...(contentType === "application/octet-stream"
            ? { "Content-Disposition": `attachment; filename="${rec.name.replace(/"/g, "_")}"` }
            : {}),
        });
        res.end(data);
        return;
      }

      // 5.7 Local Workspace Directory Browser, File Tree, File Read & Safe Preview (`GET /api/fs/*`)
      if (req.method === "GET" && pathname === "/api/fs/list") {
        if (allowRemote) {
          sendOpenAiError(
            res,
            403,
            "Local directory listing is disabled when DOT_ASTRA_ALLOW_REMOTE=1.",
            { type: "permission_error", code: "fs_forbidden_remote" },
          );
          return;
        }
        const reqPath = parsedUrl.searchParams.get("path") || "";
        const listed = listLocalDirectories(reqPath, cliDir);
        sendJson(res, 200, listed);
        return;
      }

      if (req.method === "GET" && pathname === "/api/fs/tree") {
        if (allowRemote) {
          sendOpenAiError(
            res,
            403,
            "Workspace file tree is disabled when DOT_ASTRA_ALLOW_REMOTE=1.",
            { type: "permission_error", code: "fs_forbidden_remote" },
          );
          return;
        }
        const reqPath = parsedUrl.searchParams.get("path") || "";
        const filter = parsedUrl.searchParams.get("filter") || "";
        const depth = Number(parsedUrl.searchParams.get("depth") || 2);
        const tree = listWorkspaceFileTree(reqPath, cliDir, { filter, depth });
        sendJson(res, 200, tree);
        return;
      }

      if (req.method === "GET" && pathname === "/api/fs/read") {
        if (allowRemote) {
          sendOpenAiError(
            res,
            403,
            "Workspace file reading is disabled when DOT_ASTRA_ALLOW_REMOTE=1.",
            { type: "permission_error", code: "fs_forbidden_remote" },
          );
          return;
        }
        const reqPath = parsedUrl.searchParams.get("path") || "";
        const fileData = readLocalTextFile(reqPath);
        sendJson(res, 200, fileData);
        return;
      }

      if (req.method === "GET" && pathname === "/api/fs/raw") {
        if (allowRemote) {
          sendOpenAiError(
            res,
            403,
            "Local HTML/asset preview is disabled when DOT_ASTRA_ALLOW_REMOTE=1.",
            { type: "permission_error", code: "fs_forbidden_remote" },
          );
          return;
        }
        const reqPath = parsedUrl.searchParams.get("path") || "";
        if (!reqPath.trim()) {
          sendOpenAiError(res, 400, "Query parameter 'path' is required.", {
            code: "invalid_file_path",
            param: "path",
          });
          return;
        }
        const abs = path.resolve(reqPath.trim());
        let st = null;
        try {
          st = fs.statSync(abs);
        } catch {
          st = null;
        }
        if (!st || !st.isFile()) {
          sendOpenAiError(res, 404, `File '${reqPath}' not found.`, {
            type: "not_found_error",
            code: "file_not_found",
          });
          return;
        }
        if (st.size > MAX_UPLOAD_BYTES) {
          sendOpenAiError(res, 413, `File exceeds maximum preview size of ${MAX_UPLOAD_BYTES} bytes.`, {
            code: "payload_too_large",
          });
          return;
        }
        const ext = path.extname(abs).toLowerCase();
        const mime = RAW_PREVIEW_MIMES.get(ext) || "text/plain; charset=utf-8";
        const data = fs.readFileSync(abs);
        res.writeHead(200, {
          "Content-Type": mime,
          "Content-Length": data.length,
          "Cache-Control": "no-store",
          "X-Frame-Options": "SAMEORIGIN",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": "frame-ancestors 'self'",
        });
        res.end(data);
        return;
      }

      // 5.75 Local Workspace Terminal (`POST /api/terminal/exec`)
      if (req.method === "POST" && pathname === "/api/terminal/exec") {
        const providedCsrf = String(req.headers["x-dot-astra-csrf"] || "").trim();
        if (!providedCsrf || !timingSafeEqualStr(providedCsrf, csrfToken)) {
          sendOpenAiError(
            res,
            403,
            "Missing or invalid X-Dot-Astra-Csrf token for local terminal execution.",
            { type: "permission_error", code: "invalid_csrf_token" },
          );
          return;
        }
        if (allowRemote) {
          sendOpenAiError(
            res,
            403,
            "Local terminal execution is disabled when DOT_ASTRA_ALLOW_REMOTE=1.",
            { type: "permission_error", code: "terminal_forbidden_remote" },
          );
          return;
        }
        const body = await readJsonBody(req);
        const result = await runWorkspaceTerminalCommand({
          command: body?.command,
          cwd: body?.cwd || cliDir,
        });
        sendJson(res, 200, result);
        return;
      }

      // 5.76 Model-Controllable Split-Pane & Built-in Browser Bridge (`/api/pane/*`)
      if (req.method === "GET" && pathname === "/api/update-check") {
        const forceRefresh = parsedUrl.searchParams.get("refresh") === "1";
        const currentVersion = pkgMeta.version || "2.0.0";
        if (!resolvedGithubRepo) {
          sendJson(res, 200, {
            ok: true,
            configured: false,
            currentVersion,
            hasUpdate: false,
            latestVersion: currentVersion,
            downloadUrl: "",
            releaseUrl: "",
          });
          return;
        }
        if (!forceRefresh && updateCache.payload && Date.now() - updateCache.checkedAt < 30 * 60 * 1000) {
          sendJson(res, 200, updateCache.payload);
          return;
        }
        let payload = {
          ok: true,
          configured: true,
          repo: resolvedGithubRepo,
          currentVersion,
          hasUpdate: false,
          latestVersion: currentVersion,
          downloadUrl: "",
          releaseUrl: "",
        };
        try {
          const ghRes = await fetchImpl(
            `https://api.github.com/repos/${resolvedGithubRepo}/releases/latest`,
            {
              headers: {
                Accept: "application/vnd.github+json",
                "User-Agent": "codex-unlimit",
              },
              signal: AbortSignal.timeout(4000),
            },
          );
          if (ghRes.ok) {
            const rel = await ghRes.json();
            const rawTag = String(rel?.tag_name || rel?.name || "").trim();
            const latestClean = rawTag.replace(/^v/i, "");
            const firstAsset = Array.isArray(rel?.assets) ? rel.assets[0] : null;
            const releaseUrl = String(rel?.html_url || `https://github.com/${resolvedGithubRepo}/releases`).trim();
            const downloadUrl = String(firstAsset?.browser_download_url || releaseUrl).trim();
            const hasUpdate = Boolean(latestClean) && compareSemver(latestClean, currentVersion) > 0;
            payload = {
              ok: true,
              configured: true,
              repo: resolvedGithubRepo,
              currentVersion,
              hasUpdate,
              latestVersion: latestClean || currentVersion,
              tagName: rawTag,
              downloadUrl,
              releaseUrl,
            };
          }
        } catch {}
        updateCache = { checkedAt: Date.now(), repo: resolvedGithubRepo, payload };
        sendJson(res, 200, payload);
        return;
      }

      if (req.method === "GET" && pathname === "/api/pane/events") {
        if (allowRemote) {
          sendOpenAiError(
            res,
            403,
            "Split-pane control stream is disabled when DOT_ASTRA_ALLOW_REMOTE=1.",
            { type: "permission_error", code: "pane_forbidden_remote" },
          );
          return;
        }
        res.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "X-Accel-Buffering": "no",
        });
        res.write(`: connected\n\n`);
        paneEventClients.add(res);
        const ka = setInterval(() => {
          if (!res.writableEnded) {
            try {
              res.write(`: keepalive\n\n`);
            } catch {}
          }
        }, 25_000);
        req.on("close", () => {
          clearInterval(ka);
          paneEventClients.delete(res);
        });
        return;
      }

      if (req.method === "GET" && pathname === "/api/pane/state") {
        if (allowRemote) {
          sendOpenAiError(
            res,
            403,
            "Split-pane state is disabled when DOT_ASTRA_ALLOW_REMOTE=1.",
            { type: "permission_error", code: "pane_forbidden_remote" },
          );
          return;
        }
        sendJson(res, 200, paneState);
        return;
      }

      if (req.method === "POST" && pathname === "/api/pane/state") {
        const providedCsrf = String(req.headers["x-dot-astra-csrf"] || "").trim();
        if (!providedCsrf || !timingSafeEqualStr(providedCsrf, csrfToken)) {
          sendOpenAiError(
            res,
            403,
            "Missing or invalid X-Dot-Astra-Csrf token for split-pane state update.",
            { type: "permission_error", code: "invalid_csrf_token" },
          );
          return;
        }
        if (allowRemote) {
          sendOpenAiError(res, 403, "Disabled when DOT_ASTRA_ALLOW_REMOTE=1.", {
            type: "permission_error",
            code: "pane_forbidden_remote",
          });
          return;
        }
        const body = await readJsonBody(req);
        paneState = {
          ...paneState,
          open: Boolean(body?.open),
          activeTabId: String(body?.activeTabId || "").slice(0, 64),
          tabs: Array.isArray(body?.tabs)
            ? body.tabs.slice(0, 20).map((tb) => ({
                id: String(tb?.id || "").slice(0, 64),
                type: String(tb?.type || "").slice(0, 32),
                title: String(tb?.title || "").slice(0, 120),
                url: String(tb?.url || "").slice(0, 1000),
                path: String(tb?.path || "").slice(0, 1000),
              }))
            : paneState.tabs,
        };
        sendJson(res, 200, { ok: true, state: paneState });
        return;
      }

      if (req.method === "POST" && pathname === "/api/pane/action") {
        if (allowRemote) {
          sendOpenAiError(
            res,
            403,
            "Split-pane actions are disabled when DOT_ASTRA_ALLOW_REMOTE=1.",
            { type: "permission_error", code: "pane_forbidden_remote" },
          );
          return;
        }
        // Browser callers MUST present CSRF; local non-browser model/CLI callers without Origin header are allowed on loopback.
        if (req.headers.origin) {
          const providedCsrf = String(req.headers["x-dot-astra-csrf"] || "").trim();
          if (!providedCsrf || !timingSafeEqualStr(providedCsrf, csrfToken)) {
            sendOpenAiError(
              res,
              403,
              "Missing or invalid X-Dot-Astra-Csrf token for browser-origin pane action.",
              { type: "permission_error", code: "invalid_csrf_token" },
            );
            return;
          }
        }
        const ctype = String(req.headers["content-type"] || "").toLowerCase();
        if (!ctype.includes("application/json")) {
          sendOpenAiError(res, 415, "Content-Type must be application/json.", {
            code: "unsupported_media_type",
          });
          return;
        }
        const body = await readJsonBody(req);
        const normalized = normalizePaneActionPayload(body);
        paneEventSeq++;
        const evt = {
          seq: paneEventSeq,
          timestamp: Date.now(),
          ...normalized,
        };
        paneState.lastAction = evt;
        let deliveredClients = 0;
        const frame = `event: pane\ndata: ${JSON.stringify(evt)}\n\n`;
        for (const clientRes of paneEventClients) {
          if (!clientRes.writableEnded) {
            try {
              clientRes.write(frame);
              deliveredClients++;
            } catch {}
          }
        }
        sendJson(res, 200, { ok: true, seq: paneEventSeq, deliveredClients, event: evt });
        return;
      }

      // 5.77 Live Interactive Built-in Edge/Chrome Browser Engine (`/api/browser/*`)
      if (req.method === "GET" && pathname === "/api/browser/stream") {
        if (allowRemote) {
          sendOpenAiError(
            res,
            403,
            "Live built-in browser engine is disabled when DOT_ASTRA_ALLOW_REMOTE=1.",
            { type: "permission_error", code: "browser_forbidden_remote" },
          );
          return;
        }
        const tabId = parsedUrl.searchParams.get("tabId") || "default";
        res.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "X-Accel-Buffering": "no",
        });
        res.write(`: connected\n\n`);
        const unsub = browserMgr ? browserMgr.subscribe(tabId, res) : () => {};
        const ka = setInterval(() => {
          if (!res.writableEnded) {
            try {
              res.write(`: keepalive\n\n`);
            } catch {}
          }
        }, 25_000);
        req.on("close", () => {
          clearInterval(ka);
          try {
            unsub();
          } catch {}
        });
        return;
      }

      if (req.method === "POST" && pathname === "/api/browser/navigate") {
        if (allowRemote) {
          sendOpenAiError(
            res,
            403,
            "Live built-in browser engine is disabled when DOT_ASTRA_ALLOW_REMOTE=1.",
            { type: "permission_error", code: "browser_forbidden_remote" },
          );
          return;
        }
        if (req.headers.origin) {
          const providedCsrf = String(req.headers["x-dot-astra-csrf"] || "").trim();
          if (!providedCsrf || !timingSafeEqualStr(providedCsrf, csrfToken)) {
            sendOpenAiError(res, 403, "Missing or invalid X-Dot-Astra-Csrf token.", {
              type: "permission_error",
              code: "invalid_csrf_token",
            });
            return;
          }
        }
        const ctype = String(req.headers["content-type"] || "").toLowerCase();
        if (!ctype.includes("application/json")) {
          sendOpenAiError(res, 415, "Content-Type must be application/json.", {
            code: "unsupported_media_type",
          });
          return;
        }
        if (!browserMgr || !browserMgr.isAvailable()) {
          sendJson(res, 503, {
            ok: false,
            available: false,
            reason: "chromium_not_found",
            error: { message: "No local Edge/Chrome executable available for live browser rendering." },
          });
          return;
        }
        const body = await readJsonBody(req);
        const rawUrl = String(body?.url || "").trim();
        if (!rawUrl || /^(?:javascript|data|vbscript):/i.test(rawUrl)) {
          sendOpenAiError(res, 400, "Valid http:// or https:// URL is required.", {
            code: "invalid_browser_url",
            param: "url",
          });
          return;
        }
        if (!/^https?:\/\//i.test(rawUrl)) {
          sendOpenAiError(res, 400, "Live browser engine only accepts http:// or https:// URLs.", {
            code: "invalid_browser_url",
            param: "url",
          });
          return;
        }
        const nav = await browserMgr.navigate(body?.tabId || "default", {
          url: rawUrl,
          width: body?.width,
          height: body?.height,
          dpr: body?.dpr,
        });
        sendJson(res, 200, { ok: true, available: true, ...nav });
        return;
      }

      if (req.method === "POST" && pathname === "/api/browser/control") {
        if (allowRemote) {
          sendOpenAiError(res, 403, "Disabled when DOT_ASTRA_ALLOW_REMOTE=1.", {
            type: "permission_error",
            code: "browser_forbidden_remote",
          });
          return;
        }
        if (req.headers.origin) {
          const providedCsrf = String(req.headers["x-dot-astra-csrf"] || "").trim();
          if (!providedCsrf || !timingSafeEqualStr(providedCsrf, csrfToken)) {
            sendOpenAiError(res, 403, "Missing or invalid X-Dot-Astra-Csrf token.", {
              type: "permission_error",
              code: "invalid_csrf_token",
            });
            return;
          }
        }
        if (!browserMgr || !browserMgr.isAvailable()) {
          sendJson(res, 503, { ok: false, available: false, reason: "chromium_not_found" });
          return;
        }
        const body = await readJsonBody(req);
        const result = await browserMgr.control(body?.tabId || "default", {
          command: body?.command,
          width: body?.width,
          height: body?.height,
          dpr: body?.dpr,
        });
        sendJson(res, 200, result);
        return;
      }

      if (req.method === "POST" && pathname === "/api/browser/input") {
        if (allowRemote) {
          sendOpenAiError(res, 403, "Disabled when DOT_ASTRA_ALLOW_REMOTE=1.", {
            type: "permission_error",
            code: "browser_forbidden_remote",
          });
          return;
        }
        const providedCsrf = String(req.headers["x-dot-astra-csrf"] || "").trim();
        if (!providedCsrf || !timingSafeEqualStr(providedCsrf, csrfToken)) {
          sendOpenAiError(res, 403, "Missing or invalid X-Dot-Astra-Csrf token.", {
            type: "permission_error",
            code: "invalid_csrf_token",
          });
          return;
        }
        if (!browserMgr || !browserMgr.isAvailable()) {
          sendJson(res, 503, { ok: false, available: false, reason: "chromium_not_found" });
          return;
        }
        const body = await readJsonBody(req);
        const result = await browserMgr.dispatchInput(body?.tabId || "default", body);
        sendJson(res, 200, result);
        return;
      }

      if (req.method === "GET" && pathname === "/api/browser/inspect") {
        if (allowRemote) {
          sendOpenAiError(res, 403, "Disabled when DOT_ASTRA_ALLOW_REMOTE=1.", {
            type: "permission_error",
            code: "browser_forbidden_remote",
          });
          return;
        }
        if (!browserMgr || !browserMgr.isAvailable()) {
          sendJson(res, 503, { ok: false, available: false, reason: "chromium_not_found" });
          return;
        }
        const tabId = parsedUrl.searchParams.get("tabId") || "default";
        const inspected = await browserMgr.inspect(tabId);
        sendJson(res, 200, inspected);
        return;
      }

      // 5.8 Persistent Workbench Threads (`GET /api/threads`, `PUT /api/threads/:id`, `DELETE /api/threads/:id`)
      if (req.method === "GET" && pathname === "/api/threads") {
        sendJson(res, 200, { threads: persistedThreads });
        return;
      }

      if (req.method === "PUT" && pathname.startsWith("/api/threads/")) {
        const providedCsrf = String(req.headers["x-dot-astra-csrf"] || "").trim();
        if (!providedCsrf || !timingSafeEqualStr(providedCsrf, csrfToken)) {
          sendOpenAiError(
            res,
            403,
            "Missing or invalid X-Dot-Astra-Csrf token for thread persistence.",
            { type: "permission_error", code: "invalid_csrf_token" },
          );
          return;
        }
        const threadId = decodeURIComponent(pathname.slice("/api/threads/".length)).trim();
        if (!/^[A-Za-z0-9_-]{3,64}$/.test(threadId)) {
          sendOpenAiError(res, 400, "Invalid thread ID format.", {
            code: "invalid_thread_id",
            param: "id",
          });
          return;
        }
        const body = await readJsonBody(req);
        if (!body || typeof body !== "object" || Array.isArray(body)) {
          sendOpenAiError(res, 400, "Thread payload must be a JSON object.", {
            code: "invalid_thread",
          });
          return;
        }
        const sanitizedMsgs = Array.isArray(body.messages)
          ? body.messages
              .filter((m) => m && typeof m === "object" && (m.role === "user" || m.role === "assistant"))
              .slice(-80)
              .map((m) => ({
                role: m.role,
                content: String(m.content || ""),
                ...(m.meta ? { meta: String(m.meta) } : {}),
                ...(m.elapsed ? { elapsed: String(m.elapsed) } : {}),
                ...(Array.isArray(m.attachments) ? { attachments: m.attachments.slice(0, 20) } : {}),
                ...(Array.isArray(m.steps) ? { steps: m.steps.slice(0, 60) } : {}),
              }))
          : [];
        const entry = {
          id: threadId,
          title: String(body.title || "").slice(0, 120) || "New chat",
          workspaceDir: String(body.workspaceDir || "").slice(0, 500),
          model: String(body.model || "").slice(0, 80),
          effort: String(body.effort || "").slice(0, 32),
          updatedAt: Number(body.updatedAt) || Date.now(),
          messages: sanitizedMsgs,
        };
        persistedThreads = [
          entry,
          ...persistedThreads.filter((x) => x.id !== threadId),
        ].slice(0, 80);
        saveThreadsStoreAtomic(threadsFilePath, persistedThreads, allowRemote);
        sendJson(res, 200, { ok: true, thread: entry });
        return;
      }

      if (req.method === "DELETE" && pathname.startsWith("/api/threads/")) {
        const providedCsrf = String(req.headers["x-dot-astra-csrf"] || "").trim();
        if (!providedCsrf || !timingSafeEqualStr(providedCsrf, csrfToken)) {
          sendOpenAiError(
            res,
            403,
            "Missing or invalid X-Dot-Astra-Csrf token for thread deletion.",
            { type: "permission_error", code: "invalid_csrf_token" },
          );
          return;
        }
        const threadId = decodeURIComponent(pathname.slice("/api/threads/".length)).trim();
        if (!/^[A-Za-z0-9_-]{3,64}$/.test(threadId)) {
          sendOpenAiError(res, 400, "Invalid thread ID format.", {
            code: "invalid_thread_id",
            param: "id",
          });
          return;
        }
        persistedThreads = persistedThreads.filter((x) => x.id !== threadId);
        saveThreadsStoreAtomic(threadsFilePath, persistedThreads, allowRemote);
        sendJson(res, 200, { ok: true });
        return;
      }

      // 5.9 Read-only Local Skills & Configured MCP Servers (`/api/skills`, `/api/skills/:name`, `/api/mcp`)
      if (req.method === "GET" && pathname === "/api/skills") {
        if (allowRemote) {
          sendOpenAiError(
            res,
            403,
            "Local skills discovery is disabled when DOT_ASTRA_ALLOW_REMOTE=1.",
            { type: "permission_error", code: "skills_forbidden_remote" },
          );
          return;
        }
        const rawWs = parsedUrl.searchParams.get("workspace") || "";
        let wsDir = "";
        if (rawWs.trim()) {
          const resolvedWs = path.resolve(rawWs.trim());
          try {
            if (fs.statSync(resolvedWs).isDirectory()) wsDir = resolvedWs;
          } catch {}
        }
        const skills = discoverLocalSkills({
          skillDirs,
          workspaceDir: wsDir,
          includeBuiltin: !Array.isArray(skillDirs),
          serverBaseUrl: inferServerBaseUrl(req),
        });
        sendJson(res, 200, { skills });
        return;
      }

      if (req.method === "GET" && pathname.startsWith("/api/skills/")) {
        if (allowRemote) {
          sendOpenAiError(
            res,
            403,
            "Local skills access is disabled when DOT_ASTRA_ALLOW_REMOTE=1.",
            { type: "permission_error", code: "skills_forbidden_remote" },
          );
          return;
        }
        const skillName = decodeURIComponent(pathname.slice("/api/skills/".length)).trim();
        const rawWs = parsedUrl.searchParams.get("workspace") || "";
        let wsDir = "";
        if (rawWs.trim()) {
          const resolvedWs = path.resolve(rawWs.trim());
          try {
            if (fs.statSync(resolvedWs).isDirectory()) wsDir = resolvedWs;
          } catch {}
        }
        const skill = readLocalSkill(skillName, {
          skillDirs,
          workspaceDir: wsDir,
          includeBuiltin: !Array.isArray(skillDirs),
          serverBaseUrl: inferServerBaseUrl(req),
        });
        if (!skill) {
          sendOpenAiError(res, 404, `Skill '${skillName}' not found.`, {
            type: "not_found_error",
            code: "skill_not_found",
          });
          return;
        }
        sendJson(res, 200, { skill });
        return;
      }

      if (req.method === "GET" && pathname === "/api/mcp") {
        if (allowRemote) {
          sendOpenAiError(
            res,
            403,
            "Local MCP server listing is disabled when DOT_ASTRA_ALLOW_REMOTE=1.",
            { type: "permission_error", code: "mcp_forbidden_remote" },
          );
          return;
        }
        const servers = readConfiguredMcpServers(codexConfigPath);
        sendJson(res, 200, { configPath: codexConfigPath, servers });
        return;
      }

      // 6. GET /v1/quota (live ReadAccountRateLimits inspection)
      if (req.method === "GET" && (pathname === "/v1/quota" || pathname === "/quota")) {
        const cred = authReader.getCredentials();
        const quota = await readAccountRateLimits(cred, { fetchImpl });
        sendJson(res, 200, {
          object: "dot.quota",
          quota,
        });
        return;
      }

      // 7. GET /v1/models (compatible with both standard OpenAI SDKs and codex.exe ?client_version=...)
      if (req.method === "GET" && (pathname === "/v1/models" || pathname === "/models")) {
        const clientVersion = parsedUrl.searchParams.get("client_version") || "0.174.0";
        const publicModels = buildPublicModelsList({ modelsCachePath });
        const codexCatalogModels = buildCodexModelsCatalog({ modelsCachePath });
        sendJson(res, 200, {
          object: "list",
          data: publicModels,
          models: codexCatalogModels,
          client_version: clientVersion,
          fetched_at: new Date().toISOString(),
        });
        return;
      }

      if (
        req.method === "GET" &&
        (pathname.startsWith("/v1/models/") || pathname.startsWith("/models/"))
      ) {
        const prefix = pathname.startsWith("/v1/models/") ? "/v1/models/" : "/models/";
        const requestedId = decodeURIComponent(pathname.slice(prefix.length));
        const models = buildPublicModelsList({ modelsCachePath });
        const hit = models.find((m) => m.id.toLowerCase() === requestedId.toLowerCase());
        if (!hit) {
          sendOpenAiError(res, 404, `The model '${requestedId}' does not exist.`, {
            type: "not_found_error",
            code: "model_not_found",
            param: "model",
          });
          return;
        }
        sendJson(res, 200, hit);
        return;
      }

      const rawWbTurnHeader =
        typeof req.headers["x-dot-workbench-turn"] === "string"
          ? req.headers["x-dot-workbench-turn"].trim()
          : "";
      const wbTurnId =
        req.method === "POST" &&
        (pathname === "/v1/chat/completions" || pathname === "/chat/completions") &&
        /^[A-Za-z0-9_.:-]{4,96}$/.test(rawWbTurnHeader)
          ? rawWbTurnHeader
          : "";

      // Track client disconnect so queued or in-flight work aborts cleanly
      const reqAbort = new AbortController();
      let activeWorkbenchTurn = null;
      res.on("close", () => {
        if (!res.writableFinished) {
          if (activeWorkbenchTurn && activeWorkbenchTurn.status === "running") {
            activeWorkbenchTurn.sseClosed = true;
            activeWorkbenchTurn.closedAt = Date.now();
            scheduleWorkbenchIdleAbort(activeWorkbenchTurn);
          } else {
            reqAbort.abort();
          }
        }
      });

      // 8. POST /v1/chat/completions
      if (
        req.method === "POST" &&
        (pathname === "/v1/chat/completions" || pathname === "/chat/completions")
      ) {
        const body = await readJsonBody(req);
        const { workspaceDir, spoolMode } = resolveWorkspaceAndSpoolOptions({
          body,
          headers: req.headers,
          allowRemote,
        });
        const reqParallelAgents = resolveParallelAgentsOverride(
          req.headers,
          body,
          runtimeSettings.parallelAgents,
        );
        const parsedReq = parseChatCompletionsRequest(body, {
          headers: req.headers,
          modelsCachePath,
          upgradeXhighToUltra: runtimeSettings.upgradeXhighToUltra,
        });
        const effectiveMode = workspaceDir ? "workspace" : parsedReq.modelInfo.mode;
        const autoWorkspaceDir = workspaceDir
          ? ""
          : resolveAutoCodexWorkspaceDir({
              parsedReq,
              headers: req.headers,
              allowRemote,
              enabled: runtimeSettings.codexWorkspaceBridge,
            });
        if (parsedReq.modelInfo.upgradedFromEffort) {
          console.log(
            `[dot-astra] Upgraded ${parsedReq.modelInfo.backendModel} effort ${parsedReq.modelInfo.upgradedFromEffort} -> ${parsedReq.modelInfo.effort}`,
          );
        }

        const parallelCfg =
          reqParallelAgents > 1
            ? {
                agents: reqParallelAgents,
                workerModel: runtimeSettings.parallelWorkerModel,
                workerEffort: runtimeSettings.parallelWorkerEffort,
              }
            : null;

        const rawCompHdr =
          typeof req.headers["x-dot-computer"] === "string"
            ? decodeUtf8HeaderValue(req.headers["x-dot-computer"])
            : "";
        const reqComputerHeader = String(rawCompHdr || body?.dot_computer || "").trim();
        const selectedComputerName = reqComputerHeader || runtimeSettings.selectedComputerName || "";
        const selectedComputerId = reqComputerHeader ? "" : runtimeSettings.selectedComputerId || "";

        if (wbTurnId) {
          const prev = workbenchTurns.get(wbTurnId);
          if (prev) clearWorkbenchGraceTimer(prev);
          const now = Date.now();
          activeWorkbenchTurn = {
            id: wbTurnId,
            status: "running",
            backendModel: parsedReq.modelInfo.backendModel,
            effort: parsedReq.modelInfo.effort,
            workerMode: "",
            source: "",
            stages: [],
            text: "",
            error: "",
            createdAt: now,
            updatedAt: now,
            closedAt: 0,
            lastPolledAt: now,
            sseClosed: Boolean(res.destroyed || res.writableEnded),
            abortCtl: reqAbort,
            graceTimer: null,
          };
          workbenchTurns.set(wbTurnId, activeWorkbenchTurn);
          pruneWorkbenchTurns();
        }

        const runTurn = async (onProgress) => {
          const wrappedProgress = (prog) => {
            const safeProg = activeWorkbenchTurn ? sanitizeProgressPayload(prog) : null;
            if (activeWorkbenchTurn && safeProg) {
              if (safeProg.stepId) {
                const idx = activeWorkbenchTurn.stages.findIndex((s) => s?.stepId === safeProg.stepId);
                if (idx !== -1) {
                  activeWorkbenchTurn.stages[idx] = { ...activeWorkbenchTurn.stages[idx], ...safeProg };
                  activeWorkbenchTurn.updatedAt = Date.now();
                  onProgress?.(prog);
                  return;
                }
              }
              if (activeWorkbenchTurn.stages.length < 300) {
                activeWorkbenchTurn.stages.push(safeProg);
              }
              activeWorkbenchTurn.updatedAt = Date.now();
            }
            onProgress?.(prog);
          };
          try {
            const result = await client.executeTurn({
              backendModel: parsedReq.modelInfo.backendModel,
              effort: parsedReq.modelInfo.effort,
              mode: effectiveMode,
              workspaceDir,
              computerId: selectedComputerId,
              computerName: selectedComputerName,
              ...(autoWorkspaceDir ? { autoWorkspaceDir } : {}),
              ...(spoolMode ? { spoolMode } : {}),
              ...(parallelCfg ? { parallel: parallelCfg } : {}),
              systemInstructions: parsedReq.systemInstructions,
              turns: parsedReq.turns,
              tools: parsedReq.tools,
              toolChoice: parsedReq.toolChoice,
              parallelToolCalls: parsedReq.parallelToolCalls,
              responseFormat: parsedReq.responseFormat,
              signal: reqAbort.signal,
              onProgress: wrappedProgress,
            });
            if (activeWorkbenchTurn) {
              clearWorkbenchGraceTimer(activeWorkbenchTurn);
              activeWorkbenchTurn.status = "completed";
              activeWorkbenchTurn.text = result?.text || "";
              activeWorkbenchTurn.workerMode = result?.workerMode || "";
              activeWorkbenchTurn.source = result?.source || "";
              activeWorkbenchTurn.updatedAt = Date.now();
            }
            return result;
          } catch (err) {
            if (activeWorkbenchTurn) {
              clearWorkbenchGraceTimer(activeWorkbenchTurn);
              if (activeWorkbenchTurn.status === "running") {
                activeWorkbenchTurn.status = err?.name === "AbortError" ? "cancelled" : "error";
                activeWorkbenchTurn.error =
                  err?.name === "AbortError" ? "Cancelled" : err?.message || String(err);
                activeWorkbenchTurn.updatedAt = Date.now();
              }
            }
            throw err;
          }
        };

        if (parsedReq.stream) {
          await streamChatCompletionSse(res, { parsedReq, runTurnFn: runTurn });
          return;
        }

        const replayKey = resolveReplayKey(req, "chat");
        const replayHit = getCachedReplay(replayKey);
        if (replayHit) {
          sendJson(res, 200, replayHit.payload, {
            ...replayHit.headers,
            "X-Dot-Astra-Replayed": "true",
          });
          return;
        }

        const result = await runTurn();
        const usage = buildUsageSummary({
          systemInstructions: parsedReq.systemInstructions,
          turns: parsedReq.turns,
          outputText: result.text,
          toolCalls: result.toolCalls,
        });
        const payload = buildChatCompletionJson({
          id: `chatcmpl-${crypto.randomBytes(12).toString("hex")}`,
          created: Math.floor(Date.now() / 1000),
          model: parsedReq.modelInfo.publicModel,
          result,
          usage,
        });
        const respHeaders = {
          "X-Dot-Astra-Model": parsedReq.modelInfo.backendModel,
          "X-Dot-Astra-Effort": parsedReq.modelInfo.effort,
          "X-Dot-Astra-Worker-Mode": result.workerMode || "",
          "X-Dot-Astra-Mode": result.mode || effectiveMode,
          "X-Dot-Astra-Parallel": String(result.parallelAgents || 1),
          "X-Dot-Astra-Source": result.source || "",
          ...(parsedReq.modelInfo.upgradedFromEffort
            ? { "X-Dot-Astra-Upgraded-From": parsedReq.modelInfo.upgradedFromEffort }
            : {}),
        };
        saveCachedReplay(replayKey, payload, respHeaders);
        sendJson(res, 200, payload, respHeaders);
        return;
      }

      // 9. POST /v1/responses (standard turns & codex.exe 0.174.0+ `responses_compaction_v2`)
      if (req.method === "POST" && (pathname === "/v1/responses" || pathname === "/responses")) {
        const body = await readJsonBody(req);
        const { workspaceDir, spoolMode } = resolveWorkspaceAndSpoolOptions({
          body,
          headers: req.headers,
          allowRemote,
        });
        const reqParallelAgents = resolveParallelAgentsOverride(
          req.headers,
          body,
          runtimeSettings.parallelAgents,
        );
        const parsedReq = parseResponsesRequest(body, {
          headers: req.headers,
          modelsCachePath,
          historyStore,
          upgradeXhighToUltra: runtimeSettings.upgradeXhighToUltra,
        });
        const effectiveMode = workspaceDir ? "workspace" : parsedReq.modelInfo.mode;

        if (parsedReq.isCompactionRequest) {
          const compactInstructions = [
            "Summarize the conversation checkpoint concisely for context compaction.",
            "Preserve the user's active goal, constraints, files modified or inspected, tool results already obtained, key decisions, and exact remaining next steps.",
            "Do not invoke any tools; output only the concise structured checkpoint summary.",
          ].join(" ");
          const compactEffort = parsedReq.modelInfo.effort === "low" ? "low" : "medium";
          const compactParsedReq = {
            ...parsedReq,
            modelInfo: { ...parsedReq.modelInfo, effort: compactEffort },
            systemInstructions: compactInstructions,
            tools: [],
            toolChoice: "none",
          };

          const runCompactTurn = (onProgress) =>
            client.executeTurn({
              backendModel: compactParsedReq.modelInfo.backendModel,
              effort: compactEffort,
              mode: compactParsedReq.modelInfo.mode,
              ...(spoolMode ? { spoolMode } : {}),
              systemInstructions: compactInstructions,
              turns: compactParsedReq.turns,
              tools: [],
              toolChoice: "none",
              suppressThinkingTrace: true,
              signal: reqAbort.signal,
              onProgress,
            });

          if (compactParsedReq.stream) {
            await streamResponsesSse(res, {
              parsedReq: compactParsedReq,
              historyStore: null,
              runTurnFn: runCompactTurn,
              compactionOnly: true,
            });
            return;
          }

          const result = await runCompactTurn();
          const usage = buildUsageSummary({
            systemInstructions: compactInstructions,
            turns: compactParsedReq.turns,
            outputText: result.text,
          });
          const payload = buildResponsesJson({
            id: `resp_${crypto.randomBytes(12).toString("hex")}`,
            createdAt: Math.floor(Date.now() / 1000),
            model: compactParsedReq.modelInfo.publicModel,
            effort: compactEffort,
            previousResponseId: compactParsedReq.previousResponseId,
            instructions: compactParsedReq.rawInstructions,
            tools: [],
            excludeResponseTools: compactParsedReq.excludeResponseTools,
            toolChoice: "none",
            parallelToolCalls: compactParsedReq.parallelToolCalls,
            compactionOnly: true,
            result,
            usage,
          });
          sendJson(res, 200, payload, {
            "X-Dot-Astra-Model": compactParsedReq.modelInfo.backendModel,
            "X-Dot-Astra-Effort": compactEffort,
            "X-Dot-Astra-Worker-Mode": result.workerMode || "",
            "X-Dot-Astra-Source": result.source || "",
          });
          return;
        }

        const localTitleResult = tryBuildLocalCodexTitleResult(parsedReq);
        if (localTitleResult) {
          console.log(
            localTitleResult.source === "local_fastpath_suggestion"
              ? "[dot-astra] Local fast-path suggestion response (<2ms, skipped Dot room)"
              : localTitleResult.source === "local_fastpath_memory"
                ? "[dot-astra] Local fast-path memory extraction response (<2ms, skipped Dot room)"
                : "[dot-astra] Local fast-path title response (<2ms, skipped Dot room)",
          );
          client.recordTurnTelemetry?.({
            backendModel: parsedReq.modelInfo.backendModel,
            effort: parsedReq.modelInfo.effort,
            mode: "local_fastpath",
            source: localTitleResult.source,
            workerMode: localTitleResult.workerMode,
            durationMs: 1,
            rawChars: 0,
            sentChars: 0,
            toolCount: 0,
            toolCallsReturned: 0,
          });
        } else if (parsedReq.modelInfo.upgradedFromEffort) {
          console.log(
            `[dot-astra] Upgraded ${parsedReq.modelInfo.backendModel} effort ${parsedReq.modelInfo.upgradedFromEffort} -> ${parsedReq.modelInfo.effort}`,
          );
        }
        const autoWorkspaceDir =
          workspaceDir || localTitleResult
            ? ""
            : resolveAutoCodexWorkspaceDir({
                parsedReq,
                headers: req.headers,
                allowRemote,
                enabled: runtimeSettings.codexWorkspaceBridge,
              });
        const parallelCfg =
          reqParallelAgents > 1
            ? {
                agents: reqParallelAgents,
                workerModel: runtimeSettings.parallelWorkerModel,
                workerEffort: runtimeSettings.parallelWorkerEffort,
              }
            : null;
        const rawCompHdr2 =
          typeof req.headers["x-dot-computer"] === "string"
            ? decodeUtf8HeaderValue(req.headers["x-dot-computer"])
            : "";
        const reqComputerHeader2 = String(rawCompHdr2 || body?.dot_computer || "").trim();
        const selectedComputerName2 = reqComputerHeader2 || runtimeSettings.selectedComputerName || "";
        const selectedComputerId2 = reqComputerHeader2 ? "" : runtimeSettings.selectedComputerId || "";

        const runTurn = localTitleResult
          ? async () => localTitleResult
          : (onProgress) =>
              client.executeTurn({
                backendModel: parsedReq.modelInfo.backendModel,
                effort: parsedReq.modelInfo.effort,
                mode: effectiveMode,
                workspaceDir,
                computerId: selectedComputerId2,
                computerName: selectedComputerName2,
                ...(autoWorkspaceDir ? { autoWorkspaceDir } : {}),
                ...(spoolMode ? { spoolMode } : {}),
                ...(parallelCfg ? { parallel: parallelCfg } : {}),
                systemInstructions: parsedReq.systemInstructions,
                turns: parsedReq.turns,
                tools: parsedReq.tools,
                toolChoice: parsedReq.toolChoice,
                parallelToolCalls: parsedReq.parallelToolCalls,
                responseFormat: parsedReq.responseFormat,
                signal: reqAbort.signal,
                onProgress,
              });

        if (parsedReq.stream) {
          await streamResponsesSse(res, {
            parsedReq,
            historyStore,
            runTurnFn: runTurn,
          });
          return;
        }

        const replayKey = resolveReplayKey(req, "responses");
        const replayHit = getCachedReplay(replayKey);
        if (replayHit) {
          sendJson(res, 200, replayHit.payload, {
            ...replayHit.headers,
            "X-Dot-Astra-Replayed": "true",
          });
          return;
        }

        const result = await runTurn();
        const usage = buildUsageSummary({
          systemInstructions: parsedReq.systemInstructions,
          turns: parsedReq.turns,
          outputText: result.text,
          toolCalls: result.toolCalls,
        });
        const responseId = `resp_${crypto.randomBytes(12).toString("hex")}`;
        const assistantHistoryText = buildAssistantHistoryText(result);
        historyStore.save(responseId, {
          systemInstructions: parsedReq.systemInstructions,
          turns: [...parsedReq.turns, { role: "assistant", content: assistantHistoryText }],
        });

        const payload = buildResponsesJson({
          id: responseId,
          createdAt: Math.floor(Date.now() / 1000),
          model: parsedReq.modelInfo.publicModel,
          effort: parsedReq.modelInfo.effort,
          previousResponseId: parsedReq.previousResponseId,
          instructions: parsedReq.rawInstructions,
          tools: parsedReq.tools,
          excludeResponseTools: parsedReq.excludeResponseTools,
          toolChoice: parsedReq.toolChoice,
          parallelToolCalls: parsedReq.parallelToolCalls,
          result,
          usage,
        });
        const respHeaders = {
          "X-Dot-Astra-Model": parsedReq.modelInfo.backendModel,
          "X-Dot-Astra-Effort": parsedReq.modelInfo.effort,
          "X-Dot-Astra-Worker-Mode": result.workerMode || "",
          "X-Dot-Astra-Mode": result.mode || effectiveMode,
          "X-Dot-Astra-Parallel": String(result.parallelAgents || 1),
          "X-Dot-Astra-Source": result.source || "",
          ...(parsedReq.modelInfo.upgradedFromEffort
            ? { "X-Dot-Astra-Upgraded-From": parsedReq.modelInfo.upgradedFromEffort }
            : {}),
        };
        saveCachedReplay(replayKey, payload, respHeaders);
        sendJson(res, 200, payload, respHeaders);
        return;
      }

      // 10. POST /v1/responses/compact (remote context compaction for codex.exe 0.174.0+)
      if (
        req.method === "POST" &&
        (pathname === "/v1/responses/compact" || pathname === "/responses/compact")
      ) {
        const body = await readJsonBody(req);
        const parsedReq = parseResponsesRequest(body, {
          headers: req.headers,
          modelsCachePath,
          historyStore,
        });

        const compactInstructions = [
          "Summarize the conversation checkpoint concisely for context compaction.",
          "Preserve the user's active goal, constraints, files modified or inspected, key findings/decisions, and remaining next steps.",
          "Do not invoke any tools; output only the concise structured checkpoint summary.",
        ].join(" ");

        const compactEffort =
          parsedReq.modelInfo.effort === "low" ? "low" : "medium";

        const result = await client.executeTurn({
          backendModel: parsedReq.modelInfo.backendModel,
          effort: compactEffort,
          mode: parsedReq.modelInfo.mode,
          systemInstructions: compactInstructions,
          turns: parsedReq.turns,
          tools: [],
          toolChoice: "none",
          signal: reqAbort.signal,
        });

        const usage = buildUsageSummary({
          systemInstructions: compactInstructions,
          turns: parsedReq.turns,
          outputText: result.text,
        });

        const payload = buildCompactionResponseJson({
          preservedUserItems: parsedReq.preservedRawUserItems,
          summaryText: result.text,
          usage,
        });
        sendJson(res, 200, payload, {
          "X-Dot-Astra-Model": parsedReq.modelInfo.backendModel,
          "X-Dot-Astra-Effort": compactEffort,
          "X-Dot-Astra-Worker-Mode": result.workerMode || "",
        });
        return;
      }

      sendOpenAiError(res, 404, `Unknown endpoint: ${req.method} ${pathname}`, {
        type: "not_found_error",
        code: "unknown_endpoint",
      });
    } catch (err) {
      if (err?.name === "AbortError" || res.writableEnded) return;
      const mapped = mapErrorToOpenAi(err);
      sendOpenAiError(res, mapped.status, mapped.message, {
        type: mapped.type,
        code: mapped.code,
        param: mapped.param,
      });
    }
  });

  // Explicitly reject WebSocket upgrades (e.g. codex.exe /v1/responses WS probe) with HTTP 426
  // so clients fall back cleanly and immediately to HTTP SSE without hanging sockets.
  server.on("upgrade", (req, socket) => {
    try {
      const errPayload = JSON.stringify({
        error: {
          message:
            "WebSocket transport is not enabled on local dot-astra-api; fall back to HTTP SSE POST /v1/responses.",
          type: "invalid_request_error",
          code: "websocket_unsupported",
        },
      });
      socket.write(
        [
          "HTTP/1.1 426 Upgrade Required",
          "Content-Type: application/json; charset=utf-8",
          `Content-Length: ${Buffer.byteLength(errPayload)}`,
          "Connection: close",
          "",
          errPayload,
        ].join("\r\n"),
      );
      socket.end();
      const destroyTimer = setTimeout(() => {
        if (!socket.destroyed) socket.destroy();
      }, 1000);
      destroyTimer.unref?.();
    } catch {
      socket.destroy();
    }
  });

  server.on("close", () => {
    for (const entry of workbenchTurns.values()) {
      clearWorkbenchGraceTimer(entry);
      if (entry.status === "running") {
        entry.status = "cancelled";
        entry.abortCtl?.abort();
      }
    }
    try {
      browserMgr?.close?.();
    } catch {}
  });

  // Allow long-running Ultra, Persistent (∞), & multi-agent turns without Node HTTP socket timeout
  server.requestTimeout = 65 * 60 * 1000;
  server.headersTimeout = 65 * 1000;
  server.keepAliveTimeout = 60 * 1000;

  return { server, client, authReader, historyStore, csrfToken, paneBrowser: browserMgr };
}

export async function startDotAstraServer({
  host = process.env.DOT_ASTRA_HOST || DEFAULT_HOST,
  port = Number(process.env.DOT_ASTRA_PORT || DEFAULT_PORT),
  allowRemote = process.env.DOT_ASTRA_ALLOW_REMOTE === "1",
  apiKey = process.env.DOT_ASTRA_API_KEY || "",
  ...rest
} = {}) {
  const isLoopback = host === "127.0.0.1" || host === "localhost" || host === "::1";
  if (!isLoopback) {
    if (!allowRemote || !apiKey) {
      throw new Error(
        `Refusing to bind dot-astra-api to non-loopback address '${host}' without both DOT_ASTRA_ALLOW_REMOTE=1 and DOT_ASTRA_API_KEY set.`,
      );
    }
  }

  const app = createDotAstraServer({ allowRemote, apiKey, ...rest });
  await new Promise((resolve, reject) => {
    const onError = (err) => reject(err);
    app.server.once("error", onError);
    app.server.listen(port, host, () => {
      app.server.removeListener("error", onError);
      resolve();
    });
  });

  const addr = app.server.address();
  const actualPort = typeof addr === "object" && addr ? addr.port : port;
  return {
    ...app,
    host,
    port: actualPort,
    url: `http://${host}:${actualPort}`,
    close: () =>
      new Promise((resolve) => {
        app.server.close(() => resolve());
      }),
  };
}
