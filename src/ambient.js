// Project the moving image plane once per frame, independently of the pointer.
export function ambientPose(time, strength, width, height) {
  const yaw = Math.sin(time * 0.95) * 0.38 * strength;
  const tilt = Math.sin(time * 1.2) * 0.19 * strength;
  const roll = Math.sin(time * 0.8) * 0.1 * strength;
  return {
    x: width * 0.045 * strength * Math.sin(time),
    y: height * 0.06 * strength * Math.sin(time * 1.35),
    yaw: Math.cos(yaw), depth: Math.sin(yaw),
    tilt: Math.sin(tilt), roll: Math.sin(roll), focal: Math.max(width, height, 1) * 1.6
  };
}
export function projectPoint(x, y, pose) {
  const scale = pose.focal / (pose.focal + x * pose.depth + y * pose.tilt);
  return [(x * pose.yaw - y * pose.roll) * scale + pose.x,
          (y + x * pose.roll) * scale + pose.y];
}

const blastPeriod = 6;

function smoothStep(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

function blastSpread(time) {
  const t = time % blastPeriod;
  return smoothStep((t - 0.45) / 0.65) * (1 - smoothStep((t - 2.85) / 2.1));
}

function blastFlight(x, y, time, strength, size, withDepth = false) {
  const radius = Math.hypot(x - 0.5, y - 0.5);
  const age = time % blastPeriod - 0.45 - radius * 0.4;
  if (age <= 0 || age >= 4.55 || !strength) return withDepth ? [0, 0, 0] : [0, 0, 0, 1];
  const hash = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  const grain = hash - Math.floor(hash);
  const angle = Math.atan2(y - 0.5, x - 0.5) + (grain - 0.5) * 0.75;
  const speed = (0.32 + grain * 0.37) * strength * Math.min(size, 420);
  const drag = 1.2 + grain * 0.8;
  const vx = speed * Math.cos(angle), vy = speed * (Math.sin(angle) - 0.25);
  const terminal = size * 0.115 * strength / drag;
  const recall = 1.95 + grain * 0.45;
  const flight = Math.min(age, recall);
  const decay = Math.exp(-drag * flight);
  const travel = (1 - decay) / drag;
  let dx = vx * travel;
  const depthSeed = Math.sin(x * 83.3 - y * 157.9) * 19753.17;
  const vz = withDepth ? size * 1.35 * (2 * (depthSeed - Math.floor(depthSeed)) - 1) : 0;
  let z = vz * travel;
  let dy = (vy - terminal) * travel + terminal * flight;
  if (age > recall) {
    // Begin the spring return with the position and velocity at the end of flight.
    const t = age - recall;
    const spring = 3.6 + grain;
    const fade = Math.exp(-spring * t) * (1 - smoothStep((age - 3.9) / 0.65));
    z = (z + (vz * decay + spring * z) * t) * fade;
    dx = (dx + (vx * decay + spring * dx) * t) * fade;
    dy = (dy + ((vy - terminal) * decay + terminal + spring * dy) * t) * fade;
  }
  if (withDepth) return [dx, dy, z];
  return [dx, dy, 0.18 * (grain - 0.5) * strength * blastSpread(time), 1];
}

export function beginBlastCollection(state, time, x, y, active) {
  const cycle = Math.floor(time / blastPeriod);
  if (state.cycle !== cycle) {
    state.cycle = cycle;
    state.captured = new Map();
  }
  state.time = time;
  state.spread = blastSpread(time);
  state.active = active;
  if (active) {
    state.x = x;
    state.y = y;
  }
}

export function collectBlastedPiece(state, key, x, y, size, strength) {
  if (!state?.spread || !strength) return [x, y];
  const radius = Math.max(22, Math.min(size * 0.17, 80));
  const dx = x - state.x, dy = y - state.y;
  if (state.active && !state.captured.has(key) && Math.hypot(dx, dy) < radius) {
    state.captured.set(key, { time: state.time, x, y, vx: 0, vy: 0, dx: dx * 0.3, dy: dy * 0.3 });
  }
  const piece = state.captured.get(key);
  if (!piece) return [x, y];
  const dt = Math.max(0, state.time - piece.time);
  piece.time = state.time;
  const spring = 8;
  const decay = Math.exp(-spring * dt);
  const targetX = state.x + piece.dx, targetY = state.y + piece.dy;
  const offsetX = piece.x - targetX, offsetY = piece.y - targetY;
  const carryX = piece.vx + spring * offsetX, carryY = piece.vy + spring * offsetY;
  piece.x = targetX + (offsetX + carryX * dt) * decay;
  piece.y = targetY + (offsetY + carryY * dt) * decay;
  piece.vx = (piece.vx - spring * carryX * dt) * decay;
  piece.vy = (piece.vy - spring * carryY * dt) * decay;
  const pull = state.spread * Math.min(1, strength * 2);
  return [x + (piece.x - x) * pull, y + (piece.y - y) * pull];
}

export const natureEffects = [
  { id: 'rain', label: 'Rain', detail: 'Fast, wind-slanted showers' },
  { id: 'snow', label: 'Snow', detail: 'Slow flakes with a sideways drift' },
  { id: 'water', label: 'Water', detail: 'Fine waves refract the image' },
  { id: 'liquid', label: 'Liquid', detail: 'Soft folds stretch and settle' },
  { id: 'cyclone', label: 'Cyclone', detail: 'Spiral around a calm eye' },
];

export const panelMotions = {
  'gatefold': { label: 'Gatefold', detail: 'Two hinged pages open and close', cols: 2, rows: 1 },
  'venetian': { label: 'Venetian blinds', detail: 'Horizontal slats tilt in sequence', cols: 1, rows: 10 },
  'checker-turn': { label: 'Checker flip', detail: 'Tiles turn over in a diagonal wave', cols: 6, rows: 5 },
  'hand-fan': { label: 'Fan spread', detail: 'Ribs fan out from a common hinge', cols: 10, rows: 1 },
  'tile-shuffle': { label: 'Tile shuffle', detail: 'Four image quarters trade places', cols: 2, rows: 2 },
};

// Each panel uses an affine transform in normalized image coordinates.
// Field particles share the same transforms as the corresponding image slices.
const panelFrames = new Map();
function panelFrame(effect, time, strength) {
  const cached = panelFrames.get(effect);
  if (cached && cached.time === time && cached.strength === strength) return cached;
  const { cols, rows } = panelMotions[effect];
  const transforms = [];
  const mix = Math.min(1, strength) * smoothStep(time);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = (col + .5) / cols, y = (row + .5) / rows;
      let a = 1, b = 0, c = 0, d = 1, tx = 0, ty = 0;
      if (effect === 'gatefold') {
        const angle = mix * .64 * (1 - Math.cos(time * 1.15));
        a = Math.cos(angle);
        b = (col ? 1 : -1) * .22 * Math.sin(angle);
        tx = .5 * (1 - a);
        ty = -.5 * b;
      } else if (effect === 'venetian') {
        const tilt = mix * (1.35 * Math.sin(time * 1.45 - row * .29));
        d = Math.cos(tilt);
        c = .18 * Math.sin(tilt);
        tx = -y * c;
        ty = y * (1 - d);
      } else if (effect === 'checker-turn') {
        const phase = (time * .34 - (col + row) * .065 + 1) % 1;
        const angle = 2 * Math.PI * smoothStep(phase / .65);
        a = 1 + mix * (Math.cos(angle) - 1);
        b = .18 * mix * Math.sin(angle);
        tx = x * (1 - a);
        ty = -x * b;
      } else if (effect === 'hand-fan') {
        const angle = (x - .5) * mix * .85 * (1 - Math.cos(time * 1.1));
        a = d = Math.cos(angle);
        b = Math.sin(angle);
        c = -b;
        tx = .5 * (1 - a) - c;
        ty = 1 - d - .5 * b;
      } else {
        // The four quadrants follow the corners of a square, one edge per beat.
        const beat = time * .72;
        const start = [0, 1, 3, 2][row * cols + col] + Math.floor(beat);
        const ease = smoothStep((beat % 1) / .8);
        const corners = [[.25,.25],[.75,.25],[.75,.75],[.25,.75]];
        const from = corners[start % 4], to = corners[(start + 1) % 4];
        tx = mix * (from[0] + (to[0] - from[0]) * ease - x);
        ty = mix * (from[1] + (to[1] - from[1]) * ease - y);
      }
      transforms.push([a, b, c, d, tx, ty]);
    }
  }
  const frame = { time, strength, cols, rows, transforms };
  panelFrames.set(effect, frame);
  return frame;
}

function drawPanels(ctx, image, width, height, effect, time, strength) {
  if (!(width > 0 && height > 0)) return;
  const { cols, rows, transforms } = panelFrame(effect, time, strength);
  const sw = (image.naturalWidth || image.width) / cols;
  const sh = (image.naturalHeight || image.height) / rows;
  const dw = width / cols, dh = height / rows;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const [a, b, c, d, tx, ty] = transforms[row * cols + col];
      ctx.save();
      ctx.translate(-width / 2, -height / 2);
      ctx.transform(a, b * height / width, c * width / height, d, tx * width, ty * height);
      ctx.drawImage(image, col * sw, row * sh, sw, sh, col * dw, row * dh, dw, dh);
      ctx.restore();
    }
  }
}

// Entries are stable across frames so resizing and pausing preserve the pattern.
function noise01(value) {
  const seed = Math.sin(value * 127.1 + 13.7) * 43758.5453;
  return seed - Math.floor(seed);
}

function cycloneAngle(radius, time, strength) {
  const falloff = Math.max(0, 1 - radius);
  return strength * smoothStep(time) * falloff * falloff *
    (2.8 + 1.35 * Math.sin(time * 1.2 - radius * 5));
}

function fluidBand(effect, y, time) {
  if (effect === 'water') {
    const wave = Math.sin(y * 42 - time * 3.5) + .55 * Math.sin(y * 68 + time * 2.4);
    return [wave * .016, 1 + .013 * Math.cos(y * 32 - time * 3)];
  }
  const fold = Math.sin(y * 6 - time + .75 * Math.sin(y * 8 + time * .6));
  return [.09 * fold, 1 + .13 * Math.sin(y * 7 + time * 1.1)];
}

// Each point keeps a stable phase so wisps rise from the same source image.
export function particleStyle(effect, x, y, time, strength, size, width = size, height = size) {
  if (panelMotions[effect]) {
    const { cols, rows, transforms } = panelFrame(effect, time, strength);
    const col = Math.min(cols - 1, Math.max(0, Math.floor(x * cols)));
    const row = Math.min(rows - 1, Math.max(0, Math.floor(y * rows)));
    const [a, b, c, d, tx, ty] = transforms[row * cols + col];
    return [width * ((a - 1) * x + c * y + tx), height * (b * x + (d - 1) * y + ty), 0, 1];
  }
  const distance = Math.min(size, 420) * strength;
  const phase = x * 17 + y * 13;
  if (effect === 'rain' || effect === 'snow') {
    const rain = effect === 'rain';
    const seed = noise01(x * 19 + y * 37);
    const fall = (seed + time * (rain ? .92 : .18) * (.65 + seed * .6)) % 1;
    const lift = fall - .5;
    const mix = smoothStep(time) * strength;
    const drift = rain ? -.16 * lift : .075 * Math.sin(seed * 38 + time * 1.5);
    const visibility = Math.min(1, fall * 12, (1 - fall) * 12);
    return [size * mix * drift, size * mix * lift * (rain ? .75 : .42),
      mix * (rain ? -.18 : .32 * seed), 1 - Math.min(1, mix) * (1 - visibility)];
  }
  if (effect === 'water' || effect === 'liquid') {
    const [offset, stretch] = fluidBand(effect, y, time);
    const mix = distance * smoothStep(time);
    return [mix * (offset + (x - .5) * (stretch - 1)), 0, 0, 1];
  }
  if (effect === 'cyclone') {
    const dx = x - .5, dy = y - .5;
    const angle = cycloneAngle(Math.hypot(dx, dy) * 1.6, time, strength);
    const cos = Math.cos(angle), sin = Math.sin(angle);
    return [size * (dx * cos - dy * sin - dx), size * (dx * sin + dy * cos - dy), 0, 1];
  }
  if (effect === 'blast' || effect === 'blast-collect') {
    return blastFlight(x, y, time, strength, size);
  }
  if (effect === 'spring') {
    const age = time % 4.8 - y * 0.38;
    if (age <= 0 || age >= 3.95) return [0, 0, 0, 1];
    const pullTime = 0.55;
    const release = Math.max(0, age - pullTime);
    // A damped spring released from rest starts with zero velocity at full stretch.
    const damping = 2.3, frequency = 9;
    const response = age < pullTime ? smoothStep(age / pullTime)
      : Math.exp(-damping * release) * (Math.cos(frequency * release)
        + damping / frequency * Math.sin(frequency * release));
    const stretch = response * (1 - smoothStep((age - 3.45) / 0.5));
    return [-(x - 0.5) * distance * 0.16 * stretch,
      distance * (0.045 + 0.23 * y) * stretch, 0.09 * strength * stretch, 1];
  }
  if (effect === 'wave-crest') {
    const angle = (x + y * 0.45) * 6 - time * 2;
    const crest = ((1 + Math.cos(angle)) / 2) ** 8;
    return [distance * 0.06 * crest * Math.sin(angle),
      -distance * 0.17 * crest, strength * 0.7 * crest, 1];
  }
  if (effect === 'spiral-bloom') {
    const dx = x - 0.5, dy = y - 0.5;
    const bloom = (1 - Math.cos(time * 1.2)) / 2;
    const twist = bloom * (1.55 - Math.hypot(dx, dy) * 1.8);
    const expansion = 1 + 0.3 * bloom;
    const cos = Math.cos(twist), sin = Math.sin(twist);
    return [distance * ((dx * cos - dy * sin) * expansion - dx),
      distance * ((dx * sin + dy * cos) * expansion - dy), strength * bloom * 0.22, 1];
  }
  if (effect === 'zipper') {
    const sweep = (1 - Math.cos(time * 1.1)) / 2;
    const pinch = Math.exp(-((x - sweep) ** 2) / 0.012);
    return [0, distance * (0.5 - y) * pinch * 0.7, strength * 0.28 * pinch, 1];
  }
  if (effect === 'gravity') {
    const beat = (time * 0.38 + 0.09 * Math.sin(x * 8) + 0.08 * y + 1) % 1;
    let drop;
    if (beat < 0.45) {
      drop = (beat / 0.45) ** 2;
    } else if (beat < 0.78) {
      const bounce = (beat - 0.45) / 0.33;
      drop = 1 - 1.7 * bounce * (1 - bounce);
    } else {
      const lift = (beat - 0.78) / 0.22;
      drop = 1 - lift * lift * (3 - 2 * lift);
    }
    return [0, distance * drop * (0.5 - 0.35 * y), 0, 1];
  }
  if (effect === 'star-link') {
    return [distance * 0.055 * Math.sin(time + phase),
      distance * 0.04 * Math.cos(time * 0.8 + phase), 0.15 * strength * Math.sin(time + phase), 1];
  }
  if (effect === 'firefly' || effect === 'scatter') {
    const seed = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    const angle = (seed - Math.floor(seed)) * Math.PI * 2;
    if (effect === 'firefly') {
      const glow = (1 + Math.cos(angle + time * 1.3)) / 2;
      return [distance * 0.045 * Math.sin(time + angle),
        distance * 0.065 * Math.cos(time * 0.81 + angle),
        strength * glow, 1 - Math.min(1, strength) * (1 - glow)];
    }
    const spread = Math.pow((1 - Math.cos(time * 0.85)) / 2, 2);
    return [distance * 0.42 * spread * Math.cos(angle),
      distance * 0.42 * spread * Math.sin(angle), 0, 1];
  }
  if (effect === 'cascade') {
    const column = Math.floor(x * 17);
    const age = (time * 0.24 + 0.5 + 0.5 * Math.sin(column * 9.7) + y * 0.18) % 1;
    const opacity = Math.min(1, age * 10, (1 - age) * 10);
    return [0, distance * 0.46 * age * age, 0,
      1 - Math.min(1, strength) * (1 - opacity)];
  }
  if (effect === 'accordion') {
    const fold = 1 - Math.abs((x * 12) % 2 - 1);
    const squeeze = 0.5 + 0.5 * Math.sin(time * 1.6);
    return [distance * (0.5 - x) * squeeze * 0.45,
      distance * (y - 0.5) * fold * squeeze * 0.32,
      strength * fold * squeeze * 0.3, 1];
  }
  if (effect === 'smoke') {
    const age = (time * 0.16 + x * 2 + y * 1.3) % 1;
    const fade = Math.sin(Math.PI * age);
    const curl = Math.sin(phase + age * 7) + 0.55 * Math.sin(x * 8 - age * 11);
    return [distance * age * 0.13 * curl, -distance * age * 0.45,
      strength * age * 2.1, 1 - Math.min(1, strength * 2) * (1 - fade * fade * 0.78)];
  }
  if (effect === 'hologram') {
    const band = Math.pow(0.5 + 0.5 * Math.cos(y * 10 - time * 2.5), 12);
    return [distance * band * Math.sin(y * 95) * 0.13, 0, strength * band, 1];
  }
  if (effect === 'warp') {
    const expansion = Math.pow(0.5 + 0.5 * Math.sin(time * 1.7 - Math.hypot(x - 0.5, y - 0.5) * 9), 4);
    return [(x - 0.5) * distance * expansion * 0.6, (y - 0.5) * distance * expansion * 0.6, strength * expansion, 1];
  }
  const fold = Math.sin(y * 8 - time * 1.6);
  return [distance * fold * 0.12, distance * Math.sin(x * 9 + time + fold) * 0.065, strength * fold * 0.24, 1];
}

export const fieldLabels = {
  particles: 'Pixel / dot style',
  rings: 'Ripple rings',
  stitches: 'Flow strokes',
  stars: 'Star field',
  bars: 'Equalizer bars',
};

export function fieldShape(settings) {
  return settings.displayStyle === 'particles' ? settings.shape : settings.displayStyle;
}

export function drawParticle(ctx, mode, x, y, radius, color, time, strength) {
  ctx.fillStyle = color;
  if (mode === 'rings' || mode === 'stitches') {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(0.7, radius * 0.55);
    const phase = x * 0.022 + y * 0.015 + time;
    if (mode === 'rings') {
      ctx.arc(x, y, radius * (1.2 + 0.18 * strength * Math.sin(phase)), 0, 2 * Math.PI);
    } else {
      const angle = 0.6 * Math.sin(phase);
      const dx = radius * 1.8 * Math.cos(angle);
      const dy = radius * 1.8 * Math.sin(angle);
      ctx.moveTo(x - dx, y - dy);
      ctx.lineTo(x + dx, y + dy);
    }
    ctx.stroke();
    return;
  }
  if (mode === 'stars') {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      const arm = radius * (i % 2 ? 0.52 : 1.85);
      const px = x + arm * Math.cos(angle);
      const py = y + arm * Math.sin(angle);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    return;
  }
  if (mode === 'bars') {
    const height = radius * (3.1 + strength * Math.sin(x * 0.035 + time * 2));
    ctx.fillRect(x - radius * 0.55, y - height / 2, radius * 1.1, height);
    return;
  }
  if (mode === 'pixels') {
    const side = Math.max(1, Math.round(2 * radius));
    ctx.fillRect(Math.round(x - side / 2), Math.round(y - side / 2), side, side);
    return;
  }
  if (mode === 'cubes') {
    const split = radius * 0.55 * Math.sin(time * 0.8) * strength;
    const edge = radius * 0.52;
    const opacity = ctx.globalAlpha;
    function face(ax, ay, bx, by, cx, cy, dx, dy) {
      ctx.beginPath();
      ctx.moveTo(x + ax, y + ay);
      ctx.lineTo(x + bx, y + by);
      ctx.lineTo(x + cx, y + cy);
      ctx.lineTo(x + dx, y + dy);
      ctx.closePath();
      ctx.fill();
    }
    face(split, -radius, radius, -edge, split, 0, -radius, -edge);
    ctx.globalAlpha = opacity * 0.82;
    face(-radius, -edge, split, 0, split, radius, -radius, edge);
    ctx.globalAlpha = opacity * 0.52;
    face(split, 0, radius, -edge, radius, edge, split, radius);
    ctx.globalAlpha = opacity;
    return;
  }
  ctx.beginPath();
  if (mode === 'diamonds') {
    ctx.moveTo(x, y - radius * 1.3);
    ctx.lineTo(x + radius, y);
    ctx.lineTo(x, y + radius * 1.3);
    ctx.lineTo(x - radius, y);
    ctx.closePath();
  } else {
    ctx.arc(x, y, radius, 0, Math.PI * 2);
  }
  ctx.fill();
}

function spinProgress(time) {
  const t = time % blastPeriod;
  return smoothStep((t - 0.48) / 3.3);
}

// Each fragment completes full turns, so its face returns to the original orientation.
export function turnFragment(ctx, x, y, u, v, time, strength) {
  const progress = spinProgress(time);
  const angle = 2 * Math.PI * progress;
  const lean = Math.sin(Math.PI * progress);
  const direction = Math.sin(u * 43 + v * 27) < 0 ? -1 : 1;
  const yaw = angle * direction;
  const pitch = lean * (1.0 + 0.6 * Math.sin(v * 23));
  const roll = lean * direction * 0.75;
  const c = Math.cos(roll), s = Math.sin(roll);
  const cross = Math.sin(yaw) * Math.sin(pitch);
  const mix = Math.min(1, strength);
  ctx.translate(x, y);
  ctx.transform(1 + mix * (c * Math.cos(yaw) - 1), mix * s * Math.cos(yaw),
    mix * (c * cross - s * Math.cos(pitch)), 1 + mix * (s * cross + c * Math.cos(pitch) - 1), 0, 0);
}

// Morph positions in image space, then project depth into position and particle size.
export function depthMotion(effect, u, v, time, strength, width, height) {
  const x = (u - 0.5) * width;
  const y = (v - 0.5) * height;
  const size = Math.min(width, height);
  const radius = size * 0.45;
  let targetX = x, targetY = y, z = 0;
  let visibility = 1;
  if (effect === '3d-blast' || effect === '3d-spin-blast') {
    const [dx, dy, depth] = blastFlight(u, v, time, 1, size, true);
    targetX += dx;
    targetY += dy;
    z = depth;
    if (effect === '3d-spin-blast') {
      const spin = spinProgress(time);
      const yaw = spin * Math.PI * 2;
      const pitch = Math.sin(spin * Math.PI) * 0.48;
      const rotatedZ = z * Math.cos(yaw) - targetX * Math.sin(yaw);
      targetX = targetX * Math.cos(yaw) + z * Math.sin(yaw);
      z = rotatedZ * Math.cos(pitch) + targetY * Math.sin(pitch);
      targetY = targetY * Math.cos(pitch) - rotatedZ * Math.sin(pitch);
    }
  } else if (effect === '3d-convert') {
    const phase = time % 8;
    const fold = smoothStep((phase - 0.4) / 1.8) * (1 - smoothStep((phase - 5.4) / 2));
    const col = Math.min(2, Math.floor(u * 3));
    const row = Math.min(1, Math.floor(v * 2));
    const a = (2 * (3 * u - col) - 1) * radius * 0.74;
    const b = (2 * (2 * v - row) - 1) * radius * 0.74;
    const side = radius * 0.74;
    let px, py, pz, nx = 0, ny = 0, nz = 0;
    switch (row * 3 + col) {
      case 0: px = a; py = b; pz = side; nz = 1; break;
      case 1: px = side; py = b; pz = -a; nx = 1; break;
      case 2: px = -a; py = b; pz = -side; nz = -1; break;
      case 3: px = -side; py = b; pz = a; nx = -1; break;
      case 4: px = a; py = -side; pz = b; ny = -1; break;
      default: px = a; py = side; pz = -b; ny = 1;
    }
    const yaw = phase * 0.85, pitch = -0.32;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const rotatedZ = pz * c - px * s;
    targetX += fold * (px * c + pz * s - x);
    targetY += fold * (py * cp - rotatedZ * sp - y);
    z = fold * (rotatedZ * cp + py * sp);
    const facing = (nz * c - nx * s) * cp + ny * sp;
    visibility -= fold * Math.min(1, strength) * (1 - smoothStep(facing * 8));
  } else if (effect === '3d-globe') {
    const longitude = u * Math.PI * 2 + time * 0.65;
    const latitude = (v - 0.5) * Math.PI;
    const ring = radius * Math.cos(latitude);
    targetX = ring * Math.sin(longitude);
    targetY = radius * Math.sin(latitude);
    z = ring * Math.cos(longitude);
  } else if (effect === '3d-helix') {
    const twist = Math.sin(time * 0.9 + v * Math.PI * 2) * 1.35;
    targetX = x * Math.cos(twist);
    z = x * Math.sin(twist);
  } else if (effect === '3d-torus') {
    const major = u * Math.PI * 2 + time * 0.55;
    const minor = v * Math.PI * 2 + time * 0.8;
    const ring = radius * (0.72 + 0.3 * Math.cos(minor));
    targetX = ring * Math.sin(major);
    const tubeY = radius * 0.3 * Math.sin(minor);
    const ringZ = ring * Math.cos(major);
    targetY = tubeY * 0.83 - ringZ * 0.56;
    z = tubeY * 0.56 + ringZ * 0.83;
  } else {
    const distance = Math.hypot(u - 0.5, v - 0.5);
    z = radius * Math.sin(distance * 17 - time * 2);
    targetY = y - z * 0.42;
  }
  const blend = Math.min(1, strength);
  const camera = Math.max(1, width, height) * 1.55;
  const scale = camera / (camera - z * blend);
  return [(x + (targetX - x) * blend) * scale - x,
          (y + (targetY - y) * blend) * scale - y,
          scale - 1, visibility * Math.max(0.22, 1 - 0.45 * blend * Math.max(0, -z / Math.max(1, radius)))];
}

export const imageStyleLabels = {
  normal: 'Normal image',
  hero: 'Hero banner',
  browser: 'Browser mockup',
  avatar: 'Profile avatar',
};

const layoutSizes = {
  hero: [960, 400],
  browser: [800, 540],
  avatar: [384, 384],
};

export function layoutRatio(style, originalRatio) {
  const size = layoutSizes[style];
  return size ? size[0] / size[1] : originalRatio;
}

const styleCache = new WeakMap();

function drawCover(ctx, image, width, height) {
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
}

export function styledImage(image, style) {
  if (!layoutSizes[style]) return image;
  if (!styleCache.has(image)) styleCache.set(image, new Map());
  const cached = styleCache.get(image);
  if (cached.has(style)) return cached.get(style);
  const canvas = document.createElement('canvas');
  const [width, height] = layoutSizes[style];
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.beginPath();
  if (style === 'avatar') ctx.arc(width / 2, height / 2, width / 2, 0, 2 * Math.PI);
  else ctx.roundRect(0, 0, width, height, 16);
  ctx.clip();
  if (style === 'browser') {
    const bar = 48;
    ctx.fillStyle = '#121827';
    ctx.fillRect(0, 0, width, height);
    ['#fb8077', '#efc166', '#74c895'].forEach((color, index) => {
      ctx.beginPath();
      ctx.arc(25 + 22 * index, bar / 2, 6, 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.fill();
    });
    ctx.fillStyle = '#283044';
    ctx.beginPath();
    ctx.roundRect(110, 13, width - 144, 22, 9);
    ctx.fill();
    const scale = Math.min(width / image.naturalWidth, (height - bar) / image.naturalHeight);
    const w = image.naturalWidth * scale;
    const h = image.naturalHeight * scale;
    ctx.drawImage(image, (width - w) / 2, bar + (height - bar - h) / 2, w, h);
  } else {
    drawCover(ctx, image, width, height);
    if (style === 'hero') {
      const shade = ctx.createLinearGradient(0, 0, width, 0);
      shade.addColorStop(0, 'rgba(6,10,22,.88)');
      shade.addColorStop(.8, 'rgba(6,10,22,0)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, width, height);
    }
  }
  cached.set(style, canvas);
  return canvas;
}

export function updatePointerTilt(tilt, x, y, width, height, active) {
  tilt.hover = (tilt.hover || 0) + ((active ? 1 : 0) - (tilt.hover || 0)) * 0.12;
  tilt.halfWidth = width / 2;
  tilt.halfHeight = height / 2;
  const targetX = active ? Math.max(-1, Math.min(1, x / Math.max(1, width / 2))) : 0;
  const targetY = active ? Math.max(-1, Math.min(1, y / Math.max(1, height / 2))) : 0;
  tilt.x += (targetX - tilt.x) * 0.1;
  tilt.y += (targetY - tilt.y) * 0.1;
}

export const mouseEffects = {
  'pointer-parallax': 'Pointer parallax',
  'cursor-light': 'Cursor spotlight',
  'magnetic-pull': 'Magnetic pull',
  'cursor-ripple': 'Cursor ripple',
};

function drawCursorEffect(ctx, image, w, h, effect, tilt, time, strength) {
  const x = tilt.x * tilt.halfWidth;
  const y = tilt.y * tilt.halfHeight;
  const power = tilt.hover * strength;
  const radius = Math.max(1, Math.min(w, h) * 0.42);
  if (effect === 'magnetic-pull') {
    const scale = 1 + 0.035 * power;
    ctx.translate(tilt.x * w * 0.12 * power, tilt.y * h * 0.12 * power);
    ctx.scale(scale, scale);
  }
  ctx.drawImage(image, -w / 2, -h / 2, w, h);
  if (effect === 'cursor-light') {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, 'rgba(211,238,255,' + Math.min(0.7, power * 0.58) + ')');
    light.addColorStop(1, 'rgba(211,238,255,0)');
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = light;
    ctx.fillRect(-w / 2, -h / 2, w, h);
  } else if (effect === 'cursor-ripple') {
    // Expand narrow annuli of the source around the pointer to refract the image.
    for (let band = 0; band < 16; band++) {
      const inner = radius * band / 16;
      const outer = radius * (band + 1) / 16;
      const scale = 1 + 0.1 * power * (1 - band / 16) * Math.sin(band * 0.68 - time * 4);
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, outer, 0, Math.PI * 2);
      if (inner > 0) ctx.arc(x, y, inner, 0, Math.PI * 2, true);
      ctx.clip('evenodd');
      ctx.clearRect(-w / 2, -h / 2, w, h);
      ctx.translate(x * (1 - scale), y * (1 - scale));
      ctx.scale(scale, scale);
      ctx.drawImage(image, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
  }
}

function drawPrecipitation(ctx, w, h, time, strength, rain) {
  const count = Math.min(160, Math.ceil(w * h / (rain ? 680 : 1100)));
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.clip();
  const opacity = Math.min(1, strength) * smoothStep(time);
  ctx.strokeStyle = '#bee8ff';
  ctx.fillStyle = '#f6fbff';
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const depth = noise01(i + 8);
    const fall = (noise01(i + 173) + time * (rain ? .8 : .12) * (.5 + depth)) % 1;
    const drift = rain ? -.15 * fall : .045 * Math.sin(i + time * (.6 + depth));
    const x = (((noise01(i + 347) + drift + 1) % 1) - .5) * w;
    const y = (fall - .5) * (h + 32);
    ctx.globalAlpha = opacity * (.35 + .6 * depth);
    ctx.beginPath();
    if (rain) {
      const length = Math.min(h * .08, 19) * (.45 + depth);
      ctx.lineWidth = .6 + depth;
      ctx.moveTo(x, y);
      ctx.lineTo(x + length * .15 * w / (h + 32), y - length);
      ctx.stroke();
    } else {
      ctx.arc(x, y, .8 + 2.1 * depth, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawFluidImage(ctx, image, w, h, sw, sh, effect, time, strength) {
  const rows = Math.max(1, Math.min(144, sh, Math.ceil(h)));
  const mix = strength * smoothStep(time);
  for (let row = 0; row < rows; row++) {
    const y = row / rows;
    const [offset, stretch] = fluidBand(effect, y, time);
    const width = w * (1 + mix * (stretch - 1));
    ctx.drawImage(image, 0, y * sh, sw, sh / rows,
      mix * offset * w - width / 2, (y - .5) * h, width, h / rows + .25);
  }
}

function drawCycloneImage(ctx, image, w, h, time, strength) {
  const radius = Math.min(w, h) * .5;
  if (radius <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.clip('evenodd');
  ctx.drawImage(image, -w / 2, -h / 2, w, h);
  ctx.restore();
  const bands = Math.max(1, Math.min(48, Math.ceil(radius / 2)));
  for (let i = 0; i < bands; i++) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, radius * (i + 1) / bands, 0, Math.PI * 2);
    if (i) {
      ctx.moveTo(radius * i / bands, 0);
      ctx.arc(0, 0, radius * i / bands, 0, Math.PI * 2);
    }
    ctx.clip('evenodd');
    ctx.rotate(cycloneAngle((i + .5) / bands, time, strength));
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
}

export function drawNormalImage(ctx, image, centerX, centerY, width, height, pose, effect, time, strength, style = "normal") {
  image = styledImage(image, style);
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = true;
  ctx.translate(centerX, centerY);
  if (panelMotions[effect] && time > 0 && strength > 0) {
    drawPanels(ctx, image, width, height, effect, time, strength);
  } else if (effect === 'rain' || effect === 'snow') {
    ctx.drawImage(image, -width / 2, -height / 2, width, height);
    if (time > 0 && strength > 0) drawPrecipitation(ctx, width, height, time, strength, effect === 'rain');
  } else if ((effect === 'water' || effect === 'liquid') && time > 0 && strength > 0) {
    drawFluidImage(ctx, image, width, height, sourceWidth, sourceHeight, effect, time, strength);
  } else if (effect === 'cyclone' && time > 0 && strength > 0) {
    drawCycloneImage(ctx, image, width, height, time, strength);
  } else if (mouseEffects[effect] && effect !== 'pointer-parallax' && pose.pointerTilt?.hover * strength > 0.001) {
    drawCursorEffect(ctx, image, width, height, effect, pose.pointerTilt, time, strength);
  } else if (['card-yaw', 'card-pitch', 'depth-wave'].includes(effect) && time > 0 && strength > 0) {
    const vertical = effect !== 'card-pitch';
    const span = vertical ? width : height;
    const count = Math.min(120, vertical ? sourceWidth : sourceHeight);
    const angle = Math.sin(time) * Math.min(1.15, strength * 0.8);
    const camera = Math.max(width, height) * 1.8;
    function project(fraction) {
      const position = (fraction - 0.5) * span;
      const rolling = effect === 'depth-wave';
      const depth = rolling
        ? Math.sin(fraction * Math.PI * 2 - time * 1.8) * span * 0.12 * Math.min(strength, 1.5) * Math.min(time, 1)
        : position * Math.sin(angle);
      const scale = camera / (camera - depth);
      return { at: position * (rolling ? 1 : Math.cos(angle)) * scale, scale };
    }
    let start = project(0);
    for (let i = 0; i < count; i++) {
      const end = project((i + 1) / count);
      const scale = (start.scale + end.scale) / 2;
      const length = end.at - start.at;
      if (vertical) {
        const slice = sourceWidth / count;
        ctx.drawImage(image, i * slice, 0, slice, sourceHeight,
          start.at, -height * scale / 2, length, height * scale);
      } else {
        const slice = sourceHeight / count;
        ctx.drawImage(image, 0, i * slice, sourceWidth, slice,
          -width * scale / 2, start.at, width * scale, length);
      }
      start = end;
    }
  } else if (effect === 'flag' && time > 0 && strength > 0) {
    // Keep the left edge pinned and increase the billow toward the free edge.
    const columns = Math.min(96, sourceWidth);
    const amplitude = height * 0.12 * strength * Math.min(time, 1);
    for (let column = 0; column < columns; column++) {
      const u = column / columns;
      const offset = amplitude * u * Math.sin(8 * u - 2.6 * time);
      ctx.drawImage(image, sourceWidth * u, 0, sourceWidth / columns,
        sourceHeight, width * (u - 0.5), -height / 2 + offset, width / columns, height);
    }
  } else if (effect === 'wave' && time > 0 && strength > 0) {
    // Shift complete horizontal image strips, preserving the original texture and alpha.
    const rows = Math.min(100, sourceHeight);
    const amplitude = Math.min(width, height) * 0.055 * strength * Math.min(1, time);
    for (let row = 0; row < rows; row++) {
      const fraction = row / rows;
      const left = -width / 2 + amplitude * Math.sin(fraction * Math.PI * 2 - time * 2);
      ctx.drawImage(image, 0, fraction * sourceHeight, sourceWidth,
        sourceHeight / rows, left, height * (fraction - 0.5), width, height / rows);
    }
  } else {
    if (effect === 'pointer-parallax') {
      const x = (pose.pointerTilt?.x || 0) * strength;
      const y = (pose.pointerTilt?.y || 0) * strength;
      ctx.translate(width * 0.045 * x, height * 0.045 * y);
      ctx.transform(Math.cos(x * 0.24), y * 0.028, -x * 0.028, Math.cos(y * 0.24), 0, 0);
    } else if (effect === 'soft-reveal') {
      const progress = pose.motionEnabled === false ? 1 : Math.min(1, time / 1.25);
      const remaining = (1 - progress) ** 3;
      ctx.globalAlpha = 1 - remaining * Math.min(1, strength * 2);
      ctx.translate(0, height * 0.11 * remaining * strength);
    } else if (effect === 'turntable') {
      const angle = 0.95 * strength * Math.sin(time);
      ctx.transform(Math.cos(angle), 0.13 * Math.sin(angle), 0, 1, 0, 0);
    } else if (effect === 'figure-eight') {
      ctx.translate(width * 0.1 * strength * Math.sin(time),
        height * 0.07 * strength * Math.sin(2 * time));
    } else if (effect === 'bounce') {
      const lift = Math.abs(Math.sin(1.4 * time));
      ctx.translate(0, -height * 0.17 * strength * lift);
      const stretch = 1 + strength * 0.06 * Math.sin(2.8 * time);
      ctx.scale(1 / stretch, stretch);
    } else if (effect === 'zoom') {
      const scale = 1 + 0.12 * strength * (1 - Math.cos(time));
      ctx.scale(scale, scale);
    } else if (effect === 'pendulum') {
      ctx.translate(0, -height * 0.5);
      ctx.rotate(Math.sin(time * 1.3) * 0.16 * strength);
      ctx.translate(0, height * 0.5);
    } else if (effect === 'float') {
      ctx.translate(0, Math.sin(time * 1.5) * height * 0.1 * strength);
    } else if (!effect || effect === 'drift') {
      ctx.translate(pose.x, pose.y);
      ctx.transform(pose.yaw, pose.roll, -pose.roll, Math.sqrt(1 - pose.tilt ** 2), 0, 0);
    }
    ctx.drawImage(image, -width / 2, -height / 2, width, height);
  }
  ctx.restore();
}

export function motionFamily(settings) {
  return settings.motionFamily || (fieldLabels[settings.displayStyle] ? 'field' : 'image');
}

// Apply an image motion to the assembled field, including its transparent edges.
export function moveFieldCanvas(ctx, buffer, w, h, pose, settings, time) {
  const canvas = ctx.canvas;
  if (!w || !h || !canvas.width || !canvas.height) return;
  if (buffer.width !== canvas.width) buffer.width = canvas.width;
  if (buffer.height !== canvas.height) buffer.height = canvas.height;
  const copy = buffer.getContext('2d');
  copy.clearRect(0, 0, buffer.width, buffer.height);
  copy.drawImage(canvas, 0, 0);
  ctx.clearRect(0, 0, w, h);
  drawNormalImage(ctx, buffer, w / 2, h / 2, w, h, pose, settings.normalEffect, time, settings.motion);
}

// Move textured pieces of the composed layout so its crop and frame travel with it.
// Keep one actual moving point per cell so dense fields have a readable constellation.
export function collectStar(nodes, u, v, x, y) {
  const key = Math.min(11, Math.floor(u * 12)) + 12 * Math.min(7, Math.floor(v * 8));
  if (!nodes.has(key)) nodes.set(key, {x, y});
}

export function drawStarLinks(ctx, nodes, reach) {
  if (!nodes.size || reach <= 0) return;
  const stars = Array.from(nodes.values());
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1;
  for (let i = 0; i < stars.length; i++) {
    const a = stars[i];
    for (let j = i + 1; j < stars.length; j++) {
      const b = stars[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d >= reach) continue;
      ctx.strokeStyle = 'rgba(189,230,255,' + (0.85 * (1 - d / reach)) + ')';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.fillStyle = '#e3f6ff';
    ctx.beginPath();
    ctx.arc(a.x, a.y, 1.4, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();
}

export function moveImageTiles(ctx, image, cx, cy, w, h, settings, time, collection) {
  const stars = settings.effect === 'star-link' ? new Map() : null;
  const texture = styledImage(image, settings.displayStyle);
  if (panelMotions[settings.effect]) {
    ctx.save();
    ctx.translate(cx, cy);
    drawPanels(ctx, texture, w, h, settings.effect, time, settings.motion);
    ctx.restore();
    return;
  }
  const sw = texture.naturalWidth || texture.width;
  const sh = texture.naturalHeight || texture.height;
  const cols = Math.max(1, Math.round(32 * sw / Math.max(sw, sh)));
  const rows = Math.max(1, Math.round(32 * sh / Math.max(sw, sh)));
  const tw = w / cols, th = h / rows;
  const strength = settings.motion, effect = settings.effect;
  ctx.save();
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const u = (col + 0.5) / cols, v = (row + 0.5) / rows;
      const x = (u - 0.5) * w, y = (v - 0.5) * h;
      let dx = 0, dy = 0, scale = 1, opacity = 1;
      if (effect === 'flow') {
        dx = Math.cos(v * 9 + time) * 4 * strength;
        dy = Math.sin(u * 11 + time * 1.3) * 6 * strength;
      } else if (effect === 'ripple') {
        dy = Math.sin(Math.hypot(x, y) * 0.045 - time * 2.5) * 8 * strength;
      } else if (effect === 'pulse') {
        scale += Math.sin(time * 2.4) * 0.12 * strength;
        dx = x * (scale - 1);
        dy = y * (scale - 1);
      } else if (effect === 'vortex' || effect === 'orbit') {
        const angle = effect === 'vortex'
          ? Math.sin(time + Math.hypot(x, y) * 0.018) * 0.23 * strength
          : Math.sin(time * 0.65) * 0.12 * strength;
        dx = x * (Math.cos(angle) - 1) - y * Math.sin(angle);
        dy = x * Math.sin(angle) + y * (Math.cos(angle) - 1);
      } else {
        const offsets = effect.startsWith('3d-')
          ? depthMotion(effect, u, v, time, strength, w, h)
          : particleStyle(effect, u, v, time, strength, Math.min(w, h));
        [dx, dy] = offsets;
        scale += offsets[2];
        opacity = offsets[3];
      }
      if (stars) collectStar(stars, u, v, cx + x + dx, cy + y + dy);
      if (effect === 'blast-collect') {
        const [sx, sy] = collectBlastedPiece(collection, row * cols + col, x + dx, y + dy, Math.min(w, h), strength);
        dx = sx - x;
        dy = sy - y;
      }
      ctx.globalAlpha = opacity;
      if (effect === '3d-spin-blast') {
        ctx.save();
        turnFragment(ctx, cx + x + dx, cy + y + dy, u, v, time, strength);
        ctx.drawImage(texture, col * sw / cols, row * sh / rows, sw / cols, sh / rows,
          -tw * scale / 2, -th * scale / 2, tw * scale, th * scale);
        ctx.restore();
        continue;
      }
      ctx.drawImage(texture, col * sw / cols, row * sh / rows, sw / cols, sh / rows,
        cx + x + dx - tw * scale / 2, cy + y + dy - th * scale / 2, tw * scale, th * scale);
    }
  }
  if (stars) drawStarLinks(ctx, stars, Math.max(w / 12, h / 8) * 1.85);
  ctx.restore();
}
