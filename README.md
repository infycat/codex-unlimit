<h1><img src="assets/codex.png" width="48" height="48" align="absmiddle" alt=""> codex-unlimit</h1>

[![CI](https://github.com/infycat/codex-unlimit/actions/workflows/ci.yml/badge.svg)](https://github.com/infycat/codex-unlimit/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE) [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-brightgreen.svg)](https://nodejs.org/) [![Release](https://img.shields.io/github/v/release/infycat/codex-unlimit)](https://github.com/infycat/codex-unlimit/releases)

**繁體中文** · [简体中文](README.zh-CN.md) · [English](README.en.md)

> [!WARNING]
> **免責聲明（請先閱讀）**：本項目為非官方社群工具，與 OpenAI 無關，未獲 OpenAI 背書。使用本工具可能違反 OpenAI / ChatGPT / Codex 的服務條款，並可能導致帳號限制、額度調整或封禁；上游介面隨時可能變更或停止，0% 額度消耗為特定時間與帳號的實測結果，不保證持續有效。本工具會讀取本機 `~/.codex/auth.json` 的存取憑證並在本機啟動 API 伺服器，請勿將其暴露到互聯網、勿分享憑證，風險自負。作者不對任何帳號、資料或金錢損失負責。

> [!IMPORTANT]
> **Dot 權益要求（使用前必讀）**：ChatGPT 的 **Dot 功能僅開放予 Plus 或以上權益用戶**（如 Plus、Pro）。免費版及 Go 等低於 Plus 的權益**無法使用 Dot**，因此亦無法使用本工具的 Dot 相關功能。使用前請先確認你的 ChatGPT 帳號已具備 **Plus 或以上**權益，並已啟用 Dot。
>
> | 訂閱方案 | 月費 | 是否支援 Dot | 備註 |
> | --- | --- | --- | --- |
> | Free 免費版 | US$0 | 否 | 尚未開放 |
> | ChatGPT Go | US$8 | 否 | 僅提升訊息、上傳與圖像額度，不含 Dot |
> | ChatGPT Plus | US$20 | 是 | 個人版最低門檻，方案已包含（分批開放） |
> | ChatGPT Pro | US$100 起 | 是 | 已包含於方案內，並享有更高額度與旗艦模型 |

**無需中轉、實測消耗 0% Codex 額度的本機 OpenAI API 閘道（`http://127.0.0.1:8787`）、原生 Codex Desktop 橋接（`0.174+` / `0.177+`），以及供 OpenAI Dot 使用的 Codex 網頁工作台（`GPT-6.3 Astra` / `Ultra` / `Persistent` 及 `2x–7x` 平行子代理）。**

> **速覽**：無需中轉、不經第三方伺服器、實測對 **5 小時與 7 天 Codex 額度均消耗 0%**。提供完整相容官方 Codex Desktop（含 `0.177+` Persistent 模式、`xhigh -> ultra` 自動升檔、斷線自動重連與 Local Computer 自動重掛）、仿原生 1:1 設計的本機網頁工作台（支援 1×–7× 平行子代理、即時思考鏈、內建 Chromium CDP 分割瀏覽器、檔案預覽、`/` 斜線技能與 7 步除錯重構工作流）、純零依賴 CLI 與 Windows 開機靜默自啟守護進程。

![Codex Unlimit 網頁工作台](assets/workbench.png)

執行時零 `npm install` 依賴 — **100% 使用 Node.js（`>= 22.0.0`）標準函式庫**。

---

## 架構與為何消耗 `0%` 的 5 小時 / 7 天 Codex 額度

實測數據經 `DiscoveryService/ReadAccountRateLimits` 核實（`primary.usedPercent` = 5 小時窗口，`secondary.usedPercent` = 7 天窗口）：

1. **直接使用 ChatGPT Desktop Work 模式**或**直接 ASB `/grpc`**（`ThreadService/AddUserMessage`，附 `X-OpenAI-Product-Sku: codex` 或 `aeon`）：會扣除帳號的 `codex` 速率限制額度（每項任務 `+1%` 至 `+4%`）。
2. **無狀態 Orbit/Calpico Dot 房間子代理轉發（`dot-astra-api`）**：
   - 將隔離的任務封包傳送到帳號持有者的 Calpico Dot 房間（`/backend-api/messaging/rooms/{roomId}/messages`），並指示 Dot 委派予一個乾淨的子代理（`spawn_agent`，`fork_turns: "none"`，固定 `model: "gpt-6.3-astra"`，並附防降級的 `reasoning_effort` 重試階梯）。
   - 由伺服器管理的 Dot 根回合（`threadSource: "aeon"`）及其衍生的子代理均在 OpenAI 的 Dot 資源池內執行，消耗你的 5 小時 / 7 天 Codex 額度 **`0%`**。
   - 只會從 `~/.codex/auth.json` 讀取（唯讀）`tokens.access_token` 與 `tokens.account_id`；永不讀取 `refresh_token`，亦永不呼叫 `oauth/token`，避免與官方 Codex Desktop 發生權杖輪換衝突。

---

## 前置要求

1. **Node.js `22.0.0+`**（建議 `22.15+` 或 `24+`）。
2. 已登入的**官方 OpenAI Codex CLI / Codex Desktop**（即 `~/.codex/auth.json` 存在，且以 **ChatGPT Plus 或以上**權益驗證 — Dot 僅開放予 Plus 或以上權益用戶；免費版 / Go 帳號無法使用 Dot），並已在帳號啟用 **Dot**。
3. *（原生工作區橋接可選）*：在 ChatGPT/Dot 內連接你的本機電腦一次 — `dot-astra-api` 會自動偵測你的電腦，在房間重置時（`HTTP 404: Room not found`）自動重新連接，並在本機以 `0%` 額度執行原生 shell/檔案工作流。

---

## 快速開始

### 1. 啟動背景閘道並開啟網頁工作台（`http://127.0.0.1:8787/`）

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

開啟 **`http://127.0.0.1:8787/`**（支援 **English / 繁體中文 / 简体中文 / 日本語**）。

---

### 2. 連接官方 Codex Desktop（`~/.codex/config.toml`）

將官方 **Codex Desktop**（`0.174+` / `0.177+`）或 `codex` CLI 經 `http://127.0.0.1:8787/v1` 連接：

```powershell
# Check current connection state (read-only)
node ./cli.mjs codex-status

# Surgically set top-level openai_base_url & model_provider = "openai"
# Automatically creates a SHA-256 verified backup and preserves MCP servers, plugins & sections
node ./cli.mjs codex-connect

# Restore original OpenAI endpoints cleanly at any time
node ./cli.mjs codex-restore
```

> 執行 `codex-connect` 或 `codex-restore` 後，請重新啟動 Codex Desktop 一次，讓它重新載入 `config.toml`。`auth.json` 永不會被修改。

---

### 3. Windows 靜默開機自啟（`startup` CLI 與網頁設定）

每次登入 Windows 時零閃爍背景啟動：

```powershell
node ./cli.mjs startup on      # Registers hidden wscript VBS launcher, HKCU\...\Run, Startup shortcut & 5m watchdog
node ./cli.mjs startup status  # Inspect all 3 auto-start layers
node ./cli.mjs startup off     # Cleanly remove all auto-start registrations
```

你亦可直接在 **`http://127.0.0.1:8787/` -> Settings -> General** 切換 **Start API server on Windows sign-in**。

---

## 核心功能（`v2.0.0`）

- **模型與 7 級推理（`low` -> `persistent`）**：
  - 支援 `gpt-6.3-astra`（含 `low`、`medium`、`high`、`xhigh`、`max`、`ultra` 及 **`persistent` ∞**）、`gpt-6.2-astra`、`gpt-6.2-sol`、`gpt-6.1-terra`、`gpt-6.1-sol`、`gpt-6-astra`、`gpt-6-sol`、`gpt-6-luna`、`gpt-5.5`，以及 `gpt-6.3-astra-ultra`、`gpt-6.3-astra-persistent`、`gpt-6.2-astra-ultra`、`dot-direct` 等固定別名。
  - 自動處理 **Codex Desktop `0.177.4+`** 的傳輸編碼（Persistent 模式的 `reasoning.effort = "disabled"`、執行緒中途 `configuration_update` 切換，以及 `goal_objective` 回合）。
  - 自動 **xhigh -> ultra** 升檔（可切換）及 `X-Codex-Turn-Metadata` ultra 強度救援。
- **防逾時與多任務佇列穩定性**：
  - 互動優先的 FIFO 佇列（`SingleFlightQueue`）避免背景輔助呼叫阻塞即時互動回合。
  - 定期發出真實的 `response.in_progress` SSE 保活事件，讓長時間 Ultra/Persistent 回合（15–50+ 分鐘）永不觸及 Codex Desktop 的 `300s idle timeout waiting for SSE`。
  - Codex Desktop 背景 `title` / `suggestion` / `rollout_summary` 記憶任務走 `<2ms` 本機快速路徑。
  - Dot 重置後自動修復過期的 `HTTP 404: Room not found`，並自動重新連接你的本機電腦。
- **網頁工作台（`http://127.0.0.1:8787/`）**：
  - Codex 原生風格介面，附簡潔的基礎模型選擇器、流暢的 pointer-capture 6/7 段推理滑桿（`Ultra` 時有動畫星空，`Persistent` 時顯示 ∞）、**⚡ `1×–7×` 平行子代理**開關與工作模型選擇器，以及多電腦選擇器。
  - **即時子代理思考鏈**：Dot 工作期間即時串流 `<ASTRA_TRACE>` JSONL 進度步驟及 shell/檔案活動，附可摺疊時間軸，重新整理後完整保留。
  - **右側分割窗格工具**：內建即時 **Chromium/Edge CDP 瀏覽器**（`codex-browser` 內建技能讓模型開啟 URL、預覽本機 HTML 檔案、點擊/輸入，並檢查渲染後的 DOM）、附行號的程式碼檢視器與檔案樹、頁面筆記、Side Chat，以及受 CSRF 保護的終端機。
  - **預設與 `/` 斜線指令**：
    - 系統提示預設：**Astra 6.3 Craft & Autoreview**、**ASTR4 Direct Operator**、**Mission End-to-End**，以及 **7-Step Bug Fix**（`Bug 根因修復`：3 行根因 -> 影響範圍 -> 先寫失敗的重現測試 -> 嚴苛的資深 PR 差異審查 -> 保持行為不變的清理 -> 儲存庫 `AGENTS.md` 筆記）。
    - 斜線指令：`/bugfix`、`/refactor`、`/autoreview`、`/mission`、`/plan`、`/goal`、`/init`、`/parallel`、`/reasoning`、`/model`、`/workspace`、`/chatonly`、`/status`、`/skills`、`/usage`。
- **CLI 與 OpenAI SDK 相容性（`/v1/responses`、`/v1/chat/completions`、`/v1/models`、`/v1/quota`、`/healthz`）**：
  - 完整 `zstd` / `gzip` / `deflate` / `br` 請求解壓縮，附 32 MiB 炸彈防護、HTTP `426` WebSocket 後備、`custom_tool_call`（`apply_patch`）、`local_shell` 及 `/v1/responses/compact`。

---

## CLI 範例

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

## OpenAI SDK 範例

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

## 環境變數

| 變數 | 預設值 | 說明 |
|---|---|---|
| `DOT_ASTRA_HOST` | `127.0.0.1` | 綁定位址（非 loopback 時拒絕啟動，除非同時設定 `DOT_ASTRA_ALLOW_REMOTE=1` 與 `DOT_ASTRA_API_KEY`）。 |
| `DOT_ASTRA_PORT` | `8787` | 本機 TCP 連接埠。 |
| `DOT_ASTRA_API_KEY` | *（未設定）* | `/v1/*` 與 `/api/*` 所需的可選 bearer / `x-api-key`。 |
| `DOT_ASTRA_AUTH_PATH` | `~/.codex/auth.json` | Codex `auth.json` 路徑（唯讀）。 |
| `DOT_ASTRA_CODEX_CONFIG_PATH` | `~/.codex/config.toml` | `codex-status` / `codex-connect` / `codex-restore` 的目標 `config.toml` 路徑。 |
| `DOT_ASTRA_UPGRADE_XHIGH_TO_ULTRA` | `1` | 將 Astra 模型的 `xhigh` 請求升檔為 `ultra`（`0` 為停用）。 |
| `DOT_ASTRA_CODEX_WORKSPACE_BRIDGE` | `1` | 將 Codex Desktop 工作區回合路由至 Native Local Autonomous Mode（`0` 為停用）。 |
| `DOT_ASTRA_PARALLEL_AGENTS` | `1` | 預設平行工作者數（`2–7`，或 `1` 為關閉）。 |
| `DOT_ASTRA_SPOOL_MODE` | `off` | 實驗性 Local Spool 零截斷模式（`off` \| `auto` \| `on`）。 |
| `DOT_ASTRA_SPOOL_MIN_CHARS` | `12000` | 觸發磁碟 spool 的門檻字元數（`spoolMode=auto` 時）。 |
| `DOT_ASTRA_GITHUB_REPO` | *（未設定）* | 可選的 `owner/repo` slug，供 `/api/update-check` 顯示版本徽章。 |

---

## 自動化測試

```bash
npm test
```

執行 53 項全面測試，涵蓋單元、V8 DOM、HTTP 伺服器、傳輸協定、spool、開機自啟及開源清理（`tests 53 / pass 53 / fail 0`）。

---

## 安全保證

- 預設嚴格綁定 loopback（`127.0.0.1`）、驗證 `Host` 標頭、封鎖跨來源 `Origin` / `Sec-Fetch-Site`、嚴格 `Content-Security-Policy`，以及每個實例的 `X-Dot-Astra-Csrf` 權杖保護變更型端點（`/api/codex/connect`、`/api/codex/restore`、`/api/startup`、`/api/helper/*`、`/api/terminal/*`）。
- 永不記錄或提供 `access_token`、`refresh_token` 或 API 金鑰；診斷輸出會自動遮蔽 JWT 與本機使用者名稱。

---

## 授權

[MIT](./LICENSE)
