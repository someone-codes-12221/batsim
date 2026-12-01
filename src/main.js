import {
  FIXED_STEP,
  createInitialState,
  stepSimulation
} from "./physics.js?v=7";
import { renderArena, renderHud } from "./renderer.js?v=6";

const canvas = document.querySelector("#arena");
const context = canvas?.getContext("2d");

const elements = {
  hpOne: document.querySelector("#hpOne"),
  hpTwo: document.querySelector("#hpTwo"),
  barOne: document.querySelector("#barOne"),
  barTwo: document.querySelector("#barTwo"),
  barOneTrack: document.querySelector("#barOneTrack"),
  barTwoTrack: document.querySelector("#barTwoTrack"),
  roundStatus: document.querySelector("#roundStatus"),
  resetButton: document.querySelector("#resetButton"),
  abilityBars: [
    {
      fighterId: 1,
      abilityId: "dash",
      container: document.querySelector("#oneDashCooldown"),
      fill: document.querySelector("#oneDashFill"),
      track: document.querySelector("#oneDashTrack"),
      time: document.querySelector("#oneDashTime")
    },
    {
      fighterId: 1,
      abilityId: "fortify",
      container: document.querySelector("#oneFortifyCooldown"),
      fill: document.querySelector("#oneFortifyFill"),
      track: document.querySelector("#oneFortifyTrack"),
      time: document.querySelector("#oneFortifyTime")
    },
    {
      fighterId: 2,
      abilityId: "nova",
      container: document.querySelector("#twoNovaCooldown"),
      fill: document.querySelector("#twoNovaFill"),
      track: document.querySelector("#twoNovaTrack"),
      time: document.querySelector("#twoNovaTime")
    },
    {
      fighterId: 2,
      abilityId: "shard",
      container: document.querySelector("#twoShardCooldown"),
      fill: document.querySelector("#twoShardFill"),
      track: document.querySelector("#twoShardTrack"),
      time: document.querySelector("#twoShardTime")
    }
  ]
};

const missingAbilityBarElement = elements.abilityBars.some((bar) =>
  !bar.container || !bar.fill || !bar.track || !bar.time
);

if (
  !canvas ||
  !context ||
  Object.values(elements).some((element) => !element) ||
  missingAbilityBarElement
) {
  throw new Error("BATSIM could not initialize: a required page element is missing.");
}

let state = createInitialState(canvas.width, canvas.height);
let accumulator = 0;
let previousFrameTime = 0;

function draw() {
  renderArena(context, state);
  renderHud(state, elements);
}

function resetSimulation() {
  state = createInitialState(canvas.width, canvas.height);
  accumulator = 0;
  previousFrameTime = 0;
  draw();
}

function animate(timestamp) {
  if (previousFrameTime === 0) {
    previousFrameTime = timestamp;
  }

  // Cap long frame gaps (for example, after switching tabs) to avoid a physics jump.
  const frameDelta = Math.min((timestamp - previousFrameTime) / 1000, 0.05);
  previousFrameTime = timestamp;

  if (!state.winner) {
    accumulator += frameDelta;

    while (accumulator >= FIXED_STEP) {
      stepSimulation(state, FIXED_STEP, canvas.width, canvas.height);
      accumulator -= FIXED_STEP;
    }
  } else {
    accumulator = 0;
  }

  draw();
  requestAnimationFrame(animate);
}

elements.resetButton.addEventListener("click", resetSimulation);

draw();
requestAnimationFrame(animate);
