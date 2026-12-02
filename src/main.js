import {
  FIXED_STEP,
  createInitialState,
  stepSimulation
} from "./physics.js?v=27";
import {
  createCameraState,
  createHudCache,
  renderArena,
  renderHud,
  resetCameraState,
  updateCameraState
} from "./renderer.js?v=24";
import { ARCHETYPES, getAbilityHudStat, getArchetype } from "./abilities.js?v=15";
import { createAudioController, getAudioStream } from "./audio.js?v=10";
import { createMatchRecorder } from "./recorder.js?v=6";

const canvas = document.querySelector("#arena");
const context = canvas?.getContext("2d");
const audio = createAudioController();

const elements = {
  hpOne: document.querySelector("#hpOne"),
  hpTwo: document.querySelector("#hpTwo"),
  barOne: document.querySelector("#barOne"),
  barTwo: document.querySelector("#barTwo"),
  barOneTrail: document.querySelector("#barOneTrail"),
  barTwoTrail: document.querySelector("#barTwoTrail"),
  barOneTrack: document.querySelector("#barOneTrack"),
  barTwoTrack: document.querySelector("#barTwoTrack"),
  hpDeltaOne: document.querySelector("#hpDeltaOne"),
  hpDeltaTwo: document.querySelector("#hpDeltaTwo"),
  nameOne: document.querySelector("#nameOne"),
  nameTwo: document.querySelector("#nameTwo"),
  swatchOne: document.querySelector("#swatchOne"),
  swatchTwo: document.querySelector("#swatchTwo"),
  fighterOnePanel: document.querySelector("#fighterOnePanel"),
  fighterTwoPanel: document.querySelector("#fighterTwoPanel"),
  abilitiesOne: document.querySelector("#abilitiesOne"),
  abilitiesTwo: document.querySelector("#abilitiesTwo"),
  roundStatus: document.querySelector("#roundStatus"),
  matchTimer: document.querySelector("#matchTimer"),
  suddenDeathIndicator: document.querySelector("#suddenDeathIndicator"),
  muteButton: document.querySelector("#muteButton"),
  speedButton: document.querySelector("#speedButton"),
  pauseButton: document.querySelector("#pauseButton"),
  rematchButton: document.querySelector("#rematchButton"),
  randomButton: document.querySelector("#randomButton"),
  fightersButton: document.querySelector("#fightersButton"),
  recordButton: document.querySelector("#recordButton"),
  selectorRecordButton: document.querySelector("#selectorRecordButton"),
  victoryOverlay: document.querySelector("#victoryOverlay"),
  victoryTitle: document.querySelector("#victoryTitle"),
  victoryDuration: document.querySelector("#victoryDuration"),
  victoryNameOne: document.querySelector("#victoryNameOne"),
  victoryNameTwo: document.querySelector("#victoryNameTwo"),
  victoryDamageOne: document.querySelector("#victoryDamageOne"),
  victoryDamageTwo: document.querySelector("#victoryDamageTwo"),
  victoryHealOne: document.querySelector("#victoryHealOne"),
  victoryHealTwo: document.querySelector("#victoryHealTwo"),
  victoryCastsOne: document.querySelector("#victoryCastsOne"),
  victoryCastsTwo: document.querySelector("#victoryCastsTwo"),
  victoryRematchButton: document.querySelector("#victoryRematchButton"),
  victoryRandomButton: document.querySelector("#victoryRandomButton"),
  victoryFightersButton: document.querySelector("#victoryFightersButton"),
  selector: document.querySelector("#fighterSelector"),
  selectorSlotOne: document.querySelector("#selectorSlotOne"),
  selectorSlotTwo: document.querySelector("#selectorSlotTwo"),
  selectorInstruction: document.querySelector("#selectorInstruction"),
  selectorRoster: document.querySelector("#selectorRoster"),
  previewSwatchOne: document.querySelector("#previewSwatchOne"),
  previewSwatchTwo: document.querySelector("#previewSwatchTwo"),
  previewNameOne: document.querySelector("#previewNameOne"),
  previewNameTwo: document.querySelector("#previewNameTwo"),
  cancelSelector: document.querySelector("#cancelSelector"),
  startFight: document.querySelector("#startFight"),
  arenaFrame: document.querySelector(".arena-frame")
};

if (
  !canvas ||
  !context ||
  Object.values(elements).some((element) => !element)
) {
  throw new Error("BATSIM could not initialize: a required page element is missing.");
}

const fighterIds = Object.keys(ARCHETYPES);
let selectedFighters = { one: "vanguard", two: "frost" };
let activeSlot = "one";
const speedValues = [0.5, 1, 1.5, 2];
let speedIndex = 1;
let paused = false;
let selectorWasPaused = false;
let state = createInitialState(canvas.width, canvas.height, selectedFighters.one, selectedFighters.two);
const cameraState = createCameraState(canvas.width, canvas.height);
let gameStarted = false;
let selectorWasRunning = false;
let accumulator = 0;
let previousFrameTime = 0;
let hudCache = null;
let vignetteClassActive = false;
let recordingStartPending = false;
let impactSilenceActive = false;
let impactSilenceWasKo = false;
elements.abilityBars = [];

let koRecordStopTimer = null;
let koRecordingHandled = false;

function clearKoRecordStopTimer() {
  if (koRecordStopTimer !== null) {
    window.clearTimeout(koRecordStopTimer);
    koRecordStopTimer = null;
  }
}

const recorder = createMatchRecorder({
  arenaCanvas: canvas,
  getState: () => state,
  getAudioStream,
  prepareAudio: () => audio.prepareForRecording(),
  getAudioSampleRate: () => audio.getSampleRate(),
  startPcmRecording: (onChunk) => audio.startPcmRecording(onChunk),
  stopPcmRecording: () => audio.stopPcmRecording(),
  resetAudio: () => audio.resetRecordingState(),
  getArchetype,
  getAbilityHudStat,
  onStateChange: (recording) => {
    for (const button of [elements.recordButton, elements.selectorRecordButton]) {
      button.classList.toggle("is-recording", recording);
      button.setAttribute("aria-pressed", String(recording));
      button.setAttribute(
        "aria-label",
        recording ? "Stop and save match recording" : "Start match recording"
      );
      button.title = recording ? "Recording match — click to save now" : "Record match";
    }
    if (!recording) clearKoRecordStopTimer();
  },
  onError: (message) => {
    elements.recordButton.title = message || "Match recording could not start";
    elements.selectorRecordButton.title = message || "Match recording could not start";
  }
});

function scheduleKoRecordingStop() {
  if (!recorder.isRecording || koRecordingHandled || !state.koOverlayReady) return;
  koRecordingHandled = true;
  clearKoRecordStopTimer();
  koRecordStopTimer = window.setTimeout(() => {
    koRecordStopTimer = null;
    if (recorder.isRecording) recorder.stop({ save: true });
  }, 1500);
}

async function toggleRecording() {
  if (recorder.isRecording) {
    clearKoRecordStopTimer();
    recorder.stop({ save: true });
    return;
  }
  if (recordingStartPending) return;

  recordingStartPending = true;
  accumulator = 0;
  previousFrameTime = 0;
  audio.unlock();
  koRecordingHandled = false;
  try {
    // recorder.start awaits audio.prepareForRecording and starts the 200ms chunks.
    const started = await recorder.start();
    if (started && state.koOverlayReady) scheduleKoRecordingStop();
  } finally {
    recordingStartPending = false;
    accumulator = 0;
    previousFrameTime = 0;
  }
}

function buildAbilityBars() {
  elements.abilitiesOne.replaceChildren();
  elements.abilitiesTwo.replaceChildren();
  elements.abilityBars = [];

  state.balls.forEach((ball, fighterIndex) => {
    const host = fighterIndex === 0 ? elements.abilitiesOne : elements.abilitiesTwo;
    const archetype = getArchetype(ball.archetypeId);

    archetype.abilities.forEach((ability) => {
      const container = document.createElement("div");
      container.className = "ability-cooldown";
      container.dataset.abilityId = ability.id;

      const heading = document.createElement("div");
      heading.className = "ability-cooldown-heading";

      const label = document.createElement("span");
      label.className = "ability-cooldown-name";
      label.textContent = ability.shortName;

      const stat = document.createElement("span");
      stat.className = "ability-cooldown-stat";

      const time = document.createElement("span");
      time.textContent = ability.cooldown.toFixed(1) + "s";
      heading.append(label, stat, time);

      const track = document.createElement("div");
      track.className = "ability-track";
      track.setAttribute("role", "progressbar");
      track.setAttribute("aria-label", ability.name + " cooldown");
      track.setAttribute("aria-valuemin", "0");
      track.setAttribute("aria-valuemax", "100");
      track.setAttribute("aria-valuenow", "0");

      const fill = document.createElement("div");
      fill.className = "ability-fill";
      track.append(fill);
      container.append(heading, track);
      host.append(container);

      elements.abilityBars.push({
        fighterIndex,
        abilityIndex: elements.abilityBars.length % archetype.abilities.length,
        definition: ability,
        abilityId: ability.id,
        stat,
        lastStat: null,
        pulseUntil: 0,
        container,
        fill,
        track,
        time
      });
    });
  });

  hudCache = createHudCache(elements);
  updateAbilityStatLabels();
}

function updateAbilityStatLabels() {
  const now = performance.now();
  for (const bar of elements.abilityBars) {
    const ball = state.balls[bar.fighterIndex];
    const nextStat = getAbilityHudStat(
      ball.archetypeId,
      bar.abilityId,
      ball.abilityStats
    );
    if (bar.lastStat !== nextStat) {
      const initialValue = bar.lastStat === null;
      bar.lastStat = nextStat;
      bar.stat.textContent = nextStat;
      if (!initialValue) {
        bar.stat.classList.remove("is-upgrading");
        void bar.stat.offsetWidth;
        bar.stat.classList.add("is-upgrading");
        bar.pulseUntil = now + 250;
      }
    }
    if (bar.pulseUntil > 0 && now >= bar.pulseUntil) {
      bar.stat.classList.remove("is-upgrading");
      bar.pulseUntil = 0;
    }
  }
}

function updateRosterPreview() {
  const one = getArchetype(selectedFighters.one);
  const two = getArchetype(selectedFighters.two);

  elements.previewNameOne.textContent = one.name;
  elements.previewNameTwo.textContent = two.name;
  elements.previewSwatchOne.style.backgroundColor = one.color;
  elements.previewSwatchTwo.style.backgroundColor = two.color;
}

function renderRoster() {
  elements.selectorRoster.replaceChildren();

  fighterIds.forEach((fighterId) => {
    const fighter = getArchetype(fighterId);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "roster-card";
    button.style.setProperty("--roster-accent", fighter.color);
    button.setAttribute(
      "aria-label",
      fighter.name + ": " + fighter.abilities.map((ability) => ability.name).join(" and ")
    );

    const top = document.createElement("span");
    top.className = "roster-card-top";

    const dot = document.createElement("span");
    dot.className = "fighter-swatch";
    dot.setAttribute("aria-hidden", "true");

    const name = document.createElement("span");
    name.className = "roster-card-name";
    name.textContent = fighter.name;
    top.append(dot, name);

    const abilityList = document.createElement("span");
    abilityList.className = "roster-card-abilities";
    fighter.abilities.forEach((ability) => {
      const abilityName = document.createElement("span");
      abilityName.textContent = ability.name;
      abilityList.append(abilityName);
    });

    const assignments = document.createElement("span");
    assignments.className = "roster-card-assignments";
    if (selectedFighters.one === fighterId) {
      const badge = document.createElement("span");
      badge.textContent = "P1";
      assignments.append(badge);
    }
    if (selectedFighters.two === fighterId) {
      const badge = document.createElement("span");
      badge.textContent = "P2";
      assignments.append(badge);
    }

    button.classList.toggle("is-selected", selectedFighters[activeSlot] === fighterId);
    button.setAttribute("aria-pressed", String(selectedFighters[activeSlot] === fighterId));
    button.append(top, abilityList, assignments);
    button.addEventListener("click", () => {
      selectedFighters[activeSlot] = fighterId;
      renderRoster();
      updateRosterPreview();
    });

    elements.selectorRoster.append(button);
  });

  elements.selectorSlotOne.classList.toggle("is-active", activeSlot === "one");
  elements.selectorSlotTwo.classList.toggle("is-active", activeSlot === "two");
  elements.selectorSlotOne.setAttribute("aria-pressed", String(activeSlot === "one"));
  elements.selectorSlotTwo.setAttribute("aria-pressed", String(activeSlot === "two"));
  elements.selectorInstruction.textContent =
    "Choose a fighter for " + (activeSlot === "one" ? "Player 01" : "Player 02");
}

function draw(deltaTime = 0) {
  updateCameraState(state, cameraState, deltaTime);
  updateAbilityStatLabels();

  if (state.impactFrameCount > 0 && !impactSilenceActive) {
    impactSilenceWasKo = Boolean(state.winner || state.knockedOutId);
    impactSilenceActive = true;
    audio.triggerImpactSilence(impactSilenceWasKo);
  }
  renderArena(context, state, cameraState);
  if (impactSilenceActive && state.impactFrameCount === 0) {
    audio.releaseImpactBoom(impactSilenceWasKo);
    impactSilenceActive = false;
    impactSilenceWasKo = false;
  }
  const impactActive = state.vignetteTimer > 0;
  if (impactActive !== vignetteClassActive) {
    elements.arenaFrame.classList.toggle("is-impacting", impactActive);
    vignetteClassActive = impactActive;
  }
  renderHud(state, hudCache, !gameStarted);
  updateVictoryOverlay();
}

function updateSpeedButton() {
  const speed = speedValues[speedIndex];
  elements.speedButton.textContent = "SPEED " + speed + "×";
  elements.speedButton.setAttribute("aria-label", "Simulation speed " + speed + " times. Activate to change speed.");
}

function updatePauseButton() {
  elements.pauseButton.textContent = paused ? "RESUME" : "PAUSE";
  elements.pauseButton.setAttribute("aria-pressed", String(paused));
}

function updateVictoryOverlay() {
  if (!state.koOverlayReady || !elements.selector.hidden || !elements.victoryOverlay.hidden) return;

  elements.victoryTitle.textContent = state.winnerId
    ? state.winnerName.toUpperCase() + " WINS"
    : "DRAW";
  elements.victoryTitle.style.color = state.winnerColor || "#C9CDD4";
  const totalSeconds = Math.floor(state.elapsed + 1e-8);
  const duration = Math.floor(totalSeconds / 60) + ":" + String(totalSeconds % 60).padStart(2, "0");
  elements.victoryDuration.textContent = "MATCH DURATION · " + duration;

  const one = state.balls[0];
  const two = state.balls[1];
  const oneStats = one.stats;
  const twoStats = two.stats;
  elements.victoryNameOne.textContent = "P1 · " + one.name.toUpperCase();
  elements.victoryNameTwo.textContent = "P2 · " + two.name.toUpperCase();
  elements.victoryNameOne.style.color = one.color;
  elements.victoryNameTwo.style.color = two.color;
  elements.victoryDamageOne.textContent = String(Math.round(oneStats.damageDealt));
  elements.victoryDamageTwo.textContent = String(Math.round(twoStats.damageDealt));
  elements.victoryHealOne.textContent = String(Math.round(oneStats.healingDone));
  elements.victoryHealTwo.textContent = String(Math.round(twoStats.healingDone));
  elements.victoryCastsOne.textContent = String(oneStats.abilitiesCast);
  elements.victoryCastsTwo.textContent = String(twoStats.abilitiesCast);
  elements.victoryOverlay.hidden = false;
}

function startFight() {
  // A running match being reset ends its current recording cleanly. A recording
  // armed from the pre-fight screen is allowed to continue into the new match.
  if (gameStarted && recorder.isRecording) {
    clearKoRecordStopTimer();
    recorder.stop({ save: true });
  }
  koRecordingHandled = false;
  audio.unlock();
  audio.resetForMatch();
  impactSilenceActive = false;
  impactSilenceWasKo = false;
  for (const delta of [elements.hpDeltaOne, elements.hpDeltaTwo]) {
    delta.textContent = "";
    delta.classList.remove("is-pulse-a", "is-pulse-b");
  }
  state = createInitialState(
    canvas.width,
    canvas.height,
    selectedFighters.one,
    selectedFighters.two
  );
  resetCameraState(cameraState, canvas.width, canvas.height);
  state.audioEvents.push({ type: "faceoff-start", id: state.nextAudioEventId++ });
  recorder.updateMatchNames(state.balls[0].name, state.balls[1].name);
  gameStarted = true;
  paused = false;
  elements.selector.hidden = true;
  elements.victoryOverlay.hidden = true;
  accumulator = 0;
  previousFrameTime = 0;
  updatePauseButton();
  buildAbilityBars();
  draw();
  elements.fightersButton.focus();
}

function randomMatch() {
  const pool = fighterIds.slice();
  const firstIndex = Math.floor(Math.random() * pool.length);
  const first = pool.splice(firstIndex, 1)[0];
  const second = pool[Math.floor(Math.random() * pool.length)];
  selectedFighters = { one: first, two: second };
  updateRosterPreview();
  startFight();
}

function openSelector() {
  if (gameStarted && recorder.isRecording) {
    clearKoRecordStopTimer();
    recorder.stop({ save: true });
  }
  selectorWasRunning = gameStarted;
  selectorWasPaused = paused;
  if (state) {
    selectedFighters = {
      one: state.balls[0].archetypeId,
      two: state.balls[1].archetypeId
    };
  }
  gameStarted = false;
  accumulator = 0;
  elements.victoryOverlay.hidden = true;
  elements.cancelSelector.hidden = !selectorWasRunning;
  activeSlot = "one";
  renderRoster();
  updateRosterPreview();
  elements.selector.hidden = false;
  elements.selectorSlotOne.focus();
}

function cancelSelector() {
  if (!selectorWasRunning) return;
  selectedFighters = {
    one: state.balls[0].archetypeId,
    two: state.balls[1].archetypeId
  };
  updateRosterPreview();
  elements.selector.hidden = true;
  gameStarted = true;
  paused = selectorWasPaused;
  accumulator = 0;
  previousFrameTime = 0;
  updatePauseButton();
  updateVictoryOverlay();
  elements.fightersButton.focus();
}

function togglePause() {
  if (!gameStarted || !elements.selector.hidden) return;
  paused = !paused;
  accumulator = 0;
  previousFrameTime = 0;
  updatePauseButton();
}

function cycleSpeed() {
  speedIndex = (speedIndex + 1) % speedValues.length;
  accumulator = 0;
  previousFrameTime = 0;
  updateSpeedButton();
}

elements.selectorSlotOne.addEventListener("click", () => {
  activeSlot = "one";
  renderRoster();
});

elements.selectorSlotTwo.addEventListener("click", () => {
  activeSlot = "two";
  renderRoster();
});

elements.startFight.addEventListener("click", startFight);
elements.cancelSelector.addEventListener("click", cancelSelector);
elements.speedButton.addEventListener("click", cycleSpeed);
elements.pauseButton.addEventListener("click", togglePause);
elements.rematchButton.addEventListener("click", startFight);
elements.randomButton.addEventListener("click", randomMatch);
elements.fightersButton.addEventListener("click", openSelector);
elements.recordButton.addEventListener("click", toggleRecording);
elements.selectorRecordButton.addEventListener("click", toggleRecording);
elements.victoryRematchButton.addEventListener("click", startFight);
elements.victoryRandomButton.addEventListener("click", randomMatch);
elements.victoryFightersButton.addEventListener("click", openSelector);
elements.muteButton.addEventListener("click", () => {
  audio.unlock();
  const muted = audio.setMuted(!audio.muted);
  elements.muteButton.textContent = muted ? "Unmute" : "Mute";
  elements.muteButton.setAttribute("aria-pressed", String(muted));
});
function unlockAudioOnFirstInput() {
  audio.unlock();
  window.removeEventListener("pointerdown", unlockAudioOnFirstInput);
  window.removeEventListener("keydown", unlockAudioOnFirstInput);
}
window.addEventListener("pointerdown", unlockAudioOnFirstInput, { passive: true });
window.addEventListener("keydown", unlockAudioOnFirstInput);

elements.selector.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && selectorWasRunning) {
    cancelSelector();
  }
});

renderRoster();
updateRosterPreview();
updateSpeedButton();
updatePauseButton();
buildAbilityBars();
draw();

function animate(timestamp) {
  if (previousFrameTime === 0) previousFrameTime = timestamp;
  const frameDelta = Math.min((timestamp - previousFrameTime) / 1000, 0.05);
  previousFrameTime = timestamp;

  const matchActive = gameStarted && !paused && !recordingStartPending &&
    (!state.winner || state.koSlowRemaining > 0);
  if (matchActive) {
    const speed = speedValues[speedIndex];
    // Keep each integration slice at or below 1/120s; faster match speeds
    // increase the number of slices instead of enlarging dt.
    const subdivisions = speed > 1 ? Math.ceil(speed) : 1;
    const simulationStep = FIXED_STEP / subdivisions;
    accumulator += frameDelta * speed;
    while (accumulator + 1e-10 >= simulationStep) {
      stepSimulation(
        state,
        simulationStep,
        canvas.width,
        canvas.height,
        simulationStep / speed
      );
      accumulator -= simulationStep;
    }
  } else {
    accumulator = 0;
  }

  for (let index = 0; index < state.audioEvents.length; index += 1) {
    audio.play(state.audioEvents[index]);
  }
  state.audioEvents.length = 0;

  draw(frameDelta);
  scheduleKoRecordingStop();
  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);
