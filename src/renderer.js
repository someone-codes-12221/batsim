import { getArchetype } from "./abilities.js?v=1";

const ARENA_COLOR = "#14161B";
const TEXT_COLOR = "#F0F1F3";
const TAU = Math.PI * 2;

function drawShockwaves(context, state) {
  for (const ball of state.balls) {
    const effect = ball.ability.effect;
    if (!effect || effect.type !== "shockwave" || effect.radius <= 0) continue;

    const fade = 1 - effect.elapsed / effect.duration;
    context.save();
    context.beginPath();
    context.arc(ball.x, ball.y, effect.radius, 0, TAU);
    context.strokeStyle = "rgba(120, 151, 179, " + (0.58 * fade) + ")";
    context.lineWidth = 2;
    context.stroke();
    context.restore();
  }
}

function drawCooldownRing(context, ball, archetype) {
  const ability = ball.ability;
  const radius = ball.radius + 8;
  let progress = 1 - ability.cooldownRemaining / archetype.cooldown;

  if (ability.phase === "telegraph") {
    progress = 1;
  }
  progress = Math.max(0, Math.min(1, progress));

  context.save();
  context.beginPath();
  context.arc(ball.x, ball.y, radius, 0, TAU);
  context.strokeStyle = "rgba(135, 143, 155, 0.28)";
  context.lineWidth = 1.4;
  context.stroke();

  if (progress > 0.001) {
    context.beginPath();
    context.arc(
      ball.x,
      ball.y,
      radius,
      -Math.PI / 2,
      -Math.PI / 2 + TAU * progress
    );
    context.strokeStyle = archetype.cooldownColor;
    context.globalAlpha = 0.9;
    context.lineWidth = 1.6;
    context.lineCap = "round";
    context.stroke();
  }
  context.restore();
}

function drawTelegraphPulse(context, ball) {
  if (ball.ability.phase !== "telegraph") return;

  const progress = 1 - ball.ability.phaseTimer / 0.15;
  const pulse = 0.25 + 0.2 * Math.sin(progress * Math.PI * 4);
  context.save();
  context.beginPath();
  context.arc(ball.x, ball.y, ball.radius + 13, 0, TAU);
  context.strokeStyle = "rgba(200, 75, 75, " + pulse + ")";
  context.lineWidth = 1.5;
  context.stroke();
  context.restore();
}

function drawBall(context, ball) {
  const archetype = getArchetype(ball.archetypeId);

  context.save();
  context.beginPath();
  context.arc(ball.x, ball.y, ball.radius, 0, TAU);
  context.fillStyle = ball.color;
  context.fill();

  if (ball.status.slowTimer > 0) {
    context.fillStyle = "rgba(145, 177, 202, 0.16)";
    context.fill();
  }

  context.lineWidth = 2;
  context.strokeStyle =
    ball.status.slowTimer > 0 ? "#91AEC5" : ball.outline;
  context.stroke();

  context.fillStyle = TEXT_COLOR;
  context.font = '700 20px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(String(ball.hp), ball.x, ball.y + 1);
  context.restore();

  drawCooldownRing(context, ball, archetype);
  drawTelegraphPulse(context, ball);
}

export function renderArena(context, state) {
  const { width, height } = context.canvas;
  context.clearRect(0, 0, width, height);
  context.fillStyle = ARENA_COLOR;
  context.fillRect(0, 0, width, height);

  drawShockwaves(context, state);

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
