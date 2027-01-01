// NAME: Spotify Idle Sleep
// AUTHOR: kastruly
// DESCRIPTION: Cuts CPU, GPU, and RAM usage in Spotify by disabling heavy animations/blur, blocking Canvas/video autoplay, throttling rAF in the background, optimizing Spicy Lyrics (DynamicBG/Kawarp/snow/NPV card/PiP), and parking the React route in Deep Sleep without breaking sidebar icons.

(function SpotifyIdleSleep() {
  if (window.__spotifyIdleSleepLoaded) return;
  window.__spotifyIdleSleepLoaded = true;

  const STORAGE_KEY = "spicetify-idle-sleep:config:v2";
  const STYLE_ID = "spicetify-idle-sleep-styles";
  const PARK_ROUTE = "/search";

  const DEFAULT_CONFIG = {
    enabled: true,
    alwaysNoFx: false,
    alwaysKillCanvas: false,
    softDelaySec: 10,
    deepDelaySec: 90,
    softRafMs: 500,
    deepRafMs: 2000,
    parkRoute: true,
    throttleRaf: true,
    pauseVideosInSleep: true,
    spicyIntegration: true,
    keepSpicyPopupAlive: true,
    debugLog: false,
  };

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_CONFIG };
      return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
    } catch {
      return { ...DEFAULT_CONFIG };
    }
  }

  function saveConfig(cfg) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
    } catch {
      // ignore storage errors
    }
  }

  const config = loadConfig();

  // State: "active" | "soft" | "deep"
  let state = "active";
  let softTimer = null;
  let deepTimer = null;
  let parkedFrom = null;
  let lastHeapBeforeSleep = null;
  let manualSleep = false;
  const pausedVideos = new Set();

  function log(...args) {
    if (config.debugLog) {
      console.log("[IdleSleep]", ...args);
    }
  }

  function getHeapMB() {
    if (performance && performance.memory && typeof performance.memory.usedJSHeapSize === "number") {
      return Math.round(performance.memory.usedJSHeapSize / (1024 * 1024));
    }
    return null;
  }

  function shouldBlockVideos() {
    return (
      !!config.alwaysKillCanvas ||
      (config.enabled && config.pauseVideosInSleep && state !== "active")
    );
  }

  // --- Spicy Lyrics Detection Helpers ---
  // Safe when Spicy Lyrics is not installed (all checks fail silently).
  function hasSpicyLyrics() {
    try {
      return !!(
        window.SpicyLyrics ||
        document.getElementById("SpicyLyricsPage") ||
        document.getElementById("SpicyLyricsNPVCard") ||
        document.querySelector(".spicy-dynamic-bg")
      );
    } catch {
      return false;
    }
  }

  function getSpicyPopupWindow() {
    try {
      const pip = window.documentPictureInPicture;
      const w = pip && pip.window;
      if (!w || w.closed || !w.document) return null;
      return w.document.querySelector(".spicy-pip-wrapper") ? w : null;
    } catch {
      return null;
    }
  }

  function isSpicyPopupVisible() {
    const popup = getSpicyPopupWindow();
    if (!popup) return false;
    try {
      return !popup.document.hidden;
    } catch {
      return false;
    }
  }

  function isSpicyFullscreen() {
    try {
      const page = document.getElementById("SpicyLyricsPage");
      return !!(page && page.classList.contains("Fullscreen"));
    } catch {
      return false;
    }
  }

  function shouldKeepPopupAlive() {
    return !!(config.spicyIntegration && config.keepSpicyPopupAlive && isSpicyPopupVisible());
  }

  function shouldPauseSpicyVisuals() {
    return !!(config.spicyIntegration && config.enabled && state !== "active");
  }

  // --- Style Controller ---
  // IMPORTANT: Never use content-visibility: hidden or visibility: hidden on
  // sidebars/nav-bar/lists! That hides icons and triggers Chromium ResizeObserver
  // loops (100% CPU). Only disable animations, transitions, backdrop-filter,
  // and (optionally) video/Canvas elements + Spicy Lyrics decorative canvases.
  function injectStyles() {
    const existing = document.getElementById(STYLE_ID);
    if (existing) existing.remove();
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      /* Use 0.001ms + 1 iteration instead of none so animationend/transitionend
         events still fire (fixes sidebar cover icons getting stuck invisible!) */
      html.idle-no-fx *,
      html.idle-no-fx *::before,
      html.idle-no-fx *::after,
      html.idle-soft *,
      html.idle-soft *::before,
      html.idle-soft *::after,
      html.idle-deep *,
      html.idle-deep *::before,
      html.idle-deep *::after {
        animation-duration: 0.001ms !important;
        animation-delay: 0s !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.001ms !important;
        transition-delay: 0s !important;
        scroll-behavior: auto !important;
      }

      html.idle-no-fx *,
      html.idle-soft *,
      html.idle-deep * {
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
      }

      /* Visually hide Canvas/video overlays when Canvas kill or sleep mode is active */
      html.idle-no-canvas video,
      html.idle-no-canvas [data-testid="canvas-video"],
      html.idle-no-canvas .canvasVideoContainerNPV,
      html.idle-no-canvas .canvasVideoContainer,
      html.idle-no-canvas video.AnimatedArtwork,
      html.idle-no-canvas .CanvasLayer video,
      html.idle-soft video,
      html.idle-soft [data-testid="canvas-video"],
      html.idle-soft .canvasVideoContainerNPV,
      html.idle-soft .canvasVideoContainer,
      html.idle-soft video.AnimatedArtwork,
      html.idle-soft .CanvasLayer video {
        opacity: 0 !important;
        pointer-events: none !important;
      }

      /* Spicy Lyrics sleep optimizations: freeze decorative WebGL/2D layers
         (Kawarp dynamic background, seasonal snow, ambient canvas) and release
         compositor GPU layers/filters without hiding lyrics containers or sidebars. */
      html.idle-spicy-sleep canvas.spicy-dynamic-bg,
      html.idle-spicy-sleep .SpicySnow,
      html.idle-spicy-sleep .SnowFrost,
      html.idle-spicy-sleep .SnowFlakes,
      html.idle-spicy-sleep .CanvasAmbient {
        visibility: hidden !important;
        pointer-events: none !important;
      }

      html.idle-spicy-sleep #SpicyLyricsPage *,
      html.idle-spicy-sleep #SpicyLyricsNPVCard * {
        will-change: auto !important;
      }

      html.idle-spicy-sleep #SpicyLyricsPage .LyricsContainer,
      html.idle-spicy-sleep #SpicyLyricsPage .SpicyLyricsModal,
      html.idle-spicy-sleep #SpicyLyricsNPVCard .LyricsContainer,
      html.idle-spicy-sleep .spicy-dynamic-bg,
      html.idle-spicy-sleep .CanvasAmbient {
        filter: none !important;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function syncHtmlClasses() {
    const root = document.documentElement;
    if (!root) return;
    root.classList.toggle("idle-no-fx", !!config.alwaysNoFx);
    root.classList.toggle("idle-no-canvas", !!config.alwaysKillCanvas);
    root.classList.toggle("idle-soft", state === "soft" || state === "deep");
    root.classList.toggle("idle-deep", state === "deep");
    root.classList.toggle("idle-spicy-sleep", shouldPauseSpicyVisuals());
  }

  // --- Safe rAF Throttler (deduplicated, active pass-through) ---
  const origRAF = window.requestAnimationFrame.bind(window);
  const origCancelRAF = window.cancelAnimationFrame.bind(window);
  const rafQueue = new Map(); // id -> cb
  const cbToId = new WeakMap(); // cb -> synthetic id (dedup)
  let nextSyntheticId = 10000000;
  let rafFlushTimer = null;

  function getRafDelayMs() {
    if (state === "deep") {
      return Math.max(500, Number(config.deepRafMs) || 2000);
    }
    return Math.max(100, Number(config.softRafMs) || 500);
  }

  function scheduleRafFlush() {
    if (rafFlushTimer !== null) return;
    const delayMs = getRafDelayMs();
    rafFlushTimer = setTimeout(() => {
      rafFlushTimer = null;
      if (
        state === "active" ||
        !config.throttleRaf ||
        !config.enabled ||
        !isWindowIdle() ||
        shouldKeepPopupAlive()
      ) {
        flushRafQueueNative();
        return;
      }
      const batch = Array.from(rafQueue.values());
      rafQueue.clear();
      const now = performance.now();
      for (const cb of batch) {
        try {
          cbToId.delete(cb);
          cb(now);
        } catch (err) {
          log("rAF callback error:", err);
        }
      }
    }, delayMs);
  }

  function flushRafQueueNative() {
    if (rafFlushTimer !== null) {
      clearTimeout(rafFlushTimer);
      rafFlushTimer = null;
    }
    if (rafQueue.size === 0) return;
    const batch = Array.from(rafQueue.values());
    rafQueue.clear();
    for (const cb of batch) {
      cbToId.delete(cb);
      origRAF(cb);
    }
  }

  window.requestAnimationFrame = function throttledRAF(callback) {
    if (
      state === "active" ||
      !config.throttleRaf ||
      !config.enabled ||
      !isWindowIdle() ||
      shouldKeepPopupAlive() ||
      typeof callback !== "function"
    ) {
      return origRAF(callback);
    }
    const existingId = cbToId.get(callback);
    if (existingId && rafQueue.has(existingId)) {
      return existingId;
    }
    if (rafQueue.size > 200) {
      return origRAF(callback);
    }
    const id = ++nextSyntheticId;
    rafQueue.set(id, callback);
    cbToId.set(callback, id);
    scheduleRafFlush();
    return id;
  };

  window.cancelAnimationFrame = function throttledCancelRAF(id) {
    if (rafQueue.has(id)) {
      const cb = rafQueue.get(id);
      rafQueue.delete(id);
      if (cb) cbToId.delete(cb);
      return;
    }
    return origCancelRAF(id);
  };

  // --- Video / Canvas Controller ---
  function pauseVideoElement(v) {
    if (!v || v.tagName !== "VIDEO") return;
    try {
      if (!v.paused && !v.ended) {
        v.pause();
        pausedVideos.add(v);
      }
      if (!v.muted) {
        v.muted = true;
      }
    } catch {
      // ignore
    }
  }

  function pruneDetachedVideos() {
    for (const v of pausedVideos) {
      if (!v || !v.isConnected) {
        pausedVideos.delete(v);
      }
    }
  }

  function pauseAllVideos() {
    pruneDetachedVideos();
    if (!shouldBlockVideos()) return;
    try {
      const videos = document.querySelectorAll("video");
      for (const v of videos) {
        pauseVideoElement(v);
      }
      log("Checked/paused videos:", videos.length);
    } catch (err) {
      log("pauseAllVideos error:", err);
    }
  }

  function resumePausedVideos() {
    if (config.alwaysKillCanvas || pausedVideos.size === 0) return;
    for (const v of pausedVideos) {
      try {
        if (v && v.isConnected && v.paused) {
          const p = v.play();
          if (p && typeof p.catch === "function") p.catch(() => {});
        }
      } catch {
        // ignore
      }
    }
    pausedVideos.clear();
  }

  // Intercept any <video> that tries to play (including newly mounted Canvas videos)
  function handleVideoPlayCapture(e) {
    if (!shouldBlockVideos()) return;
    const target = e && e.target;
    if (target && target.tagName === "VIDEO") {
      pauseVideoElement(target);
      e.stopImmediatePropagation?.();
    }
  }

  // Also patch HTMLMediaElement.prototype.play specifically for <video> only
  // (NEVER touch <audio> playback!)
  const origMediaPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function patchedVideoPlay() {
    if (this && this.tagName === "VIDEO" && shouldBlockVideos()) {
      pausedVideos.add(this);
      try {
        this.pause();
      } catch {
        // ignore
      }
      return Promise.resolve();
    }
    return origMediaPlay.apply(this, arguments);
  };

  // --- Route Parker (Deep Sleep) ---
  function getHistory() {
    return window.Spicetify && Spicetify.Platform && Spicetify.Platform.History
      ? Spicetify.Platform.History
      : null;
  }

  function parkCurrentRoute() {
    if (!config.parkRoute) return;
    if (shouldKeepPopupAlive()) {
      log("Skipping route park: Spicy Lyrics Popup is visible");
      return;
    }
    if (config.spicyIntegration && isSpicyFullscreen()) {
      log("Skipping route park: Spicy Lyrics Fullscreen is active");
      return;
    }
    const history = getHistory();
    if (!history || !history.location) return;
    const current = history.location.pathname + (history.location.search || "");
    if (current === PARK_ROUTE) return;
    parkedFrom = current;
    try {
      history.push(PARK_ROUTE);
      log("Parked route from", parkedFrom, "->", PARK_ROUTE);
    } catch (err) {
      parkedFrom = null;
      log("parkCurrentRoute error:", err);
    }
  }

  function restoreParkedRoute() {
    if (!parkedFrom) return;
    const history = getHistory();
    const target = parkedFrom;
    parkedFrom = null;
    if (!history || !history.location) return;
    try {
      if (history.location.pathname === PARK_ROUTE) {
        history.push(target);
        log("Restored route ->", target);
      }
    } catch (err) {
      log("restoreParkedRoute error:", err);
    }
  }

  // --- Transitions ---
  function clearTimers() {
    if (softTimer !== null) {
      clearTimeout(softTimer);
      softTimer = null;
    }
    if (deepTimer !== null) {
      clearTimeout(deepTimer);
      deepTimer = null;
    }
  }

  function enterSoftSleep() {
    if (!config.enabled) return;
    if (state === "soft" || state === "deep") return;
    lastHeapBeforeSleep = getHeapMB();
    state = "soft";
    syncHtmlClasses();
    pauseAllVideos();
    log("Entered SOFT sleep (heap:", lastHeapBeforeSleep, "MB)");
  }

  function enterDeepSleep() {
    if (!config.enabled) return;
    if (state === "deep") return;
    if (state === "active") enterSoftSleep();
    state = "deep";
    syncHtmlClasses();
    pauseAllVideos();
    parkCurrentRoute();
    log("Entered DEEP sleep (heap:", getHeapMB(), "MB)");
  }

  function wakeUp() {
    clearTimers();
    manualSleep = false;
    if (state === "active") return;
    state = "active";
    syncHtmlClasses();
    restoreParkedRoute();
    flushRafQueueNative();
    resumePausedVideos();
    log("Woke up (heap:", getHeapMB(), "MB, before:", lastHeapBeforeSleep, "MB)");
  }

  function isWindowIdle() {
    return document.hidden || !document.hasFocus();
  }

  function scheduleSleep() {
    if (!config.enabled || manualSleep) return;
    clearTimers();
    const softMs = Math.max(1, Number(config.softDelaySec) || 10) * 1000;
    const deepMs = Math.max(softMs / 1000 + 5, Number(config.deepDelaySec) || 90) * 1000;

    softTimer = setTimeout(() => {
      if (isWindowIdle()) enterSoftSleep();
    }, softMs);

    deepTimer = setTimeout(() => {
      if (isWindowIdle()) enterDeepSleep();
    }, deepMs);
  }

  function handleActivityChange() {
    if (!config.enabled) {
      wakeUp();
      return;
    }
    if (isWindowIdle()) {
      scheduleSleep();
    } else {
      // Never leave queued throttled frames stalled when the window is focused,
      // even if manual Deep Sleep ("Sleep now") is active.
      flushRafQueueNative();
      if (!manualSleep) {
        wakeUp();
      }
    }
  }

  // --- Menu Integration ---
  function notify(msg) {
    if (window.Spicetify && typeof Spicetify.showNotification === "function") {
      Spicetify.showNotification(msg);
    } else {
      console.log("[IdleSleep]", msg);
    }
  }

  function registerMenu() {
    if (!window.Spicetify || !Spicetify.Menu || !Spicetify.Menu.Item || !Spicetify.Menu.SubMenu) {
      return;
    }

    const enabledItem = new Spicetify.Menu.Item(
      "Enabled",
      config.enabled,
      (self) => {
        config.enabled = !config.enabled;
        self.setState(config.enabled);
        saveConfig(config);
        handleActivityChange();
        notify(`Idle Sleep: ${config.enabled ? "ON" : "OFF"}`);
      }
    );

    const noFxItem = new Spicetify.Menu.Item(
      "Always disable animations",
      config.alwaysNoFx,
      (self) => {
        config.alwaysNoFx = !config.alwaysNoFx;
        self.setState(config.alwaysNoFx);
        saveConfig(config);
        syncHtmlClasses();
        notify(`Always No-FX: ${config.alwaysNoFx ? "ON" : "OFF"}`);
      }
    );

    const killCanvasItem = new Spicetify.Menu.Item(
      "Always kill Canvas/videos",
      config.alwaysKillCanvas,
      (self) => {
        config.alwaysKillCanvas = !config.alwaysKillCanvas;
        self.setState(config.alwaysKillCanvas);
        saveConfig(config);
        syncHtmlClasses();
        if (config.alwaysKillCanvas) {
          pauseAllVideos();
        } else {
          resumePausedVideos();
        }
        notify(`Kill Canvas/videos: ${config.alwaysKillCanvas ? "ON" : "OFF"}`);
      }
    );

    const parkItem = new Spicetify.Menu.Item(
      "Park route in Deep Sleep",
      config.parkRoute,
      (self) => {
        config.parkRoute = !config.parkRoute;
        self.setState(config.parkRoute);
        saveConfig(config);
        notify(`Route Park: ${config.parkRoute ? "ON" : "OFF"}`);
      }
    );

    const spicyItem = new Spicetify.Menu.Item(
      "Spicy Lyrics optimization",
      config.spicyIntegration,
      (self) => {
        config.spicyIntegration = !config.spicyIntegration;
        self.setState(config.spicyIntegration);
        saveConfig(config);
        syncHtmlClasses();
        notify(`Spicy Lyrics opt: ${config.spicyIntegration ? "ON" : "OFF"}`);
      }
    );

    const spicyPopupItem = new Spicetify.Menu.Item(
      "Keep Spicy Popup Lyrics alive",
      config.keepSpicyPopupAlive,
      (self) => {
        config.keepSpicyPopupAlive = !config.keepSpicyPopupAlive;
        self.setState(config.keepSpicyPopupAlive);
        saveConfig(config);
        if (config.keepSpicyPopupAlive && isSpicyPopupVisible()) {
          flushRafQueueNative();
        }
        notify(`Keep Spicy Popup alive: ${config.keepSpicyPopupAlive ? "ON" : "OFF"}`);
      }
    );

    const sleepNowItem = new Spicetify.Menu.Item(
      "Sleep now (test Deep Sleep)",
      false,
      () => {
        manualSleep = true;
        enterDeepSleep();
        const heap = getHeapMB();
        notify(`Idle Sleep: DEEP${heap !== null ? ` (${heap} MB JS heap)` : ""}`);
      }
    );

    const wakeNowItem = new Spicetify.Menu.Item(
      "Wake up",
      false,
      () => {
        wakeUp();
        const heap = getHeapMB();
        notify(`Idle Sleep: ACTIVE${heap !== null ? ` (${heap} MB JS heap)` : ""}`);
      }
    );

    const statsItem = new Spicetify.Menu.Item(
      "Show status",
      false,
      () => {
        const heap = getHeapMB();
        const before = lastHeapBeforeSleep !== null ? ` (before: ${lastHeapBeforeSleep} MB)` : "";
        const spicy = hasSpicyLyrics()
          ? ` | Spicy: ${config.spicyIntegration ? "ON" : "OFF"}${isSpicyPopupVisible() ? " (PiP)" : isSpicyFullscreen() ? " (FS)" : ""}`
          : "";
        notify(`Idle Sleep: ${state.toUpperCase()}${spicy}${heap !== null ? ` | JS heap: ${heap} MB${before}` : ""}`);
      }
    );

    new Spicetify.Menu.SubMenu("Idle Sleep", [
      enabledItem,
      noFxItem,
      killCanvasItem,
      parkItem,
      spicyItem,
      spicyPopupItem,
      sleepNowItem,
      wakeNowItem,
      statsItem,
    ]).register();
  }

  // --- Bootstrap ---
  function init() {
    injectStyles();
    syncHtmlClasses();

    document.addEventListener("visibilitychange", handleActivityChange);
    document.addEventListener("play", handleVideoPlayCapture, true);
    document.addEventListener("playing", handleVideoPlayCapture, true);
    window.addEventListener("blur", handleActivityChange);
    window.addEventListener("focus", handleActivityChange);
    window.addEventListener("pointerdown", () => {
      if (state !== "active" && document.hasFocus() && !manualSleep) wakeUp();
    }, { passive: true });
    window.addEventListener("keydown", () => {
      if (state !== "active" && document.hasFocus() && !manualSleep) wakeUp();
    }, { passive: true });

    let attempts = 0;
    const waitTimer = setInterval(() => {
      attempts++;
      if (window.Spicetify && Spicetify.Menu && Spicetify.Platform && Spicetify.Platform.History) {
        clearInterval(waitTimer);
        registerMenu();
        if (config.alwaysKillCanvas) pauseAllVideos();
        handleActivityChange();
        log("Initialized v2 successfully");
      } else if (attempts > 60) {
        clearInterval(waitTimer);
        if (config.alwaysKillCanvas) pauseAllVideos();
        handleActivityChange();
        log("Initialized v2 without full Spicetify menu API");
      }
    }, 500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
