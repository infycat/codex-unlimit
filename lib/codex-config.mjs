import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { resolveDefaultCodexHome } from "./auth.mjs";

export const DEFAULT_LOCAL_OPENAI_BASE_URL = "http://127.0.0.1:8787/v1";

export function resolveDefaultCodexConfigPath(env = process.env) {
  if (env.DOT_ASTRA_CODEX_CONFIG_PATH && String(env.DOT_ASTRA_CODEX_CONFIG_PATH).trim()) {
    return path.resolve(String(env.DOT_ASTRA_CODEX_CONFIG_PATH).trim());
  }
  return path.join(resolveDefaultCodexHome(env), "config.toml");
}

function sha256Text(text) {
  return crypto.createHash("sha256").update(String(text), "utf8").digest("hex");
}

function detectEol(text) {
  return typeof text === "string" && text.includes("\r\n") ? "\r\n" : "\n";
}

function stripUtf8Bom(text) {
  if (typeof text !== "string") return "";
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function formatTomlBasicString(val) {
  const escaped = String(val)
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n")
    .replace(/\t/g, "\\t");
  return `"${escaped}"`;
}

function parseSimpleTomlStringValue(rawVal = "") {
  const trimmed = String(rawVal).trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('"')) {
    let out = "";
    let escaped = false;
    for (let i = 1; i < trimmed.length; i++) {
      const ch = trimmed[i];
      if (escaped) {
        if (ch === "n") out += "\n";
        else if (ch === "r") out += "\r";
        else if (ch === "t") out += "\t";
        else out += ch;
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        return out;
      }
      out += ch;
    }
    return null;
  }

  if (trimmed.startsWith("'")) {
    const endIdx = trimmed.indexOf("'", 1);
    if (endIdx !== -1) {
      return trimmed.slice(1, endIdx);
    }
    return null;
  }

  const hashIdx = trimmed.indexOf("#");
  return (hashIdx === -1 ? trimmed : trimmed.slice(0, hashIdx)).trim();
}

/**
 * Advances TOML lexer state across a single line so multi-line strings (`"""`, `'''`),
 * multi-line arrays (`[...]`), and inline tables (`{...}`) at top-level are never
 * mistaken for `[section]` table headers.
 */
function advanceTomlLineState(line, state) {
  let i = 0;
  const len = line.length;

  while (i < len) {
    if (state.inMultiBasic) {
      if (line[i] === "\\") {
        i += 2;
        continue;
      }
      if (line.startsWith('"""', i)) {
        let extra = 0;
        while (extra < 2 && line[i + 3 + extra] === '"') extra++;
        state.inMultiBasic = false;
        i += 3 + extra;
        continue;
      }
      i++;
      continue;
    }

    if (state.inMultiLiteral) {
      if (line.startsWith("'''", i)) {
        let extra = 0;
        while (extra < 2 && line[i + 3 + extra] === "'") extra++;
        state.inMultiLiteral = false;
        i += 3 + extra;
        continue;
      }
      i++;
      continue;
    }

    if (state.inBasic) {
      if (line[i] === "\\") {
        i += 2;
        continue;
      }
      if (line[i] === '"') {
        state.inBasic = false;
      }
      i++;
      continue;
    }

    if (state.inLiteral) {
      if (line[i] === "'") {
        state.inLiteral = false;
      }
      i++;
      continue;
    }

    const ch = line[i];
    if (ch === "#") {
      break; // Rest of line is a TOML comment
    }
    if (line.startsWith('"""', i)) {
      state.inMultiBasic = true;
      i += 3;
      continue;
    }
    if (line.startsWith("'''", i)) {
      state.inMultiLiteral = true;
      i += 3;
      continue;
    }
    if (ch === '"') {
      state.inBasic = true;
      i++;
      continue;
    }
    if (ch === "'") {
      state.inLiteral = true;
      i++;
      continue;
    }
    if (ch === "[" || ch === "{") {
      state.bracketDepth++;
      i++;
      continue;
    }
    if (ch === "]" || ch === "}") {
      state.bracketDepth = Math.max(0, state.bracketDepth - 1);
      i++;
      continue;
    }
    i++;
  }

  // Single-line strings do not cross line boundaries in TOML
  state.inBasic = false;
  state.inLiteral = false;
}

function isTopLevelSectionHeaderLine(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith("[")) return false;
  // Must be [table] or [[array_table]] (not bare `[`)
  return /^\[\s*\[?\s*[A-Za-z0-9_"'.-]+/.test(trimmed);
}

function matchTopLevelKeyAssignment(line) {
  // Matches bare or quoted top-level TOML key = value
  const m = /^\s*(?:([A-Za-z0-9_-]+)|"([^"]+)"|'([^']+)')\s*=(.*)$/.exec(line);
  if (!m) return null;
  const key = m[1] || m[2] || m[3] || "";
  const rhs = m[4] ?? "";
  return { key, rhs };
}

/**
 * Scans a TOML document into:
 * - `lines`: array of lines (without EOL chars)
 * - `eol`: detected line ending (`\r\n` or `\n`)
 * - `firstSectionLine`: index of the first `[section]` header (or `lines.length` if none)
 * - `topEntries`: ordered list of top-level key assignments `{ key, startLine, endLine, rhsFirstLine, stringValue }`
 * - `sections`: list of `{ header, startLine }` for conflict diagnostics
 */
export function scanTomlStructure(rawContent = "") {
  const clean = stripUtf8Bom(String(rawContent ?? ""));
  const eol = detectEol(clean);
  const lines = clean.length === 0 ? [] : clean.split(/\r?\n/);

  const state = {
    inMultiBasic: false,
    inMultiLiteral: false,
    inBasic: false,
    inLiteral: false,
    bracketDepth: 0,
  };

  let firstSectionLine = lines.length;
  const topEntries = [];
  const sections = [];
  let activeEntry = null;

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const atTopIdle =
      !state.inMultiBasic && !state.inMultiLiteral && state.bracketDepth === 0;

    if (atTopIdle && isTopLevelSectionHeaderLine(line)) {
      if (firstSectionLine === lines.length) {
        firstSectionLine = idx;
      }
      sections.push({ header: line.trim(), startLine: idx });
      advanceTomlLineState(line, state);
      continue;
    }

    if (firstSectionLine === lines.length && atTopIdle) {
      const kv = matchTopLevelKeyAssignment(line);
      if (kv) {
        activeEntry = {
          key: kv.key,
          startLine: idx,
          endLine: idx,
          rhsFirstLine: kv.rhs,
          stringValue: parseSimpleTomlStringValue(kv.rhs),
        };
        topEntries.push(activeEntry);
      }
    }

    advanceTomlLineState(line, state);

    if (activeEntry) {
      activeEntry.endLine = idx;
      if (!state.inMultiBasic && !state.inMultiLiteral && state.bracketDepth === 0) {
        activeEntry = null;
      }
    }
  }

  return {
    eol,
    lines,
    firstSectionLine,
    topEntries,
    sections,
  };
}

function stripTrailingTomlComment(headerLine = "") {
  let inDouble = false;
  let inSingle = false;
  let escaped = false;
  for (let i = 0; i < headerLine.length; i++) {
    const ch = headerLine[i];
    if (inDouble) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }
    if (inSingle) {
      if (ch === "'") inSingle = false;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
    } else if (ch === "'") {
      inSingle = true;
    } else if (ch === "#") {
      return headerLine.slice(0, i).trim();
    }
  }
  return headerLine.trim();
}

function detectProviderSectionConflicts(lines, sections, expectedBaseUrl) {
  const warnings = [];
  for (let sIdx = 0; sIdx < sections.length; sIdx++) {
    const sec = sections[sIdx];
    const nextStart = sIdx + 1 < sections.length ? sections[sIdx + 1].startLine : lines.length;
    const cleanHeader = stripTrailingTomlComment(sec.header);
    const normHdr = cleanHeader.replace(/\s+/g, "").toLowerCase();
    if (
      normHdr === "[model_providers.openai]" ||
      normHdr === '[model_providers."openai"]' ||
      normHdr === "[model_providers.'openai']"
    ) {
      for (let i = sec.startLine + 1; i < nextStart; i++) {
        const kv = matchTopLevelKeyAssignment(lines[i]);
        if (kv && kv.key === "base_url") {
          const val = parseSimpleTomlStringValue(kv.rhs);
          if (val && expectedBaseUrl && val.replace(/\/+$/, "") !== expectedBaseUrl.replace(/\/+$/, "")) {
            warnings.push(
              `Section ${cleanHeader} defines base_url = ${JSON.stringify(val)}, which may override top-level openai_base_url.`,
            );
          }
        }
      }
    }
  }
  return warnings;
}

function getBackupPaths(configPath) {
  return {
    backupPath: `${configPath}.dot-astra-backup.toml`,
    metaPath: `${configPath}.dot-astra-meta.json`,
  };
}

function atomicWriteFileSync(filePath, content) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.dot-astra-tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmpPath, content, "utf8");
  const verifyHash = sha256Text(fs.readFileSync(tmpPath, "utf8"));
  if (verifyHash !== sha256Text(content)) {
    try {
      fs.unlinkSync(tmpPath);
    } catch {}
    throw new Error(`Atomic write verification failed for ${filePath}`);
  }
  try {
    fs.renameSync(tmpPath, filePath);
  } catch {
    fs.copyFileSync(tmpPath, filePath);
    try {
      fs.unlinkSync(tmpPath);
    } catch {}
  }
}

function loadBackupMeta(metaPath) {
  try {
    if (!fs.existsSync(metaPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(metaPath, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function normalizeOpenAiBaseUrl(rawUrl = DEFAULT_LOCAL_OPENAI_BASE_URL) {
  const trimmed = String(rawUrl || DEFAULT_LOCAL_OPENAI_BASE_URL).trim().replace(/\/+$/, "");
  if (!trimmed) return DEFAULT_LOCAL_OPENAI_BASE_URL;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid base URL: '${rawUrl}'`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Base URL must use http:// or https:// (got '${parsed.protocol}')`);
  }
  return trimmed.endsWith("/v1") ? trimmed : `${trimmed}/v1`;
}

/**
 * Pure read-only inspection of a Codex `config.toml` file.
 * Never creates or modifies any file on disk.
 */
export function getCodexConnectionStatus({
  configPath = resolveDefaultCodexConfigPath(),
  expectedBaseUrl = DEFAULT_LOCAL_OPENAI_BASE_URL,
} = {}) {
  const absConfigPath = path.resolve(configPath);
  const normExpected = normalizeOpenAiBaseUrl(expectedBaseUrl);
  const { backupPath, metaPath } = getBackupPaths(absConfigPath);
  const configExists = fs.existsSync(absConfigPath);
  const backupExists = fs.existsSync(backupPath);
  const meta = loadBackupMeta(metaPath);

  if (!configExists) {
    return {
      connected: false,
      mode: "default_openai",
      configPath: absConfigPath,
      configExists: false,
      expectedBaseUrl: normExpected,
      openaiBaseUrl: null,
      modelProvider: null,
      model: null,
      modelReasoningEffort: null,
      profile: null,
      backupPath,
      backupExists,
      hasManagedMeta: Boolean(meta),
      warnings: [],
      restartNote: "Restart Codex Desktop after changing connection settings so it reloads config.toml.",
    };
  }

  const raw = fs.readFileSync(absConfigPath, "utf8");
  const scanned = scanTomlStructure(raw);

  const findLastTop = (k) => {
    const matches = scanned.topEntries.filter((e) => e.key === k);
    return matches.length > 0 ? matches[matches.length - 1] : null;
  };

  const baseEntry = findLastTop("openai_base_url");
  const providerEntry = findLastTop("model_provider");
  const modelEntry = findLastTop("model");
  const effortEntry = findLastTop("model_reasoning_effort");
  const profileEntry = findLastTop("profile");

  const openaiBaseUrl = baseEntry?.stringValue ?? null;
  const modelProvider = providerEntry?.stringValue ?? null;
  const effectiveProvider = modelProvider || "openai";

  const baseMatches =
    typeof openaiBaseUrl === "string" &&
    openaiBaseUrl.replace(/\/+$/, "").toLowerCase() === normExpected.replace(/\/+$/, "").toLowerCase();
  const connected = Boolean(baseMatches && effectiveProvider === "openai");

  const warnings = detectProviderSectionConflicts(scanned.lines, scanned.sections, normExpected);
  const dupBase = scanned.topEntries.filter((e) => e.key === "openai_base_url").length;
  const dupProv = scanned.topEntries.filter((e) => e.key === "model_provider").length;
  if (dupBase > 1) warnings.push(`Duplicate top-level openai_base_url entries (${dupBase}) detected.`);
  if (dupProv > 1) warnings.push(`Duplicate top-level model_provider entries (${dupProv}) detected.`);
  if (profileEntry?.stringValue) {
    warnings.push(
      `Active top-level profile = ${JSON.stringify(profileEntry.stringValue)} may override top-level provider settings.`,
    );
  }

  return {
    connected,
    mode: connected
      ? "connected_dot_astra"
      : openaiBaseUrl
        ? "custom_gateway"
        : "default_openai",
    configPath: absConfigPath,
    configExists: true,
    expectedBaseUrl: normExpected,
    openaiBaseUrl,
    modelProvider,
    model: modelEntry?.stringValue ?? null,
    modelReasoningEffort: effortEntry?.stringValue ?? null,
    profile: profileEntry?.stringValue ?? null,
    backupPath,
    backupExists,
    hasManagedMeta: Boolean(meta),
    warnings,
    restartNote: "Restart Codex Desktop after changing connection settings so it reloads config.toml.",
  };
}

/**
 * Pure string transformation that surgically sets top-level `openai_base_url` and `model_provider`
 * (and optional `model` / `model_reasoning_effort`) strictly before the first `[section]` header
 * while preserving every other line, comment, and MCP server section byte-for-byte.
 */
export function applyConnectTomlEdit(
  rawContent = "",
  {
    baseUrl = DEFAULT_LOCAL_OPENAI_BASE_URL,
    setDefaultModel = false,
    defaultModel = "gpt-6.3-astra",
    defaultEffort = "ultra",
  } = {},
) {
  const normBaseUrl = normalizeOpenAiBaseUrl(baseUrl);
  const scanned = scanTomlStructure(rawContent);
  const eol = rawContent ? scanned.eol : process.platform === "win32" ? "\r\n" : "\n";

  const desiredPairs = [
    ["openai_base_url", formatTomlBasicString(normBaseUrl)],
    ["model_provider", formatTomlBasicString("openai")],
  ];
  if (setDefaultModel) {
    desiredPairs.push(["model", formatTomlBasicString(defaultModel)]);
    desiredPairs.push(["model_reasoning_effort", formatTomlBasicString(defaultEffort)]);
  }

  if (scanned.lines.length === 0 || (scanned.lines.length === 1 && scanned.lines[0] === "")) {
    return desiredPairs.map(([k, v]) => `${k} = ${v}`).join(eol) + eol;
  }

  const preambleLines = scanned.lines.slice(0, scanned.firstSectionLine);
  const sectionLines = scanned.lines.slice(scanned.firstSectionLine);
  const preambleEntries = scanned.topEntries.filter((e) => e.endLine < scanned.firstSectionLine);

  // Build line-action plan across preambleLines so indices remain stable
  const replacementsByStart = new Map();
  const linesToRemove = new Set();
  const keysToPrepend = [];

  for (const [key, formattedVal] of desiredPairs) {
    const matches = preambleEntries.filter((e) => e.key === key);
    const newLine = `${key} = ${formattedVal}`;
    if (matches.length === 0) {
      keysToPrepend.push(newLine);
    } else {
      const first = matches[0];
      replacementsByStart.set(first.startLine, newLine);
      for (let ln = first.startLine + 1; ln <= first.endLine; ln++) {
        linesToRemove.add(ln);
      }
      // Remove any duplicate top-level occurrences of the same key
      for (let mIdx = 1; mIdx < matches.length; mIdx++) {
        for (let ln = matches[mIdx].startLine; ln <= matches[mIdx].endLine; ln++) {
          linesToRemove.add(ln);
        }
      }
    }
  }

  const rebuiltPreamble = [];
  // Insert any newly added connection keys right after leading comments (or at line 0)
  let insertIdx = 0;
  while (
    insertIdx < preambleLines.length &&
    preambleLines[insertIdx].trim().startsWith("#")
  ) {
    insertIdx++;
  }

  for (let i = 0; i <= preambleLines.length; i++) {
    if (i === insertIdx && keysToPrepend.length > 0) {
      rebuiltPreamble.push(...keysToPrepend);
    }
    if (i >= preambleLines.length) break;
    if (linesToRemove.has(i)) continue;
    if (replacementsByStart.has(i)) {
      rebuiltPreamble.push(replacementsByStart.get(i));
    } else {
      rebuiltPreamble.push(preambleLines[i]);
    }
  }

  // Ensure a clean newline separator before the first `[section]` if preamble doesn't end with blank line
  if (
    sectionLines.length > 0 &&
    rebuiltPreamble.length > 0 &&
    rebuiltPreamble[rebuiltPreamble.length - 1].trim() !== "" &&
    rawContent.trim().startsWith("[")
  ) {
    rebuiltPreamble.push("");
  }

  const combined = [...rebuiltPreamble, ...sectionLines].join(eol);
  const hadTrailingNewline = rawContent.endsWith("\n");
  return hadTrailingNewline || !rawContent ? (combined.endsWith(eol) ? combined : combined + eol) : combined;
}

/**
 * Pure string transformation that surgically removes `dot-astra` managed top-level keys
 * (or restores previous raw top-level lines saved in `meta.previousTopLevel`),
 * preserving all MCP servers, plugins, trusted projects, and user edits made while connected!
 */
export function applyRestoreTomlEdit(rawContent = "", { meta = null } = {}) {
  const scanned = scanTomlStructure(rawContent);
  if (scanned.lines.length === 0) return "";
  const eol = scanned.eol;

  const preambleLines = scanned.lines.slice(0, scanned.firstSectionLine);
  const sectionLines = scanned.lines.slice(scanned.firstSectionLine);
  const preambleEntries = scanned.topEntries.filter((e) => e.endLine < scanned.firstSectionLine);

  const prevTop = meta?.previousTopLevel && typeof meta.previousTopLevel === "object"
    ? meta.previousTopLevel
    : {};
  const managedKeys = ["openai_base_url", "model_provider"];
  if (meta?.managedModelKeys) {
    managedKeys.push("model", "model_reasoning_effort");
  }

  const replacementsByStart = new Map();
  const linesToRemove = new Set();

  for (const key of managedKeys) {
    const matches = preambleEntries.filter((e) => e.key === key);
    if (matches.length === 0) continue;
    const prevLines = Array.isArray(prevTop[key]) ? prevTop[key] : null;
    if (prevLines && prevLines.length > 0) {
      replacementsByStart.set(matches[0].startLine, prevLines);
      for (let ln = matches[0].startLine + 1; ln <= matches[0].endLine; ln++) {
        linesToRemove.add(ln);
      }
      for (let mIdx = 1; mIdx < matches.length; mIdx++) {
        for (let ln = matches[mIdx].startLine; ln <= matches[mIdx].endLine; ln++) {
          linesToRemove.add(ln);
        }
      }
    } else {
      for (const m of matches) {
        for (let ln = m.startLine; ln <= m.endLine; ln++) {
          linesToRemove.add(ln);
        }
      }
    }
  }

  const rebuiltPreamble = [];
  for (let i = 0; i < preambleLines.length; i++) {
    if (linesToRemove.has(i)) continue;
    if (replacementsByStart.has(i)) {
      rebuiltPreamble.push(...replacementsByStart.get(i));
    } else {
      rebuiltPreamble.push(preambleLines[i]);
    }
  }

  // Collapse leading blank lines left behind if top keys were removed at line 0
  while (rebuiltPreamble.length > 0 && rebuiltPreamble[0].trim() === "") {
    rebuiltPreamble.shift();
  }

  const allLines = [...rebuiltPreamble, ...sectionLines];
  if (allLines.every((l) => l.trim() === "")) {
    return "";
  }
  const combined = allLines.join(eol);
  const hadTrailingNewline = rawContent.endsWith("\n");
  return hadTrailingNewline ? (combined.endsWith(eol) ? combined : combined + eol) : combined;
}

/**
 * Surgically connects Codex `config.toml` to `dot-astra-api` (`openai_base_url` + `model_provider = "openai"`),
 * creating a SHA-256 verified backup first and never killing or restarting Codex Desktop processes.
 */
export function connectCodexConfig({
  configPath = resolveDefaultCodexConfigPath(),
  baseUrl = DEFAULT_LOCAL_OPENAI_BASE_URL,
  setDefaultModel = false,
  defaultModel = "gpt-6.3-astra",
  defaultEffort = "ultra",
} = {}) {
  const absConfigPath = path.resolve(configPath);
  const normBaseUrl = normalizeOpenAiBaseUrl(baseUrl);
  const { backupPath, metaPath } = getBackupPaths(absConfigPath);

  const existedBefore = fs.existsSync(absConfigPath);
  const currentRaw = existedBefore ? fs.readFileSync(absConfigPath, "utf8") : "";
  const beforeStatus = getCodexConnectionStatus({
    configPath: absConfigPath,
    expectedBaseUrl: normBaseUrl,
  });

  let existingMeta = loadBackupMeta(metaPath);

  // Create & verify immutable pre-connect backup when transitioning from non-connected state
  // (or if no backup file exists yet). Never overwrite original backup on idempotent re-connect!
  if (!beforeStatus.connected || (!fs.existsSync(backupPath) && existedBefore)) {
    if (existedBefore) {
      atomicWriteFileSync(backupPath, currentRaw);
      const readBack = fs.readFileSync(backupPath, "utf8");
      if (sha256Text(readBack) !== sha256Text(currentRaw)) {
        throw new Error(`Backup verification failed at ${backupPath}`);
      }
    }

    const scanned = scanTomlStructure(currentRaw);
    const capturePrevKeyLines = (key) => {
      const hit = scanned.topEntries.find((e) => e.key === key && e.endLine < scanned.firstSectionLine);
      if (!hit) return null;
      return scanned.lines.slice(hit.startLine, hit.endLine + 1);
    };

    existingMeta = {
      version: 1,
      connectedAt: new Date().toISOString(),
      existedBeforeConnect: existedBefore,
      originalSha256: existedBefore ? sha256Text(currentRaw) : null,
      backupPath: existedBefore ? backupPath : null,
      connectedBaseUrl: normBaseUrl,
      managedModelKeys: Boolean(setDefaultModel),
      previousTopLevel: {
        openai_base_url: capturePrevKeyLines("openai_base_url"),
        model_provider: capturePrevKeyLines("model_provider"),
        ...(setDefaultModel
          ? {
              model: capturePrevKeyLines("model"),
              model_reasoning_effort: capturePrevKeyLines("model_reasoning_effort"),
            }
          : {}),
      },
    };
    atomicWriteFileSync(metaPath, JSON.stringify(existingMeta, null, 2) + "\n");
  } else if (setDefaultModel && existingMeta && !existingMeta.managedModelKeys) {
    const scanned = scanTomlStructure(currentRaw);
    const capturePrevKeyLines = (key) => {
      const hit = scanned.topEntries.find((e) => e.key === key && e.endLine < scanned.firstSectionLine);
      return hit ? scanned.lines.slice(hit.startLine, hit.endLine + 1) : null;
    };
    existingMeta = {
      ...existingMeta,
      managedModelKeys: true,
      previousTopLevel: {
        ...(existingMeta.previousTopLevel || {}),
        model: capturePrevKeyLines("model"),
        model_reasoning_effort: capturePrevKeyLines("model_reasoning_effort"),
      },
    };
    atomicWriteFileSync(metaPath, JSON.stringify(existingMeta, null, 2) + "\n");
  }

  const nextRaw = applyConnectTomlEdit(currentRaw, {
    baseUrl: normBaseUrl,
    setDefaultModel,
    defaultModel,
    defaultEffort,
  });

  const changed = nextRaw !== currentRaw || !existedBefore;
  if (changed) {
    atomicWriteFileSync(absConfigPath, nextRaw);
  }

  const afterStatus = getCodexConnectionStatus({
    configPath: absConfigPath,
    expectedBaseUrl: normBaseUrl,
  });
  if (!afterStatus.connected) {
    throw new Error(`Post-write verification failed: config.toml at ${absConfigPath} did not report connected.`);
  }

  return {
    action: "codex-connect",
    changed,
    ...afterStatus,
  };
}

/**
 * Surgically restores Codex `config.toml` back to its pre-connect connection state
 * while preserving all MCP servers, plugins, projects, and settings added while connected.
 * Pass `fromBackup: true` to perform a full byte-for-byte restore from `.dot-astra-backup.toml`.
 */
export function restoreCodexConfig({
  configPath = resolveDefaultCodexConfigPath(),
  expectedBaseUrl = DEFAULT_LOCAL_OPENAI_BASE_URL,
  fromBackup = false,
} = {}) {
  const absConfigPath = path.resolve(configPath);
  const { backupPath, metaPath } = getBackupPaths(absConfigPath);
  const meta = loadBackupMeta(metaPath);
  const configExists = fs.existsSync(absConfigPath);
  const backupExists = fs.existsSync(backupPath);

  if (fromBackup) {
    if (!backupExists) {
      if (meta && meta.existedBeforeConnect === false) {
        if (configExists) fs.unlinkSync(absConfigPath);
        try {
          if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
        } catch {}
        return {
          action: "codex-restore",
          restoredMode: "removed_created_config",
          changed: configExists,
          ...getCodexConnectionStatus({ configPath: absConfigPath, expectedBaseUrl }),
        };
      }
      throw new Error(`No backup file found at ${backupPath}. Cannot run --from-backup.`);
    }
    const backupContent = fs.readFileSync(backupPath, "utf8");
    const currentRaw = configExists ? fs.readFileSync(absConfigPath, "utf8") : "";
    const changed = backupContent !== currentRaw || !configExists;
    if (changed) {
      atomicWriteFileSync(absConfigPath, backupContent);
    }
    try {
      if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
    } catch {}
    return {
      action: "codex-restore",
      restoredMode: "full_backup",
      changed,
      ...getCodexConnectionStatus({ configPath: absConfigPath, expectedBaseUrl }),
    };
  }

  if (!configExists) {
    return {
      action: "codex-restore",
      restoredMode: "noop_missing",
      changed: false,
      ...getCodexConnectionStatus({ configPath: absConfigPath, expectedBaseUrl }),
    };
  }

  const currentRaw = fs.readFileSync(absConfigPath, "utf8");
  const normExpected = normalizeOpenAiBaseUrl(expectedBaseUrl);

  // If .dot-astra-meta.json was removed while a valid pre-connect .dot-astra-backup.toml exists,
  // recover previousTopLevel from the backup so prior custom providers/URLs are preserved!
  let effectiveMeta = meta;
  if (!effectiveMeta && backupExists) {
    try {
      const backupRaw = fs.readFileSync(backupPath, "utf8");
      const scannedBackup = scanTomlStructure(backupRaw);
      const findLastBackupTop = (k) => {
        const hits = scannedBackup.topEntries.filter(
          (e) => e.key === k && e.endLine < scannedBackup.firstSectionLine,
        );
        return hits.length > 0 ? hits[hits.length - 1] : null;
      };
      const backupBase = findLastBackupTop("openai_base_url")?.stringValue ?? null;
      const backupPointsToDot =
        typeof backupBase === "string" &&
        backupBase.replace(/\/+$/, "").toLowerCase() === normExpected.replace(/\/+$/, "").toLowerCase();
      if (!backupPointsToDot) {
        const captureBackupLines = (k) => {
          const hit = findLastBackupTop(k);
          return hit ? scannedBackup.lines.slice(hit.startLine, hit.endLine + 1) : null;
        };
        effectiveMeta = {
          previousTopLevel: {
            openai_base_url: captureBackupLines("openai_base_url"),
            model_provider: captureBackupLines("model_provider"),
          },
        };
      }
    } catch {}
  }

  const nextRaw = applyRestoreTomlEdit(currentRaw, { meta: effectiveMeta });

  if (nextRaw === "" && effectiveMeta && effectiveMeta.existedBeforeConnect === false) {
    fs.unlinkSync(absConfigPath);
    try {
      if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
    } catch {}
    return {
      action: "codex-restore",
      restoredMode: "removed_created_config",
      changed: true,
      ...getCodexConnectionStatus({ configPath: absConfigPath, expectedBaseUrl }),
    };
  }

  const changed = nextRaw !== currentRaw;
  if (changed) {
    atomicWriteFileSync(absConfigPath, nextRaw);
  }

  try {
    if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
  } catch {}

  return {
    action: "codex-restore",
    restoredMode: "surgical",
    changed,
    ...getCodexConnectionStatus({ configPath: absConfigPath, expectedBaseUrl }),
  };
}
