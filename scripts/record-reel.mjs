#!/usr/bin/env node

import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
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

const VIEWPORT = { width: 1280, height: 800 };
const DEVICE_SCALE_FACTOR = 1.5; // 1920x1200 supersampled capture
const FPS = 60;
const DT_MS = 1000 / FPS;
const DEFAULT_PORT = 3109;

function parseArgs(argv) {
  const targets = [];
  let externalUrl = null;
  let batch = null;
  let runAll = false;
  let skipExisting = false;

  for (const arg of argv) {
    if (arg.startsWith("--url=")) {
      externalUrl = arg.slice("--url=".length).replace(/\/+$/, "");
    } else if (arg.startsWith("--batch=")) {
      batch = arg.slice("--batch=".length).trim().toLowerCase();
    } else if (arg === "--all") {
      runAll = true;
    } else if (arg === "--skip-existing") {
      skipExisting = true;
    } else if (!arg.startsWith("-")) {
      targets.push(arg.trim().toLowerCase());
    }
  }

  return { targets, externalUrl, batch, runAll, skipExisting };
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

function sleep(ms) {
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
    // Already exited
  }
}

async function detectGpuRenderer(page) {
  return page.evaluate(() => {
    try {
      const canvas = document.createElement("canvas");
      const gl =
        canvas.getContext("webgl2") ||
        canvas.getContext("webgl") ||
        canvas.getContext("experimental-webgl");
      if (!gl) return "unavailable";
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      if (ext) {
        return gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      }
      return gl.getParameter(gl.RENDERER);
    } catch {
      return "error";
    }
  });
}

/**
 * Deterministic Virtual Clock script (installed via page.addInitScript).
 * Starts in passthrough mode so hydration, React useEffect URL params,
 * fonts, and images load at full native speed. Once __STUDIO_ENABLE_VIRTUAL_TIME__
 * is invoked, all JS timers, rAF callbacks, and WAAPI animations step deterministically
 * at exact 16.666667ms (60fps) per frame.
 */
const VIRTUAL_CLOCK_INIT_SCRIPT = () => {
  const _perfNow = window.performance.now.bind(window.performance);
  const _dateNow = Date.now.bind(Date);
  const _rAF = window.requestAnimationFrame.bind(window);
  const _cAF = window.cancelAnimationFrame.bind(window);
  const _setTimeout = window.setTimeout.bind(window);
  const _clearTimeout = window.clearTimeout.bind(window);
  const _setInterval = window.setInterval.bind(window);
  const _clearInterval = window.clearInterval.bind(window);

  let enabled = false;
  let virtualPerf = 0;
  let virtualDate = 0;
  let nextRafId = 1;
  let nextTimerId = 1;
  const rafCallbacks = new Map();
  const timers = new Map();

  window.performance.now = () => (enabled ? virtualPerf : _perfNow());
  Date.now = () => (enabled ? Math.round(virtualDate) : _dateNow());

  window.requestAnimationFrame = (cb) => {
    if (!enabled) return _rAF(cb);
    const id = nextRafId++;
    rafCallbacks.set(id, cb);
    return id;
  };

  window.cancelAnimationFrame = (id) => {
    if (!enabled) return _cAF(id);
    rafCallbacks.delete(id);
  };

  window.setTimeout = (cb, delay = 0, ...args) => {
    if (!enabled) return _setTimeout(cb, delay, ...args);
    const id = nextTimerId++;
    const fn = typeof cb === "function" ? cb : () => {};
    timers.set(id, {
      id,
      fn,
      args,
      nextAt: virtualPerf + Math.max(0, Number(delay) || 0),
      interval: null,
    });
    return id;
  };

  window.clearTimeout = (id) => {
    _clearTimeout(id);
    timers.delete(id);
  };

  window.setInterval = (cb, delay = 0, ...args) => {
    if (!enabled) return _setInterval(cb, delay, ...args);
    const id = nextTimerId++;
    const fn = typeof cb === "function" ? cb : () => {};
    const step = Math.max(1, Number(delay) || 1);
    timers.set(id, {
      id,
      fn,
      args,
      nextAt: virtualPerf + step,
      interval: step,
    });
    return id;
  };

  window.clearInterval = (id) => {
    _clearInterval(id);
    timers.delete(id);
  };

  window.__STUDIO_ENABLE_VIRTUAL_TIME__ = () => {
    if (enabled) return;
    virtualPerf = _perfNow();
    virtualDate = _dateNow();
    enabled = true;
  };

  window.__STUDIO_VIRTUAL_NOW__ = () => virtualPerf;

  window.__STUDIO_STEP__ = (dtMs = 1000 / 60) => {
    if (!enabled) return Promise.resolve();
    const targetPerf = virtualPerf + dtMs;

    let safety = 0;
    while (safety++ < 64) {
      let earliest = null;
      for (const t of timers.values()) {
        if (
          t.nextAt <= targetPerf &&
          (!earliest || t.nextAt < earliest.nextAt)
        ) {
          earliest = t;
        }
      }
      if (!earliest) break;
      const delta = Math.max(0, earliest.nextAt - virtualPerf);
      virtualPerf += delta;
      virtualDate += delta;
      if (earliest.interval !== null) {
        earliest.nextAt += earliest.interval;
      } else {
        timers.delete(earliest.id);
      }
      try {
        earliest.fn(...earliest.args);
      } catch (err) {
        console.error("[virtual-timer]", err);
      }
    }

    const rem = targetPerf - virtualPerf;
    if (rem > 0) {
      virtualPerf += rem;
      virtualDate += rem;
    }

    const batch = Array.from(rafCallbacks.entries());
    rafCallbacks.clear();
    for (const [, cb] of batch) {
      try {
        cb(virtualPerf);
      } catch (err) {
        console.error("[virtual-raf]", err);
      }
    }

    if (typeof document.getAnimations === "function") {
      for (const anim of document.getAnimations({ subtree: true })) {
        if (anim.playState === "running") {
          try {
            const cur = typeof anim.currentTime === "number" ? anim.currentTime : 0;
            anim.currentTime = (cur < 0 ? 0 : cur) + dtMs;
          } catch {
            // Ignore finished/readonly animations
          }
        }
      }
    }

    return new Promise((resolve) => _rAF(() => resolve()));
  };
};

async function installStageChromeAndCursor(page, cursorTone = "dark") {
  await page.addStyleTag({
    content: `
      html, body {
        overflow: hidden !important;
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

  await page.evaluate((tone) => {
    const existing = document.getElementById("craft-lab-virtual-cursor");
    if (existing) existing.remove();

    const isLightCursor = tone === "light";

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
      border: isLightCursor
        ? "1.5px solid rgba(255, 255, 255, 0.86)"
        : "1.5px solid rgba(15, 23, 42, 0.82)",
      background: isLightCursor
        ? "rgba(255, 255, 255, 0.16)"
        : "rgba(255, 255, 255, 0.38)",
      backdropFilter: "blur(4px)",
      WebkitBackdropFilter: "blur(4px)",
      boxShadow: isLightCursor
        ? "0 0 0 1px rgba(15, 23, 42, 0.32), 0 3px 10px rgba(0, 0, 0, 0.34)"
        : "0 0 0 1px rgba(255, 255, 255, 0.45), 0 2px 8px rgba(15, 23, 42, 0.18)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      transform: "scale(1)",
    });

    const dot = document.createElement("div");
    Object.assign(dot.style, {
      width: "4.5px",
      height: "4.5px",
      borderRadius: "9999px",
      background: isLightCursor
        ? "rgba(255, 255, 255, 0.96)"
        : "rgba(15, 23, 42, 0.94)",
    });

    ring.appendChild(dot);
    container.appendChild(ring);
    document.body.appendChild(container);

    window.__cursorState = { x: -120, y: -120, pressed: false };
    window.__setCursorVisual = (x, y, pressed) => {
      window.__cursorState.x = x;
      window.__cursorState.y = y;
      container.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      if (typeof pressed === "boolean") {
        window.__cursorState.pressed = pressed;
        ring.style.transform = pressed ? "scale(0.84)" : "scale(1)";
      }
    };

    window.__spawnCursorRipple = (x, y) => {
      const ripple = document.createElement("div");
      Object.assign(ripple.style, {
        position: "fixed",
        left: `${x - 14}px`,
        top: `${y - 14}px`,
        width: "28px",
        height: "28px",
        borderRadius: "9999px",
        border: isLightCursor
          ? "1.5px solid rgba(255, 255, 255, 0.72)"
          : "1.5px solid rgba(15, 23, 42, 0.56)",
        pointerEvents: "none",
        zIndex: "99998",
      });
      document.body.appendChild(ripple);
      const anim = ripple.animate(
        [
          { transform: "scale(0.55)", opacity: 0.9 },
          { transform: "scale(1.85)", opacity: 0 },
        ],
        { duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
      anim.onfinish = () => ripple.remove();
    };
  }, cursorTone);
}

async function waitForEmbedReady(page) {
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
  await sleep(300);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

async function getLocatorCenter(page, selector) {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) {
    throw new Error(`Selector not visible on stage: ${selector}`);
  }
  return {
    x: box.x + box.width / 2,
    y: box.y + box.height / 2,
    box,
  };
}

class StudioRecorder {
  constructor(page, cdp, mp4Path) {
    this.page = page;
    this.cdp = cdp;
    this.mp4Path = mp4Path;
    this.cursor = { x: 640, y: 400 };
    this.frameCount = 0;

    this.ffmpeg = spawn(
      ffmpegBinary,
      [
        "-loglevel",
        "error",
        "-f",
        "image2pipe",
        "-vcodec",
        "mjpeg",
        "-framerate",
        String(FPS),
        "-i",
        "-",
        "-c:v",
        "libx264",
        "-crf",
        "15",
        "-preset",
        "medium",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "-y",
        mp4Path,
      ],
      { stdio: ["pipe", "ignore", "pipe"] },
    );

    this.ffmpegLogs = [];
    this.ffmpeg.stderr.on("data", (d) => this.ffmpegLogs.push(d.toString()));
  }

  async moveTo(x, y, pressed) {
    this.cursor.x = x;
    this.cursor.y = y;
    await this.page.mouse.move(x, y);
    await this.page.evaluate(
      ([cx, cy, p]) => window.__setCursorVisual?.(cx, cy, p),
      [x, y, pressed],
    );
  }

  async stepFrame(onBeforeCapture) {
    if (onBeforeCapture) {
      await onBeforeCapture();
    }
    await this.page.evaluate((dt) => window.__STUDIO_STEP__(dt), DT_MS);
    const { data } = await this.cdp.send("Page.captureScreenshot", {
      format: "jpeg",
      quality: 98,
    });
    const jpegBuf = Buffer.from(data, "base64");
    const ok = this.ffmpeg.stdin.write(jpegBuf);
    if (!ok) {
      await once(this.ffmpeg.stdin, "drain");
    }
    this.frameCount += 1;
  }

  async hold(ms, perFrameHook) {
    const frames = Math.max(1, Math.round(ms / DT_MS));
    for (let i = 0; i < frames; i++) {
      await this.stepFrame(
        perFrameHook ? () => perFrameHook(i, frames) : undefined,
      );
    }
  }

  async glide(toX, toY, durationMs, perFrameHook) {
    const frames = Math.max(2, Math.round(durationMs / DT_MS));
    const startX = this.cursor.x;
    const startY = this.cursor.y;
    for (let i = 1; i <= frames; i++) {
      const t = easeInOutCubic(i / frames);
      const x = startX + (toX - startX) * t;
      const y = startY + (toY - startY) * t;
      await this.moveTo(x, y);
      await this.stepFrame(perFrameHook ? () => perFrameHook(i, frames) : undefined);
    }
  }

  async glideToSelector(selector, durationMs, offsetX = 0, offsetY = 0) {
    const { x, y } = await getLocatorCenter(this.page, selector);
    await this.glide(x + offsetX, y + offsetY, durationMs);
    return { x: x + offsetX, y: y + offsetY };
  }

  async click(pressMs = 110) {
    const { x, y } = this.cursor;
    await this.page.mouse.down();
    await this.page.evaluate(
      ([cx, cy]) => {
        window.__setCursorVisual?.(cx, cy, true);
        window.__spawnCursorRipple?.(cx, cy);
      },
      [x, y],
    );
    await this.hold(pressMs);
    await this.page.mouse.up();
    await this.page.evaluate(
      ([cx, cy]) => window.__setCursorVisual?.(cx, cy, false),
      [x, y],
    );
    await this.stepFrame();
  }

  async waitUntil(predicate, maxWaitMs = 5000) {
    const maxFrames = Math.ceil(maxWaitMs / DT_MS);
    for (let i = 0; i < maxFrames; i++) {
      if (await this.page.evaluate(predicate)) {
        return true;
      }
      await this.stepFrame();
    }
    return false;
  }

  async finalize(gifPath) {
    this.ffmpeg.stdin.end();
    const [code] = await once(this.ffmpeg, "close");
    if (code !== 0) {
      throw new Error(
        `FFmpeg MP4 encode exited with code ${code}:\n${this.ffmpegLogs.join("")}`,
      );
    }

    const palettePath = `${gifPath}.palette.png`;
    try {
      execFileSync(
        ffmpegBinary,
        [
          "-loglevel",
          "error",
          "-i",
          this.mp4Path,
          "-vf",
          "fps=30,scale=800:-1:flags=lanczos,palettegen=max_colors=256:stats_mode=diff",
          "-y",
          palettePath,
        ],
        { stdio: "inherit" },
      );
      execFileSync(
        ffmpegBinary,
        [
          "-loglevel",
          "error",
          "-i",
          this.mp4Path,
          "-i",
          palettePath,
          "-lavfi",
          "fps=30,scale=800:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=sierra2_4a:diff_mode=rectangle",
          "-y",
          gifPath,
        ],
        { stdio: "inherit" },
      );
    } finally {
      if (fs.existsSync(palettePath)) fs.unlinkSync(palettePath);
    }
  }
}

/* -------------------------------------------------------------------------- */
/*  8 Experiment Choreographies (Steady 1.0x Virtual-Clock Driven)            */
/* -------------------------------------------------------------------------- */

async function choreoRadialMenu(rec) {
  // Remove debug log and keep clean [physics] overshoot measurement
  const trigger = await getLocatorCenter(rec.page, '[data-fab="trigger"]');
  await rec.moveTo(trigger.x + 150, trigger.y + 110, false);
  await rec.hold(280);

  // Glide to FAB trigger -> press squish -> release burst + measure overshoot
  await rec.glide(trigger.x, trigger.y, 320);
  await rec.hold(160);
  await rec.page.mouse.down();
  await rec.page.evaluate(
    ([cx, cy]) => {
      window.__setCursorVisual?.(cx, cy, true);
      window.__spawnCursorRipple?.(cx, cy);
    },
    [trigger.x, trigger.y],
  );
  await rec.hold(110);
  await rec.page.mouse.up();
  await rec.page.evaluate(
    ([cx, cy]) => window.__setCursorVisual?.(cx, cy, false),
    [trigger.x, trigger.y],
  );

  let peakRadius = 0;
  await rec.hold(720, async () => {
    const r = await rec.page.evaluate(() => {
      const t = document
        .querySelector('[data-fab="trigger"]')
        ?.getBoundingClientRect();
      const f = document
        .querySelector('[data-fab-item="files"]')
        ?.getBoundingClientRect();
      if (!t || !f) return 0;
      const dx = f.left + f.width / 2 - (t.left + t.width / 2);
      const dy = f.top + f.height / 2 - (t.top + t.height / 2);
      return Math.hypot(dx, dy);
    });
    if (r > peakRadius) peakRadius = r;
  });

  const restingRadius = await rec.page.evaluate(() => {
    const t = document
      .querySelector('[data-fab="trigger"]')
      ?.getBoundingClientRect();
    const f = document
      .querySelector('[data-fab-item="files"]')
      ?.getBoundingClientRect();
    if (!t || !f) return 0;
    return Math.hypot(
      f.left + f.width / 2 - (t.left + t.width / 2),
      f.top + f.height / 2 - (t.top + t.height / 2),
    );
  });
  console.log(
    `    [physics] restingRadius=${restingRadius.toFixed(1)}px peakRadius=${peakRadius.toFixed(1)}px overshoot=${(peakRadius - restingRadius).toFixed(1)}px`,
  );

  // Arc hover sweep across all 3 pastel petals
  await rec.glideToSelector('[data-fab-item="cloud"]', 320);
  await rec.hold(420);
  await rec.glideToSelector('[data-fab-item="images"]', 320);
  await rec.hold(420);
  await rec.glideToSelector('[data-fab-item="files"]', 320);
  await rec.hold(420);

  // Click Pink Cloud -> auto-reset
  await rec.glideToSelector('[data-fab-item="cloud"]', 320);
  await rec.hold(140);
  await rec.click(95);
  await rec.hold(1250);

  // Re-open -> click Amber Images -> auto-reset
  await rec.glide(trigger.x, trigger.y, 280);
  await rec.click(95);
  await rec.hold(450);
  await rec.glideToSelector('[data-fab-item="images"]', 300);
  await rec.hold(140);
  await rec.click(95);
  await rec.hold(1200);

  // Return cursor cleanly to rest corner
  await rec.glide(trigger.x + 150, trigger.y + 110, 320);
  await rec.hold(300);
}

async function choreoFolderPeek(rec) {
  const folder = await getLocatorCenter(rec.page, '[data-exp-folder="base"]');
  await rec.moveTo(folder.x + 180, folder.y + 110, false);
  await rec.hold(260);

  // Hover peek flap
  await rec.glide(folder.x, folder.y + 14, 340);
  await rec.hold(420);

  // Click to pin open
  await rec.click(100);
  await rec.hold(520);

  // Fan hover sweep across all 3 photo cards
  await rec.glideToSelector('[data-exp-card="0"]', 300);
  await rec.hold(420);
  await rec.glideToSelector('[data-exp-card="1"]', 280);
  await rec.hold(420);
  await rec.glideToSelector('[data-exp-card="2"]', 280);
  await rec.hold(420);

  // Click middle card to open inspection modal
  await rec.glideToSelector('[data-exp-card="1"]', 260);
  await rec.hold(120);
  await rec.click(95);
  await rec.hold(820);

  // Click top-right close area / backdrop to dismiss inspection
  await rec.glide(folder.x + 220, folder.y - 160, 280);
  await rec.click(95);
  await rec.hold(420);

  // Click folder front flap to close
  await rec.glide(folder.x, folder.y + 28, 300);
  await rec.click(95);
  await rec.hold(420);

  await rec.glide(folder.x + 180, folder.y + 110, 300);
  await rec.hold(260);
}

async function choreoStatusPill(rec) {
  const root = await getLocatorCenter(rec.page, '[data-exp-island="root"]');
  await rec.moveTo(root.x + 140, root.y + 115, false);
  await rec.hold(260);

  // Deploy #1 -> Syncing -> Success -> auto-idle
  await rec.glide(root.x, root.y, 320);
  await rec.hold(160);
  await rec.click(95);
  await rec.hold(340);

  await rec.glideToSelector("[data-exp-island-confirm]", 280);
  await rec.hold(140);
  await rec.click(95);
  await rec.glide(root.x + 120, root.y + 100, 280);

  await rec.waitUntil(
    () => document.body.innerText.includes("Live on edge"),
    4500,
  );
  await rec.hold(320);
  await rec.waitUntil(
    () => document.body.innerText.includes("Deploy v2.4"),
    3000,
  );
  await rec.hold(320);

  // Deploy #2 -> Triggers Error shake -> Retry -> Success -> auto-idle
  await rec.glideToSelector('[data-exp-island="root"]', 300);
  await rec.click(95);
  await rec.hold(320);
  await rec.glideToSelector("[data-exp-island-confirm]", 260);
  await rec.click(95);
  await rec.glide(root.x + 120, root.y + 100, 260);

  await rec.waitUntil(
    () => document.body.innerText.includes("Build failed"),
    4500,
  );
  await rec.hold(480);

  await rec.glideToSelector("[data-exp-island-retry]", 280);
  await rec.hold(120);
  await rec.click(95);
  await rec.glide(root.x + 120, root.y + 100, 260);

  await rec.waitUntil(
    () => document.body.innerText.includes("Live on edge"),
    4500,
  );
  await rec.hold(320);
  await rec.waitUntil(
    () => document.body.innerText.includes("Deploy v2.4"),
    3000,
  );
  await rec.glide(root.x + 140, root.y + 115, 280);
  await rec.hold(280);
}

async function choreoCardStack(rec) {
  const stack = await getLocatorCenter(rec.page, '[data-exp-deck="stack"]');
  await rec.moveTo(stack.x + 185, stack.y + 130, false);
  await rec.hold(260);

  // Subtle 3D tilt hover
  await rec.glide(stack.x - 55, stack.y - 45, 320);
  await rec.glide(stack.x + 55, stack.y + 35, 360);

  // Partial drag + elastic snap-back
  await rec.glide(stack.x, stack.y - 10, 240);
  await rec.page.mouse.down();
  await rec.page.evaluate(
    ([cx, cy]) => window.__setCursorVisual?.(cx, cy, true),
    [stack.x, stack.y - 10],
  );
  await rec.glide(stack.x + 82, stack.y - 18, 340);
  await rec.hold(160);
  await rec.page.mouse.up();
  await rec.page.evaluate(
    ([cx, cy]) => window.__setCursorVisual?.(cx, cy, false),
    [stack.x + 82, stack.y - 18],
  );
  await rec.hold(480);

  // Full fling drag right (cycles Card 01 to back)
  await rec.glide(stack.x - 20, stack.y, 240);
  await rec.page.mouse.down();
  await rec.page.evaluate(
    ([cx, cy]) => window.__setCursorVisual?.(cx, cy, true),
    [stack.x - 20, stack.y],
  );
  await rec.glide(stack.x + 145, stack.y + 8, 220);
  await rec.page.mouse.up();
  await rec.page.evaluate(
    ([cx, cy]) => window.__setCursorVisual?.(cx, cy, false),
    [stack.x + 145, stack.y + 8],
  );
  await rec.hold(600);

  // Next arrow twice + Prev arrow once -> cycle cleanly
  await rec.glideToSelector("[data-exp-deck-next]", 320);
  await rec.click(95);
  await rec.hold(520);
  await rec.click(95);
  await rec.hold(520);
  await rec.click(95);
  await rec.hold(520);

  await rec.glide(stack.x + 185, stack.y + 130, 300);
  await rec.hold(280);
}

async function choreoAppDock(rec) {
  const tileIds = [
    "canvas",
    "components",
    "motion",
    "tokens",
    "preview",
    "terminal",
    "archive",
  ];
  const centers = [];
  for (const id of tileIds) {
    centers.push(await getLocatorCenter(rec.page, `[data-exp-dock-item="${id}"]`));
  }

  const first = centers[0]; // canvas
  const last = centers[centers.length - 1]; // archive
  const mid = centers[5]; // terminal
  const tokens = centers[3]; // tokens

  await rec.moveTo(first.x - 95, first.y + 65, false);
  await rec.hold(260);

  // Enter dock from left and glide smoothly left-to-right across all 7 tiles
  await rec.glide(first.x - 16, first.y + 4, 340);
  await rec.glide(last.x + 12, last.y + 2, 1650);
  await rec.hold(180);

  // Glide smoothly back to Terminal -> pause -> Tokens -> click to launch
  await rec.glide(mid.x, mid.y, 720);
  await rec.hold(320);
  await rec.glide(tokens.x, tokens.y, 340);
  await rec.hold(180);
  await rec.click(95);
  await rec.hold(620);

  // Exit smoothly out right side to mirror clean rest state
  await rec.glide(last.x + 95, last.y + 65, 420);
  await rec.hold(420);
}

async function choreoCategorySearch(rec) {
  const railOuter = await getLocatorCenter(
    rec.page,
    '[data-exp-search-cat="outerwear"]',
  );
  await rec.moveTo(railOuter.x + 420, railOuter.y + 70, false);
  await rec.hold(280);

  // Click "Heavy Fleece" sub-tag
  await rec.glideToSelector('[data-exp-search-tag="Heavy Fleece"]', 340);
  await rec.click(95);
  await rec.hold(440);

  // Switch category to Furniture via rail
  await rec.glideToSelector('[data-exp-search-cat="furniture"]', 340);
  await rec.click(95);
  await rec.hold(520);

  // Collapse drawer cleanly into compact command pill
  await rec.glideToSelector("[data-exp-search-toggle]", 340);
  await rec.click(95);
  await rec.hold(520);

  // Re-open by clicking input pill and type "lamp"
  await rec.glideToSelector('[data-exp-search="input"]', 300);
  await rec.click(95);
  await rec.hold(380);
  for (const ch of "lamp") {
    await rec.page.keyboard.type(ch);
    await rec.hold(90);
  }
  await rec.hold(650);

  // Select Backspace x4 to clear query, click Outerwear rail -> clean initial loop
  for (let i = 0; i < 4; i++) {
    await rec.page.keyboard.press("Backspace");
    await rec.hold(45);
  }
  await rec.glideToSelector('[data-exp-search-cat="outerwear"]', 320);
  await rec.click(95);
  await rec.hold(420);

  await rec.glide(railOuter.x + 420, railOuter.y + 70, 320);
  await rec.hold(280);
}

async function choreoLightDial(rec) {
  const track = await getLocatorCenter(rec.page, "[data-exp-wheel-track]");
  await rec.moveTo(track.x + 210, track.y + 90, false);
  await rec.hold(280);

  await rec.glide(track.x, track.y, 320);
  await rec.hold(220);

  // Smooth wheel scroll through Tungsten -> Cobalt Night -> Ultraviolet
  for (let i = 0; i < 3; i++) {
    await rec.page.mouse.wheel(0, 72);
    await rec.hold(460);
  }

  // Click Darkroom Red detent directly
  await rec.glideToSelector('[data-exp-wheel-option="darkroom"]', 300);
  await rec.click(95);
  await rec.hold(650);

  // Scroll back up to Golden Hour (initial preset)
  for (let i = 0; i < 4; i++) {
    await rec.page.mouse.wheel(0, -72);
    await rec.hold(380);
  }

  await rec.glide(track.x + 210, track.y + 90, 320);
  await rec.hold(320);
}

async function choreoCollectionReel(rec) {
  const row01 = await getLocatorCenter(
    rec.page,
    '[data-exp-reel-row="heavyweight-outerwear"]',
  );
  await rec.moveTo(row01.x - 120, row01.y + 220, false);
  await rec.hold(280);

  // Glide down through editorial rows so filmstrip whips smoothly
  await rec.glideToSelector(
    '[data-exp-reel-row="sculptural-lighting"]',
    300,
  );
  await rec.hold(340);
  await rec.glideToSelector('[data-exp-reel-row="monolith-seating"]', 320);
  await rec.hold(420);
  await rec.glideToSelector('[data-exp-reel-row="technical-headwear"]', 320);
  await rec.hold(420);

  // Return to Monolith Seating & click to lock Lookbook inspection drawer
  await rec.glideToSelector('[data-exp-reel-row="monolith-seating"]', 300);
  await rec.click(95);
  await rec.hold(700);

  // Click Explore Collection pill
  await rec.glideToSelector("[data-exp-reel-explore]", 320);
  await rec.click(95);
  await rec.hold(600);

  // Unlock via Escape and glide back to row 01
  await rec.page.keyboard.press("Escape");
  await rec.hold(360);
  await rec.glideToSelector(
    '[data-exp-reel-row="heavyweight-outerwear"]',
    360,
  );
  await rec.hold(420);

  await rec.glide(row01.x - 120, row01.y + 220, 300);
  await rec.hold(280);
}

/* -------------------------------------------------------------------------- */
/*  16 Reel Target Definitions (2 Variants x 8 Experiments)                   */
/* -------------------------------------------------------------------------- */

const TARGETS = [
  // Batch A (01 - 04)
  {
    id: "01-radial-menu-obsidian",
    expNum: "01",
    batch: "a",
    folder: "01-radial-menu",
    route: "/embed/radial-orbital-fab?surface=obsidian&stage=light&center=1",
    cursorTone: "dark",
    run: choreoRadialMenu,
  },
  {
    id: "01-radial-menu-alabaster",
    expNum: "01",
    batch: "a",
    folder: "01-radial-menu",
    route: "/embed/radial-orbital-fab?surface=alabaster&stage=dark&center=1",
    cursorTone: "light",
    run: choreoRadialMenu,
  },
  {
    id: "02-folder-peek-graphite",
    expNum: "02",
    batch: "a",
    folder: "02-folder-peek",
    route: "/embed/interactive-folder-peek?finish=graphite&stage=light",
    cursorTone: "dark",
    run: choreoFolderPeek,
  },
  {
    id: "02-folder-peek-alabaster",
    expNum: "02",
    batch: "a",
    folder: "02-folder-peek",
    route: "/embed/interactive-folder-peek?finish=alabaster&stage=dark",
    cursorTone: "light",
    run: choreoFolderPeek,
  },
  {
    id: "03-status-pill-obsidian",
    expNum: "03",
    batch: "a",
    folder: "03-status-pill",
    route:
      "/embed/fluid-morphing-island?surface=obsidian&stage=light&spring=bouncy&errorCycle=2",
    cursorTone: "dark",
    run: choreoStatusPill,
  },
  {
    id: "03-status-pill-alabaster",
    expNum: "03",
    batch: "a",
    folder: "03-status-pill",
    route:
      "/embed/fluid-morphing-island?surface=alabaster&stage=dark&spring=bouncy&errorCycle=2",
    cursorTone: "light",
    run: choreoStatusPill,
  },
  {
    id: "04-card-stack-alabaster",
    expNum: "04",
    batch: "a",
    folder: "04-card-stack",
    route: "/embed/tactile-card-deck?surface=alabaster&stage=dark",
    cursorTone: "light",
    run: choreoCardStack,
  },
  {
    id: "04-card-stack-obsidian",
    expNum: "04",
    batch: "a",
    folder: "04-card-stack",
    route: "/embed/tactile-card-deck?surface=obsidian&stage=light",
    cursorTone: "dark",
    run: choreoCardStack,
  },
  // Batch B (05 - 08)
  {
    id: "05-app-dock-obsidian",
    expNum: "05",
    batch: "b",
    folder: "05-app-dock",
    route:
      "/embed/magnetic-dock?surface=obsidian&stage=light&mag=playful&spring=bouncy",
    cursorTone: "dark",
    run: choreoAppDock,
  },
  {
    id: "05-app-dock-alabaster",
    expNum: "05",
    batch: "b",
    folder: "05-app-dock",
    route:
      "/embed/magnetic-dock?surface=alabaster&stage=dark&mag=playful&spring=bouncy",
    cursorTone: "light",
    run: choreoAppDock,
  },
  {
    id: "06-category-search-obsidian",
    expNum: "06",
    batch: "b",
    folder: "06-category-search",
    route: "/embed/category-command-search?surface=obsidian&stage=light",
    cursorTone: "dark",
    run: choreoCategorySearch,
  },
  {
    id: "06-category-search-alabaster",
    expNum: "06",
    batch: "b",
    folder: "06-category-search",
    route: "/embed/category-command-search?surface=alabaster&stage=dark",
    cursorTone: "light",
    run: choreoCategorySearch,
  },
  {
    id: "07-light-dial-light",
    expNum: "07",
    batch: "b",
    folder: "07-light-dial",
    route: "/embed/chromatic-lighting-wheel?surface=light",
    cursorTone: "dark",
    run: choreoLightDial,
  },
  {
    id: "07-light-dial-darkroom",
    expNum: "07",
    batch: "b",
    folder: "07-light-dial",
    route: "/embed/chromatic-lighting-wheel?surface=darkroom",
    cursorTone: "light",
    run: choreoLightDial,
  },
  {
    id: "08-collection-reel-obsidian",
    expNum: "08",
    batch: "b",
    folder: "08-collection-reel",
    route: "/embed/kinetic-collection-index?theme=dark",
    cursorTone: "light",
    run: choreoCollectionReel,
  },
  {
    id: "08-collection-reel-porcelain",
    expNum: "08",
    batch: "b",
    folder: "08-collection-reel",
    route: "/embed/kinetic-collection-index?theme=light",
    cursorTone: "dark",
    run: choreoCollectionReel,
  },
];

function selectTargets({ targets, batch, runAll }) {
  if (runAll || (targets.length === 0 && !batch)) {
    return TARGETS;
  }
  return TARGETS.filter((t) => {
    if (batch && t.batch === batch) return true;
    return targets.some(
      (f) => t.id.includes(f) || t.expNum === f || t.folder.includes(f),
    );
  });
}

function cleanStaleRootMedia(selected) {
  const validByFolder = new Map();
  for (const t of TARGETS) {
    if (!validByFolder.has(t.folder)) validByFolder.set(t.folder, new Set());
    validByFolder.get(t.folder).add(`${t.id}.mp4`);
    validByFolder.get(t.folder).add(`${t.id}.gif`);
  }
  const touchedFolders = new Set(selected.map((t) => t.folder));
  for (const folder of touchedFolders) {
    const dir = path.resolve("exports", folder);
    if (!fs.existsSync(dir)) continue;
    const valid = validByFolder.get(folder);
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (
        entry.isFile() &&
        /\.(mp4|gif)$/i.test(entry.name) &&
        !valid.has(entry.name)
      ) {
        fs.unlinkSync(path.join(dir, entry.name));
      }
    }
  }
}

async function runTarget(browser, baseUrl, target, skipExisting) {
  const outDir = path.resolve("exports", target.folder);
  await fsp.mkdir(outDir, { recursive: true });
  const mp4Path = path.join(outDir, `${target.id}.mp4`);
  const gifPath = path.join(outDir, `${target.id}.gif`);

  if (skipExisting && fs.existsSync(mp4Path) && fs.existsSync(gifPath)) {
    console.log(`\n→ [skip] ${target.id} (already exists)`);
    return { id: target.id, mp4Path, gifPath, skipped: true };
  }

  console.log(`\n→ Recording ${target.id} (1920x1200 @ 60fps steady 1.0x)...`);
  const tStart = nodePerf.now();

  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: DEVICE_SCALE_FACTOR,
  });
  await context.addInitScript(VIRTUAL_CLOCK_INIT_SCRIPT);

  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);

  try {
    const url = `${baseUrl}${target.route}`;
    await page.goto(url, { waitUntil: "load" });
    await waitForEmbedReady(page);
    await installStageChromeAndCursor(page, target.cursorTone);
    await cdp.send("Animation.enable");
    await cdp.send("Animation.setPlaybackRate", { playbackRate: 0.00001 });
    await page.evaluate(() => window.__STUDIO_ENABLE_VIRTUAL_TIME__());

    const recorder = new StudioRecorder(page, cdp, mp4Path);
    await target.run(recorder);
    await recorder.finalize(gifPath);

    const mp4Kb = (fs.statSync(mp4Path).size / 1024).toFixed(0);
    const gifKb = (fs.statSync(gifPath).size / 1024).toFixed(0);
    const virtualSec = (recorder.frameCount / FPS).toFixed(2);
    const elapsedSec = ((nodePerf.now() - tStart) / 1000).toFixed(1);
    console.log(
      `  ✓ ${target.id}: ${recorder.frameCount} frames (${virtualSec}s @ 60fps) -> MP4 ${mp4Kb}KB, GIF ${gifKb}KB in ${elapsedSec}s`,
    );

    return {
      id: target.id,
      mp4Path,
      gifPath,
      frames: recorder.frameCount,
      virtualSec,
    };
  } finally {
    await context.close();
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const selected = selectTargets(args);
  if (selected.length === 0) {
    console.error("No matching reel targets found.");
    process.exit(1);
  }

  cleanStaleRootMedia(selected);

  let serverProc = null;
  let baseUrl = args.externalUrl;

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
  const gpuArgs = [
    "--ignore-gpu-blocklist",
    "--enable-gpu-rasterization",
    "--disable-frame-rate-limit",
  ];
  if (process.platform === "win32") {
    gpuArgs.unshift("--use-gl=angle", "--use-angle=d3d11");
  }

  let browser = await chromium.launch({
    headless: true,
    ...exe,
    args: gpuArgs,
  });

  try {
    // Warm compilation + inspect active GPU renderer
    const warmPage = await browser.newPage({
      viewport: VIEWPORT,
      deviceScaleFactor: DEVICE_SCALE_FACTOR,
    });
    await warmPage.goto(`${baseUrl}${selected[0].route}`, { waitUntil: "load" });
    await waitForEmbedReady(warmPage);
    const gpuRenderer = await detectGpuRenderer(warmPage);
    console.log(`Chromium WebGL renderer: ${gpuRenderer}`);
    await warmPage.close();

    const results = [];
    for (const target of selected) {
      results.push(
        await runTarget(browser, baseUrl, target, args.skipExisting),
      );
    }

    console.log(`\n✓ Finished ${results.length} deterministic 60fps reels!`);
  } finally {
    await browser.close();
    killProcessTree(serverProc);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
