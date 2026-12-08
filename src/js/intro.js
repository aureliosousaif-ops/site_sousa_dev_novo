import { debounce, prefersReducedMotion } from './utils.js';

const SESSION_KEY = 'sousadev:intro:v1';

const TIMELINE = {
  brand: 7600,
  tagline: 8200,
  leaving: 9500,
  total: 10400,
};

const CAPTIONS = [
  { at: 650, until: 2250, text: '01 // O despertar' },
  { at: 2400, until: 4050, text: '02 // A criação' },
  { at: 4200, until: 5650, text: '03 // O código' },
  { at: 5800, until: 7250, text: '04 // A transformação' },
  { at: 7450, until: 9450, text: '05 // A identidade' },
];

const VW = 1600;
const VH = 900;

const CODE_COLORS = {
  kw: '#7eeaff',
  str: '#8fb8ff',
  fn: '#00d9ff',
  op: '#a8b4c7',
  punc: '#7c8ca4',
  num: '#f5f8ff',
  dim: '#5c697d',
  base: '#c8d4e6',
};

const CODE_LINES = [
  [['const', 'kw'], [' ideia ', 'base'], ['=', 'op'], [' new ', 'kw'], ['Projeto', 'fn'], ['({', 'punc']],
  [['  marca', 'base'], [':', 'punc'], [' "SousaDev"', 'str'], [',', 'punc']],
  [['  foco', 'base'], [':', 'punc'], [' ["web"', 'str'], [', ', 'punc'], ['"ia"', 'str'], ['],', 'punc']],
  [['  detalhe', 'base'], [':', 'punc'], [' true', 'kw'], [',', 'punc']],
  [['});', 'punc']],
  [['', 'base']],
  [['async function', 'kw'], [' construir', 'fn'], ['(ideia) {', 'punc']],
  [['  const', 'kw'], [' design ', 'base'], ['=', 'op'], [' await ', 'kw'], ['experiencia', 'fn'], ['(ideia);', 'punc']],
  [['  const', 'kw'], [' codigo ', 'base'], ['=', 'op'], [' await ', 'kw'], ['engenharia', 'fn'], ['(ideia);', 'punc']],
  [['  const', 'kw'], [' agente ', 'base'], ['=', 'op'], [' await ', 'kw'], ['inteligencia', 'fn'], ['(ideia);', 'punc']],
  [['', 'base']],
  [['  return', 'kw'], [' lancar', 'fn'], ['({', 'punc']],
  [['    design,', 'base']],
  [['    codigo,', 'base']],
  [['    agente,', 'base']],
  [['  });', 'punc']],
  [['}', 'punc']],
  [['', 'base']],
  [['await', 'kw'], [' construir', 'fn'], ['(ideia);', 'punc']],
  [['// transformando ideias em tecnologia', 'dim']],
  [['', 'base']],
  [['export default', 'kw'], [' futuro;', 'base']],
];

function clamp(value, min = 0, max = 1) {
  return Math.min(Math.max(value, min), max);
}

function ramp(value, from, to) {
  if (to <= from) return value >= to ? 1 : 0;
  return clamp((value - from) / (to - from));
}

function easeOutCubic(value) {
  return 1 - Math.pow(1 - value, 3);
}

function easeInOutCubic(value) {
  return value < 0.5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2;
}

function seeded(index, salt = 0) {
  const x = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function readSeen() {
  try {
    return window.sessionStorage.getItem(SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function markSeen() {
  try {
    window.sessionStorage.setItem(SESSION_KEY, '1');
  } catch {
    // sessionStorage pode estar indisponível; a intro apenas não será memorizada.
  }
}

function dataSaverEnabled() {
  const connection = navigator.connection;
  if (connection?.saveData) return true;
  if (Number(navigator.deviceMemory) > 0 && Number(navigator.deviceMemory) <= 2) return true;
  if (Number(navigator.hardwareConcurrency) > 0 && Number(navigator.hardwareConcurrency) <= 2) return true;
  return false;
}

function prefersReducedMotionNow() {
  try {
    return prefersReducedMotion();
  } catch {
    return false;
  }
}

/* ==========================================================================
   Renderer
   ========================================================================== */

function createRenderer(canvas, crestWrap, crestImage, { lowPower = false } = {}) {
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) return null;

  // Quality tiers: index 0 is the sharpest. The intro controller lowers the
  // tier when frames are slow, trading a little resolution for smoothness.
  const dprCaps = lowPower ? [1.25, 1, 0.8] : [1.75, 1.25, 1];
  const qualityScales = [1, 0.7, 0.45];
  let quality = 0;
  let qualityScale = qualityScales[quality];

  const gradientStore = new Map();
  const glowCache = new Map();
  const textWidthCache = new Map();
  let scanPattern = null;

  function gradient(key, create) {
    let value = gradientStore.get(key);
    if (!value) {
      value = create();
      gradientStore.set(key, value);
    }
    return value;
  }

  function scaledLength(length) {
    return Math.max(1, Math.round(length * qualityScale));
  }

  const maxParticles = lowPower ? 420 : 980;
  const maxStream = lowPower ? 90 : 220;

  const logoNorm = sampleLogo(crestImage, lowPower ? 300 : 460, maxParticles);
  if (!logoNorm.length) return null;

  const cyanSprite = makeGlowSprite('0, 217, 255');
  const blueSprite = makeGlowSprite('0, 107, 255');
  const iceSprite = makeGlowSprite('210, 245, 255');
  const sprites = [cyanSprite, blueSprite, iceSprite];

  const bokeh = Array.from({ length: lowPower ? 10 : 20 }, (_, index) => ({
    x: seeded(index, 1) * VW,
    y: 120 + seeded(index, 2) * 680,
    size: 24 + seeded(index, 3) * 110,
    sprite: sprites[index % 2],
    alpha: 0.03 + seeded(index, 4) * 0.09,
    phase: seeded(index, 5) * Math.PI * 2,
    speed: 0.0002 + seeded(index, 6) * 0.0005,
  }));

  const dust = Array.from({ length: lowPower ? 18 : 42 }, (_, index) => ({
    x: seeded(index, 11) * VW,
    y: 130 + seeded(index, 12) * 650,
    size: 1 + seeded(index, 13) * 2.6,
    alpha: 0.12 + seeded(index, 14) * 0.35,
    phase: seeded(index, 15) * Math.PI * 2,
    drift: 4 + seeded(index, 16) * 14,
  }));

  const stream = Array.from({ length: maxStream }, (_, index) => ({
    x: seeded(index, 21) * VW,
    y: 120 + seeded(index, 22) * 820,
    speed: 40 + seeded(index, 23) * 170,
    size: 1.4 + seeded(index, 24) * 3.4,
    alpha: 0.16 + seeded(index, 25) * 0.5,
    sprite: sprites[index % 3],
    offset: seeded(index, 26) * 260,
  }));

  let width = 0;
  let height = 0;
  let dpr = 1;
  let baseScale = 1;
  let logoRect = { left: 0, top: 0, width: 1, height: 1 };
  let logoParticles = [];

  function sampleLogo(image, sampleWidth, limit) {
    const offscreen = document.createElement('canvas');
    const w = sampleWidth;
    const h = Math.max(1, Math.round((w * image.naturalHeight) / image.naturalWidth));
    offscreen.width = w;
    offscreen.height = h;

    const brush = offscreen.getContext('2d', { willReadFrequently: true });
    if (!brush) return [];

    brush.drawImage(image, 0, 0, w, h);

    let data;
    try {
      data = brush.getImageData(0, 0, w, h).data;
    } catch {
      return [];
    }

    const points = [];
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        if (data[(y * w + x) * 4 + 3] > 118) {
          points.push({ x: x / w, y: y / h });
        }
      }
    }

    if (points.length > limit) {
      for (let index = points.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(seeded(index, 31) * (index + 1));
        [points[index], points[swap]] = [points[swap], points[index]];
      }
      points.length = limit;
    }

    return points;
  }

  function makeGlowSprite(rgb) {
    const sprite = document.createElement('canvas');
    sprite.width = 64;
    sprite.height = 64;
    const brush = sprite.getContext('2d');
    const gradient = brush.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, `rgba(${rgb}, 1)`);
    gradient.addColorStop(0.18, `rgba(${rgb}, 0.85)`);
    gradient.addColorStop(0.48, `rgba(${rgb}, 0.24)`);
    gradient.addColorStop(1, `rgba(${rgb}, 0)`);
    brush.fillStyle = gradient;
    brush.fillRect(0, 0, 64, 64);
    return sprite;
  }

  function buildLogoParticles() {
    const centerX = logoRect.left + logoRect.width / 2;
    const centerY = logoRect.top + logoRect.height / 2;
    const radius = Math.hypot(width, height) * 0.56;

    logoParticles = logoNorm.map((point, index) => {
      const targetX = logoRect.left + point.x * logoRect.width;
      const targetY = logoRect.top + point.y * logoRect.height;
      const angle = seeded(index, 41) * Math.PI * 2;
      const distance = radius * (0.55 + seeded(index, 42) * 0.75);

      return {
        targetX,
        targetY,
        startX: centerX + Math.cos(angle) * distance,
        startY: centerY + Math.sin(angle) * distance * 0.8,
        delay: seeded(index, 43) * 520,
        size: 1.3 + seeded(index, 44) * 2.6,
        alpha: 0.3 + seeded(index, 45) * 0.65,
        phase: seeded(index, 46) * Math.PI * 2,
        sprite: sprites[index % 3],
      };
    });
  }

  function resize() {
    // A canvas resize resets the 2D state; patterns are rebuilt lazily.
    scanPattern = null;
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, dprCaps[quality]);

    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    baseScale = Math.max(width / VW, height / VH);
    logoRect = crestWrap.getBoundingClientRect();
    buildLogoParticles();
  }

  function camera(zoom = 1, panX = 0, panY = 0) {
    const scale = baseScale * zoom;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.translate(width / 2 + panX, height / 2 + panY);
    context.scale(scale, scale);
    context.translate(-VW / 2, -VH / 2);
  }

  function roundRect(x, y, w, h, radius) {
    const r = Math.min(radius, w / 2, h / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.lineTo(x + w - r, y);
    context.quadraticCurveTo(x + w, y, x + w, y + r);
    context.lineTo(x + w, y + h - r);
    context.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    context.lineTo(x + r, y + h);
    context.quadraticCurveTo(x, y + h, x, y + h - r);
    context.lineTo(x, y + r);
    context.quadraticCurveTo(x, y, x + r, y);
    context.closePath();
  }

  function normalizeGlowColor(color) {
    const match = /^rgba?\(([^)]+)\)$/.exec(color.trim());
    if (!match) return color;
    const parts = match[1].split(',').map((part) => part.trim());
    if (parts.length < 4) return color;
    const alpha = Math.round(Number(parts[3]) * 20) / 20;
    return `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${alpha})`;
  }

  // Radial gradients are expensive to build every frame, so each glow is
  // rendered once into a sprite and reused. Large glows are cached at half
  // resolution: they are soft gradients, so the difference is invisible.
  function glow(x, y, radius, color) {
    const r = Math.max(1, Math.round(radius));
    const key = `${r}|${normalizeGlowColor(color)}`;
    let sprite = glowCache.get(key);

    if (!sprite) {
      if (glowCache.size > 160) glowCache.clear();
      const resolution = r > 240 ? 0.5 : 1;
      const size = Math.max(2, Math.round(r * 2 * resolution));
      sprite = document.createElement('canvas');
      sprite.width = size;
      sprite.height = size;
      const brush = sprite.getContext('2d');
      const center = size / 2;
      const gradient = brush.createRadialGradient(center, center, 0, center, center, center);
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
      brush.fillStyle = gradient;
      brush.fillRect(0, 0, size, size);
      glowCache.set(key, sprite);
    }

    context.drawImage(sprite, x - r, y - r, r * 2, r * 2);
  }

  function spriteAt(sprite, x, y, size, alpha) {
    if (alpha <= 0.003) return;
    context.globalAlpha = clamp(alpha);
    context.drawImage(sprite, x - size / 2, y - size / 2, size, size);
  }

  function paintBackdrop(top, bottom) {
    context.fillStyle = gradient(`backdrop-${top}-${bottom}`, () => {
      const backdrop = context.createLinearGradient(0, 0, 0, VH);
      backdrop.addColorStop(0, top);
      backdrop.addColorStop(0.58, bottom);
      backdrop.addColorStop(1, '#03050a');
      return backdrop;
    });
    context.fillRect(0, 0, VW, VH);
  }

  function drawBokeh(t, salt) {
    context.save();
    context.globalCompositeOperation = 'lighter';
    const count = scaledLength(bokeh.length);
    for (let index = 0; index < count; index += 1) {
      const item = bokeh[index];
      const x = item.x + Math.sin(t * item.speed + item.phase) * 16;
      const y = item.y + Math.cos(t * item.speed * 0.8 + item.phase) * 10;
      spriteAt(item.sprite, x, y, item.size * 2.1, item.alpha);
    }
    context.restore();
  }

  /* Scene 1 — developer from behind ---------------------------------------- */

  function drawFloor() {
    context.fillStyle = '#04070d';
    context.fillRect(0, 700, VW, 200);

    context.save();
    context.strokeStyle = 'rgba(74, 121, 175, 0.1)';
    context.lineWidth = 1;
    for (let index = -4; index <= 4; index += 1) {
      context.beginPath();
      context.moveTo(800 + index * 48, 690);
      context.lineTo(800 + index * 260, 900);
      context.stroke();
    }
    context.strokeStyle = 'rgba(74, 121, 175, 0.07)';
    for (let y = 720; y < 900; y += 34) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(VW, y);
      context.stroke();
    }
    context.restore();
  }

  function drawDesk() {
    const deskGradient = gradient('desk', () => {
      const value = context.createLinearGradient(0, 620, 0, 790);
      value.addColorStop(0, '#0a1220');
      value.addColorStop(0.16, '#070c15');
      value.addColorStop(1, '#04070d');
      return value;
    });

    context.beginPath();
    context.moveTo(210, 636);
    context.lineTo(1390, 636);
    context.lineTo(1510, 800);
    context.lineTo(90, 800);
    context.closePath();
    context.fillStyle = deskGradient;
    context.fill();

    context.beginPath();
    context.moveTo(210, 636);
    context.lineTo(1390, 636);
    context.strokeStyle = 'rgba(0, 217, 255, 0.16)';
    context.lineWidth = 1.4;
    context.stroke();
  }

  function drawScreenRows(x, y, w, rows, rowHeight, seed, alpha) {
    context.save();
    context.globalAlpha = alpha;
    for (let row = 0; row < rows; row += 1) {
      const width = w * (0.18 + seeded(row, seed) * 0.72);
      const offset = w * seeded(row, seed + 1) * 0.08;
      context.fillStyle =
        row % 5 === 0
          ? 'rgba(126, 234, 255, 0.78)'
          : row % 3 === 0
            ? 'rgba(0, 107, 255, 0.7)'
            : 'rgba(200, 212, 230, 0.34)';
      context.fillRect(x + offset, y + row * rowHeight, width, 2.4);
    }
    context.restore();
  }

  function drawMonitor(x, y, w, h, skew, screenInset, seed, brightness) {
    context.save();
    context.translate(x + w / 2, y + h / 2);
    context.transform(1, skew, 0, 1, 0, 0);
    context.translate(-w / 2, -h / 2);

    glow(w / 2, h / 2, w * 0.72, `rgba(0, 107, 255, ${0.14 * brightness})`);

    roundRect(0, 0, w, h, 10);
    context.fillStyle = '#05080f';
    context.fill();
    context.strokeStyle = `rgba(168, 186, 210, ${0.2 * brightness})`;
    context.lineWidth = 1.2;
    context.stroke();

    const innerX = screenInset;
    const innerY = screenInset * 0.7;
    const innerW = w - innerX * 2;
    const innerH = h - innerY * 2;

    roundRect(innerX, innerY, innerW, innerH, 4);
    context.fillStyle = gradient(`monitor-screen-${innerY}-${innerH}`, () => {
      const value = context.createLinearGradient(0, innerY, 0, innerY + innerH);
      value.addColorStop(0, '#03101d');
      value.addColorStop(1, '#020710');
      return value;
    });
    context.fill();

    context.save();
    roundRect(innerX, innerY, innerW, innerH, 4);
    context.clip();
    drawScreenRows(
      innerX + 14,
      innerY + 18,
      innerW - 28,
      Math.floor(innerH / 15),
      15,
      seed,
      brightness,
    );
    context.restore();

    roundRect(innerX, innerY, innerW, innerH, 4);
    context.strokeStyle = `rgba(0, 217, 255, ${0.22 * brightness})`;
    context.lineWidth = 1;
    context.stroke();

    context.restore();
  }

  function drawMonitors(t) {
    context.save();
    context.globalCompositeOperation = 'lighter';

    const cone = context.createLinearGradient(0, 430, 0, 700);
    cone.addColorStop(0, 'rgba(0, 107, 255, 0.15)');
    cone.addColorStop(1, 'rgba(0, 107, 255, 0)');
    context.fillStyle = cone;
    context.beginPath();
    context.moveTo(610, 430);
    context.lineTo(990, 430);
    context.lineTo(1120, 700);
    context.lineTo(480, 700);
    context.closePath();
    context.fill();

    context.restore();

    drawMonitor(268, 328, 304, 232, -0.13, 12, 3, 0.72);
    drawMonitor(1028, 328, 304, 232, 0.13, 12, 5, 0.72);
    drawMonitor(598, 292, 404, 246, 0, 14, 9, 1);

    // monitor stands
    context.fillStyle = '#05080f';
    context.fillRect(782, 538, 36, 30);
    context.beginPath();
    context.moveTo(742, 576);
    context.lineTo(858, 576);
    context.lineTo(878, 590);
    context.lineTo(722, 590);
    context.closePath();
    context.fill();
  }

  function drawDeveloper(t) {
    const glowPulse = 0.72 + Math.sin(t * 0.0014) * 0.06;

    // chair
    roundRect(686, 508, 228, 238, 34);
    context.fillStyle = '#04070c';
    context.fill();
    context.strokeStyle = `rgba(92, 128, 168, ${0.18 * glowPulse})`;
    context.lineWidth = 1.4;
    context.stroke();

    context.fillStyle = '#04070c';
    context.fillRect(788, 742, 24, 40);
    context.fillRect(724, 778, 152, 10);

    // torso
    context.beginPath();
    context.moveTo(762, 468);
    context.bezierCurveTo(724, 478, 704, 512, 690, 552);
    context.bezierCurveTo(668, 606, 662, 676, 676, 736);
    context.lineTo(924, 736);
    context.bezierCurveTo(938, 676, 932, 606, 910, 552);
    context.bezierCurveTo(896, 512, 876, 478, 838, 468);
    context.closePath();
    context.fillStyle = '#03060b';
    context.fill();

    // arms
    context.strokeStyle = '#03060b';
    context.lineWidth = 38;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(706, 540);
    context.quadraticCurveTo(664, 610, 634, 678);
    context.stroke();
    context.beginPath();
    context.moveTo(894, 540);
    context.quadraticCurveTo(936, 610, 966, 678);
    context.stroke();

    // head
    context.beginPath();
    context.ellipse(800, 430, 44, 51, 0, 0, Math.PI * 2);
    context.fillStyle = '#03060b';
    context.fill();

    context.beginPath();
    context.ellipse(800, 412, 46, 38, 0, Math.PI, Math.PI * 2);
    context.fillStyle = '#05080f';
    context.fill();

    // headset
    context.strokeStyle = '#05080f';
    context.lineWidth = 7;
    context.beginPath();
    context.arc(800, 428, 52, Math.PI * 1.08, Math.PI * 1.92);
    context.stroke();
    context.fillStyle = '#05080f';
    roundRect(742, 424, 14, 30, 6);
    context.fill();
    roundRect(844, 424, 14, 30, 6);
    context.fill();

    // rim light
    context.save();
    context.globalCompositeOperation = 'lighter';
    context.strokeStyle = 'rgba(0, 217, 255, 0.34)';
    context.lineWidth = 2;
    context.shadowColor = 'rgba(0, 217, 255, 0.55)';
    context.shadowBlur = 16;

    context.beginPath();
    context.arc(800, 430, 52, Math.PI * 0.78, Math.PI * 1.22);
    context.stroke();

    context.beginPath();
    context.moveTo(762, 470);
    context.bezierCurveTo(728, 482, 708, 516, 694, 556);
    context.stroke();

    context.beginPath();
    context.moveTo(838, 470);
    context.bezierCurveTo(872, 482, 892, 516, 906, 556);
    context.stroke();

    context.strokeStyle = 'rgba(0, 107, 255, 0.4)';
    context.beginPath();
    context.moveTo(706, 540);
    context.quadraticCurveTo(664, 610, 634, 678);
    context.stroke();
    context.restore();

    // keyboard silhouette
    context.fillStyle = '#05080f';
    context.beginPath();
    context.moveTo(628, 660);
    context.lineTo(972, 660);
    context.lineTo(1002, 694);
    context.lineTo(598, 694);
    context.closePath();
    context.fill();

    context.globalCompositeOperation = 'lighter';
    glow(800, 690, 190, `rgba(0, 217, 255, ${0.08 * glowPulse})`);
    context.globalCompositeOperation = 'source-over';
  }

  function drawDust(t) {
    context.save();
    context.globalCompositeOperation = 'lighter';
    const count = scaledLength(dust.length);
    for (let index = 0; index < count; index += 1) {
      const item = dust[index];
      const x = item.x + Math.sin(t * 0.0004 + item.phase) * item.drift;
      const y = item.y - ((t * 0.012 + index * 9) % 70);
      context.globalAlpha = item.alpha * (0.6 + 0.4 * Math.sin(t * 0.001 + item.phase));
      context.fillStyle = index % 3 === 0 ? '#7eeaff' : '#5b9dff';
      context.beginPath();
      context.arc(x, y, item.size, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  /* Scene 2 — hands typing ------------------------------------------------ */

  function drawKeyboard(t) {
    context.fillStyle = gradient('kb-room', () => {
      const room = context.createLinearGradient(0, 0, 0, VH);
      room.addColorStop(0, '#04070d');
      room.addColorStop(0.5, '#050c17');
      room.addColorStop(1, '#020409');
      return room;
    });
    context.fillRect(0, 0, VW, VH);

    // luz difusa da tela fora de foco
    glow(800, 150, 780, 'rgba(0, 107, 255, 0.2)');
    glow(800, 60, 460, 'rgba(0, 217, 255, 0.11)');

    context.save();
    context.globalAlpha = 0.18;
    for (let row = 0; row < 11; row += 1) {
      const w = 210 + seeded(row, 71) * 540;
      context.fillStyle = row % 3 === 0 ? 'rgba(126, 234, 255, 0.55)' : 'rgba(92, 150, 255, 0.42)';
      context.fillRect(800 - w / 2 + (seeded(row, 72) - 0.5) * 140, 66 + row * 25, w, 3);
    }
    context.restore();

    // superfície da mesa
    context.fillStyle = gradient('kb-desk', () => {
      const desk = context.createLinearGradient(0, 390, 0, VH);
      desk.addColorStop(0, '#07111d');
      desk.addColorStop(0.35, '#050b14');
      desk.addColorStop(1, '#020409');
      return desk;
    });
    context.fillRect(0, 390, VW, VH - 390);

    glow(800, 760, 620, 'rgba(0, 217, 255, 0.07)');

    // corpo do teclado
    roundRect(330, 452, 940, 560, 38);
    context.fillStyle = gradient('kb-body', () => {
      const body = context.createLinearGradient(0, 452, 0, 980);
      body.addColorStop(0, '#0b1626');
      body.addColorStop(0.5, '#070f1b');
      body.addColorStop(1, '#03070d');
      return body;
    });
    context.fill();
    context.strokeStyle = 'rgba(0, 217, 255, 0.24)';
    context.lineWidth = 1.6;
    context.stroke();

    roundRect(352, 474, 896, 520, 28);
    context.strokeStyle = 'rgba(210, 229, 255, 0.06)';
    context.lineWidth = 1;
    context.stroke();

    // teclas
    const cols = 14;
    const rows = 6;
    const startX = 388;
    const startY = 502;
    const cellW = 824 / cols;
    const cellH = 60;

    for (let row = 0; row < rows; row += 1) {
      context.fillStyle = gradient(`kb-row-${row}`, () => {
        const rowGlow = context.createLinearGradient(startX, 0, startX + 824, 0);
        rowGlow.addColorStop(0, 'rgba(0, 107, 255, 0)');
        rowGlow.addColorStop(0.2, 'rgba(0, 217, 255, 0.12)');
        rowGlow.addColorStop(0.8, 'rgba(0, 217, 255, 0.12)');
        rowGlow.addColorStop(1, 'rgba(0, 107, 255, 0)');
        return rowGlow;
      });
      context.fillRect(startX, startY + row * cellH + 49, 824, 2);

      const rowY = startY + row * cellH;
      const keycap = gradient(`kb-key-${row}`, () => {
        const cap = context.createLinearGradient(0, rowY, 0, rowY + 47);
        cap.addColorStop(0, '#142440');
        cap.addColorStop(0.45, '#0d1a2e');
        cap.addColorStop(1, '#091322');
        return cap;
      });

      for (let col = 0; col < cols; col += 1) {
        const phase = (row * cols + col) * 0.63;
        const press = Math.max(0, Math.sin(t * 0.0045 + phase)) * 2.2;
        const x = startX + col * cellW + 3.5;
        const y = startY + row * cellH;
        const w = cellW - 7;
        const h = 47;

        roundRect(x, y + press, w, h, 8);
        context.fillStyle = keycap;
        context.fill();

        context.fillStyle = 'rgba(180, 215, 255, 0.06)';
        context.fillRect(x + 4, y + 2 + press, w - 8, 2);
      }
    }

    // brilho de reflexo sobre o teclado
    context.fillStyle = gradient('kb-sheen', () => {
      const sheen = context.createLinearGradient(240, 460, 1180, 900);
      sheen.addColorStop(0, 'rgba(210, 240, 255, 0.05)');
      sheen.addColorStop(0.42, 'rgba(210, 240, 255, 0.012)');
      sheen.addColorStop(1, 'rgba(0, 217, 255, 0)');
      return sheen;
    });
    roundRect(330, 452, 940, 560, 38);
    context.fill();
  }

  function drawHand(baseX, baseY, direction, t) {
    context.save();
    context.translate(baseX, baseY + Math.sin(t * 0.003 + (direction > 0 ? 1.2 : 0)) * 1.6);
    context.scale(direction, 1);

    const pressPhase = direction > 0 ? 1.9 : 0;
    const fingers = [
      { x: -40, len: 88, bend: -10, w: 24 },
      { x: -13, len: 104, bend: -2, w: 26 },
      { x: 15, len: 96, bend: 7, w: 25 },
      { x: 41, len: 76, bend: 15, w: 21 },
    ];

    // antebraço saindo do enquadramento
    const arm = gradient('hand-arm', () => {
      const value = context.createLinearGradient(0, 30, 0, 340);
      value.addColorStop(0, '#0d1a2c');
      value.addColorStop(0.5, '#081120');
      value.addColorStop(1, '#03060b');
      return value;
    });
    context.beginPath();
    context.moveTo(-62, 40);
    context.bezierCurveTo(-80, 140, -58, 240, -44, 350);
    context.lineTo(52, 350);
    context.bezierCurveTo(72, 230, 80, 130, 58, 40);
    context.closePath();
    context.fillStyle = arm;
    context.fill();

    context.strokeStyle = 'rgba(0, 217, 255, 0.1)';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(-64, 60);
    context.bezierCurveTo(-82, 150, -62, 250, -48, 340);
    context.stroke();

    // sombra sob a mão
    context.fillStyle = gradient('hand-shadow', () => {
      const shadow = context.createRadialGradient(0, 40, 20, 0, 40, 200);
      shadow.addColorStop(0, 'rgba(0, 0, 0, 0.5)');
      shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      return shadow;
    });
    context.fillRect(-210, -170, 420, 460);

    // dedos
    fingers.forEach((finger, index) => {
      const press = Math.max(0, Math.sin(t * 0.0072 + index * 1.35 + pressPhase));
      const tipX = finger.x + finger.bend * 1.5;
      const tipY = -finger.len + press * 7;
      const midX = finger.x + finger.bend * 0.55;
      const midY = -finger.len * 0.52;

      const skin = gradient(`hand-skin-${index}`, () => {
        const value = context.createLinearGradient(0, -finger.len - 10, 0, 20);
        value.addColorStop(0, '#152743');
        value.addColorStop(0.55, '#0c1728');
        value.addColorStop(1, '#060c16');
        return value;
      });

      context.strokeStyle = skin;
      context.lineCap = 'round';
      context.lineWidth = finger.w;
      context.beginPath();
      context.moveTo(finger.x, -8);
      context.quadraticCurveTo(midX, midY, tipX, tipY);
      context.stroke();

      context.fillStyle = '#0e1c30';
      context.beginPath();
      context.arc(midX, midY + finger.len * 0.16, finger.w * 0.48, 0, Math.PI * 2);
      context.fill();

      context.strokeStyle = 'rgba(126, 234, 255, 0.13)';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(finger.x - finger.w * 0.34, -12);
      context.quadraticCurveTo(midX - finger.w * 0.34, midY, tipX - finger.w * 0.3, tipY + 5);
      context.stroke();

      context.fillStyle = 'rgba(150, 200, 240, 0.16)';
      context.beginPath();
      context.arc(tipX, tipY + 2, finger.w * 0.32, 0, Math.PI * 2);
      context.fill();

      if (press > 0.5) {
        context.save();
        context.globalCompositeOperation = 'lighter';
        glow(tipX, tipY - 2, 30, `rgba(0, 217, 255, ${0.28 * press})`);
        context.restore();
      }
    });

    // polegar apontando para o centro do teclado
    const thumbPress = Math.max(0, Math.sin(t * 0.006 + pressPhase + 0.8));
    context.strokeStyle = '#0a1524';
    context.lineCap = 'round';
    context.lineWidth = 30;
    context.beginPath();
    context.moveTo(-48, 26);
    context.quadraticCurveTo(-88, 0, -80, -58 + thumbPress * 5);
    context.stroke();
    context.strokeStyle = 'rgba(126, 234, 255, 0.1)';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(-60, 22);
    context.quadraticCurveTo(-96, -4, -90, -54 + thumbPress * 5);
    context.stroke();

    // palma
    const palm = gradient('hand-palm', () => {
      const value = context.createLinearGradient(0, -42, 0, 90);
      value.addColorStop(0, '#152743');
      value.addColorStop(0.5, '#0d1929');
      value.addColorStop(1, '#060c16');
      return value;
    });
    context.beginPath();
    context.moveTo(-64, -8);
    context.bezierCurveTo(-70, 20, -60, 56, -36, 74);
    context.bezierCurveTo(-10, 90, 20, 90, 44, 74);
    context.bezierCurveTo(68, 56, 74, 20, 64, -8);
    context.bezierCurveTo(48, -34, 26, -40, 2, -38);
    context.bezierCurveTo(-24, -36, -50, -30, -64, -8);
    context.closePath();
    context.fillStyle = palm;
    context.fill();
    context.strokeStyle = 'rgba(180, 214, 255, 0.1)';
    context.lineWidth = 1.2;
    context.stroke();

    // nós dos dedos
    fingers.forEach((finger) => {
      context.fillStyle = 'rgba(134, 178, 226, 0.12)';
      context.beginPath();
      context.arc(finger.x, -30, finger.w * 0.34, 0, Math.PI * 2);
      context.fill();
    });

    context.strokeStyle = 'rgba(0, 217, 255, 0.16)';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(-64, -6);
    context.bezierCurveTo(-74, 22, -64, 58, -38, 76);
    context.stroke();

    context.restore();
  }

  function drawHands(t) {
    context.save();
    context.globalCompositeOperation = 'source-over';

    context.fillStyle = gradient('hands-shadow', () => {
      const shadow = context.createRadialGradient(800, 800, 60, 800, 800, 470);
      shadow.addColorStop(0, 'rgba(0, 0, 0, 0.5)');
      shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      return shadow;
    });
    context.fillRect(300, 480, 1000, 420);

    drawHand(590, 752, -1, t);
    drawHand(1010, 752, 1, t);
    context.restore();
  }

  /* Scene 3 — code on screen ----------------------------------------------- */

  function textWidth(font, text) {
    let widths = textWidthCache.get(font);
    if (!widths) {
      widths = new Map();
      textWidthCache.set(font, widths);
    }
    let width = widths.get(text);
    if (width === undefined) {
      width = context.measureText(text).width;
      widths.set(text, width);
    }
    return width;
  }

  function drawCodeText(x, y, line, font) {
    context.font = font;
    let cursor = x;
    for (const [text, token] of line) {
      context.fillStyle = CODE_COLORS[token] || CODE_COLORS.base;
      context.fillText(text, cursor, y);
      cursor += textWidth(font, text);
    }
  }

  function drawCodeScreen(t, opacity = 1) {
    context.save();
    context.globalAlpha = opacity;

    context.save();
    context.globalCompositeOperation = 'lighter';
    glow(800, 440, 660, 'rgba(0, 107, 255, 0.18)');
    context.restore();

    roundRect(92, 62, 1416, 776, 26);
    context.fillStyle = '#03070d';
    context.fill();
    context.strokeStyle = 'rgba(190, 208, 232, 0.2)';
    context.lineWidth = 2;
    context.stroke();

    roundRect(126, 96, 1348, 708, 8);
    context.fillStyle = gradient('code-screen', () => {
      const screen = context.createLinearGradient(0, 96, 0, 804);
      screen.addColorStop(0, '#040d18');
      screen.addColorStop(0.5, '#030911');
      screen.addColorStop(1, '#02060d');
      return screen;
    });
    context.fill();

    context.save();
    roundRect(126, 96, 1348, 708, 8);
    context.clip();

    const lineHeight = 42;
    const font = '500 25px "Cascadia Code", "SFMono-Regular", Consolas, monospace';
    const scroll = (t * 0.028) % lineHeight;
    const top = 152 - scroll;

    for (let index = 0; index < 22; index += 1) {
      const line = CODE_LINES[index % CODE_LINES.length];
      const y = top + index * lineHeight;
      if (y < 96 || y > 812) continue;

      context.font = font;
      context.fillStyle = 'rgba(88, 108, 138, 0.5)';
      context.textAlign = 'right';
      context.fillText(String(index + 1).padStart(2, '0'), 176, y);
      context.textAlign = 'left';

      drawCodeText(206, y, line, font);
    }

    // cursor
    const cursorY = 152 - scroll + 19 * lineHeight;
    if (cursorY > 120 && cursorY < 790 && Math.sin(t * 0.006) > -0.2) {
      context.fillStyle = 'rgba(0, 217, 255, 0.75)';
      context.fillRect(214, cursorY - 22, 13, 28);
    }

    // scanlines + glass reflection
    if (!scanPattern) {
      const tile = document.createElement('canvas');
      tile.width = 1;
      tile.height = 4;
      const brush = tile.getContext('2d');
      brush.fillStyle = 'rgba(0, 0, 0, 0.16)';
      brush.fillRect(0, 0, 1, 1);
      scanPattern = context.createPattern(tile, 'repeat');
    }
    context.fillStyle = scanPattern;
    context.fillRect(126, 96, 1348, 708);

    context.fillStyle = gradient('code-reflection', () => {
      const reflection = context.createLinearGradient(126, 96, 900, 804);
      reflection.addColorStop(0, 'rgba(255, 255, 255, 0.045)');
      reflection.addColorStop(0.35, 'rgba(255, 255, 255, 0.012)');
      reflection.addColorStop(1, 'rgba(255, 255, 255, 0)');
      return reflection;
    });
    context.fillRect(126, 96, 1348, 708);

    context.restore();

    roundRect(126, 96, 1348, 708, 8);
    context.strokeStyle = 'rgba(0, 217, 255, 0.28)';
    context.lineWidth = 1.4;
    context.stroke();

    context.restore();
  }

  /* Scene 4 — code dissolving into particles ------------------------------- */

  function drawStream(t, progress) {
    context.save();
    context.globalCompositeOperation = 'lighter';

    const count = scaledLength(stream.length);
    for (let index = 0; index < count; index += 1) {
      const item = stream[index];
      const cycle = 2200;
      const local = ((t + item.offset) % cycle) / cycle;
      const x = item.x + Math.sin(local * Math.PI * 2 + index) * 90;
      const y = 900 - local * 980;
      const alpha = Math.sin(local * Math.PI) * item.alpha * (0.4 + progress * 0.6);
      spriteAt(item.sprite, x, y, item.size * 7, alpha);
    }

    context.restore();
  }

  function drawLiftedCode(progress) {
    const eased = easeInOutCubic(progress);
    context.save();
    context.globalCompositeOperation = 'lighter';

    for (let index = 0; index < 9; index += 1) {
      const y = 250 + index * 58 - eased * (150 + index * 32);
      const alpha = (1 - eased) * 0.55;
      if (alpha <= 0) continue;

      context.strokeStyle = index % 3 === 0 ? `rgba(0, 217, 255, ${alpha})` : `rgba(80, 150, 255, ${alpha * 0.8})`;
      context.lineWidth = 2.2;
      context.shadowColor = 'rgba(0, 217, 255, 0.55)';
      context.shadowBlur = 16;

      const start = 220 + seeded(index, 61) * 140 + eased * seeded(index, 62) * 60;
      const end = 1220 + seeded(index, 63) * 120 - eased * seeded(index, 64) * 120;

      context.beginPath();
      context.moveTo(start, y);
      const segments = 5;
      for (let segment = 1; segment <= segments; segment += 1) {
        const x = start + ((end - start) * segment) / segments;
        const offset = Math.sin(segment * 1.7 + index + eased * 7) * eased * 26;
        context.lineTo(x, y + offset);
      }
      context.stroke();
    }

    context.restore();
  }

  function drawFormation(t) {
    const appear = ramp(t, 6200, 6900);
    if (appear <= 0) return;

    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';

    const centerX = logoRect.left + logoRect.width / 2;
    const centerY = logoRect.top + logoRect.height / 2;
    const fade = 1 - ramp(t, 8800, 9800);

    context.save();
    context.globalCompositeOperation = 'lighter';

    // soft core behind the mark
    const coreRadius = Math.max(logoRect.width * 0.5, 90) * (0.55 + appear * 0.45);
    const core = context.createRadialGradient(centerX, centerY, 0, centerX, centerY, coreRadius);
    core.addColorStop(0, `rgba(170, 240, 255, ${0.16 * appear * fade})`);
    core.addColorStop(0.45, `rgba(0, 107, 255, ${0.12 * appear * fade})`);
    core.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = core;
    context.fillRect(centerX - coreRadius, centerY - coreRadius, coreRadius * 2, coreRadius * 2);

    // rotating containment rings
    context.strokeStyle = `rgba(0, 217, 255, ${0.14 * appear * fade})`;
    context.lineWidth = 1;
    for (let ring = 0; ring < 2; ring += 1) {
      const radius = logoRect.width * (0.55 + ring * 0.1);
      const rotation = t * 0.00018 * (ring % 2 === 0 ? 1 : -1);
      context.beginPath();
      context.arc(centerX, centerY, radius, rotation, rotation + Math.PI * 1.35);
      context.stroke();
    }

    if (fade > 0) {
      // Keep at least 60% of the mark's particles so the logo stays readable.
      const count = Math.max(Math.round(logoParticles.length * 0.6), scaledLength(logoParticles.length));
      for (let index = 0; index < count; index += 1) {
        const particle = logoParticles[index];
        const local = clamp((t - (6250 + particle.delay)) / 1250);
        if (local <= 0) continue;

        const eased = easeOutCubic(local);
        const wobble = (1 - eased) * 22;
        const x =
          particle.startX +
          (particle.targetX - particle.startX) * eased +
          Math.sin(local * Math.PI * 2 + particle.phase) * wobble;
        const y =
          particle.startY +
          (particle.targetY - particle.startY) * eased +
          Math.cos(local * Math.PI * 2 + particle.phase) * wobble;

        const alpha = particle.alpha * fade * (0.25 + eased * 0.75);
        const size = particle.size * (1 + (1 - eased) * 2) * 7;
        spriteAt(particle.sprite, x, y, size, alpha);
      }
    }

    context.restore();
  }

  /* Scenes ----------------------------------------------------------------- */

  function drawSceneOne(t) {
    const progress = clamp(t / 2300);
    camera(1.015 + easeOutCubic(progress) * 0.065, 0, -6 * progress);

    paintBackdrop('#04060b', '#071325');
    glow(800, 420, 620, 'rgba(0, 107, 255, 0.13)');
    drawFloor();
    drawBokeh(t, 1);
    drawDesk();
    drawMonitors(t);
    drawDeveloper(t);
    drawDust(t);
  }

  function drawSceneTwo(t) {
    const progress = clamp((t - 1900) / 2200);
    camera(1.055 + progress * 0.05, 0, progress * 10);

    paintBackdrop('#04070d', '#081426');
    drawBokeh(t, 2);
    drawKeyboard(t);

    context.save();
    context.globalCompositeOperation = 'lighter';
    glow(800, 560, 460, 'rgba(0, 217, 255, 0.05)');
    context.restore();

    drawHands(t);
  }

  function drawSceneThree(t) {
    const progress = clamp((t - 3900) / 2200);
    camera(1.02 + easeOutCubic(progress) * 0.055, 0, -2);

    paintBackdrop('#03060c', '#061120');
    drawBokeh(t, 3);
    drawCodeScreen(t);
  }

  function drawSceneFour(t) {
    const progress = clamp((t - 5500) / 2100);
    camera(1.01 + progress * 0.03);

    paintBackdrop('#03050a', '#061222');
    glow(800, 440, 660, `rgba(0, 107, 255, ${0.12 + progress * 0.16})`);

    drawCodeScreen(t, Math.max(0, 0.7 - progress * 0.7));
    drawLiftedCode(progress);
    drawStream(t, progress);

    // light sweep
    const sweepY = -160 + progress * 1240;
    const sweep = context.createLinearGradient(0, sweepY - 90, 0, sweepY + 90);
    sweep.addColorStop(0, 'rgba(0, 217, 255, 0)');
    sweep.addColorStop(0.5, `rgba(180, 246, 255, ${0.22 * Math.sin(progress * Math.PI)})`);
    sweep.addColorStop(1, 'rgba(0, 217, 255, 0)');
    context.fillStyle = sweep;
    context.fillRect(0, sweepY - 90, VW, 180);

    // bright core builds as the code becomes energy
    const core = Math.pow(progress, 3);
    if (core > 0) {
      context.save();
      context.globalCompositeOperation = 'lighter';
      glow(800, 440, 340, `rgba(126, 234, 255, ${0.34 * core})`);
      glow(800, 440, 130, `rgba(240, 252, 255, ${0.65 * core})`);
      context.restore();
    }
  }

  function render(t) {
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
    context.fillStyle = '#05070d';
    context.fillRect(0, 0, width, height);

    if (t < 2500) drawSceneOne(t);

    if (t >= 1900 && t < 4450) {
      context.save();
      context.globalAlpha = ramp(t, 1900, 2350);
      drawSceneTwo(t);
      context.restore();
    }

    if (t >= 3900 && t < 6050) {
      context.save();
      context.globalAlpha = ramp(t, 3900, 4350);
      drawSceneThree(t);
      context.restore();
    }

    if (t >= 5500) {
      context.save();
      context.globalAlpha = ramp(t, 5500, 5950);
      drawSceneFour(t);
      context.restore();
    }

    drawFormation(t);
  }

  function setQuality(level) {
    const next = Math.min(Math.max(level, 0), dprCaps.length - 1);
    if (next === quality) return;
    quality = next;
    qualityScale = qualityScales[quality];
    resize();
  }

  function getQuality() {
    return quality;
  }

  resize();

  return {
    render,
    resize,
    setQuality,
    getQuality,
  };
}

/* ==========================================================================
   Intro controller
   ========================================================================== */

export function initIntro() {
  const intro = document.getElementById('intro');
  const root = document.documentElement;
  if (!intro) return false;

  const params = new URLSearchParams(window.location.search);
  const force = params.get('intro');

  if (force === '0') {
    intro.hidden = true;
    root.classList.remove('intro-pending');
    return false;
  }

  const shouldPlay =
    force === '1'
      ? true
      : !readSeen() && root.classList.contains('intro-pending') && !prefersReducedMotionNow();

  if (!shouldPlay || prefersReducedMotionNow() || dataSaverEnabled()) {
    intro.hidden = true;
    root.classList.remove('intro-pending');
    return false;
  }

  markSeen();
  window.__sousadevIntroBooted = true;
  intro.hidden = false;
  root.classList.add('intro-pending');

  const canvas = intro.querySelector('#intro-canvas');
  const crestWrap = intro.querySelector('#intro-crest');
  const crestImage = intro.querySelector('.intro__crest');
  const skipButton = intro.querySelector('#intro-skip');
  const loader = intro.querySelector('#intro-loader');
  const caption = intro.querySelector('#intro-caption');
  const timeLabel = intro.querySelector('#intro-time');
  const progressBar = intro.querySelector('#intro-progress');
  const status = intro.querySelector('#intro-status');

  const lowPower =
    (Number(navigator.hardwareConcurrency) > 0 && Number(navigator.hardwareConcurrency) <= 4) ||
    (Number(navigator.deviceMemory) > 0 && Number(navigator.deviceMemory) <= 4);

  const inertTargets = [
    document.querySelector('[data-header]'),
    document.getElementById('conteudo'),
    document.getElementById('rodape'),
  ].filter(Boolean);

  inertTargets.forEach((element) => {
    element.inert = true;
  });

  let renderer = null;
  let animationFrame = 0;
  let startTime = 0;
  let finished = false;
  let tornDown = false;
  let leaving = false;
  let flashPlayed = false;
  let brandShown = false;
  let taglineShown = false;
  let captionText = '';
  let pausedAt = 0;
  let completedTimers = [];
  let statusTimer = 0;

  const skipLink = document.querySelector('.skip-link');

  function later(callback, delay) {
    const timer = window.setTimeout(callback, delay);
    completedTimers.push(timer);
    return timer;
  }

  function setCaption(text) {
    if (!caption || text === captionText) return;
    captionText = text;
    if (!text) {
      caption.classList.remove('is-visible');
      return;
    }
    caption.textContent = text;
    caption.classList.add('is-visible');
  }

  function updateHud(t) {
    if (progressBar) {
      progressBar.style.setProperty('--intro-progress', String(clamp(t / TIMELINE.leaving)));
    }

    if (timeLabel) {
      const seconds = Math.min(59, Math.floor(t / 1000));
      timeLabel.textContent = `00:${String(seconds).padStart(2, '0')}`;
    }

    const activeCaption = CAPTIONS.find((item) => t >= item.at && t < item.until);
    setCaption(activeCaption ? activeCaption.text : '');

    if (t >= 6800 && !flashPlayed) {
      flashPlayed = true;
      intro.classList.add('is-flash');
    }

    if (t >= TIMELINE.brand && !brandShown) {
      brandShown = true;
      intro.classList.add('is-brand');
    }

    if (t >= TIMELINE.tagline && !taglineShown) {
      taglineShown = true;
      intro.classList.add('is-tagline');
    }

    if (t >= TIMELINE.leaving && !leaving) {
      leaving = true;
      intro.classList.add('is-leaving');
    }
  }

  let lastRenderAt = 0;
  let frameInterval = 1000 / 62;
  let costTotal = 0;
  let costSamples = 0;

  function adaptQuality(cost) {
    costTotal += cost;
    costSamples += 1;
    if (costSamples < 45) return;

    const average = costTotal / costSamples;
    costTotal = 0;
    costSamples = 0;

    if (average <= 20) return;

    const current = renderer.getQuality();
    if (current < 2) {
      renderer.setQuality(current + 1);
    } else if (frameInterval > 1000 / 34) {
      frameInterval = 1000 / 32;
    }
  }

  function frame(now) {
    if (finished) return;

    if (pausedAt) {
      startTime += now - pausedAt;
      pausedAt = 0;
      lastRenderAt = 0;
    }

    // Cap the render rate: on 120 Hz screens the cinematic only needs ~60 fps.
    if (lastRenderAt && now - lastRenderAt < frameInterval - 1.5) {
      animationFrame = window.requestAnimationFrame(frame);
      return;
    }
    lastRenderAt = now;

    const elapsed = now - startTime;
    const before = performance.now();
    renderer.render(elapsed);
    adaptQuality(performance.now() - before);
    updateHud(elapsed);

    if (elapsed >= TIMELINE.total) {
      teardown();
      return;
    }

    animationFrame = window.requestAnimationFrame(frame);
  }

  function teardown() {
    if (tornDown) return;
    tornDown = true;
    finished = true;

    window.cancelAnimationFrame(animationFrame);
    completedTimers.forEach((timer) => window.clearTimeout(timer));
    window.clearTimeout(statusTimer);
    completedTimers = [];

    if (intro.contains(document.activeElement)) {
      document.activeElement.blur();
    }

    intro.hidden = true;
    intro.remove();
    root.classList.remove('intro-pending');

    inertTargets.forEach((element) => {
      element.inert = false;
    });

    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    skipLink?.removeEventListener('click', onSkipLink, true);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);

    document.dispatchEvent(new CustomEvent('sousadev:intro-complete'));
  }

  function finish({ fast = false } = {}) {
    if (finished) return;
    finished = true;
    window.cancelAnimationFrame(animationFrame);

    intro.classList.add('is-leaving');
    later(teardown, fast ? 520 : 900);

    if (status) status.textContent = 'Introdução encerrada. Portfólio disponível.';
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      finish({ fast: true });
    }
  }

  function onSkipLink() {
    finish({ fast: true });
  }

  function onVisibilityChange() {
    if (document.hidden) {
      pausedAt = performance.now();
      window.cancelAnimationFrame(animationFrame);
      return;
    }

    if (pausedAt) {
      startTime += performance.now() - pausedAt;
      pausedAt = 0;
      lastRenderAt = 0;
      if (!finished && renderer) animationFrame = window.requestAnimationFrame(frame);
    }
  }

  skipButton?.addEventListener('click', () => finish({ fast: true }));
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('visibilitychange', onVisibilityChange);
  skipLink?.addEventListener('click', onSkipLink, true);

  statusTimer = window.setTimeout(() => {
    if (status && !finished) {
      status.textContent =
        'Abertura cinematográfica em reprodução. Use o botão Pular intro ou a tecla Esc para acessar o portfólio.';
    }
  }, 900);

  function fail() {
    if (finished) return;
    finish({ fast: true });
  }

  const crestReady = new Promise((resolve) => {
    if (!crestImage) {
      resolve(false);
      return;
    }

    if (crestImage.complete && crestImage.naturalWidth > 0) {
      resolve(true);
      return;
    }

    crestImage.addEventListener('load', () => resolve(true), { once: true });
    crestImage.addEventListener('error', () => resolve(false), { once: true });
    later(() => resolve(crestImage.complete && crestImage.naturalWidth > 0), 1200);
  });

  crestReady
    .then((ready) => {
      if (finished) return;
      if (!ready) {
        fail();
        return;
      }

      renderer = createRenderer(canvas, crestWrap, crestImage, { lowPower });
      if (!renderer) {
        fail();
        return;
      }

      startTime = performance.now();
      intro.classList.add('is-ready');

      if (loader) loader.hidden = false;
      animationFrame = window.requestAnimationFrame(frame);

      // safety net: never let the intro hold the portfolio hostage
      later(() => {
        if (!finished) teardown();
      }, TIMELINE.total + 1600);
    })
    .catch(fail);

  const onResize = debounce(() => renderer?.resize(), 160);
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('orientationchange', onResize, { passive: true });

  return true;
}
