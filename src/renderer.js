import { ARENA_WIDTH, ARENA_HEIGHT } from "./physics.js";

const ARENA_COLOR = "#14161B";
const TEXT_COLOR = "#F0F1F3";

function drawBall(context, ball) {
  context.beginPath();
  context.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
  context.fillStyle = ball.color;
  context.fill();

  context.lineWidth = 2;
  context.strokeStyle = ball.outline;
  context.stroke();

  context.fillStyle = TEXT_COLOR;
  context.font = '700 20px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(String(ball.hp), ball.x, ball.y + 1);
}

export function renderArena(context, state) {
  context.clearRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
  context.fillStyle = ARENA_COLOR;
  context.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  for (const ball of state.balls) {
    drawBall(context, ball);
  }
}

export function renderHud(state, elements) {
  const [one, two] = state.balls;
  const onePercent = (one.hp / one.maxHp) * 100;
  const twoPercent = (two.hp / two.maxHp) * 100;

  elements.hpOne.textContent = String(one.hp);
  elements.hpTwo.textContent = String(two.hp);
  elements.barOne.style.width = onePercent + "%";
  elements.barTwo.style.width = twoPercent + "%";
  elements.barOneTrack.setAttribute("aria-valuenow", String(one.hp));
  elements.barTwoTrack.setAttribute("aria-valuenow", String(two.hp));

  if (state.winner) {
    elements.roundStatus.textContent = state.winner;
    elements.roundStatus.classList.add("is-finished");
  } else {
    elements.roundStatus.textContent = "LIVE";
    elements.roundStatus.classList.remove("is-finished");
  }
}
