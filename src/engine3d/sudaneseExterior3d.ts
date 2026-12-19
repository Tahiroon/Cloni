import * as THREE from 'three';
import { SOLAR_ZONE } from '../engine/isometricMath';
import { glbRegistry } from './glbRegistry';
import { TextureBundle } from './textures3d';

export interface SudaneseExteriorOptions {
  root: THREE.Group;
  microDetailsGroup: THREE.Group;
  distantDetailsGroup: THREE.Group;
  textures: TextureBundle;
  trackGeom: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  makeMat: (params: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
  paverMat: THREE.MeshStandardMaterial;
  stuccoWhiteMat: THREE.MeshStandardMaterial;
  darkMullionMat: THREE.MeshStandardMaterial;
  aluminumTrimMat: THREE.MeshStandardMaterial;
  woodSlatMat: THREE.MeshStandardMaterial;
  entranceSconceMat: THREE.MeshStandardMaterial;
  pillarLanternMat: THREE.MeshStandardMaterial;
  villaWinMat: THREE.MeshStandardMaterial;
  facadeSignMat: THREE.MeshStandardMaterial;
}

export interface SudaneseExteriorHandle {
  updateExterior: (timeSec: number, nightBlend: number) => void;
  gateLeftPivot: THREE.Group;
  gateRightPivot: THREE.Group;
  dispose: () => void;
}

function makeTexCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function configureTex(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = true,
  clamp = false
): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Sun-baked Khartoum ochre-terracotta-sand earth (never flat pale beige or green meadow) */
function createKhartoumEarthTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(512, 512);
  ctx.fillStyle = '#cfab7f';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle reddish-silt & compacted clay variations typical of Khartoum neighborhoods
  for (let i = 0; i < 820; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const rx = 14 + Math.random() * 56;
    const ry = 6 + Math.random() * 20;
    const pick = i % 4;
    ctx.fillStyle =
      pick === 0
        ? 'rgba(182, 134, 88, 0.25)'
        : pick === 1
          ? 'rgba(222, 191, 148, 0.28)'
          : pick === 2
            ? 'rgba(156, 114, 74, 0.20)'
            : 'rgba(202, 162, 116, 0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (Math.random() - 0.5) * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  // Fine gravel, red brick dust & grit
  for (let i = 0; i < 3400; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = 1 + Math.random() * 2.2;
    ctx.fillStyle =
      i % 5 === 0
        ? 'rgba(148, 86, 54, 0.24)'
        : i % 2 === 0
          ? 'rgba(116, 86, 54, 0.25)'
          : 'rgba(244, 224, 192, 0.26)';
    ctx.fillRect(x, y, s, s);
  }
  return configureTex(c, 22, 22, true, false);
}

// Fast deterministic periodic value-noise helpers for photographic fBm textures (no cartoon lines!)
function hash2(ix: number, iy: number, period = 256): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function periodicNoise(u: number, v: number, freq: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash2(ix, iy, freq);
  const n10 = hash2(ix + 1, iy, freq);
  const n01 = hash2(ix, iy + 1, freq);
  const n11 = hash2(ix + 1, iy + 1, freq);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function periodicFbm(u: number, v: number, baseFreq = 6): number {
  return (
    periodicNoise(u, v, baseFreq) * 0.5 +
    periodicNoise(u, v, baseFreq * 2) * 0.27 +
    periodicNoise(u, v, baseFreq * 4) * 0.14 +
    periodicNoise(u, v, baseFreq * 8) * 0.09
  );
}

/** Seamless isotropic dark sun-worn Sudanese asphalt (زلط أسود سوداني طبيعي — zero baked edge stripes!) */
function createSudaneseAsphaltBundle(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const S = 512;
  const [cA, ctxA] = makeTexCanvas(S, S);
  const [cB, ctxB] = makeTexCanvas(S, S);
  const [cR, ctxR] = makeTexCanvas(S, S);

  const imgA = ctxA.createImageData(S, S);
  const imgB = ctxB.createImageData(S, S);
  const imgR = ctxR.createImageData(S, S);
  const dA = imgA.data;
  const dB = imgB.data;
  const dR = imgR.data;

  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const idx = (y * S + x) * 4;

      // Isotropic multi-scale weathering + fine crushed basalt/gabbro aggregate
      const macro = periodicFbm(u, v, 3);
      const mid = periodicFbm(u + 0.37, v + 0.19, 9);
      const fine = periodicNoise(u, v, 48);
      const micro = periodicNoise(u + 0.13, v + 0.61, 112);
      const grit = hash2(x, y, S);

      // Subtle random ragged bitumen repair zones (seamless periodic noise, zero straight lines!)
      const patchField = periodicFbm(u + 0.58, v + 0.41, 4);
      const isPatch = patchField > 0.72 ? Math.min(1, (patchField - 0.72) / 0.08) : 0;

      // Authentic dark sun-baked Khartoum basalt asphalt (rich crisp dark tarmac contrast!)
      let lum =
        40 +
        (macro - 0.5) * 20 +
        (mid - 0.5) * 18 +
        (fine - 0.5) * 22 +
        (micro - 0.5) * 18 +
        (grit - 0.5) * 34;
      lum -= isPatch * 12;

      // Crisp pale crushed-stone mineral flecks embedded in dark basalt mix
      const isQuartz = grit > 0.935 ? (grit - 0.935) * 920 : 0;
      let r = lum + 1 + isQuartz * 0.72;
      let g = lum + 1 + isQuartz * 0.69;
      let b = lum + 2 + isQuartz * 0.62;

      // Restrained fine desert dust settled deep inside aggregate pores (keeps asphalt dark & real!)
      const poreDust = 0.03 + macro * 0.03 + mid * 0.025;
      r = r * (1 - poreDust) + 170 * poreDust;
      g = g * (1 - poreDust) + 142 * poreDust;
      b = b * (1 - poreDust) + 104 * poreDust;

      dA[idx] = Math.max(0, Math.min(255, r));
      dA[idx + 1] = Math.max(0, Math.min(255, g));
      dA[idx + 2] = Math.max(0, Math.min(255, b));
      dA[idx + 3] = 255;

      // Strong rough crushed-stone bump map catching realistic low-angle sunlight
      const hVal = Math.max(
        0,
        Math.min(
          255,
          122 + (grit - 0.5) * 145 + (micro - 0.5) * 68 + (fine - 0.5) * 38 - isPatch * 12
        )
      );
      dB[idx] = dB[idx + 1] = dB[idx + 2] = hVal;
      dB[idx + 3] = 255;

      // Realistic asphalt sheen variation: matte worn stone (~0.88), smoother dark bitumen patches (~0.56)
      const roughVal = Math.max(
        138,
        Math.min(246, 212 - isPatch * 48 + (macro - 0.5) * 28 + (grit - 0.5) * 22)
      );
      dR[idx] = dR[idx + 1] = dR[idx + 2] = roughVal;
      dR[idx + 3] = 255;
    }
  }

  ctxA.putImageData(imgA, 0, 0);
  ctxB.putImageData(imgB, 0, 0);
  ctxR.putImageData(imgR, 0, 0);

  // Subtle dark cold-patch repair blotches + sun-bleached dusty worn areas (real Khartoum tarmac!)
  for (const [px, py, pw, ph, rot] of [
    [136, 212, 64, 38, 0.14],
    [354, 96, 48, 30, -0.22],
    [262, 396, 68, 36, 0.08],
  ]) {
    ctxA.save();
    ctxA.translate(px, py);
    ctxA.rotate(rot);
    ctxA.fillStyle = 'rgba(20, 20, 22, 0.32)';
    ctxA.fillRect(-pw / 2, -ph / 2, pw, ph);
    ctxA.strokeStyle = 'rgba(14, 14, 14, 0.45)';
    ctxA.lineWidth = 1.6;
    ctxA.strokeRect(-pw / 2, -ph / 2, pw, ph);
    ctxA.restore();

    ctxR.save();
    ctxR.translate(px, py);
    ctxR.rotate(rot);
    ctxR.fillStyle = 'rgba(120, 120, 120, 0.48)';
    ctxR.fillRect(-pw / 2, -ph / 2, pw, ph);
    ctxR.restore();
  }

  // Sun-bleached worn dusty blotches contrasting with darker rough bitumen veins
  for (const [dx, dy, dr, a] of [
    [92, 340, 86, 0.13],
    [310, 250, 96, 0.11],
    [438, 360, 74, 0.12],
    [210, 84, 82, 0.1],
  ]) {
    const g = ctxA.createRadialGradient(dx, dy, 8, dx, dy, dr);
    g.addColorStop(0, `rgba(126, 114, 98, ${a})`);
    g.addColorStop(1, 'rgba(126, 114, 98, 0)');
    ctxA.fillStyle = g;
    ctxA.beginPath();
    ctxA.arc(dx, dy, dr, 0, Math.PI * 2);
    ctxA.fill();
  }

  // Authentic asphalt heat wrinkles / corrugation ripples (`تجاعيد حرارة الزفت`)
  for (let wi = 0; wi < 12; wi++) {
    const wy = 24 + wi * 42 + (hash2(wi, 7, 128) - 0.5) * 14;
    const xStart = hash2(wi, 13, 128) * 180;
    const wLen = 90 + hash2(wi, 21, 128) * 180;
    ctxA.strokeStyle = 'rgba(18, 18, 19, 0.22)';
    ctxA.lineWidth = 2.6;
    ctxB.strokeStyle = '#3d3d3d';
    ctxB.lineWidth = 3.2;
    ctxA.beginPath();
    ctxB.beginPath();
    for (let s = 0; s <= 10; s++) {
      const px = xStart + (s / 10) * wLen;
      const py = wy + Math.sin(s * 0.9 + wi) * 3.5;
      if (s === 0) {
        ctxA.moveTo(px, py);
        ctxB.moveTo(px, py);
      } else {
        ctxA.lineTo(px, py);
        ctxB.lineTo(px, py);
      }
    }
    ctxA.stroke();
    ctxB.stroke();
  }

  // Realistic weathered branching & alligator asphalt cracks (`تشققات التمساح`)
  const drawCrack = (x0: number, y0: number, steps: number, ang0: number, width: number, branch = true) => {
    let cx = x0;
    let cy = y0;
    let ang = ang0;
    ctxA.strokeStyle = 'rgba(15, 14, 13, 0.62)';
    ctxA.lineWidth = width;
    ctxB.strokeStyle = '#181818';
    ctxB.lineWidth = width + 1.0;
    ctxA.beginPath();
    ctxB.beginPath();
    ctxA.moveTo(cx, cy);
    ctxB.moveTo(cx, cy);
    const branchPts: Array<[number, number, number]> = [];
    for (let s = 0; s < steps; s++) {
      ang += (hash2(s, Math.round(x0 + y0), 256) - 0.5) * 1.45;
      const len = 6 + hash2(Math.round(cx), Math.round(cy), 256) * 14;
      cx += Math.cos(ang) * len;
      cy += Math.sin(ang) * len;
      ctxA.lineTo(cx, cy);
      ctxB.lineTo(cx, cy);
      if (branch && s > 1 && s % 3 === 0) {
        branchPts.push([cx, cy, ang + (s % 2 === 0 ? 0.95 : -0.95)]);
      }
    }
    ctxA.stroke();
    ctxB.stroke();
    if (branch) {
      for (const [bx, by, ba] of branchPts) {
        drawCrack(bx, by, 4, ba, Math.max(0.65, width * 0.7), false);
      }
    }
  };
  drawCrack(68, 92, 12, 0.4, 1.35);
  drawCrack(390, 178, 13, 2.3, 1.4);
  drawCrack(192, 360, 11, -0.5, 1.25);
  drawCrack(418, 420, 9, -1.9, 1.2);
  drawCrack(264, 132, 8, 1.1, 1.15);

  // Glossy black bitumen tar-sealed crack repairs (`خطوط قار سوداء`)
  const drawTarSnake = (x0: number, y0: number, x1: number, y1: number, ctrlX: number, ctrlY: number) => {
    ctxA.strokeStyle = 'rgba(12, 12, 14, 0.68)';
    ctxA.lineWidth = 3.2;
    ctxA.lineCap = 'round';
    ctxA.beginPath();
    ctxA.moveTo(x0, y0);
    ctxA.quadraticCurveTo(ctrlX, ctrlY, x1, y1);
    ctxA.stroke();
    // Smoother shiny bitumen on roughness map
    ctxR.strokeStyle = 'rgba(72, 72, 74, 0.72)';
    ctxR.lineWidth = 3.8;
    ctxR.beginPath();
    ctxR.moveTo(x0, y0);
    ctxR.quadraticCurveTo(ctrlX, ctrlY, x1, y1);
    ctxR.stroke();
  };
  drawTarSnake(46, 268, 224, 304, 138, 250);
  drawTarSnake(312, 42, 464, 152, 386, 124);

  // Shallow weathered exposed-aggregate potholes (`حفر تآكل خفيفة`)
  for (const [hx, hy, hr] of [
    [172, 154, 15],
    [396, 326, 12],
  ]) {
    const pg = ctxA.createRadialGradient(hx, hy, 2, hx, hy, hr);
    pg.addColorStop(0, 'rgba(34, 31, 28, 0.78)');
    pg.addColorStop(0.68, 'rgba(54, 49, 43, 0.56)');
    pg.addColorStop(1, 'rgba(54, 49, 43, 0)');
    ctxA.fillStyle = pg;
    ctxA.beginPath();
    ctxA.ellipse(hx, hy, hr * 1.25, hr * 0.86, 0.35, 0, Math.PI * 2);
    ctxA.fill();
    // Exposed coarse stone specks inside pothole
    for (let si = 0; si < 18; si++) {
      const ang = (si / 18) * Math.PI * 2;
      const rad = hash2(si, hx, 64) * hr * 0.85;
      ctxA.fillStyle = si % 2 === 0 ? 'rgba(138, 130, 118, 0.65)' : 'rgba(22, 20, 18, 0.7)';
      ctxA.fillRect(hx + Math.cos(ang) * rad, hy + Math.sin(ang) * rad * 0.7, 2, 2);
    }
    ctxB.fillStyle = '#141414';
    ctxB.beginPath();
    ctxB.ellipse(hx, hy, hr * 0.95, hr * 0.68, 0.35, 0, Math.PI * 2);
    ctxB.fill();
  }

  return {
    map: configureTex(cA, 1, 1, true, false),
    bumpMap: configureTex(cB, 1, 1, false, false),
    roughnessMap: configureTex(cR, 1, 1, false, false),
  };
}

/** Photographic fBm noise-eroded blown Khartoum sand & grit edge shoulder laid flush over asphalt curbs */
function createRoadSandEdgeTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const [c, ctx] = makeTexCanvas(W, H);
  const img = ctx.createImageData(W, H);
  const d = img.data;

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W; // 0 = curb edge -> 1 = road center
      const idx = (y * W + x) * 4;

      const drift = periodicFbm(u * 0.6, v, 5);
      const breakUp = periodicFbm(u * 1.4, v * 1.4 + 0.3, 12);
      const grain = hash2(x, y, 512);

      // Irregular wind-blown reach penetrating naturally onto asphalt
      const reach = 0.24 + drift * 0.58 + (breakUp - 0.5) * 0.22;
      const rawA = (reach - u) / (0.28 + breakUp * 0.22);
      const clamped = Math.max(0, Math.min(1, rawA));
      // Subtle scattered sand grit lingering slightly past the dense drift tongue
      const gritTrail = clamped <= 0.01 && u < reach + 0.14 && grain > 0.87 ? (grain - 0.87) * 5.2 : 0;
      const alpha = Math.max(0, Math.min(1, clamped * clamped * (3 - 2 * clamped) * 0.92 + gritTrail * 0.45));

      // Coarse wind-blown dusty sand & scattered pale curb gravel/pebbles (real Khartoum gutter edge!)
      const isPebble = grain > 0.94 && u < reach + 0.18;
      const colorVar = (breakUp - 0.5) * 28 + (grain - 0.5) * 38;
      d[idx] = Math.max(0, Math.min(255, isPebble ? 168 : 192 + colorVar));
      d[idx + 1] = Math.max(0, Math.min(255, isPebble ? 148 : 158 + colorVar * 0.85));
      d[idx + 2] = Math.max(0, Math.min(255, isPebble ? 122 : 114 + colorVar * 0.72));
      d[idx + 3] = Math.round((isPebble ? Math.max(alpha, 0.72) : alpha) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  // Scatter tiny crisp loose gravel specks along the curb gutter
  for (let pi = 0; pi < 110; pi++) {
    const px = hash2(pi, 3, 256) * W * 0.68;
    const py = hash2(pi, 17, 512) * H;
    const pr = 1.0 + hash2(pi, 29, 64) * 2.2;
    ctx.fillStyle = pi % 3 === 0 ? 'rgba(132, 118, 98, 0.72)' : 'rgba(202, 182, 148, 0.65)';
    ctx.beginPath();
    ctx.ellipse(px, py, pr, pr * 0.72, pi * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  return configureTex(c, 1, 6, true, false);
}

/** Organic 512px billowing drooping Sudanese Neem (`صفق النيم`) bough cluster — zero starburst hub! */
export function createNeemFoliageTexture(): THREE.CanvasTexture {
  const S = 512;
  const [c, ctx] = makeTexCanvas(S, S);
  ctx.clearRect(0, 0, S, S);

  // Deterministic PRNG so texture looks completely organic yet crisp on every load
  let seed = 48173;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Slender falcate (slightly sickle-curved) Neem lance leaflet (`وريقة نيم رفيعة ومنحنية`)
  const drawLanceLeaflet = (len: number, w: number, fill: string, curve: number) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.36, -w + curve * 0.42, len, curve);
    ctx.quadraticCurveTo(len * 0.38, w + curve * 0.42, 0, 0);
    ctx.closePath();
    ctx.fill();
  };

  // One natural pinnate Neem twig cascading along a curved droop trajectory
  const drawPinnateTwig = (
    ox: number,
    oy: number,
    angle: number,
    len: number,
    pairs: number,
    droop: number,
    tone: 'deep' | 'mid' | 'warm' | 'sun'
  ) => {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(angle);

    const pal =
      tone === 'deep'
        ? ['#152a13', '#1c3518', '#22411d', '#193015']
        : tone === 'mid'
          ? ['#295020', '#336026', '#3d6c2c', '#25481d']
          : tone === 'warm'
            ? ['#4a7a31', '#578736', '#44702c', '#5f8f3b']
            : ['#67993d', '#76a847', '#84b252', '#5b8b36'];

    ctx.strokeStyle = tone === 'deep' ? '#232a16' : tone === 'mid' ? '#3b4322' : '#4f5a2b';
    ctx.lineWidth = tone === 'deep' ? 2.4 : 1.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.52, droop * 0.38, len, droop);
    ctx.stroke();

    for (let i = 0; i < pairs; i++) {
      const t = (i + 0.55) / (pairs + 0.4);
      const mt = 1 - t;
      const sx = 2 * mt * t * (len * 0.52) + t * t * len;
      const sy = 2 * mt * t * (droop * 0.38) + t * t * droop;
      const env = Math.sin(Math.pow(t, 0.82) * Math.PI * 0.94);
      const leafL = (0.36 + 0.64 * env) * (len * 0.28);
      const leafW = leafL * (0.165 + rand() * 0.03);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(sx, sy);
        const spread = side * (0.82 + t * 0.22 + (rand() - 0.5) * 0.14);
        ctx.rotate(spread);
        const col = pal[(i * 3 + (side > 0 ? 1 : 0) + Math.floor(rand() * 2)) % pal.length];
        drawLanceLeaflet(leafL, leafW, col, side * (leafL * 0.12));
        ctx.restore();
      }
    }
    // Delicate terminal leaflet
    ctx.save();
    ctx.translate(len, droop);
    ctx.rotate((droop / Math.max(len, 1)) * 0.55);
    drawLanceLeaflet(len * 0.17, 2.8, pal[1], (rand() - 0.5) * 3.2);
    ctx.restore();
    ctx.restore();
  };

  // Layer 1: Soft dark interior core sprays (creates natural dappled shade pockets inside the bough!)
  for (let i = 0; i < 14; i++) {
    const px = 128 + rand() * 256;
    const py = 120 + rand() * 220;
    const distFromCenter = Math.hypot((px - 256) / 170, (py - 230) / 150);
    if (distFromCenter > 0.95) continue;
    const baseAng = Math.atan2(py - 185, px - 256) * 0.65 + (Math.PI * 0.5) * (0.35 + rand() * 0.3);
    const ang = baseAng + (rand() - 0.5) * 0.95;
    drawPinnateTwig(px, py, ang, 108 + rand() * 48, 8 + Math.floor(rand() * 3), 18 + rand() * 26, 'deep');
  }

  // Layer 2: Rich mid-tone cascading compound sprays forming puffy irregular cloud silhouette
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + (rand() - 0.5) * 0.32;
    const rx = 56 + rand() * 98;
    const ry = 42 + rand() * 82;
    const px = 256 + Math.cos(a) * rx;
    const py = 228 + Math.sin(a) * ry;
    // Encourage soft outward/downward weeping cascade around lower rim!
    const outAng = Math.atan2(py - 165, px - 256);
    const ang = outAng + (Math.sin(a) > 0 ? 0.14 : -0.1) + (rand() - 0.5) * 0.48;
    drawPinnateTwig(px, py, ang, 98 + rand() * 52, 8 + Math.floor(rand() * 3), 22 + rand() * 28, 'mid');
  }

  // Layer 3: Warm olive-green sunlit mid-upper shoots for rich Khartoum depth
  for (let i = 0; i < 11; i++) {
    const px = 118 + rand() * 276;
    const py = 86 + rand() * 224;
    const ang = Math.atan2(py - 140, px - 256) + (rand() - 0.5) * 0.55;
    drawPinnateTwig(px, py, ang, 86 + rand() * 44, 7 + Math.floor(rand() * 3), 16 + rand() * 24, 'warm');
  }

  // Layer 4: Sunlit fresh lime-olive outer drooping tips catching warm sun
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI * 0.92 + (i / 8) * Math.PI * 1.12 + (rand() - 0.5) * 0.18;
    const px = 256 + Math.cos(a) * (48 + rand() * 95);
    const py = 185 + Math.sin(a) * (36 + rand() * 72);
    const ang = a * 0.65 + (rand() - 0.5) * 0.52;
    drawPinnateTwig(px, py, ang, 76 + rand() * 38, 7 + Math.floor(rand() * 2), 14 + rand() * 20, 'sun');
  }

  return configureTex(c, 1, 1, true, true);
}

/** Billowing Neem bough cluster geometry with spherical dome-blended normals for soft volumetric lighting */
export function createNeemBoughGeometry(w = 1.48, h = 1.28): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, 3, 3);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const nx = px / (w * 0.5);
    const ny = py / (h * 0.5);
    // Soft puffy dome arch (center swells forward, edges curl gently down/back)
    const domeZ = (1 - Math.min(1.25, nx * nx * 0.62 + ny * ny * 0.7)) * 0.34 - Math.max(0, -ny) * 0.12;
    pos.setZ(i, domeZ);
  }
  g.computeVertexNormals();
  // Blend normals 78% toward rounded upward-outward canopy sphere so lighting wraps smoothly across clusters!
  const nrm = g.attributes.normal as THREE.BufferAttribute;
  const tmpSphere = new THREE.Vector3();
  const tmpOrig = new THREE.Vector3();
  for (let i = 0; i < nrm.count; i++) {
    tmpSphere.set(pos.getX(i) * 0.58, pos.getY(i) * 0.36 + 0.76, 0.44).normalize();
    tmpOrig.fromBufferAttribute(nrm, i);
    tmpOrig.lerp(tmpSphere, 0.78).normalize();
    nrm.setXYZ(i, tmpOrig.x, tmpOrig.y, tmpOrig.z);
  }
  nrm.needsUpdate = true;
  return g;
}

/** Drooping lower Neem canopy skirt curtain with curved downward drape & soft outward normals */
export function createNeemSkirtGeometry(w = 1.28, h = 1.32): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, 3, 3);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const nx = px / (w * 0.5);
    const tDown = 0.5 - py / h; // 0 at top, 1 at bottom tip
    // Gently arches outward at mid-height then drapes gracefully downward
    pos.setZ(i, Math.sin(tDown * Math.PI * 0.85) * 0.24 - nx * nx * 0.22);
  }
  g.computeVertexNormals();
  const nrm = g.attributes.normal as THREE.BufferAttribute;
  const tmpSphere = new THREE.Vector3();
  const tmpOrig = new THREE.Vector3();
  for (let i = 0; i < nrm.count; i++) {
    tmpSphere.set(pos.getX(i) * 0.62, 0.46 + pos.getY(i) * 0.18, 0.62).normalize();
    tmpOrig.fromBufferAttribute(nrm, i);
    tmpOrig.lerp(tmpSphere, 0.74).normalize();
    nrm.setXYZ(i, tmpOrig.x, tmpOrig.y, tmpOrig.z);
  }
  nrm.needsUpdate = true;
  return g;
}

/** Alpha-cutout authentic Sudanese Ushar (`شجر العُشر` — Calotropis procera) dusty blue-green broad leaves & pale flowers */
function createUsharLeafTexture(): THREE.CanvasTexture {
  const S = 256;
  const [c, ctx] = makeTexCanvas(S, S);
  ctx.clearRect(0, 0, S, S);

  const drawUsharLeaf = (cx: number, cy: number, ang: number, rx: number, ry: number, dark = false) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    // Signature thick fleshy dusty blue-green/sage-grey rounded oval leaf
    const grad = ctx.createLinearGradient(0, -ry, 0, ry);
    if (dark) {
      grad.addColorStop(0, '#4f6d60');
      grad.addColorStop(1, '#3e574c');
    } else {
      grad.addColorStop(0, '#7c9c8c');
      grad.addColorStop(0.55, '#688979');
      grad.addColorStop(1, '#547364');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, ry * 0.9);
    ctx.bezierCurveTo(-rx * 1.12, ry * 0.55, -rx * 1.08, -ry * 0.72, 0, -ry);
    ctx.bezierCurveTo(rx * 1.08, -ry * 0.72, rx * 1.12, ry * 0.55, 0, ry * 0.9);
    ctx.closePath();
    ctx.fill();

    // Distinct creamy pale-white thick midrib & subtle side veins
    ctx.strokeStyle = dark ? 'rgba(182, 202, 188, 0.55)' : 'rgba(218, 228, 214, 0.85)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, ry * 0.82);
    ctx.lineTo(0, -ry * 0.86);
    ctx.stroke();

    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(210, 224, 210, 0.42)';
    for (let v = -2; v <= 2; v++) {
      const vy = v * (ry * 0.28);
      ctx.beginPath();
      ctx.moveTo(0, vy + 8);
      ctx.quadraticCurveTo(rx * 0.42, vy - 4, rx * 0.76, vy - 12);
      ctx.moveTo(0, vy + 8);
      ctx.quadraticCurveTo(-rx * 0.42, vy - 4, -rx * 0.76, vy - 12);
      ctx.stroke();
    }
    ctx.restore();
  };

  // Pale corky stem
  ctx.strokeStyle = '#9fa38d';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 242);
  ctx.quadraticCurveTo(124, 150, 128, 72);
  ctx.stroke();

  // Opposite thick leaf pairs fanning outward
  drawUsharLeaf(96, 178, -0.92, 46, 58, true);
  drawUsharLeaf(160, 176, 0.92, 46, 58, true);
  drawUsharLeaf(86, 122, -0.62, 42, 54, false);
  drawUsharLeaf(170, 124, 0.64, 42, 54, false);
  drawUsharLeaf(128, 86, -0.05, 36, 48, false);

  // Tiny cluster of iconic pale lavender-white star flowers at top tip
  for (const [fx, fy] of [
    [118, 52],
    [136, 46],
    [128, 62],
  ]) {
    ctx.fillStyle = '#ece6f2';
    ctx.beginPath();
    ctx.arc(fx, fy, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7e5a8f';
    ctx.beginPath();
    ctx.arc(fx, fy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  return configureTex(c, 1, 1, true, true);
}

/** Iconic Sudanese decorative perforated concrete breeze-block screen (طوب مفرغ سوداني) */
function createSudaneseBreezeBlockTexture(): THREE.CanvasTexture {
  const S = 256;
  const [c, ctx] = makeTexCanvas(S, S);
  ctx.fillStyle = '#ddd4c5';
  ctx.fillRect(0, 0, S, S);
  const cols = 4;
  const rows = 2;
  const cw = S / cols;
  const rh = S / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const cx = col * cw + cw / 2;
      const cy = r * rh + rh / 2;
      // Outer recessed frame border
      ctx.strokeStyle = 'rgba(110, 92, 72, 0.45)';
      ctx.lineWidth = 4;
      ctx.strokeRect(col * cw + 4, r * rh + 4, cw - 8, rh - 8);
      // Dark interior diamond perforation shadow
      ctx.fillStyle = '#3c332b';
      ctx.beginPath();
      ctx.moveTo(cx, cy - rh * 0.3);
      ctx.lineTo(cx + cw * 0.3, cy);
      ctx.lineTo(cx, cy + rh * 0.3);
      ctx.lineTo(cx - cw * 0.3, cy);
      ctx.closePath();
      ctx.fill();
    }
  }
  return configureTex(c, 2, 1, true, false);
}

/** Authentic Sudanese fired red kiln-brick texture (طوب أحمر سوداني) for unfinished floors & garden walls */
function createSudaneseRedBrickTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(512, 512);
  // Dusty sandy cement mortar bed
  ctx.fillStyle = '#c4b49a';
  ctx.fillRect(0, 0, 512, 512);

  const bw = 64;
  const bh = 26;
  const rows = Math.ceil(512 / bh);
  const brickPalette = ['#9c4b35', '#a9553c', '#8f412e', '#b36146', '#7d3a2c', '#a2503a'];
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw / 2);
    for (let col = -1; col < 512 / bw + 2; col++) {
      const x = col * bw + off + 3;
      const y = r * bh + 3;
      const w = bw - 6;
      const h = bh - 6;
      const shade = brickPalette[Math.abs(r * 7 + col * 11) % brickPalette.length];
      ctx.fillStyle = shade;
      ctx.fillRect(x, y, w, h);
      // Slight sunlit upper bevel + dusty kiln grit
      ctx.fillStyle = 'rgba(255, 224, 196, 0.12)';
      ctx.fillRect(x, y, w, 3);
      ctx.fillStyle = 'rgba(42, 18, 12, 0.22)';
      ctx.fillRect(x, y + h - 3, w, 3);
    }
  }
  // Dust wash & fine speckles
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(218, 188, 148, 0.20)' : 'rgba(64, 30, 22, 0.18)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  return configureTex(c, 2, 2, true, false);
}

/** Worn faded road paint texture (chipped stripes, never sterile bright plastic lines!) */
function createWornPaintTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(256, 64);
  ctx.fillStyle = '#ddd6c7';
  ctx.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(68, 62, 56, 0.55)' : 'rgba(130, 118, 100, 0.35)';
    ctx.fillRect(Math.random() * 256, Math.random() * 64, 2 + Math.random() * 14, 2 + Math.random() * 9);
  }
  return configureTex(c, 1, 1, true, true);
}

/** Sun-faded Khartoum yellow & black speed bump (مطبة) texture */
function createSpeedBumpTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(256, 64);
  const segs = 8;
  const sw = 256 / segs;
  for (let i = 0; i < segs; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#c9971d' : '#2e2c2a';
    ctx.fillRect(i * sw, 0, sw, 64);
  }
  // Dust wear across wheel tracks
  for (let i = 0; i < 520; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(164, 134, 94, 0.25)' : 'rgba(38, 36, 34, 0.38)';
    ctx.fillRect(Math.random() * 256, Math.random() * 64, 3 + Math.random() * 6, 3 + Math.random() * 6);
  }
  return configureTex(c, 1, 1, true, true);
}

/** Raksha rear engine cooling louver vents texture */
function createEngineLouverTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(256, 128);
  ctx.fillStyle = 'rgba(0,0,0,0)';
  ctx.fillRect(0, 0, 256, 128);
  for (let y = 14; y < 114; y += 14) {
    ctx.fillStyle = 'rgba(15, 18, 22, 0.85)';
    ctx.beginPath();
    ctx.roundRect(18, y, 220, 7, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(20, y + 7, 216, 2);
  }
  return configureTex(c, 1, 1, true, true);
}

/** Raksha driver speedometer & dashboard decal */
function createRakshaDashTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(256, 96);
  ctx.fillStyle = '#1b2026';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 48, 30, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(128, 48);
  ctx.lineTo(148, 34);
  ctx.stroke();
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(70, 48, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(186, 48, 6, 0, Math.PI * 2);
  ctx.fill();
  return configureTex(c, 1, 1, true, true);
}

/** Authentic interlocking Khartoum cement brick pavers (إنترلوك) */
function createInterlockSidewalkTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(512, 512);
  ctx.fillStyle = '#c8b496';
  ctx.fillRect(0, 0, 512, 512);

  const brickW = 64;
  const brickH = 32;
  for (let row = 0; row < 512 / brickH; row++) {
    const offset = row % 2 === 0 ? 0 : brickW / 2;
    for (let col = -1; col < 512 / brickW + 1; col++) {
      const bx = col * brickW + offset;
      const by = row * brickH;
      const isWarm = (row * 7 + col * 3) % 5 === 0;
      const isLight = (row + col * 2) % 4 === 0;
      ctx.fillStyle = isWarm ? '#cfa987' : isLight ? '#e2d2b8' : '#d8c5a7';
      ctx.fillRect(bx + 2, by + 2, brickW - 4, brickH - 4);
      // Subtle top bevel & grit
      ctx.fillStyle = 'rgba(255,248,232,0.22)';
      ctx.fillRect(bx + 2, by + 2, brickW - 4, 3);
      ctx.fillStyle = 'rgba(110,88,62,0.25)';
      ctx.fillRect(bx + 2, by + brickH - 4, brickW - 4, 2);
    }
  }
  // Dust speckles settling into seams
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(138,108,74,0.18)' : 'rgba(246,232,208,0.18)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  return configureTex(c, 3, 12, true, false);
}

/** Accessible / Ambulance blue parking bay decal */
function createAccessibleBayTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(256, 512);
  ctx.fillStyle = '#0e69b8';
  ctx.fillRect(0, 0, 256, 512);
  ctx.strokeStyle = '#f5f2ea';
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, 228, 484);

  // Subtle wheelchair emblem + ambulance cross
  ctx.fillStyle = '#f5f2ea';
  ctx.beginPath();
  ctx.arc(128, 178, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f5f2ea';
  ctx.lineWidth = 15;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 204);
  ctx.lineTo(128, 268);
  ctx.lineTo(176, 268);
  ctx.lineTo(192, 326);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(114, 290, 42, 0.25, Math.PI * 1.48);
  ctx.stroke();

  // Cross emblem on bottom half
  ctx.fillStyle = 'rgba(245,242,234,0.88)';
  ctx.fillRect(114, 386, 28, 72);
  ctx.fillRect(92, 408, 72, 28);
  return configureTex(c, 1, 1, true, true);
}

/** Illuminated clinic monument totem sign */
function createClinicTotemTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(512, 256);
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#072244');
  bg.addColorStop(1, '#0c3b70');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 488, 232);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 66px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('THERASON', 256, 108);

  ctx.fillStyle = '#7dd3fc';
  ctx.font = '700 40px "Cairo", sans-serif';
  ctx.fillText('عيادة علاج طبيعي', 256, 178);
  return configureTex(c, 1, 1, true, true);
}

/** Authentic weathered Sudanese corner grocery signboard (بقالة النيل • رصيد • غاز • ثلج) */
function createShopSignTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(512, 160);
  // Classic painted Sudanese emerald-and-gold corner dukaan fascia
  const g = ctx.createLinearGradient(0, 0, 0, 160);
  g.addColorStop(0, '#0c6b3d');
  g.addColorStop(1, '#074528');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 160);
  // Top thin crimson accent strip (`طراز دكان سوداني أصيل`)
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 0, 512, 14);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 18, 496, 134);
  // Subtle sun-fade dust weathering
  for (let i = 0; i < 140; i++) {
    ctx.fillStyle = 'rgba(228, 202, 152, 0.07)';
    ctx.fillRect(Math.random() * 512, Math.random() * 160, 10 + Math.random() * 26, 4 + Math.random() * 8);
  }
  ctx.fillStyle = '#fef9c3';
  ctx.font = '800 58px "Cairo", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('بقالة النيل', 256, 66);
  // Small crisp service badges bar at bottom
  const badges: Array<[string, number, string]> = [
    ['مواد تموينية', 94, '#14532d'],
    ['ثلج • بارد', 228, '#0c4a6e'],
    ['غاز', 330, '#7f1d1d'],
    ['رصيد', 418, '#713f12'],
  ];
  ctx.font = '700 20px "Cairo", sans-serif';
  for (const [label, bx, bg] of badges) {
    const bw = Math.max(68, label.length * 11 + 24);
    ctx.fillStyle = bg;
    ctx.fillRect(bx - bw / 2, 106, bw, 32);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx - bw / 2, 106, bw, 32);
    ctx.fillStyle = '#fef08a';
    ctx.fillText(label, bx, 123);
  }
  return configureTex(c, 1, 1, true, true);
}

/** Warm stocked corner shop shelves backdrop */
function createShopGoodsTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(256, 192);
  ctx.fillStyle = '#342318';
  ctx.fillRect(0, 0, 256, 192);
  const colors = ['#f59e0b', '#ef4444', '#22c55e', '#3b82f6', '#f8fafc', '#eab308', '#fb923c', '#10b981'];
  for (let row = 0; row < 4; row++) {
    const sy = 16 + row * 44;
    ctx.fillStyle = '#785032';
    ctx.fillRect(8, sy + 28, 240, 8);
    for (let x = 14; x < 236; x += 22) {
      const h = 16 + ((x + row * 7) % 12);
      ctx.fillStyle = colors[(x + row * 3) % colors.length];
      ctx.fillRect(x, sy + 28 - h, 16, h);
    }
  }
  return configureTex(c, 1, 1, true, true);
}

/** Ambulance side livery */
function createAmbulanceBadgeTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(256, 128);
  ctx.fillStyle = '#f4f2ec';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 86, 256, 24);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(42, 18, 20, 56);
  ctx.fillRect(24, 36, 56, 20);
  ctx.fillStyle = '#0f294a';
  ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('AMBULANCE', 102, 60);
  return configureTex(c, 1, 1, true, true);
}

/** Weathered real-world Khartoum cement plaster with subtle trowel grain, plinth darkening & parapet rain/dust streaks */
function createWeatheredPlasterTexture(baseHex: string, streakAlpha = 0.16, warmTintHex = '#8d6e51'): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(512, 512);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Broad sunlit/faded blotches so walls never read as flat plastic boxes
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 18 + Math.random() * 68;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const bright = i % 3 === 0;
    g.addColorStop(0, bright ? 'rgba(255,250,240,0.11)' : 'rgba(128,96,64,0.09)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Subtle horizontal trowel & lime-wash texture lines
  for (let y = 0; y < 512; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,252,244,0.035)' : 'rgba(92,70,48,0.032)';
    ctx.fillRect(0, y, 512, 1.5);
  }

  // Fine sand/aggregate grit
  for (let i = 0; i < 2800; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = 1 + Math.random() * 1.8;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(90,68,45,0.10)' : 'rgba(255,248,236,0.11)';
    ctx.fillRect(x, y, s, s);
  }

  // Vertical rain-wash / Khartoum dust streaks below roofline
  for (let i = 0; i < 42; i++) {
    const sx = Math.random() * 512;
    const sh = 42 + Math.random() * 155;
    const sw = 4 + Math.random() * 18;
    const sg = ctx.createLinearGradient(sx, 0, sx, sh);
    sg.addColorStop(0, warmTintHex);
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalAlpha = streakAlpha * (0.45 + Math.random() * 0.65);
    ctx.fillStyle = sg;
    ctx.fillRect(sx, 0, sw, sh);
    ctx.restore();
  }

  // Ground-splash dust darkening gradient near bottom edge
  const botGrad = ctx.createLinearGradient(0, 385, 0, 512);
  botGrad.addColorStop(0, 'rgba(122,92,62,0)');
  botGrad.addColorStop(1, 'rgba(112,82,54,0.34)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, 385, 512, 127);

  // Faint coping shadow under top parapet
  const topGrad = ctx.createLinearGradient(0, 0, 0, 34);
  topGrad.addColorStop(0, 'rgba(66,48,34,0.28)');
  topGrad.addColorStop(1, 'rgba(66,48,34,0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, 512, 34);

  return configureTex(c, 1, 1, true, true);
}

/** High-resolution recessed Sudanese window texture with sky reflections, mullions & interior curtains */
function createDetailedWindowTexture(tintHex = '#23415c', warmInterior = false): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(256, 320);
  // Dark interior cavity
  ctx.fillStyle = '#0f1c29';
  ctx.fillRect(0, 0, 256, 320);

  // Sky / desert reflection gradient on glass panes
  const drawPane = (px: number, py: number, pw: number, ph: number) => {
    const g = ctx.createLinearGradient(px, py, px + pw, py + ph);
    if (warmInterior) {
      g.addColorStop(0, '#5a6f82');
      g.addColorStop(0.45, '#b89462');
      g.addColorStop(1, '#3b332b');
    } else {
      g.addColorStop(0, '#5680a6');
      g.addColorStop(0.45, tintHex);
      g.addColorStop(1, '#102030');
    }
    ctx.fillStyle = g;
    ctx.fillRect(px, py, pw, ph);

    // Soft interior sheer drape hint along inner vertical edge
    ctx.fillStyle = warmInterior ? 'rgba(255,232,196,0.28)' : 'rgba(232,226,214,0.16)';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + pw * 0.28, py);
    ctx.quadraticCurveTo(px + pw * 0.16, py + ph * 0.55, px + pw * 0.22, py + ph);
    ctx.lineTo(px, py + ph);
    ctx.closePath();
    ctx.fill();

    // Crisp diagonal sun reflection sheen
    ctx.fillStyle = 'rgba(255,252,244,0.16)';
    ctx.beginPath();
    ctx.moveTo(px + pw * 0.18, py);
    ctx.lineTo(px + pw * 0.44, py);
    ctx.lineTo(px + pw * 0.12, py + ph);
    ctx.lineTo(px, py + ph);
    ctx.closePath();
    ctx.fill();

    // Subtle interior horizontal blind hints
    ctx.fillStyle = 'rgba(15,24,36,0.2)';
    for (let by = py + 12; by < py + ph * 0.55; by += 14) {
      ctx.fillRect(px, by, pw, 3);
    }
  };

  drawPane(16, 16, 106, 288);
  drawPane(134, 16, 106, 288);

  // Subtle horizontal transom bar
  ctx.fillStyle = '#334155';
  ctx.fillRect(12, 114, 232, 10);
  // Center vertical aluminum mullion
  ctx.fillStyle = '#475569';
  ctx.fillRect(120, 12, 16, 296);
  // Outer recessed perimeter shadow frame
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 306);

  return configureTex(c, 1, 1, true, true);
}

/** Realistic corrugated galvanized zinc sheet texture for balcony shades & shed roofs */
function createCorrugatedSheetTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(256, 256);
  for (let x = 0; x < 256; x++) {
    const wave = Math.sin((x / 256) * Math.PI * 2 * 14);
    const v = Math.round(166 + wave * 34);
    const r = Math.min(255, v + 6);
    const g = Math.min(255, v + 3);
    const b = Math.max(0, v - 4);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(x, 0, 1, 256);
  }
  // Light rust/dust patina patches
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(138,88,52,0.14)' : 'rgba(220,206,184,0.14)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 8 + Math.random() * 22, 14 + Math.random() * 44);
  }
  return configureTex(c, 2, 1, true, false);
}

/** Roll-down metal shop shutter slats */
function createRollShutterTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(256, 256);
  ctx.fillStyle = '#9aa3ad';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = '#697380';
    ctx.fillRect(0, y, 256, 4);
    ctx.fillStyle = '#bfc8d1';
    ctx.fillRect(0, y + 4, 256, 3);
  }
  return configureTex(c, 1, 1, true, true);
}

/** Authentic high-contrast embossed Sudanese Khartoum license plate decal (`السودان | خ 4 • 28419`) */
function createLicensePlateTexture(
  code: string,
  stateCode = 'خ 4',
  bgHex = '#fbf8f1',
  accentHex = '#0c4a6e'
): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(512, 192);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 192);
  // Subtle brushed aluminum reflective gradient for authentic sunlit readability
  const sheen = ctx.createLinearGradient(0, 0, 0, 192);
  sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.08)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 512, 192);
  // Crisp outer stamped frame + inner bevel highlight
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 498, 178);
  ctx.strokeStyle = 'rgba(255,255,255,0.48)';
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 16, 480, 160);
  // Authentic Sudan flag / header band (red / white / black / green hoist triangle)
  ctx.fillStyle = '#c8102e';
  ctx.fillRect(14, 14, 484, 28);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(14, 40, 484, 11);
  ctx.fillStyle = '#090d16';
  ctx.fillRect(14, 50, 484, 8);
  ctx.fillStyle = '#15803d';
  ctx.beginPath();
  ctx.moveTo(14, 14);
  ctx.lineTo(96, 36);
  ctx.lineTo(14, 58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 2;
  ctx.font = '900 26px "Cairo", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('السودان   SUDAN', 302, 29);
  ctx.shadowBlur = 0;
  // Left Khartoum state code badge (`خ 4` private / `خ 3` Raksha / `خ 2` commercial)
  ctx.fillStyle = accentHex;
  ctx.fillRect(18, 62, 134, 114);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 60px "Cairo", sans-serif';
  ctx.fillText(stateCode, 85, 121);
  // Bold vertical divider line
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(152, 56, 6, 124);
  // Main extra-bold stamped plate digits with crisp embossed offset
  ctx.textAlign = 'center';
  ctx.font = '900 94px "Plus Jakarta Sans", monospace';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText(code, 330, 121);
  ctx.fillStyle = '#05070b';
  ctx.fillText(code, 328, 123);
  // Mounting rivet bolts at all four plate corners
  ctx.fillStyle = '#334155';
  for (const [rx, ry] of [
    [32, 74],
    [482, 74],
    [32, 166],
    [482, 166],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(rx - 1.2, ry - 1.2, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#334155';
  }
  // Very subtle Khartoum dust veil so plates look real without losing sharpness
  ctx.fillStyle = 'rgba(182, 152, 108, 0.055)';
  ctx.fillRect(0, 0, 512, 192);
  return configureTex(c, 1, 1, true, true);
}

/** Subtle sun-weathered Khartoum automotive paint texture with lower-sill dust & panel hints */
function createVehiclePaintTexture(baseHex: string, dustAmount = 0.24): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  // Gentle vertical sun-fade & lower Khartoum road dust gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(255, 250, 238, 0.10)');
  grad.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
  grad.addColorStop(0.84, `rgba(176, 142, 98, ${dustAmount * 0.55})`);
  grad.addColorStop(1, `rgba(154, 118, 76, ${dustAmount})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  // Subtle micro-specks of dry desert grit & faint oxidation patches
  for (let i = 0; i < 420; i++) {
    const x = (i * 73) % 256;
    const y = 140 + ((i * 97) % 116);
    const a = ((i * 19) % 10) * 0.012 * dustAmount * 4;
    ctx.fillStyle = i % 2 === 0 ? `rgba(164, 128, 86, ${a})` : `rgba(218, 196, 162, ${a * 0.65})`;
    ctx.fillRect(x, y, 2, 2);
  }
  return configureTex(c, 1, 1, true, true);
}

/** Iconic stamped rear tailgate texture for Sudanese Toyota Hilux (`TOYOTA`) */
function createHiluxTailgateTexture(baseHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(512, 192);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 192);
  const grad = ctx.createLinearGradient(0, 0, 0, 192);
  grad.addColorStop(0, 'rgba(255,255,255,0.12)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(148,112,72,0.34)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 192);
  // Recessed center black latch handle
  ctx.fillStyle = '#1f242b';
  ctx.fillRect(216, 20, 80, 34);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 3;
  ctx.strokeRect(216, 20, 80, 34);
  // Top lip shadow + side seam lines
  ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillRect(10, 0, 4, 192);
  ctx.fillRect(498, 0, 4, 192);
  // Classic bold stamped `TOYOTA` tailgate badge lettering
  ctx.font = '900 72px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.fillText('TOYOTA', 256, 114);
  ctx.fillStyle = '#1f2937';
  ctx.fillText('TOYOTA', 256, 110);
  // Small `HILUX` badge on bottom-right corner
  ctx.font = '800 22px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText('HILUX', 432, 162);
  ctx.fillStyle = 'rgba(176, 144, 102, 0.14)';
  ctx.fillRect(0, 0, 512, 192);
  return configureTex(c, 1, 1, true, true);
}

/** Realistic multi-slat automotive grille texture with metallic emblem */
function createCarGrilleTexture(isPickup = false): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(256, 96);
  ctx.fillStyle = '#11151a';
  ctx.fillRect(0, 0, 256, 96);
  // Dark radiator honeycomb shadow
  ctx.fillStyle = '#1c222a';
  for (let y = 8; y < 88; y += 12) {
    for (let x = 8; x < 248; x += 14) {
      ctx.fillRect(x, y, 10, 8);
    }
  }
  // Bold horizontal slats
  const slatCount = isPickup ? 3 : 2;
  for (let i = 0; i < slatCount; i++) {
    const sy = isPickup ? 18 + i * 24 : 24 + i * 32;
    const sg = ctx.createLinearGradient(0, sy, 0, sy + 12);
    sg.addColorStop(0, '#f1f5f9');
    sg.addColorStop(0.5, '#cbd5e1');
    sg.addColorStop(1, '#64748b');
    ctx.fillStyle = sg;
    ctx.fillRect(8, sy, 240, isPickup ? 10 : 8);
  }
  // Centered oval emblem
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(128, 48, 28, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(128, 48, 14, 17, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(128, 45, 22, 9, 0, 0, Math.PI * 2);
  ctx.stroke();
  return configureTex(c, 1, 1, true, true);
}

/** Realistic automotive wheel face texture (spokes, lug nuts, recessed brake drum) */
function createWheelFaceTexture(style: 'hilux' | 'corolla' | 'raksha'): THREE.CanvasTexture {
  const S = 256;
  const [c, ctx] = makeTexCanvas(S, S);
  const cx = S / 2;
  const cy = S / 2;
  ctx.fillStyle = '#181b1f';
  ctx.fillRect(0, 0, S, S);
  // Rubber sidewall outer ring
  ctx.beginPath();
  ctx.arc(cx, cy, 124, 0, Math.PI * 2);
  ctx.fillStyle = '#1f2328';
  ctx.fill();
  ctx.strokeStyle = '#2d333b';
  ctx.lineWidth = 6;
  ctx.stroke();
  // Alloy/steel rim barrel
  ctx.beginPath();
  ctx.arc(cx, cy, 86, 0, Math.PI * 2);
  const rg = ctx.createRadialGradient(cx, cy, 18, cx, cy, 86);
  rg.addColorStop(0, '#475569');
  rg.addColorStop(0.55, style === 'raksha' ? '#cbd5e1' : '#d8dee6');
  rg.addColorStop(0.92, '#94a3b8');
  rg.addColorStop(1, '#334155');
  ctx.fillStyle = rg;
  ctx.fill();
  // Dark ventilated cutouts / spokes
  ctx.fillStyle = '#13171d';
  if (style === 'hilux') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(0, 0, 18, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (style === 'corolla') {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(-16, -20);
      ctx.lineTo(18, -11);
      ctx.lineTo(18, 11);
      ctx.lineTo(-16, 20);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else {
    // Classic Bajaj steel dish wheel with 4 small oval cooling vents
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  // Center hubcap + chrome lug nuts
  ctx.beginPath();
  ctx.arc(cx, cy, 26, 0, Math.PI * 2);
  ctx.fillStyle = style === 'raksha' ? '#334155' : '#94a3b8';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 3;
  ctx.stroke();
  const lugs = style === 'hilux' ? 6 : style === 'corolla' ? 5 : 4;
  ctx.fillStyle = '#e2e8f0';
  for (let i = 0; i < lugs; i++) {
    const a = (i / lugs) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 19, cy + Math.sin(a) * 19, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
  return configureTex(c, 1, 1, true, true);
}

/** Realistic tinted automotive windshield/glass texture with sky reflection sheen & ceramic frit edge */
function createAutoGlassTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(256, 128);
  const g = ctx.createLinearGradient(0, 0, 256, 128);
  g.addColorStop(0, '#0f2336');
  g.addColorStop(0.22, '#22445f');
  g.addColorStop(0.45, '#3b6482');
  g.addColorStop(0.55, '#19354d');
  g.addColorStop(1, '#0d1d2b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);
  // Subtle top sun-tint band
  ctx.fillStyle = 'rgba(8, 20, 32, 0.42)';
  ctx.fillRect(0, 0, 256, 22);
  // Crisp diagonal Khartoum sky glare streak
  ctx.fillStyle = 'rgba(224, 242, 254, 0.16)';
  ctx.beginPath();
  ctx.moveTo(45, 0);
  ctx.lineTo(105, 0);
  ctx.lineTo(52, 128);
  ctx.lineTo(8, 128);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(126, 0);
  ctx.lineTo(148, 0);
  ctx.lineTo(96, 128);
  ctx.lineTo(78, 128);
  ctx.closePath();
  ctx.fill();
  // Black ceramic windshield gasket border
  ctx.strokeStyle = '#0f1419';
  ctx.lineWidth = 10;
  ctx.strokeRect(4, 4, 248, 120);
  return configureTex(c, 1, 1, true, true);
}

/** Authentic red-white chevron reflective bumper safety strip for Sudanese Rakshas */
function createChevronTapeTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(256, 48);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 48);
  ctx.fillStyle = '#dc2626';
  for (let x = -32; x < 288; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x + 8, 48);
    ctx.lineTo(x - 16, 48);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 44);
  return configureTex(c, 1, 1, true, true);
}

/** Subtle Khartoum weathered red-sand brick base texture for exposed villa plinths */
function createStonePlinthTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(256, 128);
  ctx.fillStyle = '#a49581';
  ctx.fillRect(0, 0, 256, 128);
  const bw = 64;
  const bh = 32;
  for (let r = 0; r < 4; r++) {
    const off = (r % 2) * (bw / 2);
    for (let col = -1; col < 5; col++) {
      const tint = (r * 3 + col * 5) % 4;
      ctx.fillStyle =
        tint === 0 ? '#b1a18c' : tint === 1 ? '#9d8c77' : tint === 2 ? '#a9957d' : '#92816e';
      ctx.fillRect(col * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
    }
  }
  return configureTex(c, 3, 1, true, false);
}

export function buildSudaneseExterior3D(opts: SudaneseExteriorOptions): SudaneseExteriorHandle {
  const {
    root,
    microDetailsGroup,
    distantDetailsGroup,
    textures,
    trackGeom,
    trackMat,
    makeMat,
    paverMat,
    stuccoWhiteMat,
    darkMullionMat,
    aluminumTrimMat,
    woodSlatMat,
    entranceSconceMat,
    pillarLanternMat,
  } = opts;

  const createdTextures: THREE.Texture[] = [];
  const trackedTex = <T extends THREE.CanvasTexture>(t: T) => {
    createdTextures.push(t);
    return t;
  };

  // --- Procedural Sudanese Neighborhood Textures & Materials ---
  const earthTex = trackedTex(createKhartoumEarthTexture());
  const asphaltBundle = createSudaneseAsphaltBundle();
  trackedTex(asphaltBundle.map);
  trackedTex(asphaltBundle.bumpMap);
  trackedTex(asphaltBundle.roughnessMap);
  // World-space isotropic asphalt scaling (1 seamless tile = ~6m x 6m across EVERY road & intersection!)
  const makeRoadMat = (tileX: number, tileY: number) => {
    const m = asphaltBundle.map.clone();
    m.repeat.set(tileX, tileY);
    m.needsUpdate = true;
    createdTextures.push(m);
    const b = asphaltBundle.bumpMap.clone();
    b.repeat.set(tileX, tileY);
    b.needsUpdate = true;
    createdTextures.push(b);
    const r = asphaltBundle.roughnessMap.clone();
    r.repeat.set(tileX, tileY);
    r.needsUpdate = true;
    createdTextures.push(r);
    return trackMat(
      makeMat({
        map: m,
        bumpMap: b,
        bumpScale: 0.072,
        roughnessMap: r,
        roughness: 0.88,
        metalness: 0.04,
        envMapIntensity: 0.42,
      })
    );
  };
  const roadSandEdgeTex = trackedTex(createRoadSandEdgeTexture());
  const neemFoliageTex = trackedTex(createNeemFoliageTexture());
  const usharLeafTex = trackedTex(createUsharLeafTexture());
  const breezeBlockTex = trackedTex(createSudaneseBreezeBlockTexture());
  const wornPaintTex = trackedTex(createWornPaintTexture());
  const speedBumpTex = trackedTex(createSpeedBumpTexture());
  const redBrickTex = trackedTex(createSudaneseRedBrickTexture());
  const engineLouverTex = trackedTex(createEngineLouverTexture());
  const rakshaDashTex = trackedTex(createRakshaDashTexture());

  const sidewalkTex = trackedTex(createInterlockSidewalkTexture());
  const bayTex = trackedTex(createAccessibleBayTexture());
  const totemTex = trackedTex(createClinicTotemTexture());
  const shopSignTex = trackedTex(createShopSignTexture());
  const shopGoodsTex = trackedTex(createShopGoodsTexture());
  const ambulanceSideTex = trackedTex(createAmbulanceBadgeTexture());
  // Authentic real-world Khartoum building palette (sun-bleached lime, dusty cement grey, weathered ochre, muted clay)
  const plasterCreamTex = trackedTex(createWeatheredPlasterTexture('#e2dcd1', 0.18, '#745c44'));
  const plasterSandTex = trackedTex(createWeatheredPlasterTexture('#c9b592', 0.23, '#6b5138'));
  const plasterWarmTex = trackedTex(createWeatheredPlasterTexture('#b5aea3', 0.21, '#585147')); // Authentic raw Khartoum concrete grey!
  const plasterAlabasterTex = trackedTex(createWeatheredPlasterTexture('#d6cfc2', 0.17, '#6f5c48'));
  const plasterRoseTex = trackedTex(createWeatheredPlasterTexture('#c4a087', 0.2, '#694436')); // Sun-faded dusty terracotta clay
  const detailedWinTex = trackedTex(createDetailedWindowTexture('#24435e', false));
  const detailedWinWarmTex = trackedTex(createDetailedWindowTexture('#2e4254', true));
  const corrugatedTex = trackedTex(createCorrugatedSheetTexture());
  const rollShutterTex = trackedTex(createRollShutterTexture());
  const plateRakshaTex = trackedTex(createLicensePlateTexture('48219', 'خ 3', '#f8d846', '#9a3412'));
  const plateRakshaTex2 = trackedTex(createLicensePlateTexture('61504', 'خ 3', '#f8d846', '#9a3412'));
  const plateRakshaTex3 = trackedTex(createLicensePlateTexture('33972', 'خ 3', '#f8d846', '#9a3412'));
  const plateRakshaTex4 = trackedTex(createLicensePlateTexture('80415', 'خ 3', '#f8d846', '#9a3412'));
  const plateCarTex = trackedTex(createLicensePlateTexture('28419', 'خ 4', '#fbf8f1', '#0c4a6e'));
  const plateCarTex2 = trackedTex(createLicensePlateTexture('54107', 'خ 4', '#fbf8f1', '#0c4a6e'));
  const plateCarTex3 = trackedTex(createLicensePlateTexture('90362', 'خ 4', '#fbf8f1', '#0c4a6e'));
  const plateAmbTex = trackedTex(createLicensePlateTexture('71408', 'خ 2', '#fbf8f1', '#14532d'));
  const carWhitePaintTex = trackedTex(createVehiclePaintTexture('#e5dfd2', 0.28));
  const carSilverPaintTex = trackedTex(createVehiclePaintTexture('#b5bcc3', 0.24));
  const carBeigePaintTex = trackedTex(createVehiclePaintTexture('#c9b899', 0.26));
  const carMaroonPaintTex = trackedTex(createVehiclePaintTexture('#6c2d32', 0.24));
  const hiluxTailWhiteTex = trackedTex(createHiluxTailgateTexture('#e5dfd2'));
  const hiluxTailSilverTex = trackedTex(createHiluxTailgateTexture('#b5bcc3'));
  const pickupGrilleTex = trackedTex(createCarGrilleTexture(true));
  const sedanGrilleTex = trackedTex(createCarGrilleTexture(false));
  const wheelHiluxTex = trackedTex(createWheelFaceTexture('hilux'));
  const wheelCorollaTex = trackedTex(createWheelFaceTexture('corolla'));
  const wheelRakshaTex = trackedTex(createWheelFaceTexture('raksha'));
  const autoGlassTex = trackedTex(createAutoGlassTexture());
  const chevronTapeTex = trackedTex(createChevronTapeTexture());
  const stonePlinthTex = trackedTex(createStonePlinthTexture());

  const desertGroundMat = trackMat(makeMat({ map: earthTex, roughness: 0.96, metalness: 0.0 }));
  const unifiedRoadMat = makeRoadMat(1, 1);
  const roadSandEdgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: roadSandEdgeTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.99,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const speedBumpMat = trackMat(
    makeMat({ map: speedBumpTex, color: 0x9b9283, roughness: 0.94, metalness: 0.01 })
  );
  const redBrickMat = trackMat(
    makeMat({ map: redBrickTex, bumpMap: textures.stuccoBump, bumpScale: 0.045, roughness: 0.95 })
  );
  const rebarMat = trackMat(makeMat({ color: 0x3b2c26, roughness: 0.72, metalness: 0.58 }));
  const engineLouverMat = trackMat(
    new THREE.MeshBasicMaterial({ map: engineLouverTex, transparent: true, depthWrite: false })
  );
  const rakshaDashMat = trackMat(makeMat({ map: rakshaDashTex, roughness: 0.45, metalness: 0.1 }));

  const sidewalkMat = trackMat(makeMat({ map: sidewalkTex, roughness: 0.9, metalness: 0.01 }));
  const curbConcreteMat = trackMat(makeMat({ color: 0xb7a78e, roughness: 0.92, metalness: 0.01 }));
  const stonePlinthMat = trackMat(
    makeMat({ map: stonePlinthTex, bumpMap: textures.stuccoBump, bumpScale: 0.032, roughness: 0.93 })
  );
  // Authentic dusty Sudanese Black & White painted curbstones for clinic sidewalk
  const curbBlackMat = trackMat(makeMat({ color: 0x222427, roughness: 0.9, metalness: 0.02 }));
  const curbWhiteMat = trackMat(makeMat({ color: 0xe6e2da, roughness: 0.9, metalness: 0.01 }));
  const curbCreamMat = trackMat(makeMat({ color: 0xd9cfc0, roughness: 0.9, metalness: 0.01 }));
  const stripeWhiteMat = trackMat(
    makeMat({
      map: wornPaintTex,
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const bayBlueMat = trackMat(
    makeMat({
      map: bayTex,
      roughness: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Authentic weathered Sudanese plastered villa palette (multi-tone realism, zero cartoon pastels!)
  const villaCreamMat = trackMat(
    makeMat({ map: plasterCreamTex, bumpMap: textures.stuccoBump, bumpScale: 0.036, roughness: 0.92 })
  );
  const villaSandMat = trackMat(
    makeMat({ map: plasterSandTex, bumpMap: textures.stuccoBump, bumpScale: 0.038, roughness: 0.93 })
  );
  const villaWarmMat = trackMat(
    makeMat({ map: plasterWarmTex, bumpMap: textures.stuccoBump, bumpScale: 0.04, roughness: 0.94 })
  );
  const villaAlabasterMat = trackMat(
    makeMat({ map: plasterAlabasterTex, bumpMap: textures.stuccoBump, bumpScale: 0.034, roughness: 0.91 })
  );
  const villaRoseMat = trackMat(
    makeMat({ map: plasterRoseTex, bumpMap: textures.stuccoBump, bumpScale: 0.038, roughness: 0.93 })
  );
  const detailedWinMat = trackMat(
    makeMat({ map: detailedWinTex, roughness: 0.14, metalness: 0.34, envMapIntensity: 0.88 })
  );
  const detailedWinWarmMat = trackMat(
    makeMat({
      map: detailedWinWarmTex,
      emissive: 0xffd28e,
      emissiveIntensity: 0.1,
      roughness: 0.16,
      metalness: 0.25,
      envMapIntensity: 0.82,
    })
  );
  const corrugatedMat = trackMat(
    makeMat({ map: corrugatedTex, roughness: 0.56, metalness: 0.52, side: THREE.DoubleSide })
  );
  const rollShutterMat = trackMat(
    makeMat({ map: rollShutterTex, roughness: 0.58, metalness: 0.48 })
  );
  const clinicBlueTrimMat = trackMat(makeMat({ color: 0x0e4f8c, roughness: 0.45, metalness: 0.16 }));
  const cyanAccentMat = trackMat(
    makeMat({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.6,
      roughness: 0.25,
    })
  );
  const terracottaCopingMat = trackMat(makeMat({ color: 0xa86b46, bumpMap: textures.stuccoBump, bumpScale: 0.02, roughness: 0.88 }));
  const shutterBlueMat = trackMat(makeMat({ color: 0x25537c, roughness: 0.72, metalness: 0.1 }));
  const shutterTealMat = trackMat(makeMat({ color: 0x27625c, roughness: 0.72, metalness: 0.1 }));
  const shutterBrownMat = trackMat(makeMat({ color: 0x624432, roughness: 0.78, metalness: 0.05 }));
  const ironGateMat = trackMat(makeMat({ color: 0x232b34, roughness: 0.48, metalness: 0.72 }));
  const mudSplashMat = trackMat(
    makeMat({ map: plasterSandTex, color: 0x8a7c6b, bumpMap: textures.stuccoBump, bumpScale: 0.04, roughness: 0.97 })
  );
  const rainStainMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x3a3026,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const ribbedGatePalette = [
    trackMat(makeMat({ map: corrugatedTex, color: 0x3d5c6e, roughness: 0.6, metalness: 0.38 })),
    trackMat(makeMat({ map: corrugatedTex, color: 0x36524b, roughness: 0.62, metalness: 0.36 })),
    trackMat(makeMat({ map: corrugatedTex, color: 0x5c4236, roughness: 0.66, metalness: 0.32 })),
    trackMat(makeMat({ map: corrugatedTex, color: 0x3c444d, roughness: 0.56, metalness: 0.44 })),
  ];
  const hoshRawCementMat = trackMat(
    makeMat({ map: plasterAlabasterTex, color: 0xa8a095, bumpMap: textures.stuccoBump, bumpScale: 0.046, roughness: 0.96 })
  );
  const galvSteelMat = trackMat(makeMat({ color: 0x9aa4ae, roughness: 0.42, metalness: 0.74 }));
  const waterTankMat = trackMat(makeMat({ color: 0x1e60a8, roughness: 0.42, metalness: 0.08 }));
  const waterTankAltMat = trackMat(makeMat({ color: 0x2b75bd, roughness: 0.48, metalness: 0.06 }));
  const breezeBlockMat = trackMat(makeMat({ map: breezeBlockTex, roughness: 0.92 }));
  const usharLeafMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: usharLeafTex,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.0,
    })
  );
  const usharStemMat = trackMat(makeMat({ color: 0xa2a58e, roughness: 0.94, metalness: 0.0 }));
  const usharPodMat = trackMat(makeMat({ color: 0x7e9d68, roughness: 0.72, metalness: 0.02 }));
  const treeBasinSoilMat = trackMat(makeMat({ color: 0x7a5c3d, roughness: 0.97, metalness: 0.0 }));
  const treeBasinRimMat = trackMat(makeMat({ color: 0xb9aa92, roughness: 0.94, metalness: 0.0 }));
  const pvcPipeMat = trackMat(makeMat({ color: 0xd9d4cb, roughness: 0.52, metalness: 0.04 }));
  const acBodyMat = trackMat(makeMat({ color: 0xe3e6ea, roughness: 0.52, metalness: 0.16 }));
  const shopSignMat = trackMat(
    makeMat({ map: shopSignTex, emissive: 0x0b4024, emissiveIntensity: 0.12, roughness: 0.48 })
  );
  const shopGoodsMat = trackMat(
    makeMat({ map: shopGoodsTex, emissive: 0xffe4b5, emissiveIntensity: 0.14, roughness: 0.72 })
  );
  const totemSignMat = trackMat(
    makeMat({ map: totemTex, emissive: 0x0ea5e9, emissiveIntensity: 0.36, roughness: 0.35 })
  );
  const ambulanceSideMat = trackMat(makeMat({ map: ambulanceSideTex, roughness: 0.32, metalness: 0.12 }));

  // Vehicle & flora materials (authentic matte rubber vs glossy painted sheet metal vs matte canvas!)
  const rakshaYellowMat = trackMat(makeMat({ color: 0xf2b018, roughness: 0.28, metalness: 0.22 }));
  const rakshaGreenMat = trackMat(makeMat({ color: 0x096643, roughness: 0.32, metalness: 0.2 }));
  const rakshaNavyMat = trackMat(makeMat({ color: 0x16385c, roughness: 0.32, metalness: 0.22 }));
  const rakshaMaroonMat = trackMat(makeMat({ color: 0x6b2024, roughness: 0.34, metalness: 0.2 }));
  const rakshaDarkSlateMat = trackMat(makeMat({ color: 0x1f2830, roughness: 0.34, metalness: 0.22 }));
  const rakshaTealMat = trackMat(makeMat({ color: 0x0f766e, roughness: 0.33, metalness: 0.2 }));
  const rakshaRustMat = trackMat(makeMat({ color: 0xa84a12, roughness: 0.35, metalness: 0.18 }));
  const rakshaCanopyMat = trackMat(makeMat({ color: 0x114f38, bumpMap: textures.fabricWeaveBump, bumpScale: 0.015, roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide }));
  const rakshaCanopyNavyMat = trackMat(makeMat({ color: 0x1d3145, bumpMap: textures.fabricWeaveBump, bumpScale: 0.015, roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide }));
  const rakshaCanopySlateMat = trackMat(makeMat({ color: 0x262d33, bumpMap: textures.fabricWeaveBump, bumpScale: 0.015, roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide }));
  const rakshaCanopyTealMat = trackMat(makeMat({ color: 0x134e4a, bumpMap: textures.fabricWeaveBump, bumpScale: 0.015, roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide }));
  const rakshaCanopyBrownMat = trackMat(makeMat({ color: 0x3b2a20, bumpMap: textures.fabricWeaveBump, bumpScale: 0.015, roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide }));
  const rakshaLiveries = [
    { body: rakshaGreenMat, canopy: rakshaCanopyMat },
    { body: rakshaNavyMat, canopy: rakshaCanopyNavyMat },
    { body: rakshaMaroonMat, canopy: rakshaCanopySlateMat },
    { body: rakshaDarkSlateMat, canopy: rakshaCanopySlateMat },
    { body: rakshaTealMat, canopy: rakshaCanopyTealMat },
    { body: rakshaRustMat, canopy: rakshaCanopyBrownMat },
  ];
  const rakshaSeatMat = trackMat(makeMat({ color: 0x22262b, roughness: 0.78, metalness: 0.04 }));
  const tireMat = trackMat(makeMat({ color: 0x1a1e22, roughness: 0.94, metalness: 0.02 }));
  const rimMat = trackMat(makeMat({ color: 0xcbd5e1, roughness: 0.24, metalness: 0.84 }));
  const chromeMat = trackMat(makeMat({ color: 0xe6ecf2, roughness: 0.14, metalness: 0.94 }));
  // Fast sun-weathered Khartoum automotive paints (shared MeshStandardMaterial shader — instant WebGL compile!)
  const makeCarPaintMat = (tex: THREE.CanvasTexture, rough = 0.28, metal = 0.22, env = 1.0) =>
    trackMat(
      makeMat({
        map: tex,
        roughness: rough,
        metalness: metal,
        envMapIntensity: env,
      })
    );
  const carWhiteMat = makeCarPaintMat(carWhitePaintTex, 0.34, 0.14, 0.95);
  const carSilverMat = makeCarPaintMat(carSilverPaintTex, 0.26, 0.52, 1.15);
  const carBeigeMat = makeCarPaintMat(carBeigePaintTex, 0.34, 0.22, 0.95);
  const carMaroonMat = makeCarPaintMat(carMaroonPaintTex, 0.3, 0.34, 1.05);
  const hiluxTailWhiteMat = trackMat(makeMat({ map: hiluxTailWhiteTex, roughness: 0.36, metalness: 0.14, envMapIntensity: 0.95 }));
  const hiluxTailSilverMat = trackMat(makeMat({ map: hiluxTailSilverTex, roughness: 0.28, metalness: 0.48, envMapIntensity: 1.1 }));
  const pickupGrilleMat = trackMat(makeMat({ map: pickupGrilleTex, roughness: 0.34, metalness: 0.52 }));
  const sedanGrilleMat = trackMat(makeMat({ map: sedanGrilleTex, roughness: 0.32, metalness: 0.58 }));
  const wheelHiluxFaceMat = trackMat(makeMat({ map: wheelHiluxTex, roughness: 0.48, metalness: 0.42 }));
  const wheelCorollaFaceMat = trackMat(makeMat({ map: wheelCorollaTex, roughness: 0.42, metalness: 0.52 }));
  const wheelRakshaFaceMat = trackMat(makeMat({ map: wheelRakshaTex, roughness: 0.52, metalness: 0.38 }));
  const bedLinerMat = trackMat(makeMat({ color: 0x202429, roughness: 0.92, metalness: 0.08 }));
  const carGlassMat = trackMat(
    makeMat({
      map: autoGlassTex,
      roughness: 0.06,
      metalness: 0.48,
      envMapIntensity: 1.25,
    })
  );
  const chevronTapeMat = trackMat(makeMat({ map: chevronTapeTex, roughness: 0.36, metalness: 0.12 }));
  const redCrossMat = trackMat(makeMat({ color: 0xdc2626, roughness: 0.34, metalness: 0.08 }));
  const beaconRedMat = trackMat(
    makeMat({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.35, roughness: 0.22 })
  );
  const beaconBlueMat = trackMat(
    makeMat({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 0.35, roughness: 0.22 })
  );
  const headlightMat = trackMat(
    makeMat({ color: 0xfefce8, emissive: 0xfef08a, emissiveIntensity: 0.5, roughness: 0.12, metalness: 0.25 })
  );
  const amberMat = trackMat(makeMat({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.32, roughness: 0.22 }));
  const taillightMat = trackMat(
    makeMat({ color: 0xc81e1e, emissive: 0xef4444, emissiveIntensity: 0.35, roughness: 0.22 })
  );
  const reverseLightMat = trackMat(makeMat({ color: 0xf1f5f9, emissive: 0xe2e8f0, emissiveIntensity: 0.18, roughness: 0.18 }));
  const makePlateMat = (tex: THREE.CanvasTexture) =>
    trackMat(
      makeMat({
        map: tex,
        roughness: 0.36,
        metalness: 0.1,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
  const plateRakshaMats = [
    makePlateMat(plateRakshaTex),
    makePlateMat(plateRakshaTex2),
    makePlateMat(plateRakshaTex3),
    makePlateMat(plateRakshaTex4),
  ];
  const plateRakshaMat = plateRakshaMats[0];
  const plateCarMat = makePlateMat(plateCarTex);
  const plateCarMat2 = makePlateMat(plateCarTex2);
  const plateCarMat3 = makePlateMat(plateCarTex3);
  const plateAmbMat = makePlateMat(plateAmbTex);
  const bikeBlueMat = trackMat(makeMat({ color: 0x0284c7, roughness: 0.36, metalness: 0.55 }));
  const streetLampGlowMat = trackMat(
    makeMat({ color: 0xfff3d0, emissive: 0xf59e0b, emissiveIntensity: 0.18, roughness: 0.28 })
  );
  const utilityConcreteMat = trackMat(makeMat({ color: 0xa89d8b, roughness: 0.9 }));
  const palmTrunkMat = trackMat(
    makeMat({ color: 0x826344, bumpMap: textures.barkBump, bumpScale: 0.045, roughness: 0.92 })
  );
  const shrubLeafMat = trackMat(makeMat({ color: 0x366d32, roughness: 0.85 }));
  const bougMagentaMat = trackMat(makeMat({ color: 0xc82b6e, roughness: 0.78 }));
  const bougCoralMat = trackMat(makeMat({ color: 0xe05d4e, roughness: 0.78 }));
  const bougPinkMat = trackMat(makeMat({ color: 0xe56ba2, roughness: 0.78 }));
  const solarPadConcreteMat = trackMat(makeMat({ color: 0xbeb5a6, roughness: 0.9 }));
  const solarRailMat = trackMat(makeMat({ color: 0x8b95a3, roughness: 0.38, metalness: 0.74 }));

  // =========================================================================
  // 1. SUN-BAKED KHARTOUM EARTH GROUND (Tight Urban Block, Warm Sand/Silt)
  // =========================================================================
  const groundGeom = trackGeom(new THREE.PlaneGeometry(168, 168, 24, 24));
  groundGeom.rotateX(-Math.PI / 2);
  const gp = groundGeom.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < gp.count; i++) {
    const wx = gp.getX(i) + 14;
    const wz = gp.getZ(i) + 12;
    const insideCity = wx >= -22 && wx <= 50 && wz >= -18 && wz <= 42;
    if (!insideCity) {
      const dist = Math.max(
        0,
        Math.hypot(Math.max(0, Math.abs(wx - 14) - 34), Math.max(0, Math.abs(wz - 12) - 28))
      );
      const blend = Math.min(1, dist / 14);
      gp.setY(
        i,
        (Math.sin(wx * 0.09 + wz * 0.06) * 0.42 + Math.cos(wx * 0.07 - wz * 0.11) * 0.32) * blend
      );
    }
  }
  groundGeom.computeVertexNormals();
  const outerGround = new THREE.Mesh(groundGeom, desertGroundMat);
  outerGround.position.set(14, -0.04, 12);
  outerGround.receiveShadow = true;
  root.add(outerGround);

  // =========================================================================
  // 2. SEAMLESS WORLD-SPACE KHARTOUM ASPHALT STREETS & CLEAN INTERSECTIONS
  // =========================================================================
  // Single flush height (y = 0.011) + true world-space UVs (1 tile = 6m x 6m) so intersections have ZERO seams or overlapping edges!
  const addWorldRoadPatch = (cx: number, cz: number, w: number, d: number) => {
    const geom = trackGeom(new THREE.PlaneGeometry(w, d));
    geom.rotateX(-Math.PI / 2);
    const pos = geom.attributes.position as THREE.BufferAttribute;
    const uv = geom.attributes.uv as THREE.BufferAttribute;
    const TILE = 6.0;
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + cx;
      const wz = pos.getZ(i) + cz;
      uv.setXY(i, wx / TILE, wz / TILE);
    }
    uv.needsUpdate = true;
    const mesh = new THREE.Mesh(geom, unifiedRoadMat);
    mesh.position.set(cx, 0.011, cz);
    mesh.receiveShadow = true;
    root.add(mesh);
  };

  // Continuous East street (x = 29.0..33.8, z = -31..53)
  addWorldRoadPatch(31.4, 11.0, 4.8, 84.0);
  // Continuous West lane (x = -9.6..-6.5, z = -31..53)
  addWorldRoadPatch(-8.05, 11.0, 3.1, 84.0);
  // Non-overlapping North street segments meeting the exact intersection squares flush!
  addWorldRoadPatch(-19.3, -1.7, 19.4, 4.2); // west of West lane (-29..-9.6)
  addWorldRoadPatch(11.25, -1.7, 35.5, 4.2); // between West & East (-6.5..29.0)
  addWorldRoadPatch(43.4, -1.7, 19.2, 4.2); // east of East street (33.8..53.0)
  // Non-overlapping South street segments meeting intersections flush!
  addWorldRoadPatch(-19.3, 25.7, 19.4, 4.2);
  addWorldRoadPatch(11.25, 25.7, 35.5, 4.2);
  addWorldRoadPatch(43.4, 25.7, 19.2, 4.2);

  // Keep asphalt intersections wide open, flat, and completely clear for Rakshas & cars to turn naturally!

  // Interlocking brick sidewalks wrapping the clinic compound closely
  const eastSidewalk = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.2, 0.09, 23.2)), sidewalkMat);
  eastSidewalk.position.set(27.9, 0.018, 12.0);
  eastSidewalk.receiveShadow = true;
  root.add(eastSidewalk);

  const northSidewalk = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(35.4, 0.09, 1.85)), sidewalkMat);
  northSidewalk.position.set(11.3, 0.016, 1.15);
  northSidewalk.receiveShadow = true;
  root.add(northSidewalk);

  const southSidewalk = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(35.4, 0.09, 1.7)), sidewalkMat);
  southSidewalk.position.set(11.3, 0.016, 22.8);
  southSidewalk.receiveShadow = true;
  root.add(southSidewalk);

  const westSidewalk = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.1, 0.09, 23.2)), sidewalkMat);
  westSidewalk.position.set(-6.1, 0.016, 12.0);
  westSidewalk.receiveShadow = true;
  root.add(westSidewalk);

  // Segmented opposite sidewalks stopping cleanly BEFORE every intersection so streets stay 100% open!
  const addOppWalk = (cx: number, cz: number, w: number, d: number) => {
    const m = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(w, 0.09, d)), sidewalkMat);
    m.position.set(cx, 0.016, cz);
    m.receiveShadow = true;
    root.add(m);
  };
  // East side opposite sidewalks (North of z=-3.8, between z=0.4..23.6, South of z=27.8)
  addOppWalk(34.5, -16.4, 1.4, 25.2);
  addOppWalk(34.5, 12.0, 1.4, 23.2);
  addOppWalk(34.5, 39.4, 1.4, 23.2);
  // West side opposite sidewalks (split cleanly at North & South streets)
  addOppWalk(-10.15, -16.4, 1.1, 25.2);
  addOppWalk(-10.15, 12.0, 1.1, 23.2);
  addOppWalk(-10.15, 39.4, 1.1, 23.2);
  // North side opposite sidewalks (split cleanly at West & East streets)
  addOppWalk(-19.3, -4.45, 19.4, 1.35);
  addOppWalk(11.25, -4.45, 35.5, 1.35);
  addOppWalk(43.4, -4.45, 19.2, 1.35);
  // South side opposite sidewalks (split cleanly at West & East streets)
  addOppWalk(-19.3, 28.45, 19.4, 1.3);
  addOppWalk(11.25, 28.45, 35.5, 1.3);
  addOppWalk(43.4, 28.45, 19.2, 1.3);

  // Painted Sudanese alternating Black & White curbs along the clinic sidewalk, plain concrete elsewhere
  const addSegmentedCurb = (x: number, zStart: number, zEnd: number, segLen = 0.85, painted = true) => {
    let idx = 0;
    for (let z = zStart; z < zEnd - 0.05; z += segLen) {
      const len = Math.min(segLen, zEnd - z);
      const mat = painted ? (idx % 2 === 0 ? curbBlackMat : curbWhiteMat) : curbConcreteMat;
      const m = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.18, 0.13, len - 0.02)), mat);
      m.position.set(x, 0.04, z + len / 2);
      m.receiveShadow = true;
      root.add(m);
      idx++;
    }
  };
  addSegmentedCurb(29.02, 0.9, 13.7, 0.9, true);
  addSegmentedCurb(29.02, 16.3, 23.1, 0.9, true);
  addSegmentedCurb(33.8, 0.9, 23.1, 1.6, false);

  const addHorizontalCurb = (z: number, xStart: number, xEnd: number, painted = false, segLen = 0.92) => {
    if (!painted) {
      const m = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(xEnd - xStart, 0.13, 0.18)), curbConcreteMat);
      m.position.set((xStart + xEnd) / 2, 0.04, z);
      m.receiveShadow = true;
      root.add(m);
      return;
    }
    let idx = 0;
    for (let x = xStart; x < xEnd - 0.05; x += segLen) {
      const len = Math.min(segLen, xEnd - x);
      const mat = idx % 2 === 0 ? curbBlackMat : curbWhiteMat;
      const m = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(len - 0.02, 0.13, 0.18)), mat);
      m.position.set(x + len / 2, 0.04, z);
      m.receiveShadow = true;
      root.add(m);
      idx++;
    }
  };
  addHorizontalCurb(0.4, -6.0, 28.4, true, 0.92);
  addHorizontalCurb(-3.8, -6.0, 28.4, false);
  addHorizontalCurb(-3.8, 34.4, 44.0, false);
  addHorizontalCurb(23.6, -6.0, 28.4, true, 0.92);
  addHorizontalCurb(27.8, -6.0, 28.4, false);
  addHorizontalCurb(27.8, 34.4, 44.0, false);

  // Plain unmarked worn Sudanese asphalt outside clinic & waiting rank (no painted bays, crosswalks, or dashes)

  // Intersection-FREE natural Khartoum sand drifts strictly along curb segments between corners!
  // Zero overlapping X-shapes or angled stripes across intersections!
  const addCleanSandSegment = (
    xStart: number,
    zStart: number,
    xEnd: number,
    zEnd: number,
    maxReach: number,
    normalDir: 1 | -1
  ) => {
    const isAlongZ = Math.abs(zEnd - zStart) >= Math.abs(xEnd - xStart);
    const len = Math.max(1, isAlongZ ? Math.abs(zEnd - zStart) : Math.abs(xEnd - xStart));
    const segs = Math.max(8, Math.round(len * 1.2));
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      // Taper reach softly down to zero at both segment ends so edges vanish seamlessly near intersections!
      const endFade = Math.sin(t * Math.PI);
      const env = Math.min(1, endFade * 2.4);
      const noiseW =
        0.48 +
        0.34 * Math.sin(t * len * 0.42 + xStart * 0.3 + zStart * 0.2) +
        0.18 * Math.cos(t * len * 0.91 + zEnd * 0.5);
      const wHere = Math.max(0.12, maxReach * Math.max(0.25, noiseW) * env);

      const cx = THREE.MathUtils.lerp(xStart, xEnd, t);
      const cz = THREE.MathUtils.lerp(zStart, zEnd, t);
      if (isAlongZ) {
        positions.push(cx, 0.0135, cz, cx + normalDir * wHere, 0.0135, cz);
      } else {
        positions.push(cx, 0.0135, cz, cx, 0.0135, cz + normalDir * wHere);
      }
      uvs.push(0.02, t * (len / 5.5), 0.98, t * (len / 5.5));
      if (i < segs) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    const m = new THREE.Mesh(trackGeom(g), roadSandEdgeMat);
    m.receiveShadow = true;
    root.add(m);
  };
  // Natural Khartoum sand drifts strictly hugging curb gutters (slightly richer right in front of the clinic!)
  addCleanSandSegment(29.02, 1.2, 29.02, 13.4, 0.62, 1);
  addCleanSandSegment(29.02, 16.6, 29.02, 22.9, 0.58, 1);
  addCleanSandSegment(33.78, 1.6, 33.78, 22.6, 0.62, -1);
  addCleanSandSegment(33.78, -21, 33.78, -4.6, 0.58, -1);
  addCleanSandSegment(29.02, 28.8, 29.02, 41, 0.56, 1);
  // North residential street segments (patchy light drifts on gutters)
  addCleanSandSegment(-5.8, 0.38, 12.2, 0.38, 0.42, -1);
  addCleanSandSegment(14.0, 0.38, 28.2, 0.38, 0.52, -1);
  addCleanSandSegment(-5.8, -3.78, 28.2, -3.78, 0.54, 1);
  // South residential street segments
  addCleanSandSegment(-5.8, 23.62, 28.2, 23.62, 0.52, 1);
  addCleanSandSegment(-5.8, 27.78, 28.2, 27.78, 0.56, -1);
  // West compact lane segments
  addCleanSandSegment(-6.52, 1.4, -6.52, 22.6, 0.4, -1);
  addCleanSandSegment(-9.58, 1.4, -9.58, 22.6, 0.44, 1);

  // Physical scattered sand grains, fine gravel & tiny silt drifts (TWO lightweight InstancedMeshes — zero perf hit!)
  {
    let grainSeed = 91427;
    const gRand = () => {
      grainSeed = (grainSeed * 1664525 + 1013904223) >>> 0;
      return grainSeed / 4294967296;
    };
    const grainGeom = trackGeom(new THREE.DodecahedronGeometry(0.024, 0));
    const grainMat = trackMat(makeMat({ color: 0xffffff, roughness: 0.96, metalness: 0.0 }));
    const clumpGeom = trackGeom(new THREE.CylinderGeometry(0.09, 0.14, 0.018, 6));
    const clumpMat = trackMat(makeMat({ color: 0xffffff, roughness: 0.98, metalness: 0.0 }));

    const grainPalette = [0xd4b282, 0xc39c6b, 0xb18858, 0xe1cda8, 0x9b7a55, 0x7c6954];
    const clumpPalette = [0xcfaa79, 0xc29967, 0xb58b59, 0xd8bc92];

    const grainEntries: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; col: number }> = [];
    const clumpEntries: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; col: number }> = [];

    // 1) Front of clinic East curb (`x = 29.02`, interlock edge `28.72..29.00`, asphalt edge `29.11..30.15`)
    for (let i = 0; i < 165; i++) {
      const z = 0.85 + gRand() * 22.35;
      // Keep the pedestrian clinic entrance apron (`13.7..16.3`) much lighter/sparser
      const inEntrance = z > 13.5 && z < 16.5;
      if (inEntrance && gRand() < 0.72) continue;
      // Bias strongly toward the curb gutter seam, tapering out organically onto asphalt
      const sideRoll = gRand();
      let x: number;
      let y = 0.018;
      if (sideRoll < 0.18) {
        // Blown just onto the clinic black-and-white interlock edge
        x = 28.62 + gRand() * 0.36;
        y = 0.068;
      } else {
        const reach = Math.pow(gRand(), 1.65) * 0.98;
        x = 29.12 + reach;
        y = 0.017;
      }
      const s = 0.55 + gRand() * 1.45;
      grainEntries.push({
        x,
        y,
        z,
        sx: s * (0.8 + gRand() * 0.6),
        sy: s * (0.28 + gRand() * 0.32),
        sz: s * (0.8 + gRand() * 0.65),
        ry: gRand() * Math.PI * 2,
        col: grainPalette[Math.floor(gRand() * grainPalette.length)],
      });
    }
    // Delicate wind-blown fine sand ripples/clumps hugging the clinic East gutter
    for (let i = 0; i < 58; i++) {
      const z = 1.0 + gRand() * 22.0;
      if (z > 13.6 && z < 16.4 && gRand() < 0.8) continue;
      const x = 29.11 + Math.pow(gRand(), 1.55) * 0.56;
      const sx = 0.65 + gRand() * 1.35;
      const sz = 0.9 + gRand() * 2.1;
      clumpEntries.push({
        x,
        y: 0.013,
        z,
        sx,
        sy: 0.45 + gRand() * 0.65,
        sz,
        ry: (gRand() - 0.5) * 0.55,
        col: clumpPalette[Math.floor(gRand() * clumpPalette.length)],
      });
    }

    // 2) Opposite East curb edge (`x = 33.15..33.76`)
    for (let i = 0; i < 52; i++) {
      const z = 1.1 + gRand() * 21.8;
      grainEntries.push({
        x: 33.74 - Math.pow(gRand(), 1.5) * 0.64,
        y: 0.017,
        z,
        sx: 0.7 + gRand() * 1.4,
        sy: 0.3 + gRand() * 0.32,
        sz: 0.7 + gRand() * 1.4,
        ry: gRand() * Math.PI * 2,
        col: grainPalette[Math.floor(gRand() * grainPalette.length)],
      });
    }
    for (let i = 0; i < 20; i++) {
      clumpEntries.push({
        x: 33.66 - Math.pow(gRand(), 1.4) * 0.44,
        y: 0.013,
        z: 1.5 + gRand() * 21.0,
        sx: 0.7 + gRand() * 1.2,
        sy: 0.5 + gRand() * 0.55,
        sz: 0.9 + gRand() * 1.8,
        ry: (gRand() - 0.5) * 0.6,
        col: clumpPalette[Math.floor(gRand() * clumpPalette.length)],
      });
    }

    // 3) North & South clinic curb edges (`z = 0.4`, `z = 23.6`)
    for (const [cz, dir] of [
      [0.34, -1],
      [23.68, 1],
    ] as const) {
      for (let i = 0; i < 42; i++) {
        const x = 4.0 + gRand() * 24.4;
        grainEntries.push({
          x,
          y: 0.017,
          z: cz + dir * (0.08 + Math.pow(gRand(), 1.55) * 0.68),
          sx: 0.65 + gRand() * 1.35,
          sy: 0.28 + gRand() * 0.3,
          sz: 0.65 + gRand() * 1.35,
          ry: gRand() * Math.PI * 2,
          col: grainPalette[Math.floor(gRand() * grainPalette.length)],
        });
      }
      for (let i = 0; i < 14; i++) {
        clumpEntries.push({
          x: 6.0 + gRand() * 22.0,
          y: 0.013,
          z: cz + dir * (0.12 + Math.pow(gRand(), 1.5) * 0.42),
          sx: 1.0 + gRand() * 1.9,
          sy: 0.45 + gRand() * 0.55,
          sz: 0.65 + gRand() * 1.15,
          ry: (gRand() - 0.5) * 0.5,
          col: clumpPalette[Math.floor(gRand() * clumpPalette.length)],
        });
      }
    }

    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();

    const grainInst = new THREE.InstancedMesh(grainGeom, grainMat, grainEntries.length);
    for (let i = 0; i < grainEntries.length; i++) {
      const e = grainEntries[i];
      dummy.position.set(e.x, e.y, e.z);
      dummy.rotation.set(0, e.ry, 0);
      dummy.scale.set(e.sx, e.sy, e.sz);
      dummy.updateMatrix();
      grainInst.setMatrixAt(i, dummy.matrix);
      tmpCol.setHex(e.col);
      grainInst.setColorAt(i, tmpCol);
    }
    grainInst.instanceMatrix.needsUpdate = true;
    if (grainInst.instanceColor) grainInst.instanceColor.needsUpdate = true;
    grainInst.receiveShadow = true;
    grainInst.castShadow = false;
    grainInst.computeBoundingSphere();
    root.add(grainInst);

    const clumpInst = new THREE.InstancedMesh(clumpGeom, clumpMat, clumpEntries.length);
    for (let i = 0; i < clumpEntries.length; i++) {
      const e = clumpEntries[i];
      dummy.position.set(e.x, e.y, e.z);
      dummy.rotation.set(0, e.ry, 0);
      dummy.scale.set(e.sx, e.sy, e.sz);
      dummy.updateMatrix();
      clumpInst.setMatrixAt(i, dummy.matrix);
      tmpCol.setHex(e.col);
      clumpInst.setColorAt(i, tmpCol);
    }
    clumpInst.instanceMatrix.needsUpdate = true;
    if (clumpInst.instanceColor) clumpInst.instanceColor.needsUpdate = true;
    clumpInst.receiveShadow = true;
    clumpInst.castShadow = false;
    clumpInst.computeBoundingSphere();
    root.add(clumpInst);
  }

  // Subtle low weathered asphalt speed humps (`مطبات زلط`) matching the dark street naturally
  const addSpeedBump = (bx: number, bz: number, len: number, alongX = false) => {
    const bumpG = trackGeom(new THREE.CylinderGeometry(0.11, 0.14, len, 10, 1, false, 0, Math.PI));
    bumpG.scale(1, 0.36, 1.8);
    const bump = new THREE.Mesh(bumpG, speedBumpMat);
    bump.rotation.z = alongX ? 0 : Math.PI / 2;
    bump.rotation.y = alongX ? Math.PI / 2 : 0;
    bump.position.set(bx, 0.008, bz);
    bump.receiveShadow = true;
    root.add(bump);
  };
  addSpeedBump(31.4, 9.8, 4.4, false);
  addSpeedBump(12.2, -1.7, 3.8, true);

  // Recessed cast-iron storm/utility manhole covers on asphalt
  const manholeMat = trackMat(makeMat({ color: 0x353230, roughness: 0.68, metalness: 0.52 }));
  for (const [mx, mz] of [
    [30.9, 12.1],
    [32.2, 4.2],
    [16.2, -1.6],
    [7.6, 25.4],
  ]) {
    const mh = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.32, 0.34, 0.02, 14)), manholeMat);
    mh.position.set(mx, 0.013, mz);
    mh.receiveShadow = true;
    root.add(mh);
  }

  // Subtle lived-in street imperfections: light oil spots, faint damp splash by corner shop, sparse gutter litter & dried leaves
  const oilSpotMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x121213,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const dampPuddleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b1e22,
      transparent: true,
      opacity: 0.34,
      roughness: 0.14,
      metalness: 0.18,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const paperScrapMat = trackMat(makeMat({ color: 0xd4cab8, roughness: 0.94, metalness: 0.0 }));
  const cartonScrapMat = trackMat(makeMat({ color: 0xa2815c, roughness: 0.95, metalness: 0.0 }));
  const dryLeafMat = trackMat(makeMat({ color: 0x7b633c, roughness: 0.92, metalness: 0.0 }));
  const plasticCanMat = trackMat(makeMat({ color: 0x8fb5d0, roughness: 0.38, metalness: 0.08 }));
  const tireTrackMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x141312,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Subtle world-space worn tire tracks along East, North, and South driving lanes
  for (const tx of [30.15, 30.85, 32.0, 32.7]) {
    const tr = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.28, 22.0)), tireTrackMat);
    tr.rotation.x = -Math.PI / 2;
    tr.position.set(tx, 0.0122, 11.8);
    root.add(tr);
  }
  for (const tz of [-2.45, -1.75, -0.95, 24.9, 25.6, 26.45]) {
    const tr = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(28.0, 0.24)), tireTrackMat);
    tr.rotation.x = -Math.PI / 2;
    tr.position.set(11.4, 0.0121, tz);
    root.add(tr);
  }
  // Irregular weathered asphalt cold-patch repair slabs (`رقع زفت`) breaking road uniformity
  const patchMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262628,
      roughness: 0.78,
      metalness: 0.04,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  for (const [px, pz, pw, pd, rot] of [
    [31.1, 7.6, 1.45, 0.92, 0.08],
    [32.3, 18.4, 1.15, 1.65, -0.06],
    [14.8, -1.35, 1.7, 0.85, 0.05],
    [5.4, 25.9, 1.4, 0.95, -0.12],
    [22.6, 25.1, 1.25, 0.82, 0.09],
  ]) {
    const patch = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(pw, pd)), patchMat);
    patch.rotation.x = -Math.PI / 2;
    patch.rotation.z = rot;
    patch.position.set(px, 0.0125, pz);
    root.add(patch);
  }
  // Small faint oil drips near parked Rakshas & ambulance bay
  for (const [ox, oz, rad] of [
    [30.1, 11.4, 0.24],
    [30.25, 19.6, 0.32],
    [32.9, 6.2, 0.2],
    [18.4, -0.55, 0.22],
    [8.6, -2.9, 0.19],
  ]) {
    const oil = new THREE.Mesh(trackGeom(new THREE.CircleGeometry(rad, 12)), oilSpotMat);
    oil.rotation.x = -Math.PI / 2;
    oil.scale.set(1.25, 0.82, 1);
    oil.position.set(ox, 0.0128, oz);
    root.add(oil);
  }
  // Faint damp splash stain outside corner grocery `بقالة النيل`
  const shopWet = new THREE.Mesh(trackGeom(new THREE.CircleGeometry(0.55, 14)), dampPuddleMat);
  shopWet.rotation.x = -Math.PI / 2;
  shopWet.scale.set(1.4, 0.72, 1);
  shopWet.position.set(8.8, 0.013, -3.5);
  root.add(shopWet);

  // Sparse tiny curb litter: flattened paper/cardboard scraps, dried neem leaves & crushed plastic flecks
  const scrapGeom = trackGeom(new THREE.BoxGeometry(0.14, 0.008, 0.09));
  const leafGeom = trackGeom(new THREE.PlaneGeometry(0.08, 0.045));
  const bottleGeom = trackGeom(new THREE.CylinderGeometry(0.022, 0.022, 0.11, 6));
  for (const [lx, lz, rot, kind] of [
    [29.38, 5.4, 0.6, 0],
    [33.42, 7.8, 1.3, 1],
    [33.48, 14.2, 0.2, 0],
    [29.34, 21.1, 2.1, 1],
    [14.2, -3.45, 0.9, 0],
    [6.1, -3.52, 1.8, 1],
    [22.4, 0.12, 0.4, 0],
    [11.8, 23.88, 2.4, 1],
    [-6.78, 11.2, 1.1, 0],
  ] as Array<[number, number, number, number]>) {
    const scrap = new THREE.Mesh(scrapGeom, kind === 0 ? paperScrapMat : cartonScrapMat);
    scrap.position.set(lx, 0.015, lz);
    scrap.rotation.y = rot;
    scrap.scale.set(0.85 + (rot % 0.6), 1, 0.8 + ((rot * 2) % 0.5));
    distantDetailsGroup.add(scrap);
  }
  for (const [bx, bz, rot] of [
    [33.52, 10.6, 0.7],
    [9.4, -3.42, 1.9],
    [29.28, 3.8, 0.3],
    [19.2, 27.45, 2.2],
  ]) {
    const bot = new THREE.Mesh(bottleGeom, plasticCanMat);
    bot.position.set(bx, 0.022, bz);
    bot.rotation.z = Math.PI / 2;
    bot.rotation.y = rot;
    distantDetailsGroup.add(bot);
  }
  // Clustered dry fallen neem leaves tucked quietly along curb corners
  for (let i = 0; i < 24; i++) {
    const side = i % 3;
    const lx =
      side === 0 ? 33.45 - (i % 5) * 0.09 : side === 1 ? 29.25 + (i % 4) * 0.08 : 6.2 + (i % 8) * 2.8;
    const lz = side === 2 ? (i % 2 === 0 ? -3.55 : 0.15) : 2.0 + (i % 9) * 2.3;
    const leaf = new THREE.Mesh(leafGeom, dryLeafMat);
    leaf.rotation.x = -Math.PI / 2;
    leaf.rotation.z = i * 1.37;
    leaf.position.set(lx, 0.014, lz);
    distantDetailsGroup.add(leaf);
  }

  // =========================================================================
  // 3. CLINIC ENTRANCE WALKWAY, STAIRS, RAMP, COMPOUND WALL & TOTEM SIGN
  // =========================================================================
  const walkway = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.68, 0.09, 3.1)), paverMat);
  walkway.position.set(25.35, 0.025, 15.0);
  walkway.receiveShadow = true;
  root.add(walkway);

  // Architectural entrance stairs (exact matching elevation y=0.345 -> 0.065)
  const stairBodyMat = trackMat(makeMat({ color: 0xd1c6b4, roughness: 0.78 }));
  const riserRevealMat = trackMat(makeMat({ color: 0x3b495c, roughness: 0.84 }));
  const nosingMat = trackMat(makeMat({ color: 0x1f2d3e, roughness: 0.36, metalness: 0.65 }));
  const stairsGroup = new THREE.Group();
  const clearTreadW = 2.08;

  const landingBase = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.62, 0.35, clearTreadW + 0.24)),
    stairBodyMat
  );
  landingBase.position.set(22.26, 0.16, 15.0);
  landingBase.castShadow = true;
  landingBase.receiveShadow = true;
  const landingTop = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.62, 0.036, clearTreadW + 0.02)),
    paverMat
  );
  landingTop.position.set(22.26, 0.327, 15.0);
  landingTop.receiveShadow = true;
  const landingNosing = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.038, 0.012, clearTreadW)),
    nosingMat
  );
  landingNosing.position.set(22.55, 0.342, 15.0);
  const landingLed = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.018, 0.012, clearTreadW - 0.14)),
    entranceSconceMat
  );
  landingLed.position.set(22.552, 0.322, 15.0);
  stairsGroup.add(landingBase, landingTop, landingNosing, landingLed);

  const stepSpecs = [
    { xMin: 22.56, xMax: 22.88, topY: 0.275 },
    { xMin: 22.88, xMax: 23.2, topY: 0.205 },
    { xMin: 23.2, xMax: 23.52, topY: 0.135 },
  ];
  for (const st of stepSpecs) {
    const tLen = st.xMax - st.xMin;
    const cx = (st.xMin + st.xMax) / 2;
    const riserH = Math.max(0.05, st.topY - 0.036 + 0.01);
    const riser = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(tLen - 0.018, riserH, clearTreadW)),
      riserRevealMat
    );
    riser.position.set(cx - 0.009, st.topY - 0.036 - riserH / 2, 15.0);
    riser.castShadow = true;
    riser.receiveShadow = true;
    const tread = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(tLen + 0.028, 0.036, clearTreadW + 0.02)),
      paverMat
    );
    tread.position.set(cx + 0.008, st.topY - 0.018, 15.0);
    tread.receiveShadow = true;
    const nosing = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.036, 0.011, clearTreadW)),
      nosingMat
    );
    nosing.position.set(st.xMax + 0.002, st.topY - 0.002, 15.0);
    const stepLed = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.016, 0.012, clearTreadW - 0.14)),
      entranceSconceMat
    );
    stepLed.position.set(st.xMax - 0.005, st.topY - 0.022, 15.0);
    stairsGroup.add(riser, tread, nosing, stepLed);
  }

  for (const zSide of [13.89, 16.11]) {
    const cheek = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(1.38, 0.34, 0.12)),
      stuccoWhiteMat
    );
    cheek.position.set(22.72, 0.16, zSide);
    cheek.castShadow = true;
    cheek.receiveShadow = true;
    const postTop = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.022, 0.024, 0.56, 8)),
      aluminumTrimMat
    );
    postTop.position.set(22.24, 0.72, zSide);
    const postBot = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.022, 0.024, 0.53, 8)),
      aluminumTrimMat
    );
    postBot.position.set(23.48, 0.46, zSide);
    const slopeRail = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.024, 0.024, 1.32, 8)),
      aluminumTrimMat
    );
    slopeRail.rotation.z = Math.PI / 2 - 0.25;
    slopeRail.position.set(22.86, 0.84, zSide);
    stairsGroup.add(cheek, postTop, postBot, slopeRail);
  }
  root.add(stairsGroup);

  // Subtle wheelchair ramp flanking south side of entrance steps
  const rampSlope = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.2, 0.06, 0.92)), sidewalkMat);
  rampSlope.position.set(23.1, 0.17, 16.85);
  rampSlope.rotation.z = -0.14;
  rampSlope.receiveShadow = true;
  root.add(rampSlope);

  // Courtyard paving terrace & timber pergola seating lounge
  const courtyardTerrace = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(4.4, 0.05, 5.4)),
    sidewalkMat
  );
  courtyardTerrace.position.set(24.5, 0.014, 5.1);
  courtyardTerrace.receiveShadow = true;
  root.add(courtyardTerrace);

  for (const px of [23.1, 25.0]) {
    for (const pz of [3.55, 5.45]) {
      const post = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(0.11, 2.25, 0.11)),
        clinicBlueTrimMat
      );
      post.position.set(px, 1.12, pz);
      post.castShadow = true;
      root.add(post);
    }
  }
  for (let rz = 3.55; rz <= 5.5; rz += 0.36) {
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.2, 0.07, 0.09)), woodSlatMat);
    beam.position.set(24.05, 2.28, rz);
    root.add(beam);
  }

  // Low Cream-Stucco Sudanese Compound Perimeter Wall with Royal-Blue Coping & Pillars
  const addSudaneseCompoundWall = (x: number, z: number, lx: number, lz: number) => {
    const wall = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(lx, 0.56, lz)), stuccoWhiteMat);
    wall.position.set(x, 0.28, z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    const cap = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(lx + 0.06, 0.08, lz + 0.06)),
      clinicBlueTrimMat
    );
    cap.position.set(x, 0.59, z);
    root.add(wall, cap);
  };
  addSudaneseCompoundWall(27.0, 7.85, 0.24, 11.7);
  addSudaneseCompoundWall(27.0, 19.15, 0.24, 5.7);
  addSudaneseCompoundWall(24.5, 2.0, 5.0, 0.24);
  addSudaneseCompoundWall(24.5, 22.0, 5.0, 0.24);

  for (const pz of [13.72, 16.28]) {
    const pillar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.46, 1.24, 0.46)), stuccoWhiteMat);
    pillar.position.set(27.0, 0.62, pz);
    pillar.castShadow = true;
    const cap = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.54, 0.09, 0.54)),
      clinicBlueTrimMat
    );
    cap.position.set(27.0, 1.28, pz);
    const lantern = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.24, 0.2, 0.24)),
      pillarLanternMat
    );
    lantern.position.set(27.0, 1.41, pz);
    root.add(pillar, cap, lantern);
  }

  // Permanently open wrought-iron slatted entrance gates
  const gateLeftPivot = new THREE.Group();
  gateLeftPivot.position.set(27.0, 0.05, 13.95);
  const gateRightPivot = new THREE.Group();
  gateRightPivot.position.set(27.0, 0.05, 16.05);
  for (const [piv, dir] of [
    [gateLeftPivot, 1],
    [gateRightPivot, -1],
  ] as Array<[THREE.Group, number]>) {
    const railTop = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.06, 0.06, 0.96)),
      ironGateMat
    );
    railTop.position.set(0, 0.78, dir * 0.48);
    const railBot = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.06, 0.06, 0.96)),
      ironGateMat
    );
    railBot.position.set(0, 0.14, dir * 0.48);
    for (let bi = 0; bi < 6; bi++) {
      const bar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.035, 0.74, 0.035)), ironGateMat);
      bar.position.set(0, 0.46, dir * (0.08 + bi * 0.16));
      piv.add(bar);
    }
    piv.add(railTop, railBot);
    root.add(piv);
  }
  gateLeftPivot.rotation.y = -1.42;
  gateRightPivot.rotation.y = 1.42;

  // Illuminated Front Plaza Monument Totem Sign ("THERASON / عيادة علاج طبيعي")
  const totemGroup = new THREE.Group();
  totemGroup.position.set(28.05, 0.06, 19.6);
  totemGroup.rotation.y = Math.PI / 2;
  const totemBase = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(2.0, 0.16, 0.52)),
    clinicBlueTrimMat
  );
  totemBase.position.y = 0.08;
  const totemBody = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(1.86, 0.96, 0.34)),
    darkMullionMat
  );
  totemBody.position.y = 0.62;
  totemBody.castShadow = true;
  const totemFaceF = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.7, 0.8)), totemSignMat);
  totemFaceF.position.set(0, 0.62, 0.176);
  const totemFaceB = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.7, 0.8)), totemSignMat);
  totemFaceB.rotation.y = Math.PI;
  totemFaceB.position.set(0, 0.62, -0.176);
  const totemGlowStrip = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(1.88, 0.05, 0.36)),
    cyanAccentMat
  );
  totemGlowStrip.position.y = 1.12;
  totemGroup.add(totemBase, totemBody, totemFaceF, totemFaceB, totemGlowStrip);
  root.add(totemGroup);

  // Small blue Ambulance Street Sign near curb bay
  const ambSignGroup = new THREE.Group();
  ambSignGroup.position.set(28.75, 0.06, 17.1);
  const ambPole = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.03, 0.035, 1.44, 8)),
    aluminumTrimMat
  );
  ambPole.position.y = 0.72;
  const ambBoard = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.06, 0.4, 0.58)),
    clinicBlueTrimMat
  );
  ambBoard.position.y = 1.36;
  const ambBorder = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.07, 0.32, 0.5)),
    stripeWhiteMat
  );
  ambBorder.position.y = 1.36;
  ambSignGroup.add(ambPole, ambBoard, ambBorder);
  microDetailsGroup.add(ambSignGroup);

  // Wooden Front Plaza Benches
  const addPlazaBench = (bx: number, bz: number, rotY = 0) => {
    const bg = new THREE.Group();
    bg.position.set(bx, 0.06, bz);
    bg.rotation.y = rotY;
    for (const lx of [-0.54, 0.54]) {
      const leg = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.075, 0.38, 0.38)), ironGateMat);
      leg.position.set(lx, 0.19, 0);
      bg.add(leg);
    }
    const seat = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.26, 0.065, 0.42)), woodSlatMat);
    seat.position.y = 0.41;
    seat.castShadow = true;
    const back = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.26, 0.26, 0.055)), woodSlatMat);
    back.position.set(0, 0.63, -0.18);
    back.rotation.x = -0.12;
    bg.add(seat, back);
    root.add(bg);
  };
  addPlazaBench(28.05, 17.55, Math.PI / 2);
  addPlazaBench(24.0, 4.4, 0);

  // Bicycle Rack & 2 Blue Bicycles near front plaza
  const addBicycle = (bx: number, bz: number, rotY = 0) => {
    const bk = new THREE.Group();
    bk.position.set(bx, 0.06, bz);
    bk.rotation.y = rotY;
    const wheelG = trackGeom(new THREE.TorusGeometry(0.24, 0.032, 6, 16));
    const wF = new THREE.Mesh(wheelG, tireMat);
    wF.position.set(0.36, 0.27, 0);
    const wR = new THREE.Mesh(wheelG, tireMat);
    wR.position.set(-0.36, 0.27, 0);
    const frameBar = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.02, 0.02, 0.72, 6)),
      bikeBlueMat
    );
    frameBar.rotation.z = Math.PI / 2;
    frameBar.position.set(0, 0.5, 0);
    const seatPost = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 6)),
      bikeBlueMat
    );
    seatPost.position.set(-0.18, 0.45, 0);
    const seat = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.18, 0.05, 0.1)), tireMat);
    seat.position.set(-0.18, 0.65, 0);
    const fork = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.018, 0.018, 0.48, 6)),
      bikeBlueMat
    );
    fork.position.set(0.31, 0.46, 0);
    fork.rotation.z = 0.2;
    const handle = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.016, 0.016, 0.36, 6)),
      rimMat
    );
    handle.rotation.x = Math.PI / 2;
    handle.position.set(0.26, 0.69, 0);
    bk.add(wF, wR, frameBar, seatPost, seat, fork, handle);
    microDetailsGroup.add(bk);
  };
  addBicycle(28.05, 11.4, 0.32);
  addBicycle(28.05, 10.68, 0.24);

  // =========================================================================
  // 4. CLEAN PLAYABLE SOLAR_ZONE PAD (NO FAKE STATIC SOLAR CANOPY/GENERATOR!)
  //    Real player-purchased solar_panel units mount cleanly onto this pad.
  // =========================================================================
  {
    const solarW = SOLAR_ZONE.maxX - SOLAR_ZONE.minX + 1;
    const solarD = SOLAR_ZONE.maxY - SOLAR_ZONE.minY + 1;
    const solarCx = SOLAR_ZONE.minX + solarW / 2;
    const solarCz = SOLAR_ZONE.minY + solarD / 2;

    // Grounded concrete mounting apron for player's real solar arrays
    const solarPad = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(solarW + 0.36, 0.06, solarD + 0.36)),
      solarPadConcreteMat
    );
    solarPad.position.set(solarCx, 0.01, solarCz);
    solarPad.receiveShadow = true;
    root.add(solarPad);

    // Subtle recessed perimeter curb edging framing the real playable zone
    const addEdge = (x: number, z: number, lx: number, lz: number) => {
      const e = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(lx, 0.08, lz)),
        curbConcreteMat
      );
      e.position.set(x, 0.025, z);
      e.receiveShadow = true;
      root.add(e);
    };
    addEdge(solarCx, SOLAR_ZONE.minY - 0.14, solarW + 0.42, 0.16);
    addEdge(solarCx, SOLAR_ZONE.maxY + 1.14, solarW + 0.42, 0.16);
    addEdge(SOLAR_ZONE.minX - 0.14, solarCz, 0.16, solarD + 0.42);
    addEdge(SOLAR_ZONE.maxX + 1.14, solarCz, 0.16, solarD + 0.42);

    // Flush galvanized mounting anchor strips so empty slots look intentionally engineered
    for (let sx = SOLAR_ZONE.minX + 1; sx <= SOLAR_ZONE.maxX; sx += 2) {
      const strip = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(0.1, 0.018, solarD - 0.4)),
        solarRailMat
      );
      strip.position.set(sx, 0.042, solarCz);
      strip.receiveShadow = true;
      root.add(strip);
    }

    // Real buried cable conduit & clinic wall-mounted DC distribution inverter box
    const padEastEdge = SOLAR_ZONE.maxX + 1.1;
    const conduitLen = Math.max(0.8, 1.9 - padEastEdge);
    const conduit = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(conduitLen, 0.07, 0.22)),
      darkMullionMat
    );
    conduit.position.set(padEastEdge + conduitLen / 2, 0.032, solarCz);
    const inverterBox = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.18, 0.54, 0.42)),
      aluminumTrimMat
    );
    inverterBox.position.set(1.84, 1.24, solarCz);
    const inverterLed = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.03, 0.07, 0.07)),
      cyanAccentMat
    );
    inverterLed.position.set(1.75, 1.38, solarCz);
    root.add(conduit, inverterBox, inverterLed);
  }

  // =========================================================================
  // 5. BOUGAINVILLEA PLANTER BEDS HUGGING CLINIC EXTERIOR
  // =========================================================================
  // 5. LUSH CLINIC FRONT GARDEN, BOUGAINVILLEA BEDS, BOLLARDS & ZEER WATER JAR
  // =========================================================================
  const lobeG = trackGeom(new THREE.DodecahedronGeometry(0.28, 1));
  const flowerG = trackGeom(new THREE.DodecahedronGeometry(0.11, 0));
  const soilMat = trackMat(makeMat({ color: 0x563c27, roughness: 0.96 }));
  const terracottaPotMat = trackMat(makeMat({ color: 0xb6603b, roughness: 0.88 }));
  const bollardLampMat = trackMat(
    makeMat({ color: 0xffe8b0, emissive: 0xfbbf24, emissiveIntensity: 0.35, roughness: 0.25 })
  );

  const addPlanterBed = (px: number, pz: number, lx: number, lz: number, seed: number) => {
    const bed = new THREE.Group();
    bed.position.set(px, 0.05, pz);
    const rim = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(lx, 0.24, lz)), stonePlinthMat);
    rim.position.y = 0.12;
    rim.castShadow = true;
    rim.receiveShadow = true;
    const cap = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(lx + 0.06, 0.045, lz + 0.06)),
      stuccoWhiteMat
    );
    cap.position.y = 0.25;
    const soil = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(lx - 0.18, 0.18, lz - 0.18)),
      soilMat
    );
    soil.position.y = 0.14;
    bed.add(rim, cap, soil);

    const count = Math.max(2, Math.round(Math.max(lx, lz) * 1.25));
    const flowerMats = [bougMagentaMat, bougCoralMat, bougPinkMat];
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1) - 0.5;
      const sx = lx >= lz ? t * (lx - 0.68) : Math.sin(i * 2.1 + seed) * 0.11;
      const sz = lz > lx ? t * (lz - 0.68) : Math.cos(i * 1.9 + seed) * 0.11;
      const bush = new THREE.Mesh(lobeG, shrubLeafMat);
      bush.position.set(sx, 0.38 + (i % 2) * 0.07, sz);
      bush.scale.set(0.95 + (i % 3) * 0.18, 0.72 + (i % 2) * 0.22, 0.92 + ((i + 1) % 3) * 0.16);
      bush.receiveShadow = true;
      bed.add(bush);
      const fMat = flowerMats[(i + Math.round(seed)) % flowerMats.length];
      for (let f = 0; f < 3; f++) {
        const fl = new THREE.Mesh(flowerG, fMat);
        fl.position.set(
          sx + Math.sin(f * 2.1 + i) * 0.22,
          0.54 + (f % 2) * 0.1,
          sz + Math.cos(f * 2.1 + i) * 0.2
        );
        bed.add(fl);
      }
    }
    root.add(bed);
  };
  addPlanterBed(27.55, 7.6, 0.88, 4.5, 1);
  addPlanterBed(27.55, 21.8, 0.88, 2.3, 4);
  addPlanterBed(25.2, 21.25, 2.8, 0.88, 2);
  addPlanterBed(22.42, 12.2, 0.74, 2.35, 3);
  addPlanterBed(22.42, 18.6, 0.74, 2.55, 5);
  addPlanterBed(22.42, 3.4, 0.74, 2.15, 7);

  // Clean courtyard interlock stepping path + terracotta corner urns + warm garden bollard lights
  for (let pz = 7.4; pz <= 12.6; pz += 1.04) {
    const stone = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.76, 0.04, 0.62)),
      curbCreamMat
    );
    stone.position.set(24.5, 0.032, pz);
    stone.receiveShadow = true;
    root.add(stone);
  }
  const addGardenBollard = (bx: number, bz: number) => {
    const bg = new THREE.Group();
    bg.position.set(bx, 0.05, bz);
    const post = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.055, 0.068, 0.56, 8)),
      ironGateMat
    );
    post.position.y = 0.28;
    post.castShadow = true;
    const lamp = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.048, 0.048, 0.14, 8)),
      bollardLampMat
    );
    lamp.position.y = 0.56;
    const cap = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.072, 0.072, 0.045, 8)),
      ironGateMat
    );
    cap.position.y = 0.65;
    bg.add(post, lamp, cap);
    microDetailsGroup.add(bg);
  };
  addGardenBollard(26.2, 12.95);
  addGardenBollard(26.2, 17.05);
  addGardenBollard(23.75, 13.05);
  addGardenBollard(23.75, 16.95);
  addGardenBollard(24.95, 6.9);

  // Decorative terracotta garden urns flanking clinic main entrance steps
  for (const [ux, uz] of [
    [23.38, 13.38],
    [23.38, 16.62],
  ]) {
    const pot = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.24, 0.16, 0.42, 12)),
      terracottaPotMat
    );
    pot.position.set(ux, 0.26, uz);
    pot.castShadow = true;
    const rim = new THREE.Mesh(
      trackGeom(new THREE.TorusGeometry(0.24, 0.032, 6, 12)),
      terracottaPotMat
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(ux, 0.47, uz);
    const shrub = new THREE.Mesh(lobeG, shrubLeafMat);
    shrub.position.set(ux, 0.56, uz);
    shrub.scale.set(0.75, 0.85, 0.75);
    const f1 = new THREE.Mesh(flowerG, bougMagentaMat);
    f1.position.set(ux + 0.08, 0.76, uz + 0.05);
    root.add(pot, rim, shrub, f1);
  }

  // Iconic Sudanese courtyard terracotta water jar (`زير موية / سبيل`) on iron stand by entrance corner
  {
    const zg = new THREE.Group();
    zg.position.set(26.15, 0.05, 11.45);
    for (let li = 0; li < 4; li++) {
      const ang = (li / 4) * Math.PI * 2 + Math.PI / 4;
      const leg = new THREE.Mesh(
        trackGeom(new THREE.CylinderGeometry(0.018, 0.022, 0.68, 6)),
        ironGateMat
      );
      leg.position.set(Math.cos(ang) * 0.22, 0.34, Math.sin(ang) * 0.22);
      zg.add(leg);
    }
    const ring = new THREE.Mesh(
      trackGeom(new THREE.TorusGeometry(0.24, 0.022, 6, 12)),
      ironGateMat
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.64;
    const jarBody = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(0.25, 12, 10)),
      terracottaPotMat
    );
    jarBody.scale.set(0.95, 1.32, 0.95);
    jarBody.position.y = 0.84;
    jarBody.castShadow = true;
    const jarLid = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.14, 0.16, 0.06, 10)),
      galvSteelMat
    );
    jarLid.position.y = 1.18;
    const cup = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.045, 0.038, 0.08, 8)),
      galvSteelMat
    );
    cup.position.set(0.12, 1.24, 0);
    zg.add(ring, jarBody, jarLid, cup);
    microDetailsGroup.add(zg);
  }

  // Subtle cyan edge strip glow along front entrance compound wall
  const frontAccentStrip = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.06, 0.06, 11.4)),
    cyanAccentMat
  );
  frontAccentStrip.position.set(27.14, 0.56, 7.85);
  const frontAccentStrip2 = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.06, 0.06, 5.4)),
    cyanAccentMat
  );
  frontAccentStrip2.position.set(27.14, 0.56, 19.15);
  root.add(frontAccentStrip, frontAccentStrip2);

  // =========================================================================
  // 6. REALISTIC KHARTOUM CONCRETE VILLAS ON ALL 4 SIDES (WEATHERED PLASTER,
  //    STAIRWELL HEAD-HOUSES, BRACED TANK TOWERS, PARABOLIC DISHES & HOSH)
  // =========================================================================
  // Shared parabolic concave satellite dish geometry (LatheGeometry)
  const dishPoints: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) {
    const r = (i / 8) * 0.42;
    dishPoints.push(new THREE.Vector2(r, r * r * 0.72));
  }
  const parabolicDishGeom = trackGeom(new THREE.LatheGeometry(dishPoints, 16));
  const parabolicDishMat = trackMat(
    makeMat({ color: 0xe6e8eb, roughness: 0.48, metalness: 0.25, side: THREE.DoubleSide })
  );
  const tankRibGeom = trackGeom(new THREE.TorusGeometry(0.415, 0.018, 6, 16));
  tankRibGeom.rotateX(Math.PI / 2);

  const buildSudaneseVilla = (
    vx: number,
    vz: number,
    w: number,
    d: number,
    floors: 1 | 2,
    rotY: number,
    wallMat: THREE.MeshStandardMaterial,
    shutterMat: THREE.MeshStandardMaterial,
    includeCompound = true,
    hasSpillingVine = true,
    variant = 0,
    unfinishedTop = false
  ) => {
    const g = new THREE.Group();
    g.position.set(vx, 0, vz);
    g.rotation.y = rotY;
    const floorH = variant % 3 === 0 ? 2.58 : variant % 3 === 1 ? 2.48 : 2.66;
    const totalH = floors * floorH;
    const balSide = variant % 2 === 0 ? 1 : -1;

    // Stone/brick foundation plinth + water-table ledge
    const plinth = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(w + 0.14, 0.34, d + 0.14)),
      stonePlinthMat
    );
    plinth.position.y = 0.17;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    const plinthCap = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(w + 0.2, 0.055, d + 0.2)),
      curbConcreteMat
    );
    plinthCap.position.y = 0.355;
    g.add(plinth, plinthCap);

    // Main weathered plastered volume (staged Khartoum construction: subtle plaster shift on floor 2!)
    if (floors === 2 && variant % 3 === 2) {
      const upperPool = [villaSandMat, villaWarmMat, villaCreamMat];
      const upperWallMat = upperPool[(variant + 1) % upperPool.length];
      const body1 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(w, floorH, d)), wallMat);
      body1.position.y = 0.36 + floorH / 2;
      body1.castShadow = true;
      body1.receiveShadow = true;
      const body2 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(w, floorH, d)), upperWallMat);
      body2.position.y = 0.36 + floorH + floorH / 2;
      body2.castShadow = true;
      body2.receiveShadow = true;
      g.add(body1, body2);
    } else {
      const body = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(w, totalH, d)), wallMat);
      body.position.y = 0.36 + totalH / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);
    }

    // Exposed concrete corner columns (subtle darker raw cement tone typical of Sudanese construction)
    for (const cx of [-1, 1]) {
      for (const cz of [-1, 1]) {
        const pil = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(0.24, totalH + 0.08, 0.24)),
          unfinishedTop ? curbConcreteMat : stuccoWhiteMat
        );
        pil.position.set(cx * (w / 2 - 0.1), 0.36 + totalH / 2, cz * (d / 2 - 0.1));
        pil.receiveShadow = true;
        g.add(pil);
      }
    }

    // Floor slab belt courses
    for (let f = 1; f <= floors; f++) {
      const belt = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(w + 0.14, 0.17, d + 0.18)),
        stuccoWhiteMat
      );
      belt.position.y = 0.36 + f * floorH;
      belt.castShadow = true;
      belt.receiveShadow = true;
      g.add(belt);
    }

    // Protruding concrete rainwater spouts (`ميازيب مطر`) + subtle vertical drip streaks on plaster facade
    const spoutY = 0.36 + totalH + 0.12;
    const spoutXs = [-w * 0.34, w * 0.32];
    for (const sx of spoutXs) {
      for (const side of [1, -1]) {
        const spout = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(0.11, 0.09, 0.42)),
          curbConcreteMat
        );
        spout.position.set(sx, spoutY, side * (d / 2 + 0.19));
        spout.castShadow = true;
        g.add(spout);
        const stainH = 0.72 + ((Math.abs(sx) * 1.9 + variant) % 0.55);
        const stain = new THREE.Mesh(
          trackGeom(new THREE.PlaneGeometry(0.19, stainH)),
          rainStainMat
        );
        stain.position.set(sx, spoutY - 0.06 - stainH / 2, side * (d / 2 + 0.008));
        if (side < 0) stain.rotation.y = Math.PI;
        g.add(stain);
      }
    }

    const roofY = 0.36 + totalH + 0.08;
    const roofDeck = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(w - 0.08, 0.08, d - 0.08)),
      curbConcreteMat
    );
    roofDeck.position.y = roofY;
    roofDeck.receiveShadow = true;
    g.add(roofDeck);

    // Unfinished Sudanese Red-Brick upper extension (`طوب أحمر + أسياخ حديد`) OR standard plastered parapet!
    if (unfinishedTop) {
      const brickParapetH = 1.05;
      for (const [px, pz, plx, plz] of [
        [0, d / 2 - 0.1, w - 0.02, 0.2],
        [0, -d / 2 + 0.1, w - 0.02, 0.2],
        [w / 2 - 0.1, 0, 0.2, d - 0.02],
        [-w / 2 + 0.1, 0, 0.2, d - 0.02],
      ]) {
        const bp = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(plx, brickParapetH, plz)),
          redBrickMat
        );
        bp.position.set(px, roofY + brickParapetH / 2, pz);
        bp.castShadow = true;
        bp.receiveShadow = true;
        g.add(bp);
      }
      // Partial red-brick room wall starting on one corner + raw concrete columns with protruding rebar!
      const halfRoom = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(w * 0.44, 1.55, d * 0.48)),
        redBrickMat
      );
      halfRoom.position.set(-balSide * (w * 0.24), roofY + 0.78, -d * 0.18);
      halfRoom.castShadow = true;
      g.add(halfRoom);
      for (const cx of [-w / 2 + 0.12, 0, w / 2 - 0.12]) {
        for (const cz of [-d / 2 + 0.12, d / 2 - 0.12]) {
          const colH = 1.65 + (Math.abs(cx) > 0.2 ? 0.25 : 0);
          const rCol = new THREE.Mesh(
            trackGeom(new THREE.BoxGeometry(0.22, colH, 0.22)),
            curbConcreteMat
          );
          rCol.position.set(cx, roofY + colH / 2, cz);
          rCol.castShadow = true;
          g.add(rCol);
          // 4 protruding rusted iron rebar rods (`أسياخ حديد`)
          for (const [rx, rz] of [
            [-0.06, -0.06],
            [0.06, -0.06],
            [-0.06, 0.06],
            [0.06, 0.06],
          ]) {
            const rod = new THREE.Mesh(
              trackGeom(new THREE.CylinderGeometry(0.014, 0.014, 0.62, 5)),
              rebarMat
            );
            rod.position.set(cx + rx, roofY + colH + 0.28, cz + rz);
            rod.rotation.z = (rx + rz) * 1.1;
            g.add(rod);
          }
        }
      }
    } else {
      const parapetH = variant % 2 === 0 ? 0.66 : 0.56;
      for (const [px, pz, plx, plz] of [
        [0, d / 2 - 0.1, w, 0.2],
        [0, -d / 2 + 0.1, w, 0.2],
        [w / 2 - 0.1, 0, 0.2, d],
        [-w / 2 + 0.1, 0, 0.2, d],
      ]) {
        const p = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(plx, parapetH, plz)), wallMat);
        p.position.set(px, roofY + parapetH / 2, pz);
        p.castShadow = true;
        p.receiveShadow = true;
        const cap = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(plx + 0.06, 0.08, plz + 0.06)),
          terracottaCopingMat
        );
        cap.position.set(px, roofY + parapetH + 0.035, pz);
        g.add(p, cap);
      }
      // Authentic Sudanese stepped front crown parapet (`دروة متدرجة`) breaking box silhouettes!
      if (variant % 3 === 0) {
        const crownW = w * 0.42;
        const crownH = 0.46;
        const crown = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(crownW, crownH, 0.22)),
          wallMat
        );
        crown.position.set(balSide * (w * 0.08), roofY + parapetH + crownH / 2, d / 2 - 0.1);
        crown.castShadow = true;
        const crownCap = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(crownW + 0.12, 0.09, 0.3)),
          terracottaCopingMat
        );
        crownCap.position.set(balSide * (w * 0.08), roofY + parapetH + crownH + 0.04, d / 2 - 0.1);
        const crownBand = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(crownW * 0.72, 0.12, 0.06)),
          stuccoWhiteMat
        );
        crownBand.position.set(balSide * (w * 0.08), roofY + parapetH + crownH * 0.55, d / 2 + 0.03);
        g.add(crown, crownCap, crownBand);
      } else if (variant % 3 === 2) {
        // Pierced concrete breeze-block decorative parapet screen (`دروة طوب مثقب`)
        const scrW = w * 0.62;
        const scr = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(scrW, 0.44, 0.16)),
          breezeBlockMat
        );
        scr.position.set(0, roofY + parapetH + 0.22, d / 2 - 0.1);
        scr.castShadow = true;
        g.add(scr);
      }
      // Subtle painted cornice accent stripe differentiating neighboring plaster houses
      if (variant % 2 === 0) {
        const bandColors = [0x9f5a44, 0x4b7485, 0x8d6e4e, 0x5c735b];
        const bandMat = trackMat(makeMat({ color: bandColors[variant % bandColors.length], roughness: 0.9 }));
        const band = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(w + 0.08, 0.15, d + 0.12)),
          bandMat
        );
        band.position.y = roofY + 0.02;
        g.add(band);
      }
      // Iconic Khartoum rooftop stairwell kiosk (`غرفة السلم`) with steel blue/grey door
      if (variant % 4 === 0 || variant % 4 === 2) {
        const stW = 1.95;
        const stD = 2.05;
        const stH = 2.15;
        const stX = -balSide * (w * 0.24);
        const stZ = -d * 0.22;
        const stBody = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(stW, stH, stD)), wallMat);
        stBody.position.set(stX, roofY + stH / 2, stZ);
        stBody.castShadow = true;
        stBody.receiveShadow = true;
        const stCap = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(stW + 0.16, 0.12, stD + 0.16)), stuccoWhiteMat);
        stCap.position.set(stX, roofY + stH + 0.05, stZ);
        const stDoorMat = variant % 4 === 0 ? ribbedGatePalette[0] : ribbedGatePalette[2];
        const stDoor = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.76, 1.55, 0.06)), stDoorMat);
        stDoor.position.set(stX, roofY + 0.8, stZ + stD / 2 + 0.01);
        g.add(stBody, stCap, stDoor);
      }
      // Split AC outdoor compressor box on select side/front upper facades
      if (variant % 3 !== 1) {
        const acUnit = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.68, 0.48, 0.28)), acBodyMat);
        acUnit.position.set(-balSide * (w * 0.34), 0.36 + floorH * 0.72, d / 2 + 0.16);
        acUnit.castShadow = true;
        const acFan = new THREE.Mesh(
          trackGeom(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 12)),
          darkMullionMat
        );
        acFan.rotation.x = Math.PI / 2;
        acFan.position.set(-balSide * (w * 0.34) - 0.1, 0.36 + floorH * 0.72, d / 2 + 0.3);
        g.add(acUnit, acFan);
      }
    }

    // Authentic Sudanese ground-floor shaded veranda / colonnade (`براندة سودانية`) on select homes!
    if (variant % 3 === 1) {
      const verW = w * 0.56;
      const verX = balSide * (w * 0.12);
      const verH = floorH - 0.12;
      const verSlab = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(verW + 0.16, 0.16, 0.88)),
        stuccoWhiteMat
      );
      verSlab.position.set(verX, 0.36 + verH, d / 2 + 0.4);
      verSlab.castShadow = true;
      verSlab.receiveShadow = true;
      // Subtle lower veranda parapet cheek wall
      const verTrim = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(verW + 0.2, 0.07, 0.94)),
        terracottaCopingMat
      );
      verTrim.position.set(verX, 0.36 + verH + 0.1, d / 2 + 0.4);
      g.add(verSlab, verTrim);
      for (const cx of [-verW * 0.44, 0, verW * 0.44]) {
        const col = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(0.19, verH, 0.19)),
          stuccoWhiteMat
        );
        col.position.set(verX + cx, 0.36 + verH / 2, d / 2 + 0.76);
        col.castShadow = true;
        col.receiveShadow = true;
        const cBase = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(0.25, 0.34, 0.25)),
          mudSplashMat
        );
        cBase.position.set(verX + cx, 0.53, d / 2 + 0.76);
        g.add(col, cBase);
      }
      // Subtle warm wooden front veranda door tucked back in shadow
      const vDoor = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(0.92, 1.88, 0.07)),
        shutterMat
      );
      vDoor.position.set(verX - verW * 0.12, 0.36 + 0.94, d / 2 + 0.02);
      g.add(vDoor);
    }

    // Vertical PVC rainwater downpipe + water-tank riser pipe with wall brackets along front corners
    const dpX = -balSide * (w / 2 - 0.12);
    const downpipe = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.036, 0.036, totalH + 0.48, 7)),
      pvcPipeMat
    );
    downpipe.position.set(dpX, 0.36 + totalH / 2 + 0.14, d / 2 + 0.06);
    g.add(downpipe);
    // Secondary narrower riser feeding rooftop blue tank (`موتور/ماسورة صهريج`)
    const riserX = -balSide * (w / 2 - 0.24);
    const riser = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.02, 0.02, totalH + 0.92, 6)),
      pvcPipeMat
    );
    riser.position.set(riserX, 0.36 + totalH / 2 + 0.36, d / 2 + 0.055);
    g.add(riser);
    for (let bi = 0; bi < 3; bi++) {
      const br = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.18, 0.04, 0.09)), ironGateMat);
      br.position.set((dpX + riserX) * 0.5, 0.8 + bi * (totalH * 0.4), d / 2 + 0.04);
      g.add(br);
    }

    // Recessed shaded Sudanese balcony with corrugated zinc awning OR slab canopy & picket balustrade
    if (floors === 2) {
      const balW = w * 0.54;
      const balX = balSide * (w * 0.12);
      const balY = 0.36 + floorH;
      const balFloor = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(balW, 0.16, 1.04)),
        stuccoWhiteMat
      );
      balFloor.position.set(balX, balY + 0.02, d / 2 + 0.46);
      balFloor.castShadow = true;
      balFloor.receiveShadow = true;

      if (variant % 2 === 0) {
        const balCanopy = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(balW + 0.14, 0.12, 0.96)),
          stuccoWhiteMat
        );
        balCanopy.position.set(balX, balY + floorH - 0.02, d / 2 + 0.42);
        balCanopy.castShadow = true;
        g.add(balCanopy);
      } else {
        const shade = new THREE.Mesh(
          trackGeom(new THREE.PlaneGeometry(balW + 0.08, 1.18)),
          corrugatedMat
        );
        shade.position.set(balX, balY + floorH - 0.18, d / 2 + 0.5);
        shade.rotation.x = -Math.PI / 2 + 0.28;
        shade.castShadow = true;
        g.add(shade);
      }

      for (const rx of [-balW / 2 + 0.06, balW / 2 - 0.06]) {
        const col = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(0.12, floorH - 0.1, 0.12)),
          stuccoWhiteMat
        );
        col.position.set(balX + rx, balY + floorH / 2, d / 2 + 0.9);
        col.castShadow = true;
        g.add(col);
      }
      const topRail = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(balW - 0.04, 0.05, 0.06)),
        ironGateMat
      );
      topRail.position.set(balX, balY + 0.9, d / 2 + 0.92);
      const botRail = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(balW - 0.04, 0.04, 0.05)),
        ironGateMat
      );
      botRail.position.set(balX, balY + 0.2, d / 2 + 0.92);
      g.add(topRail, botRail);
      const picketCount = Math.floor(balW / 0.22);
      for (let pi = 1; pi < picketCount; pi++) {
        const px = balX - balW / 2 + pi * (balW / picketCount);
        const picket = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(0.025, 0.7, 0.025)),
          ironGateMat
        );
        picket.position.set(px, balY + 0.55, d / 2 + 0.92);
        g.add(picket);
      }
      const bFrame = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.06, 2.04, 0.09)), stuccoWhiteMat);
      bFrame.position.set(balX, balY + 1.06, d / 2 + 0.01);
      const bGlass = new THREE.Mesh(
        trackGeom(new THREE.PlaneGeometry(0.9, 1.88)),
        variant % 2 === 0 ? detailedWinWarmMat : detailedWinMat
      );
      bGlass.position.set(balX, balY + 1.06, d / 2 + 0.06);
      g.add(bFrame, bGlass);
    }

    // Smaller, deeply recessed Sudanese windows with welded steel security grilles (`حماية حديد`) & deep sun-breakers (`كاسرات شمس`)
    const addWin = (wx: number, wy: number, wz: number, ry = 0, warm = false) => {
      const wg = new THREE.Group();
      wg.position.set(wx, wy, wz);
      wg.rotation.y = ry;
      const frame = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.86, 1.02, 0.11)), stuccoWhiteMat);
      const glass = new THREE.Mesh(
        trackGeom(new THREE.PlaneGeometry(0.68, 0.84)),
        warm ? detailedWinWarmMat : detailedWinMat
      );
      glass.position.z = 0.058;
      const sill = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.98, 0.09, 0.25)), curbConcreteMat);
      sill.position.set(0, -0.52, 0.06);
      const hood = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.06, 0.1, 0.42)), stuccoWhiteMat);
      hood.position.set(0, 0.56, 0.17);
      hood.castShadow = true;
      for (const sx of [-0.45, 0.45]) {
        const sh = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.21, 0.88, 0.05)), shutterMat);
        sh.position.set(sx, 0, 0.06);
        sh.rotation.y = sx < 0 ? 0.16 : -0.16;
        wg.add(sh);
      }
      // Welded dark steel security grille on ALL floors (hallmark of Khartoum homes)
      for (const gx of [-0.21, 0, 0.21]) {
        const bar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.022, 0.84, 0.024)), ironGateMat);
        bar.position.set(gx, 0, 0.08);
        wg.add(bar);
      }
      for (const gy of [-0.22, 0.18]) {
        const bar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.68, 0.022, 0.024)), ironGateMat);
        bar.position.set(0, gy, 0.08);
        wg.add(bar);
      }
      wg.add(frame, glass, sill, hood);
      g.add(wg);
    };

    for (let f = 0; f < floors; f++) {
      const wy = 0.36 + f * floorH + 1.38;
      addWin(-balSide * (w * 0.26), wy, d / 2 + 0.02, 0, (f + variant) % 3 === 0);
      if (f === 0 || floors === 1) {
        addWin(balSide * (w * 0.2), wy, d / 2 + 0.02, 0, variant % 2 === 1);
      }
      addWin(-w * 0.22, wy, -d / 2 - 0.02, Math.PI, false);
      addWin(w * 0.24, wy, -d / 2 - 0.02, Math.PI, f === 1 && variant % 2 === 1);
    }

    // Outdoor Split AC Condenser Unit with fan grille & copper conduit
    const ac = new THREE.Group();
    ac.position.set(-balSide * (w * 0.26), 0.36 + totalH - 0.72, d / 2 + 0.19);
    const acBox = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.68, 0.46, 0.26)), acBodyMat);
    acBox.castShadow = true;
    const acFan = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 14)),
      darkMullionMat
    );
    acFan.rotation.x = Math.PI / 2;
    acFan.position.set(-0.1, 0, 0.12);
    const acPipe = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.022, 0.022, 0.96, 6)),
      aluminumTrimMat
    );
    acPipe.position.set(0.32, -0.46, -0.06);
    ac.add(acBox, acFan, acPipe);
    g.add(ac);

    // Rooftop Stairwell Head-House (سلم السطوح) — only on completed roofs
    if (!unfinishedTop && (floors === 2 || variant % 2 === 0)) {
      const shW = 1.68;
      const shD = 1.56;
      const shH = 1.84;
      const shX = balSide * (w * 0.22);
      const shZ = -d * 0.16;
      const stairBox = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(shW, shH, shD)), wallMat);
      stairBox.position.set(shX, roofY + shH / 2, shZ);
      stairBox.castShadow = true;
      stairBox.receiveShadow = true;
      const stairCap = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(shW + 0.22, 0.12, shD + 0.22)),
        stuccoWhiteMat
      );
      stairCap.position.set(shX, roofY + shH + 0.06, shZ);
      const stairDoor = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.66, 1.38, 0.06)), shutterMat);
      stairDoor.position.set(shX, roofY + 0.72, shZ + shD / 2 + 0.02);
      g.add(stairBox, stairCap, stairDoor);
    }

    // Galvanized cross-braced water-tank tower with authentic BLUE Sudanese tanks (`صهريج أزرق`) & slight organic imperfection!
    const jitterX = Math.sin(vx * 1.7 + vz * 0.9) * 0.28;
    const jitterZ = Math.cos(vx * 0.8 - vz * 1.3) * 0.22;
    const tX = (unfinishedTop ? balSide * (w * 0.2) : -balSide * (w * 0.22)) + jitterX;
    const tZ = -d * 0.14 + jitterZ;
    const standH = variant % 3 === 0 ? 1.02 : variant % 3 === 1 ? 0.64 : 0.82;
    const legOff = 0.36;
    const chosenTankMat = variant % 3 === 1 ? waterTankAltMat : waterTankMat;
    for (const lx of [-legOff, legOff]) {
      for (const lz of [-legOff, legOff]) {
        const leg = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(0.055, standH, 0.055)),
          galvSteelMat
        );
        leg.position.set(tX + lx, roofY + standH / 2, tZ + lz);
        g.add(leg);
      }
    }
    const braceLen = Math.hypot(legOff * 2, standH);
    const braceAng = Math.atan2(legOff * 2, standH);
    for (const side of [-1, 1]) {
      const b1 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.028, braceLen, 0.028)), galvSteelMat);
      b1.position.set(tX, roofY + standH / 2, tZ + side * legOff);
      b1.rotation.z = side * braceAng;
      g.add(b1);
    }
    const tankDeck = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.92, 0.06, 0.92)),
      galvSteelMat
    );
    tankDeck.position.set(tX, roofY + standH, tZ);
    const tank = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.41, 0.42, 0.96, 16)),
      chosenTankMat
    );
    tank.position.set(tX + (variant % 2 === 0 ? 0.025 : -0.02), roofY + standH + 0.51, tZ);
    tank.rotation.z = (variant % 2 === 0 ? 1 : -1) * 0.022;
    tank.castShadow = true;
    const tankLid = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(0.4, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
      chosenTankMat
    );
    tankLid.scale.y = 0.28;
    tankLid.position.set(tX + (variant % 2 === 0 ? 0.025 : -0.02), roofY + standH + 0.98, tZ);
    const tankPipe = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.026, 0.026, standH + 0.3, 6)),
      pvcPipeMat
    );
    tankPipe.position.set(tX + 0.34, roofY + (standH + 0.3) / 2, tZ + 0.26);
    g.add(tankDeck, tank, tankLid, tankPipe);
    for (const ry of [0.24, 0.52, 0.78]) {
      const rib = new THREE.Mesh(tankRibGeom, chosenTankMat);
      rib.position.set(tX + (variant % 2 === 0 ? 0.025 : -0.02), roofY + standH + ry, tZ);
      g.add(rib);
    }

    // Authentic Sudanese decorative perforated breeze-block parapet accent strip (`طوب مفرغ`)
    if (!unfinishedTop && variant % 2 === 0) {
      const breeze = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(w * 0.58, 0.38, 0.24)),
        breezeBlockMat
      );
      breeze.position.set(0, roofY + 0.44, d / 2 - 0.1);
      g.add(breeze);
    }

    // Iconic Sudanese evaporative desert air-cooler box (`مكيف موية`) perched on select roofs
    if (variant % 2 === 1) {
      const coolerG = new THREE.Group();
      coolerG.position.set(-balSide * (w * 0.12), roofY + 0.46, d * 0.24);
      coolerG.rotation.y = (variant % 3 - 1) * 0.18;
      const cBox = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(0.74, 0.68, 0.72)),
        galvSteelMat
      );
      cBox.castShadow = true;
      const cPad = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(0.58, 0.48, 0.05)),
        trackMat(makeMat({ color: 0x5c4c3a, roughness: 0.96 }))
      );
      cPad.position.set(0, -0.02, 0.36);
      const cDuct = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(0.46, 0.36, 0.24)),
        galvSteelMat
      );
      cDuct.position.set(0, -0.06, -0.44);
      coolerG.add(cBox, cPad, cDuct);
      g.add(coolerG);
    }
    // Optional white/cream secondary water tank or corrugated rooftop corner shade (`عرش زنك`)
    if (variant % 3 === 1) {
      const shadeRoof = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(w * 0.44, 0.06, d * 0.36)),
        corrugatedMat
      );
      shadeRoof.position.set(balSide * (w * 0.22), roofY + 1.52, -d * 0.22);
      shadeRoof.rotation.x = 0.12;
      shadeRoof.castShadow = true;
      for (const px of [-w * 0.18, w * 0.18]) {
        const sp = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.032, 0.035, 1.52, 6)), ironGateMat);
        sp.position.set(balSide * (w * 0.22) + px, roofY + 0.76, -d * 0.06);
        g.add(sp);
      }
      g.add(shadeRoof);
    } else if (variant % 4 === 3) {
      const tank2 = new THREE.Mesh(
        trackGeom(new THREE.CylinderGeometry(0.36, 0.37, 0.86, 12)),
        stuccoWhiteMat
      );
      tank2.position.set(-balSide * (w * 0.28), roofY + 0.43, d * 0.06);
      tank2.castShadow = true;
      g.add(tank2);
    }

    // Classic Khartoum electricity meter box mounted on tall front hosh pillar
    if (includeCompound) {
      const meter = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(0.22, 0.32, 0.13)),
        curbConcreteMat
      );
      meter.position.set(w * 0.5, 1.36, d / 2 + 1.24);
      g.add(meter);
    }

    // Concave parabolic satellite dish + LNB feed arm
    const dishGroup = new THREE.Group();
    dishGroup.position.set(balSide * (w * 0.28), roofY + 0.1, d * 0.14);
    const dishPole = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.028, 0.036, 0.68, 8)),
      galvSteelMat
    );
    dishPole.position.y = 0.34;
    const dishPivot = new THREE.Group();
    dishPivot.position.set(0, 0.68, 0.04);
    dishPivot.rotation.set(0.88, -balSide * 0.45, 0);
    const dishBowl = new THREE.Mesh(parabolicDishGeom, parabolicDishMat);
    const lnbArm = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.025, 0.025, 0.38)), galvSteelMat);
    lnbArm.position.set(0, 0.22, 0.12);
    lnbArm.rotation.x = -0.6;
    const lnbHead = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 8)), darkMullionMat);
    lnbHead.position.set(0, 0.36, 0.02);
    dishPivot.add(dishBowl, lnbArm, lnbHead);
    dishGroup.add(dishPole, dishPivot);
    g.add(dishGroup);

    // Tall Authentic Sudanese Courtyard Privacy Wall (`حيطة الحوش العالية 2.08–2.22م`) flush wall-to-wall!
    if (includeCompound) {
      const cwZ = d / 2 + 1.08;
      const wallH = variant % 3 === 0 ? 2.18 : variant % 3 === 1 ? 2.08 : 2.14;
      const plinthH = 0.46;
      const wallSpanMat =
        variant % 4 === 3 ? redBrickMat : variant % 4 === 1 ? hoshRawCementMat : wallMat;
      const steelGateMat = ribbedGatePalette[variant % ribbedGatePalette.length];

      // Left & right solid tall privacy spans extending slightly past plot edges to close neighbor seams
      const leftW = w * 0.44 + 0.16;
      const leftX = -w * 0.3 - 0.08;
      const rightW = w * 0.3 + 0.16;
      const rightX = w * 0.37 + 0.08;

      const cwL = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(leftW, wallH, 0.24)), wallSpanMat);
      cwL.position.set(leftX, wallH / 2, cwZ);
      cwL.castShadow = true;
      cwL.receiveShadow = true;
      const cwR = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(rightW, wallH, 0.24)), wallSpanMat);
      cwR.position.set(rightX, wallH / 2, cwZ);
      cwR.castShadow = true;
      cwR.receiveShadow = true;

      // Darker mud/dust splash lower plinth band along street sidewalk (`وزرة سفلية`)
      const baseL = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(leftW + 0.04, plinthH, 0.28)),
        mudSplashMat
      );
      baseL.position.set(leftX, plinthH / 2, cwZ);
      baseL.receiveShadow = true;
      const baseR = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(rightW + 0.04, plinthH, 0.28)),
        mudSplashMat
      );
      baseR.position.set(rightX, plinthH / 2, cwZ);
      baseR.receiveShadow = true;

      // Weathered stone/terracotta coping cap along wall top
      const capL = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(leftW + 0.04, 0.09, 0.31)),
        terracottaCopingMat
      );
      capL.position.set(leftX, wallH + 0.04, cwZ);
      const capR = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(rightW + 0.04, 0.09, 0.31)),
        terracottaCopingMat
      );
      capR.position.set(rightX, wallH + 0.04, cwZ);

      // Security pickets/spikes ONLY on select houses (`بعض البيوت فقط`) — others stay clean Sudanese brick/plaster or breeze-block!
      const hasSpikes = variant % 3 === 0;
      if (hasSpikes) {
        const addWallSpikes = (sx: number, sw: number) => {
          const rail = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(sw - 0.1, 0.03, 0.04)), ironGateMat);
          rail.position.set(sx, wallH + 0.26, cwZ);
          g.add(rail);
          const count = Math.max(4, Math.floor(sw / 0.28));
          for (let i = 0; i <= count; i++) {
            const px = sx - sw * 0.46 + (i / count) * (sw * 0.92);
            const spike = new THREE.Mesh(
              trackGeom(new THREE.BoxGeometry(0.022, 0.3, 0.022)),
              ironGateMat
            );
            spike.position.set(px, wallH + 0.21, cwZ);
            g.add(spike);
          }
        };
        addWallSpikes(leftX, leftW);
        addWallSpikes(rightX, rightW);
      } else if (variant % 3 === 2) {
        // Classic Sudanese decorative breeze-block vent strip (`طوب مفرغ`) along hosh wall upper band
        const bbL = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(leftW * 0.56, 0.28, 0.25)),
          breezeBlockMat
        );
        bbL.position.set(leftX, wallH - 0.28, cwZ);
        const bbR = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(rightW * 0.62, 0.28, 0.25)),
          breezeBlockMat
        );
        bbR.position.set(rightX, wallH - 0.28, cwZ);
        g.add(bbL, bbR);
      }

      // Full-height solid corrugated steel double car gate (`باب حوش صاج كبير`)
      const gateCenterX = w * 0.08;
      const gateW = 2.02;
      const gateH = wallH - 0.04;
      const gateFrameTop = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(gateW + 0.1, 0.09, 0.12)),
        ironGateMat
      );
      gateFrameTop.position.set(gateCenterX, gateH + 0.04, cwZ);
      const gateLeafL = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(gateW * 0.5 - 0.02, gateH, 0.075)),
        steelGateMat
      );
      gateLeafL.position.set(gateCenterX - gateW * 0.25, gateH / 2, cwZ);
      gateLeafL.castShadow = true;
      gateLeafL.receiveShadow = true;
      const gateLeafR = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(gateW * 0.5 - 0.02, gateH, 0.075)),
        steelGateMat
      );
      gateLeafR.position.set(gateCenterX + gateW * 0.25, gateH / 2, cwZ);
      gateLeafR.castShadow = true;
      gateLeafR.receiveShadow = true;
      const gateSeam = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(0.036, gateH, 0.095)),
        ironGateMat
      );
      gateSeam.position.set(gateCenterX, gateH / 2, cwZ);
      for (const ry of [0.32, gateH * 0.52, gateH - 0.14]) {
        const stiff = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(gateW, 0.045, 0.09)),
          ironGateMat
        );
        stiff.position.set(gateCenterX, ry, cwZ);
        g.add(stiff);
      }
      if (hasSpikes) {
        // Iron spear security crest above steel car gate (only on fortified houses!)
        const crestRail = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(gateW, 0.035, 0.045)),
          ironGateMat
        );
        crestRail.position.set(gateCenterX, gateH + 0.24, cwZ);
        g.add(crestRail);
        for (let bi = -6; bi <= 6; bi++) {
          const bar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.025, 0.28, 0.025)), ironGateMat);
          bar.position.set(gateCenterX + bi * 0.15, gateH + 0.18, cwZ);
          g.add(bar);
        }
      }
      g.add(gateFrameTop, gateLeafL, gateLeafR, gateSeam);

      // Authentic concrete entry hood canopy (`مظلة باب`) over pedestrian gate on select houses
      if (variant % 3 === 2) {
        const pedHood = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(1.18, 0.11, 0.56)),
          stuccoWhiteMat
        );
        pedHood.position.set(-w * 0.25, wallH + 0.05, cwZ + 0.22);
        pedHood.castShadow = true;
        g.add(pedHood);
      }

      // Corrugated courtyard car-shade awning (`راكوبة / مظلة زنك`) tucked inside select yards
      if (variant % 3 === 1) {
        const yShade = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(w * 0.44, 1.18)), corrugatedMat);
        yShade.position.set(-w * 0.24, wallH + 0.28, d / 2 + 0.54);
        yShade.rotation.x = -Math.PI / 2 + 0.2;
        yShade.castShadow = true;
        g.add(yShade);
      }

      // Full-height solid steel pedestrian wicket door (`باب مشاة صغير`)
      const pedW = 0.86;
      const pedH = wallH - 0.16;
      const pedX = -w * 0.25;
      const pedFrame = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(pedW + 0.09, pedH + 0.08, 0.08)),
        ironGateMat
      );
      pedFrame.position.set(pedX, pedH / 2 + 0.04, cwZ + 0.09);
      const pedDoor = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(pedW, pedH, 0.065)),
        steelGateMat
      );
      pedDoor.position.set(pedX, pedH / 2, cwZ + 0.11);
      pedDoor.castShadow = true;
      const pedHandle = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(0.035, 0.14, 0.06)),
        galvSteelMat
      );
      pedHandle.position.set(pedX + pedW * 0.34, 1.04, cwZ + 0.15);
      g.add(pedFrame, pedDoor, pedHandle);

      // Solid party side walls connecting house flush into tall compound front wall
      for (const sx of [-w / 2, w / 2]) {
        const sideWall = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(0.24, wallH, 1.24)),
          wallSpanMat
        );
        sideWall.position.set(sx, wallH / 2, d / 2 + 0.54);
        g.add(sideWall);
      }

      // Tall plaster-capped square masonry gate piers (`عواميد ملبسة`)
      const pierH = wallH + 0.24;
      for (const px of [-w * 0.5, -w * 0.09, w * 0.25, w * 0.5]) {
        const pil = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(0.36, pierH, 0.36)),
          stuccoWhiteMat
        );
        pil.position.set(px, pierH / 2, cwZ);
        pil.castShadow = true;
        pil.receiveShadow = true;
        const pBase = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(0.4, plinthH, 0.4)),
          mudSplashMat
        );
        pBase.position.set(px, plinthH / 2, cwZ);
        const pCap = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(0.44, 0.1, 0.44)),
          terracottaCopingMat
        );
        pCap.position.set(px, pierH + 0.04, cwZ);
        g.add(pil, pBase, pCap);
      }
      // Subtle blue enamel house-number plaque on gate pillar
      const numPlaque = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(0.2, 0.13, 0.025)),
        clinicBlueTrimMat
      );
      numPlaque.position.set(w * 0.25, 1.66, cwZ + 0.19);
      g.add(numPlaque);

      if (hasSpillingVine) {
        const vb = new THREE.Mesh(lobeG, shrubLeafMat);
        vb.position.set(-w * 0.38, wallH + 0.22, cwZ - 0.1);
        vb.scale.set(1.28, 0.78, 0.94);
        const fMat = variant % 2 === 0 ? bougMagentaMat : bougCoralMat;
        const vf = new THREE.Mesh(flowerG, fMat);
        vf.position.set(-w * 0.42, wallH + 0.38, cwZ + 0.08);
        const vf2 = new THREE.Mesh(flowerG, bougPinkMat);
        vf2.position.set(-w * 0.3, wallH + 0.3, cwZ + 0.1);
        g.add(vb, vf, vf2);
      }
      g.add(cwL, cwR, baseL, baseR, capL, capR);
    }

    distantDetailsGroup.add(g);
  };

  // --- CONTINUOUS WALL-TO-WALL NORTH BLOCK (zero ugly gaps between houses!) ---
  // Spans solidly from x = -16.8 to x = +32.8 behind narrow 4.2m North street
  buildSudaneseVilla(-13.8, -8.3, 6.2, 4.4, 2, 0, villaWarmMat, shutterTealMat, true, false, 3, false);
  buildSudaneseVilla(-7.6, -8.3, 6.2, 4.4, 1, 0, villaAlabasterMat, shutterBrownMat, true, true, 1, true);
  buildSudaneseVilla(-1.4, -8.3, 6.2, 4.4, 2, 0, villaSandMat, shutterBlueMat, true, true, 2, false);
  // Continuous tall red-brick Sudanese courtyard wall bridging gap (x=1.7..4.85) into corner shop (`بقالة النيل`)
  {
    const gh = 2.12;
    const gapWall = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.3, gh, 0.24)), redBrickMat);
    gapWall.position.set(3.28, gh / 2, -5.02);
    gapWall.castShadow = true;
    gapWall.receiveShadow = true;
    const gapPlinth = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.34, 0.46, 0.28)), mudSplashMat);
    gapPlinth.position.set(3.28, 0.23, -5.02);
    const gapCap = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(3.38, 0.09, 0.31)),
      terracottaCopingMat
    );
    gapCap.position.set(3.28, gh + 0.04, -5.02);
    const gapSide = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.24, gh, 1.3)), redBrickMat);
    gapSide.position.set(4.82, gh / 2, -5.65);
    const gapFrame = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.98, 2.02, 0.08)), ironGateMat);
    gapFrame.position.set(3.62, 1.01, -4.92);
    const gapDoor = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.88, 1.94, 0.065)),
      ribbedGatePalette[2]
    );
    gapDoor.position.set(3.62, 0.97, -4.9);
    distantDetailsGroup.add(gapWall, gapPlinth, gapCap, gapSide, gapFrame, gapDoor);
  }
  // Corner grocery shop (`بقالة الحي`) sits tightly in x = 4.6..10.2!
  buildSudaneseVilla(13.2, -8.3, 6.2, 4.4, 2, 0, villaCreamMat, shutterBlueMat, true, true, 0, false);
  buildSudaneseVilla(19.4, -8.3, 6.2, 4.4, 2, 0, villaRoseMat, shutterBrownMat, true, false, 1, true);
  buildSudaneseVilla(25.6, -8.3, 6.0, 4.4, 2, 0, villaSandMat, shutterTealMat, true, true, 2, false);
  // North end of East street (x = 29.0..33.8) left completely open!

  // --- CONTINUOUS WALL-TO-WALL EAST BLOCK (right across narrow 4.8m East street!) ---
  // Corner shop at (37.6, -1.6) connects seamlessly into houses running south, stopping cleanly north of South Street!
  buildSudaneseVilla(38.5, 4.4, 6.2, 4.6, 2, -Math.PI / 2, villaSandMat, shutterBlueMat, true, true, 1, false);
  buildSudaneseVilla(38.5, 10.6, 6.2, 4.6, 2, -Math.PI / 2, villaCreamMat, shutterTealMat, true, true, 2, false);
  buildSudaneseVilla(38.5, 16.8, 6.2, 4.6, 1, -Math.PI / 2, villaWarmMat, shutterBrownMat, true, false, 3, true);
  // South Street (z = 23.6..27.8) and SE corner opened completely toward the default camera!
  buildSudaneseVilla(38.5, 32.4, 6.2, 4.6, 2, -Math.PI / 2, villaAlabasterMat, shutterTealMat, true, true, 1, false);

  // --- CONTINUOUS WALL-TO-WALL WEST BLOCK (tight behind real playable SOLAR_ZONE!) ---
  buildSudaneseVilla(-14.0, 4.2, 6.2, 4.6, 2, Math.PI / 2, villaCreamMat, shutterTealMat, true, true, 0, false);
  buildSudaneseVilla(-14.0, 10.4, 6.2, 4.6, 1, Math.PI / 2, villaRoseMat, shutterBrownMat, true, true, 3, true);
  buildSudaneseVilla(-14.0, 16.6, 6.2, 4.6, 2, Math.PI / 2, villaWarmMat, shutterBlueMat, true, false, 1, false);
  buildSudaneseVilla(-14.0, 22.8, 6.2, 4.6, 2, Math.PI / 2, villaAlabasterMat, shutterTealMat, true, true, 2, false);

  // --- CONTINUOUS WALL-TO-WALL SOUTH BLOCK (tight across narrow South street, clear of SE street corner!) ---
  buildSudaneseVilla(-4.4, 32.3, 6.2, 4.4, 2, Math.PI, villaSandMat, shutterBrownMat, true, true, 1, false);
  buildSudaneseVilla(1.8, 32.3, 6.2, 4.4, 2, Math.PI, villaAlabasterMat, shutterTealMat, true, true, 2, false);
  buildSudaneseVilla(8.0, 32.3, 6.2, 4.4, 1, Math.PI, villaWarmMat, shutterBlueMat, true, false, 0, true);
  buildSudaneseVilla(14.2, 32.3, 6.2, 4.4, 2, Math.PI, villaRoseMat, shutterBrownMat, true, true, 1, false);
  buildSudaneseVilla(20.4, 32.3, 6.2, 4.4, 2, Math.PI, villaCreamMat, shutterBlueMat, true, false, 3, false);
  buildSudaneseVilla(26.0, 32.3, 5.0, 4.4, 2, Math.PI, villaSandMat, shutterTealMat, true, true, 2, false);
  // SE East-street corner (x = 29.0..33.8) left completely open for unobstructed camera sightline & traffic!

  // --- FULL 360° PACKED OUTER NEIGHBORHOOD RING (every street corridor kept wide open!) ---
  // North-2 row (wall-to-wall, clear of East street x = 29.0..33.8)
  buildSudaneseVilla(-10.0, -15.4, 6.4, 4.8, 2, 0, villaWarmMat, shutterBrownMat, false, false, 2, false);
  buildSudaneseVilla(-3.6, -15.4, 6.4, 4.8, 2, 0, villaCreamMat, shutterTealMat, false, false, 0, true);
  buildSudaneseVilla(2.8, -15.4, 6.4, 4.8, 1, 0, villaSandMat, shutterBlueMat, false, false, 1, false);
  buildSudaneseVilla(9.2, -15.4, 6.4, 4.8, 2, 0, villaRoseMat, shutterBrownMat, false, false, 3, false);
  buildSudaneseVilla(15.6, -15.4, 6.4, 4.8, 2, 0, villaAlabasterMat, shutterBlueMat, false, false, 0, false);
  buildSudaneseVilla(22.0, -15.4, 6.4, 4.8, 1, 0, villaWarmMat, shutterTealMat, false, false, 2, true);
  buildSudaneseVilla(37.4, -15.4, 6.4, 4.8, 2, 0, villaCreamMat, shutterBlueMat, false, false, 3, false);
  // East-2 row (clear of South street z = 23.6..27.8)
  buildSudaneseVilla(46.2, -1.6, 6.4, 5.0, 2, -Math.PI / 2, villaAlabasterMat, shutterBrownMat, false, false, 0, false);
  buildSudaneseVilla(46.2, 4.8, 6.4, 5.0, 2, -Math.PI / 2, villaRoseMat, shutterBlueMat, false, false, 1, true);
  buildSudaneseVilla(46.2, 11.2, 6.4, 5.0, 1, -Math.PI / 2, villaWarmMat, shutterTealMat, false, false, 2, false);
  buildSudaneseVilla(46.2, 17.6, 6.4, 5.0, 2, -Math.PI / 2, villaSandMat, shutterBlueMat, false, false, 3, false);
  buildSudaneseVilla(46.2, 31.8, 6.4, 5.0, 1, -Math.PI / 2, villaAlabasterMat, shutterTealMat, false, false, 1, false);
  // West-2 row (wall-to-wall)
  buildSudaneseVilla(-21.8, 2.0, 6.4, 4.8, 2, Math.PI / 2, villaRoseMat, shutterBlueMat, false, false, 1, false);
  buildSudaneseVilla(-21.8, 8.4, 6.4, 4.8, 2, Math.PI / 2, villaSandMat, shutterTealMat, false, false, 2, true);
  buildSudaneseVilla(-21.8, 14.8, 6.4, 4.8, 1, Math.PI / 2, villaWarmMat, shutterBrownMat, false, false, 0, false);
  buildSudaneseVilla(-21.8, 21.2, 6.4, 4.8, 2, Math.PI / 2, villaCreamMat, shutterBlueMat, false, false, 3, false);
  // South-2 row (clear of East street x = 29.0..33.8)
  buildSudaneseVilla(-3.6, 40.2, 6.4, 4.6, 2, Math.PI, villaSandMat, shutterBlueMat, false, false, 3, false);
  buildSudaneseVilla(2.8, 40.2, 6.4, 4.6, 1, Math.PI, villaWarmMat, shutterTealMat, false, false, 1, true);
  buildSudaneseVilla(9.2, 40.2, 6.4, 4.6, 2, Math.PI, villaCreamMat, shutterBrownMat, false, false, 0, false);
  buildSudaneseVilla(15.6, 40.2, 6.4, 4.6, 2, Math.PI, villaRoseMat, shutterBlueMat, false, false, 2, false);
  buildSudaneseVilla(22.0, 40.2, 6.4, 4.6, 1, Math.PI, villaAlabasterMat, shutterTealMat, false, false, 1, false);

  // =========================================================================
  // 7. AUTHENTIC SUDANESE CORNER GROCERY (`بقالة النيل`) — ZINC SHADE, FRIDGE, GAS & CRATES
  // =========================================================================
  const buildSudaneseShop = (sx: number, sz: number, rotY = 0) => {
    const sg = new THREE.Group();
    sg.position.set(sx, 0, sz);
    sg.rotation.y = rotY;
    const base = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(5.8, 0.3, 4.3)), stonePlinthMat);
    base.position.y = 0.15;
    base.receiveShadow = true;
    const body = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(5.2, 3.2, 3.65)), villaWarmMat);
    body.position.y = 0.3 + 1.6;
    body.castShadow = true;
    body.receiveShadow = true;
    // Classic green painted lower shop dado stripe (`وزرة دكان خضراء`)
    const dadoMat = trackMat(makeMat({ color: 0x115e38, roughness: 0.86 }));
    const dado = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(5.26, 0.82, 3.71)), dadoMat);
    dado.position.y = 0.72;
    const parapet = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(5.38, 0.46, 3.84)),
      stuccoWhiteMat
    );
    parapet.position.y = 3.68;
    const coping = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(5.48, 0.09, 3.94)),
      terracottaCopingMat
    );
    coping.position.y = 3.94;
    const signBoard = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.15, 0.96, 0.18)), shopSignMat);
    signBoard.position.set(0, 3.3, 1.9);
    // Recessed storefront opening with half-open corrugated metal shutter (`شتر`) & lit interior shelves
    const goods = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(3.4, 1.98)), shopGoodsMat);
    goods.position.set(-0.36, 1.54, 1.84);
    const shutterSide = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.18, 2.02)), rollShutterMat);
    shutterSide.position.set(1.88, 1.54, 1.84);
    // Wooden serving counter ledge right across the shop opening
    const woodMat = trackMat(makeMat({ color: 0x8b5e34, roughness: 0.85 }));
    const counter = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.26, 0.1, 0.42)), woodMat);
    counter.position.set(-0.36, 1.06, 2.0);
    counter.castShadow = true;
    const counterBase = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.16, 0.72, 0.34)), dadoMat);
    counterBase.position.set(-0.36, 0.66, 1.96);
    sg.add(dado, counter, counterBase);
    // Authentic plain weathered corrugated zinc shade (`راكوبة زنك سودانية`) with simple green fascia trim
    const zincShade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(5.15, 0.06, 2.2)), corrugatedMat);
    zincShade.position.set(0, 2.58, 2.74);
    zincShade.rotation.x = 0.22;
    zincShade.castShadow = true;
    const fasciaTrim = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(5.18, 0.14, 0.06)), dadoMat);
    fasciaTrim.position.set(0, 2.29, 3.84);
    sg.add(fasciaTrim);
    for (const px of [-2.42, 0.08, 2.42]) {
      const pole = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.034, 0.038, 2.22, 6)), ironGateMat);
      pole.position.set(px, 1.24, 3.66);
      sg.add(pole);
    }
    // Warm hanging bare shopfront light bulb under the awning
    const bulbMat = trackMat(
      makeMat({ color: 0xfff3b0, emissive: 0xfbbf24, emissiveIntensity: 0.9, roughness: 0.2 })
    );
    const bulb = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.07, 8, 8)), bulbMat);
    bulb.position.set(-0.2, 2.34, 2.86);
    const bulbCord = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.01, 0.01, 0.26, 4)), darkMullionMat);
    bulbCord.position.set(-0.2, 2.49, 2.86);
    sg.add(bulb, bulbCord);
    // Illuminated glass beverage display fridge (`ثلاجة عرض`) perched outside the door
    const fridgeBody = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.76, 1.78, 0.64)),
      stuccoWhiteMat
    );
    fridgeBody.position.set(-2.12, 1.18, 2.18);
    fridgeBody.castShadow = true;
    const fridgeGlass = new THREE.Mesh(
      trackGeom(new THREE.PlaneGeometry(0.62, 1.38)),
      trackMat(
        makeMat({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.48,
          roughness: 0.14,
          metalness: 0.22,
        })
      )
    );
    fridgeGlass.position.set(-2.12, 1.22, 2.51);
    sg.add(fridgeBody, fridgeGlass);
    // Burlap sugar & flour sacks (`شوالات سكر ودقيق`) leaned outside counter
    const sackMat = trackMat(makeMat({ color: 0xc2a274, roughness: 0.98 }));
    for (const [bx, bz, ry] of [
      [-1.38, 2.52, 0.14],
      [-0.98, 2.58, -0.08],
    ]) {
      const sack = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.24, 9, 7)), sackMat);
      sack.scale.set(0.92, 1.34, 0.72);
      sack.position.set(bx, 0.56, bz);
      sack.rotation.z = ry;
      sack.castShadow = true;
      sg.add(sack);
    }
    // Small wooden everyday counter crate with tomatoes/oranges/limes
    const prodCrate = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.78, 0.3, 0.48)), woodMat);
    prodCrate.position.set(0.18, 0.45, 2.58);
    prodCrate.castShadow = true;
    sg.add(prodCrate);
    const fruitCols = [0xef4444, 0xf97316, 0x65a30d];
    for (let fi = 0; fi < 3; fi++) {
      const pile = new THREE.Mesh(
        trackGeom(new THREE.SphereGeometry(0.12, 8, 6)),
        trackMat(makeMat({ color: fruitCols[fi], roughness: 0.58 }))
      );
      pile.scale.set(1.0, 0.65, 1.25);
      pile.position.set(-0.04 + fi * 0.22, 0.62, 2.58);
      sg.add(pile);
    }
    // Stacked Sudanese cold-drink plastic crates (`صناديق البارد السودانية مرصوصة`) with visible bottle necks!
    const crateBlueMat = trackMat(makeMat({ color: 0x1d4ed8, roughness: 0.62 }));
    const crateRedMat = trackMat(makeMat({ color: 0xdc2626, roughness: 0.62 }));
    const crateGreenMat = trackMat(makeMat({ color: 0x15803d, roughness: 0.62 }));
    const darkHoleMat = trackMat(makeMat({ color: 0x18181b, roughness: 0.9 }));
    const capCols = [0xe0f2fe, 0xfef08a, 0x86efac];
    const addDrinkCrateStack = (cx: number, cz: number, tiers: number, mat: THREE.Material, capCol: number, rot = 0) => {
      const stack = new THREE.Group();
      stack.position.set(cx, 0.3, cz);
      stack.rotation.y = rot;
      const cH = 0.27;
      for (let ti = 0; ti < tiers; ti++) {
        const crate = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.46, cH, 0.36)), mat);
        crate.position.y = ti * (cH + 0.01) + cH / 2;
        crate.castShadow = true;
        stack.add(crate);
        if (ti === tiers - 1) {
          const well = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.38, 0.28)), darkHoleMat);
          well.rotation.x = -Math.PI / 2;
          well.position.y = ti * (cH + 0.01) + cH + 0.004;
          stack.add(well);
          const capMat = trackMat(makeMat({ color: capCol, roughness: 0.32, metalness: 0.3 }));
          for (let rx = -1; rx <= 1; rx++) {
            for (let rz = -1; rz <= 1; rz += 2) {
              const bCap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.032, 0.036, 0.06, 6)), capMat);
              bCap.position.set(rx * 0.11, ti * (cH + 0.01) + cH + 0.025, rz * 0.068);
              stack.add(bCap);
            }
          }
        }
      }
      sg.add(stack);
    };
    addDrinkCrateStack(1.06, 2.38, 3, crateBlueMat, capCols[0], 0.06);
    addDrinkCrateStack(1.56, 2.34, 2, crateRedMat, capCols[1], -0.05);
    addDrinkCrateStack(1.32, 2.82, 2, crateGreenMat, capCols[2], 0.12);
    // Small traditional Sudanese Foul Pot (`قدرة فول صغيرة`) on a low charcoal/brick burner stand nearby!
    const foulGrp = new THREE.Group();
    foulGrp.position.set(-2.34, 0.3, 3.22);
    const burner = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.2, 0.24, 0.22, 8)),
      redBrickMat
    );
    burner.position.y = 0.11;
    burner.castShadow = true;
    const emberMat = trackMat(
      makeMat({ color: 0x7c2d12, emissive: 0xea580c, emissiveIntensity: 0.55, roughness: 0.9 })
    );
    const embers = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 8)), emberMat);
    embers.position.y = 0.22;
    const potMat = trackMat(makeMat({ color: 0xb8864b, roughness: 0.36, metalness: 0.68 }));
    const potBelly = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.19, 12, 10)), potMat);
    potBelly.scale.set(1.0, 1.18, 1.0);
    potBelly.position.y = 0.39;
    potBelly.castShadow = true;
    const potNeck = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.09, 0.12, 0.14, 10)), potMat);
    potNeck.position.y = 0.59;
    const potRim = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.1, 0.018, 6, 12)), potMat);
    potRim.rotation.x = Math.PI / 2;
    potRim.position.y = 0.66;
    const ladle = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.01, 0.012, 0.32, 5)), woodMat);
    ladle.position.set(0.05, 0.71, 0);
    ladle.rotation.z = -0.38;
    foulGrp.add(burner, embers, potBelly, potNeck, potRim, ladle);
    sg.add(foulGrp);
    // Welded iron cage around blue cooking-gas cylinders (`قفص أسطوانات غاز`)
    const gasMat = trackMat(makeMat({ color: 0x2b6cb0, roughness: 0.42, metalness: 0.38 }));
    for (const gx of [2.16, 2.48]) {
      const cyl = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.14, 0.14, 0.56, 10)), gasMat);
      cyl.position.set(gx, 0.58, 2.98);
      cyl.castShadow = true;
      const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.06, 0.08, 0.09, 8)), galvSteelMat);
      cap.position.set(gx, 0.88, 2.98);
      sg.add(cyl, cap);
    }
    const cageFrame = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.74, 0.72, 0.44)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x334155, wireframe: true }))
    );
    cageFrame.position.set(2.32, 0.66, 2.98);
    sg.add(cageFrame);
    // Authentic blue rooftop water tank (`صهريج أزرق`) + black outlet pipe & satellite dish on shop roof
    const tank = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.42, 0.43, 0.96, 14)),
      waterTankMat
    );
    tank.position.set(-1.62, 4.38, -0.62);
    tank.castShadow = true;
    const tankLid = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(0.41, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
      waterTankMat
    );
    tankLid.scale.y = 0.26;
    tankLid.position.set(-1.62, 4.86, -0.62);
    const tankPipe = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 6)),
      darkMullionMat
    );
    tankPipe.position.set(-1.26, 4.18, -0.62);
    tankPipe.rotation.z = 0.3;
    const shopDish = new THREE.Mesh(parabolicDishGeom, parabolicDishMat);
    shopDish.scale.setScalar(0.8);
    shopDish.position.set(1.72, 4.26, -0.58);
    shopDish.rotation.set(0.86, -0.45, 0);
    sg.add(base, body, parapet, coping, signBoard, goods, shutterSide, zincShade, tank, tankLid, tankPipe, shopDish);
    distantDetailsGroup.add(sg);
  };
  buildSudaneseShop(7.4, -7.8, 0);
  buildSudaneseShop(37.6, -1.6, -Math.PI / 2);

  // =========================================================================
  // 8. REALISTIC SCULPTED SUDANESE VEHICLES: RAKSHAS, AMBULANCE & SEDANS
  // =========================================================================
  // Helper: extrude a 2D side profile (x = forward +Z, y = up +Y) centered on X
  const buildProfileGeom = (shape: THREE.Shape, width: number, bevel = 0.04) => {
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: width,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 8,
    });
    geom.translate(0, 0, -width / 2);
    geom.rotateY(-Math.PI / 2); // x_shape -> +Z forward
    geom.computeVertexNormals();
    return trackGeom(geom);
  };

  // Sculpted Raksha lower rounded front apron & cheek wings (x = forward +Z, y = height)
  // Front curve reaches x = 1.10; with bevel = 0.065 -> outer front face ends at z = +1.165
  const rakshaNoseShape = new THREE.Shape();
  rakshaNoseShape.moveTo(0.32, 0.3);
  rakshaNoseShape.lineTo(0.92, 0.3);
  rakshaNoseShape.quadraticCurveTo(1.12, 0.44, 1.10, 0.68);
  rakshaNoseShape.quadraticCurveTo(1.08, 0.94, 0.86, 1.03);
  rakshaNoseShape.quadraticCurveTo(0.66, 1.07, 0.56, 1.03);
  rakshaNoseShape.lineTo(0.5, 0.68);
  rakshaNoseShape.lineTo(0.32, 0.52);
  rakshaNoseShape.closePath();
  const rakshaNoseGeom = buildProfileGeom(rakshaNoseShape, 0.94, 0.065);

  // Double-curved lofted rexine vinyl canopy (`BufferGeometry` curving both front-to-back AND side-to-side!)
  const createRakshaLoftedCanopy = () => {
    const segZ = 14;
    const segX = 12;
    const halfW = 0.61;
    const zMin = -1.03;
    const zMax = 0.74;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let iz = 0; iz <= segZ; iz++) {
      const vz = iz / segZ; // 0 rear -> 1 front
      const z = THREE.MathUtils.lerp(zMin, zMax, vz);
      const zCrown =
        1.67 +
        Math.sin(vz * Math.PI) * 0.085 -
        (vz < 0.14 ? (0.14 - vz) * 0.92 : 0) -
        (vz > 0.85 ? (vz - 0.85) * 0.78 : 0);
      for (let ix = 0; ix <= segX; ix++) {
        const vx = ix / segX;
        const nx = vx * 2 - 1;
        const x = nx * halfW;
        // Authentic domed Bajaj canopy with scalloped side eaves lip
        const sideDrop = nx * nx * 0.21 + (Math.abs(nx) > 0.84 ? (Math.abs(nx) - 0.84) * 0.72 : 0);
        positions.push(x, zCrown - sideDrop, z);
        uvs.push(vx, vz);
      }
    }
    for (let iz = 0; iz < segZ; iz++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = iz * (segX + 1) + ix;
        const b = a + 1;
        const c = (iz + 1) * (segX + 1) + ix;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return trackGeom(g);
  };
  const rakshaLoftedCanopyGeom = createRakshaLoftedCanopy();

  // Sloped curved rear metal tub & quarter-panels (authentic Bajaj RE silhouette!)
  // Rear curve reaches x = -1.09; with bevel = 0.055 -> outer rear face ends at z = -1.145
  const rakshaRearShape = new THREE.Shape();
  rakshaRearShape.moveTo(-1.02, 0.3);
  rakshaRearShape.lineTo(0.32, 0.3);
  rakshaRearShape.lineTo(0.32, 0.38);
  rakshaRearShape.lineTo(-0.28, 0.38);
  rakshaRearShape.quadraticCurveTo(-0.36, 0.66, -0.44, 0.84);
  rakshaRearShape.lineTo(-0.98, 0.88);
  rakshaRearShape.quadraticCurveTo(-1.09, 0.6, -1.02, 0.3);
  const rakshaRearGeom = buildProfileGeom(rakshaRearShape, 1.12, 0.055);

  // Shared tapered automotive greenhouse builder (true inward tumblehome + exact face normals!)
  const buildTaperedCabinGeom = (
    frontBotZ: number,
    rearBotZ: number,
    frontTopZ: number,
    rearTopZ: number,
    botY: number,
    topY: number,
    botHalfW: number,
    topHalfW: number
  ) => {
    const v0 = [-botHalfW, botY, frontBotZ];
    const v1 = [botHalfW, botY, frontBotZ];
    const v2 = [botHalfW, botY, rearBotZ];
    const v3 = [-botHalfW, botY, rearBotZ];
    const v4 = [-topHalfW, topY, frontTopZ];
    const v5 = [topHalfW, topY, frontTopZ];
    const v6 = [topHalfW, topY, rearTopZ];
    const v7 = [-topHalfW, topY, rearTopZ];
    const pos: number[] = [];
    const uv: number[] = [];
    const pushQuad = (a: number[], b: number[], c: number[], d: number[]) => {
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    };
    pushQuad(v4, v5, v6, v7); // roof (+Y)
    pushQuad(v0, v1, v5, v4); // front windshield slope (+Z)
    pushQuad(v2, v3, v7, v6); // rear backlight slope (-Z)
    pushQuad(v1, v2, v6, v5); // right side (+X)
    pushQuad(v3, v0, v4, v7); // left side (-X)
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return trackGeom(g);
  };

  // Cached proud framed Sudanese license plate bracket helper (zero clipping / zero GPU duplication!)
  const plateGeomCache = new Map<string, { frameG: THREE.BoxGeometry; faceG: THREE.PlaneGeometry }>();
  const addFramedLicensePlate = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    rotY: number,
    w: number,
    h: number,
    plateMat: THREE.MeshStandardMaterial
  ) => {
    const key = `${w}_${h}`;
    let cached = plateGeomCache.get(key);
    if (!cached) {
      cached = {
        frameG: trackGeom(new THREE.BoxGeometry(w + 0.036, h + 0.036, 0.026)),
        faceG: trackGeom(new THREE.PlaneGeometry(w, h)),
      };
      plateGeomCache.set(key, cached);
    }
    const pg = new THREE.Group();
    pg.position.set(x, y, z);
    pg.rotation.y = rotY;
    const frame = new THREE.Mesh(cached.frameG, darkMullionMat);
    const face = new THREE.Mesh(cached.faceG, plateMat);
    face.position.z = 0.015;
    pg.add(frame, face);
    parent.add(pg);
    return face;
  };

  // Cached realistic spinning automotive wheel helper (all 31 wheels share just 3 geometry bundles!)
  const wheelGeomCache = new Map<
    string,
    {
      treadG: THREE.CylinderGeometry;
      sideWallG: THREE.TorusGeometry;
      faceG: THREE.CircleGeometry;
      hubG: THREE.CylinderGeometry;
    }
  >();
  const addSculptedWheel = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    radius: number,
    width: number,
    faceMat: THREE.MeshStandardMaterial
  ) => {
    const key = `${radius}_${width}`;
    let wgCache = wheelGeomCache.get(key);
    if (!wgCache) {
      wgCache = {
        treadG: trackGeom(new THREE.CylinderGeometry(radius, radius, width, 16).rotateZ(Math.PI / 2)),
        sideWallG: trackGeom(
          new THREE.TorusGeometry(radius - width * 0.24, width * 0.26, 6, 16).rotateY(Math.PI / 2)
        ),
        faceG: trackGeom(new THREE.CircleGeometry(radius * 0.94, 16)),
        hubG: trackGeom(
          new THREE.CylinderGeometry(radius * 0.19, radius * 0.23, width + 0.036, 10).rotateZ(
            Math.PI / 2
          )
        ),
      };
      wheelGeomCache.set(key, wgCache);
    }
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    const tread = new THREE.Mesh(wgCache.treadG, tireMat);
    tread.castShadow = true;
    const sideWall = new THREE.Mesh(wgCache.sideWallG, tireMat);
    const faceOutR = new THREE.Mesh(wgCache.faceG, faceMat);
    faceOutR.rotation.y = Math.PI / 2;
    faceOutR.position.x = width * 0.506;
    const faceOutL = new THREE.Mesh(wgCache.faceG, faceMat);
    faceOutL.rotation.y = -Math.PI / 2;
    faceOutL.position.x = -width * 0.506;
    const hub = new THREE.Mesh(wgCache.hubG, rimMat);
    wg.add(tread, sideWall, faceOutR, faceOutL, hub);
    parent.add(wg);
    return wg;
  };

  // Soft ground contact shadow decal shared by vehicles
  const vehShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x14100b,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    })
  );

  // Shared MASTER Raksha geometries (sculpted authentic Bajaj RE reused across all liveries!)
  const rShadowG = trackGeom(new THREE.CircleGeometry(1.06, 18));
  const rFrontFenderG = trackGeom(
    new THREE.CylinderGeometry(0.285, 0.285, 0.22, 16, 1, true, Math.PI * 0.04, Math.PI * 0.92)
  );
  const rForkG = trackGeom(new THREE.CylinderGeometry(0.028, 0.028, 0.5, 8));
  const rShockG = trackGeom(new THREE.CylinderGeometry(0.046, 0.046, 0.24, 8));
  const rArchG = trackGeom(new THREE.CylinderGeometry(0.285, 0.285, 0.22, 14, 1, true, 0, Math.PI));
  const rFlapG = trackGeom(new THREE.BoxGeometry(0.2, 0.18, 0.02));
  const rFloorG = trackGeom(new THREE.BoxGeometry(1.1, 0.065, 1.34));
  const rStripeG = trackGeom(new THREE.BoxGeometry(1.26, 0.088, 0.78));
  const rLouverG = trackGeom(new THREE.PlaneGeometry(0.7, 0.3));
  const rMufflerG = trackGeom(new THREE.CylinderGeometry(0.056, 0.056, 0.38, 8));
  const rTailpipeG = trackGeom(new THREE.CylinderGeometry(0.022, 0.024, 0.2, 7));
  const rBackWallG = trackGeom(new THREE.BoxGeometry(1.19, 0.73, 0.14));
  const rRearWinFrameG = trackGeom(new THREE.BoxGeometry(0.68, 0.34, 0.045));
  const rRearWinG = trackGeom(new THREE.PlaneGeometry(0.6, 0.26));
  const rDashG = trackGeom(new THREE.BoxGeometry(0.74, 0.16, 0.18));
  const rDashDialG = trackGeom(new THREE.PlaneGeometry(0.38, 0.13));
  const rSteerColG = trackGeom(new THREE.CylinderGeometry(0.026, 0.032, 0.36, 7));
  const rHBarG = trackGeom(new THREE.CylinderGeometry(0.019, 0.019, 0.6, 7));
  const rGripG = trackGeom(new THREE.CylinderGeometry(0.025, 0.025, 0.125, 7));
  const rDrvSeatG = trackGeom(new THREE.BoxGeometry(0.38, 0.1, 0.38));
  const rDrvBackG = trackGeom(new THREE.BoxGeometry(0.36, 0.26, 0.085));
  const rPaxBenchG = trackGeom(new THREE.BoxGeometry(1.08, 0.125, 0.46));
  const rPaxBackG = trackGeom(new THREE.BoxGeometry(1.08, 0.48, 0.095));
  const rFBumperG = trackGeom(new THREE.CylinderGeometry(0.028, 0.028, 1.12, 8));
  const rRubberBumperG = trackGeom(new THREE.BoxGeometry(1.16, 0.07, 0.06));
  const rBWingG = trackGeom(new THREE.CylinderGeometry(0.024, 0.024, 0.3, 7));
  const rBezelG = trackGeom(new THREE.CylinderGeometry(0.12, 0.134, 0.08, 16));
  const rHeadlightG = trackGeom(new THREE.CylinderGeometry(0.098, 0.098, 0.045, 16));
  const rTurnHousG = trackGeom(new THREE.BoxGeometry(0.125, 0.078, 0.065));
  const rTurnG = trackGeom(new THREE.BoxGeometry(0.098, 0.056, 0.04));
  const rMArmG = trackGeom(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 6));
  const rMirrorG = trackGeom(new THREE.BoxGeometry(0.13, 0.085, 0.032));
  const rWsArcG = trackGeom(new THREE.CylinderGeometry(0.95, 1.0, 0.56, 18, 1, true, -0.58, 1.16));
  const rWsTopG = trackGeom(new THREE.CylinderGeometry(0.96, 0.96, 0.048, 18, 1, true, -0.6, 1.2));
  const rWsBotG = trackGeom(new THREE.CylinderGeometry(1.01, 1.01, 0.07, 18, 1, true, -0.6, 1.2));
  const rVisorG = trackGeom(new THREE.CylinderGeometry(0.97, 0.93, 0.11, 16, 1, true, -0.56, 1.12));
  const rWiperG = trackGeom(new THREE.BoxGeometry(0.024, 0.36, 0.022));
  const rSeamG = trackGeom(new THREE.TorusGeometry(0.59, 0.018, 6, 16, Math.PI));
  const rCurtainRollG = trackGeom(new THREE.CylinderGeometry(0.042, 0.042, 0.92, 8));
  const rPFrontG = trackGeom(new THREE.CylinderGeometry(0.023, 0.023, 0.58, 6));
  const rPMidG = trackGeom(new THREE.CylinderGeometry(0.023, 0.023, 0.86, 6));
  const rGrabG = trackGeom(new THREE.CylinderGeometry(0.016, 0.016, 0.44, 6));
  const rHalfDoorG = trackGeom(new THREE.BoxGeometry(0.046, 0.38, 0.52));
  const rDoorTrimG = trackGeom(new THREE.BoxGeometry(0.056, 0.04, 0.53));
  const rTPodG = trackGeom(new THREE.BoxGeometry(0.22, 0.1, 0.05));
  const rTlG = trackGeom(new THREE.BoxGeometry(0.11, 0.072, 0.026));
  const rTAmbG = trackGeom(new THREE.BoxGeometry(0.058, 0.072, 0.026));
  const rChevronG = trackGeom(new THREE.BoxGeometry(1.06, 0.072, 0.016));
  const rRearBumperG = trackGeom(new THREE.CylinderGeometry(0.025, 0.025, 1.06, 8));

  const buildRaksha = (x: number, z: number, rotY: number, livery = 0, plateIdx = 0) => {
    const r = new THREE.Group();
    r.position.set(x, 0.015, z);
    r.rotation.y = rotY;
    const initLiv =
      rakshaLiveries[((livery % rakshaLiveries.length) + rakshaLiveries.length) % rakshaLiveries.length];
    const accentBodyMat = initLiv.body;
    const canopyMat = initLiv.canopy;
    const accentMeshes: THREE.Mesh[] = [];
    const canopyMeshes: THREE.Mesh[] = [];
    const wheelPivots: THREE.Group[] = [];

    const sh = new THREE.Mesh(rShadowG, vehShadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.scale.set(0.72, 1.24, 1);
    sh.position.set(0, 0.008, -0.02);
    r.add(sh);

    // 3 realistic sculpted Bajaj steel-dish wheels (spinning!)
    for (const [wx, wz] of [
      [0, 0.85],
      [-0.54, -0.64],
      [0.54, -0.64],
    ]) {
      wheelPivots.push(addSculptedWheel(r, wx, 0.22, wz, 0.22, 0.145, wheelRakshaFaceMat));
    }

    const frontFender = new THREE.Mesh(rFrontFenderG, rakshaYellowMat);
    frontFender.rotation.z = Math.PI / 2;
    frontFender.position.set(0, 0.23, 0.85);
    const fork = new THREE.Mesh(rForkG, chromeMat);
    fork.position.set(0, 0.48, 0.74);
    fork.rotation.x = 0.22;
    const shockCoil = new THREE.Mesh(rShockG, darkMullionMat);
    shockCoil.position.set(0.045, 0.36, 0.78);
    shockCoil.rotation.x = 0.22;
    r.add(frontFender, fork, shockCoil);

    for (const sx of [-0.56, 0.56]) {
      const arch = new THREE.Mesh(rArchG, accentBodyMat);
      arch.rotation.z = Math.PI / 2;
      arch.position.set(sx, 0.24, -0.64);
      const flap = new THREE.Mesh(rFlapG, tireMat);
      flap.position.set(sx, 0.15, -0.94);
      const hDoor = new THREE.Mesh(rHalfDoorG, accentBodyMat);
      hDoor.position.set(sx * 0.96, 0.53, -0.14);
      const doorTopTrim = new THREE.Mesh(rDoorTrimG, tireMat);
      doorTopTrim.position.set(sx * 0.96, 0.72, -0.14);
      accentMeshes.push(arch, hDoor);
      r.add(arch, flap, hDoor, doorTopTrim);
    }

    const nose = new THREE.Mesh(rakshaNoseGeom, rakshaYellowMat);
    nose.castShadow = true;
    nose.receiveShadow = true;
    const rearTub = new THREE.Mesh(rakshaRearGeom, accentBodyMat);
    rearTub.castShadow = true;
    rearTub.receiveShadow = true;
    accentMeshes.push(rearTub);
    const floorBoard = new THREE.Mesh(rFloorG, tireMat);
    floorBoard.position.set(0, 0.33, 0.02);
    const stripe = new THREE.Mesh(rStripeG, rakshaYellowMat);
    stripe.position.set(0, 0.69, -0.68);
    // Proud rear engine cooling louvers OUTSIDE rear bevel (-1.145)
    const louverBack = new THREE.Mesh(rLouverG, engineLouverMat);
    louverBack.rotation.y = Math.PI;
    louverBack.position.set(0, 0.53, -1.158);
    const muffler = new THREE.Mesh(rMufflerG, darkMullionMat);
    muffler.rotation.x = Math.PI / 2;
    muffler.position.set(0.32, 0.21, -1.04);
    const tailpipe = new THREE.Mesh(rTailpipeG, chromeMat);
    tailpipe.rotation.x = Math.PI / 2;
    tailpipe.position.set(0.32, 0.2, -1.22);
    r.add(nose, rearTub, floorBoard, stripe, louverBack, muffler, tailpipe);

    const backWall = new THREE.Mesh(rBackWallG, canopyMat);
    backWall.position.set(0, 1.19, -0.96);
    backWall.rotation.x = 0.06;
    canopyMeshes.push(backWall);
    const rearWinFrame = new THREE.Mesh(rRearWinFrameG, tireMat);
    rearWinFrame.position.set(0, 1.24, -1.035);
    const rearWin = new THREE.Mesh(rRearWinG, carGlassMat);
    rearWin.rotation.y = Math.PI;
    rearWin.position.set(0, 1.24, -1.062);
    r.add(backWall, rearWinFrame, rearWin);

    // Cockpit dashboard, gauge dial, chrome handlebars, driver & passenger seats
    const dash = new THREE.Mesh(rDashG, darkMullionMat);
    dash.position.set(0, 0.96, 0.56);
    const dashDial = new THREE.Mesh(rDashDialG, rakshaDashMat);
    dashDial.rotation.y = Math.PI;
    dashDial.position.set(0, 0.96, 0.465);
    const steerCol = new THREE.Mesh(rSteerColG, darkMullionMat);
    steerCol.position.set(0, 0.86, 0.48);
    steerCol.rotation.x = -0.35;
    const hBar = new THREE.Mesh(rHBarG, chromeMat);
    hBar.rotation.z = Math.PI / 2;
    hBar.position.set(0, 1.0, 0.4);
    for (const gx of [-0.26, 0.26]) {
      const grip = new THREE.Mesh(rGripG, tireMat);
      grip.rotation.z = Math.PI / 2;
      grip.position.set(gx, 1.0, 0.4);
      r.add(grip);
    }
    const drvSeat = new THREE.Mesh(rDrvSeatG, rakshaSeatMat);
    drvSeat.position.set(0, 0.62, 0.1);
    const drvBack = new THREE.Mesh(rDrvBackG, rakshaSeatMat);
    drvBack.position.set(0, 0.76, -0.07);
    const paxBench = new THREE.Mesh(rPaxBenchG, rakshaSeatMat);
    paxBench.position.set(0, 0.68, -0.58);
    const paxBack = new THREE.Mesh(rPaxBackG, rakshaSeatMat);
    paxBack.position.set(0, 0.94, -0.84);
    r.add(dash, dashDial, steerCol, hBar, drvSeat, drvBack, paxBench, paxBack);

    // Classic Sudanese wrap-around rubber + chrome front bumper guard (proud at z = 1.24!)
    const fRubber = new THREE.Mesh(rRubberBumperG, tireMat);
    fRubber.position.set(0, 0.42, 1.2);
    const fBumper = new THREE.Mesh(rFBumperG, chromeMat);
    fBumper.rotation.z = Math.PI / 2;
    fBumper.position.set(0, 0.43, 1.245);
    for (const sx of [-0.55, 0.55]) {
      const bWing = new THREE.Mesh(rBWingG, chromeMat);
      bWing.rotation.x = Math.PI / 2;
      bWing.position.set(sx, 0.43, 1.1);
      r.add(bWing);
    }
    const bezel = new THREE.Mesh(rBezelG, chromeMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(0, 0.76, 1.185);
    const headlight = new THREE.Mesh(rHeadlightG, headlightMat);
    headlight.rotation.x = Math.PI / 2;
    headlight.position.set(0, 0.76, 1.215);
    for (const sx of [-0.4, 0.4]) {
      const turnHousing = new THREE.Mesh(rTurnHousG, darkMullionMat);
      turnHousing.position.set(sx, 0.76, 1.14);
      const turn = new THREE.Mesh(rTurnG, amberMat);
      turn.position.set(sx, 0.76, 1.17);
      const mArm = new THREE.Mesh(rMArmG, chromeMat);
      mArm.rotation.z = Math.PI / 2;
      mArm.position.set(sx * 1.54, 1.23, 0.62);
      const mirror = new THREE.Mesh(rMirrorG, darkMullionMat);
      mirror.position.set(sx * 1.82, 1.23, 0.62);
      r.add(turnHousing, turn, mArm, mirror);
    }

    const wsGlass = new THREE.Mesh(rWsArcG, carGlassMat);
    wsGlass.position.set(0, 1.29, -0.14);
    wsGlass.rotation.x = -0.14;
    const wsBorderTop = new THREE.Mesh(rWsTopG, rakshaYellowMat);
    wsBorderTop.position.set(0, 1.56, -0.18);
    const wsBorderBot = new THREE.Mesh(rWsBotG, tireMat);
    wsBorderBot.position.set(0, 1.02, -0.11);
    const visor = new THREE.Mesh(rVisorG, accentBodyMat);
    visor.position.set(0, 1.62, -0.16);
    visor.rotation.x = 0.25;
    accentMeshes.push(visor);
    const wiper = new THREE.Mesh(rWiperG, tireMat);
    wiper.position.set(0.09, 1.24, 0.845);
    wiper.rotation.set(-0.14, 0, -0.34);
    r.add(fRubber, fBumper, bezel, headlight, wsGlass, wsBorderTop, wsBorderBot, visor, wiper);

    // Double-curved rexine canopy + arched metal ribs + rolled-up side rain curtains (`ستارة ملفوفة`)
    const canopy = new THREE.Mesh(rakshaLoftedCanopyGeom, canopyMat);
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    canopyMeshes.push(canopy);
    for (const ribZ of [-0.64, -0.14, 0.34]) {
      const seam = new THREE.Mesh(rSeamG, ironGateMat);
      seam.scale.set(1.02, 0.36, 1);
      seam.position.set(0, 1.545, ribZ);
      r.add(seam);
    }
    for (const sx of [-0.57, 0.57]) {
      const pFront = new THREE.Mesh(rPFrontG, chromeMat);
      pFront.position.set(sx, 1.26, 0.56);
      pFront.rotation.x = -0.18;
      const pMid = new THREE.Mesh(rPMidG, chromeMat);
      pMid.position.set(sx, 1.06, -0.34);
      const grab = new THREE.Mesh(rGrabG, chromeMat);
      grab.position.set(sx * 0.96, 0.72, -0.18);
      grab.rotation.x = 0.52;
      const curtainRoll = new THREE.Mesh(rCurtainRollG, tireMat);
      curtainRoll.rotation.x = Math.PI / 2;
      curtainRoll.position.set(sx * 1.02, 1.43, -0.18);
      r.add(pFront, pMid, grab, curtainRoll);
    }

    // Completely PROUD rear fascia OUTSIDE rear bevel (-1.145)!
    for (const tx of [-0.42, 0.42]) {
      const tPod = new THREE.Mesh(rTPodG, darkMullionMat);
      tPod.position.set(tx, 0.69, -1.168);
      const tl = new THREE.Mesh(rTlG, taillightMat);
      tl.position.set(tx - Math.sign(tx) * 0.032, 0.69, -1.192);
      const tAmb = new THREE.Mesh(rTAmbG, amberMat);
      tAmb.position.set(tx + Math.sign(tx) * 0.056, 0.69, -1.192);
      r.add(tPod, tl, tAmb);
    }
    const chevronStrip = new THREE.Mesh(rChevronG, chevronTapeMat);
    chevronStrip.position.set(0, 0.4, -1.165);
    const rearBumper = new THREE.Mesh(rRearBumperG, chromeMat);
    rearBumper.rotation.z = Math.PI / 2;
    rearBumper.position.set(0, 0.29, -1.21);

    // PROUD framed Sudanese yellow Raksha license plates (`السودان | خ 3`) — FRONT & BACK!
    const initPlateMat = plateRakshaMats[plateIdx % plateRakshaMats.length];
    const rearPlateFace = addFramedLicensePlate(r, 0, 0.71, -1.178, Math.PI, 0.48, 0.195, initPlateMat);
    const frontPlateFace = addFramedLicensePlate(r, 0, 0.56, 1.236, 0, 0.44, 0.18, initPlateMat);

    r.rotation.order = 'YXZ';
    r.add(canopy, chevronStrip, rearBumper);
    const setLivery = (nextIdx: number) => {
      const liv =
        rakshaLiveries[((nextIdx % rakshaLiveries.length) + rakshaLiveries.length) % rakshaLiveries.length];
      for (const m of accentMeshes) m.material = liv.body;
      for (const m of canopyMeshes) m.material = liv.canopy;
      const nextPlate = plateRakshaMats[nextIdx % plateRakshaMats.length];
      rearPlateFace.material = nextPlate;
      frontPlateFace.material = nextPlate;
    };
    return { group: r, setLivery, wheelPivots };
  };

  // Living Sudanese Raksha Queue (spaced casually, left side riding gently onto the interlock curb, noses angled out toward the street!)
  const rakshaQueueSeeds: Array<{
    z: number;
    livery: number;
    stopX: number;
    yaw: number;
    gap: number;
    speed: number;
  }> = [
    { z: 22.1, livery: 0, stopX: 29.34, yaw: 0.28, gap: 3.65, speed: 3.05 }, // Emerald (south corner, nose angled out)
    { z: 18.4, livery: 1, stopX: 29.46, yaw: 0.21, gap: 3.85, speed: 2.8 }, // Navy
    { z: 11.8, livery: 4, stopX: 29.36, yaw: 0.31, gap: 3.55, speed: 3.25 }, // Teal (north of entrance gap!)
    { z: 8.0, livery: 5, stopX: 29.52, yaw: 0.16, gap: 3.9, speed: 2.9 }, // Rust/Ochre
  ];
  const rakshaQueue = rakshaQueueSeeds.map((seed, idx) => {
    const built = buildRaksha(seed.stopX, seed.z, seed.yaw, seed.livery, idx);
    root.add(built.group);
    return {
      mesh: built.group,
      setLivery: built.setLivery,
      wheelPivots: built.wheelPivots,
      liveryIdx: seed.livery,
      stopX: seed.stopX,
      yawJitter: seed.yaw,
      targetGap: seed.gap,
      cruiseSpeed: seed.speed,
      reactDelay: 0,
    };
  });
  const cruisingRakshaNorthBuilt = buildRaksha(6, -2.65, -Math.PI / 2, 2, 3);
  const cruisingRakshaNorth = cruisingRakshaNorthBuilt.group;
  root.add(cruisingRakshaNorth);

  // =========================================================================
  // AUTHENTIC SUDANESE TOYOTA HILUX DOUBLE-CAB (`بوكسي هايلوكس`) — MULTI-PART
  // Tumblehome cabin, real HOLLOW cargo bed, bull-bar, TOYOTA tailgate, proud plates!
  // =========================================================================
  const hiluxCabBaseGeom = buildTaperedCabinGeom(1.22, -0.34, 0.78, -0.28, 0.96, 1.58, 0.86, 0.71);
  const hiluxLowerShape = new THREE.Shape();
  hiluxLowerShape.moveTo(-0.36, 0.40);
  hiluxLowerShape.lineTo(2.14, 0.40);
  hiluxLowerShape.quadraticCurveTo(2.26, 0.56, 2.22, 0.92);
  hiluxLowerShape.lineTo(1.26, 0.99); // sculpted flat hood
  hiluxLowerShape.lineTo(-0.36, 0.99);
  hiluxLowerShape.closePath();
  const hiluxFrontHullGeom = buildProfileGeom(hiluxLowerShape, 1.72, 0.045);

  const buildHiluxPickup = (
    cx: number,
    cz: number,
    rotY: number,
    bodyMat: THREE.Material,
    tailgateMat: THREE.Material,
    plateMat: THREE.MeshStandardMaterial = plateCarMat,
    hasBullBar = false
  ) => {
    const h = new THREE.Group();
    h.position.set(cx, 0.02, cz);
    h.rotation.y = rotY;
    const wheelPivots: THREE.Group[] = [];

    const sh = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(2.14, 4.78)), vehShadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(0, 0.008, 0.04);
    h.add(sh);

    // 4 lifted rugged Hilux 6-lug wheels + dark recessed wheel wells & flared arches!
    const archG = trackGeom(new THREE.CylinderGeometry(0.425, 0.425, 0.30, 14, 1, true, 0, Math.PI));
    archG.rotateZ(Math.PI / 2);
    const wellG = trackGeom(new THREE.CylinderGeometry(0.40, 0.40, 0.28, 12, 1, true, 0, Math.PI));
    wellG.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [
      [-0.86, 1.36],
      [0.86, 1.36],
      [-0.86, -1.28],
      [0.86, -1.28],
    ]) {
      wheelPivots.push(addSculptedWheel(h, wx, 0.35, wz, 0.35, 0.23, wheelHiluxFaceMat));
      const well = new THREE.Mesh(wellG, tireMat);
      well.position.set(wx * 0.94, 0.38, wz);
      const flare = new THREE.Mesh(archG, bedLinerMat);
      flare.position.set(wx, 0.39, wz);
      const mudflap = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.24, 0.26, 0.025)), tireMat);
      mudflap.position.set(wx, 0.24, wz - 0.39);
      h.add(well, flare, mudflap);
    }

    // Front hull + hood power bulge
    const frontHull = new THREE.Mesh(hiluxFrontHullGeom, bodyMat);
    frontHull.castShadow = true;
    frontHull.receiveShadow = true;
    const hoodBulge = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.88, 0.045, 0.86)), bodyMat);
    hoodBulge.position.set(0, 1.01, 1.66);
    hoodBulge.rotation.x = 0.06;
    h.add(frontHull, hoodBulge);

    // Tapered double-cab greenhouse (REAL tumblehome!)
    const cab = new THREE.Mesh(hiluxCabBaseGeom, bodyMat);
    cab.castShadow = true;
    cab.receiveShadow = true;
    h.add(cab);

    // PHYSICAL HOLLOW OPEN CARGO BED (`صندوق خلفي مفتوح حقيقي`)!
    const bedFloor = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.64, 0.08, 1.80)), bedLinerMat);
    bedFloor.position.set(0, 0.52, -1.28);
    const bedFrontWall = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.74, 0.52, 0.12)), bodyMat);
    bedFrontWall.position.set(0, 0.75, -0.40);
    for (const sx of [-1, 1]) {
      const sideWall = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.14, 0.56, 1.86)), bodyMat);
      sideWall.position.set(sx * 0.84, 0.73, -1.28);
      sideWall.castShadow = true;
      sideWall.receiveShadow = true;
      const innerLiner = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.03, 0.46, 1.76)), bedLinerMat);
      innerLiner.position.set(sx * 0.76, 0.72, -1.28);
      const railCap = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.16, 0.04, 1.88)), bedLinerMat);
      railCap.position.set(sx * 0.84, 1.02, -1.28);
      // Black side running board step under double-cab doors
      const step = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.16, 0.055, 1.68)), bedLinerMat);
      step.position.set(sx * 0.92, 0.36, 0.18);
      h.add(sideWall, innerLiner, railCap, step);
    }
    // Tailgate with iconic stamped `TOYOTA` / `HILUX` texture facing REAR (-Z)
    const tailgate = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.74, 0.54, 0.10)), bodyMat);
    tailgate.position.set(0, 0.73, -2.18);
    tailgate.castShadow = true;
    const tailgateCap = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.76, 0.045, 0.12)), bedLinerMat);
    tailgateCap.position.set(0, 1.01, -2.18);
    const tailgateFace = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.66, 0.48)), tailgateMat);
    tailgateFace.rotation.y = Math.PI;
    tailgateFace.position.set(0, 0.73, -2.238);
    h.add(bedFloor, bedFrontWall, tailgate, tailgateCap, tailgateFace);

    // Classic Sudanese tubular double-loop bed rollbar (`دعامية صندوق`)
    const rbMat = hasBullBar ? chromeMat : bedLinerMat;
    const rbTop = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.52, 0.065, 0.065)), rbMat);
    rbTop.position.set(0, 1.54, -0.45);
    for (const sx of [-0.72, 0.72]) {
      const rbPost = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.036, 0.036, 0.56, 8)), rbMat);
      rbPost.position.set(sx, 1.26, -0.45);
      const rbDiag = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.032, 0.032, 0.96, 8)), rbMat);
      rbDiag.position.set(sx, 1.24, -0.84);
      rbDiag.rotation.x = 0.98;
      h.add(rbPost, rbDiag);
    }
    h.add(rbTop);

    // Sculpted raked windshield + dual wipers (aligned precisely to front cab slope!)
    const fWinAngle = Math.atan2(1.22 - 0.78, 1.58 - 0.96);
    const fWinLen = Math.hypot(1.22 - 0.78, 1.58 - 0.96) * 0.88;
    const fWin = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.42, fWinLen)), carGlassMat);
    fWin.position.set(0, 1.28, 1.015);
    fWin.rotation.x = -fWinAngle;
    for (const wx of [-0.28, 0.24]) {
      const wiper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.024, 0.42, 0.02)), tireMat);
      wiper.position.set(wx, 1.09, 1.175);
      wiper.rotation.set(-fWinAngle, 0, -0.42);
      h.add(wiper);
    }
    // Rear cab window + protective horizontal guard bars
    const rWin = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.36, 0.42)), carGlassMat);
    rWin.rotation.y = Math.PI;
    rWin.position.set(0, 1.30, -0.328);
    for (const gy of [1.22, 1.38]) {
      const gBar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.36, 0.024, 0.024)), darkMullionMat);
      gBar.position.set(0, gy, -0.36);
      h.add(gBar);
    }

    // Tilted side windows (exact tumblehome tilt!), B-pillar, door handles & side mirrors
    const sideTilt = Math.atan2(0.86 - 0.71, 1.58 - 0.96);
    for (const sx of [-1, 1]) {
      const sWin = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.06, 0.46)), carGlassMat);
      sWin.rotation.order = 'YXZ';
      sWin.rotation.y = sx * (Math.PI / 2);
      sWin.rotation.x = -sideTilt;
      sWin.position.set(sx * 0.792, 1.27, 0.26);
      const bPillar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.024, 0.48, 0.095)), darkMullionMat);
      bPillar.rotation.z = sx * sideTilt;
      bPillar.position.set(sx * 0.796, 1.27, 0.25);
      const mirror = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.16, 0.14, 0.10)), bodyMat);
      mirror.position.set(sx * 0.97, 1.09, 0.78);
      const mStalk = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 0.05, 0.05)), darkMullionMat);
      mStalk.position.set(sx * 0.87, 1.07, 0.78);
      // Chrome exterior door handles (front & rear doors!)
      for (const hz of [0.36, -0.14]) {
        const handle = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.032, 0.042, 0.14)), chromeMat);
        handle.position.set(sx * 0.905, 0.9, hz);
        h.add(handle);
      }
      // Swept-back projector headlights + amber corner markers
      const hl = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.32, 0.17, 0.075)), headlightMat);
      hl.position.set(sx * 0.62, 0.77, 2.24);
      const hlAmb = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.09, 0.16, 0.08)), amberMat);
      hlAmb.position.set(sx * 0.81, 0.77, 2.21);
      // Fog light bezel in bumper
      const fog = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10).rotateX(Math.PI / 2)), headlightMat);
      fog.position.set(sx * 0.64, 0.49, 2.385);
      // Vertical multi-lens rear taillights (red / amber / reverse)
      const tlPod = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.17, 0.36, 0.065)), darkMullionMat);
      tlPod.position.set(sx * 0.80, 0.75, -2.215);
      const tlRed = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.13, 0.18, 0.03)), taillightMat);
      tlRed.position.set(sx * 0.80, 0.83, -2.242);
      const tlAmb = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.13, 0.07, 0.03)), amberMat);
      tlAmb.position.set(sx * 0.80, 0.70, -2.242);
      const tlRev = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.13, 0.06, 0.03)), reverseLightMat);
      tlRev.position.set(sx * 0.80, 0.62, -2.242);
      h.add(sWin, bPillar, mirror, mStalk, hl, hlAmb, fog, tlPod, tlRed, tlAmb, tlRev);
    }

    // Sculpted bumpers, multi-slat Toyota grille, rear exhaust & roof antenna
    const fBumper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.88, 0.24, 0.22)), bodyMat);
    fBumper.position.set(0, 0.49, 2.28);
    const fIntake = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.02, 0.12, 0.05)), darkMullionMat);
    fIntake.position.set(0, 0.43, 2.375);
    const grille = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.92, 0.24)), pickupGrilleMat);
    grille.position.set(0, 0.77, 2.275);
    const rBumper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.88, 0.2, 0.19)), chromeMat);
    rBumper.position.set(0, 0.46, -2.26);
    const rStepPad = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.86, 0.03, 0.18)), tireMat);
    rStepPad.position.set(0, 0.565, -2.27);
    const exhaust = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.036, 0.036, 0.28, 8).rotateX(Math.PI / 2)), chromeMat);
    exhaust.position.set(0.58, 0.3, -2.26);
    const antenna = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.006, 0.009, 0.38, 5)), darkMullionMat);
    antenna.position.set(-0.56, 1.76, 0.62);
    h.add(fBumper, fIntake, grille, rBumper, rStepPad, exhaust, antenna);

    // Classic Khartoum tubular steel front bull-bar (`صدام أمامي`)
    if (hasBullBar) {
      const bbTop = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.18, 0.06, 0.06)), darkMullionMat);
      bbTop.position.set(0, 0.88, 2.45);
      const bbMid = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.22, 0.055, 0.055)), darkMullionMat);
      bbMid.position.set(0, 0.62, 2.46);
      for (const sx of [-0.52, 0.52]) {
        const bbPost = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.06, 0.5, 0.06)), darkMullionMat);
        bbPost.position.set(sx, 0.65, 2.45);
        h.add(bbPost);
      }
      h.add(bbTop, bbMid);
    }

    // PROUD FRAMED SUDANESE LICENSE PLATES (`السودان | خ 4` / `خ 2`) — FRONT & BACK!
    addFramedLicensePlate(h, 0, 0.53, 2.408, 0, 0.60, 0.23, plateMat);
    addFramedLicensePlate(h, 0, 0.47, -2.374, Math.PI, 0.60, 0.23, plateMat);

    return { group: h, wheelPivots };
  };

  // =========================================================================
  // AUTHENTIC SUDANESE TOYOTA COROLLA SEDAN (`تويوتا كرولا`) — MULTI-PART
  // Tumblehome 3-box greenhouse, wrap-around lamps, multi-slat grille, proud plates!
  // =========================================================================
  const sedanCabGeom = buildTaperedCabinGeom(1.04, -1.32, 0.44, -0.68, 0.78, 1.32, 0.79, 0.63);
  const sedanLowerShape = new THREE.Shape();
  sedanLowerShape.moveTo(-1.86, 0.28);
  sedanLowerShape.lineTo(1.86, 0.28);
  sedanLowerShape.quadraticCurveTo(1.96, 0.44, 1.92, 0.71);
  sedanLowerShape.lineTo(1.02, 0.80);
  sedanLowerShape.lineTo(-1.32, 0.80);
  sedanLowerShape.lineTo(-1.84, 0.76);
  sedanLowerShape.quadraticCurveTo(-1.94, 0.52, -1.86, 0.28);
  const sedanLowerGeom = buildProfileGeom(sedanLowerShape, 1.62, 0.045);

  const buildSedan = (
    cx: number,
    cz: number,
    rotY: number,
    bodyMat: THREE.Material,
    plateMat: THREE.MeshStandardMaterial = plateCarMat
  ) => {
    const c = new THREE.Group();
    c.position.set(cx, 0.02, cz);
    c.rotation.y = rotY;
    const wheelPivots: THREE.Group[] = [];

    const sh = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.98, 4.18)), vehShadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(0, 0.008, 0);
    c.add(sh);

    const archG = trackGeom(new THREE.CylinderGeometry(0.35, 0.35, 0.22, 14, 1, true, 0, Math.PI));
    archG.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [
      [-0.80, 1.18],
      [0.80, 1.18],
      [-0.80, -1.16],
      [0.80, -1.16],
    ]) {
      wheelPivots.push(addSculptedWheel(c, wx, 0.29, wz, 0.29, 0.19, wheelCorollaFaceMat));
      const well = new THREE.Mesh(archG, tireMat);
      well.position.set(wx * 0.94, 0.31, wz);
      c.add(well);
    }

    const lowerBody = new THREE.Mesh(sedanLowerGeom, bodyMat);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    const cabin = new THREE.Mesh(sedanCabGeom, bodyMat);
    cabin.castShadow = true;
    cabin.receiveShadow = true;
    c.add(lowerBody, cabin);

    // Exact-angle raked front windshield + rear backlight glass + dual wipers
    const fAngle = Math.atan2(1.04 - 0.44, 1.32 - 0.78);
    const fLen = Math.hypot(1.04 - 0.44, 1.32 - 0.78) * 0.88;
    const fWin = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.26, fLen)), carGlassMat);
    fWin.position.set(0, 1.055, 0.752);
    fWin.rotation.x = -fAngle;
    for (const wx of [-0.24, 0.22]) {
      const wiper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.022, 0.36, 0.018)), tireMat);
      wiper.position.set(wx, 0.9, 0.94);
      wiper.rotation.set(-fAngle, 0, -0.45);
      c.add(wiper);
    }
    const rAngle = Math.atan2(1.32 - 0.68, 1.32 - 0.78);
    const rLen = Math.hypot(1.32 - 0.68, 1.32 - 0.78) * 0.88;
    const rWin = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.24, rLen)), carGlassMat);
    rWin.rotation.order = 'YXZ';
    rWin.rotation.y = Math.PI;
    rWin.rotation.x = -rAngle;
    rWin.position.set(0, 1.055, -1.015);
    c.add(fWin, rWin);

    // Exact tumblehome side windows + chrome beltline strip + door handles + mirrors
    const sideTilt = Math.atan2(0.79 - 0.63, 1.32 - 0.78);
    for (const sx of [-1, 1]) {
      const sWin = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.38, 0.40)), carGlassMat);
      sWin.rotation.order = 'YXZ';
      sWin.rotation.y = sx * (Math.PI / 2);
      sWin.rotation.x = -sideTilt;
      sWin.position.set(sx * 0.722, 1.045, -0.14);
      const bPillar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.024, 0.42, 0.085)), darkMullionMat);
      bPillar.rotation.z = sx * sideTilt;
      bPillar.position.set(sx * 0.726, 1.045, -0.14);
      const mirror = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.14, 0.09, 0.09)), bodyMat);
      mirror.position.set(sx * 0.89, 0.87, 0.54);
      for (const hz of [0.18, -0.46]) {
        const handle = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.028, 0.036, 0.13)), bodyMat);
        handle.position.set(sx * 0.855, 0.71, hz);
        c.add(handle);
      }
      // Subtle dark door protection molding strip
      const rub = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.02, 0.036, 1.56)), darkMullionMat);
      rub.position.set(sx * 0.855, 0.48, -0.02);
      // Swept-back Corolla headlights + amber corners
      const hl = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.32, 0.13, 0.075)), headlightMat);
      hl.position.set(sx * 0.56, 0.60, 1.96);
      const hlAmb = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.09, 0.12, 0.075)), amberMat);
      hlAmb.position.set(sx * 0.74, 0.60, 1.93);
      // Fog lights in bumper
      const fog = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 10).rotateX(Math.PI / 2)), headlightMat);
      fog.position.set(sx * 0.56, 0.39, 2.045);
      // Wrap-around taillights (red + clear reverse inset)
      const tl = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.36, 0.135, 0.07)), taillightMat);
      tl.position.set(sx * 0.54, 0.63, -1.945);
      const tlRev = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.14, 0.06, 0.074)), reverseLightMat);
      tlRev.position.set(sx * 0.44, 0.60, -1.948);
      c.add(sWin, bPillar, mirror, rub, hl, hlAmb, fog, tl, tlRev);
    }

    // Separate protruding sculpted front & rear bumpers, twin-bar grille, chrome trunk bar, exhaust & shark-fin antenna
    const fBumper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.74, 0.22, 0.18)), bodyMat);
    fBumper.position.set(0, 0.39, 1.97);
    const fIntake = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.92, 0.09, 0.05)), darkMullionMat);
    fIntake.position.set(0, 0.34, 2.045);
    const grille = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.76, 0.17)), sedanGrilleMat);
    grille.position.set(0, 0.58, 1.98);
    const rBumper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.74, 0.22, 0.16)), bodyMat);
    rBumper.position.set(0, 0.39, -1.94);
    const trunkChrome = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.72, 0.032, 0.04)), chromeMat);
    trunkChrome.position.set(0, 0.67, -1.96);
    const exhaust = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.032, 0.032, 0.22, 8).rotateX(Math.PI / 2)), chromeMat);
    exhaust.position.set(0.48, 0.25, -1.96);
    const sharkFin = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.04, 0.08, 0.16)), bodyMat);
    sharkFin.position.set(0, 1.35, -0.56);
    c.add(fBumper, fIntake, grille, rBumper, trunkChrome, exhaust, sharkFin);

    // PROUD FRAMED SUDANESE LICENSE PLATES (`السودان | خ 4`) — FRONT & BACK!
    addFramedLicensePlate(c, 0, 0.42, 2.078, 0, 0.58, 0.22, plateMat);
    addFramedLicensePlate(c, 0, 0.54, -2.018, Math.PI, 0.58, 0.22, plateMat);

    return { group: c, wheelPivots };
  };

  // Small, lightweight fleet of real moving Sudanese cars (ZERO permanently parked dead cars!)
  const hiluxEastBuilt = buildHiluxPickup(32.55, 22.0, Math.PI, carWhiteMat, hiluxTailWhiteMat, plateCarMat, false);
  const corollaEastBuilt = buildSedan(32.55, -8.0, Math.PI, carBeigeMat, plateCarMat2);
  const hiluxSouthBuilt = buildHiluxPickup(-2.0, 26.55, Math.PI / 2, carSilverMat, hiluxTailSilverMat, plateAmbMat, true);
  const corollaNorthBuilt = buildSedan(18.0, -0.88, Math.PI / 2, carMaroonMat, plateCarMat3);
  const hiluxEast = hiluxEastBuilt.group;
  const corollaEast = corollaEastBuilt.group;
  const hiluxSouth = hiluxSouthBuilt.group;
  const corollaNorth = corollaNorthBuilt.group;
  root.add(hiluxEast, corollaEast, hiluxSouth, corollaNorth);

  // =========================================================================
  // 9. STREETLAMPS & CONCRETE UTILITY POLES (AUTHENTIC KHARTOUM STREETSCAPE)
  // =========================================================================
  const addStreetLamp = (lx: number, lz: number, rotY = 0) => {
    const lg = new THREE.Group();
    lg.position.set(lx, 0.04, lz);
    lg.rotation.y = rotY;
    const base = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.1, 0.15, 0.32, 8)),
      ironGateMat
    );
    base.position.y = 0.16;
    const pole = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.05, 0.07, 4.05, 8)),
      ironGateMat
    );
    pole.position.y = 2.18;
    pole.castShadow = true;
    const arm = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.76, 0.065, 0.065)), ironGateMat);
    arm.position.set(0.38, 4.15, 0);
    const hood = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.34, 0.085, 0.18)), darkMullionMat);
    hood.position.set(0.68, 4.11, 0);
    const bulb = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.26, 0.055, 0.13)),
      streetLampGlowMat
    );
    bulb.position.set(0.68, 4.06, 0);
    lg.add(base, pole, arm, hood, bulb);
    root.add(lg);
  };
  addStreetLamp(28.75, 4.6, 0);
  addStreetLamp(28.75, 22.8, 0);
  addStreetLamp(34.15, 11.8, Math.PI);
  addStreetLamp(11.5, 0.25, Math.PI / 2);
  addStreetLamp(21.4, -4.15, -Math.PI / 2);

  // Iconic Sudanese precast tapered rectangular concrete utility poles (`عمود كهرباء خرساني سوداني`) + 4 vertically stacked wires (`4 أسلاك تحت بعض`)!
  const wireMat = trackMat(makeMat({ color: 0x1b1d20, roughness: 0.68, metalness: 0.28 }));
  const insulatorMat = trackMat(makeMat({ color: 0xede6da, roughness: 0.28, metalness: 0.06 }));
  const poleSlotMat = trackMat(makeMat({ color: 0x4b4742, roughness: 0.95, metalness: 0.0 }));
  const poleH = 5.95;
  // Shared tapered concrete pole geometry (wide sturdy base tapering cleanly upward like real Khartoum precast poles)
  const concretePoleGeom = trackGeom(new THREE.BoxGeometry(0.22, poleH, 0.14));
  {
    const pos = concretePoleGeom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i);
      const t = (py + poleH * 0.5) / poleH; // 0 bottom -> 1 top
      const sx = THREE.MathUtils.lerp(1.0, 0.58, t);
      const sz = THREE.MathUtils.lerp(1.0, 0.72, t);
      pos.setX(i, pos.getX(i) * sx);
      pos.setZ(i, pos.getZ(i) * sz);
    }
    pos.needsUpdate = true;
    concretePoleGeom.computeVertexNormals();
  }
  const poleCollarGeom = trackGeom(new THREE.BoxGeometry(0.32, 0.34, 0.26));
  const poleSlotGeom = trackGeom(new THREE.BoxGeometry(0.055, 0.36, 0.145));
  const insRackGeom = trackGeom(new THREE.BoxGeometry(0.045, 1.38, 0.055));
  const insBracketGeom = trackGeom(new THREE.BoxGeometry(0.14, 0.036, 0.045));
  const insSpoolGeom = trackGeom(new THREE.CylinderGeometry(0.038, 0.042, 0.075, 8));
  const WIRE_HEIGHTS = [5.58, 5.2, 4.82, 4.44]; // 4 horizontal wires stacked cleanly beneath each other!
  const INS_OFFSET = 0.18;

  const poleCoords: Array<[number, number, number]> = [
    // East street line extending continuously past both north & south map edges (0..6)
    [34.35, -28.0, Math.PI],
    [34.35, -16.0, Math.PI],
    [34.35, -3.5, Math.PI],
    [34.35, 9.2, Math.PI],
    [34.35, 22.0, Math.PI],
    [34.35, 34.8, Math.PI],
    [34.35, 47.0, Math.PI],
    // North street line extending continuously west -> corner -> east off-screen (7..12)
    [-26.0, -4.25, -Math.PI / 2],
    [-15.0, -4.25, -Math.PI / 2],
    [-4.8, -4.25, -Math.PI / 2],
    [9.8, -4.25, -Math.PI / 2],
    [24.2, -4.25, -Math.PI / 2],
    [46.5, -4.25, -Math.PI / 2],
  ];
  const poleWireAnchors: Array<{ x: number; z: number }> = [];
  for (const [ux, uz, rotY] of poleCoords) {
    const pg = new THREE.Group();
    pg.position.set(ux, 0, uz);
    pg.rotation.y = rotY;

    const collar = new THREE.Mesh(poleCollarGeom, curbConcreteMat);
    collar.position.y = 0.17;
    collar.receiveShadow = true;
    const pole = new THREE.Mesh(concretePoleGeom, utilityConcreteMat);
    pole.position.y = poleH * 0.5;
    pole.castShadow = true;
    pole.receiveShadow = true;
    pg.add(collar, pole);

    // Signature recessed precast lightening slots running up the concrete pole face!
    for (let si = 0; si < 5; si++) {
      const sy = 1.15 + si * 0.72;
      const slot = new THREE.Mesh(poleSlotGeom, poleSlotMat);
      slot.position.y = sy;
      slot.scale.set(THREE.MathUtils.lerp(1.0, 0.65, sy / poleH), 1, THREE.MathUtils.lerp(1.0, 0.75, sy / poleH));
      pg.add(slot);
    }

    // Galvanized steel D-iron vertical rack bolted to the road-facing side
    const rack = new THREE.Mesh(insRackGeom, galvSteelMat);
    rack.position.set(0.11, 5.01, 0);
    pg.add(rack);

    // 4 ceramic spool insulators stacked vertically under each other (`4 عوازل تحت بعض`)
    for (const wy of WIRE_HEIGHTS) {
      const br = new THREE.Mesh(insBracketGeom, galvSteelMat);
      br.position.set(0.14, wy, 0);
      const sp = new THREE.Mesh(insSpoolGeom, insulatorMat);
      sp.position.set(INS_OFFSET, wy, 0);
      pg.add(br, sp);
    }

    // Record exact world-space insulator tip for clean wire connections
    poleWireAnchors.push({
      x: ux + Math.cos(rotY) * INS_OFFSET,
      z: uz - Math.sin(rotY) * INS_OFFSET,
    });
    distantDetailsGroup.add(pg);
  }

  const addPowerWireSpan = (idxA: number, idxB: number, sagBase = 0.44) => {
    const pA = poleWireAnchors[idxA];
    const pB = poleWireAnchors[idxB];
    WIRE_HEIGHTS.forEach((wy, wi) => {
      const a = new THREE.Vector3(pA.x, wy, pA.z);
      const b = new THREE.Vector3(pB.x, wy, pB.z);
      const mid = a.clone().lerp(b, 0.5);
      mid.y -= sagBase + wi * 0.024;
      const curve = new THREE.CatmullRomCurve3([a, mid, b]);
      const wire = new THREE.Mesh(trackGeom(new THREE.TubeGeometry(curve, 10, 0.013, 4, false)), wireMat);
      distantDetailsGroup.add(wire);
    });
  };
  // Continuous East road 4-wire vertical bundle
  addPowerWireSpan(0, 1, 0.42);
  addPowerWireSpan(1, 2, 0.44);
  addPowerWireSpan(2, 3, 0.42);
  addPowerWireSpan(3, 4, 0.45);
  addPowerWireSpan(4, 5, 0.44);
  addPowerWireSpan(5, 6, 0.42);
  // Continuous North road 4-wire vertical bundle spanning past both map borders!
  addPowerWireSpan(7, 8, 0.42);
  addPowerWireSpan(8, 9, 0.44);
  addPowerWireSpan(9, 10, 0.48);
  addPowerWireSpan(10, 11, 0.46);
  addPowerWireSpan(11, 2, 0.36);
  addPowerWireSpan(2, 12, 0.44);

  // Subtle lived-in corner grocery seating (plastic stools & low table right outside `بقالة الحي`)
  const stoolMat = trackMat(makeMat({ color: 0x0f5699, roughness: 0.55 }));
  const teaTableMat = trackMat(makeMat({ color: 0x9c6e44, roughness: 0.82 }));
  const teaTable = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.86, 0.06, 0.54)), teaTableMat);
  teaTable.position.set(10.8, 0.54, -4.55);
  teaTable.castShadow = true;
  const teaLeg = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.1, 0.52, 0.4)), ironGateMat);
  teaLeg.position.set(10.8, 0.26, -4.55);
  distantDetailsGroup.add(teaTable, teaLeg);
  for (const sx of [10.18, 11.42]) {
    const stool = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.32, 0.38, 0.32)), stoolMat);
    stool.position.set(sx, 0.19, -4.55);
    stool.castShadow = true;
    distantDetailsGroup.add(stool);
  }

  // =========================================================================
  // 10. REALISTIC STATIC SUDANESE NEEM TREES (نيم) & USHAR SHRUBS (عُشر)
  // =========================================================================
  // Volumetric Khartoum Neem trees with furrowed grey-brown bark, low chamfered square concrete
  // sidewalk planters, dome-blended normal leaf boughs, dark interior shadow clusters & 3 archetypes!
  const neemPlanterFrameG = trackGeom(new THREE.BoxGeometry(1.22, 0.14, 1.22));
  const neemPlanterSoilG = trackGeom(new THREE.BoxGeometry(0.98, 0.15, 0.98));
  const neemBasinSoilG = trackGeom(new THREE.CylinderGeometry(0.52, 0.62, 0.08, 9));
  const neemBarkMatA = trackMat(
    makeMat({ map: textures.bark, color: 0x8f745a, bumpMap: textures.barkBump, bumpScale: 0.06, roughness: 0.96 })
  );
  const neemBarkMatB = trackMat(
    makeMat({ map: textures.bark, color: 0x765e48, bumpMap: textures.barkBump, bumpScale: 0.062, roughness: 0.97 })
  );
  const neemInnerShadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: neemFoliageTex,
      color: 0x526b44,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.92,
      metalness: 0.0,
    })
  );
  const neemFoliageVariants = [
    trackMat(new THREE.MeshStandardMaterial({ map: neemFoliageTex, color: 0xf4f8ea, alphaTest: 0.34, side: THREE.DoubleSide, roughness: 0.84 })),
    trackMat(new THREE.MeshStandardMaterial({ map: neemFoliageTex, color: 0xdce6c6, alphaTest: 0.34, side: THREE.DoubleSide, roughness: 0.86 })),
    trackMat(new THREE.MeshStandardMaterial({ map: neemFoliageTex, color: 0xedf2d6, alphaTest: 0.34, side: THREE.DoubleSide, roughness: 0.82 })),
  ];
  const neemTrunkLowG = trackGeom(new THREE.CylinderGeometry(0.15, 0.24, 1.38, 8));
  const neemTrunkMidG = trackGeom(new THREE.CylinderGeometry(0.1, 0.15, 0.72, 7));
  const neemBranchMainG = trackGeom(new THREE.CylinderGeometry(0.052, 0.095, 1.15, 6));
  const neemBranchTipG = trackGeom(new THREE.CylinderGeometry(0.025, 0.05, 0.88, 5));
  const neemBoughG = trackGeom(createNeemBoughGeometry(1.52, 1.3));
  const neemSkirtG = trackGeom(createNeemSkirtGeometry(1.32, 1.34));

  const buildNeemTree = (
    px: number,
    pz: number,
    scale = 1.0,
    rotY = 0,
    variantIdx = 0,
    useConcreteBox = true,
    targetGroup: THREE.Group = distantDetailsGroup
  ) => {
    const ng = new THREE.Group();
    ng.position.set(px, 0.0, pz);
    ng.rotation.y = rotY;
    ng.scale.setScalar(scale);

    if (useConcreteBox) {
      // Exact low square concrete sidewalk planter box from real Khartoum Neem photo
      const pFrame = new THREE.Mesh(neemPlanterFrameG, treeBasinRimMat);
      pFrame.position.y = 0.07;
      pFrame.receiveShadow = true;
      pFrame.castShadow = true;
      const pSoil = new THREE.Mesh(neemPlanterSoilG, treeBasinSoilMat);
      pSoil.position.y = 0.076;
      pSoil.receiveShadow = true;
      ng.add(pFrame, pSoil);
    } else {
      const soil = new THREE.Mesh(neemBasinSoilG, treeBasinSoilMat);
      soil.position.y = 0.04;
      soil.receiveShadow = true;
      ng.add(soil);
    }

    const arch = variantIdx % 3; // 0: compact young umbrella, 1: broad mature shade, 2: tall leaning street Neem
    const chosenBark = variantIdx % 2 === 0 ? neemBarkMatA : neemBarkMatB;
    const chosenLeaf = neemFoliageVariants[variantIdx % neemFoliageVariants.length];
    const forkH = arch === 0 ? 1.28 : arch === 1 ? 1.44 : 1.62;
    const spread = arch === 0 ? 0.96 : arch === 1 ? 1.18 : 1.0;
    const leanX = arch === 2 ? 0.14 : arch === 1 ? -0.06 : 0.04;
    const leanZ = arch === 2 ? 0.08 : arch === 1 ? 0.05 : -0.03;

    // Thick slightly curving furrowed grey-brown bark trunk
    const lowerTrunk = new THREE.Mesh(neemTrunkLowG, chosenBark);
    lowerTrunk.scale.set(1, forkH / 1.38, 1);
    lowerTrunk.position.set(leanX * 0.35, forkH * 0.48, leanZ * 0.35);
    lowerTrunk.rotation.set(leanZ * 0.75, 0, -leanX * 0.85);
    lowerTrunk.castShadow = true;
    lowerTrunk.receiveShadow = true;
    const upperTrunk = new THREE.Mesh(neemTrunkMidG, chosenBark);
    upperTrunk.position.set(leanX * 0.85, forkH + 0.24, leanZ * 0.85);
    upperTrunk.rotation.set(-leanZ * 0.55, 0, leanX * 0.6);
    upperTrunk.castShadow = true;
    ng.add(lowerTrunk, upperTrunk);

    // 4 (compact) or 5 (broad/tall) crooked multi-segment boughs + volumetric dome-normal sprays
    const bCount = arch === 0 ? 4 : 5;
    for (let bi = 0; bi < bCount; bi++) {
      const ang = (bi / bCount) * Math.PI * 2 + variantIdx * 0.63 + (bi % 2) * 0.24;
      const asym = arch === 2 && bi < 2 ? 1.2 : 0.9 + ((bi + variantIdx) % 3) * 0.1;
      const reach = 1.08 * spread * asym;
      const bPitch = -0.82 + (bi % 2) * 0.14;

      const brPivot = new THREE.Group();
      brPivot.position.set(leanX * 0.85, forkH + 0.18 + (bi % 2) * 0.16, leanZ * 0.85);
      brPivot.rotation.y = ang;

      const limb1 = new THREE.Mesh(neemBranchMainG, chosenBark);
      limb1.position.set(0.42 * spread, 0.22, 0);
      limb1.rotation.z = bPitch;
      limb1.castShadow = true;
      brPivot.add(limb1);

      const limb2 = new THREE.Mesh(neemBranchTipG, chosenBark);
      limb2.position.set(0.95 * spread, 0.34 + (bi % 2) * 0.12, 0);
      limb2.rotation.z = -1.28 + (bi % 2) * 0.12;
      limb2.castShadow = false;
      brPivot.add(limb2);

      // Deep interior shadow cluster directly beneath outer boughs (replaces fake matte dodecahedrons!)
      const innerShadow = new THREE.Mesh(neemBoughG, neemInnerShadeMat);
      innerShadow.scale.setScalar(0.84 * spread);
      innerShadow.position.set(reach * 0.56, 0.38 + (bi % 2) * 0.1, 0);
      innerShadow.rotation.set(-0.28, Math.PI / 2, 0.18);
      brPivot.add(innerShadow);

      // Outer billowing dome leaf bough
      const outerBough = new THREE.Mesh(neemBoughG, chosenLeaf);
      outerBough.scale.set(0.94 * spread, 0.92, 1);
      outerBough.position.set(reach * 0.92, 0.66 + (bi % 2) * 0.16, 0);
      outerBough.rotation.set(-0.34, Math.PI / 2 + (bi % 2 === 0 ? 0.22 : -0.22), 0.14);
      outerBough.castShadow = bi % 2 === 0;
      brPivot.add(outerBough);

      // Hanging feathery lower canopy skirt (signature real Khartoum Neem overhang!)
      const skirt = new THREE.Mesh(neemSkirtG, chosenLeaf);
      skirt.scale.set(0.92 * spread, arch === 0 ? 0.96 : 0.88, 1);
      skirt.position.set(reach * 1.04, 0.08 + (bi % 2) * 0.14, (bi % 2 === 0 ? 1 : -1) * 0.16);
      skirt.rotation.set(0.14, Math.PI / 2 + (bi % 2 === 0 ? -0.18 : 0.18), 0.12);
      brPivot.add(skirt);

      // Secondary offset cross-cluster breaks up any radial symmetry from isometric view!
      const crossBough = new THREE.Mesh(neemBoughG, chosenLeaf);
      crossBough.scale.setScalar(0.82 * spread);
      crossBough.position.set(reach * 0.72, 0.88 + (bi % 2) * 0.14, (bi % 2 === 0 ? 1 : -1) * 0.42 * spread);
      crossBough.rotation.set(-0.52, Math.PI / 2 + (bi % 2 === 0 ? 0.85 : -0.85), -0.14);
      brPivot.add(crossBough);

      ng.add(brPivot);
    }

    // Deep interior crown pocket cluster
    const coreY = forkH + 0.98;
    for (let ci = 0; ci < 2; ci++) {
      const ca = ci * 1.45 + variantIdx * 0.5;
      const core = new THREE.Mesh(neemBoughG, neemInnerShadeMat);
      core.scale.setScalar(0.9 * spread);
      core.position.set(leanX + Math.cos(ca) * 0.2, coreY + ci * 0.16, leanZ + Math.sin(ca) * 0.2);
      core.rotation.set(-1.12, ca, 0.12);
      ng.add(core);
    }

    // Sunlit billowing rounded upper crown cap (layered across tilted domes — zero flat cross!)
    const capCount = arch === 1 ? 7 : 6;
    for (let ui = 0; ui < capCount; ui++) {
      const ua = (ui / capCount) * Math.PI * 2 + variantIdx * 0.41;
      const isTop = ui < 2;
      const rad = (isTop ? 0.22 : 0.68) * spread;
      const cap = new THREE.Mesh(neemBoughG, chosenLeaf);
      cap.scale.setScalar((isTop ? 0.96 : 0.88) * spread);
      cap.position.set(
        leanX + Math.cos(ua) * rad + (arch === 2 ? 0.16 : 0),
        forkH + (isTop ? 1.54 : 1.24) + ((ui + variantIdx) % 2) * 0.14,
        leanZ + Math.sin(ua) * rad
      );
      cap.rotation.set(isTop ? -1.16 : -0.62, ua + Math.PI * 0.25, (ui % 2 === 0 ? 1 : -1) * 0.2);
      cap.castShadow = ui < 3;
      ng.add(cap);
    }

    targetGroup.add(ng);
  };

  // STRICTLY placed in genuinely open plazas & wide vacant lots (zero wall or corner-shop clipping!)
  buildNeemTree(25.85, 6.55, 0.9, 0.7, 0, true, root); // Clinic front courtyard plaza
  buildNeemTree(25.85, 20.1, 0.84, 2.3, 1, true, root); // Clinic south-front plaza
  buildNeemTree(-18.6, -4.2, 1.02, 3.8, 1, false); // Wide open NW sandy lot
  buildNeemTree(34.8, 36.2, 1.06, 0.4, 0, false); // Wide open SE vacant lot
  buildNeemTree(-10.8, 30.2, 0.96, 4.9, 2, false); // Wide open SW vacant lot

  // Iconic wild Sudanese Ushar shrubs (`شجر العُشر` — Calotropis procera) with dusty blue-green leaves & puffy seed pods!
  const usharMoundG = trackGeom(new THREE.CylinderGeometry(0.32, 0.44, 0.06, 8));
  const usharStemG = trackGeom(new THREE.CylinderGeometry(0.025, 0.04, 0.92, 5));
  const usharCardG = trackGeom(new THREE.PlaneGeometry(1.02, 1.08));
  const usharPodG = trackGeom(new THREE.SphereGeometry(0.095, 7, 6));
  usharPodG.scale(1.0, 1.28, 0.92);

  const buildUsharShrub = (ux: number, uz: number, sc = 1.0, rotY = 0) => {
    const ug = new THREE.Group();
    ug.position.set(ux, 0.0, uz);
    ug.rotation.y = rotY;
    ug.scale.setScalar(sc);

    const mound = new THREE.Mesh(usharMoundG, treeBasinSoilMat);
    mound.position.y = 0.03;
    mound.receiveShadow = true;
    ug.add(mound);

    for (let si = 0; si < 3; si++) {
      const sa = (si / 3) * Math.PI * 2 + 0.4;
      const stem = new THREE.Mesh(usharStemG, usharStemMat);
      stem.position.set(Math.cos(sa) * 0.14, 0.44, Math.sin(sa) * 0.14);
      stem.rotation.set(Math.sin(sa) * 0.28, sa, -Math.cos(sa) * 0.28);
      ug.add(stem);
    }

    for (let ci = 0; ci < 6; ci++) {
      const ca = (ci / 6) * Math.PI * 2;
      const card = new THREE.Mesh(usharCardG, usharLeafMat);
      card.position.set(Math.cos(ca) * 0.24, 0.64 + (ci % 2) * 0.18, Math.sin(ca) * 0.24);
      card.rotation.set(0.18, ca + Math.PI / 2, (ci % 2 === 0 ? 1 : -1) * 0.12);
      ug.add(card);
    }

    // Iconic puffy pale-green hollow seed pods (`تفاح سدوم`) hanging beneath broad leaves
    for (let pi = 0; pi < 3; pi++) {
      const pa = pi * 2.1 + 0.6;
      const pod = new THREE.Mesh(usharPodG, usharPodMat);
      pod.position.set(Math.cos(pa) * 0.26, 0.48 + (pi % 2) * 0.14, Math.sin(pa) * 0.26);
      pod.rotation.z = (pi - 1) * 0.35;
      ug.add(pod);
    }

    distantDetailsGroup.add(ug);
  };

  // STRICTLY clear open sandy desert corners & vacant margins (zero shop/hosh wall intersection!)
  buildUsharShrub(-18.8, -5.8, 1.02, 0.4);
  buildUsharShrub(-18.4, -0.2, 0.92, 2.1);
  buildUsharShrub(-10.4, 27.6, 0.95, 1.2);
  buildUsharShrub(-8.4, 30.6, 1.06, 3.3);
  buildUsharShrub(34.8, 35.0, 1.08, 0.9);
  buildUsharShrub(28.2, 35.4, 0.9, 0.2);

  // Small shrubs tucked along compound corners
  for (const [bx, bz, key] of [
    [22.48, 3.2, 'bush_1'],
    [26.45, 3.8, 'bush_1'],
    [26.45, 20.6, 'bush_2'],
    [34.55, 3.0, 'bush_2'],
    [34.55, 17.8, 'bush_1'],
  ] as Array<[number, number, string]>) {
    const bush = glbRegistry.cloneNormalized(key, { targetHeight: 0.58, rotY: bx + bz });
    if (bush) {
      bush.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) o.castShadow = false;
      });
      bush.position.set(bx, 0.04, bz);
      root.add(bush);
    }
  }

  // Dynamic collision-free queue & natural pause-and-go street traffic updater!
  // Uses smooth real-time progress with strict headway checks so Rakshas queue, pause, and advance without ever colliding.
  let lastVehTime = 0;
  const Q_LEN = 64.0;
  const Q_START = -20.0;
  // Casual irregular waiting Rakshas along the clinic interlock edge (wider natural spacing, leaving clinic entrance open!)
  const qPositions = [42.1, 38.4, 31.8, 28.0];
  const qSpeeds = [0, 0, 0, 0];
  const qReleased = [false, false, false, false];
  const Q_STOP_LINE = 42.1;
  let qReleaseTimer = 0;
  let qNextReleaseDur = 5.2;
  let qRngState = 1337;
  const qRand = () => {
    qRngState = (qRngState * 1664525 + 1013904223) >>> 0;
    return qRngState / 4294967296;
  };
  const pickDistinctRakshaLivery = (selfIdx: number, currentLivery: number) => {
    const used = new Set<number>([currentLivery]);
    for (let j = 0; j < rakshaQueue.length; j++) {
      if (j !== selfIdx) used.add(rakshaQueue[j].liveryIdx);
    }
    const candidates: number[] = [];
    for (let c = 0; c < rakshaLiveries.length; c++) {
      if (!used.has(c)) candidates.push(c);
    }
    if (candidates.length === 0) return (currentLivery + 1) % rakshaLiveries.length;
    return candidates[Math.floor(qRand() * candidates.length)];
  };

  // Helper: smooth seamless cyclic pause-and-go progress mapped across exact [0..loopLen]
  const evalPauseGo = (t: number, period: number, loopLen: number, pauseAt: number, pauseDur: number, startOff: number) => {
    const cycle = ((t + startOff) % period + period) % period;
    const driveDur = Math.max(0.1, period - pauseDur);
    const speed = loopLen / driveDur;
    if (cycle < pauseAt) {
      return cycle * speed;
    } else if (cycle < pauseAt + pauseDur) {
      return pauseAt * speed;
    }
    return (cycle - pauseDur) * speed;
  };

  const updateExterior = (timeSec: number, nightBlend: number) => {
    const rawDt = lastVehTime === 0 ? 0.016 : timeSec - lastVehTime;
    lastVehTime = timeSec;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    // Tight, irregular waiting Raksha rank outside the clinic black-and-white curb (x ≈ 30.08, moving South +Z)
    qReleaseTimer += dt;
    if (qReleaseTimer > qNextReleaseDur) {
      // Pick the actual front-most waiting Raksha near the head of the queue
      let leadIdx = -1;
      let leadPos = -1;
      for (let k = 0; k < rakshaQueue.length; k++) {
        if (!qReleased[k] && qPositions[k] >= Q_STOP_LINE - 1.2 && qPositions[k] <= Q_STOP_LINE + 0.15 && qPositions[k] > leadPos) {
          leadPos = qPositions[k];
          leadIdx = k;
        }
      }
      if (leadIdx !== -1) {
        qReleased[leadIdx] = true;
        qReleaseTimer = 0;
        qNextReleaseDur = 2.9 + qRand() * 3.8; // natural irregular departures
        // Stagger follower reactions so they creep up one by one instead of synchronously
        for (let k = 0; k < rakshaQueue.length; k++) {
          if (k !== leadIdx && !qReleased[k]) {
            rakshaQueue[k].reactDelay = 0.25 + qRand() * 0.65;
          }
        }
      }
    }
    for (let i = 0; i < rakshaQueue.length; i++) {
      const rq = rakshaQueue[i];
      if (rq.reactDelay > 0) rq.reactDelay = Math.max(0, rq.reactDelay - dt);
      // Find closest Raksha directly ahead in cyclic queue order
      let minAheadGap = Q_LEN;
      for (let j = 0; j < rakshaQueue.length; j++) {
        if (i === j) continue;
        const gap = (qPositions[j] - qPositions[i] + Q_LEN) % Q_LEN;
        if (gap > 0.05 && gap < minAheadGap) minAheadGap = gap;
      }
      const atStopLine = !qReleased[i] && qPositions[i] >= Q_STOP_LINE - 0.05 && qPositions[i] <= Q_STOP_LINE + 0.4;
      const approachingStopLine = !qReleased[i] && qPositions[i] > Q_STOP_LINE - 1.2 && qPositions[i] < Q_STOP_LINE;
      const tooClose = minAheadGap < rq.targetGap;
      const slowingClose = minAheadGap < rq.targetGap + 1.0;
      let targetSpeed = rq.cruiseSpeed;
      if (tooClose || atStopLine || (!qReleased[i] && rq.reactDelay > 0)) {
        targetSpeed = 0;
      } else if (slowingClose || approachingStopLine) {
        targetSpeed = Math.min(targetSpeed, rq.cruiseSpeed * 0.45);
      }
      const accelRate = targetSpeed < qSpeeds[i] ? 5.6 : 2.6;
      qSpeeds[i] = THREE.MathUtils.lerp(qSpeeds[i], targetSpeed, Math.min(1, dt * accelRate));
      const prevProg = qPositions[i];
      let nextProg = prevProg + qSpeeds[i] * dt;
      // Hold waiting Raksha cleanly right behind the stop line (never accidentally overshoot!)
      if (!qReleased[i] && prevProg <= Q_STOP_LINE + 0.02 && nextProg > Q_STOP_LINE) {
        nextProg = Q_STOP_LINE;
        qSpeeds[i] = 0;
      }
      if (nextProg >= Q_LEN) {
        nextProg = nextProg % Q_LEN;
        // Wrapped off-screen far past south end -> re-enter back of queue as a NEW Raksha with a distinct color & angle!
        qReleased[i] = false;
        const nextLiv = pickDistinctRakshaLivery(i, rq.liveryIdx);
        rq.liveryIdx = nextLiv;
        rq.setLivery(nextLiv);
        rq.stopX = 29.32 + qRand() * 0.24; // mount slightly onto the clinic interlock curb edge
        rq.yawJitter = 0.15 + qRand() * 0.18; // always nose angled casually outward toward the street (never straight formal parking!)
        rq.targetGap = 3.45 + qRand() * 0.72; // natural wider street-hailing spacing
        rq.cruiseSpeed = 2.65 + qRand() * 0.78;
      }
      qPositions[i] = nextProg;
      const zNow = Q_START + nextProg;
      const movingBlend = Math.min(1, qSpeeds[i] / 1.4);
      // Waiting Rakshas ride gently up onto the interlock curb edge angled toward the street; driving Rakshas pull smoothly into the lane
      const driveX = 30.36;
      const pullOutSwing = qReleased[i] && nextProg > Q_STOP_LINE - 0.6 && nextProg < 49.0 ? 0.12 * movingBlend : 0;
      const targetX = THREE.MathUtils.lerp(rq.stopX, driveX, movingBlend) + pullOutSwing;
      // Subtle curb-mount lift + gentle roll away from sidewalk when left wheels rest on the interlock lip (preventing clipping)
      const onCurbArea = zNow > 0.6 && zNow < 23.4 && !(zNow > 13.8 && zNow < 16.2);
      const curbMountBlend = onCurbArea ? (1 - movingBlend) * THREE.MathUtils.clamp((29.75 - targetX) / 0.45, 0, 1) : 0;
      rq.mesh.position.x = targetX;
      rq.mesh.position.y = 0.02 + curbMountBlend * 0.052;
      rq.mesh.position.z = zNow;
      rq.mesh.rotation.y = rq.yawJitter * (1 - movingBlend * 0.92) + pullOutSwing * 0.18;
      rq.mesh.rotation.z = -0.05 * curbMountBlend;
      const wSpin = (qSpeeds[i] * dt) / 0.22;
      for (let wi = 0; wi < rq.wheelPivots.length; wi++) rq.wheelPivots[wi].rotation.x += wSpin;
    }

    // Cruising North Street Raksha (Westbound -X), pauses briefly near corner shop `بقالة النيل`
    const nRakProg = evalPauseGo(timeSec, 28, 60.0, 11.5, 3.8, 4.0);
    cruisingRakshaNorth.position.x = 40.0 - nRakProg;
    cruisingRakshaNorth.position.z = -2.65;
    cruisingRakshaNorth.rotation.y = -Math.PI / 2;
    for (let wi = 0; wi < cruisingRakshaNorthBuilt.wheelPivots.length; wi++) {
      cruisingRakshaNorthBuilt.wheelPivots[wi].rotation.x = nRakProg / 0.22;
    }

    // East outer lane Northbound Hilux & Corolla (strictly half-loop offset so they never collide!)
    const eCarPeriod = 30.0;
    const hiluxEProg = evalPauseGo(timeSec, eCarPeriod, 64.0, 7.2, 2.6, 0.0);
    hiluxEast.position.z = 42.0 - hiluxEProg;
    hiluxEast.position.x = 32.55;
    hiluxEast.rotation.y = Math.PI;
    for (let wi = 0; wi < hiluxEastBuilt.wheelPivots.length; wi++) {
      hiluxEastBuilt.wheelPivots[wi].rotation.x = hiluxEProg / 0.35;
    }

    const corollaEProg = evalPauseGo(timeSec, eCarPeriod, 64.0, 7.2, 2.6, eCarPeriod * 0.5);
    corollaEast.position.z = 42.0 - corollaEProg;
    corollaEast.position.x = 32.55;
    corollaEast.rotation.y = Math.PI;
    for (let wi = 0; wi < corollaEastBuilt.wheelPivots.length; wi++) {
      corollaEastBuilt.wheelPivots[wi].rotation.x = corollaEProg / 0.29;
    }

    // South Street Eastbound Hilux Pickup (pauses briefly once per loop, then rolls away!)
    const sHiluxProg = evalPauseGo(timeSec, 32.0, 62.0, 11.0, 3.0, 7.5);
    hiluxSouth.position.x = -18.0 + sHiluxProg;
    hiluxSouth.position.z = 26.55;
    hiluxSouth.rotation.y = Math.PI / 2;
    for (let wi = 0; wi < hiluxSouthBuilt.wheelPivots.length; wi++) {
      hiluxSouthBuilt.wheelPivots[wi].rotation.x = sHiluxProg / 0.35;
    }

    // North Street Eastbound Corolla Sedan (opposite lane from westbound Raksha!)
    const nCorProg = evalPauseGo(timeSec, 30.0, 62.0, 9.0, 2.5, 12.0);
    corollaNorth.position.x = -18.0 + nCorProg;
    corollaNorth.position.z = -0.88;
    corollaNorth.rotation.y = Math.PI / 2;
    for (let wi = 0; wi < corollaNorthBuilt.wheelPivots.length; wi++) {
      corollaNorthBuilt.wheelPivots[wi].rotation.x = nCorProg / 0.29;
    }

    const pulse = Math.sin(timeSec * 5.2);
    beaconRedMat.emissiveIntensity = (pulse > 0 ? 1.15 : 0.22) * (0.45 + nightBlend * 0.85);
    beaconBlueMat.emissiveIntensity = (pulse <= 0 ? 1.15 : 0.22) * (0.45 + nightBlend * 0.85);

    streetLampGlowMat.emissiveIntensity = 0.14 + nightBlend * 2.1;
    bollardLampMat.emissiveIntensity = 0.25 + nightBlend * 1.95;
    cyanAccentMat.emissiveIntensity = 0.5 + nightBlend * 1.35;
    totemSignMat.emissiveIntensity = 0.36 + nightBlend * 1.15;
    shopGoodsMat.emissiveIntensity = 0.14 + nightBlend * 0.95;
  };

  return {
    updateExterior,
    gateLeftPivot,
    gateRightPivot,
    dispose: () => {
      for (let i = 0; i < createdTextures.length; i++) {
        createdTextures[i].dispose();
      }
      createdTextures.length = 0;
    },
  };
}
