const VANGUARD_DASH_MULTIPLIER = 2.3;
const VANGUARD_TELEGRAPH_SECONDS = 0.15;
const VANGUARD_DASH_SECONDS = 0.4;
const VANGUARD_ARMOR_SECONDS = 2;
const VANGUARD_REFLECT_DAMAGE = 4;
const FROST_NOVA_RADIUS = 145;
const FROST_NOVA_SECONDS = 0.35;
const FROST_NOVA_DAMAGE = 8;
const FROST_NOVA_SLOW = 0.55;
const FROST_NOVA_SLOW_SECONDS = 2;
const FROST_SHARD_SPEED = 650;
const FROST_SHARD_RADIUS = 7;
const FROST_SHARD_DAMAGE = 6;
const FROST_SHARD_SLOW = 0.7;
const FROST_SHARD_SLOW_SECONDS = 0.8;

function updateWinner(state) {
  const [one, two] = state.balls;
  if (one.hp <= 0 && two.hp <= 0) {
    state.winner = "DRAW";
  } else if (one.hp <= 0) {
    state.winner = "PLAYER 02 WINS";
  } else if (two.hp <= 0) {
    state.winner = "PLAYER 01 WINS";
  }
}

export function applyDamage(state, attacker, target, rawDamage) {
  if (state.winner || target.hp <= 0) return 0;

  const damageMultiplier = target.status.armorTimer > 0 ? 0.5 : 1;
  const appliedDamage = rawDamage * damageMultiplier;
  target.hp = Math.max(0, Number((target.hp - appliedDamage).toFixed(2)));
  return appliedDamage;
}

export function updateCombatWinner(state) {
  updateWinner(state);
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
    .map((effect) => ({
      ...effect,
      remaining: Math.max(0, effect.remaining - dt)
    }))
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
  const speed = ball.baseSpeed * VANGUARD_DASH_MULTIPLIER *
    ball.status.speedMultiplier;

  ball.vx = directionX * speed;
  ball.vy = directionY * speed;
  abilityState.phase = "dash";
  abilityState.phaseTimer = VANGUARD_DASH_SECONDS;
  abilityState.dashHit = false;
  ball.status.telegraphTimer = 0;
  ball.status.dashTimer = VANGUARD_DASH_SECONDS;
}

function updateDash(context, abilityState, dt) {
  const { ball, opponent } = context;

  if (abilityState.phase === "telegraph") {
    abilityState.phaseTimer = Math.max(0, abilityState.phaseTimer - dt);
    if (abilityState.phaseTimer < 1e-9) abilityState.phaseTimer = 0;
    ball.status.telegraphTimer = abilityState.phaseTimer;

    if (abilityState.phaseTimer === 0) {
      beginDash(context, abilityState);
    }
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
  ball.status.armorTimer = VANGUARD_ARMOR_SECONDS;
  ball.status.armorReflectCooldown = 0;
}

function castFrostNova({ ball }, abilityState) {
  abilityState.effect = {
    type: "nova",
    elapsed: 0,
    duration: FROST_NOVA_SECONDS,
    radius: 0,
    maxRadius: FROST_NOVA_RADIUS,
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
    applyDamage(state, ball, opponent, FROST_NOVA_DAMAGE);
    applySlow(opponent, FROST_NOVA_SLOW, FROST_NOVA_SLOW_SECONDS);
    updateCombatWinner(state);
  }

  if (effect.elapsed >= effect.duration) {
    abilityState.effect = null;
  }
}

function castIceShard({ ball, opponent, state }) {
  const dx = opponent.x - ball.x;
  const dy = opponent.y - ball.y;
  const distance = Math.hypot(dx, dy);
  const directionX = distance > 0.0001 ? dx / distance : 1;
  const directionY = distance > 0.0001 ? dy / distance : 0;
  const launchDistance = ball.radius + FROST_SHARD_RADIUS + 3;

  state.projectiles.push({
    id: state.nextProjectileId++,
    ownerId: ball.id,
    x: ball.x + directionX * launchDistance,
    y: ball.y + directionY * launchDistance,
    vx: directionX * FROST_SHARD_SPEED,
    vy: directionY * FROST_SHARD_SPEED,
    radius: FROST_SHARD_RADIUS,
    color: "#91A9BE",
    outline: "#B5C6D5",
    damage: FROST_SHARD_DAMAGE,
    slowMultiplier: FROST_SHARD_SLOW,
    slowDuration: FROST_SHARD_SLOW_SECONDS
  });
}

const noAbilityUpdate = () => {};
const noWallBounceEffect = () => {};

export const ARCHETYPES = Object.freeze({
  vanguard: Object.freeze({
    id: "vanguard",
    name: "Vanguard",
    color: "#C84B4B",
    outline: "#D97878",
    maxHp: 100,
    radius: 40.8,
    baseSpeed: 275,
    abilities: Object.freeze([
      Object.freeze({
        id: "dash",
        name: "Dash",
        shortName: "DASH",
        cooldown: 3.5,
        isActive: (ball, state) => state.phase !== "idle",
        onCast(context, state) {
          state.phase = "telegraph";
          state.phaseTimer = VANGUARD_TELEGRAPH_SECONDS;
          state.dashHit = false;
          context.ball.status.telegraphTimer = VANGUARD_TELEGRAPH_SECONDS;
        },
        onUpdate: updateDash,
        onHit: dashOnHit
      }),
      Object.freeze({
        id: "fortify",
        name: "Fortify",
        shortName: "FORTIFY",
        cooldown: 6,
        isActive: (ball) => ball.status.armorTimer > 0,
        onCast: castFortify,
        onUpdate: noAbilityUpdate
      })
    ]),
    hooks: Object.freeze({ onWallBounce: noWallBounceEffect })
  }),
  frost: Object.freeze({
    id: "frost",
    name: "Frost",
    color: "#5B82A6",
    outline: "#86A2BC",
    maxHp: 100,
    radius: 40.8,
    baseSpeed: 275,
    abilities: Object.freeze([
      Object.freeze({
        id: "nova",
        name: "Frost Nova",
        shortName: "NOVA",
        cooldown: 4,
        isActive: (ball, state) => Boolean(state.effect),
        onCast: castFrostNova,
        onUpdate: updateFrostNova
      }),
      Object.freeze({
        id: "shard",
        name: "Ice Shard",
        shortName: "SHARD",
        cooldown: 2.8,
        isActive: () => false,
        onCast: castIceShard,
        onUpdate: noAbilityUpdate
      })
    ]),
    hooks: Object.freeze({ onWallBounce: noWallBounceEffect })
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
  ball.status.armorReflectCooldown = Math.max(
    0,
    ball.status.armorReflectCooldown - deltaTime
  );
  ball.status.telegraphTimer = Math.max(0, ball.status.telegraphTimer - deltaTime);
  ball.status.dashTimer = Math.max(0, ball.status.dashTimer - deltaTime);

  const archetype = getArchetype(ball.archetypeId);
  archetype.abilities.forEach((definition, index) => {
    const abilityState = ball.abilities[index];
    const context = { ball, opponent, state, dt: deltaTime, archetype };

    abilityState.flashTimer = Math.max(0, abilityState.flashTimer - deltaTime);
    definition.onUpdate?.(context, abilityState, deltaTime);

    abilityState.cooldownRemaining = Math.max(
      0,
      abilityState.cooldownRemaining - deltaTime
    );
    if (abilityState.cooldownRemaining < 1e-9) {
      abilityState.cooldownRemaining = 0;
    }

    if (
      abilityState.cooldownRemaining === 0 &&
      !definition.isActive(ball, abilityState)
    ) {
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

export const FORTIFY_REFLECT_DAMAGE = VANGUARD_REFLECT_DAMAGE;
