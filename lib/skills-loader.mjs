import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Parses YAML frontmatter (`--- ... ---`) from a `SKILL.md` file without external deps.
 */
export function parseSkillFrontmatter(rawText = "", fallbackName = "") {
  const normalized = String(rawText || "").replace(/\r\n/g, "\n");
  let name = String(fallbackName || "").trim();
  let description = "";

  if (normalized.startsWith("---\n")) {
    const endIdx = normalized.indexOf("\n---", 4);
    if (endIdx > 4) {
      const yamlBlock = normalized.slice(4, endIdx);
      const lines = yamlBlock.split("\n");
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const m = /^(name|description)\s*:\s*(.*)$/i.exec(line);
        if (!m) continue;
        const key = m[1].toLowerCase();
        let val = m[2].trim();

        // Support YAML multi-line block scalars (`>` or `|`)
        if (val === ">" || val === "|" || val === ">-" || val === "|-") {
          const collected = [];
          while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) {
            i++;
            collected.push(lines[i].trim());
          }
          val = collected.join(" ");
        } else if (
          (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
          (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
        ) {
          val = val.slice(1, -1);
        }

        if (key === "name" && val) name = val;
        if (key === "description" && val) description = val;
      }
    }
  }

  if (!description) {
    const body = normalized.startsWith("---\n") && normalized.indexOf("\n---", 4) > 4
      ? normalized.slice(normalized.indexOf("\n---", 4) + 4)
      : normalized;
    for (const rawLine of body.split("\n")) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith("#") || trimmed === "---") continue;
      description = trimmed.slice(0, 220);
      break;
    }
  }

  return {
    name: name || fallbackName || "unnamed-skill",
    description,
  };
}

function buildDefaultSkillRoots(workspaceDir = "") {
  const home = os.homedir();
  const roots = [];
  if (workspaceDir && typeof workspaceDir === "string") {
    const ws = path.resolve(workspaceDir);
    roots.push({ source: "workspace", dir: path.join(ws, ".codex", "skills") });
    roots.push({ source: "workspace", dir: path.join(ws, ".agents", "skills") });
  }
  roots.push({ source: "codex", dir: path.join(home, ".codex", "skills") });
  roots.push({ source: "agents", dir: path.join(home, ".agents", "skills") });
  roots.push({ source: "gemini", dir: path.join(home, ".gemini", "config", "skills") });
  return roots;
}

function normalizeRootsOption(skillDirs, workspaceDir) {
  if (Array.isArray(skillDirs)) {
    return skillDirs
      .filter(Boolean)
      .map((entry) =>
        typeof entry === "string"
          ? { source: "custom", dir: entry }
          : { source: String(entry.source || "custom"), dir: String(entry.dir || "") },
      )
      .filter((entry) => entry.dir);
  }
  return buildDefaultSkillRoots(workspaceDir);
}

/**
 * Built-in Codex Unlimit workbench skills that expose local Split-Pane & Built-in Browser control.
 */
export function getBuiltinWorkbenchSkills(serverBaseUrl = "http://127.0.0.1:8787") {
  const base = String(serverBaseUrl || "http://127.0.0.1:8787").replace(/\/+$/, "");
  const content = [
    "---",
    "name: codex-browser",
    "description: Control Codex Unlimit's built-in right split pane: open/preview URLs or local HTML files in the built-in browser, open workspace files, create pages, or inspect split-pane state.",
    "---",
    "",
    "# Built-in Right Split-Pane & Browser Skill (`codex-browser`)",
    "",
    "When the user asks you to preview an HTML animation, open a webpage, inspect a file visually, or show a page in Codex Unlimit's built-in browser / right split pane, send an HTTP POST JSON action to the local workbench API:",
    "",
    `- Endpoint: \`POST ${base}/api/pane/action\``,
    `- State query: \`GET ${base}/api/pane/state\``,
    "",
    "Supported JSON payloads:",
    `- Web search in the built-in live Edge browser tab: \`{"action":"search","query":"youtube"}\``,
    `- Open an external URL (rendered via live Chromium CDP viewport): \`{"action":"open_url","url":"https://youtube.com","title":"YouTube"}\``,
    `- Inspect live rendered text & links in the active browser tab: \`GET ${base}/api/browser/inspect?tabId=<tabId>\``,
    `- Preview a local HTML/SVG/file in the built-in browser tab (served cleanly on same origin without \`file://\` blocks): \`{"action":"open_url","url":"C:\\\\path\\\\to\\\\pelican.html","title":"Pelican Animation"}\``,
    `- Open a workspace file in the line-numbered code viewer + tree: \`{"action":"open_file","path":"C:\\\\path\\\\to\\\\file.ts"}\``,
    `- Open or update a scratchpad Page tab: \`{"action":"open_page","title":"Notes","content":"# Heading"}\``,
    `- Open Side Chat or Terminal tab: \`{"action":"open_side_chat"}\` or \`{"action":"open_terminal"}\``,
    `- Reload active browser tab: \`{"action":"reload"}\``,
    "",
    "Example PowerShell command on the local machine:",
    "```powershell",
    `Invoke-RestMethod -Method Post -Uri "${base}/api/pane/action" -ContentType "application/json" -Body (@{ action = "open_url"; url = "C:\\workspace\\demo.html"; title = "Demo Preview" } | ConvertTo-Json)`,
    "```",
    "",
    "Example Node one-liner:",
    "```bash",
    `node -e "fetch('${base}/api/pane/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'open_url',url:'C:\\\\workspace\\\\demo.html'})}).then(r=>r.json()).then(console.log)"`,
    "```",
  ].join("\n");

  return [
    {
      name: "codex-browser",
      description:
        "Control Codex Unlimit's built-in right split pane: open/preview URLs or local HTML files in the built-in browser, open files, or open pages.",
      source: "builtin",
      skillFile: "builtin://codex-browser",
      content,
      truncated: false,
    },
  ];
}

/**
 * Discovers installed local `SKILL.md` skills from Codex / Agents / Gemini / Workspace skill directories.
 * Ignores empty directories without a valid `SKILL.md` file and dot-prefixed internal directories.
 */
export function discoverLocalSkills({
  skillDirs = null,
  workspaceDir = "",
  includeBuiltin = false,
  serverBaseUrl = "http://127.0.0.1:8787",
} = {}) {
  const roots = normalizeRootsOption(skillDirs, workspaceDir);
  const byName = new Map();

  if (includeBuiltin) {
    for (const bi of getBuiltinWorkbenchSkills(serverBaseUrl)) {
      byName.set(bi.name.toLowerCase(), {
        name: bi.name,
        description: bi.description,
        source: bi.source,
        skillFile: bi.skillFile,
      });
    }
  }

  for (const root of roots) {
    const resolvedRoot = path.resolve(root.dir);
    let entries;
    try {
      const st = fs.statSync(resolvedRoot);
      if (!st.isDirectory()) continue;
      entries = fs.readdirSync(resolvedRoot, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const d of entries) {
      if (!d.isDirectory() || d.name.startsWith(".")) continue;
      const skillFile = path.join(resolvedRoot, d.name, "SKILL.md");
      let skillStat = null;
      try {
        skillStat = fs.statSync(skillFile);
      } catch {
        skillStat = null;
      }
      if (!skillStat || !skillStat.isFile()) continue;

      let raw = "";
      try {
        raw = fs.readFileSync(skillFile, "utf8");
      } catch {
        continue;
      }

      const parsed = parseSkillFrontmatter(raw, d.name);
      const key = parsed.name.toLowerCase();
      if (byName.has(key)) continue;

      byName.set(key, {
        name: parsed.name,
        description: parsed.description,
        source: root.source,
        skillFile,
      });
    }
  }

  return Array.from(byName.values()).sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );
}

/**
 * Reads full instructions of a named local skill strictly from discovered `SKILL.md` entries.
 */
export function readLocalSkill(
  skillName,
  {
    skillDirs = null,
    workspaceDir = "",
    maxChars = 16_000,
    includeBuiltin = false,
    serverBaseUrl = "http://127.0.0.1:8787",
  } = {},
) {
  const needle = String(skillName || "").trim().toLowerCase();
  if (!needle) return null;

  if (includeBuiltin) {
    const biMatch = getBuiltinWorkbenchSkills(serverBaseUrl).find(
      (b) => b.name.toLowerCase() === needle,
    );
    if (biMatch) return biMatch;
  }

  const skills = discoverLocalSkills({ skillDirs, workspaceDir, includeBuiltin: false });
  const match = skills.find((s) => s.name.toLowerCase() === needle);
  if (!match) return null;

  try {
    let raw = fs.readFileSync(match.skillFile, "utf8");
    let truncated = false;
    if (maxChars > 0 && raw.length > maxChars) {
      raw = `${raw.slice(0, maxChars)}\n...[truncated ${raw.length - maxChars} chars of SKILL.md]`;
      truncated = true;
    }
    return {
      ...match,
      content: raw,
      truncated,
    };
  } catch {
    return null;
  }
}

function unquoteTomlScalar(raw = "") {
  const s = String(raw || "").trim();
  if (
    (s.startsWith('"') && s.endsWith('"') && s.length >= 2) ||
    (s.startsWith("'") && s.endsWith("'") && s.length >= 2)
  ) {
    return s.slice(1, -1);
  }
  return s;
}

/**
 * Performs a strictly read-only parse of `[mcp_servers.<name>]` sections in `~/.codex/config.toml`.
 */
export function readConfiguredMcpServers(codexConfigPath) {
  if (!codexConfigPath) return [];
  let raw = "";
  try {
    if (!fs.existsSync(codexConfigPath)) return [];
    raw = fs.readFileSync(codexConfigPath, "utf8");
  } catch {
    return [];
  }

  const servers = new Map();
  let currentName = "";

  for (const rawLine of raw.replace(/\r\n/g, "\n").split("\n")) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;

    if (line.startsWith("[") && line.endsWith("]")) {
      const inner = line.slice(1, -1).trim();
      const mcpMatch = /^mcp_servers\.("[^"]+"|'[^']+'|[A-Za-z0-9_-]+)$/.exec(inner);
      if (mcpMatch) {
        currentName = unquoteTomlScalar(mcpMatch[1]);
        if (!servers.has(currentName)) {
          servers.set(currentName, {
            name: currentName,
            transport: "stdio",
            target: "",
            enabled: true,
          });
        }
      } else {
        currentName = "";
      }
      continue;
    }

    if (!currentName) continue;
    const kv = /^([A-Za-z0-9_]+)\s*=\s*(.+)$/.exec(line);
    if (!kv) continue;
    const key = kv[1].toLowerCase();
    const val = kv[2].trim();
    const rec = servers.get(currentName);

    if (key === "command") {
      rec.transport = "stdio";
      rec.target = unquoteTomlScalar(val);
    } else if (key === "url" || key === "http_url") {
      rec.transport = "http";
      rec.target = unquoteTomlScalar(val);
    } else if (key === "enabled") {
      rec.enabled = val.toLowerCase() !== "false";
    }
  }

  return Array.from(servers.values());
}
