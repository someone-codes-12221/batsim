import {
  FIXED_STEP,
  createInitialState,
  stepSimulation
} from "./physics.js?v=6";
import { renderArena, renderHud } from "./renderer.js?v=5";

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
  resetButton: document.querySelector("#resetButton")
};

if (!canvas || !context || Object.values(elements).some((element) => !element)) {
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
