const VANGUARD_DASH_MULTIPLIER = 2.3;
const VANGUARD_TELEGRAPH_SECONDS = 0.15;
const VANGUARD_DASH_SECONDS = 0.4;
const FROST_SHOCKWAVE_RADIUS = 145;
const FROST_SHOCKWAVE_SECONDS = 0.35;
const FROST_SLOW_MULTIPLIER = 0.55;
const FROST_SLOW_SECONDS = 2;

function applyAbilityDamage(state, attacker, target, amount) {
  if (state.winner || target.hp <= 0) return;

  target.hp = Math.max(0, target.hp - amount);
  if (target.hp === 0) {
    if (state.balls.every((ball) => ball.hp <= 0)) {
      state.winner = "DRAW";
    } else {
      state.winner = attacker.id === 1 ? "PLAYER 01 WINS" : "PLAYER 02 WINS";
    }
  }
}

function castVanguard({ ball, opponent }) {
  const dx = opponent.x - ball.x;
  const dy = opponent.y - ball.y;
  const distance = Math.hypot(dx, dy);
  const directionX = distance > 0.0001 ? dx / distance : 1;
  const directionY = distance > 0.0001 ? dy / distance : 0;
  const dashSpeed =
    ball.baseSpeed * VANGUARD_DASH_MULTIPLIER * ball.status.speedMultiplier;

  ball.vx = directionX * dashSpeed;
  ball.vy = directionY * dashSpeed;
  ball.ability.phase = "dash";
  ball.ability.phaseTimer = VANGUARD_DASH_SECONDS;
  ball.ability.dashHit = false;
  ball.status.telegraphTimer = 0;
  ball.status.dashTimer = VANGUARD_DASH_SECONDS;
}

function updateVanguard(context) {
  const { ball, opponent, dt, archetype } = context;
  const ability = ball.ability;

  if (ability.phase === "telegraph") {
    ability.cooldownRemaining = Math.max(0, ability.cooldownRemaining - dt);
    ability.phaseTimer = Math.max(0, ability.phaseTimer - dt);
    if (ability.phaseTimer < 1e-9) ability.phaseTimer = 0;
    ball.status.telegraphTimer = ability.phaseTimer;

    if (ability.phaseTimer <= 0) {
      archetype.hooks.onCast(context);
    }
    return;
  }

  if (ability.phase === "dash") {
    ability.phaseTimer = Math.max(0, ability.phaseTimer - dt);
    if (ability.phaseTimer < 1e-9) ability.phaseTimer = 0;
    ball.status.dashTimer = ability.phaseTimer;
    ability.cooldownRemaining = Math.max(0, ability.cooldownRemaining - dt);

    if (ability.phaseTimer <= 0) {
      ability.phase = "cooldown";
      ball.status.dashTimer = 0;
    }
    return;
  }

  ball.status.telegraphTimer = 0;
  ball.status.dashTimer = 0;
  ability.cooldownRemaining = Math.max(0, ability.cooldownRemaining - dt);
  if (ability.cooldownRemaining < 1e-9) ability.cooldownRemaining = 0;

  if (ability.cooldownRemaining <= 0) {
    ability.phase = "telegraph";
    ability.cooldownRemaining = archetype.cooldown;
    ability.phaseTimer = VANGUARD_TELEGRAPH_SECONDS;
    ball.status.telegraphTimer = VANGUARD_TELEGRAPH_SECONDS;
  }
}

function vanguardOnHit({ ball }) {
  if (ball.ability.phase !== "dash" || ball.ability.dashHit) {
    return null;
  }

  ball.ability.dashHit = true;
  return 14;
}

function castFrost({ ball, archetype }) {
  ball.ability.cooldownRemaining = archetype.cooldown;
  ball.ability.effect = {
    type: "shockwave",
    elapsed: 0,
    duration: FROST_SHOCKWAVE_SECONDS,
    radius: 0,
    maxRadius: FROST_SHOCKWAVE_RADIUS,
    hit: false
  };
}

function updateFrost(context) {
  const { ball, opponent, state, dt, archetype } = context;
  const ability = ball.ability;
  const effect = ability.effect;

  if (effect) {
    const previousRadius = effect.radius;
    effect.elapsed = Math.min(effect.duration, effect.elapsed + dt);
    effect.radius =
      effect.maxRadius * (effect.elapsed / effect.duration);

    const distance = Math.hypot(opponent.x - ball.x, opponent.y - ball.y);
    const waveHasReachedOpponent =
      distance - opponent.radius <= effect.radius &&
      distance + opponent.radius >= previousRadius;

    if (!effect.hit && waveHasReachedOpponent) {
      effect.hit = true;
      applyAbilityDamage(state, ball, opponent, 8);
      opponent.status.speedMultiplier = Math.min(
        opponent.status.speedMultiplier,
        FROST_SLOW_MULTIPLIER
      );
      opponent.status.slowTimer = Math.max(
        opponent.status.slowTimer,
        FROST_SLOW_SECONDS
      );
    }

    if (effect.elapsed >= effect.duration) {
      ability.effect = null;
    }
  }

  ability.cooldownRemaining = Math.max(0, ability.cooldownRemaining - dt);
  if (ability.cooldownRemaining <= 0) {
    archetype.hooks.onCast(context);
  }
}

const noSpecialHit = () => null;
const noWallBounceEffect = () => {};

export const ARCHETYPES = Object.freeze({
  vanguard: Object.freeze({
    id: "vanguard",
    name: "Vanguard",
    color: "#C84B4B",
    outline: "#D97878",
    cooldownColor: "#C97878",
    maxHp: 100,
    radius: 34,
    baseSpeed: 275,
    cooldown: 3.5,
    hooks: Object.freeze({
      onUpdate: updateVanguard,
      onCast: castVanguard,
      onHit: vanguardOnHit,
      onWallBounce: noWallBounceEffect
    })
  }),
  frost: Object.freeze({
    id: "frost",
    name: "Frost",
    color: "#5B82A6",
    outline: "#86A2BC",
    cooldownColor: "#7897B3",
    maxHp: 100,
    radius: 34,
    baseSpeed: 275,
    cooldown: 4,
    hooks: Object.freeze({
      onUpdate: updateFrost,
      onCast: castFrost,
      onHit: noSpecialHit,
      onWallBounce: noWallBounceEffect
    })
  })
});

export function getArchetype(archetypeId) {
  return ARCHETYPES[archetypeId] ?? ARCHETYPES.vanguard;
}

export function createAbilityState(archetype) {
  return {
    cooldownRemaining: archetype.cooldown,
    phase: "cooldown",
    phaseTimer: 0,
    dashHit: false,
    effect: null
  };
}

export function updateAbility(ball, opponent, state, deltaTime) {
  if (ball.status.slowTimer > 0) {
    ball.status.slowTimer = Math.max(0, ball.status.slowTimer - deltaTime);
    if (ball.status.slowTimer === 0) {
      ball.status.speedMultiplier = 1;
    }
  }

  const archetype = getArchetype(ball.archetypeId);
  archetype.hooks.onUpdate({
    ball,
    opponent,
    state,
    dt: deltaTime,
    archetype
  });
}
