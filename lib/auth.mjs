import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Near-expiry threshold (10 minutes) at which we force a disk stat/re-read
 * of ~/.codex/auth.json so we pick up fresh access_tokens rotated by running codex.exe.
 *
 * CRITICAL AUTH SAFETY INVARIANT:
 * Running `codex.exe` holds a single-use rotating OAuth `refresh_token` in memory.
 * This module ONLY reads `tokens.access_token` and `tokens.account_id` from disk.
 * It NEVER reads, stores, logs, or transmits `refresh_token` and NEVER calls
 * `https://auth.openai.com/oauth/token`.
 */
export const NEAR_EXPIRY_RELOAD_MS = 10 * 60 * 1000;
export const EXPIRY_SKEW_MS = 5 * 1000;

export class AuthError extends Error {
  constructor(message, { httpStatus = 401, code = "invalid_api_key" } = {}) {
    super(message);
    this.name = "AuthError";
    this.httpStatus = httpStatus;
    this.code = code;
  }
}

export function resolveDefaultCodexHome(env = process.env) {
  if (env.CODEX_HOME && String(env.CODEX_HOME).trim()) {
    return path.resolve(String(env.CODEX_HOME).trim());
  }
  return path.join(os.homedir(), ".codex");
}

export function resolveDefaultAuthPath(env = process.env) {
  if (env.DOT_ASTRA_AUTH_PATH && String(env.DOT_ASTRA_AUTH_PATH).trim()) {
    return path.resolve(String(env.DOT_ASTRA_AUTH_PATH).trim());
  }
  return path.join(resolveDefaultCodexHome(env), "auth.json");
}

export function decodeJwtPayload(jwt) {
  if (typeof jwt !== "string" || !jwt.trim()) return null;
  const parts = jwt.trim().split(".");
  if (parts.length < 2) return null;
  try {
    const raw = Buffer.from(parts[1], "base64url").toString("utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function extractJwtMetadata(accessToken, explicitAccountId = "") {
  const payload = decodeJwtPayload(accessToken);
  const authClaim =
    payload && typeof payload["https://api.openai.com/auth"] === "object"
      ? payload["https://api.openai.com/auth"]
      : {};
  const accountId = String(
    explicitAccountId || authClaim?.chatgpt_account_id || payload?.chatgpt_account_id || "",
  ).trim();
  const userId = String(
    authClaim?.chatgpt_user_id || authClaim?.user_id || payload?.sub || "",
  ).trim();
  const planType = String(authClaim?.chatgpt_plan_type || "").trim();
  const expSec = Number(payload?.exp || 0);
  const expiresAtMs = Number.isFinite(expSec) && expSec > 0 ? expSec * 1000 : 0;
  return {
    accountId,
    userId,
    planType,
    expiresAtMs,
  };
}

/**
 * Read-only, mtime-aware credential loader for ~/.codex/auth.json.
 * Never touches `tokens.refresh_token`.
 */
export class CodexAuthReader {
  constructor({ authPath = resolveDefaultAuthPath(), nowFn = () => Date.now() } = {}) {
    this.authPath = authPath;
    this.nowFn = nowFn;
    this._cached = null;
    this._cachedMtimeMs = -1;
  }

  _readFromDisk() {
    let stat;
    try {
      stat = fs.statSync(this.authPath);
    } catch (err) {
      throw new AuthError(
        `Codex auth.json not found at ${this.authPath}. Sign in via Codex Desktop first.`,
        { httpStatus: 401, code: "auth_file_missing" },
      );
    }

    let rawText;
    try {
      rawText = fs.readFileSync(this.authPath, "utf8");
    } catch (err) {
      throw new AuthError(`Unable to read Codex auth.json: ${err?.message || String(err)}`, {
        httpStatus: 401,
        code: "auth_file_unreadable",
      });
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new AuthError(`Codex auth.json contains invalid JSON at ${this.authPath}.`, {
        httpStatus: 401,
        code: "auth_file_corrupt",
      });
    }

    // Strictly extract ONLY access_token and account_id; ignore refresh_token completely.
    const tokens = parsed && typeof parsed.tokens === "object" ? parsed.tokens : {};
    const accessToken = String(tokens?.access_token || parsed?.access_token || "").trim();
    const rawAccountId = String(tokens?.account_id || parsed?.account_id || "").trim();

    if (!accessToken) {
      throw new AuthError(
        `Codex auth.json has no tokens.access_token. Open Codex Desktop to sign in.`,
        { httpStatus: 401, code: "missing_access_token" },
      );
    }

    const meta = extractJwtMetadata(accessToken, rawAccountId);
    const frozen = Object.freeze({
      accessToken,
      accountId: meta.accountId,
      userId: meta.userId,
      planType: meta.planType,
      expiresAtMs: meta.expiresAtMs,
      mtimeMs: stat.mtimeMs,
    });

    this._cached = frozen;
    this._cachedMtimeMs = stat.mtimeMs;
    return frozen;
  }

  getCredentials() {
    const now = this.nowFn();
    let currentMtimeMs = -1;
    try {
      currentMtimeMs = fs.statSync(this.authPath).mtimeMs;
    } catch {
      this._cached = null;
      this._cachedMtimeMs = -1;
      return this._readFromDisk();
    }

    const nearExpiry =
      this._cached &&
      this._cached.expiresAtMs > 0 &&
      this._cached.expiresAtMs - now <= NEAR_EXPIRY_RELOAD_MS;

    let cred = this._cached;
    if (!cred || currentMtimeMs !== this._cachedMtimeMs || nearExpiry) {
      cred = this._readFromDisk();
    }

    if (cred.expiresAtMs > 0 && cred.expiresAtMs <= now + EXPIRY_SKEW_MS) {
      // One final disk re-read in case codex.exe wrote a fresh token milliseconds ago.
      cred = this._readFromDisk();
      if (cred.expiresAtMs > 0 && cred.expiresAtMs <= now + EXPIRY_SKEW_MS) {
        throw new AuthError(
          `Codex access_token expired at ${new Date(cred.expiresAtMs).toISOString()}. Open Codex Desktop so it refreshes auth.json automatically (dot-astra-api never consumes refresh_token).`,
          { httpStatus: 401, code: "token_expired" },
        );
      }
    }

    return cred;
  }

  /**
   * Safe public summary for /healthz (never exposes tokens, account_id, user_id, or email).
   */
  getSafeStatus() {
    try {
      const cred = this.getCredentials();
      const now = this.nowFn();
      const expiresInSec =
        cred.expiresAtMs > 0 ? Math.max(0, Math.floor((cred.expiresAtMs - now) / 1000)) : null;
      return {
        authenticated: true,
        planType: cred.planType || null,
        expiresInSec,
      };
    } catch (err) {
      return {
        authenticated: false,
        errorCode: err?.code || "unauthenticated",
        message: err?.message || "Unauthenticated",
      };
    }
  }
}
