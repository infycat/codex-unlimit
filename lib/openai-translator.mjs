import crypto from "node:crypto";
import { resolveModelAndEffort } from "./models.mjs";

export class RequestValidationError extends Error {
  constructor(message, { httpStatus = 400, code = "invalid_request_error", param = null } = {}) {
    super(message);
    this.name = "RequestValidationError";
    this.httpStatus = httpStatus;
    this.code = code;
    this.param = param;
  }
}

/**
 * Bounded in-memory LRU store for `/v1/responses` `previous_response_id` multi-turn chaining.
 */
export class ResponseHistoryStore {
  constructor({ maxEntries = 200, ttlMs = 60 * 60 * 1000 } = {}) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
    this._map = new Map();
  }

  save(responseId, { turns, systemInstructions }) {
    if (!responseId) return;
    this._prune();
    this._map.set(responseId, {
      turns: structuredClone(turns),
      systemInstructions: String(systemInstructions || ""),
      savedAtMs: Date.now(),
    });
    if (this._map.size > this.maxEntries) {
      const oldestKey = this._map.keys().next().value;
      if (oldestKey) this._map.delete(oldestKey);
    }
  }

  get(responseId) {
    if (!responseId) return null;
    this._prune();
    const hit = this._map.get(responseId);
    if (!hit) return null;
    // Refresh LRU order
    this._map.delete(responseId);
    this._map.set(responseId, hit);
    return hit;
  }

  _prune() {
    const now = Date.now();
    for (const [k, v] of this._map.entries()) {
      if (now - v.savedAtMs > this.ttlMs) {
        this._map.delete(k);
      }
    }
  }
}

export function estimateTokens(text) {
  if (!text) return 0;
  return Math.max(1, Math.ceil(String(text).length / 3.8));
}

export function extractTextFromContent(content) {
  if (content === null || content === undefined) return "";
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    const parts = [];
    for (const part of content) {
      if (!part) continue;
      if (typeof part === "string") {
        parts.push(part);
      } else if (
        typeof part.text === "string" &&
        (!part.type ||
          part.type === "text" ||
          part.type === "input_text" ||
          part.type === "output_text")
      ) {
        parts.push(part.text);
      } else if (part.type === "refusal" && typeof part.refusal === "string") {
        parts.push(part.refusal);
      } else if (part.type === "image_url" || part.type === "input_image") {
        const url =
          typeof part.image_url === "string"
            ? part.image_url
            : part.image_url?.url || part.url || "[image]";
        parts.push(`[Attached Image: ${String(url).slice(0, 120)}]`);
      } else if (part.type === "input_audio" || part.type === "audio") {
        const audioInfo =
          typeof part.audio === "string"
            ? part.audio
            : part.input_audio?.format || part.audio?.url || part.url || "[audio]";
        parts.push(`[Attached Audio: ${String(audioInfo).slice(0, 120)}]`);
      } else if (part.type === "input_video" || part.type === "video") {
        const videoInfo =
          typeof part.video === "string"
            ? part.video
            : part.video?.url || part.input_video?.url || part.url || "[video]";
        parts.push(`[Attached Video: ${String(videoInfo).slice(0, 120)}]`);
      } else if (part.type === "input_file" || part.type === "file") {
        const fileName = part.filename || part.file?.filename || part.file_id || "[file]";
        parts.push(`[Attached File: ${String(fileName).slice(0, 120)}]`);
      }
    }
    return parts.join("\n");
  }
  if (typeof content === "object") {
    if (typeof content.text === "string") return content.text;
    return JSON.stringify(content);
  }
  return String(content);
}

const NON_CLIENT_BUILTIN_TOOL_TYPES = new Set([
  "web_search",
  "web_search_preview",
  "web_search_2025_03_11",
  "tool_search",
  "file_search",
  "code_interpreter",
  "image_generation",
  "computer_use_preview",
  "clock",
  "literature_search_query",
  "request_user_input_async",
  "send_message_to_user_async",
  "multi_agent_v2_in_code_mode",
  "mcp",
]);

function normalizeSingleToolDescriptor(t, parentNamespace = "", out = [], seen = new Set()) {
  if (!t || typeof t !== "object") return;
  const rawType = String(t.type || "function").trim().toLowerCase();

  if (rawType === "namespace") {
    const nsName = String(t.name || parentNamespace || "").trim();
    if (Array.isArray(t.tools)) {
      for (const nested of t.tools) {
        normalizeSingleToolDescriptor(nested, nsName, out, seen);
      }
    }
    return;
  }

  if (NON_CLIENT_BUILTIN_TOOL_TYPES.has(rawType)) {
    return;
  }

  if (rawType === "local_shell") {
    const key = "local_shell";
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      kind: "local_shell",
      name: "local_shell",
      qualifiedName: "local_shell",
      description:
        typeof t.description === "string" && t.description
          ? t.description
          : "Execute a local shell command in the client workspace.",
      parameters: {
        type: "object",
        properties: {
          command: { type: "array", items: { type: "string" } },
          working_directory: { type: "string" },
          timeout_ms: { type: "number" },
        },
        required: ["command"],
      },
    });
    return;
  }

  if (rawType === "shell") {
    const name = String(t.name || "shell").trim() || "shell";
    const ns = String(t.namespace || parentNamespace || "").trim();
    const qualifiedName = ns ? `${ns}.${name}` : name;
    const key = qualifiedName.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      kind: "function",
      name,
      ...(ns ? { namespace: ns } : {}),
      qualifiedName,
      description:
        typeof t.description === "string" && t.description
          ? t.description
          : "Execute a shell command in the client workspace.",
      parameters:
        t.parameters && typeof t.parameters === "object"
          ? t.parameters
          : {
              type: "object",
              properties: {
                command: { type: "array", items: { type: "string" } },
                workdir: { type: "string" },
              },
              required: ["command"],
            },
    });
    return;
  }

  if (rawType === "custom") {
    const customObj = t.custom && typeof t.custom === "object" ? t.custom : t;
    const name = String(customObj.name || t.name || "").trim();
    if (!name) return;
    const ns = String(customObj.namespace || t.namespace || parentNamespace || "").trim();
    const qualifiedName = ns ? `${ns}.${name}` : name;
    const key = qualifiedName.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      kind: "custom",
      name,
      ...(ns ? { namespace: ns } : {}),
      qualifiedName,
      description: typeof customObj.description === "string" ? customObj.description : "",
      ...(customObj.format && typeof customObj.format === "object"
        ? { format: customObj.format }
        : {}),
    });
    return;
  }

  const fn =
    rawType === "function" && t.function && typeof t.function === "object" ? t.function : t;
  const name = String(fn.name || "").trim();
  if (!name) return;
  const ns = String(fn.namespace || t.namespace || parentNamespace || "").trim();
  const qualifiedName = ns ? `${ns}.${name}` : name;
  const key = qualifiedName.toLowerCase();
  if (seen.has(key)) return;
  seen.add(key);

  out.push({
    kind: "function",
    name,
    ...(ns ? { namespace: ns } : {}),
    qualifiedName,
    description: typeof fn.description === "string" ? fn.description : "",
    parameters:
      fn.parameters && typeof fn.parameters === "object"
        ? fn.parameters
        : fn.input_schema && typeof fn.input_schema === "object"
          ? fn.input_schema
          : { type: "object", properties: {} },
  });
}

export function normalizeToolsList(rawTools, extraTools = []) {
  if (rawTools !== undefined && rawTools !== null && !Array.isArray(rawTools)) {
    throw new RequestValidationError("Parameter 'tools' must be an array.", { param: "tools" });
  }
  const out = [];
  const seen = new Set();
  if (Array.isArray(rawTools)) {
    for (const t of rawTools) {
      normalizeSingleToolDescriptor(t, "", out, seen);
    }
  }
  if (Array.isArray(extraTools)) {
    for (const t of extraTools) {
      normalizeSingleToolDescriptor(t, "", out, seen);
    }
  }
  return out;
}

function parseCodexTurnMetadata(body = {}, headers = {}) {
  const rawMeta =
    headers["x-codex-turn-metadata"] ??
    body?.client_metadata?.["x-codex-turn-metadata"] ??
    null;
  if (rawMeta && typeof rawMeta === "object" && !Array.isArray(rawMeta)) {
    return rawMeta;
  }
  if (typeof rawMeta !== "string" || !rawMeta.trim()) return null;
  try {
    const parsed = JSON.parse(rawMeta);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function extractCodexTurnMetaEffort(body = {}, headers = {}) {
  const parsed = parseCodexTurnMetadata(body, headers);
  if (typeof parsed?.reasoning_effort === "string" && parsed.reasoning_effort.trim()) {
    return parsed.reasoning_effort.trim().toLowerCase();
  }
  return null;
}

function extractLatestConfigurationUpdateEffort(body = {}) {
  if (!Array.isArray(body?.input)) return null;
  let latest = null;
  for (const item of body.input) {
    if (!item || typeof item !== "object") continue;
    if (String(item.type || "").toLowerCase() !== "configuration_update") continue;
    if (typeof item.reasoning?.effort === "string" && item.reasoning.effort.trim()) {
      latest = item.reasoning.effort.trim().toLowerCase();
    }
  }
  return latest;
}

function isCodexPersistentModeActive(body = {}) {
  if (Boolean(body?.reasoning?.experimental?.persistent)) {
    return true;
  }
  let active = false;
  const inspectText = (txt) => {
    if (typeof txt !== "string" || !txt) return;
    if (
      /persistent-mode instructions no longer apply/i.test(txt) ||
      /previous reasoning budget and deadline no longer apply/i.test(txt)
    ) {
      active = false;
    }
    if (
      /You are now in persistent mode/i.test(txt) ||
      /Use your \d+-hour time budget fully/i.test(txt)
    ) {
      active = true;
    }
  };

  if (typeof body?.instructions === "string") {
    inspectText(body.instructions);
  }
  if (Array.isArray(body?.input)) {
    for (const item of body.input) {
      if (!item || typeof item !== "object") continue;
      const role = String(item.role || "").toLowerCase();
      if (role !== "developer" && role !== "system") continue;
      if (Array.isArray(item.content)) {
        for (const part of item.content) {
          inspectText(extractTextFromContent(part));
        }
      } else {
        inspectText(extractTextFromContent(item.content ?? item.text ?? ""));
      }
    }
  }
  return active;
}

function resolveRequestExplicitEffort(body = {}, headers = {}) {
  const rawBodyEffort =
    body.reasoning?.effort ??
    body.reasoning_effort ??
    body.effort ??
    null;
  const latestConfigEffort = extractLatestConfigurationUpdateEffort(body);
  let bodyEffort = latestConfigEffort ?? rawBodyEffort;
  const headerEffort =
    headers["x-reasoning-effort"] ??
    headers["x-codex-reasoning-effort"] ??
    null;
  const turnMetaEffort = extractCodexTurnMetaEffort(body, headers);
  const persistentActive = isCodexPersistentModeActive(body);
  const normBodyEffort = typeof bodyEffort === "string" ? bodyEffort.trim().toLowerCase() : "";

  if ((persistentActive || turnMetaEffort === "persistent") && (!normBodyEffort || normBodyEffort === "disabled")) {
    bodyEffort = "persistent";
  }

  // codex.exe 0.174.0+ downgrades UI-selected `ultra` to `body.reasoning.effort = "xhigh"` on /root
  // while preserving `"reasoning_effort": "ultra"` inside `x-codex-turn-metadata`.
  if (
    turnMetaEffort === "ultra" &&
    (!bodyEffort || String(bodyEffort).trim().toLowerCase() === "xhigh")
  ) {
    return headerEffort ?? "ultra";
  }

  return bodyEffort ?? headerEffort ?? turnMetaEffort ?? null;
}

export function encodeCompactionEncryptedContent(summaryText = "") {
  const payload = JSON.stringify({
    v: 1,
    kind: "dot_astra_compaction",
    summary: String(summaryText || "").trim(),
  });
  return Buffer.from(payload, "utf8").toString("base64");
}

export function decodeCompactionEncryptedContent(encryptedContent = "") {
  const trimmed = typeof encryptedContent === "string" ? encryptedContent.trim() : "";
  if (!trimmed) return "";
  try {
    const normalized = trimmed.replace(/-/g, "+").replace(/_/g, "/");
    const buf = Buffer.from(normalized, "base64");
    if (!buf.length) return "";
    const utf8 = new TextDecoder("utf-8", { fatal: true }).decode(buf);
    try {
      const parsed = JSON.parse(utf8);
      if (typeof parsed === "string") return parsed.trim();
      if (parsed && typeof parsed === "object") {
        const candidate = parsed.summary ?? parsed.text ?? parsed.content ?? "";
        if (typeof candidate === "string" && candidate.trim()) {
          return candidate.trim();
        }
      }
    } catch {
      // Fall through if base64 payload was plain UTF-8 text rather than JSON
    }
    if (!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(utf8) && utf8.trim()) {
      return utf8.trim();
    }
  } catch {
    // Non-UTF8 opaque ciphertext from a prior direct-OpenAI turn
  }
  return "[Prior encrypted upstream compaction checkpoint; continue from the retained user messages and current workspace state.]";
}

export function normalizeToolChoice(rawChoice) {
  if (rawChoice === undefined || rawChoice === null || rawChoice === "auto") return "auto";
  if (rawChoice === "none") return "none";
  if (rawChoice === "required" || rawChoice === "any") return "required";
  if (typeof rawChoice === "object") {
    const name = rawChoice?.function?.name || rawChoice?.name;
    if (typeof name === "string" && name.trim()) {
      return { type: "function", name: name.trim() };
    }
  }
  return "auto";
}

export function normalizeResponseFormat(rawFormat) {
  if (!rawFormat || typeof rawFormat !== "object") return null;
  const type = String(rawFormat.type || "").toLowerCase();
  if (!type || type === "text") return null;
  if (type === "json_object") {
    return { type: "json_object" };
  }
  if (type === "json_schema") {
    const schema = rawFormat.json_schema?.schema || rawFormat.schema || null;
    return {
      type: "json_schema",
      name: rawFormat.json_schema?.name || rawFormat.name || "response",
      schema,
    };
  }
  return null;
}

/**
 * Parses and validates an OpenAI `POST /v1/chat/completions` request body.
 */
export function parseChatCompletionsRequest(
  body,
  { headers = {}, modelsCachePath, upgradeXhighToUltra = false } = {},
) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new RequestValidationError("Request body must be a JSON object.");
  }
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    throw new RequestValidationError("Field 'messages' must be a non-empty array.", {
      param: "messages",
    });
  }

  const explicitEffort = resolveRequestExplicitEffort(body, headers);
  const forceEffort = headers["x-force-reasoning-effort"] ?? null;

  const modelInfo = resolveModelAndEffort(body.model, {
    explicitEffort,
    forceEffort,
    modelsCachePath,
    upgradeXhighToUltra,
  });

  const systemParts = [];
  const turns = [];
  const callIdToName = new Map();

  for (let i = 0; i < body.messages.length; i++) {
    const msg = body.messages[i];
    if (!msg || typeof msg !== "object") {
      throw new RequestValidationError(`messages[${i}] must be an object.`, {
        param: `messages[${i}]`,
      });
    }
    const role = String(msg.role || "").trim().toLowerCase();
    if (!role) {
      throw new RequestValidationError(`messages[${i}].role is required.`, {
        param: `messages[${i}].role`,
      });
    }

    const text = extractTextFromContent(msg.content);
    if (role === "system" || role === "developer") {
      if (text.trim()) systemParts.push(text.trim());
      continue;
    }

    if (role === "assistant") {
      const assistantChunks = [];
      if (text.trim()) assistantChunks.push(text);
      if (Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0) {
        for (const tc of msg.tool_calls) {
          const tcId = String(tc?.id || "call");
          const fnName = String(tc?.function?.name || tc?.name || "unknown_tool");
          callIdToName.set(tcId, fnName);
          const fnArgs =
            typeof tc?.function?.arguments === "string"
              ? tc.function.arguments
              : JSON.stringify(tc?.function?.arguments ?? {});
          assistantChunks.push(`[ToolCall id=${tcId} name=${fnName}]: ${fnArgs}`);
        }
      }
      turns.push({
        role: "assistant",
        content: assistantChunks.join("\n") || "(empty)",
      });
      continue;
    }

    if (role === "tool" || role === "function") {
      const callId = String(msg.tool_call_id || "");
      const resolvedName = String(msg.name || callIdToName.get(callId) || callId || "tool");
      turns.push({
        role: "tool",
        callId,
        name: resolvedName,
        content: text,
      });
      continue;
    }

    turns.push({
      role: "user",
      content: text,
    });
  }

  if (turns.length === 0) {
    // Allow system-only prompt by converting system text into user turn
    if (systemParts.length > 0) {
      turns.push({ role: "user", content: systemParts.join("\n\n") });
      systemParts.length = 0;
    } else {
      throw new RequestValidationError("messages must contain at least one non-empty message.", {
        param: "messages",
      });
    }
  }

  const tools = normalizeToolsList(body.tools);
  const toolChoice = normalizeToolChoice(body.tool_choice);
  const parallelToolCalls =
    body.parallel_tool_calls !== undefined ? Boolean(body.parallel_tool_calls) : true;
  const responseFormat = normalizeResponseFormat(body.response_format);
  const stream = Boolean(body.stream);
  const includeUsage = Boolean(body.stream_options?.include_usage);

  return {
    protocol: "chat_completions",
    modelInfo,
    systemInstructions: systemParts.join("\n\n"),
    turns,
    tools,
    toolChoice,
    parallelToolCalls,
    responseFormat,
    stream,
    includeUsage,
  };
}

/**
 * Parses and validates an OpenAI `POST /v1/responses` request body.
 */
export function parseResponsesRequest(
  body,
  { headers = {}, modelsCachePath, historyStore = null, upgradeXhighToUltra = false } = {},
) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new RequestValidationError("Request body must be a JSON object.");
  }

  const explicitEffort = resolveRequestExplicitEffort(body, headers);
  const forceEffort = headers["x-force-reasoning-effort"] ?? null;

  const modelInfo = resolveModelAndEffort(body.model, {
    explicitEffort,
    forceEffort,
    modelsCachePath,
    upgradeXhighToUltra,
  });

  const systemParts = [];
  const turns = [];
  const inlineToolItems = [];
  const preservedRawUserItems = [];
  const callIdToName = new Map();
  const rawInstructions = typeof body.instructions === "string" ? body.instructions : null;
  const turnMetadata = parseCodexTurnMetadata(body, headers);
  let isCompactionRequest =
    String(turnMetadata?.request_kind || "").trim().toLowerCase() === "compaction";
  const excludeHeader = String(headers["x-codex-exclude"] || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const excludeResponseTools = excludeHeader.includes("tools");

  if (rawInstructions && rawInstructions.trim()) {
    systemParts.push(rawInstructions.trim());
  }

  const prevId =
    typeof body.previous_response_id === "string" ? body.previous_response_id.trim() : "";
  if (prevId) {
    const prior = historyStore ? historyStore.get(prevId) : null;
    if (!prior) {
      throw new RequestValidationError(
        `previous_response_id '${prevId}' was not found or expired.`,
        { httpStatus: 400, code: "previous_response_not_found", param: "previous_response_id" },
      );
    }
    if (!systemParts.length && prior.systemInstructions) {
      systemParts.push(prior.systemInstructions);
    }
    for (const pt of prior.turns) {
      turns.push({ ...pt });
      if (pt.role === "assistant" && typeof pt.content === "string") {
        const re = /\[(?:Custom)?ToolCall id=([^\s\]]+) name=([^\s\]]+)\]/g;
        let m;
        while ((m = re.exec(pt.content)) !== null) {
          callIdToName.set(m[1], m[2]);
        }
      }
    }
  }

  const rawInput = body.input;
  if (rawInput === undefined || rawInput === null) {
    throw new RequestValidationError("Field 'input' is required.", { param: "input" });
  }

  const inputItems =
    typeof rawInput === "string"
      ? null
      : Array.isArray(rawInput)
        ? rawInput
        : typeof rawInput === "object"
          ? [rawInput]
          : undefined;

  if (typeof rawInput === "string") {
    if (!rawInput.trim()) {
      throw new RequestValidationError("Field 'input' cannot be empty.", { param: "input" });
    }
    turns.push({ role: "user", content: rawInput });
    preservedRawUserItems.push({
      type: "message",
      role: "user",
      content: [{ type: "input_text", text: rawInput }],
    });
  } else if (Array.isArray(inputItems)) {
    if (inputItems.length === 0) {
      throw new RequestValidationError("Field 'input' array cannot be empty.", { param: "input" });
    }
    for (let i = 0; i < inputItems.length; i++) {
      const item = inputItems[i];
      if (typeof item === "string") {
        turns.push({ role: "user", content: item });
        preservedRawUserItems.push({
          type: "message",
          role: "user",
          content: [{ type: "input_text", text: item }],
        });
        continue;
      }
      if (!item || typeof item !== "object") {
        throw new RequestValidationError(`input[${i}] must be an object or string.`, {
          param: `input[${i}]`,
        });
      }
      const itemType = String(item.type || "").toLowerCase();
      if (itemType === "additional_tools") {
        if (Array.isArray(item.tools)) {
          inlineToolItems.push(...item.tools);
        }
        continue;
      }
      if (itemType === "reasoning") {
        const summaryText = extractTextFromContent(item.summary ?? "");
        if (summaryText.trim()) {
          turns.push({ role: "assistant", content: `[Reasoning Summary]: ${summaryText.trim()}` });
        }
        continue;
      }
      if (itemType === "compaction_trigger" || itemType === "context_compaction") {
        isCompactionRequest = true;
        continue;
      }
      if (
        itemType === "item_reference" ||
        itemType === "tool_search_call" ||
        itemType === "web_search_call" ||
        itemType === "image_generation_call" ||
        itemType === "configuration_update"
      ) {
        continue;
      }
      if (itemType === "tool_search_output") {
        if (Array.isArray(item.tools)) {
          inlineToolItems.push(...item.tools);
        }
        continue;
      }
      if (
        itemType === "compaction" ||
        itemType === "compaction_summary" ||
        itemType === "compaction_marker"
      ) {
        let compText = extractTextFromContent(item.summary ?? item.content ?? item.text ?? "");
        if (!compText.trim() && typeof item.encrypted_content === "string") {
          compText = decodeCompactionEncryptedContent(item.encrypted_content);
        }
        if (compText.trim()) {
          turns.push({
            role: "assistant",
            content: `[Context Compaction Checkpoint — Continue the active task from this state without repeating completed work]:\n${compText.trim()}`,
          });
        }
        continue;
      }
      if (itemType === "agent_message") {
        const agentText = extractTextFromContent(item.content ?? item.message ?? item.text ?? "");
        if (agentText.trim()) {
          const author = String(item.author || "agent").trim();
          turns.push({
            role: author.toLowerCase() === "user" ? "user" : "assistant",
            content: agentText,
          });
        }
        continue;
      }
      if (itemType === "function_call") {
        const callId = String(item.call_id || item.id || "call");
        const bareName = String(item.name || "tool");
        const ns = item.namespace ? String(item.namespace).trim() : "";
        const qualified = ns ? `${ns}.${bareName}` : bareName;
        callIdToName.set(callId, qualified);
        const args =
          typeof item.arguments === "string"
            ? item.arguments
            : JSON.stringify(item.arguments ?? {});
        turns.push({
          role: "assistant",
          content: `[ToolCall id=${callId} name=${qualified}]: ${args}`,
        });
        continue;
      }
      if (itemType === "function_call_output") {
        const callId = String(item.call_id || "");
        const resolvedName = String(item.name || callIdToName.get(callId) || callId || "tool");
        const outText =
          typeof item.output === "string" ? item.output : extractTextFromContent(item.output);
        turns.push({
          role: "tool",
          callId,
          name: resolvedName,
          content: outText,
        });
        continue;
      }
      if (itemType === "custom_tool_call") {
        const callId = String(item.call_id || item.id || "call");
        const bareName = String(item.name || "custom_tool");
        const ns = item.namespace ? String(item.namespace).trim() : "";
        const qualified = ns ? `${ns}.${bareName}` : bareName;
        callIdToName.set(callId, qualified);
        const rawCustomInput =
          typeof item.input === "string"
            ? item.input
            : JSON.stringify(item.input ?? "");
        turns.push({
          role: "assistant",
          content: `[CustomToolCall id=${callId} name=${qualified}]:\n${rawCustomInput}`,
        });
        continue;
      }
      if (itemType === "custom_tool_call_output") {
        const callId = String(item.call_id || "");
        const resolvedName = String(
          item.name || callIdToName.get(callId) || callId || "custom_tool",
        );
        const outText =
          typeof item.output === "string" ? item.output : extractTextFromContent(item.output);
        turns.push({
          role: "tool",
          callId,
          name: resolvedName,
          content: outText,
        });
        continue;
      }
      if (itemType === "local_shell_call" || itemType === "shell_call") {
        const callId = String(item.call_id || item.id || "call");
        const toolLabel = itemType === "local_shell_call" ? "local_shell" : "shell";
        callIdToName.set(callId, toolLabel);
        const actStr = JSON.stringify(item.action ?? item.arguments ?? {});
        turns.push({
          role: "assistant",
          content: `[ToolCall id=${callId} name=${toolLabel}]: ${actStr}`,
        });
        continue;
      }
      if (itemType === "local_shell_call_output" || itemType === "shell_call_output") {
        const callId = String(item.call_id || "");
        const resolvedName = String(
          item.name || callIdToName.get(callId) || callId || "local_shell",
        );
        const outText =
          typeof item.output === "string" ? item.output : extractTextFromContent(item.output);
        turns.push({
          role: "tool",
          callId,
          name: resolvedName,
          content: outText,
        });
        continue;
      }
      if (itemType === "input_text" && typeof item.text === "string") {
        turns.push({ role: "user", content: item.text });
        preservedRawUserItems.push({
          type: "message",
          role: "user",
          content: [{ type: "input_text", text: item.text }],
        });
        continue;
      }

      const role = String(item.role || "user").toLowerCase();
      const text = extractTextFromContent(item.content ?? item.text ?? "");
      if (role === "system" || role === "developer") {
        if (text.trim()) systemParts.push(text.trim());
      } else if (role === "assistant") {
        turns.push({ role: "assistant", content: text });
      } else if (role === "tool") {
        const callId = String(item.tool_call_id || item.call_id || "");
        turns.push({
          role: "tool",
          callId,
          name: String(item.name || callIdToName.get(callId) || callId || "tool"),
          content: text,
        });
      } else {
        turns.push({ role: "user", content: text });
        preservedRawUserItems.push(item);
      }
    }
  } else {
    throw new RequestValidationError("Field 'input' must be a string or array.", {
      param: "input",
    });
  }

  if (turns.length === 0) {
    if (systemParts.length > 0) {
      turns.push({ role: "user", content: systemParts.join("\n\n") });
      systemParts.length = 0;
    } else {
      throw new RequestValidationError("Field 'input' produced no conversation messages.", {
        param: "input",
      });
    }
  }

  const tools = normalizeToolsList(body.tools, inlineToolItems);
  const toolChoice = normalizeToolChoice(body.tool_choice);
  const parallelToolCalls =
    body.parallel_tool_calls !== undefined ? Boolean(body.parallel_tool_calls) : true;
  const responseFormat = normalizeResponseFormat(body.text?.format || body.response_format);
  const stream = Boolean(body.stream);

  return {
    protocol: "responses",
    modelInfo: modelInfo,
    systemInstructions: systemParts.join("\n\n"),
    rawInstructions,
    turns,
    preservedRawUserItems,
    tools,
    excludeResponseTools,
    toolChoice,
    parallelToolCalls,
    isCompactionRequest,
    responseFormat,
    stream,
    previousResponseId: prevId || null,
  };
}

export function buildUsageSummary({ systemInstructions, turns, outputText, toolCalls = [] }) {
  const promptChars =
    String(systemInstructions || "").length +
    turns.reduce((acc, t) => acc + String(t.content || "").length, 0);
  const outputChars =
    String(outputText || "").length +
    toolCalls.reduce((acc, c) => acc + String(c.name).length + String(c.arguments).length, 0);
  const promptTokens = estimateTokens("x".repeat(Math.max(4, promptChars)));
  const completionTokens = estimateTokens("x".repeat(Math.max(4, outputChars)));
  return {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
  };
}

export function buildChatCompletionJson({ id, created, model, result, usage }) {
  const hasTools = Array.isArray(result.toolCalls) && result.toolCalls.length > 0;
  const message = {
    role: "assistant",
    content: hasTools ? (result.text || null) : result.text,
  };
  if (hasTools) {
    message.tool_calls = result.toolCalls.map((tc) => ({
      id: tc.id,
      type: "function",
      function: {
        name: tc.name,
        arguments: tc.arguments,
      },
    }));
  }

  return {
    id,
    object: "chat.completion",
    created,
    model,
    choices: [
      {
        index: 0,
        message,
        logprobs: null,
        finish_reason: hasTools ? "tool_calls" : "stop",
      },
    ],
    usage: {
      prompt_tokens: usage.promptTokens,
      completion_tokens: usage.completionTokens,
      total_tokens: usage.totalTokens,
    },
  };
}

function formatResponsesTools(tools = [], { excludeResponseTools = false } = {}) {
  if (excludeResponseTools || !Array.isArray(tools)) return [];
  return tools.map((t) => {
    if (t.kind === "custom") {
      return {
        type: "custom",
        name: t.name,
        ...(t.namespace ? { namespace: t.namespace } : {}),
        description: t.description || null,
        ...(t.format ? { format: t.format } : {}),
      };
    }
    if (t.kind === "local_shell") {
      return { type: "local_shell" };
    }
    return {
      type: "function",
      name: t.name,
      ...(t.namespace ? { namespace: t.namespace } : {}),
      description: t.description || null,
      parameters: t.parameters || { type: "object", properties: {} },
      strict: false,
    };
  });
}

function formatToolCallForHistory(tc) {
  const qualified = tc.namespace ? `${tc.namespace}.${tc.name}` : tc.name;
  if (tc.kind === "custom") {
    return `[CustomToolCall id=${tc.id} name=${qualified}]:\n${String(tc.input ?? tc.arguments ?? "")}`;
  }
  return `[ToolCall id=${tc.id} name=${qualified}]: ${tc.arguments}`;
}

export function buildAssistantHistoryText(result) {
  const hasTools = Array.isArray(result.toolCalls) && result.toolCalls.length > 0;
  if (!hasTools) return result.text;
  return [
    ...(result.text ? [result.text] : []),
    ...result.toolCalls.map((c) => formatToolCallForHistory(c)),
  ].join("\n");
}

function buildCompletedToolOutputItem(tc) {
  if (tc.kind === "custom") {
    return {
      id: `ct_${crypto.randomBytes(8).toString("hex")}`,
      type: "custom_tool_call",
      status: "completed",
      call_id: tc.id,
      name: tc.name,
      ...(tc.namespace ? { namespace: tc.namespace } : {}),
      input: String(tc.input ?? tc.arguments ?? ""),
    };
  }
  if (tc.kind === "local_shell") {
    return {
      id: `lsc_${crypto.randomBytes(8).toString("hex")}`,
      type: "local_shell_call",
      status: "completed",
      call_id: tc.id,
      action: tc.action || { type: "exec", command: [] },
    };
  }
  return {
    id: `fc_${crypto.randomBytes(8).toString("hex")}`,
    type: "function_call",
    status: "completed",
    call_id: tc.id,
    name: tc.name,
    ...(tc.namespace ? { namespace: tc.namespace } : {}),
    arguments: tc.arguments,
  };
}

function formatResponsesToolChoice(toolChoice = "auto") {
  if (!toolChoice) return "auto";
  if (typeof toolChoice === "string") return toolChoice;
  if (typeof toolChoice === "object" && toolChoice.name) {
    return { type: "function", name: toolChoice.name };
  }
  return "auto";
}

export function buildCompactionOutputItem(summaryText = "") {
  return {
    id: `cmp_${crypto.randomBytes(8).toString("hex")}`,
    type: "compaction",
    encrypted_content: encodeCompactionEncryptedContent(summaryText),
  };
}

export function buildResponsesJson({
  id,
  createdAt,
  model,
  effort,
  previousResponseId = null,
  instructions = null,
  tools = [],
  excludeResponseTools = false,
  toolChoice = "auto",
  parallelToolCalls = true,
  compactionOnly = false,
  result,
  usage,
}) {
  const hasTools = Array.isArray(result.toolCalls) && result.toolCalls.length > 0;
  const output = [];

  if (compactionOnly) {
    output.push(buildCompactionOutputItem(result.text));
  } else {
    if (!hasTools || result.text) {
      output.push({
        id: `msg_${crypto.randomBytes(8).toString("hex")}`,
        type: "message",
        status: "completed",
        role: "assistant",
        content: [
          {
            type: "output_text",
            text: result.text || "",
            annotations: [],
          },
        ],
      });
    }

    if (hasTools) {
      for (const tc of result.toolCalls) {
        output.push(buildCompletedToolOutputItem(tc));
      }
    }
  }

  return {
    id,
    object: "response",
    created_at: createdAt,
    status: "completed",
    error: null,
    incomplete_details: null,
    instructions: instructions ?? null,
    max_output_tokens: null,
    model,
    output,
    output_text: compactionOnly ? "" : result.text || "",
    parallel_tool_calls: Boolean(parallelToolCalls),
    previous_response_id: previousResponseId,
    reasoning: {
      effort,
      summary: null,
    },
    store: true,
    temperature: 1,
    tool_choice: formatResponsesToolChoice(toolChoice),
    tools: formatResponsesTools(tools, { excludeResponseTools }),
    top_p: 1,
    truncation: "disabled",
    usage: {
      input_tokens: usage.promptTokens,
      input_tokens_details: { cached_tokens: 0 },
      output_tokens: usage.completionTokens,
      output_tokens_details: { reasoning_tokens: 0 },
      total_tokens: usage.totalTokens,
    },
    metadata: {
      worker_mode: result.workerMode || "primary_subagent_isolated",
      delivery_source: result.source || "room_messages",
    },
  };
}

export function buildCompactionResponseJson({
  id = `resp_compact_${crypto.randomBytes(10).toString("hex")}`,
  createdAt = Math.floor(Date.now() / 1000),
  preservedUserItems = [],
  summaryText = "",
  usage,
}) {
  const retainedUsers = Array.isArray(preservedUserItems) ? preservedUserItems.slice(-12) : [];
  const compactionItem = buildCompactionOutputItem(summaryText);

  return {
    id,
    object: "response.compaction",
    created_at: createdAt,
    output: [...retainedUsers, compactionItem],
    usage: {
      input_tokens: usage.promptTokens,
      input_tokens_details: { cached_tokens: 0 },
      output_tokens: usage.completionTokens,
      output_tokens_details: { reasoning_tokens: 0 },
      total_tokens: usage.totalTokens,
    },
  };
}

export function splitTextIntoStreamChunks(text, chunkSize = 48) {
  if (!text) return [];
  const chunks = [];
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i += chunkSize) {
    chunks.push(chars.slice(i, i + chunkSize).join(""));
  }
  return chunks;
}

/**
 * Sanitizes an internal `onProgress` event into a safe wire payload for SSE
 * (`: dot-progress`) and the Web Workbench resumable `workbenchTurns` buffer.
 */
export function sanitizeProgressPayload(prog) {
  if (!prog || typeof prog !== "object" || !prog.stage) return null;
  const cleanStage = String(prog.stage).replace(/[\r\n]+/g, " ");
  if (!cleanStage) return null;
  const kind = prog.kind ? String(prog.kind).slice(0, 40) : "";
  const agent = prog.agent ? String(prog.agent).slice(0, 80) : "";
  const title = prog.title ? String(prog.title).slice(0, 220) : "";
  const detail = prog.detail ? String(prog.detail).slice(0, 600) : "";
  const command = prog.command ? String(prog.command).slice(0, 320) : "";
  const file = prog.file ? String(prog.file).slice(0, 260) : "";
  const status = prog.status ? String(prog.status).slice(0, 24) : "";
  const stepId = prog.stepId ? String(prog.stepId).slice(0, 80) : "";
  return {
    stage: cleanStage,
    ts: Number(prog.ts) > 0 ? Number(prog.ts) : Date.now(),
    ...(prog.preview ? { preview: String(prog.preview).slice(0, 240) } : {}),
    ...(prog.attempt ? { attempt: prog.attempt } : {}),
    ...(prog.threadStatus ? { threadStatus: prog.threadStatus } : {}),
    ...(prog.workerMode ? { workerMode: prog.workerMode } : {}),
    ...(prog.backendModel ? { backendModel: prog.backendModel } : {}),
    ...(prog.effort ? { effort: prog.effort } : {}),
    ...(prog.parallelAgents ? { parallelAgents: prog.parallelAgents } : {}),
    ...(prog.mode ? { mode: prog.mode } : {}),
    ...(kind ? { kind } : {}),
    ...(agent ? { agent } : {}),
    ...(title ? { title } : {}),
    ...(detail ? { detail } : {}),
    ...(command ? { command } : {}),
    ...(file ? { file } : {}),
    ...(status ? { status } : {}),
    ...(stepId ? { stepId } : {}),
  };
}

/**
 * Streams a `POST /v1/chat/completions` (`stream: true`) response over SSE with immediate role chunk
 * and periodic keep-alive comments while the 0%-quota Dot subagent runs.
 */
export async function streamChatCompletionSse(res, { parsedReq, runTurnFn }) {
  const id = `chatcmpl-${crypto.randomBytes(12).toString("hex")}`;
  const created = Math.floor(Date.now() / 1000);
  const model = parsedReq.modelInfo.publicModel;

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
    "X-Dot-Astra-Model": parsedReq.modelInfo.backendModel,
    "X-Dot-Astra-Effort": parsedReq.modelInfo.effort,
  });
  res.socket?.setNoDelay?.(true);
  res.flushHeaders?.();

  const canWrite = () => !res.writableEnded && !res.destroyed && !res.socket?.destroyed;
  const safeWrite = (text) => {
    if (!canWrite()) return false;
    try {
      res.write(text);
      return true;
    } catch {
      return false;
    }
  };
  const writeChunk = (payload) => {
    safeWrite(`data: ${JSON.stringify(payload)}\n\n`);
  };

  // Immediate opening assistant role delta (omit `content` so tool-only turns accumulate `content: null`)
  writeChunk({
    id,
    object: "chat.completion.chunk",
    created,
    model,
    choices: [{ index: 0, delta: { role: "assistant" }, finish_reason: null }],
  });

  const startedAt = Date.now();
  const keepaliveTimer = setInterval(() => {
    if (canWrite()) {
      const sec = Math.round((Date.now() - startedAt) / 1000);
      safeWrite(`: keepalive ${sec}s\n\n`);
    }
  }, 5000);

  try {
    const result = await runTurnFn((prog) => {
      const safeProg = sanitizeProgressPayload(prog);
      if (canWrite() && safeProg) {
        safeWrite(`: dot-stage ${safeProg.stage}\n\n`);
        safeWrite(`: dot-progress ${JSON.stringify(safeProg)}\n\n`);
      }
    });

    if (canWrite()) {
      safeWrite(
        `: dot-meta ${JSON.stringify({ workerMode: result.workerMode || "", source: result.source || "" })}\n\n`,
      );
    }

    const usage = buildUsageSummary({
      systemInstructions: parsedReq.systemInstructions,
      turns: parsedReq.turns,
      outputText: result.text,
      toolCalls: result.toolCalls,
    });

    const hasTools = Array.isArray(result.toolCalls) && result.toolCalls.length > 0;
    if (result.text) {
      for (const piece of splitTextIntoStreamChunks(result.text)) {
        writeChunk({
          id,
          object: "chat.completion.chunk",
          created,
          model,
          choices: [{ index: 0, delta: { content: piece }, finish_reason: null }],
        });
      }
    } else if (!hasTools) {
      writeChunk({
        id,
        object: "chat.completion.chunk",
        created,
        model,
        choices: [{ index: 0, delta: { content: "" }, finish_reason: null }],
      });
    }

    if (hasTools && !compactionOnly) {
      result.toolCalls.forEach((tc, idx) => {
        writeChunk({
          id,
          object: "chat.completion.chunk",
          created,
          model,
          choices: [
            {
              index: 0,
              delta: {
                tool_calls: [
                  {
                    index: idx,
                    id: tc.id,
                    type: "function",
                    function: {
                      name: tc.name,
                      arguments: tc.arguments,
                    },
                  },
                ],
              },
              finish_reason: null,
            },
          ],
        });
      });
    }

    writeChunk({
      id,
      object: "chat.completion.chunk",
      created,
      model,
      choices: [{ index: 0, delta: {}, finish_reason: hasTools ? "tool_calls" : "stop" }],
    });

    if (parsedReq.includeUsage) {
      writeChunk({
        id,
        object: "chat.completion.chunk",
        created,
        model,
        choices: [],
        usage: {
          prompt_tokens: usage.promptTokens,
          completion_tokens: usage.completionTokens,
          total_tokens: usage.totalTokens,
        },
      });
    }

    if (canWrite()) {
      safeWrite("data: [DONE]\n\n");
      try {
        res.end();
      } catch {}
    }
  } catch (err) {
    if (canWrite() && err?.name !== "AbortError") {
      writeChunk({
        error: {
          message: err?.message || "Upstream stream error",
          type: "server_error",
          code: err?.code || "dot_stream_error",
        },
      });
      safeWrite("data: [DONE]\n\n");
    }
    if (canWrite()) {
      try {
        res.end();
      } catch {}
    }
  } finally {
    clearInterval(keepaliveTimer);
  }
}

/**
 * Streams a `POST /v1/responses` (`stream: true`) response over SSE using the official
 * OpenAI Responses event sequence (`response.created`, `response.in_progress`,
 * `response.output_text.delta` / `response.function_call_arguments.delta`, `response.completed`).
 */
export async function streamResponsesSse(
  res,
  { parsedReq, historyStore, runTurnFn, compactionOnly = false, sseKeepaliveMs = 5000 },
) {
  const responseId = `resp_${crypto.randomBytes(12).toString("hex")}`;
  const createdAt = Math.floor(Date.now() / 1000);
  const model = parsedReq.modelInfo.publicModel;
  const effort = parsedReq.modelInfo.effort;
  let seq = 0;

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
    "X-Dot-Astra-Model": parsedReq.modelInfo.backendModel,
    "X-Dot-Astra-Effort": effort,
  });
  res.socket?.setNoDelay?.(true);
  res.flushHeaders?.();

  const emitEvent = (eventType, data) => {
    if (!res.writableEnded) {
      res.write(`event: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`);
    }
  };

  const skeleton = {
    id: responseId,
    object: "response",
    created_at: createdAt,
    status: "in_progress",
    error: null,
    incomplete_details: null,
    instructions: parsedReq.rawInstructions ?? null,
    max_output_tokens: null,
    model,
    output: [],
    parallel_tool_calls: Boolean(parsedReq.parallelToolCalls ?? true),
    previous_response_id: parsedReq.previousResponseId,
    reasoning: { effort, summary: null },
    store: true,
    temperature: 1,
    tool_choice: formatResponsesToolChoice(parsedReq.toolChoice),
    tools: formatResponsesTools(parsedReq.tools, {
      excludeResponseTools: parsedReq.excludeResponseTools,
    }),
    top_p: 1,
    truncation: "disabled",
    usage: null,
    metadata: {},
  };

  emitEvent("response.created", {
    type: "response.created",
    sequence_number: seq++,
    response: skeleton,
  });
  emitEvent("response.in_progress", {
    type: "response.in_progress",
    sequence_number: seq++,
    response: skeleton,
  });

  const startedAt = Date.now();
  const heartbeatStepMs = Math.max(25, Number(sseKeepaliveMs) || 5000);
  let keepaliveTicks = 0;
  const keepaliveTimer = setInterval(() => {
    if (!res.writableEnded) {
      keepaliveTicks++;
      const sec = Math.round((Date.now() - startedAt) / 1000);
      res.write(`: keepalive ${sec}s\n\n`);
      if (keepaliveTicks % 4 === 0) {
        emitEvent("response.in_progress", {
          type: "response.in_progress",
          sequence_number: seq++,
          response: skeleton,
        });
      }
    }
  }, heartbeatStepMs);

  let reasoningItemId = null;
  const reasoningSummaryParts = [];
  const seenReasoningKeys = new Set();

  const emitTraceStepSummary = (safeProg) => {
    if (compactionOnly || res.writableEnded || safeProg?.stage !== "trace_step") return;
    const rawTitle = String(safeProg.title || safeProg.preview || "").trim();
    const heading = safeProg.agent
      ? `[${safeProg.agent}] ${rawTitle}`.trim()
      : rawTitle;
    if (!heading) return;

    const lines = [`**${heading.replace(/\*\*/g, "")}**`];
    if (safeProg.detail) lines.push(safeProg.detail);
    if (safeProg.command) lines.push(`\`$ ${safeProg.command}\``);
    if (safeProg.file) lines.push(`File: \`${safeProg.file}\``);
    const partText = lines.join("\n");
    const dedupKey = `${safeProg.stepId || ""}|${partText}`;
    if (seenReasoningKeys.has(dedupKey)) return;
    seenReasoningKeys.add(dedupKey);

    if (!reasoningItemId) {
      reasoningItemId = `rs_${crypto.randomBytes(8).toString("hex")}`;
      emitEvent("response.output_item.added", {
        type: "response.output_item.added",
        sequence_number: seq++,
        output_index: 0,
        item: {
          id: reasoningItemId,
          type: "reasoning",
          status: "in_progress",
          summary: [],
        },
      });
    }

    const summaryIndex = reasoningSummaryParts.length;
    const emptyPart = { type: "summary_text", text: "" };
    const finalPart = { type: "summary_text", text: partText };
    emitEvent("response.reasoning_summary_part.added", {
      type: "response.reasoning_summary_part.added",
      sequence_number: seq++,
      item_id: reasoningItemId,
      output_index: 0,
      summary_index: summaryIndex,
      part: emptyPart,
    });
    emitEvent("response.reasoning_summary_text.delta", {
      type: "response.reasoning_summary_text.delta",
      sequence_number: seq++,
      item_id: reasoningItemId,
      output_index: 0,
      summary_index: summaryIndex,
      delta: partText,
    });
    emitEvent("response.reasoning_summary_text.done", {
      type: "response.reasoning_summary_text.done",
      sequence_number: seq++,
      item_id: reasoningItemId,
      output_index: 0,
      summary_index: summaryIndex,
      text: partText,
    });
    emitEvent("response.reasoning_summary_part.done", {
      type: "response.reasoning_summary_part.done",
      sequence_number: seq++,
      item_id: reasoningItemId,
      output_index: 0,
      summary_index: summaryIndex,
      part: finalPart,
    });
    reasoningSummaryParts.push(finalPart);
  };

  try {
    const result = await runTurnFn((prog) => {
      const safeProg = sanitizeProgressPayload(prog);
      if (!res.writableEnded && safeProg) {
        res.write(`: dot-stage ${safeProg.stage}\n\n`);
        res.write(`: dot-progress ${JSON.stringify(safeProg)}\n\n`);
        emitTraceStepSummary(safeProg);
      }
    });

    const usage = buildUsageSummary({
      systemInstructions: parsedReq.systemInstructions,
      turns: parsedReq.turns,
      outputText: result.text,
      toolCalls: result.toolCalls,
    });

    const hasTools = Array.isArray(result.toolCalls) && result.toolCalls.length > 0;
    const completedOutputItems = [];
    let outputIndex = 0;

    if (reasoningItemId) {
      const doneReasoningItem = {
        id: reasoningItemId,
        type: "reasoning",
        status: "completed",
        summary: reasoningSummaryParts,
      };
      completedOutputItems.push(doneReasoningItem);
      emitEvent("response.output_item.done", {
        type: "response.output_item.done",
        sequence_number: seq++,
        output_index: 0,
        item: doneReasoningItem,
      });
      outputIndex = 1;
    }

    if (compactionOnly) {
      const cmpItem = buildCompactionOutputItem(result.text);
      emitEvent("response.output_item.added", {
        type: "response.output_item.added",
        sequence_number: seq++,
        output_index: outputIndex,
        item: cmpItem,
      });
      completedOutputItems.push(cmpItem);
      emitEvent("response.output_item.done", {
        type: "response.output_item.done",
        sequence_number: seq++,
        output_index: outputIndex,
        item: cmpItem,
      });
      outputIndex++;
    } else if (!hasTools || result.text) {
      const msgItemId = `msg_${crypto.randomBytes(8).toString("hex")}`;
      const text = result.text || "";
      emitEvent("response.output_item.added", {
        type: "response.output_item.added",
        sequence_number: seq++,
        output_index: outputIndex,
        item: {
          id: msgItemId,
          type: "message",
          status: "in_progress",
          role: "assistant",
          content: [],
        },
      });
      emitEvent("response.content_part.added", {
        type: "response.content_part.added",
        sequence_number: seq++,
        item_id: msgItemId,
        output_index: outputIndex,
        content_index: 0,
        part: { type: "output_text", text: "", annotations: [] },
      });
      for (const delta of splitTextIntoStreamChunks(text)) {
        emitEvent("response.output_text.delta", {
          type: "response.output_text.delta",
          sequence_number: seq++,
          item_id: msgItemId,
          output_index: outputIndex,
          content_index: 0,
          delta,
          logprobs: [],
        });
      }
      emitEvent("response.output_text.done", {
        type: "response.output_text.done",
        sequence_number: seq++,
        item_id: msgItemId,
        output_index: outputIndex,
        content_index: 0,
        text,
        logprobs: [],
      });
      const finalPart = { type: "output_text", text, annotations: [] };
      emitEvent("response.content_part.done", {
        type: "response.content_part.done",
        sequence_number: seq++,
        item_id: msgItemId,
        output_index: outputIndex,
        content_index: 0,
        part: finalPart,
      });
      const doneMsgItem = {
        id: msgItemId,
        type: "message",
        status: "completed",
        role: "assistant",
        content: [finalPart],
      };
      completedOutputItems.push(doneMsgItem);
      emitEvent("response.output_item.done", {
        type: "response.output_item.done",
        sequence_number: seq++,
        output_index: outputIndex,
        item: doneMsgItem,
      });
      outputIndex++;
    }

    if (hasTools && !compactionOnly) {
      for (const tc of result.toolCalls) {
        if (tc.kind === "custom") {
          const ctItemId = `ct_${crypto.randomBytes(8).toString("hex")}`;
          const rawCustomInput = String(tc.input ?? tc.arguments ?? "");
          const baseCustom = {
            id: ctItemId,
            type: "custom_tool_call",
            call_id: tc.id,
            name: tc.name,
            ...(tc.namespace ? { namespace: tc.namespace } : {}),
          };
          emitEvent("response.output_item.added", {
            type: "response.output_item.added",
            sequence_number: seq++,
            output_index: outputIndex,
            item: {
              ...baseCustom,
              status: "in_progress",
              input: "",
            },
          });
          emitEvent("response.custom_tool_call_input.delta", {
            type: "response.custom_tool_call_input.delta",
            sequence_number: seq++,
            item_id: ctItemId,
            output_index: outputIndex,
            delta: rawCustomInput,
          });
          emitEvent("response.custom_tool_call_input.done", {
            type: "response.custom_tool_call_input.done",
            sequence_number: seq++,
            item_id: ctItemId,
            output_index: outputIndex,
            input: rawCustomInput,
          });
          const doneCtItem = {
            ...baseCustom,
            status: "completed",
            input: rawCustomInput,
          };
          completedOutputItems.push(doneCtItem);
          emitEvent("response.output_item.done", {
            type: "response.output_item.done",
            sequence_number: seq++,
            output_index: outputIndex,
            item: doneCtItem,
          });
          outputIndex++;
          continue;
        }

        if (tc.kind === "local_shell") {
          const lscItemId = `lsc_${crypto.randomBytes(8).toString("hex")}`;
          const doneLscItem = {
            id: lscItemId,
            type: "local_shell_call",
            status: "completed",
            call_id: tc.id,
            action: tc.action || { type: "exec", command: [] },
          };
          emitEvent("response.output_item.added", {
            type: "response.output_item.added",
            sequence_number: seq++,
            output_index: outputIndex,
            item: { ...doneLscItem, status: "in_progress" },
          });
          completedOutputItems.push(doneLscItem);
          emitEvent("response.output_item.done", {
            type: "response.output_item.done",
            sequence_number: seq++,
            output_index: outputIndex,
            item: doneLscItem,
          });
          outputIndex++;
          continue;
        }

        const fcItemId = `fc_${crypto.randomBytes(8).toString("hex")}`;
        const baseFn = {
          id: fcItemId,
          type: "function_call",
          call_id: tc.id,
          name: tc.name,
          ...(tc.namespace ? { namespace: tc.namespace } : {}),
        };
        emitEvent("response.output_item.added", {
          type: "response.output_item.added",
          sequence_number: seq++,
          output_index: outputIndex,
          item: {
            ...baseFn,
            status: "in_progress",
            arguments: "",
          },
        });
        emitEvent("response.function_call_arguments.delta", {
          type: "response.function_call_arguments.delta",
          sequence_number: seq++,
          item_id: fcItemId,
          output_index: outputIndex,
          delta: tc.arguments,
        });
        emitEvent("response.function_call_arguments.done", {
          type: "response.function_call_arguments.done",
          sequence_number: seq++,
          item_id: fcItemId,
          output_index: outputIndex,
          arguments: tc.arguments,
        });
        const doneFcItem = {
          ...baseFn,
          status: "completed",
          arguments: tc.arguments,
        };
        completedOutputItems.push(doneFcItem);
        emitEvent("response.output_item.done", {
          type: "response.output_item.done",
          sequence_number: seq++,
          output_index: outputIndex,
          item: doneFcItem,
        });
        outputIndex++;
      }
    }

    const finalResponse = buildResponsesJson({
      id: responseId,
      createdAt,
      model,
      effort,
      previousResponseId: parsedReq.previousResponseId,
      instructions: parsedReq.rawInstructions,
      tools: parsedReq.tools,
      excludeResponseTools: parsedReq.excludeResponseTools,
      toolChoice: parsedReq.toolChoice,
      parallelToolCalls: parsedReq.parallelToolCalls,
      compactionOnly,
      result,
      usage,
    });
    finalResponse.output = completedOutputItems;

    if (historyStore && !compactionOnly) {
      const assistantHistoryText = buildAssistantHistoryText(result);
      historyStore.save(responseId, {
        systemInstructions: parsedReq.systemInstructions,
        turns: [...parsedReq.turns, { role: "assistant", content: assistantHistoryText }],
      });
    }

    emitEvent("response.completed", {
      type: "response.completed",
      sequence_number: seq++,
      response: finalResponse,
    });

    if (!res.writableEnded) res.end();
  } catch (err) {
    if (!res.writableEnded && err?.name !== "AbortError") {
      emitEvent("response.failed", {
        type: "response.failed",
        sequence_number: seq++,
        response: {
          ...skeleton,
          status: "failed",
          error: {
            code: err?.code || "server_error",
            message: err?.message || "Upstream stream error",
          },
        },
      });
    }
    if (!res.writableEnded) res.end();
  } finally {
    clearInterval(keepaliveTimer);
  }
}
