#!/usr/bin/env node

import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { performance as nodePerf } from "node:perf_hooks";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const ffmpegStaticPath = require("ffmpeg-static");
const ffmpegBinary =
  process.env.FFMPEG_PATH ||
  (ffmpegStaticPath && fs.existsSync(ffmpegStaticPath)
    ? ffmpegStaticPath
    : "ffmpeg");

const VIEWPORT = { width: 800, height: 500 };
const DEVICE_SCALE_FACTOR = 1.6; // Exact 1280x800 framebuffer
const TARGET_WIDTH = 1280;
const TARGET_HEIGHT = 800;
const DEFAULT_PORT = 3109;

function parseArgs(argv) {
  let experimentId = "01-radial-orbital-fab";
  let externalUrl = null;

  for (const arg of argv) {
    if (arg.startsWith("--url=")) {
      externalUrl = arg.slice("--url=".length).replace(/\/+$/, "");
    } else if (!arg.startsWith("-")) {
      experimentId = arg;
    }
  }

  const slug = experimentId.replace(/^\d+-/, "");
  return { experimentId, slug, externalUrl };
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

function realSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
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
      const existingMatch = logs.match(/Another next dev server is already running[\s\S]*?- Local:\s+(https?:\/\/[^\s]+)/i);
      if (existingMatch) {
        return existingMatch[1];
      }
      throw new Error(
        `Next.js server exited prematurely (code ${childProc.exitCode}):\n${logs}`,
      );
    }
    if (await checkHttpOk(url)) return url;
    await realSleep(400);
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
    // Process already exited
  }
}

/**
 * Clean JS timer/clock dilation matching Chromium's Animation.setPlaybackRate(1 / slowFactor).
 * Deliberately does NOT touch Element.prototype.animate or document.getAnimations() so
 * motion/react's WAAPI spring scheduler runs natively without interference.
 */
function getClockDilationInitScript(slowFactor) {
  return `(() => {
    const SCALE = 1 / ${slowFactor};
    const FACTOR = ${slowFactor};

    const origPerfNow = performance.now.bind(performance);
    const origDateNow = Date.now.bind(Date);
    const origRAF = window.requestAnimationFrame.bind(window);
    const origCAF = window.cancelAnimationFrame.bind(window);
    const origSetTimeout = window.setTimeout.bind(window);
    const origClearTimeout = window.clearTimeout.bind(window);
    const origSetInterval = window.setInterval.bind(window);
    const origClearInterval = window.clearInterval.bind(window);

    const t0Perf = origPerfNow();
    const t0Date = origDateNow();

    const dilatedPerfNow = () => t0Perf + (origPerfNow() - t0Perf) * SCALE;

    Object.defineProperty(performance, "now", {
      configurable: true,
      writable: true,
      value: dilatedPerfNow,
    });

    Date.now = () => Math.floor(t0Date + (origDateNow() - t0Date) * SCALE);

    window.requestAnimationFrame = (callback) => {
      return origRAF(() => {
        callback(dilatedPerfNow());
      });
    };
    window.cancelAnimationFrame = origCAF;

    window.setTimeout = (fn, delay = 0, ...args) => {
      const scaled = Math.max(0, Number(delay || 0)) * FACTOR;
      return origSetTimeout(fn, scaled, ...args);
    };
    window.clearTimeout = origClearTimeout;

    window.setInterval = (fn, delay = 0, ...args) => {
      const scaled = Math.max(0, Number(delay || 0)) * FACTOR;
      return origSetInterval(fn, scaled, ...args);
    };
    window.clearInterval = origClearInterval;
  })();`;
}

async function injectVirtualCursorAndHideDevBadge(page) {
  await page.addStyleTag({
    content: `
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

  await page.evaluate(() => {
    if (document.getElementById("craft-lab-virtual-cursor")) return;

    const container = document.createElement("div");
    container.id = "craft-lab-virtual-cursor";
    Object.assign(container.style, {
      position: "fixed",
      left: "0px",
      top: "0px",
      width: "0px",
      height: "0px",
      zIndex: "99999",
      pointerEvents: "none",
      transform: "translate3d(-120px, -120px, 0)",
    });

    const ring = document.createElement("div");
    Object.assign(ring.style, {
      position: "absolute",
      left: "-11px",
      top: "-11px",
      width: "22px",
      height: "22px",
      borderRadius: "9999px",
      border: "1.5px solid rgba(15, 23, 42, 0.78)",
      background: "rgba(255, 255, 255, 0.28)",
      backdropFilter: "blur(4px)",
      WebkitBackdropFilter: "blur(4px)",
      boxShadow: "0 2px 8px rgba(15, 23, 42, 0.14)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      transform: "scale(1)",
      transition: "none",
    });

    const dot = document.createElement("div");
    Object.assign(dot.style, {
      width: "4.5px",
      height: "4.5px",
      borderRadius: "9999px",
      background: "rgba(15, 23, 42, 0.9)",
    });

    ring.appendChild(dot);
    container.appendChild(ring);
    document.body.appendChild(container);

    let curX = -120;
    let curY = -120;

    const setCursorPos = (x, y) => {
      curX = x;
      curY = y;
      container.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
    };
    window.__setVirtualCursor = setCursorPos;

    const spawnTapRipple = (x, y) => {
      const ripple = document.createElement("div");
      Object.assign(ripple.style, {
        position: "fixed",
        left: `${x - 11}px`,
        top: `${y - 11}px`,
        width: "22px",
        height: "22px",
        borderRadius: "9999px",
        border: "1.5px solid rgba(15, 23, 42, 0.55)",
        pointerEvents: "none",
        zIndex: "99998",
        transform: "scale(0.8)",
        opacity: "0.75",
      });
      document.body.appendChild(ripple);

      const start = performance.now();
      const duration = 220;

      const tick = (now) => {
        const p = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        const scale = 0.8 + eased * 1.35;
        const opacity = 0.75 * (1 - p);
        ripple.style.transform = `scale(${scale.toFixed(3)})`;
        ripple.style.opacity = opacity.toFixed(3);
        if (p < 1) {
          requestAnimationFrame(tick);
        } else {
          ripple.remove();
        }
      };
      requestAnimationFrame(tick);
    };

    window.addEventListener(
      "pointermove",
      (e) => {
        if (
          e.clientX > 0 &&
          e.clientY > 0 &&
          e.clientX < window.innerWidth - 1 &&
          e.clientY < window.innerHeight - 1
        ) {
          setCursorPos(e.clientX, e.clientY);
        }
      },
      true,
    );

    window.addEventListener(
      "pointerdown",
      (e) => {
        setCursorPos(e.clientX, e.clientY);
        ring.style.transform = "scale(0.82)";
        spawnTapRipple(curX, curY);
      },
      true,
    );

    window.addEventListener(
      "pointerup",
      () => {
        ring.style.transform = "scale(1)";
      },
      true,
    );
  });
}

function cubicEaseInOut(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

async function smoothMove(
  page,
  from,
  to,
  pageDurationMs,
  slowFactor,
  arcBias = null,
) {
  const realDuration = pageDurationMs * slowFactor;
  const stepRealMs = 12;
  const start = nodePerf.now();

  const ctrlX = arcBias
    ? (from.x + to.x) / 2 + arcBias.x
    : (from.x + to.x) / 2;
  const ctrlY = arcBias
    ? (from.y + to.y) / 2 + arcBias.y
    : (from.y + to.y) / 2;

  while (true) {
    const elapsed = nodePerf.now() - start;
    const rawT = Math.min(1, elapsed / realDuration);
    const t = cubicEaseInOut(rawT);

    const inv = 1 - t;
    const x = inv * inv * from.x + 2 * inv * t * ctrlX + t * t * to.x;
    const y = inv * inv * from.y + 2 * inv * t * ctrlY + t * t * to.y;

    await page.mouse.move(x, y);
    await page.evaluate(
      ([cx, cy]) => window.__setVirtualCursor?.(cx, cy),
      [x, y],
    );

    if (rawT >= 1) break;
    await realSleep(stepRealMs);
  }

  return { x: to.x, y: to.y };
}

async function getCenter(page, selector) {
  const locator = page.locator(selector);
  await locator.waitFor({ state: "visible", timeout: 5000 });
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error(`Missing bounding box for ${selector}`);
  }
  return {
    x: box.x + box.width / 2,
    y: box.y + box.height / 2,
  };
}

/**
 * Starts an in-page rAF sampler that tracks data-fab-item="files" center-to-center
 * distance from data-fab="trigger" for 700ms (dilated page-time) after burst begins.
 */
async function startBurstPhysicsSampler(page) {
  await page.evaluate(() => {
    window.__burstPhysicsResult = new Promise((resolve) => {
      let startTime = null;
      let peakRadius = 0;
      let restingRadius = 0;
      let samples = 0;

      const sample = (now) => {
        const trigger = document.querySelector('[data-fab="trigger"]');
        const files = document.querySelector('[data-fab-item="files"]');

        if (trigger && files) {
          if (startTime === null) startTime = now;
          const tr = trigger.getBoundingClientRect();
          const fr = files.getBoundingClientRect();
          const dist = Math.hypot(
            fr.left + fr.width / 2 - (tr.left + tr.width / 2),
            fr.top + fr.height / 2 - (tr.top + tr.height / 2),
          );
          if (dist > peakRadius) peakRadius = dist;
          restingRadius = dist;
          samples++;
        }

        if (startTime !== null && now - startTime >= 700) {
          resolve({
            restingRadius: Number(restingRadius.toFixed(2)),
            peakRadius: Number(peakRadius.toFixed(2)),
            samples,
          });
          return;
        }
        requestAnimationFrame(sample);
      };

      requestAnimationFrame(sample);
    });
  });
}

async function runRadialOrbitalFabChoreography(
  page,
  slowFactor,
  onBurstMetrics = null,
) {
  const hold = (pageMs) => realSleep(pageMs * slowFactor);
  const pressAndRelease = async (squishMs = 110) => {
    await page.mouse.down();
    await hold(squishMs);
    await page.mouse.up();
  };

  const offStage = { x: VIEWPORT.width + 24, y: VIEWPORT.height + 24 };
  let cursor = { ...offStage };
  await page.mouse.move(cursor.x, cursor.y);
  await page.evaluate(
    ([cx, cy]) => window.__setVirtualCursor?.(cx, cy),
    [cursor.x, cursor.y],
  );

  // Beat 1 — Lift, Squish & Bouncy Burst
  await hold(350);
  const fabCenter = await getCenter(page, '[data-fab="trigger"]');
  cursor = await smoothMove(page, cursor, fabCenter, 340, slowFactor);
  await hold(180);

  await startBurstPhysicsSampler(page);
  const burstStartWallMs = nodePerf.now();
  await pressAndRelease(110);
  await hold(550);

  // Beat 2 — Fluid 3-Orb Hover Sweep & Arc Repulsion
  const cloudCenter = await getCenter(page, '[data-fab-item="cloud"]');
  cursor = await smoothMove(page, cursor, cloudCenter, 360, slowFactor);
  const burstEndWallMs = nodePerf.now();

  const physics = await page.evaluate(() => window.__burstPhysicsResult);
  if (onBurstMetrics) {
    onBurstMetrics({
      physics,
      burstStartWallMs,
      burstEndWallMs,
    });
  }

  await hold(480);

  const imagesCenter = await getCenter(page, '[data-fab-item="images"]');
  cursor = await smoothMove(page, cursor, imagesCenter, 340, slowFactor, {
    x: -14,
    y: -14,
  });
  await hold(480);

  const filesCenter = await getCenter(page, '[data-fab-item="files"]');
  cursor = await smoothMove(page, cursor, filesCenter, 340, slowFactor, {
    x: -10,
    y: -14,
  });
  await hold(480);

  const driftSpot = { x: fabCenter.x + 115, y: fabCenter.y - 62 };
  cursor = await smoothMove(page, cursor, driftSpot, 280, slowFactor);
  await hold(320);

  // Beat 3 — Crisp Collapse & Re-Open
  cursor = await smoothMove(page, cursor, fabCenter, 300, slowFactor);
  await pressAndRelease(95);
  await hold(420);

  await pressAndRelease(95);
  await hold(450);

  // Beat 4 — Click Pink Cloud
  const cloudAction = await getCenter(page, '[data-fab-item="cloud"]');
  cursor = await smoothMove(page, cursor, cloudAction, 320, slowFactor);
  await hold(160);
  await pressAndRelease(95);
  await hold(1150);

  // Beat 5 — Click Amber Images
  cursor = await smoothMove(page, cursor, fabCenter, 280, slowFactor);
  await pressAndRelease(95);
  await hold(400);

  const imagesAction = await getCenter(page, '[data-fab-item="images"]');
  cursor = await smoothMove(page, cursor, imagesAction, 320, slowFactor);
  await hold(160);
  await pressAndRelease(95);
  await hold(1150);

  // Beat 6 — Click Blue Files & Seamless Exit
  cursor = await smoothMove(page, cursor, fabCenter, 280, slowFactor);
  await pressAndRelease(95);
  await hold(400);

  const filesAction = await getCenter(page, '[data-fab-item="files"]');
  cursor = await smoothMove(page, cursor, filesAction, 320, slowFactor);
  await hold(160);
  await pressAndRelease(95);

  cursor = await smoothMove(page, cursor, offStage, 480, slowFactor);
  await hold(670);
}

const CHOREOGRAPHIES = {
  "01-radial-orbital-fab": runRadialOrbitalFabChoreography,
  "radial-orbital-fab": runRadialOrbitalFabChoreography,
};

async function verifyEmbedReady(page) {
  await page.waitForLoadState("load");
  await page.waitForFunction(() => {
    const btn = document.querySelector('[data-fab="trigger"]');
    return (
      btn &&
      Object.keys(btn).some((k) => k.startsWith("__react"))
    );
  });
  await page.evaluate(async () => {
    await document.fonts.ready;
    const imgs = Array.from(document.querySelectorAll("img"));
    await Promise.all(
      imgs.map((img) => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise((resolve, reject) => {
          img.addEventListener("load", resolve, { once: true });
          img.addEventListener(
            "error",
            () => reject(new Error(`Failed to load image: ${img.src}`)),
            { once: true },
          );
        });
      }),
    );
  });
}

async function verifyAllIconsInPlace(page) {
  const result = await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll("img"));
    return imgs.map((img) => ({
      src: img.getAttribute("src"),
      complete: img.complete,
      naturalWidth: img.naturalWidth,
    }));
  });

  if (result.length === 0) {
    throw new Error("Expected SVG <img> icons on page, found none.");
  }

  for (const item of result) {
    if (!item.complete || item.naturalWidth <= 0) {
      throw new Error(`Icon failed to load: ${JSON.stringify(item)}`);
    }
  }
}

async function captureWithScreencast(browser, targetUrl, choreography, framesDir) {
  const SLOW_FACTOR = 2; // 0.5x native engine lockstep
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: DEVICE_SCALE_FACTOR,
  });
  await context.addInitScript(getClockDilationInitScript(SLOW_FACTOR));

  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);

  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", {
    playbackRate: 1 / SLOW_FACTOR,
  });

  await page.goto(targetUrl, { waitUntil: "load" });
  await cdp.send("Animation.setPlaybackRate", {
    playbackRate: 1 / SLOW_FACTOR,
  });
  await verifyEmbedReady(page);
  await injectVirtualCursorAndHideDevBadge(page);

  const frames = [];
  const pendingWrites = new Set();
  let frameIndex = 0;
  let burstInfo = null;
  let acceptingFrames = true;

  cdp.on("Page.screencastFrame", (event) => {
    cdp
      .send("Page.screencastFrameAck", { sessionId: event.sessionId })
      .catch(() => {});

    if (!acceptingFrames) return;

    const wallMs = nodePerf.now();
    const metaSec =
      typeof event.metadata?.timestamp === "number"
        ? event.metadata.timestamp
        : wallMs / 1000;
    const filename = `frame_${String(++frameIndex).padStart(6, "0")}.jpg`;
    const filePath = path.join(framesDir, filename);

    const writePromise = fsp
      .writeFile(filePath, Buffer.from(event.data, "base64"))
      .finally(() => pendingWrites.delete(writePromise));
    pendingWrites.add(writePromise);

    frames.push({
      filename,
      tSec: metaSec,
      wallMs,
    });
  });

  await cdp.send("Page.startScreencast", {
    format: "jpeg",
    quality: 96,
    maxWidth: TARGET_WIDTH,
    maxHeight: TARGET_HEIGHT,
    everyNthFrame: 1,
  });

  // Ensure initial frame commits cleanly
  await realSleep(120);

  console.log(
    `Recording via CDP Page.startScreencast at ${1 / SLOW_FACTOR}x native lockstep...`,
  );

  await choreography(page, SLOW_FACTOR, (metrics) => {
    burstInfo = metrics;
  });

  const endWallMs = nodePerf.now();
  acceptingFrames = false;
  await cdp.send("Page.stopScreencast").catch(() => {});
  await Promise.all(Array.from(pendingWrites));
  await context.close();

  if (frames.length > 0) {
    const lastFrame = frames[frames.length - 1];
    const trailingWallSec = (endWallMs - lastFrame.wallMs) / 1000;
    if (trailingWallSec > 0.02) {
      frames.push({
        filename: lastFrame.filename,
        tSec: lastFrame.tSec + trailingWallSec,
        wallMs: endWallMs,
      });
    }
  }

  // Compute effective FPS during active burst motion
  let effectiveMotionFps = 0;
  if (burstInfo) {
    const activeFrames = frames.filter(
      (f) =>
        f.wallMs >= burstInfo.burstStartWallMs &&
        f.wallMs <= burstInfo.burstEndWallMs,
    );
    const burstReconstructedSec =
      (burstInfo.burstEndWallMs - burstInfo.burstStartWallMs) /
      1000 /
      SLOW_FACTOR;
    effectiveMotionFps =
      burstReconstructedSec > 0
        ? activeFrames.length / burstReconstructedSec
        : 0;
  }

  return {
    mode: "screencast",
    slowFactor: SLOW_FACTOR,
    frames,
    burstInfo,
    effectiveMotionFps,
  };
}

async function captureWithJpegFallback(browser, targetUrl, choreography, framesDir) {
  const SLOW_FACTOR = 4; // 0.25x fallback for fast JPEG captureScreenshot
  const CAPTURE_INTERVAL_REAL_MS = 1000 / (60 / SLOW_FACTOR); // ~66.67ms

  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: DEVICE_SCALE_FACTOR,
  });
  await context.addInitScript(getClockDilationInitScript(SLOW_FACTOR));

  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);

  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", {
    playbackRate: 1 / SLOW_FACTOR,
  });

  await page.goto(targetUrl, { waitUntil: "load" });
  await cdp.send("Animation.setPlaybackRate", {
    playbackRate: 1 / SLOW_FACTOR,
  });
  await verifyEmbedReady(page);
  await injectVirtualCursorAndHideDevBadge(page);

  const frames = [];
  const pendingWrites = new Set();
  let capturing = true;
  let frameIndex = 0;
  let burstInfo = null;

  const captureLoop = (async () => {
    while (capturing) {
      const iterStart = nodePerf.now();
      const { data } = await cdp.send("Page.captureScreenshot", {
        format: "jpeg",
        quality: 92,
        clip: {
          x: 0,
          y: 0,
          width: VIEWPORT.width,
          height: VIEWPORT.height,
          scale: DEVICE_SCALE_FACTOR,
        },
      });
      if (!capturing) break;

      const wallMs = nodePerf.now();
      const filename = `frame_${String(++frameIndex).padStart(6, "0")}.jpg`;
      const filePath = path.join(framesDir, filename);

      const writePromise = fsp
        .writeFile(filePath, Buffer.from(data, "base64"))
        .finally(() => pendingWrites.delete(writePromise));
      pendingWrites.add(writePromise);

      frames.push({
        filename,
        tSec: wallMs / 1000,
        wallMs,
      });

      const elapsed = nodePerf.now() - iterStart;
      const remaining = CAPTURE_INTERVAL_REAL_MS - elapsed;
      if (remaining > 1 && capturing) {
        await realSleep(remaining);
      }
    }
  })();

  console.log(
    `Recording via fast JPEG captureScreenshot fallback at ${1 / SLOW_FACTOR}x...`,
  );

  await choreography(page, SLOW_FACTOR, (metrics) => {
    burstInfo = metrics;
  });

  capturing = false;
  await captureLoop;
  await Promise.all(Array.from(pendingWrites));
  await context.close();

  let effectiveMotionFps = 0;
  if (burstInfo) {
    const activeFrames = frames.filter(
      (f) =>
        f.wallMs >= burstInfo.burstStartWallMs &&
        f.wallMs <= burstInfo.burstEndWallMs,
    );
    const burstReconstructedSec =
      (burstInfo.burstEndWallMs - burstInfo.burstStartWallMs) /
      1000 /
      SLOW_FACTOR;
    effectiveMotionFps =
      burstReconstructedSec > 0
        ? activeFrames.length / burstReconstructedSec
        : 0;
  }

  return {
    mode: "jpeg-fallback",
    slowFactor: SLOW_FACTOR,
    frames,
    burstInfo,
    effectiveMotionFps,
  };
}

async function encodeOutputs(frames, slowFactor, framesDir, outputDir, baseName) {
  const ffconcatPath = path.join(framesDir, "frames.ffconcat");
  const lines = ["ffconcat version 1.0"];

  for (let i = 0; i < frames.length; i++) {
    lines.push(`file '${frames[i].filename}'`);
    if (i < frames.length - 1) {
      const wallDeltaSec = Math.max(
        0.001,
        frames[i + 1].tSec - frames[i].tSec,
      );
      const durSec = wallDeltaSec / slowFactor;
      lines.push(`duration ${durSec.toFixed(6)}`);
    }
  }

  await fsp.writeFile(ffconcatPath, `${lines.join("\n")}\n`, "utf8");

  const mp4Path = path.join(outputDir, `${baseName}.mp4`);
  const gifPath = path.join(outputDir, `${baseName}.gif`);
  const palettePath = path.join(framesDir, "palette.png");

  console.log(`Encoding locked-60fps MP4 -> ${mp4Path}`);
  execFileSync(
    ffmpegBinary,
    [
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      ffconcatPath,
      "-vf",
      `scale=${TARGET_WIDTH}:${TARGET_HEIGHT}:flags=lanczos,fps=60`,
      "-c:v",
      "libx264",
      "-crf",
      "15",
      "-preset",
      "slow",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      "-y",
      mp4Path,
    ],
    { stdio: "inherit" },
  );

  console.log(`Generating 2-pass diff-optimized palette -> ${palettePath}`);
  execFileSync(
    ffmpegBinary,
    [
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      ffconcatPath,
      "-vf",
      "fps=30,scale=800:-1:flags=lanczos,palettegen=max_colors=256:stats_mode=diff",
      "-y",
      palettePath,
    ],
    { stdio: "inherit" },
  );

  console.log(`Encoding 30fps diff-optimized GIF -> ${gifPath}`);
  execFileSync(
    ffmpegBinary,
    [
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      ffconcatPath,
      "-i",
      palettePath,
      "-lavfi",
      "fps=30,scale=800:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle",
      "-y",
      gifPath,
    ],
    { stdio: "inherit" },
  );

  return { mp4Path, gifPath };
}

async function main() {
  const { experimentId, slug, externalUrl } = parseArgs(process.argv.slice(2));
  const choreography =
    CHOREOGRAPHIES[experimentId] || CHOREOGRAPHIES[slug];

  if (!choreography) {
    throw new Error(
      `No choreography registered for "${experimentId}" (slug "${slug}")`,
    );
  }

  let baseUrl = externalUrl || `http://localhost:${DEFAULT_PORT}`;

  const outputDir = path.resolve("exports", "reels", experimentId);
  const framesDir = await fsp.mkdtemp(
    path.join(os.tmpdir(), `craft-lab-${experimentId}-`),
  );

  await fsp.mkdir(outputDir, { recursive: true });

  let serverProc = null;
  let browser = null;

  try {
    if (!externalUrl) {
      console.log(`Starting ephemeral Next.js server on port ${DEFAULT_PORT}...`);
      const spawned = spawnNextDev(DEFAULT_PORT);
      const readyUrl = await waitForServer(
        baseUrl,
        spawned.child,
        spawned.getLogs,
      );
      if (spawned.child.exitCode === null) {
        serverProc = spawned.child;
      } else {
        baseUrl = readyUrl;
        console.log(`Reusing running Next.js dev server at ${baseUrl}`);
      }
    }

    const targetUrl = `${baseUrl}/embed/${slug}`;

    const launchOpts = resolveChromiumExecutable();
    const args = [
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      "--disable-backgrounding-occluded-windows",
    ];
    if (process.platform === "win32") {
      args.push("--use-gl=angle", "--use-angle=d3d11");
    }

    console.log("Launching Chromium...");
    browser = await chromium.launch({
      headless: true,
      ...launchOpts,
      args,
    });

    // 1. Warm-up pass
    {
      const warmContext = await browser.newContext({
        viewport: VIEWPORT,
        deviceScaleFactor: DEVICE_SCALE_FACTOR,
      });
      const warmPage = await warmContext.newPage();
      console.log(`Warming up ${targetUrl}...`);
      await warmPage.goto(targetUrl, { waitUntil: "load" });
      await verifyEmbedReady(warmPage);
      await verifyAllIconsInPlace(warmPage);

      await warmPage.locator('[data-fab="trigger"]').click();
      await realSleep(350);
      await verifyAllIconsInPlace(warmPage);
      await warmContext.close();
      console.log("Warm-up complete: fonts ready and all 4 SVG icons verified.");
    }

    // 2. Primary capture via Page.startScreencast at 0.5x lockstep
    let captureResult = await captureWithScreencast(
      browser,
      targetUrl,
      choreography,
      framesDir,
    );

    if (captureResult.effectiveMotionFps < 40) {
      console.warn(
        `Screencast yielded ${captureResult.effectiveMotionFps.toFixed(1)} effective fps (< 40). Falling back to 0.25x fast JPEG captureScreenshot...`,
      );
      // Clear previous frames before fallback pass
      const oldFiles = await fsp.readdir(framesDir);
      await Promise.all(
        oldFiles.map((f) => fsp.rm(path.join(framesDir, f), { force: true })),
      );
      captureResult = await captureWithJpegFallback(
        browser,
        targetUrl,
        choreography,
        framesDir,
      );
    }

    const { frames, slowFactor, burstInfo, effectiveMotionFps, mode } =
      captureResult;

    const physics = burstInfo?.physics;
    console.log("Physics & Smoothness Self-Test:");
    console.log(`  Capture Mode:       ${mode}`);
    console.log(`  restingRadius:      ${physics?.restingRadius ?? "N/A"} px`);
    console.log(`  peakRadius:         ${physics?.peakRadius ?? "N/A"} px`);
    console.log(`  rAF Samples (700ms): ${physics?.samples ?? 0}`);
    console.log(`  effectiveMotionFps: ${effectiveMotionFps.toFixed(1)} fps`);

    if (!physics || physics.peakRadius < physics.restingRadius + 4) {
      throw new Error(
        `Spring overshoot self-test failed: peakRadius (${physics?.peakRadius}) did not overshoot restingRadius (${physics?.restingRadius}) by >= 4px`,
      );
    }

    const reconstructedDurationSec =
      frames.length > 1
        ? (frames[frames.length - 1].tSec - frames[0].tSec) / slowFactor
        : 0;

    console.log(
      `Captured ${frames.length} unique frames (~${reconstructedDurationSec.toFixed(2)}s reconstructed 1x duration).`,
    );

    const { mp4Path, gifPath } = await encodeOutputs(
      frames,
      slowFactor,
      framesDir,
      outputDir,
      experimentId,
    );

    const mp4Size = fs.statSync(mp4Path).size;
    const gifSize = fs.statSync(gifPath).size;

    console.log("Done!");
    console.log(`  Frames:   ${frames.length}`);
    console.log(`  Duration: ${reconstructedDurationSec.toFixed(2)}s`);
    console.log(`  MP4:      ${mp4Path} (${(mp4Size / 1024).toFixed(1)} KB)`);
    console.log(`  GIF:      ${gifPath} (${(gifSize / 1024).toFixed(1)} KB)`);
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    killProcessTree(serverProc);
    await fsp.rm(framesDir, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
