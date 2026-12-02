const DASH_SPEED_MULTIPLIER = 2.3;
const DASH_TELEGRAPH_SECONDS = 0.15;
const DASH_DURATION = 0.4;
const FORTIFY_DURATION = 2;
const FORTIFY_REFLECT_DAMAGE = 4;
const NOVA_RADIUS = 135;
const NOVA_DURATION = 0.35;
const NOVA_DAMAGE = 8;
const NOVA_SLOW_MULTIPLIER = 0.55;
const NOVA_SLOW_DURATION = 2;
const SHARD_SPEED = 650;
const SHARD_RADIUS = 7;
const SHARD_DAMAGE = 6;
const SHARD_SLOW_MULTIPLIER = 0.7;
const SHARD_SLOW_DURATION = 0.8;

const LEECH_ORB_SPEED = 335;
const LEECH_ORB_RADIUS = 8;
const LEECH_ORB_LIFETIME = 2.5;
const TETHER_RANGE = 185;
const TETHER_BREAK_RANGE = 205;
const MAX_ACTIVE_PROJECTILES = 20;
const MAX_ACTIVE_EFFECTS = 10;
const TETHER_DURATION = 2;
const TETHER_TICK = 0.5;

export function addCombatEffect(state, effect) {
  if (state.effects.length >= MAX_ACTIVE_EFFECTS) {
    state.effects.splice(0, state.effects.length - MAX_ACTIVE_EFFECTS + 1);
  }
  state.effects.push(effect);
}

const CLONE_RADIUS = 10;
const CLONE_HP = 15;
const CLONE_SPEED = 390;
const CLONE_CONTACT_DAMAGE = 5;
const MAX_CLONES = 4;
const CLONES_PER_MITOSIS = 2;
const DETONATE_PRIME_DURATION = 0.45;
const DETONATE_RADIUS = 90;
const DETONATE_DAMAGE = 8;

const TITAN_SHOCKWAVE_RADIUS = 110;
const TITAN_SHOCKWAVE_DURATION = 0.24;
const TITAN_SHOCKWAVE_DAMAGE = 9;
const TITAN_KNOCKBACK_SPEED = 360;
const TITAN_KNOCKBACK_DURATION = 0.28;
const TITAN_IRONCLAD_RADIUS_STEP = 1.5;
const TITAN_IRONCLAD_MAX_RADIUS_BONUS = 12;
const TITAN_SHIELD_HP = 12;
const TITAN_SHIELD_DURATION = 3;

const VOLT_ARC_RANGE = 220;
const VOLT_ARC_DAMAGE = 6;
const VOLT_OVERCHARGE_DURATION = 2.2;
const VOLT_STATIC_DURATION = 4;
const MAX_STATIC_NODES = 12;
const PHANTOM_BLINK_FADE = 0.15;
const PHANTOM_BLINK_DISTANCE = 75;
const PHANTOM_LUNGE_DURATION = 0.45;
const PHANTOM_PHASE_DURATION = 1.2;
const MAX_GRAVITY_WELLS = 4;
const VORTEX_WELL_RADIUS = 85;
const VORTEX_WELL_DURATION = 2.5;
const VORTEX_REPULSE_RADIUS = 140;
const CHRONO_SAMPLE_COUNT = 30;
const ECHO_SAMPLE_COUNT = 30;

const ARCHETYPE_IMPACT_STYLES = Object.freeze({
  frost: "ice",
  leech: "siphon",
  volt: "electric",
  phantom: "ghost",
  splitter: "bubble"
});

export function getArchetypeImpactStyle(archetypeId) {
  return ARCHETYPE_IMPACT_STYLES[archetypeId] || "shard";
}

export function createAbilityStats(archetypeId) {
  switch (archetypeId) {
    case "vanguard": return { dashDamage: 12, fortifyReflectDamage: 4 };
    case "frost": return { novaRadius: 135, shardCount: 1, shardHits: 0 };
    case "leech": return { siphonDamage: 6, siphonHeal: 3, siphonHits: 0, tetherDamage: 2, tetherHeal: 2, tetherTicks: 0 };
    case "splitter": return { mitosisSpawnCount: 2, mitosisCloneCap: 4, mitosisHitCounter: 0, detonateRadius: 90 };
    case "titan": return { shockwaveDamage: 8, ironcladShieldHp: 12 };
    case "volt": return { arcDamage: 6, arcRange: 220, overchargeNodes: 3 };
    case "phantom": return { blinkDamage: 10, phaseDuration: 1.2 };
    case "vortex": return { wellRadius: 85, wellDamage: 3, wellTicks: 0, repulseDamage: 8, repulseRadius: 140, wallSlamDamage: 10, wallSlamHits: 0 };
    case "reaper": return { slashDamage: 6, slashRadius: 121, slashHits: 0, executeMissingRatio: 0.36, executeHits: 0 };
    case "prism": return { beamDamage: 9, beamWidth: 5, beamHits: 0, splitDamage: 5 };
    case "chrono": return { dilationDamage: 2, dilationTicks: 0, rewindUses: 0 };
    case "orbit": return { bladeCount: 2, bladeDamage: 3, bladeHits: 0, magPullStrength: 420, bladeSpinBoostTimer: 0 };
    case "echo": return { trailDamage: 3, trailHits: 0, dashDamage: 7 };
    case "fury": return { slamDamage: 11, boilDamage: 6 };
    case "vector": return { ricochetDamage: 5, ricochetBounces: 3, recoilDamage: 6 };
    case "pyre": return { emberPatchCount: 4, emberRadius: 26, emberBurnTicks: 0, flareDamage: 6, flareRadius: 65 };
    default: return {};
  }
}

export function upgradeAbilityStats(state, ball, changes, label) {
  if (!ball?.abilityStats) return false;
  let upgraded = false;
  for (const change of changes) {
    const current = Number(ball.abilityStats[change.key] || 0);
    const next = Math.min(change.cap, current + change.amount);
    if (next > current) {
      ball.abilityStats[change.key] = Number(next.toFixed(3));
      upgraded = true;
    }
  }
  if (!upgraded || !state?.floatingTexts) return upgraded;
  if (state.floatingTexts.length >= 25) state.floatingTexts.splice(0, 1);
  const life = 0.82;
  state.floatingTexts.push({
    x: ball.x, y: ball.y - ball.radius - 12,
    text: "↑ " + label, color: "#C9974A", size: 13,
    life, maxLife: life, vx: (Math.random() - 0.5) * 14,
    vy: -28 - Math.random() * 8,
    curve: (Math.random() - 0.5) * 24,
    curvePhase: Math.random() * Math.PI * 2
  });
  queueFighterAudio(state, "upgrade");
  return true;
}

function clampPointToArena(x, y, radius, bounds) {
  return {
    x: Math.max(bounds.left + radius, Math.min(bounds.right - radius, x)),
    y: Math.max(bounds.top + radius, Math.min(bounds.bottom - radius, y))
  };
}

function updateWinner(state) {
  const [one, two] = state.balls;
  if (one.hp <= 0 && two.hp <= 0) state.winner = "DRAW";
  else if (one.hp <= 0) state.winner = one.id === 1 ? "PLAYER 02 WINS" : "PLAYER 01 WINS";
  else if (two.hp <= 0) state.winner = two.id === 1 ? "PLAYER 02 WINS" : "PLAYER 01 WINS";
}

export function updateCombatWinner(state) {
  updateWinner(state);
}

function queueHpEvent(state, target, amount, type) {
  if (!(amount > 0)) return;
  if (!Array.isArray(state.hpEvents)) state.hpEvents = [];
  if (state.hpEvents.length >= 24) state.hpEvents.splice(0, 1);
  state.hpEvents.push({ targetId: target.id, amount, type });
}

function queueShieldText(state, target, amount, sign = "-") {
  if (!(amount > 0) || !Array.isArray(state.floatingTexts)) return;
  if (state.floatingTexts.length >= 25) state.floatingTexts.splice(0, 1);
  const size = amount >= 10 ? 22 : 18;
  state.floatingTexts.push({
    x: target.x,
    y: target.y - target.radius - (sign === "+" ? 8 : 24),
    text: sign + Math.ceil(amount),
    color: "#C9974A",
    size,
    life: 0.72,
    maxLife: 0.72
  });
}

export function applyDamage(state, attacker, target, rawDamage, damageType = "ability") {
  if (state.winner || target.hp <= 0 || rawDamage <= 0) return 0;
  if (target.status.phaseTimer > 0 && damageType !== "shield") {
    if (target.archetypeId === "phantom") {
      upgradeAbilityStats(state, target, [
        { key: "phaseDuration", amount: 0.15, cap: 2.25 }
      ], "+0.15s PHASE");
    }
    return 0;
  }

  // The match-level multiplier affects all damage paths, including abilities that
  // apply damage directly instead of going through the physics contact helper.
  let remainingDamage = rawDamage * (state.damageMultiplier || 1);

  // Titan's absorb shield is consumed before damage reaches health.
  if (target.status.shieldTimer > 0 && target.status.shieldHp > 0) {
    const absorbed = Math.min(target.status.shieldHp, remainingDamage);
    target.status.shieldHp -= absorbed;
    remainingDamage -= absorbed;
    if (absorbed > 0) {
      queueHpEvent(state, target, absorbed, "shield");
      queueShieldText(state, target, absorbed);
    }
  }

  // Vanguard's Fortify reduces any damage that gets through by half.
  if (target.status.armorTimer > 0) {
    remainingDamage *= 0.5;
  }

  const appliedDamage = Math.min(target.hp, remainingDamage);
  target.hp = Math.max(0, Number((target.hp - appliedDamage).toFixed(2)));
  if (appliedDamage > 0) {
    if (attacker?.stats) attacker.stats.damageDealt += appliedDamage;
    queueHpEvent(state, target, appliedDamage, damageType);
  }
  return appliedDamage;
}

export function healBall(ball, amount) {
  ball.hp = Math.min(ball.maxHp, Number((ball.hp + amount).toFixed(2)));
}

export function applySlow(target, multiplier, duration) {
  target.status.slowEffects.push({ multiplier, remaining: duration });
  target.status.speedMultiplier = Math.min(
    1,
    ...target.status.slowEffects.map((effect) => effect.multiplier)
  );
}

function updateSlowEffects(ball, dt) {
  let speedMultiplier = 1;
  for (let index = ball.status.slowEffects.length - 1; index >= 0; index -= 1) {
    const effect = ball.status.slowEffects[index];
    effect.remaining = Math.max(0, effect.remaining - dt);
    if (effect.remaining <= 0) ball.status.slowEffects.splice(index, 1);
    else speedMultiplier = Math.min(speedMultiplier, effect.multiplier);
  }
  ball.status.speedMultiplier = speedMultiplier;
}

function beginDash({ ball, opponent }, abilityState) {
  const dx = opponent.x - ball.x;
  const dy = opponent.y - ball.y;
  const distance = Math.hypot(dx, dy);
  const directionX = distance > 0.0001 ? dx / distance : 1;
  const directionY = distance > 0.0001 ? dy / distance : 0;
  const speed = ball.baseSpeed * DASH_SPEED_MULTIPLIER * ball.status.speedMultiplier;

  ball.vx = directionX * speed;
  ball.vy = directionY * speed;
  abilityState.phase = "dash";
  abilityState.phaseTimer = DASH_DURATION;
  abilityState.dashHit = false;
  ball.status.telegraphTimer = 0;
  ball.status.dashTimer = DASH_DURATION;
}

function updateDash(context, abilityState, dt) {
  const { ball, opponent } = context;

  if (abilityState.phase === "telegraph") {
    abilityState.phaseTimer = Math.max(0, abilityState.phaseTimer - dt);
    if (abilityState.phaseTimer < 1e-9) abilityState.phaseTimer = 0;
    ball.status.telegraphTimer = abilityState.phaseTimer;
    if (abilityState.phaseTimer === 0) beginDash(context, abilityState);
  } else if (abilityState.phase === "dash") {
    abilityState.phaseTimer = Math.max(0, abilityState.phaseTimer - dt);
    if (abilityState.phaseTimer < 1e-9) abilityState.phaseTimer = 0;
    ball.status.dashTimer = abilityState.phaseTimer;
    if (abilityState.phaseTimer === 0) {
      abilityState.phase = "idle";
      ball.status.dashTimer = 0;
    }
  }
}

function dashOnHit({ ball, opponent, state }, abilityState) {
  if (abilityState.phase !== "dash" || abilityState.dashHit) return null;
  abilityState.dashHit = true;
  const damage = ball.abilityStats.dashDamage;
  if (opponent.status.phaseTimer <= 0) {
    upgradeAbilityStats(state, ball, [{ key: "dashDamage", amount: 2, cap: 36 }], "+2 DMG");
  }
  return damage;
}

function castFortify({ ball }) {
  ball.status.armorTimer = FORTIFY_DURATION;
  ball.status.armorReflectCooldown = 0;
}

function castFrostNova({ ball }, abilityState) {
  abilityState.effect = {
    type: "nova", elapsed: 0, duration: NOVA_DURATION,
    radius: 0, maxRadius: ball.abilityStats.novaRadius, hit: false
  };
}

function updateFrostNova(context, abilityState, dt) {
  const { ball, opponent, state } = context;
  const effect = abilityState.effect;
  if (!effect) return;
  const previousRadius = effect.radius;
  effect.elapsed = Math.min(effect.duration, effect.elapsed + dt);
  effect.radius = effect.maxRadius * (effect.elapsed / effect.duration);
  const dx = opponent.x - ball.x;
  const dy = opponent.y - ball.y;
  const distanceSquared = dx * dx + dy * dy;
  const outerReach = effect.radius + opponent.radius;
  const innerReach = Math.max(0, previousRadius - opponent.radius);
  const waveReachedOpponent =
    distanceSquared <= outerReach * outerReach &&
    distanceSquared >= innerReach * innerReach;
  if (!effect.hit && waveReachedOpponent) {
    effect.hit = true;
    applyDamage(state, ball, opponent, NOVA_DAMAGE);
    if (opponent.status.phaseTimer <= 0) {
      applySlow(opponent, NOVA_SLOW_MULTIPLIER, NOVA_SLOW_DURATION);
      upgradeAbilityStats(state, ball, [{ key: "novaRadius", amount: 12, cap: 235 }], "+12px");
    }
    updateWinner(state);
  }
  if (effect.elapsed >= effect.duration) abilityState.effect = null;
}

function castIceShard({ ball, opponent, state }) {
  const room = MAX_ACTIVE_PROJECTILES - state.projectiles.length;
  const shardCount = Math.min(ball.abilityStats.shardCount, room);
  if (shardCount <= 0) return;

  const dx = opponent.x - ball.x;
  const dy = opponent.y - ball.y;
  const baseAngle = Math.atan2(dy, dx);
  const launchDistance = ball.radius + SHARD_RADIUS + 3;
  const fanStep = 0.11;

  for (let index = 0; index < shardCount; index += 1) {
    const angle = baseAngle + (index - (shardCount - 1) / 2) * fanStep;
    const directionX = Math.cos(angle);
    const directionY = Math.sin(angle);
    state.projectiles.push({
      id: state.nextProjectileId++,
      type: "shard",
      ownerId: ball.id,
      x: ball.x + directionX * launchDistance,
      y: ball.y + directionY * launchDistance,
      vx: directionX * SHARD_SPEED,
      vy: directionY * SHARD_SPEED,
      radius: SHARD_RADIUS,
      color: "#91A9BE",
      outline: "#B5C6D5",
      damage: SHARD_DAMAGE,
      slowMultiplier: SHARD_SLOW_MULTIPLIER,
      slowDuration: SHARD_SLOW_DURATION
    });
  }
}

function castSiphonOrb({ ball, opponent, state }) {
  if (state.projectiles.length >= MAX_ACTIVE_PROJECTILES) return;
  const dx = opponent.x - ball.x;
  const dy = opponent.y - ball.y;
  const distance = Math.hypot(dx, dy);
  const directionX = distance > 0.0001 ? dx / distance : 1;
  const directionY = distance > 0.0001 ? dy / distance : 0;
  const stats = ball.abilityStats;
  state.projectiles.push({
    id: state.nextProjectileId++,
    type: "siphon",
    ownerId: ball.id,
    x: ball.x + directionX * (ball.radius + LEECH_ORB_RADIUS + 4),
    y: ball.y + directionY * (ball.radius + LEECH_ORB_RADIUS + 4),
    vx: directionX * LEECH_ORB_SPEED,
    vy: directionY * LEECH_ORB_SPEED,
    speed: LEECH_ORB_SPEED,
    turnRate: 2.2,
    lifetime: LEECH_ORB_LIFETIME,
    radius: LEECH_ORB_RADIUS,
    color: "#A87896",
    outline: "#C59DB4",
    damage: stats.siphonDamage,
    heal: stats.siphonHeal
  });
}

function castDrainTether({ ball, opponent }) {
  ball.status.tether = {
    targetId: opponent.id,
    remaining: TETHER_DURATION,
    tickTimer: TETHER_TICK
  };
}

function updateDrainTether(context, abilityState, dt) {
  const { ball, opponent, state } = context;
  const tether = ball.status.tether;
  if (!tether) return;
  const dx = opponent.x - ball.x;
  const dy = opponent.y - ball.y;
  if (dx * dx + dy * dy > TETHER_BREAK_RANGE * TETHER_BREAK_RANGE ||
      tether.targetId !== opponent.id) {
    ball.status.tether = null;
    return;
  }
  tether.remaining = Math.max(0, tether.remaining - dt);
  if (tether.remaining < 1e-9) tether.remaining = 0;
  tether.tickTimer -= dt;
  while (tether.tickTimer <= 1e-9 && !state.winner) {
    const dealt = applyDamage(state, ball, opponent, ball.abilityStats.tetherDamage);
    healBall(ball, ball.abilityStats.tetherHeal);
    if (dealt > 0) {
      queueFighterAudio(state, "drain-tick");
      ball.abilityStats.tetherTicks += 1;
      const changes = [];
      const labels = [];
      if (ball.abilityStats.tetherTicks % 3 === 0) {
        changes.push({ key: "tetherDamage", amount: 1, cap: 6 });
        labels.push("+1 TICK DMG");
      }
      if (ball.abilityStats.tetherTicks % 6 === 0) {
        changes.push({ key: "tetherHeal", amount: 1, cap: 4 });
        labels.push("+1 TICK HEAL");
      }
      if (changes.length) upgradeAbilityStats(state, ball, changes, labels.join(" / "));
    }
    updateWinner(state);
    tether.tickTimer += TETHER_TICK;
  }
  if (tether.remaining <= 0 || state.winner) ball.status.tether = null;
}

function countOwnedClones(state, ownerId) {
  let count = 0;
  for (const clone of state.clones) if (clone.ownerId === ownerId) count += 1;
  return count;
}

function castMitosis({ ball, state }) {
  const stats = ball.abilityStats;
  const available = Math.max(0, stats.mitosisCloneCap - countOwnedClones(state, ball.id));
  const count = Math.min(stats.mitosisSpawnCount, available);
  const towardCenter = Math.atan2(
    state.height / 2 - ball.y,
    state.width / 2 - ball.x
  );
  const offset = ball.radius + CLONE_RADIUS + 4;

  for (let index = 0; index < count; index += 1) {
    const angle = towardCenter + (index - (count - 1) / 2) * 0.55;
    const x = Math.max(
      CLONE_RADIUS,
      Math.min(state.width - CLONE_RADIUS, ball.x + Math.cos(angle) * offset)
    );
    const y = Math.max(
      CLONE_RADIUS,
      Math.min(state.height - CLONE_RADIUS, ball.y + Math.sin(angle) * offset)
    );
    const launchAngle = angle + (index - (count - 1) / 2) * 0.35;
    state.clones.push({
      id: state.nextCloneId++,
      ownerId: ball.id,
      x,
      y,
      vx: Math.cos(launchAngle) * CLONE_SPEED,
      vy: Math.sin(launchAngle) * CLONE_SPEED,
      radius: CLONE_RADIUS,
      hp: CLONE_HP,
      lifeRemaining: 8,
      primed: false,
      primeTimer: 0,
      color: "#C9974A",
      outline: "#E0B977"
    });
  }
}

function castDetonate({ ball, state }) {
  let ownedCount = 0;
  for (let index = state.clones.length - 1; index >= 0; index -= 1) {
    const clone = state.clones[index];
    if (clone.ownerId !== ball.id || clone.primed) continue;
    clone.primed = true;
    clone.primeTimer = DETONATE_PRIME_DURATION;
    ownedCount += 1;
  }

  if (ownedCount === 0) {
    ball.status.speedBoostTimer = 1.5;
    ball.status.speedBoostMultiplier = 1.5;
  }
}

function castTitanShockwave({ ball }, abilityState) {
  abilityState.effect = {
    type: "titan-shockwave", elapsed: 0,
    duration: TITAN_SHOCKWAVE_DURATION, radius: 0,
    maxRadius: TITAN_SHOCKWAVE_RADIUS, magnitude: 1, hit: false
  };
}

function updateTitanShockwave(context, abilityState, dt) {
  const { ball, opponent, state } = context;
  const effect = abilityState.effect;
  if (!effect) return;
  const previousRadius = effect.radius;
  effect.elapsed = Math.min(effect.duration, effect.elapsed + dt);
  effect.radius = effect.maxRadius * (effect.elapsed / effect.duration);
  const dx = opponent.x - ball.x;
  const dy = opponent.y - ball.y;
  const distanceSquared = dx * dx + dy * dy;
  const outerReach = effect.radius + opponent.radius;
  const innerReach = Math.max(0, previousRadius - opponent.radius);
  const waveReachedOpponent =
    distanceSquared <= outerReach * outerReach &&
    distanceSquared >= innerReach * innerReach;
  if (!effect.hit && waveReachedOpponent) {
    effect.hit = true;
    applyDamage(state, ball, opponent, ball.abilityStats.shockwaveDamage);
    if (opponent.status.phaseTimer <= 0) {
      upgradeAbilityStats(state, ball, [{ key: "shockwaveDamage", amount: 2, cap: 26 }], "+2 DMG");
      const distance = Math.sqrt(distanceSquared);
      const nx = distance > 0.0001 ? dx / distance : 1;
      const ny = distance > 0.0001 ? dy / distance : 0;
      opponent.vx = nx * TITAN_KNOCKBACK_SPEED;
      opponent.vy = ny * TITAN_KNOCKBACK_SPEED;
      opponent.status.knockbackTimer = TITAN_KNOCKBACK_DURATION;
      opponent.status.knockbackSpeed = TITAN_KNOCKBACK_SPEED;
    }
    updateWinner(state);
  }
  if (effect.elapsed >= effect.duration) abilityState.effect = null;
}

function castVoltArc({ ball, opponent, state }) {
  addCombatEffect(state, {
    type: "volt-arc", x: ball.x, y: ball.y,
    targetX: opponent.x, targetY: opponent.y,
    elapsed: 0, duration: 0.15, color: "#C4A455"
  });
  applyDamage(state, ball, opponent, ball.abilityStats.arcDamage);
  if (opponent.status.phaseTimer <= 0) {
    upgradeAbilityStats(state, ball, [
      { key: "arcDamage", amount: 2, cap: 22 },
      { key: "arcRange", amount: 10, cap: 300 }
    ], "+2 DMG / +10px");
  }
  updateWinner(state);
}

function castVoltOvercharge({ ball, state }) {
  ball.status.speedBoostTimer = VOLT_OVERCHARGE_DURATION;
  ball.status.speedBoostMultiplier = 1.6;
  const count = ball.abilityStats.overchargeNodes;
  const speed = Math.hypot(ball.vx, ball.vy) || 1;
  const ux = ball.vx / speed;
  const uy = ball.vy / speed;
  const offset = ball.radius + 14;
  for (let i = 0; i < count && state.staticNodes.length < MAX_STATIC_NODES; i += 1) {
    const distance = offset + i * 27;
    const point = clampPointToArena(ball.x - ux * distance, ball.y - uy * distance, 5, state.arenaBounds);
    state.staticNodes.push({
      ownerId: ball.id, x: point.x, y: point.y, radius: 5,
      lifeRemaining: VOLT_STATIC_DURATION, damage: 4, color: "#C4A455"
    });
  }
}

function castPhantomBlink({ ball }, abilityState) {
  abilityState.phase = "fade";
  abilityState.phaseTimer = PHANTOM_BLINK_FADE;
  abilityState.hit = false;
  ball.status.blinkFadeTimer = PHANTOM_BLINK_FADE;
  ball.status.phantomLungeTimer = 0;
}

function updatePhantomBlink({ ball, opponent, state }, abilityState, dt) {
  if (abilityState.phase === "fade") {
    abilityState.phaseTimer = Math.max(0, abilityState.phaseTimer - dt);
    ball.status.blinkFadeTimer = abilityState.phaseTimer;
    if (abilityState.phaseTimer <= 0) {
      const dx = ball.x - opponent.x;
      const dy = ball.y - opponent.y;
      const distance = Math.hypot(dx, dy) || 1;
      const point = clampPointToArena(
        opponent.x + dx / distance * PHANTOM_BLINK_DISTANCE,
        opponent.y + dy / distance * PHANTOM_BLINK_DISTANCE,
        ball.radius, state.arenaBounds
      );
      ball.x = point.x;
      ball.y = point.y;
      const aimX = opponent.x - ball.x;
      const aimY = opponent.y - ball.y;
      const aimDistance = Math.hypot(aimX, aimY) || 1;
      const speed = ball.baseSpeed * 2.1;
      ball.vx = aimX / aimDistance * speed;
      ball.vy = aimY / aimDistance * speed;
      abilityState.phase = "lunge";
      abilityState.phaseTimer = PHANTOM_LUNGE_DURATION;
      ball.status.phantomLungeTimer = PHANTOM_LUNGE_DURATION;
      addCombatEffect(state, {
        type: "phantom-afterimage", x: point.x, y: point.y,
        radius: ball.radius, elapsed: 0, duration: 0.38, color: "#6E6B9E"
      });
    }
  } else if (abilityState.phase === "lunge") {
    abilityState.phaseTimer = Math.max(0, abilityState.phaseTimer - dt);
    ball.status.phantomLungeTimer = abilityState.phaseTimer;
    if (abilityState.phaseTimer <= 0) abilityState.phase = "idle";
  }
}

function phantomBlinkHit({ ball, opponent, state }, abilityState) {
  if (abilityState.phase !== "lunge" || abilityState.hit) return null;
  abilityState.hit = true;
  const damage = ball.abilityStats.blinkDamage;
  if (opponent.status.phaseTimer <= 0) {
    upgradeAbilityStats(state, ball, [{ key: "blinkDamage", amount: 2, cap: 30 }], "+2 DMG");
  }
  return damage;
}

function castPhantomPhase({ ball, state }) {
  const duration = ball.abilityStats.phaseDuration;
  ball.status.phaseTimer = duration;
  addCombatEffect(state, {
    type: "phantom-afterimage", x: ball.x, y: ball.y,
    radius: ball.radius, elapsed: 0, duration: 0.55, color: "#6E6B9E"
  });
}

function updatePhantomPhase({ ball }, abilityState) {
  abilityState.effect = ball.status.phaseTimer > 0 ? { remaining: ball.status.phaseTimer } : null;
}

function castGravityWell({ ball, opponent, state }, abilityState) {
  if (state.gravityWells.length >= MAX_GRAVITY_WELLS) state.gravityWells.splice(0, 1);
  const radius = ball.abilityStats.wellRadius;
  const point = clampPointToArena(opponent.x, opponent.y, radius, state.arenaBounds);
  ball.status.gravityWellTimer = VORTEX_WELL_DURATION;
  state.gravityWells.push({
    ownerId: ball.id, x: point.x, y: point.y, radius,
    remaining: VORTEX_WELL_DURATION, tickTimer: 0.35,
    damage: ball.abilityStats.wellDamage, color: "#4E8A87"
  });
  abilityState.effect = { remaining: VORTEX_WELL_DURATION };
}

function updateGravityWellAbility(context, abilityState, dt) {
  if (!abilityState.effect) return;
  abilityState.effect.remaining = Math.max(0, abilityState.effect.remaining - dt);
  if (abilityState.effect.remaining <= 0) abilityState.effect = null;
}

function castVortexRepulse({ ball, opponent, state }) {
  const radius = ball.abilityStats.repulseRadius;
  const dx = opponent.x - ball.x;
  const dy = opponent.y - ball.y;
  const distance = Math.hypot(dx, dy) || 1;
  if (distance <= radius + opponent.radius) {
    applyDamage(state, ball, opponent, ball.abilityStats.repulseDamage);
    if (opponent.status.phaseTimer <= 0) {
      upgradeAbilityStats(state, ball, [
        { key: "repulseDamage", amount: 2, cap: 20 },
        { key: "repulseRadius", amount: 10, cap: 210 }
      ], "+2 DMG / +10px");
      opponent.vx = dx / distance * 440;
      opponent.vy = dy / distance * 440;
      opponent.status.knockbackTimer = 0.32;
      opponent.status.knockbackSpeed = 440;
      opponent.status.repulseSlamTimer = 0.65;
      opponent.status.repulseSlamOwnerId = ball.id;
    }
  }
  for (let i = 0; i < state.projectiles.length; i += 1) {
    const item = state.projectiles[i];
    if (item.ownerId === ball.id) continue;
    const px = item.x - ball.x, py = item.y - ball.y;
    if (px * px + py * py > radius * radius) continue;
    item.vx = -item.vx * 1.35; item.vy = -item.vy * 1.35; if (Number.isFinite(item.speed)) item.speed *= 1.35; item.ownerId = ball.id; item.color = "#4E8A87";
    upgradeAbilityStats(state, ball, [
      { key: "repulseDamage", amount: 2, cap: 20 },
      { key: "repulseRadius", amount: 10, cap: 210 }
    ], "+2 DMG / +10px");
  }
  for (let i = 0; i < state.clones.length; i += 1) {
    const item = state.clones[i];
    if (item.ownerId === ball.id) continue;
    const px = item.x - ball.x, py = item.y - ball.y;
    if (px * px + py * py > radius * radius) continue;
    item.vx = -item.vx; item.vy = -item.vy; item.ownerId = ball.id;
    item.color = "#4E8A87"; item.primed = false; item.primeTimer = 0;
    upgradeAbilityStats(state, ball, [
      { key: "repulseDamage", amount: 2, cap: 20 },
      { key: "repulseRadius", amount: 10, cap: 210 }
    ], "+2 DMG / +10px");
  }
  addCombatEffect(state, {
    type: "vortex-repulse", x: ball.x, y: ball.y,
    radius, elapsed: 0, duration: 0.32, color: "#4E8A87"
  });
  updateWinner(state);
}

function castIronclad({ ball, state }) {
  const bonus = Math.min(
    TITAN_IRONCLAD_RADIUS_STEP,
    TITAN_IRONCLAD_MAX_RADIUS_BONUS - ball.status.radiusBonus
  );
  if (bonus > 0) {
    ball.status.radiusBonus += bonus;
    ball.radius = ball.baseRadius + ball.status.radiusBonus;
  }
  ball.status.contactDamageBonus = Math.min(6, ball.status.contactDamageBonus + 1);
  const previousShieldHp = ball.status.shieldTimer > 0 ? ball.status.shieldHp : 0;
  ball.status.shieldHp = ball.abilityStats.ironcladShieldHp;
  ball.status.shieldTimer = TITAN_SHIELD_DURATION;
  const shieldGain = Math.max(0, ball.status.shieldHp - previousShieldHp);
  if (shieldGain > 0) {
    queueHpEvent(state, ball, shieldGain, "shieldGain");
    queueShieldText(state, ball, shieldGain, "+");
  }
  upgradeAbilityStats(state, ball, [{ key: "ironcladShieldHp", amount: 3, cap: 30 }], "+3 SHIELD HP");
}


// --- Reaper, Fury, Vector and Pyre ----------------------------------------

function queueFighterAudio(state, type, detail = {}) {
  if (!Array.isArray(state.audioEvents)) state.audioEvents = [];
  if (state.audioEvents.length >= 24) state.audioEvents.splice(0, 1);
  state.audioEvents.push({ type, id: state.nextAudioEventId++, ...detail });
}

function angleDifference(a, b) {
  return ((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
}

function addBleedStack(target, ownerId) {
  if (!Array.isArray(target.status.bleedStacks)) target.status.bleedStacks = [];
  if (target.status.bleedStacks.length >= 5) target.status.bleedStacks.shift();
  target.status.bleedStacks.push({ ownerId, remaining: 2.1, ticksRemaining: 3, tickTimer: 0.7 });
}

function updateBleedStacks(ball, state, dt) {
  const stacks = ball.status.bleedStacks;
  if (!Array.isArray(stacks) || stacks.length === 0) return;
  for (let index = stacks.length - 1; index >= 0; index -= 1) {
    const stack = stacks[index];
    const owner = state.balls.find((fighter) => fighter.id === stack.ownerId) || null;
    stack.tickTimer -= dt;
    while (stack.tickTimer <= 1e-9 && stack.ticksRemaining > 0 && !state.winner) {
      const dealt = applyDamage(state, owner, ball, 1, "bleed");
      if (dealt > 0) {
        queueFighterAudio(state, "bleed-tick");
        if (owner?.archetypeId === "reaper") {
          owner.abilityStats.slashHits += 1;
          if (owner.abilityStats.slashHits % 2 === 0) upgradeAbilityStats(state, owner, [{ key: "slashDamage", amount: 1, cap: 18 }], "+1 SLASH DMG");
        }
      }
      stack.ticksRemaining -= 1;
      stack.tickTimer += 0.7;
      updateWinner(state);
    }
    stack.remaining = Math.max(0, stack.remaining - dt);
    if (stack.remaining <= 0) stacks.splice(index, 1);
  }
}

function castScytheSlash({ ball, opponent }, abilityState) {
  abilityState.effect = {
    type: "reaper-slash", elapsed: 0, duration: 0.34,
    radius: ball.abilityStats.slashRadius,
    angle: Math.atan2(opponent.y - ball.y, opponent.x - ball.x), hit: false
  };
}

function updateScytheSlash({ ball, opponent, state }, abilityState, dt) {
  const effect = abilityState.effect;
  if (!effect) return;
  effect.elapsed = Math.min(effect.duration, effect.elapsed + dt);
  const progress = effect.elapsed / effect.duration;
  const aim = Math.atan2(opponent.y - ball.y, opponent.x - ball.x);
  effect.angle += angleDifference(aim, effect.angle) * Math.min(1, dt * 9);
  const dx = opponent.x - ball.x, dy = opponent.y - ball.y;
  const distance = Math.hypot(dx, dy);
  const facing = Math.abs(angleDifference(Math.atan2(dy, dx), effect.angle));
  effect.radius = ball.abilityStats.slashRadius;
  if (!effect.hit && progress >= 0.08 && distance <= effect.radius + opponent.radius &&
      distance >= ball.radius * 0.35 && facing <= 1.265) {
    effect.hit = true;
    if (opponent.status.phaseTimer <= 0 && opponent.hp > 0) {
      applyDamage(state, ball, opponent, ball.abilityStats.slashDamage);
      addBleedStack(opponent, ball.id);
      ball.abilityStats.slashHits += 1;
      if (ball.abilityStats.slashHits % 2 === 0) {
        upgradeAbilityStats(state, ball, [
          { key: "slashDamage", amount: 2, cap: 15 },
          { key: "slashRadius", amount: 8, cap: 145 }
        ], "+2 DMG / +8px");
      }
      updateWinner(state);
    }
  }
  if (effect.elapsed >= effect.duration) abilityState.effect = null;
}

function castExecute({ ball }, abilityState) {
  abilityState.phase = "execute-telegraph"; abilityState.phaseTimer = 0.15; abilityState.executeHit = false;
}
function updateExecute({ ball, opponent, state }, abilityState, dt) {
  if (abilityState.phase !== "execute" && abilityState.phase !== "execute-telegraph") return;
  abilityState.phaseTimer = Math.max(0, abilityState.phaseTimer - dt);
  if (abilityState.phase === "execute-telegraph") {
    if (abilityState.phaseTimer <= 0) {
      const dx = opponent.x - ball.x, dy = opponent.y - ball.y, distance = Math.hypot(dx, dy) || 1;
      ball.vx = dx / distance * ball.baseSpeed * 3.05; ball.vy = dy / distance * ball.baseSpeed * 3.05;
      ball.status.surgeTimer = 0.3; ball.status.surgeMultiplier = 3.05;
      abilityState.phase = "execute"; abilityState.phaseTimer = 0.3;
    }
    return;
  }
  const dx = opponent.x - ball.x, dy = opponent.y - ball.y, reach = ball.radius + opponent.radius + 16;
  const instantExecute = opponent.hp > 0 && opponent.hp / opponent.maxHp < 0.18;
  if (!abilityState.executeHit && dx * dx + dy * dy <= reach * reach &&
      (opponent.status.phaseTimer <= 0 || instantExecute) && opponent.hp > 0) {
    abilityState.executeHit = true;
    if (instantExecute) opponent.status.phaseTimer = 0;
    const stacks = opponent.status.bleedStacks?.length || 0;
    const shieldBuffer = opponent.status.shieldTimer > 0 ? opponent.status.shieldHp : 0;
    const rawDamage = instantExecute
      ? (opponent.hp + shieldBuffer) * (opponent.status.armorTimer > 0 ? 2.2 : 1.1)
      : 9 + Math.max(0, opponent.maxHp - opponent.hp) * ball.abilityStats.executeMissingRatio + stacks * 2;
    const dealt = applyDamage(state, ball, opponent, rawDamage);
    if (dealt > 0) {
      ball.abilityStats.executeHits += 1;
      if (ball.abilityStats.executeHits % 2 === 0) upgradeAbilityStats(state, ball, [{ key: "executeMissingRatio", amount: 0.035, cap: 0.55 }], "+3.5% EXEC");
      if (opponent.hp <= 0) {
        state.impactFrameCount = Math.max(state.impactFrameCount || 0, 3);
        state.impactX = opponent.x; state.impactY = opponent.y;
        state.hitStopTimer = Math.max(state.hitStopTimer || 0, 0.085);
        queueFighterAudio(state, "reaper-execute");
      }
    }
    if (stacks) opponent.status.bleedStacks.length = 0;
    updateWinner(state); abilityState.phase = "idle"; ball.status.surgeTimer = 0;
  } else if (abilityState.phaseTimer <= 0) { abilityState.phase = "idle"; ball.status.surgeTimer = 0; }
}
function castRecklessSlam({ ball, opponent, state }, abilityState) {
  const cost = Math.min(4, Math.max(0, ball.hp - 1));
  if (cost > 0) {
    ball.hp = Math.max(1, Number((ball.hp - cost).toFixed(2)));
    queueHpEvent(state, ball, cost, "self-cost");
  }
  const dx = opponent.x - ball.x, dy = opponent.y - ball.y;
  const distance = Math.hypot(dx, dy) || 1;
  ball.vx = dx / distance * ball.baseSpeed * 1.85;
  ball.vy = dy / distance * ball.baseSpeed * 1.85;
  ball.status.surgeTimer = 0.55;
  ball.status.surgeMultiplier = 1.85;
  abilityState.phase = "slam";
  abilityState.phaseTimer = 0.55;
  abilityState.slamHit = false;
}

function updateRecklessSlam({ ball, opponent, state }, abilityState, dt) {
  if (abilityState.phase !== "slam") return;
  abilityState.phaseTimer = Math.max(0, abilityState.phaseTimer - dt);
  const dx = opponent.x - ball.x, dy = opponent.y - ball.y;
  const reach = ball.radius + opponent.radius + 8;
  if (!abilityState.slamHit && dx * dx + dy * dy <= reach * reach &&
      opponent.status.phaseTimer <= 0 && opponent.hp > 0) {
    abilityState.slamHit = true;
    applyDamage(state, ball, opponent, ball.abilityStats.slamDamage);
    const distance = Math.hypot(dx, dy) || 1;
    opponent.vx = dx / distance * 500;
    opponent.vy = dy / distance * 500;
    opponent.status.knockbackTimer = 0.34;
    opponent.status.knockbackSpeed = 500;
    upgradeAbilityStats(state, ball, [{ key: "slamDamage", amount: 2, cap: 29 }], "+2 SLAM DMG");
    updateWinner(state);
    abilityState.phase = "idle";
    ball.status.surgeTimer = 0;
  } else if (abilityState.phaseTimer <= 0) {
    abilityState.phase = "idle";
    ball.status.surgeTimer = 0;
  }
}

function castBloodBoil({ ball }, abilityState) {
  ball.status.furyContactDamageBonus = 3;
  ball.status.furyContactBoostTimer = 2.5;
  abilityState.effect = {
    type: "fury-boil", elapsed: 0, duration: 0.32,
    radius: 0, maxRadius: 115, hit: false
  };
}

function updateBloodBoil({ ball, opponent, state }, abilityState, dt) {
  const effect = abilityState.effect;
  if (!effect) return;
  const previousRadius = effect.radius;
  effect.elapsed = Math.min(effect.duration, effect.elapsed + dt);
  effect.radius = effect.maxRadius * (effect.elapsed / effect.duration);
  const dx = opponent.x - ball.x, dy = opponent.y - ball.y;
  const distanceSquared = dx * dx + dy * dy;
  const outer = effect.radius + opponent.radius;
  const inner = Math.max(0, previousRadius - opponent.radius);
  if (!effect.hit && distanceSquared <= outer * outer && distanceSquared >= inner * inner) {
    effect.hit = true;
    if (opponent.status.phaseTimer <= 0 && opponent.hp > 0) {
      const multiplier = 1 + Math.max(0, 1 - ball.hp / ball.maxHp);
      applyDamage(state, ball, opponent, ball.abilityStats.boilDamage * multiplier);
      upgradeAbilityStats(state, ball, [{ key: "boilDamage", amount: 2, cap: 18 }], "+2 BOIL DMG");
      updateWinner(state);
    }
  }
  if (effect.elapsed >= effect.duration) abilityState.effect = null;
}

function castRicochetBolt({ ball, opponent, state }) {
  if (state.projectiles.length >= MAX_ACTIVE_PROJECTILES ||
      state.projectiles.filter((projectile) => projectile.type === "ricochet").length >= 8) return;
  const dx = opponent.x - ball.x, dy = opponent.y - ball.y;
  const distance = Math.hypot(dx, dy) || 1;
  const ux = dx / distance, uy = dy / distance, radius = 7;
  const launch = ball.radius + radius + 4;
  state.projectiles.push({
    id: state.nextProjectileId++, type: "ricochet", ownerId: ball.id,
    x: ball.x + ux * launch, y: ball.y + uy * launch,
    vx: ux * 500, vy: uy * 500, radius, lifetime: 5.5,
    damage: ball.abilityStats.ricochetDamage,
    baseDamage: ball.abilityStats.ricochetDamage,
    bounces: 0, maxBounces: ball.abilityStats.ricochetBounces,
    trail: [], color: "#4F7D8C", outline: "#91AEB7"
  });
}

function castRecoilDash({ ball, opponent, state }) {
  if (state.projectiles.length >= MAX_ACTIVE_PROJECTILES) return;
  const dx = opponent.x - ball.x, dy = opponent.y - ball.y;
  const distance = Math.hypot(dx, dy) || 1;
  const ux = dx / distance, uy = dy / distance, radius = 6;
  const launch = ball.radius + radius + 4;
  state.projectiles.push({
    id: state.nextProjectileId++, type: "vector-recoil", ownerId: ball.id,
    x: ball.x + ux * launch, y: ball.y + uy * launch,
    vx: ux * 560, vy: uy * 560, radius, lifetime: 2.2,
    damage: ball.abilityStats.recoilDamage,
    color: "#4F7D8C", outline: "#91AEB7"
  });
  ball.vx = -ux * ball.baseSpeed * 1.7;
  ball.vy = -uy * ball.baseSpeed * 1.7;
  ball.status.surgeTimer = 0.3;
  ball.status.surgeMultiplier = 1.7;
}

function castEmberTrail({ ball }) {
  ball.status.emberTrailElapsed = 0;
  ball.status.emberTrailTargetCount = ball.abilityStats.emberPatchCount;
  ball.status.emberTrailDropped = 0;
}

function updateEmberTrail({ ball, state }, abilityState, dt) {
  const status = ball.status;
  const count = status.emberTrailTargetCount || 0;
  if (status.emberTrailDropped >= count) return;
  status.emberTrailElapsed += dt;
  const interval = 2 / Math.max(1, count);
  while (status.emberTrailDropped < count &&
      status.emberTrailElapsed + 1e-9 >= interval * (status.emberTrailDropped + 1)) {
    if (state.emberPatches.length >= 14) state.emberPatches.splice(0, state.emberPatches.length - 13);
    state.emberPatches.push({
      id: state.nextEmberId++, ownerId: ball.id,
      x: ball.x, y: ball.y, radius: ball.abilityStats.emberRadius,
      lifeRemaining: 5.5, tickTimer: 0.5, color: "#C27646"
    });
    status.emberTrailDropped += 1;
    queueFighterAudio(state, "pyre-crackle");
  }
}

function castFlareUp({ ball, opponent, state }) {
  const patches = [];
  for (let index = state.emberPatches.length - 1; index >= 0; index -= 1) {
    const patch = state.emberPatches[index];
    if (patch.ownerId !== ball.id) continue;
    patches.push(patch);
    state.emberPatches.splice(index, 1);
  }
  const points = patches.length ? patches : [{ x: ball.x, y: ball.y, radius: 95 }];
  for (const patch of points) {
    const radius = patches.length ? ball.abilityStats.flareRadius : 95;
    addCombatEffect(state, {
      type: "flare-ring", x: patch.x, y: patch.y,
      elapsed: 0, duration: 0.34, radius, color: "#C27646"
    });
    const dx = opponent.x - patch.x, dy = opponent.y - patch.y;
    const reach = radius + opponent.radius;
    if (dx * dx + dy * dy <= reach * reach &&
        opponent.status.phaseTimer <= 0 && opponent.hp > 0) {
      applyDamage(state, ball, opponent, ball.abilityStats.flareDamage);
      upgradeAbilityStats(state, ball, [
        { key: "flareDamage", amount: 2, cap: 20 },
        { key: "flareRadius", amount: 8, cap: 105 }
      ], "+2 DMG / +8px");
      updateWinner(state);
      if (state.winner) break;
    }
  }
  queueFighterAudio(state, "pyre-flare");
}

export function updateFighterEntities(state, dt) {
  const patches = state.emberPatches;
  const [first, second] = state.balls;
  for (let index = patches.length - 1; index >= 0; index -= 1) {
    const patch = patches[index];
    const owner = patch.ownerId === first.id ? first : patch.ownerId === second.id ? second : null;
    const target = owner === first ? second : owner === second ? first : null;
    patch.lifeRemaining -= dt;
    if (!owner || !target || patch.lifeRemaining <= 0) {
      patches.splice(index, 1);
      continue;
    }
    const dx = target.x - patch.x, dy = target.y - patch.y;
    const reach = patch.radius + target.radius;
    if (dx * dx + dy * dy > reach * reach) continue;
    patch.tickTimer -= dt;
    while (patch.tickTimer <= 1e-9 && !state.winner) {
      const dealt = applyDamage(state, owner, target, 2, "burn");
      if (dealt > 0) {
        queueFighterAudio(state, "burn-tick");
        owner.abilityStats.emberBurnTicks += 1;
        if (owner.abilityStats.emberBurnTicks % 3 === 0) {
          upgradeAbilityStats(state, owner, [
            { key: "emberPatchCount", amount: 1, cap: 8 },
            { key: "emberRadius", amount: 3, cap: 44 }
          ], "+1 PATCH / +3px");
        }
        queueFighterAudio(state, "pyre-crackle");
      }
      patch.tickTimer += 0.5;
      updateWinner(state);
    }
  }
}

function castPrismBeam({ ball, opponent }, abilityState) {
  abilityState.phase = "lock"; abilityState.phaseTimer = 0.25;
  abilityState.lockAngle = Math.atan2(opponent.y - ball.y, opponent.x - ball.x);
  abilityState.effect = { type: "prism-lock", elapsed: 0, duration: 0.25, radius: 1, angle: abilityState.lockAngle };
}
function updatePrismBeam({ ball, opponent, state }, abilityState, dt) {
  if (abilityState.phase !== "lock") return;
  abilityState.phaseTimer = Math.max(0, abilityState.phaseTimer - dt);
  if (abilityState.effect) abilityState.effect.elapsed += dt;
  if (abilityState.phaseTimer > 0) return;
  const angle = abilityState.lockAngle, dx = Math.cos(angle), dy = Math.sin(angle);
  const across = Math.abs((opponent.x - ball.x) * -dy + (opponent.y - ball.y) * dx);
  let splitNode = null;
  for (let index = state.effects.length - 1; index >= 0; index -= 1) {
    const node = state.effects[index];
    if (node.type !== "prism-node" || node.ownerId !== ball.id) continue;
    const nx = node.x - ball.x, ny = node.y - ball.y;
    if (nx * dx + ny * dy > 0 && Math.abs(nx * -dy + ny * dx) <= 14) {
      splitNode = node; state.effects.splice(index, 1); break;
    }
  }
  if ((opponent.x - ball.x) * dx + (opponent.y - ball.y) * dy > 0 && across <= opponent.radius + ball.abilityStats.beamWidth) {
    const dealt = applyDamage(state, ball, opponent, ball.abilityStats.beamDamage);
    if (dealt > 0) {
      ball.abilityStats.beamHits += 1;
      if (ball.abilityStats.beamHits % 2 === 0) upgradeAbilityStats(state, ball, [{ key: "beamDamage", amount: 1, cap: 20 }, { key: "beamWidth", amount: 0.5, cap: 10 }], "+1 BEAM DMG");
    }
    updateWinner(state);
  }
  const length = Math.hypot(state.width, state.height);
  addCombatEffect(state, { type: splitNode ? "prism-split" : "prism-beam", x: ball.x, y: ball.y, targetX: ball.x + dx * length, targetY: ball.y + dy * length, elapsed: 0, duration: 0.18, radius: ball.abilityStats.beamWidth, color: "#AEB8C2", splitX: splitNode?.x, splitY: splitNode?.y, angle });
  if (splitNode) {
    for (const side of [-1, 1]) {
      const splitAngle = angle + side * 0.28;
      const sx = Math.cos(splitAngle), sy = Math.sin(splitAngle);
      const targetAlong = (opponent.x - splitNode.x) * sx + (opponent.y - splitNode.y) * sy;
      const targetAcross = Math.abs((opponent.x - splitNode.x) * -sy + (opponent.y - splitNode.y) * sx);
      if (targetAlong > 0 && targetAcross <= opponent.radius + ball.abilityStats.beamWidth * 0.65) {
        const dealt = applyDamage(state, ball, opponent, ball.abilityStats.splitDamage);
        if (dealt > 0) upgradeAbilityStats(state, ball, [{ key: "splitDamage", amount: 1, cap: 12 }], "+1 SPLIT DMG");
        updateWinner(state);
      }
      const bounds = state.arenaBounds;
      const tx = sx > 0 ? (bounds.right - splitNode.x) / sx : (bounds.left - splitNode.x) / sx;
      const ty = sy > 0 ? (bounds.bottom - splitNode.y) / sy : (bounds.top - splitNode.y) / sy;
      const travel = Math.min(tx > 0 ? tx : Infinity, ty > 0 ? ty : Infinity);
      const endX = splitNode.x + sx * travel, endY = splitNode.y + sy * travel;
      const hitVertical = Math.abs(tx - travel) < 0.001;
      const reflectedX = hitVertical ? -sx : sx, reflectedY = hitVertical ? sy : -sy;
      const reflectedTravel = Math.hypot(state.width, state.height) * 0.72;
      addCombatEffect(state, { type: "prism-split-ray", x: splitNode.x, y: splitNode.y, endX, endY, reflectedEndX: endX + reflectedX * reflectedTravel, reflectedEndY: endY + reflectedY * reflectedTravel, elapsed: 0, duration: 0.2, radius: ball.abilityStats.beamWidth * 0.65, color: "#AEB8C2" });
    }
  }
  queueFighterAudio(state, splitNode ? "prism-split" : "prism-beam-fire"); abilityState.phase = "idle"; abilityState.effect = null;
}
function castPrismNode({ ball, opponent, state }) {
  const angle = Math.atan2(opponent.y - ball.y, opponent.x - ball.x);
  addCombatEffect(state, { type: "prism-node", ownerId: ball.id, x: ball.x + Math.cos(angle) * 105, y: ball.y + Math.sin(angle) * 105, elapsed: 0, duration: 7.5, radius: 12, color: "#AEB8C2" });
  queueFighterAudio(state, "prism-node");
}
function castChronoDilation({ state }, abilityState) {
  abilityState.effect = { type: "chrono-field", elapsed: 0, duration: 3.2, radius: 132, tickTimer: 0.35, slowRefreshTimer: 0 };
  queueFighterAudio(state, "chrono-dilation");
}
function updateChronoDilation({ ball, opponent, state }, abilityState, dt) {
  const effect = abilityState.effect; if (!effect) return;
  effect.elapsed += dt; effect.tickTimer -= dt; effect.slowRefreshTimer -= dt;
  const dx = opponent.x - ball.x, dy = opponent.y - ball.y;
  if (dx * dx + dy * dy <= effect.radius * effect.radius) {
    if (effect.slowRefreshTimer <= 0) { applySlow(opponent, 0.45, 0.14); effect.slowRefreshTimer = 0.1; }
    for (const projectile of state.projectiles) {
      if (projectile.ownerId === ball.id) continue;
      const px = projectile.x - ball.x, py = projectile.y - ball.y;
      if (px * px + py * py <= effect.radius * effect.radius && !(projectile.chronoSlowTimer > 0)) {
        projectile.vx *= 0.45; projectile.vy *= 0.45;
        if (Number.isFinite(projectile.speed)) projectile.speed *= 0.45;
        projectile.chronoSlowTimer = 0.14;
      }
    }
    if (effect.tickTimer <= 0 && !state.winner) {
      const dealt = applyDamage(state, ball, opponent, ball.abilityStats.dilationDamage);
      if (dealt > 0) {
        ball.abilityStats.dilationTicks += 1;
        if (ball.abilityStats.dilationTicks % 3 === 0) upgradeAbilityStats(state, ball, [{ key: "dilationDamage", amount: 1, cap: 6 }], "+1 TIME DMG");
      }
      updateWinner(state); effect.tickTimer = 0.35;
    }
  }
  if (effect.elapsed >= effect.duration) abilityState.effect = null;
}
function castChronoRewind({ ball, state }) {
  if (!ball.chronoSamples || !ball.chronoSampleCount) return;
  const index = ball.chronoSampleCount >= CHRONO_SAMPLE_COUNT ? ball.chronoSampleCursor : (ball.chronoSampleCursor - ball.chronoSampleCount + ball.chronoSamples.length) % ball.chronoSamples.length;
  const sample = ball.chronoSamples[index], beforeHp = ball.hp;
  ball.x = sample.x; ball.y = sample.y;
  const restored = Math.min(ball.maxHp - ball.hp, Math.max(0, sample.hp - beforeHp) * 0.45);
  ball.hp = Math.min(ball.maxHp, ball.hp + restored);
  if (restored > 0) queueHpEvent(state, ball, restored, "chrono-rewind");
  addCombatEffect(state, { type: "chrono-rewind", x: ball.x, y: ball.y, elapsed: 0, duration: 0.42, radius: 90, color: "#B89B6A" });
  ball.abilityStats.rewindUses += 1; queueFighterAudio(state, "chrono-rewind");
}
function castOrbitSaw({ state }, abilityState) {
  abilityState.effect = { type: "orbit-saw", elapsed: 0, duration: 4.5, radius: 0, tickTimer: 0, spin: 0, boost: 0 };
  queueFighterAudio(state, "orbit-saw");
}
function updateOrbitSaw({ ball, opponent, state }, abilityState, dt) {
  const effect = abilityState.effect; if (!effect) return;
  effect.elapsed += dt; effect.tickTimer -= dt;
  effect.spin += dt * ((ball.abilityStats.bladeSpinBoostTimer || 0) > 0 ? 9.5 : 5.2);
  if (effect.tickTimer <= 0 && Math.hypot(opponent.x - ball.x, opponent.y - ball.y) < ball.radius + opponent.radius + 34 && opponent.hp > 0) {
    const dealt = applyDamage(state, ball, opponent, ball.abilityStats.bladeDamage);
    if (dealt > 0) {
      ball.abilityStats.bladeHits += 1;
      if (ball.abilityStats.bladeHits % 3 === 0) upgradeAbilityStats(state, ball, [{ key: "bladeDamage", amount: 1, cap: 9 }, { key: "bladeCount", amount: 1, cap: 4 }], "+1 BLADE / DMG");
      queueFighterAudio(state, "orbit-hit");
    }
    updateWinner(state); effect.tickTimer = 0.24;
  }
  if (effect.elapsed >= effect.duration) abilityState.effect = null;
}
function castOrbitPull({ ball, opponent, state }) {
  const dx = ball.x - opponent.x, dy = ball.y - opponent.y, distance = Math.hypot(dx, dy) || 1;
  opponent.vx += dx / distance * ball.abilityStats.magPullStrength;
  opponent.vy += dy / distance * ball.abilityStats.magPullStrength;
  opponent.status.knockbackTimer = 0.22;
  opponent.status.knockbackSpeed = Math.max(250, Math.hypot(opponent.vx, opponent.vy));
  ball.abilityStats.bladeSpinBoostTimer = 0.9;
  addCombatEffect(state, { type: "orbit-pull", x: ball.x, y: ball.y, elapsed: 0, duration: 0.25, radius: 115, color: "#6E8C8E" });
  queueFighterAudio(state, "orbit-pull");
}
function castEchoTrail({ state }, abilityState) {
  abilityState.effect = { type: "echo-trail", elapsed: 0, duration: 5.5, tickTimer: 0 };
  queueFighterAudio(state, "echo-trail");
}
function updateEchoTrail({ ball, opponent, state }, abilityState, dt) {
  const effect = abilityState.effect; if (!effect) return;
  effect.elapsed += dt; effect.tickTimer -= dt;
  if (ball.echoSamples && ball.echoSampleCount >= ECHO_SAMPLE_COUNT && effect.tickTimer <= 0) {
    let trailContact = false;
    for (let index = 0; index < ball.echoSampleCount; index += 1) {
      const sample = ball.echoSamples[index];
      if (Math.hypot(opponent.x - sample.x, opponent.y - sample.y) <= opponent.radius + 17) { trailContact = true; break; }
    }
    if (trailContact && opponent.hp > 0) {
      const dealt = applyDamage(state, ball, opponent, ball.abilityStats.trailDamage);
      if (dealt > 0) {
        ball.abilityStats.trailHits += 1;
        if (ball.abilityStats.trailHits % 2 === 0) upgradeAbilityStats(state, ball, [{ key: "trailDamage", amount: 1, cap: 10 }], "+1 TRAIL DMG");
        ball.abilityStats.echoFlashTimer = 0.16;
        ball.abilityStats.echoFlashTimer = 0.16;
    queueFighterAudio(state, "echo-hit");
      }
      updateWinner(state); effect.tickTimer = 0.3;
    }
  }
  if (effect.elapsed >= effect.duration) abilityState.effect = null;
}
function castEchoDash({ ball, opponent, state }, abilityState) {
  const dx = opponent.x - ball.x, dy = opponent.y - ball.y, distance = Math.hypot(dx, dy) || 1;
  abilityState.phase = "echo-dash"; abilityState.phaseTimer = 0.35; abilityState.dashHit = false;
  abilityState.dashStartX = ball.x; abilityState.dashStartY = ball.y;
  abilityState.dashDirectionX = dx / distance; abilityState.dashDirectionY = dy / distance;
  ball.vx = abilityState.dashDirectionX * ball.baseSpeed * 2.55; ball.vy = abilityState.dashDirectionY * ball.baseSpeed * 2.55;
  ball.status.surgeTimer = 0.35; ball.status.surgeMultiplier = 2.55;
  queueFighterAudio(state, "echo-dash");
}
function updateEchoDash({ ball, opponent, state }, abilityState, dt) {
  if (abilityState.phase !== "echo-dash") return;
  abilityState.phaseTimer = Math.max(0, abilityState.phaseTimer - dt);
  const reach = ball.radius + opponent.radius + 14;
  if (!abilityState.dashHit && Math.hypot(opponent.x - ball.x, opponent.y - ball.y) <= reach) {
    abilityState.dashHit = true;
    const dealt = applyDamage(state, ball, opponent, ball.abilityStats.dashDamage);
    if (dealt > 0) upgradeAbilityStats(state, ball, [{ key: "dashDamage", amount: 1, cap: 15 }], "+1 DASH DMG");
    updateWinner(state);
  }
  if (abilityState.phaseTimer <= 0) {
    abilityState.phase = "idle"; ball.status.surgeTimer = 0;
    const ghostX = abilityState.dashStartX + abilityState.dashDirectionX * ball.baseSpeed * 2.55 * 0.35;
    const ghostY = abilityState.dashStartY + abilityState.dashDirectionY * ball.baseSpeed * 2.55 * 0.35;
    addCombatEffect(state, { type: "echo-second-hit", x: ghostX, y: ghostY, elapsed: 0, duration: 0.2, radius: 36, color: "#8B7FA8" });
    if (Math.hypot(opponent.x - ghostX, opponent.y - ghostY) <= reach && opponent.hp > 0) { applyDamage(state, ball, opponent, ball.abilityStats.dashDamage * 0.7); updateWinner(state); }
    queueFighterAudio(state, "echo-hit");
  }
}

const noUpdate = () => {};
const noWallBounce = () => {};

export const ARCHETYPES = Object.freeze({
  vanguard: Object.freeze({
    id: "vanguard", name: "Vanguard", color: "#C84B4B", outline: "#D97878",
    maxHp: 100, radius: 40.8, baseSpeed: 275, contactDamage: 6,
    abilities: Object.freeze([
      Object.freeze({
        id: "dash", name: "Dash", shortName: "DASH", cooldown: 3.5,
        isActive: (ball, status) => status.phase !== "idle",
        onCast(context, status) {
          status.phase = "telegraph";
          status.phaseTimer = DASH_TELEGRAPH_SECONDS;
          status.dashHit = false;
          context.ball.status.telegraphTimer = DASH_TELEGRAPH_SECONDS;
        },
        onUpdate: updateDash, onHit: dashOnHit
      }),
      Object.freeze({
        id: "fortify", name: "Fortify", shortName: "FORTIFY", cooldown: 6,
        isActive: (ball) => ball.status.armorTimer > 0,
        onCast: castFortify, onUpdate: noUpdate
      })
    ]),
    hooks: Object.freeze({ onWallBounce: noWallBounce })
  }),
  frost: Object.freeze({
    id: "frost", name: "Frost", color: "#5B82A6", outline: "#86A2BC",
    maxHp: 100, radius: 40.8, baseSpeed: 275, contactDamage: 5,
    abilities: Object.freeze([
      Object.freeze({
        id: "nova", name: "Frost Nova", shortName: "NOVA", cooldown: 4,
        isActive: (ball, status) => Boolean(status.effect),
        onCast: castFrostNova, onUpdate: updateFrostNova
      }),
      Object.freeze({
        id: "shard", name: "Ice Shard", shortName: "SHARD", cooldown: 2.8,
        onCast: castIceShard, onUpdate: noUpdate
      })
    ]),
    hooks: Object.freeze({ onWallBounce: noWallBounce })
  }),
  leech: Object.freeze({
    id: "leech", name: "Leech", color: "#8E5B7C", outline: "#B487A0",
    maxHp: 100, radius: 40.8, baseSpeed: 275, contactDamage: 3,
    abilities: Object.freeze([
      Object.freeze({
        id: "siphon", name: "Siphon Orb", shortName: "ORB", cooldown: 4.0,
        onCast: castSiphonOrb, onUpdate: noUpdate
      }),
      Object.freeze({
        id: "tether", name: "Drain Tether", shortName: "TETHER", cooldown: 7.5,
        isActive: (ball) => Boolean(ball.status.tether),
        canCast: ({ ball, opponent }) => {
          const dx = opponent.x - ball.x;
          const dy = opponent.y - ball.y;
          return dx * dx + dy * dy <= TETHER_RANGE * TETHER_RANGE;
        },
        onCast: castDrainTether, onUpdate: updateDrainTether
      })
    ]),
    hooks: Object.freeze({ onWallBounce: noWallBounce })
  }),
  splitter: Object.freeze({
    id: "splitter", name: "Splitter", color: "#C9974A", outline: "#E0B977",
    maxHp: 100, radius: 40.8, baseSpeed: 275, contactDamage: 4,
    abilities: Object.freeze([
      Object.freeze({
        id: "mitosis", name: "Mitosis", shortName: "MITOSIS", cooldown: 4.5,
        canCast: ({ ball, state }) => countOwnedClones(state, ball.id) < ball.abilityStats.mitosisCloneCap,
        onCast: castMitosis, onUpdate: noUpdate
      }),
      Object.freeze({
        id: "detonate", name: "Detonate", shortName: "DETONATE", cooldown: 7,
        onCast: castDetonate, onUpdate: noUpdate
      })
    ]),
    hooks: Object.freeze({ onWallBounce: noWallBounce })
  }),
  titan: Object.freeze({
    id: "titan", name: "Titan", color: "#9EA4AE", outline: "#C3C8CF",
    maxHp: 100, radius: 40.8, baseSpeed: 275, contactDamage: 7,
    abilities: Object.freeze([
      Object.freeze({
        id: "shockwave", name: "Shockwave", shortName: "SHOCK", cooldown: 4.2,
        isActive: (ball, status) => Boolean(status.effect),
        onCast: castTitanShockwave, onUpdate: updateTitanShockwave
      }),
      Object.freeze({
        id: "ironclad", name: "Ironclad", shortName: "IRONCLAD", cooldown: 6,
        onCast: castIronclad, onUpdate: noUpdate
      })
    ]),
    hooks: Object.freeze({ onWallBounce: noWallBounce })
  }),
  volt: Object.freeze({
    id: "volt", name: "Volt", color: "#C4A455", outline: "#D8BD79",
    maxHp: 100, radius: 40.8, baseSpeed: 275, contactDamage: 4,
    abilities: Object.freeze([
      Object.freeze({
        id: "arc-bolt", name: "Arc Bolt", shortName: "ARC", cooldown: 3,
        canCast: ({ ball, opponent, state }) => {
          const dx = opponent.x - ball.x, dy = opponent.y - ball.y;
          const range = ball.abilityStats.arcRange;
          return dx * dx + dy * dy <= range * range;
        },
        onCast: castVoltArc, onUpdate: noUpdate
      }),
      Object.freeze({
        id: "overcharge", name: "Overcharge", shortName: "CHARGE", cooldown: 6,
        isActive: (ball) => ball.status.speedBoostTimer > 0 && ball.status.speedBoostMultiplier === 1.6,
        onCast: castVoltOvercharge, onUpdate: noUpdate
      })
    ]),
    hooks: Object.freeze({ onWallBounce: noWallBounce })
  }),
  phantom: Object.freeze({
    id: "phantom", name: "Phantom", color: "#6E6B9E", outline: "#9895BE",
    maxHp: 100, radius: 40.8, baseSpeed: 275, contactDamage: 5,
    abilities: Object.freeze([
      Object.freeze({
        id: "blink-strike", name: "Blink Strike", shortName: "BLINK", cooldown: 3.8,
        isActive: (ball, status) => status.blinkFadeTimer > 0 || status.phantomLungeTimer > 0,
        onCast: castPhantomBlink, onUpdate: updatePhantomBlink, onHit: phantomBlinkHit
      }),
      Object.freeze({
        id: "phase-shift", name: "Phase Shift", shortName: "PHASE", cooldown: 6.5,
        isActive: (ball, status) => status.phaseTimer > 0,
        onCast: castPhantomPhase, onUpdate: noUpdate
      })
    ]),
    hooks: Object.freeze({ onWallBounce: noWallBounce })
  }),
  vortex: Object.freeze({
    id: "vortex", name: "Vortex", color: "#4E8A87", outline: "#79AAA6",
    maxHp: 100, radius: 40.8, baseSpeed: 275, contactDamage: 5,
    abilities: Object.freeze([
      Object.freeze({
        id: "gravity-well", name: "Gravity Well", shortName: "WELL", cooldown: 4.5,
        isActive: (ball, status) => status.gravityWellTimer > 0,
        onCast: castGravityWell, onUpdate: updateGravityWellAbility
      }),
      Object.freeze({
        id: "repulse", name: "Repulse", shortName: "REPULSE", cooldown: 5.5,
        onCast: castVortexRepulse, onUpdate: noUpdate
      })
    ]),
    hooks: Object.freeze({ onWallBounce: noWallBounce })
  }),
  reaper: Object.freeze({
    id: "reaper", name: "Reaper", color: "#8C3B42", outline: "#B2676D",
    maxHp: 100, radius: 40.8, baseSpeed: 275, contactDamage: 5,
    abilities: Object.freeze([
      Object.freeze({ id: "scythe-slash", name: "Scythe Slash", shortName: "SLASH", cooldown: 3.4,
        isActive: (ball, status) => Boolean(status.effect),
        onCast: castScytheSlash, onUpdate: updateScytheSlash }),
      Object.freeze({ id: "execute", name: "Execute", shortName: "EXEC", cooldown: 6.2,
        isActive: (ball, status) => status.phase === "execute",
        onCast: castExecute, onUpdate: updateExecute })
    ]),
    hooks: Object.freeze({ onWallBounce: noWallBounce })
  }),
  fury: Object.freeze({
    id: "fury", name: "Fury", color: "#B85D3B", outline: "#D08464",
    maxHp: 100, radius: 40.8, baseSpeed: 275, contactDamage: 6,
    abilities: Object.freeze([
      Object.freeze({ id: "reckless-slam", name: "Reckless Slam", shortName: "SLAM", cooldown: 3.6,
        isActive: (ball, status) => status.phase === "slam",
        onCast: castRecklessSlam, onUpdate: updateRecklessSlam }),
      Object.freeze({ id: "blood-boil", name: "Blood Boil", shortName: "BOIL", cooldown: 5.8,
        isActive: (ball, status) => Boolean(status.effect),
        onCast: castBloodBoil, onUpdate: updateBloodBoil })
    ]),
    hooks: Object.freeze({ onWallBounce: noWallBounce })
  }),
  vector: Object.freeze({
    id: "vector", name: "Vector", color: "#4F7D8C", outline: "#91AEB7",
    maxHp: 100, radius: 40.8, baseSpeed: 275, contactDamage: 4,
    abilities: Object.freeze([
      Object.freeze({ id: "ricochet-bolt", name: "Ricochet Bolt", shortName: "RICOCHET", cooldown: 3.2,
        canCast: ({ state }) => state.projectiles.length < MAX_ACTIVE_PROJECTILES &&
          state.projectiles.filter((projectile) => projectile.type === "ricochet").length < 8,
        onCast: castRicochetBolt, onUpdate: noUpdate }),
      Object.freeze({ id: "recoil-dash", name: "Recoil Dash", shortName: "RECOIL", cooldown: 5,
        canCast: ({ state }) => state.projectiles.length < MAX_ACTIVE_PROJECTILES,
        onCast: castRecoilDash, onUpdate: noUpdate })
    ]),
    hooks: Object.freeze({ onWallBounce: noWallBounce })
  }),
  pyre: Object.freeze({ id: "pyre", name: "Pyre", color: "#C27646", outline: "#D5A078", maxHp: 100, radius: 40.8, baseSpeed: 275, contactDamage: 5,
    abilities: Object.freeze([
      Object.freeze({ id: "ember-trail", name: "Ember Trail", shortName: "EMBER", cooldown: 3.8, isActive: (ball) => ball.status.emberTrailDropped < ball.status.emberTrailTargetCount, onCast: castEmberTrail, onUpdate: updateEmberTrail }),
      Object.freeze({ id: "flare-up", name: "Flare Up", shortName: "FLARE", cooldown: 5.6, onCast: castFlareUp, onUpdate: noUpdate })
    ]), hooks: Object.freeze({ onWallBounce: noWallBounce }) }),
  prism: Object.freeze({ id: "prism", name: "Prism", color: "#C8D0D8", outline: "#D9E0E6", maxHp: 100, radius: 40.8, baseSpeed: 275, contactDamage: 4,
    abilities: Object.freeze([
      Object.freeze({ id: "refractor-beam", name: "Refractor Beam", shortName: "BEAM", cooldown: 4.2, isActive: (ball, status) => status.phase === "lock", onCast: castPrismBeam, onUpdate: updatePrismBeam }),
      Object.freeze({ id: "split-prism", name: "Split Prism", shortName: "SPLIT", cooldown: 6.5, onCast: castPrismNode, onUpdate: noUpdate })
    ]), hooks: Object.freeze({ onWallBounce: noWallBounce }) }),
  chrono: Object.freeze({ id: "chrono", name: "Chrono", color: "#B89B6A", outline: "#D0B98F", maxHp: 100, radius: 40.8, baseSpeed: 275, contactDamage: 4,
    abilities: Object.freeze([
      Object.freeze({ id: "time-dilation", name: "Time Dilation", shortName: "DILATE", cooldown: 6.2, isActive: (ball, status) => Boolean(status.effect), onCast: castChronoDilation, onUpdate: updateChronoDilation }),
      Object.freeze({ id: "rewind", name: "Rewind", shortName: "REWIND", cooldown: 8, onCast: castChronoRewind, onUpdate: noUpdate })
    ]), hooks: Object.freeze({ onWallBounce: noWallBounce }) }),
  orbit: Object.freeze({ id: "orbit", name: "Orbit", color: "#6E8C8E", outline: "#91AAAB", maxHp: 100, radius: 40.8, baseSpeed: 275, contactDamage: 4,
    abilities: Object.freeze([
      Object.freeze({ id: "saw-orbit", name: "Saw Orbit", shortName: "SAW", cooldown: 6.5, isActive: (ball, status) => Boolean(status.effect), onCast: castOrbitSaw, onUpdate: updateOrbitSaw }),
      Object.freeze({ id: "mag-pull", name: "Mag-Pull", shortName: "PULL", cooldown: 4.5, onCast: castOrbitPull, onUpdate: noUpdate })
    ]), hooks: Object.freeze({ onWallBounce: noWallBounce }) }),
  echo: Object.freeze({ id: "echo", name: "Echo", color: "#8B7FA8", outline: "#B0A6C4", maxHp: 100, radius: 40.8, baseSpeed: 275, contactDamage: 4,
    abilities: Object.freeze([
      Object.freeze({ id: "after-image", name: "After-Image", shortName: "TRAIL", cooldown: 6, isActive: (ball, status) => Boolean(status.effect), onCast: castEchoTrail, onUpdate: updateEchoTrail }),
      Object.freeze({ id: "resonance-dash", name: "Resonance Dash", shortName: "DASH", cooldown: 4.6, isActive: (ball, status) => status.phase === "echo-dash", onCast: castEchoDash, onUpdate: updateEchoDash })
    ]), hooks: Object.freeze({ onWallBounce: noWallBounce }) })
});

export function getArchetype(archetypeId) {
  return ARCHETYPES[archetypeId] ?? ARCHETYPES.vanguard;
}

// Frozen, allocation-free metadata for the five existing fighter silhouettes.
const FIGHTER_VISUAL_PROFILES = Object.freeze({
  vanguard: Object.freeze({ accessory: "directional-visor", shieldBrackets: 4 }),
  frost: Object.freeze({ accessory: "orbiting-shards", orbitingShards: 3 }),
  leech: Object.freeze({ accessory: "crescent-fangs", fangs: 2 }),
  splitter: Object.freeze([
    Object.freeze({ accessory: "nucleus-dots", nucleusDots: 2 }),
    Object.freeze({ accessory: "nucleus-dots", nucleusDots: 3 }),
    Object.freeze({ accessory: "nucleus-dots", nucleusDots: 4 }),
    Object.freeze({ accessory: "nucleus-dots", nucleusDots: 5 })
  ]),
  titan: Object.freeze({ accessory: "segmented-plates", armorPlates: 4 }),
  reaper: Object.freeze({ accessory: "scythe-crescent" }),
  fury: Object.freeze({ accessory: "asymmetric-spikes" }),
  vector: Object.freeze({ accessory: "front-rail-guides" }),
  pyre: Object.freeze({ accessory: "orbiting-ember-fins" }),
  prism: Object.freeze({ accessory: "faceted-prism-rim" }),
  chrono: Object.freeze({ accessory: "mechanical-clock-hands" }),
  orbit: Object.freeze({ accessory: "serrated-orbit-blades" }),
  echo: Object.freeze({ accessory: "offset-ghost-shell" })
});

export function getFighterVisualProfile(archetypeId, mitosisSpawnCount = 2) {
  const profile = FIGHTER_VISUAL_PROFILES[archetypeId] ?? FIGHTER_VISUAL_PROFILES.vanguard;
  if (archetypeId !== "splitter") return profile;
  const count = Math.max(2, Math.min(5, Math.floor(mitosisSpawnCount)));
  return profile[count - 2];
}

export function createAbilityStates(archetype) {
  return archetype.abilities.map((definition) => ({
    id: definition.id,
    cooldownRemaining: definition.cooldown,
    flashTimer: 0,
    phase: "idle",
    phaseTimer: 0,
    dashHit: false,
    effect: null
  }));
}

export function updateAbilities(ball, opponent, state, deltaTime) {
  ball.animTimer = Math.max(0, (ball.animTimer || 0) - deltaTime);
  ball.abilityStats.echoFlashTimer = Math.max(0, (ball.abilityStats.echoFlashTimer || 0) - deltaTime);
  if (ball.archetypeId === "orbit") ball.abilityStats.bladeSpinBoostTimer = Math.max(0, (ball.abilityStats.bladeSpinBoostTimer || 0) - deltaTime);
  if (ball.archetypeId === "chrono" && ball.chronoSamples) {
    ball.chronoRecordTimer = (ball.chronoRecordTimer || 0) - deltaTime;
    while (ball.chronoRecordTimer <= 0) {
      const sample = ball.chronoSamples[ball.chronoSampleCursor];
      sample.x = ball.x; sample.y = ball.y; sample.hp = ball.hp;
      ball.chronoSampleCursor = (ball.chronoSampleCursor + 1) % CHRONO_SAMPLE_COUNT;
      ball.chronoSampleCount = Math.min(CHRONO_SAMPLE_COUNT, ball.chronoSampleCount + 1);
      ball.chronoRecordTimer += 0.05;
    }
  }
  if (ball.archetypeId === "echo" && ball.echoSamples) {
    ball.echoRecordTimer = (ball.echoRecordTimer || 0) - deltaTime;
    while (ball.echoRecordTimer <= 0) {
      const sample = ball.echoSamples[ball.echoSampleCursor];
      sample.x = ball.x; sample.y = ball.y; sample.hp = ball.hp;
      ball.echoSampleCursor = (ball.echoSampleCursor + 1) % ECHO_SAMPLE_COUNT;
      ball.echoSampleCount = Math.min(ECHO_SAMPLE_COUNT, ball.echoSampleCount + 1);
      ball.echoRecordTimer += 0.025;
    }
  }
  if (ball.animTimer <= 0) ball.animType = null;
  updateSlowEffects(ball, deltaTime);
  ball.status.armorTimer = Math.max(0, ball.status.armorTimer - deltaTime);
  ball.status.shieldTimer = Math.max(0, ball.status.shieldTimer - deltaTime);
  if (ball.status.shieldTimer === 0) ball.status.shieldHp = 0;
  ball.status.speedBoostTimer = Math.max(0, ball.status.speedBoostTimer - deltaTime);
  if (ball.status.speedBoostTimer === 0) ball.status.speedBoostMultiplier = 1;
  ball.status.knockbackTimer = Math.max(0, ball.status.knockbackTimer - deltaTime);
  ball.status.armorReflectCooldown = Math.max(0, ball.status.armorReflectCooldown - deltaTime);
  ball.status.phaseTimer = Math.max(0, ball.status.phaseTimer - deltaTime);
  ball.status.gravityWellTimer = Math.max(0, ball.status.gravityWellTimer - deltaTime);
  ball.status.surgeTimer = Math.max(0, (ball.status.surgeTimer || 0) - deltaTime);
  if (ball.status.surgeTimer === 0) ball.status.surgeMultiplier = 1;
  ball.status.furyContactBoostTimer = Math.max(0, (ball.status.furyContactBoostTimer || 0) - deltaTime);
  if (ball.status.furyContactBoostTimer === 0) ball.status.furyContactDamageBonus = 0;
  if (ball.archetypeId === "fury") {
    const baseSpeed = ball.baseMovementSpeed || 275;
    ball.baseSpeed = baseSpeed * (1 + 0.35 * (1 - Math.max(0, ball.hp) / ball.maxHp));
  }
  updateBleedStacks(ball, state, deltaTime);
  ball.status.telegraphTimer = Math.max(0, ball.status.telegraphTimer - deltaTime);
  ball.status.dashTimer = Math.max(0, ball.status.dashTimer - deltaTime);
  ball.status.repulseSlamTimer = Math.max(0, (ball.status.repulseSlamTimer || 0) - deltaTime);

  const archetype = getArchetype(ball.archetypeId);
  archetype.abilities.forEach((definition, index) => {
    const abilityState = ball.abilities[index];
    const context = { ball, opponent, state, dt: deltaTime, archetype };
    abilityState.flashTimer = Math.max(0, abilityState.flashTimer - deltaTime);

    definition.onUpdate?.(context, abilityState, deltaTime);

    abilityState.cooldownRemaining = Math.max(0, abilityState.cooldownRemaining - deltaTime);
    if (abilityState.cooldownRemaining < 1e-9) abilityState.cooldownRemaining = 0;

    const ready = abilityState.cooldownRemaining === 0;
    const active = definition.isActive?.(ball, abilityState) ?? false;
    const canCast = definition.canCast?.(context, abilityState) ?? true;
    if (ready && !active && canCast) {
      definition.onCast(context, abilityState);
      ball.animTimer = 0.34;
      ball.animType = definition.id;
      ball.recoilOffset = Math.max(ball.recoilOffset || 0, 1);
      abilityState.cooldownRemaining = definition.cooldown;
      abilityState.flashTimer = 0.42;
    }
  });
}

export function getAbilityHitDamage(attacker, opponent, state) {
  const archetype = getArchetype(attacker.archetypeId);
  for (let index = 0; index < archetype.abilities.length; index += 1) {
    const definition = archetype.abilities[index];
    if (!definition.onHit) continue;
    const damage = definition.onHit(
      { ball: attacker, opponent, state },
      attacker.abilities[index]
    );
    if (Number.isFinite(damage)) return damage;
  }
  return null;
}

export function getArchetypeContactDamage(ball) {
  const furyBonus = ball.status.furyContactBoostTimer > 0 ? (ball.status.furyContactDamageBonus || 0) : 0;
  return getArchetype(ball.archetypeId).contactDamage + (ball.status.contactDamageBonus || 0) + furyBonus;
}

export function getFortifyReflectDamage(ball) {
  return ball?.abilityStats?.fortifyReflectDamage ?? 4;
}

export function getAbilityHudStat(archetypeId, abilityId, abilityStats = {}) {
  switch (archetypeId) {
    case "vanguard":
      if (abilityId === "dash") return String(abilityStats.dashDamage ?? 12);
      if (abilityId === "fortify") return String(abilityStats.fortifyReflectDamage ?? 4);
      break;
    case "frost":
      if (abilityId === "nova") return String(abilityStats.novaRadius ?? 135) + "px";
      if (abilityId === "shard") return "x" + (abilityStats.shardCount ?? 1);
      break;
    case "leech":
      if (abilityId === "siphon") return (abilityStats.siphonDamage ?? 6) + "/" + (abilityStats.siphonHeal ?? 3);
      if (abilityId === "tether") return (abilityStats.tetherDamage ?? 2) + "/" + (abilityStats.tetherHeal ?? 2);
      break;
    case "splitter":
      if (abilityId === "mitosis") return "x" + (abilityStats.mitosisSpawnCount ?? 2);
      if (abilityId === "detonate") return String(abilityStats.detonateRadius ?? 90) + "px";
      break;
    case "titan":
      if (abilityId === "shockwave") return String(abilityStats.shockwaveDamage ?? 8);
      if (abilityId === "ironclad") return String(abilityStats.ironcladShieldHp ?? 12);
      break;
    case "volt":
      if (abilityId === "arc-bolt") return String(abilityStats.arcDamage ?? 6);
      if (abilityId === "overcharge") return "x" + (abilityStats.overchargeNodes ?? 3);
      break;
    case "phantom":
      if (abilityId === "blink-strike") return String(abilityStats.blinkDamage ?? 10);
      if (abilityId === "phase-shift") return (abilityStats.phaseDuration ?? 1.2).toFixed(1) + "s";
      break;
    case "vortex":
      if (abilityId === "gravity-well") return String(abilityStats.wellRadius ?? 85) + "px";
      if (abilityId === "repulse") return String(abilityStats.repulseDamage ?? 6);
      break;
    case "reaper":
      if (abilityId === "scythe-slash") return String(abilityStats.slashDamage ?? 5);
      if (abilityId === "execute") return Math.round((abilityStats.executeMissingRatio ?? 0.2) * 100) + "%";
      break;
    case "fury":
      if (abilityId === "reckless-slam") return String(abilityStats.slamDamage ?? 11);
      if (abilityId === "blood-boil") return String(abilityStats.boilDamage ?? 6);
      break;
    case "vector":
      if (abilityId === "ricochet-bolt") return String(abilityStats.ricochetBounces ?? 3) + "b";
      if (abilityId === "recoil-dash") return String(abilityStats.recoilDamage ?? 6);
      break;
    case "pyre":
      if (abilityId === "ember-trail") return "x" + (abilityStats.emberPatchCount ?? 4);
      if (abilityId === "flare-up") return String(abilityStats.flareDamage ?? 6);
      break;
    case "prism":
      if (abilityId === "refractor-beam") return String(abilityStats.beamDamage ?? 9);
      if (abilityId === "split-prism") return "x" + (abilityStats.beamWidth ?? 5);
      break;
    case "chrono":
      if (abilityId === "time-dilation") return String(abilityStats.dilationDamage ?? 2);
      if (abilityId === "rewind") return String(abilityStats.rewindUses ?? 0) + "x";
      break;
    case "orbit":
      if (abilityId === "saw-orbit") return "x" + (abilityStats.bladeCount ?? 2);
      if (abilityId === "mag-pull") return String(abilityStats.magPullStrength ?? 420);
      break;
    case "echo":
      if (abilityId === "after-image") return String(abilityStats.trailDamage ?? 3);
      if (abilityId === "resonance-dash") return String(abilityStats.dashDamage ?? 7);
      break;
  }
  return "";
}
