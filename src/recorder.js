
const VIDEO_WIDTH = 540;
const VIDEO_HEIGHT = 960;
const VIDEO_FPS = 60;
const VIDEO_BITRATE = 8_000_000;
const WEB_CODECS_VIDEO_BITRATE = 5_000_000;
const AUDIO_BITRATE = 128_000;
const FRAME_DURATION_US = 1_000_000 / VIDEO_FPS;
const MP4_MUXER_URL = "https://cdn.jsdelivr.net/npm/mp4-muxer@5.1.3/build/mp4-muxer.mjs";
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

let mp4MuxerModulePromise = null;

async function loadMp4Muxer() {
  if (!mp4MuxerModulePromise) {
    mp4MuxerModulePromise = import(MP4_MUXER_URL).catch((error) => {
      mp4MuxerModulePromise = null;
      throw error;
    });
  }
  return mp4MuxerModulePromise;
}

async function createWebCodecsSession(width, height, sampleRate) {
  const VideoEncoderClass = window.VideoEncoder;
  const AudioEncoderClass = window.AudioEncoder;
  const VideoFrameClass = window.VideoFrame;
  const AudioDataClass = window.AudioData;
  if (!VideoEncoderClass || !AudioEncoderClass || !VideoFrameClass || !AudioDataClass) {
    throw new Error("WebCodecs video and audio encoders are not available.");
  }
  if (typeof VideoEncoderClass.isConfigSupported !== "function" ||
      typeof AudioEncoderClass.isConfigSupported !== "function") {
    throw new Error("This browser cannot verify WebCodecs encoder support.");
  }
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new Error("The game audio sample rate is unavailable.");
  }

  const muxerModule = await loadMp4Muxer();
  const { Muxer, ArrayBufferTarget } = muxerModule;
  if (!Muxer || !ArrayBufferTarget) throw new Error("The MP4 muxer module did not load correctly.");

  const evenWidth = width - (width % 2);
  const evenHeight = height - (height % 2);
  if (evenWidth < 2 || evenHeight < 2) throw new Error("The recording canvas dimensions must be even.");

  const videoCandidates = ["avc1.42001f", "avc1.4d002a"];
  let supportedVideoConfig = null;
  for (const codec of videoCandidates) {
    const candidate = {
      codec,
      width: evenWidth,
      height: evenHeight,
      bitrate: WEB_CODECS_VIDEO_BITRATE,
      framerate: VIDEO_FPS,
      avc: { format: "avc" }
    };
    try {
      const support = await VideoEncoderClass.isConfigSupported(candidate);
      if (support?.supported) {
        supportedVideoConfig = support.config || candidate;
        break;
      }
    } catch { /* Try the next H.264 profile. */ }
  }
  if (!supportedVideoConfig) throw new Error("This device does not support the requested H.264 encoder profiles.");

  const audioCandidate = {
    codec: "mp4a.40.2",
    sampleRate,
    numberOfChannels: 2,
    bitrate: AUDIO_BITRATE
  };
  const audioSupport = await AudioEncoderClass.isConfigSupported(audioCandidate);
  if (!audioSupport?.supported) throw new Error("This device does not support AAC audio encoding.");

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: "avc",
      width: evenWidth,
      height: evenHeight,
      frameRate: VIDEO_FPS
    },
    audio: {
      codec: "aac",
      numberOfChannels: 2,
      sampleRate
    },
    fastStart: "in-memory",
    firstTimestampBehavior: "strict"
  });

  const session = {
    muxer,
    target,
    sampleRate,
    frameIndex: 0,
    totalAudioFrames: 0,
    startTime: 0,
    error: null,
    videoEncoder: null,
    audioEncoder: null,
    pushAudio(left, right) {
      if (session.error || !session.audioEncoder || session.audioEncoder.state !== "configured") return;
      const frameCount = Math.min(left?.length || 0, right?.length || 0);
      if (!frameCount) return;
      const planarData = new Float32Array(frameCount * 2);
      planarData.set(left.subarray(0, frameCount), 0);
      planarData.set(right.subarray(0, frameCount), frameCount);
      const timestamp = Math.round(session.totalAudioFrames * 1_000_000 / sampleRate);
      let audioData = null;
      try {
        audioData = new AudioDataClass({
          format: "f32-planar",
          sampleRate,
          numberOfFrames: frameCount,
          numberOfChannels: 2,
          timestamp,
          data: planarData
        });
        session.audioEncoder.encode(audioData);
        session.totalAudioFrames += frameCount;
      } catch (error) {
        session.error = error;
      } finally {
        audioData?.close();
      }
    },
    encodeFrame(source) {
      if (session.error || !session.videoEncoder || session.videoEncoder.state !== "configured") return;
      const index = session.frameIndex;
      const frame = new VideoFrameClass(source, {
        timestamp: Math.round(index * FRAME_DURATION_US),
        duration: Math.round(FRAME_DURATION_US)
      });
      try {
        session.videoEncoder.encode(frame, { keyFrame: index % VIDEO_FPS === 0 });
        session.frameIndex += 1;
      } catch (error) {
        session.error = error;
      } finally {
        frame.close();
      }
    },
    padAudioToVideoDuration() {
      const requiredFrames = Math.round(session.frameIndex * sampleRate / VIDEO_FPS);
      while (!session.error && session.totalAudioFrames < requiredFrames) {
        const count = Math.min(2048, requiredFrames - session.totalAudioFrames);
        session.pushAudio(new Float32Array(count), new Float32Array(count));
      }
    },
    close() {
      try { if (session.videoEncoder && session.videoEncoder.state !== "closed") session.videoEncoder.close(); } catch { /* Already closed. */ }
      try { if (session.audioEncoder && session.audioEncoder.state !== "closed") session.audioEncoder.close(); } catch { /* Already closed. */ }
    }
  };

  try {
    session.videoEncoder = new VideoEncoderClass({
      output: (chunk, metadata) => {
        try { muxer.addVideoChunk(chunk, metadata); }
        catch (error) { session.error = error; }
      },
      error: (error) => { session.error = error; }
    });
    session.audioEncoder = new AudioEncoderClass({
      output: (chunk, metadata) => {
        try { muxer.addAudioChunk(chunk, metadata); }
        catch (error) { session.error = error; }
      },
      error: (error) => { session.error = error; }
    });
    session.videoEncoder.configure(supportedVideoConfig);
    session.audioEncoder.configure(audioSupport.config || audioCandidate);
    return session;
  } catch (error) {
    session.close();
    throw error;
  }
}

function readEbmlVint(bytes, offset, isId = false) {
  if (offset >= bytes.length) throw new Error("Unexpected end of WebM EBML data.");
  const first = bytes[offset];
  let length = 1;
  let marker = 0x80;
  while (length <= 8 && !(first & marker)) { marker >>= 1; length += 1; }
  if (length > 8 || offset + length > bytes.length) throw new Error("Invalid WebM EBML variable-length integer.");
  let value = isId ? first : first & (marker - 1);
  for (let i = 1; i < length; i += 1) value = value * 256 + bytes[offset + i];
  return { length, value, unknown: !isId && value === Math.pow(2, 7 * length) - 1 };
}

function encodeEbmlSize(value, minimumWidth = 1) {
  for (let width = Math.max(1, minimumWidth); width <= 8; width += 1) {
    if (value <= Math.pow(2, 7 * width) - 2) {
      const output = new Uint8Array(width);
      let remaining = value;
      for (let i = width - 1; i >= 0; i -= 1) { output[i] = remaining & 0xff; remaining = Math.floor(remaining / 256); }
      output[0] |= 1 << (8 - width);
      return output;
    }
  }
  throw new Error("WebM element is too large to encode.");
}

function parseEbmlElement(bytes, offset, limit = bytes.length) {
  const id = readEbmlVint(bytes, offset, true);
  const sizeOffset = offset + id.length;
  const size = readEbmlVint(bytes, sizeOffset);
  const dataStart = sizeOffset + size.length;
  const dataEnd = size.unknown ? limit : dataStart + size.value;
  if (dataEnd > limit || dataEnd < dataStart) throw new Error("Invalid WebM EBML element size.");
  return { start: offset, idBytes: bytes.slice(offset, sizeOffset), idValue: id.value, size, dataStart, dataEnd, end: dataEnd };
}

function joinByteArrays(parts) {
  const output = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) { output.set(part, offset); offset += part.length; }
  return output;
}

function makeEbmlElement(idBytes, payload) {
  const sizeBytes = encodeEbmlSize(payload.length);
  return joinByteArrays([idBytes, sizeBytes, payload]);
}

async function patchWebmDuration(blob, durationMs) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const SEGMENT = 0x18538067, INFO = 0x1549a966, TIMESTAMP_SCALE = 0x2ad7b1, DURATION = 0x4489;
  let segment = null;
  for (let offset = 0; offset < bytes.length;) {
    const element = parseEbmlElement(bytes, offset);
    if (element.idValue === SEGMENT) { segment = element; break; }
    if (element.end <= offset) throw new Error("Invalid WebM top-level element.");
    offset = element.end;
  }
  if (!segment) throw new Error("WebM Segment element was not found.");

  let info = null;
  for (let offset = segment.dataStart; offset < segment.dataEnd;) {
    const element = parseEbmlElement(bytes, offset, segment.dataEnd);
    if (element.idValue === INFO) { info = element; break; }
    if (element.end <= offset) throw new Error("Invalid WebM Segment element.");
    offset = element.end;
  }
  if (!info) throw new Error("WebM Info element was not found.");

  let timestampScale = 1000000;
  let existingDuration = null;
  const children = [];
  for (let offset = info.dataStart; offset < info.dataEnd;) {
    const element = parseEbmlElement(bytes, offset, info.dataEnd);
    children.push(element);
    if (element.idValue === TIMESTAMP_SCALE) {
      let scale = 0;
      for (let i = element.dataStart; i < element.dataEnd; i += 1) scale = scale * 256 + bytes[i];
      if (scale > 0) timestampScale = scale;
    } else if (element.idValue === DURATION) existingDuration = element;
    if (element.end <= offset) throw new Error("Invalid WebM Info element.");
    offset = element.end;
  }

  const durationPayload = new Uint8Array(8);
  new DataView(durationPayload.buffer).setFloat64(0, (durationMs * 1000000) / timestampScale, false);
  const durationElement = makeEbmlElement(existingDuration?.idBytes || new Uint8Array([0x44, 0x89]), durationPayload);
  const rebuiltChildren = [];
  let replaced = false;
  for (const child of children) {
    if (child.idValue === DURATION) {
      if (!replaced) rebuiltChildren.push(durationElement);
      replaced = true;
    } else rebuiltChildren.push(bytes.slice(child.start, child.end));
  }
  if (!replaced) rebuiltChildren.push(durationElement);

  const rebuiltInfo = makeEbmlElement(info.idBytes, joinByteArrays(rebuiltChildren));
  const rebuiltSegmentPayload = joinByteArrays([
    bytes.slice(segment.dataStart, info.start),
    rebuiltInfo,
    bytes.slice(info.end, segment.dataEnd)
  ]);
  const rebuiltSegment = segment.size.unknown
    ? joinByteArrays([bytes.slice(segment.start, segment.dataStart), rebuiltSegmentPayload])
    : joinByteArrays([segment.idBytes, encodeEbmlSize(rebuiltSegmentPayload.length, segment.size.length), rebuiltSegmentPayload]);
  return new Blob([joinByteArrays([
    bytes.slice(0, segment.start), rebuiltSegment, bytes.slice(segment.dataEnd)
  ])], { type: blob.type || "video/webm" });
}

export function createMatchRecorder({
  arenaCanvas,
  getState,
  getAudioStream,
  getArchetype,
  getAbilityHudStat,
  onStateChange = () => {},
  onError = () => {},
  prepareAudio = null,
  getAudioSampleRate = () => 0,
  startPcmRecording = null,
  stopPcmRecording = () => {},
  resetAudio = () => {}
}) {
  const frameCanvas = document.createElement("canvas");
  frameCanvas.width = VIDEO_WIDTH;
  frameCanvas.height = VIDEO_HEIGHT;
  const context = frameCanvas.getContext("2d", { alpha: false });

  if (!context) throw new Error("Match recording canvas could not be created.");

  let mediaRecorder = null;
  let webCodecsSession = null;
  let canvasStream = null;
  let combinedStream = null;
  let clonedAudioTracks = [];
  let chunks = [];
  let isRecording = false;
  let animationFrame = 0;
  let lastFrameTime = 0;
  let shouldSave = true;
  let recordStartTime = 0;
  let recordingDurationMs = 0;
  let selectedMimeType = "";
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

  function encodeDueVideoFrames(timestamp) {
    const session = webCodecsSession;
    if (!session || session.error) return;
    const elapsedMs = Math.max(0, timestamp - session.startTime);
    const dueFrameCount = Math.max(1, Math.ceil(elapsedMs * VIDEO_FPS / 1000));
    while (session.frameIndex < dueFrameCount && !session.error) {
      session.encodeFrame(frameCanvas);
    }
  }

  function renderLoop(timestamp) {
    if (!isRecording) return;
    drawFrame(timestamp);
    if (webCodecsSession) {
      if (webCodecsSession.error) {
        const error = webCodecsSession.error;
        onError(error?.message || "WebCodecs recording failed.");
        stop({ save: false });
        return;
      }
      encodeDueVideoFrames(timestamp);
    }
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
    webCodecsSession = null;
    stopPcmRecording?.();
    chunks = [];
    shouldSave = true;
    recordStartTime = 0;
    recordingDurationMs = 0;
    selectedMimeType = "";
    lastFrameTime = 0;
    resetAudio?.();
    onStateChange(false);
  }

  function saveRecording(blob, mimeType, durationMs) {
    const first = safeSlug(matchNames[0]);
    const second = safeSlug(matchNames[1]);
    const extension = mimeType.toLowerCase().includes("mp4") ? "mp4" : "webm";
    console.log("[SphereWars Recorder] Exported", { mimeType, durationMs: Math.round(durationMs) });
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

  async function finalizeRecording(activeRecorder) {
    if (activeRecorder !== mediaRecorder) return;
    const mimeType = activeRecorder.mimeType || selectedMimeType || chunks.find((chunk) => chunk.type)?.type || "video/webm";
    const durationMs = recordingDurationMs || Math.max(0, performance.now() - recordStartTime);
    if (shouldSave && chunks.length) {
      const blob = new Blob(chunks, { type: mimeType });
      if (blob.size > 0) {
        let exportBlob = blob;
        if (mimeType.toLowerCase().startsWith("video/webm")) {
          try { exportBlob = await patchWebmDuration(blob, durationMs); }
          catch (error) { console.warn("[SphereWars Recorder] WebM duration patch failed; exporting original recording.", error); }
        }
        saveRecording(exportBlob, mimeType, durationMs);
      }
    }
    cleanup();
  }

  async function start() {
    if (isRecording || mediaRecorder || webCodecsSession) return false;

    const Recorder = window.MediaRecorder;
    if (typeof frameCanvas.captureStream !== "function" &&
        !(window.VideoEncoder && window.AudioEncoder && window.VideoFrame && window.AudioData)) {
      onError("This browser does not support match video recording.");
      return false;
    }

    try {
      const audioStream = typeof prepareAudio === "function"
        ? await prepareAudio()
        : (typeof getAudioStream === "function" ? getAudioStream() : null);
      const initialState = getState();
      matchNames = [initialState.balls[0]?.name || "fighter", initialState.balls[1]?.name || "fighter"];
      hpTrail = [100, 100];
      lastFrameTime = 0;
      chunks = [];
      shouldSave = true;

      if (window.VideoEncoder && window.AudioEncoder && window.VideoFrame && window.AudioData &&
          typeof startPcmRecording === "function") {
        try {
          const sampleRate = getAudioSampleRate?.();
          const session = await createWebCodecsSession(frameCanvas.width, frameCanvas.height, sampleRate);
          webCodecsSession = session;
          const pcmInfo = startPcmRecording(session.pushAudio);
          if (!pcmInfo || pcmInfo.sampleRate !== sampleRate || pcmInfo.numberOfChannels !== 2) {
            throw new Error("Stereo PCM capture could not be initialized at the game audio sample rate.");
          }

          session.startTime = performance.now();
          recordStartTime = session.startTime;
          recordingDurationMs = 0;
          isRecording = true;
          drawFrame(session.startTime);
          encodeDueVideoFrames(session.startTime);
          animationFrame = window.requestAnimationFrame(renderLoop);
          onStateChange(true);
          console.log("[Recorder] WebCodecs H.264 + AAC MP4 recording started.");
          return true;
        } catch (error) {
          console.warn("[Recorder] WebCodecs MP4 path unavailable; using MediaRecorder fallback.", error);
          stopPcmRecording?.();
          webCodecsSession?.close();
          webCodecsSession = null;
        }
      }

      if (!Recorder || typeof frameCanvas.captureStream !== "function") {
        throw new Error("This browser has neither a usable WebCodecs MP4 pipeline nor MediaRecorder.");
      }
      if (!audioStream) throw new Error("Recording audio carrier is unavailable.");

      canvasStream = frameCanvas.captureStream(VIDEO_FPS);
      const sourceAudioTracks = audioStream?.getAudioTracks?.() || [];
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
        "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
        "video/mp4;codecs=avc1,mp4a.40.2",
        "video/mp4",
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm"
      ];
      const mimeType = candidates.find((type) =>
        typeof Recorder.isTypeSupported === "function" && Recorder.isTypeSupported(type)
      );
      const options = { videoBitsPerSecond: VIDEO_BITRATE, audioBitsPerSecond: AUDIO_BITRATE };
      if (mimeType) options.mimeType = mimeType;
      selectedMimeType = mimeType || "";

      mediaRecorder = new Recorder(combinedStream, options);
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
      activeRecorder.start(200);
      recordStartTime = performance.now();
      recordingDurationMs = 0;
      isRecording = true;
      animationFrame = window.requestAnimationFrame(renderLoop);
      onStateChange(true);
      return true;
    } catch (error) {
      isRecording = false;
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      animationFrame = 0;
      stopPcmRecording?.();
      webCodecsSession?.close();
      webCodecsSession = null;
      resetAudio?.();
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
    shouldSave = Boolean(save);
    if (webCodecsSession) {
      const session = webCodecsSession;
      const stopTime = performance.now();
      drawFrame(stopTime);
      encodeDueVideoFrames(stopTime);
      if (recordStartTime > 0) recordingDurationMs = Math.max(0, stopTime - recordStartTime);
      isRecording = false;
      if (animationFrame) {
        window.cancelAnimationFrame(animationFrame);
        animationFrame = 0;
      }
      stopPcmRecording?.();
      session.padAudioToVideoDuration();
      void finalizeWebCodecsRecording(session);
      return true;
    }

    if (!mediaRecorder) return false;
    if (recordStartTime > 0) recordingDurationMs = Math.max(0, performance.now() - recordStartTime);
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

  async function finalizeWebCodecsRecording(session) {
    if (session !== webCodecsSession) return;
    try {
      if (session.error) throw session.error;
      await session.videoEncoder.flush();
      await session.audioEncoder.flush();
      if (session.error) throw session.error;

      session.videoEncoder.close();
      session.audioEncoder.close();
      await session.muxer.finalize();
      if (session.error) throw session.error;

      const buffer = session.target.buffer;
      if (!(buffer instanceof ArrayBuffer) || buffer.byteLength === 0) {
        throw new Error("The MP4 muxer produced an empty recording.");
      }
      const blob = new Blob([buffer], { type: "video/mp4" });
      const frameCount = session.frameIndex;
      const durationSeconds = frameCount / VIDEO_FPS;
      const durationMs = durationSeconds * 1000;
      if (shouldSave && blob.size > 0) {
        console.log(
          "[Recorder] Exported standard MP4: " +
          frameCount + " frames, " +
          durationSeconds.toFixed(2) + "s, " +
          (blob.size / (1024 * 1024)).toFixed(2) + " MB"
        );
        saveRecording(blob, "video/mp4", durationMs);
      }
    } catch (error) {
      console.error("[Recorder] Standard MP4 export failed.", error);
      onError(error?.message || "The MP4 recording could not be finalized.");
    } finally {
      session.close();
      if (webCodecsSession === session) webCodecsSession = null;
      cleanup();
    }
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
