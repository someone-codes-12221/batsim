import { getArchetype, getFighterVisualProfile } from "./abilities.js?v=15";

const ARENA_COLOR = "#14161B";
const TEXT_COLOR = "#F0F1F3";
const TAU = Math.PI * 2;
const SHARD_POINTS = [[-0.52, -0.22], [0.36, -0.5], [0.18, 0.04], [0.48, 0.34], [-0.24, 0.52]];
const WALL_SEGMENTS_PER_SIDE = 8;
const WALL_BASE_COLOR = "#2A2D36";
const WALL_FLASH_COLOR = "#E5E7EB";
const IMPACT_BACKGROUND = "#E5E7EB";
const IMPACT_INK = "#0D0E11";
const BACKDROP_COLOR = "#101217";
const BACKDROP_GRID_COLOR = "#13151A";
const BACKDROP_TICK_COLOR = "#1B1E26";
const BACKDROP_ORIGIN = -270;
const BACKDROP_SIZE = 1080;
const backdropCanvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
const backdropContext = backdropCanvas?.getContext("2d") || null;
if (backdropCanvas && backdropContext) {
  backdropCanvas.width = BACKDROP_SIZE;
  backdropCanvas.height = BACKDROP_SIZE;
  backdropContext.fillStyle = BACKDROP_COLOR;
  backdropContext.fillRect(0, 0, BACKDROP_SIZE, BACKDROP_SIZE);
  backdropContext.strokeStyle = BACKDROP_GRID_COLOR;
  backdropContext.lineWidth = 1;
  backdropContext.beginPath();
  for (let coordinate = 0; coordinate <= BACKDROP_SIZE; coordinate += 45) {
    backdropContext.moveTo(coordinate + 0.5, 0);
    backdropContext.lineTo(coordinate + 0.5, BACKDROP_SIZE);
    backdropContext.moveTo(0, coordinate + 0.5);
    backdropContext.lineTo(BACKDROP_SIZE, coordinate + 0.5);
  }
  backdropContext.stroke();
  backdropContext.fillStyle = BACKDROP_TICK_COLOR;
  for (let x = 0; x <= BACKDROP_SIZE; x += 45) {
    for (let y = 0; y <= BACKDROP_SIZE; y += 45) {
      backdropContext.fillRect(x - 2, y - 2, 4, 4);
    }
  }
}
const weatheringCanvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
const weatheringContext = weatheringCanvas?.getContext("2d") || null;
let weatheringOwnerState = null;
if (weatheringCanvas) {
  weatheringCanvas.width = 540;
  weatheringCanvas.height = 540;
}
const ELECTRIC_POINTS = [[-0.55, 0.12], [-0.12, -0.48], [0.02, -0.04], [0.5, -0.28], [0.12, 0.12], [0.44, 0.42]];
const CAMERA_SHAKE = { x: 0, y: 0 };
const MATTE_PHASE_DASH = [5, 4];
const MATTE_APERTURE_DASH = [7, 5];
const MATTE_PHANTOM_DASH = [2, 4];

export function createCameraState(width, height) {
  return { camX: width * 0.5, camY: height * 0.5, camZoom: 1 };
}

export function resetCameraState(camera, width, height) {
  camera.camX = width * 0.5;
  camera.camY = height * 0.5;
  camera.camZoom = 1;
}

function clampCameraAxis(value, lower, upper, center) {
  return lower <= upper ? Math.max(lower, Math.min(upper, value)) : center;
}

export function updateCameraState(state, camera, deltaTime) {
  if (!camera || !state) return;
  const centerX = state.width * 0.5;
  const centerY = state.height * 0.5;
  const dt = Math.max(0, Math.min(Number.isFinite(deltaTime) ? deltaTime : 0, 0.1));

  if (state.introTimer > 0 && !state.winner) {
    camera.camX = centerX;
    camera.camY = centerY;
    camera.camZoom = 1;
    return;
  }

  const [one, two] = state.balls;
  const distance = Math.hypot(two.x - one.x, two.y - one.y);
  const close = Math.max(0, Math.min(1, (260 - distance) / (260 - 100)));
  const smoothClose = close * close * (3 - 2 * close);
  const targetZoom = state.winner ? 1 : 1 + smoothClose * 0.16;

  const bounds = state.arenaBounds || { left: 0, top: 0, right: state.width, bottom: state.height };
  let targetX = state.winner
    ? (state.koFocusX ?? centerX)
    : centerX + ((one.x + two.x) * 0.5 - centerX) * 0.72;
  let targetY = state.winner
    ? (state.koFocusY ?? centerY)
    : centerY + ((one.y + two.y) * 0.5 - centerY) * 0.72;

  const halfViewX = state.width / (2 * targetZoom);
  const halfViewY = state.height / (2 * targetZoom);
  targetX = clampCameraAxis(targetX, bounds.left + halfViewX, bounds.right - halfViewX, centerX);
  targetY = clampCameraAxis(targetY, bounds.top + halfViewY, bounds.bottom - halfViewY, centerY);

  const positionAlpha = 1 - Math.exp(-5.2 * dt);
  const zoomAlpha = 1 - Math.exp(-3.8 * dt);
  camera.camX += (targetX - camera.camX) * positionAlpha;
  camera.camY += (targetY - camera.camY) * positionAlpha;
  camera.camZoom += (targetZoom - camera.camZoom) * zoomAlpha;

  const halfCurrentX = state.width / (2 * camera.camZoom);
  const halfCurrentY = state.height / (2 * camera.camZoom);
  camera.camX = clampCameraAxis(camera.camX, bounds.left + halfCurrentX, bounds.right - halfCurrentX, centerX);
  camera.camY = clampCameraAxis(camera.camY, bounds.top + halfCurrentY, bounds.bottom - halfCurrentY, centerY);
}

function applyCameraTransform(context, state, camera, offsetX = 0, offsetY = 0, extraZoom = 1) {
  const centerX = state.width * 0.5;
  const centerY = state.height * 0.5;
  const camX = camera?.camX ?? centerX;
  const camY = camera?.camY ?? centerY;
  const zoom = (camera?.camZoom ?? 1) * extraZoom;
  context.translate(centerX + offsetX, centerY + offsetY);
  context.scale(zoom, zoom);
  context.translate(-camX, -camY);
}

function drawParallaxBackdrop(context, state, camera) {
  context.fillStyle = BACKDROP_COLOR;
  context.fillRect(0, 0, state.width, state.height);
  if (!backdropCanvas) return;

  const centerX = state.width * 0.5;
  const centerY = state.height * 0.5;
  const camZoom = camera?.camZoom ?? 1;
  const parallaxZoom = 1 + (camZoom - 1) * 0.45;
  const camX = camera?.camX ?? centerX;
  const camY = camera?.camY ?? centerY;
  const parallaxX = centerX + (camX - centerX) * 0.45;
  const parallaxY = centerY + (camY - centerY) * 0.45;

  context.save();
  context.translate(centerX, centerY);
  context.scale(parallaxZoom, parallaxZoom);
  context.translate(-parallaxX, -parallaxY);
  context.drawImage(backdropCanvas, BACKDROP_ORIGIN, BACKDROP_ORIGIN);
  context.restore();
}

function getCameraShake(state) {
  if (!(state.shakeTimer > 0 && state.shakeStrength > 0)) {
    CAMERA_SHAKE.x = 0;
    CAMERA_SHAKE.y = 0;
    return CAMERA_SHAKE;
  }
  const duration = Math.max(0.001, state.shakeDuration || 0.18);
  const phase = (duration - state.shakeTimer) * 92;
  const seed = state.shakePhase || 0;
  CAMERA_SHAKE.x = Math.sin(phase * 1.73 + seed) * state.shakeStrength +
    Math.sin(phase * 2.91 + seed * 0.53) * state.shakeStrength * 0.28;
  CAMERA_SHAKE.y = Math.cos(phase * 2.17 + seed * 1.31) * state.shakeStrength * 0.72 +
    Math.sin(phase * 3.63 + seed * 0.77) * state.shakeStrength * 0.2;
  return CAMERA_SHAKE;
}

function drawShockwaveRings(context, x, y, radius, progress, color, magnitude = 1) {
  const fade = Math.max(0, 1 - progress);
  for (let ring = 0; ring < 3; ring += 1) {
    const ringRadius = radius * (0.72 + ring * 0.14) + ring * 3;
    context.beginPath();
    context.arc(x, y, ringRadius, 0, TAU);
    context.strokeStyle = color;
    context.globalAlpha = fade * (0.62 - ring * 0.15) * magnitude;
    context.lineWidth = Math.max(0.7, (3.8 - ring * 1.05) * fade);
    context.stroke();
  }
}

function drawAbilityEffects(context, state) {
  for (const ball of state.balls) {
    for (const ability of ball.abilities) {
      const effect = ability.effect;
      if (!effect || (effect.radius <= 0 && effect.type !== "echo-trail")) continue;
      const progress = Math.min(1, effect.elapsed / Math.max(0.001, effect.duration));
      if (effect.type === "chrono-field") {
        context.beginPath(); context.arc(ball.x, ball.y, effect.radius, 0, TAU);
        context.strokeStyle = "#B89B6A"; context.globalAlpha = 0.46; context.lineWidth = 2.2; context.setLineDash([8, 6]); context.stroke(); context.setLineDash([]);
        for (let tick = 0; tick < 16; tick += 1) {
          const a = tick * TAU / 16 + state.elapsed * 0.08;
          context.beginPath(); context.moveTo(ball.x + Math.cos(a) * (effect.radius - 5), ball.y + Math.sin(a) * (effect.radius - 5));
          context.lineTo(ball.x + Math.cos(a) * (effect.radius + 2), ball.y + Math.sin(a) * (effect.radius + 2));
          context.strokeStyle = "#B89B6A"; context.globalAlpha = 0.62; context.lineWidth = 1.2; context.stroke();
        }
        continue;
      }
      if (effect.type === "prism-lock") {
        const length = Math.hypot(state.width, state.height), dx = Math.cos(effect.angle), dy = Math.sin(effect.angle);
        context.beginPath(); context.moveTo(ball.x, ball.y); context.lineTo(ball.x + dx * length, ball.y + dy * length);
        context.strokeStyle = "#C8D0D8"; context.globalAlpha = 0.72; context.lineWidth = 1.2; context.setLineDash([5, 7]); context.stroke(); context.setLineDash([]);
        continue;
      }
      if (effect.type === "echo-trail") {
        const samples = ball.echoSamples;
        if (samples && ball.echoSampleCount > 1) {
          context.beginPath();
          const count = Math.min(ball.echoSampleCount, samples.length);
          for (let step = 0; step < count; step += 1) {
            const idx = (ball.echoSampleCursor - 1 - step + samples.length) % samples.length;
            const point = samples[idx];
            if (step === 0) context.moveTo(point.x, point.y); else context.lineTo(point.x, point.y);
          }
          context.strokeStyle = "#8B7FA8"; context.globalAlpha = 0.54; context.lineWidth = 2; context.setLineDash([6, 5]); context.stroke(); context.setLineDash([]);
        }
        continue;
      }
      if (effect.type === "titan-shockwave") {
        drawShockwaveRings(context, ball.x, ball.y, effect.radius, progress, "#B9C0CA", effect.magnitude || 1);
      } else if (effect.type === "reaper-slash") {
        const sweep = effect.angle + progress * 0.58;
        context.beginPath();
        context.arc(ball.x, ball.y, effect.radius, sweep - 1.265, sweep + 1.265);
        context.strokeStyle = "#8C3B42";
        context.globalAlpha = 0.86 * (1 - progress * 0.55);
        context.lineWidth = 12 * (1 - progress * 0.35);
        context.lineCap = "round";
        context.stroke();
        context.beginPath();
        context.arc(ball.x, ball.y, effect.radius - 7, sweep - 0.78, sweep + 0.66);
        context.strokeStyle = "#C47A7F";
        context.globalAlpha = 0.58 * (1 - progress);
        context.lineWidth = 2;
        context.stroke();
        context.lineCap = "butt";
      } else if (effect.type === "fury-boil") {
        drawShockwaveRings(context, ball.x, ball.y, effect.radius, progress, "#B85D3B", 0.95);
      } else if (effect.type === "nova") {
        drawShockwaveRings(context, ball.x, ball.y, effect.radius, progress, "#D6E2EB", 0.9);
      } else {
        context.beginPath();
        context.arc(ball.x, ball.y, effect.radius, 0, TAU);
        context.strokeStyle = "#7897B3";
        context.globalAlpha = 0.58 * (1 - progress);
        context.lineWidth = 2;
        context.stroke();
      }
    }
  }

  for (const effect of state.effects) {
    const progress = Math.min(1, effect.elapsed / Math.max(0.001, effect.duration));
    if (effect.type === "prism-beam" || effect.type === "prism-split") {
      context.beginPath(); context.moveTo(effect.x, effect.y); context.lineTo(effect.targetX, effect.targetY);
      context.strokeStyle = "#C8D0D8"; context.globalAlpha = 0.95 * (1 - progress);
      context.lineWidth = Math.max(2, effect.radius * 1.2); context.lineCap = "square"; context.stroke(); context.lineCap = "butt";
      continue;
    }
    if (effect.type === "prism-split-ray") {
      const length = Math.hypot(state.width, state.height);
      context.beginPath(); context.moveTo(effect.x, effect.y);
      context.lineTo(effect.endX ?? effect.x + Math.cos(effect.angle || 0) * length, effect.endY ?? effect.y + Math.sin(effect.angle || 0) * length);
      if (Number.isFinite(effect.reflectedEndX) && Number.isFinite(effect.reflectedEndY)) {
        context.moveTo(effect.endX, effect.endY); context.lineTo(effect.reflectedEndX, effect.reflectedEndY);
      }
      context.strokeStyle = "#B8C2CC"; context.globalAlpha = 0.72 * (1 - progress);
      context.lineWidth = Math.max(1.5, effect.radius); context.stroke();
      continue;
    }
    if (effect.type === "prism-node") {
      context.save(); context.translate(effect.x, effect.y); context.rotate(state.elapsed * 0.6);
      context.beginPath(); context.moveTo(0, -effect.radius); context.lineTo(effect.radius, 0); context.lineTo(0, effect.radius); context.lineTo(-effect.radius, 0); context.closePath();
      context.fillStyle = "#8E99A5"; context.fill(); context.strokeStyle = "#D4DBE2"; context.lineWidth = 1.2; context.stroke(); context.restore();
      continue;
    }
    if (effect.type === "chrono-rewind") {
      const radius = effect.radius * (0.25 + progress * 0.75);
      context.beginPath(); context.arc(effect.x, effect.y, radius, 0, TAU);
      context.strokeStyle = "#B89B6A"; context.globalAlpha = 0.82 * (1 - progress); context.lineWidth = 3; context.setLineDash([7, 4]); context.stroke(); context.setLineDash([]);
      continue;
    }
    if (effect.type === "orbit-pull" || effect.type === "echo-second-hit") {
      const radius = effect.radius * (0.35 + progress * 0.65);
      context.beginPath(); context.arc(effect.x, effect.y, radius, 0, TAU);
      context.strokeStyle = effect.color; context.globalAlpha = 0.75 * (1 - progress); context.lineWidth = 2.2; context.stroke();
      continue;
    }
    if (effect.type === "volt-arc") {
      const dx = effect.targetX - effect.x;
      const dy = effect.targetY - effect.y;
      const length = Math.hypot(dx, dy) || 1;
      const px = -dy / length, py = dx / length;
      context.beginPath();
      context.moveTo(effect.x, effect.y);
      for (let step = 1; step < 7; step += 1) {
        const t = step / 7;
        const offset = (step % 2 ? 1 : -1) * 5.5;
        context.lineTo(effect.x + dx * t + px * offset, effect.y + dy * t + py * offset);
      }
      context.lineTo(effect.targetX, effect.targetY);
      context.strokeStyle = "#C4A455";
      context.globalAlpha = 1 - progress;
      context.lineWidth = 2.2;
      context.stroke();
      continue;
    }
    if (effect.type === "phantom-afterimage") {
      context.beginPath();
      context.arc(effect.x, effect.y, effect.radius, 0, TAU);
      context.strokeStyle = "#6E6B9E";
      context.globalAlpha = 0.32 * (1 - progress);
      context.lineWidth = 2;
      context.setLineDash([5, 5]);
      context.stroke();
      context.setLineDash([]);
      continue;
    }
    if (effect.type === "detonate") {
      const radius = effect.radius * (0.35 + progress * 0.65);
      drawShockwaveRings(context, effect.x, effect.y, radius, progress, "#C8C4B8", effect.magnitude || 0.95);
      continue;
    }
    const radius = effect.radius * Math.min(1, 0.35 + progress * 0.65);
    context.beginPath();
    context.arc(effect.x, effect.y, radius, 0, TAU);
    context.strokeStyle = effect.color;
    context.globalAlpha = 0.6 * (1 - progress);
    context.lineWidth = 2;
    context.stroke();
  }
  context.globalAlpha = 1;
}

function drawTethers(context, state) {
  const [first, second] = state.balls;
  for (const ball of state.balls) {
    const tether = ball.status.tether;
    if (!tether) continue;
    const target = tether.targetId === first.id ? first : second;
    context.beginPath();
    context.moveTo(ball.x, ball.y);
    context.lineTo(target.x, target.y);
    context.strokeStyle = "rgba(142, 91, 124, 0.78)";
    context.lineWidth = 1.6;
    context.setLineDash([5, 5]);
    context.stroke();
    context.setLineDash([]);
  }
}

function drawProjectiles(context, state) {
  for (const projectile of state.projectiles) {
    if (projectile.type === "ricochet" && Array.isArray(projectile.trail) && projectile.trail.length) {
      context.beginPath();
      context.moveTo(projectile.trail[0].x, projectile.trail[0].y);
      for (let i = 1; i < projectile.trail.length; i += 1) {
        context.lineTo(projectile.trail[i].x, projectile.trail[i].y);
      }
      context.lineTo(projectile.x, projectile.y);
      context.strokeStyle = "#4F7D8C";
      context.globalAlpha = 0.35 + Math.min(0.35, projectile.bounces * 0.06);
      context.lineWidth = 1.6 + projectile.bounces * 0.55;
      context.lineCap = "round";
      context.stroke();
      context.lineCap = "butt";
      context.globalAlpha = 1;
    }
    if (projectile.type === "siphon") {
      context.beginPath();
      context.arc(projectile.x, projectile.y, projectile.radius, 0, TAU);
      context.fillStyle = projectile.color;
      context.fill();
      context.strokeStyle = projectile.outline;
      context.lineWidth = 1.3;
      context.stroke();
      context.beginPath();
      context.arc(projectile.x, projectile.y, 2.4, 0, TAU);
      context.fillStyle = "#E0C5D5";
      context.fill();
      continue;
    }

    const speed = Math.hypot(projectile.vx, projectile.vy) || 1;
    const ux = projectile.vx / speed;
    const uy = projectile.vy / speed;
    const px = -uy;
    const py = ux;
    const nose = projectile.radius + 3;
    context.beginPath();
    context.moveTo(projectile.x + ux * nose, projectile.y + uy * nose);
    context.lineTo(projectile.x - px * projectile.radius, projectile.y - py * projectile.radius);
    context.lineTo(projectile.x - ux * projectile.radius, projectile.y - uy * projectile.radius);
    context.lineTo(projectile.x + px * projectile.radius, projectile.y + py * projectile.radius);
    context.closePath();
    context.fillStyle = projectile.color;
    context.fill();
    context.strokeStyle = projectile.outline;
    context.lineWidth = 1.2;
    context.stroke();
  }
}

function drawNewEntities(context, state) {
  for (const node of state.staticNodes) {
    const fade = Math.min(1, node.lifeRemaining / 0.45);
    context.globalAlpha = fade;
    context.fillStyle = "#C4A455";
    context.strokeStyle = "#E0C987";
    context.lineWidth = 1;
    context.beginPath();
    context.arc(node.x, node.y, node.radius, 0, TAU);
    context.fill();
    context.stroke();
    context.beginPath();
    context.moveTo(node.x - 3, node.y);
    context.lineTo(node.x + 3, node.y);
    context.moveTo(node.x, node.y - 3);
    context.lineTo(node.x, node.y + 3);
    context.stroke();
  }
  for (const patch of state.emberPatches || []) {
    const fade = Math.max(0.18, Math.min(0.82, patch.lifeRemaining / 1.4));
    context.globalAlpha = fade;
    context.fillStyle = "#8D4C30";
    context.strokeStyle = "#D29A70";
    context.lineWidth = 1.4;
    context.beginPath();
    context.arc(patch.x, patch.y, patch.radius, 0, TAU);
    context.fill();
    context.stroke();
    context.globalAlpha = fade * 0.72;
    context.beginPath();
    context.arc(patch.x, patch.y, patch.radius * 0.48, 0, TAU);
    context.strokeStyle = "#E0B28A";
    context.lineWidth = 1;
    context.stroke();
  }
  context.globalAlpha = 1;
  for (const well of state.gravityWells) {
    const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 5);
    context.globalAlpha = 0.5 + pulse * 0.15;
    context.strokeStyle = "#4E8A87";
    context.lineWidth = 1.8;
    context.setLineDash([7, 5]);
    context.beginPath();
    context.arc(well.x, well.y, well.radius * (0.96 + pulse * 0.04), 0, TAU);
    context.stroke();
    context.setLineDash([]);
    context.globalAlpha = 0.28;
    context.beginPath();
    context.arc(well.x, well.y, well.radius * 0.56, 0, TAU);
    context.stroke();
    context.globalAlpha = 0.8;
    context.beginPath();
    context.arc(well.x, well.y, 3, 0, TAU);
    context.fillStyle = "#86B6B1";
    context.fill();
  }
  context.globalAlpha = 1;
}

function drawClones(context, state) {
  for (const clone of state.clones) {
    context.beginPath();
    context.arc(clone.x, clone.y, clone.radius, 0, TAU);
    context.fillStyle = clone.color;
    context.fill();
    if (clone.primed) {
      const pulse = 0.64 + 0.24 * (0.5 + 0.5 * Math.sin(state.elapsed * 24 + clone.id));
      context.strokeStyle = "rgba(218, 215, 204, " + pulse + ")";
      context.lineWidth = 2.2;
    } else {
      context.strokeStyle = clone.outline;
      context.lineWidth = 1.3;
    }
    context.stroke();
  }
}

function drawArmorAndShield(context, ball) {
  if (ball.status.armorTimer > 0) {
    const strength = Math.min(1, ball.status.armorTimer / 0.35);
    context.beginPath();
    context.arc(ball.x, ball.y, ball.radius + 8, 0, TAU);
    context.strokeStyle = "rgba(211, 151, 139, " + (0.35 + strength * 0.38) + ")";
    context.lineWidth = 2.2;
    context.stroke();
  }

  if (ball.status.shieldTimer > 0 && ball.status.shieldHp > 0) {
    context.beginPath();
    context.arc(ball.x, ball.y, ball.radius + 7, 0, TAU);
    context.strokeStyle = "rgba(194, 201, 211, 0.75)";
    context.lineWidth = 2;
    context.stroke();
  }
}

function drawTelegraphPulse(context, ball) {
  if (ball.status.telegraphTimer <= 0) return;
  const progress = 1 - ball.status.telegraphTimer / 0.15;
  const pulse = 0.2 + 0.24 * Math.sin(progress * Math.PI * 4);
  context.beginPath();
  context.arc(ball.x, ball.y, ball.radius + 13, 0, TAU);
  context.strokeStyle = "rgba(200, 75, 75, " + pulse + ")";
  context.lineWidth = 1.5;
  context.stroke();
}

function drawTrails(context, state) {
  for (const ball of state.balls) {
    const trail = ball.status.trail;
    const count = trail.length;
    for (let i = 0; i < count; i += 1) {
      const point = trail[i];
      const progress = (i + 1) / (count + 1);
      const radius = ball.radius * (0.28 + progress * 0.52);
      context.beginPath();
      context.arc(point.x, point.y, radius, 0, TAU);
      context.globalAlpha = 0.035 + progress * 0.13;
      context.fillStyle = ball.color;
      context.fill();
    }
  }
  context.globalAlpha = 1;
}

function drawImpactDecals(context, state) {
  for (const decal of state.impactDecals) {
    const fade = decal.type === "scratch"
      ? Math.min(1, decal.life / 3)
      : Math.max(0, decal.life / Math.max(0.001, decal.maxLife));
    context.save();
    context.translate(decal.x, decal.y);
    context.rotate(decal.angle);
    context.globalAlpha = (decal.type === "scratch" ? 0.72 : 0.48) * fade;
    context.fillStyle = decal.color;
    if (decal.type === "scratch") {
      context.fillRect(-decal.length * 0.5, -decal.width * 0.5, decal.length, decal.width);
      context.fillRect(-decal.length * 0.32, decal.width * 0.7, decal.length * 0.55, Math.max(0.55, decal.width * 0.45));
    } else {
      context.beginPath();
      context.moveTo(-decal.length * 0.5, -decal.width * 0.2);
      context.lineTo(decal.length * 0.32, -decal.width * 0.5);
      context.lineTo(decal.length * 0.5, 0);
      context.lineTo(decal.length * 0.22, decal.width * 0.35);
      context.closePath();
      context.fill();
    }
    context.restore();
  }
}

function drawMonochromeImpactFrame(context, state, camera) {
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalAlpha = 1;
  context.filter = "none";
  context.setLineDash([]);
  context.clearRect(0, 0, state.width, state.height);
  context.fillStyle = IMPACT_BACKGROUND;
  context.fillRect(0, 0, state.width, state.height);

  const bounds = state.arenaBounds || { left: 0, top: 0, right: state.width, bottom: state.height };
  const shake = getCameraShake(state);
  const koProgress = state.winner
    ? Math.max(0, Math.min(1, 1 - (state.koSlowRemaining || 0) / 0.85))
    : 0;
  const koZoom = state.winner ? 1 + 0.095 * Math.sin(koProgress * Math.PI) : 1;
  const punchZoom = 1 + 0.025 * Math.max(0, (state.cameraPunchTimer || 0) / 0.12);
  context.save();
  applyCameraTransform(context, state, camera, shake.x, shake.y, koZoom * punchZoom);
  const focalX = Math.max(bounds.left, Math.min(bounds.right, state.impactX ?? state.width * 0.5));
  const focalY = Math.max(bounds.top, Math.min(bounds.bottom, state.impactY ?? state.height * 0.5));

  for (let index = 0; index < 12; index += 1) {
    const angle = index * TAU / 12 - 0.19;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let edgeDistance = Infinity;
    if (dx > 0.0001) edgeDistance = Math.min(edgeDistance, (bounds.right - focalX) / dx);
    else if (dx < -0.0001) edgeDistance = Math.min(edgeDistance, (bounds.left - focalX) / dx);
    if (dy > 0.0001) edgeDistance = Math.min(edgeDistance, (bounds.bottom - focalY) / dy);
    else if (dy < -0.0001) edgeDistance = Math.min(edgeDistance, (bounds.top - focalY) / dy);
    if (!Number.isFinite(edgeDistance) || edgeDistance <= 0) continue;
    const startDistance = 20 + (index % 3) * 7;
    context.beginPath();
    context.moveTo(focalX + dx * startDistance, focalY + dy * startDistance);
    context.lineTo(focalX + dx * edgeDistance, focalY + dy * edgeDistance);
    context.strokeStyle = IMPACT_INK;
    context.lineWidth = index % 4 === 0 ? 3.4 : index % 2 === 0 ? 2.2 : 1.25;
    context.lineCap = "square";
    context.stroke();
  }

  drawSegmentedWalls(context, state, true);
  drawHighSpeedSmears(context, state, true);
  context.save();
  context.filter = "brightness(0)";
  context.globalAlpha = 1;
  drawProjectiles(context, state);
  for (let index = 0; index < state.balls.length; index += 1) {
    drawBall(context, state.balls[index], state.balls[1 - index], state, true);
  }
  context.restore();

  context.strokeStyle = IMPACT_INK;
  context.lineWidth = 3;
  context.strokeRect(
    bounds.left + 1.5, bounds.top + 1.5,
    Math.max(0, bounds.right - bounds.left - 3),
    Math.max(0, bounds.bottom - bounds.top - 3)
  );

  context.fillStyle = IMPACT_BACKGROUND;
  context.font = "800 20px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  context.textAlign = "center";
  context.textBaseline = "middle";
  for (const ball of state.balls) {
    context.fillText(String(Math.ceil(ball.hp)), ball.x, ball.y + 1);
  }
  context.globalAlpha = 1;
  context.filter = "none";
  context.lineCap = "butt";
  context.restore();
}

function drawHighSpeedSmears(context, state, monochrome = false) {
  for (let ballIndex = 0; ballIndex < state.balls.length; ballIndex += 1) {
    const ball = state.balls[ballIndex];
    const samples = ball.motionSamples;
    const currentSpeed = Math.hypot(ball.vx, ball.vy);
    if (!samples || currentSpeed <= ball.baseSpeed * 1.35) continue;

    const sampleCount = Math.min(5, ball.motionSampleCount || 0);
    let drawn = 0;
    for (let step = 0; step < sampleCount; step += 1) {
      const index = (ball.motionSampleCursor - 1 - step + samples.length) % samples.length;
      const sample = samples[index];
      if (!sample.active) continue;

      const sampleSpeed = Math.hypot(sample.vx, sample.vy);
      const ratio = sampleSpeed / Math.max(1, ball.baseSpeed);
      const stretch = Math.max(1.25, Math.min(1.38, 1.25 + (ratio - 1.35) * 0.08));
      const alpha = monochrome ? 1 : Math.max(0.05, 0.28 - drawn * (0.23 / 4));
      const angle = Math.atan2(sample.vy, sample.vx);

      context.save();
      context.translate(sample.x, sample.y);
      context.rotate(angle);
      context.scale(stretch, 0.86);
      context.globalAlpha = alpha;
      context.fillStyle = monochrome ? IMPACT_INK : ball.color;
      context.beginPath();
      context.arc(0, 0, ball.radius * 0.96, 0, TAU);
      context.fill();
      context.restore();
      drawn += 1;
      if (drawn >= 5) break;
    }
  }
  context.globalAlpha = 1;
}

function drawParticleShard(context, particle, ice = false) {
  const cosine = Math.cos(particle.rotation || 0);
  const sine = Math.sin(particle.rotation || 0);
  context.beginPath();
  for (let i = 0; i < SHARD_POINTS.length; i += 1) {
    const point = SHARD_POINTS[i];
    const localX = point[0] * particle.size * (ice ? 1.2 : 1.45);
    const localY = point[1] * particle.size * (ice ? 1.0 : 0.86);
    const x = particle.x + localX * cosine - localY * sine;
    const y = particle.y + localX * sine + localY * cosine;
    if (i === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
  context.fill();
  context.strokeStyle = "rgba(10, 11, 14, 0.45)";
  context.lineWidth = 0.65;
  context.stroke();
}

function drawImpactParticles(context, state) {
  for (const particle of state.particles) {
    const alpha = Math.max(0, particle.life / particle.maxLife);
    const size = particle.size;
    context.globalAlpha = alpha * (particle.shape === "ghost" ? 0.42 : 0.84);
    context.fillStyle = particle.color;
    context.strokeStyle = particle.color;

    if (particle.shape === "shard" || particle.shape === "ice") {
      drawParticleShard(context, particle, particle.shape === "ice");
    } else if (particle.shape === "spark") {
      const cosine = Math.cos(particle.rotation || 0);
      const sine = Math.sin(particle.rotation || 0);
      const halfWidth = Math.max(0.7, size * 0.16);
      const halfLength = size * 0.9;
      const px = -sine * halfWidth, py = cosine * halfWidth;
      const lx = cosine * halfLength, ly = sine * halfLength;
      context.beginPath();
      context.moveTo(particle.x - lx - px, particle.y - ly - py);
      context.lineTo(particle.x + lx - px, particle.y + ly - py);
      context.lineTo(particle.x + lx + px, particle.y + ly + py);
      context.lineTo(particle.x - lx + px, particle.y - ly + py);
      context.closePath();
      context.fill();
    } else if (particle.shape === "electric") {
      const cosine = Math.cos(particle.rotation || 0);
      const sine = Math.sin(particle.rotation || 0);
      context.beginPath();
      for (let i = 0; i < ELECTRIC_POINTS.length; i += 1) {
        const lx = ELECTRIC_POINTS[i][0] * size, ly = ELECTRIC_POINTS[i][1] * size;
        const x = particle.x + lx * cosine - ly * sine;
        const y = particle.y + lx * sine + ly * cosine;
        if (i === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.lineWidth = 1.25;
      context.stroke();
    } else if (particle.shape === "droplet") {
      context.beginPath();
      context.ellipse(particle.x, particle.y, size * 0.42, size * 0.82, particle.rotation || 0, 0, TAU);
      context.fill();
    } else if (particle.shape === "ghost") {
      context.beginPath();
      context.arc(particle.x, particle.y, size * 0.6, 0, TAU);
      context.fill();
    } else if (particle.shape === "bubble") {
      context.beginPath();
      context.arc(particle.x, particle.y, size, 0, TAU);
      context.globalAlpha *= 0.72;
      context.lineWidth = 1.2;
      context.stroke();
    } else if (particle.shape === "flake") {
      context.beginPath();
      context.moveTo(particle.x, particle.y - size);
      context.lineTo(particle.x + size * 0.65, particle.y);
      context.lineTo(particle.x, particle.y + size);
      context.lineTo(particle.x - size * 0.65, particle.y);
      context.closePath();
      context.fill();
    }
  }
  context.globalAlpha = 1;
  context.lineWidth = 1;
}

function drawFloatingText(context, state) {
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineJoin = "round";
  for (const item of state.floatingTexts) {
    const progress = Math.max(0, 1 - item.life / item.maxLife);
    const scale = 1 + 0.34 * Math.exp(-progress * 9);
    context.save();
    context.translate(item.x, item.y);
    context.scale(scale, scale);
    context.globalAlpha = Math.max(0, item.life / item.maxLife);
    context.font = "800 " + (item.size || 18) + "px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    context.lineWidth = 3;
    context.strokeStyle = "#0D0E11";
    context.strokeText(item.text, 0, 0);
    context.fillStyle = item.color;
    context.fillText(item.text, 0, 0);
    context.restore();
  }
  context.globalAlpha = 1;
  context.lineWidth = 1;
}

function drawSegmentedWalls(context, state, monochrome = false) {
  const bounds = state.arenaBounds || { left: 0, top: 0, right: state.width, bottom: state.height };
  const segments = state.wallSegments;
  if (!segments) return;
  const wallColor = monochrome ? IMPACT_INK : WALL_BASE_COLOR;
  const gap = 0.5;

  for (let side = 0; side < 4; side += 1) {
    const horizontal = side === 0 || side === 2;
    const span = horizontal ? bounds.right - bounds.left : bounds.bottom - bounds.top;
    const segmentSpan = span / WALL_SEGMENTS_PER_SIDE;
    for (let localIndex = 0; localIndex < WALL_SEGMENTS_PER_SIDE; localIndex += 1) {
      const segment = segments[side * WALL_SEGMENTS_PER_SIDE + localIndex];
      const recoil = monochrome ? 0 : Math.max(0, Math.min(5, segment.recoil || 0));
      const x = horizontal
        ? bounds.left + localIndex * segmentSpan + gap
        : side === 1 ? bounds.right - 8 : bounds.left - recoil;
      const y = horizontal
        ? side === 0 ? bounds.top - recoil : bounds.bottom - 8
        : bounds.top + localIndex * segmentSpan + gap;
      const width = horizontal ? Math.max(0, segmentSpan - gap * 2) : 8 + recoil;
      const height = horizontal ? 8 + recoil : Math.max(0, segmentSpan - gap * 2);

      context.fillStyle = wallColor;
      context.globalAlpha = 1;
      context.fillRect(x, y, width, height);
      if (!monochrome && segment.flash > 0) {
        context.globalAlpha = Math.max(0, Math.min(1, segment.flash));
        context.fillStyle = WALL_FLASH_COLOR;
        context.fillRect(x, y, width, height);
      }
    }
  }
  context.globalAlpha = 1;
}

function drawWeatheringLayer(context, state) {
  if (!weatheringCanvas || !weatheringContext) return;
  if (weatheringOwnerState !== state) {
    weatheringContext.setTransform(1, 0, 0, 1, 0, 0);
    weatheringContext.clearRect(0, 0, weatheringCanvas.width, weatheringCanvas.height);
    weatheringOwnerState = state;
  }

  // Slowly fade the persistent layer so repeated hits never form opaque floor mud.
  weatheringContext.globalAlpha = 0.0018;
  weatheringContext.fillStyle = ARENA_COLOR;
  weatheringContext.fillRect(0, 0, weatheringCanvas.width, weatheringCanvas.height);
  weatheringContext.globalAlpha = 1;

  const stamps = state.weatheringStamps;
  if (stamps) {
    for (let index = 0; index < stamps.length; index += 1) {
      const stamp = stamps[index];
      if (!stamp.active) continue;
      weatheringContext.save();
      weatheringContext.translate(stamp.x, stamp.y);
      weatheringContext.rotate(stamp.angle || 0);
      weatheringContext.fillStyle = stamp.color || "#737B87";
      weatheringContext.strokeStyle = stamp.color || "#737B87";
      weatheringContext.globalAlpha = Math.max(0.04, Math.min(0.08, stamp.alpha || 0.055));

      if (stamp.type === "streak") {
        weatheringContext.beginPath();
        weatheringContext.ellipse(0, 0, stamp.length * 0.5, stamp.width * 0.52, 0, 0, TAU);
        weatheringContext.fill();
      } else if (stamp.type === "zone") {
        weatheringContext.lineWidth = 1.6;
        weatheringContext.beginPath();
        weatheringContext.arc(0, 0, Math.max(8, stamp.radius || stamp.length * 0.5), 0.18, Math.PI * 1.86);
        weatheringContext.stroke();
        weatheringContext.globalAlpha *= 0.42;
        weatheringContext.beginPath();
        weatheringContext.arc(0, 0, Math.max(5, (stamp.radius || stamp.length * 0.5) * 0.76), 0, TAU);
        weatheringContext.fill();
      } else {
        weatheringContext.beginPath();
        weatheringContext.ellipse(0, 0, stamp.length * 0.38, stamp.width * 0.72, 0, 0, TAU);
        weatheringContext.fill();
        weatheringContext.globalAlpha *= 0.48;
        weatheringContext.beginPath();
        weatheringContext.arc(-stamp.length * 0.24, -stamp.width * 0.65, stamp.width * 0.38, 0, TAU);
        weatheringContext.arc(stamp.length * 0.31, stamp.width * 0.42, stamp.width * 0.3, 0, TAU);
        weatheringContext.fill();
      }
      weatheringContext.restore();
      stamp.active = false;
    }
  }

  weatheringContext.globalAlpha = 1;
  context.drawImage(weatheringCanvas, 0, 0, state.width, state.height);
}

function drawSuddenDeathBounds(context, state) {
  if (!state.suddenDeathActive || state.arenaInset <= 0) return;
  const inset = state.arenaInset;
  const width = state.width;
  const height = state.height;
  context.fillStyle = "#0A0B0E";
  context.fillRect(0, 0, width, inset);
  context.fillRect(0, height - inset, width, inset);
  context.fillRect(0, inset, inset, height - inset * 2);
  context.fillRect(width - inset, inset, inset, height - inset * 2);
  context.strokeStyle = "#69717D";
  context.lineWidth = 1.5;
  context.strokeRect(inset + 0.75, inset + 0.75, width - inset * 2 - 1.5, height - inset * 2 - 1.5);
}

function drawKoShards(context, state) {
  for (const shard of state.koShards) {
    context.save();
    context.translate(shard.x, shard.y);
    context.rotate(shard.angle);
    context.globalAlpha = Math.max(0, shard.life / shard.maxLife);
    context.fillStyle = shard.color;
    context.strokeStyle = "#0D0E11";
    context.lineWidth = 1.4;
    const half = shard.size * 0.5;
    context.beginPath();
    if (shard.shape === "triangle") {
      context.moveTo(0, -half);
      context.lineTo(half, half);
      context.lineTo(-half, half);
    } else if (shard.shape === "diamond") {
      context.moveTo(0, -half);
      context.lineTo(half * 0.72, 0);
      context.lineTo(0, half);
      context.lineTo(-half * 0.72, 0);
    } else {
      context.rect(-half * 0.72, -half * 0.72, half * 1.44, half * 1.44);
    }
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  }
  context.globalAlpha = 1;
}

function drawRotatedPolygon(context, cx, cy, angle, x1, y1, x2, y2, x3, y3, x4, y4, x5, y5) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  context.beginPath();
  context.moveTo(cx + x1 * cos - y1 * sin, cy + x1 * sin + y1 * cos);
  context.lineTo(cx + x2 * cos - y2 * sin, cy + x2 * sin + y2 * cos);
  context.lineTo(cx + x3 * cos - y3 * sin, cy + x3 * sin + y3 * cos);
  context.lineTo(cx + x4 * cos - y4 * sin, cy + x4 * sin + y4 * cos);
  if (Number.isFinite(x5) && Number.isFinite(y5)) {
    context.lineTo(cx + x5 * cos - y5 * sin, cy + x5 * sin + y5 * cos);
  }
  context.closePath();
}

function drawRotatedCrescent(context, cx, cy, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const x0 = cx - 5 * cos + 5 * sin;
  const y0 = cy - 5 * sin - 5 * cos;
  const x1 = cx + 5 * cos + sin;
  const y1 = cy + 5 * sin - cos;
  const x2 = cx + 3 * cos - 6 * sin;
  const y2 = cy + 3 * sin + 6 * cos;
  const x3 = cx - 5 * cos + 5 * sin;
  const y3 = cy - 5 * sin - 5 * cos;
  context.beginPath();
  context.moveTo(x0, y0);
  context.quadraticCurveTo(x1, y1, x2, y2);
  context.quadraticCurveTo(cx + sin, cy - cos, x3, y3);
}

function drawVanguardAccessory(context, ball, opponent, elapsed) {
  const dashLocked = ball.status.telegraphTimer > 0 || ball.status.dashTimer > 0;
  const targetX = dashLocked ? opponent.x - ball.x : ball.vx;
  const targetY = dashLocked ? opponent.y - ball.y : ball.vy;
  const angle = Math.atan2(targetY, targetX);
  const r = ball.radius - 2;
  context.fillStyle = "#252A32";
  context.strokeStyle = "#89919D";
  context.lineWidth = 1.2;
  drawRotatedPolygon(context, ball.x, ball.y, angle,
    r + 5, 0, r - 7, -8, r - 4, 0, r - 7, 8);
  context.fill();
  context.stroke();

  if (ball.status.armorTimer > 0) {
    const radius = ball.radius + 7;
    context.strokeStyle = "#B58A82";
    context.lineWidth = 4;
    for (let i = 0; i < 4; i += 1) {
      const a = elapsed * 0.08 + i * Math.PI / 2 + 0.22;
      const x = ball.x + Math.cos(a) * radius;
      const y = ball.y + Math.sin(a) * radius;
      drawRotatedPolygon(context, x, y, a + Math.PI / 2,
        -7, -4, 5, -4, 8, 4, 8, 4);
      context.stroke();
    }
  }
}

function drawFrostAccessory(context, ball, elapsed) {
  const castBoost = ball.castPulseType === "nova" || ball.castPulseType === "shard"
    ? 2.8 * Math.min(1, ball.castPulseTimer / 0.2) : 0;
  const spin = elapsed * (0.72 + castBoost);
  const orbit = ball.radius + 5;
  const needleCount = Math.max(1, Math.min(8, ball.abilityStats.shardCount || 1));
  context.fillStyle = "#AFC1D0";
  context.strokeStyle = "#5D748A";
  context.lineWidth = 1;
  for (let i = 0; i < needleCount; i += 1) {
    const angle = spin + i * TAU / 3;
    const x = ball.x + Math.cos(angle) * orbit;
    const y = ball.y + Math.sin(angle) * orbit;
    const size = 4.8;
    context.beginPath();
    context.moveTo(x, y - size);
    context.lineTo(x + size * 0.72, y);
    context.lineTo(x, y + size);
    context.lineTo(x - size * 0.72, y);
    context.closePath();
    context.fill();
    context.stroke();
  }
}

function drawLeechAccessory(context, ball, elapsed) {
  const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.1);
  context.beginPath();
  context.arc(ball.x, ball.y, ball.radius * 0.77, 0, TAU);
  context.strokeStyle = "rgba(47, 34, 48, " + (0.48 + pulse * 0.18) + ")";
  context.lineWidth = 3.2;
  context.stroke();

  const orbit = ball.radius + 3;
  context.fillStyle = "#573B50";
  for (let i = 0; i < 2; i += 1) {
    const angle = -elapsed * 0.52 + i * Math.PI;
    const x = ball.x + Math.cos(angle) * orbit;
    const y = ball.y + Math.sin(angle) * orbit;
    drawRotatedCrescent(context, x, y, angle + Math.PI / 2);
    context.fill();
  }
}

function drawSplitterAccessory(context, ball, state) {
  const count = getFighterVisualProfile("splitter", ball.abilityStats.mitosisSpawnCount).nucleusDots;
  const scatter = ball.castPulseType === "mitosis" && ball.castPulseTimer > 0
    ? Math.sin(Math.PI * (1 - ball.castPulseTimer / 0.2)) : 0;
  context.fillStyle = "#E0C18A";
  context.strokeStyle = "#755A32";
  context.lineWidth = 0.8;
  for (let i = 0; i < count; i += 1) {
    const angle = state.elapsed * 0.65 + i * TAU / count;
    const baseRadius = ball.radius * 0.48;
    const radius = baseRadius + scatter * 13;
    const x = ball.x + Math.cos(angle) * radius;
    const y = ball.y + Math.sin(angle) * radius;
    context.beginPath();
    context.arc(x, y, 2.2, 0, TAU);
    context.fill();
    context.stroke();
  }
}

function drawTitanAccessory(context, ball) {
  const shieldActive = ball.status.shieldTimer > 0 && ball.status.shieldHp > 0;
  const outer = ball.radius + (shieldActive ? 10 : 5);
  const inner = ball.radius - 1;
  context.fillStyle = shieldActive ? "#737C89" : "#555E6B";
  context.strokeStyle = shieldActive ? "#C2C9D3" : "#89919D";
  context.lineWidth = 1.2;
  for (let i = 0; i < 4; i += 1) {
    const angle = i * Math.PI / 2 + Math.PI / 4;
    const mid = (outer + inner) * 0.5;
    const halfLength = shieldActive ? 12 : 9;
    const halfWidth = shieldActive ? 5 : 3.8;
    const cx = ball.x + Math.cos(angle) * mid;
    const cy = ball.y + Math.sin(angle) * mid;
    drawRotatedPolygon(context, cx, cy, angle,
      -halfLength, -halfWidth,
      halfLength - 3, -halfWidth,
      halfLength + 2, 0,
      halfLength - 3, halfWidth,
      -halfLength, halfWidth);
    context.fill();
    context.stroke();
  }
}

function drawVoltAccessory(context, ball, elapsed) {
  context.fillStyle = "#8E753D";
  context.strokeStyle = "#D3B56E";
  context.lineWidth = 1.1;
  for (let i = 0; i < 2; i += 1) {
    const angle = elapsed * 0.8 + i * Math.PI;
    const cx = ball.x + Math.cos(angle) * (ball.radius + 3);
    const cy = ball.y + Math.sin(angle) * (ball.radius + 3);
    drawRotatedPolygon(context, cx, cy, angle + Math.PI / 2,
      -4, -8, 5, -2, 10, 0, 4, 3, -4, 8);
    context.fill();
    context.stroke();
  }
}

function drawPhantomAccessory(context, ball, elapsed) {
  const rotation = elapsed * 0.45;
  context.beginPath();
  context.arc(ball.x, ball.y, ball.radius + 5, rotation, rotation + Math.PI * 0.62);
  context.arc(ball.x, ball.y, ball.radius + 5, rotation + Math.PI, rotation + Math.PI * 1.62);
  context.strokeStyle = "#8B88B5";
  context.lineWidth = 2;
  context.setLineDash([5, 4]);
  context.stroke();
  context.setLineDash([]);
  if (ball.status.phaseTimer > 0) {
    context.globalAlpha = 0.38;
    context.beginPath();
    context.arc(ball.x + 5, ball.y - 3, ball.radius + 9, 0, TAU);
    context.strokeStyle = "#B5B2D3";
    context.lineWidth = 1.5;
    context.stroke();
    context.globalAlpha = 1;
  }
}

function drawVortexAccessory(context, ball, elapsed) {
  context.strokeStyle = "#6D9E9A";
  context.lineWidth = 2;
  for (let i = 0; i < 2; i += 1) {
    const angle = elapsed * (i === 0 ? 0.42 : -0.34) + i * Math.PI;
    const radius = ball.radius + 6 + i * 3;
    context.beginPath();
    context.ellipse(ball.x, ball.y, radius, radius * 0.68, angle, -1.15, 1.15);
    context.stroke();
  }
}


function drawReaperAccessory(context, ball, state) {
  const slash = ball.castPulseType === "scythe-slash" && ball.castPulseTimer > 0;
  const outward = slash ? 14 * (1 - ball.castPulseTimer / 0.2) : 0;
  const angle = state.elapsed * 0.68 + 0.38;
  const x = ball.x + Math.cos(angle) * (ball.radius + 7 + outward);
  const y = ball.y + Math.sin(angle) * (ball.radius + 7 + outward);
  context.save();
  context.translate(x, y);
  context.rotate(angle + 0.6);
  context.beginPath();
  context.moveTo(-11, -16);
  context.quadraticCurveTo(10, -25, 20, -5);
  context.quadraticCurveTo(25, 10, 9, 19);
  context.quadraticCurveTo(14, 5, 8, -2);
  context.quadraticCurveTo(2, -9, -11, -16);
  context.closePath();
  context.fillStyle = "#5F292F";
  context.strokeStyle = "#B66A70";
  context.lineWidth = 1.4;
  context.fill();
  context.stroke();
  context.beginPath();
  context.moveTo(-7, -13);
  context.quadraticCurveTo(10, -18, 16, -5);
  context.strokeStyle = "#D09A9D";
  context.globalAlpha = 0.62;
  context.lineWidth = 1;
  context.stroke();
  context.restore();
}

function drawFuryAccessory(context, ball, state) {
  const missing = 1 - Math.max(0, ball.hp) / ball.maxHp;
  const extension = 5 + missing * 9;
  const angles = [-2.35, -0.72, 0.55];
  context.fillStyle = "#743B2D";
  context.strokeStyle = "#D08464";
  context.lineWidth = 1.1;
  for (let i = 0; i < angles.length; i += 1) {
    const angle = angles[i] + (i === 1 ? Math.sin(state.elapsed * 1.8) * 0.04 : 0);
    const cx = ball.x + Math.cos(angle) * (ball.radius + extension * 0.46);
    const cy = ball.y + Math.sin(angle) * (ball.radius + extension * 0.46);
    drawRotatedPolygon(context, cx, cy, angle,
      -5, -4, extension * 0.2, -3,
      extension, 0, extension * 0.2, 3, -5, 4);
    context.fill();
    context.stroke();
  }
}

function drawVectorAccessory(context, ball, opponent) {
  const angle = Number.isFinite(ball.aimAngle)
    ? ball.aimAngle : Math.atan2(opponent.y - ball.y, opponent.x - ball.x);
  const boost = ball.animType === "ricochet-bolt" || ball.animType === "recoil-dash"
    ? (ball.recoilOffset || 0) * 8 : 0;
  context.save();
  context.translate(ball.x, ball.y);
  context.rotate(angle);
  context.fillStyle = "#29434C";
  context.strokeStyle = "#85A6B0";
  context.lineWidth = 1.25;
  for (let side = -1; side <= 1; side += 2) {
    context.fillRect(ball.radius - 1 - boost, side * 8 - 2.2, 14, 4.4);
    context.strokeRect(ball.radius - 1 - boost, side * 8 - 2.2, 14, 4.4);
  }
  context.restore();
}

function drawPyreAccessory(context, ball, state) {
  const flare = ball.castPulseType === "flare-up" && ball.castPulseTimer > 0;
  const expansion = flare ? 12 * (1 - ball.castPulseTimer / 0.2) : 0;
  const offsets = [0, 2.22, 4.38];
  context.fillStyle = "#8D5736";
  context.strokeStyle = "#D5A078";
  context.lineWidth = 1;
  for (let i = 0; i < offsets.length; i += 1) {
    const angle = state.elapsed * (i === 1 ? -0.44 : 0.58) + offsets[i];
    const radius = ball.radius + 5 + expansion + (i === 1 ? 3 : 0);
    const x = ball.x + Math.cos(angle) * radius;
    const y = ball.y + Math.sin(angle) * radius;
    const size = 5.2;
    drawRotatedPolygon(context, x, y, angle,
      0, -size, size * 0.72, 0, 0, size, -size * 0.72, 0);
    context.fill();
    context.stroke();
  }
}

function drawBleedMarks(context, ball, elapsed) {
  const count = Math.min(5, ball.status.bleedStacks?.length || 0);
  if (!count) return;
  context.save();
  context.strokeStyle = "rgba(91, 30, 37, 0.82)";
  context.lineWidth = 2.1;
  for (let i = 0; i < count; i += 1) {
    const angle = elapsed * 0.12 + i * TAU / count - Math.PI * 0.5;
    const inner = ball.radius + 3;
    const outer = inner + 4 + (i % 2);
    context.beginPath();
    context.moveTo(ball.x + Math.cos(angle) * inner, ball.y + Math.sin(angle) * inner);
    context.lineTo(ball.x + Math.cos(angle) * outer, ball.y + Math.sin(angle) * outer);
    context.stroke();
  }
  context.restore();
}


function drawAbilityReactiveHardware(context, ball, opponent, state) {
  const r = ball.radius;
  const angle = Number.isFinite(ball.aimAngle)
    ? ball.aimAngle : Math.atan2(opponent.y - ball.y, opponent.x - ball.x);
  const progress = ball.animTimer > 0 ? 1 - ball.animTimer / 0.34 : 1;
  const cast = ball.animType;
  context.save();
  context.translate(ball.x, ball.y);
  context.rotate(angle);

  switch (ball.archetypeId) {
    case "vanguard": {
      context.strokeStyle = "#252A32";
      context.lineWidth = 1.4;
      for (let i = 0; i < 4; i += 1) {
        context.save();
        context.rotate(i * Math.PI * 0.5);
        context.beginPath();
        context.moveTo(r * 0.57, -r * 0.24);
        context.lineTo(r * 0.72, -r * 0.12);
        context.lineTo(r * 0.72, r * 0.12);
        context.stroke();
        if (ball.status.armorTimer > 0) {
          context.fillStyle = "#434A55";
          context.strokeStyle = "#AAB2BC";
          context.fillRect(r - 1, -4.5, 10, 9);
          context.strokeRect(r - 1, -4.5, 10, 9);
        }
        context.restore();
      }
      const ram = cast === "dash" && ball.animTimer > 0 ? 3 * Math.sin(progress * Math.PI) : 0;
      context.fillStyle = "#343B45";
      context.strokeStyle = "#A0A8B3";
      context.lineWidth = 1.3;
      context.beginPath();
      context.moveTo(r * 0.54, -r * 0.24);
      context.lineTo(r + 5 + ram, 0);
      context.lineTo(r * 0.54, r * 0.24);
      context.lineTo(r * 0.67, 0);
      context.closePath();
      context.fill();
      context.stroke();
      break;
    }
    case "frost": {
      context.strokeStyle = "#344653";
      context.lineWidth = 1.5;
      context.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = i * Math.PI / 3;
        const x = Math.cos(a) * (r + 3);
        const y = Math.sin(a) * (r + 3);
        if (i === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.closePath();
      context.stroke();
      const count = Math.max(1, Math.min(8, ball.abilityStats.shardCount || 1));
      const flare = cast === "nova" ? 13 * Math.sin(progress * Math.PI) : 0;
      const snap = cast === "shard" ? 9 * Math.sin(progress * Math.PI) : 0;
      context.fillStyle = "#AFC1D0";
      context.strokeStyle = "#DCE7EE";
      for (let i = 0; i < count; i += 1) {
        const a = i * TAU / count + state.elapsed * 0.68;
        const out = r + 7 + flare + snap * Math.max(0, Math.cos(a));
        const x = Math.cos(a) * out, y = Math.sin(a) * out;
        context.beginPath();
        context.moveTo(x, y - 5.5);
        context.lineTo(x + 2.6, y);
        context.lineTo(x, y + 5.5);
        context.lineTo(x - 2.6, y);
        context.closePath();
        context.fill();
        context.stroke();
      }
      break;
    }
    case "leech": {
      context.beginPath();
      context.arc(0, 0, r * 0.74, 0, TAU);
      context.strokeStyle = "#39283A";
      context.lineWidth = 3.2;
      context.stroke();
      const jaw = ball.status.tether ? 0.56 :
        cast === "siphon" && ball.animTimer > 0 ? 0.6 * Math.sin(progress * Math.PI) : 0.13;
      context.fillStyle = "#382536";
      context.strokeStyle = "#95758E";
      context.lineWidth = 1.2;
      for (let side = -1; side <= 1; side += 2) {
        context.save();
        context.translate(r * 0.62, side * 7);
        context.rotate(side * jaw);
        context.beginPath();
        context.moveTo(-3, 0);
        context.quadraticCurveTo(9, side * 2, 15, side * 13);
        context.quadraticCurveTo(6, side * 9, 4, side * 4);
        context.closePath();
        context.fill();
        context.stroke();
        context.restore();
      }
      break;
    }
    case "splitter": {
      const gap = cast === "mitosis" && ball.animTimer > 0
        ? 2.6 * Math.sin(progress * Math.PI) : 0;
      context.strokeStyle = "#4D3D2C";
      context.lineWidth = 2;
      context.beginPath();
      context.arc(-gap, 0, r * 0.76, -1.38, 1.38);
      context.arc(gap, 0, r * 0.76, Math.PI - 1.38, Math.PI + 1.38);
      context.stroke();
      context.strokeStyle = "#2C261F";
      context.lineWidth = 1.1;
      context.beginPath();
      context.moveTo(-r * 0.12 - gap, -r * 0.62);
      context.lineTo(-r * 0.12 - gap, r * 0.62);
      context.moveTo(r * 0.12 + gap, -r * 0.62);
      context.lineTo(r * 0.12 + gap, r * 0.62);
      context.stroke();
      if (cast === "detonate" && ball.animTimer > 0) {
        context.fillStyle = "#E5E7EB";
        context.beginPath();
        context.arc(0, 0, 3.2, 0, TAU);
        context.fill();
      }
      break;
    }
    case "titan": {
      const ironclad = ball.status.shieldTimer > 0 || cast === "ironclad";
      const slam = cast === "shockwave" && ball.animTimer > 0 ? 5 * Math.sin(progress * Math.PI) : 0;
      const extension = (ironclad ? 13 : 6) - slam;
      for (let i = 0; i < 4; i += 1) {
        context.save();
        context.rotate(i * Math.PI * 0.5 + Math.PI * 0.25);
        context.strokeStyle = "#282E36";
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(r * 0.66, 0);
        context.lineTo(r + extension - 3, 0);
        context.stroke();
        context.fillStyle = "#59616D";
        context.strokeStyle = "#B5BBC4";
        context.lineWidth = 1.2;
        context.beginPath();
        context.moveTo(r - 1, -6);
        context.lineTo(r + extension - 2, -5);
        context.lineTo(r + extension + 3, 0);
        context.lineTo(r + extension - 2, 5);
        context.lineTo(r - 1, 6);
        context.closePath();
        context.fill();
        context.stroke();
        context.fillStyle = "#D1D5DA";
        context.beginPath();
        context.arc(r + extension - 4, 0, 1.5, 0, TAU);
        context.fill();
        context.restore();
      }
      break;
    }
    case "volt": {
      context.fillStyle = "#403B2D";
      context.strokeStyle = "#B59A5D";
      context.lineWidth = 1.1;
      for (let side = -1; side <= 1; side += 2) {
        context.beginPath();
        context.moveTo(r * 0.46, side * 9);
        context.lineTo(r + 5, side * 13);
        context.lineTo(r + 15, side * 10);
        context.lineTo(r + 5, side * 17);
        context.closePath();
        context.fill();
        context.stroke();
      }
      context.strokeStyle = "#A48749";
      context.lineWidth = 2;
      context.beginPath();
      context.arc(0, 0, r * 0.82, -0.62, 0.62);
      context.arc(0, 0, r * 0.82, Math.PI - 0.62, Math.PI + 0.62);
      context.stroke();
      const arcCooldown = ball.abilities[0]?.cooldownRemaining ?? 3;
      if (arcCooldown < 1.05) {
        const ready = 1 - Math.max(0, arcCooldown) / 1.05;
        context.strokeStyle = "rgba(225, 199, 125, " + (0.35 + ready * 0.65) + ")";
        context.lineWidth = 1.7;
        for (let i = 0; i < 4; i += 1) {
          const a = -0.42 + i * 0.28;
          context.beginPath();
          context.moveTo(Math.cos(a) * (r + 1), Math.sin(a) * (r + 1));
          context.lineTo(Math.cos(a) * (r + 4 + ready * 3), Math.sin(a) * (r + 4 + ready * 3));
          context.stroke();
        }
      }
      if (ball.status.speedBoostTimer > 0 || cast === "overcharge") {
        context.strokeStyle = "#D9C17D";
        context.lineWidth = 2;
        context.beginPath();
        for (let i = 0; i < 7; i += 1) {
          const x = r * 0.48 + i * 5;
          const y = (i % 2 === 0 ? -1 : 1) * (8 + (i % 3) * 3);
          if (i === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
        context.stroke();
      }
      break;
    }
    case "phantom": {
      const phase = ball.status.phaseTimer > 0;
      const blink = cast === "blink-strike" && ball.animTimer > 0;
      const lance = blink ? 12 * Math.sin(progress * Math.PI) : 0;
      context.fillStyle = "#292735";
      context.strokeStyle = "#77749B";
      context.lineWidth = 1.2;
      context.beginPath();
      context.moveTo(r * 0.34, -r * 0.62);
      context.quadraticCurveTo(r + 4, -r * 0.44, r + 9 + lance, 0);
      context.quadraticCurveTo(r + 4, r * 0.44, r * 0.34, r * 0.62);
      context.quadraticCurveTo(r * 0.62, 0, r * 0.34, -r * 0.62);
      context.closePath();
      context.fill();
      context.stroke();
      context.strokeStyle = "#343244";
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(-r * 0.18, -r * 0.54);
      context.quadraticCurveTo(-r - 9, -r * 0.72, -r - 13, -r * 0.9);
      context.moveTo(-r * 0.18, r * 0.54);
      context.quadraticCurveTo(-r - 8, r * 0.72, -r - 12, r * 0.9);
      context.stroke();
      if (phase) {
        context.strokeStyle = "#0D0E11";
        context.lineWidth = 2;
        context.setLineDash(MATTE_PHASE_DASH);
        context.beginPath();
        context.arc(0, 0, r + 8, 0, TAU);
        context.stroke();
        context.setLineDash([]);
      }
      break;
    }
    case "vortex": {
      const well = ball.status.gravityWellTimer > 0 || cast === "gravity-well";
      const repulse = cast === "repulse" && ball.animTimer > 0;
      const direction = repulse ? -2.5 : well ? -1.6 : 1;
      context.strokeStyle = "#394C4A";
      context.lineWidth = 2;
      context.setLineDash(MATTE_APERTURE_DASH);
      for (let ring = 0; ring < 2; ring += 1) {
        const radius = r * (0.65 + ring * 0.2);
        const rotation = state.elapsed * direction * (ring === 0 ? 2.3 : 1.8) + ring * Math.PI;
        context.beginPath();
        context.ellipse(0, 0, radius, radius * 0.72, rotation, -1.08, 1.08);
        context.stroke();
        context.beginPath();
        context.ellipse(0, 0, radius, radius * 0.72, rotation + Math.PI, -1.08, 1.08);
        context.stroke();
      }
      context.setLineDash([]);
      break;
    }
    case "reaper": {
      const slash = cast === "scythe-slash" && ball.animTimer > 0;
      const execute = cast === "execute" && ball.animTimer > 0;
      if (slash) {
        context.strokeStyle = "#672C35";
        context.lineWidth = 7;
        context.beginPath();
        context.arc(0, 0, r + 17, -0.92 + progress * 0.3, 0.92 + progress * 0.3);
        context.stroke();
        context.strokeStyle = "#B16D75";
        context.lineWidth = 1.3;
        context.beginPath();
        context.arc(0, 0, r + 17, -0.85 + progress * 0.3, 0.85 + progress * 0.3);
        context.stroke();
      }
      context.fillStyle = "#49262D";
      context.strokeStyle = "#A65F68";
      context.lineWidth = 1.2;
      context.beginPath();
      if (execute) {
        context.moveTo(r * 0.55, -6);
        context.lineTo(r + 19, 0);
        context.lineTo(r * 0.55, 6);
        context.closePath();
      } else {
        context.moveTo(r * 0.65, -6);
        context.quadraticCurveTo(r + 14, -22, r + 21, -3);
        context.quadraticCurveTo(r + 24, 11, r + 5, 18);
        context.quadraticCurveTo(r + 11, 2, r * 0.65, -6);
        context.closePath();
      }
      context.fill();
      context.stroke();
      break;
    }
    case "fury": {
      const missing = 1 - Math.max(0, ball.hp) / ball.maxHp;
      const boil = cast === "blood-boil" && ball.animTimer > 0;
      const extension = 7 + missing * 13 + (boil ? 8 : 0);
      context.strokeStyle = "#4B3027";
      context.lineWidth = 3;
      context.beginPath();
      context.arc(0, 0, r * 0.8, 0.18, 2.9);
      context.stroke();
      context.strokeStyle = "#A5684E";
      context.lineWidth = 1.4;
      for (let i = 0; i < 6; i += 1) {
        const a = i * TAU / 6;
        context.beginPath();
        context.moveTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
        context.lineTo(Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88);
        context.stroke();
      }
      for (let i = 0; i < 3; i += 1) {
        const a = [-2.35, -0.72, 0.55][i];
        context.save();
        context.rotate(a);
        context.fillStyle = "#512B23";
        context.strokeStyle = "#B36D50";
        context.beginPath();
        context.moveTo(r - 2, -4);
        context.lineTo(r + extension * 0.3, -3);
        context.lineTo(r + extension, 0);
        context.lineTo(r + extension * 0.3, 3);
        context.lineTo(r - 2, 4);
        context.closePath();
        context.fill();
        context.stroke();
        context.restore();
      }
      if (boil) {
        context.strokeStyle = "#D28A65";
        context.lineWidth = 1.6;
        for (let i = 0; i < 6; i += 1) {
          const a = i * TAU / 6;
          context.beginPath();
          context.moveTo(Math.cos(a) * (r + 2), Math.sin(a) * (r + 2));
          context.lineTo(Math.cos(a) * (r + 9), Math.sin(a) * (r + 9));
          context.stroke();
        }
      }
      break;
    }
    case "vector": {
      const recoil = (cast === "ricochet-bolt" || cast === "recoil-dash")
        ? (ball.recoilOffset || 0) * 10 : 0;
      context.save();
      context.translate(-recoil, 0);
      context.strokeStyle = "#26343B";
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(r * 0.28, -10);
      context.lineTo(r + 19, -10);
      context.moveTo(r * 0.28, 10);
      context.lineTo(r + 19, 10);
      context.stroke();
      context.fillStyle = "#29434C";
      context.strokeStyle = "#85A6B0";
      context.lineWidth = 1.1;
      context.fillRect(r + 3, -12, 13, 4);
      context.strokeRect(r + 3, -12, 13, 4);
      context.fillRect(r + 3, 8, 13, 4);
      context.strokeRect(r + 3, 8, 13, 4);
      context.restore();
      break;
    }
    case "prism": {
      context.strokeStyle = "#59636F"; context.lineWidth = 2;
      context.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = i * TAU / 8, x = Math.cos(a) * (r + 5), y = Math.sin(a) * (r + 5);
        if (i === 0) context.moveTo(x, y); else context.lineTo(x, y);
      }
      context.closePath(); context.stroke();
      context.fillStyle = "#8E99A5"; context.strokeStyle = "#D9E0E6"; context.lineWidth = 1.2;
      context.beginPath(); context.moveTo(r + 3, -7); context.lineTo(r + 19, 0); context.lineTo(r + 3, 7); context.closePath(); context.fill(); context.stroke();
      break;
    }
    case "chrono": {
      context.strokeStyle = "#695A40"; context.lineWidth = 1.4;
      context.beginPath(); context.arc(0, 0, r * 0.83, 0, TAU); context.stroke();
      for (let i = 0; i < 12; i += 1) {
        const a = i * TAU / 12;
        context.beginPath(); context.moveTo(Math.cos(a) * (r * 0.72), Math.sin(a) * (r * 0.72));
        context.lineTo(Math.cos(a) * (r * 0.82), Math.sin(a) * (r * 0.82)); context.stroke();
      }
      const dilating = ball.abilities[0]?.effect?.type === "chrono-field";
      const rewind = cast === "rewind" && ball.animTimer > 0;
      context.strokeStyle = "#B89B6A"; context.lineWidth = 2;
      context.beginPath(); context.moveTo(0, 0);
      context.lineTo(Math.cos(state.elapsed * (rewind ? -9 : dilating ? 0.7 : 0.22)) * r * 0.55,
        Math.sin(state.elapsed * (rewind ? -9 : dilating ? 0.7 : 0.22)) * r * 0.55); context.stroke();
      context.lineWidth = 1.5; context.beginPath(); context.moveTo(0, 0);
      context.lineTo(Math.cos(state.elapsed * (rewind ? -5 : dilating ? 0.3 : 0.11) + 1.2) * r * 0.35,
        Math.sin(state.elapsed * (rewind ? -5 : dilating ? 0.3 : 0.11) + 1.2) * r * 0.35); context.stroke();
      break;
    }
    case "orbit": {
      const effect = ball.abilities[0]?.effect;
      const count = Math.max(2, Math.min(4, ball.abilityStats.bladeCount || 2));
      const boosted = (ball.abilityStats.bladeSpinBoostTimer || 0) > 0;
      const spin = effect?.spin || state.elapsed * 1.4;
      context.strokeStyle = "#34484A"; context.lineWidth = 2;
      context.beginPath(); context.arc(0, 0, r + 12, 0, TAU); context.stroke();
      for (let i = 0; i < count; i += 1) {
        const a = spin + i * TAU / count;
        const out = r + 12 + (boosted ? 7 : 0);
        context.save(); context.translate(Math.cos(a) * out, Math.sin(a) * out); context.rotate(a + spin * 0.45);
        context.fillStyle = "#4D6669"; context.strokeStyle = "#91AAAB"; context.lineWidth = 1.2;
        context.beginPath();
        for (let tooth = 0; tooth < 12; tooth += 1) {
          const t = tooth * TAU / 12, rad = tooth % 2 === 0 ? 11 : 7;
          const x = Math.cos(t) * rad, y = Math.sin(t) * rad;
          if (tooth === 0) context.moveTo(x, y); else context.lineTo(x, y);
        }
        context.closePath(); context.fill(); context.stroke(); context.restore();
      }
      break;
    }
    case "echo": {
      context.strokeStyle = "#4A435B"; context.lineWidth = 2;
      context.beginPath(); context.arc(-4, 0, r * 0.88, 0, TAU); context.stroke();
      context.beginPath(); context.arc(4, 0, r * 0.88, 0, TAU); context.stroke();
      const ghostHit = (ball.abilityStats.echoFlashTimer || 0) > 0;
      context.strokeStyle = ghostHit ? "#E5E7EB" : "#B0A6C4"; context.lineWidth = ghostHit ? 2.4 : 1.5;
      for (let i = 0; i < 4; i += 1) {
        const a = i * Math.PI / 2, x = Math.cos(a) * (r + 4), y = Math.sin(a) * (r + 4);
        context.beginPath(); context.moveTo(x, y); context.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7); context.stroke();
      }
      break;
    }
    case "pyre": {
      const outward = cast === "flare-up" && ball.animTimer > 0
        ? 13 * Math.sin(progress * Math.PI)
        : cast === "ember-trail" ? 4 : 0;
      context.strokeStyle = "#4B3026";
      context.lineWidth = 2.5;
      context.beginPath();
      context.arc(0, 0, r * 0.8, -2.72, -0.38);
      context.stroke();
      for (let i = 0; i < 3; i += 1) {
        const a = state.elapsed * (i === 1 ? -0.44 : 0.58) + i * TAU / 3;
        const orbit = r + 6 + outward + (i === 1 ? 3 : 0);
        const x = Math.cos(a) * orbit, y = Math.sin(a) * orbit;
        context.save();
        context.translate(x, y);
        context.rotate(a);
        context.fillStyle = "#71432F";
        context.strokeStyle = "#C58A62";
        context.beginPath();
        context.moveTo(0, -6);
        context.lineTo(4, 0);
        context.lineTo(0, 6);
        context.lineTo(-4, 0);
        context.closePath();
        context.fill();
        context.stroke();
        context.restore();
      }
      break;
    }
  }
  context.restore();
}

function drawFighterAccessory(context, ball, opponent, state) {
  // Only the revised hardware pass is drawn; the legacy silhouettes remain
  // available as reference code but are not stacked underneath the new parts.
  drawAbilityReactiveHardware(context, ball, opponent, state);

  if (ball.status.speedMultiplier < 1) {
    const tickCount = 8;
    context.strokeStyle = "rgba(161, 187, 205, 0.72)";
    context.lineWidth = 2;
    for (let i = 0; i < tickCount; i += 1) {
      const angle = i * TAU / tickCount + state.elapsed * 0.12;
      const inner = ball.radius + 2;
      const outer = inner + (i % 2 === 0 ? 5 : 3);
      context.beginPath();
      context.moveTo(ball.x + Math.cos(angle) * inner, ball.y + Math.sin(angle) * inner);
      context.lineTo(ball.x + Math.cos(angle) * outer, ball.y + Math.sin(angle) * outer);
      context.stroke();
    }
  }

  if (ball.castPulseTimer > 0) {
    const progress = 1 - ball.castPulseTimer / 0.2;
    const radius = ball.radius + 4 + progress * 13;
    context.beginPath();
    context.arc(ball.x, ball.y, radius, 0, TAU);
    context.strokeStyle = "rgba(220, 224, 230, " + (0.48 * (1 - progress)) + ")";
    context.lineWidth = 1.5;
    context.stroke();
  }
}

function drawFaceoffIntro(context, state) {
  if (!(state.introTimer > 0)) return;
  const progress = Math.max(0, Math.min(1, 1 - state.introTimer / 0.5));
  for (const ball of state.balls) {
    const angle = ball.launchAngle;
    const ux = Math.cos(angle), uy = Math.sin(angle);
    const start = ball.radius + 5;
    const end = start + 23;
    const tipX = ball.x + ux * end;
    const tipY = ball.y + uy * end;
    context.globalAlpha = 0.78;
    context.strokeStyle = ball.color;
    context.fillStyle = ball.color;
    context.lineWidth = 2;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(ball.x + ux * start, ball.y + uy * start);
    context.lineTo(tipX, tipY);
    context.stroke();
    context.beginPath();
    context.moveTo(tipX, tipY);
    context.lineTo(tipX - ux * 6 - uy * 4, tipY - uy * 6 + ux * 4);
    context.moveTo(tipX, tipY);
    context.lineTo(tipX - ux * 6 + uy * 4, tipY - uy * 6 - ux * 4);
    context.stroke();

    const pulseRadius = ball.radius + 8 + progress * 36;
    context.globalAlpha = 0.5 * (1 - progress * 0.72);
    context.strokeStyle = "#D7DCE4";
    context.lineWidth = 1.6;
    context.beginPath();
    context.arc(ball.x, ball.y, pulseRadius, 0, TAU);
    context.stroke();
  }
  context.globalAlpha = 1;
  context.lineCap = "butt";
}


function drawMatteChassis(context, ball, monochrome) {
  const x = ball.x, y = ball.y, radius = ball.radius;
  const ink = "#0D0E11";
  const phased = ball.status.phaseTimer > 0 && !monochrome;

  if (phased) {
    context.save();
    context.globalAlpha = 1;
    context.beginPath();
    context.arc(x, y, radius - 1.2, 0, TAU);
    context.strokeStyle = ink;
    context.lineWidth = 2.5;
    context.setLineDash(MATTE_PHASE_DASH);
    context.stroke();
    context.setLineDash([]);
    context.restore();
    return;
  }

  context.beginPath();
  context.arc(x, y, radius, 0, TAU);
  context.fillStyle = ink;
  context.fill();
  context.beginPath();
  context.arc(x, y, radius - 1.3, 0, TAU);
  context.fillStyle = monochrome ? ink : ball.color;
  context.fill();
  context.beginPath();
  context.arc(x, y, radius - 2, 0, TAU);
  context.fillStyle = monochrome ? ink : "rgba(13, 14, 17, 0.12)";
  context.fill();

  context.save();
  context.beginPath();
  context.arc(x, y, radius - 1.5, 0, TAU);
  context.clip();
  context.beginPath();
  context.arc(x + radius * 0.13, y + radius * 0.13, radius * 0.82, -0.18, 1.48);
  context.strokeStyle = monochrome ? ink : "rgba(13, 14, 17, 0.28)";
  context.lineWidth = radius * 0.29;
  context.lineCap = "butt";
  context.stroke();
  context.beginPath();
  context.arc(x, y, radius * 0.82, Math.PI * 1.14, Math.PI * 1.50);
  context.strokeStyle = monochrome ? ink : "rgba(229, 231, 235, 0.32)";
  context.lineWidth = monochrome ? 1 : 1.5;
  context.stroke();
  context.restore();

  context.save();
  context.translate(x, y);
  context.rotate(ball.spinAngle || 0);
  context.strokeStyle = monochrome ? ink : "#252A32";
  context.lineWidth = 1.15;
  context.beginPath();
  context.arc(0, 0, radius * 0.66, -2.32, -0.72);
  context.arc(0, 0, radius * 0.66, 0.82, 2.22);
  context.stroke();
  context.beginPath();
  context.moveTo(-radius * 0.57, -radius * 0.22);
  context.lineTo(-radius * 0.31, -radius * 0.36);
  context.moveTo(radius * 0.57, radius * 0.22);
  context.lineTo(radius * 0.31, radius * 0.36);
  context.stroke();
  context.strokeStyle = monochrome ? ink : "#343A44";
  context.lineWidth = 1.8;
  for (let index = 0; index < 4; index += 1) {
    const angle = index * Math.PI * 0.5 + Math.PI * 0.25;
    context.beginPath();
    context.moveTo(Math.cos(angle) * radius * 0.83, Math.sin(angle) * radius * 0.83);
    context.lineTo(Math.cos(angle) * radius * 0.94, Math.sin(angle) * radius * 0.94);
    context.stroke();
  }
  context.restore();

  const hpRatio = ball.maxHp > 0 ? ball.hp / ball.maxHp : 1;
  if (hpRatio < 0.6 && ball.shellFractures) {
    context.save();
    context.translate(x, y);
    context.rotate(ball.spinAngle || 0);
    context.strokeStyle = ink;
    context.lineWidth = 1.2;
    context.lineJoin = "miter";
    const fractureCount = hpRatio < 0.3 ? 4 : 1;
    for (let fractureIndex = 0; fractureIndex < fractureCount; fractureIndex += 1) {
      const points = ball.shellFractures[fractureIndex];
      context.beginPath();
      context.moveTo(points[0] * radius, points[1] * radius);
      for (let pointIndex = 1; pointIndex < 5; pointIndex += 1) {
        context.lineTo(points[pointIndex * 2] * radius, points[pointIndex * 2 + 1] * radius);
      }
      context.stroke();
      if (hpRatio < 0.3) {
        const branchX = points[4] * radius, branchY = points[5] * radius;
        context.beginPath();
        context.moveTo(branchX, branchY);
        context.lineTo(branchX * 0.72 - branchY * 0.16, branchY * 0.72 + branchX * 0.16);
        context.stroke();
      }
    }
    context.restore();
  }

  context.beginPath();
  context.arc(x, y, radius - 1.25, 0, TAU);
  context.lineWidth = 2.5;
  context.strokeStyle = ink;
  context.stroke();
}

function drawRecessedHpBadge(context, ball, monochrome) {
  const badgeRadius = Math.max(11, ball.radius * 0.44);
  context.save();
  context.filter = "none";
  context.globalAlpha = 1;
  context.beginPath();
  context.arc(ball.x, ball.y, badgeRadius, 0, TAU);
  context.fillStyle = "#0D0E11";
  context.fill();
  context.strokeStyle = monochrome ? "#0D0E11" : (ball.outline || "#2A2D36");
  context.lineWidth = 1;
  context.stroke();
  context.beginPath();
  context.arc(ball.x, ball.y, badgeRadius - 2.1, 0, TAU);
  context.strokeStyle = "#2A2D36";
  context.lineWidth = 0.8;
  context.stroke();
  context.fillStyle = monochrome
    ? "#E5E7EB"
    : ball.hpFlashTimer > 0 ? ball.hpFlashColor : "#E5E7EB";
  context.font = "800 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(String(Math.ceil(ball.hp)), ball.x, ball.y + 0.5);
  context.restore();
}

function drawBall(context, ball, opponent, state, monochrome = false) {
  const castProgress = ball.castPulseTimer > 0
    ? 1 - ball.castPulseTimer / 0.2 : 1;
  const castScale = ball.castPulseTimer > 0
    ? 1 + 0.12 * Math.sin(Math.PI * castProgress) : 1;
  const scaleX = (ball.scaleX || 1) * castScale;
  const scaleY = (ball.scaleY || 1) * castScale;

  context.save();
  context.translate(ball.x, ball.y);
  context.rotate(ball.squashAngle || 0);
  context.scale(scaleX, scaleY);
  context.translate(-ball.x, -ball.y);
  context.filter = monochrome ? "brightness(0)" : "none";
  context.globalAlpha = monochrome ? 1 : ball.status.phaseTimer > 0 ? 0.2 : 1;
  drawMatteChassis(context, ball, monochrome);

  context.globalAlpha = monochrome ? 1 : ball.status.phaseTimer > 0 ? 0.46 : 1;
  drawArmorAndShield(context, ball);
  drawTelegraphPulse(context, ball);
  drawFighterAccessory(context, ball, opponent, state);
  drawBleedMarks(context, ball, state.elapsed);
  context.globalAlpha = 1;
  context.restore();

  // The core readout stays upright and never inherits the chassis spin or squash.
  context.save();
  context.filter = "none";
  drawRecessedHpBadge(context, ball, monochrome);
  context.restore();
}



function drawCombatBanner(context, state) {
  if (!(state.bannerTimer > 0) || !state.bannerText) return;
  const progress = 1 - state.bannerTimer / Math.max(0.001, state.bannerDuration || 1);
  const envelope = Math.min(1, progress * 5, (1 - progress) * 3.5);
  const alpha = Math.max(0, envelope);
  const centerY = state.height * 0.5 + (1 - Math.min(1, progress * 4)) * 18;
  const danger = state.bannerKind === "danger";
  const fill = danger ? "#191716" : "#171A20";
  const accent = danger ? "#8D6A50" : "#626C7B";
  const text = danger ? "#E0C4A2" : "#E5E7EB";

  context.globalAlpha = alpha * 0.2;
  context.fillStyle = "#E5E7EB";
  context.fillRect(0, centerY - 33, state.width, 66);
  context.globalAlpha = alpha * 0.9;
  context.fillStyle = fill;
  context.fillRect(0, centerY - 25, state.width, 50);
  context.fillStyle = accent;
  context.fillRect(0, centerY - 25, state.width, 1);
  context.fillRect(0, centerY + 24, state.width, 1);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = "800 19px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  context.fillStyle = text;
  context.fillText(state.bannerText, state.width * 0.5, centerY);
  context.globalAlpha = 1;
}

function drawArenaVignette(context, state) {
  const pulse = state.vignetteTimer > 0
    ? Math.max(0, state.vignetteTimer / 0.12) * (state.vignetteStrength || 0)
    : 0;
  context.save();
  context.strokeStyle = "#07080A";
  for (let layer = 0; layer < 5; layer += 1) {
    context.globalAlpha = 0.055 + pulse * 0.055 + layer * 0.018;
    context.lineWidth = 3 + layer * 2 + pulse * 2;
    context.strokeRect(
      2 + layer * 3,
      2 + layer * 3,
      Math.max(0, state.width - 4 - layer * 6),
      Math.max(0, state.height - 4 - layer * 6)
    );
  }
  context.restore();
}

export function renderArena(context, state, camera = null) {
  if (state.impactFrameCount > 0) {
    drawMonochromeImpactFrame(context, state, camera);
    state.impactFrameCount = Math.max(0, state.impactFrameCount - 1);
    return;
  }

  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalAlpha = 1;
  context.filter = "none";
  context.setLineDash([]);
  context.clearRect(0, 0, state.width, state.height);
  drawParallaxBackdrop(context, state, camera);

  const shake = getCameraShake(state);
  const koProgress = state.winner
    ? Math.max(0, Math.min(1, 1 - (state.koSlowRemaining || 0) / 0.85))
    : 0;
  const koZoom = state.winner ? 1 + 0.095 * Math.sin(koProgress * Math.PI) : 1;
  const punchZoom = 1 + 0.025 * Math.max(0, (state.cameraPunchTimer || 0) / 0.12);

  context.save();
  applyCameraTransform(context, state, camera, shake.x, shake.y, koZoom * punchZoom);

  const bounds = state.arenaBounds || { left: 0, top: 0, right: state.width, bottom: state.height };
  context.globalAlpha = 0.82;
  context.fillStyle = ARENA_COLOR;
  context.fillRect(bounds.left, bounds.top, bounds.right - bounds.left, bounds.bottom - bounds.top);
  context.globalAlpha = 1;
  drawWeatheringLayer(context, state);
  drawSuddenDeathBounds(context, state);
  drawSegmentedWalls(context, state);
  drawImpactDecals(context, state);

  drawTrails(context, state);
  drawHighSpeedSmears(context, state, false);
  drawImpactParticles(context, state);
  drawAbilityEffects(context, state);
  drawNewEntities(context, state);
  drawTethers(context, state);
  drawProjectiles(context, state);
  drawClones(context, state);
  for (let index = 0; index < state.balls.length; index += 1) {
    const ball = state.balls[index];
    const opponent = state.balls[1 - index];
    if (ball.id !== state.knockedOutId && ball.status.blinkFadeTimer <= 0) drawBall(context, ball, opponent, state);
  }
  drawFloatingText(context, state);
  drawKoShards(context, state);
  drawFaceoffIntro(context, state);
  context.restore();

  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalAlpha = 1;
  context.filter = "none";
  context.setLineDash([]);
  drawCombatBanner(context, state);
  drawArenaVignette(context, state);
}

export function createHudCache(elements) {
  const fighters = [
    {
      name: elements.nameOne,
      swatch: elements.swatchOne,
      hpText: elements.hpOne,
      healthFill: elements.barOne,
      healthTrail: elements.barOneTrail,
      healthTrack: elements.barOneTrack,
      delta: elements.hpDeltaOne,
      panel: elements.fighterOnePanel
    },
    {
      name: elements.nameTwo,
      swatch: elements.swatchTwo,
      hpText: elements.hpTwo,
      healthFill: elements.barTwo,
      healthTrail: elements.barTwoTrail,
      healthTrack: elements.barTwoTrack,
      delta: elements.hpDeltaTwo,
      panel: elements.fighterTwoPanel
    }
  ];

  return {
    fighters: fighters.map((refs) => ({
      ...refs,
      lastName: null,
      lastColor: null,
      lastHp: null,
      lastPercent: null,
      lastDeltaClass: null
    })),
    abilityBars: elements.abilityBars.map((bar) => ({
      ...bar,
      lastPercent: null,
      lastTime: null,
      lastFiring: null
    })),
    roundStatus: elements.roundStatus,
    matchTimer: elements.matchTimer,
    suddenDeathIndicator: elements.suddenDeathIndicator,
    lastRoundText: null,
    lastMatchTime: null,
    lastFinished: null,
    lastSuddenDeath: null
  };
}

export function renderHud(state, cache, ready = false) {
  const [one, two] = state.balls;
  const fighters = [one, two];

  for (let index = 0; index < 2; index += 1) {
    const ball = fighters[index];
    const archetype = getArchetype(ball.archetypeId);
    const ui = cache.fighters[index];
    const name = archetype.name.toUpperCase();
    const hp = Math.ceil(ball.hp);
    const percent = Math.max(0, Math.min(100, Math.round((ball.hp / ball.maxHp) * 100)));

    if (ui.lastName !== name) {
      ui.name.textContent = name;
      ui.lastName = name;
    }
    if (ui.lastColor !== archetype.color) {
      ui.swatch.style.backgroundColor = archetype.color;
      ui.panel.style.setProperty("--fighter-accent", archetype.color);
      ui.lastColor = archetype.color;
    }
    if (ui.lastHp !== hp) {
      ui.hpText.textContent = String(hp);
      ui.healthTrack.setAttribute("aria-valuenow", String(hp));
      ui.lastHp = hp;
    }
    if (ui.lastPercent !== percent) {
      ui.healthTrail.style.width = percent + "%";
      ui.healthFill.style.width = percent + "%";
      ui.lastPercent = percent;
    }
  }

  if (Array.isArray(state.hpEvents)) {
    const latestEvents = [null, null];
    for (const event of state.hpEvents) {
      const fighterIndex = event.targetId === one.id ? 0
        : event.targetId === two.id ? 1 : -1;
      if (fighterIndex >= 0) latestEvents[fighterIndex] = event;
    }

    for (let index = 0; index < latestEvents.length; index += 1) {
      const event = latestEvents[index];
      if (!event) continue;
      const ui = cache.fighters[index];
      const isHeal = event.type === "heal";
      const isPositive = isHeal || event.type === "shieldGain";
      const color = isHeal ? "#7FA68A"
        : event.type === "shield" || event.type === "shieldGain" ? "#C9974A"
          : event.type === "ability" ? "#D96B6B" : "#E5E7EB";
      ui.delta.textContent = (isPositive ? "+" : "-") + Math.ceil(event.amount);
      ui.delta.style.color = color;

      // Toggle from the previous name once per rendered frame, without forced reflow.
      const pulseClass = ui.lastDeltaClass === "is-pulse-a" ? "is-pulse-b" : "is-pulse-a";
      ui.delta.classList.remove("is-pulse-a", "is-pulse-b");
      ui.delta.classList.add(pulseClass);
      ui.lastDeltaClass = pulseClass;
    }
    state.hpEvents.length = 0;
  }

  for (const bar of cache.abilityBars) {
    const ball = fighters[bar.fighterIndex];
    const abilityState = ball.abilities[bar.abilityIndex];
    if (!abilityState) continue;

    const percent = Math.max(
      0,
      Math.min(100, Math.round((1 - abilityState.cooldownRemaining / bar.definition.cooldown) * 100))
    );
    if (bar.lastPercent !== percent) {
      bar.fill.style.width = percent + "%";
      bar.track.setAttribute("aria-valuenow", String(percent));
      bar.lastPercent = percent;
    }

    const firing = abilityState.flashTimer > 0;
    if (bar.lastFiring !== firing) {
      bar.container.classList.toggle("is-firing", firing);
      bar.lastFiring = firing;
    }

    const time = firing ? "CAST"
      : abilityState.cooldownRemaining <= 0 ? "READY"
        : abilityState.cooldownRemaining.toFixed(1) + "s";
    if (bar.lastTime !== time) {
      bar.time.textContent = time;
      bar.lastTime = time;
    }
  }

  const elapsedSeconds = Math.floor(state.elapsed + 1e-8);
  const matchTime = Math.floor(elapsedSeconds / 60) + ":" +
    String(elapsedSeconds % 60).padStart(2, "0");
  if (cache.lastMatchTime !== matchTime) {
    cache.matchTimer.textContent = matchTime;
    cache.lastMatchTime = matchTime;
  }

  if (cache.lastSuddenDeath !== state.suddenDeathActive) {
    cache.suddenDeathIndicator.hidden = !state.suddenDeathActive;
    cache.lastSuddenDeath = state.suddenDeathActive;
  }

  const finished = Boolean(state.winner);
  const roundText = state.winner || (ready ? "READY" : "LIVE");
  if (cache.lastRoundText !== roundText) {
    cache.roundStatus.textContent = roundText;
    cache.lastRoundText = roundText;
  }
  if (cache.lastFinished !== finished) {
    cache.roundStatus.classList.toggle("is-finished", finished);
    cache.lastFinished = finished;
  }
}
