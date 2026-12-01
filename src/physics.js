export const ARENA_WIDTH = 540;
export const ARENA_HEIGHT = 540;
export const FIXED_STEP = 1 / 120;

const MIN_SPEED = 145;
const MAX_SPEED = 360;
const BASE_SPEED = 275;
const CONTACT_DAMAGE = 5;
const DAMAGE_COOLDOWN = 0.25;
const BALL_RADIUS = 34;

function makeBall(id, x, y, color, outline, width, height) {
  const angle = Math.random() * Math.PI * 2;

  return {
    id,
    x,
    y,
    vx: Math.cos(angle) * BASE_SPEED,
    vy: Math.sin(angle) * BASE_SPEED,
    radius: BALL_RADIUS,
    hp: 100,
    maxHp: 100,
    color,
    outline
  };
}

export function createInitialState(width = ARENA_WIDTH, height = ARENA_HEIGHT) {
  return {
    balls: [
      makeBall(1, width * 0.28, height * 0.28, "#B78470", "#D0A08D", width, height),
      makeBall(2, width * 0.72, height * 0.72, "#7D91A7", "#A6B5C6", width, height)
    ],
    damageCooldown: 0,
    elapsed: 0,
    winner: null
  };
}

function clampBallSpeed(ball) {
  const speed = Math.hypot(ball.vx, ball.vy);

  if (!Number.isFinite(speed) || speed < 0.0001) {
    ball.vx = MIN_SPEED;
    ball.vy = 0;
    return;
  }

  const targetSpeed = Math.max(MIN_SPEED, Math.min(MAX_SPEED, speed));
  if (targetSpeed !== speed) {
    const scale = targetSpeed / speed;
    ball.vx *= scale;
    ball.vy *= scale;
  }
}

function resolveWallCollision(ball, width, height) {
  const left = ball.radius;
  const right = width - ball.radius;
  const top = ball.radius;
  const bottom = height - ball.radius;

  if (ball.x < left) {
    ball.x = left;
    ball.vx = Math.abs(ball.vx);
  } else if (ball.x > right) {
    ball.x = right;
    ball.vx = -Math.abs(ball.vx);
  }

  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy);
  } else if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy);
  }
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

  // Separate any overlap so the balls cannot remain stuck together.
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

    if (state.damageCooldown <= 0 && !state.winner) {
      a.hp = Math.max(0, a.hp - CONTACT_DAMAGE);
      b.hp = Math.max(0, b.hp - CONTACT_DAMAGE);
      state.damageCooldown = DAMAGE_COOLDOWN;

      if (a.hp === 0 || b.hp === 0) {
        if (a.hp === b.hp) {
          state.winner = "DRAW";
        } else {
          state.winner = a.hp > 0 ? "PLAYER 01 WINS" : "PLAYER 02 WINS";
        }
      }
    }
  }

  clampBallSpeed(a);
  clampBallSpeed(b);
}

export function stepSimulation(state, deltaTime, width = ARENA_WIDTH, height = ARENA_HEIGHT) {
  if (!state || state.winner || !Number.isFinite(deltaTime) || deltaTime <= 0) {
    return;
  }

  state.elapsed += deltaTime;
  state.damageCooldown = Math.max(0, state.damageCooldown - deltaTime);

  for (const ball of state.balls) {
    clampBallSpeed(ball);
    ball.x += ball.vx * deltaTime;
    ball.y += ball.vy * deltaTime;
    resolveWallCollision(ball, width, height);
    clampBallSpeed(ball);
  }

  resolveBallCollision(state);

  // Keep collision-separation corrections inside the current canvas bounds.
  for (const ball of state.balls) {
    resolveWallCollision(ball, width, height);
  }
}
