import {
  FIXED_STEP,
  createInitialState,
  stepSimulation
} from "./physics.js?v=12";
import { createHudCache, renderArena, renderHud } from "./renderer.js?v=11";
import { ARCHETYPES, getAbilityHudStat, getArchetype } from "./abilities.js?v=6";
import { createAudioController } from "./audio.js?v=2";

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
  muteButton: document.querySelector("#muteButton"),
  resetButton: document.querySelector("#resetButton"),
  fightersButton: document.querySelector("#fightersButton"),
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
  startFight: document.querySelector("#startFight")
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
let state = createInitialState(canvas.width, canvas.height, selectedFighters.one, selectedFighters.two);
let gameStarted = false;
let selectorWasRunning = false;
let accumulator = 0;
let previousFrameTime = 0;
let hudCache = null;
let statLabelsTier = -1;
elements.abilityBars = [];

function buildAbilityBars() {
  elements.abilitiesOne.replaceChildren();
  elements.abilitiesTwo.replaceChildren();
  elements.abilityBars = [];
  statLabelsTier = -1;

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
  if (statLabelsTier === state.scaleTier) return;

  for (const bar of elements.abilityBars) {
    const ball = state.balls[bar.fighterIndex];
    bar.stat.textContent = getAbilityHudStat(
      ball.archetypeId,
      bar.abilityId,
      state.scaleTier
    );
  }

  statLabelsTier = state.scaleTier;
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

function draw() {
  updateAbilityStatLabels();
  renderArena(context, state);
  renderHud(state, hudCache, !gameStarted);
}

function startFight() {
  audio.unlock();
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
  gameStarted = true;
  elements.selector.hidden = true;
  accumulator = 0;
  previousFrameTime = 0;
  buildAbilityBars();
  draw();
  elements.fightersButton.focus();
}

function openSelector() {
  selectorWasRunning = gameStarted;
  if (state) {
    selectedFighters = {
      one: state.balls[0].archetypeId,
      two: state.balls[1].archetypeId
    };
  }
  gameStarted = false;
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
  previousFrameTime = 0;
  elements.fightersButton.focus();
}

function resetSimulation() {
  audio.unlock();
  if (!gameStarted) {
    openSelector();
    return;
  }
  startFight();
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
elements.fightersButton.addEventListener("click", openSelector);
elements.resetButton.addEventListener("click", resetSimulation);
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
buildAbilityBars();
draw();

function animate(timestamp) {
  if (previousFrameTime === 0) previousFrameTime = timestamp;
  const frameDelta = Math.min((timestamp - previousFrameTime) / 1000, 0.05);
  previousFrameTime = timestamp;

  if (gameStarted && !state.winner) {
    accumulator += frameDelta;
    while (accumulator >= FIXED_STEP) {
      stepSimulation(state, FIXED_STEP, canvas.width, canvas.height);
      accumulator -= FIXED_STEP;
    }
  } else {
    accumulator = 0;
  }

  for (let index = 0; index < state.audioEvents.length; index += 1) {
    audio.play(state.audioEvents[index]);
  }
  state.audioEvents.length = 0;

  draw();
  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);
