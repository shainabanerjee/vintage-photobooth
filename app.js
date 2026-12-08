(() => {
  "use strict";

  // Settings
  const PHOTO_COUNT = 3;
  const COUNTDOWN_SECONDS = 3;
  const PAUSE_BETWEEN_MS = 2000;
  const PHOTO_SIZE = 700; // square frames, like a classic booth strip
  const STRIP_PAD = 36;
  const STRIP_GAP = 24;
  const STRIP_FOOTER = 110;
  const STRIP_BG = "#fbfbfb";
  const PRINT_FALLBACK_MS = 6500; // in case animationend never fires

  // Elements
  const $ = (id) => document.getElementById(id);
  const video = $("video");
  const countdownEl = $("countdown");
  const cameraMessage = $("cameraMessage");
  const statusEl = $("status");
  const startBtn = $("startBtn");
  const retryBtn = $("retryBtn");
  const cameraView = $("cameraView");
  const tray = $("tray");
  const slotLabel = $("slotLabel");
  const stripImg = $("stripImg");
  const stripControls = $("stripControls");
  const retakeBtn = $("retakeBtn");
  const downloadBtn = $("downloadBtn");
  const flashEl = $("flash");

  let stream = null;
  let running = false;
  let stripUrl = null;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---- Camera click (synthesized with Web Audio, no files needed) ----
  // The only sound in the app: it plays once per photo, never during the countdown.
  let audioCtx = null;
  let clickBuffer = null;

  // Must be called from a click/tap so mobile browsers allow sound.
  function unlockAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) {
      audioCtx = new AC();
      clickBuffer = makeClickBuffer(audioCtx);
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
  }

  // A crisp "click-click": the shutter opening, then closing ~45 ms later.
  // Each is a very short burst of noise that dies away in a few milliseconds.
  function makeClickBuffer(ctx) {
    const rate = ctx.sampleRate;
    const buf = ctx.createBuffer(1, Math.floor(rate * 0.08), rate);
    const data = buf.getChannelData(0);
    const transient = (startSec, decaySec, level) => {
      const start = Math.floor(startSec * rate);
      const len = Math.floor(decaySec * 6 * rate);
      for (let i = 0; i < len && start + i < data.length; i++) {
        data[start + i] += (Math.random() * 2 - 1) * level * Math.exp(-i / (decaySec * rate));
      }
    };
    transient(0, 0.002, 1.0);    // open
    transient(0.045, 0.003, 0.6); // close
    return buf;
  }

  function playShutter() {
    if (!audioCtx || audioCtx.state !== "running" || !clickBuffer) return;
    const src = audioCtx.createBufferSource();
    src.buffer = clickBuffer;
    // Remove the low end so it's a sharp click, not a thump.
    const hp = audioCtx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1800;
    const g = audioCtx.createGain();
    g.gain.value = 0.8;
    src.connect(hp).connect(g).connect(audioCtx.destination);
    src.start();
  }

  // ---- Camera ----
  async function startCamera() {
    startBtn.disabled = true;
    retryBtn.hidden = true;
    cameraMessage.textContent = "Requesting camera access…";

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      cameraMessage.textContent = window.isSecureContext
        ? "This browser doesn't support camera access."
        : "Camera access needs a secure connection (https or localhost).";
      return;
    }

    try {
      stopCamera();
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      video.srcObject = stream;
      await video.play().catch(() => {}); // autoplay attr covers most cases
      await waitForVideo();
      cameraMessage.textContent = "";
      startBtn.disabled = false;
      statusEl.textContent = "Press start when ready";

      // If the camera is unplugged or revoked, show a message.
      stream.getVideoTracks().forEach((t) =>
        t.addEventListener("ended", () => {
          if (stream && stream.getVideoTracks()[0] === t) {
            cameraMessage.textContent = "Camera disconnected.";
            startBtn.disabled = true;
            retryBtn.hidden = false;
          }
        })
      );
    } catch (err) {
      console.error(err);
      cameraMessage.textContent = cameraErrorText(err);
      retryBtn.hidden = false;
      statusEl.textContent = "";
    }
  }

  function cameraErrorText(err) {
    switch (err && err.name) {
      case "NotAllowedError":
      case "SecurityError":
        return "Camera access was blocked. Allow camera access in your browser's settings, then try again.";
      case "NotFoundError":
      case "OverconstrainedError":
        return "No camera was found on this device.";
      case "NotReadableError":
        return "The camera is being used by another app. Close it and try again.";
      default:
        return "Couldn't start the camera. Please try again.";
    }
  }

  function waitForVideo() {
    if (video.readyState >= 2 && video.videoWidth > 0) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        if (video.videoWidth > 0) {
          video.removeEventListener("loadeddata", done);
          video.removeEventListener("playing", done);
          resolve();
        }
      };
      video.addEventListener("loadeddata", done);
      video.addEventListener("playing", done);
    });
  }

  function stopCamera() {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    video.srcObject = null;
  }

  // ---- Capture ----
  function flash() {
    flashEl.classList.remove("on");
    void flashEl.offsetWidth; // restart the animation
    flashEl.classList.add("on");
  }

  async function countdown() {
    for (let n = COUNTDOWN_SECONDS; n > 0; n--) {
      countdownEl.textContent = n;
      countdownEl.classList.remove("tick");
      void countdownEl.offsetWidth;
      countdownEl.classList.add("tick");
      await sleep(1000);
    }
    countdownEl.textContent = "";
    countdownEl.classList.remove("tick");
  }

  // Grab the current frame, center-cropped to a square and mirrored like the preview.
  function captureFrame() {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const side = Math.min(vw, vh);
    const sx = (vw - side) / 2;
    const sy = (vh - side) / 2;

    const canvas = document.createElement("canvas");
    canvas.width = PHOTO_SIZE;
    canvas.height = PHOTO_SIZE;
    const ctx = canvas.getContext("2d");
    ctx.translate(PHOTO_SIZE, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    applyBlackAndWhite(ctx, PHOTO_SIZE, PHOTO_SIZE);
    return canvas;
  }

  // Punchy black & white with film grain and a soft vignette.
  // Done by hand so it works in every browser (canvas ctx.filter isn't everywhere).
  function applyBlackAndWhite(ctx, w, h) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const contrast = 1.3;
    for (let i = 0; i < d.length; i += 4) {
      const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      const grain = (Math.random() - 0.5) * 22;
      const v = (lum - 128) * contrast + 134 + grain;
      d[i] = d[i + 1] = d[i + 2] = v; // Uint8ClampedArray clamps to 0–255
    }
    ctx.putImageData(img, 0, 0);

    const vignette = ctx.createRadialGradient(w / 2, h / 2, w * 0.35, w / 2, h / 2, w * 0.75);
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,0.45)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
  }

  function buildStrip(photos) {
    const w = PHOTO_SIZE + STRIP_PAD * 2;
    const h =
      STRIP_PAD + photos.length * PHOTO_SIZE + (photos.length - 1) * STRIP_GAP + STRIP_FOOTER;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = STRIP_BG;
    ctx.fillRect(0, 0, w, h);

    photos.forEach((p, i) => {
      ctx.drawImage(p, STRIP_PAD, STRIP_PAD + i * (PHOTO_SIZE + STRIP_GAP));
    });

    const date = new Date()
      .toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })
      .toUpperCase();
    ctx.fillStyle = "#111";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '600 38px "American Typewriter", "Courier New", Courier, monospace';
    ctx.fillText(`★  ${date}  ★`, w / 2, h - STRIP_FOOTER / 2);
    return canvas;
  }

  function canvasToBlob(canvas) {
    return new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/png")
    );
  }

  // ---- Session ----
  async function runSession() {
    if (running || !stream) return;
    running = true;
    startBtn.disabled = true;
    const photos = [];

    try {
      for (let i = 0; i < PHOTO_COUNT; i++) {
        statusEl.textContent = `Pose ${i + 1} of ${PHOTO_COUNT}`;
        await countdown();
        if (!stream) throw new Error("Camera stopped");
        photos.push(captureFrame());
        flash();
        playShutter();

        if (i < PHOTO_COUNT - 1) {
          statusEl.textContent = "Next pose…";
          await sleep(PAUSE_BETWEEN_MS);
        }
      }

      statusEl.textContent = "Developing…";
      const strip = buildStrip(photos);
      const blob = await canvasToBlob(strip);
      if (stripUrl) URL.revokeObjectURL(stripUrl);
      stripUrl = URL.createObjectURL(blob);
      stripImg.src = stripUrl;
      await stripImg.decode().catch(() => {});
      await printStrip();
    } catch (err) {
      console.error(err);
      countdownEl.textContent = "";
      statusEl.textContent = "Something went wrong. Try again.";
      startBtn.disabled = !stream;
    } finally {
      running = false;
    }
  }

  // Slide the strip out of the slot, then show the buttons.
  function printStrip() {
    stopCamera(); // camera light off while viewing the strip
    cameraView.hidden = true;
    statusEl.textContent = "";
    stripControls.hidden = true;
    tray.hidden = false;
    slotLabel.textContent = "Printing…";
    slotLabel.classList.add("printing");

    tray.classList.remove("printing");
    void tray.offsetWidth; // restart the animation
    tray.classList.add("printing");

    return new Promise((resolve) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        stripImg.removeEventListener("animationend", onEnd);
        slotLabel.textContent = "Photos here ▼";
        slotLabel.classList.remove("printing");
        stripControls.hidden = false;
        stripControls.scrollIntoView({ behavior: "smooth", block: "nearest" });
        resolve();
      };
      // Wait for the longest animation (develop) to end.
      const onEnd = (e) => {
        if (e.animationName === "develop") finish();
      };
      const timer = setTimeout(finish, PRINT_FALLBACK_MS);
      stripImg.addEventListener("animationend", onEnd);
    });
  }

  async function retake() {
    unlockAudio();
    tray.hidden = true;
    tray.classList.remove("printing");
    stripControls.hidden = true;
    cameraView.hidden = false;
    stripImg.removeAttribute("src");
    if (stripUrl) URL.revokeObjectURL(stripUrl);
    stripUrl = null;
    window.scrollTo({ top: 0, behavior: "smooth" });
    await startCamera();
    if (stream) runSession();
  }

  function download() {
    if (!stripUrl) return;
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(
      now.getHours()
    )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const a = document.createElement("a");
    a.href = stripUrl;
    a.download = `photobooth-strip-${stamp}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // Wire up
  startBtn.addEventListener("click", () => {
    unlockAudio(); // must happen inside the tap for mobile browsers
    runSession();
  });
  retryBtn.addEventListener("click", startCamera);
  retakeBtn.addEventListener("click", retake);
  downloadBtn.addEventListener("click", download);

  // Release the camera when leaving; restart it when coming back (e.g. back/forward cache).
  window.addEventListener("pagehide", stopCamera);
  window.addEventListener("pageshow", (e) => {
    if (e.persisted && !cameraView.hidden) startCamera();
  });

  startCamera();
})();
