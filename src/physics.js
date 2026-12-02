import {
  addCombatEffect,
  applyDamage,
  applySlow,
  createAbilityStates,
  getAbilityHitDamage,
  getArchetype,
  getArchetypeContactDamage,
  getArchetypeImpactStyle,
  getFortifyReflectDamage,
  createAbilityStats,
  upgradeAbilityStats,
  updateAbilities,
  updateFighterEntities,
  updateCombatWinner,
  healBall
} from "./abilities.js?v=15";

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
const MAX_IMPACT_PARTICLES = 60;
const MAX_PARTICLE_POOL = 60;
const MAX_IMPACT_DECALS = 35;
const MAX_DECAL_POOL = 35;
const MAX_FLOATING_TEXT = 25;
const TRAIL_LENGTH = 6;
const DASH_TRAIL_LENGTH = 10;
const SUDDEN_DEATH_START = 45;
const SUDDEN_DEATH_SHRINK_RATE = 16;
const SUDDEN_DEATH_MIN_SIZE = 240;
const KO_SLOW_MOTION = 0.25;
const KO_SLOW_DURATION = 0.85;
const KO_SHARD_COUNT = 24;
const SQUASH_DURATION = 0.12;
const CAST_POP_DURATION = 0.2;
const WALL_SEGMENTS_PER_SIDE = 8;
const WALL_SEGMENT_COUNT = WALL_SEGMENTS_PER_SIDE * 4;
const WEATHERING_STAMP_COUNT = 72;
const MOTION_SAMPLE_COUNT = 6;
const MOTION_SAMPLE_THRESHOLD = 1.35;

function createTimeSampleRing(count) {
  const samples = new Array(count);
  for (let index = 0; index < count; index += 1) samples[index] = { x: 0, y: 0, hp: 100, active: false };
  return samples;
}

function createMotionSampleRing() {
  const samples = new Array(MOTION_SAMPLE_COUNT);
  for (let index = 0; index < MOTION_SAMPLE_COUNT; index += 1) {
    samples[index] = { x: 0, y: 0, vx: 0, vy: 0, active: false };
  }
  return samples;
}

function recordMotionSample(ball) {
  const samples = ball.motionSamples;
  if (!samples) return;
  const sample = samples[ball.motionSampleCursor];
  sample.x = ball.x;
  sample.y = ball.y;
  sample.vx = ball.vx;
  sample.vy = ball.vy;
  sample.active = Math.hypot(ball.vx, ball.vy) > ball.baseSpeed * MOTION_SAMPLE_THRESHOLD;
  ball.motionSampleCursor = (ball.motionSampleCursor + 1) % MOTION_SAMPLE_COUNT;
  ball.motionSampleCount = Math.min(MOTION_SAMPLE_COUNT, ball.motionSampleCount + 1);
}


function createShellFractures(ballId, archetypeId) {
  let seed = (ballId * 2246822519) >>> 0;
  for (let index = 0; index < archetypeId.length; index += 1) {
    seed = Math.imul(seed ^ archetypeId.charCodeAt(index), 3266489917) >>> 0;
  }
  const fractures = new Array(4);
  for (let fractureIndex = 0; fractureIndex < 4; fractureIndex += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const baseAngle = (seed / 4294967296) * Math.PI * 2;
    const points = new Float32Array(10);
    for (let pointIndex = 0; pointIndex < 5; pointIndex += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const bend = pointIndex === 0 ? 0 : ((seed / 4294967296) - 0.5) * 0.22;
      const radius = 0.98 - pointIndex * 0.175;
      const angle = baseAngle + bend;
      points[pointIndex * 2] = Math.cos(angle) * radius;
      points[pointIndex * 2 + 1] = Math.sin(angle) * radius;
    }
    fractures[fractureIndex] = points;
  }
  return fractures;
}

function addVisualSpinImpulse(ball, impulse) {
  ball.spinVel = Math.max(-24, Math.min(24, (ball.spinVel || 0) + impulse));
}

function createWallSegmentState() {
  const segments = new Array(WALL_SEGMENT_COUNT);
  for (let index = 0; index < WALL_SEGMENT_COUNT; index += 1) {
    segments[index] = { recoil: 0, flash: 0, velocity: 0 };
  }
  return segments;
}

function createWeatheringStampPool() {
  const stamps = new Array(WEATHERING_STAMP_COUNT);
  for (let index = 0; index < WEATHERING_STAMP_COUNT; index += 1) {
    stamps[index] = {
      active: false, x: 0, y: 0, angle: 0, length: 0, width: 0,
      radius: 0, color: "#737B87", alpha: 0.055, type: "impact"
    };
  }
  return stamps;
}

function queueWeatheringStamp(state, x, y, angle, length, width, color, type = "impact", radius = 0) {
  const stamps = state.weatheringStamps;
  if (!stamps || stamps.length === 0 || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const cursor = state.weatheringStampCursor || 0;
  const stamp = stamps[cursor];
  stamp.active = true;
  stamp.x = x;
  stamp.y = y;
  stamp.angle = Number.isFinite(angle) ? angle : 0;
  stamp.length = Math.max(4, length || 12);
  stamp.width = Math.max(1.5, width || 5);
  stamp.radius = Math.max(0, radius || 0);
  stamp.color = color || "#737B87";
  stamp.alpha = 0.04 + (cursor % 7) * (0.04 / 6);
  stamp.type = type;
  state.weatheringStampCursor = (cursor + 1) % stamps.length;
}

function triggerImpactFrame(state, x, y, frames, hitStop) {
  state.impactFrameCount = Math.max(state.impactFrameCount || 0, frames);
  state.impactX = x;
  state.impactY = y;
  state.hitStopTimer = Math.max(state.hitStopTimer || 0, hitStop);
}

function applyWallSegmentImpact(state, side, position, impactSpeed) {
  const bounds = state.arenaBounds;
  const horizontal = side === 0 || side === 2;
  const start = horizontal ? bounds.left : bounds.top;
  const span = Math.max(1, horizontal ? bounds.right - bounds.left : bounds.bottom - bounds.top);
  const fraction = Math.max(0, Math.min(0.999999, (position - start) / span));
  const segmentIndex = Math.min(WALL_SEGMENTS_PER_SIDE - 1, Math.floor(fraction * WALL_SEGMENTS_PER_SIDE));
  const force = 3 + Math.max(0, Math.min(2, ((impactSpeed || 0) - 150) / 250 * 2));

  for (let offset = -1; offset <= 1; offset += 1) {
    const index = segmentIndex + offset;
    if (index < 0 || index >= WALL_SEGMENTS_PER_SIDE) continue;
    const segment = state.wallSegments[side * WALL_SEGMENTS_PER_SIDE + index];
    const spill = offset === 0 ? 1 : 0.35;
    segment.recoil = Math.min(5, segment.recoil + force * spill);
    segment.velocity = Math.max(-160, Math.min(160, segment.velocity + force * spill * 8));
    segment.flash = Math.min(1, segment.flash + spill);
  }
}

function updateWallSegments(state, dt) {
  const segments = state.wallSegments;
  if (!segments) return;
  for (let index = 0; index < WALL_SEGMENT_COUNT; index += 1) {
    const segment = segments[index];
    segment.velocity += (-segment.recoil * 1000 - segment.velocity * 64) * dt;
    segment.recoil = Math.max(0, Math.min(5, segment.recoil + segment.velocity * dt));
    segment.flash = Math.max(0, segment.flash - dt * 7.2);
    if (segment.recoil < 0.015 && Math.abs(segment.velocity) < 0.45) {
      segment.recoil = 0;
      segment.velocity = 0;
    }
  }
}

function triggerSquash(ball, normalX, normalY) {
  ball.squashAngle = Math.atan2(normalY, normalX);
  ball.squashTimer = SQUASH_DURATION;
  ball.scaleX = 0.84;
  ball.scaleY = 1.16;
}

function triggerCastPop(ball, abilityId) {
  ball.castPulseTimer = CAST_POP_DURATION;
  ball.castPulseType = abilityId;
}

function updateBallAnimations(ball, dt) {
  ball.squashTimer = Math.max(0, ball.squashTimer - dt);
  const squashProgress = 1 - ball.squashTimer / SQUASH_DURATION;
  const squashEase = squashProgress * squashProgress * (3 - 2 * squashProgress);
  ball.scaleX = 0.84 + 0.16 * squashEase;
  ball.scaleY = 1.16 - 0.16 * squashEase;
  if (ball.squashTimer <= 0) {
    ball.scaleX = 1;
    ball.scaleY = 1;
  }
  ball.castPulseTimer = Math.max(0, ball.castPulseTimer - dt);
  ball.castPulseType = ball.castPulseTimer > 0 ? ball.castPulseType : null;

  const speed = Math.hypot(ball.vx, ball.vy);
  const targetAngle = speed > 40
    ? Math.atan2(ball.vy, ball.vx)
    : opponent ? Math.atan2(opponent.y - ball.y, opponent.x - ball.x) : (ball.aimAngle || 0);
  const angleDelta = ((targetAngle - (ball.aimAngle || 0) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  ball.aimAngle = (ball.aimAngle || 0) + angleDelta * (1 - Math.exp(-9 * dt));

  ball.spinAngle = ((ball.spinAngle || 0) + (ball.spinVel || 0) * dt) % (Math.PI * 2);
  ball.spinVel = (ball.spinVel || 0) * Math.exp(-3.5 * dt);
  if (Math.abs(ball.spinVel) < 0.002) ball.spinVel = 0;
  ball.recoilOffset = (ball.recoilOffset || 0) * Math.exp(-11 * dt);
  ball.hpFlashTimer = Math.max(0, (ball.hpFlashTimer || 0) - dt);
}

function acquireParticle(state) {
  if (state.particles.length >= MAX_IMPACT_PARTICLES) {
    const oldest = state.particles.shift();
    if (state.particlePool.length < MAX_PARTICLE_POOL) state.particlePool.push(oldest);
  }
  return state.particlePool.pop() || {};
}

function recycleParticle(state, particle) {
  if (state.particlePool.length < MAX_PARTICLE_POOL) state.particlePool.push(particle);
}

function spawnImpactParticles(state, x, y, color = "#C9CDD4", count = 8, force = 1, sourceBall = null, targetBall = null) {
  const style = sourceBall ? getArchetypeImpactStyle(sourceBall.archetypeId) : "shard";
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (style === "electric" ? 100 + Math.random() * 145 : 42 + Math.random() * 108) * force;
    let shape = "shard";
    let particleColor = color;
    let life = 0.25 + Math.random() * 0.2;
    let size = 3 + Math.random() * 5;
    if (style === "ice") {
      shape = i % 3 === 0 ? "flake" : "ice";
      particleColor = "#E5E7EB";
      life = 0.34 + Math.random() * 0.24;
      size = 4 + Math.random() * 6;
    } else if (style === "siphon") {
      shape = "droplet";
      particleColor = "#8E5B7C";
      life = 0.42 + Math.random() * 0.16;
      size = 3 + Math.random() * 3;
    } else if (style === "electric") {
      shape = "electric";
      particleColor = "#C4A455";
      life = 0.18 + Math.random() * 0.13;
      size = 4 + Math.random() * 4;
    } else if (style === "ghost") {
      shape = "ghost";
      particleColor = "#7773A8";
      life = 0.38 + Math.random() * 0.22;
      size = 4 + Math.random() * 5;
    } else if (style === "bubble") {
      shape = "bubble";
      particleColor = "#C8B58E";
      life = 0.2 + Math.random() * 0.12;
      size = 2 + Math.random() * 3;
    } else {
      shape = i % 4 === 0 ? "spark" : "shard";
      particleColor = sourceBall?.color || color;
    }

    const particle = acquireParticle(state);
    let vx = Math.cos(angle) * speed;
    let vy = Math.sin(angle) * speed;
    if (style === "siphon" && sourceBall) {
      const dx = sourceBall.x - x, dy = sourceBall.y - y;
      const length = Math.hypot(dx, dy) || 1;
      vx += dx / length * speed * 0.55;
      vy += dy / length * speed * 0.55;
    }
    Object.assign(particle, {
      x, y, vx, vy, size, baseSize: size, life, maxLife: life,
      age: 0, color: particleColor, shape, rotation: angle,
      spin: (Math.random() - 0.5) * (style === "electric" ? 22 : 17),
      drag: 0.95, homeId: style === "siphon" ? sourceBall?.id || 0 : 0,
      flakeTimer: style === "ice" ? 0.04 + Math.random() * 0.06 : 0,
      jitter: 2 + Math.random() * 4
    });
    state.particles.push(particle);
  }
}

function spawnIceFlake(state, x, y, color) {
  if (state.particles.length >= MAX_IMPACT_PARTICLES) return;
  const particle = acquireParticle(state);
  Object.assign(particle, {
    x, y, vx: (Math.random() - 0.5) * 22, vy: 8 + Math.random() * 18,
    size: 1.5 + Math.random() * 1.8, baseSize: 2, life: 0.26,
    maxLife: 0.26, age: 0, color: color || "#E5E7EB",
    shape: "flake", rotation: Math.random() * Math.PI,
    spin: (Math.random() - 0.5) * 4, drag: 0.95, homeId: 0,
    flakeTimer: 0, jitter: 0
  });
  state.particles.push(particle);
}

function createImpactDecal(state, x, y, angle, length, width, life, type) {
  if (state.impactDecals.length >= MAX_IMPACT_DECALS) {
    const oldest = state.impactDecals[0];
    if (oldest) {
      oldest.life = Math.min(oldest.life, 0.14);
      oldest.fadeOut = true;
    }
    return;
  }
  const decal = state.decalPool.pop() || {};
  Object.assign(decal, {
    x, y, angle, length, width, life, maxLife: life,
    type: type || "skid",
    color: type === "scratch" ? "#1A1C22" : "#252A32"
  });
  state.impactDecals.push(decal);
}

function spawnSkidDecal(state, x, y, angle, force = 1, duration = 2.1) {
  const length = (25 + Math.random() * 22) * Math.min(1.8, force);
  queueWeatheringStamp(state, x, y, angle, length, 5 + force * 2, "#626B78", "streak");
  createImpactDecal(
    state, x + (Math.random() - 0.5) * 8, y + (Math.random() - 0.5) * 8,
    angle + (Math.random() - 0.5) * 0.16, length,
    1.5 + Math.random() * 2, duration, "skid"
  );
}

function spawnWallScratches(state, ball, normalX, normalY) {
  const impactSpeed = Math.hypot(ball.vx, ball.vy);
  if (impactSpeed < 225) return;
  const count = 3 + Math.floor(Math.random() * 3);
  const wallAngle = normalX !== 0 ? Math.PI / 2 : 0;
  for (let i = 0; i < count; i += 1) {
    const along = (Math.random() - 0.5) * ball.radius * 1.4;
    const x = ball.x - normalX * (ball.radius - 1) + (normalX === 0 ? along : 0);
    const y = ball.y - normalY * (ball.radius - 1) + (normalY === 0 ? along : 0);
    createImpactDecal(
      state, x, y, wallAngle + (Math.random() - 0.5) * 0.8,
      4 + Math.random() * 5, 0.8 + Math.random() * 0.8,
      12 + Math.random() * 8, "scratch"
    );
  }
}

function triggerImpactCamera(state, strength = 4, duration = 0.12) {
  const shakeWasActive = state.shakeTimer > 0;
  state.shakeTimer = Math.max(state.shakeTimer, duration);
  state.shakeDuration = shakeWasActive
    ? Math.max(state.shakeDuration || 0, duration)
    : duration;
  state.shakeStrength = Math.max(state.shakeStrength, strength);
  state.shakePhase = Math.random() * Math.PI * 2;
  state.vignetteTimer = 0.12;
  state.vignetteStrength = Math.max(state.vignetteStrength || 0, Math.min(1, strength / 5));
  state.cameraPunchTimer = 0.12;
}

function spawnCombatText(state, x, y, value, color = "#E5E7EB", heavy = false) {
  if (state.floatingTexts.length >= MAX_FLOATING_TEXT) state.floatingTexts.splice(0, 1);
  const life = 0.72;
  state.floatingTexts.push({
    x, y, text: value, color, size: heavy ? 24 : 18,
    life, maxLife: life, vx: (Math.random() - 0.5) * 28,
    vy: -25 - Math.random() * 14,
    curve: (Math.random() - 0.5) * 58,
    curvePhase: Math.random() * Math.PI * 2
  });
}
function queueHpDelta(state, ball, amount, type) {
  if (!(amount > 0)) return;
  if (state.hpEvents.length >= 24) state.hpEvents.splice(0, 1);
  state.hpEvents.push({ targetId: ball.id, amount, type });
}
function emitAudio(state, type, detail = {}) {
  if (state.audioEvents.length >= 24) state.audioEvents.splice(0, 1);
  state.audioEvents.push({ type, id: state.nextAudioEventId++, ...detail });
}

function beginKnockout(state, defeated) {
  if (state.koStarted || !defeated || defeated.hp > 0) return;

  state.koStarted = true;
  state.knockedOutId = defeated.id;
  const victor = state.balls.find((ball) => ball.id !== defeated.id && ball.hp > 0) || null;
  state.winnerId = victor?.id ?? null;
  state.winnerName = victor?.name ?? "DRAW";
  state.winnerColor = victor?.color ?? "#C9CDD4";
  state.winner = victor ? "PLAYER 0" + victor.id + " WINS" : "DRAW";
  state.koSlowRemaining = KO_SLOW_DURATION;
  state.koFocusX = defeated.x;
  state.koFocusY = defeated.y;
  triggerImpactFrame(state, defeated.x, defeated.y, 3, 0.06);
  triggerImpactCamera(state, 6, 0.2);
  for (let mark = 0; mark < 3; mark += 1) {
    spawnSkidDecal(state, defeated.x, defeated.y, mark * Math.PI * 2 / 3, 1.45, 2.8);
  }
  spawnImpactParticles(state, defeated.x, defeated.y, "#D6D9DE", 18, 1.5);
  state.koJustStarted = true;
  state.koOverlayReady = false;
  state.koShards.length = 0;

  const shardColors = [defeated.color, defeated.outline, "#D6D9DE", "#8B929D"];
  for (let index = 0; index < KO_SHARD_COUNT; index += 1) {
    const angle = (Math.PI * 2 * index) / KO_SHARD_COUNT + (Math.random() - 0.5) * 0.18;
    const speed = 75 + Math.random() * 135;
    const shapeIndex = index % 3;
    state.koShards.push({
      x: defeated.x,
      y: defeated.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 8,
      size: 5 + Math.random() * 6,
      shape: shapeIndex === 0 ? "triangle" : shapeIndex === 1 ? "diamond" : "square",
      color: shardColors[index % shardColors.length],
      life: KO_SLOW_DURATION,
      maxLife: KO_SLOW_DURATION
    });
  }

  emitAudio(state, "ko");
}

function dealDamage(state, attacker, target, amount, heavy = false, damageType = "contact") {
  const before = target.hp;
  const applied = applyDamage(state, attacker, target, amount, damageType);
  if (applied > 0) {
    const heavyImpact = heavy || applied >= 10;
    const heavyDamage = applied >= 10;
    const textColor = damageType === "shield" ? "#C9974A"
      : damageType === "ability" ? "#D96B6B" : "#E5E7EB";
    target.status.hitFlashTimer = 0.075;
    const impactAngle = Math.atan2(attacker?.vy || 0, attacker?.vx || 0) + Math.PI;
    queueWeatheringStamp(
      state, target.x, target.y, impactAngle,
      20 + Math.min(24, applied * 1.2), 9 + Math.min(8, applied * 0.45),
      target.color, "impact"
    );
    if (applied >= 20) triggerImpactFrame(state, target.x, target.y, 2, 0.05);
    spawnCombatText(
      state, target.x, target.y - target.radius - 8,
      "-" + Math.ceil(applied), textColor, heavyDamage
    );
    spawnImpactParticles(state, target.x, target.y, "#D6D9DE", heavyImpact ? 10 : 7, heavyImpact ? 1.3 : 1, attacker, target);
    state.hitStopTimer = Math.max(state.hitStopTimer, heavyImpact ? 0.045 : 0.018);
    if (heavyImpact) {
      triggerImpactCamera(state, 4, 0.12);
      const angle = Math.atan2(attacker.vy, attacker.vx) + Math.PI;
      spawnSkidDecal(state, (attacker.x + target.x) * 0.5, (attacker.y + target.y) * 0.5, angle, 1.2, 1.8 + Math.random() * 1.2);
    }
    if (target.hp <= 0 && before > 0) {
      triggerImpactCamera(state, 5, 0.18);
      beginKnockout(state, target);
    }
  }
  return applied;
}
function healWithFeedback(state, ball, amount) {
  const before = ball.hp;
  healBall(ball, amount);
  const healed = ball.hp - before;
  if (healed > 0) {
    if (ball.stats) ball.stats.healingDone += healed;
    queueHpDelta(state, ball, healed, "heal");
    spawnCombatText(state, ball.x, ball.y - ball.radius - 8, "+" + Math.ceil(healed), "#7FA68A");
  }
}

function makeBall(id, x, y, archetypeId) {
  const archetype = getArchetype(archetypeId);
  const launchAngle = Math.random() * Math.PI * 2;

  return {
    id,
    archetypeId: archetype.id,
    name: archetype.name,
    x,
    y,
    launchAngle,
    vx: 0,
    vy: 0,
    radius: archetype.radius,
    baseRadius: archetype.radius,
    hp: archetype.maxHp,
    maxHp: archetype.maxHp,
    baseSpeed: archetype.baseSpeed,
    baseMovementSpeed: archetype.baseSpeed,
    motionSamples: createMotionSampleRing(),
    chronoSamples: archetype.id === "chrono" ? createTimeSampleRing(30) : null,
    chronoSampleCursor: 0,
    chronoSampleCount: 0,
    chronoRecordTimer: 0,
    echoSamples: archetype.id === "echo" ? createTimeSampleRing(30) : null,
    echoSampleCursor: 0,
    echoSampleCount: 0,
    echoRecordTimer: 0,
    motionSampleCursor: 0,
    motionSampleCount: 0,
    spinAngle: 0,
    spinVel: 0,
    aimAngle: 0,
    shellFractures: createShellFractures(id, archetype.id),
    animTimer: 0,
    animType: null,
    recoilOffset: 0,
    hpFlashTimer: 0,
    hpFlashColor: "#D9534F",
    color: archetype.color,
    outline: archetype.outline,
    scaleX: 1,
    scaleY: 1,
    squashAngle: 0,
    squashTimer: 0,
    castPulseTimer: 0,
    castPulseType: null,
    abilities: createAbilityStates(archetype),
    abilityStats: createAbilityStats(archetype.id),
    stats: {
      damageDealt: 0,
      healingDone: 0,
      abilitiesCast: 0
    },
    status: {
      speedMultiplier: 1,
      slowEffects: [],
      armorTimer: 0,
      armorReflectCooldown: 0,
      shieldHp: 0,
      shieldTimer: 0,
      speedBoostTimer: 0,
      speedBoostMultiplier: 1,
      surgeTimer: 0,
      surgeMultiplier: 1,
      furyContactBoostTimer: 0,
      furyContactDamageBonus: 0,
      emberTrailElapsed: 0,
      emberTrailTargetCount: 0,
      emberTrailDropped: 0,
      bleedStacks: [],
      knockbackTimer: 0,
      knockbackSpeed: 0,
      repulseSlamTimer: 0,
      repulseSlamOwnerId: null,
      telegraphTimer: 0,
      dashTimer: 0,
      weatheringTimer: 0,
      radiusBonus: 0,
      contactDamageBonus: 0,
      tether: null,
      blinkFadeTimer: 0,
      phantomLungeTimer: 0,
      phaseTimer: 0,
      gravityWellTimer: 0,
      hitFlashTimer: 0,
      ambientTimer: 0,
      trail: []
    }
  };
}

function getSpawnPositions(width, height, radiusOne, radiusTwo) {
  const usableWidth = Math.max(0, width - radiusOne - radiusTwo);
  const usableHeight = Math.max(0, height - radiusOne - radiusTwo);
  const first = {
    x: radiusOne + usableWidth * 0.22,
    y: height * 0.5
  };
  const second = {
    x: radiusOne + usableWidth * 0.78,
    y: height * 0.5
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
    emberPatches: [],
    nextEmberId: 1,
    clones: [],
    staticNodes: [],
    gravityWells: [],
    effects: [],
    particles: [],
    particlePool: [],
    impactDecals: [],
    decalPool: [],
    floatingTexts: [],
    hpEvents: [],
    koShards: [],
    audioEvents: [],
    introTimer: 0.5,
    hitStopTimer: 0,
    shakeTimer: 0,
    shakeDuration: 0,
    shakeStrength: 0,
    shakePhase: 0,
    vignetteTimer: 0,
    vignetteStrength: 0,
    cameraPunchTimer: 0,
    bannerTimer: 0,
    bannerDuration: 0,
    bannerText: "",
    bannerKind: "danger",
    koFocusX: width * 0.5,
    koFocusY: height * 0.5,
    nextAudioEventId: 1,
    nextProjectileId: 1,
    nextCloneId: 1,
    damageCooldown: 0,
    elapsed: 0,
    suddenDeathActive: false,
    arenaInset: 0,
    arenaBounds: { left: 0, top: 0, right: width, bottom: height },
    wallSegments: createWallSegmentState(),
    weatheringStamps: createWeatheringStampPool(),
    weatheringStampCursor: 0,
    impactFrameCount: 0,
    impactX: width * 0.5,
    impactY: height * 0.5,
    damageMultiplier: 1,
    koStarted: false,
    koJustStarted: false,
    knockedOutId: null,
    koSlowRemaining: 0,
    koOverlayReady: false,
    winnerId: null,
    winnerName: null,
    winnerColor: null,
    winner: null
  };
}

function clampBallSpeed(ball) {
  const speed = Math.hypot(ball.vx, ball.vy);
  const dashActive = ball.status.dashTimer > 0;
  const boosted = ball.status.speedBoostTimer > 0;
  const surging = (ball.status.surgeTimer || 0) > 0;
  const requestedSpeed =
    ball.baseSpeed *
    ball.status.speedMultiplier *
    (dashActive ? DASH_SPEED_MULTIPLIER : 1) *
    (boosted ? ball.status.speedBoostMultiplier : 1) *
    (surging ? (ball.status.surgeMultiplier || 1) : 1);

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
            : boosted || surging || ball.archetypeId === "fury"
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

function updateSuddenDeathBounds(state, width, height) {
  state.suddenDeathActive = state.elapsed >= SUDDEN_DEATH_START;
  state.damageMultiplier = state.suddenDeathActive ? 1.4 : 1;
  const maxInset = Math.max(0, (Math.min(width, height) - SUDDEN_DEATH_MIN_SIZE) * 0.5);
  state.arenaInset = state.suddenDeathActive
    ? Math.min(maxInset, (state.elapsed - SUDDEN_DEATH_START) * SUDDEN_DEATH_SHRINK_RATE)
    : 0;
  state.arenaBounds.left = state.arenaInset;
  state.arenaBounds.top = state.arenaInset;
  state.arenaBounds.right = width - state.arenaInset;
  state.arenaBounds.bottom = height - state.arenaInset;
}

function clampEntityToArena(entity, bounds) {
  const minX = bounds.left + entity.radius;
  const maxX = bounds.right - entity.radius;
  const minY = bounds.top + entity.radius;
  const maxY = bounds.bottom - entity.radius;
  if (entity.x < minX) {
    entity.x = minX;
    if (entity.vx < 0) entity.vx = Math.abs(entity.vx);
  } else if (entity.x > maxX) {
    entity.x = maxX;
    if (entity.vx > 0) entity.vx = -Math.abs(entity.vx);
  }
  if (entity.y < minY) {
    entity.y = minY;
    if (entity.vy < 0) entity.vy = Math.abs(entity.vy);
  } else if (entity.y > maxY) {
    entity.y = maxY;
    if (entity.vy > 0) entity.vy = -Math.abs(entity.vy);
  }
}

function resolveWallCollision(ball, width, height, state) {
  const bounds = state.arenaBounds || { left: 0, top: 0, right: width, bottom: height };
  const left = bounds.left + ball.radius;
  const right = bounds.right - ball.radius;
  const top = bounds.top + ball.radius;
  const bottom = bounds.bottom - ball.radius;
  let bounced = false;
  const impactSpeed = Math.hypot(ball.vx, ball.vy);

  let normalX = 0;
  let normalY = 0;
  if (ball.x < left) {
    ball.x = left;
    ball.vx = Math.abs(ball.vx);
    normalX = 1;
    bounced = true;
  } else if (ball.x > right) {
    ball.x = right;
    ball.vx = -Math.abs(ball.vx);
    normalX = -1;
    bounced = true;
  }

  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy);
    normalY = 1;
    bounced = true;
  } else if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy);
    normalY = -1;
    bounced = true;
  }

  if (bounced) {
    if (ball.status.repulseSlamTimer > 0 && ball.status.repulseSlamOwnerId) {
      const owner = state.balls.find((fighter) => fighter.id === ball.status.repulseSlamOwnerId);
      if (owner && owner.archetypeId === "vortex" && owner.hp > 0) {
        const speedScale = Math.min(1.8, impactSpeed / Math.max(1, ball.baseSpeed));
        const rawDamage = owner.abilityStats.wallSlamDamage + speedScale * 8 + owner.abilityStats.repulseDamage * 0.7;
        const dealt = dealDamage(state, owner, ball, rawDamage, true, "ability");
        if (dealt > 0) {
          emitAudio(state, "vortex-wall-slam");
          owner.abilityStats.wallSlamHits += 1;
          if (owner.abilityStats.wallSlamHits % 2 === 0) upgradeAbilityStats(state, owner, [{ key: "wallSlamDamage", amount: 2, cap: 30 }], "+2 WALL SLAM");
        }
      }
      ball.status.repulseSlamTimer = 0;
      ball.status.repulseSlamOwnerId = null;
    }
    const tangentSpeed = ball.vx * -normalY + ball.vy * normalX;
    addVisualSpinImpulse(ball, tangentSpeed / Math.max(1, ball.radius) * 0.52);
    if (normalY === 1) applyWallSegmentImpact(state, 0, ball.x, impactSpeed);
    else if (normalY === -1) applyWallSegmentImpact(state, 2, ball.x, impactSpeed);
    if (normalX === -1) applyWallSegmentImpact(state, 1, ball.y, impactSpeed);
    else if (normalX === 1) applyWallSegmentImpact(state, 3, ball.y, impactSpeed);
    if (impactSpeed >= 225) spawnWallScratches(state, ball, normalX, normalY);
    triggerSquash(ball, normalX || 0, normalY || 0);
    getArchetype(ball.archetypeId).hooks.onWallBounce({ ball, state });
    const maximumInset = Math.max(1, Math.min(width, height) * 0.5 - 120);
    emitAudio(state, "wall", {
      speedNorm: Math.min(1, impactSpeed / 420),
      shrinkRatio: Math.max(0, Math.min(1, (state.arenaInset || 0) / maximumInset))
    });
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
    defender.archetypeId !== "vanguard" ||
    defender.status.armorTimer <= 0 ||
    defender.status.armorReflectCooldown > 0 ||
    state.winner
  ) return;

  defender.status.armorReflectCooldown = FORTIFY_REFLECT_COOLDOWN;
  dealDamage(state, defender, attacker, getFortifyReflectDamage(defender), false, "shield");
  emitAudio(state, "fortify-reflect");
  upgradeAbilityStats(state, defender, [
    { key: "fortifyReflectDamage", amount: 1, cap: 12 }
  ], "+1 REFLECT DMG");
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
  triggerSquash(a, -nx, -ny);
  triggerSquash(b, nx, ny);
  const collisionX = (a.x + b.x) * 0.5;
  const collisionY = (a.y + b.y) * 0.5;
  spawnImpactParticles(state, collisionX, collisionY, "#C9CDD4", 8);
  queueWeatheringStamp(state, collisionX, collisionY, Math.atan2(b.vy - a.vy, b.vx - a.vx), 24, 11, b.color, "impact");

  const relativeNormalSpeed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  emitAudio(state, "collision", {
    speedNorm: Math.min(1, Math.abs(relativeNormalSpeed) / 700)
  });
  if (relativeNormalSpeed < 0 && !state.winner) {
    const relativeTangentSpeed = (b.vx - a.vx) * -ny + (b.vy - a.vy) * nx;
    const visualTorque = relativeTangentSpeed / Math.max(1, (a.radius + b.radius) * 0.5) * 0.34;
    addVisualSpinImpulse(a, visualTorque);
    addVisualSpinImpulse(b, -visualTorque);
    a.vx += relativeNormalSpeed * nx;
    a.vy += relativeNormalSpeed * ny;
    b.vx -= relativeNormalSpeed * nx;
    b.vy -= relativeNormalSpeed * ny;

    const specialDamageToB = getAbilityHitDamage(a, b, state);
    const specialDamageToA = getAbilityHitDamage(b, a, state);
    if (specialDamageToA !== null || specialDamageToB !== null) {
      state.hitStopTimer = Math.max(state.hitStopTimer, 0.045);
      triggerImpactCamera(state, 3.8, 0.12);
    }
    const contactReady = state.damageCooldown <= 0;

    if (specialDamageToB !== null) {
      dealDamage(state, a, b, specialDamageToB, false, "ability");
    } else if (contactReady) {
      dealDamage(state, a, b, getArchetypeContactDamage(a));
    }

    if (specialDamageToA !== null) {
      dealDamage(state, b, a, specialDamageToA, false, "ability");
    } else if (contactReady) {
      dealDamage(state, b, a, getArchetypeContactDamage(b));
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
  const bounds = state.arenaBounds;

  for (let index = state.projectiles.length - 1; index >= 0; index -= 1) {
    const projectile = state.projectiles[index];
    if (projectile.chronoSlowTimer > 0) {
      projectile.chronoSlowTimer = Math.max(0, projectile.chronoSlowTimer - dt);
      if (projectile.chronoSlowTimer === 0) {
        projectile.vx /= 0.45; projectile.vy /= 0.45;
        if (Number.isFinite(projectile.speed)) projectile.speed /= 0.45;
      }
    }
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

    if (projectile.type === "ricochet") {
      let bounced = false;
      if (projectile.x - projectile.radius < bounds.left) {
        projectile.x = bounds.left + projectile.radius;
        applyWallSegmentImpact(state, 3, projectile.y, Math.hypot(projectile.vx, projectile.vy));
        projectile.vx = Math.abs(projectile.vx);
        bounced = true;
      } else if (projectile.x + projectile.radius > bounds.right) {
        projectile.x = bounds.right - projectile.radius;
        applyWallSegmentImpact(state, 1, projectile.y, Math.hypot(projectile.vx, projectile.vy));
        projectile.vx = -Math.abs(projectile.vx);
        bounced = true;
      }
      if (projectile.y - projectile.radius < bounds.top) {
        projectile.y = bounds.top + projectile.radius;
        applyWallSegmentImpact(state, 0, projectile.x, Math.hypot(projectile.vx, projectile.vy));
        projectile.vy = Math.abs(projectile.vy);
        bounced = true;
      } else if (projectile.y + projectile.radius > bounds.bottom) {
        projectile.y = bounds.bottom - projectile.radius;
        applyWallSegmentImpact(state, 2, projectile.x, Math.hypot(projectile.vx, projectile.vy));
        projectile.vy = -Math.abs(projectile.vy);
        bounced = true;
      }
      if (bounced) {
        projectile.bounces += 1;
        if (Array.isArray(projectile.trail)) {
          projectile.trail.push({ x: projectile.x, y: projectile.y });
          if (projectile.trail.length > 8) projectile.trail.splice(0, projectile.trail.length - 8);
        }
        if (projectile.bounces > projectile.maxBounces) {
          state.projectiles.splice(index, 1);
          continue;
        }
        projectile.damage = projectile.baseDamage + 3 * projectile.bounces;
        emitAudio(state, "vector-bounce", { bounces: projectile.bounces });
      }
    } else {
      const outsideWall =
        projectile.x - projectile.radius < bounds.left ||
        projectile.x + projectile.radius > bounds.right ||
        projectile.y - projectile.radius < bounds.top ||
        projectile.y + projectile.radius > bounds.bottom;
      if (outsideWall) {
        state.projectiles.splice(index, 1);
        continue;
      }
    }

    const dx = target.x - projectile.x;
    const dy = target.y - projectile.y;
    const hitRadius = target.radius + projectile.radius;
    if (dx * dx + dy * dy <= hitRadius * hitRadius) {
      if (target.status.phaseTimer > 0) {
        if (!projectile.phaseNegated && target.archetypeId === "phantom") {
          projectile.phaseNegated = true;
          upgradeAbilityStats(state, target, [
            { key: "phaseDuration", amount: 0.15, cap: 2.25 }
          ], "+0.15s PHASE");
        }
        continue;
      }

      dealDamage(state, owner, target, projectile.damage, false, "projectile");
      if (projectile.type === "ricochet") {
        upgradeAbilityStats(state, owner, [
          { key: "ricochetBounces", amount: 1, cap: 7 },
          { key: "ricochetDamage", amount: 1, cap: 12 }
        ], "+1 BOUNCE / DMG");
        emitAudio(state, "vector-hit");
      } else if (projectile.type === "vector-recoil") {
        upgradeAbilityStats(state, owner, [
          { key: "recoilDamage", amount: 2, cap: 18 }
        ], "+2 BOLT DMG");
        emitAudio(state, "vector-hit");
      } else if (projectile.type === "siphon") {
        healWithFeedback(state, owner, projectile.heal);
        owner.abilityStats.siphonHits += 1;
        const changes = [{ key: "siphonDamage", amount: 1, cap: 16 }];
        const labels = ["+1 DMG"];
        if (owner.abilityStats.siphonHits % 2 === 0) {
          changes.push({ key: "siphonHeal", amount: 1, cap: 8 });
          labels.push("+1 HEAL");
        }
        upgradeAbilityStats(state, owner, changes, labels.join(" / "));
      } else if (projectile.type === "shard") {
        owner.abilityStats.shardHits += 1;
        if (owner.abilityStats.shardHits % 2 === 0) {
          upgradeAbilityStats(state, owner, [
            { key: "shardCount", amount: 1, cap: 5 }
          ], "+1 SHARD");
        }
      } else if (projectile.slowDuration) {
        applySlow(target, projectile.slowMultiplier, projectile.slowDuration);
      }
      spawnImpactParticles(state, target.x, target.y, "#A8C0D3", 7, 1, owner, target);
      emitAudio(state, projectile.type === "siphon"
        ? "siphon-hit"
        : projectile.type === "shard" ? "frost-hit" : "crystal");
      updateCombatWinner(state);
      state.projectiles.splice(index, 1);
    }
  }
}

function registerMitosisTrigger(state, owner) {
  const stats = owner.abilityStats;
  stats.mitosisHitCounter += 1;
  if (stats.mitosisHitCounter >= 2) {
    stats.mitosisHitCounter = 0;
    const changes = [];
    const labels = [];
    if (stats.mitosisSpawnCount < 5) {
      changes.push({ key: "mitosisSpawnCount", amount: 1, cap: 5 });
      labels.push("+1 CLONE");
    }
    if (stats.mitosisCloneCap < 8) {
      changes.push({ key: "mitosisCloneCap", amount: 1, cap: 8 });
      labels.push("+1 CAP");
    }
    if (changes.length) upgradeAbilityStats(state, owner, changes, labels.join(" / "));
  }
}

function explodePrimedClone(state, owner, target, clone, dx, dy) {
  const radius = owner.abilityStats.detonateRadius;
  addCombatEffect(state, {
    type: "detonate",
    x: clone.x,
    y: clone.y,
    radius,
    elapsed: 0,
    duration: 0.28,
    color: "#C8C4B8",
    magnitude: Math.min(1.8, radius / 90)
  });

  const hitRadius = radius + target.radius;
  queueWeatheringStamp(state, clone.x, clone.y, 0, radius * 1.6, 4, owner.color, "zone", radius);
  spawnImpactParticles(state, clone.x, clone.y, "#D7D4C9", 10, 1.35, owner, target);
  triggerImpactCamera(state, 4.5, 0.14);
  spawnSkidDecal(state, clone.x, clone.y, Math.atan2(owner.vy, owner.vx) + Math.PI, 1.4, 2.4);
  state.hitStopTimer = Math.max(state.hitStopTimer, 0.045);
  emitAudio(state, "detonate");
  if (dx * dx + dy * dy <= hitRadius * hitRadius) {
    dealDamage(state, owner, target, 8, true, "ability");
    if (target.status.phaseTimer <= 0) {
      upgradeAbilityStats(state, owner, [
        { key: "detonateRadius", amount: 15, cap: 175 }
      ], "+15px");
      registerMitosisTrigger(state, owner);
    }
  }
  updateCombatWinner(state);
}

function updateStaticNodes(state, dt) {
  const [first, second] = state.balls;
  for (let index = state.staticNodes.length - 1; index >= 0; index -= 1) {
    const node = state.staticNodes[index];
    node.lifeRemaining = Math.max(0, node.lifeRemaining - dt);
    if (node.lifeRemaining <= 0) { state.staticNodes.splice(index, 1); continue; }
    const owner = node.ownerId === first.id ? first : node.ownerId === second.id ? second : null;
    const target = owner === first ? second : owner === second ? first : null;
    if (!owner || !target) { state.staticNodes.splice(index, 1); continue; }
    const dx = target.x - node.x, dy = target.y - node.y;
    const reach = target.radius + node.radius + 2;
    if (dx * dx + dy * dy <= reach * reach) {
      dealDamage(state, owner, target, node.damage, false, "ability");
      upgradeAbilityStats(state, owner, [
        { key: "overchargeNodes", amount: 1, cap: 7 }
      ], "+1 NODE");
      spawnImpactParticles(state, node.x, node.y, "#C4A455", 6, 0.7, owner, target);
      emitAudio(state, "arc-zap");
      state.staticNodes.splice(index, 1);
      updateCombatWinner(state);
    }
  }
}

function updateGravityWells(state, dt) {
  const [first, second] = state.balls;
  for (let index = state.gravityWells.length - 1; index >= 0; index -= 1) {
    const well = state.gravityWells[index];
    well.remaining = Math.max(0, well.remaining - dt);
    if (well.remaining <= 0) { state.gravityWells.splice(index, 1); continue; }
    const owner = well.ownerId === first.id ? first : well.ownerId === second.id ? second : null;
    const target = owner === first ? second : owner === second ? first : null;
    if (!owner || !target) { state.gravityWells.splice(index, 1); continue; }
    well.radius = owner.abilityStats.wellRadius;
    well.damage = owner.abilityStats.wellDamage;
    const dx = well.x - target.x, dy = well.y - target.y;
    const distance = Math.hypot(dx, dy);
    well.audioPulseTimer = Math.max(0, (well.audioPulseTimer || 0) - dt);
    if (distance < well.radius + target.radius && well.audioPulseTimer <= 0) {
      emitAudio(state, "gravity-pull");
      well.audioPulseTimer = 1;
    }
    if (distance < well.radius + target.radius && distance > 0.001) {
      const strength = 118 * (1 - Math.min(1, distance / (well.radius + target.radius)));
      const outwardX = -dx / distance, outwardY = -dy / distance;
      const outwardSpeed = target.vx * outwardX + target.vy * outwardY;
      if (outwardSpeed > 0) {
        const dampFraction = 1 - Math.pow(0.65, dt / 0.35);
        target.vx -= outwardX * outwardSpeed * dampFraction;
        target.vy -= outwardY * outwardSpeed * dampFraction;
      }
      target.vx += dx / distance * strength * dt;
      target.vy += dy / distance * strength * dt;
    }
    well.tickTimer -= dt;
    while (well.tickTimer <= 1e-9 && !state.winner) {
      if (distance <= well.radius + target.radius) {
        const dealt = dealDamage(state, owner, target, well.damage, false, "ability");
        if (dealt > 0) {
          owner.abilityStats.wellTicks += 1;
          const changes = [];
          const labels = [];
          if (owner.abilityStats.wellTicks % 3 === 0) {
            changes.push({ key: "wellRadius", amount: 12, cap: 160 });
            labels.push("+12px");
          }
          if (owner.abilityStats.wellTicks % 6 === 0) {
            changes.push({ key: "wellDamage", amount: 1, cap: 5 });
            labels.push("+1 TICK DMG");
          }
          if (changes.length) upgradeAbilityStats(state, owner, changes, labels.join(" / "));
          well.radius = owner.abilityStats.wellRadius;
          well.damage = owner.abilityStats.wellDamage;
        }
        updateCombatWinner(state);
      }
      well.tickTimer += 0.35;
    }
  }
}

function updateClones(state, dt, width, height) {
  const [first, second] = state.balls;
  const bounds = state.arenaBounds;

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
      clone.x = Math.max(bounds.left + clone.radius, Math.min(bounds.right - clone.radius, clone.x));
      clone.y = Math.max(bounds.top + clone.radius, Math.min(bounds.bottom - clone.radius, clone.y));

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

    if (clone.x < bounds.left + clone.radius) {
      clone.x = bounds.left + clone.radius;
      clone.vx = Math.abs(clone.vx);
    } else if (clone.x > bounds.right - clone.radius) {
      clone.x = bounds.right - clone.radius;
      clone.vx = -Math.abs(clone.vx);
    }

    if (clone.y < bounds.top + clone.radius) {
      clone.y = bounds.top + clone.radius;
      clone.vy = Math.abs(clone.vy);
    } else if (clone.y > bounds.bottom - clone.radius) {
      clone.y = bounds.bottom - clone.radius;
      clone.vy = -Math.abs(clone.vy);
    }

    const dx = target.x - clone.x;
    const dy = target.y - clone.y;
    const hitRadius = target.radius + clone.radius;
    if (dx * dx + dy * dy <= hitRadius * hitRadius) {
      dealDamage(state, owner, target, CLONE_CONTACT_DAMAGE, false, "ability");
      if (target.status.phaseTimer <= 0) registerMitosisTrigger(state, owner);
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
      spawnImpactParticles(state, clone.x, clone.y, "#D8B879", 8);
      emitAudio(state, "pop");
      state.clones.splice(index, 1);
    }
  }
}

function updateKnockoutSequence(state, simulationDelta, realDelta) {
  if (state.hitStopTimer > 0) {
    const stopDelta = Number.isFinite(realDelta) ? Math.max(0, realDelta) : Math.max(0, simulationDelta || 0);
    state.hitStopTimer = Math.max(0, state.hitStopTimer - stopDelta);
    if (state.hitStopTimer > 0) return;
  }
  if (!state.koStarted || state.koOverlayReady) return;
  if (state.koJustStarted) {
    state.koJustStarted = false;
    return;
  }
  // KO slow motion is a fixed real-time 0.25x, independent of the selected
  // match speed (which may itself be 0.5x, 1.5x or 2x).
  const shardDelta = realDelta * KO_SLOW_MOTION;
  for (let index = state.koShards.length - 1; index >= 0; index -= 1) {
    const shard = state.koShards[index];
    shard.life = Math.max(0, shard.life - realDelta);
    shard.vx *= 0.994;
    shard.vy *= 0.994;
    shard.x += shard.vx * shardDelta;
    shard.y += shard.vy * shardDelta;
    shard.angle += shard.spin * shardDelta;
    if (shard.life <= 0) state.koShards.splice(index, 1);
  }

  // Let the surviving fighter and remaining objects continue drifting at 0.25x
  // while preventing any further attacks or damage during the KO reveal.
  for (const ball of state.balls) {
    if (ball.id === state.knockedOutId) continue;
    ball.x += ball.vx * shardDelta;
    ball.y += ball.vy * shardDelta;
    clampEntityToArena(ball, state.arenaBounds);
  }
  for (const clone of state.clones) {
    clone.x += clone.vx * shardDelta;
    clone.y += clone.vy * shardDelta;
    clampEntityToArena(clone, state.arenaBounds);
  }
  for (const projectile of state.projectiles) {
    projectile.x += projectile.vx * shardDelta;
    projectile.y += projectile.vy * shardDelta;
    clampEntityToArena(projectile, state.arenaBounds);
  }

  state.koSlowRemaining = Math.max(0, state.koSlowRemaining - realDelta);
  if (state.koSlowRemaining <= 0) {
    state.koOverlayReady = true;
    state.koShards.length = 0;
  }
  updateTransientVisuals(state, shardDelta, realDelta);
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
  height = ARENA_HEIGHT,
  realDeltaTime = deltaTime
) {
  if (!state || !Number.isFinite(deltaTime) || deltaTime <= 0) return;

  const dt = Math.min(deltaTime, 0.05);
  const realDt = Math.max(0, Math.min(Number.isFinite(realDeltaTime) ? realDeltaTime : dt, 0.1));
  updateWallSegments(state, dt);
  if (state.winner) {
    updateKnockoutSequence(state, dt, realDt);
    return;
  }

  if (state.introTimer > 0) {
    state.introTimer = Math.max(0, state.introTimer - dt);
    if (state.introTimer <= 0) {
      for (const ball of state.balls) {
        ball.vx = Math.cos(ball.launchAngle) * ball.baseSpeed;
        ball.vy = Math.sin(ball.launchAngle) * ball.baseSpeed;
      }
      emitAudio(state, "faceoff-launch");
    }
    return;
  }

  state.hitStopTimer = Math.max(0, state.hitStopTimer - dt);
  state.shakeTimer = Math.max(0, state.shakeTimer - dt);
  state.shakeStrength = state.shakeTimer > 0 ? Math.max(0, state.shakeStrength - dt * 18) : 0;
  if (state.hitStopTimer > 0) return;
  state.width = width;
  state.height = height;
  state.elapsed += dt;
  const wasSuddenDeath = state.suddenDeathActive;
  updateSuddenDeathBounds(state, width, height);
  if (!wasSuddenDeath && state.suddenDeathActive) {
    state.bannerText = "SUDDEN DEATH";
    state.bannerKind = "danger";
    emitAudio(state, "sudden-death-start");
    state.bannerTimer = state.bannerDuration = 1.15;
    triggerImpactCamera(state, 3.5, 0.14);
  }
  state.damageCooldown = Math.max(0, state.damageCooldown - dt);

  for (let index = 0; index < state.balls.length; index += 1) {
    const ball = state.balls[index];
    const beforeHp = state.balls[1 - index].hp;
    const beforeSelfHp = ball.hp;
    const beforeCooldowns = ball.abilities.map((ability) => ability.cooldownRemaining);
    const effectsBefore = state.effects.length;
    const wellsBefore = state.gravityWells.length;
    updateAbilities(ball, state.balls[1 - index], state, dt);
    const target = state.balls[1 - index];
    for (let effectIndex = effectsBefore; effectIndex < state.effects.length; effectIndex += 1) {
      const effect = state.effects[effectIndex];
      if (effect && Number.isFinite(effect.x) && Number.isFinite(effect.y)) {
        queueWeatheringStamp(
          state, effect.x, effect.y, 0,
          (effect.radius || 34) * 1.35, 4,
          ball.color, "zone", effect.radius || 34
        );
      }
    }
    for (let wellIndex = wellsBefore; wellIndex < state.gravityWells.length; wellIndex += 1) {
      const well = state.gravityWells[wellIndex];
      queueWeatheringStamp(state, well.x, well.y, 0, 0, 3, well.color || ball.color, "zone", well.radius);
    }
    if (target.hp < beforeHp) {
      const damage = beforeHp - target.hp;
      target.status.hitFlashTimer = 0.075;
      target.hpFlashTimer = 0.12;
      target.hpFlashColor = "#D9534F";
      spawnCombatText(state, target.x, target.y - target.radius - 8, "-" + Math.ceil(damage), "#D96B6B", damage >= 10);
      spawnImpactParticles(state, target.x, target.y, "#D6D9DE", 9, 1.2, ball, target);
      queueWeatheringStamp(
        state, target.x, target.y, Math.atan2(ball.vy, ball.vx) + Math.PI,
        22 + Math.min(24, damage * 1.1), 10 + Math.min(8, damage * 0.4),
        target.color, "impact"
      );
      if (damage >= 20) triggerImpactFrame(state, target.x, target.y, 2, 0.05);
      state.hitStopTimer = Math.max(state.hitStopTimer, 0.045);
      triggerImpactCamera(state, 3.8, 0.12);
      emitAudio(state, ball.archetypeId === "titan" ? "shockwave" : "ability-hit");
      if (target.hp <= 0 && beforeHp > 0) {
        triggerImpactCamera(state, 5, 0.18);
        beginKnockout(state, target);
      }
    }
    if (ball.hp > beforeSelfHp) {
      const healed = ball.hp - beforeSelfHp;
      ball.hpFlashTimer = 0.12;
      ball.hpFlashColor = "#8FA893";
      if (ball.stats) ball.stats.healingDone += healed;
      queueHpDelta(state, ball, healed, "heal");
      spawnCombatText(state, ball.x, ball.y - ball.radius - 8, "+" + Math.ceil(healed), "#7FA68A");
    }
    for (let i = 0; i < ball.abilities.length; i += 1) {
      if (ball.abilities[i].cooldownRemaining > beforeCooldowns[i]) {
        const id = ball.abilities[i].id;
        if (ball.stats) ball.stats.abilitiesCast += 1;
        triggerCastPop(ball, id);
        const movementAngle = Math.atan2(ball.vy, ball.vx);
        if (id === "dash" || id === "reckless-slam" || id === "blink-strike" || id === "recoil-dash") {
          queueWeatheringStamp(
            state, ball.x, ball.y, movementAngle,
            42 + Math.min(22, Math.hypot(ball.vx, ball.vy) * 0.045),
            5.5, ball.color, "streak"
          );
        }
        if (
          id === "nova" || id === "shockwave" || id === "detonate" ||
          id === "gravity-well" || id === "flare-up" || id === "reckless-slam" ||
          id === "blood-boil" || id === "repulse"
        ) {
          const zoneTarget = id === "gravity-well" ? target : ball;
          queueWeatheringStamp(
            state, zoneTarget.x, zoneTarget.y, 0,
            82, 3.5, ball.color, "zone",
            id === "nova" ? 62 : id === "gravity-well" ? 48 : 42
          );
        }
        emitAudio(state, "ability-cast", {
          fighterId: ball.archetypeId,
          abilityId: id,
          stats: ball.abilityStats
        });
        spawnImpactParticles(state, ball.x, ball.y, ball.color, 7, 0.72, ball, state.balls[1 - index]);
        if (ball.archetypeId === "vanguard" && id === "dash") {
          spawnSkidDecal(state, ball.x, ball.y, Math.atan2(ball.vy, ball.vx) + Math.PI, 1.5, 2.5);
        } else if (ball.archetypeId === "titan" && id === "shockwave") {
          spawnSkidDecal(state, ball.x, ball.y, Math.atan2(ball.vy, ball.vx) + Math.PI, 1.3, 2.2);
          triggerImpactCamera(state, 3.2, 0.12);
        }
      }
    }
    if (state.winner) {
      if (!state.koStarted) {
        const defeated = state.balls.find((fighter) => fighter.hp <= 0);
        if (defeated) beginKnockout(state, defeated);
      }
      updateKnockoutSequence(state, dt, realDt);
      return;
    }
  }

  updateFighterEntities(state, dt);
  if (state.winner) {
    updateKnockoutSequence(state, dt, realDt);
    return;
  }
  updateProjectiles(state, dt, width, height);
  if (state.winner) {
    updateKnockoutSequence(state, dt, realDt);
    return;
  }
  updateStaticNodes(state, dt);
  updateGravityWells(state, dt);
  if (state.winner) {
    updateKnockoutSequence(state, dt, realDt);
    return;
  }
  updateClones(state, dt, width, height);
  if (state.winner) {
    updateKnockoutSequence(state, dt, realDt);
    return;
  }
  updateEffects(state, dt);

  for (let index = 0; index < state.balls.length; index += 1) {
    const ball = state.balls[index];
    updateAbilityAmbientParticles(state, ball, state.balls[1 - index], dt);
    updateBallAnimations(ball, dt, state.balls[1 - index]);
    const weatheringMotion = ball.status.dashTimer > 0 ||
      ball.status.phantomLungeTimer > 0 || ball.status.surgeTimer > 0;
    if (weatheringMotion) {
      ball.status.weatheringTimer = Math.max(0, ball.status.weatheringTimer - dt);
      if (ball.status.weatheringTimer <= 0) {
        queueWeatheringStamp(
          state, ball.x, ball.y, Math.atan2(ball.vy, ball.vx),
          34, 4.5, ball.color, "streak"
        );
        ball.status.weatheringTimer = 0.11;
      }
    } else {
      ball.status.weatheringTimer = 0;
    }
    ball.status.hitFlashTimer = Math.max(0, ball.status.hitFlashTimer - dt);
    const trailLimit = ball.status.dashTimer > 0 ? DASH_TRAIL_LENGTH : TRAIL_LENGTH;
    if (ball.status.trail.length >= trailLimit) ball.status.trail.splice(0, ball.status.trail.length - trailLimit + 1);
    ball.status.trail.push({ x: ball.x, y: ball.y });
    clampBallSpeed(ball);
    if (ball.status.telegraphTimer <= 0 && ball.status.blinkFadeTimer <= 0) {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
    }
    resolveWallCollision(ball, width, height, state);
    clampBallSpeed(ball);
  }

  resolveBallCollision(state);
  if (state.winner) {
    updateKnockoutSequence(state, dt, realDt);
    return;
  }

  for (const ball of state.balls) {
    resolveWallCollision(ball, width, height, state);
    clampBallSpeed(ball);
    clampEntityToArena(ball, state.arenaBounds);
  }
  for (const clone of state.clones) clampEntityToArena(clone, state.arenaBounds);
  for (const node of state.staticNodes) clampEntityToArena(node, state.arenaBounds);
  for (let index = 0; index < state.balls.length; index += 1) {
    recordMotionSample(state.balls[index]);
  }
  updateTransientVisuals(state, dt);
}

function updateAbilityAmbientParticles(state, ball, opponent, dt) {
  const status = ball.status;
  let active = status.dashTimer > 0 ||
    status.armorTimer > 0 ||
    status.shieldTimer > 0 ||
    status.phaseTimer > 0 ||
    status.blinkFadeTimer > 0 ||
    status.phantomLungeTimer > 0 ||
    status.speedBoostTimer > 0 ||
    status.gravityWellTimer > 0 ||
    Boolean(status.tether) ||
    (status.slowEffects && status.slowEffects.length > 0);

  if (ball.archetypeId === "splitter") {
    for (let index = 0; index < state.clones.length; index += 1) {
      if (state.clones[index].ownerId === ball.id) { active = true; break; }
    }
  }
  if (!active) {
    for (let index = 0; index < ball.abilities.length; index += 1) {
      const ability = ball.abilities[index];
      if (ability.effect || ability.flashTimer > 0) { active = true; break; }
    }
  }
  if (!active) {
    status.ambientTimer = 0;
    return;
  }

  status.ambientTimer = Math.max(0, (status.ambientTimer || 0) - dt);
  if (status.ambientTimer > 0) return;
  const angle = Math.random() * Math.PI * 2;
  const x = ball.x + Math.cos(angle) * (ball.radius + 4);
  const y = ball.y + Math.sin(angle) * (ball.radius + 4);
  spawnImpactParticles(state, x, y, ball.color, 1, 0.24, ball, opponent);
  status.ambientTimer = 0.085;
}

function updateTransientVisuals(state, dt, realDt = dt) {
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.life -= dt;
    p.age = (p.age || 0) + dt;
    const drag = Math.pow(p.drag || 0.95, dt * 60);
    p.vx *= drag;
    p.vy *= drag;

    if (p.homeId) {
      let home = null;
      for (let index = 0; index < state.balls.length; index += 1) {
        if (state.balls[index].id === p.homeId) { home = state.balls[index]; break; }
      }
      if (home) {
        const dx = home.x - p.x, dy = home.y - p.y;
        const distance = Math.hypot(dx, dy) || 1;
        p.vx += dx / distance * 190 * dt;
        p.vy += dy / distance * 190 * dt;
      }
    }
    if (p.shape === "electric") {
      p.vx += Math.sin(p.age * 83 + p.rotation) * p.jitter * 7 * dt;
      p.vy += Math.cos(p.age * 71 + p.rotation * 1.7) * p.jitter * 7 * dt;
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rotation += (p.spin || 0) * dt;

    if (p.shape === "ice" && p.life > 0) {
      p.flakeTimer -= dt;
      if (p.flakeTimer <= 0) {
        spawnIceFlake(state, p.x, p.y, "#E5E7EB");
        p.flakeTimer = 0.07;
      }
    } else if (p.shape === "bubble") {
      const progress = 1 - p.life / p.maxLife;
      p.size = p.baseSize + progress * 7;
    }

    if (p.life <= 0) {
      state.particles.splice(i, 1);
      recycleParticle(state, p);
    }
  }

  for (let i = state.impactDecals.length - 1; i >= 0; i -= 1) {
    const decal = state.impactDecals[i];
    decal.life -= realDt;
    if (decal.life <= 0) {
      state.impactDecals.splice(i, 1);
      if (state.decalPool.length < MAX_DECAL_POOL) state.decalPool.push(decal);
    }
  }

  for (let i = state.floatingTexts.length - 1; i >= 0; i -= 1) {
    const item = state.floatingTexts[i];
    item.life -= dt;
    const progress = 1 - item.life / item.maxLife;
    item.x += (item.vx || 0) * dt +
      Math.sin((item.curvePhase || 0) + progress * 4) * (item.curve || 0) * dt * 0.22;
    item.y += (item.vy ?? -22) * dt;
    item.vx = (item.vx || 0) * Math.pow(0.94, dt * 60);
    if (item.life <= 0) state.floatingTexts.splice(i, 1);
  }

  state.vignetteTimer = Math.max(0, (state.vignetteTimer || 0) - realDt);
  if (state.vignetteTimer <= 0) state.vignetteStrength = 0;
  state.cameraPunchTimer = Math.max(0, (state.cameraPunchTimer || 0) - realDt);
  state.bannerTimer = Math.max(0, (state.bannerTimer || 0) - realDt);
}
