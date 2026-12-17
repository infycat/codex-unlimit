import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ASB_BASE_URL, buildAsbAeonHeaders } from "./quota.mjs";
import {
  buildContinuationPrompt,
  buildDotRoomEnvelope,
  buildDotSpoolEnvelope,
  buildInnerTaskPayload,
  buildRecoveryNudgePrompt,
  buildSubagentThinkingTraceDirective,
  DEFAULT_MAX_ENVELOPE_CHARS,
  extractAstraThinkingTrace,
  extractTaggedPayload,
  generateTurnNonce,
  hasForeignAstraMarker,
  isLikelyShortAckMessage,
  parseExtractedToolCalls,
  PENDING_AGENTS_TOKEN,
  resolveParallelPlan,
  stripCodexWrapperTurns,
} from "./prompt-protocol.mjs";
import {
  DEFAULT_SPOOL_DIR,
  normalizeTraceStep,
  prepareSpoolExchange,
  prepareTraceFile,
  readSettledSpoolOutput,
  watchSpoolOutput,
  watchTraceFile,
  watchWorkspaceFiles,
} from "./spool.mjs";

export const DOT_BACKEND_API = "https://chatgpt.com/backend-api";
export const WORKER_DOT_DISPLAY_NAME = "Astra-API-Worker";
export const MAX_CALPICO_MESSAGES_LIMIT = 32;
export const WORKER_PROVISION_RETRY_TTL_MS = 24 * 60 * 60 * 1000;
export const CELSIUS_WS_URL_TTL_MS = 20 * 60 * 1000;
export const COMPUTER_CACHE_TTL_MS = 60 * 1000;
export const TARGET_CACHE_TTL_MS = 5 * 60 * 1000;
export const DEFAULT_POST_SEND_DISPATCH_GRACE_MS = 5000;
export const DEFAULT_MAX_PENDING_CONTINUATIONS = 20;
export const MAX_PENDING_RECHECK_DELAY_MS = 20_000;

export function isPendingAgentsSignal(text, { isOrchestratedTurn = false } = {}) {
  const raw = String(text || "").trim();
  if (!raw) return false;
  const upper = raw.toUpperCase();
  if (
    upper === PENDING_AGENTS_TOKEN ||
    upper.startsWith(`${PENDING_AGENTS_TOKEN}\n`) ||
    upper.startsWith(`${PENDING_AGENTS_TOKEN} `)
  ) {
    return true;
  }
  if (
    isOrchestratedTurn &&
    raw.length < 220 &&
    /(整合代理尚未|子代理尚未|agent(?:s)? (?:is |are )?(?:still running|not (?:yet )?(?:finished|complete|completed|returned))|still waiting (?:for|on) (?:the )?(?:subagent|integrator|agent)|(?:subagent|integrator).{0,32}(?:尚未|還沒|还没|not (?:yet )?(?:finished|complete|completed|returned)|still running)|整合代理.{0,32}(?:尚未|還沒|还没))/i.test(
      raw,
    )
  ) {
    return true;
  }
  return false;
}

const CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36";

export class DotUpstreamError extends Error {
  constructor(message, { httpStatus = 502, code = "dot_upstream_error", body = null } = {}) {
    super(message);
    this.name = "DotUpstreamError";
    this.httpStatus = httpStatus;
    this.code = code;
    this.body = body;
  }
}

/**
 * Strict FIFO Single-Flight queue.
 * - Immediately removes callers that abort while waiting in queue before reaching the front.
 * - Runs an optional post-task cleanup hook inside the lock before releasing to the next waiter
 *   (used to guarantee the Dot root thread returns to `idle` even if an in-flight caller disconnects).
 */
export class SingleFlightQueue {
  constructor() {
    this._inFlight = false;
    this._waiters = [];
  }

  get inFlight() {
    return this._inFlight;
  }

  get pendingCount() {
    return this._waiters.length;
  }

  enqueue(fn, { signal, afterTurnHook, priority = "normal" } = {}) {
    if (signal?.aborted) {
      const err = new Error("Request aborted before entering queue");
      err.name = "AbortError";
      return Promise.reject(err);
    }

    const normPriority = priority === "low" ? "low" : "normal";
    return new Promise((resolve, reject) => {
      const entry = {
        fn,
        signal,
        afterTurnHook,
        priority: normPriority,
        resolve,
        reject,
        cancelled: false,
        onAbort: null,
      };

      if (signal) {
        entry.onAbort = () => {
          if (entry.cancelled) return;
          const idx = this._waiters.indexOf(entry);
          if (idx !== -1) {
            entry.cancelled = true;
            this._waiters.splice(idx, 1);
            const err = new Error("Request aborted while waiting in single-flight queue");
            err.name = "AbortError";
            reject(err);
          }
        };
        signal.addEventListener("abort", entry.onAbort, { once: true });
      }

      if (normPriority !== "low") {
        const firstLowIdx = this._waiters.findIndex((w) => w.priority === "low");
        if (firstLowIdx !== -1) {
          this._waiters.splice(firstLowIdx, 0, entry);
        } else {
          this._waiters.push(entry);
        }
      } else {
        this._waiters.push(entry);
      }
      this._pump();
    });
  }

  async _pump() {
    if (this._inFlight) return;
    while (this._waiters.length > 0) {
      const entry = this._waiters.shift();
      if (!entry || entry.cancelled) continue;
      if (entry.signal && entry.onAbort) {
        entry.signal.removeEventListener("abort", entry.onAbort);
      }
      if (entry.signal?.aborted) {
        const err = new Error("Request aborted before turn execution");
        err.name = "AbortError";
        entry.reject(err);
        continue;
      }

      this._inFlight = true;
      let turnStarted = false;
      try {
        turnStarted = true;
        const result = await entry.fn();
        entry.resolve(result);
      } catch (err) {
        entry.reject(err);
      } finally {
        if (turnStarted && typeof entry.afterTurnHook === "function") {
          try {
            await entry.afterTurnHook();
          } catch {
            // Best-effort post-turn barrier; next request also enforces pre-send idle barrier.
          }
        }
        this._inFlight = false;
      }
    }
  }
}

export function clampCalpicoLimit(limit = 16) {
  const n = Number(limit);
  if (!Number.isFinite(n) || n <= 0) return 16;
  return Math.min(MAX_CALPICO_MESSAGES_LIMIT, Math.max(1, Math.floor(n)));
}

/**
 * Distinguishes Dot's messages from human owner messages in Calpico rooms.
 * Measured live: in `/backend-api/messaging/rooms/{roomId}/messages`, BOTH human and Dot messages
 * have `role: "user"`, while Dot messages have `account_user_id: "calpico-member-..."`
 * (and `message_metadata.turn_trigger`), whereas human messages have `account_user_id: "user-..."`.
 */
export function isDotBotMessage(rawMsg, ownerUserId = "") {
  if (!rawMsg || typeof rawMsg !== "object") return false;
  if (rawMsg.deleted_at || rawMsg.deleted) return false;
  if (rawMsg.speaker === "dot") return true;
  if (rawMsg.speaker === "user") return false;

  const acctUser = String(rawMsg.account_user_id || "").trim();
  if (acctUser.startsWith("calpico-member-")) return true;
  if (acctUser.startsWith("user-")) return false;
  if (ownerUserId && acctUser === ownerUserId) return false;

  const role = String(rawMsg.role || "").toLowerCase();
  if (role === "assistant" || role === "bot" || role === "dot") return true;

  const trigger = rawMsg.message_metadata?.turn_trigger;
  if (typeof trigger === "string" && trigger.length > 0 && !rawMsg.request_id) {
    return true;
  }
  return false;
}

export function normalizeCalpicoMessage(rawMsg) {
  if (!rawMsg || typeof rawMsg !== "object") return null;
  const id = String(rawMsg.id || "").trim();
  const text =
    typeof rawMsg.content?.text === "string"
      ? rawMsg.content.text
      : typeof rawMsg.text === "string"
        ? rawMsg.text
        : "";
  let createdAtMs = 0;
  if (typeof rawMsg.created_at === "string") {
    const t = Date.parse(rawMsg.created_at);
    if (Number.isFinite(t)) createdAtMs = t;
  } else if (typeof rawMsg.at === "number" && Number.isFinite(rawMsg.at)) {
    createdAtMs = rawMsg.at > 1e12 ? rawMsg.at : rawMsg.at * 1000;
  }
  return {
    id,
    text,
    createdAtMs,
    accountUserId: String(rawMsg.account_user_id || ""),
    turnTrigger: String(rawMsg.message_metadata?.turn_trigger || ""),
    raw: rawMsg,
  };
}

function sleepWithSignal(ms, signal) {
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
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
  });
}

export class DotZeroQuotaClient {
  constructor(rawOpts = {}) {
    const {
      authReader,
      stateFilePath = path.resolve(import.meta.dirname, "..", ".dot-worker-state.json"),
      fetchImpl = fetch,
      webSocketImpl = globalThis.WebSocket,
      dotApiBase = DOT_BACKEND_API,
      asbBaseUrl = ASB_BASE_URL,
      pollIntervalMs = 1800,
      turnTimeoutMs = 1_200_000,
      idleWaitTimeoutMs = 180_000,
      postSendDispatchGraceMs = DEFAULT_POST_SEND_DISPATCH_GRACE_MS,
      maxPendingContinuations = DEFAULT_MAX_PENDING_CONTINUATIONS,
      enableCelsiusWs = true,
      enableRoomLiveStream,
      enableLiveTopicTrace,
      enableLocalTrace = true,
      spoolMode = process.env.DOT_ASTRA_SPOOL_MODE || "off",
      spoolDir = process.env.DOT_ASTRA_SPOOL_DIR || DEFAULT_SPOOL_DIR,
      spoolMinChars = Number(process.env.DOT_ASTRA_SPOOL_MIN_CHARS) || 12_000,
    } = rawOpts || {};
    this._hasCustomTurnTimeout = rawOpts?.turnTimeoutMs !== undefined;
    this._hasCustomMaxContinuations = rawOpts?.maxPendingContinuations !== undefined;
    if (!authReader) {
      throw new Error("DotZeroQuotaClient requires an authReader");
    }
    this.authReader = authReader;
    this.stateFilePath = stateFilePath;
    this.fetchImpl = fetchImpl;
    this.webSocketImpl = webSocketImpl;
    this.dotApiBase = dotApiBase.replace(/\/+$/, "");
    this.asbBaseUrl = asbBaseUrl.replace(/\/+$/, "");
    this.pollIntervalMs = pollIntervalMs;
    this.turnTimeoutMs = turnTimeoutMs;
    this.idleWaitTimeoutMs = idleWaitTimeoutMs;
    this.postSendDispatchGraceMs = postSendDispatchGraceMs;
    this.maxPendingContinuations =
      Number.isInteger(Number(maxPendingContinuations)) && Number(maxPendingContinuations) >= 0
        ? Number(maxPendingContinuations)
        : DEFAULT_MAX_PENDING_CONTINUATIONS;
    this.enableCelsiusWs = enableCelsiusWs;
    this.enableRoomLiveStream = enableRoomLiveStream ?? (this.fetchImpl === fetch);
    this.enableLiveTopicTrace =
      enableLiveTopicTrace ?? (this.fetchImpl === fetch && this.pollIntervalMs >= 200);
    this.enableLocalTrace = enableLocalTrace !== false;
    const rawSpoolMode = String(spoolMode || "off").trim().toLowerCase();
    this.spoolMode = rawSpoolMode === "auto" || rawSpoolMode === "on" ? rawSpoolMode : "off";
    this.spoolDir = spoolDir;
    this.spoolMinChars =
      Number.isFinite(Number(spoolMinChars)) && Number(spoolMinChars) >= 0
        ? Number(spoolMinChars)
        : 12_000;
    this.deviceId = crypto.randomUUID();
    this.queue = new SingleFlightQueue();
    this._targetMemoryCache = new Map(); // accountKey -> resolved DotTarget
    this._celsiusUrlCache = new Map(); // accountKey -> { url, expiresAtMs }
    this._computersCache = new Map(); // dotId -> { computer, fetchedAtMs }
    this.lastTurnTelemetry = null;
    this.recentTurns = [];
  }

  recordTurnTelemetry(entry = {}) {
    const rec = {
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.lastTurnTelemetry = rec;
    this.recentTurns.unshift(rec);
    if (this.recentTurns.length > 10) {
      this.recentTurns.length = 10;
    }
    return rec;
  }

  getCachedConnectedComputer(dotId = "") {
    if (dotId && this._computersCache.has(dotId)) {
      return this._computersCache.get(dotId).computer || null;
    }
    for (const entry of this._computersCache.values()) {
      if (entry?.computer) return entry.computer;
    }
    return null;
  }

  getCachedLocalComputers(dotId = "") {
    if (dotId && this._computersCache.has(dotId)) {
      return Array.isArray(this._computersCache.get(dotId).computers)
        ? this._computersCache.get(dotId).computers
        : [];
    }
    for (const entry of this._computersCache.values()) {
      if (Array.isArray(entry?.computers) && entry.computers.length > 0) {
        return entry.computers;
      }
    }
    return [];
  }

  /**
   * Lists ALL user desktop computers attached to the Dot account via `/backend-api/tbo/{dotId}/computers`
   * (60s TTL cache), sorted with accessible connected PCs first, plus the default accessible computer.
   * Non-fatal: returns `{ computer: null, computers: [] }` if unavailable or unmocked.
   */
  async listLocalComputers(cred, dotId, { signal, forceRefresh = false } = {}) {
    if (!dotId) return { computer: null, computers: [] };
    const cached = this._computersCache.get(dotId);
    if (!forceRefresh && cached && Date.now() - cached.fetchedAtMs < COMPUTER_CACHE_TTL_MS) {
      return {
        computer: cached.computer || null,
        computers: Array.isArray(cached.computers) ? cached.computers : [],
      };
    }
    try {
      const res = await this._dotRequest(cred, {
        method: "GET",
        path: `/tbo/${encodeURIComponent(dotId)}/computers`,
        signal,
      });
      const rawList = Array.isArray(res.data?.items)
        ? res.data.items
        : Array.isArray(res.data?.computers)
          ? res.data.computers
          : Array.isArray(res.data)
            ? res.data
            : [];
      const localHost = String(os.hostname() || "").trim().toLowerCase();
      const computers = rawList
        .filter((c) => c && c.kind === "user")
        .map((c) => {
          const name = String(c.display_name || c.name || "").trim();
          const status = String(c.status || "offline").toLowerCase();
          return {
            id: String(c.installation_id || c.environment_id || c.id || ""),
            name,
            status,
            environmentId: String(c.environment_id || ""),
            installationId: String(c.installation_id || ""),
            isAttached: Boolean(c.is_attached),
            canUseForTasks: Boolean(c.can_use_for_tasks),
            canConnect: Boolean(c.can_connect),
            isLocalHost: Boolean(localHost && name && name.toLowerCase() === localHost),
          };
        });

      const rankComputer = (c) => {
        if (c.isAttached && c.status === "connected" && c.canUseForTasks) return 0;
        if (c.status === "connected" && c.canUseForTasks) return 1;
        if (c.status === "connected") return 2;
        return 3;
      };
      computers.sort((a, b) => rankComputer(a) - rankComputer(b));

      const active =
        computers.find((c) => c.isAttached && c.status === "connected" && c.canUseForTasks) ||
        computers.find((c) => c.status === "connected" && c.canUseForTasks) ||
        null;
      const computer = active
        ? {
            id: active.id,
            name: active.name,
            status: active.status,
            environmentId: active.environmentId,
            isAttached: active.isAttached,
            canUseForTasks: active.canUseForTasks,
          }
        : null;
      this._computersCache.set(dotId, { computer, computers, fetchedAtMs: Date.now() });
      return { computer, computers };
    } catch (err) {
      if (err?.name === "AbortError" || signal?.aborted) throw err;
      if (err instanceof DotUpstreamError && err.httpStatus === 404) {
        this.invalidateCachedTarget(cred, dotId);
        return { computer: null, computers: [], staleTarget: true };
      }
      return { computer: null, computers: [] };
    }
  }

  /**
   * Attaches a connected local desktop computer to a Dot (and sets it as primary when supported).
   * Needed after creating or resetting a Dot so `can_use_for_tasks` becomes true automatically.
   */
  async attachComputerToDot(cred, dotId, comp, { rootThreadId = "", signal } = {}) {
    if (!dotId || !comp?.environmentId) return false;
    try {
      const q = rootThreadId ? { expected_thread_id: rootThreadId } : undefined;
      let connectRes = await this._dotRequest(cred, {
        method: "POST",
        path: `/tbo/${encodeURIComponent(dotId)}/computers/${encodeURIComponent(comp.environmentId)}/connect`,
        query: q,
        signal,
        allowStatuses: [400, 404, 409, 422],
      });
      if (connectRes.status === 409) {
        connectRes = await this._dotRequest(cred, {
          method: "POST",
          path: `/tbo/${encodeURIComponent(dotId)}/computers/${encodeURIComponent(comp.environmentId)}/connect-and-replace`,
          query: q,
          signal,
          allowStatuses: [400, 404, 409, 422],
        });
      }
      if (connectRes.status < 200 || connectRes.status >= 300) {
        return false;
      }
      if (comp.installationId) {
        await this._dotRequest(cred, {
          method: "PUT",
          path: `/tbo/${encodeURIComponent(dotId)}/primary-computer`,
          body: { installation_id: comp.installationId },
          signal,
          allowStatuses: [400, 404, 409, 422],
        }).catch(() => {});
      }
      this._computersCache.delete(dotId);
      console.log(
        `[dot-astra] Auto-attached connected local computer '${comp.name || comp.environmentId}' to Dot ${dotId}`,
      );
      return true;
    } catch (err) {
      if (err?.name === "AbortError" || signal?.aborted) throw err;
      return false;
    }
  }

  /**
   * Returns the selected (or default attached & connected) local computer for task dispatch.
   * When `autoAttach` is enabled and a connected PC is present with `canConnect: true` but not yet
   * attached to the current Dot (e.g. freshly recreated Dot), attaches it automatically.
   * Non-fatal: returns `null` if unavailable or unmocked.
   */
  async getConnectedLocalComputer(
    cred,
    dotId,
    {
      signal,
      forceRefresh = false,
      preferredComputerId = "",
      preferredComputerName = "",
      rootThreadId = "",
      autoAttach = false,
    } = {},
  ) {
    const { computer, computers } = await this.listLocalComputers(cred, dotId, {
      signal,
      forceRefresh,
    });
    const prefId = String(preferredComputerId || "").trim().toLowerCase();
    const prefName = String(preferredComputerName || "").trim().toLowerCase();
    let matches = [];
    if ((prefId || prefName) && computers.length > 0) {
      matches = computers.filter(
        (c) =>
          (prefId &&
            (c.id.toLowerCase() === prefId ||
              c.installationId.toLowerCase() === prefId ||
              c.environmentId.toLowerCase() === prefId)) ||
          (prefName && c.name.toLowerCase() === prefName),
      );
      const preferredAccessible = matches.find(
        (c) => c.status === "connected" && (c.canUseForTasks || c.isAttached),
      );
      if (preferredAccessible) {
        return {
          id: preferredAccessible.id,
          name: preferredAccessible.name,
          status: preferredAccessible.status,
          environmentId: preferredAccessible.environmentId,
          isAttached: preferredAccessible.isAttached,
          canUseForTasks: preferredAccessible.canUseForTasks,
        };
      }
      const preferredConnected = matches.find((c) => c.status === "connected");
      if (preferredConnected && (!autoAttach || !preferredConnected.canConnect)) {
        return {
          id: preferredConnected.id,
          name: preferredConnected.name,
          status: preferredConnected.status,
          environmentId: preferredConnected.environmentId,
          isAttached: preferredConnected.isAttached,
          canUseForTasks: preferredConnected.canUseForTasks,
        };
      }
    }

    if (computer) {
      return computer;
    }

    if (autoAttach && computers.length > 0) {
      const candidatePool = matches.length > 0 ? matches : computers;
      const attachable =
        candidatePool.find((c) => c.status === "connected" && c.canConnect && c.environmentId && c.isLocalHost) ||
        candidatePool.find((c) => c.status === "connected" && c.canConnect && c.environmentId) ||
        null;
      if (attachable) {
        const attached = await this.attachComputerToDot(cred, dotId, attachable, {
          rootThreadId,
          signal,
        });
        if (attached) {
          return this.getConnectedLocalComputer(cred, dotId, {
            signal,
            forceRefresh: true,
            preferredComputerId,
            preferredComputerName,
            rootThreadId,
            autoAttach: false,
          });
        }
      }
      if (matches.length > 0) {
        const fallbackPreferred = matches.find((c) => c.status === "connected");
        if (fallbackPreferred) {
          return {
            id: fallbackPreferred.id,
            name: fallbackPreferred.name,
            status: fallbackPreferred.status,
            environmentId: fallbackPreferred.environmentId,
            isAttached: fallbackPreferred.isAttached,
            canUseForTasks: fallbackPreferred.canUseForTasks,
          };
        }
      }
    }

    return null;
  }

  _buildDotHeaders(cred, extra = {}) {
    return {
      Authorization: `Bearer ${cred.accessToken}`,
      Accept: "application/json",
      "Accept-Language": "en-US,en;q=0.9",
      Origin: "https://chatgpt.com",
      Referer: "https://chatgpt.com/dots",
      "User-Agent": CHROME_UA,
      "OAI-Device-Id": this.deviceId,
      "OAI-Language": "en-US",
      ...(cred.accountId ? { "chatgpt-account-id": cred.accountId } : {}),
      ...extra,
    };
  }

  _loadPersistedState() {
    if (!this.stateFilePath) return { accounts: {} };
    try {
      if (!fs.existsSync(this.stateFilePath)) return { accounts: {} };
      const parsed = JSON.parse(fs.readFileSync(this.stateFilePath, "utf8"));
      return parsed && typeof parsed === "object" && parsed.accounts
        ? parsed
        : { accounts: {} };
    } catch {
      return { accounts: {} };
    }
  }

  _savePersistedState(state) {
    if (!this.stateFilePath) return;
    try {
      const tmp = `${this.stateFilePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(state, null, 2), "utf8");
      fs.renameSync(tmp, this.stateFilePath);
    } catch {
      // Non-fatal if directory is read-only.
    }
  }

  async _dotRequest(cred, { method = "GET", path: apiPath, query, body, signal, allowStatuses = [] }) {
    const url = new URL(`${this.dotApiBase}${apiPath.startsWith("/") ? apiPath : `/${apiPath}`}`);
    if (query && typeof query === "object") {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null && v !== "") {
          url.searchParams.set(k, String(v));
        }
      }
    }

    const headers = this._buildDotHeaders(
      cred,
      body !== undefined ? { "Content-Type": "application/json" } : {},
    );
    const serializedBody = body !== undefined ? JSON.stringify(body) : undefined;
    const maxAttempts = 4;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      let res = null;
      let rawText = "";
      try {
        res = await this.fetchImpl(url.toString(), {
          method,
          headers,
          body: serializedBody,
          signal,
        });
        rawText = await res.text();
      } catch (err) {
        if (err?.name === "AbortError" || signal?.aborted || attempt === maxAttempts - 1) {
          throw err;
        }
        const retryDelayMs =
          Math.min(1200, Math.max(30, Math.floor(this.pollIntervalMs / 3))) * (attempt + 1);
        await sleepWithSignal(retryDelayMs, signal);
        continue;
      }

      let parsed = null;
      try {
        parsed = rawText ? JSON.parse(rawText) : null;
      } catch {
        parsed = null;
      }

      if (res.ok || allowStatuses.includes(res.status)) {
        return { status: res.status, data: parsed, rawText };
      }

      const isTransientHttp =
        res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504;
      if (isTransientHttp && attempt < maxAttempts - 1) {
        const retryDelayMs =
          Math.min(1200, Math.max(30, Math.floor(this.pollIntervalMs / 3))) * (attempt + 1);
        await sleepWithSignal(retryDelayMs, signal);
        continue;
      }

      const detail =
        parsed?.detail ||
        parsed?.message ||
        parsed?.error?.message ||
        rawText.slice(0, 280) ||
        `HTTP ${res.status}`;
      throw new DotUpstreamError(`Dot API ${method} ${apiPath} failed (HTTP ${res.status}): ${detail}`, {
        httpStatus: res.status,
        body: parsed ?? rawText,
      });
    }
  }

  invalidateCachedTarget(cred, staleDotId = "") {
    const acctKey = cred?.accountId || cred?.userId || "default";
    this._targetMemoryCache.delete(acctKey);
    if (staleDotId) {
      this._computersCache.delete(staleDotId);
    } else {
      this._computersCache.clear();
    }
    const persisted = this._loadPersistedState();
    if (persisted?.accounts?.[acctKey]) {
      const prev = persisted.accounts[acctKey];
      const next = { ...prev };
      delete next.workerDotId;
      delete next.primaryDotId;
      delete next.roomId;
      delete next.rootThreadId;
      next.updatedAtMs = Date.now();
      persisted.accounts[acctKey] = next;
      this._savePersistedState(persisted);
    }
  }

  /**
   * Resolves (and caches) a dedicated isolated `"Astra-API-Worker"` Dot if the account plan
   * permits additional Dots, or falls back gracefully to the primary Dot (e.g. on ChatGPT Plus
   * where `POST /backend-api/tbo` returns HTTP 403 `"Additional dots are not enabled"`).
   */
  async ensureWorkerOrPrimaryDot(cred, { signal, forceRefresh = false } = {}) {
    const acctKey = cred.accountId || cred.userId || "default";
    if (!forceRefresh) {
      const cached = this._targetMemoryCache.get(acctKey);
      if (cached && Date.now() - (cached.cachedAtMs || 0) < TARGET_CACHE_TTL_MS) {
        return {
          dotId: cached.dotId,
          roomId: cached.roomId,
          rootThreadId: cached.rootThreadId,
          isolated: cached.isolated,
          workerMode: cached.workerMode,
        };
      }
    }

    const persisted = this._loadPersistedState();
    const saved = persisted.accounts[acctKey] || {};

    const listRes = await this._dotRequest(cred, {
      method: "GET",
      path: "/tbo",
      query: { limit: 25 },
      signal,
    });
    const items = Array.isArray(listRes.data?.items) ? listRes.data.items : [];

    // 1. Reuse existing Astra-API-Worker Dot if found on account
    const existingWorker = items.find(
      (item) =>
        (saved.workerDotId && item.id === saved.workerDotId) ||
        String(item.display_name || "").trim() === WORKER_DOT_DISPLAY_NAME,
    );
    if (existingWorker && existingWorker.messaging_room_id) {
      const target = {
        dotId: String(existingWorker.id),
        roomId: String(existingWorker.messaging_room_id),
        rootThreadId: String(existingWorker.active_root_thread_id || ""),
        isolated: true,
        workerMode: "isolated_worker_dot",
      };
      persisted.accounts[acctKey] = {
        ...saved,
        workerDotId: target.dotId,
        roomId: target.roomId,
        rootThreadId: target.rootThreadId,
        isolated: true,
        updatedAtMs: Date.now(),
      };
      this._savePersistedState(persisted);
      this._targetMemoryCache.set(acctKey, { ...target, cachedAtMs: Date.now() });
      return target;
    }

    // 2. Attempt to create an isolated Worker Dot (unless already recorded unsupported within 24h TTL)
    const skipCreate =
      saved.additionalDotsUnsupported === true &&
      typeof saved.unsupportedRecordedAtMs === "number" &&
      Date.now() - saved.unsupportedRecordedAtMs < WORKER_PROVISION_RETRY_TTL_MS &&
      items.length > 0;

    if (!skipCreate) {
      const hasExisting = items.length > 0;
      const createRes = await this._dotRequest(cred, {
        method: "POST",
        path: "/tbo",
        body: {
          display_name: WORKER_DOT_DISPLAY_NAME,
          create_thread: true,
          create_additional: hasExisting,
          should_initialize: true,
        },
        signal,
        allowStatuses: [400, 403, 409, 422],
      });

      const createdProfile = createRes.data?.tbo || createRes.data;
      if (
        createRes.status >= 200 &&
        createRes.status < 300 &&
        createdProfile?.id &&
        createdProfile?.messaging_room_id
      ) {
        const target = {
          dotId: String(createdProfile.id),
          roomId: String(createdProfile.messaging_room_id),
          rootThreadId: String(createdProfile.active_root_thread_id || ""),
          isolated: true,
          workerMode: "isolated_worker_dot",
        };
        persisted.accounts[acctKey] = {
          workerDotId: target.dotId,
          roomId: target.roomId,
          rootThreadId: target.rootThreadId,
          isolated: true,
          additionalDotsUnsupported: false,
          updatedAtMs: Date.now(),
        };
        this._savePersistedState(persisted);
        this._targetMemoryCache.set(acctKey, { ...target, cachedAtMs: Date.now() });
        return target;
      }

      // Cache 403/400/422 so we don't spam POST /backend-api/tbo on every turn
      persisted.accounts[acctKey] = {
        ...saved,
        additionalDotsUnsupported: true,
        unsupportedReason:
          createRes.data?.detail || createRes.data?.message || `HTTP ${createRes.status}`,
        unsupportedRecordedAtMs: Date.now(),
      };
    }

    // 3. Graceful fallback to Primary Dot with fork_turns="none" subagent isolation
    const primary = items.find((x) => x && x.messaging_room_id) || items[0];
    if (!primary || !primary.id || !primary.messaging_room_id) {
      throw new DotUpstreamError(
        "No Dot profile available on this ChatGPT account. Open https://chatgpt.com/dots once to initialize Dot.",
        { httpStatus: 404, code: "dot_profile_not_found" },
      );
    }

    const fallbackTarget = {
      dotId: String(primary.id),
      roomId: String(primary.messaging_room_id),
      rootThreadId: String(primary.active_root_thread_id || ""),
      isolated: false,
      workerMode: "primary_subagent_isolated",
    };
    persisted.accounts[acctKey] = {
      ...(persisted.accounts[acctKey] || {}),
      primaryDotId: fallbackTarget.dotId,
      roomId: fallbackTarget.roomId,
      rootThreadId: fallbackTarget.rootThreadId,
      isolated: false,
      updatedAtMs: Date.now(),
    };
    this._savePersistedState(persisted);
    this._targetMemoryCache.set(acctKey, { ...fallbackTarget, cachedAtMs: Date.now() });
    return fallbackTarget;
  }

  /**
   * Checks Dot's root thread status via `GET https://codex-cloud-backend.chatgpt.com/v1/threads/{rootThreadId}`
   * with `X-OpenAI-Product-Sku: aeon`.
   */
  async getRootThreadStatus(cred, rootThreadId, { signal } = {}) {
    if (!rootThreadId) {
      return { type: "unknown", idle: true, active: false };
    }
    const url = `${this.asbBaseUrl}/v1/threads/${encodeURIComponent(rootThreadId)}`;
    const maxAttempts = 3;
    let data = null;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      let res = null;
      try {
        res = await this.fetchImpl(url, {
          method: "GET",
          headers: buildAsbAeonHeaders(cred, "application/json"),
          signal,
        });
        if (res.status === 404) {
          return { type: "not_found", idle: true, active: false };
        }
        if (res.ok) {
          data = await res.json();
          break;
        }
      } catch (err) {
        if (err?.name === "AbortError" || signal?.aborted || attempt === maxAttempts - 1) {
          throw err;
        }
        const retryDelayMs =
          Math.min(800, Math.max(25, Math.floor(this.pollIntervalMs / 3))) * (attempt + 1);
        await sleepWithSignal(retryDelayMs, signal);
        continue;
      }

      const isTransient = res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504;
      if (!isTransient || attempt === maxAttempts - 1) {
        const txt = await res.text().catch(() => "");
        throw new DotUpstreamError(
          `Root thread status check failed (HTTP ${res.status}): ${txt.slice(0, 200)}`,
          { httpStatus: res.status },
        );
      }
      const retryDelayMs = Math.min(800, Math.max(25, Math.floor(this.pollIntervalMs / 3))) * (attempt + 1);
      await sleepWithSignal(retryDelayMs, signal);
    }
    const rawStatus = data?.thread?.status;
    let statusType = "unknown";
    if (typeof rawStatus === "string") {
      statusType = rawStatus;
    } else if (rawStatus && typeof rawStatus === "object") {
      if (typeof rawStatus.type === "string") {
        statusType = rawStatus.type;
      } else {
        const keys = Object.keys(rawStatus);
        if (keys.length > 0) statusType = keys[0];
      }
    }

    const lower = statusType.toLowerCase();
    const active = lower === "active" || lower === "inprogress" || lower === "in_progress" || lower === "running";
    const idle = lower === "idle" || lower === "notloaded" || lower === "not_loaded" || !active;
    return {
      type: statusType,
      idle,
      active,
      activeFlags: Array.isArray(rawStatus?.activeFlags) ? rawStatus.activeFlags : [],
      updatedAt: data?.thread?.updatedAt ?? null,
    };
  }

  async _hasRoomSettledWithBotReply(cred, roomId, { signal } = {}) {
    if (!roomId) return false;
    try {
      const items = await this.listRoomMessages(cred, roomId, { limit: 4, signal });
      if (!Array.isArray(items) || items.length === 0) return false;
      const latest = items.at(-1);
      if (!isDotBotMessage(latest, cred?.userId)) {
        return false;
      }
      const txt = String(latest?.content?.text ?? latest?.text ?? "");
      return (
        /<<<ASTRA_END_[0-9a-f]{6,}>>>/i.test(txt) ||
        items.some((m) => !isDotBotMessage(m, cred?.userId))
      );
    } catch {
      return false;
    }
  }

  async waitUntilRootThreadIdle(cred, rootThreadId, { signal, timeoutMs = this.idleWaitTimeoutMs, onProgress, roomId = "" } = {}) {
    if (!rootThreadId) return;
    const deadline = Date.now() + timeoutMs;
    const stepMs = Math.min(2000, Math.max(25, this.pollIntervalMs));
    let checks = 0;
    while (true) {
      const st = await this.getRootThreadStatus(cred, rootThreadId, { signal });
      if (st.idle && !st.active) return st;
      if (roomId && checks >= 3 && checks % 2 === 1) {
        const settled = await this._hasRoomSettledWithBotReply(cred, roomId, { signal });
        if (settled) {
          console.log(
            `[dot-astra] Root thread ${rootThreadId} still reports '${st.type}' after completed room reply; proceeding without stall.`,
          );
          return { ...st, idle: true, active: false, bypassedStaleActive: true };
        }
      }
      if (Date.now() >= deadline) {
        throw new DotUpstreamError(
          `Timed out waiting (${Math.round(timeoutMs / 1000)}s) for Dot root thread ${rootThreadId} to become idle (current status: ${st.type}).`,
          { httpStatus: 504, code: "dot_busy_timeout" },
        );
      }
      checks++;
      if (onProgress && checks % 2 === 1) {
        onProgress({ stage: "waiting_for_idle", status: st.type });
      }
      await sleepWithSignal(stepMs, signal);
    }
  }

  async prepareAeonRoom(cred, roomId, { signal } = {}) {
    const res = await this._dotRequest(cred, {
      method: "POST",
      path: `/messaging/rooms/${encodeURIComponent(roomId)}/aeon/prepare`,
      signal,
      allowStatuses: [409, 503],
    });
    const nextRootThreadId =
      typeof res.data?.root_thread_id === "string" && res.data.root_thread_id.trim()
        ? res.data.root_thread_id.trim()
        : "";
    return { status: res.status, rootThreadId: nextRootThreadId };
  }

  async listRoomMessages(cred, roomId, { limit = 16, after = "", signal } = {}) {
    const safeLimit = clampCalpicoLimit(limit);
    const res = await this._dotRequest(cred, {
      method: "GET",
      path: `/messaging/rooms/${encodeURIComponent(roomId)}/messages`,
      query: {
        limit: safeLimit,
        ...(after ? { after } : {}),
      },
      signal,
    });
    const rawItems =
      (Array.isArray(res.data?.items) && res.data.items) ||
      (Array.isArray(res.data?.messages) && res.data.messages) ||
      (Array.isArray(res.data?.data) && res.data.data) ||
      [];
    return rawItems;
  }

  async postRoomMessage(cred, roomId, text, { signal } = {}) {
    const requestId = crypto.randomUUID();
    const idempotencyToken = crypto.randomUUID();
    const res = await this._dotRequest(cred, {
      method: "POST",
      path: `/messaging/rooms/${encodeURIComponent(roomId)}/messages`,
      body: {
        content: {
          text,
          attachments: [],
        },
        request_id: requestId,
        idempotency_token: idempotencyToken,
      },
      signal,
    });
    const msgObj = res.data?.message || res.data;
    const norm = normalizeCalpicoMessage(msgObj);
    if (!norm?.id) {
      throw new DotUpstreamError("Calpico POST /messages returned no message id", {
        httpStatus: 502,
        body: res.data,
      });
    }
    return norm;
  }

  async markRoomRead(cred, roomId, lastMessageId = "") {
    if (!roomId) return;
    try {
      await this._dotRequest(cred, {
        method: "POST",
        path: `/messaging/rooms/${encodeURIComponent(roomId)}/read`,
        body: lastMessageId ? { message_id: lastMessageId, last_read_message_id: lastMessageId } : {},
        signal: AbortSignal.timeout(2000),
      });
    } catch {
      // Non-fatal: clearing the sidebar unread badge must never fail a completed turn.
    }
  }

  /**
   * Activity Topics fallback:
   * `GET /backend-api/tbo/{dotId}/activity/topics` ->
   * `GET /backend-api/messaging/rooms/{roomId}/activity/topics/{topicId}/messages`
   */
  async fetchRecentActivityTopicBotMessages(cred, { dotId, roomId, sinceMs, currentNonce = "", signal }) {
    try {
      const topicsRes = await this._dotRequest(cred, {
        method: "GET",
        path: `/tbo/${encodeURIComponent(dotId)}/activity/topics`,
        query: { limit: 6 },
        signal,
      });
      const topics = Array.isArray(topicsRes.data?.data) ? topicsRes.data.data : [];
      const matchingTopics = topics.filter((t) => {
        if (!t?.id) return false;
        const tsStr = t.last_activity_at || t.last_meaningful_update_time || t.created_at;
        const ts = tsStr ? Date.parse(tsStr) : 0;
        return !ts || ts >= sinceMs - 2000;
      });

      const collected = [];
      for (const topic of matchingTopics.slice(0, 3)) {
        const msgRes = await this._dotRequest(cred, {
          method: "GET",
          path: `/messaging/rooms/${encodeURIComponent(roomId)}/activity/topics/${encodeURIComponent(topic.id)}/messages`,
          signal,
        });
        const msgs = Array.isArray(msgRes.data?.messages) ? msgRes.data.messages : [];
        // Topic messages come newest-first (`at` descending); reverse to chronological order.
        const chrono = [...msgs].reverse();
        for (const tm of chrono) {
          if (!isDotBotMessage(tm, cred.userId)) continue;
          const norm = normalizeCalpicoMessage(tm);
          if (!norm || !norm.text) continue;
          if (norm.createdAtMs > 0 && norm.createdAtMs < sinceMs - 1000) continue;
          if (currentNonce && hasForeignAstraMarker(norm.text, currentNonce)) continue;
          collected.push(norm);
        }
      }
      return collected;
    } catch {
      return [];
    }
  }

  async _getCelsiusWsUrl(cred, signal) {
    const acctKey = cred.accountId || cred.userId || "default";
    const cached = this._celsiusUrlCache.get(acctKey);
    if (cached && cached.expiresAtMs > Date.now()) {
      return cached.url;
    }
    const res = await this._dotRequest(cred, {
      method: "GET",
      path: "/celsius/ws/user",
      signal,
    });
    const wsUrl = typeof res.data?.websocket_url === "string" ? res.data.websocket_url : "";
    if (wsUrl) {
      this._celsiusUrlCache.set(acctKey, {
        url: wsUrl,
        expiresAtMs: Date.now() + CELSIUS_WS_URL_TTL_MS,
      });
    }
    return wsUrl;
  }

  async _openCalpicoRoomLiveSse(cred, roomId, signal) {
    if (!roomId || !this.enableRoomLiveStream || signal?.aborted) return;
    try {
      const url = `${this.dotApiBase}/messaging/rooms/${encodeURIComponent(roomId)}/live`;
      const res = await this.fetchImpl(url, {
        method: "POST",
        headers: this._buildDotHeaders(cred, {
          Accept: "text/event-stream",
          "Content-Type": "application/json",
        }),
        body: "{}",
        signal,
      });
      if (!res?.ok || !res.body) return;
      const reader = res.body.getReader();
      while (!signal?.aborted) {
        const { done } = await reader.read();
        if (done) break;
      }
      await reader.cancel().catch(() => {});
    } catch {
      // Non-fatal: Celsius WS + HTTP polling remain primary even if /live SSE is unavailable.
    }
  }

  /**
   * Polls `/tbo/{dotId}/activity/topics` + `/items` for live TaskItem milestones on long active turns.
   * Strictly non-fatal so trace inspection can never disturb turn completion.
   */
  async _pollLiveActivityTopicTrace(
    cred,
    { dotId, sinceMs, seenTopicItemKeys, emitTraceStep, signal } = {},
  ) {
    if (!dotId || !emitTraceStep || signal?.aborted) return;
    try {
      const topicsRes = await this._dotRequest(cred, {
        method: "GET",
        path: `/tbo/${encodeURIComponent(dotId)}/activity/topics`,
        query: { limit: 3 },
        signal,
      });
      const topics = Array.isArray(topicsRes.data?.data) ? topicsRes.data.data : [];
      const matchingTopics = topics.filter((t) => {
        if (!t?.id) return false;
        const tsStr = t.last_activity_at || t.last_meaningful_update_time || t.created_at;
        const ts = tsStr ? Date.parse(tsStr) : 0;
        return !ts || ts >= sinceMs - 2000;
      });

      for (const topic of matchingTopics.slice(0, 2)) {
        const itemsRes = await this._dotRequest(cred, {
          method: "GET",
          path: `/tbo/${encodeURIComponent(dotId)}/activity/topics/${encodeURIComponent(topic.id)}/items`,
          query: { limit: 5 },
          signal,
          allowStatuses: [404],
        });
        if (!itemsRes || itemsRes.status === 404) continue;
        const items = Array.isArray(itemsRes.data?.data) ? itemsRes.data.data : [];
        for (const item of [...items].reverse()) {
          const createdTs = item?.created_at ? Date.parse(item.created_at) : 0;
          const updatedTs = item?.updated_at ? Date.parse(item.updated_at) : 0;
          const effectiveTs = Math.max(createdTs || 0, updatedTs || 0);
          if (effectiveTs && effectiveTs < sinceMs - 1500) continue;
          const itemKey = `${topic.id}:${item?.id || ""}:${item?.status || ""}`;
          if (!item?.title || seenTopicItemKeys.has(itemKey)) continue;
          seenTopicItemKeys.add(itemKey);
          emitTraceStep({
            kind: String(item.status || "").toLowerCase() === "complete" ? "verify" : "plan",
            agent: "Dot Activity",
            title: String(item.title),
            detail: String(item.description || ""),
            status: String(item.status || "").toLowerCase() === "complete" ? "done" : "running",
            stepId: `topic:${item.id}`,
          });
        }
      }
    } catch {
      // Non-fatal: live activity polling must never disrupt active polling.
    }
  }

  /**
   * Non-blocking real-time Celsius WebSocket wakeup listener so room replies trigger an instant poll
   * instead of waiting up to `pollIntervalMs`.
   * - Sends browser Origin + Chrome User-Agent headers required by `wss://ws.chatgpt.com`.
   * - Uses Celsius JSON-array command framing (`[{ command, id }, ...]`).
   * - Activates `/messaging/rooms/{roomId}/live` when enabled and forwards `calpico-room-live-state`
   *   reasoning summaries/computer status to `onLiveState`.
   * - Safely closes Node `undici` WebSockets even if cancelled during `CONNECTING` (`readyState === 0`).
   */
  _startCelsiusWakeup(cred, roomId, onWake, signal, { onLiveState } = {}) {
    if (!this.enableCelsiusWs || typeof this.webSocketImpl !== "function") {
      return () => {};
    }
    let ws = null;
    let pingTimer = null;
    let closed = false;
    const liveStreamAbort = new AbortController();

    const safeCloseSocket = (sock) => {
      if (!sock) return;
      try {
        if (sock.readyState === 1) {
          sock.close(1000);
        } else if (sock.readyState === 0) {
          // Avoid Node undici #onSocketClose TypeError when closing in CONNECTING state
          sock.addEventListener(
            "open",
            () => {
              try {
                sock.close(1000);
              } catch {}
            },
            { once: true },
          );
        }
      } catch {}
    };

    const cleanup = () => {
      if (closed) return;
      closed = true;
      try {
        liveStreamAbort.abort();
      } catch {}
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      if (signal) {
        try {
          signal.removeEventListener("abort", cleanup);
        } catch {}
      }
      const sock = ws;
      ws = null;
      safeCloseSocket(sock);
    };

    if (signal) {
      if (signal.aborted) return cleanup;
      signal.addEventListener("abort", cleanup, { once: true });
    }

    void (async () => {
      try {
        const wsUrl = await this._getCelsiusWsUrl(cred, signal);
        if (!wsUrl || closed || signal?.aborted) return;

        let sock;
        try {
          sock = new this.webSocketImpl(wsUrl, {
            headers: {
              Origin: "https://chatgpt.com",
              "User-Agent": CHROME_UA,
            },
          });
        } catch {
          sock = new this.webSocketImpl(wsUrl);
        }

        if (closed || signal?.aborted) {
          safeCloseSocket(sock);
          return;
        }
        ws = sock;

        sock.addEventListener("open", () => {
          if (closed || ws !== sock) {
            safeCloseSocket(sock);
            return;
          }
          const batch = [
            {
              command: { type: "connect", presence: { type: "presence", state: "foreground" } },
              id: 1,
            },
            { command: { type: "subscribe", topic_id: "calpico-chatgpt-messaging" }, id: 2 },
            { command: { type: "subscribe", topic_id: `calpico-room-live:${roomId}` }, id: 3 },
          ];
          try {
            sock.send(JSON.stringify(batch));
          } catch {}

          if (this.enableRoomLiveStream && !closed && !signal?.aborted) {
            void this._openCalpicoRoomLiveSse(cred, roomId, liveStreamAbort.signal);
          }

          pingTimer = setInterval(() => {
            try {
              if (!closed && sock.readyState === 1) {
                sock.send(JSON.stringify([{ command: { type: "ping" }, id: Date.now() }]));
              }
            } catch {}
          }, 25_000);
          pingTimer.unref?.();
        });

        sock.addEventListener("message", (ev) => {
          if (closed) return;
          const dataStr = typeof ev?.data === "string" ? ev.data : "";
          if (!dataStr) return;
          try {
            const parsed = JSON.parse(dataStr);
            const items = Array.isArray(parsed) ? parsed : [parsed];
            const hasPushEvent = items.some((item) => item && typeof item === "object" && item.type !== "reply");
            if (hasPushEvent) onWake();
            if (typeof onLiveState === "function") {
              for (const item of items) {
                if (!item || typeof item !== "object" || item.type === "reply") continue;
                const candidate =
                  item.payload?.type === "calpico-room-live"
                    ? item.payload.payload
                    : item.payload?.type === "calpico-room-live-state"
                      ? item.payload
                      : item.type === "calpico-room-live"
                        ? item.payload
                        : item.type === "calpico-room-live-state"
                          ? item
                          : null;
                if (
                  candidate &&
                  typeof candidate === "object" &&
                  candidate.type === "calpico-room-live-state" &&
                  (!candidate.room_id || candidate.room_id === roomId)
                ) {
                  try {
                    onLiveState(candidate);
                  } catch {}
                }
              }
            }
          } catch {
            if (dataStr.includes("CalpicoMessage") || dataStr.includes("calpico-room-live-state")) {
              onWake();
            }
          }
        });

        sock.addEventListener("error", () => {
          const acctKey = cred.accountId || cred.userId || "default";
          this._celsiusUrlCache.delete(acctKey);
          cleanup();
        });
        sock.addEventListener("close", () => cleanup());
      } catch {
        cleanup();
      }
    })();

    return cleanup;
  }

  /**
   * Drains all Calpico room messages after `cursorAfterId` using `limit = 32` (`MAX_CALPICO_MESSAGES_LIMIT`),
   * paging forward automatically if more than 32 messages exist after the cursor and returning an updated
   * sliding-window cursor so subsequent polls never miss message #17/#33+.
   */
  async _drainRoomMessagesSince(cred, roomId, cursorAfterId, { signal } = {}) {
    const collected = [];
    let currentAfter = cursorAfterId;
    let nextCursorAfter = cursorAfterId;
    const maxPages = 8;

    for (let pageIdx = 0; pageIdx < maxPages; pageIdx++) {
      const page = await this.listRoomMessages(cred, roomId, {
        limit: MAX_CALPICO_MESSAGES_LIMIT,
        after: currentAfter,
        signal,
      });
      if (!Array.isArray(page) || page.length === 0) break;
      collected.push(...page);

      if (page.length < MAX_CALPICO_MESSAGES_LIMIT) {
        if (collected.length >= 16) {
          const keepOverlapIdx = Math.max(0, collected.length - 8);
          const anchorId = String(collected[keepOverlapIdx]?.id || "").trim();
          if (anchorId) nextCursorAfter = anchorId;
        }
        break;
      }

      const lastId = String(page.at(-1)?.id || "").trim();
      if (!lastId || lastId === currentAfter) break;
      currentAfter = lastId;
      nextCursorAfter = lastId;
    }

    return { items: collected, nextCursorAfter };
  }

  /**
   * Executes one complete 0%-quota Dot subagent (or direct) turn inside the Single-Flight FIFO mutex.
   */
  async executeTurn({
    backendModel = "gpt-6.3-astra",
    effort = "ultra",
    mode = "subagent",
    workspaceDir = "",
    autoWorkspaceDir = "",
    computerId = "",
    computerName = "",
    spoolMode = null,
    parallel = null,
    systemInstructions = "",
    turns = [],
    tools = [],
    toolChoice = null,
    parallelToolCalls = true,
    responseFormat = null,
    suppressThinkingTrace = false,
    signal,
    onProgress,
  }) {
    let activeRootThreadForPostBarrier = "";
    let activeRoomIdForPostBarrier = "";
    let messagePostedAtMs = 0;
    let sawThreadActive = false;
    let turnCompletedNormally = false;
    let returnedViaSpool = false;
    let spoolExchange = null;
    let traceExchange = null;

    const queuePriority = suppressThinkingTrace || backendModel === "gpt-6-luna" ? "low" : "normal";

    return this.queue.enqueue(
      async () => {
        const startedAtMs = Date.now();
        const cred = this.authReader.getCredentials();
        const isNotFound404 = (err) => err instanceof DotUpstreamError && err.httpStatus === 404;

        const prepareRoomAndSnapshot = async (currentTarget) => {
          let curRootThreadId = currentTarget.rootThreadId;
          onProgress?.({
            stage: "checking_idle",
            workerMode: currentTarget.workerMode,
            roomId: currentTarget.roomId,
          });

          // 1. Pre-send idle barrier: never post while a turn is active (prevents `steer`).
          if (curRootThreadId) {
            await this.waitUntilRootThreadIdle(cred, curRootThreadId, {
              signal,
              onProgress,
              roomId: currentTarget.roomId,
            });
          }

          // 2. Wake/prepare Calpico Aeon container & refresh active root_thread_id if returned.
          onProgress?.({ stage: "preparing_aeon" });
          const prep = await this.prepareAeonRoom(cred, currentTarget.roomId, { signal });
          if (prep.rootThreadId && prep.rootThreadId !== curRootThreadId) {
            curRootThreadId = prep.rootThreadId;
            currentTarget.rootThreadId = curRootThreadId;
            await this.waitUntilRootThreadIdle(cred, curRootThreadId, {
              signal,
              onProgress,
              roomId: currentTarget.roomId,
            });
          }

          // 3. Snapshot pre-existing message IDs (limit=32) so we never confuse old history with new replies.
          const snapRaw = await this.listRoomMessages(cred, currentTarget.roomId, {
            limit: MAX_CALPICO_MESSAGES_LIMIT,
            signal,
          });
          return { rootThreadId: curRootThreadId, baselineRaw: snapRaw };
        };

        let target = await this.ensureWorkerOrPrimaryDot(cred, { signal });
        let rootThreadId = target.rootThreadId;
        let baselineRaw;
        try {
          ({ rootThreadId, baselineRaw } = await prepareRoomAndSnapshot(target));
        } catch (setupErr) {
          if (!isNotFound404(setupErr)) {
            throw setupErr;
          }
          console.log(
            `[dot-astra] Cached Dot room ${target.roomId} returned HTTP 404; refreshing Dot target via GET /tbo...`,
          );
          this.invalidateCachedTarget(cred, target.dotId);
          target = await this.ensureWorkerOrPrimaryDot(cred, { signal, forceRefresh: true });
          ({ rootThreadId, baselineRaw } = await prepareRoomAndSnapshot(target));
        }
        activeRootThreadForPostBarrier = rootThreadId;
        activeRoomIdForPostBarrier = target.roomId;

        let knownIds = new Set(
          baselineRaw.map((m) => String(m?.id || "")).filter(Boolean),
        );

        // 4. Build isolated subagent, Codex native autonomous bridge, local spool, or workspace prompt.
        let effectiveMode = mode;
        let effectiveWorkspaceDir = workspaceDir;
        let effectiveSystem = systemInstructions;
        let effectiveTurns = turns;
        let effectiveTools = tools;
        let effectiveToolChoice = toolChoice;
        let usedWorkspaceBridge = false;
        let connectedComputer = null;

        if (effectiveMode === "workspace" && effectiveWorkspaceDir) {
          connectedComputer = await this.getConnectedLocalComputer(cred, target.dotId, {
            signal,
            preferredComputerId: computerId,
            preferredComputerName: computerName,
            rootThreadId,
            autoAttach: true,
          });
        } else if (effectiveMode === "subagent" && autoWorkspaceDir) {
          connectedComputer = await this.getConnectedLocalComputer(cred, target.dotId, {
            signal,
            preferredComputerId: computerId,
            preferredComputerName: computerName,
            rootThreadId,
            autoAttach: true,
          });
          if (connectedComputer) {
            const cleanTurns = stripCodexWrapperTurns(turns);
            effectiveMode = "workspace";
            effectiveWorkspaceDir = autoWorkspaceDir;
            effectiveSystem = "";
            effectiveTurns = cleanTurns.length > 0 ? cleanTurns : turns;
            effectiveTools = [];
            effectiveToolChoice = "none";
            usedWorkspaceBridge = true;
            console.log(
              `[dot-astra] Codex Native Workspace Bridge active (cwd=${effectiveWorkspaceDir}, pc=${connectedComputer.name || "attached"}, turns=${effectiveTurns.length})`,
            );
          }
        }
        const telemetryMode = usedWorkspaceBridge ? "workspace_bridge" : effectiveMode;
        const parallelPlan = resolveParallelPlan({
          parallel,
          mode: effectiveMode,
          tools: effectiveTools,
          toolChoice: effectiveToolChoice,
        });
        const parallelAgents = parallelPlan?.agents || 1;
        if (parallelPlan) {
          console.log(
            `[dot-astra] Parallel multi-agent active (workers=${parallelPlan.agents}, worker=${parallelPlan.workerModel}/${parallelPlan.workerEffort}, integrator=${backendModel}/${effort})`,
          );
        }

        const nonce = generateTurnNonce();
        const taskNonce = generateTurnNonce();
        const toolNonce = generateTurnNonce();
        const seenTraceKeys = new Set();
        let lastLiveRevision = -1;
        let lastComputerUsing = false;
        const seenTopicItemKeys = new Set();
        const seenEditBasenames = new Set();
        let lastTopicPollAtMs = 0;

        const emitTraceStep = (rawStep) => {
          if (suppressThinkingTrace || !rawStep) return;
          const norm = normalizeTraceStep(rawStep);
          if (!norm) return;
          if (norm.kind === "edit" && norm.file) {
            seenEditBasenames.add(path.basename(norm.file).toLowerCase());
          }
          const dedupKey = `${norm.stepId}|${norm.kind}|${norm.agent}|${norm.title}|${norm.detail}|${norm.command}|${norm.file}`;
          if (seenTraceKeys.has(dedupKey)) return;
          seenTraceKeys.add(dedupKey);
          onProgress?.({
            stage: "trace_step",
            ...norm,
          });
        };

        const payloadOptions = {
          systemInstructions: effectiveSystem,
          turns: effectiveTurns,
          tools: effectiveTools,
          toolChoice: effectiveToolChoice,
          parallelToolCalls,
          responseFormat,
          toolNonce,
          nativeWorkspaceTools: effectiveMode === "workspace",
        };
        const rawInnerPayload = buildInnerTaskPayload(payloadOptions);
        if (effectiveMode === "workspace" && connectedComputer && this.enableLocalTrace && !suppressThinkingTrace) {
          traceExchange = prepareTraceFile({
            spoolDir: this.spoolDir,
            workspaceDir: effectiveWorkspaceDir,
            nonce,
          });
        }
        const tracePath = traceExchange?.tracePath || "";
        const rawEnvelopeText = buildDotRoomEnvelope({
          nonce,
          taskNonce,
          mode: effectiveMode,
          backendModel,
          effort,
          workspaceDir: effectiveWorkspaceDir,
          tracePath,
          suppressThinkingTrace,
          parallelPlan,
          innerPayload: rawInnerPayload,
        });
        const rawChars = rawEnvelopeText.length;
        const configuredMaxChars =
          Number(process.env.DOT_ASTRA_MAX_MESSAGE_CHARS) || DEFAULT_MAX_ENVELOPE_CHARS;
        const effectiveSpoolMode = String(spoolMode || this.spoolMode || "off")
          .trim()
          .toLowerCase();

        let envelopeText = "";

        const wantsSpool =
          effectiveMode === "subagent" &&
          effectiveSpoolMode !== "off" &&
          (effectiveSpoolMode === "on" ||
            rawChars > this.spoolMinChars ||
            (Array.isArray(effectiveTools) && effectiveTools.length > 0));

        if (effectiveMode === "workspace") {
          envelopeText = buildDotRoomEnvelope({
            nonce,
            taskNonce,
            mode: "workspace",
            backendModel,
            effort,
            workspaceDir: effectiveWorkspaceDir,
            computerName: connectedComputer?.name || "",
            tracePath,
            suppressThinkingTrace,
            parallelPlan,
            payloadOptions,
            maxEnvelopeChars: configuredMaxChars,
          });
        } else if (wantsSpool) {
          if (!connectedComputer) {
            connectedComputer = await this.getConnectedLocalComputer(cred, target.dotId, {
              signal,
              preferredComputerId: computerId,
              preferredComputerName: computerName,
            });
          }
          if (connectedComputer) {
            const allowSpoolTrace =
              !suppressThinkingTrace &&
              !rawInnerPayload.includes("<CLIENT_TOOLS_SPEC>") &&
              !rawInnerPayload.includes("<OUTPUT_FORMAT_CONSTRAINT>") &&
              !/memories_v2\/memory_summary\.md/i.test(rawInnerPayload);
            const spoolPayloadText = allowSpoolTrace
              ? `${rawInnerPayload}\n\n${buildSubagentThinkingTraceDirective(taskNonce, { backendModel, effort, parallelPlan })}`
              : rawInnerPayload;
            spoolExchange = prepareSpoolExchange({
              spoolDir: this.spoolDir,
              nonce,
              payloadText: spoolPayloadText,
            });
            envelopeText = buildDotSpoolEnvelope({
              nonce,
              taskNonce,
              backendModel,
              effort,
              inputPath: spoolExchange.inputPath,
              outputTmpPath: spoolExchange.outputTmpPath,
              outputPath: spoolExchange.outputPath,
              computerName: connectedComputer.name,
            });
            console.log(
              `[dot-astra] Local Spool armed (${rawInnerPayload.length} chars untruncated -> ${path.basename(spoolExchange.inputPath)}, room=${envelopeText.length} chars, pc=${connectedComputer.name || "attached"})`,
            );
          }
        }

        if (!envelopeText) {
          envelopeText = buildDotRoomEnvelope({
            nonce,
            taskNonce,
            mode: effectiveMode,
            backendModel,
            effort,
            workspaceDir: effectiveWorkspaceDir,
            tracePath,
            suppressThinkingTrace,
            parallelPlan,
            payloadOptions,
            maxEnvelopeChars: configuredMaxChars,
          });
          if (envelopeText.length < rawChars) {
            console.log(
              `[dot-astra] Compacted oversized prompt (${rawChars} -> ${envelopeText.length} chars, tools=${Array.isArray(effectiveTools) ? effectiveTools.length : 0})`,
            );
          }
        }
        const sentChars = envelopeText.length;

        // 5. Non-blocking Celsius WS push wakeup + local spool fs.watch + send message into Calpico room.
        let wakeWaiter = null;
        const triggerWake = () => {
          if (wakeWaiter) {
            const fn = wakeWaiter;
            wakeWaiter = null;
            fn();
          }
        };
        const closeWs = this._startCelsiusWakeup(cred, target.roomId, triggerWake, signal, {
          onLiveState: (liveState) => {
            if (suppressThinkingTrace || messagePostedAtMs === 0) return;
            if (typeof liveState.revision === "number") {
              if (liveState.revision <= lastLiveRevision) return;
              lastLiveRevision = liveState.revision;
            }
            if (liveState.inline_activity?.text) {
              emitTraceStep({
                kind: "live_status",
                agent: "Dot Orchestrator",
                title: liveState.inline_activity.emoji
                  ? `${liveState.inline_activity.emoji} ${liveState.inline_activity.text}`
                  : liveState.inline_activity.text,
              });
            }
            for (const th of Array.isArray(liveState.threads) ? liveState.threads : []) {
              if (!th || typeof th !== "object") continue;
              const agentLabel =
                th.thread_id && rootThreadId && th.thread_id !== rootThreadId
                  ? `${backendModel} (${effort})`
                  : "Dot Orchestrator";
              if (Array.isArray(th.summary)) {
                for (let si = 0; si < th.summary.length; si++) {
                  const sumStr = String(th.summary[si] || "").trim();
                  if (!sumStr) continue;
                  const boldHeading = /^\*\*([^*\n]+)\*\*\s*([\s\S]*)$/.exec(sumStr);
                  const title = boldHeading ? boldHeading[1].trim() : sumStr;
                  const detail = boldHeading ? boldHeading[2].trim() : "";
                  emitTraceStep({
                    kind: "think",
                    agent: agentLabel,
                    title,
                    detail,
                    ...(th.summary_item_id ? { stepId: `sum:${th.summary_item_id}:${si}` } : {}),
                  });
                }
              }
              if (
                th.activity_status?.status_label &&
                String(th.activity_status.status_type || "").toLowerCase() !== "ready"
              ) {
                emitTraceStep({
                  kind: "live_status",
                  agent: agentLabel,
                  title: String(th.activity_status.status_label),
                });
              }
              if (th.computer_status === "using_computer" && !lastComputerUsing) {
                lastComputerUsing = true;
                emitTraceStep({
                  kind: "computer",
                  agent: `${backendModel} (${effort})`,
                  title: connectedComputer?.name
                    ? `子代理正在操作本機電腦 ${connectedComputer.name}`
                    : "子代理正在本機電腦執行工具",
                });
              } else if (th.computer_status === "stopped_using_computer") {
                lastComputerUsing = false;
              }
            }
          },
        });
        const botRepliesById = new Map();
        let spoolResultText = null;
        let stopSpoolWatch = () => {};
        let stopWorkspaceWatch = () => {};
        let traceWatcher = null;

        try {
          if (traceExchange?.tracePath) {
            traceWatcher = watchTraceFile({
              tracePath: traceExchange.tracePath,
              signal,
              onStep: (step) => emitTraceStep(step),
            });
          }
          if (
            effectiveMode === "workspace" &&
            connectedComputer &&
            effectiveWorkspaceDir &&
            this.enableLocalTrace &&
            !suppressThinkingTrace
          ) {
            stopWorkspaceWatch = watchWorkspaceFiles({
              workspaceDir: effectiveWorkspaceDir,
              sinceMs: startedAtMs,
              agent: `${backendModel} (${effort})`,
              signal,
              onStep: (step) => {
                const base = step?.file ? path.basename(step.file).toLowerCase() : "";
                if (base && seenEditBasenames.has(base)) return;
                emitTraceStep(step);
              },
            });
          }
          if (spoolExchange) {
            stopSpoolWatch = watchSpoolOutput({
              outputPath: spoolExchange.outputPath,
              nonce,
              signal,
              onReady: (text) => {
                spoolResultText = text;
                triggerWake();
              },
            });
          }

          messagePostedAtMs = Date.now();
          let sentMsg;
          try {
            sentMsg = await this.postRoomMessage(cred, target.roomId, envelopeText, { signal });
          } catch (postErr) {
            const isTooLongErr =
              !spoolExchange &&
              postErr instanceof DotUpstreamError &&
              postErr.httpStatus === 400 &&
              /too long|max.*length|character limit/i.test(postErr.message);
            if (isTooLongErr) {
              const tighterBudget = Math.max(8_000, Math.min(16_000, Math.floor(envelopeText.length * 0.55)));
              const retryEnvelopeText = buildDotRoomEnvelope({
                nonce,
                taskNonce,
                mode: effectiveMode,
                backendModel,
                effort,
                workspaceDir: effectiveWorkspaceDir,
                computerName: connectedComputer?.name || "",
                tracePath,
                suppressThinkingTrace,
                parallelPlan,
                payloadOptions,
                maxEnvelopeChars: tighterBudget,
              });
              console.log(
                `[dot-astra] Retrying after upstream 400 message-too-long (${envelopeText.length} -> ${retryEnvelopeText.length} chars)`,
              );
              try {
                sentMsg = await this.postRoomMessage(cred, target.roomId, retryEnvelopeText, { signal });
              } catch (retryErr) {
                if (retryErr instanceof DotUpstreamError && retryErr.httpStatus >= 400 && retryErr.httpStatus < 500) {
                  messagePostedAtMs = 0;
                }
                throw retryErr;
              }
            } else if (isNotFound404(postErr)) {
              messagePostedAtMs = 0;
              console.log(
                `[dot-astra] Dot room ${target.roomId} returned HTTP 404 on message POST; refreshing Dot target...`,
              );
              this.invalidateCachedTarget(cred, target.dotId);
              target = await this.ensureWorkerOrPrimaryDot(cred, { signal, forceRefresh: true });
              const fresh = await prepareRoomAndSnapshot(target);
              rootThreadId = fresh.rootThreadId;
              activeRootThreadForPostBarrier = rootThreadId;
              activeRoomIdForPostBarrier = target.roomId;
              knownIds = new Set(
                fresh.baselineRaw.map((m) => String(m?.id || "")).filter(Boolean),
              );
              messagePostedAtMs = Date.now();
              try {
                sentMsg = await this.postRoomMessage(cred, target.roomId, envelopeText, { signal });
              } catch (postRetryErr) {
                if (postRetryErr instanceof DotUpstreamError && postRetryErr.httpStatus >= 400 && postRetryErr.httpStatus < 500) {
                  messagePostedAtMs = 0;
                }
                throw postRetryErr;
              }
            } else {
              // If POST failed cleanly with an HTTP 4xx validation error (not a mid-flight client abort), no turn was queued.
              if (postErr instanceof DotUpstreamError && postErr.httpStatus >= 400 && postErr.httpStatus < 500) {
                messagePostedAtMs = 0;
              }
              throw postErr;
            }
          }

          knownIds.add(sentMsg.id);
          const sentCreatedAtMs = sentMsg.createdAtMs || Date.now();
          let cursorAfterId = sentMsg.id;

          onProgress?.({
            stage: spoolExchange ? "sent_spool" : "sent",
            nonce,
            sentMessageId: sentMsg.id,
            backendModel,
            effort,
            mode: effectiveMode,
            parallelAgents: parallelPlan?.agents || 1,
          });
          if (effectiveMode !== "direct" && !suppressThinkingTrace) {
            if (parallelPlan) {
              emitTraceStep({
                kind: "subagent_spawn",
                agent: "Dot -> spawn_agent",
                title: `啟動 ${parallelPlan.agents}× 平行子代理 (${parallelPlan.workerModel} · ${parallelPlan.workerEffort}) + 整合主代理 (${backendModel} · ${effort})`,
                detail: `fork_turns="none" · Phase 1 平行探索 -> Phase 2 主代理整合驗證${effectiveWorkspaceDir ? ` · 工作區 ${effectiveWorkspaceDir}` : ""}`,
                stepId: `spawn:${nonce}`,
              });
            } else {
              emitTraceStep({
                kind: "subagent_spawn",
                agent: "Dot -> spawn_agent",
                title: `委派獨立子代理接管主任務：${backendModel} (${effort})`,
                detail: `fork_turns="none" · 獨立乾淨上下文${effectiveWorkspaceDir ? ` · 本機工作區 ${effectiveWorkspaceDir}` : ""}`,
                stepId: `spawn:${nonce}`,
              });
            }
          }

          const effectiveTurnTimeoutMs =
            !this._hasCustomTurnTimeout && effort === "persistent"
              ? Math.max(this.turnTimeoutMs, 3_600_000)
              : this.turnTimeoutMs;
          const effectiveMaxContinuations =
            !this._hasCustomMaxContinuations && effort === "persistent"
              ? Math.max(this.maxPendingContinuations, 60)
              : this.maxPendingContinuations;
          const deadlineMs = Date.now() + effectiveTurnTimeoutMs;
          const initialIdleThreshold = this.pollIntervalMs < 200 ? 2 : 8;
          const recoveryIdleThreshold = this.pollIntervalMs < 200 ? 3 : 20;
          let consecutiveIdleAfterSend = 0;
          let consecutivePollErrors = 0;
          let recoveryNudgeSent = false;
          let pendingContinuations = 0;
          const handledReplyIds = new Set();
          const isOrchestratedTurn = Boolean(parallelPlan || effectiveMode === "workspace");
          let lastProgressNoticeText = "";

          const isRetryablePollError = (err) => {
            if (!err || err.name === "AbortError" || signal?.aborted) return false;
            if (err.name === "AuthError" || String(err.code || "").startsWith("auth_")) return false;
            if (err instanceof DotUpstreamError) {
              if (
                err.code === "dot_empty_reply" ||
                err.code === "dot_agents_pending" ||
                err.code === "dot_turn_timeout"
              ) {
                return false;
              }
              return (
                err.httpStatus === 429 ||
                err.httpStatus === 502 ||
                err.httpStatus === 503 ||
                err.httpStatus === 504
              );
            }
            return true;
          };

          const recordBotMessages = (rawList) => {
            for (const raw of rawList) {
              if (!isDotBotMessage(raw, cred.userId)) continue;
              const norm = normalizeCalpicoMessage(raw);
              if (!norm || !norm.id || knownIds.has(norm.id)) continue;
              if (norm.createdAtMs > 0 && norm.createdAtMs < sentCreatedAtMs - 2000) continue;
              botRepliesById.set(norm.id, norm);
            }
          };

          const tryExtractFinal = (messagesList) => {
            // Check newest-to-oldest for line-anchored `<<<ASTRA_BEGIN_${nonce}>>>` block
            for (let i = messagesList.length - 1; i >= 0; i--) {
              const msg = messagesList[i];
              if (!msg || (msg.id && handledReplyIds.has(msg.id))) continue;
              const extracted = extractTaggedPayload(msg.text, nonce);
              if (extracted !== null) {
                return { text: extracted, tagged: true, sourceMessageId: msg.id };
              }
            }
            return null;
          };

          const handlePendingSignal = async (sourceMessageId) => {
            if (sourceMessageId) {
              handledReplyIds.add(sourceMessageId);
            }
            if (pendingContinuations >= effectiveMaxContinuations) {
              turnCompletedNormally = true;
              throw new DotUpstreamError(
                `Dot subagents remained pending after ${pendingContinuations} continuation turns.`,
                { httpStatus: 504, code: "dot_agents_pending" },
              );
            }
            pendingContinuations++;
            onProgress?.({ stage: "waiting_agents", attempt: pendingContinuations });
            const remainingBudgetMs = Math.max(0, deadlineMs - Date.now());
            const recheckDelayMs = Math.min(
              MAX_PENDING_RECHECK_DELAY_MS,
              Math.max(25, this.pollIntervalMs * 10),
              remainingBudgetMs,
            );
            if (recheckDelayMs > 0) {
              await sleepWithSignal(recheckDelayMs, signal);
            }
            if (Date.now() >= deadlineMs) {
              throw new DotUpstreamError(
                `Timed out after ${Math.round(this.turnTimeoutMs / 1000)}s waiting for Dot subagent completion.`,
                { httpStatus: 504, code: "dot_turn_timeout" },
              );
            }
            const contCred = this.authReader.getCredentials();
            if (rootThreadId) {
              await this.waitUntilRootThreadIdle(contCred, rootThreadId, {
                signal,
                timeoutMs: Math.min(this.idleWaitTimeoutMs, Math.max(1000, deadlineMs - Date.now())),
                onProgress,
              });
            }
            consecutiveIdleAfterSend = 0;
            sawThreadActive = false;
            recoveryNudgeSent = false;
            messagePostedAtMs = Date.now();
            const contSent = await this.postRoomMessage(
              contCred,
              target.roomId,
              buildContinuationPrompt(nonce, pendingContinuations),
              { signal },
            );
            knownIds.add(contSent.id);
            cursorAfterId = contSent.id;
            return { continue: true };
          };

          const finishWithOutput = (opts) => {
            stopWorkspaceWatch();
            traceWatcher?.flush();
            traceWatcher?.stop();
            const extractedTrace = extractAstraThinkingTrace(opts.rawText, taskNonce);
            if (!suppressThinkingTrace) {
              for (const st of extractedTrace.steps) {
                emitTraceStep(st);
              }
            }
            return this._finalizeOutput({
              ...opts,
              rawText: extractedTrace.cleanText,
            });
          };

          const buildSpoolSuccess = (text) => {
            turnCompletedNormally = true;
            returnedViaSpool = true;
            stopSpoolWatch();
            return finishWithOutput({
              rawText: text,
              tagged: true,
              source: "local_spool",
              tools: effectiveTools,
              toolChoice: effectiveToolChoice,
              toolNonce,
              target,
              backendModel,
              effort,
              mode: telemetryMode,
              parallelAgents,
              continuations: pendingContinuations,
              durationMs: Date.now() - startedAtMs,
              rawChars,
              sentChars,
            });
          };

          const resolveTaggedReply = async (taggedHit, defaultSource) => {
            if (isPendingAgentsSignal(taggedHit.text, { isOrchestratedTurn })) {
              return handlePendingSignal(taggedHit.sourceMessageId);
            }
            if (spoolExchange) {
              const trimmedUpper = taggedHit.text.trim().toUpperCase();
              if (trimmedUpper === "SPOOL_OK") {
                for (let retry = 0; retry < 20; retry++) {
                  if (spoolResultText !== null) {
                    return buildSpoolSuccess(spoolResultText);
                  }
                  const diskText = await readSettledSpoolOutput(spoolExchange.outputPath, {
                    nonce,
                    settleMs: 50,
                    signal,
                  });
                  if (diskText !== null) {
                    return buildSpoolSuccess(diskText);
                  }
                  await sleepWithSignal(120, signal);
                }
                return null; // Trigger recovery nudge if subagent claimed SPOOL_OK without writing disk output
              }

              // Subagent wrote full fallback output inline in room instead of spool file.
              turnCompletedNormally = true;
              stopSpoolWatch();
              return finishWithOutput({
                rawText: taggedHit.text,
                tagged: true,
                source: `${defaultSource}_spool_fallback`,
                tools: effectiveTools,
                toolChoice: effectiveToolChoice,
                toolNonce,
                target,
                backendModel,
                effort,
                mode: telemetryMode,
                parallelAgents,
                continuations: pendingContinuations,
                durationMs: Date.now() - startedAtMs,
                rawChars,
                sentChars,
              });
            }

            turnCompletedNormally = true;
            return finishWithOutput({
              rawText: taggedHit.text,
              tagged: true,
              source: defaultSource,
              tools: effectiveTools,
              toolChoice: effectiveToolChoice,
              toolNonce,
              target,
              backendModel,
              effort,
              mode: telemetryMode,
              parallelAgents,
              continuations: pendingContinuations,
              durationMs: Date.now() - startedAtMs,
              rawChars,
              sentChars,
            });
          };

          while (true) {
            if (signal?.aborted) {
              const err = new Error("Client disconnected while Dot turn was in flight");
              err.name = "AbortError";
              throw err;
            }
            if (spoolResultText !== null) {
              return buildSpoolSuccess(spoolResultText);
            }
            if (Date.now() >= deadlineMs) {
              throw new DotUpstreamError(
                `Timed out after ${Math.round(this.turnTimeoutMs / 1000)}s waiting for Dot subagent completion.`,
                { httpStatus: 504, code: "dot_turn_timeout" },
              );
            }

            // Wait either pollIntervalMs, instant Celsius WS wakeup, or instant local spool fs.watch wakeup
            await new Promise((resolve, reject) => {
              let timer = null;
              const onAbort = () => {
                if (timer) clearTimeout(timer);
                wakeWaiter = null;
                const err = new Error("Aborted");
                err.name = "AbortError";
                reject(err);
              };
              wakeWaiter = () => {
                if (timer) clearTimeout(timer);
                if (signal) signal.removeEventListener("abort", onAbort);
                resolve();
              };
              timer = setTimeout(() => {
                wakeWaiter = null;
                if (signal) signal.removeEventListener("abort", onAbort);
                resolve();
              }, this.pollIntervalMs);
              if (signal) {
                if (signal.aborted) {
                  onAbort();
                  return;
                }
                signal.addEventListener("abort", onAbort, { once: true });
              }
            });

            if (spoolResultText !== null) {
              return buildSpoolSuccess(spoolResultText);
            }

            try {
              const freshCred = this.authReader.getCredentials();
              const drained = await this._drainRoomMessagesSince(
                freshCred,
                target.roomId,
                cursorAfterId,
                { signal },
              );
              cursorAfterId = drained.nextCursorAfter;
              recordBotMessages(drained.items);

              if (spoolResultText !== null) {
                return buildSpoolSuccess(spoolResultText);
              }

              const replies = [...botRepliesById.values()];
              const latestReply = replies.at(-1);

              // Handle container transplant mid-turn (`aeon_transplant`)
              if (latestReply?.turnTrigger === "aeon_transplant") {
                const profRes = await this._dotRequest(freshCred, {
                  method: "GET",
                  path: `/tbo/${encodeURIComponent(target.dotId)}`,
                  signal,
                }).catch(() => null);
                const updatedRoot = profRes?.data?.active_root_thread_id;
                if (typeof updatedRoot === "string" && updatedRoot) {
                  rootThreadId = updatedRoot;
                  target.rootThreadId = updatedRoot;
                  activeRootThreadForPostBarrier = updatedRoot;
                }
              }

              if (latestReply && latestReply.text && latestReply.text !== lastProgressNoticeText) {
                lastProgressNoticeText = latestReply.text;
                if (extractTaggedPayload(latestReply.text, nonce) === null) {
                  onProgress?.({
                    stage: "dot_progress",
                    preview: latestReply.text.slice(0, 160),
                  });
                }
              }

              // Fast path: valid line-anchored tagged block arrived in main room!
              const taggedHit = tryExtractFinal(replies);
              if (taggedHit) {
                const resolved = await resolveTaggedReply(taggedHit, "room_messages");
                if (resolved?.continue) continue;
                if (resolved) return resolved;
                if (!recoveryNudgeSent) {
                  recoveryNudgeSent = true;
                  consecutiveIdleAfterSend = 0;
                  sawThreadActive = false;
                  onProgress?.({ stage: "sending_recovery_nudge" });
                  messagePostedAtMs = Date.now();
                  const nudgeSent = await this.postRoomMessage(
                    freshCred,
                    target.roomId,
                    buildRecoveryNudgePrompt(nonce),
                    { signal },
                  );
                  knownIds.add(nudgeSent.id);
                  cursorAfterId = nudgeSent.id;
                  continue;
                }
              }

              // Check root thread busy/idle status
              const threadStatus = rootThreadId
                ? await this.getRootThreadStatus(freshCred, rootThreadId, { signal })
                : { type: "unknown", idle: false, active: true };
              consecutivePollErrors = 0;

              if (spoolResultText !== null) {
                return buildSpoolSuccess(spoolResultText);
              }

              if (threadStatus.active) {
                sawThreadActive = true;
                consecutiveIdleAfterSend = 0;
                onProgress?.({ stage: "running", threadStatus: threadStatus.type });
                if (
                  this.enableLiveTopicTrace &&
                  !suppressThinkingTrace &&
                  Date.now() - lastTopicPollAtMs >= 4500
                ) {
                  lastTopicPollAtMs = Date.now();
                  await this._pollLiveActivityTopicTrace(freshCred, {
                    dotId: target.dotId,
                    sinceMs: sentCreatedAtMs,
                    seenTopicItemKeys,
                    emitTraceStep,
                    signal,
                  });
                }
                continue;
              }

              if (threadStatus.idle) {
                const elapsedSinceSend = Date.now() - messagePostedAtMs;
                // Right after POST /messages, rootThread can briefly read "idle" for 1-3s before Orbit dispatches the turn.
                if (!sawThreadActive && replies.length === 0 && elapsedSinceSend < this.postSendDispatchGraceMs) {
                  continue;
                }
                consecutiveIdleAfterSend++;

                if (spoolExchange) {
                  const diskText = await readSettledSpoolOutput(spoolExchange.outputPath, {
                    nonce,
                    settleMs: 60,
                    signal,
                  });
                  if (diskText !== null) {
                    return buildSpoolSuccess(diskText);
                  }
                }

                // Re-poll room once more on idle transition to catch final-millisecond delivery
                const finalDrain = await this._drainRoomMessagesSince(
                  freshCred,
                  target.roomId,
                  cursorAfterId,
                  { signal },
                );
                cursorAfterId = finalDrain.nextCursorAfter;
                recordBotMessages(finalDrain.items);
                const updatedReplies = [...botRepliesById.values()];
                const secondTaggedHit = tryExtractFinal(updatedReplies);
                if (secondTaggedHit) {
                  const resolved = await resolveTaggedReply(secondTaggedHit, "room_messages");
                  if (resolved?.continue) continue;
                  if (resolved) return resolved;
                }

                // Fallback 1: Check Activity Topics (`/tbo/{id}/activity/topics` -> `/messaging/rooms/{roomId}/activity/topics/{topicId}/messages`)
                const topicBotMsgs = await this.fetchRecentActivityTopicBotMessages(freshCred, {
                  dotId: target.dotId,
                  roomId: target.roomId,
                  sinceMs: sentCreatedAtMs,
                  currentNonce: nonce,
                  signal,
                });
                const topicTaggedHit = tryExtractFinal(topicBotMsgs);
                if (topicTaggedHit) {
                  const resolved = await resolveTaggedReply(topicTaggedHit, "activity_topic");
                  if (resolved?.continue) continue;
                  if (resolved) return resolved;
                }

                // Combine room + topic substantive non-ACK candidates (strictly excluding foreign turn nonces!)
                const allCandidates = [...updatedReplies, ...topicBotMsgs].filter(
                  (m) =>
                    m.text &&
                    (!m.id || !handledReplyIds.has(m.id)) &&
                    !hasForeignAstraMarker(m.text, nonce) &&
                    !isLikelyShortAckMessage(m.text, nonce) &&
                    !(spoolExchange && m.text.trim().toUpperCase() === "SPOOL_OK"),
                );

                if (allCandidates.length === 0 && isOrchestratedTurn && consecutiveIdleAfterSend >= initialIdleThreshold) {
                  // Orchestrated turns: Dot may idle silently after a wait_agent timeout while hidden child agents keep running.
                  await handlePendingSignal(null);
                  continue;
                }

                // Fallback 2: If rootThread is idle and we only got a short ACK (or empty) without substantive content,
                // send ONE single recovery follow-up nudge!
                if (allCandidates.length === 0 && !recoveryNudgeSent && consecutiveIdleAfterSend >= initialIdleThreshold) {
                  recoveryNudgeSent = true;
                  consecutiveIdleAfterSend = 0;
                  sawThreadActive = false;
                  onProgress?.({ stage: "sending_recovery_nudge" });
                  messagePostedAtMs = Date.now();
                  const nudgeSent = await this.postRoomMessage(
                    freshCred,
                    target.roomId,
                    buildRecoveryNudgePrompt(nonce),
                    { signal },
                  );
                  knownIds.add(nudgeSent.id);
                  cursorAfterId = nudgeSent.id;
                  continue;
                }

                // If we have a substantive non-ACK reply and rootThread is confirmed idle, accept it cleanly.
                if (allCandidates.length > 0) {
                  const best = allCandidates.reduce((acc, cur) =>
                    cur.text.length >= acc.text.length ? cur : acc,
                  );
                  if (isPendingAgentsSignal(best.text, { isOrchestratedTurn })) {
                    await handlePendingSignal(best.id);
                    continue;
                  }
                  turnCompletedNormally = true;
                  return finishWithOutput({
                    rawText: best.text.trim(),
                    tagged: false,
                    source: topicBotMsgs.includes(best) ? "activity_topic_untagged" : "room_untagged",
                    tools: effectiveTools,
                    toolChoice: effectiveToolChoice,
                    toolNonce,
                    target,
                    backendModel,
                    effort,
                    mode: telemetryMode,
                    parallelAgents,
                    continuations: pendingContinuations,
                    durationMs: Date.now() - startedAtMs,
                    rawChars,
                    sentChars,
                  });
                }

                if (recoveryNudgeSent && consecutiveIdleAfterSend >= recoveryIdleThreshold) {
                  const safeFallbacks = [...updatedReplies, ...topicBotMsgs].filter(
                    (m) =>
                      m.text &&
                      (!m.id || !handledReplyIds.has(m.id)) &&
                      !hasForeignAstraMarker(m.text, nonce) &&
                      !isLikelyShortAckMessage(m.text, nonce) &&
                      !(spoolExchange && m.text.trim().toUpperCase() === "SPOOL_OK"),
                  );
                  const lastFallback = safeFallbacks.at(-1)?.text || "";
                  if (lastFallback.trim()) {
                    turnCompletedNormally = true;
                    return finishWithOutput({
                      rawText: lastFallback.trim(),
                      tagged: false,
                      source: "post_recovery_fallback",
                      tools: effectiveTools,
                      toolChoice: effectiveToolChoice,
                      toolNonce,
                      target,
                      backendModel,
                      effort,
                      mode: telemetryMode,
                      parallelAgents,
                      continuations: pendingContinuations,
                      durationMs: Date.now() - startedAtMs,
                      rawChars,
                      sentChars,
                    });
                  }
                  turnCompletedNormally = true;
                  throw new DotUpstreamError(
                    "Dot root thread returned to idle without producing a substantive reply message.",
                    { httpStatus: 502, code: "dot_empty_reply" },
                  );
                }
              }
            } catch (pollErr) {
              if (!isRetryablePollError(pollErr) || consecutivePollErrors >= 6) {
                throw pollErr;
              }
              consecutivePollErrors++;
              continue;
            }
          }
        } finally {
          stopWorkspaceWatch();
          traceWatcher?.stop();
          if (traceExchange) {
            traceExchange.cleanup();
            traceExchange = null;
          }
          stopSpoolWatch();
          closeWs();
          if (turnCompletedNormally && botRepliesById.size > 0) {
            const lastReplyId = [...botRepliesById.keys()].at(-1) || "";
            await this.markRoomRead(this.authReader.getCredentials(), target.roomId, lastReplyId);
          }
          if (!returnedViaSpool && spoolExchange) {
            spoolExchange.cleanup();
            spoolExchange = null;
          }
        }
      },
      {
        signal,
        priority: queuePriority,
        afterTurnHook: async () => {
          // Ensure root thread settles to idle before releasing mutex to the next queued request,
          // including waiting through Orbit's post-send dispatch window if the caller aborted right after POST /messages!
          try {
            if (!activeRootThreadForPostBarrier || messagePostedAtMs === 0) return;
            const cred = this.authReader.getCredentials();

            if (!turnCompletedNormally) {
              if (!sawThreadActive && this.postSendDispatchGraceMs > 0) {
                const graceDeadline = messagePostedAtMs + this.postSendDispatchGraceMs;
                const checkStepMs = Math.min(400, Math.max(25, this.pollIntervalMs * 2));
                while (Date.now() < graceDeadline) {
                  const st = await this.getRootThreadStatus(cred, activeRootThreadForPostBarrier);
                  if (st.active) {
                    sawThreadActive = true;
                    break;
                  }
                  const remaining = graceDeadline - Date.now();
                  if (remaining <= 0) break;
                  await sleepWithSignal(Math.min(checkStepMs, remaining));
                }
              }
              await this.waitUntilRootThreadIdle(cred, activeRootThreadForPostBarrier, {
                timeoutMs: this.idleWaitTimeoutMs,
                roomId: activeRoomIdForPostBarrier,
              });
              return;
            }

            await this.waitUntilRootThreadIdle(cred, activeRootThreadForPostBarrier, {
              timeoutMs: returnedViaSpool
                ? Math.min(8_000, this.idleWaitTimeoutMs)
                : Math.min(2_500, this.idleWaitTimeoutMs),
              roomId: activeRoomIdForPostBarrier,
            });
            if (returnedViaSpool && activeRoomIdForPostBarrier) {
              await this.markRoomRead(cred, activeRoomIdForPostBarrier);
            }
          } finally {
            if (spoolExchange) {
              spoolExchange.cleanup();
              spoolExchange = null;
            }
            if (traceExchange) {
              traceExchange.cleanup();
              traceExchange = null;
            }
          }
        },
      },
    );
  }

  _finalizeOutput({
    rawText,
    tagged,
    source,
    tools,
    toolChoice,
    toolNonce,
    target,
    backendModel,
    effort,
    mode,
    parallelAgents = 1,
    continuations = 0,
    durationMs,
    rawChars = 0,
    sentChars = 0,
  }) {
    const parsedTools = parseExtractedToolCalls(rawText, tools, { toolNonce, toolChoice });
    const fallbackTools =
      !parsedTools && Array.isArray(tools) && tools.length > 0 && toolChoice !== "none" && !toolNonce
        ? parseExtractedToolCalls(rawText, tools, { toolNonce: "", toolChoice })
        : parsedTools;
    const toolCalls = fallbackTools ? fallbackTools.toolCalls : [];
    const text = fallbackTools ? fallbackTools.accompanyingText : rawText;

    console.log(
      `[dot-astra] Turn done: model=${backendModel} effort=${effort} mode=${mode} parallel=${parallelAgents} continuations=${continuations} elapsed=${((Number(durationMs) || 0) / 1000).toFixed(1)}s source=${source}`,
    );
    this.recordTurnTelemetry({
      backendModel,
      effort,
      mode,
      parallelAgents,
      continuations,
      source,
      workerMode: target.workerMode,
      durationMs,
      rawChars,
      sentChars,
      toolCount: Array.isArray(tools) ? tools.length : 0,
      toolCallsReturned: toolCalls.length,
    });

    return {
      text,
      toolCalls,
      finishReason: fallbackTools ? "tool_calls" : "stop",
      tagged,
      source,
      workerMode: target.workerMode,
      backendModel,
      effort,
      mode,
      parallelAgents,
      continuations,
      durationMs,
      rawChars,
      sentChars,
    };
  }
}
