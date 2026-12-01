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
const TETHER_RANGE = 240;
const TETHER_BREAK_RANGE = 260;
const TETHER_DURATION = 2;
const TETHER_TICK = 0.5;

const CLONE_RADIUS = 10;
const CLONE_HP = 15;
const CLONE_SPEED = 390;
const CLONE_CONTACT_DAMAGE = 5;
const MAX_CLONES = 4;
const DETONATE_RADIUS = 75;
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

export function applyDamage(state, attacker, target, rawDamage) {
  if (state.winner || target.hp <= 0 || rawDamage <= 0) return 0;

  let remainingDamage = rawDamage;

  // Titan's absorb shield is consumed before damage reaches health.
  if (target.status.shieldTimer > 0 && target.status.shieldHp > 0) {
    const absorbed = Math.min(target.status.shieldHp, remainingDamage);
    target.status.shieldHp -= absorbed;
    remainingDamage -= absorbed;
  }

  // Vanguard's Fortify reduces any damage that gets through by half.
  if (target.status.armorTimer > 0) {
    remainingDamage *= 0.5;
  }

  const appliedDamage = Math.min(target.hp, remainingDamage);
  target.hp = Math.max(0, Number((target.hp - appliedDamage).toFixed(2)));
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
  ball.status.slowEffects = ball.status.slowEffects
    .map((effect) => ({ ...effect, remaining: Math.max(0, effect.remaining - dt) }))
    .filter((effect) => effect.remaining > 0);

  ball.status.speedMultiplier = ball.status.slowEffects.length
    ? Math.min(1, ...ball.status.slowEffects.map((effect) => effect.multiplier))
    : 1;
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

function dashOnHit({ ball }, abilityState) {
  if (abilityState.phase !== "dash" || abilityState.dashHit) return null;
  abilityState.dashHit = true;
  return 14;
}

function castFortify({ ball }) {
  ball.status.armorTimer = FORTIFY_DURATION;
  ball.status.armorReflectCooldown = 0;
}

function castFrostNova({ ball }, abilityState) {
  abilityState.effect = {
    type: "nova",
    elapsed: 0,
    duration: NOVA_DURATION,
    radius: 0,
    maxRadius: NOVA_RADIUS,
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
  const distance = Math.hypot(opponent.x - ball.x, opponent.y - ball.y);
  const waveReachedOpponent =
    distance - opponent.radius <= effect.radius &&
    distance + opponent.radius >= previousRadius;

  if (!effect.hit && waveReachedOpponent) {
    effect.hit = true;
    applyDamage(state, ball, opponent, NOVA_DAMAGE);
    applySlow(opponent, NOVA_SLOW_MULTIPLIER, NOVA_SLOW_DURATION);
    updateWinner(state);
  }

  if (effect.elapsed >= effect.duration) abilityState.effect = null;
}

function castIceShard({ ball, opponent, state }) {
  const dx = opponent.x - ball.x;
  const dy = opponent.y - ball.y;
  const distance = Math.hypot(dx, dy);
  const directionX = distance > 0.0001 ? dx / distance : 1;
  const directionY = distance > 0.0001 ? dy / distance : 0;
  const launchDistance = ball.radius + SHARD_RADIUS + 3;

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

function castSiphonOrb({ ball, opponent, state }) {
  const dx = opponent.x - ball.x;
  const dy = opponent.y - ball.y;
  const distance = Math.hypot(dx, dy);
  const directionX = distance > 0.0001 ? dx / distance : 1;
  const directionY = distance > 0.0001 ? dy / distance : 0;
  state.projectiles.push({
    id: state.nextProjectileId++,
    type: "siphon",
    ownerId: ball.id,
    x: ball.x + directionX * (ball.radius + LEECH_ORB_RADIUS + 4),
    y: ball.y + directionY * (ball.radius + LEECH_ORB_RADIUS + 4),
    vx: directionX * LEECH_ORB_SPEED,
    vy: directionY * LEECH_ORB_SPEED,
    speed: LEECH_ORB_SPEED,
    turnRate: 6.5,
    lifetime: LEECH_ORB_LIFETIME,
    radius: LEECH_ORB_RADIUS,
    color: "#A87896",
    outline: "#C59DB4",
    damage: 7,
    heal: 7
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

  const distance = Math.hypot(opponent.x - ball.x, opponent.y - ball.y);
  if (distance > TETHER_BREAK_RANGE || tether.targetId !== opponent.id) {
    ball.status.tether = null;
    return;
  }

  tether.remaining = Math.max(0, tether.remaining - dt);
  if (tether.remaining < 1e-9) tether.remaining = 0;
  tether.tickTimer -= dt;

  // Include the final scheduled pulse at the two-second endpoint.
  while (tether.tickTimer <= 1e-9) {
    applyDamage(state, ball, opponent, 3);
    healBall(ball, 3);
    updateWinner(state);
    tether.tickTimer += TETHER_TICK;
  }

  if (tether.remaining <= 0 || state.winner) ball.status.tether = null;
}

function castMitosis({ ball, state }) {
  const available = Math.max(0, MAX_CLONES - state.clones.length);
  const count = Math.min(2, available);
  const towardCenter = Math.atan2(
    state.height / 2 - ball.y,
    state.width / 2 - ball.x
  );
  const offset = ball.radius + CLONE_RADIUS + 4;

  for (let index = 0; index < count; index += 1) {
    // Spawn the pair on separated inward-facing arcs so edge spawns stay clear.
    const angle = towardCenter + (index === 0 ? -0.55 : 0.55);
    const x = Math.max(
      CLONE_RADIUS,
      Math.min(state.width - CLONE_RADIUS, ball.x + Math.cos(angle) * offset)
    );
    const y = Math.max(
      CLONE_RADIUS,
      Math.min(state.height - CLONE_RADIUS, ball.y + Math.sin(angle) * offset)
    );
    const launchAngle = angle + (index === 0 ? -0.45 : 0.45);
    state.clones.push({
      id: state.nextCloneId++,
      ownerId: ball.id,
      x,
      y,
      vx: Math.cos(launchAngle) * CLONE_SPEED,
      vy: Math.sin(launchAngle) * CLONE_SPEED,
      radius: CLONE_RADIUS,
      hp: CLONE_HP,
      color: "#C9974A",
      outline: "#E0B977"
    });
  }
}

function castDetonate({ ball, opponent, state }) {
  const ownedClones = state.clones.filter((clone) => clone.ownerId === ball.id);
  if (ownedClones.length === 0) {
    ball.status.speedBoostTimer = 1.5;
    ball.status.speedBoostMultiplier = 1.5;
    return;
  }

  for (const clone of ownedClones) {
    const distance = Math.hypot(opponent.x - clone.x, opponent.y - clone.y);
    state.effects.push({
      type: "detonate",
      x: clone.x,
      y: clone.y,
      radius: DETONATE_RADIUS,
      elapsed: 0,
      duration: 0.22,
      color: "#C9974A"
    });
    if (distance <= DETONATE_RADIUS + opponent.radius) {
      applyDamage(state, ball, opponent, DETONATE_DAMAGE);
    }
  }

  state.clones = state.clones.filter((clone) => clone.ownerId !== ball.id);
  updateWinner(state);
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
  const distance = Math.hypot(dx, dy);
  const waveReachedOpponent =
    distance - opponent.radius <= effect.radius &&
    distance + opponent.radius >= previousRadius;

  if (!effect.hit && waveReachedOpponent) {
    effect.hit = true;
    applyDamage(state, ball, opponent, TITAN_SHOCKWAVE_DAMAGE);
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

function castIronclad({ ball }) {
  const bonus = Math.min(
    TITAN_IRONCLAD_RADIUS_STEP,
    TITAN_IRONCLAD_MAX_RADIUS_BONUS - ball.status.radiusBonus
  );
  if (bonus > 0) {
    ball.status.radiusBonus += bonus;
    ball.radius = ball.baseRadius + ball.status.radiusBonus;
  }
  ball.status.contactDamageBonus += 1;
  ball.status.shieldHp = 12;
  ball.status.shieldTimer = TITAN_SHIELD_DURATION;
}

const noUpdate = () => {};
const noWallBounce = () => {};

export const ARCHETYPES = Object.freeze({
  vanguard: Object.freeze({
    id: "vanguard", name: "Vanguard", color: "#C84B4B", outline: "#D97878",
    maxHp: 100, radius: 40.8, baseSpeed: 275,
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
    maxHp: 100, radius: 40.8, baseSpeed: 275,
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
    maxHp: 100, radius: 40.8, baseSpeed: 275,
    abilities: Object.freeze([
      Object.freeze({
        id: "siphon", name: "Siphon Orb", shortName: "SIPHON", cooldown: 3.2,
        onCast: castSiphonOrb, onUpdate: noUpdate
      }),
      Object.freeze({
        id: "tether", name: "Drain Tether", shortName: "TETHER", cooldown: 6.5,
        isActive: (ball) => Boolean(ball.status.tether),
        canCast: ({ ball, opponent }) => Math.hypot(opponent.x - ball.x, opponent.y - ball.y) <= TETHER_RANGE,
        onCast: castDrainTether, onUpdate: updateDrainTether
      })
    ]),
    hooks: Object.freeze({ onWallBounce: noWallBounce })
  }),
  splitter: Object.freeze({
    id: "splitter", name: "Splitter", color: "#C9974A", outline: "#E0B977",
    maxHp: 100, radius: 40.8, baseSpeed: 275,
    abilities: Object.freeze([
      Object.freeze({
        id: "mitosis", name: "Mitosis", shortName: "MITOSIS", cooldown: 4.5,
        canCast: ({ state }) => state.clones.length < MAX_CLONES,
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
    maxHp: 100, radius: 40.8, baseSpeed: 275,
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

export function getArchetypeContactDamage(ball, baseDamage) {
  return baseDamage + (ball.status.contactDamageBonus || 0);
}

export function getFortifyReflectDamage() {
  return FORTIFY_REFLECT_DAMAGE;
}
