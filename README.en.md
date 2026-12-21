<h1><img src="assets/codex.png" width="48" height="48" align="absmiddle" alt=""> codex-unlimit</h1>

[![CI](https://github.com/infycat/codex-unlimit/actions/workflows/ci.yml/badge.svg)](https://github.com/infycat/codex-unlimit/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE) [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-brightgreen.svg)](https://nodejs.org/) [![Release](https://img.shields.io/github/v/release/infycat/codex-unlimit)](https://github.com/infycat/codex-unlimit/releases)

[繁體中文](README.md) · [简体中文](README.zh-CN.md) · **English**

> [!WARNING]
> **Disclaimer (read first)**: This is an unofficial community tool, unrelated to OpenAI and not endorsed by OpenAI. Using it may violate the OpenAI / ChatGPT / Codex terms of service and may lead to account restrictions, quota adjustments, or bans; upstream interfaces may change or stop working at any time, and the 0% quota consumption figure is a measured result for a specific time and account, with no guarantee it will remain valid. This tool reads the access credentials in your local `~/.codex/auth.json` and starts an API server locally — do not expose it to the internet and do not share your credentials; use at your own risk. The author is not responsible for any account, data, or financial loss.

> [!IMPORTANT]
> **Dot entitlement (read before use)**: ChatGPT's **Dot feature is only available to Plus-tier or higher subscribers** (e.g. Plus, Pro). Free and Go (below Plus) accounts **cannot use Dot**, and therefore cannot use this tool's Dot features. Make sure your ChatGPT account is on **Plus or above** with Dot enabled before using this tool.
>
> | Plan | Monthly price | Dot supported | Notes |
> | --- | --- | --- | --- |
> | Free | US$0 | No | Not yet available |
> | ChatGPT Go | US$8 | No | Only raises message, upload, and image limits; no Dot |
> | ChatGPT Plus | US$20 | Yes | Lowest personal tier; included in the plan (phased rollout) |
> | ChatGPT Pro | US$100+ | Yes | Included in the plan, with higher limits and flagship models |

**Zero-Tunnel, 0%-Codex-Quota Local OpenAI API Gateway (`http://127.0.0.1:8787`), Native Codex Desktop Bridge (`0.174+` / `0.177+`), and Codex Web Workbench for OpenAI Dot (`GPT-6.3 Astra` / `Ultra` / `Persistent` & `2x–7x` Parallel Subagents).**

> **Overview**: No relay, no third-party servers, measured **0% consumption of both the 5-hour and 7-day Codex quotas**. Full compatibility with official Codex Desktop (including `0.177+` Persistent mode, `xhigh -> ultra` auto-upgrade, auto-reconnect on disconnect, and Local Computer auto-reattach), a local web workbench modelled 1:1 on the native design (1×–7× parallel subagents, live thinking trace, built-in Chromium CDP split browser, file preview, `/` slash skills, and a 7-step debug-and-refactor workflow), a zero-dependency CLI, and a silent Windows boot auto-start daemon.

![Codex Unlimit Web Workbench](assets/workbench.png)

Zero `npm install` runtime dependencies — **100% Node.js (`>= 22.0.0`) standard library**.

---

## Architecture & Why It Deducts `0%` of Your 5h / 7d Codex Quota

Live measurements verified against `DiscoveryService/ReadAccountRateLimits` (`primary.usedPercent` = 5-hour window, `secondary.usedPercent` = 7-day window):

1. **Direct ChatGPT Desktop Work mode** or **Direct ASB `/grpc`** (`ThreadService/AddUserMessage` with `X-OpenAI-Product-Sku: codex` or `aeon`): bills the account's `codex` rate-limit bucket (`+1%` to `+4%` per task).
2. **Stateless Orbit/Calpico Dot Room Subagent Relay (`dot-astra-api`)**:
   - Posts an isolated task envelope into the account owner's Calpico Dot room (`/backend-api/messaging/rooms/{roomId}/messages`) and instructs Dot to delegate to a clean subagent (`spawn_agent` with `fork_turns: "none"`, pinned `model: "gpt-6.3-astra"`, and anti-downgrade `reasoning_effort` retry ladder).
   - Server-managed Dot root turns (`threadSource: "aeon"`) and their spawned child subagents execute inside OpenAI's Dot pool and consume **`0%`** of your 5h / 7d Codex quota.
   - Only `tokens.access_token` and `tokens.account_id` are read (read-only) from `~/.codex/auth.json`; `refresh_token` is never read and `oauth/token` is never called, avoiding token rotation collisions with official Codex Desktop.

---

## Prerequisites

1. **Node.js `22.0.0+`** (recommended `22.15+` or `24+`).
2. Signed-in **Official OpenAI Codex CLI / Codex Desktop** (so `~/.codex/auth.json` exists and is authenticated on **ChatGPT Plus or above** — Dot is only available to Plus-tier or higher subscribers; Free / Go accounts cannot use Dot) with **Dot** enabled on the account.
3. *(Optional for Native Workspace Bridge)*: Attach your local computer inside ChatGPT/Dot once — `dot-astra-api` automatically detects your computer, re-attaches it on room resets (`HTTP 404: Room not found`), and runs native shell/file workflows locally at `0%` quota.

---

## Quick Start

### 1. Start Background Gateway & Open Web Workbench (`http://127.0.0.1:8787/`)

**Windows (PowerShell / CMD):**

```powershell
# Start background daemon on http://127.0.0.1:8787 (idempotent, job-free)
.\start-server.cmd

# Start and immediately open the Codex Unlimit Web Workbench
.\start-server.cmd --open

# Or open the One-Click Setup & Diagnostics Helper UI (http://127.0.0.1:8787/helper)
.\codex-unlimit-helper.cmd

# Enable invisible Windows boot auto-start + 5-minute keepalive watchdog (HKCU Run + Startup + Scheduled Task)
.\dot-astra.cmd startup on

# Stop background daemon cleanly (waits if an active turn is still inFlight)
.\stop-server.cmd
```

**macOS / Linux / WSL:**

```sh
./start-server.sh --open
# or
npm run daemon:start
```

Open **`http://127.0.0.1:8787/`** (supports **English / 繁體中文 / 简体中文 / 日本語**).

---

### 2. Connect Official Codex Desktop (`~/.codex/config.toml`)

Route official **Codex Desktop** (`0.174+` / `0.177+`) or `codex` CLI through `http://127.0.0.1:8787/v1`:

```powershell
# Check current connection state (read-only)
node ./cli.mjs codex-status

# Surgically set top-level openai_base_url & model_provider = "openai"
# Automatically creates a SHA-256 verified backup and preserves MCP servers, plugins & sections
node ./cli.mjs codex-connect

# Restore original OpenAI endpoints cleanly at any time
node ./cli.mjs codex-restore
```

> Restart Codex Desktop once after running `codex-connect` or `codex-restore` so it reloads `config.toml`. `auth.json` is never modified.

---

### 3. Windows Silent Boot Auto-Start (`startup` CLI & Web Settings)

Enable zero-flash background startup whenever you log into Windows:

```powershell
node ./cli.mjs startup on      # Registers hidden wscript VBS launcher, HKCU\...\Run, Startup shortcut & 5m watchdog
node ./cli.mjs startup status  # Inspect all 3 auto-start layers
node ./cli.mjs startup off     # Cleanly remove all auto-start registrations
```

You can also toggle **Start API server on Windows sign-in** directly inside **`http://127.0.0.1:8787/` -> Settings -> General**.

---

## Core Capabilities (`v2.0.0`)

- **Models & 7-Tier Reasoning (`low` -> `persistent`)**:
  - Supports `gpt-6.3-astra` (with `low`, `medium`, `high`, `xhigh`, `max`, `ultra`, and **`persistent` ∞**), `gpt-6.2-astra`, `gpt-6.2-sol`, `gpt-6.1-terra`, `gpt-6.1-sol`, `gpt-6-astra`, `gpt-6-sol`, `gpt-6-luna`, `gpt-5.5`, plus pinned aliases such as `gpt-6.3-astra-ultra`, `gpt-6.3-astra-persistent`, `gpt-6.2-astra-ultra`, and `dot-direct`.
  - Automatically handles **Codex Desktop `0.177.4+`** wire encoding (`reasoning.effort = "disabled"` for Persistent mode, mid-thread `configuration_update` switching, and `goal_objective` turns).
  - Automatic **xhigh -> ultra** upgrade (toggleable) and `X-Codex-Turn-Metadata` ultra effort rescue.
- **Anti-Timeout & Multi-Task Queue Stability**:
  - Interactive priority FIFO queue (`SingleFlightQueue`) prevents background helper calls from blocking live interactive turns.
  - Emits periodic real `response.in_progress` SSE keepalive events so long-running Ultra/Persistent turns (15–50+ minutes) never hit Codex Desktop's `300s idle timeout waiting for SSE`.
  - `<2ms` local fast-path for Codex Desktop background `title` / `suggestion` / `rollout_summary` memory tasks.
  - Self-heals stale `HTTP 404: Room not found` after Dot resets and auto-reattaches your local computer.
- **Web Workbench (`http://127.0.0.1:8787/`)**:
  - Codex-native UI chrome with clean base model picker, smooth pointer-capture 6/7-stop reasoning slider (animated starfield at `Ultra`, ∞ at `Persistent`), **⚡ `1×–7×` Parallel Subagent** toggle + worker model selector, and multi-computer selector.
  - **Live Subagent Thinking Trace**: Streams real-time `<ASTRA_TRACE>` JSONL progress steps + shell/file activity while Dot works, with collapsible timeline and full refresh persistence.
  - **Right Split-Pane Tools**: Built-in live **Chromium/Edge CDP Browser** (`codex-browser` built-in skill lets models open URLs, preview local HTML files, click/type, and inspect rendered DOM), line-numbered Code Viewer + File Tree, Page notes, Side Chat, and CSRF-protected Terminal.
  - **Presets & `/` Slash Commands**:
    - System prompt presets: **Astra 6.3 Craft & Autoreview**, **ASTR4 Direct Operator**, **Mission End-to-End**, and **7-Step Bug Fix** (`Bug 根因修復`: 3-line root cause -> impact map -> failing repro test first -> hostile senior PR diff review -> behavior-preserving cleanup -> repo `AGENTS.md` notes).
    - Slash commands: `/bugfix`, `/refactor`, `/autoreview`, `/mission`, `/plan`, `/goal`, `/init`, `/parallel`, `/reasoning`, `/model`, `/workspace`, `/chatonly`, `/status`, `/skills`, `/usage`.
- **CLI & OpenAI SDK Compatibility (`/v1/responses`, `/v1/chat/completions`, `/v1/models`, `/v1/quota`, `/healthz`)**:
  - Full `zstd` / `gzip` / `deflate` / `br` request decompression with 32 MiB bomb guard, HTTP `426` WebSocket fallback, `custom_tool_call` (`apply_patch`), `local_shell`, and `/v1/responses/compact`.

---

## CLI Examples

```powershell
# Ask GPT-6.3 Astra Ultra directly
node ./cli.mjs "Prove why every finite integral domain is a field"

# Native Local Workspace Agent mode (1-trip autonomous edit, run & self-verify)
node ./cli.mjs -w ./my-project "Implement and verify unit tests for parser.mjs"

# Spawn 4 parallel subagents + 1 integrator subagent
node ./cli.mjs --parallel 4 -w ./my-project "Audit all modules in parallel and fix edge cases"

# Include local files (without granting workspace write access)
node ./cli.mjs -f ./src/index.js "Perform a static security and concurrency review"

# Verify 0% 5h/7d quota delta before and after a turn
node ./cli.mjs --verify-quota "Compute 19 * 23 and show each step"

# System diagnostics & live upstream probe
node ./cli.mjs doctor --probe
node ./cli.mjs quota
node ./cli.mjs health
```

## OpenAI SDK Example

```javascript
import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "http://127.0.0.1:8787/v1",
  apiKey: "sk-local",
  timeout: 600_000,
});

const stream = await client.chat.completions.create({
  model: "gpt-6.3-astra-ultra",
  messages: [{ role: "user", content: "Explain Epoch-Based Reclamation in lock-free data structures." }],
  stream: true,
});

for await (const chunk of stream) {
  process.stdout.write(chunk.choices[0]?.delta?.content || "");
}
```

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `DOT_ASTRA_HOST` | `127.0.0.1` | Bind address (non-loopback refuses to start unless `DOT_ASTRA_ALLOW_REMOTE=1` and `DOT_ASTRA_API_KEY` are both set). |
| `DOT_ASTRA_PORT` | `8787` | Local TCP port. |
| `DOT_ASTRA_API_KEY` | *(unset)* | Optional bearer / `x-api-key` required by `/v1/*` and `/api/*`. |
| `DOT_ASTRA_AUTH_PATH` | `~/.codex/auth.json` | Path to Codex `auth.json` (read-only). |
| `DOT_ASTRA_CODEX_CONFIG_PATH` | `~/.codex/config.toml` | Target `config.toml` path for `codex-status` / `codex-connect` / `codex-restore`. |
| `DOT_ASTRA_UPGRADE_XHIGH_TO_ULTRA` | `1` | Upgrades `xhigh` requests on Astra models to `ultra` (`0` disables). |
| `DOT_ASTRA_CODEX_WORKSPACE_BRIDGE` | `1` | Routes Codex Desktop workspace turns to Native Local Autonomous Mode (`0` disables). |
| `DOT_ASTRA_PARALLEL_AGENTS` | `1` | Default parallel workers (`2–7`, or `1` off). |
| `DOT_ASTRA_SPOOL_MODE` | `off` | Experimental Local Spool zero-truncation mode (`off` \| `auto` \| `on`). |
| `DOT_ASTRA_SPOOL_MIN_CHARS` | `12000` | Threshold above which `spoolMode=auto` triggers disk spool. |
| `DOT_ASTRA_GITHUB_REPO` | *(unset)* | Optional `owner/repo` slug for `/api/update-check` release version badge. |

---

## Automated Tests

```bash
npm test
```

Runs 53 comprehensive unit, V8 DOM, HTTP server, wire-protocol, spool, auto-start, and open-source sanitization tests (`tests 53 / pass 53 / fail 0`).

---

## Security Guarantees

- Strict loopback binding by default (`127.0.0.1`), `Host` header validation, cross-origin `Origin` / `Sec-Fetch-Site` blocking, strict `Content-Security-Policy`, and per-instance `X-Dot-Astra-Csrf` tokens on mutating endpoints (`/api/codex/connect`, `/api/codex/restore`, `/api/startup`, `/api/helper/*`, `/api/terminal/*`).
- Never logs or serves `access_token`, `refresh_token`, or API keys; diagnostics outputs automatically redact JWTs and local usernames.

---

## License

[MIT](./LICENSE)
