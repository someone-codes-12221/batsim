import {
  addCombatEffect,
  applyDamage,
  applySlow,
  createAbilityStates,
  getAbilityHitDamage,
  getArchetype,
  getArchetypeContactDamage,
  getDetonateRadius,
  getFortifyReflectDamage,
  getScaleTier,
  updateAbilities,
  updateCombatWinner,
  healBall
} from "./abilities.js?v=5";

export const ARENA_WIDTH = 540;
export const ARENA_HEIGHT = 540;
export const FIXED_STEP = 1 / 120;

const MIN_SPEED = 145;
const MAX_SPEED = 360;
const CONTACT_DAMAGE_COOLDOWN = 0.25;
const DASH_SPEED_MULTIPLIER = 2.3;
const CLONE_SPEED = 390;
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
    scaleTier: 0,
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
  applyDamage(state, defender, attacker, getFortifyReflectDamage(state));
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
      applyDamage(state, a, b, getArchetypeContactDamage(a));
    }

    if (specialDamageToA !== null) {
      applyDamage(state, b, a, specialDamageToA);
    } else if (contactReady) {
      applyDamage(state, b, a, getArchetypeContactDamage(b));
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
  const [first, second] = state.balls;

  for (let index = state.projectiles.length - 1; index >= 0; index -= 1) {
    const projectile = state.projectiles[index];
    const owner = projectile.ownerId === first.id ? first
      : projectile.ownerId === second.id ? second : null;
    const target = owner === first ? second : owner === second ? first : null;

    if (!owner || !target) {
      state.projectiles.splice(index, 1);
      continue;
    }

    if (Number.isFinite(projectile.lifetime)) {
      projectile.lifetime -= dt;
      if (projectile.lifetime <= 0) {
        state.projectiles.splice(index, 1);
        continue;
      }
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

    // Projectiles disappear on wall contact, so a gently homing orb can miss.
    if (outsideWall) {
      state.projectiles.splice(index, 1);
      continue;
    }

    const dx = target.x - projectile.x;
    const dy = target.y - projectile.y;
    const hitRadius = target.radius + projectile.radius;
    if (dx * dx + dy * dy <= hitRadius * hitRadius) {
      applyDamage(state, owner, target, projectile.damage);
      if (projectile.type === "siphon") {
        healBall(owner, projectile.heal);
      } else if (projectile.slowDuration) {
        applySlow(target, projectile.slowMultiplier, projectile.slowDuration);
      }
      updateCombatWinner(state);
      state.projectiles.splice(index, 1);
    }
  }
}

function explodePrimedClone(state, owner, target, clone, dx, dy) {
  const radius = getDetonateRadius(state.scaleTier);
  addCombatEffect(state, {
    type: "detonate",
    x: clone.x,
    y: clone.y,
    radius,
    elapsed: 0,
    duration: 0.28,
    color: "#C8C4B8"
  });

  const hitRadius = radius + target.radius;
  if (dx * dx + dy * dy <= hitRadius * hitRadius) {
    applyDamage(state, owner, target, 8);
  }
  updateCombatWinner(state);
}

function updateClones(state, dt, width, height) {
  const [first, second] = state.balls;

  for (let index = state.clones.length - 1; index >= 0; index -= 1) {
    const clone = state.clones[index];
    const owner = clone.ownerId === first.id ? first
      : clone.ownerId === second.id ? second : null;
    const target = owner === first ? second : owner === second ? first : null;

    if (!owner || !target) {
      state.clones.splice(index, 1);
      continue;
    }

    clone.lifeRemaining = Math.max(0, (clone.lifeRemaining ?? 8) - dt);
    if (clone.lifeRemaining <= 0) {
      state.clones.splice(index, 1);
      continue;
    }

    if (clone.primed) {
      let dx = target.x - clone.x;
      let dy = target.y - clone.y;
      const distance = Math.hypot(dx, dy);
      const primeSpeed = CLONE_SPEED * 1.8;

      if (distance > 0.0001) {
        clone.vx = (dx / distance) * primeSpeed;
        clone.vy = (dy / distance) * primeSpeed;
      } else {
        clone.vx = 0;
        clone.vy = 0;
      }

      clone.primeTimer = Math.max(0, (clone.primeTimer ?? 0) - dt);
      if (clone.primeTimer < 1e-9) clone.primeTimer = 0;
      clone.x += clone.vx * dt;
      clone.y += clone.vy * dt;
      clone.x = Math.max(clone.radius, Math.min(width - clone.radius, clone.x));
      clone.y = Math.max(clone.radius, Math.min(height - clone.radius, clone.y));

      dx = target.x - clone.x;
      dy = target.y - clone.y;
      const distanceSquared = dx * dx + dy * dy;
      const contactRadius = target.radius + clone.radius;
      const touchedOpponent = distanceSquared <= contactRadius * contactRadius;

      if (touchedOpponent || clone.primeTimer <= 0) {
        explodePrimedClone(state, owner, target, clone, dx, dy);
        state.clones.splice(index, 1);
      }
      continue;
    }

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

    const dx = target.x - clone.x;
    const dy = target.y - clone.y;
    const hitRadius = target.radius + clone.radius;
    if (dx * dx + dy * dy <= hitRadius * hitRadius) {
      applyDamage(state, owner, target, CLONE_CONTACT_DAMAGE);
      addCombatEffect(state, {
        type: "clone-burst",
        x: clone.x,
        y: clone.y,
        radius: 22,
        elapsed: 0,
        duration: 0.16,
        color: "#C9974A"
      });
      updateCombatWinner(state);
      state.clones.splice(index, 1);
    }
  }
}

function updateEffects(state, dt) {
  for (let index = state.effects.length - 1; index >= 0; index -= 1) {
    const effect = state.effects[index];
    effect.elapsed += dt;
    if (effect.elapsed >= effect.duration) {
      state.effects.splice(index, 1);
    }
  }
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
  state.scaleTier = getScaleTier(state.elapsed);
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
