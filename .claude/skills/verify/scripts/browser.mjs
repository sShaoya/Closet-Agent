#!/usr/bin/env node
// Drive the verification run's headless Chrome with Playwright (@playwright/test from web/node_modules),
// connected over CDP to the Chrome that `verify.sh launch` started, so page state carries over between commands.
// Run through `verify.sh browser <command> …`, which sets RUN, CDP_PORT, APP_URL, EVIDENCE and WEB.
//
// Names are accessible names as Playwright computes them (aria-label, else visible DOM text — CSS uppercase
// doesn't count). Exact and case-sensitive by default; --contains = case-insensitive substring.
//   goto <path>                       open APP_URL + path, wait for network idle; refuses any other site or port
//   viewport phone|desktop            390x844 touch phone, or 1280x900 (remembered for later commands)
//   click <name> [--role button|link|tab|any] [--contains] [--nth N]   click the Nth match (default 1); waits until enabled
//   fill <placeholder|label> <text>   fill an input found by placeholder or label
//   upload <file>                     choose a file in the page's file input (what the camera picker does)
//   press <key>                       press a key, e.g. Escape, Enter, Tab (Playwright key names)
//   click-at <x> <y>                  click a point of the viewport (e.g. outside a modal), in CSS pixels
//   wait-text <text> [--timeout ms]   wait until text is visible (substring; default 20000 ms)
//   wait-gone <text> [--timeout ms]   wait until no visible element has that text
//   text [--out file]                 visible text of the page
//   aria <file>                       Playwright ARIA snapshot (YAML) of the page -> file
//   shot <file> [--full]              PNG screenshot -> file
//   eval <js>                         evaluate a JS expression in the page, print the JSON result (read-only checks)
// Relative files go to EVIDENCE. Page errors and console errors/warnings seen during a command are appended to
// EVIDENCE/console.log.
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const { CDP_PORT, APP_URL, EVIDENCE, RUN, WEB } = process.env;
if (!CDP_PORT || !APP_URL || !EVIDENCE || !RUN || !WEB) {
  console.error("browser.mjs: run it through verify.sh browser …");
  process.exit(2);
}
const { chromium } = createRequire(path.join(WEB, "package.json"))("@playwright/test");

const STATE = path.join(RUN, "browser.json");
const VIEWPORTS = {
  phone: { width: 390, height: 844, deviceScaleFactor: 3, mobile: true },
  desktop: { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false },
};
const CLICK_TIMEOUT = 10000;

const [command, ...rest] = process.argv.slice(2);
const flags = {};
const args = [];
for (let i = 0; i < rest.length; i++) {
  if (rest[i].startsWith("--")) {
    const key = rest[i].slice(2);
    flags[key] = ["role", "nth", "timeout", "out"].includes(key) ? rest[++i] : true;
  } else args.push(rest[i]);
}
// A full URL would leave this run's app, e.g. for the user's own dev server on :3000 and its real data.
if (command === "goto" && new URL(args[0] ?? "/", APP_URL).origin !== new URL(APP_URL).origin) {
  console.error(`browser.mjs: goto only opens this run's app (${APP_URL}), not ${args[0]}`);
  process.exit(2);
}

/** Where an artifact goes: relative paths land in EVIDENCE; missing folders are created. */
const out = (f) => {
  const file = path.isAbsolute(f) ? f : path.join(EVIDENCE, f);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  return file;
};

// ---------- connect to the run's Chrome (its first tab) ----------
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${CDP_PORT}`);
const context = browser.contexts()[0];
const page = context.pages().find((p) => !p.url().startsWith("chrome://")) ?? (await context.newPage());
const consoleLines = [];
page.on("pageerror", (e) => consoleLines.push(`exception: ${e.message}`));
page.on("console", (m) => ["error", "warning"].includes(m.type()) && consoleLines.push(`${m.type()}: ${m.text()}`));

// Emulation doesn't outlive a CDP connection, so the chosen viewport is re-applied on every command. Re-applying
// it changes the layout (phone <-> desktop), which starts CSS transitions (e.g. the menu drawer sliding away):
// wait for them to finish, or screenshots catch them halfway.
const LAYOUT_SETTLE_MS = 600;
const state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : { viewport: "desktop" };
async function applyViewport() {
  const v = VIEWPORTS[state.viewport];
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setDeviceMetricsOverride", v);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: v.mobile });
  await page.setViewportSize({ width: v.width, height: v.height });
}
const widthBefore = await page.evaluate(() => window.innerWidth).catch(() => 0);
await applyViewport();
if (widthBefore !== VIEWPORTS[state.viewport].width) await page.waitForTimeout(LAYOUT_SETTLE_MS);

/** Buttons, links and tabs the user can see, with their accessible names (for "no match" errors). */
async function visibleControls() {
  const snapshot = await page.locator("body").ariaSnapshot();
  return [...snapshot.matchAll(/- (button|link|tab) "([^"]*)"/g)].map((m) => `${m[1]} "${m[2]}"`).slice(0, 40);
}

function target(name) {
  const exact = !flags.contains;
  const roles = flags.role && flags.role !== "any" ? [flags.role] : ["button", "link", "tab"];
  return roles.map((role) => page.getByRole(role, { name, exact })).reduce((a, b) => a.or(b));
}

// ---------- commands ----------
async function run() {
  switch (command) {
    case "goto": {
      await page.goto(new URL(args[0] ?? "/", APP_URL).href, { waitUntil: "networkidle" });
      return `at ${page.url()} — "${await page.title()}"`;
    }
    case "viewport": {
      if (!VIEWPORTS[args[0]]) throw new Error("viewport phone|desktop");
      state.viewport = args[0];
      fs.writeFileSync(STATE, JSON.stringify(state));
      await applyViewport();
      await page.reload({ waitUntil: "networkidle" });
      return `viewport ${args[0]}`;
    }
    case "click": {
      const all = target(args[0]);
      const n = Number(flags.nth ?? 1);
      const count = await all.count();
      if (count < n) {
        throw new Error(`no ${flags.role ?? "button/link/tab"} named ${JSON.stringify(args[0])}${flags.contains ? " (contains)" : ""}. Visible: ${(await visibleControls()).join(", ")}`);
      }
      await all.nth(n - 1).click({ timeout: CLICK_TIMEOUT }); // waits until visible, stable and enabled
      return `clicked ${JSON.stringify(args[0])}${count > 1 ? ` (match ${n} of ${count})` : ""}`;
    }
    case "fill": {
      const [label, value] = args;
      const input = page.getByPlaceholder(label, { exact: true }).or(page.getByLabel(label, { exact: true }));
      await input.first().fill(value, { timeout: CLICK_TIMEOUT });
      return `filled ${JSON.stringify(label)}`;
    }
    case "upload": {
      const file = path.resolve(args[0]);
      if (!fs.existsSync(file)) throw new Error(`no such file: ${file}`);
      await page.locator("input[type=file]").setInputFiles(file);
      return `chose ${file}`;
    }
    case "press":
      await page.keyboard.press(args[0]);
      await page.waitForTimeout(300);
      return `pressed ${args[0]}`;
    case "click-at": {
      const [x, y] = args.map(Number);
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error("click-at <x> <y>");
      await page.mouse.click(x, y);
      await page.waitForTimeout(300);
      return `clicked at ${x},${y}`;
    }
    case "wait-text":
      await page.getByText(args[0]).first().waitFor({ state: "visible", timeout: Number(flags.timeout ?? 20000) });
      return `shown: ${JSON.stringify(args[0])}`;
    case "wait-gone":
      await page
        .getByText(args[0])
        .filter({ visible: true })
        .first()
        .waitFor({ state: "detached", timeout: Number(flags.timeout ?? 20000) });
      return `gone: ${JSON.stringify(args[0])}`;
    case "text": {
      const text = await page.locator("body").innerText();
      if (flags.out) fs.writeFileSync(out(flags.out), text);
      return flags.out ? `text -> ${out(flags.out)}` : text;
    }
    case "aria": {
      const snapshot = await page.locator("body").ariaSnapshot();
      fs.writeFileSync(out(args[0]), snapshot + "\n");
      return `aria (${snapshot.split("\n").length} lines) -> ${out(args[0])}`;
    }
    case "shot":
      await page.screenshot({ path: out(args[0]), fullPage: !!flags.full });
      return `screenshot -> ${out(args[0])}`;
    case "eval":
      return JSON.stringify(await page.evaluate(args[0]), null, 2);
    default:
      throw new Error(`unknown command ${JSON.stringify(command)} (see the top of browser.mjs)`);
  }
}

let code = 0;
try {
  console.log(await run());
} catch (e) {
  console.error(`browser: ${e.message.split("\n")[0]}`);
  code = 1;
} finally {
  if (consoleLines.length) {
    fs.appendFileSync(path.join(EVIDENCE, "console.log"), consoleLines.map((l) => `[${command}] ${l}`).join("\n") + "\n");
    console.error(`(page reported ${consoleLines.length} error/warning line(s): ${path.join(EVIDENCE, "console.log")})`);
  }
  await browser.close(); // disconnects only: Chrome and its tab stay up for the next command
}
process.exit(code);
