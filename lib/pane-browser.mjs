import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function findLocalChromiumExecutable() {
  const candidates = [];
  if (process.env.DOT_ASTRA_BROWSER_EXE) {
    candidates.push(process.env.DOT_ASTRA_BROWSER_EXE);
  }
  if (process.platform === "win32") {
    const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    candidates.push(
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      path.join(localApp, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(localApp, "Microsoft", "Edge", "Application", "msedge.exe"),
    );
  } else if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    );
  } else {
    candidates.push(
      "/usr/bin/google-chrome",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/usr/bin/microsoft-edge",
    );
  }
  for (const p of candidates) {
    try {
      if (p && fs.existsSync(p) && fs.statSync(p).isFile()) return p;
    } catch {}
  }
  return "";
}

async function getFreeLoopbackPort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

class TabCdpSession {
  constructor({ tabId, targetId, wsUrl, width = 900, height = 700, dpr = 2 }) {
    this.tabId = tabId;
    this.targetId = targetId;
    this.wsUrl = wsUrl;
    this.ws = null;
    this.seq = 0;
    this.pending = new Map();
    this.sseClients = new Set();
    this.latestFrame = null;
    this.closed = false;
    const cleanDpr = Math.max(1, Math.min(2, Number(dpr) || 2));
    this.meta = {
      url: "about:blank",
      title: "",
      canGoBack: false,
      canGoForward: false,
      width,
      height,
      dpr: cleanDpr,
    };
    this._metaRefreshTimer = null;
    this._crispTimer = null;
    this._pollTimer = null;
    this._crispInFlight = false;
    this._crispQueued = false;
    this._lastCrispAt = 0;
  }

  async connect() {
    if (this.ws && this.ws.readyState === 1) return;
    const WsImpl = globalThis.WebSocket;
    if (!WsImpl) throw new Error("Global WebSocket is unavailable in this Node runtime");
    const ws = new WsImpl(this.wsUrl);
    this.ws = ws;
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", () => reject(new Error("CDP WebSocket failed to connect")), {
        once: true,
      });
    });

    ws.addEventListener("message", (ev) => {
      let msg;
      try {
        msg = JSON.parse(String(ev.data || "{}"));
      } catch {
        return;
      }
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject, timer } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (timer) clearTimeout(timer);
        if (msg.error) {
          reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        } else {
          resolve(msg.result);
        }
        return;
      }

      if (
        msg.method === "Page.frameNavigated" ||
        msg.method === "Page.navigatedWithinDocument" ||
        msg.method === "Page.loadEventFired"
      ) {
        if (this.latestFrame) this.latestFrame.hiRes = false;
        this._scheduleMetaRefresh();
        this._scheduleCrispCapture(80, true);
      }
    });

    ws.addEventListener("close", () => {
      for (const [, entry] of this.pending.entries()) {
        if (entry.timer) clearTimeout(entry.timer);
        entry.reject(new Error("CDP WebSocket closed"));
      }
      this.pending.clear();
    });

    await this.send("Page.enable");
    await this.send("Runtime.enable");
    await this.send("Network.enable").catch(() => {});
    try {
      const verRes = await this.send("Browser.getVersion").catch(() => null);
      const rawUa = String(verRes?.userAgent || "");
      const cleanUa = rawUa ? rawUa.replace(/HeadlessChrome\//g, "Chrome/") : "";
      if (cleanUa) {
        await this.send("Network.setUserAgentOverride", { userAgent: cleanUa }).catch(() => {});
      }
    } catch {}
    await this.applyViewport(this.meta.width, this.meta.height, true, this.meta.dpr);
  }

  send(method, params = {}, timeoutMs = 15_000) {
    if (!this.ws || this.ws.readyState !== 1) {
      return Promise.reject(new Error("CDP session not connected"));
    }
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP call ${method} timed out`));
        }
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async applyViewport(width = 900, height = 700, forceCapture = false, dpr = this.meta.dpr) {
    const w = Math.max(260, Math.min(2400, Math.round(Number(width) || 900)));
    const h = Math.max(220, Math.min(1800, Math.round(Number(height) || 700)));
    const scale = Math.max(1, Math.min(2, Number(dpr) || this.meta.dpr || 2));
    const changed = w !== this.meta.width || h !== this.meta.height || scale !== this.meta.dpr;
    this.meta.width = w;
    this.meta.height = h;
    this.meta.dpr = scale;
    if (changed || forceCapture) {
      if (this.latestFrame) this.latestFrame.hiRes = false;
      this._lastCrispAt = 0;
      await this.send("Emulation.clearDeviceMetricsOverride").catch(() => {});
      await this.send("Emulation.setDeviceMetricsOverride", {
        width: w,
        height: h,
        deviceScaleFactor: scale,
        mobile: w < 500,
      });
      await sleep(90);
      await this.captureCrispFrame(true);
      this._scheduleCrispCapture(220, true);
    }
  }

  _scheduleCrispCapture(delayMs = 100, force = false) {
    if (this.closed) return;
    if (this._crispTimer) {
      if (!force) return;
      clearTimeout(this._crispTimer);
    }
    this._crispTimer = setTimeout(() => {
      this._crispTimer = null;
      this.captureCrispFrame(force).catch(() => {});
    }, delayMs);
    this._crispTimer.unref?.();
  }

  async captureCrispFrame(forceBroadcast = false) {
    if (this.closed || !this.ws || this.ws.readyState !== 1) return;
    if (this._crispInFlight) {
      this._crispQueued = true;
      return;
    }
    this._crispInFlight = true;
    try {
      const w = this.meta.width || 900;
      const h = this.meta.height || 700;
      const dpr = this.meta.dpr || 2;
      const metrics = await this.send("Page.getLayoutMetrics", {}, 1500).catch(() => null);
      const vp = metrics?.cssLayoutViewport || metrics?.layoutViewport || {};
      const scrollX = Math.max(0, Math.round(Number(vp.pageX) || 0));
      const scrollY = Math.max(0, Math.round(Number(vp.pageY) || 0));
      const snap = await this.send("Page.captureScreenshot", {
        format: "png",
        clip: { x: scrollX, y: scrollY, width: w, height: h, scale: 1 },
      }).catch(() => null);
      if (snap?.data && !this.closed) {
        if (
          !forceBroadcast &&
          this.latestFrame?.data === snap.data &&
          this.latestFrame.width === w &&
          this.latestFrame.height === h
        ) {
          return;
        }
        this._lastCrispAt = Date.now();
        this.latestFrame = {
          data: snap.data,
          format: "png",
          width: w,
          height: h,
          dpr,
          hiRes: true,
          timestamp: this._lastCrispAt,
        };
        this._broadcast("frame", { data: snap.data, format: "png", width: w, height: h, dpr });
      }
    } finally {
      this._crispInFlight = false;
      if (this._crispQueued && !this.closed) {
        this._crispQueued = false;
        this.captureCrispFrame(false).catch(() => {});
      }
    }
  }

  _ensurePollTimer() {
    if (this.closed || this._pollTimer || this.sseClients.size === 0) return;
    this._pollTimer = setInterval(() => {
      if (this.closed || this.sseClients.size === 0) {
        this._stopPollTimer();
        return;
      }
      this.captureCrispFrame(false).catch(() => {});
    }, 550);
    this._pollTimer.unref?.();
  }

  _stopPollTimer() {
    if (this._pollTimer) {
      clearInterval(this._pollTimer);
      this._pollTimer = null;
    }
  }

  _scheduleMetaRefresh() {
    if (this._metaRefreshTimer) return;
    this._metaRefreshTimer = setTimeout(() => {
      this._metaRefreshTimer = null;
      this.refreshMeta().catch(() => {});
    }, 120);
  }

  async refreshMeta() {
    if (this.closed || !this.ws || this.ws.readyState !== 1) return this.meta;
    try {
      const [hist, titleEval] = await Promise.all([
        this.send("Page.getNavigationHistory").catch(() => null),
        this.send("Runtime.evaluate", {
          expression: "({ title: document.title, url: location.href })",
          returnByValue: true,
        }).catch(() => null),
      ]);
      const curIdx = Number(hist?.currentIndex ?? 0);
      const entries = Array.isArray(hist?.entries) ? hist.entries : [];
      const curEntry = entries[curIdx] || {};
      const val = titleEval?.result?.value || {};
      this.meta.url = String(val.url || curEntry.url || this.meta.url || "");
      this.meta.title = String(val.title || curEntry.title || this.meta.title || "");
      this.meta.canGoBack = curIdx > 0;
      this.meta.canGoForward = curIdx >= 0 && curIdx < entries.length - 1;
      this._broadcast("meta", { ...this.meta });
    } catch {}
    return { ...this.meta };
  }

  _broadcast(eventName, payload) {
    if (this.sseClients.size === 0) return;
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of this.sseClients) {
      if (!res.writableEnded) {
        try {
          res.write(frame);
        } catch {}
      }
    }
  }

  close() {
    this.closed = true;
    if (this._metaRefreshTimer) {
      clearTimeout(this._metaRefreshTimer);
      this._metaRefreshTimer = null;
    }
    if (this._crispTimer) {
      clearTimeout(this._crispTimer);
      this._crispTimer = null;
    }
    this._stopPollTimer();
    try {
      this.ws?.close();
    } catch {}
    this.ws = null;
  }
}

const DEFAULT_PANE_PROFILE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  ".pane-browser-profile",
);

export class PaneBrowserManager {
  constructor({ executablePath = findLocalChromiumExecutable(), maxTabs = 6, profileDir = DEFAULT_PANE_PROFILE_DIR } = {}) {
    this.executablePath = String(executablePath || "").trim();
    this.maxTabs = Math.max(1, Math.min(12, Number(maxTabs) || 6));
    this.profileDir = String(profileDir || "").trim();
    this.tabs = new Map();
    this._proc = null;
    this._port = 0;
    this._userDataDir = "";
    this._isTempProfile = false;
    this._launchPromise = null;
    this._initialTargetClaimed = false;
  }

  isAvailable() {
    return Boolean(this.executablePath);
  }

  async _ensureBrowser() {
    if (!this.isAvailable()) {
      const err = new Error("No local Chromium/Edge executable found on this system.");
      err.code = "chromium_not_found";
      throw err;
    }
    if (this._proc && this._proc.exitCode === null && this._port > 0) {
      return this._port;
    }
    if (this._launchPromise) return this._launchPromise;

    this._launchPromise = (async () => {
      const port = await getFreeLoopbackPort();
      let userDataDir = "";
      let isTempProfile = false;
      if (this.profileDir) {
        try {
          fs.mkdirSync(this.profileDir, { recursive: true });
          userDataDir = this.profileDir;
        } catch {}
      }
      if (!userDataDir) {
        userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "codex-unlimit-pane-"));
        isTempProfile = true;
      }
      const proc = spawn(
        this.executablePath,
        [
          "--headless=new",
          "--disable-gpu",
          "--no-first-run",
          "--no-default-browser-check",
          "--disable-background-networking",
          "--disable-blink-features=AutomationControlled",
          "--lang=zh-TW",
          `--remote-debugging-port=${port}`,
          `--user-data-dir=${userDataDir}`,
          "--window-size=1024,768",
          "about:blank",
        ],
        { stdio: "ignore", windowsHide: true },
      );

      this._proc = proc;
      this._port = port;
      this._userDataDir = userDataDir;
      this._isTempProfile = isTempProfile;
      this._initialTargetClaimed = false;

      proc.once("exit", () => {
        if (this._proc === proc) {
          for (const t of this.tabs.values()) t.close();
          this.tabs.clear();
          this._proc = null;
          this._port = 0;
          this._initialTargetClaimed = false;
        }
      });

      for (let i = 0; i < 45; i++) {
        if (proc.exitCode !== null) {
          throw new Error(`Headless browser exited prematurely (code=${proc.exitCode})`);
        }
        try {
          const res = await fetch(`http://127.0.0.1:${port}/json/version`);
          if (res.ok) return port;
        } catch {}
        await sleep(180);
      }
      throw new Error("Timed out waiting for headless Chromium CDP port");
    })();

    try {
      return await this._launchPromise;
    } finally {
      this._launchPromise = null;
    }
  }

  async _createOrGetTab(tabId, width = 900, height = 700, dpr = 2) {
    const cleanId = String(tabId || "default").slice(0, 64);
    if (this.tabs.has(cleanId)) {
      const existing = this.tabs.get(cleanId);
      if (existing.ws && existing.ws.readyState === 1) {
        await existing.applyViewport(width, height, false, dpr);
        return existing;
      }
      this.tabs.delete(cleanId);
      existing.close();
    }

    if (this.tabs.size >= this.maxTabs) {
      const oldestKey = this.tabs.keys().next().value;
      if (oldestKey) await this.control(oldestKey, { command: "close" }).catch(() => {});
    }

    const port = await this._ensureBrowser();
    let target = null;

    if (!this._initialTargetClaimed) {
      try {
        const listRes = await fetch(`http://127.0.0.1:${port}/json/list`);
        if (listRes.ok) {
          const list = await listRes.json();
          const blank = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
          if (blank) {
            target = blank;
            this._initialTargetClaimed = true;
          }
        }
      } catch {}
    }

    if (!target) {
      // Edge/Chrome 130+ requires PUT `/json/new`, older builds accept GET `/json/new`
      let newRes = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, {
        method: "PUT",
      }).catch(() => null);
      if (!newRes || !newRes.ok) {
        newRes = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`).catch(() => null);
      }
      if (!newRes || !newRes.ok) {
        throw new Error("Failed to open new CDP browser tab");
      }
      target = await newRes.json();
    }

    const session = new TabCdpSession({
      tabId: cleanId,
      targetId: target.id,
      wsUrl: target.webSocketDebuggerUrl,
      width,
      height,
      dpr,
    });
    await session.connect();
    this.tabs.set(cleanId, session);
    return session;
  }

  async navigate(tabId, { url, width = 900, height = 700, dpr = 2 } = {}) {
    const rawUrl = String(url || "").trim();
    if (!/^https?:\/\//i.test(rawUrl)) {
      throw new Error("Live browser engine requires an http:// or https:// URL");
    }
    const tab = await this._createOrGetTab(tabId, width, height, dpr);
    await tab.send("Page.navigate", { url: rawUrl });

    const deadline = Date.now() + 2400;
    while (Date.now() < deadline) {
      await sleep(160);
      await tab.refreshMeta();
      if (tab.latestFrame && tab.meta.title && tab.meta.url !== "about:blank") break;
    }
    return {
      tabId: tab.tabId,
      ...(await tab.refreshMeta()),
      hasFrame: Boolean(tab.latestFrame),
    };
  }

  async control(tabId, { command = "", width, height, dpr } = {}) {
    const cleanId = String(tabId || "default").slice(0, 64);
    const cmd = String(command || "").trim().toLowerCase();
    const tab = this.tabs.get(cleanId);
    if (!tab) return { ok: false, tabId: cleanId, closed: cmd === "close" };

    if (cmd === "close") {
      this.tabs.delete(cleanId);
      const port = this._port;
      const targetId = tab.targetId;
      tab.close();
      if (port && targetId && this.tabs.size > 0) {
        fetch(`http://127.0.0.1:${port}/json/close/${encodeURIComponent(targetId)}`).catch(() => {});
      }
      return { ok: true, tabId: cleanId, closed: true };
    }

    if (cmd === "resize") {
      await tab.applyViewport(width, height, true, dpr);
      return { ok: true, tabId: cleanId, ...tab.meta };
    }

    if (cmd === "reload") {
      await tab.send("Page.reload");
      await sleep(300);
      return { ok: true, tabId: cleanId, ...(await tab.refreshMeta()) };
    }

    if (cmd === "back" || cmd === "forward") {
      const hist = await tab.send("Page.getNavigationHistory");
      const curIdx = Number(hist?.currentIndex ?? 0);
      const entries = Array.isArray(hist?.entries) ? hist.entries : [];
      const nextIdx = cmd === "back" ? curIdx - 1 : curIdx + 1;
      if (nextIdx >= 0 && nextIdx < entries.length && entries[nextIdx]?.id !== undefined) {
        await tab.send("Page.navigateToHistoryEntry", { entryId: entries[nextIdx].id });
        await sleep(350);
      }
      return { ok: true, tabId: cleanId, ...(await tab.refreshMeta()) };
    }

    throw new Error(`Unsupported browser control command '${cmd}'`);
  }

  async dispatchInput(tabId, payload = {}) {
    const cleanId = String(tabId || "default").slice(0, 64);
    const tab = this.tabs.get(cleanId);
    if (!tab || tab.closed) return { ok: false, reason: "tab_not_found" };

    const kind = String(payload.type || "").trim().toLowerCase();
    if (kind === "mouse") {
      const eventType = String(payload.eventType || "mouseMoved");
      const allowedMouse = new Set(["mousePressed", "mouseReleased", "mouseMoved", "mouseWheel"]);
      if (!allowedMouse.has(eventType)) {
        throw new Error(`Unsupported mouse eventType '${eventType}'`);
      }
      const x = Math.max(0, Math.min(4000, Math.round(Number(payload.x) || 0)));
      const y = Math.max(0, Math.min(4000, Math.round(Number(payload.y) || 0)));
      const button =
        payload.button === "right" ? "right" : payload.button === "middle" ? "middle" : "left";
      const clickCount =
        eventType === "mousePressed" || eventType === "mouseReleased"
          ? Math.max(1, Math.min(3, Number(payload.clickCount) || 1))
          : 0;
      await tab.send("Input.dispatchMouseEvent", {
        type: eventType,
        x,
        y,
        button: eventType === "mouseMoved" || eventType === "mouseWheel" ? "none" : button,
        clickCount,
        ...(eventType === "mouseWheel"
          ? {
              deltaX: Number(payload.deltaX) || 0,
              deltaY: Number(payload.deltaY) || 0,
            }
          : {}),
      });
      if (eventType === "mousePressed") {
        tab._scheduleCrispCapture(100, true);
      } else if (eventType === "mouseReleased" || eventType === "mouseWheel") {
        if (tab.latestFrame) tab.latestFrame.hiRes = false;
        tab._scheduleMetaRefresh();
        tab._scheduleCrispCapture(80, true);
      }
      return { ok: true };
    }

    if (kind === "key") {
      const eventType = payload.eventType === "keyUp" ? "keyUp" : "rawKeyDown";
      await tab.send("Input.dispatchKeyEvent", {
        type: eventType,
        key: String(payload.key || ""),
        code: String(payload.code || ""),
        windowsVirtualKeyCode: Number(payload.keyCode) || 0,
        nativeVirtualKeyCode: Number(payload.keyCode) || 0,
        modifiers: Number(payload.modifiers) || 0,
      });
      if (eventType === "keyUp") {
        if (tab.latestFrame) tab.latestFrame.hiRes = false;
        if (payload.key === "Enter") tab._scheduleMetaRefresh();
        tab._scheduleCrispCapture(80, true);
      }
      return { ok: true };
    }

    if (kind === "text") {
      const text = String(payload.text || "").slice(0, 1000);
      if (text) {
        if (tab.latestFrame) tab.latestFrame.hiRes = false;
        await tab.send("Input.insertText", { text });
        tab._scheduleCrispCapture(80, true);
      }
      return { ok: true };
    }

    throw new Error(`Unsupported input payload type '${kind}'`);
  }

  async inspect(tabId) {
    const cleanId = String(tabId || "default").slice(0, 64);
    const tab = this.tabs.get(cleanId);
    if (!tab || tab.closed) {
      return { ok: false, reason: "tab_not_found" };
    }
    const res = await tab.send("Runtime.evaluate", {
      expression: `(() => ({
        url: location.href,
        title: document.title,
        textPreview: (document.body?.innerText || "").slice(0, 4000),
        links: Array.from(document.querySelectorAll("a[href]")).slice(0, 30).map((a) => ({
          text: (a.innerText || "").trim().slice(0, 80),
          href: a.href,
        })),
      }))()`,
      returnByValue: true,
    });
    return { ok: true, tabId: cleanId, ...(res?.result?.value || {}) };
  }

  subscribe(tabId, res) {
    const cleanId = String(tabId || "default").slice(0, 64);
    let tab = this.tabs.get(cleanId);
    if (!tab) {
      // Allow SSE client to attach slightly before POST /api/browser/navigate arrives
      tab = new TabCdpSession({ tabId: cleanId, targetId: "", wsUrl: "" });
      // Wait for real tab attachment via polling until connected or closed
      const poll = setInterval(() => {
        const real = this.tabs.get(cleanId);
        if (real && real !== tab) {
          clearInterval(poll);
          real.sseClients.add(res);
          real._ensurePollTimer();
          try {
            if (!res.writableEnded) {
              res.write(`event: meta\ndata: ${JSON.stringify(real.meta)}\n\n`);
              if (real.latestFrame) {
                res.write(`event: frame\ndata: ${JSON.stringify(real.latestFrame)}\n\n`);
              }
            }
          } catch {}
        }
      }, 100);
      poll.unref?.();
      return () => {
        clearInterval(poll);
        const real = this.tabs.get(cleanId);
        if (real) {
          real.sseClients.delete(res);
          if (real.sseClients.size === 0) real._stopPollTimer();
        }
      };
    }

    tab.sseClients.add(res);
    tab._ensurePollTimer();
    try {
      if (!res.writableEnded) {
        res.write(`event: meta\ndata: ${JSON.stringify(tab.meta)}\n\n`);
        if (tab.latestFrame) {
          res.write(`event: frame\ndata: ${JSON.stringify(tab.latestFrame)}\n\n`);
        }
      }
    } catch {}
    return () => {
      tab.sseClients.delete(res);
      if (tab.sseClients.size === 0) tab._stopPollTimer();
    };
  }

  close() {
    for (const tab of this.tabs.values()) {
      tab.close();
    }
    this.tabs.clear();
    if (this._proc) {
      try {
        this._proc.kill();
      } catch {}
      this._proc = null;
    }
    this._port = 0;
    this._initialTargetClaimed = false;
    const wasTemp = this._isTempProfile;
    this._isTempProfile = false;
    if (this._userDataDir) {
      const dirToClean = this._userDataDir;
      this._userDataDir = "";
      if (wasTemp) {
        setTimeout(() => {
          try {
            fs.rmSync(dirToClean, { recursive: true, force: true });
          } catch {}
        }, 250).unref?.();
      }
    }
  }
}
