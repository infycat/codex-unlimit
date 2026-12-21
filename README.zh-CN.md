<h1><img src="assets/codex.png" width="48" height="48" align="absmiddle" alt=""> codex-unlimit</h1>

[![CI](https://github.com/infycat/codex-unlimit/actions/workflows/ci.yml/badge.svg)](https://github.com/infycat/codex-unlimit/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE) [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-brightgreen.svg)](https://nodejs.org/) [![Release](https://img.shields.io/github/v/release/infycat/codex-unlimit)](https://github.com/infycat/codex-unlimit/releases)

[繁體中文](README.md) · **简体中文** · [English](README.en.md)

> [!WARNING]
> **免责声明（请先阅读）**：本项目为非官方社区工具，与 OpenAI 无关，未获 OpenAI 背书。使用本工具可能违反 OpenAI / ChatGPT / Codex 的服务条款，并可能导致账号限制、额度调整或封禁；上游接口随时可能变更或停止，0% 额度消耗为特定时间与账号的实测结果，不保证持续有效。本工具会读取本机 `~/.codex/auth.json` 的访问凭据并在本机启动 API 服务器，请勿将其暴露到互联网、勿分享凭据，风险自负。作者不对任何账号、数据或金钱损失负责。

> [!IMPORTANT]
> **Dot 权益要求（使用前必读）**：ChatGPT 的 **Dot 功能仅开放予 Plus 或以上权益用户**（如 Plus、Pro）。免费版及 Go 等低于 Plus 的权益**无法使用 Dot**，因此亦无法使用本工具的 Dot 相关功能。使用前请先确认你的 ChatGPT 账号已具备 **Plus 或以上**权益，并已启用 Dot。
>
> | 订阅方案 | 月费 | 是否支持 Dot | 备注 |
> | --- | --- | --- | --- |
> | Free 免费版 | US$0 | 否 | 尚未开放 |
> | ChatGPT Go | US$8 | 否 | 仅提升消息、上传与图像额度，不含 Dot |
> | ChatGPT Plus | US$20 | 是 | 个人版最低门槛，方案已包含（分批开放） |
> | ChatGPT Pro | US$100 起 | 是 | 已包含于方案内，并享有更高额度与旗舰模型 |

**无需中转、实测消耗 0% Codex 额度的本机 OpenAI API 网关（`http://127.0.0.1:8787`）、原生 Codex Desktop 桥接（`0.174+` / `0.177+`），以及供 OpenAI Dot 使用的 Codex 网页工作台（`GPT-6.3 Astra` / `Ultra` / `Persistent` 及 `2x–7x` 并行子代理）。**

> **速览**：无需中转、不经第三方服务器、实测对 **5 小时与 7 天 Codex 额度均消耗 0%**。提供完整兼容官方 Codex Desktop（含 `0.177+` Persistent 模式、`xhigh -> ultra` 自动升档、断线自动重连与 Local Computer 自动重挂）、仿原生 1:1 设计的本机网页工作台（支持 1×–7× 并行子代理、实时思考链、内置 Chromium CDP 分割浏览器、文件预览、`/` 斜线技能与 7 步调试重构工作流）、纯零依赖 CLI 与 Windows 开机静默自启守护进程。

![Codex Unlimit 网页工作台](assets/workbench.png)

运行时零 `npm install` 依赖 — **100% 使用 Node.js（`>= 22.0.0`）标准库**。

---

## 架构与为何消耗 `0%` 的 5 小时 / 7 天 Codex 额度

实测数据经 `DiscoveryService/ReadAccountRateLimits` 核实（`primary.usedPercent` = 5 小时窗口，`secondary.usedPercent` = 7 天窗口）：

1. **直接使用 ChatGPT Desktop Work 模式**或**直接 ASB `/grpc`**（`ThreadService/AddUserMessage`，附 `X-OpenAI-Product-Sku: codex` 或 `aeon`）：会扣除账号的 `codex` 速率限制额度（每项任务 `+1%` 至 `+4%`）。
2. **无状态 Orbit/Calpico Dot 房间子代理转发（`dot-astra-api`）**：
   - 将隔离的任务封包传送到账号持有者的 Calpico Dot 房间（`/backend-api/messaging/rooms/{roomId}/messages`），并指示 Dot 委派予一个干净的子代理（`spawn_agent`，`fork_turns: "none"`，固定 `model: "gpt-6.3-astra"`，并附防降级的 `reasoning_effort` 重试阶梯）。
   - 由服务器管理的 Dot 根回合（`threadSource: "aeon"`）及其衍生的子代理均在 OpenAI 的 Dot 资源池内执行，消耗你的 5 小时 / 7 天 Codex 额度 **`0%`**。
   - 只会从 `~/.codex/auth.json` 读取（只读）`tokens.access_token` 与 `tokens.account_id`；永不读取 `refresh_token`，亦永不调用 `oauth/token`，避免与官方 Codex Desktop 发生令牌轮换冲突。

---

## 前置要求

1. **Node.js `22.0.0+`**（建议 `22.15+` 或 `24+`）。
2. 已登录的**官方 OpenAI Codex CLI / Codex Desktop**（即 `~/.codex/auth.json` 存在，且以 **ChatGPT Plus 或以上**权益验证 — Dot 仅开放予 Plus 或以上权益用户；免费版 / Go 账号无法使用 Dot），并已在账号启用 **Dot**。
3. *（原生工作区桥接可选）*：在 ChatGPT/Dot 内连接你的本机电脑一次 — `dot-astra-api` 会自动检测你的电脑，在房间重置时（`HTTP 404: Room not found`）自动重新连接，并在本机以 `0%` 额度执行原生 shell/文件工作流。

---

## 快速开始

### 1. 启动背景网关并打开网页工作台（`http://127.0.0.1:8787/`）

**Windows（PowerShell / CMD）：**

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

**macOS / Linux / WSL：**

```sh
./start-server.sh --open
# or
npm run daemon:start
```

打开 **`http://127.0.0.1:8787/`**（支持 **English / 繁體中文 / 简体中文 / 日本語**）。

---

### 2. 连接官方 Codex Desktop（`~/.codex/config.toml`）

将官方 **Codex Desktop**（`0.174+` / `0.177+`）或 `codex` CLI 经 `http://127.0.0.1:8787/v1` 连接：

```powershell
# Check current connection state (read-only)
node ./cli.mjs codex-status

# Surgically set top-level openai_base_url & model_provider = "openai"
# Automatically creates a SHA-256 verified backup and preserves MCP servers, plugins & sections
node ./cli.mjs codex-connect

# Restore original OpenAI endpoints cleanly at any time
node ./cli.mjs codex-restore
```

> 执行 `codex-connect` 或 `codex-restore` 后，请重新启动 Codex Desktop 一次，让它重新加载 `config.toml`。`auth.json` 永不会被修改。

---

### 3. Windows 静默开机自启（`startup` CLI 与网页设置）

每次登录 Windows 时零闪烁背景启动：

```powershell
node ./cli.mjs startup on      # Registers hidden wscript VBS launcher, HKCU\...\Run, Startup shortcut & 5m watchdog
node ./cli.mjs startup status  # Inspect all 3 auto-start layers
node ./cli.mjs startup off     # Cleanly remove all auto-start registrations
```

你亦可直接在 **`http://127.0.0.1:8787/` -> Settings -> General** 切换 **Start API server on Windows sign-in**。

---

## 核心功能（`v2.0.0`）

- **模型与 7 级推理（`low` -> `persistent`）**：
  - 支持 `gpt-6.3-astra`（含 `low`、`medium`、`high`、`xhigh`、`max`、`ultra` 及 **`persistent` ∞**）、`gpt-6.2-astra`、`gpt-6.2-sol`、`gpt-6.1-terra`、`gpt-6.1-sol`、`gpt-6-astra`、`gpt-6-sol`、`gpt-6-luna`、`gpt-5.5`，以及 `gpt-6.3-astra-ultra`、`gpt-6.3-astra-persistent`、`gpt-6.2-astra-ultra`、`dot-direct` 等固定别名。
  - 自动处理 **Codex Desktop `0.177.4+`** 的传输编码（Persistent 模式的 `reasoning.effort = "disabled"`、线程中途 `configuration_update` 切换，以及 `goal_objective` 回合）。
  - 自动 **xhigh -> ultra** 升档（可切换）及 `X-Codex-Turn-Metadata` ultra 强度救援。
- **防超时与多任务队列稳定性**：
  - 交互优先的 FIFO 队列（`SingleFlightQueue`）避免背景辅助调用阻塞实时交互回合。
  - 定期发出真实的 `response.in_progress` SSE 保活事件，让长时间 Ultra/Persistent 回合（15–50+ 分钟）永不触及 Codex Desktop 的 `300s idle timeout waiting for SSE`。
  - Codex Desktop 背景 `title` / `suggestion` / `rollout_summary` 记忆任务走 `<2ms` 本机快速路径。
  - Dot 重置后自动修复过期的 `HTTP 404: Room not found`，并自动重新连接你的本机电脑。
- **网页工作台（`http://127.0.0.1:8787/`）**：
  - Codex 原生风格界面，附简洁的基础模型选择器、流畅的 pointer-capture 6/7 段推理滑杆（`Ultra` 时有动画星空，`Persistent` 时显示 ∞）、**⚡ `1×–7×` 并行子代理**开关与工作模型选择器，以及多电脑选择器。
  - **实时子代理思考链**：Dot 工作期间实时串流 `<ASTRA_TRACE>` JSONL 进度步骤及 shell/文件活动，附可折叠时间轴，刷新后完整保留。
  - **右侧分割窗格工具**：内置实时 **Chromium/Edge CDP 浏览器**（`codex-browser` 内置技能让模型打开 URL、预览本机 HTML 文件、点击/输入，并检查渲染后的 DOM）、附行号的代码查看器与文件树、页面笔记、Side Chat，以及受 CSRF 保护的终端。
  - **预设与 `/` 斜线命令**：
    - 系统提示预设：**Astra 6.3 Craft & Autoreview**、**ASTR4 Direct Operator**、**Mission End-to-End**，以及 **7-Step Bug Fix**（`Bug 根因修复`：3 行根因 -> 影响范围 -> 先写失败的复现测试 -> 严苛的资深 PR 差异审查 -> 保持行为不变的清理 -> 仓库 `AGENTS.md` 笔记）。
    - 斜线命令：`/bugfix`、`/refactor`、`/autoreview`、`/mission`、`/plan`、`/goal`、`/init`、`/parallel`、`/reasoning`、`/model`、`/workspace`、`/chatonly`、`/status`、`/skills`、`/usage`。
- **CLI 与 OpenAI SDK 兼容性（`/v1/responses`、`/v1/chat/completions`、`/v1/models`、`/v1/quota`、`/healthz`）**：
  - 完整 `zstd` / `gzip` / `deflate` / `br` 请求解压缩，附 32 MiB 炸弹防护、HTTP `426` WebSocket 后备、`custom_tool_call`（`apply_patch`）、`local_shell` 及 `/v1/responses/compact`。

---

## CLI 示例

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

## OpenAI SDK 示例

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

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `DOT_ASTRA_HOST` | `127.0.0.1` | 绑定地址（非 loopback 时拒绝启动，除非同时设置 `DOT_ASTRA_ALLOW_REMOTE=1` 与 `DOT_ASTRA_API_KEY`）。 |
| `DOT_ASTRA_PORT` | `8787` | 本机 TCP 端口。 |
| `DOT_ASTRA_API_KEY` | *（未设置）* | `/v1/*` 与 `/api/*` 所需的可选 bearer / `x-api-key`。 |
| `DOT_ASTRA_AUTH_PATH` | `~/.codex/auth.json` | Codex `auth.json` 路径（只读）。 |
| `DOT_ASTRA_CODEX_CONFIG_PATH` | `~/.codex/config.toml` | `codex-status` / `codex-connect` / `codex-restore` 的目标 `config.toml` 路径。 |
| `DOT_ASTRA_UPGRADE_XHIGH_TO_ULTRA` | `1` | 将 Astra 模型的 `xhigh` 请求升档为 `ultra`（`0` 为停用）。 |
| `DOT_ASTRA_CODEX_WORKSPACE_BRIDGE` | `1` | 将 Codex Desktop 工作区回合路由至 Native Local Autonomous Mode（`0` 为停用）。 |
| `DOT_ASTRA_PARALLEL_AGENTS` | `1` | 默认并行工作者数（`2–7`，或 `1` 为关闭）。 |
| `DOT_ASTRA_SPOOL_MODE` | `off` | 实验性 Local Spool 零截断模式（`off` \| `auto` \| `on`）。 |
| `DOT_ASTRA_SPOOL_MIN_CHARS` | `12000` | 触发磁盘 spool 的门槛字符数（`spoolMode=auto` 时）。 |
| `DOT_ASTRA_GITHUB_REPO` | *（未设置）* | 可选的 `owner/repo` slug，供 `/api/update-check` 显示版本徽章。 |

---

## 自动化测试

```bash
npm test
```

执行 53 项全面测试，涵盖单元、V8 DOM、HTTP 服务器、传输协议、spool、开机自启及开源清理（`tests 53 / pass 53 / fail 0`）。

---

## 安全保证

- 默认严格绑定 loopback（`127.0.0.1`）、验证 `Host` 标头、封锁跨来源 `Origin` / `Sec-Fetch-Site`、严格 `Content-Security-Policy`，以及每个实例的 `X-Dot-Astra-Csrf` 令牌保护变更型端点（`/api/codex/connect`、`/api/codex/restore`、`/api/startup`、`/api/helper/*`、`/api/terminal/*`）。
- 永不记录或提供 `access_token`、`refresh_token` 或 API 密钥；诊断输出会自动遮蔽 JWT 与本机用户名。

---

## 授权

[MIT](./LICENSE)
