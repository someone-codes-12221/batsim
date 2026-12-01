import {
  applyDamage,
  applySlow,
  createAbilityStates,
  FORTIFY_REFLECT_DAMAGE,
  getAbilityHitDamage,
  getArchetype,
  updateCombatWinner,
  updateAbilities
} from "./abilities.js?v=2";

export const ARENA_WIDTH = 540;
export const ARENA_HEIGHT = 540;
export const FIXED_STEP = 1 / 120;

const MIN_SPEED = 145;
const MAX_SPEED = 360;
const CONTACT_DAMAGE = 5;
const CONTACT_DAMAGE_COOLDOWN = 0.25;
const VANGUARD_DASH_MULTIPLIER = 2.3;
const FORTIFY_REFLECT_COOLDOWN = 0.25;
const SPAWN_GAP = 14;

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
    abilities: createAbilityStates(archetype),
    status: {
      speedMultiplier: 1,
      slowEffects: [],
      armorTimer: 0,
      armorReflectCooldown: 0,
      dashTimer: 0,
      telegraphTimer: 0
    }
  };
}

function getSpawnPositions(width, height, radiusOne, radiusTwo) {
  const usableWidth = Math.max(0, width - radiusOne - radiusTwo);
  const usableHeight = Math.max(0, height - radiusOne - radiusTwo);
  const first = {
    x: radiusOne + usableWidth * 0.28,
    y: radiusOne + usableHeight * 0.28
  };
  const second = {
    x: radiusOne + usableWidth * 0.72,
    y: radiusOne + usableHeight * 0.72
  };

  const requiredDistance = radiusOne + radiusTwo + SPAWN_GAP;
  if (Math.hypot(second.x - first.x, second.y - first.y) < requiredDistance) {
    first.x = radiusOne + SPAWN_GAP / 2;
    first.y = radiusOne + SPAWN_GAP / 2;
    second.x = width - radiusTwo - SPAWN_GAP / 2;
    second.y = height - radiusTwo - SPAWN_GAP / 2;
  }

  return [first, second];
}

export function createInitialState(width = ARENA_WIDTH, height = ARENA_HEIGHT) {
  const archetypeOne = getArchetype("vanguard");
  const archetypeTwo = getArchetype("frost");
  const [spawnOne, spawnTwo] = getSpawnPositions(
    width,
    height,
    archetypeOne.radius,
    archetypeTwo.radius
  );

  return {
    balls: [
      makeBall(1, spawnOne.x, spawnOne.y, "vanguard"),
      makeBall(2, spawnTwo.x, spawnTwo.y, "frost")
    ],
    projectiles: [],
    nextProjectileId: 1,
    damageCooldown: 0,
    elapsed: 0,
    winner: null
  };
}

function clampBallSpeed(ball) {
  const speed = Math.hypot(ball.vx, ball.vy);
  const dashActive = ball.status.dashTimer > 0;
  const speedMultiplier = Math.max(0.1, ball.status.speedMultiplier);
  const targetSpeed = Math.max(
    MIN_SPEED,
    Math.min(
      dashActive ? ball.baseSpeed * VANGUARD_DASH_MULTIPLIER : MAX_SPEED,
      ball.baseSpeed *
        (dashActive ? VANGUARD_DASH_MULTIPLIER : 1) *
        speedMultiplier
    )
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

function separateBalls(a, b, nx, ny, overlap) {
  const correction = overlap * 0.5 + 0.01;
  a.x -= nx * correction;
  a.y -= ny * correction;
  b.x += nx * correction;
  b.y += ny * correction;
}

function reflectFortifyDamage(state, defender, attacker) {
  if (
    defender.status.armorTimer <= 0 ||
    defender.status.armorReflectCooldown > 0 ||
    state.winner
  ) {
    return;
  }

  defender.status.armorReflectCooldown = FORTIFY_REFLECT_COOLDOWN;
  applyDamage(state, defender, attacker, FORTIFY_REFLECT_DAMAGE);
}

function resolveBallCollision(state) {
  const [a, b] = state.balls;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minimumDistance = a.radius + b.radius;
  const distanceSquared = dx * dx + dy * dy;

  if (distanceSquared >= minimumDistance * minimumDistance) return;

  const distance = Math.sqrt(distanceSquared);
  const nx = distance > 0.0001 ? dx / distance : 1;
  const ny = distance > 0.0001 ? dy / distance : 0;
  separateBalls(a, b, nx, ny, minimumDistance - distance);

  const relativeNormalSpeed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (relativeNormalSpeed < 0 && !state.winner) {
    a.vx += relativeNormalSpeed * nx;
    a.vy += relativeNormalSpeed * ny;
    b.vx -= relativeNormalSpeed * nx;
    b.vy -= relativeNormalSpeed * ny;

    // Dash impact damage can land even during the ordinary contact cooldown.
    const specialDamageToB = getAbilityHitDamage(a, b, state);
    const specialDamageToA = getAbilityHitDamage(b, a, state);
    const contactReady = state.damageCooldown <= 0;

    if (specialDamageToB !== null) {
      applyDamage(state, a, b, specialDamageToB);
    } else if (contactReady) {
      applyDamage(state, a, b, CONTACT_DAMAGE);
    }

    if (specialDamageToA !== null) {
      applyDamage(state, b, a, specialDamageToA);
    } else if (contactReady) {
      applyDamage(state, b, a, CONTACT_DAMAGE);
    }

    if (contactReady) {
      state.damageCooldown = CONTACT_DAMAGE_COOLDOWN;
    }

    // Fortify reflects once per short impact window, even if base damage is cooling down.
    reflectFortifyDamage(state, a, b);
    reflectFortifyDamage(state, b, a);
    updateCombatWinner(state);
  }

  clampBallSpeed(a);
  clampBallSpeed(b);
}

function updateProjectiles(state, dt, width, height) {
  const remaining = [];

  for (const projectile of state.projectiles) {
    projectile.x += projectile.vx * dt;
    projectile.y += projectile.vy * dt;

    const outsideWall =
      projectile.x - projectile.radius < 0 ||
      projectile.x + projectile.radius > width ||
      projectile.y - projectile.radius < 0 ||
      projectile.y + projectile.radius > height;
    if (outsideWall) continue;

    const target = state.balls.find((ball) => ball.id !== projectile.ownerId);
    if (!target) continue;

    const distance = Math.hypot(target.x - projectile.x, target.y - projectile.y);
    if (distance <= target.radius + projectile.radius) {
      const owner = state.balls.find((ball) => ball.id === projectile.ownerId);
      if (owner) {
        applyDamage(state, owner, target, projectile.damage);
        applySlow(target, projectile.slowMultiplier, projectile.slowDuration);
        updateCombatWinner(state);
      }
      continue;
    }

    remaining.push(projectile);
  }

  state.projectiles = remaining;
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

  const dt = Math.min(deltaTime, 0.05);
  state.elapsed += dt;
  state.damageCooldown = Math.max(0, state.damageCooldown - dt);

  for (let index = 0; index < state.balls.length; index += 1) {
    updateAbilities(
      state.balls[index],
      state.balls[1 - index],
      state,
      dt
    );
    if (state.winner) return;
  }

  updateProjectiles(state, dt, width, height);
  if (state.winner) return;

  for (const ball of state.balls) {
    clampBallSpeed(ball);

    if (ball.status.telegraphTimer <= 0) {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
    }

    resolveWallCollision(ball, width, height, state);
    clampBallSpeed(ball);
  }

  resolveBallCollision(state);

  for (const ball of state.balls) {
    resolveWallCollision(ball, width, height, state);
    clampBallSpeed(ball);
  }
}
