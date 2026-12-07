/**
 * Headless Chrome End-to-End Verification Script (Desktop, Tablet & Mobile)
 * Connects via Chrome DevTools Protocol against live backend (port 8000) & Vite preview (port 4173).
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const FRONTEND_URL = process.env.E2E_FRONTEND_URL || "http://127.0.0.1:4173";

function findBrowser() {
  if (fs.existsSync(CHROME_PATH)) return CHROME_PATH;
  if (fs.existsSync(EDGE_PATH)) return EDGE_PATH;
  throw new Error("Neither Chrome nor Edge found for headless browser E2E verification.");
}

async function waitForPort(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const resp = await fetch(url);
      if (resp.ok) return await resp.json();
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }

  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalJs(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`Browser JS exception: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  }

  async setViewport(width, height) {
    await this.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
    await new Promise((r) => setTimeout(r, 150));
  }

  async assertNoHorizontalOverflow(label) {
    const dims = await this.evalJs(`({
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth
    })`);
    if (dims.scrollW > dims.innerW + 2) {
      throw new Error(`Horizontal overflow detected at ${label}: scrollW=${dims.scrollW} > innerW=${dims.innerW}`);
    }
  }

  close() {
    this.ws.close();
  }
}

async function waitForText(cdp, text, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const bodyText = await cdp.evalJs("document.body ? document.body.innerText : ''");
    if (typeof bodyText === "string" && bodyText.includes(text)) {
      return bodyText;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  const finalBody = await cdp.evalJs("document.body ? document.body.innerText : ''");
  throw new Error(`Timed out waiting for text "${text}". Current body:\n${finalBody?.slice(0, 600)}`);
}

async function main() {
  const browserBin = findBrowser();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "sf-cdp-"));
  const debugPort = 9335;

  const browser = spawn(
    browserBin,
    [
      "--headless=new",
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-gpu",
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  let cdp = null;
  try {
    const pages = await waitForPort(`http://127.0.0.1:${debugPort}/json/list`);
    const pageTarget = pages.find((p) => p.type === "page") || pages[0];
    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");

    // 1. Public Landing Page across Desktop, Tablet, and Mobile viewports
    await cdp.setViewport(1440, 900);
    await cdp.send("Page.navigate", { url: `${FRONTEND_URL}/` });
    await waitForText(cdp, "Stop Fraud Before It");
    await waitForText(cdp, "4-Layer Scoring Architecture Overview");
    await cdp.evalJs(`
      (() => {
        const btns = Array.from(document.querySelectorAll('button'));
        btns.find(b => b.innerText.includes('Real-Time Alerts & Triage')).click();
      })()
    `);
    await waitForText(cdp, "Every REVIEW or FLAG recommendation raises a structured risk alert");
    await cdp.assertNoHorizontalOverflow("Landing Desktop 1440");

    await cdp.setViewport(768, 1024);
    await cdp.assertNoHorizontalOverflow("Landing Tablet 768");

    await cdp.setViewport(390, 844);
    await cdp.assertNoHorizontalOverflow("Landing Mobile 390");

    await cdp.setViewport(1440, 900);

    // 2. Navigate to Login via Explore Dashboard CTA & sign in as NovaCart Analyst
    await cdp.evalJs(`
      (() => {
        const links = Array.from(document.querySelectorAll('a'));
        const cta = links.find(a => a.innerText.includes('Explore Dashboard'));
        cta.click();
      })()
    `);
    await waitForText(cdp, "Sign in to SmartFraud AI");

    await cdp.evalJs(`
      (() => {
        const btns = Array.from(document.querySelectorAll('button'));
        btns.find(b => b.innerText.includes('NovaCart Analyst')).click();
        btns.find(b => b.innerText.includes('Sign In')).click();
      })()
    `);
    await waitForText(cdp, "Risk Overview");
    await waitForText(cdp, "Replay Demo Stream");
    await cdp.assertNoHorizontalOverflow("Overview Desktop 1440");

    // 3. Replay Demo Stream
    await cdp.evalJs(`
      (() => {
        const btns = Array.from(document.querySelectorAll('button'));
        btns.find(b => b.innerText.includes('Replay Demo Stream')).click();
      })()
    `);
    await waitForText(cdp, "Replayed 6 synthetic events");

    // 4. Transactions Explorer -> Full Detail -> AI Explanation
    await cdp.evalJs(`
      (() => {
        const links = Array.from(document.querySelectorAll('a'));
        links.find(a => a.getAttribute('href') === '/transactions').click();
      })()
    `);
    await waitForText(cdp, "Transaction Explorer");
    await waitForText(cdp, "SYNTHETIC");
    await cdp.assertNoHorizontalOverflow("Transactions Desktop 1440");

    await cdp.evalJs(`
      (() => {
        const links = Array.from(document.querySelectorAll('a'));
        links.find(a => a.innerText.includes('Inspect')).click();
      })()
    `);
    await waitForText(cdp, "AI Investigation Assistant");

    await cdp.evalJs(`
      (() => {
        const btns = Array.from(document.querySelectorAll('button'));
        btns.find(b => b.innerText.includes('Generate AI Explanation')).click();
      })()
    `);
    await waitForText(cdp, "deterministic_fallback");

    // 5. Open Case -> Investigation Console -> Resolve False Positive
    await cdp.evalJs(`
      (() => {
        const btns = Array.from(document.querySelectorAll('button'));
        btns.find(b => b.innerText.includes('Open Investigation Case')).click();
      })()
    `);
    await waitForText(cdp, "Investigation Console");
    await waitForText(cdp, "Save Case Update");

    await cdp.evalJs(`
      (() => {
        const sel = document.getElementById('case-status');
        sel.value = 'resolved_false_positive';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        const resInput = document.getElementById('case-resolution');
        const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        nativeSetter.call(resInput, 'Redesigned E2E verified false positive');
        resInput.dispatchEvent(new Event('input', { bubbles: true }));
        const btns = Array.from(document.querySelectorAll('button'));
        btns.find(b => b.innerText.includes('Save Case Update')).click();
      })()
    `);
    await waitForText(cdp, "resolved false positive");

    // 6. Visit AI Risk Assistant, Risk Alerts, Merchants, Models, Audit, Settings
    await cdp.evalJs(`document.querySelector('a[href="/assistant"]').click()`);
    await waitForText(cdp, "Ask SmartFraud AI Assistant");

    await cdp.evalJs(`document.querySelector('a[href="/alerts"]').click()`);
    await waitForText(cdp, "Risk Alerts");

    await cdp.evalJs(`document.querySelector('a[href="/merchants"]').click()`);
    await waitForText(cdp, "Merchant Management");

    await cdp.evalJs(`document.querySelector('a[href="/models"]').click()`);
    await waitForText(cdp, "Confusion Matrix");

    await cdp.evalJs(`document.querySelector('a[href="/audit"]').click()`);
    await waitForText(cdp, "Hash Chain: VERIFIED");

    await cdp.evalJs(`document.querySelector('a[href="/settings"]').click()`);
    await waitForText(cdp, "Account Profile");

    // 7. Mobile Viewport Check inside Dashboard
    await cdp.setViewport(390, 844);
    await cdp.evalJs(`document.querySelector('a[href="/dashboard"]').click()`);
    await waitForText(cdp, "Risk Overview");
    await cdp.assertNoHorizontalOverflow("Dashboard Mobile 390");

    // 8. Reset synthetic demo records via Demo Simulator
    await cdp.setViewport(1440, 900);
    await cdp.evalJs(`document.querySelector('a[href="/demo"]').click()`);
    await waitForText(cdp, "Synthetic Demo Simulator");
    await cdp.evalJs(`
      (() => {
        const btns = Array.from(document.querySelectorAll('button'));
        btns.find(b => b.innerText.includes('Reset Synthetic Data')).click();
      })()
    `);
    await waitForText(cdp, "Audit trail preserved");

    const uncaughtErrors = cdp.events.filter((e) => e.method === "Runtime.exceptionThrown");
    if (uncaughtErrors.length > 0) {
      throw new Error(`Uncaught browser runtime exceptions: ${JSON.stringify(uncaughtErrors)}`);
    }

    const failedApiResponses = cdp.events
      .filter((e) => e.method === "Network.responseReceived")
      .map((e) => e.params.response)
      .filter((r) => r.url.includes("/api/") && r.status >= 400);
    if (failedApiResponses.length > 0) {
      throw new Error(`Failed API responses observed: ${JSON.stringify(failedApiResponses)}`);
    }

    console.log(
      JSON.stringify(
        {
          e2e_browser: path.basename(browserBin),
          status: "PASSED",
          viewports_verified: ["1440x900", "768x1024", "390x844"],
          routes_verified: [
            "/",
            "/login",
            "/dashboard",
            "/transactions",
            "/transactions/:id",
            "/cases",
            "/assistant",
            "/alerts",
            "/merchants",
            "/models",
            "/audit",
            "/settings",
            "/demo",
          ],
          uncaught_exceptions: 0,
          failed_api_responses: 0,
        },
        null,
        2
      )
    );
  } finally {
    if (cdp) cdp.close();
    browser.kill("SIGKILL");
    await new Promise((r) => setTimeout(r, 500));
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      // Ignore Windows Crashpad temp file lock if process exit lags
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
