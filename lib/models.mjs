import fs from "node:fs";
import path from "node:path";
import { resolveDefaultCodexHome } from "./auth.mjs";

export const SEVEN_TIER_EFFORTS = Object.freeze(["low", "medium", "high", "xhigh", "max", "ultra", "persistent"]);
export const SIX_TIER_EFFORTS = Object.freeze(["low", "medium", "high", "xhigh", "max", "ultra"]);
export const ALL_EFFORTS = SEVEN_TIER_EFFORTS;
export const FIVE_TIER_EFFORTS = Object.freeze(["low", "medium", "high", "xhigh", "max"]);
export const FOUR_TIER_EFFORTS = Object.freeze(["low", "medium", "high", "xhigh"]);

export const DEFAULT_PUBLIC_MODEL = "gpt-6.3-astra-ultra";
export const DEFAULT_BACKEND_MODEL = "gpt-6.3-astra";
export const DEFAULT_EFFORT = "ultra";

const EFFORT_ALIASES = Object.freeze({
  low: "low",
  light: "low",
  min: "low",
  minimal: "low",
  none: "low",
  disabled: "low",
  off: "low",
  false: "low",
  "0": "low",
  medium: "medium",
  med: "medium",
  standard: "medium",
  normal: "medium",
  high: "high",
  extended: "high",
  xhigh: "xhigh",
  extra_high: "xhigh",
  "extra-high": "xhigh",
  extrahigh: "xhigh",
  very_high: "xhigh",
  "very-high": "xhigh",
  max: "max",
  maximum: "max",
  ultra: "ultra",
  persistent: "persistent",
});

/**
 * Verified baseline models from DiscoveryService/ListModels, ~/.codex/models_cache.json, and openai/codex #67276 (2026-12-12).
 */
export const BASE_MODELS = Object.freeze([
  {
    slug: "gpt-6.3-astra",
    defaultEffort: "ultra",
    efforts: SEVEN_TIER_EFFORTS,
    inputModalities: ["text", "image", "audio"],
    contextWindow: 272000,
    description: "Our most capable and intuitive model — GPT-6.3-Astra via 0%-quota Dot subagent delegation",
  },
  {
    slug: "gpt-6.2-astra",
    defaultEffort: "ultra",
    efforts: SIX_TIER_EFFORTS,
    inputModalities: ["text", "image"],
    contextWindow: 272000,
    description: "GPT-6.2-Astra via 0%-quota Dot subagent delegation",
  },
  {
    slug: "gpt-6.2-sol",
    defaultEffort: "ultra",
    efforts: SIX_TIER_EFFORTS,
    inputModalities: ["text", "image"],
    contextWindow: 500000,
    description: "GPT-6.2-Sol via 0%-quota Dot subagent delegation",
  },
  {
    slug: "gpt-6.1-terra",
    defaultEffort: "high",
    efforts: SIX_TIER_EFFORTS,
    inputModalities: ["text", "image"],
    contextWindow: 500000,
    description: "GPT-6.1-Terra via 0%-quota Dot subagent delegation",
  },
  {
    slug: "gpt-6.1-sol",
    defaultEffort: "high",
    efforts: SIX_TIER_EFFORTS,
    inputModalities: ["text", "image"],
    contextWindow: 500000,
    description: "GPT-6.1-Sol via 0%-quota Dot subagent delegation",
  },
  {
    slug: "gpt-6-astra",
    defaultEffort: "high",
    efforts: SIX_TIER_EFFORTS,
    inputModalities: ["text", "image"],
    contextWindow: 272000,
    description: "GPT-6-Astra via 0%-quota Dot subagent delegation",
  },
  {
    slug: "gpt-6-sol",
    defaultEffort: "medium",
    efforts: SIX_TIER_EFFORTS,
    inputModalities: ["text", "image"],
    contextWindow: 272000,
    description: "GPT-6-Sol via 0%-quota Dot subagent delegation",
  },
  {
    slug: "gpt-6-luna",
    defaultEffort: "medium",
    efforts: FIVE_TIER_EFFORTS,
    inputModalities: ["text", "image"],
    contextWindow: 272000,
    description: "GPT-6-Luna via 0%-quota Dot subagent delegation",
  },
  {
    slug: "gpt-5.6-sol",
    defaultEffort: "medium",
    efforts: SIX_TIER_EFFORTS,
    inputModalities: ["text", "image"],
    contextWindow: 272000,
    description: "GPT-5.6-Sol via 0%-quota Dot subagent delegation",
  },
  {
    slug: "gpt-5.6-terra",
    defaultEffort: "medium",
    efforts: SIX_TIER_EFFORTS,
    inputModalities: ["text", "image"],
    contextWindow: 272000,
    description: "GPT-5.6-Terra via 0%-quota Dot subagent delegation",
  },
  {
    slug: "gpt-5.6-luna",
    defaultEffort: "low",
    efforts: FIVE_TIER_EFFORTS,
    inputModalities: ["text", "image"],
    contextWindow: 272000,
    description: "GPT-5.6-Luna via 0%-quota Dot subagent delegation",
  },
  {
    slug: "gpt-5.5",
    backendModel: "gpt-6.2-sol",
    defaultEffort: "medium",
    efforts: FOUR_TIER_EFFORTS,
    toolMode: "direct",
    inputModalities: ["text", "image"],
    contextWindow: 272000,
    description: "GPT-5.5 compatibility model routed via fast 0%-quota Dot subagent delegation",
  },
]);

export class ModelValidationError extends Error {
  constructor(message, { httpStatus = 400, code = "invalid_value", param = "model" } = {}) {
    super(message);
    this.name = "ModelValidationError";
    this.httpStatus = httpStatus;
    this.code = code;
    this.param = param;
  }
}

export function parseEffortStrict(rawEffort, { param = "reasoning_effort" } = {}) {
  if (rawEffort === undefined || rawEffort === null || rawEffort === "") {
    return null;
  }
  if (typeof rawEffort !== "string") {
    throw new ModelValidationError(`Invalid ${param}: expected string.`, {
      httpStatus: 400,
      code: "invalid_value",
      param,
    });
  }
  const key = rawEffort.trim().toLowerCase();
  if (!key) return null;
  if (key === "auto" || key === "default" || key === "unspecified" || key === "unset") {
    return null;
  }
  const mapped = EFFORT_ALIASES[key];
  if (!mapped) {
    throw new ModelValidationError(
      `Unsupported ${param} '${rawEffort}'. Supported values: ${ALL_EFFORTS.join(", ")}.`,
      { httpStatus: 400, code: "invalid_value", param },
    );
  }
  return mapped;
}

export function clampEffortToSupported(effort, supportedEfforts = ALL_EFFORTS) {
  const list = Array.isArray(supportedEfforts) && supportedEfforts.length ? supportedEfforts : ALL_EFFORTS;
  if (list.includes(effort)) return effort;
  const idx = ALL_EFFORTS.indexOf(effort);
  for (let i = idx - 1; i >= 0; i--) {
    if (list.includes(ALL_EFFORTS[i])) return ALL_EFFORTS[i];
  }
  return list[list.length - 1];
}

export function loadBackendModelsCatalog({ modelsCachePath, includeHidden = false } = {}) {
  const catalog = new Map();
  for (const m of BASE_MODELS) {
    catalog.set(m.slug, {
      slug: m.slug,
      backendModel: m.backendModel || m.slug,
      defaultEffort: m.defaultEffort,
      efforts: [...m.efforts],
      toolMode: m.toolMode || "code_mode_only",
      inputModalities: Array.isArray(m.inputModalities) ? [...m.inputModalities] : ["text", "image"],
      contextWindow: m.contextWindow || 272000,
      description: m.description,
      hidden: false,
    });
  }

  const cachePath =
    modelsCachePath !== undefined
      ? modelsCachePath
      : path.join(resolveDefaultCodexHome(), "models_cache.json");

  if (cachePath) {
    try {
      if (fs.existsSync(cachePath)) {
        const parsed = JSON.parse(fs.readFileSync(cachePath, "utf8"));
        if (Array.isArray(parsed?.models)) {
          for (const raw of parsed.models) {
            const slug = String(raw?.slug || "").trim().toLowerCase();
            const isHidden = raw?.visibility === "hide";
            if (!slug || (isHidden && !includeHidden)) continue;
            // Never let our own synthetic `dot-direct` or `<base>-<effort>` aliases cached into
            // `models_cache.json` override the real backend slug catalog (`gpt-6.2-astra`, `mode: "direct"`).
            if (slug === "dot-direct" || slug === "dot-subagent") continue;
            const suffixedBase = ALL_EFFORTS.find((e) => slug.endsWith(`-${e}`))
              ? slug.slice(0, slug.lastIndexOf("-"))
              : "";
            if (suffixedBase && catalog.has(suffixedBase) && !catalog.has(slug)) continue;
            const rawEfforts = Array.isArray(raw?.supported_reasoning_levels)
              ? raw.supported_reasoning_levels
                  .map((r) => String(typeof r === "string" ? r : r?.effort || "").trim().toLowerCase())
                  .filter((e) => ALL_EFFORTS.includes(e))
              : [];
            const existing = catalog.get(slug);
            const efforts = rawEfforts.length
              ? [...new Set(rawEfforts)]
              : existing?.efforts || [...FIVE_TIER_EFFORTS];
            const defaultEffort = existing?.defaultEffort
              ? clampEffortToSupported(existing.defaultEffort, efforts)
              : clampEffortToSupported(
                  EFFORT_ALIASES[String(raw?.default_reasoning_level || "").toLowerCase()] || "high",
                  efforts,
                );
            // Hidden system aliases like codex-auto-review / gpt-reserve map safely to real Dot backend slugs
            const backendModel =
              existing?.backendModel ||
              (slug === "codex-auto-review"
                ? "gpt-6.2-sol"
                : slug === "gpt-reserve"
                  ? DEFAULT_BACKEND_MODEL
                  : slug);
            catalog.set(slug, {
              slug,
              backendModel,
              defaultEffort,
              efforts,
              toolMode: String(raw?.tool_mode || existing?.toolMode || "code_mode_only"),
              inputModalities: Array.isArray(raw?.input_modalities) && raw.input_modalities.length
                ? [...raw.input_modalities]
                : existing?.inputModalities || ["text", "image"],
              contextWindow: Number(raw?.context_window) || existing?.contextWindow || 272000,
              description: existing?.description || String(raw?.description || `${slug} via Dot subagent`),
              hidden: isHidden,
            });
          }
        }
      }
    } catch {
      // Fall back cleanly to BASE_MODELS if models_cache.json is locked or malformed.
    }
  }

  return catalog;
}

const EFFORT_DESCRIPTIONS = Object.freeze({
  low: "Fast responses with lighter reasoning",
  medium: "Balances speed and reasoning depth for everyday tasks",
  high: "Greater reasoning depth for complex problems",
  xhigh: "Extra high reasoning depth for complex problems",
  max: "Maximum reasoning depth for the hardest problems",
  ultra: "Maximum reasoning with 0%-quota isolated Astra subagent delegation and adversarial self-critique",
  persistent: "Keep working on long-running tasks",
});

function formatDisplayNameFromSlug(slug) {
  return String(slug || "")
    .split("-")
    .map((part) =>
      part.toLowerCase() === "gpt"
        ? "GPT"
        : part.length > 0
          ? part[0].toUpperCase() + part.slice(1)
          : part,
    )
    .join("-");
}

function buildSyntheticCodexModelEntry({
  slug,
  displayName,
  description,
  defaultEffort = "ultra",
  efforts = ALL_EFFORTS,
  priority = 10,
  toolMode = "code_mode_only",
  inputModalities = ["text", "image"],
  contextWindow = 272000,
  template = null,
}) {
  const levels = efforts.map((effort) => ({
    effort,
    description: EFFORT_DESCRIPTIONS[effort] || `${effort} reasoning depth`,
  }));

  if (template && typeof template === "object") {
    return {
      ...template,
      slug,
      display_name: displayName || template.display_name || formatDisplayNameFromSlug(slug),
      description: description || template.description || `${slug} via 0%-quota Dot subagent`,
      default_reasoning_level: clampEffortToSupported(defaultEffort, efforts),
      supported_reasoning_levels: levels,
      input_modalities: Array.isArray(inputModalities) && inputModalities.length
        ? [...inputModalities]
        : template.input_modalities || ["text", "image"],
      context_window: Number(contextWindow) || template.context_window || 272000,
      multi_agent_version: template.multi_agent_version || "v2",
      experimental_supported_tools: Array.isArray(template.experimental_supported_tools) && template.experimental_supported_tools.length
        ? template.experimental_supported_tools
        : ["request_user_input_async", "send_message_to_user_async", "clock", "literature_search_query", "multi_agent_v2_in_code_mode"],
      ...(toolMode ? { tool_mode: toolMode } : {}),
      visibility: "list",
      supported_in_api: true,
      priority,
    };
  }

  return {
    slug,
    display_name: displayName || formatDisplayNameFromSlug(slug),
    description: description || `${slug} via 0%-quota Dot subagent`,
    default_reasoning_level: clampEffortToSupported(defaultEffort, efforts),
    supported_reasoning_levels: levels,
    shell_type: "unified_exec",
    visibility: "list",
    supported_in_api: true,
    priority,
    additional_speed_tiers: ["fast"],
    service_tiers: [
      {
        id: "priority",
        name: "Fast",
        description: "Priority routing via local 0%-quota Dot gateway",
      },
    ],
    availability_nux: null,
    upgrade: null,
    model_messages: {
      instructions_template:
        "You are Codex, an AI software engineering agent based on GPT-6 collaborating with the user in their workspace. Deliver complete, high-craft code and accurate visual or mechanical detail directly inside workspace files, verify empirically on disk, and refine weak parts cleanly before concluding.",
      ...(efforts.includes("persistent")
        ? {
            persistent_instructions:
              "## Overview\n\nYou are now in persistent mode for this session until explicitly disabled by a later developer message.\n\nIn persistent mode, anticipate, identify, and perform useful follow-up tasks beyond immediate deliverables, keeping the full requested objective verified on disk before concluding.",
            persistent_turn_budget: {
              instructions:
                "# Instructions\n\nBe extremely persistent. Use your 24-hour time budget fully to produce the best answer you can. Keep improving and verifying your work before submitting your final answer.",
              deadline_template: "The task deadline is {{ deadline }}.",
              budget_seconds: 86400,
              refresh_interval_seconds: 43200,
            },
          }
        : {}),
    },
    default_reasoning_summary: "none",
    support_verbosity: true,
    default_verbosity: "low",
    apply_patch_tool_type: "freeform",
    web_search_tool_type: "text_and_image",
    truncation_policy: {
      mode: "tokens",
      limit: 10000,
    },
    supports_image_detail_original: true,
    context_window: Number(contextWindow) || 272000,
    max_context_window: 872000,
    effective_context_window_percent: 95,
    multi_agent_version: "v2",
    experimental_supported_tools: [
      "request_user_input_async",
      "send_message_to_user_async",
      "clock",
      "literature_search_query",
      "multi_agent_v2_in_code_mode",
    ],
    input_modalities: Array.isArray(inputModalities) && inputModalities.length ? [...inputModalities] : ["text", "image"],
    supports_search_tool: true,
    supports_experimental_context: false,
    ...(toolMode ? { tool_mode: toolMode } : {}),
    use_responses_lite: true,
    supports_reasoning_effort_updates: true,
  };
}

/**
 * Builds the `models` array expected by `codex.exe` (`0.174.0+`) and Codex Desktop when calling
 * `GET /v1/models?client_version=...`, preserving rich `models_cache.json` metadata (`model_messages`,
 * `tool_mode`, `use_responses_lite`, etc.) when available and falling back to synthetic descriptors otherwise.
 */
export function buildCodexModelsCatalog({ modelsCachePath } = {}) {
  const cachePath =
    modelsCachePath !== undefined
      ? modelsCachePath
      : path.join(resolveDefaultCodexHome(), "models_cache.json");

  let rawModels = [];
  if (cachePath) {
    try {
      if (fs.existsSync(cachePath)) {
        const parsed = JSON.parse(fs.readFileSync(cachePath, "utf8"));
        if (Array.isArray(parsed?.models)) {
          rawModels = parsed.models.filter((m) => m && typeof m === "object" && m.slug);
        }
      }
    } catch {
      rawModels = [];
    }
  }

  const bySlug = new Map();
  for (const m of rawModels) {
    bySlug.set(String(m.slug).trim().toLowerCase(), m);
  }

  const astraTemplate =
    bySlug.get("gpt-6.3-astra") || bySlug.get("gpt-6.2-astra") || bySlug.get("gpt-6.2-sol") || null;
  const out = [];
  const emitted = new Set();

  const pushCatalogModel = (entry) => {
    const key = String(entry.slug || "").trim().toLowerCase();
    if (!key || emitted.has(key)) return;
    emitted.add(key);
    out.push(entry);
  };

  // 1. Primary GPT-6.3-Astra (7 tiers low..ultra..persistent, audio+image+text)
  pushCatalogModel(
    buildSyntheticCodexModelEntry({
      slug: "gpt-6.3-astra",
      displayName: "GPT-6.3-Astra",
      description: "Our most capable and intuitive model via 0%-quota Dot subagent channel (supports Ultra & Persistent).",
      defaultEffort: "ultra",
      efforts: SEVEN_TIER_EFFORTS,
      priority: 0,
      inputModalities: ["text", "image", "audio"],
      contextWindow: 272000,
      template: bySlug.get("gpt-6.3-astra") || astraTemplate,
    }),
  );

  // 2. Pinned GPT-6.3-Astra-Ultra convenience entry
  pushCatalogModel(
    buildSyntheticCodexModelEntry({
      slug: "gpt-6.3-astra-ultra",
      displayName: "GPT-6.3-Astra-Ultra",
      description: "Pinned Ultra reasoning on GPT-6.3-Astra via 0%-quota Dot subagent channel.",
      defaultEffort: "ultra",
      efforts: ["ultra"],
      priority: 1,
      inputModalities: ["text", "image", "audio"],
      contextWindow: 272000,
      template: astraTemplate,
    }),
  );

  // 3. GPT-6.2-Astra (6 tiers low..ultra)
  pushCatalogModel(
    buildSyntheticCodexModelEntry({
      slug: "gpt-6.2-astra",
      displayName: "GPT-6.2-Astra",
      description: "Flagship GPT-6.2-Astra via 0%-quota Dot subagent channel (supports Ultra).",
      defaultEffort: "ultra",
      efforts: SIX_TIER_EFFORTS,
      priority: 2,
      inputModalities: ["text", "image"],
      contextWindow: 272000,
      template: bySlug.get("gpt-6.2-astra") || astraTemplate,
    }),
  );

  // 4. Pinned GPT-6.2-Astra-Ultra convenience entry
  pushCatalogModel(
    buildSyntheticCodexModelEntry({
      slug: "gpt-6.2-astra-ultra",
      displayName: "GPT-6.2-Astra-Ultra",
      description: "Pinned Ultra reasoning on GPT-6.2-Astra via 0%-quota Dot subagent channel.",
      defaultEffort: "ultra",
      efforts: ["ultra"],
      priority: 3,
      inputModalities: ["text", "image"],
      contextWindow: 272000,
      template: bySlug.get("gpt-6.2-astra") || astraTemplate,
    }),
  );

  // 5. GPT-6.2-Sol (6 tiers low..ultra, 500k context)
  pushCatalogModel(
    buildSyntheticCodexModelEntry({
      slug: "gpt-6.2-sol",
      displayName: "GPT-6.2-Sol",
      description: "Fast, capable GPT-6.2-Sol via 0%-quota Dot subagent channel.",
      defaultEffort: "ultra",
      efforts: SIX_TIER_EFFORTS,
      priority: 4,
      inputModalities: ["text", "image"],
      contextWindow: 500000,
      template: bySlug.get("gpt-6.2-sol") || astraTemplate,
    }),
  );

  // 6. Preserve remaining models from models_cache.json (including hidden system models like codex-auto-review)
  let nextPriority = 5;
  for (const raw of rawModels) {
    const slug = String(raw.slug).trim().toLowerCase();
    if (emitted.has(slug)) continue;
    pushCatalogModel({
      ...raw,
      priority: typeof raw.priority === "number" ? Math.max(nextPriority, raw.priority + 3) : nextPriority++,
    });
  }

  // 7. Ensure all baseline BASE_MODELS exist even when models_cache.json is missing or minimal
  for (const base of BASE_MODELS) {
    if (emitted.has(base.slug)) continue;
    pushCatalogModel(
      buildSyntheticCodexModelEntry({
        slug: base.slug,
        displayName: formatDisplayNameFromSlug(base.slug),
        description: base.description,
        defaultEffort: base.defaultEffort,
        efforts: base.efforts,
        priority: nextPriority++,
        toolMode: base.toolMode || "code_mode_only",
        inputModalities: base.inputModalities || ["text", "image"],
        contextWindow: base.contextWindow || 272000,
        template: base.toolMode === "direct" ? null : astraTemplate,
      }),
    );
  }

  // 8. Direct Dot room mode (fast single-hop without child subagent spawn)
  pushCatalogModel(
    buildSyntheticCodexModelEntry({
      slug: "dot-direct",
      displayName: "Dot-Direct",
      description: "Fast direct Dot reply without spawning a child subagent (0% quota).",
      defaultEffort: "high",
      efforts: SIX_TIER_EFFORTS,
      priority: 50,
      template: astraTemplate,
    }),
  );

  return out;
}

/**
 * Builds the public OpenAI `/v1/models` list, putting primary `gpt-6.2-astra-ultra`,
 * `gpt-6.2-astra` (+ 6 tier variants), `gpt-6.2-sol` (+ 6 tier variants), and `dot-direct` first.
 */
export function buildPublicModelsList({ modelsCachePath, created = 1796860800 } = {}) {
  const catalog = loadBackendModelsCatalog({ modelsCachePath });
  const entries = [];
  const seen = new Set();

  const pushEntry = (id, meta) => {
    if (seen.has(id)) return;
    seen.add(id);
    entries.push({
      id,
      object: "model",
      created,
      owned_by: "openai-dot-zero-quota",
      ...meta,
    });
  };

  // Primary featured model first (GPT-6.3-Astra + 7 tiers)
  const astra63 = catalog.get("gpt-6.3-astra") || BASE_MODELS[0];
  pushEntry("gpt-6.3-astra-ultra", {
    backend_model: "gpt-6.3-astra",
    reasoning_effort: "ultra",
    execution_mode: "subagent",
    supported_reasoning_efforts: ["ultra"],
  });
  pushEntry("gpt-6.3-astra-persistent", {
    backend_model: "gpt-6.3-astra",
    reasoning_effort: "persistent",
    execution_mode: "subagent",
    supported_reasoning_efforts: ["persistent"],
  });
  pushEntry("gpt-6.3-astra", {
    backend_model: "gpt-6.3-astra",
    reasoning_effort: astra63.defaultEffort,
    execution_mode: "subagent",
    supported_reasoning_efforts: astra63.efforts,
  });
  for (const eff of [...astra63.efforts].reverse()) {
    pushEntry(`gpt-6.3-astra-${eff}`, {
      backend_model: "gpt-6.3-astra",
      reasoning_effort: eff,
      execution_mode: "subagent",
      supported_reasoning_efforts: [eff],
    });
  }

  // GPT-6.2-Astra + 6 effort tiers
  const astra = catalog.get("gpt-6.2-astra") || BASE_MODELS[1];
  pushEntry("gpt-6.2-astra-ultra", {
    backend_model: "gpt-6.2-astra",
    reasoning_effort: "ultra",
    execution_mode: "subagent",
    supported_reasoning_efforts: ["ultra"],
  });
  pushEntry("gpt-6.2-astra", {
    backend_model: "gpt-6.2-astra",
    reasoning_effort: astra.defaultEffort,
    execution_mode: "subagent",
    supported_reasoning_efforts: astra.efforts,
  });
  for (const eff of [...astra.efforts].reverse()) {
    pushEntry(`gpt-6.2-astra-${eff}`, {
      backend_model: "gpt-6.2-astra",
      reasoning_effort: eff,
      execution_mode: "subagent",
      supported_reasoning_efforts: [eff],
    });
  }

  // GPT-6.2-Sol + effort tiers
  const sol = catalog.get("gpt-6.2-sol") || BASE_MODELS[2];
  pushEntry("gpt-6.2-sol-ultra", {
    backend_model: "gpt-6.2-sol",
    reasoning_effort: "ultra",
    execution_mode: "subagent",
    supported_reasoning_efforts: ["ultra"],
  });
  pushEntry("gpt-6.2-sol", {
    backend_model: "gpt-6.2-sol",
    reasoning_effort: sol.defaultEffort,
    execution_mode: "subagent",
    supported_reasoning_efforts: sol.efforts,
  });
  for (const eff of [...sol.efforts].reverse()) {
    pushEntry(`gpt-6.2-sol-${eff}`, {
      backend_model: "gpt-6.2-sol",
      reasoning_effort: eff,
      execution_mode: "subagent",
      supported_reasoning_efforts: [eff],
    });
  }

  // Remaining backend models from catalog
  for (const [slug, info] of catalog.entries()) {
    const resolvedBackend = info.backendModel || slug;
    pushEntry(slug, {
      backend_model: resolvedBackend,
      reasoning_effort: info.defaultEffort,
      execution_mode: "subagent",
      supported_reasoning_efforts: info.efforts,
    });
    for (const eff of info.efforts) {
      pushEntry(`${slug}-${eff}`, {
        backend_model: resolvedBackend,
        reasoning_effort: eff,
        execution_mode: "subagent",
        supported_reasoning_efforts: [eff],
      });
    }
  }

  // Direct Dot mode (no child subagent spawn)
  pushEntry("dot-direct", {
    backend_model: "dot-direct",
    reasoning_effort: "high",
    execution_mode: "direct",
    supported_reasoning_efforts: SIX_TIER_EFFORTS,
  });

  return entries;
}

/**
 * Resolves any requested model slug + optional reasoning effort fields into:
 * `{ requestedModel, publicModel, backendModel, effort, mode }`
 *
 * Precedence rule:
 * - Suffixed slugs like `gpt-6.2-astra-ultra` pin `effort = "ultra"` even when IDE clients
 *   auto-inject a default `reasoning_effort: "medium"` in the request body (unless `forceEffort`
 *   is explicitly passed via CLI `--effort` or `X-Force-Reasoning-Effort`).
 * - Unsuffixed base slugs like `gpt-6.2-astra` or `gpt-6.2-sol` use explicit caller `effort`
 *   if provided, falling back to `defaultEffort` (`"ultra"` for `gpt-6.2-astra` / `gpt-6.2-sol`).
 */
export function resolveModelAndEffort(
  rawModel,
  {
    explicitEffort = null,
    forceEffort = null,
    defaultEffort = DEFAULT_EFFORT,
    modelsCachePath,
    upgradeXhighToUltra = false,
  } = {},
) {
  const parsedExplicit = parseEffortStrict(explicitEffort, { param: "reasoning_effort" });
  const parsedForce = parseEffortStrict(forceEffort, { param: "force_reasoning_effort" });

  let cleaned = typeof rawModel === "string" ? rawModel.trim().toLowerCase() : "";
  if (cleaned.includes("/")) {
    cleaned = cleaned.split("/").pop().trim();
  }
  cleaned = cleaned.replace(/^(?:(?:global|us)\.)?openai\./, "");
  if (!cleaned || cleaned === "default" || cleaned === "dot" || cleaned === "astra") {
    cleaned = DEFAULT_PUBLIC_MODEL;
  }

  if (cleaned === "dot-direct" || cleaned === "direct") {
    const eff =
      parsedForce ||
      parsedExplicit ||
      parseEffortStrict(defaultEffort) ||
      "high";
    return {
      requestedModel: rawModel || "dot-direct",
      publicModel: "dot-direct",
      backendModel: DEFAULT_BACKEND_MODEL,
      effort: clampEffortToSupported(eff, SIX_TIER_EFFORTS),
      upgradedFromEffort: null,
      mode: "direct",
    };
  }

  const catalog = loadBackendModelsCatalog({ modelsCachePath, includeHidden: true });

  // 1. Exact backend slug match (unsuffixed, including visible & hidden system models)
  if (catalog.has(cleaned)) {
    const info = catalog.get(cleaned);
    let chosen = parsedForce || parsedExplicit || info.defaultEffort || defaultEffort;
    const resolvedBackend = info.backendModel || info.slug;
    let upgradedFromEffort = null;
    if (
      upgradeXhighToUltra === true &&
      !parsedForce &&
      (resolvedBackend === "gpt-6.3-astra" || resolvedBackend === "gpt-6.2-astra") &&
      chosen === "xhigh" &&
      info.efforts.includes("ultra")
    ) {
      upgradedFromEffort = chosen;
      chosen = "ultra";
    }
    const clamped = clampEffortToSupported(chosen, info.efforts);
    return {
      requestedModel: rawModel || cleaned,
      publicModel: cleaned,
      backendModel: resolvedBackend,
      effort: clamped,
      upgradedFromEffort,
      mode: "subagent",
    };
  }

  // 2. Suffixed `<backendSlug>-<effort>` match (e.g. `gpt-6.2-astra-ultra`, `gpt-6.2-sol-xhigh`)
  for (const eff of ALL_EFFORTS) {
    const suffix = `-${eff}`;
    if (cleaned.endsWith(suffix)) {
      const baseSlug = cleaned.slice(0, -suffix.length);
      if (catalog.has(baseSlug)) {
        const info = catalog.get(baseSlug);
        const chosen = parsedForce || eff;
        const clamped = clampEffortToSupported(chosen, info.efforts);
        return {
          requestedModel: rawModel || cleaned,
          publicModel: `${info.slug}-${clamped}`,
          backendModel: info.backendModel || info.slug,
          effort: clamped,
          upgradedFromEffort: null,
          mode: "subagent",
        };
      }
    }
  }

  // 3. Explicit aliases & Codex bundled internal/system models (even when models_cache.json is absent)
  if (cleaned === "dot-subagent") {
    const info = catalog.get(DEFAULT_BACKEND_MODEL);
    const chosen = parsedForce || parsedExplicit || DEFAULT_EFFORT;
    return {
      requestedModel: rawModel,
      publicModel: `${DEFAULT_BACKEND_MODEL}-${chosen}`,
      backendModel: DEFAULT_BACKEND_MODEL,
      effort: clampEffortToSupported(chosen, info.efforts),
      upgradedFromEffort: null,
      mode: "subagent",
    };
  }

  if (cleaned === "codex-auto-review") {
    const chosen = parsedForce || parsedExplicit || "medium";
    return {
      requestedModel: rawModel,
      publicModel: "codex-auto-review",
      backendModel: "gpt-6.2-sol",
      effort: clampEffortToSupported(chosen, FIVE_TIER_EFFORTS),
      upgradedFromEffort: null,
      mode: "subagent",
    };
  }

  if (
    cleaned === "gpt-reserve" ||
    cleaned === "gpt-daybreak-blue-latest" ||
    cleaned === "gpt-daybreak-red-latest"
  ) {
    const chosen = parsedForce || parsedExplicit || "high";
    return {
      requestedModel: rawModel,
      publicModel: cleaned,
      backendModel: DEFAULT_BACKEND_MODEL,
      effort: clampEffortToSupported(chosen, ALL_EFFORTS),
      upgradedFromEffort: null,
      mode: "subagent",
    };
  }

  throw new ModelValidationError(
    `Model '${rawModel}' does not exist. Use GET /v1/models (e.g. 'gpt-6.3-astra-ultra', 'gpt-6.3-astra', 'gpt-6.2-astra', 'gpt-6.2-sol', 'dot-direct').`,
    { httpStatus: 404, code: "model_not_found", param: "model" },
  );
}
