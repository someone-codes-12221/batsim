const SOUND_LIMIT = 8;
const MASTER_VOLUME = 0.42;

let streamDestination = null;
let sharedAudioContext = null;
let recordingCarrier = null;
let recordingCarrierGain = null;

export function getAudioStream() {
  return streamDestination?.stream ?? null;
}

export async function startRecordingAudio() {
  if (!sharedAudioContext || sharedAudioContext.state === "closed" || !streamDestination) {
    throw new Error("Game audio is not initialized. Tap REC again to retry.");
  }

  if (sharedAudioContext.state === "suspended") {
    await sharedAudioContext.resume();
  }

  if (sharedAudioContext.state !== "running") {
    throw new Error("Game audio could not be resumed for recording.");
  }

  if (!recordingCarrier) {
    recordingCarrier = sharedAudioContext.createOscillator();
    recordingCarrierGain = sharedAudioContext.createGain();
    recordingCarrier.type = "sine";
    recordingCarrier.frequency.value = 20;
    recordingCarrierGain.gain.value = 0.0001;
    recordingCarrier.connect(recordingCarrierGain);
    recordingCarrierGain.connect(streamDestination);
    recordingCarrier.start();
  }

  return streamDestination.stream;
}

export function stopRecordingAudio() {
  if (recordingCarrier) {
    try {
      recordingCarrier.stop();
    } catch {
      // The carrier may already have stopped during browser teardown.
    }
    recordingCarrier.disconnect();
    recordingCarrier = null;
  }

  if (recordingCarrierGain) {
    recordingCarrierGain.disconnect();
    recordingCarrierGain = null;
  }
}

export function createAudioController() {
  let audioContext = null;
  let masterGain = null;
  let muted = false;
  let activeVoices = 0;

  function resumeContext() {
    if (!audioContext || audioContext.state !== "suspended") return;
    try {
      const resumeRequest = audioContext.resume();
      if (resumeRequest && typeof resumeRequest.catch === "function") {
        resumeRequest.catch(() => {});
      }
    } catch {
      // A browser may reject resume when the call is outside an input gesture.
    }
  }

  function unlock() {
    if (typeof window === "undefined") return false;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return false;

    if (!audioContext || audioContext.state === "closed") {
      audioContext = new AudioContextClass();
      sharedAudioContext = audioContext;
      masterGain = audioContext.createGain();
      masterGain.gain.value = muted ? 0 : MASTER_VOLUME;
      streamDestination = audioContext.createMediaStreamDestination();
      masterGain.connect(audioContext.destination);
      masterGain.connect(streamDestination);
    }

    resumeContext();
    return true;
  }

  function tone({ frequency = 150, endFrequency = frequency, duration = 0.12,
    type = "sine", volume = 0.22, filter = 1800 } = {}) {
    if (!audioContext || !masterGain || muted || activeVoices >= SOUND_LIMIT) return;
    if (audioContext.state === "suspended") resumeContext();
    if (audioContext.state === "closed") return;

    const now = audioContext.currentTime;
    const oscillator = audioContext.createOscillator();
    const voiceGain = audioContext.createGain();
    const lowpass = audioContext.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.setValueAtTime(filter, now);
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(20, frequency), now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), now + duration);
    voiceGain.gain.setValueAtTime(0.0001, now);
    voiceGain.gain.linearRampToValueAtTime(volume, now + Math.min(0.012, duration * 0.2));
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(lowpass);
    lowpass.connect(voiceGain);
    voiceGain.connect(masterGain);
    activeVoices += 1;
    oscillator.onended = () => {
      activeVoices = Math.max(0, activeVoices - 1);
      oscillator.disconnect();
      lowpass.disconnect();
      voiceGain.disconnect();
    };
    oscillator.start(now);
    oscillator.stop(now + duration + 0.015);
  }

  function play(event) {
    if (!audioContext || muted) return;
    if (audioContext.state === "suspended") resumeContext();
    if (audioContext.state === "closed") return;

    switch (event.type) {
      case "faceoff-start":
        tone({ frequency: 88, endFrequency: 62, duration: 0.22, type: "sine", volume: 0.105, filter: 240 });
        break;
      case "faceoff-launch":
        tone({ frequency: 520, endFrequency: 185, duration: 0.12, type: "triangle", volume: 0.16, filter: 1500 });
        break;
      case "wall":
        tone({ frequency: 105, endFrequency: 62, duration: 0.085, type: "triangle", volume: 0.12, filter: 420 });
        break;
      case "collision":
        tone({ frequency: 185, endFrequency: 78, duration: 0.075, type: "triangle", volume: 0.22, filter: 1100 });
        break;
      case "whoosh":
        tone({ frequency: 260, endFrequency: 78, duration: 0.2, type: "sawtooth", volume: 0.17, filter: 620 });
        break;
      case "crystal":
      case "frost-hit":
        tone({ frequency: 880, endFrequency: 520, duration: 0.11, type: "sine", volume: 0.15, filter: 2400 });
        break;
      case "pop":
      case "mitosis":
      case "detonate":
        tone({ frequency: 170, endFrequency: 55, duration: 0.13, type: "triangle", volume: event.type === "detonate" ? 0.24 : 0.17, filter: 760 });
        break;
      case "pulse":
        tone({ frequency: 125, endFrequency: 92, duration: 0.16, type: "sine", volume: 0.15, filter: 520 });
        break;
      case "ability-hit":
        tone({ frequency: 210, endFrequency: 92, duration: 0.1, type: "triangle", volume: 0.2, filter: 900 });
        break;
      case "shockwave":
        tone({ frequency: 118, endFrequency: 42, duration: 0.22, type: "sine", volume: 0.24, filter: 360 });
        break;
      case "arc-zap":
        tone({ frequency: 720, endFrequency: 260, duration: 0.075, type: "square", volume: 0.13, filter: 2100 });
        break;
      case "phantom-whoosh":
        tone({ frequency: 330, endFrequency: 92, duration: 0.19, type: "triangle", volume: 0.14, filter: 540 });
        break;
      case "vortex-hum":
        tone({ frequency: 92, endFrequency: 58, duration: 0.26, type: "sine", volume: 0.19, filter: 280 });
        break;
      case "reaper-slice":
        tone({ frequency: 1080, endFrequency: 280, duration: 0.13, type: "sawtooth", volume: 0.12, filter: 2500 });
        break;
      case "reaper-execute":
        tone({ frequency: 620, endFrequency: 145, duration: 0.2, type: "triangle", volume: 0.18, filter: 1350 });
        break;
      case "fury-slam":
        tone({ frequency: 92, endFrequency: 38, duration: 0.28, type: "triangle", volume: 0.25, filter: 360 });
        break;
      case "fury-boil":
        tone({ frequency: 138, endFrequency: 62, duration: 0.2, type: "sawtooth", volume: 0.12, filter: 520 });
        break;
      case "vector-fire":
        tone({ frequency: 920, endFrequency: 650, duration: 0.075, type: "sine", volume: 0.12, filter: 2600 });
        break;
      case "vector-recoil":
        tone({ frequency: 640, endFrequency: 310, duration: 0.1, type: "triangle", volume: 0.13, filter: 1800 });
        break;
      case "vector-bounce": {
        const bouncePitch = 720 + Math.min(7, event.bounces || 0) * 105;
        tone({ frequency: bouncePitch, endFrequency: bouncePitch * 0.82, duration: 0.075, type: "sine", volume: 0.12, filter: 2800 });
        break;
      }
      case "vector-hit":
        tone({ frequency: 1120, endFrequency: 720, duration: 0.065, type: "sine", volume: 0.1, filter: 2900 });
        break;
      case "pyre-crackle":
        tone({ frequency: 420, endFrequency: 175, duration: 0.055, type: "triangle", volume: 0.075, filter: 900 });
        break;
      case "pyre-flare":
        tone({ frequency: 240, endFrequency: 82, duration: 0.18, type: "triangle", volume: 0.16, filter: 850 });
        break;
      case "ko":
        tone({ frequency: 72, endFrequency: 28, duration: 0.42, type: "sine", volume: 0.3, filter: 180 });
        break;
    }
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (masterGain && audioContext) {
      if (audioContext.state === "suspended") resumeContext();
      const now = audioContext.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(muted ? 0 : MASTER_VOLUME, now, 0.025);
    }
    return muted;
  }

  return {
    unlock,
    play,
    setMuted,
    get muted() { return muted; },
    get supported() {
      return typeof window !== "undefined" && Boolean(window.AudioContext || window.webkitAudioContext);
    }
  };
}
