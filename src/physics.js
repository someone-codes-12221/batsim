import {
  applyDamage,
  applySlow,
  createAbilityStates,
  getAbilityHitDamage,
  getArchetype,
  getArchetypeContactDamage,
  getFortifyReflectDamage,
  updateAbilities,
  updateCombatWinner,
  healBall
} from "./abilities.js?v=3";

export const ARENA_WIDTH = 540;
export const ARENA_HEIGHT = 540;
export const FIXED_STEP = 1 / 120;

const MIN_SPEED = 145;
const MAX_SPEED = 360;
const CONTACT_DAMAGE = 5;
const CONTACT_DAMAGE_COOLDOWN = 0.25;
const DASH_SPEED_MULTIPLIER = 2.3;
const FORTIFY_REFLECT_COOLDOWN = 0.25;
const CLONE_CONTACT_DAMAGE = 5;
const SHOCKWAVE_EFFECT_DURATION = 0.22;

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
    baseRadius: archetype.radius,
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
      shieldHp: 0,
      shieldTimer: 0,
      speedBoostTimer: 0,
      speedBoostMultiplier: 1,
      knockbackTimer: 0,
      knockbackSpeed: 0,
      telegraphTimer: 0,
      dashTimer: 0,
      radiusBonus: 0,
      contactDamageBonus: 0,
      tether: null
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
  const minDistance = radiusOne + radiusTwo + 14;

  if (Math.hypot(second.x - first.x, second.y - first.y) < minDistance) {
    first.x = radiusOne + 7;
    first.y = radiusOne + 7;
    second.x = width - radiusTwo - 7;
    second.y = height - radiusTwo - 7;
  }

  return [first, second];
}

export function createInitialState(
  width = ARENA_WIDTH,
  height = ARENA_HEIGHT,
  fighterOneId = "vanguard",
  fighterTwoId = "frost"
) {
  const archetypeOne = getArchetype(fighterOneId);
  const archetypeTwo = getArchetype(fighterTwoId);
  const [spawnOne, spawnTwo] = getSpawnPositions(
    width,
    height,
    archetypeOne.radius,
    archetypeTwo.radius
  );

  return {
    width,
    height,
    balls: [
      makeBall(1, spawnOne.x, spawnOne.y, archetypeOne.id),
      makeBall(2, spawnTwo.x, spawnTwo.y, archetypeTwo.id)
    ],
    projectiles: [],
    clones: [],
    effects: [],
    nextProjectileId: 1,
    nextCloneId: 1,
    damageCooldown: 0,
    elapsed: 0,
    winner: null
  };
}

function clampBallSpeed(ball) {
  const speed = Math.hypot(ball.vx, ball.vy);
  const dashActive = ball.status.dashTimer > 0;
  const boosted = ball.status.speedBoostTimer > 0;
  const requestedSpeed =
    ball.baseSpeed *
    ball.status.speedMultiplier *
    (dashActive ? DASH_SPEED_MULTIPLIER : 1) *
    (boosted ? ball.status.speedBoostMultiplier : 1);

  const minimumSpeed = ball.status.speedMultiplier < 1
    ? requestedSpeed
    : Math.min(MIN_SPEED, ball.baseSpeed);
  const targetSpeed = ball.status.knockbackTimer > 0
    ? ball.status.knockbackSpeed
    : Math.max(
        minimumSpeed,
        Math.min(
          dashActive
            ? ball.baseSpeed * DASH_SPEED_MULTIPLIER
            : boosted
              ? Math.max(MAX_SPEED, requestedSpeed)
              : MAX_SPEED,
          requestedSpeed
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
  ) return;

  defender.status.armorReflectCooldown = FORTIFY_REFLECT_COOLDOWN;
  applyDamage(state, defender, attacker, getFortifyReflectDamage());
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

    const specialDamageToB = getAbilityHitDamage(a, b, state);
    const specialDamageToA = getAbilityHitDamage(b, a, state);
    const contactReady = state.damageCooldown <= 0;

    if (specialDamageToB !== null) {
      applyDamage(state, a, b, specialDamageToB);
    } else if (contactReady) {
      applyDamage(state, a, b, getArchetypeContactDamage(a, CONTACT_DAMAGE));
    }

    if (specialDamageToA !== null) {
      applyDamage(state, b, a, specialDamageToA);
    } else if (contactReady) {
      applyDamage(state, b, a, getArchetypeContactDamage(b, CONTACT_DAMAGE));
    }

    if (contactReady) state.damageCooldown = CONTACT_DAMAGE_COOLDOWN;

    reflectFortifyDamage(state, a, b);
    reflectFortifyDamage(state, b, a);
    updateCombatWinner(state);
  }

  clampBallSpeed(a);
  clampBallSpeed(b);
}

function rotateTowards(currentAngle, targetAngle, maxStep) {
  let difference = ((targetAngle - currentAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  difference = Math.max(-maxStep, Math.min(maxStep, difference));
  return currentAngle + difference;
}

function updateProjectiles(state, dt, width, height) {
  const remaining = [];

  for (const projectile of state.projectiles) {
    const owner = state.balls.find((ball) => ball.id === projectile.ownerId);
    const target = state.balls.find((ball) => ball.id !== projectile.ownerId);
    if (!owner || !target) continue;

    if (Number.isFinite(projectile.lifetime)) {
      projectile.lifetime -= dt;
      if (projectile.lifetime <= 0) continue;
    }

    if (projectile.type === "siphon") {
      const desiredAngle = Math.atan2(target.y - projectile.y, target.x - projectile.x);
      const currentAngle = Math.atan2(projectile.vy, projectile.vx);
      const nextAngle = rotateTowards(currentAngle, desiredAngle, projectile.turnRate * dt);
      projectile.vx = Math.cos(nextAngle) * projectile.speed;
      projectile.vy = Math.sin(nextAngle) * projectile.speed;
    }

    projectile.x += projectile.vx * dt;
    projectile.y += projectile.vy * dt;

    const outsideWall =
      projectile.x - projectile.radius < 0 ||
      projectile.x + projectile.radius > width ||
      projectile.y - projectile.radius < 0 ||
      projectile.y + projectile.radius > height;

    if (outsideWall) {
      if (projectile.type === "siphon") {
        if (projectile.x - projectile.radius < 0 || projectile.x + projectile.radius > width) {
          projectile.vx *= -1;
          projectile.x = Math.max(projectile.radius, Math.min(width - projectile.radius, projectile.x));
        }
        if (projectile.y - projectile.radius < 0 || projectile.y + projectile.radius > height) {
          projectile.vy *= -1;
          projectile.y = Math.max(projectile.radius, Math.min(height - projectile.radius, projectile.y));
        }
      } else {
        continue;
      }
    }

    const distance = Math.hypot(target.x - projectile.x, target.y - projectile.y);
    if (distance <= target.radius + projectile.radius) {
      applyDamage(state, owner, target, projectile.damage);
      if (projectile.type === "siphon") {
        healBall(owner, projectile.heal);
      } else if (projectile.slowDuration) {
        applySlow(target, projectile.slowMultiplier, projectile.slowDuration);
      }
      updateCombatWinner(state);
      continue;
    }

    remaining.push(projectile);
  }

  state.projectiles = remaining;
}

function updateClones(state, dt, width, height) {
  const remaining = [];

  for (const clone of state.clones) {
    const owner = state.balls.find((ball) => ball.id === clone.ownerId);
    const target = state.balls.find((ball) => ball.id !== clone.ownerId);
    if (!owner || !target) continue;

    clone.x += clone.vx * dt;
    clone.y += clone.vy * dt;

    if (clone.x < clone.radius) {
      clone.x = clone.radius;
      clone.vx = Math.abs(clone.vx);
    } else if (clone.x > width - clone.radius) {
      clone.x = width - clone.radius;
      clone.vx = -Math.abs(clone.vx);
    }

    if (clone.y < clone.radius) {
      clone.y = clone.radius;
      clone.vy = Math.abs(clone.vy);
    } else if (clone.y > height - clone.radius) {
      clone.y = height - clone.radius;
      clone.vy = -Math.abs(clone.vy);
    }

    if (Math.hypot(target.x - clone.x, target.y - clone.y) <= target.radius + clone.radius) {
      applyDamage(state, owner, target, CLONE_CONTACT_DAMAGE);
      state.effects.push({
        type: "clone-burst",
        x: clone.x,
        y: clone.y,
        radius: 22,
        elapsed: 0,
        duration: 0.16,
        color: "#C9974A"
      });
      updateCombatWinner(state);
      continue;
    }

    remaining.push(clone);
  }

  state.clones = remaining;
}

function updateEffects(state, dt) {
  state.effects = state.effects
    .map((effect) => ({ ...effect, elapsed: effect.elapsed + dt }))
    .filter((effect) => effect.elapsed < effect.duration);
}

export function stepSimulation(
  state,
  deltaTime,
  width = ARENA_WIDTH,
  height = ARENA_HEIGHT
) {
  if (!state || state.winner || !Number.isFinite(deltaTime) || deltaTime <= 0) return;

  const dt = Math.min(deltaTime, 0.05);
  state.width = width;
  state.height = height;
  state.elapsed += dt;
  state.damageCooldown = Math.max(0, state.damageCooldown - dt);

  for (let index = 0; index < state.balls.length; index += 1) {
    updateAbilities(state.balls[index], state.balls[1 - index], state, dt);
    if (state.winner) return;
  }

  updateProjectiles(state, dt, width, height);
  if (state.winner) return;
  updateClones(state, dt, width, height);
  if (state.winner) return;
  updateEffects(state, dt);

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
