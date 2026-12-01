import { getArchetype } from "./abilities.js?v=3";

const ARENA_COLOR = "#14161B";
const TEXT_COLOR = "#F0F1F3";
const TAU = Math.PI * 2;

function drawAbilityEffects(context, state) {
  for (const ball of state.balls) {
    for (const ability of ball.abilities) {
      const effect = ability.effect;
      if (!effect || effect.radius <= 0) continue;

      const fade = 1 - effect.elapsed / effect.duration;
      const tint = effect.type === "titan-shockwave"
        ? "158, 164, 174"
        : "120, 151, 179";
      context.save();
      context.beginPath();
      context.arc(ball.x, ball.y, effect.radius, 0, TAU);
      context.strokeStyle = "rgba(" + tint + ", " + (0.58 * fade) + ")";
      context.lineWidth = effect.type === "titan-shockwave" ? 3 : 2;
      context.stroke();
      context.restore();
    }
  }

  for (const effect of state.effects) {
    const progress = effect.elapsed / effect.duration;
    const radius = effect.radius * Math.min(1, 0.35 + progress * 0.65);
    const fade = 1 - progress;
    context.save();
    context.beginPath();
    context.arc(effect.x, effect.y, radius, 0, TAU);
    context.strokeStyle = effect.color;
    context.globalAlpha = 0.6 * fade;
    context.lineWidth = 2;
    context.stroke();
    context.restore();
  }
}

function drawTethers(context, state) {
  for (const ball of state.balls) {
    const tether = ball.status.tether;
    if (!tether) continue;
    const target = state.balls.find((candidate) => candidate.id === tether.targetId);
    if (!target) continue;

    context.save();
    context.beginPath();
    context.moveTo(ball.x, ball.y);
    context.lineTo(target.x, target.y);
    context.strokeStyle = "rgba(142, 91, 124, 0.78)";
    context.lineWidth = 1.6;
    context.setLineDash([5, 5]);
    context.stroke();
    context.setLineDash([]);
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

    if (projectile.type === "siphon") {
      context.arc(0, 0, projectile.radius, 0, TAU);
      context.fillStyle = projectile.color;
      context.fill();
      context.strokeStyle = projectile.outline;
      context.lineWidth = 1.3;
      context.stroke();
      context.beginPath();
      context.arc(0, 0, 2.4, 0, TAU);
      context.fillStyle = "#E0C5D5";
      context.fill();
    } else {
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
    }

    context.restore();
  }
}

function drawClones(context, state) {
  for (const clone of state.clones) {
    context.save();
    context.beginPath();
    context.arc(clone.x, clone.y, clone.radius, 0, TAU);
    context.fillStyle = clone.color;
    context.fill();
    context.strokeStyle = clone.outline;
    context.lineWidth = 1.3;
    context.stroke();
    context.restore();
  }
}

function drawArmorAndShield(context, ball) {
  if (ball.status.armorTimer > 0) {
    const strength = Math.min(1, ball.status.armorTimer / 0.35);
    context.save();
    context.beginPath();
    context.arc(ball.x, ball.y, ball.radius + 8, 0, TAU);
    context.strokeStyle = "rgba(211, 151, 139, " + (0.35 + strength * 0.38) + ")";
    context.lineWidth = 2.2;
    context.stroke();
    context.restore();
  }

  if (ball.status.shieldTimer > 0 && ball.status.shieldHp > 0) {
    context.save();
    context.beginPath();
    context.arc(ball.x, ball.y, ball.radius + 7, 0, TAU);
    context.strokeStyle = "rgba(194, 201, 211, 0.75)";
    context.lineWidth = 2;
    context.stroke();
    context.restore();
  }
}

function drawTelegraphPulse(context, ball) {
  if (ball.status.telegraphTimer <= 0) return;
  const progress = 1 - ball.status.telegraphTimer / 0.15;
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
  context.strokeStyle = ball.status.speedMultiplier < 1 ? "#91AEC5" : ball.outline;
  context.stroke();

  context.fillStyle = TEXT_COLOR;
  context.font = "700 20px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(String(Math.ceil(ball.hp)), ball.x, ball.y + 1);
  context.restore();

  drawArmorAndShield(context, ball);
  drawTelegraphPulse(context, ball);
}

export function renderArena(context, state) {
  const { width, height } = context.canvas;
  context.clearRect(0, 0, width, height);
  context.fillStyle = ARENA_COLOR;
  context.fillRect(0, 0, width, height);

  drawAbilityEffects(context, state);
  drawTethers(context, state);
  drawProjectiles(context, state);
  drawClones(context, state);

  for (const ball of state.balls) drawBall(context, ball);
}

export function renderHud(state, elements) {
  const [one, two] = state.balls;
  const fighters = [one, two];
  const nameElements = [elements.nameOne, elements.nameTwo];
  const swatches = [elements.swatchOne, elements.swatchTwo];
  const healthText = [elements.hpOne, elements.hpTwo];
  const healthFills = [elements.barOne, elements.barTwo];
  const healthTracks = [elements.barOneTrack, elements.barTwoTrack];
  const panels = [elements.fighterOnePanel, elements.fighterTwoPanel];

  fighters.forEach((ball, index) => {
    const archetype = getArchetype(ball.archetypeId);
    const percent = (ball.hp / ball.maxHp) * 100;
    nameElements[index].textContent = archetype.name.toUpperCase();
    swatches[index].style.backgroundColor = archetype.color;
    healthText[index].textContent = String(Math.ceil(ball.hp));
    healthFills[index].style.width = percent + "%";
    healthTracks[index].setAttribute("aria-valuenow", String(Math.ceil(ball.hp)));
    panels[index].style.setProperty("--fighter-accent", archetype.color);
  });

  for (const bar of elements.abilityBars) {
    const ball = fighters[bar.fighterIndex];
    const definition = getArchetype(ball.archetypeId).abilities.find(
      (item) => item.id === bar.abilityId
    );
    const abilityState = ball.abilities.find((item) => item.id === bar.abilityId);
    if (!definition || !abilityState) continue;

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
