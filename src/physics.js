import {
  createAbilityState,
  getArchetype,
  updateAbility
} from "./abilities.js?v=1";

export const ARENA_WIDTH = 540;
export const ARENA_HEIGHT = 540;
export const FIXED_STEP = 1 / 120;

const MIN_SPEED = 145;
const MAX_SPEED = 360;
const CONTACT_DAMAGE = 5;
const DAMAGE_COOLDOWN = 0.25;
const VANGUARD_DASH_MULTIPLIER = 2.3;

function makeBall(id, x, y, archetypeId) {
  const archetype = getArchetype(archetypeId);
  const angle = Math.random() * Math.PI * 2;

  return {
    id,
    archetypeId: archetype.id,
    name: archetype.name,
    x,
    y,
    vx: Math.cos(angle) * archetype.baseSpeed,
    vy: Math.sin(angle) * archetype.baseSpeed,
    radius: archetype.radius,
    hp: archetype.maxHp,
    maxHp: archetype.maxHp,
    baseSpeed: archetype.baseSpeed,
    color: archetype.color,
    outline: archetype.outline,
    ability: createAbilityState(archetype),
    status: {
      speedMultiplier: 1,
      slowTimer: 0,
      dashTimer: 0,
      telegraphTimer: 0
    }
  };
}

export function createInitialState(width = ARENA_WIDTH, height = ARENA_HEIGHT) {
  return {
    balls: [
      makeBall(1, width * 0.28, height * 0.28, "vanguard"),
      makeBall(2, width * 0.72, height * 0.72, "frost")
    ],
    damageCooldown: 0,
    elapsed: 0,
    winner: null
  };
}

function clampBallSpeed(ball) {
  const speed = Math.hypot(ball.vx, ball.vy);
  const dashActive = ball.status.dashTimer > 0;
  const speedMultiplier = Math.max(0.1, ball.status.speedMultiplier);
  const requestedSpeed =
    ball.baseSpeed * (dashActive ? VANGUARD_DASH_MULTIPLIER : 1) *
    speedMultiplier;
  const maximumSpeed = dashActive
    ? ball.baseSpeed * VANGUARD_DASH_MULTIPLIER
    : MAX_SPEED;
  const targetSpeed = Math.max(
    MIN_SPEED,
    Math.min(maximumSpeed, requestedSpeed)
  );

  if (!Number.isFinite(speed) || speed < 0.0001) {
    ball.vx = targetSpeed;
    ball.vy = 0;
    return;
  }

  if (Math.abs(targetSpeed - speed) > 0.0001) {
    const scale = targetSpeed / speed;
    ball.vx *= scale;
    ball.vy *= scale;
  }
}

function resolveWallCollision(ball, width, height, state) {
  const left = ball.radius;
  const right = width - ball.radius;
  const top = ball.radius;
  const bottom = height - ball.radius;
  let bounced = false;

  if (ball.x < left) {
    ball.x = left;
    ball.vx = Math.abs(ball.vx);
    bounced = true;
  } else if (ball.x > right) {
    ball.x = right;
    ball.vx = -Math.abs(ball.vx);
    bounced = true;
  }

  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy);
    bounced = true;
  } else if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy);
    bounced = true;
  }

  if (bounced) {
    getArchetype(ball.archetypeId).hooks.onWallBounce({ ball, state });
  }
}

function updateWinner(state) {
  const [a, b] = state.balls;

  if (a.hp <= 0 && b.hp <= 0) {
    state.winner = "DRAW";
  } else if (a.hp <= 0) {
    state.winner = "PLAYER 02 WINS";
  } else if (b.hp <= 0) {
    state.winner = "PLAYER 01 WINS";
  }
}

function getSpecialHitDamage(attacker, opponent, state) {
  const hook = getArchetype(attacker.archetypeId).hooks.onHit;
  const specialDamage = hook({ ball: attacker, opponent, state });
  return Number.isFinite(specialDamage) ? Math.max(0, specialDamage) : null;
}

function resolveBallCollision(state) {
  const [a, b] = state.balls;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minimumDistance = a.radius + b.radius;
  const distanceSquared = dx * dx + dy * dy;

  if (distanceSquared >= minimumDistance * minimumDistance) {
    return;
  }

  const distance = Math.sqrt(distanceSquared);
  const nx = distance > 0.0001 ? dx / distance : 1;
  const ny = distance > 0.0001 ? dy / distance : 0;

  // Separate overlap so the balls cannot remain stuck together.
  const overlap = minimumDistance - distance;
  const correction = overlap * 0.5 + 0.01;
  a.x -= nx * correction;
  a.y -= ny * correction;
  b.x += nx * correction;
  b.y += ny * correction;

  // Equal-mass, perfectly elastic collision (coefficient of restitution = 1).
  const relativeNormalSpeed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (relativeNormalSpeed < 0) {
    a.vx += relativeNormalSpeed * nx;
    a.vy += relativeNormalSpeed * ny;
    b.vx -= relativeNormalSpeed * nx;
    b.vy -= relativeNormalSpeed * ny;

    if (!state.winner) {
      // Special impacts are checked even during the ordinary contact cooldown.
      // This guarantees a dash hit lands without re-enabling repeated base damage.
      const specialDamageToB = getSpecialHitDamage(a, b, state);
      const specialDamageToA = getSpecialHitDamage(b, a, state);
      const contactReady = state.damageCooldown <= 0;

      if (
        contactReady ||
        specialDamageToB !== null ||
        specialDamageToA !== null
      ) {
        b.hp = Math.max(
          0,
          b.hp - (specialDamageToB ?? (contactReady ? CONTACT_DAMAGE : 0))
        );
        a.hp = Math.max(
          0,
          a.hp - (specialDamageToA ?? (contactReady ? CONTACT_DAMAGE : 0))
        );
        state.damageCooldown = DAMAGE_COOLDOWN;
        updateWinner(state);
      }
    }
  }

  clampBallSpeed(a);
  clampBallSpeed(b);
}

export function stepSimulation(
  state,
  deltaTime,
  width = ARENA_WIDTH,
  height = ARENA_HEIGHT
) {
  if (!state || state.winner || !Number.isFinite(deltaTime) || deltaTime <= 0) {
    return;
  }

  // Drop excess time after tab switches instead of advancing physics in one jump.
  const dt = Math.min(deltaTime, 0.05);
  state.elapsed += dt;
  state.damageCooldown = Math.max(0, state.damageCooldown - dt);

  for (let index = 0; index < state.balls.length; index += 1) {
    const ball = state.balls[index];
    const opponent = state.balls[1 - index];
    updateAbility(ball, opponent, state, dt);
    if (state.winner) return;
  }

  for (const ball of state.balls) {
    clampBallSpeed(ball);

    // Vanguard holds position during its short telegraph before the dash.
    if (ball.status.telegraphTimer <= 0) {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
    }

    resolveWallCollision(ball, width, height, state);
    clampBallSpeed(ball);
  }

  resolveBallCollision(state);

  // Keep any collision-separation correction inside the live canvas bounds.
  for (const ball of state.balls) {
    resolveWallCollision(ball, width, height, state);
    clampBallSpeed(ball);
  }
}
