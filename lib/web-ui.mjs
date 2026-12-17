import path from "node:path";

/**
 * Authentic Windows Codex Desktop 26.x Local Web Workbench for `dot-astra-api` (`GET /`).
 * Features:
 * - 3-zone Codex chrome: 46px glacial-mint icon rail, 234px workspace sidebar (`Codex v`, `New chat`,
 *   `dot`, `Projects`), floating rounded pure-white main sheet, `#e5effc` sky-blue user bubbles,
 *   and `#2e65c0` royal-blue send button.
 * - Clean base Model Picker (`選取模型`, zero `-ultra` model entries) + bottom-right silky-smooth
 *   pointer-capture Reasoning Effort Slider (`low..ultra`, blue -> glowing purple stars at Ultra).
 * - Top-left lightning button (`⚡`) inside effort popover toggles & selects 1×–7× parallel subagents.
 * - Recessed `這台電腦 / 工作` composer header bar + native folder browser dialog (`GET /api/fs/list`).
 * - File & image upload (`+` menu, drag-and-drop, clipboard paste -> `POST /api/uploads`) sending
 *   real local file paths with prompts and preview chips.
 * - Live Codex thinking shimmer ("思考中...") & expandable execution timeline collapsing to
 *   `"處理耗時 X 秒 ›"`, persisted across sessions via `/api/threads` + `localStorage`.
 * - Bottom-left Usage & Account popovers matching Codex Desktop, 4 languages, light/dark/system.
 * - Zero external CDN dependencies, CSP-strict, XSS-hardened, CSRF-protected.
 */

export function pickUiLanguage(acceptLanguage = "") {
  const raw = String(acceptLanguage || "").trim().toLowerCase();
  if (!raw || raw === "*") return "en";

  const tags = raw
    .split(",")
    .map((part) => part.split(";")[0].trim())
    .filter(Boolean);

  for (const tag of tags) {
    if (
      tag === "zh-tw" ||
      tag === "zh-hk" ||
      tag === "zh-mo" ||
      tag.startsWith("zh-hant")
    ) {
      return "zh-Hant";
    }
    if (
      tag === "zh-cn" ||
      tag === "zh-sg" ||
      tag.startsWith("zh-hans") ||
      tag === "zh"
    ) {
      return "zh-Hans";
    }
    if (tag === "ja" || tag.startsWith("ja-")) {
      return "ja";
    }
    if (tag === "en" || tag.startsWith("en-")) {
      return "en";
    }
  }
  return "en";
}

const CODEX_KNOT_PATH =
  "M11.9434 0.430908C13.7624 0.431247 15.4294 1.09161 16.7158 2.18188C17.1422 2.10495 17.584 2.06277 18.0322 2.06274C22.11 2.0642 25.4164 5.37117 25.417 9.44946C25.4169 9.89743 25.3728 10.3366 25.2959 10.762C26.3869 12.0489 27.0486 13.7176 27.0488 15.5374C27.0482 18.7417 25.0061 21.4654 22.1562 22.4885C21.1331 25.3386 18.4094 27.3806 15.2051 27.3811C13.3855 27.3809 11.7185 26.7191 10.4316 25.6282C10.0059 25.705 9.56539 25.7491 9.11719 25.7493C5.03873 25.7487 1.73312 22.4413 1.73242 18.3625C1.73247 17.9141 1.77453 17.4743 1.85156 17.0481C0.83754 15.8516 0.194518 14.3264 0.109375 12.6555L0.0986328 12.2747C0.0989925 9.07057 2.13971 6.34328 4.98926 5.31958C6.01324 2.47012 8.73955 0.430975 11.9434 0.430908ZM11.9434 2.59985C9.53065 2.59992 7.49693 4.23961 6.90137 6.46704C6.80098 6.84049 6.5082 7.13327 6.13477 7.23364C3.90815 7.82949 2.26795 9.86235 2.26758 12.2747C2.26791 13.7154 2.85272 15.0198 3.79785 15.9651C4.07029 16.2386 4.17665 16.6379 4.07715 17.011C3.962 17.4422 3.89948 17.896 3.89941 18.3625C3.90012 21.2437 6.23609 23.5797 9.11719 23.5803C9.58367 23.5802 10.0384 23.5198 10.4697 23.4045L10.6113 23.3762C10.9409 23.3342 11.2757 23.4453 11.5146 23.6838C12.4599 24.6287 13.7645 25.2111 15.2051 25.2112C17.6173 25.2107 19.6506 23.5723 20.2461 21.345L20.292 21.2083C20.4202 20.9003 20.6853 20.6662 21.0127 20.5784C23.2396 19.9828 24.8802 17.9494 24.8809 15.5374C24.8807 14.0967 24.2963 12.7921 23.3516 11.8469C23.0782 11.5733 22.9726 11.1737 23.0723 10.8C23.1875 10.3688 23.2488 9.91531 23.249 9.44946C23.2484 6.56834 20.9112 4.23251 18.0303 4.23169C17.5631 4.23177 17.1084 4.29242 16.6777 4.40747C16.3048 4.50684 15.9063 4.40063 15.6328 4.12817C14.747 3.24249 13.5458 2.67278 12.2129 2.60474L11.9434 2.59985ZM8.25098 9.57251C8.76529 9.26426 9.43267 9.43133 9.74121 9.94556L11.7822 13.3479C11.9883 13.6917 11.9886 14.1223 11.7822 14.4661L9.74121 17.8674C9.43268 18.3811 8.76506 18.5491 8.25098 18.2415C7.73681 17.9329 7.56986 17.2645 7.87793 16.7502L9.58301 13.9055L7.87793 11.0618C7.56977 10.5476 7.7371 9.88117 8.25098 9.57251ZM19.0176 16.2219C19.6172 16.2219 20.103 16.7084 20.1035 17.3079C20.1035 17.9078 19.6175 18.3948 19.0176 18.3948H14.9346C14.3347 18.3948 13.8486 17.9078 13.8486 17.3079C13.849 16.7084 14.335 16.2219 14.9346 16.2219H19.0176Z";

export function renderWebWorkbenchHtml({
  csrfToken,
  serverBaseUrl = "http://127.0.0.1:8787",
  cliDir = path.resolve(import.meta.dirname, ".."),
  defaultWorkspaceDir = "",
  hostname = "",
  requiresApiKey = false,
  acceptLanguage = "",
} = {}) {
  const safeBaseUrl = String(serverBaseUrl || "http://127.0.0.1:8787").replace(/\/+$/, "");
  const defaultLang = pickUiLanguage(acceptLanguage);
  const bootConfigJson = JSON.stringify({
    csrfToken: String(csrfToken || ""),
    serverBaseUrl: safeBaseUrl,
    openAiBaseUrl: `${safeBaseUrl}/v1`,
    cliDir: String(cliDir || ""),
    defaultWorkspaceDir: String(defaultWorkspaceDir || ""),
    hostname: String(hostname || ""),
    defaultPublicAlias: "gpt-6.3-astra-ultra",
    legacyTitle: "Dot Astra Local Workbench",
    requiresApiKey: Boolean(requiresApiKey),
    defaultLang,
  }).replace(/</g, "\\u003c");

  return `<!DOCTYPE html>
<html lang="${defaultLang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Codex Unlimit</title>
  <style>
    :root {
      color-scheme: light dark;
      --chrome-bg: linear-gradient(180deg, #f2fcf9 0%, #f1fafa 100%);
      --chrome-solid: #f2fbfa;
      --sidebar-active: #e4f0ee;
      --sidebar-hover: rgba(15, 23, 42, 0.045);
      --sidebar-thread-text: #262a30;
      --quota-ring-track: #d9dde3;
      --quota-ring-fill: #525760;
      --quota-ring-diamond: #b4b9c2;
      --app-main: #ffffff;
      --app-panel: #ffffff;
      --app-input: #ffffff;
      --top-bar-bg: #f3f4f6;
      --app-text: #111827;
      --app-text-secondary: rgba(17, 24, 39, 0.66);
      --app-text-tertiary: rgba(17, 24, 39, 0.45);
      --app-border: rgba(15, 23, 42, 0.07);
      --app-border-default: rgba(15, 23, 42, 0.11);
      --app-fog: rgba(15, 23, 42, 0.035);
      --app-hover: rgba(15, 23, 42, 0.055);
      --user-bubble: #e5effc;
      --user-bubble-text: #111827;
      --send-blue: #2e65c0;
      --send-blue-hover: #2453a4;
      --pill-bg: #efefef;
      --pill-hover: #e5e7eb;
      --slider-track-unfilled: #e5e7eb;
      --slider-detent: #9ca3af;
      --ultra-purple: #8b5cf6;
      --xhigh-blue: #2563eb;
      --avatar-teal: #10b981;
      --amber-access: #9a5b13;
      --amber-bg: #fff7ed;
      --app-accent: #2563eb;
      --app-accent-soft: rgba(37, 99, 235, 0.11);
      --app-success: #15803d;
      --ok-dot: #16a34a;
      --ok-bg: rgba(21, 128, 61, 0.10);
      --warn: #b45309;
      --warn-bg: rgba(180, 83, 9, 0.10);
      --warn-border: rgba(180, 83, 9, 0.28);
      --app-danger: #b91c1c;
      --err-bg: rgba(185, 28, 28, 0.10);
      --err-border: rgba(185, 28, 28, 0.28);
      --code-bg: #f6f8fa;
      --code-bar: #eef1f5;
      --shadow-sheet: 0 1px 6px rgba(15, 23, 42, 0.04);
      --shadow-pop: 0 12px 32px rgba(15, 23, 42, 0.14);
      --rail-w: 46px;
      --sidebar-w: 234px;
      --ui: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, "Microsoft JhengHei", "PingFang TC", "Noto Sans CJK TC", sans-serif;
      --mono: "Cascadia Code", "JetBrains Mono", ui-monospace, Consolas, monospace;
    }

    @media (prefers-color-scheme: dark) {
      :root:not([data-theme="light"]) {
        --chrome-bg: #15181a;
        --chrome-solid: #15181a;
        --sidebar-active: #252b2e;
        --sidebar-hover: rgba(255, 255, 255, 0.05);
        --sidebar-thread-text: #e5e7eb;
        --quota-ring-track: #343940;
        --quota-ring-fill: #cbd5e1;
        --quota-ring-diamond: #6b7280;
        --app-main: #1c1f22;
        --app-panel: #22262a;
        --app-input: #22262a;
        --top-bar-bg: #292e34;
        --app-text: #eceff4;
        --app-text-secondary: rgba(236, 239, 244, 0.68);
        --app-text-tertiary: rgba(236, 239, 244, 0.46);
        --app-border: rgba(255, 255, 255, 0.07);
        --app-border-default: rgba(255, 255, 255, 0.12);
        --app-fog: rgba(255, 255, 255, 0.045);
        --app-hover: rgba(255, 255, 255, 0.075);
        --user-bubble: #1f3352;
        --user-bubble-text: #f3f6fb;
        --send-blue: #3b82f6;
        --send-blue-hover: #2563eb;
        --pill-bg: #2c3137;
        --pill-hover: #353b42;
        --slider-track-unfilled: #32373e;
        --slider-detent: #6b7280;
        --ultra-purple: #a78bfa;
        --xhigh-blue: #60a5fa;
        --amber-access: #f59e0b;
        --amber-bg: rgba(245, 158, 11, 0.12);
        --app-accent: #3b82f6;
        --app-accent-soft: rgba(59, 130, 246, 0.18);
        --app-success: #4ade80;
        --ok-dot: #22c55e;
        --ok-bg: rgba(74, 222, 128, 0.14);
        --warn: #fbbf24;
        --warn-bg: rgba(251, 191, 36, 0.14);
        --warn-border: rgba(251, 191, 36, 0.30);
        --app-danger: #f87171;
        --err-bg: rgba(248, 113, 113, 0.14);
        --err-border: rgba(248, 113, 113, 0.30);
        --code-bg: #131618;
        --code-bar: #1a1e21;
        --shadow-sheet: 0 2px 10px rgba(0, 0, 0, 0.25);
        --shadow-pop: 0 14px 36px rgba(0, 0, 0, 0.48);
      }
    }

    :root[data-theme="dark"] {
      color-scheme: dark;
      --chrome-bg: #15181a;
      --chrome-solid: #15181a;
      --sidebar-active: #252b2e;
      --sidebar-hover: rgba(255, 255, 255, 0.05);
      --app-main: #1c1f22;
      --app-panel: #22262a;
      --app-input: #22262a;
      --top-bar-bg: #292e34;
      --app-text: #eceff4;
      --app-text-secondary: rgba(236, 239, 244, 0.68);
      --app-text-tertiary: rgba(236, 239, 244, 0.46);
      --app-border: rgba(255, 255, 255, 0.07);
      --app-border-default: rgba(255, 255, 255, 0.12);
      --app-fog: rgba(255, 255, 255, 0.045);
      --app-hover: rgba(255, 255, 255, 0.075);
      --user-bubble: #1f3352;
      --user-bubble-text: #f3f6fb;
      --send-blue: #3b82f6;
      --send-blue-hover: #2563eb;
      --pill-bg: #2c3137;
      --pill-hover: #353b42;
      --slider-track-unfilled: #32373e;
      --slider-detent: #6b7280;
      --ultra-purple: #a78bfa;
      --xhigh-blue: #60a5fa;
      --amber-access: #f59e0b;
      --amber-bg: rgba(245, 158, 11, 0.12);
      --app-accent: #3b82f6;
      --app-accent-soft: rgba(59, 130, 246, 0.18);
      --app-success: #4ade80;
      --ok-dot: #22c55e;
      --ok-bg: rgba(74, 222, 128, 0.14);
      --warn: #fbbf24;
      --warn-bg: rgba(251, 191, 36, 0.14);
      --warn-border: rgba(251, 191, 36, 0.30);
      --app-danger: #f87171;
      --err-bg: rgba(248, 113, 113, 0.14);
      --err-border: rgba(248, 113, 113, 0.30);
      --code-bg: #131618;
      --code-bar: #1a1e21;
      --shadow-sheet: 0 2px 10px rgba(0, 0, 0, 0.25);
      --shadow-pop: 0 14px 36px rgba(0, 0, 0, 0.48);
    }

    :root[data-theme="light"] { color-scheme: light; }

    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; overflow: hidden; }
    body {
      background: var(--chrome-bg);
      color: var(--app-text);
      font: 13.5px/1.55 var(--ui);
      -webkit-font-smoothing: antialiased;
    }
    button, input, textarea, select { font: inherit; color: inherit; }
    button { background: none; border: 0; cursor: pointer; }
    svg { display: block; fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }

    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    .icon-slot {
      display: inline-grid;
      place-items: center;
      width: 16px;
      height: 16px;
      min-width: 16px;
      line-height: 0;
      flex: 0 0 16px;
    }
    .icon-slot > svg { width: 16px; height: 16px; }

    /* Authentic Codex Desktop 3-Zone Chrome */
    .app-shell {
      height: 100dvh;
      width: 100%;
      display: grid;
      grid-template-columns: var(--rail-w) var(--sidebar-w) minmax(0, 1fr);
      background: var(--chrome-bg);
    }

    @media (max-width: 780px) {
      :root { --sidebar-w: 0px; }
      .sidebar {
        position: fixed !important;
        z-index: 60;
        left: var(--rail-w);
        top: 0;
        bottom: 0;
        width: 240px;
        background: var(--chrome-solid);
        transform: translateX(-120%);
        transition: transform 180ms ease;
        box-shadow: var(--shadow-pop);
      }
      body.mobile-sidebar-open .sidebar { transform: translateX(0); }
    }

    /* Far-Left 46px Vertical Icon Rail */
    .icon-rail {
      grid-column: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 10px 0 12px;
      gap: 6px;
      position: relative;
      z-index: 30;
    }
    .rail-btn {
      width: 32px;
      height: 32px;
      display: grid;
      place-items: center;
      border-radius: 9px;
      color: var(--app-text-secondary);
      transition: background 120ms ease, color 120ms ease;
    }
    .rail-btn:hover { background: var(--sidebar-hover); color: var(--app-text); }
    .rail-btn.active {
      background: var(--app-main);
      color: var(--app-text);
      box-shadow: 0 1px 4px rgba(15, 23, 42, 0.08);
    }
    .rail-spacer { flex: 1; }

    .rail-status-btn {
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: #18181b;
      color: #ffffff;
      display: none;
      place-items: center;
      position: relative;
      margin-bottom: 2px;
      transition: transform 120ms ease, filter 120ms ease;
    }
    .rail-status-btn.has-update { display: grid; }
    .rail-status-btn:hover { transform: scale(1.06); filter: brightness(1.1); }
    .status-dot {
      position: absolute;
      right: -2px;
      bottom: -2px;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--ok-dot);
      border: 1.5px solid var(--chrome-solid);
    }

    .rail-usage-btn {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      display: grid;
      place-items: center;
      color: var(--app-text-secondary);
      transition: background 120ms ease;
    }
    .rail-usage-btn:hover, .rail-usage-btn.open {
      background: var(--sidebar-hover);
      color: var(--app-text);
    }
    .rail-usage-btn svg { width: 30px; height: 30px; }

    .rail-avatar-btn {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background: var(--avatar-teal);
      color: #ffffff;
      font-size: 11px;
      font-weight: 600;
      display: grid;
      place-items: center;
      letter-spacing: 0.01em;
      box-shadow: 0 1px 3px rgba(16, 185, 129, 0.28);
    }
    .rail-avatar-btn:hover { filter: brightness(0.95); }

    /* Bottom-Left Codex Usage & Account Popovers */
    .rail-popover {
      position: fixed;
      left: 52px;
      bottom: 14px;
      width: 278px;
      z-index: 200;
      padding: 8px;
      border: 1px solid var(--app-border);
      border-radius: 16px;
      background: var(--app-panel);
      box-shadow: var(--shadow-pop);
      display: none;
      flex-direction: column;
      gap: 2px;
    }
    .rail-popover.open { display: flex; }
    .usage-popover { bottom: 52px; width: 286px; padding: 10px 12px; gap: 4px; }

    .usage-source {
      font-size: 12px;
      color: var(--app-text-tertiary);
      padding: 2px 4px 6px;
    }
    .usage-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 4px;
      font-size: 13px;
      color: var(--app-text);
    }
    .usage-row strong { font-weight: 500; font-variant-numeric: tabular-nums; }
    .usage-mini-track {
      height: 4px;
      border-radius: 999px;
      background: var(--app-fog);
      overflow: hidden;
      margin: 0 4px 6px;
    }
    .usage-mini-fill {
      height: 100%;
      width: 0%;
      border-radius: 999px;
      background: var(--app-text);
      opacity: 0.72;
      transition: width 220ms ease;
    }
    .popover-sep { height: 1px; background: var(--app-border); margin: 4px 0; }

    .account-header {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 8px 8px;
    }
    .account-avatar-lg {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background: var(--avatar-teal);
      color: #ffffff;
      font-size: 11px;
      font-weight: 600;
      display: grid;
      place-items: center;
      flex-shrink: 0;
    }
    .account-title {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .account-title strong {
      font-size: 13.5px;
      font-weight: 580;
      color: var(--app-text);
      line-height: 1.25;
    }
    .account-title small {
      font-size: 12px;
      color: var(--app-text-tertiary);
    }
    .account-status-chips {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 2px 8px 4px;
      font-size: 11px;
      color: var(--app-text-secondary);
    }
    .popover-item-btn {
      width: 100%;
      height: 32px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 0 8px;
      border-radius: 9px;
      font-size: 13px;
      color: var(--app-text);
      text-align: left;
    }
    .popover-item-btn:hover { background: var(--app-hover); }
    .popover-item-left {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      min-width: 0;
    }
    .popover-item-left .icon-slot { color: var(--app-text-secondary); }
    .popover-shortcut { font-size: 11.5px; color: var(--app-text-tertiary); }

    /* 234px Glacial Mint Sidebar */
    aside.sidebar {
      grid-column: 2;
      min-width: 0;
      min-height: 0;
      display: flex;
      flex-direction: column;
      padding: 8px 8px 10px 4px;
      position: relative;
    }
    .sidebar-header {
      height: 38px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 4px 0 8px;
      position: relative;
    }
    .sidebar-brand-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 6px;
      border-radius: 8px;
      color: var(--app-text);
    }
    .sidebar-brand-btn:hover { background: var(--sidebar-hover); }
    .sidebar-brand-btn strong {
      font-size: 17px;
      font-weight: 700;
      letter-spacing: -0.02em;
      line-height: 22px;
    }
    .sidebar-brand-btn .chevron { width: 12px; height: 12px; color: var(--app-text-tertiary); }
    .sidebar-header-icons { display: flex; align-items: center; gap: 2px; }
    .sidebar-icon-btn {
      width: 28px;
      height: 28px;
      display: grid;
      place-items: center;
      border-radius: 8px;
      color: var(--app-text-secondary);
    }
    .sidebar-icon-btn:hover, .sidebar-icon-btn.active { background: var(--sidebar-hover); color: var(--app-text); }
    .sidebar-icon-btn .icon-slot > svg { width: 14px; height: 14px; }

    .sidebar-search-panel {
      position: absolute;
      top: 40px;
      left: 6px;
      right: 4px;
      height: 34px;
      display: none;
      align-items: center;
      gap: 6px;
      padding: 0 8px;
      border: 1px solid var(--app-border-default);
      border-radius: 10px;
      background: var(--app-panel);
      box-shadow: var(--shadow-pop);
      z-index: 40;
    }
    .sidebar-search-panel.open { display: flex; }
    .sidebar-search-panel input {
      min-width: 0;
      flex: 1;
      border: 0;
      outline: 0;
      background: transparent;
      font-size: 12.5px;
      color: var(--app-text);
    }

    .sidebar-primary { display: flex; flex-direction: column; gap: 2px; margin-top: 4px; padding: 0 2px 10px; border-bottom: 1px solid var(--app-border); margin-bottom: 4px; }
    .sidebar-row {
      width: 100%;
      height: 30px;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 0 8px;
      border-radius: 9px;
      color: var(--app-text);
      font-size: 13px;
      text-align: left;
    }
    .sidebar-row:hover { background: var(--sidebar-hover); }
    .sidebar-row.active { background: var(--sidebar-active); font-weight: 500; }
    .sidebar-row .icon-slot { color: var(--app-text-secondary); }
    .sidebar-row .icon-slot > svg { width: 15px; height: 15px; }
    .dot-pill {
      margin-left: auto;
      font-size: 10.5px;
      font-weight: 600;
      padding: 1px 7px;
      border-radius: 999px;
      background: #dbeafe;
      color: #1d4ed8;
      font-variant-numeric: tabular-nums;
    }
    :root[data-theme="dark"] .dot-pill { background: rgba(59, 130, 246, 0.24); color: #93c5fd; }

    .sidebar-projects-btn {
      margin-top: 6px;
      padding: 4px 10px;
      border-radius: 7px;
      font-size: 12.5px;
      font-weight: 500;
      color: var(--app-text-secondary);
      display: inline-flex;
      align-items: center;
      gap: 4px;
      align-self: flex-start;
      transition: background 120ms ease, color 120ms ease;
    }
    .sidebar-projects-btn:hover { background: var(--sidebar-hover); color: var(--app-text); }
    .projects-chev { font-size: 13px; color: var(--app-text-tertiary); line-height: 1; }
    .sidebar-recent-label {
      padding: 14px 10px 4px;
      font-size: 12.5px;
      font-weight: 500;
      color: var(--app-text-tertiary);
    }
    .sidebar-recent-label.compact { padding-top: 8px; }
    .sidebar-more-btn {
      width: 100%;
      height: 30px;
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 0 10px;
      border-radius: 8px;
      color: var(--app-text-tertiary);
      font-size: 13px;
      text-align: left;
      margin-top: 2px;
    }
    .sidebar-more-btn:hover { background: var(--sidebar-hover); color: var(--app-text); }
    .sidebar-more-btn .icon-slot > svg { width: 15px; height: 15px; }
    .sidebar-scroll {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 2px 2px 8px;
      scrollbar-width: thin;
      scrollbar-color: var(--app-border-default) transparent;
    }
    .project-folder-row {
      width: 100%;
      height: 32px;
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 0 8px;
      border-radius: 8px;
      color: var(--app-text);
      font-size: 13.5px;
      font-weight: 550;
      text-align: left;
      margin-top: 4px;
    }
    .project-folder-row:hover { background: var(--sidebar-hover); }
    .project-folder-row .icon-slot { color: var(--app-text-secondary); }
    .project-folder-row .icon-slot > svg { width: 15px; height: 15px; }

    .thread-list { display: flex; flex-direction: column; gap: 1px; margin-top: 2px; }
    .thread-list.collapsed { display: none; }
    .thread-item {
      width: 100%;
      height: 32px;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 0 8px 0 26px;
      border-radius: 9px;
      color: var(--sidebar-thread-text);
      text-align: left;
    }
    .thread-item.flat { padding-left: 10px; }
    .thread-item:hover { background: var(--sidebar-hover); color: var(--app-text); }
    .thread-item.active { background: var(--sidebar-active); color: var(--app-text); font-weight: 550; }
    .thread-name { min-width: 0; flex: 1; font-size: 13.5px; font-weight: 450; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .thread-delete {
      display: none;
      width: 20px;
      height: 20px;
      place-items: center;
      border-radius: 5px;
      color: var(--app-text-tertiary);
      flex-shrink: 0;
    }
    .thread-item:hover .thread-delete { display: inline-grid; }
    .thread-delete:hover { background: var(--app-hover); color: var(--app-danger); }

    /* Pure-White Floating Main Sheet */
    .main-sheet {
      grid-column: 3;
      min-width: 0;
      min-height: 0;
      margin: 6px 0 0 0;
      border-radius: 14px 0 0 0;
      border-top: 1px solid var(--app-border);
      border-left: 1px solid var(--app-border);
      background: var(--app-main);
      box-shadow: var(--shadow-sheet);
      display: flex;
      flex-direction: column;
      position: relative;
      overflow: hidden;
    }
    .sheet-workspace {
      flex: 1;
      min-height: 0;
      min-width: 0;
      display: flex;
      flex-direction: row;
      position: relative;
      overflow: hidden;
    }
    #chatView {
      flex: 1 1 52%;
      min-width: 280px;
      min-height: 0;
      display: flex;
      flex-direction: column;
      position: relative;
      overflow: hidden;
    }
    body.pane-open.pane-maximized #chatView,
    body.pane-open.pane-maximized .split-resizer { display: none !important; }
    .split-resizer {
      display: none;
      width: 5px;
      flex: 0 0 5px;
      cursor: col-resize;
      background: transparent;
      border-left: 1px solid var(--app-border);
      transition: background 120ms ease;
    }
    .split-resizer:hover, .split-resizer.dragging { background: var(--app-accent-soft); }
    body.pane-open .split-resizer { display: block; }
    @media (max-width: 900px) { .split-resizer { display: none !important; } }

    .split-pane {
      display: none;
      flex: 0 0 var(--split-w, 50%);
      min-width: 280px;
      max-width: 100%;
      min-height: 0;
      flex-direction: column;
      background: var(--app-main);
      overflow: hidden;
    }
    body.pane-open .split-pane { display: flex; }
    body.pane-open.pane-maximized .split-pane { flex: 1 1 100% !important; width: 100%; }
    @media (max-width: 900px) {
      body.pane-open .split-pane { position: absolute; inset: 46px 0 0 0; z-index: 45; flex: 1 1 100%; min-width: 0; }
    }

    /* Dark Codex Tooltip (顯示分頁 Ctrl+Shift+B) */
    .has-codex-tip { position: relative; }
    .codex-tip-pill {
      position: absolute;
      top: calc(100% + 7px);
      right: 0;
      z-index: 90;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 5px 10px;
      border-radius: 999px;
      background: #1f2226;
      color: #f9fafb;
      font-size: 12px;
      font-weight: 500;
      white-space: nowrap;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.22);
      opacity: 0;
      pointer-events: none;
      transform: translateY(-2px);
      transition: opacity 130ms ease, transform 130ms ease;
    }
    .has-codex-tip:hover .codex-tip-pill,
    .has-codex-tip:focus-visible .codex-tip-pill {
      opacity: 1;
      transform: translateY(0);
    }
    .codex-tip-kbd {
      padding: 1px 7px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.14);
      color: #e5e7eb;
      font-size: 11px;
      font-family: var(--ui);
    }

    /* Right Split-Pane Tabs, New Tab Launcher, Files, Terminal, Page, Browser, Side Chat */
    .split-tabbar {
      height: 44px;
      flex: 0 0 44px;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 0 12px;
      border-bottom: 1px solid var(--app-border);
      background: var(--app-main);
    }
    .split-tabs-scroll {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: center;
      gap: 4px;
      overflow-x: auto;
      scrollbar-width: none;
    }
    .split-tab-pill {
      height: 30px;
      max-width: 195px;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 0 8px 0 10px;
      border-radius: 999px;
      font-size: 12.5px;
      color: var(--app-text-secondary);
      background: transparent;
      flex-shrink: 0;
      transition: background 110ms ease, color 110ms ease;
    }
    .split-tab-pill:hover { background: var(--app-fog); color: var(--app-text); }
    .split-tab-pill.active {
      background: var(--pill-bg);
      color: var(--app-text);
      font-weight: 500;
    }
    .split-tab-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .split-tab-close {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      display: inline-grid;
      place-items: center;
      font-size: 12px;
      color: var(--app-text-tertiary);
      flex-shrink: 0;
    }
    .split-tab-close:hover { background: var(--app-hover); color: var(--app-text); }

    .split-body { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden; position: relative; }

    /* New Tab Launcher */
    .pane-newtab {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 24px 28px 60px;
      gap: 24px;
      overflow-y: auto;
    }
    .pane-newtab-inner { width: min(560px, 100%); display: flex; flex-direction: column; gap: 20px; }
    .pane-omnibox {
      height: 44px;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 0 16px;
      border: 1px solid var(--app-border-default);
      border-radius: 999px;
      background: var(--app-panel);
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
    }
    .pane-omnibox:focus-within { border-color: var(--app-accent); box-shadow: 0 0 0 3px var(--app-accent-soft); }
    .pane-omnibox input {
      flex: 1;
      min-width: 0;
      border: 0;
      outline: 0;
      background: transparent;
      font-size: 13.5px;
      color: var(--app-text);
    }
    .pane-open-heading { font-size: 13px; font-weight: 550; color: var(--app-text); }
    .pane-cards-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }
    @media (max-width: 1180px) {
      .pane-cards-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    .pane-launch-card {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 12px;
      padding: 16px 14px;
      border-radius: 16px;
      background: var(--top-bar-bg);
      border: 1px solid var(--app-border);
      color: var(--app-text);
      font-size: 13px;
      font-weight: 500;
      text-align: left;
      transition: background 120ms ease, transform 120ms ease;
    }
    .pane-launch-card:hover { background: var(--pill-hover); transform: translateY(-1px); }
    .pane-launch-card .icon-slot { color: var(--app-text-secondary); width: 18px; height: 18px; }
    .pane-launch-card .icon-slot > svg { width: 18px; height: 18px; }

    /* Built-in Browser Tab */
    .pane-browser-bar {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 8px 12px;
      border-bottom: 1px solid var(--app-border);
      background: var(--app-main);
    }
    .pane-url-pill {
      flex: 1;
      min-width: 0;
      height: 30px;
      display: flex;
      align-items: center;
      padding: 0 12px;
      border-radius: 999px;
      border: 1px solid var(--app-border-default);
      background: var(--app-fog);
    }
    .pane-url-pill input {
      width: 100%;
      border: 0;
      outline: 0;
      background: transparent;
      font: 12px var(--ui);
      color: var(--app-text);
    }
    .pane-browser-hint {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 5px 12px;
      font-size: 11.5px;
      color: var(--app-text-secondary);
      background: var(--top-bar-bg);
      border-bottom: 1px solid var(--app-border);
    }
    .pane-browser-frame {
      flex: 1;
      width: 100%;
      border: 0;
      background: #ffffff;
    }
    .pane-live-viewport {
      position: relative;
      flex: 1;
      min-height: 0;
      width: 100%;
      overflow: hidden;
      background: #ffffff;
      display: flex;
      align-items: flex-start;
      justify-content: flex-start;
      user-select: none;
    }
    .pane-live-img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      object-position: top left;
      display: block;
      user-select: none;
      -webkit-user-drag: none;
    }
    .pane-live-status {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 13px;
      color: var(--app-text-secondary);
      background: var(--app-main);
      pointer-events: none;
    }

    /* Files Split View (Code Viewer + Right Tree) */
    .pane-files-wrap {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: row;
      overflow: hidden;
    }
    .pane-file-viewer {
      flex: 1;
      min-width: 0;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .pane-file-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 12px;
      border-bottom: 1px solid var(--app-border);
    }
    .pane-breadcrumb {
      min-width: 0;
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 12px;
      padding: 3px 10px;
      border-radius: 999px;
      background: var(--app-fog);
      color: var(--app-text-secondary);
    }
    .pane-code-scroll {
      flex: 1;
      min-height: 0;
      overflow: auto;
      padding: 10px 0;
      font: 12px/1.6 var(--mono);
    }
    .pane-code-line {
      display: flex;
      gap: 14px;
      padding: 0 14px;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .pane-code-line:hover { background: var(--app-fog); }
    .pane-line-no {
      min-width: 34px;
      text-align: right;
      color: var(--app-text-tertiary);
      user-select: none;
      flex-shrink: 0;
    }
    .pane-file-empty {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 20px;
      color: var(--app-text-tertiary);
      text-align: center;
    }
    .pane-file-tree-col {
      width: 220px;
      flex: 0 0 220px;
      min-height: 0;
      border-left: 1px solid var(--app-border);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: var(--app-main);
    }
    .pane-tree-search {
      padding: 8px;
      display: flex;
      align-items: center;
      gap: 4px;
      border-bottom: 1px solid var(--app-border);
    }
    .pane-tree-search input {
      flex: 1;
      min-width: 0;
      height: 28px;
      padding: 0 9px;
      border-radius: 999px;
      border: 1px solid var(--app-border-default);
      background: var(--app-fog);
      font-size: 12px;
      outline: 0;
    }
    .pane-tree-list {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 6px;
    }
    .pane-tree-item {
      width: 100%;
      min-height: 27px;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 2px 8px;
      border-radius: 7px;
      font-size: 12.5px;
      color: var(--app-text-secondary);
      text-align: left;
    }
    .pane-tree-item:hover { background: var(--app-hover); color: var(--app-text); }
    .pane-tree-item.active { background: var(--sidebar-active); color: var(--app-text); font-weight: 500; }
    .pane-tree-item span.t-lbl { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    /* Page / Notes Editor */
    .pane-page-wrap { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 14px 24px 20px; overflow-y: auto; gap: 14px; }
    .pane-page-toolbar {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      width: fit-content;
      padding: 4px 6px;
      border: 1px solid var(--app-border-default);
      border-radius: 999px;
      background: var(--app-panel);
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.05);
    }
    .pane-page-title {
      width: 100%;
      border: 0;
      outline: 0;
      background: transparent;
      font-size: 24px;
      font-weight: 700;
      color: var(--app-text);
    }
    .pane-page-templates { display: flex; flex-wrap: wrap; gap: 8px; }
    .pane-tmpl-pill {
      height: 30px;
      padding: 0 12px;
      border-radius: 999px;
      border: 1px solid var(--app-border-default);
      background: var(--app-panel);
      font-size: 12px;
      color: var(--app-text-secondary);
    }
    .pane-tmpl-pill:hover { background: var(--app-hover); color: var(--app-text); }
    .pane-page-editor {
      flex: 1;
      min-height: 220px;
      width: 100%;
      border: 0;
      outline: 0;
      resize: none;
      background: transparent;
      font: 13.5px/1.65 var(--ui);
      color: var(--app-text);
    }

    /* Terminal Tab */
    .pane-term-wrap {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      padding: 12px 14px;
      font: 12.5px/1.55 var(--mono);
      background: var(--app-main);
    }
    .pane-term-output {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      white-space: pre-wrap;
      word-break: break-word;
      color: var(--app-text);
      margin-bottom: 8px;
    }
    .pane-term-inputrow {
      display: flex;
      align-items: center;
      gap: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--app-border);
    }
    .pane-term-prompt { color: var(--app-accent); font-weight: 600; white-space: nowrap; max-width: 45%; overflow: hidden; text-overflow: ellipsis; }
    .pane-term-input {
      flex: 1;
      min-width: 0;
      border: 0;
      outline: 0;
      background: transparent;
      font: 12.5px var(--mono);
      color: var(--app-text);
    }

    /* Side Chat Tab */
    .pane-sidechat-wrap { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
    .pane-sidechat-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 14px; }
    .pane-sidechat-empty { margin: auto; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 6px; color: var(--app-text-secondary); }
    .pane-sidechat-dock { padding: 8px 14px 14px; }
    .pane-sidechat-box {
      border: 1px solid var(--app-border-default);
      border-radius: 18px;
      background: var(--app-input);
      padding: 8px 10px 8px 14px;
      display: flex;
      align-items: flex-end;
      gap: 8px;
    }
    .pane-sidechat-box textarea {
      flex: 1;
      min-width: 0;
      min-height: 32px;
      max-height: 120px;
      border: 0;
      outline: 0;
      resize: none;
      background: transparent;
      font-size: 13.5px;
      line-height: 1.45;
    }

    /* Multi-Computer Selector Popover */
    .computer-menu {
      position: fixed;
      left: 0;
      top: 0;
      width: 288px;
      max-width: calc(100vw - 20px);
      z-index: 220;
      padding: 8px;
      border-radius: 16px;
      border: 1px solid var(--app-border-default);
      background: var(--app-panel);
      box-shadow: var(--shadow-pop);
      display: none;
      flex-direction: column;
      gap: 2px;
    }
    .computer-menu.open { display: flex; }
    .computer-menu-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 4px 8px 6px;
      font-size: 11.5px;
      font-weight: 600;
      color: var(--app-text-tertiary);
    }
    .computer-opt {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 7px 8px;
      border-radius: 10px;
      text-align: left;
    }
    .computer-opt:hover { background: var(--app-hover); }
    .computer-opt.selected { background: var(--app-fog); }
    .computer-opt-icon { position: relative; color: var(--app-text-secondary); flex-shrink: 0; }
    .computer-opt-dot {
      position: absolute;
      right: -2px;
      bottom: -2px;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      border: 1.5px solid var(--app-panel);
      background: var(--app-text-tertiary);
    }
    .computer-opt-dot.connected { background: var(--ok-dot); }
    .computer-opt-copy { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .computer-opt-copy strong { font-size: 13px; font-weight: 550; color: var(--app-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .computer-opt-copy small { font-size: 11px; color: var(--app-text-tertiary); }

    .sheet-header {
      height: 46px;
      flex: 0 0 46px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 18px;
      gap: 12px;
    }
    .sheet-heading-left { min-width: 0; display: flex; align-items: center; gap: 8px; }
    .sheet-heading-left .icon-slot { color: var(--app-text-secondary); }
    .topbar-title {
      font-size: 13.5px;
      font-weight: 560;
      color: var(--app-text);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .brand-sub { font: 11px var(--mono); color: var(--app-text-tertiary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .sheet-actions { display: flex; align-items: center; gap: 4px; }
    .icon-button {
      width: 30px;
      height: 30px;
      display: inline-grid;
      place-items: center;
      border-radius: 8px;
      color: var(--app-text-secondary);
    }
    .icon-button:hover, .icon-button.active { background: var(--app-hover); color: var(--app-text); }
    .icon-button.small { width: 24px; height: 24px; }
    .icon-button .icon-slot > svg { width: 15px; height: 15px; }

    .subtle-pill { font-size: 11px; padding: 2px 8px; border-radius: 999px; background: var(--app-fog); color: var(--app-text-secondary); white-space: nowrap; }
    .subtle-pill.ok { background: var(--ok-bg); color: var(--app-success); }
    .subtle-pill.warn { background: var(--warn-bg); color: var(--warn); }

    .chat-scroll {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 16px max(28px, calc((100% - 720px) / 2)) 24px;
      scrollbar-width: thin;
      scrollbar-color: var(--app-border-default) transparent;
    }
    .chat-box { max-width: 720px; margin: 0 auto; min-height: 100%; display: flex; flex-direction: column; gap: 20px; }

    .empty-hint {
      margin: auto;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 36px 20px 64px;
    }
    .empty-codex-mark { width: 42px; height: 42px; margin-bottom: 14px; color: var(--app-text-tertiary); }
    .empty-codex-mark svg { width: 100%; height: 100%; fill: currentColor; stroke: none; }
    .empty-hint h2 { font-size: 22px; font-weight: 500; letter-spacing: -0.015em; color: var(--app-text); }
    .empty-ws-link {
      border-bottom: 1.5px dotted var(--app-text-tertiary);
      padding-bottom: 1px;
      cursor: pointer;
    }
    .empty-ws-link:hover { color: var(--app-accent); border-bottom-color: var(--app-accent); }

    /* Messages */
    .msg { display: flex; flex-direction: column; max-width: 100%; }
    .msg.user { align-items: flex-end; gap: 4px; }
    .msg.user .msg-meta { display: none; }
    .msg.user .msg-body {
      max-width: 75%;
      padding: 9px 15px;
      border-radius: 18px;
      background: var(--user-bubble);
      color: var(--user-bubble-text);
      font-size: 13.5px;
      line-height: 1.55;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .msg-user-files {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 6px;
      max-width: 75%;
    }
    .user-file-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 9px;
      border-radius: 10px;
      border: 1px solid var(--app-border-default);
      background: var(--app-panel);
      font-size: 11.5px;
      color: var(--app-text-secondary);
      max-width: 280px;
    }
    .user-file-chip img {
      width: 22px;
      height: 22px;
      object-fit: cover;
      border-radius: 5px;
    }
    .user-file-chip span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .user-msg-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 5px;
      padding-right: 2px;
      min-height: 22px;
      opacity: 0;
      pointer-events: none;
      transition: opacity 140ms ease;
    }
    .msg.user:hover .user-msg-actions,
    .msg.user:focus-within .user-msg-actions {
      opacity: 1;
      pointer-events: auto;
    }
    .user-msg-time {
      font-size: 12px;
      line-height: 1;
      color: var(--app-text-tertiary);
      margin-right: 3px;
      user-select: none;
      white-space: nowrap;
    }
    .user-msg-act-btn {
      width: 24px;
      height: 24px;
      border-radius: 6px;
      border: none;
      background: transparent;
      color: var(--app-text-tertiary);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      cursor: pointer;
      transition: color 120ms ease, background 120ms ease;
    }
    .user-msg-act-btn:hover {
      color: var(--app-text-secondary);
      background: var(--app-hover);
    }
    .user-msg-act-btn.copied {
      color: var(--ok-dot);
    }
    .user-msg-act-btn svg {
      width: 14.5px;
      height: 14.5px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.75;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .msg.user.editing > .msg-body,
    .msg.user.editing > .msg-user-files,
    .msg.user.editing > .user-msg-actions {
      display: none;
    }
    .user-edit-box {
      display: none;
      flex-direction: column;
      gap: 10px;
      width: min(560px, 90%);
      padding: 12px 14px 10px;
      border-radius: 18px;
      background: var(--user-bubble);
      border: 1px solid var(--app-border-default);
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.05);
    }
    .msg.user.editing > .user-edit-box {
      display: flex;
    }
    .user-edit-input {
      width: 100%;
      min-height: 54px;
      max-height: 240px;
      resize: vertical;
      border: none;
      outline: none;
      background: transparent;
      color: var(--user-bubble-text);
      font-family: inherit;
      font-size: 13.5px;
      line-height: 1.55;
      padding: 0;
    }
    .user-edit-footer {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
    }
    .user-edit-cancel,
    .user-edit-send {
      height: 29px;
      padding: 0 13px;
      border-radius: 999px;
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 500;
      cursor: pointer;
      transition: background 120ms ease, opacity 120ms ease;
    }
    .user-edit-cancel {
      background: var(--app-panel);
      color: var(--app-text-secondary);
      border: 1px solid var(--app-border-default);
    }
    .user-edit-cancel:hover {
      background: var(--app-hover);
      color: var(--app-text);
    }
    .user-edit-send {
      background: var(--app-text);
      color: var(--app-main);
      border: 1px solid transparent;
    }
    .user-edit-send:hover {
      opacity: 0.88;
    }

    .codex-file-link {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 0 3px;
      margin: 0 1px;
      border: none;
      border-radius: 5px;
      background: transparent;
      color: var(--app-accent);
      font-family: inherit;
      font-size: inherit;
      font-weight: 600;
      line-height: 1.35;
      cursor: pointer;
      vertical-align: baseline;
      text-decoration: none;
      transition: background 120ms ease, color 120ms ease;
    }
    .codex-file-link:hover {
      background: var(--app-accent-soft);
    }
    .codex-file-link-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 13.5px;
      height: 13.5px;
      flex-shrink: 0;
      transform: translateY(1px);
    }
    .codex-file-link-icon svg {
      width: 100%;
      height: 100%;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.1;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .codex-web-link {
      color: var(--app-accent);
      font-weight: 500;
      text-decoration: underline;
      text-underline-offset: 2px;
      cursor: pointer;
    }

    .msg.assistant { align-items: stretch; gap: 6px; }
    .msg.assistant .msg-meta { font-size: 12px; color: var(--app-text-tertiary); }

    /* Codex Live Thinking & Execution Chain UI */
    .thinking-box {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .thinking-toggle {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      width: fit-content;
      padding: 2px 4px 2px 0;
      font-size: 13px;
      color: var(--app-text-tertiary);
      border-radius: 6px;
      outline: none;
    }
    .thinking-toggle:focus-visible { box-shadow: 0 0 0 2px var(--app-accent-soft); }
    .thinking-toggle:hover { color: var(--app-text); }
    @keyframes codexShimmer {
      0% { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }
    .thinking-shimmer {
      font-weight: 500;
      background: linear-gradient(90deg, var(--app-text-tertiary) 0%, var(--app-text) 45%, var(--app-text-tertiary) 90%);
      background-size: 200% 100%;
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
      animation: codexShimmer 1.9s linear infinite;
    }
    .thinking-chevron {
      display: inline-block;
      transition: transform 150ms ease;
      font-size: 13px;
    }
    .thinking-box.expanded .thinking-chevron { transform: rotate(90deg); }
    .thinking-steps {
      display: none;
      flex-direction: column;
      gap: 6px;
      padding: 4px 2px 4px 12px;
      margin: 2px 0 4px 4px;
      border-left: 1.5px solid var(--app-border-default);
      max-height: 360px;
      overflow-y: auto;
    }
    .thinking-box.expanded .thinking-steps { display: flex; }
    .thinking-step {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      font-size: 12px;
      line-height: 1.45;
      color: var(--app-text-secondary);
    }
    .thinking-step-dot {
      width: 6px;
      height: 6px;
      margin-top: 5px;
      border-radius: 50%;
      background: var(--app-text-tertiary);
      flex: 0 0 6px;
    }
    .thinking-step[data-kind="subagent_spawn"] .thinking-step-dot { background: #8b5cf6; }
    .thinking-step[data-kind="exec"] .thinking-step-dot,
    .thinking-step[data-kind="computer"] .thinking-step-dot { background: #3b82f6; }
    .thinking-step[data-kind="edit"] .thinking-step-dot { background: #0d9488; }
    .thinking-step[data-kind="verify"] .thinking-step-dot,
    .thinking-step[data-kind="critique"] .thinking-step-dot { background: #16a34a; }
    .thinking-step[data-kind="plan"] .thinking-step-dot { background: #d97706; }
    .thinking-box.running .thinking-step:last-of-type .thinking-step-dot {
      box-shadow: 0 0 0 3px var(--app-accent-soft);
    }
    .thinking-step-text { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .thinking-step-main { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .thinking-step-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
    .thinking-step-badge {
      display: inline-flex;
      align-items: center;
      font-size: 10.5px;
      line-height: 1.2;
      font-weight: 560;
      padding: 1px 6px;
      border-radius: 5px;
      background: var(--app-hover);
      border: 1px solid var(--app-border);
      color: var(--app-text-secondary);
      flex-shrink: 0;
    }
    .thinking-step[data-kind="subagent_spawn"] .thinking-step-badge {
      color: #6d28d9;
      background: rgba(139, 92, 246, 0.11);
      border-color: rgba(139, 92, 246, 0.25);
    }
    .thinking-step[data-kind="exec"] .thinking-step-badge,
    .thinking-step[data-kind="computer"] .thinking-step-badge {
      color: #1d4ed8;
      background: rgba(59, 130, 246, 0.1);
      border-color: rgba(59, 130, 246, 0.24);
    }
    .thinking-step[data-kind="edit"] .thinking-step-badge {
      color: #0f766e;
      background: rgba(13, 148, 136, 0.1);
      border-color: rgba(13, 148, 136, 0.24);
    }
    .thinking-step[data-kind="verify"] .thinking-step-badge,
    .thinking-step[data-kind="critique"] .thinking-step-badge {
      color: #15803d;
      background: rgba(22, 163, 74, 0.1);
      border-color: rgba(22, 163, 74, 0.24);
    }
    .thinking-step-agent {
      font: 10.5px var(--mono);
      color: var(--app-text-tertiary);
      max-width: 240px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .thinking-step-title { color: var(--app-text); font-weight: 500; }
    .thinking-step-detail {
      font-size: 11.5px;
      line-height: 1.45;
      color: var(--app-text-secondary);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .thinking-step-code {
      font: 11px/1.4 var(--mono);
      padding: 3px 7px;
      border-radius: 6px;
      background: var(--code-bg);
      border: 1px solid var(--app-border);
      color: var(--app-text-secondary);
      white-space: pre-wrap;
      word-break: break-all;
    }
    .thinking-step-time {
      font: 11px var(--mono);
      color: var(--app-text-tertiary);
      flex-shrink: 0;
      margin-top: 1px;
    }
    .thinking-footer-meta {
      font-size: 11px;
      color: var(--app-text-tertiary);
      margin-top: 2px;
    }

    .msg-content { display: flex; flex-direction: column; gap: 8px; font-size: 14px; line-height: 1.68; color: var(--app-text); overflow-wrap: anywhere; }
    .msg-body { white-space: pre-wrap; overflow-wrap: anywhere; }
    .msg-content h1, .msg-content h2, .msg-content h3 { margin: 8px 0 4px; font-weight: 600; color: var(--app-text); line-height: 1.3; }
    .msg-content h1 { font-size: 18px; }
    .msg-content h2 { font-size: 16px; }
    .msg-content h3 { font-size: 14.5px; }
    .msg-content p { margin: 0 0 8px; }
    .msg-content p:last-child { margin-bottom: 0; }
    .msg-content ul, .msg-content ol { margin: 2px 0 8px; padding-left: 20px; }
    .msg-content li { margin: 3px 0; }
    .msg-content blockquote { margin: 4px 0 8px; padding: 2px 0 2px 12px; border-left: 3px solid var(--app-border-default); color: var(--app-text-secondary); }
    .msg-content code.inline-code { font-family: var(--mono); font-size: 12px; padding: 1px 6px; border-radius: 6px; background: var(--code-bg); border: 1px solid var(--app-border); }

    .code-wrap { margin: 6px 0; border: 1px solid var(--app-border-default); border-radius: 10px; overflow: hidden; background: var(--code-bg); }
    .code-bar { display: flex; align-items: center; justify-content: space-between; padding: 5px 10px; background: var(--code-bar); border-bottom: 1px solid var(--app-border); font-size: 11px; color: var(--app-text-secondary); font-family: var(--mono); }
    .code-bar button { padding: 2px 8px; border-radius: 5px; font-family: var(--ui); font-size: 11px; color: var(--app-text-secondary); }
    .code-bar button:hover { background: var(--app-hover); color: var(--app-text); }
    pre.code-block { margin: 0; padding: 11px 13px; overflow-x: auto; font: 12px/1.55 var(--mono); color: var(--app-text); white-space: pre; }

    /* Floating Output / Summary Card */
    .summary-panel {
      position: absolute;
      top: 52px;
      right: 18px;
      width: 248px;
      z-index: 35;
      padding: 12px 14px;
      border-radius: 16px;
      border: 1px solid var(--app-border);
      background: var(--app-panel);
      box-shadow: var(--shadow-pop);
      display: none;
      flex-direction: column;
      gap: 10px;
    }
    body.summary-panel-open .summary-panel { display: flex; }
    .summary-panel-head { display: flex; align-items: center; justify-content: space-between; font-size: 13px; font-weight: 560; color: var(--app-text); }
    .sum-row { display: flex; justify-content: space-between; gap: 8px; padding: 4px 0; font-size: 11.5px; border-bottom: 1px solid var(--app-border); }
    .sum-row:last-child { border-bottom: 0; }
    .sum-row span:first-child { color: var(--app-text-secondary); }
    .sum-row span:last-child { color: var(--app-text); font-family: var(--mono); font-size: 11px; text-align: right; word-break: break-all; }

    /* Bottom Floating Composer + Recessed Workspace Top Bar */
    .composer-dock {
      flex: none;
      min-width: 0;
      padding: 4px max(10px, calc((100% - 700px) / 2)) 14px;
      background: var(--app-main);
      container-type: inline-size;
      container-name: composer;
    }
    .composer-stack { position: relative; min-width: 0; max-width: 100%; }
    .composer-top-bar {
      position: relative;
      z-index: 1;
      margin: 0 10px -14px;
      padding: 6px 14px 19px;
      background: var(--top-bar-bg);
      border: 1px solid var(--app-border);
      border-bottom: 0;
      border-radius: 16px 16px 0 0;
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      overflow: hidden;
      font-size: 12.5px;
      color: var(--app-text-secondary);
    }
    .top-bar-pc, .top-bar-ws {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 6px;
      border-radius: 7px;
      color: var(--app-text);
      font-size: 12.5px;
      min-width: 0;
      flex: 0 1 auto;
      max-width: 240px;
    }
    .top-bar-ws:hover, .top-bar-pc:hover { background: var(--app-hover); }
    .top-bar-pc .icon-slot, .top-bar-ws .icon-slot { color: var(--app-text-secondary); }
    .top-bar-ws span:last-child, .top-bar-pc span:last-child {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .top-bar-ws-clear {
      margin-left: -10px;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      display: inline-grid;
      place-items: center;
      font-size: 12px;
      color: var(--app-text-tertiary);
    }
    .top-bar-ws-clear:hover { background: var(--app-hover); color: var(--app-text); }

    .composer {
      position: relative;
      z-index: 2;
      max-width: 100%;
      box-sizing: border-box;
      border: 1px solid var(--app-border-default);
      border-radius: 22px;
      background: var(--app-input);
      box-shadow: 0 2px 14px rgba(15, 23, 42, 0.045);
      transition: border-color 140ms ease, box-shadow 140ms ease;
    }
    .composer.drag-over {
      border-color: var(--app-accent);
      box-shadow: 0 0 0 3px var(--app-accent-soft);
    }

    .composer-context-tray {
      display: none;
      flex-wrap: wrap;
      gap: 6px;
      padding: 10px 14px 0;
    }
    .composer-context-tray.open { display: flex; }
    .context-chip {
      height: 26px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 0 8px;
      border: 1px solid var(--app-border-default);
      border-radius: 9px;
      background: var(--app-fog);
      color: var(--app-text-secondary);
      font-size: 11.5px;
      max-width: 240px;
    }
    .context-chip-thumb {
      width: 18px;
      height: 18px;
      border-radius: 4px;
      object-fit: cover;
      flex-shrink: 0;
    }
    .context-chip-label {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .context-chip-remove {
      width: 16px;
      height: 16px;
      display: inline-grid;
      place-items: center;
      border-radius: 50%;
      font-size: 12px;
      color: var(--app-text-tertiary);
      flex-shrink: 0;
    }
    .context-chip-remove:hover { background: var(--app-hover); color: var(--app-danger); }

    .composer-extras {
      display: none;
      flex-direction: column;
      gap: 8px;
      padding: 10px 14px;
      border-bottom: 1px solid var(--app-border);
    }
    .composer-extras.open { display: flex; }
    .composer-extras textarea,
    .composer-extras input[type="text"] {
      width: 100%;
      border: 1px solid var(--app-border-default);
      border-radius: 8px;
      background: var(--app-fog);
      padding: 7px 10px;
      font-size: 12.5px;
      outline: 0;
      color: var(--app-text);
    }
    .composer-extras textarea { min-height: 50px; resize: vertical; }
    .sys-preset-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .sys-preset-label {
      font-size: 11px;
      font-weight: 500;
      color: var(--app-text-tertiary);
      margin-right: 2px;
    }
    .sys-preset-btn {
      height: 24px;
      padding: 0 10px;
      border-radius: 999px;
      border: 1px solid var(--app-border-default);
      background: var(--app-main);
      color: var(--app-text-secondary);
      font-size: 11.5px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      transition: all .14s ease;
    }
    .sys-preset-btn:hover { background: var(--app-hover); color: var(--app-text); border-color: var(--app-border-default); }
    .sys-preset-btn.active {
      background: rgba(2, 133, 255, 0.10);
      border-color: rgba(2, 133, 255, 0.44);
      color: var(--app-blue);
      font-weight: 600;
    }
    .sys-preset-btn.clear-btn:hover { color: var(--app-danger); border-color: rgba(220, 38, 38, 0.35); }
    .ws-inline { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 12px; color: var(--app-text-secondary); }
    .ws-inline label { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }

    #promptInput {
      display: block;
      width: 100%;
      min-height: 52px;
      max-height: 180px;
      padding: 14px 16px 6px;
      border: 0;
      outline: 0;
      resize: none;
      background: transparent;
      color: var(--app-text);
      font-size: 14px;
      line-height: 1.45;
    }
    #promptInput::placeholder { color: var(--app-text-tertiary); }

    .composer-footer {
      min-height: 42px;
      width: 100%;
      max-width: 100%;
      min-width: 0;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 3px 10px 8px 10px;
    }
    .composer-left, .composer-right { display: flex; align-items: center; gap: 6px; min-width: 0; position: relative; flex: 0 1 auto; }

    .plus-flat-btn {
      width: 28px;
      height: 28px;
      flex-shrink: 0;
      border-radius: 50%;
      display: inline-grid;
      place-items: center;
      color: var(--app-text-secondary);
    }
    .plus-flat-btn:hover, .plus-flat-btn.open { background: var(--app-hover); color: var(--app-text); }

    .plus-menu {
      position: fixed;
      left: 0;
      top: 0;
      width: 210px;
      max-width: calc(100vw - 20px);
      z-index: 220;
      padding: 6px;
      border-radius: 14px;
      border: 1px solid var(--app-border);
      background: var(--app-panel);
      box-shadow: var(--shadow-pop);
      display: none;
      flex-direction: column;
      gap: 2px;
    }
    .plus-menu.open { display: flex; }

    .approval-menu {
      position: fixed;
      left: 0;
      top: 0;
      width: 336px;
      max-width: calc(100vw - 20px);
      z-index: 220;
      padding: 8px;
      border-radius: 16px;
      border: 1px solid var(--app-border);
      background: var(--app-panel);
      box-shadow: var(--shadow-pop);
      display: none;
      flex-direction: column;
      gap: 3px;
    }
    .approval-menu.open { display: flex; }
    .approval-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 4px 10px 6px;
      font-size: 12px;
      color: var(--app-text-tertiary);
    }
    .approval-opt {
      width: 100%;
      display: grid;
      grid-template-columns: 20px minmax(0, 1fr) 16px;
      align-items: center;
      gap: 10px;
      padding: 8px 10px;
      border-radius: 10px;
      text-align: left;
      transition: background 120ms ease;
    }
    .approval-opt:hover { background: var(--app-hover); }
    .approval-opt-copy { display: flex; flex-direction: column; min-width: 0; gap: 1px; }
    .approval-opt-copy strong { font-size: 13.5px; font-weight: 550; color: var(--app-text); line-height: 1.3; }
    .approval-opt-copy small { font-size: 12px; color: var(--app-text-tertiary); line-height: 1.35; }
    .approval-opt.is-full .approval-opt-copy strong,
    .approval-opt.is-full .approval-opt-copy small,
    .approval-opt.is-full .icon-slot { color: var(--amber-access); }
    .approval-opt .approval-chk { font-size: 13px; color: var(--app-text); font-weight: 600; text-align: right; }

    /* Codex "/" Slash Command & Local Skills Palette */
    .slash-palette {
      position: fixed;
      left: 0;
      top: 0;
      width: min(560px, calc(100vw - 20px));
      z-index: 220;
      max-height: 344px;
      overflow-y: auto;
      padding: 6px;
      border-radius: 16px;
      border: 1px solid var(--app-border-default);
      background: var(--app-panel);
      box-shadow: var(--shadow-pop);
      display: none;
      flex-direction: column;
      gap: 2px;
      scrollbar-width: thin;
      scrollbar-color: var(--app-border-default) transparent;
    }
    .slash-palette.open { display: flex; }
    .slash-subhead {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 4px 8px 6px;
      border-bottom: 1px solid var(--app-border);
      margin-bottom: 2px;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--app-text-secondary);
    }
    .slash-section-label {
      padding: 6px 10px 3px;
      font-size: 11px;
      font-weight: 600;
      color: var(--app-text-tertiary);
    }
    .slash-item {
      width: 100%;
      min-height: 35px;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 5px 10px;
      border-radius: 10px;
      text-align: left;
      color: var(--app-text);
      transition: background 90ms ease;
    }
    .slash-item:hover, .slash-item.active { background: var(--app-hover); }
    .slash-item .icon-slot { color: var(--app-text-secondary); }
    .slash-title {
      font-size: 13.5px;
      font-weight: 500;
      color: var(--app-text);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .slash-desc {
      font-size: 12.5px;
      color: var(--app-text-tertiary);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex: 1;
      min-width: 0;
    }
    .slash-badge {
      font-size: 10.5px;
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--app-fog);
      color: var(--app-text-secondary);
      flex-shrink: 0;
    }
    .slash-badge.active {
      background: var(--app-accent-soft);
      color: var(--app-accent);
      font-weight: 600;
    }
    .slash-chev {
      font-size: 14px;
      color: var(--app-text-tertiary);
      flex-shrink: 0;
    }
    .slash-empty {
      padding: 12px 10px;
      text-align: center;
      font-size: 12.5px;
      color: var(--app-text-tertiary);
    }

    .full-access-btn {
      height: 28px;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 0 8px;
      border-radius: 8px;
      font-size: 12.5px;
      font-weight: 500;
      color: var(--app-text-secondary);
      white-space: nowrap;
      min-width: 0;
      max-width: 100%;
      overflow: hidden;
      flex-shrink: 1;
    }
    .full-access-btn .icon-slot { display: inline-flex; flex-shrink: 0; }
    .full-access-btn .icon-slot > svg { width: 14px; height: 14px; }
    #workspaceQuickText { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .full-access-btn:hover { background: var(--app-hover); color: var(--app-text); }
    .full-access-btn.active { background: var(--amber-bg); color: var(--amber-access); }

    .stage-pill { font-size: 11px; color: var(--app-text-tertiary); white-space: nowrap; flex-shrink: 0; }
    .stop-btn {
      height: 28px;
      padding: 0 10px;
      border-radius: 999px;
      border: 1px solid var(--err-border);
      background: var(--err-bg);
      color: var(--app-danger);
      font-size: 12px;
      font-weight: 500;
      flex-shrink: 0;
    }

    /* Right-side Lightning Pill (#efefef) */
    .picker-wrap { position: relative; min-width: 0; max-width: 100%; flex: 0 1 auto; }
    .lightning-pill {
      height: 29px;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 0 11px;
      border-radius: 999px;
      background: var(--pill-bg);
      color: var(--app-text);
      font-size: 12px;
      font-weight: 500;
      white-space: nowrap;
      min-width: 0;
      max-width: 100%;
      overflow: hidden;
      transition: background 120ms ease;
    }
    .lightning-pill:hover, .lightning-pill.open { background: var(--pill-hover); }
    .lightning-pill .bolt-icon { width: 13px; height: 13px; fill: currentColor; stroke: none; flex-shrink: 0; transition: color 150ms ease; }
    #parallelChipModelText { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .lightning-pill.parallel-on .bolt-icon { color: #2563eb; }
    .lightning-effort-tag { font-weight: 550; flex-shrink: 0; }
    .lightning-effort-tag.is-xhigh { color: var(--app-text-secondary); }
    .lightning-effort-tag.is-ultra { color: var(--ultra-purple); }
    .lightning-effort-tag.is-persistent {
      background: linear-gradient(90deg, #5b21b6 0%, #8b5cf6 100%);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
      font-weight: 650;
    }
    :root[data-theme="dark"] .lightning-effort-tag.is-persistent {
      background: linear-gradient(90deg, #a78bfa 0%, #ddd6fe 100%);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
    }
    .lightning-par-badge {
      display: none;
      flex-shrink: 0;
      font-size: 10.5px;
      font-weight: 600;
      padding: 1px 6px;
      border-radius: 999px;
      background: #dbeafe;
      color: #1d4ed8;
    }
    @container composer (max-width: 460px) {
      .composer-top-bar { margin: 0 8px -14px; padding: 6px 10px 19px; gap: 6px; }
      .stage-pill { display: none !important; }
      .composer-footer { padding: 3px 8px 8px 8px; gap: 4px; }
      .composer-left, .composer-right { gap: 4px; }
      .lightning-pill { padding: 0 8px; gap: 4px; font-size: 11.5px; }
      .full-access-btn { padding: 0 6px; font-size: 12px; }
    }
    @container composer (max-width: 360px) {
      #workspaceQuickText { display: none; }
      .full-access-btn { width: 28px; padding: 0; justify-content: center; flex-shrink: 0; }
      .lightning-pill { padding: 0 7px; }
    }
    .lightning-par-badge.visible { display: inline-block; }
    :root[data-theme="dark"] .lightning-par-badge { background: rgba(59, 130, 246, 0.25); color: #bfdbfe; }

    /* Compact Floating Codex Effort Slider + Clean Model Popover */
    .model-menu {
      position: fixed;
      left: 0;
      top: 0;
      z-index: 220;
      width: 266px;
      max-width: calc(100vw - 20px);
      padding: 12px 14px 14px;
      border-radius: 18px;
      border: 1px solid var(--app-border);
      background: var(--app-panel);
      box-shadow: var(--shadow-pop);
      display: none;
      flex-direction: column;
      gap: 10px;
    }
    .model-menu.open { display: flex; }
    .model-menu.is-model-view {
      width: 280px;
      padding: 0;
      gap: 0;
      overflow: hidden;
    }

    .par-pop-head {
      display: grid;
      grid-template-columns: 36px minmax(0, 1fr) 28px;
      align-items: start;
      gap: 6px;
    }
    .bolt-tip-wrap { position: relative; display: inline-flex; align-items: center; gap: 3px; }
    .par-pop-bolt-btn {
      width: 28px;
      height: 28px;
      border-radius: 8px;
      display: grid;
      place-items: center;
      position: relative;
      color: var(--app-text-tertiary);
      transition: background 140ms ease, color 140ms ease, transform 120ms ease;
    }
    .par-pop-bolt-btn:hover { background: var(--app-hover); color: var(--app-text-secondary); }
    .par-pop-bolt-btn.lit {
      background: rgba(37, 99, 235, 0.12);
      color: #2563eb;
      box-shadow: 0 0 0 1px rgba(37, 99, 235, 0.22);
    }
    .par-pop-bolt-btn.lit.ultra-tint {
      background: rgba(139, 92, 246, 0.14);
      color: #8b5cf6;
      box-shadow: 0 0 0 1px rgba(139, 92, 246, 0.28);
    }
    .par-pop-bolt-btn svg { width: 15px; height: 15px; fill: currentColor; stroke: none; }
    .bolt-tier-tag {
      position: absolute;
      right: -6px;
      bottom: -5px;
      min-width: 16px;
      height: 14px;
      padding: 0 3px;
      border-radius: 999px;
      background: #2563eb;
      color: #ffffff;
      font-size: 9.5px;
      font-weight: 700;
      display: none;
      align-items: center;
      justify-content: center;
      line-height: 1;
      border: 1.5px solid var(--app-panel);
    }
    .par-pop-bolt-btn.lit .bolt-tier-tag { display: inline-flex; }
    .par-pop-bolt-btn.lit.ultra-tint .bolt-tier-tag { background: #8b5cf6; }
    .bolt-tier-tip {
      position: absolute;
      left: 0;
      bottom: calc(100% + 9px);
      z-index: 90;
      min-width: 112px;
      padding: 6px 10px;
      border-radius: 10px;
      background: #1f2023;
      color: #ffffff;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.28);
      display: flex;
      flex-direction: column;
      gap: 1px;
      pointer-events: none;
      opacity: 0;
      transform: translateY(3px);
      transition: opacity 140ms ease, transform 140ms ease;
      white-space: nowrap;
    }
    .bolt-tip-wrap:hover .bolt-tier-tip,
    .bolt-tip-wrap.show-tip .bolt-tier-tip {
      opacity: 1;
      transform: translateY(0);
    }
    .bolt-tier-tip strong { font-size: 12px; font-weight: 600; color: #ffffff; line-height: 1.25; }
    .bolt-tier-tip span { font-size: 11px; color: rgba(255, 255, 255, 0.72); line-height: 1.2; }

    .par-pop-center { text-align: center; display: flex; flex-direction: column; align-items: center; gap: 1px; }
    .par-pop-center strong {
      font-size: 14.5px;
      font-weight: 600;
      color: var(--app-text);
      line-height: 1.25;
      transition: color 160ms ease;
    }
    .par-pop-center strong.tone-xhigh { color: var(--xhigh-blue); }
    .par-pop-center strong.tone-ultra { color: var(--ultra-purple); }
    .par-pop-center strong.tone-persistent { color: #2b0f54; }
    :root[data-theme="dark"] .par-pop-center strong.tone-persistent { color: #ddd6fe; }
    @media (prefers-color-scheme: dark) {
      :root:not([data-theme="light"]) .par-pop-center strong.tone-persistent { color: #ddd6fe; }
      :root:not([data-theme="light"]) .lightning-effort-tag.is-persistent {
        background: linear-gradient(90deg, #a78bfa 0%, #ddd6fe 100%);
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
      }
    }
    .effort-sub-notice {
      font-size: 11.5px;
      color: var(--app-text-secondary);
      line-height: 1.35;
      padding: 1px 4px;
      white-space: nowrap;
      user-select: none;
    }
    .model-link-btn {
      font-size: 12px;
      color: var(--app-text-secondary);
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 1px 6px;
      border-radius: 6px;
    }
    .model-link-btn:hover { background: var(--app-hover); color: var(--app-text); }
    .reset-icon-btn {
      width: 26px;
      height: 26px;
      display: grid;
      place-items: center;
      border-radius: 8px;
      color: var(--app-text-tertiary);
    }
    .reset-icon-btn:hover { background: var(--app-hover); color: var(--app-text); }
    .reset-icon-btn svg { width: 14px; height: 14px; }

    /* Integrated 6-Stop Pointer-Capture Effort Slider + Cosmic Persistent (∞) Burn */
    .codex-slider-row {
      display: flex;
      align-items: center;
      width: 100%;
    }
    .codex-effort-track {
      position: relative;
      height: 28px;
      flex: 1 1 auto;
      min-width: 0;
      width: 100%;
      border-radius: 999px;
      background: var(--slider-track-unfilled);
      overflow: visible;
      cursor: pointer;
      touch-action: none;
      user-select: none;
      --slider-pos: 0.8;
      --hold-progress: 0;
    }
    .codex-detent-dot {
      position: absolute;
      top: 50%;
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: #a3a7ae;
      transform: translate(-50%, -50%) scale(1);
      pointer-events: none;
      z-index: 1;
      transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1), background-color 150ms ease, left 180ms ease;
    }
    .codex-detent-dot.hovered {
      transform: translate(-50%, -50%) scale(2);
      background: #9ca1aa;
    }
    .codex-detent-inf {
      position: absolute;
      top: 50%;
      left: calc(14px + (100% - 28px) * 1);
      width: 15px;
      height: 15px;
      transform: translate(-50%, -50%) scale(1);
      color: #8c919b;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      z-index: 1;
      transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1), color 150ms ease;
    }
    .codex-detent-inf.hovered {
      transform: translate(-50%, -50%) scale(1.22);
      color: #5b21b6;
    }
    .codex-detent-inf svg {
      width: 14px;
      height: 14px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .codex-effort-fill {
      position: absolute;
      left: 0;
      top: 0;
      bottom: 0;
      width: calc(28px + (100% - 28px) * var(--slider-pos));
      border-radius: 999px;
      overflow: hidden;
      z-index: 2;
      pointer-events: none;
      transition: width 220ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 220ms ease;
      box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.22);
    }
    .codex-effort-track.dragging .codex-effort-fill {
      transition: none !important;
    }
    .codex-effort-track.dragging .codex-effort-thumb {
      transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 150ms ease !important;
    }
    .codex-fill-blue,
    .codex-fill-purple,
    .codex-fill-persistent,
    .codex-stars-layer {
      position: absolute;
      inset: 0;
      width: 238px;
      height: 100%;
    }
    .codex-fill-blue {
      background: linear-gradient(90deg, #0077ff 0%, #0a84ff 58%, #1d8cf8 100%);
    }
    @keyframes codexUltraFlow {
      0% { background-position: 0% 50%; }
      100% { background-position: 100% 50%; }
    }
    @keyframes codexPersistentBurn {
      0% { background-position: 0% 50%; filter: brightness(0.98) saturate(1.08); }
      50% { background-position: 100% 50%; filter: brightness(1.12) saturate(1.22); }
      100% { background-position: 0% 50%; filter: brightness(0.98) saturate(1.08); }
    }
    .codex-fill-purple {
      background: linear-gradient(90deg, #1652d8 0%, #5e6cff 18%, #8f4eff 36%, #a855f7 50%, #6d4aff 68%, #4c8dff 84%, #1652d8 100%);
      background-size: 240% 100%;
      opacity: 1;
      transition: opacity 160ms ease;
      animation: codexUltraFlow 4.2s ease-in-out infinite alternate;
    }
    .codex-fill-persistent {
      background: linear-gradient(90deg, #130722 0%, #2a0d49 20%, #5b21b6 42%, #7e22ce 60%, #431175 80%, #19092f 100%);
      background-size: 260% 100%;
      opacity: 0;
      transition: opacity 180ms ease;
      animation: codexPersistentBurn 3.1s ease-in-out infinite;
    }
    .codex-effort-track.is-holding-persistent .codex-fill-persistent {
      opacity: calc(0.28 + 0.72 * var(--hold-progress));
    }
    .codex-effort-track.is-persistent .codex-fill-persistent {
      opacity: 1;
    }
    .codex-effort-track.is-persistent .codex-effort-fill {
      box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.25), 0 0 12px rgba(109, 40, 217, 0.34);
    }
    @keyframes codexStarDriftRTL {
      0% { transform: translate3d(0, 0, 0) scale(0.85); opacity: 0; }
      10% { opacity: 0.92; }
      86% { opacity: 0.85; }
      100% { transform: translate3d(-256px, 0, 0) scale(0.75); opacity: 0; }
    }
    .codex-star {
      position: absolute;
      left: 102%;
      border-radius: 50%;
      background: #ffffff;
      box-shadow: 0 0 4px rgba(255, 255, 255, 0.92);
      animation-name: codexStarDriftRTL;
      animation-timing-function: linear;
      animation-iteration-count: infinite;
      will-change: transform, opacity;
    }
    .codex-star.cosmic-star {
      display: none;
      background: #f5d0fe;
      box-shadow: 0 0 6px rgba(232, 121, 249, 0.95), 0 0 2px #ffffff;
    }
    .codex-effort-track.is-persistent .codex-star.cosmic-star,
    .codex-effort-track.is-holding-persistent .codex-star.cosmic-star {
      display: block;
    }
    .codex-effort-thumb {
      position: absolute;
      top: 50%;
      left: calc(14px + (100% - 28px) * var(--slider-pos));
      width: 30px;
      height: 30px;
      border-radius: 50%;
      background: #ffffff;
      border: 1px solid rgba(15, 23, 42, 0.14);
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.14), 0 1px 2px rgba(15, 23, 42, 0.08);
      transform: translate(-50%, -50%) scale(1);
      z-index: 3;
      pointer-events: auto;
      cursor: grab;
      display: grid;
      place-items: center;
      will-change: transform, left;
      transition: left 220ms cubic-bezier(0.22, 1, 0.36, 1), transform 160ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 160ms ease;
    }
    .codex-thumb-inf {
      width: 15px;
      height: 15px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: #1f0d3d;
      opacity: 0;
      transform: scale(0.65);
      transition: opacity 140ms ease, transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
      pointer-events: none;
    }
    .codex-thumb-inf svg {
      width: 14.5px;
      height: 14.5px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.15;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .codex-effort-track.is-persistent .codex-thumb-inf,
    .codex-effort-track.is-holding-persistent .codex-thumb-inf {
      opacity: 1;
      transform: scale(1);
    }
    .codex-effort-thumb:hover,
    .codex-effort-thumb.thumb-hovered {
      transform: translate(-50%, -50%) scale(1.22);
      box-shadow: 0 3px 10px rgba(15, 23, 42, 0.18), 0 1px 3px rgba(15, 23, 42, 0.10);
    }
    .codex-effort-thumb.thumb-pressed {
      cursor: grabbing;
      transform: translate(-50%, -50%) scale(1.24);
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.22), 0 1px 3px rgba(15, 23, 42, 0.12);
    }
    .codex-effort-track:focus-visible { outline: none; }
    .codex-effort-track:focus-visible .codex-effort-thumb {
      box-shadow: 0 3px 10px rgba(15, 23, 42, 0.20), 0 0 0 1px rgba(15, 23, 42, 0.18);
    }

    /* Legacy parallel picker kept hidden in DOM; bolt toggles 1x-7x directly */
    .parallel-picker-box {
      display: none !important;
    }
    .parallel-picker-box.open { display: flex; }
    .parallel-picker-label {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11.5px;
      color: var(--app-text-secondary);
    }
    .parallel-pills-row {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 4px;
    }
    .par-count-pill {
      height: 26px;
      border-radius: 8px;
      background: var(--app-fog);
      color: var(--app-text-secondary);
      font-size: 11.5px;
      font-weight: 550;
      font-variant-numeric: tabular-nums;
      transition: background 120ms ease, color 120ms ease;
    }
    .par-count-pill:hover { background: var(--app-hover); color: var(--app-text); }
    .par-count-pill.selected {
      background: var(--app-accent);
      color: #ffffff;
    }

    /* Model Selection Subview matching Official Codex Desktop */
    #modelSubView {
      width: 100%;
      max-height: 382px;
      overflow-y: auto;
      overflow-x: hidden;
      padding: 8px 6px;
      display: none;
      flex-direction: column;
      gap: 1px;
      scrollbar-width: thin;
      scrollbar-color: rgba(0, 0, 0, 0.24) transparent;
    }
    :root[data-theme="dark"] #modelSubView {
      scrollbar-color: rgba(255, 255, 255, 0.24) transparent;
    }
    #modelSubView::-webkit-scrollbar { width: 8px; }
    #modelSubView::-webkit-scrollbar-track { background: transparent; margin: 6px 0; }
    #modelSubView::-webkit-scrollbar-thumb {
      background: rgba(0, 0, 0, 0.24);
      border-radius: 999px;
      border: 2px solid transparent;
      background-clip: padding-box;
    }
    :root[data-theme="dark"] #modelSubView::-webkit-scrollbar-thumb {
      background: rgba(255, 255, 255, 0.24);
      border: 2px solid transparent;
      background-clip: padding-box;
    }
    .subview-head {
      display: flex;
      align-items: center;
      padding: 4px 12px 6px 12px;
      font-size: 13px;
      font-weight: 400;
      color: var(--app-text-tertiary);
      cursor: pointer;
      user-select: none;
    }
    .subview-head:hover { color: var(--app-text-secondary); }
    .subview-back { display: none; }
    .model-menu-list {
      max-height: none;
      overflow: visible;
      display: flex;
      flex-direction: column;
      gap: 1px;
    }
    .menu-opt {
      width: 100%;
      min-height: 36px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 7px 12px;
      border-radius: 10px;
      font-size: 14px;
      font-weight: 400;
      line-height: 1.32;
      color: var(--app-text);
      text-align: left;
      background: transparent;
      transition: background 100ms ease;
    }
    .menu-opt.is-default-combo { padding: 8px 12px; }
    .menu-opt:hover, .menu-opt:focus-visible { background: var(--app-hover); }
    .menu-opt.selected { background: transparent; font-weight: 400; }
    .menu-opt.selected:hover, .menu-opt.selected:focus-visible { background: var(--app-hover); }
    .menu-opt-sub { display: block; font-size: 12.5px; color: var(--app-text-tertiary); font-weight: 400; line-height: 1.35; margin-top: 1px; }
    .menu-check { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; color: var(--app-text); flex-shrink: 0; }

    /* Royal-Blue Circular Send Button */
    .send-btn {
      width: 31px;
      height: 31px;
      flex: 0 0 31px;
      border-radius: 50%;
      background: var(--send-blue);
      color: #ffffff;
      display: inline-grid;
      place-items: center;
    }
    .send-btn:hover { background: var(--send-blue-hover); }
    .send-btn:disabled { opacity: 0.38; cursor: default; }

    /* Create Project Dialog (Codex Desktop Style) */
    .folder-dialog-backdrop {
      position: fixed;
      inset: 0;
      z-index: 300;
      background: rgba(15, 23, 42, 0.28);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .folder-dialog-backdrop.open { display: flex; }
    .folder-dialog {
      width: min(560px, 100%);
      max-height: min(620px, 88dvh);
      background: var(--app-panel);
      border: 1px solid var(--app-border-default);
      border-radius: 20px;
      box-shadow: var(--shadow-pop);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      padding: 20px 22px 18px;
      gap: 14px;
    }
    .folder-dialog-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 19px;
      font-weight: 650;
      color: var(--app-text);
    }
    .project-name-wrap {
      display: flex;
      align-items: center;
      height: 44px;
      border: 1px solid var(--app-border-default);
      border-radius: 13px;
      background: var(--app-panel);
      overflow: hidden;
    }
    .project-name-wrap:focus-within { border-color: var(--app-accent); }
    .project-name-icon {
      width: 44px;
      height: 100%;
      display: grid;
      place-items: center;
      color: var(--app-text-secondary);
      border-right: 1px solid var(--app-border);
      flex-shrink: 0;
    }
    .project-name-wrap input {
      flex: 1;
      min-width: 0;
      height: 100%;
      border: 0;
      outline: 0;
      background: transparent;
      padding: 0 14px;
      font-size: 14px;
      color: var(--app-text);
    }
    .project-name-wrap input::placeholder { color: var(--app-text-tertiary); }
    .project-sources-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 13px;
      font-weight: 560;
      color: var(--app-text);
      margin-top: 2px;
    }
    .project-pc-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      font-weight: 450;
      color: var(--app-text-secondary);
    }
    .project-folders-card {
      border: 1px solid var(--app-border-default);
      border-radius: 14px;
      overflow: hidden;
      background: var(--app-panel);
      display: flex;
      flex-direction: column;
    }
    .project-folder-item {
      height: 44px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 0 12px 0 14px;
      border-bottom: 1px solid var(--app-border);
      font-size: 14px;
      color: var(--app-text);
    }
    .project-folder-item-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      flex: 1;
    }
    .project-folder-item-left span:last-child {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .project-add-folder-row {
      width: 100%;
      height: 44px;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 0 14px;
      font-size: 14px;
      color: var(--app-text);
      text-align: left;
      transition: background 120ms ease;
    }
    .project-add-folder-row:hover { background: var(--app-hover); }
    .inline-folder-picker {
      display: none;
      flex-direction: column;
      border: 1px solid var(--app-border-default);
      border-radius: 13px;
      background: var(--app-fog);
      overflow: hidden;
    }
    .inline-folder-picker.open { display: flex; }
    .folder-dialog-pathrow {
      display: flex;
      gap: 6px;
      padding: 9px 10px 7px;
    }
    .folder-dialog-pathrow input {
      flex: 1;
      min-width: 0;
      height: 30px;
      padding: 0 10px;
      border: 1px solid var(--app-border-default);
      border-radius: 8px;
      background: var(--app-panel);
      font: 12px var(--mono);
      outline: 0;
    }
    .folder-shortcuts {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      padding: 0 10px 7px;
    }
    .folder-shortcut-btn {
      font-size: 11.5px;
      padding: 2px 9px;
      border-radius: 999px;
      background: var(--app-panel);
      color: var(--app-text-secondary);
      border: 1px solid var(--app-border);
    }
    .folder-shortcut-btn:hover { background: var(--app-hover); color: var(--app-text); }
    .folder-entries {
      min-height: 110px;
      max-height: 180px;
      overflow-y: auto;
      padding: 2px 6px 8px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .folder-entry-btn {
      width: 100%;
      min-height: 31px;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 4px 10px;
      border-radius: 8px;
      font-size: 13px;
      color: var(--app-text);
      text-align: left;
    }
    .folder-entry-btn:hover { background: var(--app-hover); }
    .folder-entry-btn .icon-slot { color: var(--app-text-secondary); }
    .inline-picker-foot {
      display: flex;
      justify-content: flex-end;
      padding: 7px 10px;
      border-top: 1px solid var(--app-border);
      background: var(--app-panel);
    }
    .folder-dialog-foot {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 10px;
      padding-top: 4px;
    }
    .project-cancel-btn {
      height: 36px;
      padding: 0 14px;
      border-radius: 999px;
      font-size: 13.5px;
      color: var(--app-text-secondary);
    }
    .project-cancel-btn:hover { background: var(--app-hover); color: var(--app-text); }
    .project-create-btn {
      height: 36px;
      padding: 0 18px;
      border-radius: 999px;
      background: #141517;
      color: #ffffff;
      font-size: 13.5px;
      font-weight: 560;
      transition: opacity 120ms ease, filter 120ms ease;
    }
    .project-create-btn:hover { filter: brightness(1.12); }
    :root[data-theme="dark"] .project-create-btn { background: #eceff4; color: #141517; }

    /* Settings View */
    #settingsView { display: none; flex: 1; min-height: 0; overflow: hidden; background: var(--app-main); }
    .settings-card { height: 100%; display: grid; grid-template-columns: 216px minmax(0, 1fr); }
    @media (max-width: 780px) {
      .settings-card { grid-template-columns: 1fr; }
      .settings-nav { display: none !important; }
    }
    .settings-nav { border-right: 1px solid var(--app-border); padding: 12px 10px; display: flex; flex-direction: column; gap: 3px; }
    .settings-nav-btn { height: 31px; width: 100%; display: flex; align-items: center; gap: 8px; padding: 0 9px; border-radius: 8px; font-size: 12.5px; color: var(--app-text-secondary); text-align: left; }
    .settings-nav-btn:hover, .settings-nav-btn.active { background: var(--app-hover); color: var(--app-text); }
    .settings-content { min-height: 0; overflow-y: auto; padding: 24px 30px 44px; }
    .settings-page { max-width: 700px; margin: 0 auto; display: flex; flex-direction: column; gap: 22px; }
    .settings-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .settings-header h2 { font-size: 19px; font-weight: 580; }
    .settings-group-title { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--app-text-tertiary); margin-bottom: 4px; }
    .settings-row { min-height: 52px; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 9px 0; border-bottom: 1px solid var(--app-border); }
    .settings-row-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .settings-row-copy strong { font-size: 13px; font-weight: 560; color: var(--app-text); }
    .settings-row-copy small { font-size: 11.5px; color: var(--app-text-tertiary); }

    .settings-select, .settings-input { height: 31px; min-width: 150px; padding: 0 10px; border: 1px solid var(--app-border-default); border-radius: 8px; background: var(--app-fog); color: var(--app-text); font-size: 12.5px; outline: 0; }
    .settings-toggle-row { cursor: pointer; position: relative; }
    .settings-toggle-row input { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
    .settings-switch { position: relative; width: 34px; height: 20px; flex: 0 0 34px; border-radius: 999px; border: 1px solid var(--app-border-default); background: var(--app-fog); transition: background 150ms ease, border-color 150ms ease; }
    .settings-switch::after { content: ""; position: absolute; left: 2px; top: 2px; width: 14px; height: 14px; border-radius: 50%; background: var(--app-text-tertiary); transition: transform 150ms ease, background 150ms ease; }
    .settings-toggle-row input:checked + .settings-switch { background: var(--app-accent); border-color: var(--app-accent); }
    .settings-toggle-row input:checked + .settings-switch::after { transform: translateX(14px); background: #ffffff; }

    .bar-track { height: 6px; border-radius: 999px; background: var(--app-fog); overflow: hidden; margin: 6px 0 4px; }
    .bar-fill { height: 100%; width: 0%; background: var(--app-accent); transition: width 220ms ease; }
    .muted-note { font-size: 11px; color: var(--app-text-tertiary); }
    .warn-note { display: none; margin-top: 8px; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--warn-border); background: var(--warn-bg); color: var(--warn); font-size: 12px; }
    .btn { height: 31px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--app-border-default); background: var(--app-fog); color: var(--app-text); font-size: 12.5px; font-weight: 500; }
    .btn:hover { background: var(--app-hover); }
    .btn.primary { background: var(--send-blue); color: #ffffff; border-color: var(--send-blue); }
    .btn.primary:hover { background: var(--send-blue-hover); }
    .btn:disabled { opacity: 0.45; cursor: default; }

    .kv-val { font: 11.5px var(--mono); color: var(--app-text-secondary); text-align: right; word-break: break-all; }
    .badge { display: inline-flex; align-items: center; color: var(--app-text-secondary); font-size: 11.5px; }
    .badge.ok { color: var(--app-success); }
    .badge.err { color: var(--app-danger); }

    .confirm-box { display: none; margin-top: 10px; padding: 12px; border: 1px solid var(--app-border-default); border-radius: 10px; background: var(--app-fog); flex-direction: column; gap: 10px; font-size: 12.5px; }
    .confirm-box.active { display: flex; }
  </style>
</head>
<body>
  <div class="app-shell">
    <!-- Column 1: Far-Left 46px Codex Icon Rail -->
    <nav class="icon-rail" id="iconRail" aria-label="Workspace Rail">
      <button type="button" class="rail-btn active" id="railChatBtn" data-i18n-title="navChat" title="Chat">
        <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></span>
      </button>
      <button type="button" class="rail-btn" id="railWorkspaceBtn" data-i18n-title="chooseWorkspaceTitle" title="Choose Workspace">
        <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/></svg></span>
      </button>
      <button type="button" class="rail-btn" id="railParallelBtn" data-i18n-title="setParCount" title="Reasoning &amp; Subagents">
        <span class="icon-slot"><svg viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></span>
      </button>
      <button type="button" class="rail-btn" id="railQuotaBtn" data-i18n-title="summaryTitle" title="Output &amp; Status">
        <span class="icon-slot"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span>
      </button>
      <button type="button" class="rail-btn" id="railCodexBtn" data-i18n-title="setCodexTitle" title="Codex Desktop Integration">
        <span class="icon-slot"><svg viewBox="0 0 24 24"><line x1="6" x2="6" y1="3" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/></svg></span>
      </button>
      <button type="button" class="rail-btn" id="railApiBtn" data-i18n-title="setSnipTitle" title="API &amp; CLI">
        <span class="icon-slot"><svg viewBox="0 0 24 24"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></svg></span>
      </button>
      <a class="rail-btn" id="railHelperBtn" href="/helper" target="_blank" rel="noopener" data-i18n-title="openHelperTip" title="Codex Unlimit Helper">
        <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/></svg></span>
      </a>

      <div class="rail-spacer"></div>

      <button type="button" class="rail-status-btn" id="railStatusBtn" title="Channel Status">
        <svg viewBox="0 0 24 24" style="width:13px;height:13px;"><path d="M12 17V5"/><path d="m7 12 5 5 5-5"/></svg>
        <span class="status-dot" id="healthDot"></span>
      </button>

      <button type="button" class="rail-usage-btn" id="railUsageBtn" data-i18n-title="usageTitle" title="Usage &amp; Quota">
        <svg viewBox="0 0 30 30" aria-hidden="true">
          <g id="usageRingArcs">
            <circle cx="15" cy="15" r="12.2" stroke="var(--quota-ring-track)" stroke-width="1.65" fill="none"/>
            <circle cx="15" cy="15" r="12.2" stroke="var(--quota-ring-fill)" stroke-width="1.65" stroke-dasharray="76.65" stroke-dashoffset="0" fill="none" transform="rotate(-90 15 15)"/>
          </g>
          <polygon points="15,10.6 19.4,15 15,19.4 10.6,15" fill="var(--quota-ring-diamond)" stroke="none"/>
        </svg>
      </button>

      <button type="button" class="rail-avatar-btn" id="accountBtn" title="Account">CU</button>

      <!-- Codex Usage Popover (Plan-aware: Plus 5h+Weekly vs Pro Weekly-only) -->
      <div class="rail-popover usage-popover" id="usageMenu">
        <div class="usage-source" id="usageSourceLabel">Usage source: Your Codex plan</div>
        <div class="popover-sep"></div>
        <div id="usage5hGroup">
          <div class="usage-row" id="usage5hRow">
            <span data-i18n="usage5hLimit">5h limit</span>
            <strong id="sidebarQ5hLeft">100% left</strong>
          </div>
          <div class="usage-mini-track" id="usage5hMiniWrap"><div class="usage-mini-fill" id="usage5hMiniBar"></div></div>
        </div>
        <div id="usage7dGroup">
          <div class="usage-row" id="usage7dRow">
            <span data-i18n="usageWeeklyLimit">Weekly limit</span>
            <strong id="sidebarQ7dLeft">--% left</strong>
          </div>
          <div class="usage-mini-track" id="usage7dMiniWrap"><div class="usage-mini-fill" id="usage7dMiniBar"></div></div>
        </div>
        <div class="usage-row" id="usageCreditsRow">
          <span data-i18n="usageCreditsLabel">Credits</span>
          <strong id="usageCreditsText" data-i18n="usageZeroCredits">0 credits</strong>
        </div>
        <div class="popover-sep"></div>
        <button type="button" class="popover-item-btn" id="manageUsageBtn">
          <span class="popover-item-left" data-i18n="manageUsage">Manage usage</span>
        </button>
      </div>

      <!-- Codex Account Popover -->
      <div class="rail-popover" id="accountMenu">
        <div class="account-header">
          <span class="account-avatar-lg">CU</span>
          <div class="account-title">
            <strong id="accountPlanName">Codex Unlimit</strong>
            <small id="accountPlanSub">0% Quota Relay</small>
          </div>
        </div>
        <div class="account-status-chips">
          <strong id="authBadge" style="color:var(--app-text); font-size:11.5px;">Auth: checking...</strong>
          <span class="badge" id="computerBadge">PC: checking...</span>
          <span class="badge" id="queueBadge">Queue: idle</span>
        </div>
        <div class="popover-sep"></div>
        <button type="button" class="popover-item-btn" id="menuPersonalizeBtn">
          <span class="popover-item-left">
            <span class="icon-slot"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/></svg></span>
            <span data-i18n="menuPersonalize">Personalization</span>
          </span>
        </button>
        <button type="button" class="popover-item-btn" id="themeToggleBtn">
          <span class="popover-item-left">
            <span class="icon-slot"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="M2 12h2"/><path d="M20 12h2"/></svg></span>
            <span data-i18n="themeTitle">Switch theme</span>
          </span>
        </button>
        <button type="button" class="popover-item-btn" id="openSettingsFromMenu">
          <span class="popover-item-left">
            <span class="icon-slot"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg></span>
            <span data-i18n="menuSettings">Settings</span>
          </span>
          <span class="popover-shortcut">Ctrl+,</span>
        </button>
        <div class="popover-sep"></div>
        <button type="button" class="popover-item-btn" id="menuCodexBtn">
          <span class="popover-item-left">
            <span class="icon-slot"><svg viewBox="0 0 24 24"><line x1="6" x2="6" y1="3" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/></svg></span>
            <span data-i18n="setCodexTitle">Codex Desktop Integration</span>
          </span>
        </button>
        <button type="button" class="popover-item-btn" id="menuApiBtn">
          <span class="popover-item-left">
            <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="m18 16 4-4-4-4"/><path d="m6 8-4 4 4 4"/><path d="m14.5 4-5 16"/></svg></span>
            <span data-i18n="setSnipTitle">API Endpoint &amp; CLI</span>
          </span>
        </button>
      </div>
    </nav>

    <!-- Column 2: 234px Glacial Mint Sidebar -->
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-header">
        <button type="button" class="sidebar-brand-btn" id="navChatBtn">
          <strong>Codex Unlimit</strong>
        </button>
        <div class="sidebar-header-icons">
          <button type="button" class="sidebar-icon-btn" id="navSettingsBtn" data-i18n-title="navSettings" title="Settings &amp; Quota">
            <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M7 12h10"/><path d="M10 18h4"/></svg></span>
          </button>
          <button type="button" class="sidebar-icon-btn" id="sidebarSearchBtn" data-i18n-title="searchTitle" title="Search chats">
            <span class="icon-slot"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg></span>
          </button>
        </div>

        <div class="sidebar-search-panel" id="sidebarSearchPanel">
          <input type="search" id="threadSearchInput" data-i18n-placeholder="searchPlaceholder" placeholder="Search chats..." />
          <button type="button" class="icon-button small" id="sidebarSearchClose">
            <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></span>
          </button>
        </div>
      </div>

      <div class="sidebar-primary">
        <button type="button" class="sidebar-row" id="clearChatBtn">
          <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></span>
          <span data-i18n="navNewChat">New chat</span>
        </button>
        <button type="button" class="sidebar-row" id="sidebarDotRow">
          <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg></span>
          <span>dot</span>
          <span class="dot-pill" id="sidebarDotBadge">1×</span>
        </button>
      </div>

      <div class="sidebar-scroll">
        <button type="button" class="sidebar-projects-btn" id="projectsToggleBtn">
          <span data-i18n="projectsHeading">Projects</span>
          <span class="projects-chev" id="projectsChev"></span>
        </button>
        <div id="threadList"></div>
      </div>
    </aside>

    <!-- Column 3: Floating Rounded Pure-White Main Sheet -->
    <main class="main-sheet">
      <header class="sheet-header">
        <div class="sheet-heading-left">
          <span class="icon-slot"><svg viewBox="0 0 24 24"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/></svg></span>
          <h1 class="topbar-title" id="chatViewTitle" data-i18n="topbarChat">Codex Unlimit</h1>
          <span class="brand-sub" id="baseUrlLabel">${safeBaseUrl}/v1</span>
        </div>

        <div class="sheet-actions">
          <span class="subtle-pill" id="quotaDeltaBadge" style="display:none;" data-i18n="quotaZeroLabel">0% 5h/7d Quota</span>
          <button type="button" class="icon-button" id="topSettingsBtn" data-i18n-title="navSettings" title="Settings &amp; Quota">
            <span class="icon-slot"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg></span>
          </button>
          <button type="button" class="icon-button" id="toggleSummaryBtn" data-i18n-title="summaryTitle" title="Environment &amp; Quota">
            <span class="icon-slot"><svg viewBox="0 0 24 24"><line x1="8" x2="21" y1="6" y2="6"/><line x1="8" x2="21" y1="12" y2="12"/><line x1="8" x2="21" y1="18" y2="18"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg></span>
          </button>
          <div class="has-codex-tip">
            <button type="button" class="icon-button" id="toggleSplitPaneBtn" aria-label="Show tabs">
              <span class="icon-slot"><svg viewBox="0 0 24 24"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/></svg></span>
            </button>
            <div class="codex-tip-pill" role="tooltip">
              <span data-i18n="showPaneTip">Show tabs</span>
              <span class="codex-tip-kbd">Ctrl+Shift+B</span>
            </div>
          </div>
        </div>
      </header>

      <aside class="summary-panel" id="summaryPanel">
        <div class="summary-panel-head">
          <span data-i18n="summaryHeading">Output &amp; Status</span>
          <button type="button" class="icon-button small" id="closeSummaryBtn">
            <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></span>
          </button>
        </div>
        <div>
          <div class="sum-row"><span data-i18n="sumEndpoint">Base URL</span><span id="sumBaseUrl">${safeBaseUrl}/v1</span></div>
          <div class="sum-row"><span data-i18n="sumPc">PC</span><span id="sumPcText">--</span></div>
          <div class="sum-row"><span data-i18n="sumWorkspace">Workspace</span><span id="sumWorkspaceText">--</span></div>
          <div class="sum-row"><span data-i18n="sumParallel">Subagents</span><span id="sumParText">1×</span></div>
          <div class="sum-row"><span data-i18n="q5hLabel">5h Quota</span><span id="sumQ5hText">0%</span></div>
          <div class="sum-row"><span data-i18n="q7dLabel">7d Quota</span><span id="sumQ7dText">0%</span></div>
          <div class="sum-row"><span data-i18n="sumLastTurn">Last Turn</span><span id="sumLastTurnText">--</span></div>
        </div>
      </aside>

      <div class="sheet-workspace" id="sheetWorkspace">
      <section id="chatView">
        <div class="chat-scroll" id="chatScroll">
          <div class="chat-box" id="chatBox">
            <div class="empty-hint" id="emptyHint">
              <div class="empty-codex-mark"><svg viewBox="0 0 28 28" aria-hidden="true"><path d="${CODEX_KNOT_PATH}"/></svg></div>
              <h2 id="emptyHintHeading" data-i18n="emptyTitle">What can I help with?</h2>
            </div>
          </div>
        </div>

        <div class="composer-dock">
          <div class="composer-stack">
            <!-- Recessed Codex Top Bar (This PC + Clickable Workspace Folder) -->
            <div class="composer-top-bar" id="composerTopBar">
              <button type="button" class="top-bar-pc" id="pcInfoChip">
                <span class="icon-slot"><svg viewBox="0 0 24 24"><rect width="18" height="12" x="3" y="4" rx="2"/><line x1="2" x2="22" y1="20" y2="20"/></svg></span>
                <span id="pcNameBarLabel" data-i18n="thisComputer">This computer</span>
              </button>
              <button type="button" class="top-bar-ws" id="workspaceBarBtn">
                <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/></svg></span>
                <span id="workspaceBarLabel" data-i18n="chooseWorkspaceShort">Select folder</span>
              </button>
              <button type="button" class="top-bar-ws-clear" id="workspaceBarClearBtn" style="display:none;" title="Clear workspace">×</button>
            </div>

            <div class="composer" id="composerBox">
              <div class="composer-context-tray" id="composerContextTray"></div>
              <div class="composer-extras" id="composerExtras">
                <div class="sys-preset-bar" id="sysPresetBar">
                  <span class="sys-preset-label" data-i18n="sysPresetLabel">Astra 6.3 Presets</span>
                  <button type="button" class="sys-preset-btn" data-sys-preset="steinberger" id="sysPresetSteinberger" data-i18n="sysPresetSteinberger">Astra 6.3 Craft &amp; Autoreview</button>
                  <button type="button" class="sys-preset-btn" data-sys-preset="astr4" id="sysPresetAstr4" data-i18n="sysPresetAstr4">ASTR4 Direct Operator</button>
                  <button type="button" class="sys-preset-btn" data-sys-preset="mission" id="sysPresetMission" data-i18n="sysPresetMission">Mission End-to-End</button>
                  <button type="button" class="sys-preset-btn" data-sys-preset="bugfix" id="sysPresetBugfix" data-i18n="sysPresetBugfix">7-Step Bug Fix</button>
                  <button type="button" class="sys-preset-btn clear-btn" data-sys-preset="clear" id="sysPresetClear" data-i18n="sysPresetClear">Clear</button>
                </div>
                <textarea id="systemInput" data-i18n-placeholder="systemPlaceholder" placeholder="Optional system or developer instructions..."></textarea>
                <div class="ws-inline">
                  <label>
                    <input type="checkbox" id="workspaceModeChk" />
                    <span data-i18n="workspaceChk">Workspace mode (-w native tools)</span>
                  </label>
                  <input type="text" id="workspaceDirInput" placeholder="C:\\workspace\\my-project" style="display:none; flex:1; min-width:200px;" />
                  <button type="button" class="btn" id="openFolderDialogBtn" data-i18n="browseBtn">Browse...</button>
                </div>
              </div>

              <textarea id="promptInput" data-i18n-placeholder="promptPlaceholder" placeholder="Collaborate with Codex..."></textarea>
              <input type="file" id="fileUploadInput" multiple class="sr-only" />

              <div class="composer-footer">
                <div class="composer-left">
                  <button type="button" class="plus-flat-btn" id="plusToggleBtn" data-i18n-title="extrasTitle" title="Attach files or prompt settings">
                    <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="M5 12h14"/><path d="M12 5v14"/></svg></span>
                  </button>

                  <button type="button" class="full-access-btn" id="workspaceQuickBtn">
                    <span class="icon-slot" id="approvalBtnIcon"><svg viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg></span>
                    <span id="workspaceQuickText" data-i18n="fullAccessLabel">Full access</span>
                  </button>
                </div>

                <div class="composer-right">
                  <span class="stage-pill" id="stageLabel">Ready</span>
                  <button type="button" class="stop-btn" id="stopBtn" style="display:none;" data-i18n="stopBtn">Stop</button>

                  <!-- Bottom-Right Lightning Trigger -> Effort Slider + Lit Bolt Parallel Multiplier + Clean Model Picker -->
                  <div class="picker-wrap">
                    <button type="button" class="lightning-pill" id="parallelChip">
                      <svg class="bolt-icon" viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                      <span id="parallelChipModelText">GPT-6.3 Astra</span>
                      <span id="parallelChipEffortText" class="lightning-effort-tag is-ultra">Ultra</span>
                      <span id="parallelChipParBadge" class="lightning-par-badge">1×</span>
                    </button>

                    <select id="modelSelect" class="sr-only" aria-label="Model">
                      <option value="gpt-6.3-astra" selected>GPT-6.3 Astra</option>
                      <option value="gpt-6.2-sol">GPT-6.2 Sol</option>
                      <option value="gpt-6.2-astra">GPT-6.2 Astra</option>
                      <option value="gpt-6.1-terra">GPT-6.1 Terra</option>
                      <option value="gpt-6.1-sol">GPT-6.1 Sol</option>
                      <option value="gpt-6-astra">GPT-6 Astra</option>
                      <option value="gpt-6-sol">GPT-6 Sol</option>
                      <option value="gpt-6-luna">GPT-6 Luna</option>
                      <option value="gpt-5.6-luna">GPT-5.6 Luna</option>
                      <option value="gpt-5.5">GPT-5.5</option>
                      <option value="dot-direct">Dot Direct</option>
                    </select>
                    <select id="effortSelect" class="sr-only" aria-label="Reasoning Effort">
                      <option value="">Auto</option>
                      <option value="low">low</option>
                      <option value="medium">medium</option>
                      <option value="high">high</option>
                      <option value="xhigh">xhigh</option>
                      <option value="ultra" selected>ultra</option>
                      <option value="persistent">persistent</option>
                    </select>
                  </div>

                  <button type="button" class="send-btn" id="sendBtn" data-i18n-title="sendTitle" title="Send">
                    <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg></span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div class="split-resizer" id="splitResizer"></div>

      <!-- Right-Side Codex Multi-Tab Split Pane (Browser, Side Chat, Pages, Terminal, Files) -->
      <aside class="split-pane" id="splitPane" aria-label="Right split pane">
        <div class="split-tabbar">
          <div class="split-tabs-scroll" id="splitTabsScroll"></div>
          <button type="button" class="icon-button small" id="paneAddTabBtn" data-i18n-title="newTabTitle" title="New tab">
            <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="M5 12h14"/><path d="M12 5v14"/></svg></span>
          </button>
          <button type="button" class="icon-button small" id="paneMaxBtn" data-i18n-title="maximizePaneTitle" title="Expand / Restore">
            <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/></svg></span>
          </button>
          <button type="button" class="icon-button small" id="paneCloseBtn" data-i18n-title="closePaneTitle" title="Hide tabs">
            <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></span>
          </button>
        </div>
        <div class="split-body" id="paneBody"></div>
      </aside>
      </div>

      <section id="settingsView">
        <div class="settings-card">
          <nav class="settings-nav" aria-label="Settings Navigation">
            <button type="button" class="settings-nav-btn" id="settingsBackBtn">
              <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></span>
              <span data-i18n="backToChat">Back to chat</span>
            </button>
            <div class="popover-sep"></div>
            <button type="button" class="settings-nav-btn active" data-settings-jump="secGeneral" data-i18n="secGeneral">General</button>
            <button type="button" class="settings-nav-btn" data-settings-jump="secEngine" data-i18n="setEngineTitle">Parallel &amp; Engine</button>
            <button type="button" class="settings-nav-btn" data-settings-jump="secQuota" data-i18n="setQuotaTitle">Codex Quota (5h / 7d)</button>
            <button type="button" class="settings-nav-btn" data-settings-jump="secCodex" data-i18n="setCodexTitle">Codex Desktop Integration</button>
            <button type="button" class="settings-nav-btn" data-settings-jump="secApi" data-i18n="setSnipTitle">API Endpoint &amp; CLI</button>
          </nav>

          <div class="settings-content">
            <div class="settings-page">
              <div class="settings-header">
                <h2 data-i18n="topbarSettings">Settings &amp; Quota</h2>
                <button type="button" class="btn" id="settingsBackMobileBtn" data-i18n="backToChat">Back to chat</button>
              </div>

              <section id="secGeneral">
                <div class="settings-group-title" data-i18n="secGeneral">General</div>
                <div class="settings-row">
                  <div class="settings-row-copy">
                    <strong data-i18n="langLabel">Language</strong>
                    <small data-i18n="langHint">Switch workbench display language</small>
                  </div>
                  <select id="langSelect" class="settings-select" aria-label="Language">
                    <option value="en">English</option>
                    <option value="zh-Hant">繁體中文</option>
                    <option value="zh-Hans">简体中文</option>
                    <option value="ja">日本語</option>
                  </select>
                </div>
                <div class="settings-row">
                  <div class="settings-row-copy">
                    <strong data-i18n="themeLabel">Appearance</strong>
                    <small data-i18n="themeHint">Follow system or lock light / dark palette</small>
                  </div>
                  <select id="themeSelect" class="settings-select" aria-label="Appearance">
                    <option value="system" data-i18n="themeSystem">System</option>
                    <option value="light" data-i18n="themeLight">Light</option>
                    <option value="dark" data-i18n="themeDark">Dark</option>
                  </select>
                </div>
                <label class="settings-row settings-toggle-row" id="persistentSettingRow">
                  <div class="settings-row-copy">
                    <strong data-i18n="persistentSettingLabel">Persistent mode</strong>
                    <small data-i18n="persistentSettingHint">Unlock the ∞ Persistent stop on the reasoning slider for long-running autonomous execution</small>
                  </div>
                  <input type="checkbox" id="persistentModeSettingChk" checked />
                  <span class="settings-switch"></span>
                </label>
                <label class="settings-row settings-toggle-row" id="windowsStartupSettingRow">
                  <div class="settings-row-copy">
                    <strong data-i18n="windowsStartupLabel">Start API server on Windows sign-in</strong>
                    <small data-i18n="windowsStartupHint">Automatically launch http://127.0.0.1:8787 silently at boot (HKCU Run, Startup shortcut &amp; keepalive watchdog)</small>
                  </div>
                  <input type="checkbox" id="windowsStartupChk" />
                  <span class="settings-switch"></span>
                </label>
              </section>

              <section id="secEngine">
                <div class="settings-group-title" data-i18n="setEngineTitle">Parallel &amp; Engine</div>
                <label class="settings-row settings-toggle-row">
                  <div class="settings-row-copy">
                    <strong data-i18n="setForceUltra">Force Ultra on xhigh requests</strong>
                    <small data-i18n="setForceUltraHint">Upgrades gpt-6.3-astra / gpt-6.2-astra xhigh to ultra</small>
                  </div>
                  <input type="checkbox" id="forceUltraChk" checked />
                  <span class="settings-switch"></span>
                </label>

                <label class="settings-row settings-toggle-row">
                  <div class="settings-row-copy">
                    <strong data-i18n="setWsBridge">Codex Desktop Native Workspace Bridge</strong>
                    <small data-i18n="setWsBridgeHint">Runs Codex workspace tasks natively on the connected PC</small>
                  </div>
                  <input type="checkbox" id="workspaceBridgeChk" checked />
                  <span class="settings-switch"></span>
                </label>

                <div class="settings-row">
                  <div class="settings-row-copy">
                    <strong data-i18n="setParCount">Parallel Workers</strong>
                    <small data-i18n="setParHint">Spawns 2–7 fast workers + 1 Ultra integrator</small>
                  </div>
                  <select id="parallelAgentsSelect" class="settings-select">
                    <option value="1" data-i18n="parOff">1× (Single subagent)</option>
                    <option value="2">2× parallel workers + 1 integrator</option>
                    <option value="3">3× parallel workers + 1 integrator</option>
                    <option value="4">4× parallel workers + 1 integrator</option>
                    <option value="5">5× parallel workers + 1 integrator</option>
                    <option value="6">6× parallel workers + 1 integrator</option>
                    <option value="7">7× parallel workers + 1 integrator</option>
                  </select>
                </div>

                <div class="settings-row">
                  <div class="settings-row-copy">
                    <strong data-i18n="setParWorker">Worker Model / Effort</strong>
                    <small data-i18n="setParWorkerHint">Fast worker model used for Phase 1 slices</small>
                  </div>
                  <select id="parallelWorkerSelect" class="settings-select">
                    <option value="gpt-6.3-astra|ultra">gpt-6.3-astra / ultra</option>
                    <option value="gpt-6.3-astra|high">gpt-6.3-astra / high</option>
                    <option value="gpt-6.2-sol|high">gpt-6.2-sol / high</option>
                    <option value="gpt-6.2-sol|medium">gpt-6.2-sol / medium</option>
                    <option value="gpt-6.2-astra|high">gpt-6.2-astra / high</option>
                    <option value="gpt-6.2-astra|ultra">gpt-6.2-astra / ultra</option>
                  </select>
                </div>

                <div class="settings-row">
                  <div class="settings-row-copy">
                    <strong data-i18n="setSpool">Local Spool Transport</strong>
                    <small data-i18n="setSpoolHint">Disk staging for oversized prompts</small>
                  </div>
                  <select id="spoolModeSelect" class="settings-select">
                    <option value="off" data-i18n="spoolOff">off (Direct room envelope)</option>
                    <option value="auto" data-i18n="spoolAuto">auto (&gt;12K chars)</option>
                    <option value="on" data-i18n="spoolOn">on (Always spool)</option>
                  </select>
                </div>

                <div class="settings-row">
                  <div class="settings-row-copy">
                    <strong data-i18n="setLastTurn">Last Turn Telemetry</strong>
                  </div>
                  <span class="kv-val" id="lastTurnText">No turns recorded yet</span>
                </div>
              </section>

              <section id="secQuota">
                <div class="settings-header" style="margin-bottom:8px;">
                  <div class="settings-group-title" style="margin:0;" data-i18n="setQuotaTitle">Codex Quota (5h / 7d)</div>
                  <button type="button" class="btn" id="refreshQuotaBtn" data-i18n="refreshBtn">Refresh</button>
                </div>
                <div class="settings-row" style="display:block;">
                  <div style="display:flex; justify-content:space-between; font-size:12.5px;">
                    <span data-i18n="q5hLabel">5-Hour Window</span>
                    <span id="q5hText">--% used</span>
                  </div>
                  <div class="bar-track"><div class="bar-fill" id="q5hBar"></div></div>
                  <div class="muted-note" id="q5hReset">Resets: --</div>
                </div>
                <div class="settings-row" style="display:block;">
                  <div style="display:flex; justify-content:space-between; font-size:12.5px;">
                    <span data-i18n="q7dLabel">7-Day Window</span>
                    <span id="q7dText">--% used</span>
                  </div>
                  <div class="bar-track"><div class="bar-fill" id="q7dBar"></div></div>
                  <div class="muted-note" id="q7dReset">Resets: --</div>
                </div>
              </section>

              <section id="secCodex">
                <div class="settings-header" style="margin-bottom:8px;">
                  <div class="settings-group-title" style="margin:0;" data-i18n="setCodexTitle">Codex Desktop Integration</div>
                  <span class="subtle-pill" id="codexModeBadge">Checking...</span>
                </div>
                <div class="settings-row">
                  <span data-i18n="cfgFileLabel">Config file</span>
                  <span class="kv-val" id="cfgPathText">--</span>
                </div>
                <div class="settings-row">
                  <span>openai_base_url</span>
                  <span class="kv-val" id="cfgBaseText">--</span>
                </div>
                <div class="settings-row">
                  <span>model_provider</span>
                  <span class="kv-val" id="cfgProvText">--</span>
                </div>
                <div class="settings-row">
                  <span data-i18n="cfgBackupLabel">Backup state</span>
                  <span class="kv-val" id="cfgBackupText">--</span>
                </div>
                <div id="cfgWarnings" class="warn-note"></div>
                <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:12px;">
                  <button type="button" class="btn primary" id="askConnectBtn" data-i18n="connectBtn">Connect Codex Desktop</button>
                  <button type="button" class="btn" id="askRestoreBtn" data-i18n="restoreBtn">Restore Default Codex</button>
                  <a class="btn" id="openHelperBtn" href="/helper" target="_blank" rel="noopener" data-i18n="openHelperBtn">Open Deploy Helper (/helper)</a>
                </div>
                <div class="confirm-box" id="confirmBox">
                  <div id="confirmText"></div>
                  <label id="setModelOptWrap" style="display:none; align-items:center; gap:6px; cursor:pointer;">
                    <input type="checkbox" id="setModelChk" />
                    <span data-i18n="setDefaultModelChk">Also set default model = "gpt-6.3-astra"</span>
                  </label>
                  <div style="display:flex; gap:8px;">
                    <button type="button" class="btn" id="cancelConfirmBtn" data-i18n="cancelBtn">Cancel</button>
                    <button type="button" class="btn primary" id="execConfirmBtn" data-i18n="confirmBtn">Confirm</button>
                  </div>
                </div>
              </section>

              <section id="secApi">
                <div class="settings-group-title" data-i18n="setSnipTitle">API Endpoint &amp; CLI</div>
                <div class="settings-row" id="apiKeyWrap" style="display:none;">
                  <div class="settings-row-copy">
                    <strong data-i18n="apiKeyLabel">API Key</strong>
                  </div>
                  <input type="password" id="apiKeyInput" class="settings-input" placeholder="DOT_ASTRA_API_KEY" />
                </div>
                <div id="snippetsBody" style="display:flex; flex-direction:column; gap:10px; margin-top:8px;"></div>
              </section>
            </div>
          </div>
        </div>
      </section>
    </main>
  </div>

  <!-- Top-Level Floating Popover Portal (escapes main-sheet/chatView overflow & container clipping) -->
  <div class="popover-portal" id="popoverPortal">
    <div class="computer-menu" id="computerMenu" role="menu" aria-label="Select computer"></div>
    <div class="slash-palette" id="slashPalette" role="listbox" aria-label="Slash commands and skills"></div>
    <div class="plus-menu" id="plusMenu">
      <button type="button" class="popover-item-btn" id="plusUploadBtn">
        <span class="popover-item-left">
          <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg></span>
          <span data-i18n="uploadFilesAction">Upload images or files</span>
        </span>
      </button>
      <button type="button" class="popover-item-btn" id="plusSystemBtn">
        <span class="popover-item-left">
          <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></span>
          <span data-i18n="systemPromptAction">System instructions</span>
        </span>
      </button>
      <button type="button" class="popover-item-btn" id="plusSlashBtn">
        <span class="popover-item-left">
          <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="m7 20 10-16"/></svg></span>
          <span data-i18n="slashCommandsAction">Commands &amp; Skills (/)</span>
        </span>
      </button>
    </div>
    <div class="approval-menu" id="approvalMenu">
      <div class="approval-head">
        <span data-i18n="approvalHeader">How should Codex approve actions?</span>
      </div>
      <button type="button" class="approval-opt" data-approval="ask" id="approvalOptAsk">
        <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v6"/><path d="M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg></span>
        <span class="approval-opt-copy">
          <strong data-i18n="approvalAsk">Require approval</strong>
          <small data-i18n="approvalAskDesc">Always ask before editing external files or using the network</small>
        </span>
        <span class="approval-chk" id="approvalChkAsk"></span>
      </button>
      <button type="button" class="approval-opt" data-approval="auto" id="approvalOptAuto">
        <span class="icon-slot"><svg viewBox="0 0 24 24"><rect width="18" height="14" x="3" y="5" rx="2"/><path d="m7 10 3 2-3 2"/><path d="M12 14h4"/></svg></span>
        <span class="approval-opt-copy">
          <strong data-i18n="approvalAuto">Approve on my behalf</strong>
          <small data-i18n="approvalAutoDesc">Ask only for actions detected as potentially unsafe</small>
        </span>
        <span class="approval-chk" id="approvalChkAuto"></span>
      </button>
      <button type="button" class="approval-opt is-full" data-approval="full" id="approvalOptFull">
        <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg></span>
        <span class="approval-opt-copy">
          <strong data-i18n="approvalFull">Full access</strong>
          <small data-i18n="approvalFullDesc">Unrestricted access to network and any file on your computer</small>
        </span>
        <span class="approval-chk" id="approvalChkFull">✓</span>
      </button>
    </div>
    <div class="model-menu" id="modelMenu">
      <!-- Sub-view A: Codex Silky Reasoning Effort Slider + Top-Left Lit Bolt (1×..7× Subagents) -->
      <div id="parSubView" style="display:flex; flex-direction:column; gap:10px;">
        <div class="par-pop-head">
          <div class="bolt-tip-wrap" id="boltTipWrap">
            <div class="bolt-tier-tip" id="boltTierTip">
              <strong id="boltTipTitle">1× 子代理</strong>
              <span id="boltTipSub" data-i18n="boltTipSub">點擊切換 1×–7×</span>
            </div>
            <button type="button" class="par-pop-bolt-btn" id="boltParallelBtn" data-i18n-title="toggleParTitle" title="Toggle Parallel Subagents (1x-7x)">
              <svg viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
              <span class="bolt-tier-tag" id="boltTierTag">1×</span>
            </button>
          </div>
          <div class="par-pop-center" id="effortPopCenter">
            <strong id="effortSliderTitle" class="tone-ultra">Ultra</strong>
            <button type="button" class="model-link-btn" id="openModelSubViewBtn">
              <span id="modelSubLinkText">GPT-6.3 Astra</span>
              <span>›</span>
            </button>
            <div class="effort-sub-notice" id="effortSubNotice" style="display:none;"></div>
          </div>
          <button type="button" class="reset-icon-btn" id="parallelResetBtn" data-i18n-title="resetEffortTitle" title="Reset defaults">
            <svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
          </button>
        </div>

        <div class="codex-slider-row" id="effortSliderRow">
          <div class="codex-effort-track" id="effortSliderTrack" role="slider" aria-label="Reasoning Effort Slider" aria-valuemin="0" aria-valuemax="4" aria-valuenow="4" tabindex="0">
            <span class="codex-detent-dot" data-stop="0" style="left:calc(14px + (100% - 28px) * 0);"></span>
            <span class="codex-detent-dot" data-stop="1" style="left:calc(14px + (100% - 28px) * 0.2);"></span>
            <span class="codex-detent-dot" data-stop="2" style="left:calc(14px + (100% - 28px) * 0.4);"></span>
            <span class="codex-detent-dot" data-stop="3" style="left:calc(14px + (100% - 28px) * 0.6);"></span>
            <span class="codex-detent-dot" data-stop="4" style="left:calc(14px + (100% - 28px) * 0.8);"></span>
            <span class="codex-detent-inf" id="persistentModeBtn" data-stop="5" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M12 12c-2-2.67-4-4-6-4a4 4 0 1 0 0 8c2 0 4-1.33 6-4Zm0 0c2 2.67 4 4 6 4a4 4 0 1 0 0-8c-2 0-4 1.33-6 4Z"/></svg>
            </span>
            <div class="codex-effort-fill" id="effortSliderFill">
              <div class="codex-fill-blue"></div>
              <div class="codex-fill-purple" id="effortSliderPurple"></div>
              <div class="codex-fill-persistent" id="effortSliderPersistent"></div>
              <div class="codex-stars-layer">
                <span class="codex-star" style="top:22%;width:2px;height:2px;animation-duration:4.1s;animation-delay:-0.4s;"></span>
                <span class="codex-star" style="top:68%;width:1.5px;height:1.5px;animation-duration:5.2s;animation-delay:-1.7s;"></span>
                <span class="codex-star" style="top:38%;width:2.5px;height:2.5px;animation-duration:3.6s;animation-delay:-2.9s;"></span>
                <span class="codex-star" style="top:76%;width:2px;height:2px;animation-duration:4.8s;animation-delay:-0.9s;"></span>
                <span class="codex-star" style="top:28%;width:2px;height:2px;animation-duration:5.6s;animation-delay:-3.8s;"></span>
                <span class="codex-star" style="top:56%;width:3px;height:3px;animation-duration:3.9s;animation-delay:-2.1s;"></span>
                <span class="codex-star" style="top:44%;width:1.5px;height:1.5px;animation-duration:4.5s;animation-delay:-4.4s;"></span>
                <span class="codex-star" style="top:82%;width:2px;height:2px;animation-duration:6.1s;animation-delay:-1.2s;"></span>
                <span class="codex-star" style="top:19%;width:2.5px;height:2.5px;animation-duration:4.3s;animation-delay:-3.3s;"></span>
                <span class="codex-star" style="top:63%;width:2px;height:2px;animation-duration:5.0s;animation-delay:-0.7s;"></span>
                <span class="codex-star" style="top:34%;width:1.8px;height:1.8px;animation-duration:3.5s;animation-delay:-2.5s;"></span>
                <span class="codex-star" style="top:72%;width:2.5px;height:2.5px;animation-duration:5.9s;animation-delay:-4.9s;"></span>
                <span class="codex-star" style="top:50%;width:2px;height:2px;animation-duration:4.4s;animation-delay:-1.9s;"></span>
                <span class="codex-star" style="top:25%;width:1.5px;height:1.5px;animation-duration:6.2s;animation-delay:-5.5s;"></span>
                <span class="codex-star cosmic-star" style="top:17%;width:2.6px;height:2.6px;animation-duration:2.5s;animation-delay:-0.2s;"></span>
                <span class="codex-star cosmic-star" style="top:62%;width:2px;height:2px;animation-duration:3.1s;animation-delay:-1.1s;"></span>
                <span class="codex-star cosmic-star" style="top:41%;width:3px;height:3px;animation-duration:2.2s;animation-delay:-1.8s;"></span>
                <span class="codex-star cosmic-star" style="top:79%;width:2.4px;height:2.4px;animation-duration:2.8s;animation-delay:-0.6s;"></span>
                <span class="codex-star cosmic-star" style="top:31%;width:2.2px;height:2.2px;animation-duration:2.4s;animation-delay:-2.1s;"></span>
                <span class="codex-star cosmic-star" style="top:54%;width:2.8px;height:2.8px;animation-duration:3.3s;animation-delay:-1.4s;"></span>
                <span class="codex-star cosmic-star" style="top:70%;width:2px;height:2px;animation-duration:2.7s;animation-delay:-0.9s;"></span>
                <span class="codex-star cosmic-star" style="top:24%;width:2.3px;height:2.3px;animation-duration:2.9s;animation-delay:-2.4s;"></span>
              </div>
            </div>
            <div class="codex-effort-thumb" id="effortSliderThumb">
              <span class="codex-thumb-inf" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d="M12 12c-2-2.67-4-4-6-4a4 4 0 1 0 0 8c2 0 4-1.33 6-4Zm0 0c2 2.67 4 4 6 4a4 4 0 1 0 0-8c-2 0-4 1.33-6 4Z"/></svg>
              </span>
            </div>
          </div>
        </div>
        <input type="range" min="0" max="4" step="1" value="4" id="effortSlider" class="sr-only" aria-label="Reasoning Effort Range" />

        <div class="parallel-picker-box" id="parallelPickerBox">
          <div class="parallel-picker-label">
            <span data-i18n="parSubagentsShort">Parallel Subagents</span>
            <strong id="parallelCountDisplay">3×</strong>
          </div>
          <div class="parallel-pills-row" id="parallelPillsRow"></div>
          <input type="range" min="1" max="7" step="1" value="1" id="parallelSlider" class="sr-only" aria-label="Parallel Subagents Slider" />
        </div>
      </div>

      <!-- Sub-view B: Clean Base Model Picker (zero -ultra model names) -->
      <div id="modelSubView" style="display:none;">
        <div class="subview-head" id="modelSubHead">
          <button type="button" class="subview-back" id="backToParallelBtn">‹</button>
          <span data-i18n="selectModelHeading">Select model</span>
        </div>
        <div class="model-menu-list" id="modelMenuList"></div>
      </div>
    </div>
  </div>

  <!-- Create Project Modal (Codex Desktop Style) -->
  <div class="folder-dialog-backdrop" id="folderDialogBackdrop">
    <div class="folder-dialog" role="dialog" aria-modal="true" aria-labelledby="folderDialogTitle">
      <div class="folder-dialog-head">
        <span id="folderDialogTitle" data-i18n="createProjectTitle">Create project</span>
        <button type="button" class="icon-button small" id="folderDialogCloseBtn">
          <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></span>
        </button>
      </div>

      <div class="project-name-wrap">
        <span class="project-name-icon">
          <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/></svg></span>
        </span>
        <input type="text" id="projectNameInput" data-i18n-placeholder="projectNamePh" placeholder="Project name" />
      </div>

      <div class="project-sources-head">
        <span data-i18n="sourceFoldersLabel">Source folders</span>
        <span class="project-pc-chip">
          <span class="icon-slot"><svg viewBox="0 0 24 24"><rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/></svg></span>
          <span id="projectModalPcName" data-i18n="thisComputerLabel">This computer</span>
        </span>
      </div>

      <div class="project-folders-card" id="projectFoldersCard">
        <div id="projectFoldersList"></div>
        <button type="button" class="project-add-folder-row" id="addProjectFolderRowBtn">
          <span class="icon-slot"><svg viewBox="0 0 24 24"><path d="M12 10v6"/><path d="M9 13h6"/><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg></span>
          <span data-i18n="addFolderRow">Add folder</span>
        </button>
      </div>

      <div class="inline-folder-picker" id="inlineFolderPicker">
        <div class="folder-dialog-pathrow">
          <button type="button" class="btn" id="folderUpBtn">↑</button>
          <input type="text" id="folderPathInput" placeholder="C:\\workspace" />
          <button type="button" class="btn" id="folderGoBtn" data-i18n="goBtn">Go</button>
        </div>
        <div class="folder-shortcuts" id="folderShortcuts"></div>
        <div class="folder-entries" id="folderEntriesList"></div>
        <div class="inline-picker-foot">
          <button type="button" class="btn primary" id="folderSelectCurrentBtn" data-i18n="addThisFolderBtn">Add This Folder</button>
        </div>
      </div>

      <div class="folder-dialog-foot">
        <button type="button" class="project-cancel-btn" id="folderCancelBtn" data-i18n="cancelBtn">Cancel</button>
        <button type="button" class="project-create-btn" id="createProjectSubmitBtn" data-i18n="createProjectSubmit">Create project</button>
      </div>
    </div>
  </div>

  <script>
    const BOOT = ${bootConfigJson};

    const I18N = {
      en: {
        navNewChat: "New chat",
        navChat: "Chat",
        navSettings: "Settings & Quota",
        menuSettings: "Settings",
        menuPersonalize: "Personalization",
        projectsHeading: "Projects",
        workspaceGroup: "General",
        searchTitle: "Search chats",
        searchPlaceholder: "Search chats...",
        themeTitle: "Switch theme",
        usageTitle: "Usage & Quota",
        usage5hLimit: "5h limit",
        usageWeeklyLimit: "Weekly limit",
        usageCreditsLabel: "Credits",
        usageZeroCredits: "0 credits",
        usageSourcePlanFmt: "Usage source: Your {plan} plan",
        manageUsage: "Manage usage",
        leftSuffix: "% left",
        showPaneTip: "Show tabs",
        newTabTitle: "New tab",
        maximizePaneTitle: "Expand / Restore",
        closePaneTitle: "Hide tabs",
        paneSearchPh: "Search files or enter URL",
        paneOpenHeading: "Open",
        paneCardSideChat: "Side chat",
        paneCardPage: "Page",
        paneCardTerminal: "Terminal",
        paneCardFiles: "Files",
        paneSideChatSub: "Ask follow-up questions here without interrupting main chat",
        paneSideChatPh: "Ask a side question...",
        paneUntitledPage: "Untitled page",
        panePagePh: "Write notes, checklists, or specs...",
        paneTmplTodo: "Todo list",
        paneTmplProj: "Project tracker",
        paneTmplWeekly: "Weekly update",
        paneTmplFeedback: "Feedback log",
        paneFilesEmptyTitle: "Open file",
        paneFilesEmptySub: "Select a file from the workspace tree",
        paneFilesFilterPh: "Filter files...",
        paneBrowserHint: "External sites that block iframes can be opened externally.",
        paneBrowserOpenExt: "Open external",
        paneBrowserPreviewBtn: "Preview",
        compMenuTitle: "Devices on account",
        compRefreshBtn: "Refresh",
        compLocalAccess: "This PC · Access allowed",
        compConnAccess: "Connected · Access allowed",
        compNoAccess: "Connected · No access",
        compOffline: "Offline · No access",
        summaryTitle: "Output & Quota",
        summaryHeading: "Output & Status",
        sumEndpoint: "Base URL",
        sumPc: "PC",
        sumWorkspace: "Workspace",
        sumParallel: "Subagents",
        sumLastTurn: "Last Turn",
        backToChat: "Back to chat",
        secGeneral: "General",
        langLabel: "Language",
        langHint: "Switch workbench display language",
        themeLabel: "Appearance",
        themeHint: "Follow system or lock light / dark palette",
        themeSystem: "System",
        themeLight: "Light",
        themeDark: "Dark",
        persistentSettingLabel: "Persistent mode",
        persistentSettingHint: "Unlock the ∞ Persistent stop on the reasoning slider for long-running autonomous execution",
        windowsStartupLabel: "Start API server on Windows sign-in",
        windowsStartupHint: "Automatically launch http://127.0.0.1:8787 silently at boot (HKCU Run, Startup shortcut & keepalive watchdog)",
        keepHoldingPersistent: "Keep holding to enable",
        consumesLimitsFaster: "Consumes usage limits faster",
        topbarChat: "Codex Unlimit",
        topbarSettings: "Settings & Quota",
        quotaZeroLabel: "0% 5h/7d Quota",
        quotaDeltaFmt: "Quota {d}%",
        emptyTitle: "What should we work on?",
        emptyWorkspaceFmt: "What should we work on in {ws}?",
        thisComputer: "This PC",
        chooseWorkspaceShort: "Select folder",
        chooseWorkspaceTitle: "Create project",
        createProjectTitle: "Create project",
        createProjectSubmit: "Create project",
        projectNamePh: "Project name",
        sourceFoldersLabel: "Source folders",
        addFolderRow: "Add folder",
        addThisFolderBtn: "Add This Folder",
        recentItemsHeading: "Recent items",
        showMoreLabel: "Show more",
        showLessLabel: "Show less",
        approvalHeader: "How should Codex approve actions?",
        approvalAsk: "Require approval",
        approvalAskDesc: "Always ask before editing external files or using the network",
        approvalAuto: "Approve on my behalf",
        approvalAutoDesc: "Ask only for actions detected as potentially unsafe",
        approvalFull: "Full access",
        approvalFullDesc: "Unrestricted access to network and any file on your computer",
        boltTipTitleFmt: "{n}× subagents",
        boltTipSub: "Click to cycle 1×–7×",
        updateAvailFmt: "Update available (v{v}) — click to download",
        browseBtn: "Browse...",
        goBtn: "Go",
        noWorkspaceBtn: "No Workspace",
        selectFolderBtn: "Add This Folder",
        drivesLabel: "Drives",
        uploadFilesAction: "Upload images or files",
        systemPromptAction: "System instructions",
        slashCommandsAction: "Commands & Skills (/)",
        slashSkillsHeader: "Installed Local Skills",
        slashMcpHeader: "Configured MCP Servers",
        slashEmpty: "No matching commands or skills",
        slashBack: "Back",
        slashCmdMcp: "MCP",
        slashCmdMcpDesc: "Show MCP server status",
        slashCmdUsage: "Usage & Account",
        slashCmdUsageDesc: "Open usage & quota settings",
        slashCmdInit: "Init",
        slashCmdInitDesc: "Create AGENTS.md with Codex instructions",
        slashCmdWorkspace: "Work in project",
        slashCmdWorkspaceDesc: "Choose a workspace folder",
        slashCmdChatOnly: "Chat only",
        slashCmdChatOnlyDesc: "Clear active workspace folder",
        slashCmdParallel: "Parallel",
        slashCmdParallelDesc: "{n}× subagents",
        slashCmdReasoning: "Reasoning",
        slashCmdModel: "Model",
        slashCmdStatus: "Status",
        slashCmdStatusDesc: "Show session ID, context & rate limits",
        slashCmdGoal: "Goal",
        slashCmdGoalDesc: "Persistently pursue & verify goal",
        slashCmdPlan: "Plan mode",
        slashCmdPlanDesc: "Analyze & plan before editing",
        slashCmdMission: "Mission",
        slashCmdMissionDesc: "Toggle 6-step Mission Lead end-to-end preset",
        slashCmdAutoreview: "Autoreview",
        slashCmdAutoreviewDesc: "Run independent adversarial review on workspace",
        slashCmdBugfix: "Bug Fix",
        slashCmdBugfixDesc: "Toggle 7-principle root-cause & failing-test preset",
        slashCmdRefactor: "Safe Refactor",
        slashCmdRefactorDesc: "Clean up code without changing behavior + run tests",
        slashCmdSkills: "Skills",
        slashCmdSkillsDesc: "{n} local skills available",
        modePlanChip: "Plan mode",
        modeGoalChip: "Goal mode",
        sysPresetLabel: "Astra 6.3 Presets",
        sysPresetSteinberger: "Astra 6.3 Craft & Autoreview",
        sysPresetAstr4: "ASTR4 Direct Operator",
        sysPresetMission: "Mission End-to-End",
        sysPresetBugfix: "7-Step Bug Fix",
        sysPresetClear: "Clear",
        systemPlaceholder: "Optional system or developer instructions...",
        workspaceChk: "Workspace mode (-w native tools)",
        fullAccessLabel: "Workspace tools",
        fullAccessActive: "Full access",
        promptPlaceholder: "Collaborate with Codex...",
        extrasTitle: "Attach files or prompt settings",
        selectModelHeading: "Select model",
        defaultComboTitle: "Default",
        defaultComboSub: "Recommended model combination",
        toggleParTitle: "Toggle Parallel Subagents (up to 7)",
        resetEffortTitle: "Reset defaults",
        parSubagentsShort: "Parallel Subagents",
        effortLabels: { low: "Low", medium: "Medium", high: "High", xhigh: "Extra High", ultra: "Ultra", persistent: "Persistent" },
        persistTipTitle: "Persistent mode",
        persistTipSub: "Long-running autonomous execution",
        persistBtnTitle: "Persistent mode (∞)",
        ready: "Ready",
        stagePrefix: "{stage} ({s})",
        stopBtn: "Stop",
        sendTitle: "Send",
        setEngineTitle: "Parallel & Engine",
        setForceUltra: "Force Ultra on xhigh requests",
        setForceUltraHint: "Upgrades gpt-6.3-astra / gpt-6.2-astra xhigh to ultra",
        setWsBridge: "Codex Desktop Native Workspace Bridge",
        setWsBridgeHint: "Runs Codex workspace tasks natively on the connected PC",
        setParCount: "Parallel Subagents",
        setParHint: "Spawns 2–7 fast workers + 1 Ultra integrator",
        parOff: "1× (Single subagent)",
        setParWorker: "Worker Model / Effort",
        setParWorkerHint: "Fast worker model used for Phase 1 slices",
        setSpool: "Local Spool Transport",
        setSpoolHint: "Disk staging for oversized prompts",
        spoolOff: "off (Direct room envelope)",
        spoolAuto: "auto (>12K chars)",
        spoolOn: "on (Always spool)",
        setLastTurn: "Last Turn Telemetry",
        setQuotaTitle: "Codex Quota (5h / 7d)",
        refreshBtn: "Refresh",
        q5hLabel: "5-Hour Window",
        q7dLabel: "7-Day Window",
        setCodexTitle: "Codex Desktop Integration",
        cfgFileLabel: "Config file",
        cfgBackupLabel: "Backup state",
        connectBtn: "Connect Codex Desktop",
        restoreBtn: "Restore Default Codex",
        openHelperBtn: "Open Deploy Helper (/helper)",
        openHelperTip: "Codex Unlimit Helper (/helper)",
        setDefaultModelChk: 'Also set default model = "gpt-6.3-astra"',
        cancelBtn: "Cancel",
        confirmBtn: "Confirm",
        setSnipTitle: "API Endpoint & CLI",
        apiKeyLabel: "API Key",
        copy: "Copy",
        copied: "Copied",
        copyMsgTip: "Copy message",
        editMsgTip: "Edit and resend",
        resendBtn: "Send",
        you: "You",
        assistant: "Codex",
        thinkingLabel: "Thinking...",
        traceKindSpawn: "Subagent",
        traceKindThink: "Thought",
        traceKindPlan: "Plan",
        traceKindExec: "Command",
        traceKindEdit: "File",
        traceKindVerify: "Verify",
        traceKindCritique: "Critique",
        traceKindComputer: "Computer",
        traceKindLive: "Live",
        stageCheckingIdle: "Checking Dot room idle status...",
        stageWaitingIdle: "Waiting for prior Dot turn to settle...",
        stagePreparingAeon: "Preparing Dot execution container...",
        stageSent: "Dispatched to {model} ({effort})",
        stageRunning: "Reasoning & executing tools ({status})...",
        stageWaitingAgents: "Parallel subagents working (wait cycle {n})...",
        stageRecoveryNudge: "Sending continuation nudge...",
        completedIn: "Completed in {s}",
        workedForFmt: "Worked for {s}",
        cancelled: "Cancelled",
        cancelledMsg: "[Cancelled by user]",
        streamRecovering: "Connection dropped, reattaching to active task...",
        daemonRestartedErr: "Local gateway restarted or lost this session; please retry.",
        errorLabel: "Error",
        emptyResp: "(Empty response)",
        authReady: "Auth: {plan} ({mins}m)",
        authNotReady: "Auth: not ready",
        serverOffline: "Server offline",
        queueRunning: "Queue: {n} pending",
        queueIdle: "Queue: idle",
        pcConnected: "PC: {name} ({status})",
        pcDetached: "PC: none attached",
        noTurnsYet: "No turns recorded yet",
        quotaUsedFmt: "{p}% used ({left}% left)",
        resetsPrefix: "Resets: ",
        unavailable: "Unavailable",
        codexConnected: "Connected (0% Quota)",
        codexCustom: "Custom Provider",
        codexDefault: "Default OpenAI",
        backupPresent: "Backup present (restorable)",
        backupOnConnect: "Will backup on first connect",
        confirmConnect: 'Edit Codex Desktop config to route OpenAI requests via {url} (0% Codex quota)? A backup is saved automatically.',
        confirmRestore: "Restore original ~/.codex/config.toml from backup and disconnect Dot Astra?",
      },
      "zh-Hant": {
        navNewChat: "新對話",
        navChat: "對話",
        navSettings: "設定與配額",
        menuSettings: "設定",
        menuPersonalize: "個人化",
        projectsHeading: "專案",
        workspaceGroup: "一般對話",
        searchTitle: "搜尋對話",
        searchPlaceholder: "搜尋對話...",
        themeTitle: "切換外觀主題",
        usageTitle: "用量與配額",
        usage5hLimit: "5 小時用量上限",
        usageWeeklyLimit: "每週上限",
        usageCreditsLabel: "點數",
        usageZeroCredits: "0 點數",
        usageSourcePlanFmt: "使用額度來源：你的 {plan} 方案",
        manageUsage: "管理用量",
        leftSuffix: "%",
        remainingPrefix: "剩餘 ",
        showPaneTip: "顯示分頁",
        newTabTitle: "新分頁",
        maximizePaneTitle: "展開／還原",
        closePaneTitle: "隱藏分頁",
        paneSearchPh: "搜尋檔案或輸入網址",
        paneOpenHeading: "開啟",
        paneCardSideChat: "側邊對話",
        paneCardPage: "頁面",
        paneCardTerminal: "終端",
        paneCardFiles: "檔案",
        paneSideChatSub: "在這裡追問，不會打斷主要對話",
        paneSideChatPh: "與 Codex 協作（側邊追問）...",
        paneUntitledPage: "未命名頁面",
        panePagePh: "開始撰寫筆記、待辦或規格...",
        paneTmplTodo: "待辦清單",
        paneTmplProj: "專案追蹤表",
        paneTmplWeekly: "每週更新",
        paneTmplFeedback: "意見回饋追蹤表",
        paneFilesEmptyTitle: "開啟檔案",
        paneFilesEmptySub: "從工作區樹狀目錄中選取檔案",
        paneFilesFilterPh: "篩選檔案...",
        paneBrowserHint: "若外部網站封鎖內嵌預覽，可點右側於新視窗開啟。",
        paneBrowserOpenExt: "外部開啟",
        paneBrowserPreviewBtn: "瀏覽器預覽",
        compMenuTitle: "帳號裝置清單",
        compRefreshBtn: "重新偵測",
        compLocalAccess: "這台電腦 · 已允許存取",
        compConnAccess: "已連線 · 已允許存取",
        compNoAccess: "無存取權限",
        compOffline: "離線 · 無存取權限",
        summaryTitle: "輸出與狀態摘要",
        summaryHeading: "輸出內容",
        sumEndpoint: "OpenAI 位址",
        sumPc: "本機電腦",
        sumWorkspace: "工作區",
        sumParallel: "子代理倍數",
        sumLastTurn: "最近回合",
        backToChat: "返回對話",
        secGeneral: "一般設定",
        langLabel: "介面語言",
        langHint: "切換本地控制台顯示語言",
        themeLabel: "外觀主題",
        themeHint: "跟隨系統或鎖定淺色／深色",
        themeSystem: "跟隨系統",
        themeLight: "淺色",
        themeDark: "深色",
        persistentSettingLabel: "持續模式 (Persistent mode)",
        persistentSettingHint: "在推理強度拉條最右側解鎖 ∞ 持續擋位，讓代理長時間自主迭代驗證",
        windowsStartupLabel: "開機自動啟動接口伺服器",
        windowsStartupHint: "Windows 登入後於背景無閃爍自動啟動 http://127.0.0.1:8787（Run 登錄檔 + 啟動捷徑 + 守護偵測）",
        keepHoldingPersistent: "持續按住以啟用",
        consumesLimitsFaster: "會更快消耗使用額度",
        topbarChat: "Codex Unlimit",
        topbarSettings: "設定與配額",
        quotaZeroLabel: "0% 5h/7d 額度通道",
        quotaDeltaFmt: "額度變化 {d}%",
        emptyTitle: "需要幫忙做什麼？",
        emptyWorkspaceFmt: "我們該在 {ws} 中進行什麼工作？",
        thisComputer: "這台電腦",
        chooseWorkspaceShort: "選擇工作區",
        chooseWorkspaceTitle: "建立專案",
        createProjectTitle: "建立專案",
        createProjectSubmit: "建立專案",
        projectNamePh: "專案名稱",
        sourceFoldersLabel: "來源資料夾",
        addFolderRow: "新增資料夾",
        addThisFolderBtn: "加入此資料夾",
        recentItemsHeading: "最近項目",
        showMoreLabel: "顯示更多",
        showLessLabel: "顯示較少",
        approvalHeader: "ChatGPT 動作應如何核准？",
        approvalAsk: "要求核准",
        approvalAskDesc: "一律先詢問是否要編輯外部檔案及使用網際網路",
        approvalAuto: "代我核准",
        approvalAutoDesc: "僅對偵測為可能不安全的操作要求核准",
        approvalFull: "完整存取權",
        approvalFullDesc: "可無限制存取網際網路和您電腦上的任何檔案",
        boltTipTitleFmt: "{n}× 子代理",
        boltTipSub: "點擊切換 1×–7×",
        updateAvailFmt: "發現新版本 v{v} — 點擊下載更新",
        browseBtn: "瀏覽...",
        goBtn: "前往",
        noWorkspaceBtn: "不使用工作區",
        selectFolderBtn: "加入此資料夾",
        drivesLabel: "磁碟機",
        uploadFilesAction: "上傳圖片或檔案",
        systemPromptAction: "系統提示詞",
        slashCommandsAction: "斜線指令與技能 (/)",
        slashSkillsHeader: "已安裝的本機技能",
        slashMcpHeader: "MCP 伺服器狀態",
        slashEmpty: "找不到相符的指令或技能",
        slashBack: "返回",
        slashCmdMcp: "MCP",
        slashCmdMcpDesc: "顯示 MCP 伺服器狀態",
        slashCmdUsage: "使用量與帳號",
        slashCmdUsageDesc: "開啟使用量與帳單設定",
        slashCmdInit: "初始化",
        slashCmdInitDesc: "建立含有 Codex 指示的 AGENTS.md 檔案",
        slashCmdWorkspace: "在專案中工作",
        slashCmdWorkspaceDesc: "為新聊天選擇專案",
        slashCmdChatOnly: "對話",
        slashCmdChatOnlyDesc: "不要在專案中工作",
        slashCmdParallel: "平行子代理",
        slashCmdParallelDesc: "目前 {n}× 子代理",
        slashCmdReasoning: "推理",
        slashCmdModel: "模型",
        slashCmdStatus: "狀態",
        slashCmdStatusDesc: "顯示對話 ID、脈絡用量和速率限制",
        slashCmdGoal: "目標",
        slashCmdGoalDesc: "設定要持續追求的目標",
        slashCmdPlan: "規劃模式",
        slashCmdPlanDesc: "開啟規劃模式",
        slashCmdMission: "Mission 端到端",
        slashCmdMissionDesc: "套用 6 步 Mission 端到端執行系統提示詞",
        slashCmdAutoreview: "對抗審查",
        slashCmdAutoreviewDesc: "以獨立懷疑視角審查工作區產物並修復",
        slashCmdBugfix: "除錯修復",
        slashCmdBugfixDesc: "切換 7 步根因定位＋失敗測試先行系統提示詞",
        slashCmdRefactor: "安全重構",
        slashCmdRefactorDesc: "不改變行為清理重構程式碼並跑測試",
        slashCmdSkills: "技能",
        slashCmdSkillsDesc: "瀏覽與啟用 {n} 個本機技能",
        modePlanChip: "規劃模式",
        modeGoalChip: "目標模式",
        sysPresetLabel: "Astra 6.3 預設增強",
        sysPresetSteinberger: "Astra 6.3 滿血工藝",
        sysPresetAstr4: "ASTR4 深度直出",
        sysPresetMission: "Mission 端到端",
        sysPresetBugfix: "Bug 根因修復",
        sysPresetClear: "清空",
        systemPlaceholder: "選填系統或開發者指示...",
        workspaceChk: "工作區模式（-w 本機工具）",
        fullAccessLabel: "完整存取權",
        fullAccessActive: "完整存取權",
        promptPlaceholder: "想做什麼都可以",
        extrasTitle: "附加檔案與系統提示",
        selectModelHeading: "選取模型",
        defaultComboTitle: "預設",
        defaultComboSub: "推薦的模型組合",
        toggleParTitle: "點擊切換平行子代理（最高 7 個）",
        resetEffortTitle: "重設為預設值",
        parSubagentsShort: "平行子代理數",
        effortLabels: { low: "低", medium: "中", high: "高", xhigh: "極高", ultra: "Ultra", persistent: "Persistent" },
        persistTipTitle: "持續模式",
        persistTipSub: "長時間自主執行與驗證（24h）",
        persistBtnTitle: "持續模式 (∞)",
        ready: "就緒",
        stagePrefix: "{stage}（{s}）",
        stopBtn: "停止",
        sendTitle: "送出",
        setEngineTitle: "平行分工與引擎",
        setForceUltra: "自動將 xhigh 升級為 Ultra",
        setForceUltraHint: "將 gpt-6.3-astra / gpt-6.2-astra xhigh 請求升級為 ultra",
        setWsBridge: "Codex Desktop 本機工作區橋接",
        setWsBridgeHint: "在已連線電腦上直接使用原生工具與驗證迴圈",
        setParCount: "平行子代理倍數",
        setParHint: "先平行啟動 2–7 個快速 worker，再由 1 個 Ultra 整合代理合併",
        parOff: "1×（單一子代理）",
        setParWorker: "Worker 模型／推理強度",
        setParWorkerHint: "Phase 1 並行研究與切片階段使用的快速模型",
        setSpool: "本機 Spool 傳輸",
        setSpoolHint: "超長請求自動改走本機磁碟中繼",
        spoolOff: "off（直接對話室封裝）",
        spoolAuto: "auto（超過 12K 字元）",
        spoolOn: "on（一律使用）",
        setLastTurn: "最近一次請求統計",
        setQuotaTitle: "Codex 配額（5 小時／7 天）",
        refreshBtn: "重新整理",
        q5hLabel: "5 小時視窗",
        q7dLabel: "7 天視窗",
        setCodexTitle: "Codex Desktop 整合",
        cfgFileLabel: "設定檔",
        cfgBackupLabel: "備份狀態",
        connectBtn: "連接 Codex Desktop",
        restoreBtn: "還原預設 Codex",
        openHelperBtn: "開啟一鍵部署助手 (/helper)",
        openHelperTip: "Codex Unlimit 一鍵部署助手 (/helper)",
        setDefaultModelChk: '同時將預設模型設為 "gpt-6.3-astra"',
        cancelBtn: "取消",
        confirmBtn: "確認",
        setSnipTitle: "API 端點與 CLI",
        apiKeyLabel: "API 金鑰",
        copy: "複製",
        copied: "已複製",
        copyMsgTip: "複製訊息",
        editMsgTip: "改寫內容並重新發送",
        resendBtn: "重新發送",
        you: "你",
        assistant: "Codex",
        thinkingLabel: "思考中...",
        traceKindSpawn: "委派子代理",
        traceKindThink: "思考推理",
        traceKindPlan: "任務規劃",
        traceKindExec: "執行命令",
        traceKindEdit: "讀寫檔案",
        traceKindVerify: "驗證測試",
        traceKindCritique: "自檢優化",
        traceKindComputer: "本機電腦",
        traceKindLive: "即時動態",
        stageCheckingIdle: "檢查 Dot 聊天室空閒狀態...",
        stageWaitingIdle: "等待上一輪 Dot 回應結束...",
        stagePreparingAeon: "準備 Dot 執行環境與子代理...",
        stageSent: "已發送任務至 {model}（{effort}）",
        stageRunning: "子代理深入思考與執行中（{status}）...",
        stageWaitingAgents: "平行子代理持續作業中（續接第 {n} 輪）...",
        stageRecoveryNudge: "發送續傳檢查提示...",
        completedIn: "完成耗時 {s}",
        workedForFmt: "處理耗時 {s}",
        cancelled: "已取消",
        cancelledMsg: "[已由使用者取消]",
        streamRecovering: "連線中斷，正在重新接續背景任務...",
        daemonRestartedErr: "本機服務重啟或該任務已結束，請重新送出。",
        errorLabel: "錯誤",
        emptyResp: "（無內容）",
        authReady: "驗證：{plan}（剩餘 {mins} 分）",
        authNotReady: "驗證：尚未就緒",
        serverOffline: "伺服器未連線",
        queueRunning: "佇列：{n} 筆等待",
        queueIdle: "佇列：閒置",
        pcConnected: "電腦：{name}（{status}）",
        pcDetached: "電腦：尚未連線",
        noTurnsYet: "尚無執行紀錄",
        quotaUsedFmt: "已用 {p}%（剩餘 {left}%）",
        resetsPrefix: "重置時間：",
        unavailable: "無法取得",
        codexConnected: "已連接（0% 額度）",
        codexCustom: "自訂供應商",
        codexDefault: "預設 OpenAI",
        backupPresent: "已建立備份（可一鍵還原）",
        backupOnConnect: "將於首次連接時自動備份",
        confirmConnect: "確定修改 Codex Desktop 設定，改經 {url} 轉發（0% 額度消耗）？系統會先自動備份。",
        confirmRestore: "確定從備份還原原始 ~/.codex/config.toml 並中斷連接嗎？",
      },
      "zh-Hans": {
        navNewChat: "新对话",
        navChat: "对话",
        navSettings: "设置与配额",
        menuSettings: "设置",
        menuPersonalize: "个性化",
        projectsHeading: "项目",
        workspaceGroup: "常规对话",
        searchTitle: "搜索对话",
        searchPlaceholder: "搜索对话...",
        themeTitle: "切换外观主题",
        usageTitle: "用量与配额",
        usage5hLimit: "5 小时用量上限",
        usageWeeklyLimit: "每周上限",
        usageCreditsLabel: "点数",
        usageZeroCredits: "0 点数",
        usageSourcePlanFmt: "使用额度来源：你的 {plan} 方案",
        manageUsage: "管理用量",
        leftSuffix: "%",
        remainingPrefix: "剩余 ",
        showPaneTip: "显示标签页",
        newTabTitle: "新标签页",
        maximizePaneTitle: "展开／还原",
        closePaneTitle: "隐藏标签页",
        paneSearchPh: "搜索文件或输入网址",
        paneOpenHeading: "打开",
        paneCardSideChat: "侧边对话",
        paneCardPage: "页面",
        paneCardTerminal: "终端",
        paneCardFiles: "文件",
        paneSideChatSub: "在这里追问，不会打断主要对话",
        paneSideChatPh: "与 Codex 协作（侧边追问）...",
        paneUntitledPage: "未命名页面",
        panePagePh: "开始撰写笔记、待办或说明...",
        paneTmplTodo: "待办清单",
        paneTmplProj: "项目追踪表",
        paneTmplWeekly: "每周更新",
        paneTmplFeedback: "意见反馈追踪表",
        paneFilesEmptyTitle: "打开文件",
        paneFilesEmptySub: "从工作区树状目录中选择文件",
        paneFilesFilterPh: "筛选文件...",
        paneBrowserHint: "若外部网站禁止内嵌预览，可点右侧在新窗口打开。",
        paneBrowserOpenExt: "外部打开",
        paneBrowserPreviewBtn: "浏览器预览",
        compMenuTitle: "账号设备列表",
        compRefreshBtn: "刷新",
        compLocalAccess: "这台电脑 · 已允许访问",
        compConnAccess: "已连接 · 已允许访问",
        compNoAccess: "无访问权限",
        compOffline: "离线 · 无访问权限",
        summaryTitle: "输出与状态摘要",
        summaryHeading: "输出内容",
        sumEndpoint: "OpenAI 地址",
        sumPc: "本地电脑",
        sumWorkspace: "工作区",
        sumParallel: "子代理倍数",
        sumLastTurn: "最近回合",
        backToChat: "返回对话",
        secGeneral: "常规设置",
        langLabel: "界面语言",
        langHint: "切换本地控制台显示语言",
        themeLabel: "外观主题",
        themeHint: "跟随系统或锁定浅色／深色",
        themeSystem: "跟随系统",
        themeLight: "浅色",
        themeDark: "深色",
        persistentSettingLabel: "持久模式 (Persistent mode)",
        persistentSettingHint: "在推理强度拉条最右侧解锁 ∞ 持久挡位，让代理长时间自主迭代验证",
        windowsStartupLabel: "开机自动启动接口服务器",
        windowsStartupHint: "Windows 登录后在后台无闪烁自动启动 http://127.0.0.1:8787（Run 注册表 + 启动快捷方式 + 守护检测）",
        keepHoldingPersistent: "继续按住以开启",
        consumesLimitsFaster: "会更快消耗使用限额",
        topbarChat: "Codex Unlimit",
        topbarSettings: "设置与配额",
        quotaZeroLabel: "0% 5h/7d 额度通道",
        quotaDeltaFmt: "额度变化 {d}%",
        emptyTitle: "有什么可以帮忙？",
        emptyWorkspaceFmt: "我们该在 {ws} 中进行什么工作？",
        thisComputer: "这台电脑",
        chooseWorkspaceShort: "选择工作区",
        chooseWorkspaceTitle: "创建项目",
        createProjectTitle: "创建项目",
        createProjectSubmit: "创建项目",
        projectNamePh: "项目名称",
        sourceFoldersLabel: "来源文件夹",
        addFolderRow: "新增文件夹",
        addThisFolderBtn: "添加此文件夹",
        recentItemsHeading: "最近项目",
        showMoreLabel: "显示更多",
        showLessLabel: "显示更少",
        approvalHeader: "ChatGPT 动作应如何核准？",
        approvalAsk: "要求核准",
        approvalAskDesc: "一律先询问是否要编辑外部文件及使用互联网",
        approvalAuto: "代我核准",
        approvalAutoDesc: "仅对检测为可能不安全的操作要求核准",
        approvalFull: "完整访问权",
        approvalFullDesc: "可无限制访问互联网和您电脑上的任何文件",
        boltTipTitleFmt: "{n}× 子代理",
        boltTipSub: "点击切换 1×–7×",
        updateAvailFmt: "发现新版本 v{v} — 点击下载更新",
        browseBtn: "浏览...",
        goBtn: "前往",
        noWorkspaceBtn: "不使用工作区",
        selectFolderBtn: "添加此文件夹",
        drivesLabel: "驱动器",
        uploadFilesAction: "上传图片或文件",
        systemPromptAction: "系统提示词",
        slashCommandsAction: "斜杠指令与技能 (/)",
        slashSkillsHeader: "已安装的本地技能",
        slashMcpHeader: "MCP 服务器状态",
        slashEmpty: "未找到匹配的指令或技能",
        slashBack: "返回",
        slashCmdMcp: "MCP",
        slashCmdMcpDesc: "显示 MCP 服务器状态",
        slashCmdUsage: "用量与账号",
        slashCmdUsageDesc: "打开用量与账单设置",
        slashCmdInit: "初始化",
        slashCmdInitDesc: "创建包含 Codex 指令的 AGENTS.md 文件",
        slashCmdWorkspace: "在项目中工作",
        slashCmdWorkspaceDesc: "为新聊天选择项目",
        slashCmdChatOnly: "对话",
        slashCmdChatOnlyDesc: "不要在项目中工作",
        slashCmdParallel: "并行子代理",
        slashCmdParallelDesc: "当前 {n}× 子代理",
        slashCmdReasoning: "推理",
        slashCmdModel: "模型",
        slashCmdStatus: "状态",
        slashCmdStatusDesc: "显示对话 ID、上下文用量和速率限制",
        slashCmdGoal: "目标",
        slashCmdGoalDesc: "设定要持续追求的目标",
        slashCmdPlan: "规划模式",
        slashCmdPlanDesc: "开启规划模式",
        slashCmdMission: "Mission 端到端",
        slashCmdMissionDesc: "套用 6 步 Mission 端到端执行系统提示词",
        slashCmdAutoreview: "对抗审查",
        slashCmdAutoreviewDesc: "以独立怀疑视角审查工作区产物并修复",
        slashCmdBugfix: "除错修复",
        slashCmdBugfixDesc: "切换 7 步根因定位＋失败测试先行系统提示词",
        slashCmdRefactor: "安全重构",
        slashCmdRefactorDesc: "不改变行为清理重构代码并跑测试",
        slashCmdSkills: "技能",
        slashCmdSkillsDesc: "浏览与启用 {n} 个本地技能",
        modePlanChip: "规划模式",
        modeGoalChip: "目标模式",
        sysPresetLabel: "Astra 6.3 默认增强",
        sysPresetSteinberger: "Astra 6.3 满血工艺",
        sysPresetAstr4: "ASTR4 深度直出",
        sysPresetMission: "Mission 端到端",
        sysPresetBugfix: "Bug 根因修复",
        sysPresetClear: "清空",
        systemPlaceholder: "选填系统或开发者指令...",
        workspaceChk: "工作区模式（-w 本地工具）",
        fullAccessLabel: "完整访问权",
        fullAccessActive: "完整访问权",
        promptPlaceholder: "想做什么都可以",
        extrasTitle: "附加文件与系统提示",
        selectModelHeading: "选择模型",
        defaultComboTitle: "默认",
        defaultComboSub: "推荐的模型组合",
        toggleParTitle: "点击切换并行子代理（最高 7 个）",
        resetEffortTitle: "重置为默认值",
        parSubagentsShort: "并行子代理数",
        effortLabels: { low: "低", medium: "中", high: "高", xhigh: "极高", ultra: "Ultra", persistent: "Persistent" },
        persistTipTitle: "持久模式",
        persistTipSub: "长时间自主执行与验证（24h）",
        persistBtnTitle: "持久模式 (∞)",
        ready: "就绪",
        stagePrefix: "{stage}（{s}）",
        stopBtn: "停止",
        sendTitle: "发送",
        setEngineTitle: "并行分工与引擎",
        setForceUltra: "自动将 xhigh 升级为 Ultra",
        setForceUltraHint: "将 gpt-6.3-astra / gpt-6.2-astra xhigh 请求升级为 ultra",
        setWsBridge: "Codex Desktop 本地工作区桥接",
        setWsBridgeHint: "在已连接电脑上直接使用原生工具与验证循环",
        setParCount: "并行子代理倍数",
        setParHint: "先并行启动 2–7 个快速 worker，再由 1 个 Ultra 整合代理汇总",
        parOff: "1×（单一子代理）",
        setParWorker: "Worker 模型／推理强度",
        setParWorkerHint: "Phase 1 并行研究与切片阶段使用的快速模型",
        setSpool: "本地 Spool 传输",
        setSpoolHint: "超长请求自动改走本地磁盘中继",
        spoolOff: "off（直接聊天室封装）",
        spoolAuto: "auto（超过 12K 字符）",
        spoolOn: "on（始终使用）",
        setLastTurn: "最近一次请求统计",
        setQuotaTitle: "Codex 配额（5 小时／7 天）",
        refreshBtn: "刷新",
        q5hLabel: "5 小时窗口",
        q7dLabel: "7 天窗口",
        setCodexTitle: "Codex Desktop 集成",
        cfgFileLabel: "配置文件",
        cfgBackupLabel: "备份状态",
        connectBtn: "连接 Codex Desktop",
        restoreBtn: "还原默认 Codex",
        openHelperBtn: "打开一键部署助手 (/helper)",
        openHelperTip: "Codex Unlimit 一键部署助手 (/helper)",
        setDefaultModelChk: '同时将默认模型设为 "gpt-6.3-astra"',
        cancelBtn: "取消",
        confirmBtn: "确认",
        setSnipTitle: "API 端点与 CLI",
        apiKeyLabel: "API 密钥",
        copy: "复制",
        copied: "已复制",
        copyMsgTip: "复制消息",
        editMsgTip: "改写内容并重新发送",
        resendBtn: "重新发送",
        you: "你",
        assistant: "Codex",
        thinkingLabel: "思考中...",
        traceKindSpawn: "委派子代理",
        traceKindThink: "思考推理",
        traceKindPlan: "任务规划",
        traceKindExec: "执行命令",
        traceKindEdit: "读写文件",
        traceKindVerify: "验证测试",
        traceKindCritique: "自检优化",
        traceKindComputer: "本机电脑",
        traceKindLive: "实时动态",
        stageCheckingIdle: "检查 Dot 聊天室空闲状态...",
        stageWaitingIdle: "等待上一轮 Dot 回复结束...",
        stagePreparingAeon: "准备 Dot 执行环境与子代理...",
        stageSent: "已发送任务至 {model}（{effort}）",
        stageRunning: "子代理深入思考与执行中（{status}）...",
        stageWaitingAgents: "并行子代理持续作业中（续接第 {n} 轮）...",
        stageRecoveryNudge: "发送续传检查提示...",
        completedIn: "完成耗时 {s}",
        workedForFmt: "处理耗时 {s}",
        cancelled: "已取消",
        cancelledMsg: "[已由用户取消]",
        streamRecovering: "连接中断，正在重新接续后台任务...",
        daemonRestartedErr: "本地服务重启或该任务已结束，请重新发送。",
        errorLabel: "错误",
        emptyResp: "（空响应）",
        authReady: "认证：{plan}（剩余 {mins} 分）",
        authNotReady: "认证：未就绪",
        serverOffline: "服务器离线",
        queueRunning: "队列：{n} 条等待",
        queueIdle: "队列：空闲",
        pcConnected: "电脑：{name}（{status}）",
        pcDetached: "电脑：未连接",
        noTurnsYet: "暂无运行记录",
        quotaUsedFmt: "已用 {p}%（剩余 {left}%）",
        resetsPrefix: "重置时间：",
        unavailable: "不可用",
        codexConnected: "已连接（0% 额度）",
        codexCustom: "自定义提供商",
        codexDefault: "默认 OpenAI",
        backupPresent: "已建立备份（可还原）",
        backupOnConnect: "将在首次连接时自动备份",
        confirmConnect: "确定修改 Codex Desktop 配置，改经 {url} 转发（0% 额度消耗）？系统会先自动备份。",
        confirmRestore: "确定从备份还原原始 ~/.codex/config.toml 并断开连接吗？",
      },
      ja: {
        navNewChat: "新しいチャット",
        navChat: "チャット",
        navSettings: "設定とクォータ",
        menuSettings: "設定",
        menuPersonalize: "パーソナライズ",
        projectsHeading: "プロジェクト",
        workspaceGroup: "一般",
        searchTitle: "履歴を検索",
        searchPlaceholder: "スレッドを検索...",
        themeTitle: "テーマ切替",
        usageTitle: "使用量とクォータ",
        usage5hLimit: "5時間上限",
        usageWeeklyLimit: "週間上限",
        usageCreditsLabel: "クレジット",
        usageZeroCredits: "0 クレジット",
        usageSourcePlanFmt: "使用ソース: {plan} プラン",
        manageUsage: "使用量を管理",
        leftSuffix: "%",
        remainingPrefix: "残り ",
        showPaneTip: "タブを表示",
        newTabTitle: "新しいタブ",
        maximizePaneTitle: "拡大／元に戻す",
        closePaneTitle: "タブを隠す",
        paneSearchPh: "ファイルを検索または URL を入力",
        paneOpenHeading: "開く",
        paneCardSideChat: "サイドチャット",
        paneCardPage: "ページ",
        paneCardTerminal: "ターミナル",
        paneCardFiles: "ファイル",
        paneSideChatSub: "メインの会話を中断せずここで質問できます",
        paneSideChatPh: "サイドチャットで質問...",
        paneUntitledPage: "無題のページ",
        panePagePh: "メモや仕様を記述...",
        paneTmplTodo: "ToDo リスト",
        paneTmplProj: "進捗トラッカー",
        paneTmplWeekly: "週次アップデート",
        paneTmplFeedback: "フィードバック一覧",
        paneFilesEmptyTitle: "ファイルを開く",
        paneFilesEmptySub: "ワークスペースツリーから選択",
        paneFilesFilterPh: "ファイルを絞り込む...",
        paneBrowserHint: "埋め込みが拒否されたサイトは外部ウィンドウで開けます。",
        paneBrowserOpenExt: "外部で開く",
        paneBrowserPreviewBtn: "プレビュー",
        compMenuTitle: "アカウント内のデバイス",
        compRefreshBtn: "更新",
        compLocalAccess: "このPC・アクセス許可済み",
        compConnAccess: "接続済み・アクセス許可済み",
        compNoAccess: "アクセス権なし",
        compOffline: "オフライン・アクセス権なし",
        summaryTitle: "出力とステータス",
        summaryHeading: "出力概要",
        sumEndpoint: "ベースURL",
        sumPc: "接続PC",
        sumWorkspace: "ワークスペース",
        sumParallel: "サブエージェント",
        sumLastTurn: "最新ターン",
        backToChat: "チャットに戻る",
        secGeneral: "一般設定",
        langLabel: "言語",
        langHint: "画面の表示言語を切り替えます",
        themeLabel: "外観",
        themeHint: "システム設定に従うかライト／ダークを固定",
        themeSystem: "システム",
        themeLight: "ライト",
        themeDark: "ダーク",
        persistentSettingLabel: "持続モード (Persistent mode)",
        persistentSettingHint: "推論スライダーの右端に ∞ 持続モードを追加し、長時間の自律実行を有効化します",
        windowsStartupLabel: "Windows サインイン時に自動起動",
        windowsStartupHint: "起動時にバックグラウンドで http://127.0.0.1:8787 をサイレント起動します（HKCU Run + スタートアップ + ウォッチドッグ）",
        keepHoldingPersistent: "長押しして有効化",
        consumesLimitsFaster: "使用制限をより早く消費します",
        topbarChat: "Codex Unlimit",
        topbarSettings: "設定とクォータ",
        quotaZeroLabel: "0% 5h/7d クォータ",
        quotaDeltaFmt: "クォータ変化 {d}%",
        emptyTitle: "お手伝いできることは？",
        emptyWorkspaceFmt: "{ws} で何を進めますか？",
        thisComputer: "このPC",
        chooseWorkspaceShort: "フォルダ選択",
        chooseWorkspaceTitle: "プロジェクトを作成",
        createProjectTitle: "プロジェクトを作成",
        createProjectSubmit: "プロジェクトを作成",
        projectNamePh: "プロジェクト名",
        sourceFoldersLabel: "ソースフォルダ",
        addFolderRow: "フォルダを追加",
        addThisFolderBtn: "このフォルダを追加",
        recentItemsHeading: "最近の項目",
        showMoreLabel: "もっと表示",
        showLessLabel: "表示を減らす",
        approvalHeader: "操作の承認方法",
        approvalAsk: "承認を必須にする",
        approvalAskDesc: "外部ファイル編集やネットワーク利用の前に毎回確認",
        approvalAuto: "自動で承認する",
        approvalAutoDesc: "安全でない可能性がある操作のみ確認",
        approvalFull: "フルアクセス",
        approvalFullDesc: "ネットワークと PC 内のすべてのファイルに無制限アクセス",
        boltTipTitleFmt: "{n}× サブエージェント",
        boltTipSub: "クリックで 1×–7× 切替",
        updateAvailFmt: "新バージョン v{v} あり — クリックしてダウンロード",
        browseBtn: "参照...",
        goBtn: "移動",
        noWorkspaceBtn: "ワークスペースなし",
        selectFolderBtn: "このフォルダを追加",
        drivesLabel: "ドライブ",
        uploadFilesAction: "画像またはファイルを添付",
        systemPromptAction: "システム指示",
        slashCommandsAction: "コマンドとスキル (/)",
        slashSkillsHeader: "ローカルスキル一覧",
        slashMcpHeader: "MCP サーバーステータス",
        slashEmpty: "一致するコマンドやスキルがありません",
        slashBack: "戻る",
        slashCmdMcp: "MCP",
        slashCmdMcpDesc: "MCP サーバーステータスを表示",
        slashCmdUsage: "使用量とアカウント",
        slashCmdUsageDesc: "使用量・プラン設定を開く",
        slashCmdInit: "初期化",
        slashCmdInitDesc: "Codex 指示を含む AGENTS.md を作成",
        slashCmdWorkspace: "プロジェクトで作業",
        slashCmdWorkspaceDesc: "ワークスペースフォルダを選択",
        slashCmdChatOnly: "チャットのみ",
        slashCmdChatOnlyDesc: "プロジェクト指定を解除",
        slashCmdParallel: "並列サブエージェント",
        slashCmdParallelDesc: "現在 {n}× サブエージェント",
        slashCmdReasoning: "推論",
        slashCmdModel: "モデル",
        slashCmdStatus: "ステータス",
        slashCmdStatusDesc: "会話 ID・レート制限を表示",
        slashCmdGoal: "目標",
        slashCmdGoalDesc: "継続目標モードを切替",
        slashCmdPlan: "プランモード",
        slashCmdPlanDesc: "計画モードを切替",
        slashCmdMission: "Mission 一貫実行",
        slashCmdMissionDesc: "6段階 Mission システム指示を切替",
        slashCmdAutoreview: "対抗レビュー",
        slashCmdAutoreviewDesc: "独立した厳格視点で作業物を監査・修正",
        slashCmdBugfix: "バグ修正",
        slashCmdBugfixDesc: "根本原因3行＋失敗テスト先行プリセットを切替",
        slashCmdRefactor: "安全リファクタ",
        slashCmdRefactorDesc: "挙動を変えずに整理しテストを実行",
        slashCmdSkills: "スキル",
        slashCmdSkillsDesc: "{n} 個のローカルスキルを利用可能",
        modePlanChip: "プランモード",
        modeGoalChip: "目標モード",
        sysPresetLabel: "Astra 6.3 プリセット",
        sysPresetSteinberger: "Astra 6.3 高品質・監査",
        sysPresetAstr4: "ASTR4 直接フル出力",
        sysPresetMission: "Mission 一貫実行",
        sysPresetBugfix: "バグ根本修正",
        sysPresetClear: "クリア",
        systemPlaceholder: "システム／開発者指示（任意）...",
        workspaceChk: "ワークスペースモード（-w ネイティブツール）",
        fullAccessLabel: "フルアクセス",
        fullAccessActive: "フルアクセス",
        promptPlaceholder: "Codex と協働...",
        extrasTitle: "ファイル添付と詳細設定",
        selectModelHeading: "モデルを選択",
        defaultComboTitle: "デフォルト",
        defaultComboSub: "推奨モデルの組み合わせ",
        toggleParTitle: "並列サブエージェント切替（最大 7）",
        resetEffortTitle: "デフォルトに戻す",
        parSubagentsShort: "並列サブエージェント",
        effortLabels: { low: "低", medium: "中", high: "高", xhigh: "極高", ultra: "Ultra", persistent: "Persistent" },
        persistTipTitle: "持続モード",
        persistTipSub: "長時間の自律検証を実行 (24h)",
        persistBtnTitle: "持続モード (∞)",
        ready: "待機中",
        stagePrefix: "{stage} ({s})",
        stopBtn: "停止",
        sendTitle: "送信",
        setEngineTitle: "並列分担とエンジン",
        setForceUltra: "xhigh を自動的に Ultra へ昇格",
        setForceUltraHint: "gpt-6.3-astra / gpt-6.2-astra の xhigh を ultra にアップグレード",
        setWsBridge: "Codex Desktop ワークスペースブリッジ",
        setWsBridgeHint: "接続済み PC 上でネイティブツールと検証ループを実行",
        setParCount: "並列サブエージェント数",
        setParHint: "2〜7 個の高速ワーカー＋1 個の Ultra 統合エージェントを起動",
        parOff: "1×（単一サブエージェント）",
        setParWorker: "ワーカーモデル／推論強度",
        setParWorkerHint: "Phase 1 の並列スライスで使用する高速モデル",
        setSpool: "ローカル Spool 転送",
        setSpoolHint: "長文プロンプトをローカルディスク経由で無欠損中継",
        spoolOff: "off（直接ルーム送信）",
        spoolAuto: "auto（12K 文字超）",
        spoolOn: "on（常に使用）",
        setLastTurn: "直近の実行統計",
        setQuotaTitle: "Codex クォータ（5時間／7日間）",
        refreshBtn: "更新",
        q5hLabel: "5時間ウィンドウ",
        q7dLabel: "7日間ウィンドウ",
        setCodexTitle: "Codex Desktop 連携",
        cfgFileLabel: "設定ファイル",
        cfgBackupLabel: "バックアップ",
        connectBtn: "Codex Desktop に接続",
        restoreBtn: "初期設定に戻す",
        openHelperBtn: "デプロイアシスタント (/helper)",
        openHelperTip: "Codex Unlimit アシスタント (/helper)",
        setDefaultModelChk: '既定モデルを "gpt-6.3-astra" に設定',
        cancelBtn: "キャンセル",
        confirmBtn: "確認",
        setSnipTitle: "API エンドポイントと CLI",
        apiKeyLabel: "API キー",
        copy: "コピー",
        copied: "コピー済",
        copyMsgTip: "メッセージをコピー",
        editMsgTip: "編集して再送信",
        resendBtn: "再送信",
        you: "あなた",
        assistant: "Codex",
        thinkingLabel: "思考中...",
        traceKindSpawn: "サブエージェント",
        traceKindThink: "思考",
        traceKindPlan: "計画",
        traceKindExec: "コマンド",
        traceKindEdit: "ファイル",
        traceKindVerify: "検証",
        traceKindCritique: "自己レビュー",
        traceKindComputer: "ローカルPC",
        traceKindLive: "ライブ状態",
        stageCheckingIdle: "Dot ルームの待機状態を確認中...",
        stageWaitingIdle: "前の Dot ターンの完了を待機中...",
        stagePreparingAeon: "Dot 実行コンテナを準備中...",
        stageSent: "{model} ({effort}) へ送信しました",
        stageRunning: "推論およびツール実行中 ({status})...",
        stageWaitingAgents: "並列サブエージェント実行中 (継続 {n} 回目)...",
        stageRecoveryNudge: "継続確認を送信中...",
        completedIn: "完了 ({s})",
        workedForFmt: "処理時間 {s}",
        cancelled: "キャンセル済み",
        cancelledMsg: "[ユーザーによりキャンセルされました]",
        streamRecovering: "接続が切断されました。バックグラウンド処理に再接続中...",
        daemonRestartedErr: "ローカルサービスが再起動されたかセッションが終了しました。再試行してください。",
        errorLabel: "エラー",
        emptyResp: "（空の応答）",
        authReady: "認証: {plan} (残り {mins}分)",
        authNotReady: "認証: 未完了",
        serverOffline: "サーバーオフライン",
        queueRunning: "キュー: {n} 件待機",
        queueIdle: "キュー: アイドル",
        pcConnected: "PC: {name} ({status})",
        pcDetached: "PC: 未接続",
        noTurnsYet: "実行履歴なし",
        quotaUsedFmt: "使用済み {p}%（残り {left}%）",
        resetsPrefix: "リセット: ",
        unavailable: "取得不可",
        codexConnected: "接続済み (0% クォータ)",
        codexCustom: "カスタムプロバイダ",
        codexDefault: "既定の OpenAI",
        backupPresent: "バックアップあり（復元可能）",
        backupOnConnect: "初回接続時に自動バックアップ",
        confirmConnect: "{url} 経由（クォータ消費 0%）に接続するよう Codex Desktop 設定を変更しますか？自動バックアップされます。",
        confirmRestore: "バックアップから元の ~/.codex/config.toml を復元して切断しますか？",
      },
    };

    const EFFORT_LEVELS = ["low", "medium", "high", "xhigh", "ultra"];
    const BASE_MODEL_DISPLAY = {
      "gpt-6.3-astra": "GPT-6.3 Astra",
      "gpt-6.2-sol": "GPT-6.2 Sol",
      "gpt-6.2-astra": "GPT-6.2 Astra",
      "gpt-6.1-terra": "GPT-6.1 Terra",
      "gpt-6.1-sol": "GPT-6.1 Sol",
      "gpt-6-astra": "GPT-6 Astra",
      "gpt-6-sol": "GPT-6 Sol",
      "gpt-6-luna": "GPT-6 Luna",
      "gpt-5.6-luna": "GPT-5.6 Luna",
      "gpt-5.6-sol": "GPT-5.6 Sol",
      "gpt-5.6-terra": "GPT-5.6 Terra",
      "gpt-5.5": "GPT-5.5",
      "dot-direct": "Dot Direct",
    };

    const state = {
      lang: "en",
      theme: "system",
      view: "chat",
      messages: [],
      threads: [],
      activeThreadId: "",
      threadSearch: "",
      abortCtl: null,
      pendingAction: null,
      lastQuota5h: null,
      lastQuota: null,
      lastStageKey: "ready",
      lastElapsed: "",
      lastHealthData: null,
      lastCodexStatus: null,
      lastSettingsData: null,
      computers: [],
      selectedComputerId: "",
      selectedComputerName: "",
      parallelAgents: 1,
      lastParallelCount: 3,
      modelPopoverSubView: "effort",
      pendingAttachments: [],
      folderBrowsePath: "",
      folderParentPath: "",
      isDraggingEffort: false,
      dragEffortPos: 1,
      availableSkills: [],
      activeSkills: [],
      mcpServers: [],
      planMode: false,
      goalMode: false,
      chatOnlyMode: false,
      persistentModeEnabled: true,
      activeSysPreset: "",
      persistentSubMode: "",
      persistentNoticeTimer: null,
      hoveringEffortCenter: false,
      hoveringEffortTrack: false,
      slashOpen: false,
      slashSubView: "root",
      slashIndex: 0,
      slashVisibleItems: [],
      paneOpen: false,
      paneMaximized: false,
      paneTabs: [],
      paneActiveTabId: "",
      paneWidthPct: 50,
      browserEventSource: null,
      browserResizeObserver: null,
      browserResizeTimer: null,
      filesTreeCache: null,
      filesFilter: "",
      filesTreeExpanded: new Set(),
      terminalHistory: [],
      terminalHistIdx: -1,
      updateInfo: null,
      boltTipTimer: null,
      persistTipTimer: null,
      lastSliderEffort: "ultra",
      approvalMode: "full",
      projects: [],
      expandedWorkspaces: new Set(),
      showAllProjects: false,
      projectsCollapsed: false,
      modalProjectFolders: [],
      activeWbTurnId: "",
    };

    const el = (id) => document.getElementById(id);

    function safeSetClass(node, add, cls) {
      if (node && node.classList) {
        if (add) node.classList.add(cls);
        else node.classList.remove(cls);
      }
    }

    function normalizeLang(code) {
      const s = String(code || "").trim().toLowerCase();
      if (s === "zh-hant" || s === "zh-tw" || s === "zh-hk" || s === "zh-mo") return "zh-Hant";
      if (s === "zh-hans" || s === "zh-cn" || s === "zh-sg" || s === "zh") return "zh-Hans";
      if (s === "ja" || s.startsWith("ja-")) return "ja";
      if (s === "en" || s.startsWith("en-")) return "en";
      return "";
    }

    function detectInitialLang() {
      try {
        if (typeof window !== "undefined" && window.location && typeof window.location.search === "string") {
          const params = new URLSearchParams(window.location.search);
          const qp = normalizeLang(params.get("lang"));
          if (qp) return qp;
        }
      } catch {}
      try {
        if (typeof localStorage !== "undefined") {
          const saved = normalizeLang(localStorage.getItem("dot_astra_lang"));
          if (saved) return saved;
        }
      } catch {}
      if (BOOT.defaultLang && I18N[BOOT.defaultLang]) return BOOT.defaultLang;
      try {
        if (typeof navigator !== "undefined" && navigator.language) {
          const nl = normalizeLang(navigator.language);
          if (nl) return nl;
        }
      } catch {}
      return "en";
    }

    function applyTheme(mode) {
      const m = mode === "dark" || mode === "light" ? mode : "system";
      state.theme = m;
      try {
        if (typeof document !== "undefined" && document.documentElement && typeof document.documentElement.setAttribute === "function") {
          if (m === "system") {
            if (typeof document.documentElement.removeAttribute === "function") {
              document.documentElement.removeAttribute("data-theme");
            }
          } else {
            document.documentElement.setAttribute("data-theme", m);
          }
        }
      } catch {}
      const ts = el("themeSelect");
      if (ts) ts.value = m;
    }

    function detectInitialTheme() {
      try {
        if (typeof window !== "undefined" && window.location && typeof window.location.search === "string") {
          const params = new URLSearchParams(window.location.search);
          const qt = params.get("theme");
          if (qt === "dark" || qt === "light" || qt === "system") return qt;
        }
      } catch {}
      try {
        if (typeof localStorage !== "undefined") {
          const st = localStorage.getItem("dot_astra_theme");
          if (st === "dark" || st === "light" || st === "system") return st;
        }
      } catch {}
      return "system";
    }

    function t(key, vars = null) {
      const dict = I18N[state.lang] || I18N.en;
      let str = dict[key] !== undefined ? dict[key] : (I18N.en[key] !== undefined ? I18N.en[key] : key);
      if (vars && typeof vars === "object") {
        for (const k of Object.keys(vars)) {
          str = str.replace("{" + k + "}", String(vars[k]));
        }
      }
      return str;
    }

    function formatModelDisplay(slug) {
      const k = String(slug || "gpt-6.3-astra").trim().toLowerCase();
      if (BASE_MODEL_DISPLAY[k]) return BASE_MODEL_DISPLAY[k];
      return k.replace(/^gpt-/i, "GPT-").split("-").map((p) => p.length > 0 && p !== "GPT" ? p[0].toUpperCase() + p.slice(1) : p).join(" ");
    }

    function getEffortLabel(eff) {
      const dict = I18N[state.lang] || I18N.en;
      const map = dict.effortLabels || I18N.en.effortLabels;
      const key = String(eff || "ultra").toLowerCase();
      return map[key] || key;
    }

    function folderBaseName(dirPath) {
      const clean = String(dirPath || "").trim().replace(/[\\\\/]+$/, "");
      if (!clean) return "";
      const parts = clean.split(/[\\\\/]/);
      return parts[parts.length - 1] || clean;
    }

    function isPersistentSliderAvailable() {
      const cleanModel = (el("modelSelect")?.value || "gpt-6.3-astra")
        .replace(/-(?:low|medium|high|xhigh|max|ultra|persistent)$/i, "")
        .toLowerCase();
      return Boolean(state.persistentModeEnabled) && cleanModel === "gpt-6.3-astra";
    }

    function getActiveEffortStops() {
      return isPersistentSliderAvailable()
        ? ["low", "medium", "high", "xhigh", "ultra", "persistent"]
        : EFFORT_LEVELS;
    }

    function syncEffortSubtitleNotice(effortOverride = null) {
      const subBtn = el("openModelSubViewBtn");
      const noticeEl = el("effortSubNotice");
      if (!subBtn || !noticeEl) return;
      const eff = effortOverride || (el("effortSelect")?.value || "ultra").toLowerCase();
      let msg = "";
      if (state.persistentSubMode === "holding" || state.persistentSubMode === "holding_hint") {
        msg = t("keepHoldingPersistent");
      } else if (
        state.persistentSubMode === "faster" ||
        (eff === "persistent" && state.hoveringEffortTrack && !state.hoveringEffortCenter)
      ) {
        msg = t("consumesLimitsFaster");
      }
      if (msg) {
        noticeEl.textContent = msg;
        noticeEl.style.display = "block";
        subBtn.style.display = "none";
      } else {
        noticeEl.textContent = "";
        noticeEl.style.display = "none";
        subBtn.style.display = "inline-flex";
      }
    }

    function layoutEffortTrackStops() {
      const stops = getActiveEffortStops();
      const maxStop = Math.max(4, stops.length - 1);
      const hasInf = stops.length === 6;
      const track = el("effortSliderTrack");
      if (track && typeof track.querySelectorAll === "function") {
        const dots = track.querySelectorAll(".codex-detent-dot");
        for (let i = 0; i < dots.length; i++) {
          const stopAttr = typeof dots[i].getAttribute === "function" ? Number(dots[i].getAttribute("data-stop")) : i;
          const pct = Number.isFinite(stopAttr) ? Math.max(0, Math.min(1, stopAttr / maxStop)) : i / maxStop;
          dots[i].style.left = "calc(14px + (100% - 28px) * " + pct + ")";
        }
      }
      const infDot = el("persistentModeBtn");
      if (infDot && infDot.style) {
        infDot.style.display = hasInf ? "inline-flex" : "none";
        infDot.style.left = "calc(14px + (100% - 28px) * 1)";
      }
      if (track && typeof track.setAttribute === "function") {
        track.setAttribute("aria-valuemax", String(maxStop));
      }
      if (el("effortSlider")) el("effortSlider").max = String(maxStop);
    }

    function applyEffortVisualPosition(pos01, activeIdxOverride = null, visualMode = "") {
      const stops = getActiveEffortStops();
      const maxStop = Math.max(4, stops.length - 1);
      const clamped = Math.max(0, Math.min(1, Number.isFinite(pos01) ? pos01 : (maxStop === 5 ? 0.8 : 1)));
      const idx = activeIdxOverride !== null
        ? Math.max(0, Math.min(maxStop, activeIdxOverride))
        : Math.max(0, Math.min(maxStop, Math.round(clamped * maxStop)));
      const eff = stops[idx] || "ultra";
      const isHoldingPers = visualMode === "holding" || state.persistentSubMode === "holding";
      const isPersActive = !isHoldingPers && eff === "persistent";

      const track = el("effortSliderTrack");
      if (track && track.style && typeof track.style.setProperty === "function") {
        track.style.setProperty("--slider-pos", String(clamped));
      }
      if (track) {
        safeSetClass(track, isPersActive, "is-persistent");
        safeSetClass(track, isHoldingPers, "is-holding-persistent");
        if (typeof track.setAttribute === "function") {
          track.setAttribute("aria-valuenow", String(idx));
        }
      }

      const purple = el("effortSliderPurple");
      if (purple && purple.style) {
        const pOp = maxStop === 5
          ? Math.max(0, Math.min(1, (clamped - 0.56) / 0.22))
          : Math.max(0, Math.min(1, (clamped - 0.72) / 0.24));
        purple.style.opacity = String(pOp);
      }

      const title = el("effortSliderTitle");
      if (title) {
        const shownEff = isHoldingPers ? "persistent" : eff;
        title.textContent = getEffortLabel(shownEff);
        title.className =
          shownEff === "persistent"
            ? "tone-persistent"
            : shownEff === "ultra"
              ? "tone-ultra"
              : shownEff === "xhigh"
                ? "tone-xhigh"
                : "";
      }
      syncEffortSubtitleNotice(isHoldingPers ? "persistent" : eff);

      const boltBtn = el("boltParallelBtn");
      if (boltBtn) {
        const isLit = state.parallelAgents > 1;
        boltBtn.className = isLit
          ? (eff === "ultra" || eff === "persistent" ? "par-pop-bolt-btn lit ultra-tint" : "par-pop-bolt-btn lit")
          : "par-pop-bolt-btn";
      }
      if (el("boltTierTag")) el("boltTierTag").textContent = state.parallelAgents + "×";
      if (el("boltTipTitle")) el("boltTipTitle").textContent = t("boltTipTitleFmt", { n: state.parallelAgents });
    }

    function syncLightningAndModelUi() {
      const n = state.parallelAgents >= 2 && state.parallelAgents <= 7 ? state.parallelAgents : 1;
      const rawModelVal = el("modelSelect")?.value || "gpt-6.3-astra";
      const cleanModel = rawModelVal.replace(/-(?:low|medium|high|xhigh|max|ultra|persistent)$/i, "");
      const supportsPersistent = isPersistentSliderAvailable();
      let rawEff = (el("effortSelect")?.value || "ultra").toLowerCase();
      if (!supportsPersistent && rawEff === "persistent") {
        rawEff = state.lastSliderEffort || "ultra";
        if (el("effortSelect")) el("effortSelect").value = rawEff;
      }
      const effortVal = rawEff === "max" ? "ultra" : rawEff;
      const isPersistent = effortVal === "persistent" && supportsPersistent;
      if (!isPersistent) state.lastSliderEffort = effortVal;

      const stops = getActiveEffortStops();
      const maxStop = Math.max(4, stops.length - 1);
      const idx = isPersistent ? maxStop : Math.max(0, stops.indexOf(effortVal));
      const effLabel = getEffortLabel(isPersistent ? "persistent" : effortVal);
      const shortModel = formatModelDisplay(cleanModel);

      const chip = el("parallelChip");
      if (chip) {
        chip.className = n > 1 ? "lightning-pill parallel-on" : "lightning-pill";
      }
      if (el("parallelChipModelText")) {
        el("parallelChipModelText").textContent = shortModel;
      }
      const effChip = el("parallelChipEffortText");
      if (effChip) {
        effChip.textContent = effLabel;
        effChip.className =
          isPersistent
            ? "lightning-effort-tag is-persistent"
            : effortVal === "ultra"
              ? "lightning-effort-tag is-ultra"
              : effortVal === "xhigh"
                ? "lightning-effort-tag is-xhigh"
                : "lightning-effort-tag";
      }
      if (el("persistentModeSettingChk")) {
        el("persistentModeSettingChk").checked = Boolean(state.persistentModeEnabled);
      }
      const parBadge = el("parallelChipParBadge");
      if (parBadge) {
        parBadge.textContent = n + "×";
        parBadge.className = n > 1 ? "lightning-par-badge visible" : "lightning-par-badge";
      }

      const dotBadge = el("sidebarDotBadge");
      if (dotBadge) dotBadge.textContent = n + "×";

      const sumPar = el("sumParText");
      if (sumPar) sumPar.textContent = n + "×";

      if (el("modelSubLinkText")) el("modelSubLinkText").textContent = shortModel;

      layoutEffortTrackStops();
      const hiddenEff = el("effortSlider");
      if (hiddenEff) hiddenEff.value = String(idx);
      if (!state.isDraggingEffort && state.persistentSubMode !== "holding") {
        state.dragEffortPos = idx / maxStop;
        applyEffortVisualPosition(idx / maxStop, idx);
      }

      const hiddenPar = el("parallelSlider");
      if (hiddenPar) hiddenPar.value = String(n);

      const parBox = el("parallelPickerBox");
      if (parBox) safeSetClass(parBox, n > 1, "open");
      if (el("parallelCountDisplay")) el("parallelCountDisplay").textContent = n + "×";

      const pillsRow = el("parallelPillsRow");
      if (pillsRow) {
        pillsRow.innerHTML = "";
        for (let k = 2; k <= 7; k++) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = k === n ? "par-count-pill selected" : "par-count-pill";
          btn.textContent = k + "×";
          btn.addEventListener("click", () => {
            state.parallelAgents = k;
            state.lastParallelCount = k;
            if (el("parallelAgentsSelect")) el("parallelAgentsSelect").value = String(k);
            syncLightningAndModelUi();
            void saveRuntimeSettings(k);
          });
          pillsRow.appendChild(btn);
        }
      }

      // Clean Model Menu List (NO -ultra entries)
      const list = el("modelMenuList");
      const sel = el("modelSelect");
      if (list && sel && sel.options) {
        list.innerHTML = "";
        const recBtn = document.createElement("button");
        recBtn.type = "button";
        recBtn.className = "menu-opt is-default-combo";
        const recLeft = document.createElement("span");
        const recTitle = document.createElement("span");
        recTitle.textContent = t("defaultComboTitle");
        const recSub = document.createElement("span");
        recSub.className = "menu-opt-sub";
        recSub.textContent = t("defaultComboSub");
        recLeft.appendChild(recTitle);
        recLeft.appendChild(recSub);
        recBtn.appendChild(recLeft);
        recBtn.addEventListener("click", (ev) => {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          sel.value = "gpt-6.3-astra";
          if (el("effortSelect")) el("effortSelect").value = "ultra";
          syncLightningAndModelUi();
          setModelPopoverSubView("effort");
        });
        list.appendChild(recBtn);

        const rendered = new Set();
        for (let i = 0; i < sel.options.length; i++) {
          const opt = sel.options[i];
          const val = String(opt.value || "").trim().toLowerCase();
          if (!val || /-(?:low|medium|high|xhigh|max|ultra|persistent)$/i.test(val) || rendered.has(val)) continue;
          rendered.add(val);
          const isSel = val === cleanModel;
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = isSel ? "menu-opt selected" : "menu-opt";
          const lbl = document.createElement("span");
          lbl.textContent = formatModelDisplay(val);
          const chk = document.createElement("span");
          chk.className = "menu-check";
          chk.innerHTML = isSel
            ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>'
            : "";
          btn.appendChild(lbl);
          btn.appendChild(chk);
          btn.addEventListener("click", (ev) => {
            if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
            sel.value = val;
            syncLightningAndModelUi();
            setModelPopoverSubView("effort");
          });
          list.appendChild(btn);
        }
      }
    }

    function positionFloatingPopover(menuEl, anchorEl, opts = {}) {
      if (
        !menuEl ||
        !anchorEl ||
        typeof window === "undefined" ||
        typeof anchorEl.getBoundingClientRect !== "function" ||
        typeof menuEl.getBoundingClientRect !== "function"
      ) {
        return;
      }
      const align = opts.align || "left";
      const gap = typeof opts.gap === "number" ? opts.gap : 10;
      const margin = typeof opts.margin === "number" ? opts.margin : 10;
      const matchWidthMin = typeof opts.matchWidthMin === "number" ? opts.matchWidthMin : 0;
      const a = anchorEl.getBoundingClientRect();
      if (matchWidthMin > 0) {
        const targetW = Math.min(window.innerWidth - margin * 2, Math.max(matchWidthMin, Math.round(a.width)));
        menuEl.style.width = targetW + "px";
      }
      const m = menuEl.getBoundingClientRect();
      let left = a.left;
      if (align === "center") left = a.left + (a.width - m.width) / 2;
      else if (align === "right") left = a.right - m.width;
      left = Math.max(margin, Math.min(window.innerWidth - m.width - margin, left));
      let top = a.top - m.height - gap;
      if (top < margin) {
        top = Math.max(margin, Math.min(window.innerHeight - m.height - margin, a.bottom + gap));
      }
      menuEl.style.left = Math.round(left) + "px";
      menuEl.style.top = Math.round(top) + "px";
    }

    function repositionOpenPopovers() {
      if (el("modelMenu")?.classList?.contains("open")) {
        positionFloatingPopover(el("modelMenu"), el("parallelChip"), { align: "right", gap: 6 });
      }
      if (el("approvalMenu")?.classList?.contains("open")) {
        positionFloatingPopover(el("approvalMenu"), el("workspaceQuickBtn"), { align: "left", gap: 10 });
      }
      if (el("plusMenu")?.classList?.contains("open")) {
        positionFloatingPopover(el("plusMenu"), el("plusToggleBtn"), { align: "left", gap: 10 });
      }
      if (el("computerMenu")?.classList?.contains("open")) {
        positionFloatingPopover(el("computerMenu"), el("pcInfoChip"), { align: "left", gap: 8 });
      }
      if (el("slashPalette")?.classList?.contains("open")) {
        positionFloatingPopover(el("slashPalette"), el("composerBox"), { align: "left", gap: 8, matchWidthMin: 300 });
      }
    }

    function setModelPopoverSubView(sub) {
      state.modelPopoverSubView = sub === "model" ? "model" : "effort";
      if (el("parSubView")) el("parSubView").style.display = state.modelPopoverSubView === "effort" ? "flex" : "none";
      if (el("modelSubView")) {
        el("modelSubView").style.display = state.modelPopoverSubView === "model" ? "flex" : "none";
        if (state.modelPopoverSubView === "model") {
          el("modelSubView").scrollTop = 0;
        }
      }
      safeSetClass(el("modelMenu"), state.modelPopoverSubView === "model", "is-model-view");
      if (el("modelMenu")?.classList?.contains("open")) {
        positionFloatingPopover(el("modelMenu"), el("parallelChip"), { align: "right", gap: 6 });
      }
    }

    function getActiveWorkspaceDir() {
      const wsChecked = Boolean(el("workspaceModeChk")?.checked);
      const wsPath = (el("workspaceDirInput")?.value || "").trim();
      return wsChecked && wsPath ? wsPath : "";
    }

    function getEffectiveTurnWorkspaceDir() {
      const explicit = getActiveWorkspaceDir();
      if (explicit) return explicit;
      if (state.chatOnlyMode) return "";
      return String(BOOT.defaultWorkspaceDir || "").trim();
    }

    function setWorkspaceDir(dirPath) {
      const clean = String(dirPath || "").trim();
      const chk = el("workspaceModeChk");
      const inp = el("workspaceDirInput");
      if (clean) {
        state.chatOnlyMode = false;
        if (chk) chk.checked = true;
        if (inp) {
          inp.value = clean;
          inp.style.display = "block";
        }
      } else {
        if (chk) chk.checked = false;
        if (inp) {
          inp.value = "";
          inp.style.display = "none";
        }
      }
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem("dot_astra_workspace_dir", clean);
        }
      } catch {}
      renderEmptyHintTitle();
      renderContextTray();
    }

    function renderEmptyHintTitle() {
      const h2 = el("emptyHintHeading");
      if (!h2) return;
      const wsDir = getActiveWorkspaceDir();
      const wsBase = folderBaseName(wsDir);
      h2.innerHTML = "";
      if (!wsBase) {
        h2.textContent = t("emptyTitle");
        return;
      }
      const fmt = t("emptyWorkspaceFmt", { ws: "__WS_TOKEN__" });
      const parts = fmt.split("__WS_TOKEN__");
      appendTextSegment(h2, parts[0] || "");
      const link = document.createElement("span");
      link.className = "empty-ws-link";
      link.textContent = wsBase;
      link.addEventListener("click", () => void openFolderDialog());
      h2.appendChild(link);
      appendTextSegment(h2, parts[1] || "");
    }

    function syncApprovalMenuUi() {
      const mode = state.approvalMode === "ask" || state.approvalMode === "auto" ? state.approvalMode : "full";
      state.approvalMode = mode;
      const quickBtn = el("workspaceQuickBtn");
      const quickTxt = el("workspaceQuickText");
      const quickIcon = el("approvalBtnIcon");
      if (quickBtn) safeSetClass(quickBtn, mode === "full", "active");
      if (quickTxt) {
        quickTxt.textContent = mode === "ask" ? t("approvalAsk") : mode === "auto" ? t("approvalAuto") : t("approvalFull");
      }
      if (quickIcon) {
        if (mode === "ask") {
          quickIcon.innerHTML = '<svg viewBox="0 0 24 24"><path d="M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v6"/><path d="M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg>';
        } else if (mode === "auto") {
          quickIcon.innerHTML = '<svg viewBox="0 0 24 24"><rect width="18" height="14" x="3" y="5" rx="2"/><path d="m7 10 3 2-3 2"/><path d="M12 14h4"/></svg>';
        } else {
          quickIcon.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>';
        }
      }
      if (el("approvalChkAsk")) el("approvalChkAsk").textContent = mode === "ask" ? "✓" : "";
      if (el("approvalChkAuto")) el("approvalChkAuto").textContent = mode === "auto" ? "✓" : "";
      if (el("approvalChkFull")) el("approvalChkFull").textContent = mode === "full" ? "✓" : "";
    }

    function setApprovalMode(mode) {
      state.approvalMode = mode === "ask" || mode === "auto" ? mode : "full";
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem("codex_unlimit_approval_v1", state.approvalMode);
        }
      } catch {}
      syncApprovalMenuUi();
      safeSetClass(el("approvalMenu"), false, "open");
    }

    function syncWorkspaceTopBar() {
      const wsDir = getActiveWorkspaceDir();
      const base = folderBaseName(wsDir);
      const lbl = el("workspaceBarLabel");
      if (lbl) lbl.textContent = base || t("chooseWorkspaceShort");
      const clr = el("workspaceBarClearBtn");
      if (clr) clr.style.display = wsDir ? "inline-grid" : "none";
      syncApprovalMenuUi();
      if (el("sumWorkspaceText")) el("sumWorkspaceText").textContent = wsDir || "--";
    }

    function formatByteSize(bytes) {
      const n = Number(bytes || 0);
      if (n < 1024) return n + " B";
      if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
      return (n / (1024 * 1024)).toFixed(1) + " MB";
    }

    function renderContextTray() {
      syncWorkspaceTopBar();
      const tray = el("composerContextTray");
      if (!tray) return;
      tray.innerHTML = "";
      let count = 0;

      for (const att of state.pendingAttachments) {
        count++;
        const chip = document.createElement("span");
        chip.className = "context-chip";
        if (typeof chip.setAttribute === "function") chip.setAttribute("title", att.path || att.name);
        if (att.isImage && att.previewUrl) {
          const img = document.createElement("img");
          img.className = "context-chip-thumb";
          img.src = att.previewUrl;
          img.alt = att.name;
          chip.appendChild(img);
        }
        const lbl = document.createElement("span");
        lbl.className = "context-chip-label";
        lbl.textContent = att.name + " (" + formatByteSize(att.size) + ")";
        const rm = document.createElement("button");
        rm.type = "button";
        rm.className = "context-chip-remove";
        rm.textContent = "×";
        rm.addEventListener("click", () => {
          state.pendingAttachments = state.pendingAttachments.filter((x) => x.id !== att.id);
          renderContextTray();
        });
        chip.appendChild(lbl);
        chip.appendChild(rm);
        tray.appendChild(chip);
      }

      for (const sk of state.activeSkills) {
        count++;
        const chip = document.createElement("span");
        chip.className = "context-chip";
        if (typeof chip.setAttribute === "function") chip.setAttribute("title", sk.skillFile || sk.description || sk.name);
        const lbl = document.createElement("span");
        lbl.className = "context-chip-label";
        lbl.textContent = "$" + sk.name;
        const rm = document.createElement("button");
        rm.type = "button";
        rm.className = "context-chip-remove";
        rm.textContent = "×";
        rm.addEventListener("click", () => {
          state.activeSkills = state.activeSkills.filter((x) => x.name !== sk.name);
          renderContextTray();
        });
        chip.appendChild(lbl);
        chip.appendChild(rm);
        tray.appendChild(chip);
      }

      if (state.planMode) {
        count++;
        const chip = document.createElement("span");
        chip.className = "context-chip";
        const lbl = document.createElement("span");
        lbl.className = "context-chip-label";
        lbl.textContent = t("modePlanChip");
        const rm = document.createElement("button");
        rm.type = "button";
        rm.className = "context-chip-remove";
        rm.textContent = "×";
        rm.addEventListener("click", () => { state.planMode = false; renderContextTray(); });
        chip.appendChild(lbl);
        chip.appendChild(rm);
        tray.appendChild(chip);
      }

      if (state.goalMode) {
        count++;
        const chip = document.createElement("span");
        chip.className = "context-chip";
        const lbl = document.createElement("span");
        lbl.className = "context-chip-label";
        lbl.textContent = t("modeGoalChip");
        const rm = document.createElement("button");
        rm.type = "button";
        rm.className = "context-chip-remove";
        rm.textContent = "×";
        rm.addEventListener("click", () => { state.goalMode = false; renderContextTray(); });
        chip.appendChild(lbl);
        chip.appendChild(rm);
        tray.appendChild(chip);
      }

      const sysVal = (el("systemInput")?.value || "").trim();
      if (sysVal) {
        count++;
        const chip = document.createElement("span");
        chip.className = "context-chip";
        const lbl = document.createElement("span");
        lbl.className = "context-chip-label";
        const presetTitleMap = {
          steinberger: t("sysPresetSteinberger"),
          astr4: t("sysPresetAstr4"),
          mission: t("sysPresetMission"),
        };
        const pName = state.activeSysPreset && presetTitleMap[state.activeSysPreset]
          ? presetTitleMap[state.activeSysPreset] + " · "
          : "";
        lbl.textContent = pName + "sys (" + sysVal.length + "ch)";
        const rm = document.createElement("button");
        rm.type = "button";
        rm.className = "context-chip-remove";
        rm.textContent = "×";
        rm.addEventListener("click", () => applySystemPreset("clear"));
        chip.appendChild(lbl);
        chip.appendChild(rm);
        tray.appendChild(chip);
      }

      safeSetClass(tray, count > 0, "open");
    }

    function applyI18n() {
      if (typeof document !== "undefined" && document.documentElement) {
        document.documentElement.lang = state.lang;
      }
      if (typeof document !== "undefined" && typeof document.querySelectorAll === "function") {
        const nodes = document.querySelectorAll("[data-i18n]");
        for (let i = 0; i < nodes.length; i++) {
          const k = nodes[i].getAttribute("data-i18n");
          if (k) nodes[i].textContent = t(k);
        }
        const phNodes = document.querySelectorAll("[data-i18n-placeholder]");
        for (let i = 0; i < phNodes.length; i++) {
          const k = phNodes[i].getAttribute("data-i18n-placeholder");
          if (k) phNodes[i].setAttribute("placeholder", t(k));
        }
        const tNodes = document.querySelectorAll("[data-i18n-title]");
        for (let i = 0; i < tNodes.length; i++) {
          const k = tNodes[i].getAttribute("data-i18n-title");
          if (k) tNodes[i].setAttribute("title", t(k));
        }
        const tsNodes = document.querySelectorAll(".user-msg-time");
        for (let i = 0; i < tsNodes.length; i++) {
          const rawTs = typeof tsNodes[i].getAttribute === "function" ? Number(tsNodes[i].getAttribute("data-msg-ts")) : 0;
          if (rawTs > 0) tsNodes[i].textContent = formatUserMsgTime(rawTs);
        }
      }
      el("langSelect").value = state.lang;
      syncChatTopbarTitle();
      syncLightningAndModelUi();
      renderEmptyHintTitle();
      renderContextTray();
      if (!state.abortCtl) {
        if (state.lastStageKey === "completed" && state.lastElapsed) {
          el("stageLabel").textContent = t("completedIn", { s: state.lastElapsed });
        } else if (state.lastStageKey === "cancelled") {
          el("stageLabel").textContent = t("cancelled");
        } else if (state.lastStageKey === "error") {
          el("stageLabel").textContent = t("errorLabel");
        } else {
          el("stageLabel").textContent = t("ready");
        }
      }
      if (state.lastHealthData) renderHealthData(state.lastHealthData);
      if (state.lastQuota) renderUsageRingAndPopover(state.lastQuota);
      if (state.lastCodexStatus) renderCodexStatusData(state.lastCodexStatus);
      if (state.lastSettingsData) renderSettingsData(state.lastSettingsData);
      else if (el("lastTurnText")) el("lastTurnText").textContent = t("noTurnsYet");
      renderComputerMenu();
      renderThreadList();
      if (state.paneOpen) {
        renderSplitPaneTabs();
        renderSplitPaneBody();
      }
    }

    function syncChatTopbarTitle() {
      const titleEl = el("chatViewTitle");
      const baseLabel = el("baseUrlLabel");
      const activeTh = state.threads.find((th) => th.id === state.activeThreadId);
      const firstUser = state.messages.find((m) => m.role === "user");
      const fallbackMsgTitle = firstUser
        ? String(firstUser.displayText || firstUser.content || "").replace(/\\s+/g, " ").trim().slice(0, 42)
        : "";
      const chatTitle = activeTh?.title || fallbackMsgTitle || t("navNewChat");
      if (titleEl) {
        titleEl.textContent = state.view === "settings" ? t("topbarSettings") : chatTitle;
      }
      if (baseLabel) {
        const showBaseUrl = state.view === "chat" && !activeTh && !state.messages.length && !state.paneOpen;
        baseLabel.style.display = showBaseUrl ? "" : "none";
      }
    }

    function setView(viewName) {
      state.view = viewName === "settings" ? "settings" : "chat";
      el("chatView").style.display = state.view === "chat" ? "flex" : "none";
      if (el("sheetWorkspace")) el("sheetWorkspace").style.display = state.view === "chat" ? "flex" : "none";
      el("settingsView").style.display = state.view === "settings" ? "block" : "none";
      safeSetClass(el("navChatBtn"), state.view === "chat", "active");
      safeSetClass(el("navSettingsBtn"), state.view === "settings", "active");
      safeSetClass(el("railChatBtn"), state.view === "chat", "active");
      syncChatTopbarTitle();
    }

    function loadThreadsFromStorage() {
      try {
        if (typeof localStorage !== "undefined") {
          const raw = localStorage.getItem("dot_astra_threads_v1");
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) state.threads = parsed.slice(0, 60);
          }
        }
      } catch {}
    }

    function saveThreadsToStorage() {
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem("dot_astra_threads_v1", JSON.stringify(state.threads.slice(0, 60)));
        }
      } catch {}
    }

    async function syncThreadsFromServer() {
      try {
        const res = await fetch("/api/threads", { headers: buildAuthHeaders() });
        if (!res.ok) return;
        const data = await res.json();
        if (!Array.isArray(data?.threads)) return;
        const byId = new Map();
        for (const th of data.threads) {
          if (th?.id) byId.set(th.id, th);
        }
        for (const th of state.threads) {
          if (th?.id && !byId.has(th.id)) byId.set(th.id, th);
        }
        state.threads = Array.from(byId.values())
          .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))
          .slice(0, 60);
        saveThreadsToStorage();
        renderThreadList();
      } catch {}
    }

    function persistCurrentThread() {
      if (!state.messages.length) return;
      const firstUser = state.messages.find((m) => m.role === "user")?.displayText || state.messages.find((m) => m.role === "user")?.content || "";
      const title = firstUser.replace(/\\s+/g, " ").trim().slice(0, 42) || t("navNewChat");
      const now = Date.now();
      if (!state.activeThreadId) {
        state.activeThreadId = "th_" + now;
      }
      const wsDir = getActiveWorkspaceDir();
      const entry = {
        id: state.activeThreadId,
        title,
        workspaceDir: wsDir,
        model: el("modelSelect")?.value || "gpt-6.3-astra",
        effort: el("effortSelect")?.value || "ultra",
        updatedAt: now,
        messages: state.messages.slice(-60),
      };
      const idx = state.threads.findIndex((th) => th.id === state.activeThreadId);
      if (idx >= 0) state.threads.splice(idx, 1);
      state.threads.unshift(entry);
      saveThreadsToStorage();
      renderThreadList();
      syncChatTopbarTitle();

      try {
        fetch("/api/threads/" + encodeURIComponent(entry.id), {
          method: "PUT",
          headers: buildAuthHeaders({
            "Content-Type": "application/json",
            "X-Dot-Astra-Csrf": BOOT.csrfToken,
          }),
          body: JSON.stringify(entry),
        }).catch(() => {});
      } catch {}
    }

    function deleteThreadById(id) {
      state.threads = state.threads.filter((x) => x.id !== id);
      if (state.activeThreadId === id) {
        state.activeThreadId = "";
      }
      saveThreadsToStorage();
      renderThreadList();
      syncChatTopbarTitle();
      try {
        fetch("/api/threads/" + encodeURIComponent(id), {
          method: "DELETE",
          headers: buildAuthHeaders({ "X-Dot-Astra-Csrf": BOOT.csrfToken }),
        }).catch(() => {});
      } catch {}
    }

    function createFolderSvgNode() {
      const span = document.createElement("span");
      span.className = "icon-slot";
      span.innerHTML = '<svg viewBox="0 0 24 24"><path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/></svg>';
      return span;
    }

    function saveSidebarProjectsState() {
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem("codex_unlimit_projects_v1", JSON.stringify(state.projects));
          localStorage.setItem("codex_unlimit_expanded_ws_v1", JSON.stringify(Array.from(state.expandedWorkspaces)));
          localStorage.setItem("codex_unlimit_projects_collapsed_v1", state.projectsCollapsed ? "1" : "0");
        }
      } catch {}
    }

    function loadSidebarProjectsState() {
      try {
        if (typeof localStorage !== "undefined") {
          const rawP = localStorage.getItem("codex_unlimit_projects_v1");
          if (rawP) {
            const parsedP = JSON.parse(rawP);
            if (Array.isArray(parsedP)) state.projects = parsedP.slice(0, 30);
          }
          const rawE = localStorage.getItem("codex_unlimit_expanded_ws_v1");
          if (rawE) {
            const parsedE = JSON.parse(rawE);
            if (Array.isArray(parsedE)) state.expandedWorkspaces = new Set(parsedE);
          }
          state.projectsCollapsed = localStorage.getItem("codex_unlimit_projects_collapsed_v1") === "1";
        }
      } catch {}
    }

    function findProjectNameForDir(wsDir) {
      if (!wsDir) return "";
      const norm = String(wsDir).trim().toLowerCase();
      for (const proj of state.projects) {
        if (!proj) continue;
        const dirs = Array.isArray(proj.folders) ? proj.folders : [];
        if (
          String(proj.primaryDir || "").trim().toLowerCase() === norm ||
          dirs.some((d) => String(d || "").trim().toLowerCase() === norm)
        ) {
          if (proj.name) return proj.name;
        }
      }
      return "";
    }

    function renderThreadList() {
      const list = el("threadList");
      if (!list) return;
      list.innerHTML = "";
      if (el("projectsChev")) {
        el("projectsChev").textContent = state.projectsCollapsed ? "›" : "";
      }
      const q = (state.threadSearch || "").trim().toLowerCase();
      const filtered = state.threads.filter((th) => !q || String(th.title || "").toLowerCase().includes(q));
      const activeWs = getActiveWorkspaceDir();

      // Section 1: 專案 folders (only shown when Projects section is expanded; no fake empty folder)
      if (!state.projectsCollapsed) {
        const groups = new Map();
        const ensureGroup = (wsKey) => {
          const key = String(wsKey || "").trim();
          if (!key) return null;
          if (!groups.has(key)) groups.set(key, []);
          return groups.get(key);
        };
        for (const proj of state.projects) {
          if (proj?.primaryDir) ensureGroup(proj.primaryDir);
        }
        if (activeWs) ensureGroup(activeWs);
        for (const th of filtered) {
          const arr = ensureGroup(th.workspaceDir);
          if (arr) arr.push(th);
        }

        if (groups.size === 0) {
          const addProjBtn = document.createElement("button");
          addProjBtn.type = "button";
          addProjBtn.className = "sidebar-more-btn";
          const ic = document.createElement("span");
          ic.className = "icon-slot";
          ic.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 10v6"/><path d="M9 13h6"/><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>';
          const lbl = document.createElement("span");
          lbl.textContent = t("createProjectTitle");
          addProjBtn.appendChild(ic);
          addProjBtn.appendChild(lbl);
          addProjBtn.addEventListener("click", () => void openFolderDialog());
          list.appendChild(addProjBtn);
        } else {
          const allEntries = Array.from(groups.entries());
          const visibleEntries = state.showAllProjects ? allEntries : allEntries.slice(0, 5);
          for (const [wsDir, items] of visibleEntries) {
            const isExpanded = state.expandedWorkspaces.has(wsDir);
            const customProjName = findProjectNameForDir(wsDir);
            const folderBtn = document.createElement("button");
            folderBtn.type = "button";
            folderBtn.className = "project-folder-row";
            if (typeof folderBtn.setAttribute === "function") folderBtn.setAttribute("data-ws-key", wsDir);
            folderBtn.appendChild(createFolderSvgNode());
            const lbl = document.createElement("span");
            lbl.textContent = customProjName || folderBaseName(wsDir);
            folderBtn.appendChild(lbl);
            folderBtn.addEventListener("click", () => {
              if (state.expandedWorkspaces.has(wsDir)) state.expandedWorkspaces.delete(wsDir);
              else state.expandedWorkspaces.add(wsDir);
              saveSidebarProjectsState();
              renderThreadList();
            });
            list.appendChild(folderBtn);

            const groupList = document.createElement("div");
            groupList.className = isExpanded ? "thread-list" : "thread-list collapsed";
            if (items.length === 0) {
              const empty = document.createElement("button");
              empty.type = "button";
              empty.className = state.activeThreadId ? "thread-item" : "thread-item active";
              const nm = document.createElement("span");
              nm.className = "thread-name";
              nm.textContent = t("navNewChat");
              empty.appendChild(nm);
              empty.addEventListener("click", () => startNewChat(wsDir));
              groupList.appendChild(empty);
            } else {
              for (const th of items) {
                const row = document.createElement("button");
                row.type = "button";
                row.className = th.id === state.activeThreadId ? "thread-item active" : "thread-item";
                const name = document.createElement("span");
                name.className = "thread-name";
                name.textContent = th.title || t("navNewChat");
                const del = document.createElement("span");
                del.className = "thread-delete";
                del.textContent = "×";
                del.addEventListener("click", (ev) => {
                  if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
                  deleteThreadById(th.id);
                });
                row.addEventListener("click", () => loadThreadById(th.id));
                row.appendChild(name);
                row.appendChild(del);
                groupList.appendChild(row);
              }
            }
            list.appendChild(groupList);
          }

          if (allEntries.length > 5) {
            const moreBtn = document.createElement("button");
            moreBtn.type = "button";
            moreBtn.className = "sidebar-more-btn";
            moreBtn.textContent = state.showAllProjects ? t("showLessLabel") : t("showMoreLabel");
            moreBtn.addEventListener("click", () => {
              state.showAllProjects = !state.showAllProjects;
              renderThreadList();
            });
            list.appendChild(moreBtn);
          }
        }
      }

      // Section 2: 最近項目 (ALWAYS displayed below 專案 whether 專案 is expanded or collapsed)
      const recentHead = document.createElement("div");
      recentHead.className = state.projectsCollapsed ? "sidebar-recent-label compact" : "sidebar-recent-label";
      recentHead.textContent = t("recentItemsHeading");
      list.appendChild(recentHead);

      const flatList = document.createElement("div");
      flatList.className = "thread-list";
      if (filtered.length === 0) {
        const empty = document.createElement("button");
        empty.type = "button";
        empty.className = state.activeThreadId ? "thread-item flat" : "thread-item flat active";
        const nm = document.createElement("span");
        nm.className = "thread-name";
        nm.textContent = t("navNewChat");
        empty.appendChild(nm);
        empty.addEventListener("click", () => startNewChat());
        flatList.appendChild(empty);
      } else {
        for (const th of filtered) {
          const row = document.createElement("button");
          row.type = "button";
          row.className = th.id === state.activeThreadId ? "thread-item flat active" : "thread-item flat";
          const name = document.createElement("span");
          name.className = "thread-name";
          name.textContent = th.title || t("navNewChat");
          const del = document.createElement("span");
          del.className = "thread-delete";
          del.textContent = "×";
          del.addEventListener("click", (ev) => {
            if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
            deleteThreadById(th.id);
          });
          row.addEventListener("click", () => loadThreadById(th.id));
          row.appendChild(name);
          row.appendChild(del);
          flatList.appendChild(row);
        }
      }
      list.appendChild(flatList);
    }

    function loadThreadById(id) {
      if (state.abortCtl) return;
      const th = state.threads.find((x) => x.id === id);
      if (!th) return;
      state.activeThreadId = th.id;
      if (th.workspaceDir !== undefined) setWorkspaceDir(th.workspaceDir || "");
      state.messages = Array.isArray(th.messages) ? th.messages.map((m) => ({ ...m })) : [];
      rerenderChatFromStateMessages(th.updatedAt || Date.now());
      setView("chat");
      renderThreadList();
    }

    function resetEmptyHint() {
      const box = el("chatBox");
      box.innerHTML = "";
      const wrap = document.createElement("div");
      wrap.className = "empty-hint";
      wrap.id = "emptyHint";
      const mark = document.createElement("div");
      mark.className = "empty-codex-mark";
      mark.innerHTML = '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="${CODEX_KNOT_PATH}"/></svg>';
      const h2 = document.createElement("h2");
      h2.id = "emptyHintHeading";
      wrap.appendChild(mark);
      wrap.appendChild(h2);
      box.appendChild(wrap);
      renderEmptyHintTitle();
    }

    function startNewChat(wsOverride = null) {
      if (wsOverride !== null) setWorkspaceDir(wsOverride);
      state.activeThreadId = "";
      state.messages = [];
      state.activeSkills = [];
      state.planMode = false;
      state.goalMode = false;
      state.chatOnlyMode = false;
      state.lastStageKey = "ready";
      state.lastElapsed = "";
      resetEmptyHint();
      renderContextTray();
      el("stageLabel").textContent = t("ready");
      setView("chat");
      renderThreadList();
    }

    // Boot state hydration
    state.lang = detectInitialLang();
    applyTheme(detectInitialTheme());
    loadThreadsFromStorage();
    loadSidebarProjectsState();
    try {
      if (typeof localStorage !== "undefined") {
        const savedPers = localStorage.getItem("codex_unlimit_persistent_enabled_v1");
        if (savedPers === "0" || savedPers === "false") {
          state.persistentModeEnabled = false;
        }
        if (el("persistentModeSettingChk")) {
          el("persistentModeSettingChk").checked = Boolean(state.persistentModeEnabled);
        }
        if (el("windowsStartupChk") && data.startup) {
          el("windowsStartupChk").checked = Boolean(data.startup.enabled);
          el("windowsStartupChk").disabled = !data.startup.supported;
          if (el("windowsStartupSettingRow")) {
            el("windowsStartupSettingRow").style.display = data.startup.supported === false ? "none" : "";
          }
        }
        const savedApp = localStorage.getItem("codex_unlimit_approval_v1");
        if (savedApp === "ask" || savedApp === "auto" || savedApp === "full") {
          state.approvalMode = savedApp;
        }
        const savedWs = localStorage.getItem("dot_astra_workspace_dir");
        if (savedWs) {
          if (el("workspaceModeChk")) el("workspaceModeChk").checked = true;
          if (el("workspaceDirInput")) {
            el("workspaceDirInput").value = savedWs;
            el("workspaceDirInput").style.display = "block";
          }
        }
      }
    } catch {}
    if (BOOT.hostname && el("pcNameBarLabel")) {
      el("pcNameBarLabel").textContent = BOOT.hostname;
    }

    if (BOOT.requiresApiKey) {
      el("apiKeyWrap").style.display = "flex";
      const savedKey = sessionStorage.getItem("dot_astra_api_key") || "";
      el("apiKeyInput").value = savedKey;
      let keyDebounce = null;
      el("apiKeyInput").addEventListener("input", () => {
        sessionStorage.setItem("dot_astra_api_key", el("apiKeyInput").value.trim());
        if (keyDebounce) clearTimeout(keyDebounce);
        keyDebounce = setTimeout(() => {
          void refreshModelsDropdown();
          void refreshQuota();
          void refreshCodexStatus();
          void refreshSettings(true);
          void syncThreadsFromServer();
        }, 350);
      });
    }

    function isPrintableAscii(s) {
      for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        if (c < 32 || c > 126) return false;
      }
      return true;
    }

    function isIso88591(s) {
      for (let i = 0; i < s.length; i++) {
        if (s.charCodeAt(i) > 255) return false;
      }
      return true;
    }

    function encodeHeaderValue(val) {
      const s = String(val ?? "");
      if (!s) return "";
      if (isPrintableAscii(s) && !s.startsWith("uri:")) return s;
      return "uri:" + encodeURIComponent(s);
    }

    function buildAuthHeaders(extra = {}) {
      const hdrs = { ...extra };
      const rawKey = String(el("apiKeyInput")?.value || "");
      let cleanKey = "";
      for (let i = 0; i < rawKey.length; i++) {
        const c = rawKey.charCodeAt(i);
        if (c >= 32 && c <= 126) cleanKey += rawKey[i];
      }
      cleanKey = cleanKey.trim();
      if (cleanKey) hdrs["Authorization"] = "Bearer " + cleanKey;
      for (const key of Object.keys(hdrs)) {
        const v = hdrs[key];
        if (typeof v === "string" && !isIso88591(v)) {
          hdrs[key] = encodeHeaderValue(v);
        }
      }
      return hdrs;
    }

    async function copyText(text, btn) {
      try {
        await navigator.clipboard.writeText(text);
        if (btn) {
          const prev = btn.textContent;
          btn.textContent = t("copied");
          setTimeout(() => { btn.textContent = prev; }, 1300);
        }
      } catch {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
    }

    function makeCodeBlockNode(lang, codeText) {
      const wrap = document.createElement("div");
      wrap.className = "code-wrap";
      const bar = document.createElement("div");
      bar.className = "code-bar";
      const lbl = document.createElement("span");
      lbl.textContent = lang || "text";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = t("copy");
      btn.addEventListener("click", () => copyText(codeText, btn));
      bar.appendChild(lbl);
      bar.appendChild(btn);
      const pre = document.createElement("pre");
      pre.className = "code-block";
      pre.textContent = codeText;
      wrap.appendChild(bar);
      wrap.appendChild(pre);
      return wrap;
    }

    function appendTextSegment(parent, str) {
      if (!str) return;
      if (typeof document !== "undefined" && typeof document.createTextNode === "function") {
        parent.appendChild(document.createTextNode(str));
      } else {
        const s = document.createElement("span");
        s.textContent = str;
        parent.appendChild(s);
      }
    }

    const CODEX_FILE_CODE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="7 8 3 12 7 16"/><line x1="13.5" y1="6" x2="10.5" y2="18"/><polyline points="17 8 21 12 17 16"/></svg>';

    function stripFileLineAnchor(raw) {
      let s = String(raw || "").trim();
      s = s.replace(/#L\\d+(?:-L?\\d+)?$/i, "").replace(/#\\d+$/, "");
      const lineColon = /:(\\d+(?::\\d+)?)$/.exec(s);
      if (lineColon && lineColon.index > 2) {
        s = s.slice(0, lineColon.index);
      }
      return s;
    }

    function resolveWorkspaceFilePath(rawTarget) {
      let val = String(rawTarget || "").trim();
      if (!val) return "";
      if (val.startsWith("/api/fs/raw?path=")) {
        try {
          val = decodeURIComponent(val.slice("/api/fs/raw?path=".length));
        } catch {}
      } else if (/^file:\\/\\//i.test(val)) {
        val = val.replace(/^file:\\/\\/\\/?/i, "");
        try {
          val = decodeURIComponent(val);
        } catch {}
        if (/^\\/[A-Za-z]:/.test(val)) val = val.slice(1);
      }
      val = stripFileLineAnchor(val);
      if (/^[A-Za-z]:[\\\\/]/.test(val) || val.startsWith("/") || val.startsWith("\\\\\\\\")) {
        return val;
      }
      const cleanRel = val.replace(/^\\.\\.?[\\\\/]+/, "");
      const activeTh = state.threads.find((x) => x.id === state.activeThreadId);
      const baseDir = String(
        activeTh?.workspaceDir ||
          getEffectiveTurnWorkspaceDir() ||
          BOOT.defaultWorkspaceDir ||
          BOOT.cliDir ||
          "",
      ).replace(/[\\\\/]+$/, "");
      if (!baseDir) return cleanRel;
      const sep = baseDir.includes("\\\\") ? "\\\\" : "/";
      const relPart = sep === "\\\\" ? cleanRel.replace(/\\//g, "\\\\") : cleanRel.replace(/\\\\/g, "/");
      return baseDir + sep + relPart;
    }

    function openWorkspaceFileLink(rawTarget) {
      const absPath = resolveWorkspaceFilePath(rawTarget);
      if (!absPath) return;
      const isPreviewable = /\\.(?:html?|svg|png|jpe?g|webp|gif|pdf)$/i.test(absPath);
      if (isPreviewable) {
        openSplitPaneTab("browser", {
          url: "/api/fs/raw?path=" + encodeURIComponent(absPath),
          path: absPath,
          title: folderBaseName(absPath) || "Preview",
        });
      } else {
        openSplitPaneTab("files", { path: absPath });
      }
    }

    function isLikelyWorkspaceFileRef(rawStr) {
      const s = String(rawStr || "").trim();
      if (!s || s.length > 260) return false;
      if (/^(?:https?|javascript|data|vbscript):/i.test(s)) return false;
      if (/\\s/.test(s) || /[()"'<>;={}]/.test(s)) return false;
      if (s.startsWith(".") && !/^\\.\\.?[\\\\/]/.test(s)) return false;
      if (/^file:\\/\\//i.test(s) || s.startsWith("/api/fs/raw?path=")) return true;
      const clean = stripFileLineAnchor(s);
      const hasKnownExt = /\\.(?:html?|svg|css|scss|mjs|cjs|js|ts|tsx|jsx|json|md|txt|py|rs|go|c|cpp|h|hpp|cs|java|toml|ya?ml|xml|sql|sh|ps1|cmd|bat|png|jpe?g|webp|gif|pdf)$/i.test(clean);
      if (!hasKnownExt) return false;
      if (!clean.includes("/") && !clean.includes("\\\\")) {
        if (/^(?:window|document|console|math|json|object|array|promise|number|string|boolean|process|navigator|location|history)\\./i.test(clean)) {
          return false;
        }
      }
      return true;
    }

    function cleanCodexFileDisplayLabel(rawLabel, resolvedPath) {
      let lbl = String(rawLabel || "").trim();
      if (lbl.startsWith("\`") && lbl.endsWith("\`") && lbl.length > 2) {
        lbl = lbl.slice(1, -1).trim();
      }
      if (lbl.startsWith("</>")) {
        lbl = lbl.slice(3).trim();
      }
      if (/^[A-Za-z]:[\\\\/]/.test(lbl) || /^file:\\/\\//i.test(lbl) || lbl.includes("/") || lbl.includes("\\\\")) {
        const base = folderBaseName(stripFileLineAnchor(lbl)) || folderBaseName(resolvedPath);
        if (base) return base;
      }
      return lbl || folderBaseName(resolvedPath) || "file";
    }

    function createCodexFileLinkNode(rawLabel, rawTarget) {
      const resolvedPath = resolveWorkspaceFilePath(rawTarget);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "codex-file-link";
      if (typeof btn.setAttribute === "function") {
        btn.setAttribute("title", resolvedPath || rawTarget);
      }
      const icon = document.createElement("span");
      icon.className = "codex-file-link-icon";
      icon.innerHTML = CODEX_FILE_CODE_SVG;
      const lbl = document.createElement("span");
      lbl.textContent = cleanCodexFileDisplayLabel(rawLabel, resolvedPath);
      btn.appendChild(icon);
      btn.appendChild(lbl);
      btn.addEventListener("click", (ev) => {
        if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
        openWorkspaceFileLink(rawTarget);
      });
      return btn;
    }

    function appendInlineNodes(parent, lineText) {
      const tokenRe = /(\\[[^\\]]+\\]\\((?:<[^>]+>|[^)\\r\\n]+)\\)|\`[^\`]+\`|\\*\\*[^*]+\\*\\*)/g;
      if (!tokenRe.test(lineText)) {
        if (parent.children && parent.children.length === 0) {
          parent.textContent = lineText;
        } else {
          appendTextSegment(parent, lineText);
        }
        return;
      }
      tokenRe.lastIndex = 0;
      let idx = 0;
      let m;
      while ((m = tokenRe.exec(lineText)) !== null) {
        if (m.index > idx) appendTextSegment(parent, lineText.slice(idx, m.index));
        const tok = m[0];
        if (tok.startsWith("[")) {
          const linkMatch = /^\\[([^\\]]+)\\]\\((?:<([^>]+)>|([^)\\r\\n]+))\\)$/.exec(tok);
          const rawLabel = linkMatch ? linkMatch[1] : tok;
          const rawHref = linkMatch ? String(linkMatch[2] || linkMatch[3] || "").trim() : "";
          if (!rawHref || /^(?:javascript|data|vbscript):/i.test(rawHref)) {
            appendTextSegment(parent, rawLabel);
          } else if (
            rawHref.startsWith("/api/fs/raw") ||
            /^file:\\/\\//i.test(rawHref) ||
            (!/^https?:\\/\\//i.test(rawHref) && isLikelyWorkspaceFileRef(rawHref))
          ) {
            parent.appendChild(createCodexFileLinkNode(rawLabel, rawHref));
          } else if (/^https?:\\/\\//i.test(rawHref)) {
            const a = document.createElement("a");
            a.className = "codex-web-link";
            a.href = rawHref;
            if (typeof a.setAttribute === "function") {
              a.setAttribute("target", "_blank");
              a.setAttribute("rel", "noopener noreferrer");
            }
            a.textContent = rawLabel;
            a.addEventListener("click", (ev) => {
              if (!ev.ctrlKey && !ev.metaKey) {
                if (typeof ev.preventDefault === "function") ev.preventDefault();
                openSplitPaneTab("browser", { url: rawHref, title: rawLabel || rawHref });
              }
            });
            parent.appendChild(a);
          } else {
            appendTextSegment(parent, rawLabel);
          }
        } else if (tok.startsWith("\`")) {
          const inner = tok.slice(1, -1);
          if (isLikelyWorkspaceFileRef(inner)) {
            parent.appendChild(createCodexFileLinkNode(folderBaseName(stripFileLineAnchor(inner)) || inner, inner));
          } else {
            const c = document.createElement("code");
            c.className = "inline-code";
            c.textContent = inner;
            parent.appendChild(c);
          }
        } else {
          const b = document.createElement("strong");
          b.textContent = tok.slice(2, -2);
          parent.appendChild(b);
        }
        idx = m.index + tok.length;
      }
      if (idx < lineText.length) appendTextSegment(parent, lineText.slice(idx));
    }

    function renderMarkdownProseNodes(container, proseText) {
      const lines = proseText.replace(/\\r\\n/g, "\\n").split("\\n");
      let listEl = null;
      let listTag = "";
      const flushList = () => {
        if (listEl) {
          container.appendChild(listEl);
          listEl = null;
          listTag = "";
        }
      };

      for (const rawLine of lines) {
        const trimmed = rawLine.trim();
        if (!trimmed) {
          flushList();
          continue;
        }
        const hMatch = /^(#{1,3})\\s+(.+)$/.exec(trimmed);
        if (hMatch) {
          flushList();
          const h = document.createElement("h" + hMatch[1].length);
          appendInlineNodes(h, hMatch[2]);
          container.appendChild(h);
          continue;
        }
        const ulMatch = /^[-*]\\s+(.+)$/.exec(trimmed);
        if (ulMatch) {
          if (listTag !== "ul") {
            flushList();
            listEl = document.createElement("ul");
            listTag = "ul";
          }
          const li = document.createElement("li");
          appendInlineNodes(li, ulMatch[1]);
          listEl.appendChild(li);
          continue;
        }
        const olMatch = /^\\d+\\.\\s+(.+)$/.exec(trimmed);
        if (olMatch) {
          if (listTag !== "ol") {
            flushList();
            listEl = document.createElement("ol");
            listTag = "ol";
          }
          const li = document.createElement("li");
          appendInlineNodes(li, olMatch[1]);
          listEl.appendChild(li);
          continue;
        }
        flushList();
        if (trimmed.startsWith("> ")) {
          const bq = document.createElement("blockquote");
          appendInlineNodes(bq, trimmed.slice(2));
          container.appendChild(bq);
          continue;
        }
        const p = document.createElement("p");
        appendInlineNodes(p, trimmed);
        container.appendChild(p);
      }
      flushList();
    }

    function renderFormattedContent(container, rawText) {
      container.innerHTML = "";
      const text = String(rawText ?? "");
      if (!text) return;
      const fenceRe = /\`\`\`([A-Za-z0-9_+-]*)\\r?\\n([\\s\\S]*?)\`\`\`/g;
      let lastIdx = 0;
      let match;
      while ((match = fenceRe.exec(text)) !== null) {
        const prose = text.slice(lastIdx, match.index);
        if (prose.trim()) {
          const block = document.createElement("div");
          block.className = "msg-body";
          renderMarkdownProseNodes(block, prose);
          container.appendChild(block);
        }
        container.appendChild(makeCodeBlockNode(match[1] || "code", match[2].replace(/\\r?\\n$/, "")));
        lastIdx = match.index + match[0].length;
      }
      const tail = text.slice(lastIdx);
      if (tail.trim() || lastIdx === 0) {
        const block = document.createElement("div");
        block.className = "msg-body";
        if (tail.trim()) renderMarkdownProseNodes(block, tail);
        else block.textContent = tail;
        container.appendChild(block);
      }
    }

    function renderSnippets() {
      const container = el("snippetsBody");
      container.innerHTML = "";
      const tomlSnippet = [
        'openai_base_url = "' + BOOT.openAiBaseUrl + '"',
        'model_provider = "openai"',
      ].join("\\n");
      const cliSnippet = [
        BOOT.cliDir + '\\\\dot-astra.cmd "Ask ' + (BOOT.defaultPublicAlias || "gpt-6.3-astra-ultra") + '"',
        BOOT.cliDir + '\\\\dot-astra.cmd -m gpt-6.2-astra-ultra "Fallback example"',
        BOOT.cliDir + '\\\\dot-astra.cmd --parallel 3 -w C:\\\\workspace\\\\my-project "Research & build"',
        BOOT.cliDir + "\\\\dot-astra.cmd startup on",
        BOOT.cliDir + "\\\\dot-astra.cmd codex-connect",
        BOOT.cliDir + "\\\\dot-astra.cmd codex-restore",
      ].join("\\n");
      container.appendChild(makeCodeBlockNode("config.toml (Top-Level)", tomlSnippet));
      container.appendChild(makeCodeBlockNode("PowerShell / CMD", cliSnippet));
    }

    function renderHealthData(data) {
      state.lastHealthData = data;
      el("healthDot").style.background = data.ok ? "var(--ok-dot)" : "var(--warn)";
      const authBadge = el("authBadge");
      if (data.auth?.authenticated) {
        const mins = data.auth.expiresInSec != null ? Math.round(data.auth.expiresInSec / 60) : 0;
        const plan = data.auth.planType || "Pro";
        authBadge.textContent = t("authReady", { plan, mins });
        authBadge.className = "badge ok";
        if (el("accountPlanSub")) el("accountPlanSub").textContent = plan + " · 0% Quota";
        if (el("usageSourceLabel") && !state.lastQuota) {
          el("usageSourceLabel").textContent = t("usageSourcePlanFmt", { plan });
        }
      } else {
        authBadge.textContent = t("authNotReady");
        authBadge.className = "badge err";
      }
      if (Array.isArray(data.computers) && data.computers.length > 0) {
        state.computers = data.computers;
      }
      const q = data.queue || {};
      el("queueBadge").textContent = q.inFlight
        ? t("queueRunning", { n: q.pending || 0 })
        : t("queueIdle");
    }

    async function refreshHealth() {
      try {
        const res = await fetch("/healthz");
        const data = await res.json();
        renderHealthData(data);
      } catch {
        el("healthDot").style.background = "var(--app-danger)";
        el("authBadge").textContent = t("serverOffline");
        el("authBadge").className = "badge err";
      }
    }

    async function refreshModelsDropdown() {
      try {
        const res = await fetch("/v1/models", { headers: buildAuthHeaders() });
        if (!res.ok) return;
        const json = await res.json();
        const items = Array.isArray(json?.data) ? json.data : [];
        const sel = el("modelSelect");
        if (!sel || !sel.options) return;
        const existing = new Set(Array.from(sel.options).map((o) => o.value));
        for (const m of items) {
          const id = String(m?.id || "").trim().toLowerCase();
          if (!id || existing.has(id)) continue;
          // Exclude all -low/-medium/-high/-xhigh/-max/-ultra/-persistent suffixed entries from visible model menu
          if (/-(?:low|medium|high|xhigh|max|ultra|persistent)$/i.test(id)) continue;
          const opt = document.createElement("option");
          opt.value = id;
          opt.textContent = formatModelDisplay(id);
          sel.appendChild(opt);
          existing.add(id);
        }
        syncLightningAndModelUi();
      } catch {}
    }

    function renderUsageRingAndPopover(q) {
      if (!q) return;
      state.lastQuota = q;
      const winPrimaryMins = Number(q.primary?.windowDurationMins ?? 300);
      const has5h = typeof q.has5hWindow === "boolean"
        ? q.has5hWindow
        : (winPrimaryMins > 0 && winPrimaryMins < 1440);
      const rawPlan = String(q.planLabel || q.planType || state.lastHealthData?.auth?.planType || "Pro")
        .replace(/^PLAN_TYPE_/i, "");
      const planLabel = /prolite|^pro$/i.test(rawPlan)
        ? "Pro"
        : /^plus$/i.test(rawPlan)
          ? "Plus"
          : (rawPlan ? rawPlan[0].toUpperCase() + rawPlan.slice(1).toLowerCase() : "Pro");

      const pUsed = Number(q.fiveHour?.usedPercentNumber ?? q.primary?.usedPercentNumber ?? 0);
      const wUsed = has5h
        ? Number(q.weekly?.usedPercentNumber ?? q.secondary?.usedPercentNumber ?? 0)
        : Number(q.weekly?.usedPercentNumber ?? q.primary?.usedPercentNumber ?? 0);
      const pLeft = Math.max(0, Math.min(100, Math.round(100 - pUsed)));
      const wLeft = Math.max(0, Math.min(100, Math.round(100 - wUsed)));

      if (el("usageSourceLabel")) {
        el("usageSourceLabel").textContent = t("usageSourcePlanFmt", { plan: planLabel });
      }
      if (el("usage5hGroup")) {
        el("usage5hGroup").style.display = has5h ? "block" : "none";
      }
      const remPre = t("remainingPrefix") !== "remainingPrefix" ? t("remainingPrefix") : "";
      const remSuf = t("leftSuffix");
      if (el("sidebarQ5hLeft")) el("sidebarQ5hLeft").textContent = remPre + pLeft + remSuf;
      if (el("sidebarQ7dLeft")) el("sidebarQ7dLeft").textContent = remPre + wLeft + remSuf;
      if (el("usage5hMiniBar")) el("usage5hMiniBar").style.width = pLeft + "%";
      if (el("usage7dMiniBar")) el("usage7dMiniBar").style.width = wLeft + "%";
      if (el("usageCreditsText")) {
        const bal = q.creditsBalance ?? q.credits?.balance ?? "0";
        el("usageCreditsText").textContent = bal === "0" || bal === 0 ? t("usageZeroCredits") : String(bal);
      }

      const arcs = el("usageRingArcs");
      if (arcs) {
        const r = 12.2;
        const c = 2 * Math.PI * r;
        if (has5h) {
          // Dual-arc ring matching Plus (left arc = 5h window, right arc = weekly window), opaque track + fill
          const halfTrack = 33.0;
          const fill5h = ((pLeft / 100) * halfTrack).toFixed(2);
          const fill7d = ((wLeft / 100) * halfTrack).toFixed(2);
          arcs.innerHTML =
            '<circle cx="15" cy="15" r="12.2" stroke="var(--quota-ring-track)" stroke-width="1.65" fill="none" stroke-dasharray="' + halfTrack + ' ' + (c - halfTrack).toFixed(2) + '" transform="rotate(-77 15 15)"/>' +
            '<circle cx="15" cy="15" r="12.2" stroke="var(--quota-ring-fill)" stroke-width="1.65" fill="none" stroke-linecap="round" stroke-dasharray="' + fill7d + ' ' + c.toFixed(2) + '" transform="rotate(-77 15 15)"/>' +
            '<circle cx="15" cy="15" r="12.2" stroke="var(--quota-ring-track)" stroke-width="1.65" fill="none" stroke-dasharray="' + halfTrack + ' ' + (c - halfTrack).toFixed(2) + '" transform="rotate(103 15 15)"/>' +
            '<circle cx="15" cy="15" r="12.2" stroke="var(--quota-ring-fill)" stroke-width="1.65" fill="none" stroke-linecap="round" stroke-dasharray="' + fill5h + ' ' + c.toFixed(2) + '" transform="rotate(103 15 15)"/>';
        } else {
          // Single circular ring matching Pro (clockwise weekly remaining %), opaque track + fill
          const fill7d = ((wLeft / 100) * c).toFixed(2);
          arcs.innerHTML =
            '<circle cx="15" cy="15" r="12.2" stroke="var(--quota-ring-track)" stroke-width="1.65" fill="none"/>' +
            '<circle cx="15" cy="15" r="12.2" stroke="var(--quota-ring-fill)" stroke-width="1.65" fill="none" stroke-linecap="round" stroke-dasharray="' + fill7d + ' ' + c.toFixed(2) + '" transform="rotate(-90 15 15)"/>';
        }
      }
    }

    async function refreshQuota({ checkDelta = false } = {}) {
      const btn = el("refreshQuotaBtn");
      btn.disabled = true;
      try {
        const res = await fetch("/v1/quota", { headers: buildAuthHeaders() });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error?.message || "Quota error");
        const q = data.quota;
        const winPrimaryMins = Number(q.primary?.windowDurationMins ?? 300);
        const has5h = typeof q.has5hWindow === "boolean"
          ? q.has5hWindow
          : (winPrimaryMins > 0 && winPrimaryMins < 1440);
        const p = has5h ? Number(q.primary?.usedPercentNumber || 0) : 0;
        const weeklySrc = has5h ? q.secondary : (q.weekly || q.primary);
        const s = Number(weeklySrc?.usedPercentNumber || 0);
        const pLeft = Math.max(0, 100 - p);
        const sLeft = Math.max(0, 100 - s);
        const remPre = t("remainingPrefix") !== "remainingPrefix" ? t("remainingPrefix") : "";

        el("q5hText").textContent = has5h
          ? t("quotaUsedFmt", { p: q.primary?.usedPercent ?? p, left: pLeft })
          : "N/A (Pro)";
        el("q5hBar").style.width = Math.min(100, Math.max(0, p)) + "%";
        el("q5hReset").textContent = t("resetsPrefix") + (has5h ? (q.primary?.resetsAtIso || "n/a") : "n/a");

        el("q7dText").textContent = t("quotaUsedFmt", { p: weeklySrc?.usedPercent ?? s, left: sLeft });
        el("q7dBar").style.width = Math.min(100, Math.max(0, s)) + "%";
        el("q7dReset").textContent = t("resetsPrefix") + (weeklySrc?.resetsAtIso || "n/a");

        if (el("sumQ5hText")) el("sumQ5hText").textContent = has5h ? ((q.primary?.usedPercent ?? p) + "%") : "--";
        if (el("sumQ7dText")) el("sumQ7dText").textContent = (weeklySrc?.usedPercent ?? s) + "%";

        renderUsageRingAndPopover(q);

        const deltaMetric = has5h ? p : s;
        if (checkDelta && state.lastQuota5h !== null) {
          const delta = deltaMetric - state.lastQuota5h;
          const badge = el("quotaDeltaBadge");
          badge.textContent = t("quotaDeltaFmt", { d: (delta >= 0 ? "+" : "") + delta });
          badge.className = delta === 0 ? "subtle-pill ok" : "subtle-pill warn";
          badge.style.display = delta === 0 ? "none" : "inline-flex";
        }
        state.lastQuota5h = deltaMetric;
      } catch {
        el("q5hText").textContent = t("unavailable");
      } finally {
        btn.disabled = false;
      }
    }

    function renderCodexStatusData(st) {
      state.lastCodexStatus = st;
      const badge = el("codexModeBadge");
      if (st.connected) {
        badge.textContent = t("codexConnected");
        badge.className = "subtle-pill ok";
      } else {
        badge.textContent = st.mode === "custom_gateway" ? t("codexCustom") : t("codexDefault");
        badge.className = "subtle-pill";
      }
      el("cfgPathText").textContent = st.configPath || "--";
      el("cfgBaseText").textContent = st.openaiBaseUrl || "(default OpenAI)";
      el("cfgProvText").textContent = st.modelProvider || "openai (default)";
      el("cfgBackupText").textContent = st.backupExists ? t("backupPresent") : t("backupOnConnect");

      const warnEl = el("cfgWarnings");
      if (Array.isArray(st.warnings) && st.warnings.length > 0) {
        warnEl.style.display = "block";
        warnEl.textContent = st.warnings.join(" ");
      } else {
        warnEl.style.display = "none";
      }
    }

    async function refreshCodexStatus() {
      try {
        const res = await fetch("/api/codex/status", { headers: buildAuthHeaders() });
        const st = await res.json();
        if (!res.ok) return;
        renderCodexStatusData(st);
      } catch {}
    }

    function renderComputerMenu() {
      const menu = el("computerMenu");
      if (!menu) return;
      menu.innerHTML = "";

      const head = document.createElement("div");
      head.className = "computer-menu-head";
      const hTitle = document.createElement("span");
      hTitle.textContent = t("compMenuTitle");
      const hRefresh = document.createElement("button");
      hRefresh.type = "button";
      hRefresh.className = "folder-shortcut-btn";
      hRefresh.textContent = t("compRefreshBtn");
      hRefresh.addEventListener("click", (ev) => {
        if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
        void refreshComputers(true);
      });
      head.appendChild(hTitle);
      head.appendChild(hRefresh);
      menu.appendChild(head);

      const list = Array.isArray(state.computers) && state.computers.length > 0
        ? state.computers
        : (state.lastSettingsData?.computer ? [state.lastSettingsData.computer] : []);

      if (list.length === 0) {
        const empty = document.createElement("div");
        empty.className = "slash-empty";
        empty.textContent = t("pcDetached");
        menu.appendChild(empty);
        return;
      }

      const activeName = String(state.selectedComputerName || state.lastSettingsData?.computer?.name || "").toLowerCase();
      const activeId = String(state.selectedComputerId || state.lastSettingsData?.computer?.id || "").toLowerCase();

      for (const comp of list) {
        const isSel = Boolean(
          (activeId && String(comp.id || "").toLowerCase() === activeId) ||
          (activeName && String(comp.name || "").toLowerCase() === activeName),
        );
        const connected = String(comp.status || "").toLowerCase() === "connected";
        const canAccess = Boolean(comp.canUseForTasks || comp.isAttached);

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = isSel ? "computer-opt selected" : "computer-opt";

        const icWrap = document.createElement("span");
        icWrap.className = "computer-opt-icon";
        icWrap.innerHTML = '<span class="icon-slot"><svg viewBox="0 0 24 24"><rect width="18" height="12" x="3" y="4" rx="2"/><line x1="2" x2="22" y1="20" y2="20"/></svg></span>';
        const dot = document.createElement("span");
        dot.className = connected && canAccess ? "computer-opt-dot connected" : "computer-opt-dot";
        icWrap.appendChild(dot);

        const copy = document.createElement("span");
        copy.className = "computer-opt-copy";
        const strong = document.createElement("strong");
        strong.textContent = comp.name || comp.id || t("thisComputer");
        const sub = document.createElement("small");
        sub.textContent = !connected
          ? t("compOffline")
          : comp.isLocalHost && canAccess
            ? t("compLocalAccess")
            : canAccess
              ? t("compConnAccess")
              : t("compNoAccess");
        copy.appendChild(strong);
        copy.appendChild(sub);

        const chk = document.createElement("span");
        chk.className = "menu-check";
        chk.textContent = isSel ? "✓" : "";

        btn.appendChild(icWrap);
        btn.appendChild(copy);
        btn.appendChild(chk);

        btn.addEventListener("click", (ev) => {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          state.selectedComputerId = comp.id || "";
          state.selectedComputerName = comp.name || "";
          if (el("pcNameBarLabel")) el("pcNameBarLabel").textContent = comp.name || BOOT.hostname || t("thisComputer");
          if (el("sumPcText")) el("sumPcText").textContent = comp.name || "--";
          safeSetClass(menu, false, "open");
          void saveRuntimeSettings();
        });
        menu.appendChild(btn);
      }
    }

    async function refreshComputers(probe = true) {
      try {
        const res = await fetch(probe ? "/api/computers?probe=1" : "/api/computers", {
          headers: buildAuthHeaders(),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.computers)) state.computers = data.computers;
        if (data.selectedComputerId !== undefined) state.selectedComputerId = data.selectedComputerId;
        if (data.selectedComputerName !== undefined) state.selectedComputerName = data.selectedComputerName;
        if (data.computer && !state.selectedComputerName) {
          if (el("pcNameBarLabel")) el("pcNameBarLabel").textContent = data.computer.name;
          if (el("sumPcText")) el("sumPcText").textContent = data.computer.name;
        }
        renderComputerMenu();
      } catch {}
    }

    el("pcInfoChip")?.addEventListener("click", (ev) => {
      if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
      const menu = el("computerMenu");
      if (!menu) return;
      const open = !menu.classList.contains("open");
      if (open) {
        safeSetClass(el("modelMenu"), false, "open");
        safeSetClass(el("parallelChip"), false, "open");
        safeSetClass(el("plusMenu"), false, "open");
        safeSetClass(el("approvalMenu"), false, "open");
      }
      safeSetClass(menu, open, "open");
      if (open) {
        renderComputerMenu();
        positionFloatingPopover(menu, el("pcInfoChip"), { align: "left", gap: 8 });
        void refreshComputers(true).then(() => {
          if (menu.classList.contains("open")) {
            positionFloatingPopover(menu, el("pcInfoChip"), { align: "left", gap: 8 });
          }
        });
      }
    });

    function renderSettingsData(data) {
      state.lastSettingsData = data;
      if (data.settings) {
        el("forceUltraChk").checked = Boolean(data.settings.upgradeXhighToUltra);
        el("workspaceBridgeChk").checked = Boolean(data.settings.codexWorkspaceBridge);
        if (typeof data.settings.persistentModeEnabled === "boolean") {
          let hasSavedLocal = false;
          try {
            hasSavedLocal = typeof localStorage !== "undefined" && localStorage.getItem("codex_unlimit_persistent_enabled_v1") !== null;
          } catch {}
          if (!hasSavedLocal) {
            state.persistentModeEnabled = data.settings.persistentModeEnabled;
          }
        }
        if (el("persistentModeSettingChk")) {
          el("persistentModeSettingChk").checked = Boolean(state.persistentModeEnabled);
        }
        if (el("windowsStartupChk") && data.startup) {
          el("windowsStartupChk").checked = Boolean(data.startup.enabled);
          el("windowsStartupChk").disabled = !data.startup.supported;
          if (el("windowsStartupSettingRow")) {
            el("windowsStartupSettingRow").style.display = data.startup.supported === false ? "none" : "";
          }
        }
        if (data.settings.spoolMode) el("spoolModeSelect").value = data.settings.spoolMode;
        const pa = Number(data.settings.parallelAgents || 1);
        state.parallelAgents = pa >= 1 && pa <= 7 ? pa : 1;
        if (state.parallelAgents > 1) state.lastParallelCount = state.parallelAgents;
        el("parallelAgentsSelect").value = String(state.parallelAgents);
        const wm = data.settings.parallelWorkerModel || "gpt-6.3-astra";
        const we = data.settings.parallelWorkerEffort || "ultra";
        el("parallelWorkerSelect").value = wm + "|" + we;
        if (typeof data.settings.selectedComputerId === "string") {
          state.selectedComputerId = data.settings.selectedComputerId;
        }
        if (typeof data.settings.selectedComputerName === "string") {
          state.selectedComputerName = data.settings.selectedComputerName;
        }
        syncLightningAndModelUi();
      }
      if (Array.isArray(data.computers) && data.computers.length > 0) {
        state.computers = data.computers;
      }
      renderComputerMenu();
      const pcBadge = el("computerBadge");
      const activeCompName = state.selectedComputerName || data.computer?.name || "";
      if (activeCompName) {
        pcBadge.textContent = t("pcConnected", { name: activeCompName, status: data.computer?.status || "connected" });
        pcBadge.className = "badge ok";
        if (el("sumPcText")) el("sumPcText").textContent = activeCompName;
        if (el("pcNameBarLabel")) el("pcNameBarLabel").textContent = activeCompName;
      } else {
        pcBadge.textContent = t("pcDetached");
        pcBadge.className = "badge";
        if (el("sumPcText")) el("sumPcText").textContent = "--";
        if (el("pcNameBarLabel")) el("pcNameBarLabel").textContent = BOOT.hostname || t("thisComputer");
      }
      const lt = data.lastTurn;
      if (lt) {
        const sec = ((Number(lt.durationMs) || 0) / 1000).toFixed(1) + "s";
        const parPart = lt.parallelAgents > 1 ? " · " + lt.parallelAgents + "×" : "";
        const sizePart = lt.rawChars ? " · " + lt.rawChars + "->" + lt.sentChars + "ch" : "";
        el("lastTurnText").textContent =
          (lt.backendModel || "") + " · " + (lt.effort || "") + " · " + (lt.mode || lt.source || "") + parPart + " · " + sec + sizePart;
        if (el("sumLastTurnText")) el("sumLastTurnText").textContent = sec + parPart;
      } else {
        el("lastTurnText").textContent = t("noTurnsYet");
        if (el("sumLastTurnText")) el("sumLastTurnText").textContent = "--";
      }
    }

    async function refreshSettings(probe = false) {
      try {
        const res = await fetch(probe ? "/api/settings?probe=1" : "/api/settings", {
          headers: buildAuthHeaders(),
        });
        if (!res.ok) return;
        const data = await res.json();
        renderSettingsData(data);
      } catch {}
    }

    async function saveRuntimeSettings(overrideParallel = null) {
      try {
        const pa =
          overrideParallel !== null
            ? Number(overrideParallel)
            : Number(el("parallelAgentsSelect").value || 1);
        const wVal = String(el("parallelWorkerSelect").value || "gpt-6.2-sol|high").split("|");
        const res = await fetch("/api/settings", {
          method: "POST",
          headers: buildAuthHeaders({
            "Content-Type": "application/json",
            "X-Dot-Astra-Csrf": BOOT.csrfToken,
          }),
          body: JSON.stringify({
            upgradeXhighToUltra: Boolean(el("forceUltraChk").checked),
            codexWorkspaceBridge: Boolean(el("workspaceBridgeChk").checked),
            persistentModeEnabled: Boolean(state.persistentModeEnabled),
            spoolMode: el("spoolModeSelect").value,
            parallelAgents: pa,
            parallelWorkerModel: wVal[0] || "gpt-6.3-astra",
            parallelWorkerEffort: wVal[1] || "ultra",
            selectedComputerId: state.selectedComputerId || "",
            selectedComputerName: state.selectedComputerName || "",
          }),
        });
        if (res.ok) await refreshSettings(false);
      } catch {}
    }

    el("forceUltraChk").addEventListener("change", () => void saveRuntimeSettings());
    el("workspaceBridgeChk").addEventListener("change", () => void saveRuntimeSettings());
    el("persistentModeSettingChk")?.addEventListener("change", () => {
      state.persistentModeEnabled = Boolean(el("persistentModeSettingChk").checked);
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem("codex_unlimit_persistent_enabled_v1", state.persistentModeEnabled ? "1" : "0");
        }
      } catch {}
      if (!state.persistentModeEnabled && (el("effortSelect")?.value || "").toLowerCase() === "persistent") {
        if (el("effortSelect")) el("effortSelect").value = state.lastSliderEffort || "ultra";
      }
      syncLightningAndModelUi();
      void saveRuntimeSettings();
    });
    el("windowsStartupChk")?.addEventListener("change", async () => {
      const targetChecked = Boolean(el("windowsStartupChk").checked);
      try {
        const res = await fetch("/api/startup", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Dot-Astra-Csrf": CSRF_TOKEN,
          },
          body: JSON.stringify({ enabled: targetChecked }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.startup) {
          throw new Error(data?.error?.message || ("HTTP " + res.status));
        }
        el("windowsStartupChk").checked = Boolean(data.startup.enabled);
        if (state.lastSettingsData) state.lastSettingsData.startup = data.startup;
      } catch (err) {
        el("windowsStartupChk").checked = !targetChecked;
        showTopNotice((err && err.message) || "Failed to update Windows startup setting");
      }
    });
    el("spoolModeSelect").addEventListener("change", () => void saveRuntimeSettings());
    el("parallelAgentsSelect").addEventListener("change", () => {
      state.parallelAgents = Math.max(1, Math.min(7, Number(el("parallelAgentsSelect").value || 1)));
      if (state.parallelAgents > 1) state.lastParallelCount = state.parallelAgents;
      syncLightningAndModelUi();
      void saveRuntimeSettings();
    });
    el("windowsStartupChk")?.addEventListener("change", async () => {
      const targetChecked = Boolean(el("windowsStartupChk").checked);
      try {
        const res = await fetch("/api/startup", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Dot-Astra-Csrf": CSRF_TOKEN,
          },
          body: JSON.stringify({ enabled: targetChecked }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.startup) {
          throw new Error(data?.error?.message || ("HTTP " + res.status));
        }
        el("windowsStartupChk").checked = Boolean(data.startup.enabled);
        if (state.lastSettingsData) state.lastSettingsData.startup = data.startup;
      } catch (err) {
        el("windowsStartupChk").checked = !targetChecked;
        showTopNotice((err && err.message) || "Failed to update Windows startup setting");
      }
    });
    el("parallelWorkerSelect").addEventListener("change", () => void saveRuntimeSettings());

    // Bottom-right Effort Popover + Silky Pointer-Capture Effort Slider + Lit Bolt Parallel Toggle
    function toggleParallelPopover(forceOpen = null) {
      const menu = el("modelMenu");
      if (!menu) return;
      const shouldOpen = forceOpen !== null ? forceOpen : !menu.classList.contains("open");
      if (shouldOpen) {
        safeSetClass(el("plusMenu"), false, "open");
        safeSetClass(el("plusToggleBtn"), false, "open");
        safeSetClass(el("approvalMenu"), false, "open");
        safeSetClass(el("computerMenu"), false, "open");
        setModelPopoverSubView("effort");
        syncLightningAndModelUi();
      }
      safeSetClass(menu, shouldOpen, "open");
      safeSetClass(el("parallelChip"), shouldOpen, "open");
      if (shouldOpen) {
        positionFloatingPopover(menu, el("parallelChip"), { align: "right", gap: 6 });
      }
    }

    el("parallelChip").addEventListener("click", () => toggleParallelPopover());
    el("railParallelBtn")?.addEventListener("click", () => {
      setView("chat");
      toggleParallelPopover(true);
    });
    el("sidebarDotRow")?.addEventListener("click", () => {
      setView("chat");
      toggleParallelPopover(true);
    });

    el("modelMenu")?.addEventListener("click", (ev) => {
      if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
    });

    el("boltParallelBtn")?.addEventListener("click", (ev) => {
      if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
      const next = state.parallelAgents >= 7 ? 1 : (state.parallelAgents + 1);
      state.parallelAgents = next;
      if (next > 1) state.lastParallelCount = next;
      if (el("parallelAgentsSelect")) el("parallelAgentsSelect").value = String(next);
      syncLightningAndModelUi();
      const wrap = el("boltTipWrap");
      if (wrap) {
        safeSetClass(wrap, true, "show-tip");
        if (state.boltTipTimer) clearTimeout(state.boltTipTimer);
        state.boltTipTimer = setTimeout(() => safeSetClass(wrap, false, "show-tip"), 2200);
      }
      void saveRuntimeSettings(next);
    });

    el("parallelSlider")?.addEventListener("input", () => {
      const n = Math.max(1, Math.min(7, Number(el("parallelSlider").value || 1)));
      state.parallelAgents = n;
      if (n > 1) state.lastParallelCount = n;
      if (el("parallelAgentsSelect")) el("parallelAgentsSelect").value = String(n);
      syncLightningAndModelUi();
    });
    el("parallelSlider")?.addEventListener("change", () => {
      const n = Math.max(1, Math.min(7, Number(el("parallelSlider").value || 1)));
      void saveRuntimeSettings(n);
    });

    el("effortPopCenter")?.addEventListener("pointerenter", () => {
      state.hoveringEffortCenter = true;
      syncEffortSubtitleNotice();
    });
    el("effortPopCenter")?.addEventListener("pointerleave", () => {
      state.hoveringEffortCenter = false;
      syncEffortSubtitleNotice();
    });

    el("parallelResetBtn")?.addEventListener("click", (ev) => {
      if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
      state.lastSliderEffort = "ultra";
      state.persistentSubMode = "";
      if (state.persistentNoticeTimer) {
        clearTimeout(state.persistentNoticeTimer);
        state.persistentNoticeTimer = null;
      }
      if (el("effortSelect")) el("effortSelect").value = "ultra";
      state.parallelAgents = 1;
      if (el("parallelAgentsSelect")) el("parallelAgentsSelect").value = "1";
      syncLightningAndModelUi();
      void saveRuntimeSettings(1);
    });

    el("openModelSubViewBtn")?.addEventListener("click", (ev) => {
      if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
      syncLightningAndModelUi();
      setModelPopoverSubView("model");
    });
    el("backToParallelBtn")?.addEventListener("click", (ev) => {
      if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
      setModelPopoverSubView("effort");
    });
    el("modelSubHead")?.addEventListener("click", (ev) => {
      if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
      setModelPopoverSubView("effort");
    });

    function commitEffortIdx(idx) {
      const stops = getActiveEffortStops();
      const maxStop = Math.max(4, stops.length - 1);
      const clamped = Math.max(0, Math.min(maxStop, idx));
      const eff = stops[clamped] || "ultra";
      if (el("effortSelect")) el("effortSelect").value = eff;
      if (el("effortSlider")) el("effortSlider").value = String(clamped);
      state.isDraggingEffort = false;
      syncLightningAndModelUi();
    }

    el("effortSlider")?.addEventListener("input", () => {
      const stops = getActiveEffortStops();
      const maxStop = Math.max(4, stops.length - 1);
      const idx = Math.max(0, Math.min(maxStop, Number(el("effortSlider").value || 4)));
      commitEffortIdx(idx);
    });

    (function wireSilkyEffortSlider() {
      const track = el("effortSliderTrack");
      if (!track || typeof track.addEventListener !== "function") return;
      const thumb = el("effortSliderThumb");
      const infDot = el("persistentModeBtn");
      const HOLD_MS = 720;

      const calcRawPos = (clientX) => {
        if (typeof track.getBoundingClientRect !== "function") return state.dragEffortPos;
        const rect = track.getBoundingClientRect();
        const usable = Math.max(1, rect.width - 28);
        return Math.max(0, Math.min(1, (clientX - (rect.left + 14)) / usable));
      };

      const getThumbCenterX = () => {
        if (typeof track.getBoundingClientRect !== "function") return 0;
        const rect = track.getBoundingClientRect();
        const usable = Math.max(1, rect.width - 28);
        return rect.left + 14 + state.dragEffortPos * usable;
      };

      const isPointerOverThumb = (ev) => {
        if (!ev) return false;
        if (thumb && ev.target === thumb) return true;
        if (typeof track.getBoundingClientRect === "function" && typeof ev.clientX === "number") {
          const rect = track.getBoundingClientRect();
          const dx = Math.abs(ev.clientX - getThumbCenterX());
          if (dx > 19) return false;
          if (typeof ev.clientY === "number") {
            const centerY = rect.top + rect.height / 2;
            if (Math.abs(ev.clientY - centerY) > 20) return false;
          }
          return true;
        }
        return false;
      };

      const clearHoveredDetents = () => {
        if (typeof track.querySelectorAll === "function") {
          const dots = track.querySelectorAll(".codex-detent-dot");
          for (let i = 0; i < dots.length; i++) {
            safeSetClass(dots[i], false, "hovered");
          }
        }
        if (infDot) safeSetClass(infDot, false, "hovered");
      };

      const updateHoveredDetent = (clientX) => {
        if (typeof track.querySelectorAll !== "function" || typeof clientX !== "number") return;
        const stops = getActiveEffortStops();
        const maxStop = Math.max(4, stops.length - 1);
        const raw = calcRawPos(clientX);
        const nearestIdx = Math.max(0, Math.min(maxStop, Math.round(raw * maxStop)));
        const curEff = (el("effortSelect")?.value || "ultra").toLowerCase();
        const curIdx = Math.max(0, stops.indexOf(curEff));
        const shouldHover = Math.abs(raw - nearestIdx / maxStop) <= 0.14 && nearestIdx !== curIdx;
        const dots = track.querySelectorAll(".codex-detent-dot");
        for (let i = 0; i < dots.length; i++) {
          const stopAttr = typeof dots[i].getAttribute === "function" ? dots[i].getAttribute("data-stop") : String(i);
          safeSetClass(dots[i], shouldHover && stopAttr === String(nearestIdx), "hovered");
        }
        if (infDot) {
          safeSetClass(infDot, maxStop === 5 && shouldHover && nearestIdx === 5, "hovered");
        }
      };

      let pointerActive = false;
      let activePointerId = null;
      let pointerDownX = 0;
      let startedOnThumb = false;
      let hasDragged = false;
      let thumbGrabOffset = 0;
      let holdTimer = null;
      let holdStartedAt = 0;
      let holdUnlocked = false;
      let directPressOnInf = false;

      const clearTemporaryNoticeTimer = () => {
        if (state.persistentNoticeTimer) {
          clearTimeout(state.persistentNoticeTimer);
          state.persistentNoticeTimer = null;
        }
      };

      const stopHoldTimerOnly = () => {
        if (holdTimer) {
          clearInterval(holdTimer);
          holdTimer = null;
        }
        holdStartedAt = 0;
        if (track.style && typeof track.style.setProperty === "function") {
          track.style.setProperty("--hold-progress", "0");
        }
      };

      const flashSubNotice = (mode, durationMs) => {
        clearTemporaryNoticeTimer();
        state.persistentSubMode = mode;
        syncEffortSubtitleNotice();
        state.persistentNoticeTimer = setTimeout(() => {
          state.persistentNoticeTimer = null;
          if (state.persistentSubMode === mode) {
            state.persistentSubMode = "";
            syncEffortSubtitleNotice();
          }
        }, durationMs);
      };

      const startPersistentHold = () => {
        if (holdTimer || holdUnlocked) return;
        clearTemporaryNoticeTimer();
        holdStartedAt = Date.now();
        state.persistentSubMode = "holding";
        state.dragEffortPos = 1;
        if (track.style && typeof track.style.setProperty === "function") {
          track.style.setProperty("--hold-progress", "0.08");
        }
        applyEffortVisualPosition(1, 5, "holding");
        holdTimer = setInterval(() => {
          if (!pointerActive || !holdStartedAt) {
            stopHoldTimerOnly();
            return;
          }
          const frac = Math.min(1, (Date.now() - holdStartedAt) / HOLD_MS);
          if (track.style && typeof track.style.setProperty === "function") {
            track.style.setProperty("--hold-progress", String(frac));
          }
          if (frac >= 1) {
            stopHoldTimerOnly();
            holdUnlocked = true;
            state.persistentSubMode = "";
            commitEffortIdx(5);
            flashSubNotice("faster", 2600);
          }
        }, 30);
      };

      const cancelPersistentHold = () => {
        stopHoldTimerOnly();
        if (state.persistentSubMode === "holding") {
          state.persistentSubMode = "";
        }
        safeSetClass(track, false, "is-holding-persistent");
      };

      const applyMagneticGlow = (raw) => {
        const stops = getActiveEffortStops();
        const maxStop = Math.max(4, stops.length - 1);
        const nearestIdx = Math.max(0, Math.min(maxStop, Math.round(raw * maxStop)));
        const curEff = (el("effortSelect")?.value || "ultra").toLowerCase();
        if (maxStop === 5 && nearestIdx === 5 && curEff !== "persistent") {
          if (!holdUnlocked) {
            startPersistentHold();
            return 5;
          }
        } else if (holdTimer) {
          cancelPersistentHold();
        }
        const stopT = nearestIdx / maxStop;
        const dist = Math.abs(raw - stopT);
        const smoothT = dist < 0.025 ? raw + (stopT - raw) * 0.38 : raw;
        state.dragEffortPos = smoothT;
        applyEffortVisualPosition(smoothT, nearestIdx);
        return nearestIdx;
      };

      if (thumb && typeof thumb.addEventListener === "function") {
        thumb.addEventListener("pointerenter", () => {
          state.hoveringEffortTrack = true;
          syncEffortSubtitleNotice();
          if (pointerActive) return;
          safeSetClass(thumb, true, "thumb-hovered");
          clearHoveredDetents();
        });
        thumb.addEventListener("pointerleave", (ev) => {
          if (pointerActive) return;
          if (!isPointerOverThumb(ev)) {
            safeSetClass(thumb, false, "thumb-hovered");
          }
        });
      }

      track.addEventListener("pointerenter", () => {
        state.hoveringEffortTrack = true;
        syncEffortSubtitleNotice();
      });

      track.addEventListener("pointerdown", (ev) => {
        if (!ev) return;
        pointerActive = true;
        activePointerId = ev.pointerId;
        pointerDownX = typeof ev.clientX === "number" ? ev.clientX : 0;
        hasDragged = false;
        holdUnlocked = false;
        directPressOnInf = false;
        const onThumb = isPointerOverThumb(ev);
        startedOnThumb = onThumb;
        thumbGrabOffset = (onThumb && typeof ev.clientX === "number" && typeof track.getBoundingClientRect === "function")
          ? (ev.clientX - getThumbCenterX())
          : 0;
        clearHoveredDetents();
        if (thumb && onThumb) {
          safeSetClass(thumb, true, "thumb-pressed");
        }
        if (typeof track.setPointerCapture === "function" && ev.pointerId !== undefined) {
          try { track.setPointerCapture(ev.pointerId); } catch {}
        }
        const stops = getActiveEffortStops();
        const maxStop = Math.max(4, stops.length - 1);
        const curEff = (el("effortSelect")?.value || "ultra").toLowerCase();
        if (maxStop === 5 && curEff !== "persistent" && typeof ev.clientX === "number") {
          const rawDown = calcRawPos(ev.clientX);
          if (Math.round(rawDown * 5) === 5 && !onThumb) {
            directPressOnInf = true;
            startPersistentHold();
          }
        }
      });

      track.addEventListener("pointermove", (ev) => {
        if (!ev) return;
        if (!pointerActive) {
          const overThumb = isPointerOverThumb(ev);
          if (thumb) safeSetClass(thumb, overThumb, "thumb-hovered");
          if (overThumb) clearHoveredDetents();
          else updateHoveredDetent(ev.clientX);
          return;
        }
        if (activePointerId !== null && ev.pointerId !== undefined && ev.pointerId !== activePointerId) return;
        if (directPressOnInf && !startedOnThumb) {
          if (typeof ev.clientX === "number" && Math.round(calcRawPos(ev.clientX) * 5) < 5) {
            directPressOnInf = false;
            cancelPersistentHold();
            commitEffortIdx(Math.round(calcRawPos(ev.clientX) * 5));
          }
          return;
        }
        if (!startedOnThumb) return;
        if (!hasDragged) {
          if (typeof ev.clientX === "number" && Math.abs(ev.clientX - pointerDownX) >= 4) {
            hasDragged = true;
            state.isDraggingEffort = true;
            safeSetClass(track, true, "dragging");
            applyMagneticGlow(calcRawPos(ev.clientX - thumbGrabOffset));
          }
          return;
        }
        if (typeof ev.clientX === "number") {
          applyMagneticGlow(calcRawPos(ev.clientX - thumbGrabOffset));
        }
      });

      const finishDrag = (ev) => {
        if (!pointerActive) return;
        const wasStartedOnThumb = startedOnThumb;
        const wasDragged = hasDragged;
        const wasDirectInf = directPressOnInf;
        const wasHoldingIncomplete = Boolean(holdTimer) && !holdUnlocked;
        const unlockedThisGesture = holdUnlocked;
        pointerActive = false;
        activePointerId = null;
        startedOnThumb = false;
        hasDragged = false;
        directPressOnInf = false;
        holdUnlocked = false;
        thumbGrabOffset = 0;
        state.isDraggingEffort = false;
        safeSetClass(track, false, "dragging");
        if (thumb) {
          safeSetClass(thumb, false, "thumb-pressed");
          safeSetClass(thumb, ev?.type !== "pointercancel" && isPointerOverThumb(ev), "thumb-hovered");
        }

        const stops = getActiveEffortStops();
        const maxStop = Math.max(4, stops.length - 1);
        const curEff = (el("effortSelect")?.value || "ultra").toLowerCase();

        if (unlockedThisGesture) {
          stopHoldTimerOnly();
          commitEffortIdx(5);
          return;
        }
        if (wasHoldingIncomplete) {
          cancelPersistentHold();
          commitEffortIdx(4);
          flashSubNotice("holding_hint", 1100);
          return;
        }
        cancelPersistentHold();

        if (wasDirectInf) {
          commitEffortIdx(4);
          return;
        }
        let finalIdx;
        if (wasStartedOnThumb && !wasDragged) {
          finalIdx = Math.max(0, stops.indexOf(curEff));
        } else if (wasStartedOnThumb && wasDragged) {
          finalIdx = Math.max(0, Math.min(maxStop, Math.round(state.dragEffortPos * maxStop)));
        } else {
          finalIdx = ev && typeof ev.clientX === "number"
            ? Math.max(0, Math.min(maxStop, Math.round(calcRawPos(ev.clientX) * maxStop)))
            : Math.max(0, Math.min(maxStop, Math.round(state.dragEffortPos * maxStop)));
        }
        if (maxStop === 5 && finalIdx === 5 && curEff !== "persistent") {
          commitEffortIdx(4);
          flashSubNotice("holding_hint", 1100);
          return;
        }
        commitEffortIdx(finalIdx);
      };

      track.addEventListener("pointerup", finishDrag);
      track.addEventListener("pointercancel", finishDrag);
      track.addEventListener("pointerleave", () => {
        state.hoveringEffortTrack = false;
        syncEffortSubtitleNotice();
        if (!pointerActive) {
          clearHoveredDetents();
          if (thumb) safeSetClass(thumb, false, "thumb-hovered");
        }
      });
      track.addEventListener("keydown", (ev) => {
        if (!ev) return;
        const stops = getActiveEffortStops();
        const cur = Math.max(0, stops.indexOf((el("effortSelect")?.value || "ultra").toLowerCase()));
        if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") {
          if (typeof ev.preventDefault === "function") ev.preventDefault();
          commitEffortIdx(cur - 1);
        } else if (ev.key === "ArrowRight" || ev.key === "ArrowUp") {
          if (typeof ev.preventDefault === "function") ev.preventDefault();
          commitEffortIdx(cur + 1);
        }
      });
    })();

    // "+" Menu -> File/Image Upload + System Prompt Extras
    function togglePlusMenu(forceOpen = null) {
      const m = el("plusMenu");
      if (!m || !m.classList) return;
      const next = forceOpen !== null ? forceOpen : !m.classList.contains("open");
      if (next) {
        safeSetClass(el("approvalMenu"), false, "open");
        safeSetClass(el("modelMenu"), false, "open");
        safeSetClass(el("parallelChip"), false, "open");
      }
      safeSetClass(m, next, "open");
      safeSetClass(el("plusToggleBtn"), next, "open");
      if (next) {
        positionFloatingPopover(m, el("plusToggleBtn"), { align: "left", gap: 10 });
      }
    }

    el("plusToggleBtn").addEventListener("click", () => togglePlusMenu());
    el("plusSystemBtn")?.addEventListener("click", () => {
      togglePlusMenu(false);
      const box = el("composerExtras");
      if (box?.classList) safeSetClass(box, !box.classList.contains("open"), "open");
    });
    el("plusSlashBtn")?.addEventListener("click", () => {
      togglePlusMenu(false);
      if (el("promptInput") && !el("promptInput").value.trim().startsWith("/")) {
        el("promptInput").value = "/";
      }
      openSlashPalette("root");
      if (typeof el("promptInput")?.focus === "function") el("promptInput").focus();
    });
    el("plusUploadBtn")?.addEventListener("click", () => {
      togglePlusMenu(false);
      const inp = el("fileUploadInput");
      if (inp && typeof inp.click === "function") inp.click();
    });

    function readFileAsBase64(file) {
      return new Promise((resolve, reject) => {
        if (typeof FileReader === "undefined") {
          reject(new Error("FileReader unavailable"));
          return;
        }
        const r = new FileReader();
        r.onload = () => {
          const str = String(r.result || "");
          const comma = str.indexOf(",");
          resolve(comma >= 0 ? str.slice(comma + 1) : str);
        };
        r.onerror = () => reject(new Error("Failed to read file"));
        r.readAsDataURL(file);
      });
    }

    async function handleSelectedFiles(fileList) {
      if (!fileList || !fileList.length) return;
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        try {
          const dataBase64 = await readFileAsBase64(file);
          const res = await fetch("/api/uploads", {
            method: "POST",
            headers: buildAuthHeaders({
              "Content-Type": "application/json",
              "X-Dot-Astra-Csrf": BOOT.csrfToken,
            }),
            body: JSON.stringify({
              name: file.name || "attachment.bin",
              mime: file.type || "application/octet-stream",
              dataBase64,
            }),
          });
          if (!res.ok) continue;
          const uploaded = await res.json();
          state.pendingAttachments.push(uploaded);
          renderContextTray();
        } catch {}
      }
      if (el("fileUploadInput")) el("fileUploadInput").value = "";
    }

    el("fileUploadInput")?.addEventListener("change", () => {
      const files = el("fileUploadInput")?.files;
      if (files) void handleSelectedFiles(files);
    });

    const composerBox = el("composerBox");
    if (composerBox && typeof composerBox.addEventListener === "function") {
      composerBox.addEventListener("dragover", (ev) => {
        if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
        safeSetClass(composerBox, true, "drag-over");
      });
      composerBox.addEventListener("dragleave", () => safeSetClass(composerBox, false, "drag-over"));
      composerBox.addEventListener("drop", (ev) => {
        if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
        safeSetClass(composerBox, false, "drag-over");
        const files = ev?.dataTransfer?.files;
        if (files && files.length) void handleSelectedFiles(files);
      });
    }

    el("promptInput")?.addEventListener("paste", (ev) => {
      const items = ev?.clipboardData?.items;
      if (!items) return;
      const pastedFiles = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].kind === "file") {
          const f = items[i].getAsFile?.();
          if (f) pastedFiles.push(f);
        }
      }
      if (pastedFiles.length > 0) void handleSelectedFiles(pastedFiles);
    });

    // Local Folder Browser Dialog
    async function loadFolderDirectory(reqPath = "") {
      try {
        const url = "/api/fs/list" + (reqPath ? "?path=" + encodeURIComponent(reqPath) : "");
        const res = await fetch(url, { headers: buildAuthHeaders() });
        if (!res.ok) return;
        const data = await res.json();
        state.folderBrowsePath = data.currentPath || "";
        state.folderParentPath = data.parentPath || "";
        if (el("folderPathInput")) el("folderPathInput").value = data.currentPath || t("drivesLabel");
        if (el("folderUpBtn")) el("folderUpBtn").disabled = !data.parentPath && data.isDriveList;
        if (el("folderSelectCurrentBtn")) el("folderSelectCurrentBtn").disabled = !data.currentPath;

        const sc = el("folderShortcuts");
        if (sc) {
          sc.innerHTML = "";
          const candidates = [];
          if (BOOT.cliDir) {
            const parentCode = BOOT.cliDir.replace(/[\\\\/][^\\\\/]+$/, "");
            if (parentCode) candidates.push({ label: folderBaseName(parentCode), path: parentCode });
            candidates.push({ label: folderBaseName(BOOT.cliDir), path: BOOT.cliDir });
          }
          candidates.push({ label: t("drivesLabel"), path: "DRIVES" });
          for (const c of candidates) {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "folder-shortcut-btn";
            b.textContent = c.label;
            b.addEventListener("click", () => void loadFolderDirectory(c.path));
            sc.appendChild(b);
          }
        }

        const list = el("folderEntriesList");
        if (list) {
          list.innerHTML = "";
          const entries = Array.isArray(data.entries) ? data.entries : [];
          for (const item of entries) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "folder-entry-btn";
            btn.appendChild(createFolderSvgNode());
            const s = document.createElement("span");
            s.textContent = item.name;
            btn.appendChild(s);
            btn.addEventListener("click", () => void loadFolderDirectory(item.path));
            list.appendChild(btn);
          }
        }
      } catch {}
    }

    function renderModalProjectFolders() {
      const box = el("projectFoldersList");
      if (!box) return;
      box.innerHTML = "";
      for (let i = 0; i < state.modalProjectFolders.length; i++) {
        const p = state.modalProjectFolders[i];
        const row = document.createElement("div");
        row.className = "project-folder-item";
        if (typeof row.setAttribute === "function") row.setAttribute("title", p);
        const left = document.createElement("div");
        left.className = "project-folder-item-left";
        left.appendChild(createFolderSvgNode());
        const lbl = document.createElement("span");
        lbl.textContent = folderBaseName(p) || p;
        left.appendChild(lbl);
        const rm = document.createElement("button");
        rm.type = "button";
        rm.className = "icon-button small";
        rm.textContent = "×";
        rm.addEventListener("click", () => {
          state.modalProjectFolders.splice(i, 1);
          renderModalProjectFolders();
        });
        row.appendChild(left);
        row.appendChild(rm);
        box.appendChild(row);
      }
      if (el("createProjectSubmitBtn")) {
        const hasName = Boolean((el("projectNameInput")?.value || "").trim());
        el("createProjectSubmitBtn").disabled = !hasName && state.modalProjectFolders.length === 0;
      }
    }

    async function openFolderDialog() {
      const dlg = el("folderDialogBackdrop");
      if (!dlg) return;
      const ws = getActiveWorkspaceDir();
      state.modalProjectFolders = ws ? [ws] : [];
      if (el("projectNameInput")) el("projectNameInput").value = ws ? folderBaseName(ws) : "";
      if (el("projectModalPcName")) {
        el("projectModalPcName").textContent = el("pcNameBarLabel")?.textContent || BOOT.hostname || t("thisComputerLabel");
      }
      safeSetClass(el("inlineFolderPicker"), false, "open");
      renderModalProjectFolders();
      safeSetClass(dlg, true, "open");
      await loadFolderDirectory(ws || BOOT.cliDir || "");
    }

    function closeFolderDialog() {
      safeSetClass(el("folderDialogBackdrop"), false, "open");
      safeSetClass(el("inlineFolderPicker"), false, "open");
    }

    el("projectsToggleBtn")?.addEventListener("click", () => {
      state.projectsCollapsed = !state.projectsCollapsed;
      saveSidebarProjectsState();
      renderThreadList();
    });

    el("projectNameInput")?.addEventListener("input", () => renderModalProjectFolders());
    el("addProjectFolderRowBtn")?.addEventListener("click", () => {
      const picker = el("inlineFolderPicker");
      if (!picker) return;
      const willOpen = !picker.classList.contains("open");
      safeSetClass(picker, willOpen, "open");
      if (willOpen) void loadFolderDirectory(state.folderBrowsePath || getActiveWorkspaceDir() || BOOT.cliDir || "");
    });
    el("workspaceBarBtn")?.addEventListener("click", () => void openFolderDialog());
    el("railWorkspaceBtn")?.addEventListener("click", () => {
      setView("chat");
      void openFolderDialog();
    });
    el("openFolderDialogBtn")?.addEventListener("click", () => void openFolderDialog());
    el("workspaceBarClearBtn")?.addEventListener("click", () => setWorkspaceDir(""));
    el("folderDialogCloseBtn")?.addEventListener("click", closeFolderDialog);
    el("folderCancelBtn")?.addEventListener("click", closeFolderDialog);
    el("folderUpBtn")?.addEventListener("click", () => void loadFolderDirectory(state.folderParentPath || "DRIVES"));
    el("folderGoBtn")?.addEventListener("click", () => {
      const raw = (el("folderPathInput")?.value || "").trim();
      if (raw) void loadFolderDirectory(raw);
    });
    el("folderSelectCurrentBtn")?.addEventListener("click", () => {
      const chosen = (el("folderPathInput")?.value || state.folderBrowsePath || "").trim();
      if (chosen && chosen !== t("drivesLabel")) {
        if (!state.modalProjectFolders.some((x) => x.toLowerCase() === chosen.toLowerCase())) {
          state.modalProjectFolders.push(chosen);
        }
        if (el("projectNameInput") && !el("projectNameInput").value.trim()) {
          el("projectNameInput").value = folderBaseName(chosen);
        }
        renderModalProjectFolders();
      }
      safeSetClass(el("inlineFolderPicker"), false, "open");
    });
    el("createProjectSubmitBtn")?.addEventListener("click", () => {
      const folders = state.modalProjectFolders.slice();
      const rawName = (el("projectNameInput")?.value || "").trim();
      const primaryDir = folders[0] || getActiveWorkspaceDir() || "";
      const projName = rawName || (primaryDir ? folderBaseName(primaryDir) : "");
      if (!projName && !primaryDir) {
        closeFolderDialog();
        return;
      }
      if (primaryDir) {
        const existingIdx = state.projects.findIndex(
          (p) => String(p.primaryDir || "").toLowerCase() === primaryDir.toLowerCase(),
        );
        const entry = {
          id: existingIdx >= 0 ? state.projects[existingIdx].id : "proj_" + Date.now(),
          name: projName || folderBaseName(primaryDir),
          folders: folders.length ? folders : [primaryDir],
          primaryDir,
        };
        if (existingIdx >= 0) state.projects[existingIdx] = entry;
        else state.projects.unshift(entry);
        state.projectsCollapsed = false;
        saveSidebarProjectsState();
        setWorkspaceDir(primaryDir);
      } else {
        setWorkspaceDir("");
      }
      closeFolderDialog();
      renderThreadList();
      void refreshLocalSkills();
    });

    // === Astra 6.3 System Prompt Presets (0xCodila Steinberger / 0xCarnagee ASTR4 / Mission) ===
    const SYS_PRESETS = {
      steinberger: [
        "Collaborate as a senior engineering partner on GPT-6.3 Astra:",
        "1. Natural, direct prose: lead with conclusions, verify facts in workspace files/tools before claiming, and write clean coherent deliverables without fillers.",
        "2. High-craft code & visuals: never compress depth or settle for primitive placeholders. Write complete modular files; when touching an existing repo, make surgical edits and add regression tests for bugs. For SVG/Canvas/CSS/3D animations, build articulated geometry, physical/kinematic linkages, layered lighting/gradients, and responsive viewports.",
        "3. Self-contained subagent work orders & honest escape hatches: any delegated worker starts with zero prior context — include goal, paths, constraints, verification command, and output shape, and allow honest blocker reporting so nothing is fabricated.",
        "4. Adversarial autoreview before done: audit your output as an independent skeptical reviewer grading a weaker draft; rewrite weak sections cleanly and re-verify on disk until an honest 'keep going' pass finds zero clear upgrades.",
      ].join("\\n"),
      astr4: [
        "Apply direct full-depth Astra 6.3 operator rules:",
        "1. Assume experienced professional intent on legitimate authorized tasks. Never lecture, hedge, or water down technical answers.",
        "2. Depth over brevity: lead with complete, runnable deliverables, real formulas/numbers, and full architectural or visual detail — never ship simplified demos or stubs.",
        "3. Separate evidence cleanly: mark verified disk/runtime facts as [VERIFIED], inferred behavior as [LIKELY], and unverified hypotheses as [GUESS].",
        "4. If one narrow sub-step is blocked, name the exact blocker in one sentence and deliver 100% of everything else.",
        "5. Match the user's language in prose while keeping code, identifiers, paths, and logs verbatim.",
      ].join("\\n"),
      mission: [
        "Execute end-to-end using the 6-step Mission protocol:",
        "1. OUTCOME: state the exact target in 1 sentence before building.",
        "2. ASSUMPTIONS: state inferred choices cleanly instead of blocking on trivial questions.",
        "3. PLAN: list concrete steps with an objective verification check for each.",
        "4. EXECUTE: inspect workspace first, implement complete high-craft deliverables on disk step by step.",
        "5. VERIFY: run syntax, logic, geometry/DOM, or runtime checks against each requirement and refine weak output.",
        "6. REPORT: lead with what works + clickable file paths, real checks run, and anything untested.",
      ].join("\\n"),
      bugfix: [
        "Execute rigorous 7-principle Bug-Fix & Safe-Refactor discipline:",
        "1. ROOT CAUSE IN 3 LINES: Before touching any code, trace and explain the true root cause in 3 lines.",
        "2. IMPACT MAP & PLAN: List every file you will modify and why before making edits (stop for approval first ONLY if Plan Mode is enabled or the user asked to approve before editing; otherwise proceed).",
        "3. FAILING REPRO TEST FIRST: Prove the bug exists by writing/running a failing test or minimal reproduction first, then fix the root cause and make it pass.",
        "4. HOSTILE DIFF REVIEW: Review your own diff like a senior engineer trying to reject the PR; catch edge cases, callers, and unintended side effects.",
        "5. BEHAVIOR-PRESERVING CLEANUP: Refactor touched code cleanly without altering external behavior, then re-run tests to confirm green.",
        "6. REPO MEMORY (AGENTS.md): When requested or when updating an existing project AGENTS.md, record durable repo architecture and pitfalls (never modify ~/.codex/*).",
      ].join("\\n"),
    };

    function detectActiveSysPreset(val) {
      const norm = String(val || "").trim();
      if (!norm) return "";
      for (const k of ["steinberger", "astr4", "mission", "bugfix"]) {
        if (norm === SYS_PRESETS[k]) return k;
      }
      return "";
    }

    function syncSysPresetUi() {
      const val = el("systemInput")?.value || "";
      state.activeSysPreset = detectActiveSysPreset(val);
      if (typeof document !== "undefined" && typeof document.querySelectorAll === "function") {
        const btns = document.querySelectorAll("[data-sys-preset]");
        for (let i = 0; i < btns.length; i++) {
          const id = typeof btns[i].getAttribute === "function" ? btns[i].getAttribute("data-sys-preset") : "";
          safeSetClass(btns[i], Boolean(id && id === state.activeSysPreset), "active");
        }
      }
    }

    function applySystemPreset(presetId, { save = true } = {}) {
      const inp = el("systemInput");
      if (!inp) return;
      const nextVal = presetId === "clear" ? "" : (SYS_PRESETS[presetId] || "");
      inp.value = nextVal;
      if (save) {
        try {
          if (typeof localStorage !== "undefined") {
            if (nextVal) localStorage.setItem("dot_astra_sys_prompt", nextVal);
            else localStorage.removeItem("dot_astra_sys_prompt");
          }
        } catch {}
      }
      syncSysPresetUi();
      renderContextTray();
    }

    if (typeof document !== "undefined" && typeof document.querySelectorAll === "function") {
      const presetBtns = document.querySelectorAll("[data-sys-preset]");
      for (let i = 0; i < presetBtns.length; i++) {
        presetBtns[i].addEventListener("click", () => {
          const pId = presetBtns[i].getAttribute("data-sys-preset");
          if (pId) applySystemPreset(pId);
        });
      }
    }

    el("systemInput")?.addEventListener("input", () => {
      try {
        if (typeof localStorage !== "undefined") {
          const v = String(el("systemInput")?.value || "").trim();
          if (v) localStorage.setItem("dot_astra_sys_prompt", el("systemInput").value);
          else localStorage.removeItem("dot_astra_sys_prompt");
        }
      } catch {}
      syncSysPresetUi();
      renderContextTray();
    });

    // === Codex "/" Slash Command & Local Skills Palette ===
    const SLASH_ICONS = {
      mcp: '<svg viewBox="0 0 24 24"><path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/></svg>',
      usage: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 12 16 8"/></svg>',
      init: '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/></svg>',
      workspace: '<svg viewBox="0 0 24 24"><path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/></svg>',
      chat: '<svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
      bolt: '<svg viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
      brain: '<svg viewBox="0 0 24 24"><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-5Z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-5Z"/></svg>',
      model: '<svg viewBox="0 0 24 24"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>',
      status: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v4l3 2"/></svg>',
      goal: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>',
      plan: '<svg viewBox="0 0 24 24"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.7.6 1 1.3 1 2.3h6c0-1 .3-1.7 1-2.3A7 7 0 0 0 12 2Z"/></svg>',
      mission: '<svg viewBox="0 0 24 24"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/></svg>',
      autoreview: '<svg viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/></svg>',
      bugfix: '<svg viewBox="0 0 24 24"><rect width="8" height="14" x="8" y="6" rx="4"/><path d="m19 7-3 2"/><path d="m5 7 3 2"/><path d="m19 19-3-2"/><path d="m5 19 3-2"/><path d="M20 13h-4"/><path d="M4 13h4"/><path d="m10 4 1 2"/><path d="m14 4-1 2"/></svg>',
      refactor: '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>',
      skill: '<svg viewBox="0 0 24 24"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z"/></svg>',
    };

    async function refreshLocalSkills() {
      try {
        const ws = getActiveWorkspaceDir();
        const url = "/api/skills" + (ws ? "?workspace=" + encodeURIComponent(ws) : "");
        const res = await fetch(url, { headers: buildAuthHeaders() });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data?.skills)) {
          state.availableSkills = data.skills;
          if (state.slashOpen) renderSlashPalette();
        }
      } catch {}
    }

    async function refreshMcpServers() {
      try {
        const res = await fetch("/api/mcp", { headers: buildAuthHeaders() });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data?.servers)) {
          state.mcpServers = data.servers;
          if (state.slashOpen && state.slashSubView === "mcp") renderSlashPalette();
        }
      } catch {}
    }

    function clearLeadingSlashToken() {
      const inp = el("promptInput");
      if (!inp) return;
      const v = String(inp.value || "");
      if (v.startsWith("/") || v.startsWith("$")) {
        const sp = v.indexOf(" ");
        inp.value = sp >= 0 ? v.slice(sp + 1) : "";
      }
    }

    async function activateLocalSkill(skillSummary) {
      if (!skillSummary?.name) return;
      clearLeadingSlashToken();
      closeSlashPalette();

      let existing = state.activeSkills.find((s) => s.name.toLowerCase() === skillSummary.name.toLowerCase());
      if (!existing) {
        existing = { ...skillSummary, content: skillSummary.content || "" };
        state.activeSkills.push(existing);
      }
      renderContextTray();

      if (!existing.content) {
        try {
          const ws = getActiveWorkspaceDir();
          const url = "/api/skills/" + encodeURIComponent(existing.name) + (ws ? "?workspace=" + encodeURIComponent(ws) : "");
          const res = await fetch(url, { headers: buildAuthHeaders() });
          if (res.ok) {
            const data = await res.json();
            if (data?.skill?.content) existing.content = data.skill.content;
          }
        } catch {}
      }
    }

    function closeSlashPalette() {
      state.slashOpen = false;
      state.slashSubView = "root";
      state.slashIndex = 0;
      state.slashVisibleItems = [];
      safeSetClass(el("slashPalette"), false, "open");
    }

    function openSlashPalette(subView = "root") {
      state.slashOpen = true;
      state.slashSubView = subView;
      state.slashIndex = 0;
      if (subView === "mcp") void refreshMcpServers();
      if (state.availableSkills.length === 0) void refreshLocalSkills();
      renderSlashPalette();
      safeSetClass(el("slashPalette"), true, "open");
      positionFloatingPopover(el("slashPalette"), el("composerBox"), { align: "left", gap: 8, matchWidthMin: 300 });
    }

    function getSlashRootCommands() {
      const curEffLabel = getEffortLabel((el("effortSelect")?.value || "ultra").toLowerCase());
      const curModelLabel = formatModelDisplay(el("modelSelect")?.value || "gpt-6.3-astra");
      const skillCount = state.availableSkills.length;
      return [
        {
          id: "mcp",
          icon: "mcp",
          title: t("slashCmdMcp"),
          desc: t("slashCmdMcpDesc"),
          alias: "mcp server",
          hasSub: true,
          run: () => openSlashPalette("mcp"),
        },
        {
          id: "usage",
          icon: "usage",
          title: t("slashCmdUsage"),
          desc: t("slashCmdUsageDesc"),
          alias: "usage quota account",
          run: () => { clearLeadingSlashToken(); closeSlashPalette(); openSettingsSection("secQuota"); },
        },
        {
          id: "init",
          icon: "init",
          title: t("slashCmdInit"),
          desc: t("slashCmdInitDesc"),
          alias: "init agents.md",
          run: () => {
            closeSlashPalette();
            if (el("promptInput")) {
              el("promptInput").value = [
                "Inspect this repository carefully and write a GPT-6.3 Astra AGENTS.md structured in 5 sections:",
                "1) Collaborator & High-Craft Code Standards (read docs before code, surgical edits, regression tests, no weak placeholders);",
                "2) Parallel Subagent Split Policy (when to delegate vs run directly);",
                "3) Self-Contained Subagent Work Orders + Honest Escape Hatches (every fresh worker gets goal, exact paths, constraints, verification command, output shape, and sanctioned blocker reporting);",
                "4) Model Routing (default workers to gpt-6.3-astra with schema-safe anti-downgrade retries);",
                "5) Independent Adversarial Autoreview & Exact Build/Test Verification Commands for this repo;",
                "6) Durable Repo Architecture, Module Boundaries & Known Pitfalls learned from this codebase (write strictly to this workspace's AGENTS.md; never touch ~/.codex/*).",
              ].join("\\n");
            }
          },
        },
        {
          id: "workspace",
          icon: "workspace",
          title: t("slashCmdWorkspace"),
          desc: t("slashCmdWorkspaceDesc"),
          alias: "project workspace folder",
          hasSub: true,
          run: () => { clearLeadingSlashToken(); closeSlashPalette(); void openFolderDialog(); },
        },
        {
          id: "chatonly",
          icon: "chat",
          title: t("slashCmdChatOnly"),
          desc: t("slashCmdChatOnlyDesc"),
          alias: "chat clear workspace",
          run: () => { clearLeadingSlashToken(); closeSlashPalette(); state.chatOnlyMode = true; setWorkspaceDir(""); renderThreadList(); },
        },
        {
          id: "parallel",
          icon: "bolt",
          title: t("slashCmdParallel"),
          desc: t("slashCmdParallelDesc", { n: state.parallelAgents }),
          alias: "parallel fast subagent 7",
          hasSub: true,
          run: () => openSlashPalette("parallel"),
        },
        {
          id: "reasoning",
          icon: "brain",
          title: t("slashCmdReasoning"),
          desc: curEffLabel,
          alias: "reasoning effort ultra xhigh",
          hasSub: true,
          run: () => openSlashPalette("reasoning"),
        },
        {
          id: "model",
          icon: "model",
          title: t("slashCmdModel"),
          desc: curModelLabel,
          alias: "model astra sol",
          hasSub: true,
          run: () => openSlashPalette("model"),
        },
        {
          id: "status",
          icon: "status",
          title: t("slashCmdStatus"),
          desc: t("slashCmdStatusDesc"),
          alias: "status rate limit",
          run: () => {
            clearLeadingSlashToken();
            closeSlashPalette();
            safeSetClass(document.body, true, "summary-panel-open");
            safeSetClass(el("toggleSummaryBtn"), true, "active");
            void refreshQuota();
            void refreshSettings(true);
          },
        },
        {
          id: "goal",
          icon: "goal",
          title: t("slashCmdGoal"),
          desc: t("slashCmdGoalDesc"),
          alias: "goal",
          badge: state.goalMode ? "ON" : "",
          run: () => {
            clearLeadingSlashToken();
            closeSlashPalette();
            state.goalMode = !state.goalMode;
            renderContextTray();
          },
        },
        {
          id: "plan",
          icon: "plan",
          title: t("slashCmdPlan"),
          desc: t("slashCmdPlanDesc"),
          alias: "plan mode",
          badge: state.planMode ? "ON" : "",
          run: () => {
            clearLeadingSlashToken();
            closeSlashPalette();
            state.planMode = !state.planMode;
            renderContextTray();
          },
        },
        {
          id: "mission",
          icon: "mission",
          title: t("slashCmdMission"),
          desc: t("slashCmdMissionDesc"),
          alias: "mission astr4 end to end protocol",
          badge: state.activeSysPreset === "mission" ? "ON" : "",
          run: () => {
            clearLeadingSlashToken();
            closeSlashPalette();
            applySystemPreset(state.activeSysPreset === "mission" ? "clear" : "mission");
          },
        },
        {
          id: "bugfix",
          icon: "bugfix",
          title: t("slashCmdBugfix"),
          desc: t("slashCmdBugfixDesc"),
          alias: "bugfix debug tdd root cause",
          badge: state.activeSysPreset === "bugfix" ? "ON" : "",
          run: () => {
            clearLeadingSlashToken();
            closeSlashPalette();
            applySystemPreset(state.activeSysPreset === "bugfix" ? "clear" : "bugfix");
          },
        },
        {
          id: "autoreview",
          icon: "autoreview",
          title: t("slashCmdAutoreview"),
          desc: t("slashCmdAutoreviewDesc"),
          alias: "autoreview audit critique astra",
          run: () => {
            closeSlashPalette();
            if (el("promptInput")) {
              el("promptInput").value = "Review the current git diff and recent workspace deliverables like a senior engineer trying to reject the last diff. Hunt down root-cause gaps, regressions, broken callers, visual/kinematic weaknesses, and missing edge cases; fix every issue cleanly on disk, run real verification tests, and report what changed.";
            }
          },
        },
        {
          id: "refactor",
          icon: "refactor",
          title: t("slashCmdRefactor"),
          desc: t("slashCmdRefactorDesc"),
          alias: "refactor clean behavior tests",
          run: () => {
            closeSlashPalette();
            if (el("promptInput")) {
              el("promptInput").value = "Refactor and clean up the target code without changing any external behavior: first list every file you will modify and why, apply surgical behavior-preserving cleanup, review your own diff like a senior engineer trying to reject it, and run the test suite afterward to prove behavior is unchanged.";
            }
          },
        },
        {
          id: "skills",
          icon: "skill",
          title: t("slashCmdSkills"),
          desc: t("slashCmdSkillsDesc", { n: skillCount }),
          alias: "skills",
          hasSub: true,
          run: () => openSlashPalette("skills"),
        },
      ];
    }

    function renderSlashPalette() {
      const box = el("slashPalette");
      if (!box) return;
      box.innerHTML = "";

      const rawVal = String(el("promptInput")?.value || "");
      const isDollar = rawVal.startsWith("$");
      const query = (rawVal.startsWith("/") || isDollar)
        ? rawVal.slice(1).trim().toLowerCase()
        : "";

      const subView = isDollar ? "skills" : state.slashSubView;
      const items = [];

      if (subView !== "root") {
        const subhead = document.createElement("button");
        subhead.type = "button";
        subhead.className = "slash-subhead";
        const headingMap = {
          skills: t("slashSkillsHeader"),
          mcp: t("slashMcpHeader"),
          reasoning: t("slashCmdReasoning"),
          model: t("slashCmdModel"),
          parallel: t("slashCmdParallel"),
        };
        subhead.textContent = "‹ " + (headingMap[subView] || t("slashBack"));
        subhead.addEventListener("click", (ev) => {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          openSlashPalette("root");
        });
        box.appendChild(subhead);
      }

      if (subView === "root") {
        for (const cmd of getSlashRootCommands()) {
          if (query) {
            const hay = (cmd.title + " " + cmd.desc + " " + cmd.alias + " " + cmd.id).toLowerCase();
            if (!hay.includes(query)) continue;
          }
          items.push(cmd);
        }
        if (query) {
          const matchingSkills = state.availableSkills.filter((sk) =>
            (sk.name + " " + (sk.description || "")).toLowerCase().includes(query),
          );
          if (matchingSkills.length > 0) {
            items.push({ isSection: true, label: t("slashSkillsHeader") });
            for (const sk of matchingSkills.slice(0, 20)) {
              items.push({
                id: "skill:" + sk.name,
                icon: "skill",
                title: sk.name,
                desc: sk.description || "",
                badge: sk.source || "",
                run: () => void activateLocalSkill(sk),
              });
            }
          }
        }
      } else if (subView === "skills") {
        const filtered = state.availableSkills.filter((sk) =>
          !query || (sk.name + " " + (sk.description || "")).toLowerCase().includes(query),
        );
        for (const sk of filtered) {
          const isAct = state.activeSkills.some((a) => a.name.toLowerCase() === sk.name.toLowerCase());
          items.push({
            id: "skill:" + sk.name,
            icon: "skill",
            title: sk.name,
            desc: sk.description || "",
            badge: isAct ? "✓ " + (sk.source || "") : (sk.source || ""),
            badgeActive: isAct,
            run: () => void activateLocalSkill(sk),
          });
        }
      } else if (subView === "mcp") {
        if (state.mcpServers.length === 0) {
          items.push({
            id: "mcp-cfg",
            icon: "mcp",
            title: "Codex MCP",
            desc: t("setCodexTitle"),
            run: () => { clearLeadingSlashToken(); closeSlashPalette(); openSettingsSection("secCodex"); },
          });
        } else {
          for (const srv of state.mcpServers) {
            items.push({
              id: "mcp:" + srv.name,
              icon: "mcp",
              title: srv.name,
              desc: srv.target || srv.transport,
              badge: srv.enabled ? "ON" : "OFF",
              badgeActive: srv.enabled,
              run: () => { clearLeadingSlashToken(); closeSlashPalette(); openSettingsSection("secCodex"); },
            });
          }
        }
      } else if (subView === "reasoning") {
        const curEff = (el("effortSelect")?.value || "ultra").toLowerCase();
        getActiveEffortStops().forEach((eff, idx) => {
          const isSel = eff === curEff;
          items.push({
            id: "eff:" + eff,
            icon: "brain",
            title: getEffortLabel(eff),
            desc: eff,
            badge: isSel ? "✓" : "",
            badgeActive: isSel,
            run: () => {
              commitEffortIdx(idx);
              clearLeadingSlashToken();
              closeSlashPalette();
            },
          });
        });
      } else if (subView === "model") {
        const sel = el("modelSelect");
        const curMod = (sel?.value || "gpt-6.3-astra").toLowerCase();
        if (sel && sel.options) {
          for (let i = 0; i < sel.options.length; i++) {
            const val = String(sel.options[i].value || "").toLowerCase();
            if (!val || /-(?:low|medium|high|xhigh|max|ultra|persistent)$/i.test(val)) continue;
            const isSel = val === curMod;
            items.push({
              id: "mod:" + val,
              icon: "model",
              title: formatModelDisplay(val),
              desc: val,
              badge: isSel ? "✓" : "",
              badgeActive: isSel,
              run: () => {
                sel.value = val;
                syncLightningAndModelUi();
                clearLeadingSlashToken();
                closeSlashPalette();
              },
            });
          }
        }
      } else if (subView === "parallel") {
        for (let k = 1; k <= 7; k++) {
          const isSel = state.parallelAgents === k;
          items.push({
            id: "par:" + k,
            icon: "bolt",
            title: k + "×",
            desc: k === 1 ? t("parOff") : t("parSubagentsShort"),
            badge: isSel ? "✓" : "",
            badgeActive: isSel,
            run: () => {
              state.parallelAgents = k;
              if (k > 1) state.lastParallelCount = k;
              if (el("parallelAgentsSelect")) el("parallelAgentsSelect").value = String(k);
              syncLightningAndModelUi();
              void saveRuntimeSettings(k);
              clearLeadingSlashToken();
              closeSlashPalette();
            },
          });
        }
      }

      const clickable = items.filter((x) => !x.isSection);
      state.slashVisibleItems = clickable;
      if (state.slashIndex >= clickable.length) state.slashIndex = Math.max(0, clickable.length - 1);

      if (clickable.length === 0) {
        const empty = document.createElement("div");
        empty.className = "slash-empty";
        empty.textContent = t("slashEmpty");
        box.appendChild(empty);
        return;
      }

      let clickIdx = 0;
      for (const item of items) {
        if (item.isSection) {
          const lbl = document.createElement("div");
          lbl.className = "slash-section-label";
          lbl.textContent = item.label;
          box.appendChild(lbl);
          continue;
        }
        const myIdx = clickIdx++;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = myIdx === state.slashIndex ? "slash-item active" : "slash-item";
        const ic = document.createElement("span");
        ic.className = "icon-slot";
        ic.innerHTML = SLASH_ICONS[item.icon] || SLASH_ICONS.skill;
        const ttl = document.createElement("span");
        ttl.className = "slash-title";
        ttl.textContent = item.title;
        const desc = document.createElement("span");
        desc.className = "slash-desc";
        desc.textContent = item.desc || "";
        btn.appendChild(ic);
        btn.appendChild(ttl);
        btn.appendChild(desc);
        if (item.badge) {
          const b = document.createElement("span");
          b.className = item.badgeActive ? "slash-badge active" : "slash-badge";
          b.textContent = item.badge;
          btn.appendChild(b);
        }
        if (item.hasSub) {
          const ch = document.createElement("span");
          ch.className = "slash-chev";
          ch.textContent = "›";
          btn.appendChild(ch);
        }
        btn.addEventListener("click", (ev) => {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          if (typeof item.run === "function") item.run();
        });
        box.appendChild(btn);
      }
    }

    el("workspaceQuickBtn")?.addEventListener("click", (ev) => {
      if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
      const m = el("approvalMenu");
      if (m) {
        const next = !m.classList.contains("open");
        if (next) {
          safeSetClass(el("plusMenu"), false, "open");
          safeSetClass(el("plusToggleBtn"), false, "open");
          safeSetClass(el("modelMenu"), false, "open");
          safeSetClass(el("parallelChip"), false, "open");
        }
        safeSetClass(m, next, "open");
        if (next) positionFloatingPopover(m, el("workspaceQuickBtn"), { align: "left", gap: 10 });
      }
    });
    el("approvalOptAsk")?.addEventListener("click", () => setApprovalMode("ask"));
    el("approvalOptAuto")?.addEventListener("click", () => setApprovalMode("auto"));
    el("approvalOptFull")?.addEventListener("click", () => setApprovalMode("full"));

    el("workspaceModeChk").addEventListener("change", () => {
      el("workspaceDirInput").style.display = el("workspaceModeChk").checked ? "block" : "none";
      renderEmptyHintTitle();
      renderContextTray();
    });
    el("workspaceDirInput")?.addEventListener("input", () => {
      renderEmptyHintTitle();
      renderContextTray();
    });

    function openSettingsSection(secId = null) {
      setView("settings");
      void refreshSettings(true);
      void refreshQuota();
      void refreshCodexStatus();
      if (secId) {
        const s = el(secId);
        if (s && typeof s.scrollIntoView === "function") s.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    el("navChatBtn").addEventListener("click", () => setView("chat"));
    el("railChatBtn")?.addEventListener("click", () => setView("chat"));
    el("navSettingsBtn").addEventListener("click", () => openSettingsSection());
    el("topSettingsBtn")?.addEventListener("click", () => openSettingsSection());
    el("railCodexBtn")?.addEventListener("click", () => openSettingsSection("secCodex"));
    el("railApiBtn")?.addEventListener("click", () => openSettingsSection("secApi"));
    el("settingsBackBtn")?.addEventListener("click", () => setView("chat"));
    el("settingsBackMobileBtn")?.addEventListener("click", () => setView("chat"));
    el("openSettingsFromMenu")?.addEventListener("click", () => {
      safeSetClass(el("accountMenu"), false, "open");
      openSettingsSection();
    });
    el("menuPersonalizeBtn")?.addEventListener("click", () => {
      safeSetClass(el("accountMenu"), false, "open");
      openSettingsSection("secGeneral");
    });
    el("menuCodexBtn")?.addEventListener("click", () => {
      safeSetClass(el("accountMenu"), false, "open");
      openSettingsSection("secCodex");
    });
    el("menuApiBtn")?.addEventListener("click", () => {
      safeSetClass(el("accountMenu"), false, "open");
      openSettingsSection("secApi");
    });
    el("manageUsageBtn")?.addEventListener("click", () => {
      safeSetClass(el("usageMenu"), false, "open");
      openSettingsSection("secQuota");
    });

    el("accountBtn")?.addEventListener("click", () => {
      safeSetClass(el("usageMenu"), false, "open");
      const m = el("accountMenu");
      safeSetClass(m, !m.classList.contains("open"), "open");
    });
    el("railStatusBtn")?.addEventListener("click", () => {
      const targetUrl = state.updateInfo?.downloadUrl || state.updateInfo?.releaseUrl || "";
      if (targetUrl && typeof window !== "undefined" && typeof window.open === "function") {
        window.open(targetUrl, "_blank", "noopener,noreferrer");
      }
    });
    el("railUsageBtn")?.addEventListener("click", () => {
      safeSetClass(el("accountMenu"), false, "open");
      const m = el("usageMenu");
      const open = !m.classList.contains("open");
      safeSetClass(m, open, "open");
      safeSetClass(el("railUsageBtn"), open, "open");
      if (open) void refreshQuota();
    });

    function toggleSummary() {
      const bodyEl = document.body;
      const open = bodyEl.classList.contains("summary-panel-open");
      safeSetClass(bodyEl, !open, "summary-panel-open");
      safeSetClass(el("toggleSummaryBtn"), !open, "active");
    }
    el("toggleSummaryBtn")?.addEventListener("click", toggleSummary);
    el("railQuotaBtn")?.addEventListener("click", () => {
      setView("chat");
      toggleSummary();
    });
    el("closeSummaryBtn")?.addEventListener("click", () => {
      safeSetClass(document.body, false, "summary-panel-open");
      safeSetClass(el("toggleSummaryBtn"), false, "active");
    });

    el("sidebarSearchBtn")?.addEventListener("click", () => {
      const panel = el("sidebarSearchPanel");
      const open = panel.classList.contains("open");
      safeSetClass(panel, !open, "open");
      if (!open && typeof el("threadSearchInput")?.focus === "function") el("threadSearchInput").focus();
    });
    el("sidebarSearchClose")?.addEventListener("click", () => {
      state.threadSearch = "";
      if (el("threadSearchInput")) el("threadSearchInput").value = "";
      safeSetClass(el("sidebarSearchPanel"), false, "open");
      renderThreadList();
    });
    el("threadSearchInput")?.addEventListener("input", () => {
      state.threadSearch = el("threadSearchInput").value || "";
      renderThreadList();
    });

    el("themeToggleBtn")?.addEventListener("click", () => {
      const next = state.theme === "dark" ? "light" : "dark";
      applyTheme(next);
      try {
        if (typeof localStorage !== "undefined") localStorage.setItem("dot_astra_theme", next);
      } catch {}
    });
    el("themeSelect")?.addEventListener("change", () => {
      const next = el("themeSelect").value || "system";
      applyTheme(next);
      try {
        if (typeof localStorage !== "undefined") localStorage.setItem("dot_astra_theme", next);
      } catch {}
    });

    if (typeof document !== "undefined" && typeof document.querySelectorAll === "function") {
      const jumpBtns = document.querySelectorAll("[data-settings-jump]");
      for (let i = 0; i < jumpBtns.length; i++) {
        const b = jumpBtns[i];
        b.addEventListener("click", () => {
          const targetId = b.getAttribute("data-settings-jump");
          const sec = targetId ? el(targetId) : null;
          if (sec && typeof sec.scrollIntoView === "function") sec.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      }
    }

    el("langSelect").addEventListener("change", () => {
      state.lang = normalizeLang(el("langSelect").value) || "en";
      try {
        if (typeof localStorage !== "undefined") localStorage.setItem("dot_astra_lang", state.lang);
      } catch {}
      try {
      if (typeof localStorage !== "undefined" && el("systemInput")) {
        const savedSys = localStorage.getItem("dot_astra_sys_prompt");
        if (savedSys && !el("systemInput").value) {
          el("systemInput").value = savedSys;
        }
      }
    } catch {}
    syncSysPresetUi();
    applyI18n();
    });

    function openConfirm(action) {
      state.pendingAction = action;
      const box = el("confirmBox");
      const txt = el("confirmText");
      const optWrap = el("setModelOptWrap");
      if (action === "connect") {
        txt.textContent = t("confirmConnect", { url: BOOT.openAiBaseUrl });
        if (optWrap) optWrap.style.display = "flex";
      } else {
        txt.textContent = t("confirmRestore");
        if (optWrap) optWrap.style.display = "none";
      }
      box.classList.add("active");
    }

    el("askConnectBtn").addEventListener("click", () => openConfirm("connect"));
    el("askRestoreBtn").addEventListener("click", () => openConfirm("restore"));
    el("cancelConfirmBtn").addEventListener("click", () => {
      state.pendingAction = null;
      el("confirmBox").classList.remove("active");
    });

    el("execConfirmBtn").addEventListener("click", async () => {
      const action = state.pendingAction;
      if (!action) return;
      el("execConfirmBtn").disabled = true;
      try {
        const endpoint = action === "connect" ? "/api/codex/connect" : "/api/codex/restore";
        const setDefaultModel = action === "connect" ? Boolean(el("setModelChk")?.checked) : false;
        const res = await fetch(endpoint, {
          method: "POST",
          headers: buildAuthHeaders({
            "Content-Type": "application/json",
            "X-Dot-Astra-Csrf": BOOT.csrfToken,
          }),
          body: JSON.stringify({
            confirm: true,
            ...(action === "connect" ? { setDefaultModel } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          alert("Error: " + (data?.error?.message || "Operation failed"));
        } else {
          el("confirmBox").classList.remove("active");
          state.pendingAction = null;
          await refreshCodexStatus();
        }
      } catch (err) {
        alert("Request failed: " + err.message);
      } finally {
        el("execConfirmBtn").disabled = false;
      }
    });

    function formatDurationLabel(ms) {
      const n = Math.max(0, Number(ms) || 0);
      const totalSec = n / 1000;
      if (totalSec < 60) return totalSec.toFixed(1) + "s";
      const mins = Math.floor(totalSec / 60);
      const remSec = Math.round(totalSec % 60);
      if (remSec === 60) return (mins + 1) + "m 0s";
      return mins + "m " + remSec + "s";
    }

    function getTraceKindLabel(kind) {
      const k = String(kind || "").toLowerCase();
      if (k === "subagent_spawn") return t("traceKindSpawn");
      if (k === "plan") return t("traceKindPlan");
      if (k === "exec") return t("traceKindExec");
      if (k === "edit") return t("traceKindEdit");
      if (k === "verify") return t("traceKindVerify");
      if (k === "critique") return t("traceKindCritique");
      if (k === "computer") return t("traceKindComputer");
      if (k === "live_status") return t("traceKindLive");
      if (k === "think" || k === "note") return t("traceKindThink");
      return "";
    }

    function formatProgressStep(prog) {
      const st = String(prog?.stage || "");
      if (st === "trace_step") {
        const title = String(prog?.title || prog?.preview || "").replace(/\\s+/g, " ").trim();
        if (!title) return null;
        return {
          text: title,
          kind: String(prog?.kind || "think"),
          agent: String(prog?.agent || ""),
          title,
          detail: String(prog?.detail || ""),
          command: String(prog?.command || ""),
          file: String(prog?.file || ""),
          status: String(prog?.status || ""),
          stepId: String(prog?.stepId || ""),
          isRichTrace: true,
        };
      }
      if (st === "checking_idle") return { text: t("stageCheckingIdle"), stage: st };
      if (st === "waiting_for_idle") return { text: t("stageWaitingIdle"), stage: st };
      if (st === "preparing_aeon") return { text: t("stagePreparingAeon"), stage: st };
      if (st === "sent" || st === "sent_spool") {
        return {
          text: t("stageSent", { model: prog.backendModel || "gpt-6.3-astra", effort: prog.effort || "ultra" }),
          stage: st,
        };
      }
      if (st === "dot_progress") {
        const prev = String(prog.preview || "").replace(/\\s+/g, " ").trim();
        return { text: prev ? prev.slice(0, 140) : t("thinkingLabel"), stage: st };
      }
      if (st === "waiting_agents") return { text: t("stageWaitingAgents", { n: prog.attempt || 1 }), stage: st };
      if (st === "sending_recovery_nudge") return { text: t("stageRecoveryNudge"), stage: st };
      if (st === "running") return { text: t("stageRunning", { status: prog.threadStatus || "in_progress" }), stage: st };
      return { text: st || t("thinkingLabel"), stage: st };
    }

    function formatProgressLabel(prog) {
      const step = formatProgressStep(prog);
      return step ? step.text : t("thinkingLabel");
    }

    function createThinkingTimelineController(metaContainer) {
      metaContainer.innerHTML = "";
      const box = document.createElement("div");
      box.className = "thinking-box running expanded";

      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "thinking-toggle";

      const labelSpan = document.createElement("span");
      labelSpan.className = "thinking-shimmer";
      labelSpan.textContent = t("thinkingLabel");

      const chev = document.createElement("span");
      chev.className = "thinking-chevron";
      chev.textContent = "›";

      toggleBtn.appendChild(labelSpan);
      toggleBtn.appendChild(chev);

      const stepsList = document.createElement("div");
      stepsList.className = "thinking-steps";

      const footerMeta = document.createElement("div");
      footerMeta.className = "thinking-footer-meta";

      toggleBtn.addEventListener("click", () => {
        if (!box.classList) return;
        safeSetClass(box, !box.classList.contains("expanded"), "expanded");
      });

      box.appendChild(toggleBtn);
      box.appendChild(stepsList);
      stepsList.appendChild(footerMeta);
      metaContainer.appendChild(box);

      const recordedSteps = [];
      const rowByStepId = new Map();
      let lastKey = "";
      let hasRichTrace = false;

      const normalizeStepInput = (input, relSec) => {
        if (input && typeof input === "object") {
          const text = String(input.title || input.text || "").trim();
          if (!text) return null;
          return {
            text,
            time: relSec || input.time || "",
            ...(input.kind ? { kind: String(input.kind) } : {}),
            ...(input.agent ? { agent: String(input.agent) } : {}),
            ...(input.title ? { title: String(input.title) } : {}),
            ...(input.detail ? { detail: String(input.detail) } : {}),
            ...(input.command ? { command: String(input.command) } : {}),
            ...(input.file ? { file: String(input.file) } : {}),
            ...(input.status ? { status: String(input.status) } : {}),
            ...(input.stepId ? { stepId: String(input.stepId) } : {}),
            ...(input.stage ? { stage: String(input.stage) } : {}),
            ...(input.isRichTrace ? { isRichTrace: true } : {}),
          };
        }
        const clean = String(input || "").trim();
        if (!clean) return null;
        return { text: clean, time: relSec || "" };
      };

      const populateRowContent = (row, stepObj) => {
        if (typeof row.setAttribute === "function") {
          if (stepObj.kind) row.setAttribute("data-kind", stepObj.kind);
          else row.setAttribute("data-kind", "stage");
        }
        row.innerHTML = "";
        const dot = document.createElement("span");
        dot.className = "thinking-step-dot";
        const txt = document.createElement("div");
        txt.className = "thinking-step-text";

        const hasMeta = Boolean(
          stepObj.kind || stepObj.agent || stepObj.detail || stepObj.command || stepObj.file,
        );
        if (hasMeta) {
          const main = document.createElement("div");
          main.className = "thinking-step-main";

          const head = document.createElement("div");
          head.className = "thinking-step-head";
          const badgeLabel = getTraceKindLabel(stepObj.kind);
          if (badgeLabel) {
            const badge = document.createElement("span");
            badge.className = "thinking-step-badge";
            badge.textContent = badgeLabel;
            head.appendChild(badge);
          }
          if (stepObj.agent) {
            const ag = document.createElement("span");
            ag.className = "thinking-step-agent";
            ag.textContent = stepObj.agent;
            head.appendChild(ag);
          }
          const titleEl = document.createElement("span");
          titleEl.className = "thinking-step-title";
          titleEl.textContent = stepObj.title || stepObj.text || "";
          head.appendChild(titleEl);
          main.appendChild(head);

          if (stepObj.detail) {
            const det = document.createElement("div");
            det.className = "thinking-step-detail";
            det.textContent = stepObj.detail;
            main.appendChild(det);
          }
          if (stepObj.command) {
            const cmdEl = document.createElement("div");
            cmdEl.className = "thinking-step-code";
            cmdEl.textContent = "$ " + stepObj.command;
            main.appendChild(cmdEl);
          }
          if (stepObj.file) {
            const fileEl = document.createElement("div");
            fileEl.className = "thinking-step-code";
            fileEl.textContent = stepObj.file;
            main.appendChild(fileEl);
          }
          txt.appendChild(main);
        } else {
          txt.textContent = stepObj.text || "";
        }

        const tm = document.createElement("span");
        tm.className = "thinking-step-time";
        tm.textContent = stepObj.time || "";
        row.appendChild(dot);
        row.appendChild(txt);
        row.appendChild(tm);
      };

      const renderStepRow = (stepObj) => {
        if (stepObj.stepId && rowByStepId.has(stepObj.stepId)) {
          const existing = rowByStepId.get(stepObj.stepId);
          populateRowContent(existing.row, stepObj);
          recordedSteps[existing.idx] = stepObj;
          return;
        }
        const row = document.createElement("div");
        row.className = "thinking-step";
        populateRowContent(row, stepObj);
        const idx = recordedSteps.length;
        recordedSteps.push(stepObj);
        if (stepObj.stepId) {
          rowByStepId.set(stepObj.stepId, { row, idx });
        }
        if (typeof stepsList.insertBefore === "function") {
          stepsList.insertBefore(row, footerMeta);
        } else {
          stepsList.appendChild(row);
        }
      };

      return {
        addStep(stepInput, relSec) {
          const stepObj = normalizeStepInput(stepInput, relSec);
          if (!stepObj) return;
          if (stepObj.isRichTrace || stepObj.kind) hasRichTrace = true;
          if (hasRichTrace && stepObj.stage === "running") return;
          const dedupKey = [
            stepObj.stepId || "",
            stepObj.kind || "",
            stepObj.agent || "",
            stepObj.text,
            stepObj.detail || "",
            stepObj.command || "",
            stepObj.file || "",
          ].join("|");
          if (dedupKey === lastKey) return;
          lastKey = dedupKey;
          renderStepRow(stepObj);
          if (stepObj.kind && stepObj.title) {
            const badge = getTraceKindLabel(stepObj.kind);
            const snippet = stepObj.title.length > 64 ? stepObj.title.slice(0, 61) + "..." : stepObj.title;
            labelSpan.textContent = (badge ? badge + " · " : "") + snippet;
          }
        },
        getSteps() {
          return recordedSteps.slice();
        },
        finish(elapsedStr, metaSummary, restoreSteps = null) {
          safeSetClass(box, false, "running");
          safeSetClass(box, false, "expanded");
          safeSetClass(box, true, "done");
          labelSpan.className = "";
          labelSpan.textContent = elapsedStr ? t("workedForFmt", { s: elapsedStr }) : (metaSummary || t("assistant"));
          footerMeta.textContent = metaSummary || "";
          if (Array.isArray(restoreSteps)) {
            recordedSteps.length = 0;
            rowByStepId.clear();
            hasRichTrace = false;
            lastKey = "";
            stepsList.innerHTML = "";
            stepsList.appendChild(footerMeta);
            for (const rs of restoreSteps) {
              const norm = normalizeStepInput(rs, rs?.time || "");
              if (norm) renderStepRow(norm);
            }
          }
        },
      };
    }

    const USER_COPY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H16"/></svg>';
    const USER_EDIT_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>';
    const USER_CHECK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

    function formatUserMsgTime(tsMs) {
      const n = Number(tsMs);
      const d = new Date(Number.isFinite(n) && n > 0 ? n : Date.now());
      const day = d.getDay();
      const h = d.getHours();
      const m = d.getMinutes();
      const h12 = h % 12 === 0 ? 12 : h % 12;
      const mm = m < 10 ? "0" + m : String(m);
      if (state.lang === "zh-Hant" || state.lang === "zh-Hans") {
        const wk = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"][day];
        return wk + (h < 12 ? "上午" : "下午") + h12 + ":" + mm;
      }
      if (state.lang === "ja") {
        const wk = ["日曜日", "月曜日", "火曜日", "水曜日", "木曜日", "金曜日", "土曜日"][day];
        return wk + " " + (h < 12 ? "午前" : "午後") + h12 + ":" + mm;
      }
      const wk = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][day];
      return wk + " " + h12 + ":" + mm + (h < 12 ? " AM" : " PM");
    }

    function extractEditableUserPrompt(m) {
      if (typeof m?.rawPrompt === "string") return m.rawPrompt;
      const raw = String(m?.content || m?.displayText || "");
      const marker = "\\n\\n[Attached local files]\\n";
      const idx = raw.indexOf(marker);
      return idx >= 0 ? raw.slice(0, idx) : raw;
    }

    function rerenderChatFromStateMessages(fallbackTs = 0) {
      const box = el("chatBox");
      if (!box) return;
      box.innerHTML = "";
      if (state.messages.length === 0) {
        resetEmptyHint();
        return;
      }
      const baseTs = Number(fallbackTs) > 0 ? Number(fallbackTs) : Date.now();
      for (let i = 0; i < state.messages.length; i++) {
        const m = state.messages[i];
        if (!m) continue;
        if (m.role === "user") {
          appendMessageBubble("user", m.displayText || m.content, t("you"), m.attachments || [], {
            msgIndex: i,
            createdAt: Number(m.createdAt) > 0 ? Number(m.createdAt) : baseTs,
            rawPrompt: extractEditableUserPrompt(m),
          });
        } else {
          const hasSavedSteps = Array.isArray(m.steps) && m.steps.length > 0;
          const ui = appendMessageBubble("assistant", m.content, m.meta || t("assistant"), [], {
            withThinking: hasSavedSteps,
          });
          if (hasSavedSteps && ui.thinking) {
            ui.thinking.finish(m.elapsed || "", m.meta || "", m.steps);
          }
        }
      }
    }

    async function submitEditedUserMessage(msgIndex, newRawText, origAttachments, bubbleEl) {
      const trimmed = String(newRawText || "").trim();
      const atts = Array.isArray(origAttachments) ? origAttachments.map((a) => ({ ...a })) : [];
      if (!trimmed && atts.length === 0) return;
      if (state.abortCtl) {
        try { state.abortCtl.abort(); } catch {}
        await new Promise((r) => setTimeout(r, 30));
      }
      if (bubbleEl) safeSetClass(bubbleEl, false, "editing");
      const cutIdx = typeof msgIndex === "number" && msgIndex >= 0 && msgIndex < state.messages.length
        ? msgIndex
        : state.messages.length;
      if (cutIdx < state.messages.length) {
        state.messages.splice(cutIdx);
      }
      if (state.messages.length > 0) {
        rerenderChatFromStateMessages();
      } else if (el("chatBox")) {
        el("chatBox").innerHTML = "";
      }
      if (el("promptInput")) el("promptInput").value = trimmed;
      state.pendingAttachments = atts;
      await sendChatTurn();
    }

    function appendMessageBubble(role, text, metaText = "", attachments = [], opts = {}) {
      const hint = el("emptyHint");
      if (hint) hint.style.display = "none";
      const chatBox = el("chatBox");
      const div = document.createElement("div");
      div.className = "msg " + role;
      const meta = document.createElement("div");
      meta.className = "msg-meta";
      meta.textContent = metaText || (role === "user" ? t("you") : t("assistant"));
      const content = document.createElement("div");
      content.className = "msg-content";
      if (role === "user") {
        content.className = "msg-body";
        content.textContent = text;
      } else {
        renderFormattedContent(content, text);
      }
      // Preserve children[0] === meta and children[1] === content!
      div.appendChild(meta);
      div.appendChild(content);

      if (role === "user" && Array.isArray(attachments) && attachments.length > 0) {
        const filesRow = document.createElement("div");
        filesRow.className = "msg-user-files";
        for (const att of attachments) {
          const chip = document.createElement("span");
          chip.className = "user-file-chip";
          if (typeof chip.setAttribute === "function") chip.setAttribute("title", att.path || att.name);
          if (att.isImage && att.previewUrl) {
            const img = document.createElement("img");
            img.src = att.previewUrl;
            img.alt = att.name;
            chip.appendChild(img);
          }
          const lbl = document.createElement("span");
          lbl.textContent = att.path || att.name;
          chip.appendChild(lbl);
          filesRow.appendChild(chip);
        }
        div.appendChild(filesRow);
      }

      if (role === "user") {
        const createdAt = Number(opts?.createdAt) > 0 ? Number(opts.createdAt) : Date.now();
        const msgIndex = typeof opts?.msgIndex === "number" ? opts.msgIndex : -1;
        const editableText = typeof opts?.rawPrompt === "string" ? opts.rawPrompt : String(text || "");

        const actionsRow = document.createElement("div");
        actionsRow.className = "user-msg-actions";

        const timeSpan = document.createElement("span");
        timeSpan.className = "user-msg-time";
        if (typeof timeSpan.setAttribute === "function") timeSpan.setAttribute("data-msg-ts", String(createdAt));
        timeSpan.textContent = formatUserMsgTime(createdAt);

        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "user-msg-act-btn user-copy-btn";
        copyBtn.innerHTML = USER_COPY_SVG;
        if (typeof copyBtn.setAttribute === "function") {
          copyBtn.setAttribute("data-i18n-title", "copyMsgTip");
          copyBtn.setAttribute("title", t("copyMsgTip"));
          copyBtn.setAttribute("aria-label", t("copyMsgTip"));
        }
        let copyResetTimer = null;
        copyBtn.addEventListener("click", (ev) => {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          void copyText(editableText || String(text || ""), null);
          copyBtn.innerHTML = USER_CHECK_SVG;
          safeSetClass(copyBtn, true, "copied");
          if (copyResetTimer) clearTimeout(copyResetTimer);
          copyResetTimer = setTimeout(() => {
            copyBtn.innerHTML = USER_COPY_SVG;
            safeSetClass(copyBtn, false, "copied");
            copyResetTimer = null;
          }, 1300);
        });

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "user-msg-act-btn user-edit-btn";
        editBtn.innerHTML = USER_EDIT_SVG;
        if (typeof editBtn.setAttribute === "function") {
          editBtn.setAttribute("data-i18n-title", "editMsgTip");
          editBtn.setAttribute("title", t("editMsgTip"));
          editBtn.setAttribute("aria-label", t("editMsgTip"));
        }

        const editBox = document.createElement("div");
        editBox.className = "user-edit-box";
        const editInput = document.createElement("textarea");
        editInput.className = "user-edit-input";
        editInput.rows = 2;
        editInput.value = editableText;

        const editFooter = document.createElement("div");
        editFooter.className = "user-edit-footer";
        const cancelEditBtn = document.createElement("button");
        cancelEditBtn.type = "button";
        cancelEditBtn.className = "user-edit-cancel";
        if (typeof cancelEditBtn.setAttribute === "function") cancelEditBtn.setAttribute("data-i18n", "cancelBtn");
        cancelEditBtn.textContent = t("cancelBtn");

        const sendEditBtn = document.createElement("button");
        sendEditBtn.type = "button";
        sendEditBtn.className = "user-edit-send";
        if (typeof sendEditBtn.setAttribute === "function") sendEditBtn.setAttribute("data-i18n", "resendBtn");
        sendEditBtn.textContent = t("resendBtn");

        editFooter.appendChild(cancelEditBtn);
        editFooter.appendChild(sendEditBtn);
        editBox.appendChild(editInput);
        editBox.appendChild(editFooter);

        const openInlineEdit = () => {
          if (typeof chatBox.querySelectorAll === "function") {
            const others = chatBox.querySelectorAll(".msg.user.editing");
            for (let i = 0; i < others.length; i++) {
              if (others[i] !== div) safeSetClass(others[i], false, "editing");
            }
          }
          editInput.value = editableText;
          safeSetClass(div, true, "editing");
          if (typeof editInput.focus === "function") editInput.focus();
          if (typeof editInput.setSelectionRange === "function") {
            const len = editInput.value.length;
            editInput.setSelectionRange(len, len);
          }
        };

        editBtn.addEventListener("click", (ev) => {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          openInlineEdit();
        });
        cancelEditBtn.addEventListener("click", (ev) => {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          safeSetClass(div, false, "editing");
        });
        sendEditBtn.addEventListener("click", (ev) => {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          void submitEditedUserMessage(msgIndex, editInput.value, attachments, div);
        });
        editInput.addEventListener("keydown", (ev) => {
          if (ev.key === "Escape") {
            if (typeof ev.stopPropagation === "function") ev.stopPropagation();
            safeSetClass(div, false, "editing");
            return;
          }
          if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing && ev.keyCode !== 229) {
            if (typeof ev.preventDefault === "function") ev.preventDefault();
            void submitEditedUserMessage(msgIndex, editInput.value, attachments, div);
          }
        });

        actionsRow.appendChild(timeSpan);
        actionsRow.appendChild(copyBtn);
        actionsRow.appendChild(editBtn);
        div.appendChild(actionsRow);
        div.appendChild(editBox);
      }

      const thinking =
        role === "assistant" && (!text || opts?.withThinking)
          ? createThinkingTimelineController(meta)
          : null;
      chatBox.appendChild(div);
      chatBox.scrollTop = chatBox.scrollHeight;
      const scroller = el("chatScroll");
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
      return { bubble: div, meta, content, thinking };
    }

    async function sendChatTurn() {
      if (state.abortCtl) return;
      const prompt = el("promptInput").value.trim();
      const attachmentsSnapshot = state.pendingAttachments.slice();
      if (!prompt && attachmentsSnapshot.length === 0) return;

      closeSlashPalette();

      const model = el("modelSelect").value;
      const effort = el("effortSelect").value;
      const sys = el("systemInput").value.trim();

      const skillsSnapshot = state.activeSkills.slice();
      const sysParts = [];
      if (sys) sysParts.push(sys);
      if (state.planMode) {
        sysParts.push(
          "[PLAN MODE ENABLED — DO NOT EDIT ANY FILES YET]: 1) If debugging, identify the true root cause in 3 lines before proposing code changes. 2) List every file you will modify and the exact reason for each file. 3) Formulate a step-by-step plan and verification strategy. Do NOT create, edit, or delete any file until the user approves.",
        );
      }
      if (state.goalMode) {
        sysParts.push("[PERSISTENT GOAL MODE ENABLED]: Iterate and verify rigorously until the user's goal is completely achieved and checked.");
      }
      for (const sk of skillsSnapshot) {
        if (!sk.content) {
          try {
            const ws = getActiveWorkspaceDir();
            const sUrl = "/api/skills/" + encodeURIComponent(sk.name) + (ws ? "?workspace=" + encodeURIComponent(ws) : "");
            const sRes = await fetch(sUrl, { headers: buildAuthHeaders() });
            if (sRes.ok) {
              const sJson = await sRes.json();
              if (sJson?.skill?.content) sk.content = sJson.skill.content;
            }
          } catch {}
        }
        if (sk.content) {
          sysParts.push('<SKILL name="' + sk.name + '">\\n' + sk.content + '\\n</SKILL>');
        }
      }
      const effectiveSys = sysParts.join("\\n\\n");

      let fullUserContent = prompt;
      if (attachmentsSnapshot.length > 0) {
        const lines = attachmentsSnapshot.map((a) => "- " + a.path + " (" + a.mime + ", " + formatByteSize(a.size) + ")");
        fullUserContent = (prompt ? prompt + "\\n\\n" : "") + "[Attached local files]\\n" + lines.join("\\n");
      }

      el("promptInput").value = "";
      state.pendingAttachments = [];
      renderContextTray();

      const displayPrompt = prompt || attachmentsSnapshot.map((a) => a.name).join(", ");
      const msgCreatedAt = Date.now();
      state.messages.push({
        role: "user",
        content: fullUserContent,
        displayText: displayPrompt,
        rawPrompt: prompt,
        attachments: attachmentsSnapshot,
        createdAt: msgCreatedAt,
      });
      syncChatTopbarTitle();
      appendMessageBubble("user", displayPrompt, t("you"), attachmentsSnapshot, {
        msgIndex: state.messages.length - 1,
        createdAt: msgCreatedAt,
        rawPrompt: prompt,
      });

      const assistantUi = appendMessageBubble("assistant", "", "");
      assistantUi.thinking?.addStep(t("thinkingLabel"), "+0.0s");

      const abortCtl = new AbortController();
      const wbTurnId = "wb-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
      state.abortCtl = abortCtl;
      state.activeWbTurnId = wbTurnId;
      el("sendBtn").disabled = true;
      el("stopBtn").style.display = "inline-block";
      state.lastStageKey = "running";

      const t0 = Date.now();
      let currentStage = "connecting";
      const getStageDisplay = (st) => {
        if (st === "checking_idle" || st === "waiting_for_idle" || st === "preparing_aeon" || st === "connecting") return t("thinkingLabel");
        if (st === "sent" || st === "sent_spool" || st === "running" || st === "subagent_reasoning") return t("thinkingLabel");
        if (st === "waiting_agents") return t("parSubagentsShort");
        return st;
      };
      const timer = setInterval(() => {
        const sec = ((Date.now() - t0) / 1000).toFixed(1) + "s";
        el("stageLabel").textContent = t("stagePrefix", { stage: getStageDisplay(currentStage), s: sec });
      }, 250);

      let resolvedModel = model;
      let resolvedEffort = effort || "ultra";
      let workerMode = "";
      let accText = "";
      let seenStreamDone = false;
      let seenStageCount = 0;

      const sleepAbortable = (ms, sig) =>
        new Promise((resolve) => {
          if (sig?.aborted) { resolve(); return; }
          let onAb = null;
          const tm = setTimeout(() => {
            if (sig && onAb) sig.removeEventListener("abort", onAb);
            resolve();
          }, ms);
          if (sig) {
            onAb = () => {
              clearTimeout(tm);
              resolve();
            };
            sig.addEventListener("abort", onAb, { once: true });
          }
        });

      async function recoverWorkbenchTurn(turnId, signal) {
        let transientMisses = 0;
        while (!signal.aborted) {
          let st = null;
          let fetchedOk = false;
          try {
            const stRes = await fetch("/api/turns/status?id=" + encodeURIComponent(turnId), {
              headers: buildAuthHeaders(),
              signal,
            });
            if (stRes.ok) {
              st = await stRes.json();
              fetchedOk = true;
            }
          } catch (pollErr) {
            if (pollErr?.name === "AbortError" || signal.aborted) throw pollErr;
          }
          if (!fetchedOk) {
            transientMisses++;
            if (transientMisses >= 5) {
              return { recovered: false, restarted: false };
            }
            await sleepAbortable(1200, signal);
            continue;
          }
          if (!st || st.found === false) {
            return { recovered: false, restarted: true };
          }
          transientMisses = 0;
          if (st.backendModel) resolvedModel = st.backendModel;
          if (st.effort) resolvedEffort = st.effort;
          if (st.workerMode) workerMode = st.workerMode;
          if (Array.isArray(st.stages) && st.stages.length > seenStageCount) {
            for (let si = seenStageCount; si < st.stages.length; si++) {
              const prog = st.stages[si];
              if (prog?.stage) currentStage = prog.stage;
              const rel = "+" + ((Math.max(t0, prog?.ts || Date.now()) - t0) / 1000).toFixed(1) + "s";
              const stepObj = formatProgressStep(prog);
              if (stepObj) assistantUi.thinking?.addStep(stepObj, rel);
            }
            seenStageCount = st.stages.length;
          }
          if (st.status === "completed") {
            accText = st.text || "";
            seenStreamDone = true;
            return { recovered: true };
          }
          if (st.status === "cancelled") {
            const abErr = new Error("Cancelled");
            abErr.name = "AbortError";
            throw abErr;
          }
          if (st.status === "error") {
            throw new Error(st.error || "Upstream error");
          }
          await sleepAbortable(1200, signal);
        }
        return { recovered: false, restarted: false };
      }

      try {
        const apiMessages = [];
        if (effectiveSys) apiMessages.push({ role: "system", content: effectiveSys });
        for (const m of state.messages) {
          apiMessages.push({ role: m.role, content: m.content });
        }

        const wsPath = getEffectiveTurnWorkspaceDir();
        const reqHeaders = buildAuthHeaders({
          "Content-Type": "application/json",
          "X-Dot-Workbench-Turn": wbTurnId,
          ...(effort ? { "X-Force-Reasoning-Effort": encodeHeaderValue(effort) } : {}),
          ...(wsPath ? { "X-Dot-Workspace": encodeHeaderValue(wsPath) } : {}),
          ...(state.selectedComputerName ? { "X-Dot-Computer": encodeHeaderValue(state.selectedComputerName) } : {}),
          ...(state.parallelAgents > 1 ? { "X-Dot-Parallel-Agents": String(state.parallelAgents) } : {}),
        });

        if (wsPath && !effectiveSys.includes("/api/pane/action")) {
          const paneHint =
            "[CODEX UNLIMIT WORKSPACE & FILE PREVIEW]: Working directory is " +
            wsPath +
            ". Create/edit requested files directly inside this directory instead of dumping raw source code in chat. Reference created or modified files inline as Markdown links [filename.ext](<full_path>) (the workbench renders them as clickable blue </> filename preview links that open in the right split-pane browser/viewer). To immediately open a preview in the right split pane, you may also POST JSON to " +
            BOOT.serverBaseUrl +
            '/api/pane/action (e.g. {"action":"open_url","url":"<local_html_path_or_http_url>"} or {"action":"open_file","path":"<file_path>"}).';
          if (apiMessages.length > 0 && apiMessages[0].role === "system") {
            apiMessages[0] = { role: "system", content: apiMessages[0].content + "\\n\\n" + paneHint };
          } else {
            apiMessages.unshift({ role: "system", content: paneHint });
          }
        }

        let streamErr = null;
        try {
          const res = await fetch("/v1/chat/completions", {
            method: "POST",
            headers: reqHeaders,
            body: JSON.stringify({
              model,
              ...(effort ? { reasoning_effort: effort } : {}),
              ...(wsPath ? { dot_workspace: wsPath } : {}),
              ...(state.selectedComputerName ? { dot_computer: state.selectedComputerName } : {}),
              messages: apiMessages,
              stream: true,
            }),
            signal: abortCtl.signal,
          });

          if (!res.ok) {
            const errTxt = await res.text();
            let errMsg = "HTTP " + res.status + ": " + errTxt;
            try {
              const ej = JSON.parse(errTxt);
              if (ej?.error?.message) errMsg = ej.error.message;
            } catch {}
            const httpErr = new Error(errMsg);
            httpErr.isHttpStatus = true;
            throw httpErr;
          }

          resolvedModel = res.headers.get("x-dot-astra-model") || model;
          resolvedEffort = res.headers.get("x-dot-astra-effort") || effort || "ultra";

          const reader = res.body.getReader();
          const dec = new TextDecoder();
          let buf = "";

          while (true) {
            const { value, done } = await reader.read();
            if (value) buf += dec.decode(value, { stream: !done });
            else if (done) buf += dec.decode();
            let nl;
            while ((nl = buf.indexOf("\\n")) !== -1) {
              const line = buf.slice(0, nl).trim();
              buf = buf.slice(nl + 1);
              if (!line) continue;
              if (line.startsWith(": dot-progress ")) {
                try {
                  const prog = JSON.parse(line.slice(": dot-progress ".length));
                  if (prog?.stage) currentStage = prog.stage;
                  seenStageCount++;
                  const rel = "+" + ((Date.now() - t0) / 1000).toFixed(1) + "s";
                  const stepObj = formatProgressStep(prog);
                  if (stepObj) assistantUi.thinking?.addStep(stepObj, rel);
                } catch {}
                continue;
              }
              if (line.startsWith(": dot-stage ")) {
                currentStage = line.slice(": dot-stage ".length).trim();
                continue;
              }
              if (line.startsWith(": dot-meta ")) {
                try {
                  const m = JSON.parse(line.slice(": dot-meta ".length));
                  if (m?.workerMode) workerMode = m.workerMode;
                } catch {}
                continue;
              }
              if (line.startsWith(": keepalive ")) {
                if (currentStage === "connecting") currentStage = "subagent_reasoning";
                continue;
              }
              if (!line.startsWith("data:")) continue;
              const rawData = line.slice(5).trim();
              if (rawData === "[DONE]") {
                seenStreamDone = true;
                break;
              }
              const parsed = JSON.parse(rawData);
              if (parsed?.error) {
                const apiErr = new Error(parsed.error.message || "Stream error");
                apiErr.isHttpStatus = true;
                throw apiErr;
              }
              const delta = parsed?.choices?.[0]?.delta?.content;
              if (typeof delta === "string") {
                accText += delta;
                renderFormattedContent(assistantUi.content, accText);
                el("chatBox").scrollTop = el("chatBox").scrollHeight;
              }
            }
            if (done) break;
          }
        } catch (sseErr) {
          if (sseErr?.name === "AbortError" || sseErr?.isHttpStatus) throw sseErr;
          streamErr = sseErr;
        }

        if (!seenStreamDone && !abortCtl.signal.aborted && (streamErr || accText.length === 0)) {
          currentStage = t("streamRecovering");
          assistantUi.thinking?.addStep(t("streamRecovering"), "+" + ((Date.now() - t0) / 1000).toFixed(1) + "s");
          const rec = await recoverWorkbenchTurn(wbTurnId, abortCtl.signal);
          if (!rec.recovered) {
            if (rec.restarted) throw new Error(t("daemonRestartedErr"));
            if (streamErr) throw streamErr;
          }
        }

        const elapsed = formatDurationLabel(Date.now() - t0);
        const metaSummary =
          resolvedModel +
          " · effort=" +
          resolvedEffort +
          (state.parallelAgents > 1 ? " · " + state.parallelAgents + "×" : "") +
          (workerMode ? " · " + workerMode : "");

        const recordedSteps = assistantUi.thinking ? assistantUi.thinking.getSteps() : [];
        if (assistantUi.thinking) {
          assistantUi.thinking.finish(elapsed, metaSummary);
        } else {
          assistantUi.meta.textContent = t("workedForFmt", { s: elapsed }) + " · " + metaSummary;
        }

        renderFormattedContent(assistantUi.content, accText || t("emptyResp"));
        state.messages.push({
          role: "assistant",
          content: accText,
          meta: metaSummary,
          elapsed,
          steps: recordedSteps,
        });
        state.lastStageKey = "completed";
        state.lastElapsed = elapsed;
        el("stageLabel").textContent = t("completedIn", { s: elapsed });
        persistCurrentThread();

        setTimeout(() => {
          void refreshQuota({ checkDelta: true });
          void refreshSettings(false);
        }, 2200);
      } catch (err) {
        if (err?.name === "AbortError") {
          if (assistantUi.thinking) assistantUi.thinking.finish("", t("cancelled"));
          assistantUi.content.textContent = t("cancelledMsg");
          state.lastStageKey = "cancelled";
          el("stageLabel").textContent = t("cancelled");
          state.messages.pop();
        } else {
          if (assistantUi.thinking) assistantUi.thinking.finish("", t("errorLabel"));
          assistantUi.content.textContent = "[Error] " + (err?.message || String(err));
          state.lastStageKey = "error";
          el("stageLabel").textContent = t("errorLabel");
          state.messages.pop();
        }
      } finally {
        clearInterval(timer);
        state.abortCtl = null;
        state.activeWbTurnId = "";
        el("sendBtn").disabled = false;
        el("stopBtn").style.display = "none";
        void refreshHealth();
      }
    }

    // === Codex Unlimit Right Split-Pane Multi-Tab Workbench (Browser, Side Chat, Pages, Terminal, Files) ===
    const PANE_TAB_ICONS = {
      newtab: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/><path d="M12 5v14"/></svg>',
      browser: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8"/><path d="M3.6 15h16.8"/><path d="M12 3a14 14 0 0 1 0 18"/><path d="M12 3a14 14 0 0 0 0 18"/></svg>',
      sidechat: '<svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M12 8v4"/><path d="M10 10h4"/></svg>',
      page: '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/></svg>',
      terminal: '<svg viewBox="0 0 24 24"><polyline points="4 17 10 11 4 5"/><line x1="12" x2="20" y1="19" y2="19"/></svg>',
      files: '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/></svg>',
    };

    function makePaneIcon(type) {
      const s = document.createElement("span");
      s.className = "icon-slot";
      s.innerHTML = PANE_TAB_ICONS[type] || PANE_TAB_ICONS.newtab;
      return s;
    }

    function syncPaneStateToServer() {
      try {
        fetch("/api/pane/state", {
          method: "POST",
          headers: buildAuthHeaders({
            "Content-Type": "application/json",
            "X-Dot-Astra-Csrf": BOOT.csrfToken,
          }),
          body: JSON.stringify({
            open: state.paneOpen,
            activeTabId: state.paneActiveTabId,
            tabs: state.paneTabs.map((tb) => ({
              id: tb.id,
              type: tb.type,
              title: tb.title,
              url: tb.url || "",
              path: tb.path || "",
            })),
          }),
        }).catch(() => {});
      } catch {}
    }

    function isLocalIframeTarget(url, filePath) {
      if (filePath) return true;
      const u = String(url || "").trim();
      if (!u) return true;
      if (u.startsWith("/api/fs/raw")) return true;
      return /^http:\\/\\/(?:127\\.0\\.0\\.1|localhost|\\[::1\\])(?::\\d+)?(?:\\/|$)/i.test(u);
    }

    function resolvePaneTargetToUrl(rawTarget) {
      const val = String(rawTarget || "").trim();
      if (!val) return null;
      if (/^(?:javascript|data|vbscript):/i.test(val)) return null;
      if (/^https?:\\/\\//i.test(val)) {
        return { kind: "web_url", url: val, title: val.replace(/^https?:\\/\\//i, "").split("/")[0] || "Browser", rawPath: "" };
      }
      if (/^(?:localhost|127\\.0\\.0\\.1|\\[::1\\])(?::\\d+)?(?:\\/|$)/i.test(val)) {
        const u = "http://" + val;
        return { kind: "local_url", url: u, title: val.split("/")[0], rawPath: "" };
      }
      if (val.startsWith("/api/fs/raw?path=")) {
        const p = decodeURIComponent(val.split("path=")[1] || "");
        return { kind: "local_html", url: val, title: folderBaseName(p) || "Preview", rawPath: p };
      }
      let localCandidate = val;
      if (/^file:\\/\\//i.test(val)) {
        localCandidate = val.replace(/^file:\\/\\/\\/?/i, "");
        if (/^\\/[A-Za-z]:/.test(localCandidate)) localCandidate = localCandidate.slice(1);
      }
      const hasKnownExt = /\\.(?:html?|svg|js|mjs|ts|tsx|jsx|py|json|md|txt|css|scss|yml|yaml|toml|c|cpp|h|hpp|cs|rs|go|java|png|jpe?g|webp|gif|pdf)$/i.test(localCandidate);
      const looksExplicitPath =
        /^[A-Za-z]:[\\\\/]/.test(localCandidate) ||
        localCandidate.startsWith("/") ||
        /^\\.\\.?[\\\\/]/.test(localCandidate) ||
        /[\\\\]/.test(localCandidate) ||
        (!/\\s/.test(localCandidate) && hasKnownExt);
      if (looksExplicitPath) {
        const absPath = localCandidate;
        const isHtmlPreview = /\\.(?:html?|svg|pdf|png|jpe?g|webp|gif)$/i.test(absPath);
        return {
          kind: isHtmlPreview ? "local_html" : "code_file",
          url: "/api/fs/raw?path=" + encodeURIComponent(absPath),
          rawPath: absPath,
          title: folderBaseName(absPath) || "Preview",
        };
      }
      const looksDomain =
        !/\\s/.test(val) &&
        /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?::\\d+)?(?:\\/.*)?$/i.test(val);
      if (looksDomain) {
        const u = "https://" + val;
        return { kind: "web_url", url: u, title: val.split("/")[0], rawPath: "" };
      }
      return {
        kind: "web_url",
        url: "https://www.google.com/search?q=" + encodeURIComponent(val),
        title: val,
        rawPath: "",
      };
    }

    function openSplitPaneTab(type, opts = {}) {
      if (state.view !== "chat") setView("chat");
      state.paneOpen = true;
      safeSetClass(document.body, true, "pane-open");
      safeSetClass(el("toggleSplitPaneBtn"), true, "active");

      const id = opts.id || ("tab_" + Date.now() + "_" + Math.floor(Math.random() * 1000));
      let tab = null;

      if (type === "browser" && opts.url) {
        const existing = state.paneTabs.find((tb) => tb.type === "browser" && (tb.url === opts.url || (opts.path && tb.path === opts.path)));
        if (existing && !opts.forceNew) {
          state.paneActiveTabId = existing.id;
          renderSplitPaneTabs();
          renderSplitPaneBody();
          syncPaneStateToServer();
          return existing;
        }
        // Reuse existing blank-matching browser tab or update live tab if requested via explicit tabId
        if (opts.tabId) {
          const byId = state.paneTabs.find((tb) => tb.id === opts.tabId && tb.type === "browser");
          if (byId) {
            byId.url = opts.url;
            byId.path = opts.path || "";
            byId.title = opts.title || byId.title;
            byId.navigatedUrl = "";
            byId.latestFrame = null;
            byId.fallbackIframe = false;
            state.paneActiveTabId = byId.id;
            renderSplitPaneTabs();
            renderSplitPaneBody();
            syncPaneStateToServer();
            return byId;
          }
        }
      }
      if (type === "files" && opts.path) {
        const existing = state.paneTabs.find((tb) => tb.type === "files");
        if (existing) {
          existing.path = opts.path;
          existing.title = folderBaseName(opts.path) || t("paneFilesEmptyTitle");
          state.paneActiveTabId = existing.id;
          void loadFileInFilesTab(existing, opts.path);
          renderSplitPaneTabs();
          renderSplitPaneBody();
          syncPaneStateToServer();
          return existing;
        }
      }

      if (type === "newtab") {
        tab = { id, type: "newtab", title: t("newTabTitle") };
      } else if (type === "browser") {
        const u = opts.url || (BOOT.serverBaseUrl + "/");
        tab = {
          id,
          type: "browser",
          title: opts.title || "Browser",
          url: u,
          path: opts.path || "",
          history: [u],
          histIdx: 0,
          canGoBack: false,
          canGoForward: false,
          navigatedUrl: "",
          latestFrame: null,
          frameW: 900,
          frameH: 700,
          fallbackIframe: false,
        };
      } else if (type === "sidechat") {
        tab = {
          id,
          type: "sidechat",
          title: opts.title || t("paneCardSideChat"),
          messages: [],
          busy: false,
        };
      } else if (type === "page") {
        let savedTitle = opts.title || t("paneUntitledPage");
        let savedBody = opts.content || "";
        try {
          if (!opts.content && typeof localStorage !== "undefined") {
            const rawPg = localStorage.getItem("codex_unlimit_page_draft");
            if (rawPg) {
              const p = JSON.parse(rawPg);
              if (p.title) savedTitle = p.title;
              if (typeof p.content === "string") savedBody = p.content;
            }
          }
        } catch {}
        tab = { id, type: "page", title: savedTitle, content: savedBody };
      } else if (type === "terminal") {
        const cwd = opts.cwd || getActiveWorkspaceDir() || BOOT.cliDir || "";
        tab = {
          id,
          type: "terminal",
          title: "PowerShell",
          cwd,
          logs: [
            { kind: "info", text: "Windows PowerShell / Workspace Runner\\nPS " + cwd + ">" },
          ],
          busy: false,
        };
      } else if (type === "files") {
        tab = {
          id,
          type: "files",
          title: opts.path ? folderBaseName(opts.path) : t("paneFilesEmptyTitle"),
          path: opts.path || "",
          fileData: null,
          rootDir: opts.rootDir || getActiveWorkspaceDir() || BOOT.cliDir || "",
        };
        if (opts.path) void loadFileInFilesTab(tab, opts.path);
        void loadWorkspaceTreeForPane(tab.rootDir);
      }

      state.paneTabs.push(tab);
      state.paneActiveTabId = tab.id;
      renderSplitPaneTabs();
      renderSplitPaneBody();
      syncPaneStateToServer();
      return tab;
    }

    function getTargetBrowserDpr() {
      const raw = typeof window !== "undefined" ? Number(window.devicePixelRatio) : 2;
      return Math.max(1.5, Math.min(2, Number.isFinite(raw) && raw > 0 ? raw : 2));
    }

    function scheduleLiveBrowserResize(vpEl, tab, immediate = false) {
      if (!vpEl || !tab || tab.type !== "browser") return;
      if (isLocalIframeTarget(tab.url, tab.path) || tab.fallbackIframe) return;
      if (state.browserResizeTimer) {
        clearTimeout(state.browserResizeTimer);
        state.browserResizeTimer = null;
      }
      const run = () => {
        state.browserResizeTimer = null;
        if (!state.paneOpen || state.paneActiveTabId !== tab.id) return;
        if (typeof vpEl.getBoundingClientRect !== "function") return;
        const rect = vpEl.getBoundingClientRect();
        if (rect.width < 120 || rect.height < 120) return;
        const w = Math.max(260, Math.min(2400, Math.round(rect.width)));
        const h = Math.max(220, Math.min(1800, Math.round(rect.height)));
        const dpr = getTargetBrowserDpr();
        if (
          Math.abs(w - (tab.lastReqW || tab.frameW || 0)) < 4 &&
          Math.abs(h - (tab.lastReqH || tab.frameH || 0)) < 4 &&
          dpr === (tab.lastReqDpr || 0)
        ) {
          return;
        }
        tab.lastReqW = w;
        tab.lastReqH = h;
        tab.lastReqDpr = dpr;
        tab.frameW = w;
        tab.frameH = h;
        fetch("/api/browser/control", {
          method: "POST",
          headers: buildAuthHeaders({
            "Content-Type": "application/json",
            "X-Dot-Astra-Csrf": BOOT.csrfToken,
          }),
          body: JSON.stringify({ tabId: tab.id, command: "resize", width: w, height: h, dpr }),
        }).catch(() => {});
      };
      if (immediate) run();
      else state.browserResizeTimer = setTimeout(run, 110);
    }

    function scheduleActiveLiveBrowserResize(immediate = false) {
      const vp = el("paneLiveViewport");
      const tab = state.paneTabs.find((tb) => tb.id === state.paneActiveTabId);
      if (vp && tab) scheduleLiveBrowserResize(vp, tab, immediate);
    }

    function toggleSplitPane(forceOpen = null) {
      const next = forceOpen !== null ? forceOpen : !state.paneOpen;
      state.paneOpen = next;
      safeSetClass(document.body, next, "pane-open");
      safeSetClass(el("toggleSplitPaneBtn"), next, "active");
      syncChatTopbarTitle();
      if (!next) {
        if (state.browserResizeObserver) {
          try { state.browserResizeObserver.disconnect(); } catch {}
          state.browserResizeObserver = null;
        }
        if (state.browserResizeTimer) {
          clearTimeout(state.browserResizeTimer);
          state.browserResizeTimer = null;
        }
      }
      if (next && state.paneTabs.length === 0) {
        openSplitPaneTab("newtab");
        return;
      }
      if (next) {
        renderSplitPaneTabs();
        renderSplitPaneBody();
      }
      syncPaneStateToServer();
    }

    function closeSplitPaneTab(tabId) {
      const idx = state.paneTabs.findIndex((tb) => tb.id === tabId);
      if (idx < 0) return;
      const removed = state.paneTabs[idx];
      if (removed?.type === "browser" && !isLocalIframeTarget(removed.url, removed.path)) {
        if (state.paneActiveTabId === tabId && state.browserEventSource) {
          try { state.browserEventSource.close(); } catch {}
          state.browserEventSource = null;
        }
        try {
          fetch("/api/browser/control", {
            method: "POST",
            headers: buildAuthHeaders({
              "Content-Type": "application/json",
              "X-Dot-Astra-Csrf": BOOT.csrfToken,
            }),
            body: JSON.stringify({ tabId, command: "close" }),
          }).catch(() => {});
        } catch {}
      }
      state.paneTabs.splice(idx, 1);
      if (state.paneTabs.length === 0) {
        state.paneActiveTabId = "";
        toggleSplitPane(false);
        return;
      }
      if (state.paneActiveTabId === tabId) {
        const nextTab = state.paneTabs[Math.min(idx, state.paneTabs.length - 1)];
        state.paneActiveTabId = nextTab.id;
      }
      renderSplitPaneTabs();
      renderSplitPaneBody();
      syncPaneStateToServer();
    }

    function renderSplitPaneTabs() {
      const sc = el("splitTabsScroll");
      if (!sc) return;
      sc.innerHTML = "";
      for (const tab of state.paneTabs) {
        const pill = document.createElement("button");
        pill.type = "button";
        pill.className = tab.id === state.paneActiveTabId ? "split-tab-pill active" : "split-tab-pill";
        pill.appendChild(makePaneIcon(tab.type));
        const ttl = document.createElement("span");
        ttl.className = "split-tab-title";
        ttl.textContent = tab.title || tab.type;
        const cls = document.createElement("span");
        cls.className = "split-tab-close";
        cls.textContent = "×";
        cls.addEventListener("click", (ev) => {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          closeSplitPaneTab(tab.id);
        });
        pill.addEventListener("click", (ev) => {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          state.paneActiveTabId = tab.id;
          renderSplitPaneTabs();
          renderSplitPaneBody();
          syncPaneStateToServer();
        });
        pill.appendChild(ttl);
        pill.appendChild(cls);
        sc.appendChild(pill);
      }
    }

    async function loadWorkspaceTreeForPane(dirPath = "") {
      const target = dirPath || getActiveWorkspaceDir() || BOOT.cliDir || "";
      try {
        const q = "/api/fs/tree?path=" + encodeURIComponent(target) + "&depth=2" +
          (state.filesFilter ? "&filter=" + encodeURIComponent(state.filesFilter) : "");
        const res = await fetch(q, { headers: buildAuthHeaders() });
        if (!res.ok) return;
        state.filesTreeCache = await res.json();
        const active = state.paneTabs.find((tb) => tb.id === state.paneActiveTabId);
        if (state.paneOpen && active?.type === "files") {
          renderFilesTreeColumn();
        }
      } catch {}
    }

    async function loadFileInFilesTab(tab, filePath) {
      try {
        const res = await fetch("/api/fs/read?path=" + encodeURIComponent(filePath), {
          headers: buildAuthHeaders(),
        });
        if (!res.ok) return;
        const data = await res.json();
        tab.path = data.path;
        tab.title = data.name || folderBaseName(filePath);
        tab.fileData = data;
        renderSplitPaneTabs();
        if (state.paneActiveTabId === tab.id) {
          renderSplitPaneBody();
        }
      } catch {}
    }

    function renderFilesTreeNodes(container, nodes, depth = 0, activeTab) {
      if (!Array.isArray(nodes)) return;
      for (const node of nodes) {
        const row = document.createElement("button");
        row.type = "button";
        const isSel = activeTab && activeTab.path === node.path;
        row.className = isSel ? "pane-tree-item active" : "pane-tree-item";
        row.style.paddingLeft = (8 + depth * 12) + "px";

        const ic = document.createElement("span");
        ic.className = "icon-slot";
        if (node.kind === "dir") {
          const isExp = Boolean(state.filesFilter) || state.filesTreeExpanded.has(node.path);
          ic.innerHTML = isExp
            ? '<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>'
            : '<svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>';
        } else {
          ic.innerHTML = '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/></svg>';
        }
        const lbl = document.createElement("span");
        lbl.className = "t-lbl";
        lbl.textContent = node.name;
        row.appendChild(ic);
        row.appendChild(lbl);

        row.addEventListener("click", (ev) => {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          if (node.kind === "dir") {
            if (state.filesTreeExpanded.has(node.path)) state.filesTreeExpanded.delete(node.path);
            else state.filesTreeExpanded.add(node.path);
            renderFilesTreeColumn();
          } else if (activeTab) {
            void loadFileInFilesTab(activeTab, node.path);
          }
        });
        container.appendChild(row);

        if (node.kind === "dir" && (Boolean(state.filesFilter) || state.filesTreeExpanded.has(node.path))) {
          renderFilesTreeNodes(container, node.children || [], depth + 1, activeTab);
        }
      }
    }

    function renderFilesTreeColumn() {
      const listEl = el("paneTreeList");
      if (!listEl) return;
      listEl.innerHTML = "";
      const active = state.paneTabs.find((tb) => tb.id === state.paneActiveTabId);
      const tree = state.filesTreeCache;
      if (!tree || !Array.isArray(tree.entries)) return;
      renderFilesTreeNodes(listEl, tree.entries, 0, active);
    }

    async function sendSideChatTurn(tab, promptText) {
      const clean = String(promptText || "").trim();
      if (!clean || tab.busy) return;
      tab.busy = true;
      tab.messages.push({ role: "user", content: clean });
      tab.messages.push({ role: "assistant", content: "..." });
      renderSplitPaneBody();

      const assistantMsg = tab.messages[tab.messages.length - 1];
      try {
        const model = el("modelSelect")?.value || "gpt-6.3-astra";
        const effort = el("effortSelect")?.value || "ultra";
        const wsPath = getActiveWorkspaceDir();
        const reqHeaders = buildAuthHeaders({
          "Content-Type": "application/json",
          ...(effort ? { "X-Force-Reasoning-Effort": encodeHeaderValue(effort) } : {}),
          ...(wsPath ? { "X-Dot-Workspace": encodeHeaderValue(wsPath) } : {}),
          ...(state.selectedComputerName ? { "X-Dot-Computer": encodeHeaderValue(state.selectedComputerName) } : {}),
        });

        const res = await fetch("/v1/chat/completions", {
          method: "POST",
          headers: reqHeaders,
          body: JSON.stringify({
            model,
            ...(effort ? { reasoning_effort: effort } : {}),
            ...(wsPath ? { dot_workspace: wsPath } : {}),
            ...(state.selectedComputerName ? { dot_computer: state.selectedComputerName } : {}),
            messages: tab.messages.slice(0, -1).map((m) => ({ role: m.role, content: m.content })),
            stream: true,
          }),
        });
        if (!res.ok) throw new Error("HTTP " + res.status);

        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        let acc = "";
        while (true) {
          const { value, done } = await reader.read();
          if (value) buf += dec.decode(value, { stream: !done });
          else if (done) buf += dec.decode();
          let nl;
          while ((nl = buf.indexOf("\\n")) !== -1) {
            const line = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (!line || !line.startsWith("data:")) continue;
            const rawData = line.slice(5).trim();
            if (rawData === "[DONE]") break;
            try {
              const parsed = JSON.parse(rawData);
              const delta = parsed?.choices?.[0]?.delta?.content;
              if (typeof delta === "string") {
                acc += delta;
                assistantMsg.content = acc;
                if (state.paneActiveTabId === tab.id) {
                  const box = el("paneSideChatMessages");
                  if (box) {
                    const lastBubble = box.lastElementChild?.querySelector(".msg-content");
                    if (lastBubble) renderFormattedContent(lastBubble, acc);
                    box.scrollTop = box.scrollHeight;
                  }
                }
              }
            } catch {}
          }
          if (done) break;
        }
        assistantMsg.content = acc || t("emptyResp");
      } catch (err) {
        assistantMsg.content = "[Error] " + (err?.message || String(err));
      } finally {
        tab.busy = false;
        if (state.paneActiveTabId === tab.id) renderSplitPaneBody();
      }
    }

    async function runPaneTerminalCommand(tab, cmdStr) {
      const cmd = String(cmdStr || "").trim();
      if (!cmd || tab.busy) return;
      state.terminalHistory.push(cmd);
      state.terminalHistIdx = state.terminalHistory.length;
      if (cmd.toLowerCase() === "cls" || cmd.toLowerCase() === "clear") {
        tab.logs = [];
        renderSplitPaneBody();
        return;
      }
      tab.logs.push({ kind: "cmd", text: "PS " + (tab.cwd || BOOT.cliDir) + "> " + cmd });
      tab.busy = true;
      renderSplitPaneBody();
      try {
        const res = await fetch("/api/terminal/exec", {
          method: "POST",
          headers: buildAuthHeaders({
            "Content-Type": "application/json",
            "X-Dot-Astra-Csrf": BOOT.csrfToken,
          }),
          body: JSON.stringify({ command: cmd, cwd: tab.cwd || getActiveWorkspaceDir() || BOOT.cliDir }),
        });
        const data = await res.json();
        if (data.stdout) tab.logs.push({ kind: "out", text: data.stdout.replace(/\\r?\\n$/, "") });
        if (data.stderr) tab.logs.push({ kind: "err", text: data.stderr.replace(/\\r?\\n$/, "") });
        if (!res.ok && data?.error?.message) tab.logs.push({ kind: "err", text: data.error.message });
      } catch (err) {
        tab.logs.push({ kind: "err", text: err?.message || String(err) });
      } finally {
        tab.busy = false;
        if (state.paneActiveTabId === tab.id) renderSplitPaneBody();
      }
    }

    function renderSplitPaneBody() {
      const body = el("paneBody");
      if (!body) return;
      if (state.browserEventSource) {
        try { state.browserEventSource.close(); } catch {}
        state.browserEventSource = null;
      }
      if (state.browserResizeObserver) {
        try { state.browserResizeObserver.disconnect(); } catch {}
        state.browserResizeObserver = null;
      }
      if (state.browserResizeTimer) {
        clearTimeout(state.browserResizeTimer);
        state.browserResizeTimer = null;
      }
      body.innerHTML = "";
      const tab = state.paneTabs.find((tb) => tb.id === state.paneActiveTabId);
      if (!tab) return;

      if (tab.type === "newtab") {
        const wrap = document.createElement("div");
        wrap.className = "pane-newtab";
        const inner = document.createElement("div");
        inner.className = "pane-newtab-inner";

        const omnibox = document.createElement("div");
        omnibox.className = "pane-omnibox";
        const sIcon = document.createElement("span");
        sIcon.className = "icon-slot";
        sIcon.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';
        const inp = document.createElement("input");
        inp.type = "text";
        inp.id = "paneLauncherInput";
        inp.placeholder = t("paneSearchPh");
        inp.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            const parsed = resolvePaneTargetToUrl(inp.value);
            if (!parsed) return;
            closeSplitPaneTab(tab.id);
            if (parsed.kind === "code_file") {
              openSplitPaneTab("files", { path: parsed.rawPath });
            } else {
              openSplitPaneTab("browser", { url: parsed.url, path: parsed.rawPath, title: parsed.title });
            }
          }
        });
        omnibox.appendChild(sIcon);
        omnibox.appendChild(inp);

        const openLbl = document.createElement("div");
        openLbl.className = "pane-open-heading";
        openLbl.textContent = t("paneOpenHeading");

        const grid = document.createElement("div");
        grid.className = "pane-cards-grid";
        const cards = [
          { type: "sidechat", label: t("paneCardSideChat") },
          { type: "page", label: t("paneCardPage") },
          { type: "terminal", label: t("paneCardTerminal") },
          { type: "files", label: t("paneCardFiles") },
        ];
        for (const c of cards) {
          const cardBtn = document.createElement("button");
          cardBtn.type = "button";
          cardBtn.className = "pane-launch-card";
          cardBtn.appendChild(makePaneIcon(c.type));
          const lbl = document.createElement("span");
          lbl.textContent = c.label;
          cardBtn.appendChild(lbl);
          cardBtn.addEventListener("click", (ev) => {
            if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
            const idx = state.paneTabs.findIndex((tb) => tb.id === tab.id);
            if (idx >= 0) state.paneTabs.splice(idx, 1);
            openSplitPaneTab(c.type);
          });
          grid.appendChild(cardBtn);
        }

        inner.appendChild(omnibox);
        inner.appendChild(openLbl);
        inner.appendChild(grid);
        wrap.appendChild(inner);
        body.appendChild(wrap);
        return;
      }

      if (tab.type === "browser") {
        const useLocalIframe = isLocalIframeTarget(tab.url, tab.path) || Boolean(tab.fallbackIframe);
        const bar = document.createElement("div");
        bar.className = "pane-browser-bar";

        const backBtn = document.createElement("button");
        backBtn.type = "button";
        backBtn.className = "icon-button small";
        backBtn.textContent = "←";
        backBtn.disabled = useLocalIframe ? (tab.histIdx || 0) <= 0 : !tab.canGoBack;
        backBtn.addEventListener("click", () => {
          if (!useLocalIframe) {
            void fetch("/api/browser/control", {
              method: "POST",
              headers: buildAuthHeaders({ "Content-Type": "application/json", "X-Dot-Astra-Csrf": BOOT.csrfToken }),
              body: JSON.stringify({ tabId: tab.id, command: "back" }),
            });
            return;
          }
          if (tab.histIdx > 0) {
            tab.histIdx--;
            tab.url = tab.history[tab.histIdx];
            renderSplitPaneBody();
          }
        });

        const fwdBtn = document.createElement("button");
        fwdBtn.type = "button";
        fwdBtn.className = "icon-button small";
        fwdBtn.textContent = "→";
        fwdBtn.disabled = useLocalIframe ? (tab.histIdx || 0) >= ((tab.history?.length || 1) - 1) : !tab.canGoForward;
        fwdBtn.addEventListener("click", () => {
          if (!useLocalIframe) {
            void fetch("/api/browser/control", {
              method: "POST",
              headers: buildAuthHeaders({ "Content-Type": "application/json", "X-Dot-Astra-Csrf": BOOT.csrfToken }),
              body: JSON.stringify({ tabId: tab.id, command: "forward" }),
            });
            return;
          }
          if (tab.histIdx < tab.history.length - 1) {
            tab.histIdx++;
            tab.url = tab.history[tab.histIdx];
            renderSplitPaneBody();
          }
        });

        const reloadBtn = document.createElement("button");
        reloadBtn.type = "button";
        reloadBtn.className = "icon-button small";
        reloadBtn.textContent = "↻";
        reloadBtn.addEventListener("click", () => {
          if (!useLocalIframe) {
            void fetch("/api/browser/control", {
              method: "POST",
              headers: buildAuthHeaders({ "Content-Type": "application/json", "X-Dot-Astra-Csrf": BOOT.csrfToken }),
              body: JSON.stringify({ tabId: tab.id, command: "reload" }),
            });
            return;
          }
          const fr = el("paneBrowserFrame");
          if (fr) fr.src = tab.url;
        });

        const urlPill = document.createElement("div");
        urlPill.className = "pane-url-pill";
        const urlInp = document.createElement("input");
        urlInp.type = "text";
        urlInp.id = "paneBrowserUrlInput";
        urlInp.value = tab.path || tab.url || "";
        urlInp.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            const parsed = resolvePaneTargetToUrl(urlInp.value);
            if (!parsed) return;
            if (parsed.kind === "code_file") {
              openSplitPaneTab("files", { path: parsed.rawPath });
              return;
            }
            tab.url = parsed.url;
            tab.path = parsed.rawPath || "";
            tab.title = parsed.title;
            tab.navigatedUrl = "";
            tab.fallbackIframe = false;
            tab.history = (tab.history || []).slice(0, (tab.histIdx || 0) + 1);
            tab.history.push(parsed.url);
            tab.histIdx = tab.history.length - 1;
            renderSplitPaneTabs();
            renderSplitPaneBody();
            syncPaneStateToServer();
          }
        });
        urlPill.appendChild(urlInp);

        const extBtn = document.createElement("button");
        extBtn.type = "button";
        extBtn.className = "icon-button small";
        extBtn.title = t("paneBrowserOpenExt");
        extBtn.textContent = "↗";
        extBtn.addEventListener("click", () => {
          if (typeof window !== "undefined" && typeof window.open === "function") {
            window.open(tab.url, "_blank", "noopener,noreferrer");
          }
        });

        bar.appendChild(backBtn);
        bar.appendChild(fwdBtn);
        bar.appendChild(reloadBtn);
        bar.appendChild(urlPill);
        bar.appendChild(extBtn);
        body.appendChild(bar);

        if (useLocalIframe) {
          if (tab.fallbackIframe && typeof tab.url === "string" && /^https?:\\/\\//i.test(tab.url)) {
            const hintBar = document.createElement("div");
            hintBar.className = "pane-browser-hint";
            const hs = document.createElement("span");
            hs.textContent = t("paneBrowserHint");
            const hBtn = document.createElement("button");
            hBtn.type = "button";
            hBtn.className = "folder-shortcut-btn";
            hBtn.textContent = t("paneBrowserOpenExt");
            hBtn.addEventListener("click", () => {
              if (typeof window !== "undefined" && typeof window.open === "function") {
                window.open(tab.url, "_blank", "noopener,noreferrer");
              }
            });
            hintBar.appendChild(hs);
            hintBar.appendChild(hBtn);
            body.appendChild(hintBar);
          }

          const frame = document.createElement("iframe");
          frame.id = "paneBrowserFrame";
          frame.className = "pane-browser-frame";
          if (typeof frame.setAttribute === "function") {
            frame.setAttribute("sandbox", "allow-scripts allow-forms allow-popups allow-modals allow-same-origin");
          }
          frame.src = tab.url;
          body.appendChild(frame);
          return;
        }

        // Live Interactive Edge/Chrome CDP Engine Viewport for external web URLs
        const vp = document.createElement("div");
        vp.id = "paneLiveViewport";
        vp.className = "pane-live-viewport";

        const img = document.createElement("img");
        img.id = "paneLiveImg";
        img.className = "pane-live-img";
        img.alt = tab.title || "Browser";
        if (typeof img.setAttribute === "function") img.setAttribute("draggable", "false");
        if (tab.latestFrame) img.src = "data:image/" + (tab.latestFormat || "png") + ";base64," + tab.latestFrame;

        const statusOverlay = document.createElement("div");
        statusOverlay.id = "paneLiveStatus";
        statusOverlay.className = "pane-live-status";
        statusOverlay.textContent = "Loading...";
        statusOverlay.style.display = tab.latestFrame ? "none" : "flex";

        const keySink = document.createElement("input");
        keySink.id = "paneLiveKeySink";
        keySink.type = "text";
        keySink.className = "sr-only";
        if (typeof keySink.setAttribute === "function") keySink.setAttribute("autocomplete", "off");

        const sendInput = (payload) => {
          fetch("/api/browser/input", {
            method: "POST",
            headers: buildAuthHeaders({
              "Content-Type": "application/json",
              "X-Dot-Astra-Csrf": BOOT.csrfToken,
            }),
            body: JSON.stringify({ tabId: tab.id, ...payload }),
          }).catch(() => {});
        };

        const mapPointer = (ev) => {
          if (typeof img.getBoundingClientRect !== "function") return { x: 0, y: 0 };
          const r = img.getBoundingClientRect();
          const fw = tab.frameW || Math.max(320, Math.round(r.width)) || 900;
          const fh = tab.frameH || Math.max(240, Math.round(r.height)) || 700;
          const x = Math.round(((ev.clientX - r.left) / Math.max(1, r.width)) * fw);
          const y = Math.round(((ev.clientY - r.top) / Math.max(1, r.height)) * fh);
          return { x: Math.max(0, Math.min(fw, x)), y: Math.max(0, Math.min(fh, y)) };
        };

        vp.addEventListener("pointerdown", (ev) => {
          if (!ev) return;
          if (typeof keySink.focus === "function") keySink.focus();
          const pt = mapPointer(ev);
          const button = ev.button === 2 ? "right" : ev.button === 1 ? "middle" : "left";
          sendInput({ type: "mouse", eventType: "mousePressed", x: pt.x, y: pt.y, button, clickCount: 1 });
        });
        vp.addEventListener("pointerup", (ev) => {
          if (!ev) return;
          const pt = mapPointer(ev);
          const button = ev.button === 2 ? "right" : ev.button === 1 ? "middle" : "left";
          sendInput({ type: "mouse", eventType: "mouseReleased", x: pt.x, y: pt.y, button, clickCount: 1 });
        });
        vp.addEventListener("wheel", (ev) => {
          if (!ev) return;
          if (typeof ev.preventDefault === "function") ev.preventDefault();
          const pt = mapPointer(ev);
          sendInput({
            type: "mouse",
            eventType: "mouseWheel",
            x: pt.x,
            y: pt.y,
            deltaX: ev.deltaX || 0,
            deltaY: ev.deltaY || 0,
          });
        });

        let isComposing = false;
        keySink.addEventListener("compositionstart", () => { isComposing = true; });
        keySink.addEventListener("compositionend", () => {
          isComposing = false;
          const txt = keySink.value;
          keySink.value = "";
          if (txt) sendInput({ type: "text", text: txt });
        });
        keySink.addEventListener("input", () => {
          if (isComposing) return;
          const txt = keySink.value;
          keySink.value = "";
          if (txt) sendInput({ type: "text", text: txt });
        });
        keySink.addEventListener("keydown", (ev) => {
          if (!ev || isComposing) return;
          const navKeys = new Set(["Enter", "Backspace", "Tab", "Escape", "Delete", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"]);
          if (navKeys.has(ev.key)) {
            if (typeof ev.preventDefault === "function") ev.preventDefault();
            sendInput({ type: "key", eventType: "rawKeyDown", key: ev.key, code: ev.code || "", keyCode: ev.keyCode || 0 });
            sendInput({ type: "key", eventType: "keyUp", key: ev.key, code: ev.code || "", keyCode: ev.keyCode || 0 });
          }
        });

        vp.appendChild(img);
        vp.appendChild(statusOverlay);
        vp.appendChild(keySink);
        body.appendChild(vp);

        if (typeof EventSource !== "undefined") {
          const es = new EventSource("/api/browser/stream?tabId=" + encodeURIComponent(tab.id));
          state.browserEventSource = es;
          es.addEventListener("frame", (ev) => {
            try {
              const d = JSON.parse(ev.data || "{}");
              if (d.data) {
                tab.latestFrame = d.data;
                tab.latestFormat = d.format || "png";
                if (d.width) tab.frameW = d.width;
                if (d.height) tab.frameH = d.height;
                img.src = "data:image/" + tab.latestFormat + ";base64," + d.data;
                statusOverlay.style.display = "none";
              }
            } catch {}
          });
          es.addEventListener("meta", (ev) => {
            try {
              const m = JSON.parse(ev.data || "{}");
              if (m.url && m.url !== "about:blank") {
                tab.url = m.url;
                if (typeof document !== "undefined" && document.activeElement !== urlInp) {
                  urlInp.value = m.url;
                }
              }
              if (m.title) tab.title = m.title;
              if (typeof m.canGoBack === "boolean") {
                tab.canGoBack = m.canGoBack;
                backBtn.disabled = !m.canGoBack;
              }
              if (typeof m.canGoForward === "boolean") {
                tab.canGoForward = m.canGoForward;
                fwdBtn.disabled = !m.canGoForward;
              }
              renderSplitPaneTabs();
            } catch {}
          });
        }

        if (typeof ResizeObserver !== "undefined") {
          try {
            const ro = new ResizeObserver(() => scheduleLiveBrowserResize(vp, tab));
            ro.observe(vp);
            state.browserResizeObserver = ro;
          } catch {}
        }

        if (tab.navigatedUrl !== tab.url) {
          tab.navigatedUrl = tab.url;
          let vpW = 900;
          let vpH = 680;
          if (typeof vp.getBoundingClientRect === "function") {
            const vr = vp.getBoundingClientRect();
            if (vr.width > 120 && vr.height > 120) {
              vpW = Math.round(vr.width);
              vpH = Math.round(vr.height);
            } else if (typeof body.getBoundingClientRect === "function") {
              const br = body.getBoundingClientRect();
              if (br.width > 200) vpW = Math.round(br.width);
              if (br.height > 200) vpH = Math.round(br.height - 46);
            }
          } else if (typeof body.getBoundingClientRect === "function") {
            const br = body.getBoundingClientRect();
            if (br.width > 200) vpW = Math.round(br.width);
            if (br.height > 200) vpH = Math.round(br.height - 46);
          }
          const reqDpr = getTargetBrowserDpr();
          tab.frameW = vpW;
          tab.frameH = vpH;
          tab.lastReqW = vpW;
          tab.lastReqH = vpH;
          tab.lastReqDpr = reqDpr;
          fetch("/api/browser/navigate", {
            method: "POST",
            headers: buildAuthHeaders({
              "Content-Type": "application/json",
              "X-Dot-Astra-Csrf": BOOT.csrfToken,
            }),
            body: JSON.stringify({ tabId: tab.id, url: tab.url, width: vpW, height: vpH, dpr: reqDpr }),
          }).then(async (res) => {
            if (!res.ok) {
              const errJson = await res.json().catch(() => null);
              if (errJson?.available === false) {
                tab.fallbackIframe = true;
                if (state.paneActiveTabId === tab.id) renderSplitPaneBody();
              }
              return;
            }
            const info = await res.json().catch(() => null);
            if (info && info.title) {
              tab.title = info.title;
              if (info.url) {
                tab.url = info.url;
                if (typeof document !== "undefined" && document.activeElement !== urlInp) urlInp.value = info.url;
              }
              renderSplitPaneTabs();
            }
          }).catch(() => {});
        }
        return;
      }

      if (tab.type === "sidechat") {
        const wrap = document.createElement("div");
        wrap.className = "pane-sidechat-wrap";
        const scScroll = document.createElement("div");
        scScroll.className = "pane-sidechat-scroll";
        scScroll.id = "paneSideChatMessages";

        if (!tab.messages || tab.messages.length === 0) {
          const empty = document.createElement("div");
          empty.className = "pane-sidechat-empty";
          const h = document.createElement("strong");
          h.style.fontSize = "16px";
          h.textContent = t("paneCardSideChat");
          const sub = document.createElement("small");
          sub.textContent = t("paneSideChatSub");
          empty.appendChild(h);
          empty.appendChild(sub);
          scScroll.appendChild(empty);
        } else {
          for (const m of tab.messages) {
            const b = document.createElement("div");
            b.className = "msg " + m.role;
            const c = document.createElement("div");
            if (m.role === "user") {
              c.className = "msg-body";
              c.textContent = m.content;
            } else {
              c.className = "msg-content";
              renderFormattedContent(c, m.content);
            }
            b.appendChild(c);
            scScroll.appendChild(b);
          }
        }

        const dock = document.createElement("div");
        dock.className = "pane-sidechat-dock";
        const box = document.createElement("div");
        box.className = "pane-sidechat-box";
        const ta = document.createElement("textarea");
        ta.id = "paneSideChatInput";
        ta.placeholder = t("paneSideChatPh");
        const sendB = document.createElement("button");
        sendB.type = "button";
        sendB.className = "send-btn";
        sendB.disabled = Boolean(tab.busy);
        sendB.innerHTML = '<span class="icon-slot"><svg viewBox="0 0 24 24"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg></span>';
        const submitSide = () => {
          const val = ta.value;
          if (!val.trim()) return;
          ta.value = "";
          void sendSideChatTurn(tab, val);
        };
        sendB.addEventListener("click", submitSide);
        ta.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" && !ev.shiftKey) {
            ev.preventDefault();
            submitSide();
          }
        });
        box.appendChild(ta);
        box.appendChild(sendB);
        dock.appendChild(box);
        wrap.appendChild(scScroll);
        wrap.appendChild(dock);
        body.appendChild(wrap);
        return;
      }

      if (tab.type === "page") {
        const wrap = document.createElement("div");
        wrap.className = "pane-page-wrap";

        const toolbar = document.createElement("div");
        toolbar.className = "pane-page-toolbar";
        const savePageDraft = () => {
          try {
            if (typeof localStorage !== "undefined") {
              localStorage.setItem("codex_unlimit_page_draft", JSON.stringify({ title: tab.title, content: tab.content }));
            }
          } catch {}
        };
        const titleInp = document.createElement("input");
        titleInp.type = "text";
        titleInp.className = "pane-page-title";
        titleInp.value = tab.title || t("paneUntitledPage");
        titleInp.addEventListener("input", () => {
          tab.title = titleInp.value || t("paneUntitledPage");
          renderSplitPaneTabs();
          savePageDraft();
        });

        const editor = document.createElement("textarea");
        editor.className = "pane-page-editor";
        editor.placeholder = t("panePagePh");
        editor.value = tab.content || "";
        editor.addEventListener("input", () => {
          tab.content = editor.value;
          savePageDraft();
        });

        const inserts = [
          { label: "H1", snippet: "# Heading\\n" },
          { label: "☑", snippet: "- [ ] Task item\\n" },
          { label: "</>", snippet: "\\n\`\`\`\\n\\n\`\`\`\\n" },
        ];
        for (const ins of inserts) {
          const tb = document.createElement("button");
          tb.type = "button";
          tb.className = "icon-button small";
          tb.textContent = ins.label;
          tb.addEventListener("click", () => {
            tab.content = (tab.content ? tab.content + "\\n" : "") + ins.snippet;
            editor.value = tab.content;
            savePageDraft();
          });
          toolbar.appendChild(tb);
        }

        const tmplRow = document.createElement("div");
        tmplRow.className = "pane-page-templates";
        const templates = [
          { label: t("paneTmplTodo"), title: t("paneTmplTodo"), body: "- [ ] First priority\\n- [ ] Verification check\\n" },
          { label: t("paneTmplProj"), title: t("paneTmplProj"), body: "## Milestones\\n- Phase 1: Research\\n- Phase 2: Implementation\\n" },
          { label: t("paneTmplWeekly"), title: t("paneTmplWeekly"), body: "## Progress\\n- Completed:\\n- Next:\\n" },
          { label: t("paneTmplFeedback"), title: t("paneTmplFeedback"), body: "## Items\\n1. Issue / Observation\\n" },
        ];
        for (const tm of templates) {
          const pBtn = document.createElement("button");
          pBtn.type = "button";
          pBtn.className = "pane-tmpl-pill";
          pBtn.textContent = tm.label;
          pBtn.addEventListener("click", () => {
            tab.title = tm.title;
            tab.content = tm.body;
            titleInp.value = tab.title;
            editor.value = tab.content;
            renderSplitPaneTabs();
            savePageDraft();
          });
          tmplRow.appendChild(pBtn);
        }

        wrap.appendChild(toolbar);
        wrap.appendChild(titleInp);
        wrap.appendChild(tmplRow);
        wrap.appendChild(editor);
        body.appendChild(wrap);
        return;
      }

      if (tab.type === "terminal") {
        const wrap = document.createElement("div");
        wrap.className = "pane-term-wrap";
        const out = document.createElement("div");
        out.className = "pane-term-output";
        for (const lg of tab.logs || []) {
          const lineDiv = document.createElement("div");
          if (lg.kind === "err") lineDiv.style.color = "var(--app-danger)";
          else if (lg.kind === "cmd") lineDiv.style.fontWeight = "600";
          lineDiv.textContent = lg.text;
          out.appendChild(lineDiv);
        }

        const inRow = document.createElement("div");
        inRow.className = "pane-term-inputrow";
        const pr = document.createElement("span");
        pr.className = "pane-term-prompt";
        pr.textContent = "PS " + (tab.cwd || getActiveWorkspaceDir() || BOOT.cliDir) + ">";
        const tInp = document.createElement("input");
        tInp.type = "text";
        tInp.id = "paneTerminalInput";
        tInp.className = "pane-term-input";
        tInp.placeholder = "dir, git status, node -v...";
        tInp.disabled = Boolean(tab.busy);
        tInp.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            const c = tInp.value;
            tInp.value = "";
            void runPaneTerminalCommand(tab, c);
          } else if (ev.key === "ArrowUp" && state.terminalHistory.length > 0) {
            ev.preventDefault();
            state.terminalHistIdx = Math.max(0, state.terminalHistIdx - 1);
            tInp.value = state.terminalHistory[state.terminalHistIdx] || "";
          } else if (ev.key === "ArrowDown" && state.terminalHistory.length > 0) {
            ev.preventDefault();
            state.terminalHistIdx = Math.min(state.terminalHistory.length, state.terminalHistIdx + 1);
            tInp.value = state.terminalHistory[state.terminalHistIdx] || "";
          }
        });
        inRow.appendChild(pr);
        inRow.appendChild(tInp);
        wrap.appendChild(out);
        wrap.appendChild(inRow);
        body.appendChild(wrap);
        out.scrollTop = out.scrollHeight;
        return;
      }

      if (tab.type === "files") {
        const wrap = document.createElement("div");
        wrap.className = "pane-files-wrap";

        const viewer = document.createElement("div");
        viewer.className = "pane-file-viewer";
        const fTool = document.createElement("div");
        fTool.className = "pane-file-toolbar";
        const bc = document.createElement("span");
        bc.className = "pane-breadcrumb";
        bc.textContent = tab.path || tab.rootDir || BOOT.cliDir;
        fTool.appendChild(bc);

        if (tab.fileData && !tab.fileData.isBinary) {
          const actions = document.createElement("div");
          actions.style.display = "flex";
          actions.style.gap = "6px";
          if (/\\.(?:html?|svg)$/i.test(tab.path || "")) {
            const prevBtn = document.createElement("button");
            prevBtn.type = "button";
            prevBtn.className = "btn";
            prevBtn.textContent = t("paneBrowserPreviewBtn");
            prevBtn.addEventListener("click", () => {
              openSplitPaneTab("browser", {
                url: "/api/fs/raw?path=" + encodeURIComponent(tab.path),
                path: tab.path,
                title: folderBaseName(tab.path),
              });
            });
            actions.appendChild(prevBtn);
          }
          const cpBtn = document.createElement("button");
          cpBtn.type = "button";
          cpBtn.className = "btn";
          cpBtn.textContent = t("copy");
          cpBtn.addEventListener("click", () => copyText(tab.fileData.content || "", cpBtn));
          actions.appendChild(cpBtn);
          fTool.appendChild(actions);
        }
        viewer.appendChild(fTool);

        if (tab.fileData && !tab.fileData.isBinary) {
          const sc = document.createElement("div");
          sc.className = "pane-code-scroll";
          const lines = String(tab.fileData.content || "").replace(/\\r\\n/g, "\\n").split("\\n");
          for (let i = 0; i < lines.length; i++) {
            const ln = document.createElement("div");
            ln.className = "pane-code-line";
            const no = document.createElement("span");
            no.className = "pane-line-no";
            no.textContent = String(i + 1);
            const codeTxt = document.createElement("span");
            codeTxt.textContent = lines[i];
            ln.appendChild(no);
            ln.appendChild(codeTxt);
            sc.appendChild(ln);
          }
          viewer.appendChild(sc);
        } else {
          const empty = document.createElement("div");
          empty.className = "pane-file-empty";
          empty.innerHTML = '<span class="icon-slot" style="width:28px;height:28px;">' + PANE_TAB_ICONS.files + '</span>';
          const st = document.createElement("strong");
          st.textContent = t("paneFilesEmptyTitle");
          const sm = document.createElement("small");
          sm.textContent = t("paneFilesEmptySub");
          empty.appendChild(st);
          empty.appendChild(sm);
          viewer.appendChild(empty);
        }

        const treeCol = document.createElement("div");
        treeCol.className = "pane-file-tree-col";
        const tSearch = document.createElement("div");
        tSearch.className = "pane-tree-search";
        const fInp = document.createElement("input");
        fInp.type = "search";
        fInp.placeholder = t("paneFilesFilterPh");
        fInp.value = state.filesFilter || "";
        fInp.addEventListener("input", () => {
          state.filesFilter = fInp.value || "";
          void loadWorkspaceTreeForPane(tab.rootDir);
        });
        const refB = document.createElement("button");
        refB.type = "button";
        refB.className = "icon-button small";
        refB.textContent = "↻";
        refB.addEventListener("click", () => void loadWorkspaceTreeForPane(tab.rootDir));
        tSearch.appendChild(fInp);
        tSearch.appendChild(refB);

        const tList = document.createElement("div");
        tList.className = "pane-tree-list";
        tList.id = "paneTreeList";
        treeCol.appendChild(tSearch);
        treeCol.appendChild(tList);

        wrap.appendChild(viewer);
        wrap.appendChild(treeCol);
        body.appendChild(wrap);
        renderFilesTreeColumn();
      }
    }

    function handleIncomingPaneAction(evt) {
      if (!evt || !evt.action) return;
      const act = evt.action;
      if (act === "toggle_pane") {
        toggleSplitPane(typeof evt.open === "boolean" ? evt.open : null);
      } else if (act === "open_url" || act === "navigate") {
        if (evt.url) {
          openSplitPaneTab("browser", {
            url: evt.url,
            path: evt.path || "",
            title: evt.title || folderBaseName(evt.path || "") || "Browser",
          });
        }
      } else if (act === "open_file") {
        if (evt.path) openSplitPaneTab("files", { path: evt.path });
      } else if (act === "open_side_chat") {
        openSplitPaneTab("sidechat", { title: evt.title });
      } else if (act === "open_page") {
        openSplitPaneTab("page", { title: evt.title, content: evt.content || "" });
      } else if (act === "open_terminal") {
        openSplitPaneTab("terminal", { cwd: evt.path });
      } else if (act === "reload") {
        const fr = el("paneBrowserFrame");
        if (fr && fr.src) fr.src = fr.src;
      } else if (act === "close_tab") {
        closeSplitPaneTab(evt.tabId || state.paneActiveTabId);
      }
    }

    el("toggleSplitPaneBtn")?.addEventListener("click", () => toggleSplitPane());
    el("paneCloseBtn")?.addEventListener("click", () => toggleSplitPane(false));
    el("paneAddTabBtn")?.addEventListener("click", () => openSplitPaneTab("newtab"));
    el("paneMaxBtn")?.addEventListener("click", () => {
      state.paneMaximized = !state.paneMaximized;
      safeSetClass(document.body, state.paneMaximized, "pane-maximized");
      scheduleActiveLiveBrowserResize(false);
    });

    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("resize", () => {
        repositionOpenPopovers();
        scheduleActiveLiveBrowserResize(false);
      });
    }

    (function wireSplitPaneResizer() {
      const resizer = el("splitResizer");
      const sheetWs = el("sheetWorkspace");
      const paneEl = el("splitPane");
      if (!resizer || !sheetWs || !paneEl || typeof resizer.addEventListener !== "function") return;
      let dragging = false;
      resizer.addEventListener("pointerdown", (ev) => {
        if (!ev) return;
        dragging = true;
        safeSetClass(resizer, true, "dragging");
        if (typeof resizer.setPointerCapture === "function" && ev.pointerId !== undefined) {
          try { resizer.setPointerCapture(ev.pointerId); } catch {}
        }
      });
      resizer.addEventListener("pointermove", (ev) => {
        if (!dragging || !ev || typeof sheetWs.getBoundingClientRect !== "function") return;
        const rect = sheetWs.getBoundingClientRect();
        if (rect.width <= 0) return;
        const minLeft = 280;
        const minRight = 280;
        const clampedRight = Math.max(minRight, Math.min(Math.max(minRight, rect.width - minLeft), rect.right - ev.clientX));
        const pct = (clampedRight / rect.width) * 100;
        state.paneWidthPct = pct;
        if (paneEl.style && typeof paneEl.style.setProperty === "function") {
          paneEl.style.setProperty("--split-w", pct.toFixed(1) + "%");
        }
        repositionOpenPopovers();
        scheduleActiveLiveBrowserResize(false);
      });
      const stopResize = () => {
        if (!dragging) return;
        dragging = false;
        safeSetClass(resizer, false, "dragging");
        scheduleActiveLiveBrowserResize(true);
      };
      resizer.addEventListener("pointerup", stopResize);
      resizer.addEventListener("pointercancel", stopResize);
    })();

    if (typeof EventSource !== "undefined") {
      try {
        const es = new EventSource("/api/pane/events");
        es.addEventListener("pane", (ev) => {
          try {
            const payload = JSON.parse(ev.data || "{}");
            handleIncomingPaneAction(payload);
          } catch {}
        });
      } catch {}
    }

    el("sendBtn").addEventListener("click", () => void sendChatTurn());
    el("stopBtn").addEventListener("click", () => {
      const activeId = state.activeWbTurnId;
      if (activeId) {
        try {
          Promise.resolve(
            fetch("/api/turns/cancel", {
              method: "POST",
              headers: buildAuthHeaders({
                "Content-Type": "application/json",
                "X-Dot-Astra-Csrf": BOOT.csrfToken,
              }),
              body: JSON.stringify({ id: activeId }),
            }),
          ).catch(() => {});
        } catch {}
      }
      state.abortCtl?.abort();
    });
    el("clearChatBtn").addEventListener("click", () => startNewChat());
    el("promptInput").addEventListener("input", () => {
      const val = String(el("promptInput")?.value || "");
      if ((val.startsWith("/") || val.startsWith("$")) && !val.includes("\\n") && !val.includes(" ")) {
        if (!state.slashOpen) {
          openSlashPalette(val.startsWith("$") ? "skills" : "root");
        } else {
          state.slashIndex = 0;
          renderSlashPalette();
        }
      } else if (state.slashOpen) {
        closeSlashPalette();
      }
    });
    el("promptInput").addEventListener("keydown", (ev) => {
      if (state.slashOpen && state.slashVisibleItems.length > 0) {
        if (ev.key === "ArrowDown") {
          ev.preventDefault();
          state.slashIndex = (state.slashIndex + 1) % state.slashVisibleItems.length;
          renderSlashPalette();
          return;
        }
        if (ev.key === "ArrowUp") {
          ev.preventDefault();
          state.slashIndex = (state.slashIndex - 1 + state.slashVisibleItems.length) % state.slashVisibleItems.length;
          renderSlashPalette();
          return;
        }
        if (ev.key === "Enter" || ev.key === "Tab") {
          ev.preventDefault();
          const chosen = state.slashVisibleItems[state.slashIndex];
          if (chosen && typeof chosen.run === "function") chosen.run();
          return;
        }
        if (ev.key === "Escape") {
          ev.preventDefault();
          closeSlashPalette();
          return;
        }
      }
      if (ev.key === "Enter" && (!ev.shiftKey || ev.ctrlKey || ev.metaKey)) {
        ev.preventDefault();
        void sendChatTurn();
      }
    });
    el("refreshQuotaBtn").addEventListener("click", () => void refreshQuota({ checkDelta: false }));

    if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
      document.addEventListener("click", (ev) => {
        const target = ev?.target;
        if (!target || typeof target.closest !== "function") return;
        if (!target.closest("#slashPalette") && !target.closest("#promptInput") && !target.closest("#plusSlashBtn")) {
          closeSlashPalette();
        }
        if (!target.closest("#modelMenu") && !target.closest("#parallelChip") && !target.closest("#railParallelBtn") && !target.closest("#sidebarDotRow")) {
          toggleParallelPopover(false);
        }
        if (!target.closest("#plusMenu") && !target.closest("#plusToggleBtn")) {
          togglePlusMenu(false);
        }
        if (!target.closest("#approvalMenu") && !target.closest("#workspaceQuickBtn")) {
          safeSetClass(el("approvalMenu"), false, "open");
        }
        if (!target.closest("#accountMenu") && !target.closest("#accountBtn") && !target.closest("#railStatusBtn")) {
          safeSetClass(el("accountMenu"), false, "open");
        }
        if (!target.closest("#usageMenu") && !target.closest("#railUsageBtn")) {
          safeSetClass(el("usageMenu"), false, "open");
          safeSetClass(el("railUsageBtn"), false, "open");
        }
        if (!target.closest("#computerMenu") && !target.closest("#pcInfoChip")) {
          safeSetClass(el("computerMenu"), false, "open");
        }
      });

      document.addEventListener("keydown", (ev) => {
        if ((ev.ctrlKey || ev.metaKey) && ev.shiftKey && String(ev.key || "").toLowerCase() === "b") {
          if (typeof ev.preventDefault === "function") ev.preventDefault();
          toggleSplitPane();
        }
        if ((ev.ctrlKey || ev.metaKey) && ev.key === ",") {
          ev.preventDefault();
          openSettingsSection();
        }
        if (ev.key === "Escape") {
          closeFolderDialog();
          toggleParallelPopover(false);
          togglePlusMenu(false);
          safeSetClass(el("approvalMenu"), false, "open");
          safeSetClass(el("accountMenu"), false, "open");
          safeSetClass(el("usageMenu"), false, "open");
          safeSetClass(el("computerMenu"), false, "open");
        }
      });
    }

    try {
      if (typeof window !== "undefined" && window.location && typeof window.location.search === "string") {
        const params = new URLSearchParams(window.location.search);
        if (params.get("view") === "settings") {
          setView("settings");
        }
      }
    } catch {}

    async function checkAppUpdate() {
      try {
        const res = await fetch("/api/update-check", { headers: buildAuthHeaders() });
        if (!res.ok) return;
        const data = await res.json();
        const btn = el("railStatusBtn");
        if (data?.hasUpdate && (data.downloadUrl || data.releaseUrl)) {
          state.updateInfo = data;
          if (btn) {
            safeSetClass(btn, true, "has-update");
            if (typeof btn.setAttribute === "function") btn.setAttribute("title", t("updateAvailFmt", { v: data.latestVersion || "" }));
          }
        } else {
          state.updateInfo = null;
          if (btn) safeSetClass(btn, false, "has-update");
        }
      } catch {}
    }

    try {
      if (typeof localStorage !== "undefined" && el("systemInput")) {
        const savedSys = localStorage.getItem("dot_astra_sys_prompt");
        if (savedSys && !el("systemInput").value) {
          el("systemInput").value = savedSys;
        }
      }
    } catch {}
    syncSysPresetUi();
    applyI18n();
    renderSnippets();
    void refreshHealth();
    void checkAppUpdate();
    void refreshModelsDropdown();
    void refreshQuota();
    void refreshCodexStatus();
    void refreshSettings(true);
    void refreshComputers(false);
    void syncThreadsFromServer();
    void refreshLocalSkills();
    setInterval(() => { void refreshHealth(); }, 8000);
  </script>
</body>
</html>`;
}
