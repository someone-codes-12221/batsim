const SCALE_INTERVAL_SECONDS = 15;
const MAX_SCALE_TIER = 3;
const DASH_SPEED_MULTIPLIER = 2.3;
const DASH_TELEGRAPH_SECONDS = 0.15;
const DASH_DURATION = 0.4;
const FORTIFY_DURATION = 2;
const FORTIFY_REFLECT_DAMAGE = 4;
const NOVA_RADIUS = 145;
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
const DETONATE_RADIUS = 95;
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

function dashOnHit({ state }, abilityState) {
  if (abilityState.phase !== "dash" || abilityState.dashHit) return null;
  abilityState.dashHit = true;
  return 14 + 3 * (state.scaleTier || 0);
}

function castFortify({ ball }) {
  ball.status.armorTimer = FORTIFY_DURATION;
  ball.status.armorReflectCooldown = 0;
}

function castFrostNova({ state }, abilityState) {
  abilityState.effect = {
    type: "nova",
    elapsed: 0,
    duration: NOVA_DURATION,
    radius: 0,
    maxRadius: NOVA_RADIUS + 25 * (state.scaleTier || 0),
    hit: false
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
    applySlow(opponent, NOVA_SLOW_MULTIPLIER, NOVA_SLOW_DURATION);
    updateWinner(state);
  }
  if (effect.elapsed >= effect.duration) abilityState.effect = null;
}

function castIceShard({ ball, opponent, state }) {
  const room = MAX_ACTIVE_PROJECTILES - state.projectiles.length;
  const shardCount = Math.min(1 + (state.scaleTier || 0), room);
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
  const tier = state.scaleTier || 0;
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
    damage: 6 + 2 * tier,
    heal: 3 + tier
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
  const tickDamage = 2 + (state.scaleTier || 0);
  const tickHeal = 2 + (state.scaleTier || 0);
  while (tether.tickTimer <= 1e-9 && !state.winner) {
    applyDamage(state, ball, opponent, tickDamage);
    healBall(ball, tickHeal);
    updateWinner(state);
    tether.tickTimer += TETHER_TICK;
  }
  if (tether.remaining <= 0 || state.winner) ball.status.tether = null;
}

function castMitosis({ ball, state }) {
  const tier = state.scaleTier || 0;
  const cloneCap = MAX_CLONES + 2 * tier;
  const available = Math.max(0, cloneCap - state.clones.length);
  const count = Math.min(CLONES_PER_MITOSIS + tier, available);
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
    type: "titan-shockwave",
    elapsed: 0,
    duration: TITAN_SHOCKWAVE_DURATION,
    radius: 0,
    maxRadius: TITAN_SHOCKWAVE_RADIUS,
    hit: false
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
    applyDamage(state, ball, opponent, 9 + 3 * (state.scaleTier || 0));
    const distance = Math.sqrt(distanceSquared);
    const nx = distance > 0.0001 ? dx / distance : 1;
    const ny = distance > 0.0001 ? dy / distance : 0;
    opponent.vx = nx * TITAN_KNOCKBACK_SPEED;
    opponent.vy = ny * TITAN_KNOCKBACK_SPEED;
    opponent.status.knockbackTimer = TITAN_KNOCKBACK_DURATION;
    opponent.status.knockbackSpeed = TITAN_KNOCKBACK_SPEED;
    updateWinner(state);
  }
  if (effect.elapsed >= effect.duration) abilityState.effect = null;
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
  ball.status.shieldHp = 12 + 4 * (state.scaleTier || 0);
  ball.status.shieldTimer = TITAN_SHIELD_DURATION;
  const shieldGain = Math.max(0, ball.status.shieldHp - previousShieldHp);
  if (shieldGain > 0) {
    queueHpEvent(state, ball, shieldGain, "shieldGain");
    queueShieldText(state, ball, shieldGain, "+");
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
        canCast: ({ state }) => state.clones.length < MAX_CLONES + 2 * (state.scaleTier || 0),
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
  })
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
  titan: Object.freeze({ accessory: "segmented-plates", armorPlates: 4 })
});

export function getFighterVisualProfile(archetypeId, scaleTier = 0) {
  const profile = FIGHTER_VISUAL_PROFILES[archetypeId] ?? FIGHTER_VISUAL_PROFILES.vanguard;
  if (archetypeId !== "splitter") return profile;
  const tier = Math.max(0, Math.min(MAX_SCALE_TIER, scaleTier));
  return profile[tier];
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
  updateSlowEffects(ball, deltaTime);
  ball.status.armorTimer = Math.max(0, ball.status.armorTimer - deltaTime);
  ball.status.shieldTimer = Math.max(0, ball.status.shieldTimer - deltaTime);
  if (ball.status.shieldTimer === 0) ball.status.shieldHp = 0;
  ball.status.speedBoostTimer = Math.max(0, ball.status.speedBoostTimer - deltaTime);
  if (ball.status.speedBoostTimer === 0) ball.status.speedBoostMultiplier = 1;
  ball.status.knockbackTimer = Math.max(0, ball.status.knockbackTimer - deltaTime);
  ball.status.armorReflectCooldown = Math.max(0, ball.status.armorReflectCooldown - deltaTime);
  ball.status.telegraphTimer = Math.max(0, ball.status.telegraphTimer - deltaTime);
  ball.status.dashTimer = Math.max(0, ball.status.dashTimer - deltaTime);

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
  return getArchetype(ball.archetypeId).contactDamage + (ball.status.contactDamageBonus || 0);
}

export function getFortifyReflectDamage(state) {
  return FORTIFY_REFLECT_DAMAGE + 2 * (state?.scaleTier || 0);
}

export function getScaleTier(elapsed = 0) {
  return Math.max(
    0,
    Math.min(MAX_SCALE_TIER, Math.floor((elapsed + 1e-8) / SCALE_INTERVAL_SECONDS))
  );
}

export function getDetonateRadius(scaleTier = 0) {
  return DETONATE_RADIUS + 20 * Math.max(0, Math.min(MAX_SCALE_TIER, scaleTier));
}

export function getAbilityHudStat(archetypeId, abilityId, scaleTier = 0) {
  const tier = Math.max(0, Math.min(MAX_SCALE_TIER, scaleTier));
  const stats = {
    vanguard: { dash: String(14 + 3 * tier), fortify: String(4 + 2 * tier) },
    frost: { nova: String(NOVA_RADIUS + 25 * tier) + "px", shard: "x" + (1 + tier) },
    leech: { siphon: (6 + 2 * tier) + "/" + (3 + tier), tether: (2 + tier) + "/" + (2 + tier) },
    splitter: { mitosis: "x" + (CLONES_PER_MITOSIS + tier), detonate: String(getDetonateRadius(tier)) + "px" },
    titan: { shockwave: String(9 + 3 * tier), ironclad: String(TITAN_SHIELD_HP + 4 * tier) }
  };
  return stats[archetypeId]?.[abilityId] ?? "";
}
