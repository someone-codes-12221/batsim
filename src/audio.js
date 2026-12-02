const MASTER_VOLUME = 0.42;
const MAX_ACTIVE_VOICES = 36;
const CUE_COOLDOWN_SECONDS = 0.025;
const KEEPALIVE_GAIN = 0.00015;

let sharedAudioContext = null;
let streamDestination = null;
let keepaliveCarrier = null;
let keepaliveGain = null;

export function getAudioStream() {
  return streamDestination?.stream ?? null;
}

function disconnect(nodes) {
  for (const node of nodes) {
    try { node?.disconnect(); } catch { /* Already disconnected. */ }
  }
}

function ensureKeepalive(ctx) {
  if (!ctx || ctx.state === "closed" || !streamDestination) return;
  if (keepaliveCarrier && keepaliveCarrier.context === ctx) return;
  keepaliveCarrier = ctx.createOscillator();
  keepaliveGain = ctx.createGain();
  keepaliveCarrier.type = "sine";
  keepaliveCarrier.frequency.value = 22;
  keepaliveGain.gain.value = KEEPALIVE_GAIN;
  keepaliveCarrier.connect(keepaliveGain);
  keepaliveGain.connect(streamDestination);
  keepaliveCarrier.onended = () => {
    disconnect([keepaliveCarrier, keepaliveGain]);
    keepaliveCarrier = null;
    keepaliveGain = null;
  };
  keepaliveCarrier.start();
}

function makeNoiseBuffer(ctx, seconds) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function makeDistortionCurve() {
  const curve = new Float32Array(512);
  for (let i = 0; i < curve.length; i += 1) {
    const x = (i * 2) / curve.length - 1;
    curve[i] = Math.tanh(x * 2.8) / Math.tanh(2.8);
  }
  return curve;
}

export function createAudioController() {
  let audioCtx = null;
  let sfxBus = null;
  let duckGain = null;
  let compressor = null;
  let masterGain = null;
  let whiteNoiseBuffer = null;
  let shortSnapBuffer = null;
  let distortionCurve = null;
  let muted = false;
  let activeVoices = 0;
  let recorderPcmProcessor = null;
  let recorderPcmSilentGain = null;
  let recorderPcmCallback = null;
  let impactSilenced = false;
  let impactWasKO = false;
  let suddenDeathPulseTimer = null;
  const lastPlayed = new Map();

  function ready() {
    return Boolean(audioCtx && audioCtx.state === "running" && !muted);
  }

  function clearSuddenDeathPulse() {
    if (suddenDeathPulseTimer !== null) {
      window.clearInterval(suddenDeathPulseTimer);
      suddenDeathPulseTimer = null;
    }
  }

  function resetDuckGain() {
    if (!audioCtx || audioCtx.state === "closed" || !duckGain) {
      impactSilenced = false;
      return;
    }
    const now = audioCtx.currentTime;
    duckGain.gain.cancelScheduledValues(now);
    duckGain.gain.setValueAtTime(1, now);
    impactSilenced = false;
  }

  function resetAudioState() {
    clearSuddenDeathPulse();
    resetDuckGain();
    impactWasKO = false;
    lastPlayed.clear();
  }

  function initialize() {
    if (typeof window === "undefined") return false;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return false;
    if (!audioCtx || audioCtx.state === "closed") {
      audioCtx = new AudioContextClass();
      sharedAudioContext = audioCtx;
      streamDestination = audioCtx.createMediaStreamDestination();
      sfxBus = audioCtx.createGain();
      duckGain = audioCtx.createGain();
      compressor = audioCtx.createDynamicsCompressor();
      masterGain = audioCtx.createGain();
      sfxBus.gain.value = 1;
      duckGain.gain.value = 1;
      compressor.threshold.value = -14;
      compressor.knee.value = 12;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.12;
      masterGain.gain.value = muted ? 0 : MASTER_VOLUME;
      sfxBus.connect(duckGain);
      duckGain.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(audioCtx.destination);
      masterGain.connect(streamDestination);
      whiteNoiseBuffer = makeNoiseBuffer(audioCtx, 1.5);
      shortSnapBuffer = makeNoiseBuffer(audioCtx, 0.25);
      distortionCurve = makeDistortionCurve();
      ensureKeepalive(audioCtx);
    }
    return true;
  }

  function unlock() {
    if (!initialize()) return false;
    if (audioCtx.state === "suspended") {
      try {
        const promise = audioCtx.resume();
        promise?.catch?.(() => {});
      } catch { /* Sounds remain gated until the context runs. */ }
    }
    return true;
  }

  async function prepareForRecording() {
    if (!initialize()) throw new Error("Web Audio is unavailable in this browser.");
    ensureKeepalive(audioCtx);
    if (audioCtx.state === "suspended") await audioCtx.resume();
    if (audioCtx.state !== "running") throw new Error("Game audio could not be resumed for recording.");
    ensureKeepalive(audioCtx);
    await new Promise(resolve => window.setTimeout(resolve, 80));
    return streamDestination?.stream ?? null;
  }

  function startPcmRecording(onChunk) {
    if (!audioCtx || audioCtx.state !== "running" || !masterGain) {
      throw new Error("Audio must be running before PCM recording can start.");
    }
    if (typeof onChunk !== "function") throw new TypeError("A PCM audio callback is required.");
    stopPcmRecording();

    const processor = audioCtx.createScriptProcessor(1024, 2, 2);
    const silentGain = audioCtx.createGain();
    silentGain.gain.value = 0;
    processor.onaudioprocess = (event) => {
      if (recorderPcmCallback !== onChunk) return;
      const input = event.inputBuffer;
      if (!input || input.length === 0) return;
      const left = input.getChannelData(0).slice();
      const right = input.numberOfChannels > 1
        ? input.getChannelData(1).slice()
        : left.slice();
      try { onChunk(left, right); }
      catch (error) { console.error("[Recorder] PCM audio callback failed.", error); }
    };

    recorderPcmProcessor = processor;
    recorderPcmSilentGain = silentGain;
    recorderPcmCallback = onChunk;
    masterGain.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(audioCtx.destination);
    return { sampleRate: audioCtx.sampleRate, numberOfChannels: 2 };
  }

  function stopPcmRecording() {
    recorderPcmCallback = null;
    if (recorderPcmProcessor) {
      recorderPcmProcessor.onaudioprocess = null;
      try { masterGain?.disconnect(recorderPcmProcessor); } catch { /* Already disconnected. */ }
      disconnect([recorderPcmProcessor]);
      recorderPcmProcessor = null;
    }
    if (recorderPcmSilentGain) {
      disconnect([recorderPcmSilentGain]);
      recorderPcmSilentGain = null;
    }
  }

  function getSampleRate() {
    return audioCtx && audioCtx.state !== "closed" ? audioCtx.sampleRate : 0;
  }

  function allowCue(name) {
    if (!ready()) return false;
    const now = audioCtx.currentTime;
    const previous = lastPlayed.get(name);
    if (previous !== undefined && now - previous < CUE_COOLDOWN_SECONDS) return false;
    lastPlayed.set(name, now);
    return true;
  }

  function reserveVoice() {
    if (!ready() || activeVoices >= MAX_ACTIVE_VOICES) return false;
    activeVoices += 1;
    return true;
  }

  function releaseVoice(nodes) {
    activeVoices = Math.max(0, activeVoices - 1);
    disconnect(nodes);
  }

  function envelope(gainNode, start, duration, volume, attack = 0.006) {
    const gain = gainNode.gain;
    gain.cancelScheduledValues(start);
    gain.setValueAtTime(0.0001, start);
    gain.linearRampToValueAtTime(Math.max(0.00011, volume), start + Math.min(attack, duration * 0.3));
    gain.exponentialRampToValueAtTime(0.0001, start + duration);
  }

  function tone({
    frequency = 150, endFrequency = frequency, duration = 0.12, type = "sine",
    volume = 0.12, filter = 2400, filterType = "lowpass", q = 0.7,
    delay = 0, distorted = false
  } = {}) {
    if (!reserveVoice()) return;
    const start = audioCtx.currentTime + Math.max(0, delay);
    const osc = audioCtx.createOscillator();
    const filterNode = audioCtx.createBiquadFilter();
    const gain = audioCtx.createGain();
    let shaper = null;
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, frequency), start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), start + Math.max(0.015, duration));
    filterNode.type = filterType;
    filterNode.frequency.setValueAtTime(Math.max(30, filter), start);
    filterNode.Q.value = q;
    if (distorted && audioCtx.createWaveShaper) {
      shaper = audioCtx.createWaveShaper();
      shaper.curve = distortionCurve;
      shaper.oversample = "2x";
      osc.connect(shaper);
      shaper.connect(filterNode);
    } else {
      osc.connect(filterNode);
    }
    filterNode.connect(gain);
    gain.connect(sfxBus);
    envelope(gain, start, duration, volume, 0.004);
    osc.onended = () => releaseVoice([osc, shaper, filterNode, gain]);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function fm({
    frequency = 500, endFrequency = frequency, modFrequency = 70,
    modDepth = 90, duration = 0.1, volume = 0.1, filter = 3200, delay = 0
  } = {}) {
    if (!reserveVoice()) return;
    const start = audioCtx.currentTime + Math.max(0, delay);
    const carrier = audioCtx.createOscillator();
    const modulator = audioCtx.createOscillator();
    const modGain = audioCtx.createGain();
    const filterNode = audioCtx.createBiquadFilter();
    const gain = audioCtx.createGain();
    carrier.frequency.setValueAtTime(Math.max(20, frequency), start);
    carrier.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), start + duration);
    modulator.frequency.setValueAtTime(modFrequency, start);
    modGain.gain.setValueAtTime(modDepth, start);
    modGain.gain.exponentialRampToValueAtTime(Math.max(1, modDepth * 0.08), start + duration);
    modulator.connect(modGain);
    modGain.connect(carrier.frequency);
    filterNode.type = "lowpass";
    filterNode.frequency.setValueAtTime(filter, start);
    carrier.connect(filterNode);
    filterNode.connect(gain);
    gain.connect(sfxBus);
    envelope(gain, start, duration, volume, 0.002);
    carrier.onended = () => releaseVoice([carrier, modulator, modGain, filterNode, gain]);
    carrier.start(start);
    modulator.start(start);
    carrier.stop(start + duration + 0.02);
    modulator.stop(start + duration + 0.02);
  }

  function noise({
    duration = 0.08, volume = 0.1, filterType = "highpass",
    frequency = 1800, endFrequency = frequency, q = 0.8,
    snap = false, delay = 0
  } = {}) {
    if (!reserveVoice()) return;
    const start = audioCtx.currentTime + Math.max(0, delay);
    const source = audioCtx.createBufferSource();
    const filterNode = audioCtx.createBiquadFilter();
    const gain = audioCtx.createGain();
    source.buffer = snap ? shortSnapBuffer : whiteNoiseBuffer;
    filterNode.type = filterType;
    filterNode.frequency.setValueAtTime(Math.max(30, frequency), start);
    if (endFrequency !== frequency) filterNode.frequency.exponentialRampToValueAtTime(Math.max(30, endFrequency), start + duration);
    filterNode.Q.value = q;
    source.connect(filterNode);
    filterNode.connect(gain);
    gain.connect(sfxBus);
    envelope(gain, start, duration, volume, 0.001);
    source.onended = () => releaseVoice([source, filterNode, gain]);
    source.start(start, 0, duration);
    source.stop(start + duration + 0.01);
  }

  function playWallBounce(speedNorm = 0.5, shrinkRatio = 0) {
    if (!allowCue("wall")) return;
    const speed = Math.max(0, Math.min(1, speedNorm));
    const pitch = 1 + Math.max(0, Math.min(1, shrinkRatio)) * 0.25;
    noise({ duration: 0.006, volume: 0.07 + speed * 0.1, filterType: "highpass", frequency: 2400 + speed * 2200, snap: true });
    tone({ frequency: 155 * pitch, endFrequency: 48 * pitch, duration: 0.12, volume: 0.08 + speed * 0.13, filter: 420, type: "sine" });
  }

  function playCollision(speedNorm = 0.5) {
    if (!allowCue("collision")) return;
    const speed = Math.max(0, Math.min(1, speedNorm));
    noise({ duration: 0.025 + speed * 0.025, volume: 0.055 + speed * 0.11, filterType: "bandpass", frequency: 1500 + speed * 2200, endFrequency: 650 + speed * 650, q: 1.15, snap: true });
    fm({ frequency: 480 + speed * 280, endFrequency: 245 + speed * 100, modFrequency: 125, modDepth: 150 + speed * 120, duration: 0.085, volume: 0.045 + speed * 0.055 });
    tone({ frequency: 190, endFrequency: 42, duration: 0.19, volume: 0.1 + speed * 0.15, filter: 360 });
  }

  function playUpgrade() {
    if (!allowCue("upgrade")) return;
    tone({ frequency: 440, duration: 0.04, type: "triangle", volume: 0.075, filter: 2100 });
    tone({ frequency: 660, duration: 0.04, type: "triangle", volume: 0.08, filter: 2400, delay: 0.045 });
  }

  function playSuddenDeathStart() {
    if (!allowCue("sudden-death-start")) return;
    tone({ frequency: 73, endFrequency: 55, duration: 0.38, type: "sawtooth", volume: 0.075, filter: 260 });
    tone({ frequency: 110, endFrequency: 82, duration: 0.42, type: "triangle", volume: 0.055, filter: 390, delay: 0.018 });
    noise({ duration: 0.035, volume: 0.045, filterType: "bandpass", frequency: 420, endFrequency: 230, q: 1.4, snap: true });
  }

  function heartbeat() {
    if (ready()) tone({ frequency: 62, endFrequency: 42, duration: 0.18, type: "sine", volume: 0.028, filter: 125 });
  }

  function startSuddenDeathPulse() {
    if (!ready() || suddenDeathPulseTimer !== null) return;
    heartbeat();
    suddenDeathPulseTimer = window.setInterval(heartbeat, 1000);
  }

  function stopSuddenDeathPulse() {
    clearSuddenDeathPulse();
  }

  function triggerImpactSilence(isKO = false) {
    if (!ready() || impactSilenced) return;
    const now = audioCtx.currentTime;
    duckGain.gain.cancelScheduledValues(now);
    duckGain.gain.setValueAtTime(0.0001, now);
    impactSilenced = true;
    impactWasKO = Boolean(isKO);
  }

  function releaseImpactBoom(isKO = false) {
    if (!audioCtx || audioCtx.state === "closed" || !duckGain) {
      impactSilenced = false;
      return;
    }
    const now = audioCtx.currentTime;
    duckGain.gain.cancelScheduledValues(now);
    duckGain.gain.setValueAtTime(1, now);
    impactSilenced = false;
    const ko = Boolean(isKO || impactWasKO);
    impactWasKO = false;
    if (!ready() || !allowCue("impact-boom")) return;
    const duration = ko ? 0.65 : 0.38;
    tone({ frequency: 115, endFrequency: 28, duration, type: "sine", volume: ko ? 0.34 : 0.27, filter: 190 });
    noise({ duration: 0.035, volume: ko ? 0.18 : 0.14, filterType: "bandpass", frequency: 3300, endFrequency: 900, q: 1.8, snap: true });
    fm({ frequency: 1450, endFrequency: 310, modFrequency: 260, modDepth: 720, duration: 0.12, volume: 0.12, filter: 3600 });
  }

  function playAbilitySignature(event) {
    const fighter = event.fighterId;
    const ability = event.abilityId;
    const stats = event.stats || {};
    if (!allowCue("ability:" + fighter + ":" + ability)) return;
    switch (fighter + ":" + ability) {
      case "vanguard:dash":
        noise({ duration: 0.105, volume: 0.14, filterType: "bandpass", frequency: 1050, endFrequency: 420 });
        tone({ frequency: 172, endFrequency: 48, duration: 0.16, type: "triangle", volume: 0.19, filter: 430 });
        break;
      case "vanguard:fortify":
        fm({ frequency: 310, endFrequency: 185, modFrequency: 92, modDepth: 115, duration: 0.19, volume: 0.13, filter: 1750 });
        tone({ frequency: 680, endFrequency: 520, duration: 0.23, volume: 0.075, filter: 2200, delay: 0.035 });
        break;
      case "frost:nova":
        noise({ duration: 0.15, volume: 0.14, filterType: "highpass", frequency: 2800, endFrequency: 900, snap: true });
        [1046, 1318, 1568, 2093, 2637].forEach((f, i) => fm({ frequency: f, endFrequency: f * 0.94, modFrequency: 72 + i * 11, modDepth: 125, duration: 0.22, volume: 0.055, filter: 4200, delay: i * 0.008 }));
        break;
      case "frost:shard": {
        const count = Math.max(1, Math.min(8, stats.shardCount || 1));
        for (let i = 0; i < count; i += 1) {
          tone({ frequency: 1780 + i * 95, endFrequency: 820 + i * 42, duration: 0.075, type: "triangle", volume: 0.07, filter: 4200, delay: i * 0.028 });
          noise({ duration: 0.018, volume: 0.035, filterType: "highpass", frequency: 3400, snap: true, delay: i * 0.028 });
        }
        break;
      }
      case "leech:siphon":
        noise({ duration: 0.12, volume: 0.11, filterType: "lowpass", frequency: 620, endFrequency: 190, q: 1.2 });
        tone({ frequency: 92, endFrequency: 58, duration: 0.22, volume: 0.11, filter: 260 });
        break;
      case "leech:tether":
        tone({ frequency: 118, endFrequency: 92, duration: 0.34, type: "sawtooth", volume: 0.065, filter: 360 });
        tone({ frequency: 59, endFrequency: 46, duration: 0.32, volume: 0.045, filter: 145, delay: 0.025 });
        break;
      case "splitter:mitosis": {
        const count = Math.max(1, Math.min(6, stats.mitosisSpawnCount || 2));
        for (let i = 0; i < count; i += 1) tone({ frequency: 165 + i * 95, endFrequency: 310 + i * 115, duration: 0.075, type: "triangle", volume: 0.09, filter: 1250, delay: i * 0.035 });
        break;
      }
      case "splitter:detonate":
        tone({ frequency: 135, endFrequency: 680, duration: 0.16, type: "sawtooth", volume: 0.075, filter: 780 });
        noise({ duration: 0.045, volume: 0.14, filterType: "lowpass", frequency: 1200, endFrequency: 250, snap: true, delay: 0.14 });
        tone({ frequency: 95, endFrequency: 38, duration: 0.16, volume: 0.13, filter: 230, delay: 0.14 });
        break;
      case "titan:shockwave":
        tone({ frequency: 130, endFrequency: 26, duration: 0.3, volume: 0.25, filter: 310 });
        noise({ duration: 0.06, volume: 0.095, filterType: "lowpass", frequency: 520, endFrequency: 190, snap: true });
        break;
      case "titan:ironclad":
        fm({ frequency: 245, endFrequency: 112, modFrequency: 82, modDepth: 240, duration: 0.24, volume: 0.16, filter: 1050 });
        tone({ frequency: 90, endFrequency: 40, duration: 0.2, volume: 0.12, filter: 240, delay: 0.035 });
        break;
      case "volt:arc-bolt":
        fm({ frequency: 1250, endFrequency: 480, modFrequency: 220, modDepth: 940, duration: 0.075, volume: 0.14, filter: 3600 });
        noise({ duration: 0.012, volume: 0.1, filterType: "highpass", frequency: 4800, snap: true });
        break;
      case "volt:overcharge":
        for (let i = 0; i < Math.min(5, stats.overchargeNodes || 3); i += 1) tone({ frequency: 620 + i * 95, endFrequency: 460 + i * 70, duration: 0.035, type: "square", volume: 0.05, filter: 3000, delay: i * 0.045 });
        fm({ frequency: 980, endFrequency: 240, modFrequency: 180, modDepth: 580, duration: 0.12, volume: 0.09, filter: 3200, delay: 0.23 });
        break;
      case "phantom:blink-strike":
        tone({ frequency: 75, endFrequency: 38, duration: 0.1, volume: 0.095, filter: 180 });
        noise({ duration: 0.07, volume: 0.11, filterType: "bandpass", frequency: 2300, endFrequency: 700, q: 1.6, snap: true, delay: 0.045 });
        fm({ frequency: 1720, endFrequency: 720, modFrequency: 190, modDepth: 270, duration: 0.09, volume: 0.095, filter: 4000, delay: 0.05 });
        break;
      case "phantom:phase-shift":
        tone({ frequency: 265, endFrequency: 470, duration: 0.28, volume: 0.075, filter: 1700 });
        noise({ duration: 0.18, volume: 0.055, filterType: "bandpass", frequency: 1250, endFrequency: 2200 });
        break;
      case "vortex:gravity-well":
        tone({ frequency: 185, endFrequency: 32, duration: 0.48, type: "sawtooth", volume: 0.11, filter: 250 });
        tone({ frequency: 88, endFrequency: 42, duration: 0.52, volume: 0.1, filter: 160 });
        break;
      case "vortex:repulse":
        tone({ frequency: 98, endFrequency: 28, duration: 0.35, volume: 0.27, filter: 190 });
        fm({ frequency: 460, endFrequency: 920, modFrequency: 125, modDepth: 280, duration: 0.12, volume: 0.085, filter: 2600 });
        break;
      case "reaper:scythe-slash":
        noise({ duration: 0.19, volume: 0.13, filterType: "bandpass", frequency: 3100, endFrequency: 720, q: 5.5 });
        fm({ frequency: 1120, endFrequency: 480, modFrequency: 140, modDepth: 360, duration: 0.18, volume: 0.07, filter: 3200 });
        break;
      case "reaper:execute":
        tone({ frequency: 58, endFrequency: 32, duration: 0.24, volume: 0.14, filter: 150 });
        noise({ duration: 0.035, volume: 0.18, filterType: "lowpass", frequency: 1200, endFrequency: 260, snap: true, delay: 0.19 });
        tone({ frequency: 160, endFrequency: 42, duration: 0.22, type: "triangle", volume: 0.2, filter: 330, delay: 0.19 });
        break;
      case "fury:reckless-slam":
        tone({ frequency: 112, endFrequency: 35, duration: 0.28, type: "sawtooth", volume: 0.21, filter: 440, distorted: true });
        noise({ duration: 0.08, volume: 0.12, filterType: "lowpass", frequency: 600, endFrequency: 190 });
        break;
      case "fury:blood-boil":
        noise({ duration: 0.24, volume: 0.11, filterType: "highpass", frequency: 1100, endFrequency: 330 });
        tone({ frequency: 155, endFrequency: 42, duration: 0.3, type: "sawtooth", volume: 0.2, filter: 360, distorted: true, delay: 0.1 });
        break;
      case "vector:ricochet-bolt":
        noise({ duration: 0.012, volume: 0.13, filterType: "highpass", frequency: 4200, snap: true });
        fm({ frequency: 880, endFrequency: 620, modFrequency: 185, modDepth: 220, duration: 0.1, volume: 0.095, filter: 3600 });
        break;
      case "vector:recoil-dash":
        tone({ frequency: 185, endFrequency: 48, duration: 0.15, type: "triangle", volume: 0.15, filter: 510 });
        noise({ duration: 0.16, volume: 0.09, filterType: "bandpass", frequency: 950, endFrequency: 240 });
        break;
      case "pyre:ember-trail":
        noise({ duration: 0.045, volume: 0.055, filterType: "highpass", frequency: 2600, snap: true });
        tone({ frequency: 380, endFrequency: 190, duration: 0.045, type: "triangle", volume: 0.035, filter: 1250 });
        break;
      case "pyre:flare-up":
        noise({ duration: 0.18, volume: 0.13, filterType: "bandpass", frequency: 780, endFrequency: 2400 });
        tone({ frequency: 245, endFrequency: 74, duration: 0.24, type: "triangle", volume: 0.16, filter: 540, delay: 0.035 });
        break;
      case "prism:refractor-beam":
        tone({ frequency: 440, endFrequency: 1046, duration: 0.24, type: "triangle", volume: 0.085, filter: 3600 });
        fm({ frequency: 980, endFrequency: 1640, modFrequency: 185, modDepth: 260, duration: 0.09, volume: 0.11, filter: 4200, delay: 0.22 });
        noise({ duration: 0.018, volume: 0.13, filterType: "highpass", frequency: 5200, snap: true, delay: 0.25 });
        break;
      case "prism:split-prism":
        fm({ frequency: 880, endFrequency: 1320, modFrequency: 145, modDepth: 190, duration: 0.2, volume: 0.105, filter: 3900 });
        break;
      case "chrono:time-dilation":
        tone({ frequency: 92, endFrequency: 68, duration: 0.52, type: "sawtooth", volume: 0.075, filter: 310 });
        for (let i = 0; i < 4; i += 1) tone({ frequency: 660 - i * 45, endFrequency: 540 - i * 35, duration: 0.035, type: "square", volume: 0.035, filter: 1500, delay: i * 0.12 });
        break;
      case "chrono:rewind":
        tone({ frequency: 1180, endFrequency: 185, duration: 0.32, type: "triangle", volume: 0.12, filter: 2400 });
        noise({ duration: 0.12, volume: 0.065, filterType: "bandpass", frequency: 2100, endFrequency: 480, snap: true });
        break;
      case "orbit:saw-orbit":
        tone({ frequency: 118, endFrequency: 78, duration: 0.32, type: "sawtooth", volume: 0.085, filter: 560, distorted: true });
        noise({ duration: 0.15, volume: 0.08, filterType: "bandpass", frequency: 1200, endFrequency: 720, q: 2.1 });
        break;
      case "orbit:mag-pull":
        tone({ frequency: 165, endFrequency: 42, duration: 0.2, volume: 0.17, filter: 310 });
        fm({ frequency: 245, endFrequency: 118, modFrequency: 55, modDepth: 95, duration: 0.17, volume: 0.055, filter: 520 });
        break;
      case "echo:after-image":
        tone({ frequency: 540, endFrequency: 270, duration: 0.13, type: "triangle", volume: 0.075, filter: 1500 });
        tone({ frequency: 540, endFrequency: 270, duration: 0.13, type: "triangle", volume: 0.045, filter: 1050, delay: 0.11 });
        break;
      case "echo:resonance-dash":
        noise({ duration: 0.13, volume: 0.11, filterType: "bandpass", frequency: 1600, endFrequency: 420 });
        tone({ frequency: 235, endFrequency: 68, duration: 0.17, type: "triangle", volume: 0.095, filter: 520 });
        break;
    }
  }

  function play(event) {
    if (!ready() || !event?.type) return;
    switch (event.type) {
      case "wall": playWallBounce(event.speedNorm ?? 0.5, event.shrinkRatio ?? 0); break;
      case "collision": playCollision(event.speedNorm ?? 0.5); break;
      case "ability-cast": playAbilitySignature(event); break;
      case "upgrade": playUpgrade(); break;
      case "sudden-death-start":
        playSuddenDeathStart();
        startSuddenDeathPulse();
        break;
      case "fortify-reflect":
        if (allowCue("fortify-reflect")) {
          fm({ frequency: 720, endFrequency: 1060, modFrequency: 170, modDepth: 210, duration: 0.12, volume: 0.11, filter: 3600 });
          noise({ duration: 0.015, volume: 0.08, filterType: "highpass", frequency: 4700, snap: true });
        }
        break;
      case "siphon-hit":
        if (allowCue("siphon-hit")) {
          tone({ frequency: 330, endFrequency: 660, duration: 0.2, volume: 0.075, filter: 1600 });
          tone({ frequency: 82, endFrequency: 52, duration: 0.17, volume: 0.06, filter: 250 });
        }
        break;
      case "vector-bounce": {
        const notes = [440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];
        const note = notes[Math.max(0, Math.min(6, (event.bounces || 1) - 1))];
        if (allowCue("vector-bounce")) {
          fm({ frequency: note, endFrequency: note * 1.015, modFrequency: 145, modDepth: 125, duration: 0.085, volume: 0.09, filter: 3400 });
          noise({ duration: 0.008, volume: 0.045, filterType: "highpass", frequency: 4200, snap: true });
        }
        break;
      }
      case "vector-hit":
        if (allowCue("vector-hit")) fm({ frequency: 1220, endFrequency: 700, modFrequency: 185, modDepth: 270, duration: 0.07, volume: 0.095, filter: 3400 });
        break;
      case "bleed-tick":
        if (allowCue("bleed-tick")) noise({ duration: 0.012, volume: 0.065, filterType: "highpass", frequency: 5200, snap: true });
        break;
      case "burn-tick":
        if (allowCue("burn-tick")) {
          noise({ duration: 0.022, volume: 0.06, filterType: "highpass", frequency: 2700, snap: true });
          tone({ frequency: 230, endFrequency: 105, duration: 0.035, type: "triangle", volume: 0.03, filter: 760 });
        }
        break;
      case "drain-tick":
        if (allowCue("drain-tick")) tone({ frequency: 138, endFrequency: 88, duration: 0.13, volume: 0.06, filter: 320 });
        break;
      case "gravity-pull":
        if (allowCue("gravity-pull")) tone({ frequency: 66, endFrequency: 48, duration: 0.24, volume: 0.042, filter: 140 });
        break;
      case "faceoff-start":
        if (allowCue("faceoff-start")) {
          noise({ duration: 0.028, volume: 0.085, filterType: "bandpass", frequency: 850, endFrequency: 2800, q: 2.2, snap: true });
          tone({ frequency: 88, endFrequency: 62, duration: 0.22, volume: 0.105, filter: 240 });
        }
        break;
      case "faceoff-launch":
        if (allowCue("faceoff-launch")) {
          fm({ frequency: 520, endFrequency: 185, modFrequency: 115, modDepth: 170, duration: 0.12, volume: 0.14, filter: 1900 });
          noise({ duration: 0.055, volume: 0.07, filterType: "bandpass", frequency: 620, endFrequency: 1800 });
        }
        break;
      case "whoosh":
        if (allowCue("whoosh")) {
          noise({ duration: 0.18, volume: 0.105, filterType: "bandpass", frequency: 420, endFrequency: 1700 });
          tone({ frequency: 260, endFrequency: 78, duration: 0.2, type: "sawtooth", volume: 0.08, filter: 620 });
        }
        break;
      case "crystal":
      case "frost-hit":
        if (allowCue("crystal")) {
          fm({ frequency: 880, endFrequency: 520, modFrequency: 125, modDepth: 180, duration: 0.11, volume: 0.11, filter: 2800 });
          noise({ duration: 0.04, volume: 0.045, filterType: "highpass", frequency: 3000, snap: true });
        }
        break;
      case "pop":
      case "mitosis":
      case "detonate":
        if (allowCue("pop")) tone({ frequency: 170, endFrequency: 55, duration: 0.13, type: "triangle", volume: event.type === "detonate" ? 0.18 : 0.12, filter: 760 });
        break;
      case "pulse":
        if (allowCue("pulse")) tone({ frequency: 125, endFrequency: 92, duration: 0.16, volume: 0.1, filter: 520 });
        break;
      case "ability-hit":
        if (allowCue("ability-hit")) {
          noise({ duration: 0.04, volume: 0.09, filterType: "bandpass", frequency: 1400, endFrequency: 500, q: 1.3, snap: true });
          tone({ frequency: 210, endFrequency: 92, duration: 0.1, type: "triangle", volume: 0.1, filter: 900 });
        }
        break;
      case "shockwave":
        if (allowCue("shockwave")) tone({ frequency: 118, endFrequency: 42, duration: 0.22, volume: 0.18, filter: 360 });
        break;
      case "arc-zap":
        if (allowCue("arc-zap")) {
          fm({ frequency: 720, endFrequency: 260, modFrequency: 185, modDepth: 620, duration: 0.075, volume: 0.11, filter: 3300 });
          noise({ duration: 0.012, volume: 0.07, filterType: "highpass", frequency: 4400, snap: true });
        }
        break;
      case "phantom-whoosh":
        if (allowCue("phantom-whoosh")) {
          tone({ frequency: 330, endFrequency: 92, duration: 0.19, type: "triangle", volume: 0.1, filter: 540 });
          noise({ duration: 0.1, volume: 0.05, filterType: "bandpass", frequency: 1250, endFrequency: 460 });
        }
        break;
      case "vortex-hum":
        if (allowCue("vortex-hum")) tone({ frequency: 92, endFrequency: 58, duration: 0.26, volume: 0.12, filter: 280 });
        break;
      case "reaper-slice":
        if (allowCue("reaper-slice")) noise({ duration: 0.13, volume: 0.12, filterType: "bandpass", frequency: 1080, endFrequency: 280, q: 5.5 });
        break;
      case "reaper-execute":
        if (allowCue("reaper-execute")) {
          tone({ frequency: 620, endFrequency: 145, duration: 0.2, type: "triangle", volume: 0.15, filter: 1350 });
          noise({ duration: 0.035, volume: 0.12, filterType: "lowpass", frequency: 1200, endFrequency: 260, snap: true, delay: 0.13 });
        }
        break;
      case "fury-slam":
        if (allowCue("fury-slam")) tone({ frequency: 92, endFrequency: 38, duration: 0.28, type: "triangle", volume: 0.21, filter: 360, distorted: true });
        break;
      case "fury-boil":
        if (allowCue("fury-boil")) {
          noise({ duration: 0.18, volume: 0.09, filterType: "highpass", frequency: 900, endFrequency: 320 });
          tone({ frequency: 138, endFrequency: 62, duration: 0.2, type: "sawtooth", volume: 0.12, filter: 520, distorted: true });
        }
        break;
      case "vector-fire":
        if (allowCue("vector-fire")) fm({ frequency: 920, endFrequency: 650, modFrequency: 190, modDepth: 220, duration: 0.075, volume: 0.12, filter: 3000 });
        break;
      case "vector-recoil":
        if (allowCue("vector-recoil")) {
          tone({ frequency: 640, endFrequency: 310, duration: 0.1, type: "triangle", volume: 0.12, filter: 1800 });
          noise({ duration: 0.12, volume: 0.07, filterType: "bandpass", frequency: 920, endFrequency: 280 });
        }
        break;
      case "pyre-crackle":
        if (allowCue("pyre-crackle")) noise({ duration: 0.028, volume: 0.05, filterType: "highpass", frequency: 2800, snap: true });
        break;
      case "pyre-flare":
        if (allowCue("pyre-flare")) {
          noise({ duration: 0.16, volume: 0.11, filterType: "bandpass", frequency: 800, endFrequency: 2400 });
          tone({ frequency: 240, endFrequency: 82, duration: 0.18, type: "triangle", volume: 0.13, filter: 850 });
        }
        break;
      case "vortex-wall-slam":
        if (allowCue("vortex-wall-slam")) {
          tone({ frequency: 108, endFrequency: 26, duration: 0.42, volume: 0.3, filter: 190 });
          noise({ duration: 0.04, volume: 0.17, filterType: "lowpass", frequency: 1200, endFrequency: 230, snap: true });
        }
        break;
      case "orbit-hit":
        if (allowCue("orbit-hit")) noise({ duration: 0.045, volume: 0.085, filterType: "bandpass", frequency: 2100, endFrequency: 740, q: 3, snap: true });
        break;
      case "prism-beam-fire":
        if (allowCue("prism-beam-fire")) {
          noise({ duration: 0.018, volume: 0.14, filterType: "highpass", frequency: 5000, snap: true });
          fm({ frequency: 1240, endFrequency: 620, modFrequency: 220, modDepth: 420, duration: 0.12, volume: 0.095, filter: 3600 });
        }
        break;
      case "prism-node":
      case "prism-split":
        if (allowCue("prism-node")) fm({ frequency: 720, endFrequency: 1180, modFrequency: 175, modDepth: 220, duration: 0.18, volume: 0.095, filter: 3800 });
        break;
      case "chrono-dilation":
        if (allowCue("chrono-dilation")) {
          tone({ frequency: 76, endFrequency: 54, duration: 0.38, volume: 0.075, filter: 190 });
          tone({ frequency: 440, endFrequency: 392, duration: 0.08, type: "square", volume: 0.04, filter: 1100 });
        }
        break;
      case "chrono-rewind":
        if (allowCue("chrono-rewind")) tone({ frequency: 1350, endFrequency: 165, duration: 0.28, type: "triangle", volume: 0.13, filter: 2600 });
        break;
      case "orbit-saw":
        if (allowCue("orbit-saw")) {
          tone({ frequency: 125, endFrequency: 82, duration: 0.24, type: "sawtooth", volume: 0.1, filter: 500, distorted: true });
          noise({ duration: 0.1, volume: 0.075, filterType: "bandpass", frequency: 1550, endFrequency: 700, q: 2 });
        }
        break;
      case "orbit-pull":
        if (allowCue("orbit-pull")) tone({ frequency: 175, endFrequency: 38, duration: 0.22, volume: 0.16, filter: 290 });
        break;
      case "echo-trail":
        if (allowCue("echo-trail")) {
          tone({ frequency: 620, endFrequency: 310, duration: 0.11, type: "triangle", volume: 0.07, filter: 1500 });
          tone({ frequency: 620, endFrequency: 310, duration: 0.11, type: "triangle", volume: 0.04, filter: 1050, delay: 0.11 });
        }
        break;
      case "echo-dash":
        if (allowCue("echo-dash")) {
          noise({ duration: 0.13, volume: 0.105, filterType: "bandpass", frequency: 1600, endFrequency: 380 });
          tone({ frequency: 230, endFrequency: 64, duration: 0.16, volume: 0.1, filter: 480 });
        }
        break;
      case "echo-hit":
        if (allowCue("echo-hit")) {
          noise({ duration: 0.014, volume: 0.11, filterType: "highpass", frequency: 4100, snap: true });
          tone({ frequency: 440, endFrequency: 220, duration: 0.085, type: "triangle", volume: 0.065, filter: 1500, delay: 0.11 });
        }
        break;
      case "ko":
        if (allowCue("ko")) {
          tone({ frequency: 72, endFrequency: 28, duration: 0.42, volume: 0.24, filter: 180 });
          noise({ duration: 0.055, volume: 0.12, filterType: "lowpass", frequency: 880, endFrequency: 180, snap: true });
        }
        break;
    }
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (masterGain && audioCtx && audioCtx.state !== "closed") {
      const now = audioCtx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(muted ? 0 : MASTER_VOLUME, now, 0.025);
    }
    return muted;
  }

  return {
    unlock, play, playWallBounce, playCollision, playUpgrade,
    playSuddenDeathStart, startSuddenDeathPulse, stopSuddenDeathPulse,
    triggerImpactSilence, releaseImpactBoom, prepareForRecording,
    startPcmRecording, stopPcmRecording, getSampleRate,
    resetForMatch: resetAudioState,
    resetRecordingState: resetAudioState,
    setMuted,
    get muted() { return muted; },
    get supported() {
      return typeof window !== "undefined" && Boolean(window.AudioContext || window.webkitAudioContext);
    }
  };
}
