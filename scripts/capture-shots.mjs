#!/usr/bin/env node

import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { performance as nodePerf } from "node:perf_hooks";
import { chromium } from "playwright";

const DEFAULT_PORT = 3109;
const DPR = 3;
const WIDE_VP = { width: 1280, height: 800 }; // 3840x2400 (16:10)
const SQUARE_VP = { width: 960, height: 960 }; // 2880x2880 (1:1)

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

function parseArgs(argv) {
  const filters = [];
  let externalUrl = null;
  let batch = null;
  let skipExisting = false;

  for (const arg of argv) {
    if (arg.startsWith("--url=")) {
      externalUrl = arg.slice("--url=".length).replace(/\/+$/, "");
    } else if (arg.startsWith("--batch=")) {
      batch = arg.slice("--batch=".length).trim().toLowerCase();
    } else if (arg === "--skip-existing") {
      skipExisting = true;
    } else if (arg === "--all") {
      // Captured by empty filters + no batch
    } else if (!arg.startsWith("-")) {
      filters.push(arg.trim().toLowerCase());
    }
  }

  return { filters, externalUrl, batch, skipExisting };
}

function resolveChromiumExecutable() {
  const defaultExe = chromium.executablePath();
  if (defaultExe && fs.existsSync(defaultExe)) {
    return { executablePath: defaultExe };
  }

  const localAppData =
    process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
  const pwRoot = path.join(localAppData, "ms-playwright");

  if (fs.existsSync(pwRoot)) {
    const candidates = fs
      .readdirSync(pwRoot)
      .filter((name) => name.startsWith("chromium-"))
      .sort()
      .reverse();

    for (const dir of candidates) {
      const winExe = path.join(pwRoot, dir, "chrome-win64", "chrome.exe");
      const linuxExe = path.join(pwRoot, dir, "chrome-linux", "chrome");
      const macExe = path.join(
        pwRoot,
        dir,
        "chrome-mac",
        "Chromium.app",
        "Contents",
        "MacOS",
        "Chromium",
      );
      for (const candidate of [winExe, linuxExe, macExe]) {
        if (fs.existsSync(candidate)) {
          return { executablePath: candidate };
        }
      }
    }
  }

  return { channel: "chrome" };
}

function checkHttpOk(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on("error", () => resolve(false));
    req.setTimeout(15000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(url, childProc, getLogs, timeoutMs = 90_000) {
  const start = nodePerf.now();
  while (nodePerf.now() - start < timeoutMs) {
    if (childProc && childProc.exitCode !== null) {
      const logs = getLogs();
      const existingMatch = logs.match(
        /Another next dev server is already running[\s\S]*?- Local:\s+(https?:\/\/[^\s]+)/i,
      );
      if (existingMatch) {
        return existingMatch[1];
      }
      throw new Error(
        `Next.js server exited prematurely (code ${childProc.exitCode}):\n${logs}`,
      );
    }
    if (await checkHttpOk(url)) return url;
    await sleep(400);
  }
  throw new Error(
    `Timed out waiting for Next.js server at ${url}\n${getLogs()}`,
  );
}

function spawnNextDev(port) {
  const nextBin = path.resolve("node_modules/next/dist/bin/next");
  const logs = [];
  const child = spawn(
    process.execPath,
    [nextBin, "dev", "-p", String(port)],
    {
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    },
  );

  const pushLog = (chunk) => {
    logs.push(chunk.toString());
    if (logs.length > 40) logs.shift();
  };

  child.stdout?.on("data", pushLog);
  child.stderr?.on("data", pushLog);

  return { child, getLogs: () => logs.join("") };
}

function killProcessTree(child) {
  if (!child || child.killed || !child.pid) return;
  try {
    if (process.platform === "win32") {
      execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
        stdio: "ignore",
      });
    } else {
      child.kill("SIGTERM");
    }
  } catch {
    // Ignore
  }
}

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 24 || buf.toString("ascii", 1, 4) !== "PNG") {
    throw new Error(`Invalid PNG file: ${filePath}`);
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bytes: buf.length,
  };
}

/**
 * Suppresses Next.js dev badges, scrollbars, and cursors,
 * and injects bright daylight wallpapers / crisp studio backdrops (unless preset === "native").
 */
async function injectStudioBackdrop(page, preset, options = {}) {
  await page.addStyleTag({
    content: `
      html, body {
        overflow: hidden !important;
        cursor: none !important;
      }
      nextjs-portal,
      [data-nextjs-toast],
      [data-nextjs-dialog-overlay],
      #__next-build-watcher {
        display: none !important;
        opacity: 0 !important;
        visibility: hidden !important;
      }
    `,
  });

  await page.evaluate(
    ({ presetName, dockBottomPx, showMenuBar }) => {
      const main = document.querySelector("main");
      if (!main) return;
      main.style.position = "relative";

      for (const el of main.querySelectorAll("[data-studio-layer]")) {
        el.remove();
      }

      const stageWrapper = main.querySelector(
        ":scope > div:not([data-studio-layer])",
      );
      if (stageWrapper instanceof HTMLElement) {
        stageWrapper.style.position = "relative";
        stageWrapper.style.zIndex = "10";
        if (typeof dockBottomPx === "number") {
          const innerDockStage = stageWrapper.firstElementChild;
          if (innerDockStage instanceof HTMLElement) {
            innerDockStage.style.alignItems = "flex-end";
            innerDockStage.style.paddingBottom = `${dockBottomPx}px`;
          }
        }
      }

      if (presetName === "native") return;

      const noiseDataUri =
        "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 240 240' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

      const bgLayer = document.createElement("div");
      bgLayer.setAttribute("data-studio-layer", "backdrop");
      Object.assign(bgLayer.style, {
        position: "absolute",
        inset: "0",
        zIndex: "0",
        pointerEvents: "none",
      });

      const grainLayer = document.createElement("div");
      grainLayer.setAttribute("data-studio-layer", "grain");
      Object.assign(grainLayer.style, {
        position: "absolute",
        inset: "0",
        zIndex: "1",
        pointerEvents: "none",
        backgroundImage: noiseDataUri,
        backgroundSize: "180px 180px",
        mixBlendMode: "overlay",
        opacity: "0",
      });

      if (presetName === "white-studio") {
        main.style.backgroundColor = "#F3F5F8";
        bgLayer.style.background =
          "radial-gradient(ellipse 80% 60% at 50% 35%, #FFFFFF 0%, #F3F5F8 100%)";
      } else if (presetName === "charcoal-studio") {
        main.style.backgroundColor = "#0C0D12";
        bgLayer.style.background =
          "radial-gradient(ellipse 75% 55% at 50% 42%, #1E212B 0%, #0C0D12 100%)";
        grainLayer.style.opacity = "0.018";
      } else if (presetName === "ios-daylight") {
        main.style.backgroundColor = "#F8FAFF";
        bgLayer.style.background = [
          "radial-gradient(ellipse 68% 54% at 50% 42%, rgba(248, 250, 255, 0.96) 0%, rgba(248, 250, 255, 0) 70%)",
          "radial-gradient(ellipse 64% 58% at 20% 24%, rgba(200, 226, 255, 0.92) 0%, rgba(200, 226, 255, 0) 68%)",
          "radial-gradient(ellipse 64% 56% at 82% 28%, rgba(220, 227, 255, 0.88) 0%, rgba(220, 227, 255, 0) 68%)",
          "radial-gradient(ellipse 82% 40% at 50% 96%, rgba(253, 232, 216, 0.92) 0%, rgba(253, 232, 216, 0) 72%)",
          "linear-gradient(165deg, #EEF4FF 0%, #F8FAFF 48%, #FDF2EA 100%)",
        ].join(", ");
        grainLayer.style.opacity = "0.016";
      } else if (presetName === "macos-daylight") {
        main.style.backgroundColor = "#E8F1FC";
        bgLayer.style.background = [
          "radial-gradient(ellipse 86% 42% at 50% 92%, rgba(249, 222, 201, 0.94) 0%, rgba(249, 222, 201, 0.3) 56%, transparent 78%)",
          "radial-gradient(ellipse 72% 52% at 24% 34%, rgba(185, 217, 250, 0.92) 0%, transparent 68%)",
          "radial-gradient(ellipse 68% 52% at 78% 42%, rgba(213, 220, 244, 0.88) 0%, transparent 66%)",
          "radial-gradient(ellipse 56% 42% at 50% 54%, rgba(232, 241, 252, 0.95) 0%, transparent 68%)",
          "linear-gradient(180deg, #B9D9FA 0%, #E8F1FC 44%, #D5DCF4 72%, #F9DEC9 100%)",
        ].join(", ");
        grainLayer.style.opacity = "0.016";
      } else if (presetName === "macos-mist") {
        main.style.backgroundColor = "#E1E7F0";
        bgLayer.style.background = [
          "radial-gradient(ellipse 68% 58% at 50% 34%, #FFFFFF 0%, rgba(255, 255, 255, 0) 72%)",
          "linear-gradient(180deg, #EFF2F7 0%, #E1E7F0 100%)",
        ].join(", ");
        grainLayer.style.opacity = "0.012";
      }

      main.prepend(grainLayer);
      main.prepend(bgLayer);

      if (showMenuBar) {
        const bar = document.createElement("div");
        bar.setAttribute("data-studio-layer", "menubar");
        Object.assign(bar.style, {
          position: "absolute",
          top: "0",
          left: "0",
          right: "0",
          height: "28px",
          zIndex: "20",
          pointerEvents: "none",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 18px",
          background: "rgba(255, 255, 255, 0.56)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          borderBottom: "1px solid rgba(15, 23, 42, 0.08)",
          color: "rgba(17, 17, 20, 0.88)",
          fontSize: "12px",
          fontWeight: "500",
          letterSpacing: "-0.01em",
        });

        bar.innerHTML = `
          <div style="display:flex;align-items:center;gap:16px;">
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="8" cy="8" r="5.5" stroke="rgba(17,17,20,0.86)" stroke-width="1.6"/>
              <circle cx="8" cy="8" r="2" fill="rgba(17,17,20,0.86)"/>
            </svg>
            <span style="font-weight:600;">Craft</span>
            <span style="opacity:0.8;">File</span>
            <span style="opacity:0.8;">Edit</span>
            <span style="opacity:0.8;">View</span>
          </div>
          <div style="display:flex;align-items:center;gap:14px;font-variant-numeric:tabular-nums;">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="rgba(17,17,20,0.82)" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <path d="M5 12.55a11 11 0 0 1 14.08 0"/>
              <path d="M8.53 16.11a6 6 0 0 1 6.95 0"/>
              <circle cx="12" cy="19.5" r="0.8" fill="rgba(17,17,20,0.82)"/>
            </svg>
            <svg width="17" height="11" viewBox="0 0 24 14" fill="none" aria-hidden="true">
              <rect x="1" y="2" width="19" height="10" rx="2.5" stroke="rgba(17,17,20,0.72)" stroke-width="1.5"/>
              <rect x="3" y="4" width="13" height="6" rx="1" fill="rgba(17,17,20,0.82)"/>
              <path d="M21.5 5v4" stroke="rgba(17,17,20,0.65)" stroke-width="1.8" stroke-linecap="round"/>
            </svg>
            <span style="opacity:0.88;">Tue 10:42</span>
          </div>
        `;
        main.appendChild(bar);
      }
    },
    {
      presetName: preset,
      dockBottomPx: options.dockBottomPx ?? null,
      showMenuBar: Boolean(options.showMenuBar),
    },
  );
}

async function preparePage(browser, url, viewport, backdrop, backdropOpts = {}) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: DPR,
  });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "load" });
  await page.evaluate(async () => {
    await document.fonts.ready;
    const imgs = Array.from(document.querySelectorAll("img"));
    await Promise.all(
      imgs.map((img) => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise((resolve) => {
          const done = () => resolve();
          img.addEventListener("load", done, { once: true });
          img.addEventListener("error", done, { once: true });
        });
      }),
    );
  });
  await sleep(240);
  await injectStudioBackdrop(page, backdrop, backdropOpts);
  await sleep(80);
  return { context, page };
}

/**
 * Vector-sharp live CSS zoom/framing on either stageWrapper or a custom inner hardware selector
 * (keeping full-bleed stage background shaders intact on self-painted stages 07 & 08).
 */
async function applyMacroFrame(page, scale, targetSelector = null, opts = {}) {
  await page.evaluate(
    ({
      s,
      selector,
      rootSelector,
      rotateDeg,
      offsetX,
      offsetY,
      tx,
      ty,
    }) => {
      const main = document.querySelector("main");
      const zoomContainer = rootSelector
        ? document.querySelector(rootSelector)
        : main?.querySelector(":scope > div:not([data-studio-layer])");
      if (!(zoomContainer instanceof HTMLElement)) return;

      let originX = window.innerWidth / 2;
      let originY = window.innerHeight / 2;

      if (selector) {
        const el = document.querySelector(selector);
        if (el) {
          const r = el.getBoundingClientRect();
          originX = r.left + r.width / 2 + (offsetX ?? 0);
          originY = r.top + r.height / 2 + (offsetY ?? 0);
        }
      }

      if (rootSelector) {
        const rootBox = zoomContainer.getBoundingClientRect();
        originX = originX - rootBox.left;
        originY = originY - rootBox.top;
      }

      zoomContainer.style.transformOrigin = `${originX}px ${originY}px`;
      const parts = [];
      if (tx || ty) parts.push(`translate(${tx ?? 0}px, ${ty ?? 0}px)`);
      parts.push(`scale(${s})`);
      if (rotateDeg) parts.push(`rotate(${rotateDeg}deg)`);
      zoomContainer.style.transform = parts.join(" ");
    },
    {
      s: scale,
      selector: targetSelector,
      rootSelector: opts.rootSelector ?? null,
      rotateDeg: opts.rotateDeg ?? 0,
      offsetX: opts.offsetX ?? 0,
      offsetY: opts.offsetY ?? 0,
      tx: opts.tx ?? 0,
      ty: opts.ty ?? 0,
    },
  );
  await sleep(60);
}

async function hoverDockTile(page, tileId) {
  const el = page.locator(`[data-exp-dock-item="${tileId}"]`);
  const box = await el.boundingBox();
  if (!box) throw new Error(`Missing bounding box for dock item: ${tileId}`);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  await page.mouse.move(Math.max(20, cx - 180), cy - 30, { steps: 6 });
  await page.mouse.move(cx, cy, { steps: 18 });
  await sleep(450);

  const liveBox = await el.boundingBox();
  if (liveBox) {
    await page.mouse.move(
      liveBox.x + liveBox.width / 2,
      liveBox.y + liveBox.height / 2,
      { steps: 6 },
    );
    await sleep(180);
  }
}

async function resetExperimentShotsDir(folderName) {
  const outDir = path.resolve("exports", folderName, "shots");
  await fsp.mkdir(outDir, { recursive: true });
  for (const entry of fs.readdirSync(outDir, { withFileTypes: true })) {
    if (entry.isFile() && /\.(png|jpg|jpeg|webp)$/i.test(entry.name)) {
      fs.unlinkSync(path.join(outDir, entry.name));
    }
  }
  return outDir;
}

/* -------------------------------------------------------------------------- */
/*  01. Radial Menu                                                           */
/* -------------------------------------------------------------------------- */
async function capture01RadialMenu(browser, baseUrl) {
  const outDir = await resetExperimentShotsDir("01-radial-menu");
  const saved = [];

  async function openAndHoverPetal(page, petalId) {
    await page.locator('[data-fab="trigger"]').click();
    await sleep(480);
    const petal = page.locator(`[data-fab-item="${petalId}"]`);
    const box = await petal.boundingBox();
    if (!box) throw new Error(`Missing box for ${petalId}`);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
      steps: 10,
    });
    await sleep(300);
  }

  // 01: Obsidian on Light studio
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/radial-orbital-fab?surface=obsidian&stage=light&center=1`,
      WIDE_VP,
      "white-studio",
    );
    await openAndHoverPetal(page, "images");
    await applyMacroFrame(page, 1.48, '[data-fab="trigger"]', {
      offsetX: -40,
      offsetY: -40,
      tx: 16,
      ty: 16,
    });
    const outPath = path.join(outDir, "01-hero-obsidian-on-light.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 02: Alabaster on Dark studio
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/radial-orbital-fab?surface=alabaster&stage=dark&center=1`,
      WIDE_VP,
      "charcoal-studio",
    );
    await openAndHoverPetal(page, "cloud");
    await applyMacroFrame(page, 1.48, '[data-fab="trigger"]', {
      offsetX: -40,
      offsetY: -40,
      tx: 16,
      ty: 16,
    });
    const outPath = path.join(outDir, "02-hero-alabaster-on-dark.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 03: Luminous iOS Daylight wallpaper
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/radial-orbital-fab?surface=alabaster&stage=ios-daylight&center=1`,
      WIDE_VP,
      "ios-daylight",
    );
    await openAndHoverPetal(page, "images");
    await applyMacroFrame(page, 1.42, '[data-fab="trigger"]', {
      offsetX: -40,
      offsetY: -40,
      tx: 16,
      ty: 16,
    });
    const outPath = path.join(outDir, "03-daylight-environment.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 04: 1.75x Action Detail (Hover repulsion + label pill + Obsidian trigger)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/radial-orbital-fab?surface=obsidian&stage=light&center=1`,
      WIDE_VP,
      "macos-mist",
    );
    await openAndHoverPetal(page, "files");
    await applyMacroFrame(page, 1.78, '[data-fab-item="files"]', {
      offsetX: -18,
      offsetY: 22,
      tx: 10,
      ty: 8,
    });
    const outPath = path.join(outDir, "04-zoom-action-detail.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 05: 2.2x Edge Craft (Specular rim, pastel petal SVG stroke & trigger edge)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/radial-orbital-fab?surface=obsidian&stage=light&center=1`,
      WIDE_VP,
      "white-studio",
    );
    await openAndHoverPetal(page, "images");
    await applyMacroFrame(page, 2.2, '[data-fab-item="images"]', {
      offsetX: 24,
      offsetY: 24,
    });
    const outPath = path.join(outDir, "05-zoom-edge-craft.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 06: 1:1 Square Showcase (2880x2880)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/radial-orbital-fab?surface=alabaster&stage=macos-mist&center=1`,
      SQUARE_VP,
      "macos-mist",
    );
    await openAndHoverPetal(page, "images");
    await applyMacroFrame(page, 1.38, '[data-fab="trigger"]', {
      offsetX: -40,
      offsetY: -40,
      tx: 16,
      ty: 16,
    });
    const outPath = path.join(outDir, "06-square-showcase.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  return saved;
}

/* -------------------------------------------------------------------------- */
/*  02. Folder Peek                                                           */
/* -------------------------------------------------------------------------- */
async function capture02FolderPeek(browser, baseUrl) {
  const outDir = await resetExperimentShotsDir("02-folder-peek");
  const saved = [];

  async function openAndHoverCard(page, cardIdx) {
    await page.locator('[data-exp-folder="base"]').click();
    await sleep(520);
    const card = page.locator(`[data-exp-card="${cardIdx}"]`);
    const box = await card.boundingBox();
    if (!box) throw new Error(`Missing card ${cardIdx}`);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
      steps: 10,
    });
    await sleep(320);
  }

  // 01: Obsidian/Graphite on Light studio
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/interactive-folder-peek?finish=graphite&stage=light`,
      WIDE_VP,
      "white-studio",
    );
    await openAndHoverCard(page, 1);
    await applyMacroFrame(page, 1.36, '[data-exp-folder="base"]', {
      offsetY: -36,
    });
    const outPath = path.join(outDir, "01-hero-obsidian-on-light.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 02: Alabaster on Dark studio
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/interactive-folder-peek?finish=alabaster&stage=dark`,
      WIDE_VP,
      "charcoal-studio",
    );
    await openAndHoverCard(page, 0);
    await applyMacroFrame(page, 1.36, '[data-exp-folder="base"]', {
      offsetY: -36,
    });
    const outPath = path.join(outDir, "02-hero-alabaster-on-dark.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 03: macOS Daylight environment + light-glass top bar
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/interactive-folder-peek?finish=graphite&stage=macos-daylight`,
      WIDE_VP,
      "macos-daylight",
      { showMenuBar: true },
    );
    await openAndHoverCard(page, 1);
    await applyMacroFrame(page, 1.34, '[data-exp-folder="base"]', {
      offsetY: -32,
    });
    const outPath = path.join(outDir, "03-daylight-environment.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 04: 1.72x Action Detail (Inspected floating card modal)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/interactive-folder-peek?finish=graphite&stage=light`,
      WIDE_VP,
      "macos-mist",
    );
    await page.locator('[data-exp-folder="base"]').click();
    await sleep(500);
    await page.locator('[data-exp-card="1"]').click();
    await sleep(480);
    await applyMacroFrame(page, 1.72, '[data-exp-folder="base"]', {
      offsetY: -34,
    });
    const outPath = path.join(outDir, "04-zoom-action-detail.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 05: 2.15x Edge Craft (Front flap top rim, debossed text & photo frame seams)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/interactive-folder-peek?finish=sky&stage=macos-mist`,
      WIDE_VP,
      "macos-mist",
    );
    await openAndHoverCard(page, 2);
    await applyMacroFrame(page, 2.15, '[data-exp-folder="base"]', {
      offsetX: -24,
      offsetY: -10,
    });
    const outPath = path.join(outDir, "05-zoom-edge-craft.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 06: 1:1 Square Showcase
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/interactive-folder-peek?finish=graphite&stage=macos-mist`,
      SQUARE_VP,
      "macos-mist",
    );
    await openAndHoverCard(page, 1);
    await applyMacroFrame(page, 1.32, '[data-exp-folder="base"]', {
      offsetY: -34,
    });
    const outPath = path.join(outDir, "06-square-showcase.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  return saved;
}

/* -------------------------------------------------------------------------- */
/*  03. Status Pill                                                           */
/* -------------------------------------------------------------------------- */
async function capture03StatusPill(browser, baseUrl) {
  const outDir = await resetExperimentShotsDir("03-status-pill");
  const saved = [];

  // 01: Obsidian on Light studio (Live Syncing)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/fluid-morphing-island?surface=obsidian&stage=light&spring=bouncy`,
      WIDE_VP,
      "white-studio",
    );
    await page.locator('[data-exp-island="root"]').click();
    await sleep(360);
    await page.locator("[data-exp-island-confirm]").click();
    await sleep(980);
    await applyMacroFrame(page, 1.5, '[data-exp-island="root"]');
    const outPath = path.join(outDir, "01-hero-obsidian-on-light.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 02: Alabaster on Dark studio (Confirm expanded card)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/fluid-morphing-island?surface=porcelain&stage=dark&spring=bouncy`,
      WIDE_VP,
      "charcoal-studio",
    );
    await page.locator('[data-exp-island="root"]').click();
    await sleep(420);
    await applyMacroFrame(page, 1.36, '[data-exp-island="root"]');
    const outPath = path.join(outDir, "02-hero-alabaster-on-dark.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 03: iOS Daylight environment ("Live on edge")
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/fluid-morphing-island?surface=obsidian&stage=ios-daylight&spring=bouncy`,
      WIDE_VP,
      "ios-daylight",
    );
    await page.locator('[data-exp-island="root"]').click();
    await sleep(340);
    await page.locator("[data-exp-island-confirm]").click();
    await page.waitForFunction(
      () => document.body.innerText.includes("Live on edge"),
      null,
      { timeout: 5000 },
    );
    await sleep(160);
    await applyMacroFrame(page, 1.48, '[data-exp-island="root"]');
    const outPath = path.join(outDir, "03-daylight-environment.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 04: 1.85x Action Detail (Syncing orbital spinner & 2px cyan hairline)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/fluid-morphing-island?surface=obsidian&stage=light&spring=bouncy`,
      WIDE_VP,
      "macos-mist",
    );
    await page.locator('[data-exp-island="root"]').click();
    await sleep(340);
    await page.locator("[data-exp-island-confirm]").click();
    await sleep(1050);
    await applyMacroFrame(page, 1.85, '[data-exp-island="root"]');
    const outPath = path.join(outDir, "04-zoom-action-detail.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 05: 2.2x Edge Craft (Error state + Retry pill + top specular rim)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/fluid-morphing-island?surface=obsidian&stage=light&spring=bouncy&errorCycle=1`,
      WIDE_VP,
      "white-studio",
    );
    await page.locator('[data-exp-island="root"]').click();
    await sleep(340);
    await page.locator("[data-exp-island-confirm]").click();
    await page.waitForFunction(
      () => document.body.innerText.includes("Build failed"),
      null,
      { timeout: 5000 },
    );
    await sleep(220);
    await applyMacroFrame(page, 2.2, '[data-exp-island="root"]');
    const outPath = path.join(outDir, "05-zoom-edge-craft.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 06: 1:1 Square Showcase
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/fluid-morphing-island?surface=porcelain&stage=macos-mist&spring=bouncy`,
      SQUARE_VP,
      "macos-mist",
    );
    await page.locator('[data-exp-island="root"]').click();
    await sleep(420);
    await applyMacroFrame(page, 1.38, '[data-exp-island="root"]');
    const outPath = path.join(outDir, "06-square-showcase.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  return saved;
}

/* -------------------------------------------------------------------------- */
/*  04. Card Stack                                                            */
/* -------------------------------------------------------------------------- */
async function capture04CardStack(browser, baseUrl) {
  const outDir = await resetExperimentShotsDir("04-card-stack");
  const saved = [];

  async function dragPeek(page, dx = 72) {
    const stack = page.locator('[data-exp-deck="stack"]');
    const box = await stack.boundingBox();
    if (!box) throw new Error("Missing stack bounding box");
    const sx = box.x + box.width / 2;
    const sy = box.y + box.height / 2;
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await page.mouse.move(sx + dx, sy - 8, { steps: 14 });
    await sleep(100);
  }

  // 01: Obsidian nav + dark-rimmed stack on Light studio (Fanned)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/tactile-card-deck?surface=obsidian&stage=light&layout=fanned`,
      WIDE_VP,
      "white-studio",
    );
    await applyMacroFrame(page, 1.18, '[data-exp-deck="stack"]', {
      offsetX: 12,
      offsetY: 16,
    });
    const outPath = path.join(outDir, "01-hero-obsidian-on-light.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 02: Alabaster nav + crisp cards on Dark studio (Cascade)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/tactile-card-deck?surface=alabaster&stage=dark&layout=cascade`,
      WIDE_VP,
      "charcoal-studio",
    );
    await applyMacroFrame(page, 1.18, '[data-exp-deck="stack"]', {
      offsetY: 18,
    });
    const outPath = path.join(outDir, "02-hero-alabaster-on-dark.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 03: iOS Daylight environment (Card 02 on top after next click)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/tactile-card-deck?surface=alabaster&stage=ios-daylight&layout=fanned`,
      WIDE_VP,
      "ios-daylight",
    );
    await page.locator("[data-exp-deck-next]").click();
    await sleep(520);
    await applyMacroFrame(page, 1.16, '[data-exp-deck="stack"]', {
      offsetX: 10,
      offsetY: 16,
    });
    const outPath = path.join(outDir, "03-daylight-environment.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 04: 1.65x Action Detail (Held mid-drag peel showing real-time depth scale-up)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/tactile-card-deck?surface=alabaster&stage=macos-mist&layout=cascade`,
      WIDE_VP,
      "macos-mist",
    );
    await dragPeek(page, 82);
    await applyMacroFrame(page, 1.65, '[data-exp-deck="stack"]', {
      offsetX: 28,
      offsetY: 0,
    });
    const outPath = path.join(outDir, "04-zoom-action-detail.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 05: 2.08x Edge Craft (Crisp overlapping fanned edges + editorial monospace footer)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/tactile-card-deck?surface=obsidian&stage=light&layout=fanned`,
      WIDE_VP,
      "white-studio",
    );
    await applyMacroFrame(page, 2.08, '[data-exp-deck="stack"]', {
      offsetX: 84,
      offsetY: 96,
    });
    const outPath = path.join(outDir, "05-zoom-edge-craft.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 06: 1:1 Square Showcase
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/tactile-card-deck?surface=alabaster&stage=macos-mist&layout=cascade`,
      SQUARE_VP,
      "macos-mist",
    );
    await applyMacroFrame(page, 1.18, '[data-exp-deck="stack"]', {
      offsetY: 16,
    });
    const outPath = path.join(outDir, "06-square-showcase.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  return saved;
}

/* -------------------------------------------------------------------------- */
/*  05. App Dock                                                              */
/* -------------------------------------------------------------------------- */
async function capture05AppDock(browser, baseUrl) {
  const outDir = await resetExperimentShotsDir("05-app-dock");
  const saved = [];

  // 01: Obsidian dock on Light studio (Terminal magnified)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/magnetic-dock?surface=obsidian&stage=light&mag=playful&spring=bouncy`,
      WIDE_VP,
      "white-studio",
    );
    await hoverDockTile(page, "terminal");
    await applyMacroFrame(page, 1.38, '[data-exp-dock="bar"]', {
      offsetY: -18,
    });
    const outPath = path.join(outDir, "01-hero-obsidian-on-light.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 02: Alabaster dock on Dark studio (Tokens magnified)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/magnetic-dock?surface=porcelain&stage=dark&mag=playful&spring=bouncy`,
      WIDE_VP,
      "charcoal-studio",
    );
    await hoverDockTile(page, "tokens");
    await applyMacroFrame(page, 1.38, '[data-exp-dock="bar"]', {
      offsetY: -18,
    });
    const outPath = path.join(outDir, "02-hero-alabaster-on-dark.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 03: macOS Daylight environment + light-glass top bar
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/magnetic-dock?surface=porcelain&stage=macos-daylight&mag=playful&spring=bouncy`,
      WIDE_VP,
      "macos-daylight",
      { dockBottomPx: 54, showMenuBar: true },
    );
    await hoverDockTile(page, "motion");
    const outPath = path.join(outDir, "03-daylight-environment.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 04: 1.85x Action Detail (Magnification peak + floating glass tooltip + shadow elevation)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/magnetic-dock?surface=obsidian&stage=macos-mist&mag=dramatic&spring=bouncy`,
      WIDE_VP,
      "macos-mist",
    );
    await hoverDockTile(page, "tokens");
    await applyMacroFrame(page, 1.85, '[data-exp-dock-item="tokens"]', {
      offsetY: -18,
    });
    const outPath = path.join(outDir, "04-zoom-action-detail.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 05: 2.2x Edge Craft (Satin tile bevels, custom stroke icon & divider rim)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/magnetic-dock?surface=porcelain&stage=macos-mist&mag=playful&spring=bouncy`,
      WIDE_VP,
      "macos-mist",
    );
    await hoverDockTile(page, "terminal");
    await applyMacroFrame(page, 2.2, '[data-exp-dock-item="terminal"]', {
      offsetX: 18,
      offsetY: -6,
    });
    const outPath = path.join(outDir, "05-zoom-edge-craft.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 06: 1:1 Square Showcase
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/magnetic-dock?surface=obsidian&stage=macos-mist&mag=playful&spring=bouncy`,
      SQUARE_VP,
      "macos-mist",
    );
    await hoverDockTile(page, "motion");
    await applyMacroFrame(page, 1.25, '[data-exp-dock="bar"]', {
      offsetY: -18,
    });
    const outPath = path.join(outDir, "06-square-showcase.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  return saved;
}

/* -------------------------------------------------------------------------- */
/*  06. Category Search                                                       */
/* -------------------------------------------------------------------------- */
async function capture06CategorySearch(browser, baseUrl) {
  const outDir = await resetExperimentShotsDir("06-category-search");
  const saved = [];

  // 01: Obsidian on Light studio
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/category-command-search?surface=obsidian&stage=light`,
      WIDE_VP,
      "white-studio",
    );
    await page.locator('[data-exp-search-tag="Heavy Fleece"]').click();
    await sleep(360);
    await applyMacroFrame(page, 1.15, '[data-exp-search="input"]', {
      offsetY: 168,
    });
    const outPath = path.join(outDir, "01-hero-obsidian-on-light.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 02: Alabaster on Dark studio
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/category-command-search?surface=alabaster&stage=dark`,
      WIDE_VP,
      "charcoal-studio",
    );
    await page.locator('[data-exp-search-cat="furniture"]').click();
    await sleep(420);
    await applyMacroFrame(page, 1.15, '[data-exp-search="input"]', {
      offsetY: 168,
    });
    const outPath = path.join(outDir, "02-hero-alabaster-on-dark.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 03: macOS Daylight environment (Filtered "lamp" -> Objects)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/category-command-search?surface=alabaster&stage=macos-daylight`,
      WIDE_VP,
      "macos-daylight",
    );
    await page.locator('[data-exp-search="input"]').fill("lamp");
    await sleep(460);
    await applyMacroFrame(page, 1.14, '[data-exp-search="input"]', {
      offsetY: 168,
    });
    const outPath = path.join(outDir, "03-daylight-environment.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 04: 1.68x Action Detail (Command input + active sub-filter pill & copy)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/category-command-search?surface=obsidian&stage=macos-mist`,
      WIDE_VP,
      "macos-mist",
    );
    await page.locator('[data-exp-search="input"]').fill("knit");
    await sleep(460);
    await applyMacroFrame(page, 1.68, '[data-exp-search="input"]', {
      offsetX: -70,
      offsetY: 105,
    });
    const outPath = path.join(outDir, "04-zoom-action-detail.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 05: 2.1x Edge Craft (Peeking layered photo deck edges & active rail pill)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/category-command-search?surface=alabaster&stage=macos-mist`,
      WIDE_VP,
      "macos-mist",
    );
    await page.locator('[data-exp-search-cat="furniture"]').click();
    await sleep(480);
    await applyMacroFrame(page, 2.1, '[data-exp-search-cat="furniture"]', {
      offsetX: -48,
      offsetY: -120,
    });
    const outPath = path.join(outDir, "05-zoom-edge-craft.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 06: 1:1 Square Showcase
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/category-command-search?surface=obsidian&stage=macos-mist`,
      SQUARE_VP,
      "macos-mist",
    );
    await page.locator('[data-exp-search-cat="objects"]').click();
    await sleep(420);
    await applyMacroFrame(page, 1.12, '[data-exp-search="input"]', {
      offsetY: 168,
    });
    const outPath = path.join(outDir, "06-square-showcase.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  return saved;
}

/* -------------------------------------------------------------------------- */
/*  07. Light Dial                                                            */
/* -------------------------------------------------------------------------- */
async function capture07LightDial(browser, baseUrl) {
  const outDir = await resetExperimentShotsDir("07-light-dial");
  const saved = [];

  // 01: Obsidian/Darkroom dial? Wait: 01 = Light studio / Golden Hour, 02 = Darkroom Cobalt
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/chromatic-lighting-wheel?surface=light`,
      WIDE_VP,
      "native",
    );
    await page.locator('[data-exp-wheel-option="cobalt-night"]').click();
    await sleep(460);
    await applyMacroFrame(page, 1.24, "[data-exp-wheel-track]", {
      rootSelector: '[data-exp-wheel="stage"] > div.relative.z-10',
    });
    const outPath = path.join(outDir, "01-hero-obsidian-on-light.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 02: Darkroom Surface (Cobalt / Ultraviolet on dark studio)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/chromatic-lighting-wheel?surface=darkroom`,
      WIDE_VP,
      "native",
    );
    await page.locator('[data-exp-wheel-option="tungsten"]').click();
    await sleep(460);
    await applyMacroFrame(page, 1.24, "[data-exp-wheel-track]", {
      rootSelector: '[data-exp-wheel="stage"] > div.relative.z-10',
    });
    const outPath = path.join(outDir, "02-hero-alabaster-on-dark.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 03: Warm Golden Hour Daylight Atmosphere
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/chromatic-lighting-wheel?surface=light`,
      WIDE_VP,
      "native",
    );
    await sleep(360);
    await applyMacroFrame(page, 1.24, "[data-exp-wheel-track]", {
      rootSelector: '[data-exp-wheel="stage"] > div.relative.z-10',
    });
    const outPath = path.join(outDir, "03-daylight-environment.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 04: 1.75x Action Detail (Cylindrical drum detents + glowing telemetry pill)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/chromatic-lighting-wheel?surface=darkroom`,
      WIDE_VP,
      "native",
    );
    await page.locator('[data-exp-wheel-option="ultraviolet"]').click();
    await sleep(460);
    await applyMacroFrame(page, 1.75, "[data-exp-wheel-track]", {
      rootSelector: '[data-exp-wheel="stage"] > div.relative.z-10',
      offsetY: -12,
    });
    const outPath = path.join(outDir, "04-zoom-action-detail.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 05: 2.2x Edge Craft (Machined ruler tick rail & indicator needle alignment)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/chromatic-lighting-wheel?surface=light`,
      WIDE_VP,
      "native",
    );
    await page.locator('[data-exp-wheel-option="darkroom"]').click();
    await sleep(460);
    await applyMacroFrame(page, 2.2, "[data-exp-wheel-track]", {
      rootSelector: '[data-exp-wheel="stage"] > div.relative.z-10',
      offsetX: 90,
      offsetY: 10,
    });
    const outPath = path.join(outDir, "05-zoom-edge-craft.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 06: 1:1 Square Showcase
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/chromatic-lighting-wheel?surface=darkroom`,
      SQUARE_VP,
      "native",
    );
    await page.locator('[data-exp-wheel-option="emerald-gel"]').click();
    await sleep(460);
    await applyMacroFrame(page, 1.24, "[data-exp-wheel-track]", {
      rootSelector: '[data-exp-wheel="stage"] > div.relative.z-10',
    });
    const outPath = path.join(outDir, "06-square-showcase.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  return saved;
}

/* -------------------------------------------------------------------------- */
/*  08. Collection Reel                                                       */
/* -------------------------------------------------------------------------- */
async function capture08CollectionReel(browser, baseUrl) {
  const outDir = await resetExperimentShotsDir("08-collection-reel");
  const saved = [];

  // 01: Porcelain Light Studio Hero
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/kinetic-collection-index?theme=light`,
      WIDE_VP,
      "native",
    );
    await page
      .locator('[data-exp-reel-row="editorial-knitwear"]')
      .hover();
    await sleep(460);
    await applyMacroFrame(page, 1.12, '[data-exp-reel="root"]', {
      rootSelector: '[data-exp-reel="root"]',
    });
    const outPath = path.join(outDir, "01-hero-obsidian-on-light.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 02: Obsidian Dark Studio Hero
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/kinetic-collection-index?theme=dark`,
      WIDE_VP,
      "native",
    );
    await page
      .locator('[data-exp-reel-row="monolith-seating"]')
      .hover();
    await sleep(500);
    await applyMacroFrame(page, 1.12, '[data-exp-reel="root"]', {
      rootSelector: '[data-exp-reel="root"]',
    });
    const outPath = path.join(outDir, "02-hero-alabaster-on-dark.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 03: Editorial Lookbook Locked Card
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/kinetic-collection-index?theme=light`,
      WIDE_VP,
      "native",
    );
    await page
      .locator('[data-exp-reel-row="sculptural-lighting"]')
      .click();
    await sleep(520);
    await applyMacroFrame(page, 1.12, '[data-exp-reel="root"]', {
      rootSelector: '[data-exp-reel="root"]',
    });
    const outPath = path.join(outDir, "03-daylight-environment.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 04: 1.72x Action Detail (Locked lookbook frosted drawer + active typographic row)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/kinetic-collection-index?theme=dark`,
      WIDE_VP,
      "native",
    );
    await page
      .locator('[data-exp-reel-row="architectural-ceramics"]')
      .click();
    await sleep(540);
    await applyMacroFrame(page, 1.72, "[data-exp-reel-viewport]", {
      rootSelector: '[data-exp-reel="root"]',
      offsetY: 85,
    });
    const outPath = path.join(outDir, "04-zoom-action-detail.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 05: 2.1x Edge Craft (Continuous strip peek + detent film-track rail + 2px bar)
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/kinetic-collection-index?theme=dark`,
      WIDE_VP,
      "native",
    );
    await page
      .locator('[data-exp-reel-row="monolith-seating"]')
      .hover();
    await sleep(500);
    await applyMacroFrame(page, 2.1, "[data-exp-reel-viewport]", {
      rootSelector: '[data-exp-reel="root"]',
      offsetX: -120,
      offsetY: 40,
    });
    const outPath = path.join(outDir, "05-zoom-edge-craft.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  // 06: 1:1 Square Showcase
  {
    const { context, page } = await preparePage(
      browser,
      `${baseUrl}/embed/kinetic-collection-index?theme=light`,
      SQUARE_VP,
      "native",
    );
    await page
      .locator('[data-exp-reel-row="sculptural-lighting"]')
      .hover();
    await sleep(460);
    await applyMacroFrame(page, 0.96, '[data-exp-reel="root"]', {
      rootSelector: '[data-exp-reel="root"]',
    });
    const outPath = path.join(outDir, "06-square-showcase.png");
    await page.screenshot({ path: outPath });
    await context.close();
    saved.push(outPath);
  }

  return saved;
}

const SUITES = [
  { id: "01", batch: "a", name: "01-radial-menu", fn: capture01RadialMenu },
  { id: "02", batch: "a", name: "02-folder-peek", fn: capture02FolderPeek },
  { id: "03", batch: "a", name: "03-status-pill", fn: capture03StatusPill },
  { id: "04", batch: "a", name: "04-card-stack", fn: capture04CardStack },
  { id: "05", batch: "b", name: "05-app-dock", fn: capture05AppDock },
  { id: "06", batch: "b", name: "06-category-search", fn: capture06CategorySearch },
  { id: "07", batch: "b", name: "07-light-dial", fn: capture07LightDial },
  { id: "08", batch: "b", name: "08-collection-reel", fn: capture08CollectionReel },
];

async function main() {
  const { filters, externalUrl, batch } = parseArgs(process.argv.slice(2));
  const selected =
    batch || filters.length > 0
      ? SUITES.filter((s) => {
          if (batch && s.batch === batch) return true;
          return filters.some((f) => s.id === f || s.name.includes(f));
        })
      : SUITES;

  if (selected.length === 0) {
    console.error(`No matching capture suites found.`);
    process.exit(1);
  }

  let serverProc = null;
  let baseUrl = externalUrl;

  if (!baseUrl) {
    const local3001 = "http://localhost:3001";
    if (await checkHttpOk(`${local3001}/embed/radial-orbital-fab`)) {
      baseUrl = local3001;
      console.log(`Using running Next.js dev server at ${baseUrl}`);
    } else {
      console.log(`Booting temporary Next.js dev server on port ${DEFAULT_PORT}...`);
      const spawned = spawnNextDev(DEFAULT_PORT);
      serverProc = spawned.child;
      baseUrl = await waitForServer(
        `http://localhost:${DEFAULT_PORT}`,
        serverProc,
        spawned.getLogs,
      );
      console.log(`Temporary Next.js dev server ready at ${baseUrl}`);
    }
  }

  const exe = resolveChromiumExecutable();
  const launchArgs = [
    "--ignore-gpu-blocklist",
    "--enable-gpu-rasterization",
  ];
  if (process.platform === "win32") {
    launchArgs.unshift("--use-gl=angle", "--use-angle=d3d11");
  }

  const browser = await chromium.launch({
    headless: true,
    ...exe,
    args: launchArgs,
  });

  try {
    const allFiles = [];
    for (const suite of selected) {
      console.log(`\n→ Capturing 6-shot 4K suite: ${suite.name}...`);
      const files = await suite.fn(browser, baseUrl);
      for (const filePath of files) {
        const meta = readPngDimensions(filePath);
        const kb = (meta.bytes / 1024).toFixed(0);
        const rel = path.relative(process.cwd(), filePath);
        console.log(`  ✓ ${rel} (${meta.width}x${meta.height}, ${kb}KB)`);
        allFiles.push(filePath);
      }
    }

    console.log(
      `\n✓ Finished capturing ${allFiles.length} crisp 4K PNGs cleanly!`,
    );
  } finally {
    await browser.close();
    killProcessTree(serverProc);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
