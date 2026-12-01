import { getArchetype } from "./abilities.js?v=7";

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
      context.beginPath();
      context.arc(ball.x, ball.y, effect.radius, 0, TAU);
      context.strokeStyle = "rgba(" + tint + ", " + (0.58 * fade) + ")";
      context.lineWidth = effect.type === "titan-shockwave" ? 3 : 2;
      context.globalAlpha = 1;
      context.stroke();
    }
  }

  for (const effect of state.effects) {
    const progress = effect.elapsed / effect.duration;
    const radius = effect.radius * Math.min(1, 0.35 + progress * 0.65);
    context.beginPath();
    context.arc(effect.x, effect.y, radius, 0, TAU);
    const isDetonate = effect.type === "detonate";
    context.strokeStyle = isDetonate ? "#C8C4B8" : effect.color;
    context.globalAlpha = (isDetonate ? 0.78 : 0.6) * (1 - progress);
    context.lineWidth = isDetonate ? 2.4 : 2;
    context.stroke();
  }
  context.globalAlpha = 1;
}

function drawTethers(context, state) {
  const [first, second] = state.balls;
  for (const ball of state.balls) {
    const tether = ball.status.tether;
    if (!tether) continue;
    const target = tether.targetId === first.id ? first : second;
    context.beginPath();
    context.moveTo(ball.x, ball.y);
    context.lineTo(target.x, target.y);
    context.strokeStyle = "rgba(142, 91, 124, 0.78)";
    context.lineWidth = 1.6;
    context.setLineDash([5, 5]);
    context.stroke();
    context.setLineDash([]);
  }
}

function drawProjectiles(context, state) {
  for (const projectile of state.projectiles) {
    if (projectile.type === "siphon") {
      context.beginPath();
      context.arc(projectile.x, projectile.y, projectile.radius, 0, TAU);
      context.fillStyle = projectile.color;
      context.fill();
      context.strokeStyle = projectile.outline;
      context.lineWidth = 1.3;
      context.stroke();
      context.beginPath();
      context.arc(projectile.x, projectile.y, 2.4, 0, TAU);
      context.fillStyle = "#E0C5D5";
      context.fill();
      continue;
    }

    const speed = Math.hypot(projectile.vx, projectile.vy) || 1;
    const ux = projectile.vx / speed;
    const uy = projectile.vy / speed;
    const px = -uy;
    const py = ux;
    const nose = projectile.radius + 3;
    context.beginPath();
    context.moveTo(projectile.x + ux * nose, projectile.y + uy * nose);
    context.lineTo(projectile.x - px * projectile.radius, projectile.y - py * projectile.radius);
    context.lineTo(projectile.x - ux * projectile.radius, projectile.y - uy * projectile.radius);
    context.lineTo(projectile.x + px * projectile.radius, projectile.y + py * projectile.radius);
    context.closePath();
    context.fillStyle = projectile.color;
    context.fill();
    context.strokeStyle = projectile.outline;
    context.lineWidth = 1.2;
    context.stroke();
  }
}

function drawClones(context, state) {
  for (const clone of state.clones) {
    context.beginPath();
    context.arc(clone.x, clone.y, clone.radius, 0, TAU);
    context.fillStyle = clone.color;
    context.fill();
    if (clone.primed) {
      const pulse = 0.64 + 0.24 * (0.5 + 0.5 * Math.sin(state.elapsed * 24 + clone.id));
      context.strokeStyle = "rgba(218, 215, 204, " + pulse + ")";
      context.lineWidth = 2.2;
    } else {
      context.strokeStyle = clone.outline;
      context.lineWidth = 1.3;
    }
    context.stroke();
  }
}

function drawArmorAndShield(context, ball) {
  if (ball.status.armorTimer > 0) {
    const strength = Math.min(1, ball.status.armorTimer / 0.35);
    context.beginPath();
    context.arc(ball.x, ball.y, ball.radius + 8, 0, TAU);
    context.strokeStyle = "rgba(211, 151, 139, " + (0.35 + strength * 0.38) + ")";
    context.lineWidth = 2.2;
    context.stroke();
  }

  if (ball.status.shieldTimer > 0 && ball.status.shieldHp > 0) {
    context.beginPath();
    context.arc(ball.x, ball.y, ball.radius + 7, 0, TAU);
    context.strokeStyle = "rgba(194, 201, 211, 0.75)";
    context.lineWidth = 2;
    context.stroke();
  }
}

function drawTelegraphPulse(context, ball) {
  if (ball.status.telegraphTimer <= 0) return;
  const progress = 1 - ball.status.telegraphTimer / 0.15;
  const pulse = 0.2 + 0.24 * Math.sin(progress * Math.PI * 4);
  context.beginPath();
  context.arc(ball.x, ball.y, ball.radius + 13, 0, TAU);
  context.strokeStyle = "rgba(200, 75, 75, " + pulse + ")";
  context.lineWidth = 1.5;
  context.stroke();
}

function drawTrails(context, state) {
  for (const ball of state.balls) {
    const trail = ball.status.trail;
    const count = trail.length;
    for (let i = 0; i < count; i += 1) {
      const point = trail[i];
      const progress = (i + 1) / (count + 1);
      const radius = ball.radius * (0.28 + progress * 0.52);
      context.beginPath();
      context.arc(point.x, point.y, radius, 0, TAU);
      context.globalAlpha = 0.035 + progress * 0.13;
      context.fillStyle = ball.color;
      context.fill();
    }
  }
  context.globalAlpha = 1;
}

function drawImpactParticles(context, state) {
  for (const particle of state.particles) {
    const alpha = Math.max(0, particle.life / particle.maxLife);
    context.globalAlpha = alpha * 0.82;
    context.fillStyle = particle.color;
    if (particle.shape === "square") {
      context.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
    } else {
      context.beginPath();
      context.arc(particle.x, particle.y, particle.size / 2, 0, TAU);
      context.fill();
    }
  }
  context.globalAlpha = 1;
}

function drawFloatingText(context, state) {
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineJoin = "round";
  for (const item of state.floatingTexts) {
    context.globalAlpha = Math.max(0, item.life / item.maxLife);
    context.font = "700 " + (item.size || 18) + "px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    context.lineWidth = 3;
    context.strokeStyle = "#0D0E11";
    context.strokeText(item.text, item.x, item.y);
    context.fillStyle = item.color;
    context.fillText(item.text, item.x, item.y);
  }
  context.globalAlpha = 1;
  context.lineWidth = 1;
}

function drawSuddenDeathBounds(context, state) {
  if (!state.suddenDeathActive || state.arenaInset <= 0) return;
  const inset = state.arenaInset;
  const width = state.width;
  const height = state.height;
  context.fillStyle = "#0A0B0E";
  context.fillRect(0, 0, width, inset);
  context.fillRect(0, height - inset, width, inset);
  context.fillRect(0, inset, inset, height - inset * 2);
  context.fillRect(width - inset, inset, inset, height - inset * 2);
  context.strokeStyle = "#69717D";
  context.lineWidth = 1.5;
  context.strokeRect(inset + 0.75, inset + 0.75, width - inset * 2 - 1.5, height - inset * 2 - 1.5);
}

function drawKoShards(context, state) {
  for (const shard of state.koShards) {
    context.save();
    context.translate(shard.x, shard.y);
    context.rotate(shard.angle);
    context.globalAlpha = Math.max(0, shard.life / shard.maxLife);
    context.fillStyle = shard.color;
    context.strokeStyle = "#0D0E11";
    context.lineWidth = 1.4;
    const half = shard.size * 0.5;
    context.beginPath();
    if (shard.shape === "triangle") {
      context.moveTo(0, -half);
      context.lineTo(half, half);
      context.lineTo(-half, half);
    } else if (shard.shape === "diamond") {
      context.moveTo(0, -half);
      context.lineTo(half * 0.72, 0);
      context.lineTo(0, half);
      context.lineTo(-half * 0.72, 0);
    } else {
      context.rect(-half * 0.72, -half * 0.72, half * 1.44, half * 1.44);
    }
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  }
  context.globalAlpha = 1;
}

function drawBall(context, ball) {
  context.beginPath();
  context.arc(ball.x, ball.y, ball.radius, 0, TAU);
  context.fillStyle = ball.status.hitFlashTimer > 0 ? "#E5E7EB" : ball.color;
  context.globalAlpha = 1;
  context.fill();

  if (ball.status.speedMultiplier < 1) {
    context.beginPath();
    context.arc(ball.x, ball.y, ball.radius, 0, TAU);
    context.fillStyle = "rgba(145, 177, 202, 0.17)";
    context.fill();
  }

  context.beginPath();
  context.arc(ball.x, ball.y, ball.radius, 0, TAU);
  context.lineWidth = 2;
  context.strokeStyle = ball.status.speedMultiplier < 1 ? "#91AEC5" : ball.outline;
  context.stroke();

  context.fillStyle = TEXT_COLOR;
  context.font = "700 20px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(String(Math.ceil(ball.hp)), ball.x, ball.y + 1);

  drawArmorAndShield(context, ball);
  drawTelegraphPulse(context, ball);
}

export function renderArena(context, state) {
  // The arena is fixed at its initialized square resolution; no per-frame DPI work.
  context.globalAlpha = 1;
  context.setLineDash([]);
  context.clearRect(0, 0, state.width, state.height);
  context.fillStyle = ARENA_COLOR;
  context.fillRect(0, 0, state.width, state.height);
  drawSuddenDeathBounds(context, state);

  if (state.shakeTimer > 0 && state.shakeStrength > 0) {
    const phase = (0.18 - state.shakeTimer) * 92;
    const offsetX = Math.sin(phase * 1.7) * state.shakeStrength;
    const offsetY = Math.cos(phase * 2.1) * state.shakeStrength * 0.72;
    context.translate(offsetX, offsetY);
  }

  drawTrails(context, state);
  drawImpactParticles(context, state);
  drawAbilityEffects(context, state);
  drawTethers(context, state);
  drawProjectiles(context, state);
  drawClones(context, state);
  for (const ball of state.balls) {
    if (ball.id !== state.knockedOutId) drawBall(context, ball);
  }
  drawFloatingText(context, state);
  drawKoShards(context, state);

  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalAlpha = 1;
  context.setLineDash([]);
}

export function createHudCache(elements) {
  const fighters = [
    {
      name: elements.nameOne,
      swatch: elements.swatchOne,
      hpText: elements.hpOne,
      healthFill: elements.barOne,
      healthTrail: elements.barOneTrail,
      healthTrack: elements.barOneTrack,
      delta: elements.hpDeltaOne,
      panel: elements.fighterOnePanel
    },
    {
      name: elements.nameTwo,
      swatch: elements.swatchTwo,
      hpText: elements.hpTwo,
      healthFill: elements.barTwo,
      healthTrail: elements.barTwoTrail,
      healthTrack: elements.barTwoTrack,
      delta: elements.hpDeltaTwo,
      panel: elements.fighterTwoPanel
    }
  ];

  return {
    fighters: fighters.map((refs) => ({
      ...refs,
      lastName: null,
      lastColor: null,
      lastHp: null,
      lastPercent: null,
      lastDeltaClass: null
    })),
    abilityBars: elements.abilityBars.map((bar) => ({
      ...bar,
      lastPercent: null,
      lastTime: null,
      lastFiring: null
    })),
    roundStatus: elements.roundStatus,
    matchTimer: elements.matchTimer,
    suddenDeathIndicator: elements.suddenDeathIndicator,
    lastRoundText: null,
    lastMatchTime: null,
    lastFinished: null,
    lastSuddenDeath: null
  };
}

export function renderHud(state, cache, ready = false) {
  const [one, two] = state.balls;
  const fighters = [one, two];

  for (let index = 0; index < 2; index += 1) {
    const ball = fighters[index];
    const archetype = getArchetype(ball.archetypeId);
    const ui = cache.fighters[index];
    const name = archetype.name.toUpperCase();
    const hp = Math.ceil(ball.hp);
    const percent = Math.max(0, Math.min(100, Math.round((ball.hp / ball.maxHp) * 100)));

    if (ui.lastName !== name) {
      ui.name.textContent = name;
      ui.lastName = name;
    }
    if (ui.lastColor !== archetype.color) {
      ui.swatch.style.backgroundColor = archetype.color;
      ui.panel.style.setProperty("--fighter-accent", archetype.color);
      ui.lastColor = archetype.color;
    }
    if (ui.lastHp !== hp) {
      ui.hpText.textContent = String(hp);
      ui.healthTrack.setAttribute("aria-valuenow", String(hp));
      ui.lastHp = hp;
    }
    if (ui.lastPercent !== percent) {
      ui.healthTrail.style.width = percent + "%";
      ui.healthFill.style.width = percent + "%";
      ui.lastPercent = percent;
    }
  }

  if (Array.isArray(state.hpEvents)) {
    const latestEvents = [null, null];
    for (const event of state.hpEvents) {
      const fighterIndex = event.targetId === one.id ? 0
        : event.targetId === two.id ? 1 : -1;
      if (fighterIndex >= 0) latestEvents[fighterIndex] = event;
    }

    for (let index = 0; index < latestEvents.length; index += 1) {
      const event = latestEvents[index];
      if (!event) continue;
      const ui = cache.fighters[index];
      const isHeal = event.type === "heal";
      const isPositive = isHeal || event.type === "shieldGain";
      const color = isHeal ? "#7FA68A"
        : event.type === "shield" || event.type === "shieldGain" ? "#C9974A"
          : event.type === "ability" ? "#D96B6B" : "#E5E7EB";
      ui.delta.textContent = (isPositive ? "+" : "-") + Math.ceil(event.amount);
      ui.delta.style.color = color;

      // Toggle from the previous name once per rendered frame, without forced reflow.
      const pulseClass = ui.lastDeltaClass === "is-pulse-a" ? "is-pulse-b" : "is-pulse-a";
      ui.delta.classList.remove("is-pulse-a", "is-pulse-b");
      ui.delta.classList.add(pulseClass);
      ui.lastDeltaClass = pulseClass;
    }
    state.hpEvents.length = 0;
  }

  for (const bar of cache.abilityBars) {
    const ball = fighters[bar.fighterIndex];
    const abilityState = ball.abilities[bar.abilityIndex];
    if (!abilityState) continue;

    const percent = Math.max(
      0,
      Math.min(100, Math.round((1 - abilityState.cooldownRemaining / bar.definition.cooldown) * 100))
    );
    if (bar.lastPercent !== percent) {
      bar.fill.style.width = percent + "%";
      bar.track.setAttribute("aria-valuenow", String(percent));
      bar.lastPercent = percent;
    }

    const firing = abilityState.flashTimer > 0;
    if (bar.lastFiring !== firing) {
      bar.container.classList.toggle("is-firing", firing);
      bar.lastFiring = firing;
    }

    const time = firing ? "CAST"
      : abilityState.cooldownRemaining <= 0 ? "READY"
        : abilityState.cooldownRemaining.toFixed(1) + "s";
    if (bar.lastTime !== time) {
      bar.time.textContent = time;
      bar.lastTime = time;
    }
  }

  const elapsedSeconds = Math.floor(state.elapsed + 1e-8);
  const matchTime = Math.floor(elapsedSeconds / 60) + ":" +
    String(elapsedSeconds % 60).padStart(2, "0");
  if (cache.lastMatchTime !== matchTime) {
    cache.matchTimer.textContent = matchTime;
    cache.lastMatchTime = matchTime;
  }

  if (cache.lastSuddenDeath !== state.suddenDeathActive) {
    cache.suddenDeathIndicator.hidden = !state.suddenDeathActive;
    cache.lastSuddenDeath = state.suddenDeathActive;
  }

  const finished = Boolean(state.winner);
  const roundText = state.winner || (ready ? "READY" : "LIVE");
  if (cache.lastRoundText !== roundText) {
    cache.roundStatus.textContent = roundText;
    cache.lastRoundText = roundText;
  }
  if (cache.lastFinished !== finished) {
    cache.roundStatus.classList.toggle("is-finished", finished);
    cache.lastFinished = finished;
  }
}
