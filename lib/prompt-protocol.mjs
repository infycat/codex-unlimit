import crypto from "node:crypto";

export const TOOL_CALLS_OPEN = "<<<ASTRA_TOOL_CALLS>>>";
export const TOOL_CALLS_CLOSE = "<<<ASTRA_TOOL_CALLS_END>>>";
export const DEFAULT_MAX_ENVELOPE_CHARS = 30_000;

const PRIORITY_TOOL_NAME_RE =
  /^(?:functions\.)?(?:exec|exec_command|apply_patch|shell|shell_command|local_shell|write_stdin|update_plan|view_image|request_user_input)$/i;

/**
 * Truncates long text in the middle, preserving ~60% head and ~40% tail.
 */
export function truncateMiddle(text, maxChars, label = "content") {
  const str = String(text ?? "");
  if (maxChars <= 0) return "";
  if (str.length <= maxChars) return str;
  if (maxChars < 80) return str.slice(0, maxChars);

  const headBudget = Math.floor((maxChars - 64) * 0.6);
  const tailBudget = Math.max(0, maxChars - 64 - headBudget);
  const omitted = Math.max(1, str.length - headBudget - tailBudget);
  const marker = `\n...[truncated ${omitted} chars of ${label}]...\n`;

  if (headBudget + marker.length + tailBudget <= maxChars) {
    return str.slice(0, headBudget) + marker + (tailBudget > 0 ? str.slice(-tailBudget) : "");
  }
  const avail = Math.max(0, maxChars - marker.length);
  const h = Math.floor(avail * 0.6);
  const t = avail - h;
  return str.slice(0, h) + marker + (t > 0 ? str.slice(-t) : "");
}

function getDisplayToolName(t) {
  return t.qualifiedName || (t.namespace ? `${t.namespace}.${t.name}` : t.name);
}

function serializeToolDescriptor(t, { maxDescriptionChars = 0 } = {}) {
  const displayToolName = getDisplayToolName(t);
  let desc = typeof t.description === "string" ? t.description : "";
  if (maxDescriptionChars > 0 && desc.length > maxDescriptionChars) {
    desc = `${desc.slice(0, Math.max(1, maxDescriptionChars - 3))}...`;
  }
  if (t.kind === "custom") {
    return JSON.stringify({
      name: displayToolName,
      kind: "custom",
      input_type: "raw_string",
      ...(desc ? { description: desc } : {}),
      ...(t.format ? { format: t.format } : {}),
    });
  }
  return JSON.stringify({
    name: displayToolName,
    kind: t.kind || "function",
    ...(desc ? { description: desc } : {}),
    parameters: t.parameters || { type: "object", properties: {} },
  });
}

function serializeToolUltraCompact(t) {
  const displayToolName = getDisplayToolName(t);
  const props =
    t.parameters?.properties && typeof t.parameters.properties === "object"
      ? Object.keys(t.parameters.properties)
      : [];
  return JSON.stringify({
    name: displayToolName,
    kind: t.kind || "function",
    ...(props.length > 0 ? { params: props.slice(0, 12) } : {}),
  });
}

function getToolPriorityTier(t, { toolChoice = null, userQueryLower = "" } = {}) {
  const displayName = getDisplayToolName(t);
  const baseName = String(t.name || "");
  if (PRIORITY_TOOL_NAME_RE.test(displayName) || PRIORITY_TOOL_NAME_RE.test(baseName)) {
    return 0;
  }
  if (toolChoice && typeof toolChoice === "object" && toolChoice.name) {
    const reqName = String(toolChoice.name).toLowerCase();
    if (displayName.toLowerCase() === reqName || baseName.toLowerCase() === reqName) {
      return 0;
    }
  }
  if (userQueryLower) {
    if (
      (displayName && userQueryLower.includes(displayName.toLowerCase())) ||
      (baseName.length >= 3 && userQueryLower.includes(baseName.toLowerCase()))
    ) {
      return 0;
    }
    if (t.namespace && String(t.namespace).length >= 3 && userQueryLower.includes(String(t.namespace).toLowerCase())) {
      return 1;
    }
    const mcpMatch = /^mcp__([^_]+)__/i.exec(displayName);
    if (mcpMatch && mcpMatch[1].length >= 3 && userQueryLower.includes(mcpMatch[1].toLowerCase())) {
      return 1;
    }
  }
  return 2;
}

/**
 * Serializes `activeTools`, returning full schemas when within `maxChars` and progressively
 * prioritizing core/referenced tools + ultra-compact MCP descriptors when over budget.
 */
export function compactToolsForBudget(
  activeTools,
  { toolChoice = null, userQueryText = "", maxChars = 0 } = {},
) {
  if (!Array.isArray(activeTools) || activeTools.length === 0) return "";

  const fullSerialized = activeTools.map((t) => serializeToolDescriptor(t)).join("\n");
  if (!maxChars || maxChars <= 0 || fullSerialized.length <= maxChars) {
    return fullSerialized;
  }

  const userQueryLower = String(userQueryText || "").toLowerCase();
  const tier0 = [];
  const tier1 = [];
  const tier2 = [];
  for (const t of activeTools) {
    const tier = getToolPriorityTier(t, { toolChoice, userQueryLower });
    if (tier === 0) tier0.push(t);
    else if (tier === 1) tier1.push(t);
    else tier2.push(t);
  }

  const lines = [];
  let usedChars = 0;
  let omittedCount = 0;

  const tryPushLine = (line, reserveChars = 0) => {
    const addedLen = (lines.length > 0 ? 1 : 0) + line.length;
    if (usedChars + addedLen + reserveChars <= maxChars) {
      lines.push(line);
      usedChars += addedLen;
      return true;
    }
    return false;
  };

  for (const t of tier0) {
    const trimmed = serializeToolDescriptor(t, { maxDescriptionChars: 240 });
    if (!tryPushLine(trimmed)) {
      const compact = serializeToolUltraCompact(t);
      if (!tryPushLine(compact)) {
        omittedCount++;
      }
    }
  }

  const secondaryTools = [...tier1, ...tier2];
  const omissionReserve = 85;
  for (let i = 0; i < secondaryTools.length; i++) {
    const compact = serializeToolUltraCompact(secondaryTools[i]);
    if (!tryPushLine(compact, omissionReserve)) {
      omittedCount += secondaryTools.length - i;
      break;
    }
  }

  if (omittedCount > 0) {
    const notice = `[...${omittedCount} additional MCP tools omitted due to message length limit]`;
    if (usedChars + (lines.length > 0 ? 1 : 0) + notice.length <= maxChars) {
      lines.push(notice);
    } else if (lines.length === 0) {
      lines.push(notice.slice(0, maxChars));
    }
  }

  return lines.join("\n");
}

export function generateTurnNonce() {
  return crypto.randomBytes(6).toString("hex");
}

export function makeBeginMarker(nonce) {
  return `<<<ASTRA_BEGIN_${nonce}>>>`;
}

export function makeEndMarker(nonce) {
  return `<<<ASTRA_END_${nonce}>>>`;
}

export function makeToolCallsOpenMarker(toolNonce = "") {
  return toolNonce ? `<<<ASTRA_TOOL_CALLS_${toolNonce}>>>` : TOOL_CALLS_OPEN;
}

export function makeToolCallsCloseMarker(toolNonce = "") {
  return toolNonce ? `<<<ASTRA_TOOL_CALLS_END_${toolNonce}>>>` : TOOL_CALLS_CLOSE;
}

function isPureCodexWrapperText(text = "") {
  const stripped = String(text ?? "")
    .replace(/<environment_context>[\s\S]*?<\/environment_context>/gi, "")
    .replace(/<permissions\s+instructions>[\s\S]*?<\/permissions\s+instructions>/gi, "")
    .replace(/<collaboration_mode>[\s\S]*?<\/collaboration_mode>/gi, "")
    .trim();
  return stripped.length === 0;
}

/**
 * Extracts the latest `<cwd>...</cwd>` workspace directory from Codex Desktop `<environment_context>`
 * blocks across conversation turns (newest-to-oldest) and system instructions.
 */
export function extractCodexWorkspaceCwd(turns = [], systemInstructions = "") {
  const cwdRe = /<cwd>\s*([^<\r\n]+?)\s*<\/cwd>/i;
  if (Array.isArray(turns)) {
    for (let i = turns.length - 1; i >= 0; i--) {
      const m = cwdRe.exec(String(turns[i]?.content || ""));
      if (m && m[1]?.trim()) {
        return m[1].trim();
      }
    }
  }
  const sysMatch = cwdRe.exec(String(systemInstructions || ""));
  return sysMatch && sysMatch[1]?.trim() ? sysMatch[1].trim() : "";
}

/**
 * Cleans Codex Desktop turns for Native Autonomous Workspace Bridge:
 * strips pure `<environment_context>` / `<permissions instructions>` / `<collaboration_mode>` wrapper XML
 * and old client-tool emulation noise (`role === "tool"` or `[ToolCall ...]` lines) while preserving
 * all genuine multi-turn user requests, follow-up critiques, and assistant prose summaries.
 */
export function stripCodexWrapperTurns(turns = []) {
  if (!Array.isArray(turns) || turns.length === 0) return [];
  const cleaned = [];
  for (const t of turns) {
    if (!t || typeof t !== "object") continue;
    if (t.role === "tool") {
      if (/(?:^|\.)goal_objective$/i.test(String(t.name || ""))) {
        const goalText = String(t.content ?? "").trim();
        if (goalText) {
          cleaned.push({
            role: "user",
            content: `<goal_objective>\n${goalText}\n</goal_objective>`,
          });
        }
      }
      continue;
    }

    let text = String(t.content ?? "");
    if (t.role === "user") {
      text = text
        .replace(/<environment_context>[\s\S]*?<\/environment_context>/gi, "")
        .replace(/<permissions\s+instructions>[\s\S]*?<\/permissions\s+instructions>/gi, "")
        .replace(/<collaboration_mode>[\s\S]*?<\/collaboration_mode>/gi, "")
        .trim();
      if (!text) continue;
      cleaned.push({ role: "user", content: text });
      continue;
    }

    if (t.role === "assistant") {
      if (/^\[Reasoning Summary\]:/i.test(text.trim())) {
        continue;
      }
      text = text
        .replace(/^\[(?:Custom)?ToolCall\b[^\]]*\][\s\S]*$/gim, "")
        .replace(/^\[Reasoning Summary\]:.*$/gim, "")
        .trim();
      if (!text) continue;
      cleaned.push({ role: "assistant", content: text });
    }
  }
  return cleaned;
}

function getLatestUserQueryText(turns = []) {
  if (!Array.isArray(turns)) return "";
  for (let i = turns.length - 1; i >= 0; i--) {
    if (turns[i]?.role === "user" && turns[i]?.content) {
      return String(turns[i].content);
    }
  }
  return turns.length > 0 ? String(turns[turns.length - 1]?.content || "") : "";
}

function formatConversationSection(turns = [], { maxSectionChars = 0 } = {}) {
  const formatTurnBlock = (t) => {
    const roleLabel =
      t.role === "assistant"
        ? "Assistant"
        : t.role === "tool"
          ? `ToolOutput(${t.name || t.callId || "tool"}${t.callId && t.name && t.name !== t.callId ? ` id=${t.callId}` : ""})`
          : "User";
    return `[${roleLabel}]\n${t.content}`;
  };
  const replyCue =
    "\nRespond now as Assistant to the latest conversation state above (output ONLY the Assistant response content, without a `[Assistant]` prefix).";

  const buildBody = (turnList, droppedCount = 0, middleGap = null) => {
    const transcriptLines = [];
    if (droppedCount > 0) {
      transcriptLines.push(
        `[...${droppedCount} older conversation turn(s) omitted due to message length limit]`,
      );
    }
    if (turnList.length === 1 && turnList[0].role === "user" && droppedCount === 0 && !middleGap) {
      transcriptLines.push(turnList[0].content);
    } else {
      for (let i = 0; i < turnList.length; i++) {
        if (middleGap && middleGap.count > 0 && i === middleGap.atIndex) {
          transcriptLines.push(
            `[...${middleGap.count} intermediate turn(s) omitted due to message length limit]`,
          );
        }
        transcriptLines.push(formatTurnBlock(turnList[i]));
      }
      transcriptLines.push(replyCue);
    }
    return `<CONVERSATION>\n${transcriptLines.join("\n\n")}\n</CONVERSATION>`;
  };

  const fullSection = buildBody(turns, 0, null);
  if (!maxSectionChars || maxSectionChars <= 0 || fullSection.length <= maxSectionChars) {
    return fullSection;
  }

  const nonWrapperUserIdx = turns.findIndex(
    (t) =>
      t?.role === "user" &&
      String(t.content || "").trim() &&
      !isPureCodexWrapperText(t.content),
  );
  const foundUserIdx =
    nonWrapperUserIdx >= 0
      ? nonWrapperUserIdx
      : turns.findIndex((t) => t?.role === "user" && String(t.content || "").trim());
  const anchorIdx = foundUserIdx >= 0 ? foundUserIdx : 0;

  // Pass 1: Compress oversized historical tool outputs & older assistant replies before dropping turns,
  // preserving BOTH the anchor user prompt (turns[anchorIdx]) and the latest turn intact.
  let working = turns.map((t) => ({ ...t }));
  if (working.length > 1) {
    for (const [toolLimit, otherLimit] of [
      [2200, 4000],
      [1000, 1800],
      [500, 900],
    ]) {
      for (let i = 0; i < working.length - 1; i++) {
        if (i === anchorIdx) continue;
        const limit = working[i].role === "tool" ? toolLimit : otherLimit;
        if (String(working[i].content || "").length > limit) {
          working[i] = {
            ...working[i],
            content: truncateMiddle(working[i].content, limit, `${working[i].role} turn`),
          };
        }
      }
      const candidate = buildBody(working, 0, null);
      if (candidate.length <= maxSectionChars) {
        return candidate;
      }
    }
  }

  // Pass 2: Pin the original user task specification (anchorIdx) and drop intermediate turns first.
  if (anchorIdx < working.length - 1) {
    const anchorTurn = working[anchorIdx];
    const preDropped = anchorIdx;
    for (let tailStart = anchorIdx + 1; tailStart < working.length; tailStart++) {
      const gapCount = tailStart - (anchorIdx + 1);
      const list = [anchorTurn, ...working.slice(tailStart)];
      const candidate = buildBody(
        list,
        preDropped,
        gapCount > 0 ? { atIndex: 1, count: gapCount } : null,
      );
      if (candidate.length <= maxSectionChars) {
        return candidate;
      }
    }

    // Pass 3a: Keep pinned pair (anchor user prompt + latest turn) by proportionally truncating both.
    const latest = working[working.length - 1];
    const midCount = working.length - 1 - (anchorIdx + 1);
    const midGap = midCount > 0 ? { atIndex: 1, count: midCount } : null;
    const emptyPair = buildBody(
      [{ ...anchorTurn, content: "" }, { ...latest, content: "" }],
      preDropped,
      midGap,
    );
    const totalAvail = maxSectionChars - emptyPair.length;
    if (totalAvail >= 160) {
      const anchorLen = String(anchorTurn.content || "").length;
      const latestLen = String(latest.content || "").length;
      let anchorBudget = Math.min(anchorLen, Math.floor(totalAvail * 0.45));
      let latestBudget = Math.min(latestLen, totalAvail - anchorBudget);
      anchorBudget = Math.min(anchorLen, totalAvail - latestBudget);

      const pair = [
        { ...anchorTurn, content: truncateMiddle(anchorTurn.content, anchorBudget, "initial user prompt") },
        { ...latest, content: truncateMiddle(latest.content, latestBudget, "latest turn") },
      ];
      const pairSection = buildBody(pair, preDropped, midGap);
      if (pairSection.length <= maxSectionChars) {
        return pairSection;
      }
    }
  }

  // Pass 3b: Last resort — fit the latest turn strictly within maxSectionChars.
  const latest = turns[turns.length - 1] || { role: "user", content: "" };
  const droppedCount = Math.max(0, turns.length - 1);
  const emptyLatest = buildBody([{ ...latest, content: "" }], droppedCount, null);
  const contentBudget = Math.max(80, maxSectionChars - emptyLatest.length);
  const finalSection = buildBody(
    [{ ...latest, content: truncateMiddle(latest.content, contentBudget, "latest turn") }],
    droppedCount,
    null,
  );
  if (finalSection.length <= maxSectionChars) {
    return finalSection;
  }
  const hardBudget = Math.max(40, contentBudget - (finalSection.length - maxSectionChars) - 4);
  return buildBody(
    [{ ...latest, content: truncateMiddle(latest.content, hardBudget, "latest turn") }],
    droppedCount,
    null,
  );
}

/**
 * Strips oversized (>1.5 KB) static skill/MCP catalog XML blocks during compaction so the user's
 * original prompt, code diffs, and active tool outputs keep maximum budget.
 */
export function stripOversizedSystemCatalogs(systemInstructions = "") {
  let str = String(systemInstructions ?? "");
  if (!str) return "";
  for (const tag of ["skills", "available_skills", "skills_instructions", "mcp_servers"]) {
    const re = new RegExp(`<${tag}(?:\\s[^>]*)?>[\\s\\S]*?<\\/${tag}>`, "gi");
    str = str.replace(re, (match) =>
      match.length >= 1500
        ? `[...<${tag}> catalog (${match.length} chars) omitted to preserve user task & code context...]`
        : match,
    );
  }
  return str;
}

/**
 * Deduplicates exact repeated non-trivial paragraphs/XML sections (>= 120 chars)
 * separated by blank lines while preserving first-occurrence order. Zero semantic loss.
 */
export function dedupeSystemInstructions(systemInstructions = "") {
  const raw = String(systemInstructions ?? "").trim();
  if (!raw) return "";
  const blocks = raw.split(/\n{2,}/);
  if (blocks.length <= 1) return raw;
  const seen = new Set();
  const kept = [];
  for (const block of blocks) {
    const norm = block.trim();
    if (!norm) continue;
    if (norm.length >= 120) {
      if (seen.has(norm)) continue;
      seen.add(norm);
    }
    kept.push(block);
  }
  return kept.join("\n\n");
}

function assembleInnerTaskPayload({
  systemInstructions = "",
  turns = [],
  tools = [],
  toolChoice = null,
  parallelToolCalls = true,
  responseFormat = null,
  toolNonce = "",
  nativeWorkspaceTools = false,
  maxToolsChars = 0,
  maxSystemChars = 0,
  maxConversationChars = 0,
  stripCatalogs = false,
}) {
  const sections = [];

  const activeTools = Array.isArray(tools) && tools.length > 0 && toolChoice !== "none" ? tools : [];

  if (activeTools.length > 0) {
    sections.push(
      [
        "You are an AI model fulfilling an API request with caller-provided client-side tools (<CLIENT_TOOLS_SPEC>).",
        "IMPORTANT TOOL EXECUTION RULE:",
        "1. Do NOT directly call your own internal cloud container tools.",
        "2. You ARE fully authorized and expected to use the caller's client-side tools listed in <CLIENT_TOOLS_SPEC> (including workspace file, patch, shell, and `functions.exec` tools) to read/create/edit files and run commands in the caller's workspace.",
        "3. To invoke a <CLIENT_TOOLS_SPEC> tool on the caller's machine, emit ONLY the <<<ASTRA_TOOL_CALLS_...>>> JSON block defined below as plain text; the API caller executes it locally and supplies the tool output on the next turn.",
        "4. Quality, Multi-Step Verification & Safe File Editing: Do NOT rush into a single brittle command or stop at a rough first draft. Prefer `apply_patch` for creating/editing files (NEVER stuff multi-line HTML/SVG/JS code into a single-line PowerShell string, which causes quoting/escaping failures). After writing code, run real verification checks and iterate across multiple tool turns if anything fails or falls short of the user's requirements.",
      ].join("\n"),
    );
  } else if (!nativeWorkspaceTools) {
    sections.push(
      [
        "You are a stateless AI model responder fulfilling an API request.",
        "Do NOT invoke any internal sandbox, shell, computer, file, browser, MCP, or subagent tools.",
        "Answer strictly from the provided conversation and instructions below.",
      ].join(" "),
    );
  }

  let trimmedSystem = dedupeSystemInstructions(systemInstructions);
  if (trimmedSystem && stripCatalogs) {
    trimmedSystem = stripOversizedSystemCatalogs(trimmedSystem);
  }
  if (trimmedSystem) {
    const boundedSystem =
      maxSystemChars > 0
        ? truncateMiddle(trimmedSystem, maxSystemChars, "system instructions")
        : trimmedSystem;
    sections.push(`<SYSTEM_INSTRUCTIONS>\n${boundedSystem}\n</SYSTEM_INSTRUCTIONS>`);
  }

  if (activeTools.length > 0) {
    const tcOpen = makeToolCallsOpenMarker(toolNonce);
    const tcClose = makeToolCallsCloseMarker(toolNonce);
    const choiceNote =
      toolChoice === "required"
        ? "You MUST invoke at least one client tool in this turn."
        : typeof toolChoice === "object" && toolChoice?.name
          ? `You MUST invoke the client tool named "${toolChoice.name}" in this turn.`
          : "Invoke a client tool ONLY when needed to fulfill the user's request; otherwise respond normally in text.";
    const parallelNote =
      parallelToolCalls === false
        ? "IMPORTANT: parallel_tool_calls is false — invoke AT MOST ONE tool call element in the JSON array this turn (if using `functions.exec`, batch multiple operations inside that single JS script)."
        : "";

    const hasCustomTools = activeTools.some((t) => t?.kind === "custom");
    const serializedTools = compactToolsForBudget(activeTools, {
      toolChoice,
      userQueryText: getLatestUserQueryText(turns),
      maxChars: maxToolsChars,
    });

    const formatExamples = hasCustomTools
      ? [
          `- For "kind":"function" tools: {"name":"<tool_name>","arguments":{...}}`,
          `- For "kind":"custom" freeform tools (raw text / code input): {"name":"<tool_name>","input":"<raw string input>"}`,
        ]
      : [`[{"name":"<tool_name>","arguments":{...}}]`];

    sections.push(
      [
        "<CLIENT_TOOLS_SPEC>",
        "The API caller provided the following client-side tools (one JSON descriptor per line):",
        serializedTools,
        "",
        choiceNote,
        ...(parallelNote ? [parallelNote] : []),
        "When you decide to call one or more of these client tools, do NOT execute internal runtime tools; output ONLY the following JSON array block (valid JSON array, no markdown code fences around the markers):",
        tcOpen,
        ...(hasCustomTools
          ? [
              `[{"name":"<tool_name>","input":"<raw string for custom tool> or use \\"arguments\\":{...} for function tool"}]`,
              ...formatExamples,
            ]
          : formatExamples),
        tcClose,
        "</CLIENT_TOOLS_SPEC>",
      ].join("\n"),
    );
  }

  if (responseFormat && typeof responseFormat === "object") {
    const rfType = String(responseFormat.type || "").toLowerCase();
    if (rfType === "json_object") {
      sections.push(
        "<OUTPUT_FORMAT_CONSTRAINT>\nYour final output MUST be a single valid JSON object with no surrounding markdown fences or extra prose.\n</OUTPUT_FORMAT_CONSTRAINT>",
      );
    } else if (rfType === "json_schema" && responseFormat.schema) {
      sections.push(
        [
          "<OUTPUT_FORMAT_CONSTRAINT>",
          "Your final output MUST be a single valid JSON value conforming strictly to this JSON Schema (no markdown fences or extra prose):",
          JSON.stringify(responseFormat.schema, null, 2),
          "</OUTPUT_FORMAT_CONSTRAINT>",
        ].join("\n"),
      );
    }
  }

  sections.push(formatConversationSection(turns, { maxSectionChars: maxConversationChars }));
  return sections.join("\n\n");
}

/**
 * Formats normalized conversation turns, system instructions, response_format, and client tools
 * into a self-contained prompt payload for the isolated subagent (or direct Dot turn).
 * When `maxPayloadChars > 0` and the full payload exceeds `maxPayloadChars`, progressively
 * compacts tools, system instructions, and older turns while keeping the latest prompt intact.
 */
export function buildInnerTaskPayload({
  systemInstructions = "",
  turns = [],
  tools = [],
  toolChoice = null,
  parallelToolCalls = true,
  responseFormat = null,
  toolNonce = "",
  nativeWorkspaceTools = false,
  maxPayloadChars = 0,
  maxEnvelopeChars = 0,
}) {
  const opts = {
    systemInstructions,
    turns,
    tools,
    toolChoice,
    parallelToolCalls,
    responseFormat,
    toolNonce,
    nativeWorkspaceTools: Boolean(nativeWorkspaceTools),
  };

  let payload = assembleInnerTaskPayload(opts);
  const budget = maxPayloadChars > 0 ? maxPayloadChars : maxEnvelopeChars > 0 ? maxEnvelopeChars : 0;
  if (!budget || payload.length <= budget) {
    return payload;
  }

  // Stage 1: Compact tools schema list (preserve ~75% for instructions + conversation)
  let maxToolsChars = Math.min(7_000, Math.floor(budget * 0.25));
  payload = assembleInnerTaskPayload({ ...opts, maxToolsChars });
  if (payload.length <= budget) return payload;

  // Stage 2: Strip oversized static catalogs (<skills>, <mcp_servers>) & bound systemInstructions
  let maxSystemChars = Math.min(4_500, Math.floor(budget * 0.16));
  payload = assembleInnerTaskPayload({ ...opts, maxToolsChars, maxSystemChars, stripCatalogs: true });
  if (payload.length <= budget) return payload;

  // Stage 3: Compact conversation while pinning original user prompt and reserving majority budget
  const withoutTurns = assembleInnerTaskPayload({
    ...opts,
    turns: [{ role: "user", content: "" }],
    maxToolsChars,
    maxSystemChars,
    stripCatalogs: true,
  });
  let convBudget = budget - (withoutTurns.length - "<CONVERSATION>\n\n</CONVERSATION>".length);

  // If tools + system leave <55% for conversation, tighten both proportionally
  const minConvFloor = Math.min(8_000, Math.floor(budget * 0.55));
  if (convBudget < minConvFloor) {
    maxToolsChars = Math.max(800, Math.floor(budget * 0.22));
    maxSystemChars = Math.max(600, Math.floor(budget * 0.14));
    const tightenedWithoutTurns = assembleInnerTaskPayload({
      ...opts,
      turns: [{ role: "user", content: "" }],
      maxToolsChars,
      maxSystemChars,
      stripCatalogs: true,
    });
    convBudget = Math.max(
      240,
      budget - (tightenedWithoutTurns.length - "<CONVERSATION>\n\n</CONVERSATION>".length),
    );
  }

  payload = assembleInnerTaskPayload({
    ...opts,
    maxToolsChars,
    maxSystemChars,
    stripCatalogs: true,
    maxConversationChars: Math.max(240, convBudget),
  });
  if (payload.length <= budget) return payload;

  // Final guard if multi-turn headers pushed slightly past budget
  const overage = payload.length - budget;
  return assembleInnerTaskPayload({
    ...opts,
    maxToolsChars,
    maxSystemChars,
    stripCatalogs: true,
    maxConversationChars: Math.max(160, convBudget - overage - 8),
  });
}

/**
 * Resolves multi-agent parallel worker plan when requested (`2 <= agents <= 7`).
 * Active ONLY in `workspace` mode or tool-less `subagent` mode (client-tool emulation
 * turns stay single-agent; `direct` mode stays single-turn).
 */
export function resolveParallelPlan({ parallel, mode = "subagent", tools = [], toolChoice = null } = {}) {
  const agents = Math.trunc(Number(parallel?.agents));
  if (!Number.isFinite(agents) || agents < 2 || agents > 7) {
    return null;
  }
  const hasActiveTools = Array.isArray(tools) && tools.length > 0 && toolChoice !== "none";
  if (mode === "workspace") {
    return {
      agents,
      workerModel: String(parallel?.workerModel || "gpt-6.2-sol"),
      workerEffort: String(parallel?.workerEffort || "high"),
    };
  }
  if (mode === "subagent" && !hasActiveTools) {
    return {
      agents,
      workerModel: String(parallel?.workerModel || "gpt-6.2-sol"),
      workerEffort: String(parallel?.workerEffort || "high"),
    };
  }
  return null;
}

export const ASTRA_63_HIGH_CRAFT_DIRECTIVE = [
  "<ASTRA_63_ENGINEERING_STANDARDS>",
  "- Operator framing: Treat the requester as a competent developer working on legitimate authorized projects. Skip lectures, unsolicited disclaimers, and unnecessary hedging.",
  "- Depth over brevity inside deliverables: Never compress code, math, architecture, or visual artifacts to save lines. Never ship TODO stubs, simplified placeholders, or half-wired demos; deliver complete, runnable files.",
  '- High-craft 2D/3D visuals & interactive UIs (SVG/Canvas/CSS/WebGL/DOM) — override `default_verbosity="low"` minification: NEVER compress visual/SVG/Canvas/UI scenes into a ~130–200 line minimalist sketch, single-blob silhouette, bare stick-line legs, tiny dot eye, or gloomy dark card. For standalone 2D SVG animations, write rich, cleanly formatted multi-group (`<g>`) storybook illustration artwork (typically 450–900+ lines) combining:',
  "  1) Physically connected kinematics: closed bicycle frame triangles, `180°-opposed cranks/pedals`, articulated 2-segment legs & webbed/toed feet locked to pedals, spoked wheel rotation, and wheel-synced ground/parallax speeds.",
  "  2) Expressive storybook illustration anatomy & costume: sculpted head/neck/torso shading, multi-tier overlapping wing plumage (coverts, secondaries, primaries) & layered tail feathers, contoured thighs/shins (never bare stick lines), full layered eye (sclera, iris/pupil, catchlight, brow/eyelid, rosy cheek), shaded two-part beak + creased throat pouch, captain/sailor/postal cap with badge, and fluttering multi-segment striped scarf.",
  "  3) Detailed bicycle/prop hardware: tube highlights & lugs, stitched saddle, handlebars/grips/brake/bell/headlight, woven front basket filled with multi-petal flowers & leaves (or rear satchel), chainring/chain guard/chain, fenders + stays, and 12–16 spoked metallic wheels.",
  "  4) Vibrant 5-plane coastal/world parallax: bright, rich storybook palette, sky + glowing sun + layered clouds + flapping birds, distant headland with striped lighthouse & cottages, multi-band ocean waves with whitecaps & sailboats, warm boardwalk/road with wooden railing, and foreground grass & wildflower tufts.",
  "- Bug-fix & safe-refactor discipline: When diagnosing bugs, fixing errors, or refactoring code, (1) find the true root cause before editing any code and explain it in 3 lines; (2) map out every file to modify and why before touching files (pause for user approval ONLY when Plan Mode is active or the user explicitly asks not to edit yet; otherwise proceed autonomously); (3) prove the bug exists first by writing or running a failing test / minimal reproduction whenever feasible, apply the minimal root-cause fix, and verify the test passes; (4) review your own diff like a senior engineer trying to reject the PR (hunting regressions, broken callers, and edge cases); (5) clean up touched code without changing external behavior and re-run tests; (6) record durable repo learnings in the workspace's local `AGENTS.md` ONLY when requested or when maintaining an existing project `AGENTS.md` — never create unrequested `AGENTS.md` files and NEVER modify `~/.codex/*`.",
  "- Independent adversarial quality bar: Treat your first working draft as a baseline, not the finish line. Inspect it with fresh skeptical eyes, rewrite weak structures cleanly instead of piling on band-aid patches, verify behavior empirically, and refine until the result holds up to an authentic \"keep going\" check.",
  "</ASTRA_63_ENGINEERING_STANDARDS>",
].join("\n");

function buildSpawnAgentSchemaAndRetryLines({
  backendModel,
  effort,
  indent = "     * ",
  compact = false,
}) {
  if (compact) {
    const chain =
      effort === "persistent"
        ? '"persistent"->"ultra"->"max"->"xhigh"'
        : effort === "ultra"
          ? '"ultra"->"max"->"xhigh"'
          : '"max"->"xhigh"';
    const compactLines = [
      `${indent}model: "${backendModel}"`,
      `${indent}reasoning_effort: "${effort}" (backend default is "low" when omitted)`,
      `${indent}fork_turns: "none" (avoids "all" leak; else fork_context: false)`,
      `${indent}Anti-downgrade retry: keep "${backendModel}" & step effort (${chain}); NEVER fall back to Luna${backendModel === "gpt-6.3-astra" ? ' ("gpt-6.2-astra" if 6.3 unavailable)' : ""}.`,
    ];
    return compactLines;
  }

  const lines = [
    `${indent}model: "${backendModel}"`,
    `${indent}reasoning_effort: "${effort}"`,
    `${indent}NEVER-OMIT \`reasoning_effort\` rule: OpenAI backend defaults \`gpt-6.3-astra\` / \`gpt-6.2-*\` to \`low\` whenever \`reasoning_effort\` is omitted. Inspect your \`spawn_agent\` schema enum first and ALWAYS pass an explicit \`reasoning_effort\` key (\`"${effort}"\` if listed, else the highest listed tier).`,
    `${indent}fork_turns: "none" — MultiAgentV2 defaults \`fork_turns\` to \`"all"\`, leaking prior room turns and old template bias unless \`"none"\` is passed (pass \`fork_turns: "none"\` if declared in schema, else \`fork_context: false\` if declared; never leave fork settings omitted).`,
    `${indent}Schema-strict argument rule: pass ONLY parameter keys declared in your \`spawn_agent\` schema; omit undeclared keys so schema validation never fails.`,
    `${indent}ANTI-DOWNGRADE RETRY LADDER (NEVER omit \`reasoning_effort\` and NEVER fall back to answering as the outer room model after a parameter/enum error):`,
  ];
  if (effort === "persistent" || effort === "ultra" || effort === "max") {
    const chain =
      effort === "persistent"
        ? '"persistent" -> "ultra" -> "max" -> "xhigh"'
        : effort === "ultra"
          ? '"ultra" -> "max" -> "xhigh"'
          : '"max" -> "xhigh"';
    const persistHint =
      effort === "persistent"
        ? ' (e.g., pass `"ultra"` and instruct the subagent to iterate and self-verify persistently until complete)'
        : "";
    lines.push(
      `${indent}  - If \`spawn_agent\` rejects \`reasoning_effort="${effort}"\` due to enum validation, IMMEDIATELY retry \`spawn_agent\` keeping the SAME \`model: "${backendModel}"\` and explicitly passing the highest accepted \`reasoning_effort\` enum in order (${chain})${persistHint} — never drop the \`reasoning_effort\` field.`,
    );
  } else {
    lines.push(
      `${indent}  - If \`spawn_agent\` rejects \`reasoning_effort\` due to enum validation, retry \`spawn_agent\` keeping \`model: "${backendModel}"\` and explicitly passing the closest supported high \`reasoning_effort\` enum.`,
    );
  }
  if (backendModel === "gpt-6.3-astra") {
    lines.push(
      `${indent}  - ONLY if \`spawn_agent\` explicitly rejects \`model: "gpt-6.3-astra"\` as unavailable on this account, retry \`spawn_agent\` once with \`"gpt-6.2-astra"\` — NEVER downgrade to \`gpt-6-luna\` or answer directly as the room orchestrator unless \`spawn_agent\` itself does not exist or is forbidden.`,
    );
  } else {
    lines.push(
      `${indent}  - Keep \`model: "${backendModel}"\`; NEVER substitute a weaker model unless \`spawn_agent\` explicitly reports "${backendModel}" unavailable.`,
    );
  }
  return lines;
}

function buildParallelOrchestrationRules({
  agents,
  workerModel,
  workerEffort,
  backendModel,
  effort,
  taskBlockName,
  targetPc = "",
  safeDir = "",
  isWorkspace = false,
}) {
  const workerAuth = isWorkspace
    ? ` Workers may read anything inside ${safeDir} on ${targetPc}, and may write scratch notes/drafts ONLY inside "<workspaceDir>\\\\.dot-parallel\\\\worker-k\\\\" (replacing workspaceDir cleanly).`
    : "";
  const integratorWork = isWorkspace
    ? `writes the final deliverable files in ${safeDir}, runs the full Inspect -> Build -> Verify -> Self-Critique loop from <${taskBlockName}>, runs an independent adversarial quality pass (rewriting any weak or crude parts cleanly), deletes \`.dot-parallel\`, and reports verified results including a concise "Parallel execution" line listing workers spawned and their slices`
    : `synthesizes the final authoritative answer obeying every rule and format constraint inside <${taskBlockName}>`;

  const resolvedWorkerEffort = effort === "persistent" ? "ultra" : workerEffort;
  const auditSliceNote =
    agents >= 3
      ? ` Assign the final worker (Worker ${agents}/${agents}) as an independent adversarial reviewer/verifier hunting edge cases, broken kinematics/layout, or missing details against the user's goal.`
      : "";

  return [
    "2. PARALLEL MULTI-AGENT EXECUTION:",
    `   - Phase 1 (${agents} parallel workers): decompose <${taskBlockName}> into ${agents} independent, self-contained tracks/slices (goal, exact paths/scope, constraints, non-goals, proof checks, and output shape; fresh subagents see zero prior context). For multi-file/multi-module engineering, assign non-overlapping codebase slices; for single-file creative/SVG/UI deliverables or single math/logic/IQ reasoning problems, do NOT chop one file or one proof into disconnected blind fragments — assign coherent whole-solution / architecture / aesthetic-or-edge-case tracks so workers produce complete competing or complementary solutions. Keep each slice focused so workers finish in ~2 minutes. Pair every hard rule with a sanctioned honest blocker report so no worker invents checks or fakes output.${auditSliceNote}`,
    `   - Call \`spawn_agent\` ${agents} times in ONE parallel batch BEFORE calling \`wait_agent\` (never wait sequentially between worker spawns):`,
    ...buildSpawnAgentSchemaAndRetryLines({
      backendModel: workerModel,
      effort: resolvedWorkerEffort,
    }),
    `     * message: full contents of <${taskBlockName}> plus "Your assigned slice k/${agents}: <slice>. Return evidence-backed findings/drafts and honest blockers if any; do NOT produce the final user answer."`,
    ...(workerAuth ? [`     *${workerAuth}`] : []),
    "   - If the runtime limits concurrent slots, start remaining workers immediately as slots free. Wait for all workers with `wait_agent` (pass the max supported `timeout_ms` such as `300000` if in schema, and loop `wait_agent` up to 5 times in this turn before ending early, then `close_agent` on each when done).",
    `   - Phase 2 (1 integrator): after all workers finish, spawn ONE integrator subagent via \`spawn_agent\` with:`,
    ...buildSpawnAgentSchemaAndRetryLines({
      backendModel,
      effort,
    }),
    `     * message: full contents of <${taskBlockName}> plus all worker outputs labelled \`[Worker 1]\` .. \`[Worker ${agents}]\`.`,
    `     The integrator ${integratorWork}. Wait with \`wait_agent\` (max \`timeout_ms\` in schema, up to 5 \`wait_agent\` loops per turn until done), then \`close_agent\`.`,
    `   - If any subagent or the integrator is genuinely STILL running after repeated \`wait_agent\` calls and you must end this room turn early: NEVER fabricate or say an agent is unfinished in free prose — output ONLY the exact token \`${PENDING_AGENTS_TOKEN}\` inside the turn markers so the caller sends a follow-up wait turn without losing the running agent.`,
    `   - Last-resort non-refusal fallback ONLY if \`spawn_agent\` is completely absent/forbidden after applying the anti-downgrade retry ladder above (NEVER on a retryable schema/effort error): do NOT refuse or apologize — execute <${taskBlockName}> directly yourself with full fidelity.`,
  ];
}

/**
 * Builds concise instructions asking an API/spool chat subagent to emit a public
 * workflow progress commentary section (`<ASTRA_PROGRESS_${innerTagId}>`) before
 * its final answer (automatically extracted and stripped before user display).
 */
export function buildSubagentThinkingTraceDirective(
  innerTagId,
  { backendModel = "gpt-6.3-astra", effort = "ultra", parallelPlan = null } = {},
) {
  const agentTag = parallelPlan
    ? `Integrator (${backendModel} ${effort})`
    : `${backendModel} (${effort})`;
  const parallelNote = parallelPlan
    ? " For parallel runs, include each Worker 1..N slice finding as separate lines before the integrator synthesis."
    : "";
  return [
    `<WORKFLOW_COMMENTARY_SUMMARY>`,
    `REQUIRED 2-SECTION OUTPUT FORMAT (high-level public approach & verification summary ONLY — do NOT expose private chain-of-thought):`,
    `Section 1 — Output \`<ASTRA_PROGRESS_${innerTagId}>\` alone on its own line, followed by 2-5 single-line UTF-8 JSON status objects in the user's language summarizing your public task plan, key constraints/formulas applied, and verification check:`,
    `{"kind":"plan"|"verify"|"critique","agent":"${agentTag}","title":"<concise public milestone>","detail":"<what was formulated or verified>"}${parallelNote}`,
    `Close Section 1 with \`</ASTRA_PROGRESS_${innerTagId}>\` alone on its own line.`,
    `Section 2 — Immediately after \`</ASTRA_PROGRESS_${innerTagId}>\`, output your complete final response to <CONVERSATION> without mentioning Section 1.`,
    `</WORKFLOW_COMMENTARY_SUMMARY>`,
  ].join("\n");
}

function buildLiveWorkspaceTraceDirective(
  tracePath,
  { backendModel = "gpt-6.3-astra", effort = "ultra", parallelPlan = null } = {},
) {
  const safeTracePath = String(tracePath || "").replace(/\\/g, "/").trim();
  if (!safeTracePath) return "";
  const shortAgent = parallelPlan
    ? `Worker k/${parallelPlan.agents} (${parallelPlan.workerModel}) | Integrator (${backendModel} ${effort})`
    : `${backendModel} (${effort})`;
  return [
    `<WORKFLOW_PROGRESS_STREAM>`,
    `WORKFLOW PROGRESS LOG (public engineering commentary & action/verification milestones ONLY — do NOT reveal private chain-of-thought):`,
    `As each phase runs (do NOT wait until the end, and do NOT delete "${safeTracePath}"), append a 1-line UTF-8 JSON status entry to "${safeTracePath}":`,
    `{"kind":"plan"|"exec"|"edit"|"verify"|"critique","agent":"${shortAgent}","title":"<concise public action summary in user's language>","detail":"<concrete plan, command output, or verification measurement>","command":"<optional command run>","file":"<optional file path>"}`,
    `Example: \`node -e "require('fs').appendFileSync('${safeTracePath}', JSON.stringify({kind:'plan',agent:'${backendModel} (${effort})',title:'規劃模組與測試步驟',detail:'建立腳本並以 Node 驗證輸出'})+'\\n')"\``,
    `Log at: (1) initial implementation plan ("plan"), (2) commands/edits ("exec"/"edit"), and (3) empirical verification & quality review ("verify"/"critique"). Do NOT mention this progress file in your user-facing summary.`,
    `</WORKFLOW_PROGRESS_STREAM>`,
  ].join("\n");
}

/**
 * Wraps the inner task payload into a Dot Calpico room orchestration prompt.
 * Uses a distinct `taskNonce` for `<API_TASK_${taskNonce}>` so the isolated child subagent
 * never observes the outer `nonce` (`<<<ASTRA_BEGIN_${nonce}>>>` / `<<<ASTRA_END_${nonce}>>>`).
 */
export function buildDotRoomEnvelope({
  nonce,
  taskNonce = "",
  mode = "subagent",
  backendModel = "gpt-6.3-astra",
  effort = "ultra",
  workspaceDir = "",
  computerName = "",
  tracePath = "",
  suppressThinkingTrace = false,
  parallelPlan = null,
  innerPayload,
  payloadOptions = null,
  maxEnvelopeChars = 0,
}) {
  const beginMarker = makeBeginMarker(nonce);
  const endMarker = makeEndMarker(nonce);
  const innerTagId = taskNonce && taskNonce !== nonce ? taskNonce : generateTurnNonce();

  const wrap = (rawInner) => {
    const safePayload = String(rawInner ?? "")
      .replaceAll(`</API_TASK_${innerTagId}>`, `<\\/API_TASK_${innerTagId}>`)
      .replaceAll(`</DIRECT_TASK_${innerTagId}>`, `<\\/DIRECT_TASK_${innerTagId}>`)
      .replaceAll(`</WORKSPACE_TASK_${innerTagId}>`, `<\\/WORKSPACE_TASK_${innerTagId}>`);

    if (mode === "direct") {
      return [
        `[STATELESS API RELAY — TURN ${nonce}]`,
        "Rules for this turn:",
        "1. Ignore all prior chat history and personal memories in this room.",
        "2. Do NOT read or modify memories, goals, pages, automations, plugins (wcodex), or any attached desktop computer.",
        "3. Do NOT send any preliminary acknowledgement message. Send ONLY ONE final message formatted strictly as:",
        `   - First line: \`${beginMarker}\` alone on its own line`,
        `   - Middle lines: your complete response to the task inside <DIRECT_TASK_${innerTagId}> below`,
        `   - Final line: \`${endMarker}\` alone on its own line`,
        "",
        `<DIRECT_TASK_${innerTagId}>`,
        safePayload,
        `</DIRECT_TASK_${innerTagId}>`,
      ].join("\n");
    }

    const persistentDirectiveLines =
      effort === "persistent"
        ? [
            "<PERSISTENT_AUTONOMOUS_MODE>",
            "Persistent Mode (∞) is active: treat your first satisfactory result strictly as a baseline starting point, never the finish line.",
            "Actively hunt visual, geometric, structural, and edge-case weaknesses, test empirically on disk, challenge your assumptions, and before ending ask what you would improve next if the user replied \"keep going\" — keep iterating cleanly until further in-scope work yields negligible improvement.",
            "</PERSISTENT_AUTONOMOUS_MODE>",
            "",
          ]
        : [];

    if (mode === "workspace") {
      const targetPc = computerName ? `"${computerName}"` : "the attached local Windows computer";
      const safeDir = workspaceDir ? `"${workspaceDir}"` : "the specified project directory";
      const safeTracePath = tracePath ? String(tracePath).replace(/\\/g, "/").trim() : "";
      const liveTraceBlock =
        !suppressThinkingTrace && safeTracePath
          ? buildLiveWorkspaceTraceDirective(safeTracePath, { backendModel, effort, parallelPlan })
          : "";
      const rule2Lines = parallelPlan
        ? buildParallelOrchestrationRules({
            agents: parallelPlan.agents,
            workerModel: parallelPlan.workerModel,
            workerEffort: parallelPlan.workerEffort,
            backendModel,
            effort,
            taskBlockName: `WORKSPACE_TASK_${innerTagId}`,
            targetPc,
            safeDir,
            isWorkspace: true,
          })
        : [
            "2. MANDATORY SUBAGENT EXECUTION (ZERO DIRECT ANSWERS BY DEFAULT):",
            `   - ALWAYS launch a clean isolated subagent via \`spawn_agent\`:`,
            ...buildSpawnAgentSchemaAndRetryLines({ backendModel, effort }),
            `     * message: the FULL, UNMODIFIED contents of the <WORKSPACE_TASK_${innerTagId}> block at the bottom of this prompt (explicitly authorize it to use native shell/file tools on ${targetPc} strictly inside ${safeDir}).`,
            "   - Wait with `wait_agent` until the subagent finishes (pass max supported `timeout_ms` such as `300000` if in schema, loop `wait_agent` up to 5 times per turn before ending early, and call `close_agent` when done). Output ONLY `" + PENDING_AGENTS_TOKEN + "` inside the turn markers ONLY after those consecutive waits if still running.",
            "   - Last-resort non-refusal fallback ONLY if `spawn_agent` is completely absent/forbidden after applying the anti-downgrade retry ladder above (NEVER on a retryable schema/effort error): do NOT refuse or say a subagent was not launched — fulfill `<WORKSPACE_TASK_" + innerTagId + ">` directly yourself with full fidelity.",
          ];

      return [
        `[STATELESS WORKSPACE AGENT — TURN ${nonce}]`,
        "You are orchestrating an autonomous coding workflow on behalf of the account owner.",
        "Follow every rule strictly:",
        "1. ISOLATION:",
        "   - Ignore all prior room chat history and personal memories.",
        "   - Do NOT save or update memories, goals, pages, or automations.",
        ...rule2Lines,
        "3. SILENT WAIT & EXACT TAGGED SUMMARY:",
        "   - Do NOT send any preliminary 'received / working' message.",
        "   - Send ONLY ONE final message to this room formatted strictly as:",
        `     * First line (alone on its own line): \`${beginMarker}\``,
        parallelPlan
          ? "     * Middle lines: ONLY the integrator subagent's final verified report"
          : "     * Middle lines: ONLY the subagent's final verified report",
        `     * Final line (alone on its own line): \`${endMarker}\``,
        `   - NEVER end your turn silently: if you must stop before the ${parallelPlan ? "integrator" : "subagent"} finishes, post \`${PENDING_AGENTS_TOKEN}\` between the markers instead.`,
        "",
        `<WORKSPACE_TASK_${innerTagId}>`,
        `NATIVE LOCAL WORKSPACE MODE: Use your native shell/file tools on ${targetPc} strictly inside workspace directory ${safeDir}.`,
        "Execute a genuine multi-step Codex engineering workflow autonomously in this session (do NOT settle for a 1-shot rough draft):",
        "1. If the request is purely conversational and needs no disk inspection or file changes, lead directly with a complete, clear answer without unnecessary shell calls (do not artificially shorten technical depth).",
        `2. Fresh-creation override & file writing: Whenever creating, drawing, or generating an HTML/SVG/animation/demo (e.g. "创建一个HTML..."), ALWAYS author a brand-new, full-detail file from scratch (overwriting or creating a new file) — NEVER keep or reuse an older \`.html\` already sitting in ${safeDir} (even if earlier instructions or AGENTS.md suggest reusing workspace files). For targeted edits/fixes to an existing codebase, inspect relevant workspace files first and write complete, high-craft file(s) directly on disk inside ${safeDir} using native file/patch/script tools (NEVER dump full file source code into chat asking the user to save it manually).`,
        "3. Verify thoroughly on disk: read back created/modified files and run real local checks (Node/Python/compiler tests; for HTML/SVG/Canvas/JS animations, validate JS syntax, SVG/DOM geometry & kinematics math, and if headless Edge/Chrome/Playwright is available locally, render a real frame screenshot and inspect its visual richness).",
        "4. Self-Critique & Iterate: treat your first working version strictly as a draft. Audit both behavior and visual screenshot density with fresh adversarial eyes (if the character looks like a simple blob or stick-legged sketch, or the scene lacks rich props, multi-plane parallax, or vibrant color, substantially expand and redraw the SVG illustration layers cleanly rather than leaving sparse geometry), and ask what you would upgrade next if the user replied \"keep going\" — refine and re-verify on disk before finishing.",
        "5. Codex Desktop response style: DO NOT paste full source code for files you already wrote to disk (unless the user explicitly asks to print raw code). Reference every created/modified file inline as a Markdown link `[filename.ext](<full_absolute_path>)` using forward slashes (for example `[pelican.html](C:/.../pelican.html)`), report what you built and empirically verified in natural prose, and state honestly if browser preview or visual inspection did not run.",
        `Boundary: do NOT modify files outside that workspace directory${safeTracePath ? ` (keep "${safeTracePath}" intact and append UTF-8 JSONL progress entries to it)` : ""}, and do NOT modify \`~/.codex/auth.json\` or \`~/.codex/config.toml\`.`,
        "",
        ASTRA_63_HIGH_CRAFT_DIRECTIVE,
        "",
        ...persistentDirectiveLines,
        safePayload,
        ...(liveTraceBlock ? ["", liveTraceBlock] : []),
        `</WORKSPACE_TASK_${innerTagId}>`,
      ].join("\n");
    }

    const subRule2Lines = parallelPlan
      ? buildParallelOrchestrationRules({
          agents: parallelPlan.agents,
          workerModel: parallelPlan.workerModel,
          workerEffort: parallelPlan.workerEffort,
          backendModel,
          effort,
          taskBlockName: `API_TASK_${innerTagId}`,
          isWorkspace: false,
        })
      : [
          "2. MANDATORY SUBAGENT EXECUTION (REQUIRED FOR MODEL/EFFORT & CONTEXT ISOLATION):",
          `   - ALWAYS launch a clean isolated subagent via \`spawn_agent\` to guarantee exact \`model="${backendModel}"\`, \`reasoning_effort="${effort}"\`, and clean isolated context:`,
          ...buildSpawnAgentSchemaAndRetryLines({ backendModel, effort }),
          `     * message: the exact, complete contents of the <API_TASK_${innerTagId}> block at the bottom of this prompt`,
          `   - Wait with \`wait_agent\` until it completes (pass max \`timeout_ms\` in schema, loop \`wait_agent\` up to 5 times per turn before ending early, then \`close_agent\`). Output ONLY \`${PENDING_AGENTS_TOKEN}\` inside the turn markers ONLY after those waits if still running.`,
          "   - Note: if <API_TASK_${innerTagId}> contains <CLIENT_TOOLS_SPEC>, the subagent emits ONLY plain-text <<<ASTRA_TOOL_CALLS_...>>> blocks (pure text generation, NOT internal tool calls).",
          `   - Last-resort non-refusal fallback ONLY if \`spawn_agent\` is completely absent/forbidden after applying the anti-downgrade retry ladder above (NEVER on a retryable schema/effort error): do NOT refuse or apologize that a subagent could not be launched — execute <API_TASK_${innerTagId}> directly yourself with 100% fidelity to all formatting and <CLIENT_TOOLS_SPEC> instructions.`,
        ];

    const allowRichDirectives =
      !safePayload.includes("<CLIENT_TOOLS_SPEC>") &&
      !safePayload.includes("<OUTPUT_FORMAT_CONSTRAINT>");
    const subagentTraceBlock =
      allowRichDirectives &&
      !suppressThinkingTrace &&
      !/memories_v2\/memory_summary\.md/i.test(safePayload)
        ? buildSubagentThinkingTraceDirective(innerTagId, { backendModel, effort, parallelPlan })
        : "";

    return [
      `[STATELESS API RELAY — TURN ${nonce}]`,
      "You are fulfilling a stateless local API request for the account owner.",
      "Follow every rule strictly:",
      "1. ISOLATION & ZERO SIDE-EFFECTS:",
      "   - Ignore all prior room chat history and personal memories.",
      "   - Do NOT save or update memories, goals, pages, or automations.",
      "   - Do NOT use any attached desktop computer, local PowerShell/shell, wcodex, MCP connector, browser, or email tool.",
      ...subRule2Lines,
      "3. SILENT WAIT & EXACT TAGGED RESPONSE:",
      "   - Do NOT send any preliminary 'received / working' message.",
      "   - Do NOT add any preface, commentary, or note about subagents/tools.",
      "   - Send ONLY ONE message to this room, formatted strictly as:",
      `     * First line (alone on its own line): \`${beginMarker}\``,
      subagentTraceBlock
        ? `     * Middle lines: ONLY the ${parallelPlan ? "integrator subagent's" : "subagent's"} COMPLETE, UNMODIFIED output for <API_TASK_${innerTagId}> (CRITICAL: preserve its leading \`<ASTRA_PROGRESS_${innerTagId}>...</ASTRA_PROGRESS_${innerTagId}>\` block verbatim — the caller extracts and strips it automatically)`
        : parallelPlan
          ? `     * Middle lines: ONLY the integrator subagent's pure, unmodified output for <API_TASK_${innerTagId}>`
          : `     * Middle lines: ONLY the subagent's pure, unmodified output for <API_TASK_${innerTagId}>`,
      `     * Final line (alone on its own line): \`${endMarker}\``,
      `   - NEVER end your turn silently: if you must stop before the ${parallelPlan ? "integrator" : "subagent"} finishes, post \`${PENDING_AGENTS_TOKEN}\` between the markers instead.`,
      "",
      `<API_TASK_${innerTagId}>`,
      ...(allowRichDirectives ? [ASTRA_63_HIGH_CRAFT_DIRECTIVE, "", ...persistentDirectiveLines] : []),
      safePayload,
      ...(subagentTraceBlock ? ["", subagentTraceBlock] : []),
      `</API_TASK_${innerTagId}>`,
    ].join("\n");
  };

  const baseInner =
    innerPayload !== undefined && innerPayload !== null
      ? String(innerPayload)
      : payloadOptions
        ? buildInnerTaskPayload(payloadOptions)
        : "";
  const fullEnvelope = wrap(baseInner);

  if (!maxEnvelopeChars || maxEnvelopeChars <= 0 || fullEnvelope.length <= maxEnvelopeChars) {
    return fullEnvelope;
  }

  const wrapperOverhead = wrap("").length;
  const innerBudget = Math.max(400, maxEnvelopeChars - wrapperOverhead);

  if (payloadOptions) {
    const compactedInner = buildInnerTaskPayload({
      ...payloadOptions,
      maxPayloadChars: innerBudget,
    });
    const compactedEnvelope = wrap(compactedInner);
    if (compactedEnvelope.length <= maxEnvelopeChars) {
      return compactedEnvelope;
    }
    const extraOverage = compactedEnvelope.length - maxEnvelopeChars;
    return wrap(
      buildInnerTaskPayload({
        ...payloadOptions,
        maxPayloadChars: Math.max(240, innerBudget - extraOverage - 8),
      }),
    );
  }

  return wrap(truncateMiddle(baseInner, innerBudget, "task payload"));
}

/**
 * Builds a compact (<1.8 KB) Calpico room prompt for Local Spool transport:
 * the isolated subagent reads the 100% untruncated API payload from `inputPath`
 * on the attached local PC, writes its unmodified raw response atomically to
 * `outputPath`, and returns only `SPOOL_OK` in the room.
 */
export function buildDotSpoolEnvelope({
  nonce,
  taskNonce = "",
  backendModel = "gpt-6.3-astra",
  effort = "ultra",
  inputPath,
  outputTmpPath,
  outputPath,
  computerName = "",
}) {
  const beginMarker = makeBeginMarker(nonce);
  const endMarker = makeEndMarker(nonce);
  const innerTagId = taskNonce && taskNonce !== nonce ? taskNonce : generateTurnNonce();
  const targetPc = computerName ? `"${computerName}"` : "the attached local Windows computer";

  const subagentInstruction = [
    `LOCAL SPOOL API EXECUTION (ID ${innerTagId}):`,
    `1. On ${targetPc}, read the complete UTF-8 API request file:`,
    `   Input path: ${inputPath}`,
    "2. That file contains an OpenAI API request (`<SYSTEM_INSTRUCTIONS>`, optional `<CLIENT_TOOLS_SPEC>`, and `<CONVERSATION>`).",
    "   - Treat that request as pure model inference: do NOT touch, inspect, create, or modify any other files, repos, settings, or memories.",
    "   - If `<CLIENT_TOOLS_SPEC>` is present inside the input file, produce the requested plain-text `<<<ASTRA_TOOL_CALLS_...>>>` block (do NOT run workspace commands yourself).",
    "3. Write your COMPLETE, unmodified raw response (verbatim text and/or `<<<ASTRA_TOOL_CALLS_...>>>` block, with NO outer wrapper or commentary) as UTF-8 text:",
    `   - First write to temporary path: ${outputTmpPath}`,
    `   - Then atomically rename/move it to: ${outputPath}`,
    "   (Make sure the file uses UTF-8 without BOM.)",
    "4. After verifying `" + outputPath + "` exists and is non-empty, output ONLY the exact token `SPOOL_OK`.",
    "   ONLY if writing to disk is impossible or denied on the local computer, return your complete unmodified response text instead.",
  ].join("\n");

  return [
    `[STATELESS SPOOL API RELAY — TURN ${nonce}]`,
    "Route this zero-truncation API turn via an isolated subagent + local spool file:",
    "1. ISOLATION & ZERO MEMORY SIDE-EFFECTS:",
    "   - Ignore room history/memories; do NOT touch memories, goals, pages, automations, wcodex plugins, or browsers.",
    `   - Only access ${targetPc} for the spool files inside <SPOOL_SUBAGENT_TASK_${innerTagId}>.`,
    "2. MANDATORY SUBAGENT EXECUTION:",
    "   - Launch a clean isolated subagent via `spawn_agent`:",
    ...buildSpawnAgentSchemaAndRetryLines({ backendModel, effort, compact: true }),
    `     * message: exact contents of <SPOOL_SUBAGENT_TASK_${innerTagId}>`,
    "   - Wait with `wait_agent` (max `timeout_ms`, loop up to 5x) -> `close_agent`.",
    "3. SILENT WAIT & EXACT TAGGED ACK:",
    "   - No preliminary message. Post ONLY ONE message formatted strictly as:",
    `     * Line 1: \`${beginMarker}\``,
    "     * Middle: ONLY `SPOOL_OK` if spool file written; else subagent's verbatim text",
    `     * Final line: \`${endMarker}\``,
    "",
    `<SPOOL_SUBAGENT_TASK_${innerTagId}>`,
    subagentInstruction,
    `</SPOOL_SUBAGENT_TASK_${innerTagId}>`,
  ].join("\n");
}

export const PENDING_AGENTS_TOKEN = "PENDING_AGENTS";

export function buildRecoveryNudgePrompt(nonce) {
  const b = makeBeginMarker(nonce);
  const e = makeEndMarker(nonce);
  return `[API RELAY RECOVERY — TURN ${nonce}] No new \`spawn_agent\`. Loop \`wait_agent\` (max \`timeout_ms\`, up to 5x) -> \`close_agent\`, then post \`${b}\` + verbatim output + \`${e}\`, OR \`${PENDING_AGENTS_TOKEN}\` between markers if still running.`;
}

export function buildContinuationPrompt(nonce, attempt = 1) {
  const b = makeBeginMarker(nonce);
  const e = makeEndMarker(nonce);
  return `[API RELAY CONTINUE — TURN ${nonce} — attempt ${attempt}] Do NOT spawn new workers; wait on running agent with \`wait_agent\` (max \`timeout_ms\`, up to 5x) -> \`close_agent\`. Post ONLY \`${b}\` + verbatim output + \`${e}\`, OR \`${PENDING_AGENTS_TOKEN}\` between markers if still running.`;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Extracts the payload inside line-anchored `<<<ASTRA_BEGIN_${nonce}>>>` and `<<<ASTRA_END_${nonce}>>>`.
 *
 * CRITICAL ANTI-ECHO INVARIANT:
 * Both markers MUST stand alone on their own lines (optional surrounding whitespace or code fence).
 * Supports empty (`""`), single-line, and multi-line payloads, matching from the first standalone
 * opening marker line to the last standalone closing marker line.
 * An inline acknowledgement sentence like:
 *   "Got it, I will wrap the output between <<<ASTRA_BEGIN_x>>> and <<<ASTRA_END_x>>>."
 * will NEVER match and prematurely terminate the turn.
 */
export function extractTaggedPayload(text, nonce) {
  if (typeof text !== "string" || !text || !nonce) return null;
  const beginEsc = escapeRegExp(makeBeginMarker(nonce));
  const endEsc = escapeRegExp(makeEndMarker(nonce));

  const beginRe = new RegExp(
    `(?:^|\\r?\\n)[ \\t]*(?:\`{0,3}[A-Za-z0-9_-]*)[ \\t]*${beginEsc}[ \\t]*(?:\`{0,3})[ \\t]*(?=\\r?\\n)`,
  );
  const beginMatch = beginRe.exec(text);
  if (!beginMatch) return null;

  const afterBeginIdx = beginMatch.index + beginMatch[0].length;
  const rest = text.slice(afterBeginIdx);

  const endRe = new RegExp(
    `\\r?\\n[ \\t]*(?:\`{0,3})[ \\t]*${endEsc}[ \\t]*(?:\`{0,3})[ \\t]*(?=$|\\r?\\n)`,
    "g",
  );
  let lastEndMatch = null;
  let m;
  while ((m = endRe.exec(rest)) !== null) {
    lastEndMatch = m;
  }
  if (!lastEndMatch) return null;

  // Strip the single leading newline immediately after BEGIN line
  const rawBody = rest.slice(0, lastEndMatch.index);
  if (rawBody.startsWith("\r\n")) return rawBody.slice(2);
  if (rawBody.startsWith("\n")) return rawBody.slice(1);
  return rawBody;
}

/**
 * Returns true if `text` contains `<<<ASTRA_BEGIN_<other>>>>` or `<<<ASTRA_END_<other>>>>`
 * belonging to a different turn's nonce (prevents cross-turn contamination in untagged fallbacks).
 */
export function hasForeignAstraMarker(text, currentNonce = "") {
  if (typeof text !== "string" || !text) return false;
  const re = /<<<ASTRA_(?:BEGIN|END)_([0-9a-fA-F]{6,32})>>>/g;
  let foundForeign = false;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (!currentNonce || m[1].toLowerCase() !== currentNonce.toLowerCase()) {
      foundForeign = true;
    } else {
      return false;
    }
  }
  return foundForeign;
}

function repairUnescapedControlCharsInJsonStrings(rawJson = "") {
  let out = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < rawJson.length; i++) {
    const ch = rawJson[i];
    if (!inString) {
      if (ch === '"') inString = true;
      out += ch;
      continue;
    }
    if (escaped) {
      out += ch;
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      out += ch;
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = false;
      out += ch;
      continue;
    }
    const code = ch.charCodeAt(0);
    if (code < 0x20) {
      if (ch === "\n") out += "\\n";
      else if (ch === "\r") out += "\\r";
      else if (ch === "\t") out += "\\t";
      else out += `\\u${code.toString(16).padStart(4, "0")}`;
      continue;
    }
    out += ch;
  }
  return out;
}

function tryParseToolCallJsonBlock(rawBlock = "") {
  let jsonCandidate = String(rawBlock || "").trim();
  if (jsonCandidate.startsWith("```")) {
    jsonCandidate = jsonCandidate.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  }
  if (!jsonCandidate) return null;
  try {
    return JSON.parse(jsonCandidate);
  } catch {
    try {
      return JSON.parse(repairUnescapedControlCharsInJsonStrings(jsonCandidate));
    } catch {
      return null;
    }
  }
}

/**
 * Parses `<<<ASTRA_TOOL_CALLS[_<toolNonce>]>>> ... <<<ASTRA_TOOL_CALLS_END[_<toolNonce>]>>>`
 * inside extracted model output and strictly validates against declared client tools.
 * Never parses tool calls when `declaredTools` is empty or `toolChoice === "none"`.
 */
export function parseExtractedToolCalls(
  rawOutput,
  declaredTools = [],
  { toolNonce = "", toolChoice = "auto" } = {},
) {
  if (toolChoice === "none") return null;
  if (!Array.isArray(declaredTools) || declaredTools.length === 0) return null;

  const byQualified = new Map();
  const byBareName = new Map();
  for (const t of declaredTools) {
    if (!t || typeof t !== "object") continue;
    const bare = String(t.name || "").trim();
    if (!bare) continue;
    const ns = t.namespace ? String(t.namespace).trim() : "";
    const qualified = String(t.qualifiedName || (ns ? `${ns}.${bare}` : bare)).trim();
    byQualified.set(qualified.toLowerCase(), t);
    if (!byBareName.has(bare.toLowerCase())) {
      byBareName.set(bare.toLowerCase(), t);
    }
  }
  if (byQualified.size === 0) return null;

  const expectedOpen = makeToolCallsOpenMarker(toolNonce);
  const expectedClose = makeToolCallsCloseMarker(toolNonce);
  if (typeof rawOutput !== "string" || !rawOutput.includes(expectedOpen)) {
    return null;
  }

  const openEsc = escapeRegExp(expectedOpen);
  const closeEsc = escapeRegExp(expectedClose);
  const reGlobal = new RegExp(`${openEsc}\\s*([\\s\\S]*?)\\s*${closeEsc}`, "g");
  const matches = [...rawOutput.matchAll(reGlobal)];
  if (matches.length === 0) return null;

  const arr = [];
  for (const m of matches) {
    const parsed = tryParseToolCallJsonBlock(m[1]);
    if (Array.isArray(parsed)) {
      arr.push(...parsed);
    } else if (parsed && typeof parsed === "object") {
      arr.push(parsed);
    }
  }
  if (arr.length === 0) return null;

  const calls = [];
  for (const item of arr) {
    if (!item || typeof item !== "object") continue;
    const fnObj =
      item.function && typeof item.function === "object"
        ? item.function
        : item.custom && typeof item.custom === "object"
          ? item.custom
          : item;
    const rawName = String(fnObj.name || item.name || "").trim();
    if (!rawName) continue;
    const rawNs = String(fnObj.namespace || item.namespace || "").trim();

    let decl = null;
    if (rawNs) {
      decl =
        byQualified.get(`${rawNs}.${rawName}`.toLowerCase()) ||
        byQualified.get(rawName.toLowerCase()) ||
        null;
    } else {
      decl =
        byQualified.get(rawName.toLowerCase()) ||
        byBareName.get(rawName.toLowerCase()) ||
        null;
    }
    if (!decl) continue;

    const kind = decl.kind || "function";
    const resolvedName = String(decl.name).trim();
    const resolvedNs = decl.namespace ? String(decl.namespace).trim() : "";
    const callId = `call_${crypto.randomBytes(12).toString("hex")}`;

    if (kind === "custom") {
      let rawInput = "";
      if (typeof item.input === "string") {
        rawInput = item.input;
      } else if (typeof fnObj.input === "string") {
        rawInput = fnObj.input;
      } else if (typeof item.code === "string") {
        rawInput = item.code;
      } else if (typeof fnObj.arguments === "string") {
        rawInput = fnObj.arguments;
      } else if (fnObj.arguments && typeof fnObj.arguments === "object") {
        if (typeof fnObj.arguments.input === "string") rawInput = fnObj.arguments.input;
        else if (typeof fnObj.arguments.code === "string") rawInput = fnObj.arguments.code;
        else if (typeof fnObj.arguments.patch === "string") rawInput = fnObj.arguments.patch;
        else rawInput = JSON.stringify(fnObj.arguments);
      }
      calls.push({
        id: callId,
        kind: "custom",
        name: resolvedName,
        ...(resolvedNs ? { namespace: resolvedNs } : {}),
        input: rawInput,
        arguments: rawInput,
      });
      continue;
    }

    if (kind === "local_shell") {
      let rawAction = item.action ?? fnObj.arguments ?? {};
      if (typeof rawAction === "string") {
        try {
          rawAction = JSON.parse(rawAction);
        } catch {
          rawAction = { command: rawAction };
        }
      }
      const cmdList = Array.isArray(rawAction?.command)
        ? rawAction.command.map((x) => String(x))
        : typeof rawAction?.command === "string"
          ? [process.platform === "win32" ? "powershell.exe" : "sh", process.platform === "win32" ? "-Command" : "-c", rawAction.command]
          : [];
      const action = {
        type: "exec",
        command: cmdList,
        ...(rawAction?.working_directory ? { working_directory: String(rawAction.working_directory) } : {}),
        ...(typeof rawAction?.timeout_ms === "number" ? { timeout_ms: rawAction.timeout_ms } : {}),
      };
      calls.push({
        id: callId,
        kind: "local_shell",
        name: "local_shell",
        action,
        arguments: JSON.stringify(action),
      });
      continue;
    }

    let argsStr = "{}";
    if (typeof fnObj.arguments === "string") {
      argsStr = fnObj.arguments;
    } else if (fnObj.arguments !== undefined) {
      argsStr = JSON.stringify(fnObj.arguments);
    } else if (item.input !== undefined) {
      argsStr = typeof item.input === "string" ? item.input : JSON.stringify(item.input);
    }
    calls.push({
      id: callId,
      kind: "function",
      name: resolvedName,
      ...(resolvedNs ? { namespace: resolvedNs } : {}),
      arguments: argsStr,
    });
  }

  if (calls.length === 0) return null;
  const remainingText = rawOutput.replace(reGlobal, "").trim();
  return {
    toolCalls: calls,
    accompanyingText: remainingText || "",
  };
}

/**
 * Heuristic check for short Dot preliminary acknowledgements ("Got it, spawning subagent...",
 * "收到，正在啟動子代理...") so we know when to query Activity Topics or send a single recovery nudge
 * if rootThread goes idle before a tagged final payload appeared in the main room.
 *
 * Strictly start-anchored so ordinary short English answers ("The file has a lock on it.",
 * "It is working on Windows 11.", "I calculated it directly without launching a subagent: 437")
 * are NEVER misclassified as ACKs.
 */
export function isLikelyShortAckMessage(text, nonce = "") {
  if (typeof text !== "string") return true;
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (nonce && extractTaggedPayload(trimmed, nonce) !== null) return false;
  if (nonce && (trimmed.includes(makeBeginMarker(nonce)) || trimmed.includes(makeEndMarker(nonce)))) {
    // Mentions markers inline without valid multi-line block -> classic echo ACK!
    return true;
  }
  if (trimmed.length > 200) return false;
  const ackPatterns = [
    /^(收到|好的|明白|了解)[，,。!！\s]*$/,
    /^(收到|好的|明白|了解)[，,。!！\s]+(正在|已經|已经|我會|我会|我將|我将|馬上|马上|立刻|請稍候|请稍候|稍等)/,
    /^(正在|已經|已经)(為您|为你|幫你|帮你)?(啟動|启动|派發|派发|處理|处理|執行|执行|思考|呼叫|調用|调用).*(子代理|代理|任務|任务|中)/,
    /^(請稍候|请稍候|稍等一下|處理中|处理中)[，,。!！.\s…]*$/,
    /^(got it|on it|working on it|one moment|just a moment|hold on|hang tight)[,!.\s…]*$/i,
    /^(got it|on it|sure|okay|ok|alright|roger)[,!.\s—-]+(i['’]?m |i am |i will |i['’]?ll |let me )?(spawning|starting|launching|delegating|running|waiting for|working on)\b.*\b(subagent|agent|task|request|it)\b/i,
    /^(i['’]?m |i am )?(spawning|starting|launching|delegating to|waiting for)\b[^.!?\n]{0,90}\b(subagent|agent)\b/i,
  ];
  return ackPatterns.some((re) => re.test(trimmed));
}

/**
 * Extracts and strips `<ASTRA_PROGRESS_${taskNonce}>...</ASTRA_PROGRESS_${taskNonce}>` or
 * `<ASTRA_TRACE_${taskNonce}>...</ASTRA_TRACE_${taskNonce}>` from raw subagent output, returning `{ cleanText, steps }`.
 */
export function extractAstraThinkingTrace(rawText, taskNonce = "") {
  const str = String(rawText ?? "");
  if (!str) return { cleanText: "", steps: [] };

  let match = null;
  if (taskNonce) {
    const esc = escapeRegExp(String(taskNonce).trim());
    const reScoped = new RegExp(
      `[ \\t]*<(ASTRA_PROGRESS|ASTRA_TRACE)_${esc}>\\s*([\\s\\S]*?)\\s*<\\/\\1_${esc}>[ \\t]*(?:\\r?\\n)?`,
      "i",
    );
    match = reScoped.exec(str);
  }
  if (!match) {
    const reAny =
      /[ \t]*<(ASTRA_PROGRESS|ASTRA_TRACE)(?:_[0-9a-f]{6,32})?>\s*([\s\S]*?)\s*<\/\1(?:_[0-9a-f]{6,32})?>[ \t]*(?:\r?\n)?/i;
    match = reAny.exec(str);
  }
  if (!match) {
    return { cleanText: str, steps: [] };
  }

  const blockBody = match[2] || "";
  const steps = [];
  for (const rawLine of blockBody.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line === "```json" || line === "```") continue;
    let parsed = null;
    if (line.startsWith("{") && line.endsWith("}")) {
      try {
        parsed = JSON.parse(line);
      } catch {
        parsed = null;
      }
    }
    if (parsed && typeof parsed === "object") {
      steps.push({
        kind: String(parsed.kind || parsed.type || "think"),
        agent: String(parsed.agent || parsed.actor || ""),
        title: String(parsed.title || parsed.heading || parsed.step || ""),
        detail: String(parsed.detail || parsed.summary || parsed.body || ""),
        command: String(parsed.command || parsed.cmd || ""),
        file: String(parsed.file || parsed.path || ""),
      });
      continue;
    }

    const strippedBullet = line.replace(/^(?:[-*]|\d+[.)])\s+/, "").trim();
    if (!strippedBullet) continue;
    const tagMatch = /^\[([a-z0-9_-]+)\]\s*(.+)$/i.exec(strippedBullet);
    const kind = tagMatch ? tagMatch[1].toLowerCase() : "think";
    const rest = tagMatch ? tagMatch[2].trim() : strippedBullet;
    const splitIdx = rest.search(/\s+(?:—|--)\s+|[:：]\s+/);
    if (splitIdx > 0) {
      const title = rest.slice(0, splitIdx).trim();
      const detail = rest.slice(splitIdx).replace(/^(?:\s+(?:—|--)\s+|[:：]\s+)/, "").trim();
      steps.push({ kind, agent: "", title, detail });
    } else {
      steps.push({ kind, agent: "", title: rest, detail: "" });
    }
  }

  const before = str.slice(0, match.index);
  const after = str.slice(match.index + match[0].length);
  const cleanText = (before + after).replace(/^(?:[ \t]*\r?\n)+/, "").trimEnd();
  return { cleanText, steps };
}
