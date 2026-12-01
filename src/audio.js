const SOUND_LIMIT = 8;

export function createAudioController() {
  let audioContext = null;
  let masterGain = null;
  let muted = false;
  let activeVoices = 0;

  function unlock() {
    if (typeof window === "undefined") return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioContext) {
      audioContext = new AudioContextClass();
      masterGain = audioContext.createGain();
      masterGain.gain.value = 0.24;
      masterGain.connect(audioContext.destination);
    }
    if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
  }

  function tone({ frequency = 150, endFrequency = frequency, duration = 0.12,
    type = "sine", volume = 0.22, filter = 1800, noise = false } = {}) {
    if (!audioContext || !masterGain || muted || activeVoices >= SOUND_LIMIT) return;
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
    if (muted || !audioContext || audioContext.state !== "running") return;
    switch (event.type) {
      case "wall":
        tone({ frequency: 105, endFrequency: 62, duration: 0.085, type: "triangle", volume: 0.09, filter: 420 });
        break;
      case "collision":
        tone({ frequency: 185, endFrequency: 78, duration: 0.075, type: "triangle", volume: 0.16, filter: 1100 });
        break;
      case "whoosh":
        tone({ frequency: 260, endFrequency: 78, duration: 0.2, type: "sawtooth", volume: 0.12, filter: 620 });
        break;
      case "crystal":
      case "frost-hit":
        tone({ frequency: 880, endFrequency: 520, duration: 0.11, type: "sine", volume: 0.105, filter: 2400 });
        break;
      case "pop":
      case "mitosis":
      case "detonate":
        tone({ frequency: 170, endFrequency: 55, duration: 0.13, type: "triangle", volume: event.type === "detonate" ? 0.19 : 0.12, filter: 760 });
        break;
      case "pulse":
        tone({ frequency: 125, endFrequency: 92, duration: 0.16, type: "sine", volume: 0.105, filter: 520 });
        break;
      case "ability-hit":
        tone({ frequency: 210, endFrequency: 92, duration: 0.1, type: "triangle", volume: 0.14, filter: 900 });
        break;
      case "shockwave":
        tone({ frequency: 118, endFrequency: 42, duration: 0.22, type: "sine", volume: 0.18, filter: 360 });
        break;
      case "ko":
        tone({ frequency: 72, endFrequency: 28, duration: 0.42, type: "sine", volume: 0.24, filter: 180 });
        break;
    }
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (masterGain && audioContext) {
      const now = audioContext.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.24, now, 0.025);
    }
    return muted;
  }

  return {
    unlock,
    play,
    setMuted,
    get muted() { return muted; },
    get supported() { return typeof window !== "undefined" && Boolean(window.AudioContext || window.webkitAudioContext); }
  };
}
