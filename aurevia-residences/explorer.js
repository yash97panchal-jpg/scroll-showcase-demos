import * as T from './assets/three.module.min.js';

let canvas = document.querySelector('#scene');
const side = document.querySelector('#side');
const crumb = document.querySelector('#crumb');
const todSlider = document.querySelector('#tod-slider');
const todLabel = document.querySelector('#tod-label');
const todIcon = document.querySelector('#tod-icon');

const TOTAL_FLOORS = 12;
let floor = 0, unit = '', mode = 'building';
let interiorView = 'cutaway'; // 'cutaway' | 'walk'
let interiorStyle = 'terracotta'; // 'terracotta' | 'sand' | 'charcoal'
let tod = Number(todSlider?.value ?? 68) / 100; // 0 morning -> 0.35 midday -> 0.68 golden hour -> 1.0 night

let renderer, scene, root, camera, envRT = null;
let sunLight, hemiLight, rimLight, lobbyPt, loungePt, indoorPt1, indoorPt2, skyMesh = null;
let pickable = [], floorGroups = new Map(), hoveredFloor = 0;
let yaw = 0.06, pitch = 0.08, dist = 64;
let target = new T.Vector3(0, 19.0, 0), goal = new T.Vector3(0, 19.0, 0), goalDist = 64;
let walkPos = new T.Vector3(-1.75, 1.52, 0.55), walkGoal = new T.Vector3(-1.75, 1.52, 0.55), walkYaw = 2.58, walkPitch = -0.05;
let walkMarker = null, floorPlaneMesh = null;
let keysPressed = new Set();
let drag = false, moved = false, px = 0, py = 0, topView = false, autoTour = false;
let yawVel = 0, pitchVel = 0;
let waterRings = [], ceilingFans = [];
const gfxOpts = { alphaTrees: true, stoneTex: true, normalMaps: true, fogScale: 1.0, exposure: 1.24 };

const ray = new T.Raycaster();
const pointer = new T.Vector2();
let viewerVisible = true, lastRenderKey = '', dirty = true;

if ('IntersectionObserver' in window) {
  new IntersectionObserver(entries => {
    viewerVisible = entries[0].isIntersecting;
    if (viewerVisible) dirty = true;
  }, { threshold: 0 }).observe(document.querySelector('.canvaswrap'));
}

const startQuery = new URLSearchParams(location.search);
const initialFloor = Number(startQuery.get('floor'));
const initialUnit = startQuery.get('unit');

// ---------- Curated Interior Themes (inspired by Reel detailing) ----------
const STYLE_PRESETS = {
  terracotta: {
    name: 'Terracotta',
    dot: '#b85a36',
    wall: 0xf4f0e6,
    wood: 0x5c3a24,
    cabinet: 0xd9cdb8,
    accent: 0xb85a36,
    accent2: 0xcf7a53,
    soffit: 0x7b8963, // sage-olive tray accent
    sofa: 0xf0ece2,
    rug: 0xdfd5c4,
    metal: 0x1e2022,
    brass: 0xcfa465
  },
  sand: {
    name: 'Quiet Sand',
    dot: '#c6ad8a',
    wall: 0xf6f3ec,
    wood: 0x9f7f59,
    cabinet: 0xe6dfd2,
    accent: 0xa68964,
    accent2: 0xc9b496,
    soffit: 0xd9cdb8,
    sofa: 0xf2ede3,
    rug: 0xe5ddd0,
    metal: 0x3b352e,
    brass: 0xc8a472
  },
  charcoal: {
    name: 'Charcoal',
    dot: '#363b40',
    wall: 0xeceae4,
    wood: 0x3e3229,
    cabinet: 0x454a4f,
    accent: 0x373c42,
    accent2: 0x6f767d,
    soffit: 0x4a5054,
    sofa: 0xdad7d0,
    rug: 0xbec0c2,
    metal: 0x181a1c,
    brass: 0xd4aa6e
  }
};

// ---------- Procedural PBR Textures & Materials ----------
const colors = {
  bronze: 0x7c5a37,
  bronzeLight: 0xb68d5d,
  bronzeDark: 0x312418,
  stone: 0xd8cfc1,
  stoneDark: 0x45413a,
  asphalt: 0x383a38,
  white: 0xf1ece3,
  wood: 0x8f6642,
  dark: 0x22201c,
  green: 0x3e5c34
};

const mats = {};
function mat(c, rough = 0.65, metal = 0, opts = {}) {
  const k = JSON.stringify([c, rough, metal, opts.emissive || 0, opts.emissiveIntensity || 0, opts.opacity ?? 1, opts.transparent || false, opts.side || 0]);
  if (mats[k]) return mats[k];
  mats[k] = new T.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal, ...opts });
  return mats[k];
}

function makeWoodTex(base = '#9e754c', dark = '#6f4f32') {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 512;
  const c = cv.getContext('2d');
  c.fillStyle = base;
  c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16; i++) {
    const x = i * 32;
    c.fillStyle = i % 2 === 0 ? base : dark;
    c.globalAlpha = 0.18;
    c.fillRect(x, 0, 31, 512);
    c.globalAlpha = 1;
    c.fillStyle = dark;
    c.fillRect(x, 0, 1.5, 512);
    for (let j = 0; j < 14; j++) {
      c.strokeStyle = 'rgba(40,22,10,.10)';
      c.beginPath();
      c.moveTo(x + (j * 7 % 31), 0);
      c.bezierCurveTo(x + (j * 3 % 31), 160, x + (j * 9 % 31), 320, x + (j * 5 % 31), 512);
      c.stroke();
    }
  }
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function makeTileTex() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 512;
  const c = cv.getContext('2d');
  c.fillStyle = '#e8e0d2';
  c.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      c.fillStyle = (x + y) % 2 === 0 ? '#ebe4d6' : '#e4dbcb';
      c.fillRect(x * 128 + 2, y * 128 + 2, 124, 124);
      // Subtle marble vein
      c.strokeStyle = 'rgba(155,140,120,0.12)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x * 128 + 10, y * 128 + 20);
      c.bezierCurveTo(x * 128 + 45, y * 128 + 60, x * 128 + 80, y * 128 + 40, x * 128 + 118, y * 128 + 108);
      c.stroke();
    }
  }
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function makeRugTex(hex) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = '#' + hex.toString(16).padStart(6, '0');
  c.fillRect(0, 0, 256, 256);
  c.strokeStyle = 'rgba(255,255,255,0.22)';
  c.lineWidth = 1;
  for (let i = 0; i < 256; i += 6) {
    c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 256); c.stroke();
    c.beginPath(); c.moveTo(0, i); c.lineTo(256, i); c.stroke();
  }
  c.strokeStyle = 'rgba(60,48,36,0.16)';
  c.lineWidth = 6;
  c.strokeRect(10, 10, 236, 236);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeWavyArtTex(accentHex = '#b85a36') {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = '#f2ece1';
  c.fillRect(0, 0, 256, 256);
  const bands = [accentHex, '#d6b68c', '#8b6f52', '#e5dac7', '#5a4332'];
  for (let i = 0; i < 10; i++) {
    c.strokeStyle = bands[i % bands.length];
    c.lineWidth = 10;
    c.beginPath();
    c.moveTo(0, 20 + i * 24);
    c.bezierCurveTo(85, i * 24 - 12, 170, i * 24 + 52, 256, 20 + i * 24);
    c.stroke();
  }
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeFlutedBronzeTex() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const c = cv.getContext('2d');
  for (let x = 0; x < 256; x += 8) {
    const g = c.createLinearGradient(x, 0, x + 8, 0);
    g.addColorStop(0, '#5a432d');
    g.addColorStop(0.28, '#ba9367');
    g.addColorStop(0.55, '#d4af81');
    g.addColorStop(0.85, '#7c5d3e');
    g.addColorStop(1, '#473422');
    c.fillStyle = g;
    c.fillRect(x, 0, 8, 256);
  }
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(4, 1);
  return tex;
}

function makeFlutedBumpTex() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 64;
  const c = cv.getContext('2d');
  for (let x = 0; x < 256; x += 8) {
    const g = c.createLinearGradient(x, 0, x + 8, 0);
    g.addColorStop(0, '#101010');
    g.addColorStop(0.5, '#f0f0f0');
    g.addColorStop(1, '#101010');
    c.fillStyle = g;
    c.fillRect(x, 0, 8, 64);
  }
  const tex = new T.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(4, 1);
  return tex;
}

// ---------- 1. Alpha-map foliage card texture (for realistic trees!) ----------
function makeAlphaLeafTex(darkHex = '#2f4e24', midHex = '#4d7334', lightHex = '#74964c') {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, 256, 256);
  // Subtle twig skeleton
  c.strokeStyle = '#4e3926';
  c.lineWidth = 4;
  c.beginPath(); c.moveTo(128, 248); c.lineTo(128, 70); c.stroke();
  for (let i = 0; i < 6; i++) {
    const y = 200 - i * 24;
    const dir = i % 2 === 0 ? 1 : -1;
    c.beginPath(); c.moveTo(128, y); c.lineTo(128 + dir * (48 + (i % 3) * 14), y - 28); c.stroke();
  }
  // Organic clustered leaves around crown with open sky gaps
  const cols = [darkHex, midHex, lightHex];
  for (let i = 0; i < 155; i++) {
    const ang = (i * 2.39996);
    const rad = Math.sqrt(i / 155) * 102;
    const lx = 128 + Math.cos(ang) * rad + Math.sin(i * 5) * 6;
    const ly = 118 + Math.sin(ang) * rad * 0.92 + Math.cos(i * 3) * 6;
    if (ly > 238) continue;
    c.save();
    c.translate(lx, ly);
    c.rotate(ang + (i % 5) * 0.3);
    c.fillStyle = cols[ly < 95 ? 2 : (i % 3 === 0 ? 0 : 1)];
    c.beginPath();
    c.ellipse(0, 0, 12 + (i % 7), 6.5 + (i % 4), 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

// ---------- 2. Stone masonry / travertine texture mapping ----------
function makeStoneMasonryTex() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 512;
  const c = cv.getContext('2d');
  c.fillStyle = '#5a5248';
  c.fillRect(0, 0, 512, 512);
  const rows = 8, cols = 4;
  const rh = 512 / rows, cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw / 2);
    for (let k = -1; k <= cols; k++) {
      const shade = 74 + ((r * 17 + k * 29) & 31);
      c.fillStyle = `rgb(${shade + 12},${shade + 5},${shade - 6})`;
      c.fillRect(k * cw + offset + 3, r * rh + 3, cw - 6, rh - 6);
      // subtle speckles
      for (let s = 0; s < 14; s++) {
        c.fillStyle = s % 2 ? 'rgba(255,245,225,0.08)' : 'rgba(25,20,16,0.12)';
        c.fillRect(k * cw + offset + 6 + ((s * 31) % (cw - 14)), r * rh + 6 + ((s * 19) % (rh - 14)), 4, 3);
      }
    }
  }
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  return tex;
}

// ---------- 3. Tangent-space Normal Map generators (fabric & masonry) ----------
function makeNormalFromNoise(size = 128, freq = 6, amp = 2.4, weave = false) {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (weave) {
        h[y * size + x] = (Math.sin(x * 0.72) * 0.5 + Math.sin(y * 0.72) * 0.5 + ((x + y) % 4 < 2 ? 0.35 : -0.35)) * 0.5;
      } else {
        h[y * size + x] = (Math.sin(x * freq * 0.1) * Math.cos(y * freq * 0.1) + Math.sin((x * 13 + y * 29) * 0.37) * 0.45) * 0.5;
      }
    }
  }
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (h[y * size + ((x + 1) % size)] - h[y * size + ((x - 1 + size) % size)]) * amp;
      const dy = (h[((y + 1) % size) * size + x] - h[((y - 1 + size) % size) * size + x]) * amp;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new T.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

function makeInteriorWindowTex(warmLevel = 1) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 128;
  const c = cv.getContext('2d');
  const bg = c.createLinearGradient(0, 0, 0, 128);
  if (warmLevel > 0.65) {
    bg.addColorStop(0, '#ffe4a8'); bg.addColorStop(0.45, '#e8a855'); bg.addColorStop(1, '#5d391c');
  } else if (warmLevel > 0.3) {
    bg.addColorStop(0, '#9baab2'); bg.addColorStop(0.55, '#595f5e'); bg.addColorStop(1, '#2f2924');
  } else {
    bg.addColorStop(0, '#5a6e7c'); bg.addColorStop(0.55, '#354046'); bg.addColorStop(1, '#211f1c');
  }
  c.fillStyle = bg; c.fillRect(0, 0, 256, 128);
  c.fillStyle = warmLevel > 0.65 ? 'rgba(90,52,20,.26)' : 'rgba(20,22,24,.32)';
  c.fillRect(22, 86, 68, 42); c.fillRect(148, 76, 82, 52);
  c.fillStyle = 'rgba(255,236,195,' + (warmLevel > 0.65 ? '0.45' : '0.08') + ')';
  c.fillRect(16, 8, 224, 6);
  for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(24,20,16,.28)'; c.fillRect(i * 44, 0, 3, 128); }
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeLawnTex() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 512;
  const c = cv.getContext('2d');
  const bg = c.createLinearGradient(0, 0, 512, 512);
  bg.addColorStop(0, '#364d27'); bg.addColorStop(0.5, '#425d2f'); bg.addColorStop(1, '#314622');
  c.fillStyle = bg; c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 600; i++) {
    c.fillStyle = `rgba(${46 + (i * 19 % 34)},${68 + (i * 13 % 38)},${28 + (i * 7 % 18)},0.18)`;
    c.beginPath(); c.arc((i * 73) % 512, (i * 137) % 512, 10 + (i % 18), 0, Math.PI * 2); c.fill();
  }
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

function makeSkylineBackdropTex() {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 512;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#6a97c2');
  g.addColorStop(0.45, '#b8cfdf');
  g.addColorStop(0.70, '#e8dcc9');
  g.addColorStop(1.0, '#9ba6b0');
  c.fillStyle = g; c.fillRect(0, 0, 1024, 512);
  // Crisp distant urban high-rise towers visible through apartment windows
  const towers = [
    [30, 180, 68], [108, 120, 54], [170, 210, 74], [254, 95, 62], [326, 175, 58],
    [396, 140, 82], [490, 85, 60], [562, 165, 76], [650, 118, 66], [728, 190, 70],
    [808, 105, 64], [882, 150, 78], [968, 185, 56]
  ];
  for (const [x, top, w] of towers) {
    c.fillStyle = top < 140 ? '#5c6a76' : '#737f8a';
    c.fillRect(x, top, w, 512 - top);
    c.fillStyle = 'rgba(255,244,220,0.32)';
    for (let wy = top + 12; wy < 460; wy += 16) {
      for (let wx = x + 6; wx < x + w - 8; wx += 12) {
        if ((wx * wy) % 3 !== 0) c.fillRect(wx, wy, 7, 9);
      }
    }
  }
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeSkyTexForTod(t) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 256;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 256);
  if (t < 0.45) {
    // Morning / crisp daylight
    g.addColorStop(0.0, '#3e7bb8');
    g.addColorStop(0.35, '#86b5db');
    g.addColorStop(0.55, '#dce6ef');
    g.addColorStop(0.68, '#b5bdab');
    g.addColorStop(1.0, '#3a4a33');
  } else if (t < 0.80) {
    // Golden hour
    g.addColorStop(0.0, '#2e5178');
    g.addColorStop(0.26, '#5c82aa');
    g.addColorStop(0.42, '#b8b0a3');
    g.addColorStop(0.50, '#ebc08c');
    g.addColorStop(0.55, '#eb9f5a');
    g.addColorStop(0.62, '#3c492f');
    g.addColorStop(1.0, '#212a1c');
  } else {
    // Blue-hour night
    g.addColorStop(0.0, '#0a1222');
    g.addColorStop(0.32, '#14233d');
    g.addColorStop(0.50, '#263954');
    g.addColorStop(0.58, '#1a2433');
    g.addColorStop(1.0, '#0c1116');
  }
  c.fillStyle = g;
  c.fillRect(0, 0, 512, 256);
  if (t < 0.82) {
    const sx = 120 + (1 - t) * 140;
    const sy = t < 0.45 ? 78 : 122;
    const sg = c.createRadialGradient(sx, sy, 6, sx, sy, 110);
    sg.addColorStop(0, t < 0.45 ? 'rgba(255,253,238,0.85)' : 'rgba(255,244,210,0.95)');
    sg.addColorStop(0.4, t < 0.45 ? 'rgba(255,245,210,0.28)' : 'rgba(255,196,120,0.52)');
    sg.addColorStop(1, 'rgba(255,180,100,0)');
    c.fillStyle = sg;
    c.fillRect(0, 0, 512, 256);
  }
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.mapping = T.EquirectangularReflectionMapping;
  return tex;
}

const alphaLeafMat1 = new T.MeshStandardMaterial({ map: makeAlphaLeafTex('#2b4821', '#456b2e', '#6f9148'), alphaTest: 0.42, side: T.DoubleSide, roughness: 0.78 });
const alphaLeafMat2 = new T.MeshStandardMaterial({ map: makeAlphaLeafTex('#264223', '#3e6233', '#5c8442'), alphaTest: 0.42, side: T.DoubleSide, roughness: 0.78 });
const stoneMasonryTex = makeStoneMasonryTex();
const stoneNormalTex = makeNormalFromNoise(128, 7, 2.2, false);
const velvetNormalTex = makeNormalFromNoise(128, 12, 1.8, false);
const weaveNormalTex = makeNormalFromNoise(128, 8, 2.6, true);
const stonePlazaMat = new T.MeshStandardMaterial({ map: stoneMasonryTex, normalMap: stoneNormalTex, normalScale: new T.Vector2(0.85, 0.85), roughness: 0.82, metalness: 0.05 });

// === PBR MATERIAL ENHANCEMENTS ===
const enhancedGlassMat = new T.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.85, thickness: 0.2, roughness: 0.02, metalness: 0.0, ior: 1.45, side: T.DoubleSide });
function makeWindowMaterial(transparency = 0.95) { return new T.MeshPhysicalMaterial({ color: 0xffffff, transmission: transparency, thickness: 0.3, roughness: 0.03, metalness: 0.0, ior: 1.45, side: T.DoubleSide }); }
const enhancedLimestoneMat = new T.MeshPhysicalMaterial({ color: 0xf5f0e8, normalMap: stoneNormalTex, normalScale: new T.Vector2(0.3, 0.3), roughness: 0.25, metalness: 0.03, clearcoat: 0.4, clearcoatRoughness: 0.15, envMapIntensity: 1.1 });
const enhancedSteelMat = new T.MeshPhysicalMaterial({ color: 0x252526, roughness: 0.18, metalness: 0.92, clearcoat: 0.9, clearcoatRoughness: 0.08, envMapIntensity: 2.0 });
const enhancedCedarMat = new T.MeshPhysicalMaterial({ map: makeWoodTex('#a87243', '#6e4524'), roughness: 0.35, metalness: 0.05, normalMap: stoneNormalTex, normalScale: new T.Vector2(0.15, 0.15), clearcoat: 0.3, clearcoatRoughness: 0.2 });
const enhancedWaterMat = new T.MeshPhysicalMaterial({ color: 0x264853, roughness: 0.03, metalness: 0.85, transmission: 0.95, envMapIntensity: 1.8, side: T.DoubleSide });
const heightFog = new T.FogExp2(0x1a2332, 0.002);
function updateRealisticSky() {
  const isNight = tod > 0.65; const goldHour = tod > 0.35 && tod <= 0.65;
  const skyColors = { morning: 0x189ab3, midday: 0xcee3f0, goldenHour: 0xf5d6a8, night: 0x0f0f23 };
  const selectedColor = goldHour ? skyColors.goldenHour : isNight ? skyColors.night : skyColors.midday;
  if (skyMesh) { skyMesh.material.map = makeSkyTexForTod(tod); skyMesh.material.color.set(selectedColor); }
  scene.fog.color.set(selectedColor);
  scene.fog = heightFog;
}
function addAmbientLightBeams() {
  const rayCount = 8;
  for (let i = 0; i < rayCount; i++) {
    const geometry = new T.CylinderGeometry(0.1, 0.3, 15, 8, 1, true);
    geometry.rotateX(-Math.PI / 2);
    const material = new T.MeshBasicMaterial({ color: 0xfdfdfd, transparent: true, opacity: 0.08, side: T.BackSide });
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(Math.cos(i * Math.PI / 4) * 20, 8, Math.sin(i * Math.PI / 4) * 20);
    root.add(mesh);
  }
}
const oak = new T.MeshStandardMaterial({ map: makeWoodTex('#b28d64', '#866341'), normalMap: stoneNormalTex, normalScale: new T.Vector2(0.22, 0.22), roughness: 0.56, metalness: 0.04 });
const walnutMat = new T.MeshStandardMaterial({ map: makeWoodTex('#6c452b', '#412817'), roughness: 0.42, metalness: 0.06 });
const tileFloorMat = new T.MeshStandardMaterial({ map: makeTileTex(), roughness: 0.28, metalness: 0.06 });
const flutedBronzeMat = new T.MeshStandardMaterial({
  map: makeFlutedBronzeTex(), bumpMap: makeFlutedBumpTex(), bumpScale: 0.12,
  color: 0xa47d52, roughness: 0.30, metalness: 0.86
});
const bronzeMat = new T.MeshStandardMaterial({ color: 0x7c5a37, roughness: 0.28, metalness: 0.88 });
const bronzeTrimMat = new T.MeshStandardMaterial({ color: 0xb68d5d, roughness: 0.22, metalness: 0.90 });
const bronzeDarkMat = new T.MeshStandardMaterial({ color: 0x312418, roughness: 0.36, metalness: 0.78 });
const soffitGlowMat = new T.MeshStandardMaterial({
  color: 0x9b7042, roughness: 0.55, metalness: 0.15, emissive: 0xffa84a, emissiveIntensity: 0.75
});
const glass = new T.MeshPhysicalMaterial({
  color: 0x3b6378, roughness: 0.04, metalness: 0.65,
  clearcoat: 1.0, clearcoatRoughness: 0.03, reflectivity: 1.0,
  transparent: true, opacity: 0.48, depthWrite: false, envMapIntensity: 1.85
});
const railGlass = new T.MeshPhysicalMaterial({
  color: 0x9ac6d4, roughness: 0.04, metalness: 0.35,
  clearcoat: 1.0, clearcoatRoughness: 0.04, reflectivity: 1.0,
  transparent: true, opacity: 0.34, depthWrite: false, envMapIntensity: 1.5
});
const warmCoreMats = [
  new T.MeshStandardMaterial({ map: makeInteriorWindowTex(0.95), emissive: 0xff9e38, emissiveIntensity: 0.88, roughness: 0.20, metalness: 0.35 }),
  new T.MeshStandardMaterial({ map: makeInteriorWindowTex(0.55), emissive: 0xff983c, emissiveIntensity: 0.24, roughness: 0.14, metalness: 0.62 }),
  new T.MeshStandardMaterial({ map: makeInteriorWindowTex(0.18), emissive: 0x1b262e, emissiveIntensity: 0.05, roughness: 0.10, metalness: 0.74 })
];
const skyLoungeGlowMat = new T.MeshStandardMaterial({ color: 0xffe0aa, emissive: 0xffaa45, emissiveIntensity: 1.45, roughness: 0.35 });
const lobbyGlowMat = new T.MeshStandardMaterial({ color: 0xffddb0, emissive: 0xffa844, emissiveIntensity: 1.25, roughness: 0.3 });
const retailGlowMat = new T.MeshStandardMaterial({ color: 0xffdca8, emissive: 0xff9e3c, emissiveIntensity: 0.95, roughness: 0.35 });
const lawnMat = new T.MeshStandardMaterial({ map: makeLawnTex(), roughness: 0.95, metalness: 0.0 });
const waterMat = new T.MeshStandardMaterial({ color: 0x3ea4b5, roughness: 0.08, metalness: 0.45, emissive: 0x165e6d, emissiveIntensity: 0.35 });
const skylineTex = makeSkylineBackdropTex();

// ---------- Dynamic Time-of-Day Update ----------
function applyTimeOfDay(val, instantRender = false) {
  tod = val;
  let lbl = 'Morning', icon = '🌅';
  if (tod < 0.22) { lbl = 'Morning'; icon = '🌅'; }
  else if (tod < 0.52) { lbl = 'Daylight'; icon = '☀'; }
  else if (tod < 0.80) { lbl = 'Golden Hour'; icon = '🌇'; }
  else { lbl = 'Night'; icon = '🌙'; }
  if (todLabel) todLabel.textContent = lbl;
  if (todIcon) todIcon.textContent = icon;
  if (!scene || !sunLight) return;

  const isNight = tod >= 0.80;
  const isGold = tod >= 0.52 && tod < 0.80;
  const isDay = tod >= 0.22 && tod < 0.52;

  if (isNight) {
    sunLight.color.setHex(0x88a8dc); sunLight.intensity = 0.55; sunLight.position.set(16, 26, -16);
    hemiLight.color.setHex(0x283a5c); hemiLight.groundColor.setHex(0x1e1912); hemiLight.intensity = 0.55;
    rimLight.color.setHex(0x5278b8); rimLight.intensity = 0.65;
    if (lobbyPt) lobbyPt.intensity = 22;
    if (loungePt) loungePt.intensity = 28;
    if (indoorPt1) indoorPt1.intensity = 18;
    if (indoorPt2) indoorPt2.intensity = 16;
    warmCoreMats[0].emissiveIntensity = 1.45;
    warmCoreMats[1].emissiveIntensity = 0.72;
    soffitGlowMat.emissiveIntensity = 1.35;
    skyLoungeGlowMat.emissiveIntensity = 1.95;
    lobbyGlowMat.emissiveIntensity = 1.75;
    retailGlowMat.emissiveIntensity = 1.45;
  } else if (isGold) {
    sunLight.color.setHex(0xffcf93); sunLight.intensity = 3.1; sunLight.position.set(-24, 22, 18);
    hemiLight.color.setHex(0xaecae8); hemiLight.groundColor.setHex(0x5d4c37); hemiLight.intensity = 1.15;
    rimLight.color.setHex(0x8bb6df); rimLight.intensity = 0.95;
    if (lobbyPt) lobbyPt.intensity = 12;
    if (loungePt) loungePt.intensity = 16;
    if (indoorPt1) indoorPt1.intensity = 8;
    if (indoorPt2) indoorPt2.intensity = 6;
    warmCoreMats[0].emissiveIntensity = 0.88;
    warmCoreMats[1].emissiveIntensity = 0.24;
    soffitGlowMat.emissiveIntensity = 0.75;
    skyLoungeGlowMat.emissiveIntensity = 1.45;
    lobbyGlowMat.emissiveIntensity = 1.25;
    retailGlowMat.emissiveIntensity = 0.95;
  } else if (isDay) {
    sunLight.color.setHex(0xfffaf0); sunLight.intensity = 2.85; sunLight.position.set(-10, 34, 22);
    hemiLight.color.setHex(0xd6ebff); hemiLight.groundColor.setHex(0x8a8272); hemiLight.intensity = 1.45;
    rimLight.color.setHex(0xd4e8ff); rimLight.intensity = 0.75;
    if (lobbyPt) lobbyPt.intensity = 4;
    if (loungePt) loungePt.intensity = 5;
    if (indoorPt1) indoorPt1.intensity = 5;
    if (indoorPt2) indoorPt2.intensity = 4;
    warmCoreMats[0].emissiveIntensity = 0.32;
    warmCoreMats[1].emissiveIntensity = 0.12;
    soffitGlowMat.emissiveIntensity = 0.35;
    skyLoungeGlowMat.emissiveIntensity = 0.65;
    lobbyGlowMat.emissiveIntensity = 0.55;
    retailGlowMat.emissiveIntensity = 0.45;
  } else {
    // Morning
    sunLight.color.setHex(0xffe9cc); sunLight.intensity = 2.5; sunLight.position.set(20, 20, 22);
    hemiLight.color.setHex(0xcbe0f5); hemiLight.groundColor.setHex(0x6d685c); hemiLight.intensity = 1.3;
    rimLight.color.setHex(0xffe6cc); rimLight.intensity = 0.7;
    if (lobbyPt) lobbyPt.intensity = 6;
    if (loungePt) loungePt.intensity = 8;
    if (indoorPt1) indoorPt1.intensity = 6;
    if (indoorPt2) indoorPt2.intensity = 5;
    warmCoreMats[0].emissiveIntensity = 0.45;
    warmCoreMats[1].emissiveIntensity = 0.16;
    soffitGlowMat.emissiveIntensity = 0.45;
    skyLoungeGlowMat.emissiveIntensity = 0.85;
    lobbyGlowMat.emissiveIntensity = 0.75;
    retailGlowMat.emissiveIntensity = 0.6;
  }

  // Update sky dome texture & fog when in building mode
  if (mode === 'building') {
    const newTex = makeSkyTexForTod(tod);
    if (skyMesh) {
      if (skyMesh.material.map) skyMesh.material.map.dispose();
      skyMesh.material.map = newTex;
      skyMesh.material.needsUpdate = true;
    }
    scene.background = new T.Color(isNight ? 0x101829 : isGold ? 0xc2a98d : 0xc5d8e8);
    scene.fog = new T.FogExp2(isNight ? 0x121d30 : isGold ? 0xdab891 : 0xd5e2ec, (isNight ? 0.0048 : 0.0042) * gfxOpts.fogScale);
  } else if (interiorView === 'walk' && mode === 'interior') {
    scene.background = new T.Color(isNight ? 0x121b2c : isGold ? 0xdcc0a0 : 0xc8daea);
  } else {
    scene.background = new T.Color(isNight ? 0x1d2229 : 0xece6db);
  }

  dirty = true;
  if (instantRender && renderer && camera) renderer.render(scene, camera);
}

// ---------- Geometry Helpers ----------
function roundedRectShape(w, d, r) {
  const hw = w / 2, hd = d / 2, rad = Math.min(r, hw * 0.48, hd * 0.48);
  const s = new T.Shape();
  s.moveTo(-hw + rad, -hd);
  s.lineTo(hw - rad, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + rad);
  s.lineTo(hw, hd - rad);
  s.quadraticCurveTo(hw, hd, hw - rad, hd);
  s.lineTo(-hw + rad, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - rad);
  s.lineTo(-hw, -hd + rad);
  s.quadraticCurveTo(-hw, -hd, -hw + rad, -hd);
  return s;
}

function roundedSlab(parent, w, h, d, r, x, y, z, material, tag) {
  const geo = new T.ExtrudeGeometry(roundedRectShape(w, d, r), { depth: h, bevelEnabled: false, curveSegments: 10 });
  geo.rotateX(-Math.PI / 2);
  const mesh = new T.Mesh(geo, material?.isMaterial ? material : mat(material));
  mesh.position.set(x, y - h / 2, z);
  mesh.castShadow = true; mesh.receiveShadow = true;
  parent.add(mesh);
  if (tag) { mesh.userData.tag = tag; pickable.push(mesh); }
  return mesh;
}

function roundedRingRail(parent, w, h, d, r, thick, x, y, z, material, tag) {
  const outer = roundedRectShape(w, d, r);
  outer.holes.push(roundedRectShape(w - thick * 2, d - thick * 2, Math.max(0.1, r - thick)));
  const geo = new T.ExtrudeGeometry(outer, { depth: h, bevelEnabled: false, curveSegments: 10 });
  geo.rotateX(-Math.PI / 2);
  const mesh = new T.Mesh(geo, material?.isMaterial ? material : mat(material));
  mesh.position.set(x, y - h / 2, z);
  parent.add(mesh);
  if (tag) { mesh.userData.tag = tag; pickable.push(mesh); }
  return mesh;
}

function box(parent, w, h, d, x, y, z, material, tag) {
  const o = new T.Mesh(new T.BoxGeometry(w, h, d), material?.isMaterial ? material : mat(material));
  o.position.set(x, y, z);
  o.castShadow = true; o.receiveShadow = true;
  parent.add(o);
  if (tag) { o.userData.tag = tag; pickable.push(o); }
  return o;
}

function cylinder(parent, r1, r2, h, x, y, z, material, seg = 14) {
  const o = new T.Mesh(new T.CylinderGeometry(r1, r2, h, seg), material?.isMaterial ? material : mat(material));
  o.position.set(x, y, z);
  o.castShadow = true; o.receiveShadow = true;
  parent.add(o);
  return o;
}

function sphere(parent, r, x, y, z, c, sx = 1, sy = 1, sz = 1) {
  const o = new T.Mesh(new T.SphereGeometry(r, 12, 8), c?.isMaterial ? c : mat(c, 0.82));
  o.position.set(x, y, z);
  o.scale.set(sx, sy, sz);
  o.castShadow = true; o.receiveShadow = true;
  parent.add(o);
  return o;
}

function tree(p, x, y, z, s = 1, hue = 0) {
  const g = new T.Group(); g.position.set(x, y, z); g.scale.setScalar(s); p.add(g);
  cylinder(g, 0.055, 0.11, 1.45, 0, 0.72, 0, 0x563f2a, 8);
  if (gfxOpts.alphaTrees) {
    // Crossed alpha-mapped foliage cards (realistic needles/leaves!)
    const leafM = hue ? alphaLeafMat2 : alphaLeafMat1;
    for (let i = 0; i < 4; i++) {
      const card = new T.Mesh(new T.PlaneGeometry(2.15, 2.25), leafM);
      card.position.set(0, 1.88, 0);
      card.rotation.y = (i * Math.PI) / 4 + ((x * 3 + z * 7) % 1.2);
      card.castShadow = true;
      g.add(card);
    }
    const cap = new T.Mesh(new T.PlaneGeometry(1.75, 1.75), leafM);
    cap.position.set(0, 2.25, 0);
    cap.rotation.x = -Math.PI / 2 + 0.15;
    cap.rotation.z = (x + z) % 3;
    g.add(cap);
  } else {
    // Simple low-poly draft spheres/cones for Draft 3D comparison
    const cone = new T.Mesh(new T.ConeGeometry(0.75, 2.0, 8), mat(hue ? 0x3b582c : 0x456633, 0.9));
    cone.position.set(0, 1.9, 0); cone.castShadow = true; g.add(cone);
  }
}

function palmTree(p, x, y, z, s = 1, lean = 0.18) {
  const g = new T.Group(); g.position.set(x, y, z); g.scale.setScalar(s); p.add(g);
  const trunkH = 3.2;
  const trunk = new T.Mesh(new T.CylinderGeometry(0.065, 0.13, trunkH, 8), mat(0x6c543e, 0.9));
  trunk.position.set(lean * 0.6, trunkH / 2, 0); trunk.rotation.z = -lean * 0.35; trunk.castShadow = true; g.add(trunk);
  const crown = new T.Group(); crown.position.set(lean * 1.15, trunkH, 0); g.add(crown);
  const frondMat = mat(0x456631, 0.75, 0, { side: T.DoubleSide });
  for (let i = 0; i < 8; i++) {
    const fg = new T.Group(); fg.rotation.y = (i / 8) * Math.PI * 2;
    const frond = new T.Mesh(new T.BoxGeometry(0.22, 0.03, 1.65), frondMat);
    frond.position.set(0, -0.14, 0.78); frond.rotation.x = 0.38 + (i % 2) * 0.14; frond.castShadow = true;
    fg.add(frond); crown.add(fg);
  }
}

function shrub(p, x, y, z, s = 1) {
  sphere(p, 0.34 * s, x, y + 0.22 * s, z, 0x3b582d, 1.25, 0.72, 1.15);
  sphere(p, 0.24 * s, x + 0.22 * s, y + 0.26 * s, z + 0.1 * s, 0x5c7c3e, 1.1, 0.75, 1.0);
}

function indoorPlant(p, x, y, z, s = 1) {
  const g = new T.Group(); g.position.set(x, y, z); g.scale.setScalar(s); p.add(g);
  cylinder(g, 0.22, 0.16, 0.42, 0, 0.21, 0, 0xd8d0c2, 12);
  cylinder(g, 0.19, 0.19, 0.03, 0, 0.42, 0, 0x453528, 12);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const stem = cylinder(g, 0.015, 0.02, 0.65 + (i % 3) * 0.18, Math.cos(a) * 0.08, 0.65 + (i % 2) * 0.1, Math.sin(a) * 0.08, 0x4e6638, 6);
    stem.rotation.z = -Math.cos(a) * 0.25; stem.rotation.x = Math.sin(a) * 0.25;
    sphere(g, 0.16, Math.cos(a) * 0.22, 0.95 + (i % 3) * 0.18, Math.sin(a) * 0.22, i % 2 ? 0x3c6131 : 0x537b3d, 1.3, 0.42, 0.85);
  }
}

function luxuryCar(p, x, y, z, rotY = 0, bodyColor = 0x1e2226) {
  const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = rotY; p.add(g);
  box(g, 1.05, 0.28, 2.25, 0, 0.26, 0, mat(bodyColor, 0.22, 0.78));
  box(g, 0.90, 0.24, 1.15, 0, 0.49, -0.12, mat(0x13171a, 0.12, 0.85));
  for (const ax of [-0.48, 0.48]) for (const az of [-0.72, 0.72]) {
    const w = cylinder(g, 0.17, 0.17, 0.12, ax, 0.17, az, 0x151515, 10); w.rotation.z = Math.PI / 2;
  }
  const headMat = mat(0xfff0cc, 0.2, 0, { emissive: 0xffd98a, emissiveIntensity: 1.8 });
  const tailMat = mat(0xc92c24, 0.2, 0, { emissive: 0xff3b30, emissiveIntensity: 1.4 });
  for (const ax of [-0.36, 0.36]) {
    box(g, 0.22, 0.08, 0.04, ax, 0.31, 1.12, headMat);
    box(g, 0.24, 0.07, 0.04, ax, 0.31, -1.12, tailMat);
  }
}

function streetLamp(p, x, y, z) {
  cylinder(p, 0.035, 0.055, 2.7, x, y + 1.35, z, bronzeDarkMat, 8);
  const bulb = new T.Mesh(new T.SphereGeometry(0.11, 8, 6), mat(0xffe7b8, 0.2, 0, { emissive: 0xffbc62, emissiveIntensity: 2.0 }));
  bulb.position.set(x, y + 2.75, z); p.add(bulb);
}

function label(p, message, x, y, z, size = 1, style = 'dark') {
  const font = '700 40px Arial';
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = font;
  const tw = Math.ceil(measure.measureText(message).width);
  const cw = Math.max(180, tw + 56);
  const ch = 88;
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const ctx = c.getContext('2d');
  ctx.fillStyle = style === 'gold' ? 'rgba(24,20,16,0.88)' : 'rgba(20,42,34,0.90)';
  ctx.strokeStyle = style === 'gold' ? 'rgba(223,185,133,0.90)' : 'rgba(255,255,255,0.32)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(6, 8, cw - 12, ch - 16, 16); ctx.fill(); ctx.stroke();
  ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = style === 'gold' ? '#f3d5a5' : '#ffffff';
  ctx.fillText(message, cw / 2, ch / 2 + 1);
  const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace;
  const s = new T.Sprite(new T.SpriteMaterial({ map, depthTest: false, transparent: true }));
  const aspect = cw / ch;
  s.position.set(x, y, z); s.scale.set(size * 0.72 * aspect, size * 0.72, 1); s.userData.label = message;
  p.add(s);
  return s;
}

// ---------- Exterior Tower (with live Time-of-Day response) ----------
function addSkyAndHorizon() {
  const skyGeo = new T.SphereGeometry(140, 32, 20);
  const skyMat = new T.MeshBasicMaterial({ map: makeSkyTexForTod(tod), side: T.BackSide, fog: false });
  skyMesh = new T.Mesh(skyGeo, skyMat);
  skyMesh.rotation.y = Math.PI * 0.1;
  root.add(skyMesh);

  const lawn = new T.Mesh(new T.CircleGeometry(125, 48), lawnMat);
  lawn.rotation.x = -Math.PI / 2; lawn.position.y = -0.05; lawn.receiveShadow = true;
  root.add(lawn);

  // Full 360° distant atmospheric skyline clusters & landmark spire
  const skylineMat = mat(0x6d696a, 0.88, 0.22, { emissive: 0x2c2829, emissiveIntensity: 0.10 });
  const ringClusters = [
    [-58, 13, 3.2, 2.8, -82], [-52, 19, 3.0, 2.6, -80], [-45, 11, 3.5, 2.8, -86],
    [-39, 24, 2.6, 2.6, -82], [-33, 14, 3.4, 2.5, -84], [-27, 9, 3.2, 2.6, -78],
    [22, 11, 3.2, 2.8, -82], [28, 16, 2.8, 2.6, -80], [34, 12, 3.4, 2.8, -78],
    [40, 20, 3.0, 2.8, -84], [47, 15, 3.2, 2.6, -81], [54, 17, 3.5, 2.8, -82],
    // Side & rear-facing 360° skyline depth
    [-76, 15, 3.2, 3.0, -28], [-82, 20, 3.0, 3.0, 8], [-74, 12, 3.6, 3.0, 44],
    [76, 16, 3.2, 3.0, -24], [82, 22, 3.0, 3.0, 14], [74, 13, 3.4, 3.0, 48],
    [-26, 14, 3.2, 2.8, 82], [0, 18, 3.4, 2.8, 86], [28, 15, 3.2, 2.8, 80]
  ];
  for (const [x, h, w, d, z] of ringClusters) {
    box(root, w, h, d, x, h / 2, z, skylineMat);
  }
  cylinder(root, 0.45, 2.2, 21, -38, 10.5, -88, skylineMat, 6);
  cylinder(root, 0.22, 0.72, 18, -38, 28, -88, skylineMat, 6);
  cylinder(root, 0.04, 0.24, 12, -38, 42, -88, skylineMat, 6);
}

const limestoneMat = new T.MeshPhysicalMaterial({
  color: 0xebe4d8, normalMap: stoneNormalTex, normalScale: new T.Vector2(0.24, 0.24),
  roughness: 0.42, metalness: 0.08, clearcoat: 0.38, clearcoatRoughness: 0.22, envMapIntensity: 1.25
});
const edgeLedMat = new T.MeshStandardMaterial({
  color: 0xffe4b5, emissive: 0xffb862, emissiveIntensity: 0.95, roughness: 0.2
});

function buildPoolPodium() {
  // Wide stepped travertine stone masonry podium
  box(root, 32.0, 0.42, 11.4, 0, 0.21, -0.3, gfxOpts.stoneTex ? stonePlazaMat : colors.stoneDark);
  box(root, 27.5, 0.24, 9.6, 0, 0.54, -0.4, gfxOpts.stoneTex ? stonePlazaMat : limestoneMat);

  // Ground-level double-height glass lobby + charcoal steel frame + glowing cedar overhang
  box(root, 16.4, 3.25, 8.2, 0, 2.25, -0.4, enhancedSteelMat);
  box(root, 14.2, 2.85, 0.22, 0, 2.15, 3.62, lobbyGlowMat);
  box(root, 14.4, 2.95, 0.14, 0, 2.15, 3.74, glass);
  // Crisp vertical charcoal mullions across lobby facade
  for (let mx = -6.6; mx <= 6.6; mx += 1.65) {
    box(root, 0.11, 3.05, 0.28, mx, 2.15, 3.80, enhancedSteelMat);
  }
  // Dramatic cantilevered cedar-lined entrance canopy
  box(root, 11.2, 0.30, 3.4, 0, 3.78, 4.95, enhancedLimestoneMat);
  box(root, 10.6, 0.08, 2.9, 0, 3.60, 4.88, enhancedCedarMat);
  box(root, 10.0, 0.06, 0.25, 0, 3.55, 6.20, soffitGlowMat);

  // Left & right podium architectural wing planters & illuminated glass galleries (finished 360°)
  for (const sx of [-11.8, 11.8]) {
    box(root, 6.2, 2.35, 7.6, sx, 1.82, -0.2, gfxOpts.stoneTex ? stonePlazaMat : limestoneMat);
    // Front & rear illuminated gallery glazing
    box(root, 4.8, 1.55, 0.14, sx, 1.65, 3.62, retailGlowMat);
    box(root, 4.8, 1.55, 0.14, sx, 1.65, -4.02, retailGlowMat);
    // Side window ribbon
    box(root, 0.14, 1.55, 5.4, sx + (sx > 0 ? 3.12 : -3.12), 1.65, -0.2, retailGlowMat);
    box(root, 6.6, 0.22, 8.0, sx, 3.08, -0.2, enhancedLimestoneMat);
    box(root, 6.68, 0.05, 8.08, sx, 3.20, -0.2, brushedChampagneMat);
    // Rooftop podium greenery
    tree(root, sx - 1.4, 3.2, 1.6, 0.85, sx > 0 ? 1 : 0);
    tree(root, sx + 1.5, 3.2, -0.8, 0.78, sx > 0 ? 0 : 1);
    shrub(root, sx, 3.2, 2.9, 0.95);
    shrub(root, sx, 3.2, -2.8, 0.92);
  }
  // Rear lobby glazing so 360° back view gleams just like the front!
  box(root, 14.2, 2.85, 0.22, 0, 2.15, -4.42, lobbyGlowMat);
  box(root, 14.4, 2.95, 0.14, 0, 2.15, -4.54, glass);
  for (let mx = -6.6; mx <= 6.6; mx += 1.65) {
    box(root, 0.11, 3.05, 0.28, mx, 2.15, -4.60, enhancedSteelMat);
  }
  // Rear arrival canopy
  box(root, 10.6, 0.24, 2.4, 0, 3.74, -5.65, enhancedLimestoneMat);
  box(root, 10.0, 0.06, 2.0, 0, 3.58, -5.60, enhancedCedarMat);

  // Signature reflective infinity lap pool right across the front court!
  box(root, 19.6, 0.36, 4.2, 0, 0.22, 10.2, gfxOpts.stoneTex ? stonePlazaMat : 0x3b3833);
  box(root, 18.6, 0.16, 3.5, 0, 0.34, 10.2, enhancedWaterMat);
  // Subtle animated shimmer bars along the lap pool
  waterRings = [];
  for (let i = 0; i < 3; i++) {
    const line = new T.Mesh(
      new T.PlaneGeometry(16.0 - i * 2.2, 0.14),
      new T.MeshBasicMaterial({ color: 0xbef5fb, transparent: true, opacity: 0.42, side: T.DoubleSide })
    );
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.44, 9.1 + i * 1.1);
    line.userData.phase = i * 1.8;
    root.add(line);
    waterRings.push(line);
  }
  // Floating travertine stepping pads leading from arrival court to the lobby!
  for (let z = 8.9; z <= 11.6; z += 0.92) {
    box(root, 1.9, 0.16, 0.58, 0, 0.42, z, enhancedLimestoneMat);
  }
  // Sunken wood deck loungers along both ends of pool
  for (const lx of [-8.2, -6.6, 6.6, 8.2]) {
    box(root, 0.72, 0.12, 1.65, lx, 0.42, 7.35, enhancedCedarMat);
    box(root, 0.68, 0.28, 0.35, lx, 0.54, 6.72, enhancedLimestoneMat);
  }

  label(root, 'AUREVIA', 0, 4.22, 6.55, 0.88, 'gold');
}

function ground() {
  addSkyAndHorizon();
  updateRealisticSky();
  addAmbientLightBeams();
  // Foreground multi-lane avenue
  box(root, 96, 0.08, 7.2, 0, 0.01, 20.5, colors.asphalt);
  for (let x = -40; x <= 40; x += 4.5) box(root, 2.1, 0.018, 0.14, x, 0.06, 20.5, 0xddd2bd);
  box(root, 96, 0.14, 0.5, 0, 0.06, 16.75, colors.stoneDark);
  box(root, 96, 0.14, 0.5, 0, 0.06, 24.25, colors.stoneDark);

  // Travertine stone arrival plaza framing the infinity pool
  box(root, 38, 0.18, 17.5, 0, 0.06, 7.4, gfxOpts.stoneTex ? stonePlazaMat : 0x524c44);

  // Luxury dark sedans on arrival court & avenue
  luxuryCar(root, -11.6, 0.14, 13.8, Math.PI / 2, 0x191d22);
  luxuryCar(root, 11.4, 0.14, 13.8, -Math.PI / 2, 0x26292d);
  luxuryCar(root, -9.5, 0.05, 18.8, Math.PI / 2, 0xcbd0d4);
  luxuryCar(root, 12.5, 0.05, 22.1, -Math.PI / 2, 0x1c2026);

  // Crisp architectural street lamps
  for (const [lx, lz] of [[-12.5, 15.8], [-5.2, 15.6], [5.2, 15.6], [12.5, 15.8], [-15.8, 9.6], [15.8, 9.6]]) {
    streetLamp(root, lx, 0.12, lz);
  }
  // Alpha-mapped parkland trees & palms framing the cantilevered tower
  [[-19.5, 8, 1.35], [-17, 13.2, 1.15], [-22.5, 1, 1.55], [-21, -7, 1.4], [19.5, 7, 1.3], [17, 13.2, 1.1], [22.5, -2, 1.5], [21, -9, 1.45], [-14, -12, 1.35], [-7, -15, 1.2], [5, -15, 1.3], [13, -12, 1.4]].forEach(([tx, tz, ts], i) => tree(root, tx, 0, tz, ts, i % 2));
  for (const [px, pz, ps, lean] of [[-17.8, 15.2, 1.22, 0.15], [-21.8, 14.2, 1.38, -0.18], [18.0, 15.4, 1.25, -0.16], [22.2, 13.6, 1.36, 0.14]]) {
    palmTree(root, px, 0, pz, ps, lean);
  }
  for (let i = -15; i <= 15; i += 3.0) if (Math.abs(i) >= 10.2) shrub(root, i, 0.12, 14.5, 0.95);
}

function buildCantileverFloor(parent, cx, y, h, w, d, tag, warmSeed, hasTerraceRight = false, hasTerraceLeft = false) {
  // Crisp honed limestone structural floor slab + brushed champagne metallic fascia trim
  box(parent, w, 0.24, d, cx, y, 0, gfxOpts.stoneTex ? limestoneMat : enhancedLimestoneMat, tag);
  box(parent, w + 0.06, 0.05, d + 0.06, cx, y + 0.11, 0, brushedChampagneMat, tag);
  // Subtle glowing warm slab-edge LED highlight line for night & golden-hour polish
  box(parent, w - 0.14, 0.035, d - 0.14, cx, y - 0.13, 0, edgeLedMat, tag);
  // Warm cedar-wood glowing soffit lining the underside overhang
  box(parent, w - 0.20, 0.06, d - 0.20, cx, y - 0.16, 0, enhancedCedarMat, tag);
  // Recessed interior warm/reflective core
  const innerMat = warmCoreMats[warmSeed % warmCoreMats.length];
  box(parent, w - 1.3, h - 0.22, d - 1.35, cx, y + h / 2, 0, innerMat, tag);
  // Outer mirror-clearcoat low-iron architectural glass curtain wall
  box(parent, w - 1.15, h - 0.22, d - 1.2, cx, y + h / 2, 0, glass, tag);

  // Dark charcoal steel perimeter fins / mullions on ALL 4 SIDES for 360° precision
  const finCountX = Math.max(4, Math.floor((w - 1.2) / 1.85));
  for (let i = 0; i <= finCountX; i++) {
    const fx = cx - (w - 1.4) / 2 + (i / finCountX) * (w - 1.4);
    box(parent, 0.095, h - 0.12, 0.18, fx, y + h / 2, d / 2 - 0.56, enhancedSteelMat, tag);
    box(parent, 0.095, h - 0.12, 0.18, fx, y + h / 2, -d / 2 + 0.56, enhancedSteelMat, tag);
  }
  const finCountZ = 3;
  for (let i = 0; i <= finCountZ; i++) {
    const fz = -(d - 1.6) / 2 + (i / finCountZ) * (d - 1.6);
    box(parent, 0.18, h - 0.12, 0.095, cx - w / 2 + 0.56, y + h / 2, fz, enhancedSteelMat, tag);
    box(parent, 0.18, h - 0.12, 0.095, cx + w / 2 - 0.56, y + h / 2, fz, enhancedSteelMat, tag);
  }
  // Bold glossy corner structural charcoal columns
  for (const ax of [-w / 2 + 0.34, w / 2 - 0.34]) {
    for (const az of [-d / 2 + 0.34, d / 2 - 0.34]) {
      box(parent, 0.24, h, 0.24, cx + ax, y + h / 2, az, enhancedSteelMat, tag);
    }
  }

  // Wrap-around frameless glossy glass terrace balustrades + brushed champagne handrail on ALL 4 SIDES!
  const rh = 0.62, ry = y + 0.43, capY = y + 0.76;
  // Front & Rear rails
  box(parent, w - 0.06, rh, 0.055, cx, ry, d / 2 - 0.04, railGlass, tag);
  box(parent, w - 0.06, rh, 0.055, cx, ry, -d / 2 + 0.04, railGlass, tag);
  box(parent, w - 0.02, 0.05, 0.085, cx, capY, d / 2 - 0.04, brushedChampagneMat, tag);
  box(parent, w - 0.02, 0.05, 0.085, cx, capY, -d / 2 + 0.04, brushedChampagneMat, tag);
  // Left & Right rails
  box(parent, 0.055, rh, d - 0.06, cx - w / 2 + 0.04, ry, 0, railGlass, tag);
  box(parent, 0.055, rh, d - 0.06, cx + w / 2 - 0.04, ry, 0, railGlass, tag);
  box(parent, 0.085, 0.05, d - 0.02, cx - w / 2 + 0.04, capY, 0, brushedChampagneMat, tag);
  box(parent, 0.085, 0.05, d - 0.02, cx + w / 2 - 0.04, capY, 0, brushedChampagneMat, tag);

  // Signature shifted sky-terrace gardens on cantilever step-backs (wrap-around rails!)
  if (hasTerraceRight) {
    box(parent, 3.6, 0.22, d - 0.3, cx + w / 2 + 1.8, y + 0.02, 0, enhancedCedarMat, tag);
    tree(parent, cx + w / 2 + 1.9, y + 0.14, 1.4, 0.88, 1);
    shrub(parent, cx + w / 2 + 1.6, y + 0.14, 2.8, 1.05);
    shrub(parent, cx + w / 2 + 1.6, y + 0.14, -2.2, 0.95);
    box(parent, 3.6, rh, 0.05, cx + w / 2 + 1.8, ry, d / 2 - 0.15, railGlass, tag);
    box(parent, 3.6, rh, 0.05, cx + w / 2 + 1.8, ry, -d / 2 + 0.15, railGlass, tag);
    box(parent, 0.05, rh, d - 0.3, cx + w / 2 + 3.58, ry, 0, railGlass, tag);
  }
  if (hasTerraceLeft) {
    box(parent, 3.6, 0.22, d - 0.3, cx - w / 2 - 1.8, y + 0.02, 0, enhancedCedarMat, tag);
    tree(parent, cx - w / 2 - 1.9, y + 0.14, 1.5, 0.90, 0);
    shrub(parent, cx - w / 2 - 1.5, y + 0.14, 2.8, 1.05);
    shrub(parent, cx - w / 2 - 1.5, y + 0.14, -2.2, 0.95);
    box(parent, 3.6, rh, 0.05, cx - w / 2 - 1.8, ry, d / 2 - 0.15, railGlass, tag);
    box(parent, 3.6, rh, 0.05, cx - w / 2 - 1.8, ry, -d / 2 + 0.15, railGlass, tag);
    box(parent, 0.05, rh, d - 0.3, cx - w / 2 - 3.58, ry, 0, railGlass, tag);
  }
}

function tower() {
  ground();
  buildPoolPodium();
  floorGroups.clear();

  const baseY = 4.02;
  const floorH = 3.0;

  // Signature full-height vertical illuminated glass atrium lantern (visible front & back!)
  const atrH = TOTAL_FLOORS * floorH + 0.85;
  box(root, 2.1, atrH, 7.2, 0.85, baseY + atrH / 2 - 0.1, 0, enhancedSteelMat);
  box(root, 1.65, atrH - 0.2, 0.20, 0.85, baseY + atrH / 2 - 0.1, 3.60, skyLoungeGlowMat);
  box(root, 1.8, atrH - 0.2, 0.14, 0.85, baseY + atrH / 2 - 0.1, 3.74, glass);
  box(root, 1.65, atrH - 0.2, 0.20, 0.85, baseY + atrH / 2 - 0.1, -3.60, skyLoungeGlowMat);
  box(root, 1.8, atrH - 0.2, 0.14, 0.85, baseY + atrH / 2 - 0.1, -3.74, glass);

  // 3 Bold Shifting Cantilevered Volumes across 12 interactive floors!
  for (let f = 1; f <= TOTAL_FLOORS; f++) {
    const y = baseY + (f - 1) * floorH;
    const tag = { floor: f };
    const g = new T.Group();
    g.userData.floor = f;
    root.add(g);
    floorGroups.set(f, g);

    let cx = 0, w = 15.2, d = 8.4;
    if (f >= 5 && f <= 8) { cx = -1.65; w = 13.6; d = 8.1; }      // Mid volume cantilevers LEFT
    else if (f >= 9) { cx = 1.35; w = 11.4; d = 7.8; }             // Upper penthouse stack cantilevers RIGHT

    buildCantileverFloor(
      g, cx, y, floorH, w, d, tag,
      (f * 3 + 1) % 3,
      f === 5, // lush sky terrace on right step-back!
      f === 9  // lush sky terrace on left step-back!
    );

    if (f === 1 || f === 4 || f === 5 || f === 8 || f === 9 || f === 12) {
      label(g, 'F' + f, cx + w / 2 + (f === 5 ? 4.8 : 1.35), y + floorH / 2, d / 2 - 0.5, 0.54, 'gold');
    }
  }

  // Rooftop Sky-Deck, Infinity Plunge Pool & Glowing Cedar Pergola crowning Floor 12 (DIRECTLY CLICKABLE -> Terrace view!)
  const roofY = baseY + TOTAL_FLOORS * floorH;
  const rcx = 1.35, rw = 11.8, rd = 8.0;
  const terraceTag = { terrace: true };
  box(root, rw, 0.34, rd, rcx, roofY + 0.08, 0, enhancedLimestoneMat, terraceTag);
  box(root, rw - 0.2, 0.65, 0.06, rcx, roofY + 0.56, rd / 2 - 0.08, railGlass, terraceTag);
  box(root, rw - 0.2, 0.65, 0.06, rcx, roofY + 0.56, -rd / 2 + 0.08, railGlass, terraceTag);
  // Rooftop plunge pool
  box(root, 4.6, 0.26, 2.4, rcx - 2.6, roofY + 0.32, 1.8, enhancedSteelMat, terraceTag);
  box(root, 4.2, 0.14, 2.0, rcx - 2.6, roofY + 0.42, 1.8, enhancedWaterMat, terraceTag);
  // Architectural steel & cedar-slat illuminated pergola
  for (const px of [rcx + 0.6, rcx + 4.4]) {
    for (const pz of [-2.4, 2.2]) {
      box(root, 0.20, 2.05, 0.20, px, roofY + 1.25, pz, enhancedSteelMat, terraceTag);
    }
  }
  box(root, 4.4, 0.16, 5.2, rcx + 2.5, roofY + 2.28, -0.1, enhancedCedarMat, terraceTag);
  box(root, 4.0, 0.06, 4.6, rcx + 2.5, roofY + 2.18, -0.1, soffitGlowMat, terraceTag);
  // Rooftop trees
  tree(root, rcx - 4.5, roofY + 0.24, -1.6, 0.78, 1);
  shrub(root, rcx - 3.6, roofY + 0.24, -2.6, 0.92);
  label(root, 'TERRACE', rcx, roofY + 3.05, 0, 0.72, 'gold');
}

// ---------- High-Detail Interior Millwork, Furnishings & Walkthrough ----------
function detailedWindow(p, w, h, x, y, z, rotY = 0, theme) {
  const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = rotY; p.add(g);
  const frameMat = mat(theme.metal, 0.32, 0.72);
  // Outer slim matte-black window frame
  box(g, w, 0.07, 0.14, 0, h / 2, 0, frameMat);
  box(g, w, 0.07, 0.14, 0, -h / 2, 0, frameMat);
  box(g, 0.07, h, 0.14, -w / 2, 0, 0, frameMat);
  box(g, 0.07, h, 0.14, w / 2, 0, 0, frameMat);
  // Multi-pane vertical mullions
  const panes = 3;
  for (let i = 1; i < panes; i++) {
    box(g, 0.045, h - 0.06, 0.10, -w / 2 + (w / panes) * i, 0, 0, frameMat);
  }
  box(g, w - 0.06, 0.04, 0.09, 0, h * 0.18, 0, frameMat);
  // Transparent glass pane
  box(g, w - 0.08, h - 0.08, 0.02, 0, 0, 0, glass);
  // Pleated cream drapery curtains flanking window
  const curtainMat = mat(0xf3ede0, 0.85, 0);
  for (const sideSign of [-1, 1]) {
    const cx = sideSign * (w / 2 + 0.14);
    for (let f = 0; f < 4; f++) {
      cylinder(g, 0.055, 0.065, h + 0.18, cx - sideSign * (f * 0.07), -0.02, 0.12 + (f % 2) * 0.04, curtainMat, 8);
    }
  }
}

function woodDoor(p, x, y, z, rotY = 0, h = 2.15, theme) {
  const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = rotY; p.add(g);
  const w = 0.96;
  const woodM = mat(theme.wood, 0.36, 0.08);
  const brassM = mat(theme.brass, 0.22, 0.9);
  // Wide jambs
  box(g, 0.09, h + 0.06, 0.22, -w / 2 - 0.04, h / 2, 0, woodM);
  box(g, 0.09, h + 0.06, 0.22, w / 2 + 0.04, h / 2, 0, woodM);
  box(g, w + 0.16, 0.09, 0.22, 0, h + 0.02, 0, woodM);
  // Door leaf with recessed trim
  box(g, w, h, 0.06, 0, h / 2, 0, woodM);
  box(g, w - 0.18, h - 0.28, 0.075, 0, h / 2, 0, mat(theme.wood, 0.44, 0.06));
  // Brushed brass lever handle
  box(g, 0.06, 0.12, 0.09, w / 2 - 0.14, 1.0, 0.06, brassM);
  box(g, 0.15, 0.025, 0.03, w / 2 - 0.20, 1.0, 0.11, brassM);
}

function addCeilingFan(p, x, y, z, theme) {
  const g = new T.Group(); g.position.set(x, y, z); p.add(g);
  cylinder(g, 0.035, 0.035, 0.32, 0, -0.16, 0, mat(theme.metal, 0.3, 0.7), 8);
  const rotor = new T.Group(); rotor.position.set(0, -0.32, 0); g.add(rotor);
  cylinder(rotor, 0.16, 0.16, 0.10, 0, 0, 0, mat(theme.wood, 0.4, 0.1), 12);
  const bladeMat = mat(theme.wood, 0.45, 0.06);
  for (let i = 0; i < 3; i++) {
    const bg = new T.Group(); bg.rotation.y = (i / 3) * Math.PI * 2;
    box(bg, 0.14, 0.022, 0.85, 0, 0, 0.50, bladeMat);
    rotor.add(bg);
  }
  ceilingFans.push(rotor);
}

function buildStyledApartment(p, beds = 2, tag = null, wallH = 1.25, isWalk = false, halls = 1) {
  const theme = STYLE_PRESETS[interiorStyle];
  const wallMat = mat(theme.wall, 0.82, 0);
  const accentMat = gfxOpts.normalMaps
    ? new T.MeshStandardMaterial({ color: theme.accent, roughness: 0.72, normalMap: velvetNormalTex, normalScale: new T.Vector2(0.7, 0.7) })
    : mat(theme.accent, 0.78, 0);
  const accent2Mat = gfxOpts.normalMaps
    ? new T.MeshStandardMaterial({ color: theme.accent2, roughness: 0.74, normalMap: velvetNormalTex, normalScale: new T.Vector2(0.65, 0.65) })
    : mat(theme.accent2, 0.8, 0);
  const woodM = mat(theme.wood, 0.40, 0.08);
  const cabM = mat(theme.cabinet, 0.42, 0.06);
  const sofaM = gfxOpts.normalMaps
    ? new T.MeshStandardMaterial({ color: theme.sofa, roughness: 0.84, normalMap: velvetNormalTex, normalScale: new T.Vector2(0.45, 0.45) })
    : mat(theme.sofa, 0.88, 0);
  const brassM = mat(theme.brass, 0.22, 0.9);
  const metalM = mat(theme.metal, 0.32, 0.78);
  const rugMat = new T.MeshStandardMaterial({
    map: makeRugTex(theme.rug),
    normalMap: gfxOpts.normalMaps ? weaveNormalTex : null,
    normalScale: new T.Vector2(0.9, 0.9),
    roughness: 0.95
  });
  const artMat = new T.MeshStandardMaterial({ map: makeWavyArtTex('#' + theme.accent.toString(16).padStart(6, '0')), roughness: 0.55 });

  const w = 11, d = 8;
  roundedSlab(p, w, 0.24, d, 0.45, 0, -0.12, 0, tileFloorMat, tag);

  // Exterior skyline vista right outside living & bedroom windows in walk mode
  if (isWalk) {
    const vista = new T.Mesh(new T.PlaneGeometry(36, 16), new T.MeshBasicMaterial({ map: skylineTex, side: T.DoubleSide }));
    vista.position.set(0, 2.2, 13.5);
    p.add(vista);
    const vistaBack = new T.Mesh(new T.PlaneGeometry(36, 16), new T.MeshBasicMaterial({ map: skylineTex, side: T.DoubleSide }));
    vistaBack.position.set(0, 2.2, -13.5);
    p.add(vistaBack);
  }

  // Perimeter & interior partition walls
  const wh = isWalk ? 2.85 : wallH;
  const wBox = (ww, dd, x, z, h = wh) => box(p, ww, h, dd, x, h / 2, z, wallMat);
  wBox(w, 0.16, 0, -4);
  wBox(0.16, d, -5.5, 0);
  wBox(0.16, d, 5.5, 0);
  // Front wall with wide panoramic window openings in walk mode
  if (isWalk) {
    wBox(1.8, 0.16, -4.6, 4);
    wBox(2.2, 0.16, 0, 4);
    wBox(1.8, 0.16, 4.6, 4);
    box(p, 2.8, 0.65, 0.16, -2.5, 0.32, 4, wallMat);
    box(p, 2.8, 0.45, 0.16, -2.5, 2.62, 4, wallMat);
    detailedWindow(p, 2.8, 1.78, -2.5, 1.52, 4.0, 0, theme);
    box(p, 2.6, 0.65, 0.16, 2.4, 0.32, 4, wallMat);
    box(p, 2.6, 0.45, 0.16, 2.4, 2.62, 4, wallMat);
    detailedWindow(p, 2.6, 1.78, 2.4, 1.52, 4.0, 0, theme);
    // Recessed tray ceiling with sage-olive/theme soffit accent
    box(p, w + 0.2, 0.14, d + 0.2, 0, 2.92, 0, wallMat);
    box(p, 4.2, 0.12, 3.6, -3.3, 2.79, 2.1, mat(theme.soffit, 0.78));
    box(p, 4.6, 0.08, 4.0, -3.3, 2.84, 2.1, soffitGlowMat);
    // Recessed warm ceiling downlights
    for (const [lx, lz] of [[-3.3, 2.1], [-0.4, 2.0], [2.8, 2.2], [-3.6, -1.7], [3.6, -1.0]]) {
      const dl = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 0.03, 12), mat(0xfff1d6, 0.2, 0, { emissive: 0xffd188, emissiveIntensity: 1.5 }));
      dl.position.set(lx, 2.84, lz); p.add(dl);
    }
    addCeilingFan(p, -3.3, 2.73, 2.0, theme);
    addCeilingFan(p, -3.65, 2.83, -1.75, theme);
  } else {
    wBox(2.0, 0.14, -4.5, 4, 0.55);
    wBox(0.8, 0.14, 0, 4, 0.55);
    wBox(2.0, 0.14, 4.5, 4, 0.55);
  }

  // Interior partition walls
  wBox(0.14, 4, -1.45, -2);
  wBox(2.6, 0.14, -4.2, 0);
  wBox(0.55, 0.14, -1.75, 0);
  wBox(1.9, 0.14, 4.55, 0);
  wBox(0.35, 0.14, 2.4, 0);
  wBox(0.14, 2.8, 1.65, -2.6);
  wBox(2.5, 0.14, 4.25, -2);
  wBox(0.32, 0.14, 1.9, -2);

  // Tall walnut wood-grained interior doors with brass lever handles
  if (isWalk) {
    woodDoor(p, -2.35, 0, 0, 0, 2.15, theme);
    woodDoor(p, 3.05, 0, 0, 0, 2.15, theme);
    woodDoor(p, 2.38, 0, -2, 0, 2.15, theme);
  }

  // ---- Living Room ----
  // Woven textured area rug
  box(p, 3.2, 0.025, 2.2, -3.35, 0.015, 2.1, rugMat);
  // L-shaped ivory sofa with terracotta accent pillows
  box(p, 2.95, 0.28, 0.96, -3.4, 0.26, 1.15, sofaM);
  box(p, 2.95, 0.62, 0.22, -3.4, 0.52, 0.72, sofaM);
  box(p, 0.95, 0.28, 1.15, -4.4, 0.26, 2.15, sofaM); // L-chaise
  for (let j = 0; j < 3; j++) box(p, 0.88, 0.18, 0.72, -4.3 + j * 0.9, 0.44, 1.18, sofaM);
  // Terracotta & warm accent pillows
  for (const [px, pz, m] of [[-4.15, 0.94, accentMat], [-3.4, 0.94, accent2Mat], [-2.65, 0.94, accentMat], [-4.55, 1.75, accent2Mat]]) {
    const pillow = box(p, 0.44, 0.34, 0.14, px, 0.66, pz, m);
    pillow.rotation.x = 0.24;
  }
  // Round walnut coffee table with decor tray & terracotta vase
  cylinder(p, 0.58, 0.58, 0.06, -3.1, 0.42, 2.35, woodM, 20);
  cylinder(p, 0.28, 0.34, 0.38, -3.1, 0.2, 2.35, metalM, 14);
  cylinder(p, 0.10, 0.14, 0.22, -2.92, 0.56, 2.3, accentMat, 12);
  box(p, 0.34, 0.05, 0.24, -3.28, 0.47, 2.42, mat(0xf6f2e8, 0.6));
  // Floating media console + wall-mounted flat-screen TV
  box(p, 2.35, 0.34, 0.40, -3.45, 0.36, 3.68, woodM);
  box(p, 2.38, 0.05, 0.42, -3.45, 0.54, 3.68, mat(0xf4efe6, 0.3));
  box(p, 1.72, 0.95, 0.06, -3.45, 1.25, 3.82, mat(0x14171a, 0.18, 0.65));
  // Round wavy wall art & side console
  const mirror = cylinder(p, 0.52, 0.52, 0.05, -5.36, 1.55, 1.55, artMat, 24);
  mirror.rotation.z = Math.PI / 2;
  indoorPlant(p, -1.55, 0, 3.45, 1.05);

  // ---- Bedrooms (EXACT count matching 2 BHK vs 3 BHK!) ----
  // Master Bedroom 1 (left rear) with wood paneling & terracotta runner
  box(p, 1.95, 0.28, 2.15, -3.65, 0.21, -1.75, woodM);
  box(p, 1.90, 0.22, 2.04, -3.65, 0.46, -1.75, 0xf6f3ec);
  box(p, 1.94, 0.09, 0.62, -3.65, 0.60, -1.12, accentMat);
  box(p, 2.15, 0.95, 0.12, -3.65, 0.58, -2.82, woodM);
  for (const ax of [-0.46, 0.46]) box(p, 0.64, 0.13, 0.44, -3.65 + ax, 0.65, -2.42, 0xffffff);
  sphere(p, 0.19, -3.65, 0.69, -2.1, accent2Mat, 1.15, 0.95, 0.72);
  for (const s of [-1, 1]) {
    box(p, 0.45, 0.48, 0.44, -3.65 + s * 1.26, 0.24, -2.52, woodM);
    cylinder(p, 0.14, 0.09, 0.24, -3.65 + s * 1.26, 0.60, -2.52, mat(0xfff1d4, 0.35, 0, { emissive: 0xffb85c, emissiveIntensity: 0.6 }));
  }
  box(p, 1.85, 0.025, 1.45, -3.65, 0.02, -0.82, rugMat);

  // Bedroom 2 (right rear)
  box(p, 1.65, 0.28, 2.05, 3.65, 0.21, -0.97, woodM);
  box(p, 1.60, 0.20, 1.95, 3.65, 0.45, -0.97, 0xf6f3ec);
  box(p, 1.62, 0.08, 0.55, 3.65, 0.58, -0.35, accent2Mat);

  // Center bay: Hall 2 (Family Lounge Hall on F12 Penthouse!) OR Bedroom 3 (3 BHK) OR Study Nook (2 BHK)
  if (halls >= 2) {
    // SECOND HALL (Family Lounge Hall!) with sofa, rug, coffee table & TV console
    box(p, 2.55, 0.025, 2.0, 0.08, 0.015, -2.45, rugMat);
    box(p, 2.15, 0.28, 0.85, 0.08, 0.25, -3.15, sofaM);
    box(p, 2.15, 0.58, 0.18, 0.08, 0.50, -3.52, sofaM);
    for (const [px, m] of [[-0.58, accentMat], [0.08, accent2Mat], [0.74, accentMat]]) {
      const pil = box(p, 0.38, 0.30, 0.12, px, 0.62, -3.32, m);
      pil.rotation.x = 0.22;
    }
    cylinder(p, 0.44, 0.44, 0.055, 0.08, 0.40, -2.18, woodM, 18);
    cylinder(p, 0.18, 0.22, 0.36, 0.08, 0.19, -2.18, metalM, 12);
    // Wall-mounted second lounge TV + console
    box(p, 1.45, 0.26, 0.32, 0.08, 0.28, -1.32, woodM);
    box(p, 1.05, 0.58, 0.05, 0.08, 0.88, -1.24, mat(0x14171a, 0.18, 0.65));
  } else if (beds >= 3) {
    // EXACT 3rd Bedroom for 3 BHK
    box(p, 1.42, 0.28, 1.94, 0, 0.21, -2.5, woodM);
    box(p, 1.36, 0.20, 1.84, 0, 0.44, -2.5, 0xf6f3ec);
    box(p, 1.38, 0.07, 0.48, 0, 0.57, -1.95, accentMat);
    box(p, 1.54, 0.72, 0.10, 0, 0.48, -3.45, woodM);
    for (const ax of [-0.32, 0.32]) box(p, 0.44, 0.11, 0.34, ax, 0.61, -3.14, 0xffffff);
  } else {
    // 2 BHK: Clean walk-in wardrobe / study alcove (clearly NOT a 3rd bedroom)
    box(p, 1.35, 0.03, 1.35, 0, 0.02, -2.6, rugMat);
    box(p, 1.50, 0.72, 0.48, 0, 0.36, -3.55, woodM);
    box(p, 0.42, 0.44, 0.42, 0, 0.22, -2.75, accentMat);
    box(p, 0.46, 0.04, 0.30, 0, 0.74, -3.55, mat(0x1f2428, 0.3));
  }

  // ---- Luxury Kitchen (warm cabinets, matte-black sink, brass gooseneck faucet!) ----
  for (let i = 0; i < 5; i++) {
    const kx = -0.8 + i * 0.67;
    box(p, 0.62, 0.78, 0.65, kx, 0.39, 0.45, cabM);
    box(p, 0.65, 0.055, 0.70, kx, 0.81, 0.45, 0xf3eee6); // marble countertop
    box(p, 0.22, 0.032, 0.04, kx, 0.64, 0.79, brassM);
    box(p, 0.61, 0.48, 0.34, kx, isWalk ? 1.95 : 1.48, 0.28, cabM); // upper cabinets
  }
  // Matte-black inset sink + brushed brass gooseneck faucet
  box(p, 0.54, 0.04, 0.40, -0.13, 0.84, 0.45, mat(0x1b1d20, 0.4, 0.6));
  cylinder(p, 0.022, 0.028, 0.30, -0.13, 1.0, 0.28, brassM, 8);
  box(p, 0.032, 0.032, 0.16, -0.13, 1.14, 0.35, brassM);
  // Dark induction hob
  box(p, 0.58, 0.02, 0.46, 1.88, 0.85, 0.45, mat(0x16181a, 0.12, 0.7));
  // Tall integrated fridge
  box(p, 0.68, 1.95, 0.68, 2.75, 0.97, 0.45, metalM);

  // ---- Dining ----
  box(p, 1.72, 0.075, 0.96, 2.9, 0.80, 2.65, woodM);
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    box(p, 0.075, 0.78, 0.075, 2.9 + a * 0.72, 0.39, 2.65 + b * 0.38, metalM);
    box(p, 0.46, 0.08, 0.46, 2.9 + a * 0.48, 0.47, 2.65 + b * 0.74, sofaM);
    box(p, 0.46, 0.48, 0.07, 2.9 + a * 0.48, 0.69, 2.65 + b * 0.94, accent2Mat);
  }
  cylinder(p, 0.12, 0.08, 0.24, 2.9, 0.95, 2.65, accentMat, 12);
  indoorPlant(p, 4.9, 0, 3.25, 0.92);

  // ---- Bathroom ----
  box(p, 2.0, 0.02, 1.8, 3.7, 0.02, -3.03, 0xd4cec2);
  box(p, 0.68, 0.55, 0.46, 3.15, 0.28, -3.51, woodM);
  box(p, 0.67, 0.06, 0.46, 3.15, 0.58, -3.51, 0xffffff);
  cylinder(p, 0.18, 0.23, 0.37, 4.26, 0.21, -2.68, 0xf6f4ef);
  sphere(p, 0.22, 4.26, 0.43, -2.68, 0xffffff, 1, 0.35, 1.3);
  box(p, 0.75, 0.035, 0.72, 4.2, 0.04, -3.53, 0x8ca2a3);
  box(p, 0.03, 1.5, 0.7, 3.82, 0.76, -3.53, glass);

  // ---- Curved Champagne-Bronze Balcony ----
  roundedSlab(p, 9.8, 0.18, 1.35, 0.45, 0, -0.05, 4.65, bronzeMat);
  box(p, 9.4, 0.68, 0.055, 0, 0.39, 5.26, railGlass);
  box(p, 9.4, 0.05, 0.075, 0, 0.75, 5.26, bronzeTrimMat);
  for (const bx of [-4.0, 3.9]) {
    box(p, 1.25, 0.28, 0.42, bx, 0.16, 4.65, bronzeDarkMat);
    for (let i = 0; i < 4; i++) sphere(p, 0.17, bx - 0.4 + i * 0.26, 0.40, 4.65, 0x4a6f3a, 1, 1.2, 1);
  }
}

function floorplan() {
  const isPH = floor === TOTAL_FLOORS;
  roundedSlab(root, 26.8, 0.32, 12.6, 1.2, 0, -0.34, 0, bronzeDarkMat);
  box(root, 2.7, 0.24, 9.1, 0, -0.06, 0, 0xcabfae);
  box(root, 2.1, 0.15, 2.7, 0, 0.02, -4.2, bronzeMat);
  label(root, 'LIFT', 0, 0.67, -3, 0.68, 'gold');
  for (const [i, x] of [[0, -7.05], [1, 7.05]]) {
    const g = new T.Group(); g.position.x = x; root.add(g);
    const unitBeds = isPH ? 2 : (i ? 3 : 2);
    const unitHalls = isPH ? 2 : 1;
    buildStyledApartment(g, unitBeds, { unit: i ? 'B' : 'A' }, 0.56, false, unitHalls);
    const hitmesh = box(g, 11.1, 0.015, 9.3, 0, 0.93, 0.5, new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), { unit: i ? 'B' : 'A' });
    hitmesh.castShadow = false; hitmesh.receiveShadow = false;
    const tagText = isPH ? (i ? 'B · 2 HALL PH' : 'A · 2 HALL PH') : (i ? 'B · 3 BHK' : 'A · 2 BHK');
    label(g, tagText, 0, 2, 0, 1.25, 'gold');
  }
  label(root, isPH ? 'FLOOR 12 · PENTHOUSE' : 'FLOOR ' + floor, 0, 0.85, 5.6, 1.05, 'gold');
}

function interior() {
  ceilingFans = [];
  walkMarker = null;
  floorPlaneMesh = null;
  const isPH = floor === TOTAL_FLOORS;
  const unitBeds = isPH ? 2 : (unit === 'B' ? 3 : 2);
  const unitHalls = isPH ? 2 : 1;
  const isWalk = interiorView === 'walk';
  buildStyledApartment(root, unitBeds, null, 1.28, isWalk, unitHalls);
  if (isWalk) {
    // Invisible floor raycast plane for Google-Maps-style double-click navigation
    floorPlaneMesh = new T.Mesh(
      new T.PlaneGeometry(10.6, 8.8),
      new T.MeshBasicMaterial({ visible: false, side: T.DoubleSide })
    );
    floorPlaneMesh.rotation.x = -Math.PI / 2;
    floorPlaneMesh.position.set(0, 0.03, 0.45);
    root.add(floorPlaneMesh);

    // Subtle champagne-gold Google Street View hover reticle ring on the floor
    walkMarker = new T.Mesh(
      new T.RingGeometry(0.24, 0.34, 28),
      new T.MeshBasicMaterial({ color: 0xdfb985, transparent: true, opacity: 0.78, side: T.DoubleSide, depthTest: false })
    );
    walkMarker.rotation.x = -Math.PI / 2;
    walkMarker.position.set(0, 0.06, 0);
    walkMarker.visible = false;
    root.add(walkMarker);
  }
  if (!isWalk) {
    label(root, isPH ? 'HALL 1 · LIVING' : 'LIVING HALL', -3.3, 1.65, 1.6, 0.56, 'gold');
    label(root, 'DINING', 2.9, 1.65, 2.7, 0.56, 'gold');
    label(root, 'BEDROOM 1', -3.6, 1.65, -1.7, 0.56, 'gold');
    label(root, 'BEDROOM 2', 3.6, 1.65, -1.0, 0.56, 'gold');
    if (unitHalls >= 2) label(root, 'HALL 2 · LOUNGE', 0.1, 1.75, -2.4, 0.58, 'gold');
    else if (unitBeds >= 3) label(root, 'BEDROOM 3', 0, 1.65, -2.5, 0.56, 'gold');
    else label(root, 'STUDY', 0, 1.65, -2.7, 0.50, 'gold');
    label(root, 'KITCHEN', 0.4, 1.8, 0.7, 0.56, 'gold');
    label(root, 'BALCONY', 0.2, 1.1, 4.8, 0.56, 'gold');
  }
}

// ---------- Dedicated Detailed 3D Rooftop Terrace Sky-Deck View ----------
function terraceScene() {
  waterRings = [];
  const tw = 22, td = 14;
  // Honed limestone & stone masonry deck slab
  roundedSlab(root, tw, 0.45, td, 1.1, 0, -0.22, 0, gfxOpts.stoneTex ? stonePlazaMat : limestoneMat);
  // Warm cedar sun-deck zone along front-left
  box(root, 10.5, 0.10, 8.2, -5.2, 0.04, 1.8, enhancedCedarMat);
  // Lift & stair core pavilion on rear-left
  box(root, 4.2, 3.0, 4.0, -7.8, 1.5, -4.2, enhancedSteelMat);
  box(root, 3.2, 2.4, 0.14, -7.8, 1.3, -2.18, lobbyGlowMat);
  box(root, 4.5, 0.22, 4.3, -7.8, 3.08, -4.2, enhancedLimestoneMat);
  label(root, 'LIFT CORE', -7.8, 3.65, -4.2, 0.62, 'gold');

  // Infinity plunge pool with glowing water, shimmer lines & steps
  box(root, 8.6, 0.36, 4.8, -4.6, 0.16, 2.2, enhancedSteelMat);
  box(root, 8.0, 0.18, 4.2, -4.6, 0.29, 2.2, enhancedWaterMat);
  for (let i = 0; i < 3; i++) {
    const line = new T.Mesh(new T.PlaneGeometry(6.4 - i * 0.9, 0.12), new T.MeshBasicMaterial({ color: 0xbef5fb, transparent: true, opacity: 0.45, side: T.DoubleSide }));
    line.rotation.x = -Math.PI / 2; line.position.set(-4.6, 0.40, 1.1 + i * 1.1); line.userData.phase = i * 1.9;
    root.add(line); waterRings.push(line);
  }
  label(root, 'INFINITY POOL', -4.6, 1.25, 2.2, 0.62, 'gold');

  // Poolside sun loungers & umbrellas
  for (const lx of [-7.4, -5.6, -3.8]) {
    box(root, 0.85, 0.16, 2.0, lx, 0.18, -1.35, enhancedLimestoneMat);
    box(root, 0.82, 0.32, 0.42, lx, 0.32, -2.1, mat(0xb85a36, 0.78));
  }
  for (const ux of [-6.5, -4.7]) {
    cylinder(root, 0.04, 0.05, 2.35, ux, 1.18, -1.65, enhancedSteelMat, 8);
    cylinder(root, 1.35, 0.15, 0.32, ux, 2.35, -1.65, mat(0xf4efe6, 0.85), 12);
  }

  // Illuminated Cedar-Slat Pergola Lounge on right side
  const px0 = 5.4, pz0 = -0.4;
  for (const dx of [-3.6, 3.6]) for (const dz of [-3.4, 3.4]) {
    box(root, 0.24, 3.1, 0.24, px0 + dx, 1.55, pz0 + dz, enhancedSteelMat);
  }
  box(root, 8.2, 0.20, 7.6, px0, 3.18, pz0, enhancedLimestoneMat);
  for (let s = -3.0; s <= 3.0; s += 0.65) {
    box(root, 7.4, 0.10, 0.24, px0, 3.02, pz0 + s, enhancedCedarMat);
  }
  box(root, 6.8, 0.06, 6.2, px0, 3.08, pz0, soffitGlowMat);
  // Outdoor sectional sofa & fire-pit table under pergola
  box(root, 4.4, 0.42, 1.25, px0, 0.28, pz0 - 1.55, mat(0xf0ece2, 0.85));
  box(root, 1.25, 0.42, 3.2, px0 + 1.85, 0.28, pz0 - 0.1, mat(0xf0ece2, 0.85));
  box(root, 1.85, 0.36, 1.15, px0 - 0.35, 0.22, pz0 + 0.25, enhancedSteelMat);
  box(root, 0.72, 0.08, 0.48, px0 - 0.35, 0.44, pz0 + 0.25, mat(0xffaa44, 0.2, 0, { emissive: 0xff8822, emissiveIntensity: 1.8 }));
  label(root, 'PERGOLA LOUNGE', px0, 3.85, pz0, 0.66, 'gold');

  // Landscaped Sky Garden planters with alpha-mapped trees & warm bollards
  for (const [gx, gz, gs] of [[0.2, -4.6, 1.05], [3.6, -5.4, 0.92], [8.8, -4.8, 0.98], [8.8, 4.8, 0.90], [-1.2, 5.4, 0.85], [-9.2, 4.6, 0.95]]) {
    box(root, 1.75, 0.45, 1.75, gx, 0.22, gz, gfxOpts.stoneTex ? stonePlazaMat : enhancedSteelMat);
    tree(root, gx, 0.42, gz, gs, gx > 0 ? 1 : 0);
  }
  for (let bx = -9; bx <= 9; bx += 3) {
    const b = new T.Mesh(new T.BoxGeometry(0.16, 0.48, 0.16), mat(0xffe4b8, 0.2, 0, { emissive: 0xffa844, emissiveIntensity: 1.5 }));
    b.position.set(bx, 0.24, 6.4); root.add(b);
  }
  // Wrap-around 360° glass parapet with brushed champagne handrail
  const rh = 0.92, ry = 0.48, capY = 0.96;
  box(root, tw - 0.2, rh, 0.06, 0, ry, td / 2 - 0.12, railGlass);
  box(root, tw - 0.2, rh, 0.06, 0, ry, -td / 2 + 0.12, railGlass);
  box(root, 0.06, rh, td - 0.2, tw / 2 - 0.12, ry, 0, railGlass);
  box(root, 0.06, rh, td - 0.2, -tw / 2 + 0.12, ry, 0, railGlass);
  box(root, tw - 0.1, 0.06, 0.10, 0, capY, td / 2 - 0.12, brushedChampagneMat);
  box(root, tw - 0.1, 0.06, 0.10, 0, capY, -td / 2 + 0.12, brushedChampagneMat);
  box(root, 0.10, 0.06, td - 0.1, tw / 2 - 0.12, capY, 0, brushedChampagneMat);
  box(root, 0.10, 0.06, td - 0.1, -tw / 2 + 0.12, capY, 0, brushedChampagneMat);
}

// ---------- UI Side Panel ----------
function drawPanel() {
  const isPH = floor === TOTAL_FLOORS;
  document.querySelector('#viewer-tip').textContent =
    mode === 'building' ? 'Click any floor or Terrace · drag 360°.' :
    mode === 'terrace' ? 'Rotate 360° around the Rooftop Sky-Deck.' :
    mode === 'floor' ? 'Select a residence to step inside.' :
    interiorView === 'walk' ? 'Drag to look · Double-click floor to walk · WASD.' :
    'Rotate cutaway or switch to Walk Inside.';

  document.querySelector('#view-label').textContent =
    mode === 'building' ? `Exterior · ${TOTAL_FLOORS} floors + Terrace` :
    mode === 'terrace' ? 'Rooftop Terrace · Pool, Pergola & Sky Garden' :
    mode === 'floor' ? (isPH ? 'Floor 12 · 2-Hall Penthouse Residences' : `Floor ${floor} · 2 BHK & 3 BHK`) :
    `Apt ${floor}0${unit === 'A' ? 1 : 2} · ${isPH ? '2 Halls + 2 BHK PH' : (unit === 'A' ? '2 BHK' : '3 BHK')} (${STYLE_PRESETS[interiorStyle].name})`;

  crumb.innerHTML =
    '<button data-go="building">Aurevia Cantilever</button>' +
    (mode === 'terrace' ? ' / Rooftop Terrace' : '') +
    (floor ? ` / <button data-go="floor">Floor ${floor}</button>` : '') +
    (unit ? ` / Apartment ${floor}0${unit === 'A' ? 1 : 2}` : '');

  if (mode === 'building') {
    side.innerHTML =
      '<div class="step">Select a floor or terrace</div>' +
      '<h3>Aurevia Cantilever</h3>' +
      '<p>Accurate room layouts: <strong>2 BHK</strong>, <strong>3 BHK</strong>, <strong>Floor 12 Penthouse (2 Halls)</strong>, and clickable <strong>Rooftop Terrace</strong>.</p>' +
      '<div class="floor-list">' +
      Array.from({ length: TOTAL_FLOORS }, (_, i) => {
        const fn = i + 1;
        const badge = fn === 5 || fn === 9 ? ' 🌿' : (fn === 12 ? ' ★' : '');
        return `<button data-floor="${fn}">Floor ${fn}${badge}</button>`;
      }).join('') +
      '<button data-terrace="1" style="grid-column:1/-1;background:var(--forest);color:#f3d5a5;border-color:var(--forest)">★ Rooftop Terrace (Pool &amp; Pergola)</button>' +
      '</div>' +
      '<img class="tour-img" src="assets/tower.jpg" alt="Architectural inspiration">' +
      '<span class="notice">F1–11: 2 BHK &amp; 3 BHK · F12: 2-Hall Penthouse · Rooftop Terrace</span>';
  }
  if (mode === 'terrace') {
    side.innerHTML =
      '<div class="step">Rooftop Sky-Deck</div>' +
      '<h3>Terrace Level</h3>' +
      '<div class="facts"><div class="fact">Pool<strong>Infinity Plunge</strong></div><div class="fact">Lounge<strong>Cedar Pergola</strong></div></div>' +
      '<p>Explore the private rooftop terrace featuring an illuminated infinity plunge pool, fire-pit pergola lounge, sun deck, and sky garden.</p>' +
      '<div class="room-controls" aria-label="Explore terrace">' +
      '<button data-tzone="full" class="active">Full Terrace</button>' +
      '<button data-tzone="pool">Infinity Pool</button>' +
      '<button data-tzone="pergola">Pergola Lounge</button>' +
      '<button data-tzone="garden">Sky Garden</button>' +
      '</div>' +
      '<a class="btn" href="contact.html?property=grove&unit=terrace">Book a rooftop visit</a>' +
      '<button class="btn outline" data-go="building">Back to building</button>';
  }
  if (mode === 'floor') {
    side.innerHTML =
      '<div class="step">Select an apartment</div>' +
      `<h3>${isPH ? 'Floor 12 · Penthouse' : 'Floor ' + floor}</h3>` +
      '<p>Click a home on the cutaway floor layout or select a configuration.</p>' +
      (isPH
        ? `<button class="unitbtn" data-unit="A">Penthouse 1201<br><strong>2 Halls</strong> + 2 BHK · 2,140 sq.ft.<br><span class="status">Main Hall + Family Lounge</span></button>` +
          `<button class="unitbtn" data-unit="B">Penthouse 1202<br><strong>2 Halls</strong> + 2 BHK · 2,260 sq.ft.<br><span class="status">Main Hall + Family Lounge</span></button>`
        : `<button class="unitbtn" data-unit="A">Apartment ${floor}01<br>2 BHK · 1 Hall · 1,180 sq.ft.<br><span class="status">2 Bedrooms + Study</span></button>` +
          `<button class="unitbtn" data-unit="B">Apartment ${floor}02<br>3 BHK · 1 Hall · 1,860 sq.ft.<br><span class="status">3 Full Bedrooms</span></button>`) +
      '<button class="btn outline" data-go="building">Back to building</button>';
  }
  if (mode === 'interior') {
    const swatches = Object.entries(STYLE_PRESETS).map(([k, v]) =>
      `<button data-style="${k}" class="${interiorStyle === k ? 'active' : ''}"><span class="dot" style="background:${v.dot}"></span>${v.name}</button>`
    ).join('');
    const bedsLabel = isPH ? '2 + 2 Halls' : (unit === 'A' ? '2 BHK' : '3 BHK');
    const areaLabel = isPH ? (unit === 'A' ? '2,140' : '2,260') : (unit === 'A' ? '1,180' : '1,860');
    const extraRoomBtn = isPH
      ? '<button data-room="hall2">Hall 2 (Lounge)</button>'
      : (unit === 'B' ? '<button data-room="bed3">Bedroom 3</button>' : '<button data-room="study">Study</button>');
    side.innerHTML =
      '<div class="step">Inside your apartment</div>' +
      `<h3>${isPH ? 'Penthouse' : 'Apartment'} ${floor}0${unit === 'A' ? 1 : 2}</h3>` +
      `<div class="facts"><div class="fact">Layout<strong>${bedsLabel}</strong></div><div class="fact">Concept area<strong>${areaLabel} sq.ft.</strong></div></div>` +
      `<div class="mode-toggle"><button data-iview="cutaway" class="${interiorView === 'cutaway' ? 'active' : ''}">Cutaway 3D</button><button data-iview="walk" class="${interiorView === 'walk' ? 'active' : ''}">Walk Inside</button></div>` +
      '<div class="step" style="margin-top:6px">Interior style</div>' +
      `<div class="style-swatches">${swatches}</div>` +
      `<div class="room-controls" aria-label="Explore rooms"><button data-room="full" class="active">Hall 1</button>${extraRoomBtn}<button data-room="bedroom">Bedroom 1</button><button data-room="kitchen">Kitchen</button><button data-room="dining">Dining</button><button data-room="overview">Overview</button></div>` +
      `<a class="btn" href="contact.html?property=grove&unit=${floor}0${unit === 'A' ? 1 : 2}">Enquire about this unit</a>` +
      '<button class="btn outline" data-go="floor">Back to floor</button>';
  }

  document.querySelectorAll('[data-floor]').forEach(b => b.onclick = () => { floor = Number(b.dataset.floor); unit = ''; change('floor'); });
  document.querySelectorAll('[data-terrace]').forEach(b => b.onclick = () => { floor = 0; unit = ''; change('terrace'); });
  document.querySelectorAll('[data-unit]').forEach(b => b.onclick = () => { unit = b.dataset.unit; interiorView = 'walk'; change('interior'); });
  document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { if (b.dataset.go === 'building') { floor = 0; unit = ''; } else unit = ''; change(b.dataset.go); });
  document.querySelectorAll('[data-iview]').forEach(b => b.onclick = () => { interiorView = b.dataset.iview; change('interior'); });
  document.querySelectorAll('[data-style]').forEach(b => b.onclick = () => { interiorStyle = b.dataset.style; change('interior'); });

  const terraceZones = {
    full: { view: [0, 0.4, 0], dist: 31, yaw: 0.42, pitch: 0.56 },
    pool: { view: [-4.6, 0.4, 2.2], dist: 14, yaw: 0.35, pitch: 0.45 },
    pergola: { view: [5.4, 1.2, -0.4], dist: 15, yaw: -0.55, pitch: 0.35 },
    garden: { view: [1.5, 0.8, -4.6], dist: 16, yaw: 0.2, pitch: 0.42 }
  };
  document.querySelectorAll('[data-tzone]').forEach(b => b.onclick = () => {
    const z = terraceZones[b.dataset.tzone] || terraceZones.full;
    goal.set(...z.view); goalDist = z.dist; yaw = z.yaw; pitch = z.pitch; dirty = true;
    document.querySelectorAll('[data-tzone]').forEach(x => x.classList.toggle('active', x === b));
  });

  const walkSpots = {
    full: { pos: [-1.75, 1.52, 0.55], yaw: 2.58, pitch: -0.05 },
    hall2: { pos: [0.05, 1.52, -1.2], yaw: 0.0, pitch: -0.08 },
    bed3: { pos: [0.1, 1.52, -1.1], yaw: 0.0, pitch: -0.1 },
    study: { pos: [0.05, 1.52, -1.3], yaw: 0.0, pitch: -0.1 },
    bedroom: { pos: [-2.1, 1.52, -0.35], yaw: 0.72, pitch: -0.08 },
    kitchen: { pos: [0.35, 1.52, 2.95], yaw: -0.08, pitch: -0.09 },
    dining: { pos: [1.35, 1.52, 1.15], yaw: 2.55, pitch: -0.10 },
    balcony: { pos: [-0.2, 1.52, 4.70], yaw: 3.14, pitch: -0.04 },
    overview: { pos: [0, 1.52, 2.8], yaw: 3.14, pitch: -0.10 }
  };
  const cutSpots = {
    full: { view: [-3.4, 0.3, 2.1], distance: 10 },
    hall2: { view: [0.08, 0.4, -2.4], distance: 9 },
    bed3: { view: [0, 0.4, -2.5], distance: 9 },
    study: { view: [0, 0.4, -2.7], distance: 9 },
    bedroom: { view: [-3.65, 0.3, -1.7], distance: 10 },
    kitchen: { view: [0.6, 0.4, 0.5], distance: 10 },
    dining: { view: [2.9, 0.3, 2.7], distance: 10 },
    balcony: { view: [0, 0.3, 4.3], distance: 10 },
    overview: { view: [0, 0, 0], distance: 21 }
  };
  document.querySelectorAll('[data-room]').forEach(b => b.onclick = () => {
    const k = b.dataset.room;
    if (k === 'overview' && interiorView === 'walk') { interiorView = 'cutaway'; change('interior'); return; }
    if (interiorView === 'walk') {
      const sp = walkSpots[k] || walkSpots.full;
      walkPos.set(...sp.pos); walkGoal.set(...sp.pos); walkYaw = sp.yaw; walkPitch = sp.pitch;
    } else {
      const r = cutSpots[k] || cutSpots.overview;
      goal.set(...r.view); goalDist = r.distance; yaw = 0.62; pitch = 0.78;
    }
    dirty = true;
    document.querySelectorAll('[data-room]').forEach(x => x.classList.toggle('active', x === b));
  });
}

function setHoverFloor(nextFloor) {
  if (hoveredFloor === nextFloor) return;
  if (hoveredFloor && floorGroups.has(hoveredFloor)) floorGroups.get(hoveredFloor).scale.setScalar(1);
  hoveredFloor = nextFloor;
  if (hoveredFloor && floorGroups.has(hoveredFloor)) floorGroups.get(hoveredFloor).scale.set(1.018, 1.0, 1.018);
  dirty = true;
}

function syncCameraNow() {
  if (!camera) return;
  if (mode === 'interior' && interiorView === 'walk') {
    camera.fov = 62;
    camera.updateProjectionMatrix();
    camera.position.copy(walkPos);
    const lookX = walkPos.x + Math.sin(walkYaw) * Math.cos(walkPitch);
    const lookY = walkPos.y + Math.sin(walkPitch);
    const lookZ = walkPos.z - Math.cos(walkYaw) * Math.cos(walkPitch);
    camera.lookAt(lookX, lookY, lookZ);
  } else {
    camera.fov = 38;
    camera.updateProjectionMatrix();
    camera.position.set(
      target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      Math.max(1.2, target.y + Math.sin(pitch) * dist),
      target.z + Math.cos(yaw) * Math.cos(pitch) * dist
    );
    camera.lookAt(target);
  }
}

function change(next) {
  mode = next; topView = false; hoveredFloor = 0; dirty = true;
  drawPanel();
  if (!renderer) return;
  if (root) {
    scene.remove(root);
    root.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); }
    });
  }
  root = new T.Group(); scene.add(root);
  pickable = []; waterRings = []; ceilingFans = []; skyMesh = null;

  if (mode === 'building') {
    tower();
    goal.set(0, 11.4, 0); goalDist = canvas.clientWidth < 520 ? 64 : 56; yaw = 0.42; pitch = 0.14;
  } else if (mode === 'terrace') {
    scene.fog = null; terraceScene();
    goal.set(0, 0.4, 0); goalDist = canvas.clientWidth < 520 ? 38 : 31; yaw = 0.42; pitch = 0.56;
  } else if (mode === 'floor') {
    scene.fog = null; floorplan();
    goal.set(0, 0, 0); goalDist = canvas.clientWidth < 520 ? 45 : 35; yaw = 0.12; pitch = 1.05;
  } else {
    scene.fog = null; interior();
    if (interiorView === 'walk') {
      walkPos.set(-1.75, 1.52, 0.55); walkGoal.set(-1.75, 1.52, 0.55); walkYaw = 2.58; walkPitch = -0.05;
    } else {
      goal.set(0, 0, 0); goalDist = canvas.clientWidth < 520 ? 24 : 21; yaw = 0.62; pitch = 0.84;
    }
  }
  target.copy(goal); dist = goalDist;
  applyTimeOfDay(tod, false);
  syncCameraNow();
  renderer.render(scene, camera);
}

drawPanel();

function canRender() {
  if (document.hidden || !viewerVisible || !renderer || !root) return false;
  if (autoTour || walkPos.distanceTo(walkGoal) > 0.01 || Math.abs(yawVel) > 0.0002 || Math.abs(pitchVel) > 0.0002 || (mode === 'building' && waterRings.length) || (mode === 'interior' && ceilingFans.length) || keysPressed.size > 0) return true;
  const key = [yaw.toFixed(4), pitch.toFixed(4), dist.toFixed(3), goalDist.toFixed(3), target.x.toFixed(3), target.y.toFixed(3), target.z.toFixed(3), walkPos.x.toFixed(3), walkPos.z.toFixed(3), walkYaw.toFixed(4), walkPitch.toFixed(4), canvas.clientWidth, canvas.clientHeight, mode, floor, unit, interiorView, interiorStyle, tod.toFixed(2), hoveredFloor].join('/');
  if (!dirty && key === lastRenderKey) return false;
  lastRenderKey = key; dirty = false;
  return true;
}

function createRenderer(c) {
  const attempts = [
    { canvas: c, antialias: true, alpha: false, powerPreference: 'high-performance' },
    { canvas: c, antialias: false, alpha: false, powerPreference: 'default' },
    { canvas: c, antialias: false, alpha: true }
  ];
  let lastErr;
  for (const opts of attempts) {
    try { return new T.WebGLRenderer(opts); } catch (err) { lastErr = err; }
  }
  throw lastErr;
}

try {
  renderer = createRenderer(canvas);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2.0));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;
  renderer.outputColorSpace = T.SRGBColorSpace;

  scene = new T.Scene();
  try {
    const pmrem = new T.PMREMGenerator(renderer);
    const envTex = makeSkyTexForTod(0.68);
    envRT = pmrem.fromEquirectangular(envTex);
    scene.environment = envRT.texture;
    envTex.dispose(); pmrem.dispose();
  } catch (envErr) {
    console.warn('PMREM environment fallback:', envErr);
  }

  camera = new T.PerspectiveCamera(38, 1, 0.15, 240);
  hemiLight = new T.HemisphereLight(0xaecae8, 0x5d4c37, 1.15);
  scene.add(hemiLight);

  sunLight = new T.DirectionalLight(0xffcf93, 3.1);
  sunLight.position.set(-24, 22, 18);
  sunLight.castShadow = true;
  const maxShadow = (renderer.capabilities?.maxTextureSize || 2048) >= 2048 ? 2048 : 1024;
  sunLight.shadow.mapSize.set(maxShadow, maxShadow);
  Object.assign(sunLight.shadow.camera, { left: -28, right: 28, top: 34, bottom: -18, near: 1, far: 95 });
  sunLight.shadow.bias = -0.00045;
  scene.add(sunLight);

  rimLight = new T.DirectionalLight(0x8bb6df, 0.95);
  rimLight.position.set(22, 16, -20);
  scene.add(rimLight);

  lobbyPt = new T.PointLight(0xffaa48, 12, 14, 1.5); lobbyPt.position.set(0, 2.6, 5.2); scene.add(lobbyPt);
  loungePt = new T.PointLight(0xffb04c, 16, 15, 1.4); loungePt.position.set(3.2, 12.6, 4.4); scene.add(loungePt);
  indoorPt1 = new T.PointLight(0xffe0b5, 8, 14, 1.2); indoorPt1.position.set(-3.2, 2.5, 2.0); scene.add(indoorPt1);
  indoorPt2 = new T.PointLight(0xffe6c2, 6, 14, 1.2); indoorPt2.position.set(2.8, 2.5, -1.0); scene.add(indoorPt2);

  change('building');
  if (Number.isInteger(initialFloor) && initialFloor >= 1 && initialFloor <= TOTAL_FLOORS) {
    floor = initialFloor;
    unit = initialUnit === 'A' || initialUnit === 'B' ? initialUnit : '';
    if (unit) interiorView = 'walk';
    change(unit ? 'interior' : 'floor');
  }

  const resize = () => {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  function render(now = 0) {
    requestAnimationFrame(render);
    if (!canRender()) return;

    if (mode === 'interior' && interiorView === 'walk') {
      const spd = 0.085;
      const fx = Math.sin(walkYaw), fz = -Math.cos(walkYaw);
      const rx = Math.cos(walkYaw), rz = Math.sin(walkYaw);
      let movedKey = false;
      if (keysPressed.has('w') || keysPressed.has('arrowup')) { walkPos.x += fx * spd; walkPos.z += fz * spd; movedKey = true; }
      if (keysPressed.has('s') || keysPressed.has('arrowdown')) { walkPos.x -= fx * spd; walkPos.z -= fz * spd; movedKey = true; }
      if (keysPressed.has('d') || keysPressed.has('arrowright')) { walkPos.x += rx * spd; walkPos.z += rz * spd; movedKey = true; }
      if (keysPressed.has('a') || keysPressed.has('arrowleft')) { walkPos.x -= rx * spd; walkPos.z -= rz * spd; movedKey = true; }
      if (keysPressed.has('q')) walkYaw -= 0.04;
      if (keysPressed.has('e')) walkYaw += 0.04;
      if (movedKey) {
        walkPos.x = Math.max(-5.1, Math.min(5.1, walkPos.x));
        walkPos.z = Math.max(-3.6, Math.min(4.9, walkPos.z));
        walkGoal.copy(walkPos);
      } else if (walkPos.distanceTo(walkGoal) > 0.01) {
        // Smooth Google-Street-View-style glide toward double-clicked spot!
        walkPos.lerp(walkGoal, 0.14);
      }
      for (const fan of ceilingFans) fan.rotation.y += 0.06;
    } else {
      if (autoTour) {
        yaw += 0.0042;
      } else if (!drag) {
        yaw += yawVel;
        pitch = Math.min(1.48, Math.max(0.04, pitch + pitchVel));
        yawVel *= 0.92;
        pitchVel *= 0.88;
      }
      target.lerp(goal, 0.09);
      dist += (goalDist - dist) * 0.09;
      if (target.distanceTo(goal) < 0.005) target.copy(goal);
      if (Math.abs(dist - goalDist) < 0.005) dist = goalDist;
    }

    if (mode === 'building' && waterRings.length || mode === 'terrace' && waterRings.length) {
      const t = now * 0.0012;
      for (const line of waterRings) {
        line.position.x = (mode === 'terrace' ? -4.6 : 0) + Math.sin(t + line.userData.phase) * 0.55;
        line.material.opacity = 0.22 + (Math.sin(t * 1.4 + line.userData.phase) * 0.5 + 0.5) * 0.28;
      }
    }

    syncCameraNow();
    renderer.render(scene, camera);
  }
  render();
} catch (e) {
  console.warn('WebGL unavailable, switching to architectural 2D fallback:', e);
  renderer = null;
  const errEl = document.querySelector('#model-error');
  if (errEl) errEl.classList.add('hidden');
  startFallback2D();
}

function startFallback2D() {
  const fresh = canvas.cloneNode(false);
  fresh.removeAttribute('data-engine');
  canvas.replaceWith(fresh);
  canvas = fresh;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const errEl = document.querySelector('#model-error');
    if (errEl) errEl.classList.remove('hidden');
    return;
  }
  let tilt = 0.25, dragging = false, lastX = 0, moved2d = false;
  const draw = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.save();
    ctx.scale(dpr, dpr);
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#4f7396');
    grad.addColorStop(0.55, '#b8b7b0');
    grad.addColorStop(0.85, '#e8c496');
    grad.addColorStop(1, '#313a32');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5, baseY = h * 0.84;
    if (mode === 'building' || mode === 'terrace') {
      const bw = Math.min(w * 0.42, 270), fh = Math.min((h * 0.62) / (TOTAL_FLOORS + 1.5), 32);
      const skew = Math.sin(tilt) * 28;
      // Ground podium
      ctx.fillStyle = '#25392f';
      ctx.fillRect(cx - bw * 0.68, baseY - 14, bw * 1.36, 18);
      for (let f = 1; f <= TOTAL_FLOORS; f++) {
        const y = baseY - 16 - f * fh;
        const offset = (f % 3 === 0 ? 12 : f % 2 === 0 ? -8 : 4) + skew * (f / TOTAL_FLOORS) * 0.35;
        const active = f === floor || f === hoveredFloor;
        ctx.fillStyle = active ? '#dfb985' : '#f2ede2';
        ctx.strokeStyle = active ? '#15382e' : '#8b958a';
        ctx.lineWidth = active ? 2 : 1;
        ctx.beginPath();
        ctx.rect(cx - bw * 0.5 + offset, y, bw, fh - 3);
        ctx.fill();
        ctx.stroke();
        // Glass ribbon
        ctx.fillStyle = active ? '#1d4638' : '#3d6370';
        ctx.fillRect(cx - bw * 0.45 + offset, y + 4, bw * 0.9, Math.max(4, fh - 11));
        ctx.fillStyle = active ? '#15382e' : '#2a3d34';
        ctx.font = '600 11px "Instrument Sans", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('F' + f, cx - bw * 0.5 + offset - 8, y + fh * 0.62);
      }
      // Rooftop terrace
      const ty = baseY - 16 - (TOTAL_FLOORS + 0.8) * fh;
      ctx.fillStyle = mode === 'terrace' ? '#dfb985' : '#2f5a47';
      ctx.fillRect(cx - bw * 0.52 + skew * 0.35, ty, bw * 1.04, fh * 0.72);
      ctx.fillStyle = '#5fb3c7';
      ctx.fillRect(cx - bw * 0.3 + skew * 0.35, ty + 4, bw * 0.5, Math.max(5, fh * 0.35));
    } else {
      // Floorplan / Interior architectural schematic
      const pw = Math.min(w * 0.66, 440), ph = Math.min(h * 0.58, 320);
      const x0 = cx - pw * 0.5, y0 = h * 0.5 - ph * 0.5;
      ctx.fillStyle = '#f8f6f0';
      ctx.strokeStyle = '#15382e';
      ctx.lineWidth = 2;
      ctx.fillRect(x0, y0, pw, ph);
      ctx.strokeRect(x0, y0, pw, ph);
      // Unit A & Unit B rooms
      ctx.strokeStyle = '#9aa69b';
      ctx.lineWidth = 1;
      ctx.strokeRect(x0 + 14, y0 + 14, pw * 0.46, ph - 28);
      ctx.strokeRect(x0 + pw * 0.52, y0 + 14, pw * 0.44, ph - 28);
      ctx.fillStyle = unit === 'A' ? 'rgba(223,185,133,0.35)' : 'rgba(49,93,73,0.12)';
      ctx.fillRect(x0 + 14, y0 + 14, pw * 0.46, ph - 28);
      ctx.fillStyle = unit === 'B' ? 'rgba(223,185,133,0.35)' : 'rgba(49,93,73,0.12)';
      ctx.fillRect(x0 + pw * 0.52, y0 + 14, pw * 0.44, ph - 28);
      ctx.fillStyle = '#15382e';
      ctx.font = '600 14px "Instrument Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Unit A · 2 BHK', x0 + 14 + pw * 0.23, y0 + ph * 0.5);
      ctx.fillText('Unit B · 3 BHK', x0 + pw * 0.52 + pw * 0.22, y0 + ph * 0.5);
    }
    ctx.restore();
  };
  new ResizeObserver(draw).observe(canvas);
  canvas.addEventListener('pointerdown', e => { dragging = true; moved2d = false; lastX = e.clientX; });
  window.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    if (Math.abs(dx) > 2) moved2d = true;
    tilt += dx * 0.012;
    lastX = e.clientX;
    draw();
  });
  window.addEventListener('pointerup', () => { dragging = false; });
  canvas.addEventListener('click', e => {
    if (moved2d || (mode !== 'building' && mode !== 'terrace')) return;
    const rect = canvas.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const h = rect.height, baseY = h * 0.84, fh = Math.min((h * 0.62) / (TOTAL_FLOORS + 1.5), 32);
    const clickedFloor = Math.floor((baseY - 16 - y) / fh) + 1;
    if (clickedFloor >= 1 && clickedFloor <= TOTAL_FLOORS) {
      floor = clickedFloor; unit = ''; change('floor'); draw();
    }
  });
  const origDrawPanel = drawPanel;
  drawPanel = function () { origDrawPanel(); draw(); };
  draw();
}

// Time-of-day live slider
if (todSlider) {
  todSlider.addEventListener('input', e => applyTimeOfDay(Number(e.target.value) / 100, true));
}

function zoom(mult) { dirty = true; goalDist = Math.max(mode === 'interior' ? 8 : 16, Math.min(82, goalDist * mult)); }
document.querySelector('#resetview').onclick = () => change(mode);

canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0 || !renderer) return;
  drag = true; moved = false; px = e.clientX; py = e.clientY;
  try { canvas.setPointerCapture(e.pointerId); } catch {}
});
canvas.addEventListener('pointermove', e => {
  if (!renderer) return;
  if (drag) {
    const dx = e.clientX - px, dy = e.clientY - py;
    if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
    if (moved) {
      dirty = true;
      if (mode === 'interior' && interiorView === 'walk') {
        // Cursor drag = move ahead/back/left/right based on camera direction
        const spd = 0.10;
        const fx = Math.sin(walkYaw), fz = -Math.cos(walkYaw);
        const rx = Math.cos(walkYaw), rz = Math.sin(walkYaw);
        walkPos.x += fx * dy * spd;   // vertical drag → ahead/back
        walkPos.z += fz * dy * spd;
        walkPos.x += rx * dx * spd;   // horizontal drag → strafe left/right
        walkPos.z += rz * dx * spd;
        walkPos.x = Math.max(-5.1, Math.min(5.1, walkPos.x));
        walkPos.z = Math.max(-3.6, Math.min(4.9, walkPos.z));
        walkGoal.copy(walkPos);
      } else {
        const dyaw = -dx * 0.0072;
        const dpitch = dy * 0.0062;
        yaw += dyaw;
        pitch = Math.min(1.48, Math.max(0.04, pitch + dpitch));
        yawVel = dyaw * 0.85;
        pitchVel = dpitch * 0.65;
      }
      px = e.clientX; py = e.clientY;
    }
  } else if (mode === 'interior' && interiorView === 'walk' && floorPlaneMesh && walkMarker) {
    const r = canvas.getBoundingClientRect();
    pointer.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const hits = ray.intersectObject(floorPlaneMesh, false);
    if (hits.length) {
      const p = hits[0].point;
      walkMarker.position.set(
        Math.max(-4.9, Math.min(4.9, p.x)),
        0.06,
        Math.max(-3.5, Math.min(4.8, p.z))
      );
      walkMarker.visible = true;
      canvas.style.cursor = 'pointer';
    } else {
      walkMarker.visible = false;
      canvas.style.cursor = 'grab';
    }
    dirty = true;
  } else if (mode !== 'interior') {
    const r = canvas.getBoundingClientRect();
    pointer.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const hits = ray.intersectObjects(pickable, false);
    if (hits.length) {
      canvas.style.cursor = 'pointer';
      if (mode === 'building' && hits[0].object.userData.tag?.floor) setHoverFloor(hits[0].object.userData.tag.floor);
    } else {
      canvas.style.cursor = 'grab';
      setHoverFloor(0);
    }
  }
});
canvas.addEventListener('pointerup', e => {
  drag = false;
  if (!renderer || moved || mode === 'interior') return;
  const r = canvas.getBoundingClientRect();
  pointer.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(pointer, camera);
  const hit = ray.intersectObjects(pickable, false)[0];
  if (hit) {
    const t = hit.object.userData.tag;
    if (t?.floor) { floor = t.floor; change('floor'); }
    else if (t?.terrace) { floor = 0; unit = ''; change('terrace'); }
    else if (t?.unit) { unit = t.unit; interiorView = 'walk'; change('interior'); }
  }
});
// Google Maps / Street View-style double-click-to-walk inside the flat!
canvas.addEventListener('dblclick', e => {
  if (!renderer) return;
  const r = canvas.getBoundingClientRect();
  const ndcX = (e.clientX - r.left) / r.width * 2 - 1;
  const ndcY = -(e.clientY - r.top) / r.height * 2 + 1;

  // Exterior mode: double-click left/right side → turn left/right based on camera direction
  if (mode !== 'interior') {
    const turnSpeed = 0.45;
    if (ndcX < -0.3) { yaw += turnSpeed; dirty = true; syncCameraNow(); if (renderer && camera) renderer.render(scene, camera); return; }
    if (ndcX > 0.3) { yaw -= turnSpeed; dirty = true; syncCameraNow(); if (renderer && camera) renderer.render(scene, camera); return; }
    if (mode !== 'interior') return;
  }

  if (interiorView !== 'walk') return;
  pointer.set(ndcX, ndcY);
  ray.setFromCamera(pointer, camera);

  // If double-clicked directly on the floor plane, glide smoothly to that exact spot!
  if (floorPlaneMesh) {
    const hits = ray.intersectObject(floorPlaneMesh, false);
    if (hits.length) {
      const p = hits[0].point;
      walkGoal.set(
        Math.max(-5.0, Math.min(5.0, p.x)),
        1.52,
        Math.max(-3.5, Math.min(4.8, p.z))
      );
      dirty = true;
      return;
    }
  }
  // Fallback: directional step based on screen quadrant (forward/back/left/right)
  const fx = Math.sin(walkYaw), fz = -Math.cos(walkYaw);
  const rx = Math.cos(walkYaw), rz = Math.sin(walkYaw);
  const step = e.shiftKey ? -1.45 : 1.45;
  if (Math.abs(ndcX) > 0.45) {
    const side = ndcX > 0 ? 1 : -1;
    walkGoal.x = Math.max(-5.0, Math.min(5.0, walkPos.x + rx * side * 1.35));
    walkGoal.z = Math.max(-3.5, Math.min(4.8, walkPos.z + rz * side * 1.35));
  } else {
    walkGoal.x = Math.max(-5.0, Math.min(5.0, walkPos.x + fx * step));
    walkGoal.z = Math.max(-3.5, Math.min(4.8, walkPos.z + fz * step));
  }
  dirty = true;
});

canvas.addEventListener('pointerleave', () => { if (walkMarker) { walkMarker.visible = false; dirty = true; } });
canvas.addEventListener('pointercancel', () => { drag = false; moved = false; });
canvas.addEventListener('lostpointercapture', () => { drag = false; });
canvas.addEventListener('wheel', e => {
  if (!e.ctrlKey || !renderer || (mode === 'interior' && interiorView === 'walk')) return;
  e.preventDefault(); zoom(e.deltaY > 0 ? 1.08 : 0.92);
}, { passive: false });
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (mode === 'interior' && interiorView === 'walk' && ['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    keysPressed.add(k);
    if (k.startsWith('arrow')) e.preventDefault();
  }
});
window.addEventListener('keyup', e => keysPressed.delete(e.key.toLowerCase()));
canvas.addEventListener('keydown', e => {
  if (!renderer || (mode === 'interior' && interiorView === 'walk')) return;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-'].includes(e.key)) {
    e.preventDefault(); dirty = true;
    if (e.key === 'ArrowLeft') yaw += 0.12;
    if (e.key === 'ArrowRight') yaw -= 0.12;
    if (e.key === 'ArrowUp') pitch = Math.min(1.48, pitch + 0.08);
    if (e.key === 'ArrowDown') pitch = Math.max(0.04, pitch - 0.08);
    if (e.key === '+' || e.key === '=') zoom(0.90);
    if (e.key === '-') zoom(1.10);
  }
});
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault(); renderer = null;
  const error = document.querySelector('#model-error');
  error.classList.remove('hidden');
  error.textContent = 'Graphics context interrupted. Reload this page to restore the 3D view, or keep using the floor and apartment options.';
});
