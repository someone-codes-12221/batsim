import { getArchetype } from "./abilities.js?v=2";

const ARENA_COLOR = "#14161B";
const TEXT_COLOR = "#F0F1F3";
const TAU = Math.PI * 2;

function getAbilityState(ball, abilityId) {
  return ball.abilities.find((ability) => ability.id === abilityId);
}

function drawNovaEffects(context, state) {
  for (const ball of state.balls) {
    const nova = getAbilityState(ball, "nova");
    const effect = nova?.effect;
    if (!effect || effect.radius <= 0) continue;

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

function drawProjectiles(context, state) {
  for (const projectile of state.projectiles) {
    const angle = Math.atan2(projectile.vy, projectile.vx);
    context.save();
    context.translate(projectile.x, projectile.y);
    context.rotate(angle);
    context.beginPath();
    context.moveTo(projectile.radius + 3, 0);
    context.lineTo(0, -projectile.radius);
    context.lineTo(-projectile.radius, 0);
    context.lineTo(0, projectile.radius);
    context.closePath();
    context.fillStyle = projectile.color;
    context.fill();
    context.strokeStyle = projectile.outline;
    context.lineWidth = 1.2;
    context.stroke();
    context.restore();
  }
}

function drawFortifyArmor(context, ball) {
  if (ball.status.armorTimer <= 0) return;

  const strength = Math.min(1, ball.status.armorTimer / 0.35);
  context.save();
  context.beginPath();
  context.arc(ball.x, ball.y, ball.radius + 8, 0, TAU);
  context.strokeStyle = "rgba(211, 151, 139, " + (0.35 + strength * 0.38) + ")";
  context.lineWidth = 2.2;
  context.stroke();

  context.beginPath();
  context.arc(ball.x, ball.y, ball.radius + 12, 0, TAU);
  context.strokeStyle = "rgba(165, 117, 109, " + (0.14 + strength * 0.14) + ")";
  context.lineWidth = 1;
  context.stroke();
  context.restore();
}

function drawTelegraphPulse(context, ball) {
  const dash = getAbilityState(ball, "dash");
  if (!dash || dash.phase !== "telegraph") return;

  const progress = 1 - dash.phaseTimer / 0.15;
  const pulse = 0.2 + 0.24 * Math.sin(progress * Math.PI * 4);
  context.save();
  context.beginPath();
  context.arc(ball.x, ball.y, ball.radius + 13, 0, TAU);
  context.strokeStyle = "rgba(200, 75, 75, " + pulse + ")";
  context.lineWidth = 1.5;
  context.stroke();
  context.restore();
}

function drawBall(context, ball) {
  context.save();
  context.beginPath();
  context.arc(ball.x, ball.y, ball.radius, 0, TAU);
  context.fillStyle = ball.color;
  context.fill();

  if (ball.status.speedMultiplier < 1) {
    context.fillStyle = "rgba(145, 177, 202, 0.17)";
    context.fill();
  }

  context.lineWidth = 2;
  context.strokeStyle =
    ball.status.speedMultiplier < 1 ? "#91AEC5" : ball.outline;
  context.stroke();

  context.fillStyle = TEXT_COLOR;
  context.font = '700 20px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(String(Math.ceil(ball.hp)), ball.x, ball.y + 1);
  context.restore();

  drawFortifyArmor(context, ball);
  drawTelegraphPulse(context, ball);
}

export function renderArena(context, state) {
  const { width, height } = context.canvas;
  context.clearRect(0, 0, width, height);
  context.fillStyle = ARENA_COLOR;
  context.fillRect(0, 0, width, height);

  drawNovaEffects(context, state);
  drawProjectiles(context, state);

  for (const ball of state.balls) {
    drawBall(context, ball);
  }
}

export function renderHud(state, elements) {
  const [one, two] = state.balls;
  const onePercent = (one.hp / one.maxHp) * 100;
  const twoPercent = (two.hp / two.maxHp) * 100;

  elements.hpOne.textContent = String(Math.ceil(one.hp));
  elements.hpTwo.textContent = String(Math.ceil(two.hp));
  elements.barOne.style.width = onePercent + "%";
  elements.barTwo.style.width = twoPercent + "%";
  elements.barOneTrack.setAttribute("aria-valuenow", String(Math.ceil(one.hp)));
  elements.barTwoTrack.setAttribute("aria-valuenow", String(Math.ceil(two.hp)));

  for (const bar of elements.abilityBars) {
    const ball = state.balls.find((fighter) => fighter.id === bar.fighterId);
    const archetype = getArchetype(ball.archetypeId);
    const definition = archetype.abilities.find((item) => item.id === bar.abilityId);
    const abilityState = ball.abilities.find((item) => item.id === bar.abilityId);
    const progress = Math.max(
      0,
      Math.min(1, 1 - abilityState.cooldownRemaining / definition.cooldown)
    );
    const percent = progress * 100;

    bar.fill.style.width = percent + "%";
    bar.track.setAttribute("aria-valuenow", String(Math.round(percent)));
    bar.container.classList.toggle("is-firing", abilityState.flashTimer > 0);

    if (abilityState.flashTimer > 0) {
      bar.time.textContent = "CAST";
    } else if (abilityState.cooldownRemaining <= 0) {
      bar.time.textContent = "READY";
    } else {
      bar.time.textContent = abilityState.cooldownRemaining.toFixed(1) + "s";
    }
  }

  if (state.winner) {
    elements.roundStatus.textContent = state.winner;
    elements.roundStatus.classList.add("is-finished");
  } else {
    elements.roundStatus.textContent = "LIVE";
    elements.roundStatus.classList.remove("is-finished");
  }
}
