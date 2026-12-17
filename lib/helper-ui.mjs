function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Renders the zero-CDN local dark-card GUI for `Codex Unlimit 助手` (`GET /helper`),
 * matching the 4-stage deployment, self-test modal, and diagnostics workflow without card keys.
 */
export function renderHelperHtml({
  serverBaseUrl = "http://127.0.0.1:8787",
  openAiBaseUrl = "http://127.0.0.1:8787/v1",
  csrfToken = "",
  version = "2.0.0",
  initialLang = "zh-Hant",
} = {}) {
  const bootJson = JSON.stringify({
    serverBaseUrl,
    openAiBaseUrl,
    csrfToken,
    version,
    defaultLang: ["zh-Hant", "zh-Hans", "en"].includes(initialLang) ? initialLang : "zh-Hant",
  }).replace(/</g, "\\u003c");

  return `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Codex Unlimit 助手</title>
  <style>
    :root {
      --bg: #070b14;
      --bg-sidebar: #0b101d;
      --bg-card: #0e1526;
      --bg-card-inner: #090e1a;
      --bg-hover: #141d33;
      --border: rgba(148, 163, 184, 0.15);
      --border-strong: rgba(148, 163, 184, 0.28);
      --text: #e2e8f0;
      --text-muted: #94a3b8;
      --text-dim: #64748b;
      --accent: #6366f1;
      --accent-hover: #4f46e5;
      --green: #10b981;
      --green-bg: rgba(16, 185, 129, 0.14);
      --green-border: rgba(16, 185, 129, 0.35);
      --amber: #f59e0b;
      --amber-bg: rgba(245, 158, 11, 0.12);
      --red: #ef4444;
      --red-bg: rgba(239, 68, 68, 0.14);
      --blue: #38bdf8;
      --blue-bg: rgba(56, 189, 248, 0.12);
      --radius: 12px;
      --font: "Segoe UI", "PingFang TC", "Microsoft JhengHei", system-ui, -apple-system, sans-serif;
      --mono: ui-monospace, "Cascadia Code", Consolas, "Courier New", monospace;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      height: 100%;
      background: var(--bg);
      color: var(--text);
      font-family: var(--font);
      font-size: 13.5px;
      line-height: 1.5;
      overflow: hidden;
    }
    button, input, select { font-family: inherit; }
    .app-wrap {
      display: flex;
      flex-direction: column;
      height: 100vh;
      width: 100vw;
    }
    .main-row {
      display: flex;
      flex: 1;
      min-height: 0;
    }
    /* Left Sidebar */
    .sidebar {
      width: 224px;
      flex-shrink: 0;
      background: var(--bg-sidebar);
      border-right: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      padding: 18px 14px 14px;
      gap: 14px;
    }
    .brand-title {
      font-size: 15.5px;
      font-weight: 700;
      color: #f8fafc;
      letter-spacing: -0.01em;
    }
    .status-pill {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 600;
      background: var(--green-bg);
      border: 1px solid var(--green-border);
      color: #34d399;
      width: fit-content;
    }
    .status-pill .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #10b981;
      box-shadow: 0 0 8px #10b981;
    }
    .nav-list {
      display: flex;
      flex-direction: column;
      gap: 5px;
      margin-top: 4px;
    }
    .nav-btn {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 12px;
      border-radius: 9px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--text-muted);
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      text-align: left;
      transition: all 0.14s ease;
    }
    .nav-btn:hover {
      background: var(--bg-hover);
      color: #f1f5f9;
    }
    .nav-btn.active {
      background: linear-gradient(90deg, rgba(99, 102, 241, 0.24), rgba(99, 102, 241, 0.08));
      border-color: rgba(99, 102, 241, 0.42);
      color: #e0e7ff;
      font-weight: 600;
    }
    .nav-btn svg {
      width: 16px;
      height: 16px;
      stroke: currentColor;
      fill: none;
      stroke-width: 1.9;
      flex-shrink: 0;
    }
    .sidebar-footer {
      margin-top: auto;
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding-top: 10px;
      border-top: 1px solid var(--border);
    }
    .meta-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11.5px;
      color: var(--text-dim);
    }
    .lang-select {
      background: var(--bg-card);
      color: var(--text-muted);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 2px 6px;
      font-size: 11px;
      outline: none;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      padding: 8px 14px;
      border-radius: 9px;
      border: 1px solid var(--border-strong);
      background: #131c31;
      color: #e2e8f0;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.14s ease;
      text-decoration: none;
    }
    .btn:hover:not(:disabled) { background: #1a2642; border-color: rgba(148, 163, 184, 0.45); }
    .btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .btn-primary {
      background: var(--accent);
      border-color: rgba(129, 140, 248, 0.65);
      color: #ffffff;
    }
    .btn-primary:hover:not(:disabled) { background: var(--accent-hover); }
    .btn-green {
      background: #059669;
      border-color: rgba(52, 211, 153, 0.5);
      color: #ffffff;
    }
    .btn-green:hover:not(:disabled) { background: #047857; }
    .btn-danger {
      background: rgba(239, 68, 68, 0.14);
      border-color: rgba(239, 68, 68, 0.38);
      color: #fca5a5;
    }
    .btn-danger:hover:not(:disabled) { background: rgba(239, 68, 68, 0.24); }
    .btn-sm { padding: 6px 11px; font-size: 12px; }
    /* Main Content Stage */
    .stage {
      flex: 1;
      overflow-y: auto;
      padding: 22px 26px 28px;
      background: radial-gradient(circle at top right, rgba(99, 102, 241, 0.08), transparent 45%), var(--bg);
    }
    .tab-pane { display: none; flex-direction: column; gap: 16px; max-width: 980px; margin: 0 auto; }
    .tab-pane.active { display: flex; }
    .stage-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
    }
    .stage-head h1 {
      margin: 0 0 4px;
      font-size: 19px;
      font-weight: 700;
      color: #f8fafc;
    }
    .stage-sub {
      margin: 0;
      font-size: 12.5px;
      color: var(--text-muted);
    }
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
    @media (max-width: 820px) {
      .grid-2 { grid-template-columns: 1fr; }
    }
    .card {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 15px 16px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .card-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13.5px;
      font-weight: 600;
      color: #f1f5f9;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 9px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      border: 1px solid var(--border);
      color: var(--text-muted);
      background: rgba(148, 163, 184, 0.08);
      white-space: nowrap;
    }
    .badge.ok {
      background: var(--green-bg);
      border-color: var(--green-border);
      color: #34d399;
    }
    .badge.warn {
      background: var(--amber-bg);
      border-color: rgba(245, 158, 11, 0.4);
      color: #fbbf24;
    }
    .badge.err {
      background: var(--red-bg);
      border-color: rgba(239, 68, 68, 0.4);
      color: #f87171;
    }
    .badge.info {
      background: var(--blue-bg);
      border-color: rgba(56, 189, 248, 0.35);
      color: #7dd3fc;
    }
    .card-detail {
      font-family: var(--mono);
      font-size: 12px;
      color: var(--text-muted);
      word-break: break-all;
    }
    .card-note {
      font-size: 12px;
      color: var(--text-dim);
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .mini-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
    .mini-box {
      background: var(--bg-card-inner);
      border: 1px solid var(--border);
      border-radius: 9px;
      padding: 10px 12px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .mini-label { font-size: 12.5px; color: #cbd5e1; font-weight: 500; }
    .mini-val { font-family: var(--mono); font-size: 12px; color: var(--text-muted); text-align: right; }
    .opt-list {
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .opt-row {
      display: flex;
      align-items: flex-start;
      gap: 9px;
      font-size: 12.8px;
      color: #dbeafe;
      cursor: pointer;
    }
    .opt-row input[type="checkbox"] {
      margin-top: 3px;
      accent-color: var(--accent);
      width: 15px;
      height: 15px;
      cursor: pointer;
    }
    .action-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      margin-top: 2px;
    }
    .action-right {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }
    .banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 15px;
      border-radius: 10px;
      background: rgba(16, 185, 129, 0.08);
      border: 1px solid rgba(16, 185, 129, 0.28);
      color: #a7f3d0;
      font-size: 12.5px;
    }
    .code-pre {
      margin: 0;
      padding: 12px;
      background: var(--bg-card-inner);
      border: 1px solid var(--border);
      border-radius: 9px;
      font-family: var(--mono);
      font-size: 11.8px;
      color: #cbd5e1;
      overflow-x: auto;
      max-height: 240px;
      white-space: pre-wrap;
      word-break: break-word;
    }
    /* Bottom Collapsible Live Log Drawer */
    .log-drawer {
      background: #060911;
      border-top: 1px solid var(--border);
      flex-shrink: 0;
    }
    .log-toggle {
      width: 100%;
      padding: 7px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: transparent;
      border: 0;
      color: var(--text-muted);
      font-size: 12px;
      cursor: pointer;
    }
    .log-toggle:hover { color: #f8fafc; background: rgba(255, 255, 255, 0.02); }
    .log-body {
      display: none;
      max-height: 145px;
      overflow-y: auto;
      padding: 6px 16px 10px;
      font-family: var(--mono);
      font-size: 11.5px;
      color: #94a3b8;
      border-top: 1px solid var(--border);
    }
    .log-drawer.open .log-body { display: block; }
    .log-line { padding: 2px 0; border-bottom: 1px dashed rgba(148, 163, 184, 0.08); }
    .log-line.ok { color: #34d399; }
    .log-line.warn { color: #fbbf24; }
    .log-line.err { color: #f87171; }
    /* Modal Overlay */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(2, 6, 23, 0.72);
      display: none;
      align-items: center;
      justify-content: center;
      z-index: 999;
      padding: 16px;
    }
    .modal-backdrop.open { display: flex; }
    .modal-card {
      width: min(500px, 100%);
      background: #0f172a;
      border: 1px solid rgba(148, 163, 184, 0.25);
      border-radius: 14px;
      padding: 18px 20px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
      display: flex;
      flex-direction: column;
      gap: 13px;
    }
    .modal-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .modal-title {
      display: flex;
      align-items: center;
      gap: 9px;
      font-size: 15.5px;
      font-weight: 700;
      color: #f8fafc;
    }
    .modal-close {
      background: transparent;
      border: 0;
      color: var(--text-muted);
      font-size: 18px;
      cursor: pointer;
    }
    .modal-checks {
      background: #070b14;
      border: 1px solid var(--border);
      border-radius: 9px;
      padding: 11px 13px;
      font-family: var(--mono);
      font-size: 12px;
      color: #cbd5e1;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .pass-tag { color: #34d399; font-weight: 600; }
    .fail-tag { color: #f87171; font-weight: 600; }
  </style>
</head>
<body>
  <div class="app-wrap">
    <div class="main-row">
      <aside class="sidebar">
        <div>
          <div class="brand-title" data-i18n="appTitle">Codex Unlimit 助手</div>
          <div style="margin-top:8px;">
            <span class="status-pill"><span class="dot"></span><span data-i18n="freeBadge">本機免卡密永久解鎖</span></span>
          </div>
        </div>

        <nav class="nav-list" role="tablist">
          <button type="button" class="nav-btn active" data-tab="base" id="navBase">
            <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 18v3"/></svg>
            <span data-i18n="navBase">底座檢測</span>
          </button>
          <button type="button" class="nav-btn" data-tab="deploy" id="navDeploy">
            <svg viewBox="0 0 24 24"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/></svg>
            <span data-i18n="navDeploy">一鍵部署</span>
          </button>
          <button type="button" class="nav-btn" data-tab="auth" id="navAuth">
            <svg viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            <span data-i18n="navAuth">授權與配額</span>
          </button>
          <button type="button" class="nav-btn" data-tab="toolbox" id="navToolbox">
            <svg viewBox="0 0 24 24"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>
            <span data-i18n="navToolbox">售後工具箱</span>
          </button>
        </nav>

        <div class="sidebar-footer">
          <div class="meta-row">
            <span id="versionText">v${escapeHtml(version)}</span>
            <select class="lang-select" id="langSelect" aria-label="Language">
              <option value="zh-Hant">繁體中文</option>
              <option value="zh-Hans">简体中文</option>
              <option value="en">English</option>
            </select>
          </div>
          <button type="button" class="btn btn-sm" id="recheckAllBtn" data-i18n="recheckBtn">↻ 重新檢測狀態</button>
          <a class="btn btn-sm" href="/" data-i18n="openWorkbenchLink">打開網頁工作台 (/)</a>
        </div>
      </aside>

      <main class="stage">
        <!-- Stage 1: Base Check -->
        <section class="tab-pane active" id="tabBase">
          <div class="stage-head">
            <div>
              <h1 data-i18n="baseTitle">階段 1：最小運行底座檢測與自動準備</h1>
              <p class="stage-sub" data-i18n="baseSub">無須卡密與第三方遠端中轉，直接檢測本機 Node.js、Dot-Astra 網關與官方 OpenAI Codex 桌面端環境。</p>
            </div>
            <button type="button" class="btn btn-sm" id="btnRecheckBase" data-i18n="recheckShort">重新檢測</button>
          </div>

          <div class="grid-2">
            <div class="card">
              <div class="card-head">
                <div class="card-title" data-i18n="cardNode">Node.js 運行環境</div>
                <span class="badge ok" id="badgeNode">檢測中</span>
              </div>
              <div class="card-detail" id="detailNode">--</div>
              <div class="card-note" data-i18n="cardNodeNote">要求 Node.js 22.15+ 或 24 LTS</div>
            </div>

            <div class="card">
              <div class="card-head">
                <div class="card-title" data-i18n="cardGateway">Dot-Astra 本地連接器</div>
                <span class="badge ok" id="badgeGateway">運行中</span>
              </div>
              <div class="card-detail" id="detailGateway">${escapeHtml(openAiBaseUrl)}</div>
              <div class="card-note" data-i18n="cardGatewayNote">0% 配額 Dot 子代理通道 · 憑證不出本機</div>
            </div>

            <div class="card">
              <div class="card-head">
                <div class="card-title" data-i18n="cardCodexApp">系統與官方 Codex CLI</div>
                <span class="badge info" id="badgeCodexApp">檢測中</span>
              </div>
              <div class="card-detail" id="detailCodexApp">--</div>
              <div class="card-note" id="noteCodexApp">--</div>
            </div>

            <div class="card">
              <div class="card-head">
                <div class="card-title" data-i18n="cardConfig">網路源與本地配置</div>
                <span class="badge" id="badgeConfig">檢測中</span>
              </div>
              <div class="card-detail" id="detailConfig">--</div>
              <div class="card-note" id="noteConfig">修改前自動 SHA-256 備份 ~/.codex/config.toml</div>
            </div>
          </div>

          <div class="banner">
            <span data-i18n="zeroTrustNote">免卡密 · 零遠端伺服器轉發 · 完整保留現有 MCP Servers、Plugins 與 ~/.codex/auth.json</span>
            <button type="button" class="btn btn-green" id="goToDeployBtn" data-i18n="goDeployBtn">底座已就緒，進入一鍵部署 →</button>
          </div>
        </section>

        <!-- Stage 2: One-Click Deploy -->
        <section class="tab-pane" id="tabDeploy">
          <div class="stage-head">
            <div>
              <h1 data-i18n="deployTitle">一鍵部署嚮導（對接官方 Codex 桌面端）</h1>
              <p class="stage-sub" data-i18n="deploySub">一鍵將官方 OpenAI Codex 桌面版與 CLI 切換到本機 Dot-Astra 網關，直接在官方介面使用 GPT-6.3 Astra Ultra。</p>
            </div>
          </div>

          <div class="card">
            <div class="card-head">
              <div class="card-title" data-i18n="doctorHeading">官方環境體檢 (dot-astra doctor --json)</div>
              <span class="badge ok" id="badgeDoctorAll">全部就緒</span>
            </div>
            <div class="mini-grid">
              <div class="mini-box">
                <span class="mini-label">Node.js</span>
                <span class="mini-val" id="docNodeVal">--</span>
              </div>
              <div class="mini-box">
                <span class="mini-label">Codex Unlimit Gateway</span>
                <span class="mini-val" id="docGwVal">--</span>
              </div>
              <div class="mini-box">
                <span class="mini-label">Official Codex Desktop</span>
                <span class="mini-val" id="docDesktopVal">--</span>
              </div>
              <div class="mini-box">
                <span class="mini-label">Codex Runtime CLI</span>
                <span class="mini-val" id="docCliVal">--</span>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-head">
              <div class="card-title" data-i18n="acctStatusTitle">ChatGPT / Codex 帳戶登錄狀態</div>
              <div style="display:flex; align-items:center; gap:8px;">
                <span class="badge ok" id="badgeAuthStatus">檢查中</span>
                <button type="button" class="btn btn-sm" id="btnProbeUpstream" data-i18n="probeBtn">檢測上游與額度</button>
              </div>
            </div>
            <div class="card-detail" id="detailAuthStatus">Logged in status pending...</div>
          </div>

          <div class="card">
            <div class="card-head">
              <div class="card-title" data-i18n="deployOptsTitle">部署選項</div>
              <span class="badge" id="badgeConnMode">--</span>
            </div>
            <div class="opt-list">
              <label class="opt-row">
                <input type="checkbox" checked disabled />
                <span data-i18n="optBackup">修改配置前自動備份 ~/.codex/config.toml（保留現有 MCP 與外掛設定）</span>
              </label>
              <label class="opt-row">
                <input type="checkbox" id="chkSetDefaultModel" checked />
                <span data-i18n="optSetModel">預設將模型與推理強度設為 model = "gpt-6.3-astra" / "ultra"</span>
              </label>
              <label class="opt-row">
                <input type="checkbox" id="chkAutoRestartCodex" />
                <span data-i18n="optRestartCodex">部署完成後自動重啟官方 Codex 桌面端（勾選前請先儲存 Codex 內未完成工作）</span>
              </label>
            </div>
            <div class="action-bar" style="margin-top:6px;">
              <button type="button" class="btn btn-primary" id="btnStartDeploy" data-i18n="btnDeploy">▷ 開始一鍵部署（接管 Codex）</button>
              <button type="button" class="btn" id="btnSelfTest" data-i18n="btnSelfTest">⚡ 連接測試</button>
              <button type="button" class="btn btn-danger" id="btnRestoreCodex" data-i18n="btnRestore">↺ 恢復原始官方連接</button>
            </div>
          </div>
        </section>

        <!-- Stage 3: Auth & Quota -->
        <section class="tab-pane" id="tabAuth">
          <div class="stage-head">
            <div>
              <h1 data-i18n="authTitle">授權與配額中心</h1>
              <p class="stage-sub" data-i18n="authSub">純本機無卡密授權：所有 API 與 Codex 請求皆在本機 127.0.0.1 經由 Dot 子代理與隔離空間轉發，不會把任何 Token 傳給外部伺服器。</p>
            </div>
            <button type="button" class="btn btn-sm" id="btnRefreshQuotaTab" data-i18n="refreshQuotaBtn">重新查詢上游額度</button>
          </div>

          <div class="grid-2">
            <div class="card">
              <div class="card-head">
                <div class="card-title" data-i18n="cardLicense">本機授權模式</div>
                <span class="badge ok">PERMANENT FREE</span>
              </div>
              <div class="card-detail">Mode: Local Zero-Key-Card · Zero Third-Party Proxy</div>
              <div class="card-note" data-i18n="cardLicenseNote">免購買小時卡密、無設備數量上限、無 Token 外流風險。</div>
            </div>
            <div class="card">
              <div class="card-head">
                <div class="card-title" data-i18n="cardQuotaLive">ChatGPT 帳戶額度即時狀態</div>
                <span class="badge info" id="badgePlanType">--</span>
              </div>
              <div class="card-detail" id="detailQuotaLive">點擊「重新查詢上游額度」以取得即時 5h / 7d 窗口用量</div>
              <div class="card-note" id="noteComputerLive">電腦裝置：--</div>
            </div>
          </div>

          <div class="card">
            <div class="card-head">
              <div class="card-title" data-i18n="cardManualToml">手動配置範本 (~/.codex/config.toml)</div>
              <button type="button" class="btn btn-sm" id="btnCopyToml" data-i18n="copyBtn">複製配置</button>
            </div>
            <pre class="code-pre" id="manualTomlPre"></pre>
          </div>
        </section>

        <!-- Stage 4: Toolbox & Diagnostics -->
        <section class="tab-pane" id="tabToolbox">
          <div class="stage-head">
            <div>
              <h1 data-i18n="toolboxTitle">售後與排障工具箱</h1>
              <p class="stage-sub" data-i18n="toolboxSub">安全管理官方 Codex 桌面端進程、開機背景啟動、配置目錄開啟與一鍵脫敏診斷匯出。</p>
            </div>
          </div>

          <div class="card">
            <div class="card-head">
              <div class="card-title" data-i18n="cardDesktopCtrl">官方 OpenAI Codex 桌面端控制</div>
              <span class="badge" id="badgeDesktopProc">未偵測</span>
            </div>
            <div class="action-bar">
              <button type="button" class="btn btn-green btn-sm" id="btnAppOpen" data-i18n="btnAppOpen">開啟官方 Codex</button>
              <button type="button" class="btn btn-sm" id="btnAppRestart" data-i18n="btnAppRestart">安全重啟 Codex</button>
              <button type="button" class="btn btn-danger btn-sm" id="btnAppForceRestart" data-i18n="btnAppForce">強制結束並重開</button>
              <button type="button" class="btn btn-sm" id="btnOpenCodexDir" data-i18n="btnOpenDir">打開 ~/.codex 目錄</button>
            </div>
            <label class="opt-row" style="margin-top:4px;">
              <input type="checkbox" id="chkStartupBoot" />
              <span data-i18n="chkStartupLabel">開機登入時於背景無閃爍自動啟動 Dot-Astra 本地網關（HKCU Run + 啟動捷徑 + 守護偵測）</span>
            </label>
          </div>

          <div class="card">
            <div class="card-head">
              <div class="card-title" data-i18n="cardDiag">脫敏診斷報告 (自動遮罩 Token、Email 與使用者帳號)</div>
              <div style="display:flex; gap:8px;">
                <button type="button" class="btn btn-sm" id="btnRefreshDiag" data-i18n="btnGenDiag">產生診斷報告</button>
                <button type="button" class="btn btn-primary btn-sm" id="btnCopyDiag" data-i18n="btnCopyDiag">複製報告</button>
              </div>
            </div>
            <pre class="code-pre" id="diagPre">{ "status": "點擊「產生診斷報告」檢視脫敏資訊..." }</pre>
          </div>
        </section>
      </main>
    </div>

    <!-- Bottom Live Log Drawer -->
    <div class="log-drawer" id="logDrawer">
      <button type="button" class="log-toggle" id="logToggleBtn">
        <span id="logSummaryLabel">› 即時日誌 (0)</span>
        <span data-i18n="clearLogsHint">點擊展開 / 收合</span>
      </button>
      <div class="log-body" id="logBody"></div>
    </div>
  </div>

  <!-- Connection Test Success Modal -->
  <div class="modal-backdrop" id="resultModal">
    <div class="modal-card">
      <div class="modal-head">
        <div class="modal-title" id="modalTitle">連接測試成功</div>
        <button type="button" class="modal-close" id="modalCloseBtn" aria-label="Close">×</button>
      </div>
      <div id="modalSubtitle" style="font-size:12.8px; color:#cbd5e1;"></div>
      <div class="modal-checks" id="modalChecks"></div>
      <div class="action-right">
        <button type="button" class="btn btn-sm" id="modalOpenCodexBtn" data-i18n="btnAppOpen">開啟官方 Codex</button>
        <button type="button" class="btn btn-primary btn-sm" id="modalOkBtn" data-i18n="modalOk">我知道了</button>
      </div>
    </div>
  </div>

  <script>
    const BOOT = ${bootJson};
    const state = {
      lang: BOOT.defaultLang || "zh-Hant",
      activeTab: "base",
      doctor: null,
      logs: [],
    };

    const I18N = {
      "zh-Hant": {
        appTitle: "Codex Unlimit 助手",
        freeBadge: "本機免卡密永久解鎖",
        navBase: "底座檢測",
        navDeploy: "一鍵部署",
        navAuth: "授權與配額",
        navToolbox: "售後工具箱",
        recheckBtn: "↻ 重新檢測狀態",
        openWorkbenchLink: "打開網頁工作台 (/)",
        baseTitle: "階段 1：最小運行底座檢測與自動準備",
        baseSub: "無須卡密與第三方遠端中轉，直接檢測本機 Node.js、Dot-Astra 網關與官方 OpenAI Codex 桌面端環境。",
        recheckShort: "重新檢測",
        cardNode: "Node.js 運行環境",
        cardNodeNote: "要求 Node.js 22.15+ 或 24 LTS",
        cardGateway: "Dot-Astra 本地連接器",
        cardGatewayNote: "0% 配額 Dot 子代理通道 · 憑證不出本機",
        cardCodexApp: "系統與官方 Codex CLI",
        cardConfig: "網路源與本地配置",
        zeroTrustNote: "免卡密 · 零遠端伺服器轉發 · 完整保留現有 MCP Servers、Plugins 與 ~/.codex/auth.json",
        goDeployBtn: "底座已就緒，進入一鍵部署 →",
        deployTitle: "一鍵部署嚮導（對接官方 Codex 桌面端）",
        deploySub: "一鍵將官方 OpenAI Codex 桌面版與 CLI 切換到本機 Dot-Astra 網關，直接在官方介面使用 GPT-6.3 Astra Ultra。",
        doctorHeading: "官方環境體檢 (dot-astra doctor --json)",
        acctStatusTitle: "ChatGPT / Codex 帳戶登錄狀態",
        probeBtn: "檢測上游與額度",
        deployOptsTitle: "部署選項",
        optBackup: "修改配置前自動備份 ~/.codex/config.toml（保留現有 MCP 與外掛設定）",
        optSetModel: "預設將模型與推理強度設為 model = \\"gpt-6.3-astra\\" / \\"ultra\\"",
        optRestartCodex: "部署完成後自動重啟官方 Codex 桌面端（勾選前請先儲存 Codex 內未完成工作）",
        btnDeploy: "▷ 開始一鍵部署（接管 Codex）",
        btnSelfTest: "⚡ 連接測試",
        btnRestore: "↺ 恢復原始官方連接",
        authTitle: "授權與配額中心",
        authSub: "純本機無卡密授權：所有 API 與 Codex 請求皆在本機 127.0.0.1 經由 Dot 子代理轉發，不會把任何 Token 傳給外部伺服器。",
        refreshQuotaBtn: "重新查詢上游額度",
        cardLicense: "本機授權模式",
        cardLicenseNote: "免購買小時卡密、無設備數量上限、無 Token 外流風險。",
        cardQuotaLive: "ChatGPT 帳戶額度即時狀態",
        cardManualToml: "手動配置範本 (~/.codex/config.toml)",
        copyBtn: "複製配置",
        toolboxTitle: "售後與排障工具箱",
        toolboxSub: "安全管理官方 Codex 桌面端進程、開機背景啟動、配置目錄開啟與一鍵脫敏診斷匯出。",
        cardDesktopCtrl: "官方 OpenAI Codex 桌面端控制",
        btnAppOpen: "開啟官方 Codex",
        btnAppRestart: "安全重啟 Codex",
        btnAppForce: "強制結束並重開",
        btnOpenDir: "打開 ~/.codex 目錄",
        chkStartupLabel: "開機登入時於背景無閃爍自動啟動 Dot-Astra 本地網關（HKCU Run + 啟動捷徑 + 守護偵測）",
        cardDiag: "脫敏診斷報告 (自動遮罩 Token、Email 與使用者帳號)",
        btnGenDiag: "產生診斷報告",
        btnCopyDiag: "複製報告",
        clearLogsHint: "點擊展開 / 收合",
        modalOk: "我知道了",
      },
      "zh-Hans": {
        appTitle: "Codex Unlimit 助手",
        freeBadge: "本地免卡密永久解锁",
        navBase: "底座检测",
        navDeploy: "一键部署",
        navAuth: "授权与配额",
        navToolbox: "售后工具箱",
        recheckBtn: "↻ 重新检测状态",
        openWorkbenchLink: "打开网页工作台 (/)",
        baseTitle: "阶段 1：最小运行底座检测与自动准备",
        baseSub: "无需卡密与第三方远程中转，直接检测本地 Node.js、Dot-Astra 网关与官方 OpenAI Codex 桌面端环境。",
        recheckShort: "重新检测",
        cardNode: "Node.js 运行环境",
        cardNodeNote: "要求 Node.js 22.15+ 或 24 LTS",
        cardGateway: "Dot-Astra 本地连接器",
        cardGatewayNote: "0% 配额 Dot 子代理通道 · 凭证不出本地",
        cardCodexApp: "系统与官方 Codex CLI",
        cardConfig: "网络源与本地配置",
        zeroTrustNote: "免卡密 · 零远程服务器转发 · 完整保留现有 MCP Servers、Plugins 与 ~/.codex/auth.json",
        goDeployBtn: "底座已就绪，进入一键部署 →",
        deployTitle: "一键部署向导（对接官方 Codex 桌面端）",
        deploySub: "一键将官方 OpenAI Codex 桌面版与 CLI 切换到本地 Dot-Astra 网关，直接在官方界面使用 GPT-6.3 Astra Ultra。",
        doctorHeading: "官方环境体检 (dot-astra doctor --json)",
        acctStatusTitle: "ChatGPT / Codex 账户登录状态",
        probeBtn: "检测上游与额度",
        deployOptsTitle: "部署选项",
        optBackup: "修改配置前自动备份 ~/.codex/config.toml（保留现有 MCP 与插件设置）",
        optSetModel: "默认将模型与推理强度设为 model = \\"gpt-6.3-astra\\" / \\"ultra\\"",
        optRestartCodex: "部署完成后自动重启官方 Codex 桌面端（勾选前请先保存未完成工作）",
        btnDeploy: "▷ 开始一键部署（接管 Codex）",
        btnSelfTest: "⚡ 连接测试",
        btnRestore: "↺ 恢复原始官方连接",
        authTitle: "授权与配额中心",
        authSub: "纯本地免卡密授权：所有 API 与 Codex 请求均在本地 127.0.0.1 经由 Dot 子代理转发，绝不向外部服务器上传 Token。",
        refreshQuotaBtn: "重新查询上游额度",
        cardLicense: "本地授权模式",
        cardLicenseNote: "免购买卡密、无设备数量上限、无 Token 泄露风险。",
        cardQuotaLive: "ChatGPT 账户额度实时状态",
        cardManualToml: "手动配置模板 (~/.codex/config.toml)",
        copyBtn: "复制配置",
        toolboxTitle: "售后与排障工具箱",
        toolboxSub: "安全管理官方 Codex 桌面端进程、开机自启后台网关、打开配置目录与一键脱敏诊断导出。",
        cardDesktopCtrl: "官方 OpenAI Codex 桌面端控制",
        btnAppOpen: "开启官方 Codex",
        btnAppRestart: "安全重启 Codex",
        btnAppForce: "强制结束并重开",
        btnOpenDir: "打开 ~/.codex 目录",
        chkStartupLabel: "开机登录时在后台无闪烁自动启动 Dot-Astra 本地网关（HKCU Run + 启动快捷方式 + 守护检测）",
        cardDiag: "脱敏诊断报告 (自动遮罩 Token、Email 与用户名)",
        btnGenDiag: "生成诊断报告",
        btnCopyDiag: "复制报告",
        clearLogsHint: "点击展开 / 收起",
        modalOk: "我知道了",
      },
      en: {
        appTitle: "Codex Unlimit Helper",
        freeBadge: "Local Free · Zero Key Card",
        navBase: "Base Check",
        navDeploy: "One-Click Deploy",
        navAuth: "Auth & Quota",
        navToolbox: "Toolbox",
        recheckBtn: "↻ Re-check All",
        openWorkbenchLink: "Open Web Workbench (/)",
        baseTitle: "Stage 1: Runtime Base Check & Readiness",
        baseSub: "Verify local Node.js, Dot-Astra local gateway, and Official OpenAI Codex Desktop without activation keys or remote proxies.",
        recheckShort: "Re-check",
        cardNode: "Node.js Runtime",
        cardNodeNote: "Requires Node.js 22.15+ or 24 LTS",
        cardGateway: "Dot-Astra Local Connector",
        cardGatewayNote: "0%-quota Dot subagent channel · tokens stay local",
        cardCodexApp: "OS & Official Codex CLI",
        cardConfig: "Local Codex Configuration",
        zeroTrustNote: "Zero key cards · Zero external token uploads · Preserves existing MCP Servers & ~/.codex/auth.json",
        goDeployBtn: "Base Ready — Continue to Deploy →",
        deployTitle: "One-Click Deploy Wizard (Official Codex Desktop)",
        deploySub: "Point Official OpenAI Codex Desktop & CLI to local Dot-Astra Gateway so you can select GPT-6.3 Astra Ultra natively.",
        doctorHeading: "Environment Doctor (dot-astra doctor --json)",
        acctStatusTitle: "ChatGPT / Codex Sign-In Status",
        probeBtn: "Probe Upstream & Quota",
        deployOptsTitle: "Deployment Options",
        optBackup: "Backup ~/.codex/config.toml before editing (keeps all MCP servers & plugins)",
        optSetModel: "Set default model = \\"gpt-6.3-astra\\" and effort = \\"ultra\\"",
        optRestartCodex: "Restart Official Codex Desktop automatically after applying config",
        btnDeploy: "▷ Start One-Click Deploy",
        btnSelfTest: "⚡ Connection Self-Test",
        btnRestore: "↺ Restore Official Default",
        authTitle: "Local Authorization & Quota",
        authSub: "100% local open-source authorization: zero time-limited keys and zero external server relays.",
        refreshQuotaBtn: "Refresh Upstream Quota",
        cardLicense: "Authorization Mode",
        cardLicenseNote: "No paid keys, no device limits, zero token exfiltration.",
        cardQuotaLive: "Live ChatGPT Account Quota",
        cardManualToml: "Manual Config Snippet (~/.codex/config.toml)",
        copyBtn: "Copy Snippet",
        toolboxTitle: "Maintenance & Diagnostics Toolbox",
        toolboxSub: "Safely manage Official Codex Desktop, startup shortcut, config folder, and redacted diagnostics.",
        cardDesktopCtrl: "Official OpenAI Codex Desktop Controls",
        btnAppOpen: "Open Codex",
        btnAppRestart: "Safe Restart",
        btnAppForce: "Force Restart",
        btnOpenDir: "Open ~/.codex Folder",
        chkStartupLabel: "Start Dot-Astra local gateway silently on Windows sign-in (HKCU Run + Startup + Watchdog)",
        cardDiag: "Sanitized Diagnostics Report (JWTs, keys & emails redacted)",
        btnGenDiag: "Generate Report",
        btnCopyDiag: "Copy Report",
        clearLogsHint: "Click to toggle",
        modalOk: "Got it",
      },
    };

    const el = (id) => document.getElementById(id);

    function t(key) {
      const pack = I18N[state.lang] || I18N["zh-Hant"];
      return pack[key] || I18N.en[key] || key;
    }

    function applyI18n() {
      const nodes = document.querySelectorAll("[data-i18n]");
      for (let i = 0; i < nodes.length; i++) {
        const k = nodes[i].getAttribute("data-i18n");
        if (k) nodes[i].textContent = t(k);
      }
      if (el("langSelect")) el("langSelect").value = state.lang;
    }

    function addLog(msg, level = "info") {
      const ts = new Date().toTimeString().slice(0, 8);
      state.logs.unshift({ ts, msg: String(msg || ""), level });
      if (state.logs.length > 60) state.logs.length = 60;
      const lbl = el("logSummaryLabel");
      if (lbl) lbl.textContent = "› 即時日誌 (" + state.logs.length + ")";
      const body = el("logBody");
      if (body) {
        body.innerHTML = "";
        for (const item of state.logs) {
          const line = document.createElement("div");
          line.className = "log-line " + item.level;
          line.textContent = "[" + item.ts + "] " + item.msg;
          body.appendChild(line);
        }
      }
    }

    function setTab(tabName) {
      state.activeTab = tabName;
      const navBtns = document.querySelectorAll(".nav-btn");
      for (let i = 0; i < navBtns.length; i++) {
        navBtns[i].classList.toggle("active", navBtns[i].getAttribute("data-tab") === tabName);
      }
      const map = { base: "tabBase", deploy: "tabDeploy", auth: "tabAuth", toolbox: "tabToolbox" };
      for (const k of Object.keys(map)) {
        const sec = el(map[k]);
        if (sec) sec.classList.toggle("active", k === tabName);
      }
    }

    function setBadge(id, text, cls) {
      const node = el(id);
      if (!node) return;
      node.textContent = text;
      node.className = "badge " + (cls || "");
    }

    function renderDoctor(doc) {
      state.doctor = doc;
      if (!doc) return;

      // Stage 1 cards
      setBadge("badgeNode", doc.node?.ok ? doc.node.version : "Version Warn", doc.node?.ok ? "ok" : "warn");
      el("detailNode").textContent = doc.node?.execPath || "--";

      setBadge("badgeGateway", "PID " + (doc.gateway?.pid || "--"), "ok");
      el("detailGateway").textContent = doc.gateway?.baseUrl || BOOT.openAiBaseUrl;

      const codex = doc.codex || {};
      const cliSummary = codex.cliVersion || (codex.cliInstalled ? "codex-cli detected" : "CLI 未安裝");
      setBadge("badgeCodexApp", codex.desktopInstalled ? "已偵測官方版本" : "僅 API / 未裝桌面版", codex.desktopInstalled ? "ok" : "warn");
      el("detailCodexApp").textContent =
        (codex.platform || "") + " / " + (codex.arch || "") + " · " +
        (codex.desktopInstalled ? ("Desktop " + (codex.desktopVersion || "Installed")) : "Desktop not found") +
        " · " + cliSummary;
      el("noteCodexApp").textContent = codex.cliPath || "可直接使用內建 Web 工作台 (/) 或標準 OpenAI SDK";

      const cfg = doc.config || {};
      setBadge(
        "badgeConfig",
        cfg.connected ? "已接管連接" : (cfg.configExists ? "官方預設" : "尚未建立"),
        cfg.connected ? "ok" : "info",
      );
      el("detailConfig").textContent = cfg.configPath || "~/.codex/config.toml";
      el("noteConfig").textContent = cfg.backupExists
        ? "已偵測備份：" + cfg.backupPath
        : "點擊部署時將自動 SHA-256 備份既有配置";

      // Stage 2 doctor grid
      const allReady = Boolean(doc.node?.ok && doc.gateway?.ok && doc.auth?.authenticated);
      setBadge("badgeDoctorAll", allReady ? "全部就緒" : "待檢查登入", allReady ? "ok" : "warn");
      el("docNodeVal").textContent = doc.node?.version || "--";
      el("docGwVal").textContent = "dot-astra " + (doc.gateway?.version || "2.0.0");
      el("docDesktopVal").textContent = codex.desktopInstalled
        ? ("v" + (codex.desktopVersion || "installed") + (codex.desktopRunning ? " (運行中)" : ""))
        : "Not installed";
      el("docCliVal").textContent = codex.cliVersion || (codex.cliInstalled ? "Installed" : "Not found");

      // Auth box
      const auth = doc.auth || {};
      if (auth.authenticated) {
        const hrs = Math.max(0, Math.round(Number(auth.expiresInSec || 0) / 3600));
        setBadge("badgeAuthStatus", "已登錄 · " + String(auth.planType || "chatgpt").toUpperCase(), "ok");
        el("detailAuthStatus").textContent =
          "Logged in using ChatGPT (本機 ~/.codex/auth.json 有效，剩餘約 " + hrs + " 小時)";
      } else {
        setBadge("badgeAuthStatus", "未登錄或憑證過期", "err");
        el("detailAuthStatus").textContent = auth.error || "請先在官方 Codex 或 chatgpt.com 登入帳號";
      }

      setBadge("badgeConnMode", cfg.connected ? "已連接 Dot-Astra" : "目前：官方預設", cfg.connected ? "ok" : "info");

      // Stage 3 manual snippet & quota
      el("manualTomlPre").textContent = [
        'openai_base_url = "' + (doc.gateway?.baseUrl || BOOT.openAiBaseUrl) + '"',
        'model_provider = "openai"',
        'model = "gpt-6.3-astra"',
        'model_reasoning_effort = "ultra"',
      ].join("\\n");

      const up = doc.upstream || {};
      if (up.quota) {
        setBadge("badgePlanType", String(up.quota.planType || auth.planType || "plus").toUpperCase(), "ok");
        el("detailQuotaLive").textContent =
          "5h 窗口已用 " + up.quota.used5h + "% · 7d 週額度已用 " + up.quota.used7d + "% (Dot 子代理通道：0% 扣額)";
      } else {
        setBadge("badgePlanType", String(auth.planType || "local").toUpperCase(), "info");
      }
      el("noteComputerLive").textContent =
        "本機/遠端電腦：" + (up.computerName || "待探測 (點「檢測上游與額度」)");

      // Stage 4 desktop proc badge
      setBadge(
        "badgeDesktopProc",
        codex.desktopRunning
          ? ("運行中 (PID " + (codex.desktopRunningPids || []).join(", ") + ")")
          : (codex.desktopInstalled ? "已安裝（目前未開啟）" : "未安裝官方桌面端"),
        codex.desktopRunning ? "ok" : (codex.desktopInstalled ? "info" : "warn"),
      );
    }

    async function refreshDoctor(probeUpstream = false) {
      addLog(probeUpstream ? "正在執行環境體檢與上游探測..." : "正在讀取本機底座與 Codex 狀態...");
      try {
        const url = "/api/helper/doctor" + (probeUpstream ? "?probe=1" : "");
        const res = await fetch(url);
        const data = await res.json();
        renderDoctor(data);
        addLog("體檢完成：node=" + (data.node?.version || "") + ", cli=" + (data.codex?.cliVersion || "none") + ", auth=" + Boolean(data.auth?.authenticated), data.ok ? "ok" : "warn");
        return data;
      } catch (err) {
        addLog("體檢失敗：" + err.message, "err");
        return null;
      }
    }

    async function refreshDiagnostics() {
      try {
        const res = await fetch("/api/helper/diagnostics");
        const data = await res.json();
        if (el("chkStartupBoot") && data.startup) {
          el("chkStartupBoot").checked = Boolean(data.startup.enabled);
          el("chkStartupBoot").disabled = !data.startup.supported;
        }
        if (el("diagPre") && data.diagnostics) {
          el("diagPre").textContent = JSON.stringify(data.diagnostics, null, 2);
        }
      } catch (err) {
        addLog("取得診斷報告失敗：" + err.message, "err");
      }
    }

    function openModal(title, subtitle, lines) {
      el("modalTitle").textContent = title;
      el("modalSubtitle").textContent = subtitle || "";
      const box = el("modalChecks");
      box.innerHTML = "";
      for (const item of lines || []) {
        const div = document.createElement("div");
        const tag = document.createElement("span");
        tag.className = item.ok ? "pass-tag" : "fail-tag";
        tag.textContent = item.ok ? "[通過] " : "[注意] ";
        const txt = document.createElement("span");
        txt.textContent = item.label || "";
        div.appendChild(tag);
        div.appendChild(txt);
        box.appendChild(div);
      }
      el("resultModal").classList.add("open");
    }

    async function postHelperJson(endpoint, bodyObj) {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Dot-Astra-Csrf": BOOT.csrfToken,
        },
        body: JSON.stringify(bodyObj || {}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error?.message || data?.message || ("HTTP " + res.status));
      }
      return data;
    }

    // Event Bindings
    const navButtons = document.querySelectorAll(".nav-btn");
    for (let i = 0; i < navButtons.length; i++) {
      navButtons[i].addEventListener("click", () => {
        const tab = navButtons[i].getAttribute("data-tab");
        if (tab) setTab(tab);
        if (tab === "toolbox") void refreshDiagnostics();
      });
    }

    el("langSelect")?.addEventListener("change", () => {
      state.lang = el("langSelect").value || "zh-Hant";
      applyI18n();
    });
    el("recheckAllBtn")?.addEventListener("click", () => void refreshDoctor(true));
    el("btnRecheckBase")?.addEventListener("click", () => void refreshDoctor(false));
    el("goToDeployBtn")?.addEventListener("click", () => setTab("deploy"));
    el("btnProbeUpstream")?.addEventListener("click", () => void refreshDoctor(true));
    el("btnRefreshQuotaTab")?.addEventListener("click", async () => {
      await refreshDoctor(true);
      setTab("auth");
    });

    el("btnStartDeploy")?.addEventListener("click", async () => {
      const btn = el("btnStartDeploy");
      btn.disabled = true;
      addLog("正在寫入 ~/.codex/config.toml 並執行接管...");
      try {
        const res = await postHelperJson("/api/helper/deploy", {
          confirm: true,
          setDefaultModel: Boolean(el("chkSetDefaultModel")?.checked),
          restartDesktop: Boolean(el("chkAutoRestartCodex")?.checked),
        });
        if (res.doctor) renderDoctor(res.doctor);
        addLog("一鍵部署成功！已備份並切換 Codex 連接。", "ok");
        openModal(
          "部署並連接成功",
          res.desktopAction?.attempted
            ? (res.desktopAction.ok ? "已重啟官方 Codex 桌面端，現在可直接選擇 GPT-6.3 Astra Ultra。" : (res.desktopAction.message || "請手動重啟官方 Codex 以套用設定。"))
            : "已將 ~/.codex/config.toml 接管至本地網關，請重啟官方 Codex 桌面端即可使用。",
          res.checks || [],
        );
      } catch (err) {
        addLog("部署失敗：" + err.message, "err");
        alert("部署失敗：" + err.message);
      } finally {
        btn.disabled = false;
      }
    });

    el("btnSelfTest")?.addEventListener("click", async () => {
      const btn = el("btnSelfTest");
      btn.disabled = true;
      addLog("正在執行連接自檢測試...");
      try {
        const res = await postHelperJson("/api/helper/self-test", { confirm: true });
        if (res.doctor) renderDoctor(res.doctor);
        addLog("連接自檢完成：ok=" + Boolean(res.ok), res.ok ? "ok" : "warn");
        openModal(
          res.ok ? "連接測試成功" : "連接測試發現待處理項目",
          res.ok
            ? "Codex Unlimit 連接測試成功，若尚未重啟官方 Codex，請完全退出並重新開啟即可使用！"
            : "部分檢測項目尚未通過，請參考下方明細：",
          res.checks || [],
        );
      } catch (err) {
        addLog("連接測試失敗：" + err.message, "err");
        alert("連接測試失敗：" + err.message);
      } finally {
        btn.disabled = false;
      }
    });

    el("btnRestoreCodex")?.addEventListener("click", async () => {
      const btn = el("btnRestoreCodex");
      btn.disabled = true;
      addLog("正在還原官方原始 config.toml 連接...");
      try {
        const res = await postHelperJson("/api/helper/restore", {
          confirm: true,
          restartDesktop: Boolean(el("chkAutoRestartCodex")?.checked),
        });
        if (res.doctor) renderDoctor(res.doctor);
        addLog("已還原官方原始配置。", "ok");
        openModal("已還原官方連接", "你的 ~/.codex/config.toml 已恢復為部署前的原始狀態。", res.checks || []);
      } catch (err) {
        addLog("還原失敗：" + err.message, "err");
        alert("還原失敗：" + err.message);
      } finally {
        btn.disabled = false;
      }
    });

    async function handleAppAction(action, forceStop = false) {
      addLog("正在執行 Codex 桌面端操作：" + action + (forceStop ? " (force)" : ""));
      try {
        const res = await postHelperJson("/api/helper/codex-app", {
          confirm: true,
          action,
          forceStop,
        });
        addLog("桌面端操作結果：" + (res.ok ? "成功" : (res.message || res.code || "失敗")), res.ok ? "ok" : "warn");
        if (!res.ok && res.message) alert(res.message);
        await refreshDoctor(false);
      } catch (err) {
        addLog("桌面端操作失敗：" + err.message, "err");
        alert(err.message);
      }
    }

    el("btnAppOpen")?.addEventListener("click", () => void handleAppAction("open", false));
    el("modalOpenCodexBtn")?.addEventListener("click", () => void handleAppAction("open", false));
    el("btnAppRestart")?.addEventListener("click", () => void handleAppAction("restart", false));
    el("btnAppForceRestart")?.addEventListener("click", () => void handleAppAction("restart", true));

    el("btnOpenCodexDir")?.addEventListener("click", async () => {
      try {
        await postHelperJson("/api/helper/open-codex-dir", { confirm: true });
        addLog("已開啟 ~/.codex 目錄", "ok");
      } catch (err) {
        addLog("開啟目錄失敗：" + err.message, "err");
      }
    });

    el("chkStartupBoot")?.addEventListener("change", async () => {
      try {
        const res = await postHelperJson("/api/helper/startup", {
          confirm: true,
          enabled: Boolean(el("chkStartupBoot").checked),
        });
        addLog("開機啟動設定已更新：" + Boolean(res.enabled), "ok");
      } catch (err) {
        addLog("開機啟動設定失敗：" + err.message, "err");
        el("chkStartupBoot").checked = !el("chkStartupBoot").checked;
      }
    });

    el("btnRefreshDiag")?.addEventListener("click", () => void refreshDiagnostics());
    el("btnCopyDiag")?.addEventListener("click", async () => {
      try {
        if (navigator.clipboard) await navigator.clipboard.writeText(el("diagPre").textContent || "");
        addLog("已複製脫敏診斷報告至剪貼簿", "ok");
      } catch {}
    });
    el("btnCopyToml")?.addEventListener("click", async () => {
      try {
        if (navigator.clipboard) await navigator.clipboard.writeText(el("manualTomlPre").textContent || "");
        addLog("已複製 config.toml 範本", "ok");
      } catch {}
    });

    el("logToggleBtn")?.addEventListener("click", () => {
      el("logDrawer").classList.toggle("open");
    });
    el("modalCloseBtn")?.addEventListener("click", () => el("resultModal").classList.remove("open"));
    el("modalOkBtn")?.addEventListener("click", () => el("resultModal").classList.remove("open"));

    applyI18n();
    void refreshDoctor(false);
    void refreshDiagnostics();
  </script>
</body>
</html>`;
}
