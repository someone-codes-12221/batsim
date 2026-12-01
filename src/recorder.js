import { startRecordingAudio, stopRecordingAudio } from "./audio.js?v=7";

const VIDEO_WIDTH = 540;
const VIDEO_HEIGHT = 960;
const VIDEO_FPS = 60;
const VIDEO_BITRATE = 4_500_000;
const PAGE_COLOR = "#0D0E11";
const PANEL_COLOR = "#12151B";
const BORDER_COLOR = "#292E38";
const TEXT_COLOR = "#E2E5EA";
const MUTED_COLOR = "#838C99";
const MONO_FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}

function safeSlug(value) {
  return String(value || "fighter")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "fighter";
}

export function createMatchRecorder({
  arenaCanvas,
  getState,
  getAudioStream,
  getArchetype,
  getAbilityHudStat,
  onStateChange = () => {},
  onError = () => {}
}) {
  const frameCanvas = document.createElement("canvas");
  frameCanvas.width = VIDEO_WIDTH;
  frameCanvas.height = VIDEO_HEIGHT;
  const context = frameCanvas.getContext("2d", { alpha: false });

  if (!context) throw new Error("Match recording canvas could not be created.");

  let mediaRecorder = null;
  let canvasStream = null;
  let combinedStream = null;
  let clonedAudioTracks = [];
  let chunks = [];
  let isRecording = false;
  let animationFrame = 0;
  let lastFrameTime = 0;
  let shouldSave = true;
  let matchNames = ["vanguard", "frost"];
  let hpTrail = [100, 100];
  const statDisplayCache = new WeakMap();

  function drawTrack(x, y, width, height, value, trail, color) {
    const safeValue = Math.max(0, Math.min(100, value));
    const safeTrail = Math.max(safeValue, Math.min(100, trail));
    context.fillStyle = "#262B34";
    context.fillRect(x, y, width, height);
    context.globalAlpha = 0.48;
    context.fillStyle = color;
    context.fillRect(x, y, width * safeTrail / 100, height);
    context.globalAlpha = 1;
    context.fillStyle = color;
    context.fillRect(x, y, width * safeValue / 100, height);
  }

  function drawAbility(ball, archetype, abilityIndex, x, y, width, timestamp) {
    const definition = archetype.abilities[abilityIndex];
    const abilityState = ball.abilities[abilityIndex];
    if (!definition || !abilityState) return;

    const stat = getAbilityHudStat(ball.archetypeId, definition.id, ball.abilityStats);
    let fighterCache = statDisplayCache.get(ball);
    if (!fighterCache) {
      fighterCache = new Map();
      statDisplayCache.set(ball, fighterCache);
    }
    let statEntry = fighterCache.get(definition.id);
    if (!statEntry) {
      statEntry = { value: stat, changedAt: -Infinity };
      fighterCache.set(definition.id, statEntry);
    } else if (statEntry.value !== stat) {
      statEntry.value = stat;
      statEntry.changedAt = timestamp;
    }
    const pulseAge = timestamp - statEntry.changedAt;
    const pulsing = pulseAge >= 0 && pulseAge < 250;
    const label = (definition.shortName || definition.name).toUpperCase();
    const detail = stat ? label + "  ·  " + stat : label;
    const remaining = Math.max(0, abilityState.cooldownRemaining || 0);
    const progress = Math.max(0, Math.min(100,
      (1 - remaining / Math.max(0.001, definition.cooldown)) * 100
    ));

    context.textAlign = "left";
    context.globalAlpha = pulsing ? 1 : 0.94;
    context.fillStyle = pulsing ? "#E5E7EB" : "#AAB2BE";
    context.font = (detail.length > 15 ? "600 8px " : "600 9px ") + MONO_FONT;
    context.fillText(detail, x, y, width - 44);
    context.globalAlpha = 1;
    context.textAlign = "right";
    context.fillStyle = remaining <= 0 ? "#91A995" : MUTED_COLOR;
    context.font = "9px " + MONO_FONT;
    context.fillText(remaining <= 0 ? "READY" : remaining.toFixed(1) + "s", x + width, y);
    context.fillStyle = "#272C35";
    context.fillRect(x, y + 7, width, 3);
    context.fillStyle = archetype.color;
    context.fillRect(x, y + 7, width * progress / 100, 3);
  }

  function drawFighter(ball, index, state, deltaTime, timestamp) {
    const archetype = getArchetype(ball.archetypeId);
    const x = index === 0 ? 22 : 278;
    const width = 240;
    const y = 90;
    const hpPercent = Math.max(0, Math.min(100, ball.hp / Math.max(1, ball.maxHp) * 100));

    if (hpPercent >= hpTrail[index]) {
      hpTrail[index] = hpPercent;
    } else {
      hpTrail[index] = Math.max(hpPercent, hpTrail[index] - deltaTime * 125);
    }

    context.fillStyle = PANEL_COLOR;
    context.fillRect(x, y, width, 104);
    context.strokeStyle = BORDER_COLOR;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, width - 1, 103);

    context.fillStyle = archetype.color;
    context.fillRect(x + 12, y + 13, 3, 13);
    context.textAlign = "left";
    context.fillStyle = TEXT_COLOR;
    context.font = "700 13px " + MONO_FONT;
    context.fillText(archetype.name.toUpperCase(), x + 23, y + 24);

    context.textAlign = "right";
    context.fillStyle = "#C6CBD3";
    context.font = "600 11px " + MONO_FONT;
    context.fillText(Math.ceil(Math.max(0, ball.hp)) + " / " + Math.ceil(ball.maxHp) + " HP", x + width - 12, y + 23);

    drawTrack(x + 12, y + 34, width - 24, 7, hpPercent, hpTrail[index], archetype.color);

    const abilityX = x + 12;
    const abilityWidth = width - 24;
    drawAbility(ball, archetype, 0, abilityX, y + 61, abilityWidth, timestamp);
    drawAbility(ball, archetype, 1, abilityX, y + 94, abilityWidth, timestamp);
  }

  function drawFrame(timestamp = performance.now()) {
    const state = getState();
    const deltaTime = lastFrameTime > 0
      ? Math.min(0.1, Math.max(0, (timestamp - lastFrameTime) / 1000))
      : 1 / VIDEO_FPS;
    lastFrameTime = timestamp;

    context.globalAlpha = 1;
    context.fillStyle = PAGE_COLOR;
    context.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);

    const first = state.balls[0];
    const second = state.balls[1];
    const firstArchetype = getArchetype(first.archetypeId);
    const secondArchetype = getArchetype(second.archetypeId);
    context.textAlign = "center";
    context.textBaseline = "alphabetic";
    context.font = "800 26px " + MONO_FONT;
    const firstLabel = first.name.toUpperCase();
    const secondLabel = second.name.toUpperCase();
    const vsLabel = "VS";
    const firstWidth = context.measureText(firstLabel).width;
    const vsWidth = context.measureText(vsLabel).width;
    const secondWidth = context.measureText(secondLabel).width;
    const gap = 13;
    const totalWidth = firstWidth + vsWidth + secondWidth + gap * 2;
    let titleX = (VIDEO_WIDTH - totalWidth) * 0.5;
    context.textAlign = "left";
    context.fillStyle = firstArchetype.color;
    context.fillText(firstLabel, titleX, 48);
    titleX += firstWidth + gap;
    context.fillStyle = "#6B7280";
    context.fillText(vsLabel, titleX, 48);
    titleX += vsWidth + gap;
    context.fillStyle = secondArchetype.color;
    context.fillText(secondLabel, titleX, 48);

    context.fillStyle = "#262932";
    context.fillRect(0, 72, VIDEO_WIDTH, 1);
    const introProgress = Math.max(0, Math.min(1, 1 - (state.introTimer || 0) / 0.5));
    context.fillStyle = "#E5E7EB";
    context.fillRect(0, 72, VIDEO_WIDTH * introProgress, 1);

    context.textAlign = "right";
    context.fillStyle = "#E2E5EA";
    context.font = "700 16px " + MONO_FONT;
    context.fillText(formatTime(state.elapsed), 516, 86);

    drawFighter(state.balls[0], 0, state, deltaTime, timestamp);
    drawFighter(state.balls[1], 1, state, deltaTime, timestamp);

    context.fillStyle = BORDER_COLOR;
    context.fillRect(0, 200, VIDEO_WIDTH, 1);
    context.drawImage(arenaCanvas, 0, 210);
    context.strokeStyle = BORDER_COLOR;
    context.lineWidth = 1;
    context.strokeRect(0.5, 210.5, 539, 539);

    context.fillStyle = BORDER_COLOR;
    context.fillRect(0, 760, VIDEO_WIDTH, 1);

    if (state.koOverlayReady) {
      context.fillStyle = "#11151B";
      context.fillRect(24, 795, 492, 88);
      context.strokeStyle = "#343B47";
      context.lineWidth = 1;
      context.strokeRect(24.5, 795.5, 491, 87);
      context.textAlign = "center";
      context.fillStyle = MUTED_COLOR;
      context.font = "700 8px " + MONO_FONT;
      context.fillText("MATCH COMPLETE", 270, 817);
      context.fillStyle = state.winnerColor || TEXT_COLOR;
      context.font = "800 23px " + MONO_FONT;
      const winner = state.winnerId ? state.winnerName.toUpperCase() + " WINS" : "DRAW";
      context.fillText(winner + "  •  " + formatTime(state.elapsed), 270, 851);
    } else {
      context.textAlign = "center";
      context.fillStyle = "#737C89";
      context.font = "700 10px " + MONO_FONT;
      context.fillText("ZERO-G COMBAT  /  NO GRAVITY. NO MERCY.", 270, 835);
      context.fillStyle = "#404752";
      context.font = "8px " + MONO_FONT;
      context.fillText("TWO FIGHTERS  ·  ONE ARENA", 270, 855);
    }

    context.textAlign = "left";
    context.fillStyle = "#737C89";
    context.font = "600 11px " + MONO_FONT;
    context.fillText("@spherewars.sim", 24, 927);
    context.textAlign = "right";
    context.fillStyle = "#4F5865";
    context.font = "8px " + MONO_FONT;
    context.fillText("VERTICAL CAPTURE  /  540 × 960  /  60 FPS", 516, 927);

    context.fillStyle = "#292E38";
    context.fillRect(24, 944, 492, 1);
    context.textAlign = "center";
    context.fillStyle = "#525B68";
    context.font = "7px " + MONO_FONT;
    context.fillText("SPHEREWARS SIMULATION", 270, 957);
  }

  function renderLoop(timestamp) {
    if (!isRecording) return;
    drawFrame(timestamp);
    animationFrame = window.requestAnimationFrame(renderLoop);
  }

  function cleanup() {
    isRecording = false;
    if (animationFrame) {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = 0;
    }
    if (canvasStream) {
      canvasStream.getTracks().forEach((track) => track.stop());
    }
    clonedAudioTracks.forEach((track) => track.stop());
    clonedAudioTracks = [];
    if (combinedStream) {
      combinedStream.getTracks().forEach((track) => track.stop());
    }
    canvasStream = null;
    combinedStream = null;
    mediaRecorder = null;
    chunks = [];
    shouldSave = true;
    lastFrameTime = 0;
    onStateChange(false);
  }

  function saveRecording(blob) {
    const first = safeSlug(matchNames[0]);
    const second = safeSlug(matchNames[1]);
    const extension = blob.type.includes("mp4") ? "mp4" : "webm";
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "spherewars-" + first + "-vs-" + second + "." + extension;
    link.style.display = "none";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function finalizeRecording(activeRecorder) {
    if (activeRecorder !== mediaRecorder) return;
    stopRecordingAudio?.();
    const mimeType = activeRecorder.mimeType ||
      chunks.find((chunk) => chunk.type)?.type ||
      "video/webm";
    if (shouldSave && chunks.length) {
      const blob = new Blob(chunks, { type: mimeType });
      if (blob.size > 0) saveRecording(blob);
    }
    cleanup();
  }

  async function start() {
    if (isRecording || mediaRecorder) return false;

    const Recorder = window.MediaRecorder;
    if (!Recorder || typeof frameCanvas.captureStream !== "function") {
      onError("This browser does not support canvas video recording.");
      return false;
    }

    try {
      canvasStream = frameCanvas.captureStream(VIDEO_FPS);
      if (typeof startRecordingAudio !== "function") {
        throw new Error("Recording audio carrier is unavailable.");
      }
      const audioStream = await startRecordingAudio();
      const availableAudioStream = audioStream ||
        (typeof getAudioStream === "function" ? getAudioStream() : null);
      const sourceAudioTracks = availableAudioStream?.getAudioTracks?.() || [];
      clonedAudioTracks = sourceAudioTracks
        .filter((track) => track.readyState === "live")
        .map((track) => track.clone());

      if (!clonedAudioTracks.length) {
        throw new Error("Audio capture is unavailable. Enable browser audio and try again.");
      }

      combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...clonedAudioTracks
      ]);

      const candidates = [
        "video/mp4;codecs=avc1,mp4a.40.2",
        "video/webm;codecs=vp9,opus",
        "video/webm"
      ];
      const mimeType = candidates.find((type) =>
        typeof Recorder.isTypeSupported === "function" && Recorder.isTypeSupported(type)
      );
      const options = { videoBitsPerSecond: VIDEO_BITRATE };
      if (mimeType) options.mimeType = mimeType;

      mediaRecorder = new Recorder(combinedStream, options);
      chunks = [];
      shouldSave = true;
      const initialState = getState();
      matchNames = [initialState.balls[0]?.name || "fighter", initialState.balls[1]?.name || "fighter"];
      hpTrail = [100, 100];
      lastFrameTime = 0;
      const activeRecorder = mediaRecorder;

      activeRecorder.addEventListener("dataavailable", (event) => {
        if (event.data && event.data.size > 0) chunks.push(event.data);
      });
      activeRecorder.addEventListener("stop", () => finalizeRecording(activeRecorder), { once: true });
      activeRecorder.addEventListener("error", (event) => {
        const message = event.error?.message || "A recording error occurred.";
        onError(message);
        if (activeRecorder.state !== "inactive") {
          shouldSave = false;
          stop({ save: false });
        }
      });

      drawFrame();
      activeRecorder.start(100);
      isRecording = true;
      animationFrame = window.requestAnimationFrame(renderLoop);
      onStateChange(true);
      return true;
    } catch (error) {
      isRecording = false;
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      stopRecordingAudio?.();
      if (canvasStream) canvasStream.getTracks().forEach((track) => track.stop());
      clonedAudioTracks.forEach((track) => track.stop());
      if (combinedStream) combinedStream.getTracks().forEach((track) => track.stop());
      canvasStream = null;
      combinedStream = null;
      clonedAudioTracks = [];
      mediaRecorder = null;
      chunks = [];
      onStateChange(false);
      onError(error?.message || "Match recording could not start.");
      return false;
    }
  }

  function stop({ save = true } = {}) {
    if (!mediaRecorder) return false;
    shouldSave = Boolean(save);
    isRecording = false;
    if (animationFrame) {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = 0;
    }

    if (mediaRecorder.state !== "inactive") {
      mediaRecorder.stop();
    } else {
      finalizeRecording(mediaRecorder);
    }
    return true;
  }

  function updateMatchNames(firstName, secondName) {
    if (!isRecording) return;
    matchNames = [firstName || "fighter", secondName || "fighter"];
  }

  return {
    start,
    stop,
    updateMatchNames,
    get isRecording() {
      return isRecording;
    }
  };
}
