import * as THREE from 'three';
import { SOLAR_ZONE } from '../engine/isometricMath';
import { applyCrispSignageShader, TextureBundle } from './textures3d';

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
  anisotropy?: number;
}

export interface PatientTransportRequest {
  id: string;
  kind: 'car' | 'raksha';
  purpose: 'dropoff' | 'pickup';
  colorIdx?: number;
}

export interface PatientTransportStatus {
  phase: 'approaching' | 'stopped' | 'departing' | 'done';
  kind: 'car' | 'raksha';
  x: number;
  y: number;
  z: number;
  yaw: number;
  doorX: number;
  doorZ: number;
  curbX: number;
  curbZ: number;
}

export interface SudaneseExteriorHandle {
  updateExterior: (timeSec: number, nightBlend: number) => void;
  dispatchPatientTransport: (req: PatientTransportRequest) => void;
  getPatientTransportState: (id: string) => PatientTransportStatus | null;
  notifyPassengerTransferred: (id: string) => void;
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

let activeExteriorAniso = 8;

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
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = activeExteriorAniso;
  t.needsUpdate = true;
  return t;
}

/** Lived-in compacted Sudanese neighborhood earth (`أرض مستخدمة + حصى ناعم` — never flat plain sand!) */
function createKhartoumEarthTexture(): THREE.CanvasTexture {
  const S = 512;
  const [c, ctx] = makeTexCanvas(S, S);
  const img = ctx.createImageData(S, S);
  const d = img.data;

  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const idx = (y * S + x) * 4;

      const macro = periodicFbm(u, v, 3);
      const med = periodicFbm(u * 2.0 + 0.17, v * 2.0 + 0.43, 6);
      const fine = periodicFbm(u * 4.0, v * 4.0, 14);
      const streak = periodicNoise(u, v * 2.2, 5);
      const grit = hash2(x, y, 1024);

      // Deeper, richer sun-baked Khartoum compacted earth-brown with subtle cool grey mineral tone (less "pure yellow dust")
      let R = 152 + (macro - 0.5) * 28 + (med - 0.5) * 20 + (fine - 0.5) * 14 + (grit - 0.5) * 22;
      let G = 126 + (macro - 0.5) * 24 + (med - 0.5) * 17 + (fine - 0.5) * 12 + (grit - 0.5) * 19;
      let B = 96 + (macro - 0.5) * 19 + (med - 0.5) * 13 + (fine - 0.5) * 10 + (grit - 0.5) * 15;

      // Subtle worn compacted darker earth patches (foot & tire usage!)
      if (macro < 0.44) {
        const wAmt = (0.44 - macro) * 58;
        R -= wAmt;
        G -= wAmt * 0.92;
        B -= wAmt * 0.82;
      }
      // Subtle swept dry silt streaks
      if (streak > 0.64) {
        const lAmt = (streak - 0.64) * 32;
        R += lAmt;
        G += lAmt * 0.88;
        B += lAmt * 0.72;
      }
      // Crisp micro-pebble mineral grit speckling directly inside texture (zero 3D geometry cost!)
      if (grit > 0.968) {
        const dark = (x + y * 3) % 3 !== 0;
        if (dark) {
          R = 92 + (grit - 0.968) * 900;
          G = 84 + (grit - 0.968) * 800;
          B = 76 + (grit - 0.968) * 700;
        } else {
          // Tiny sun-bleached quartz pebble or crushed brick chip
          if ((x * 7 + y) % 4 === 0) {
            R = 148; G = 98; B = 74;
          } else {
            R = 196; G = 178; B = 152;
          }
        }
      }

      d[idx] = Math.max(0, Math.min(255, R));
      d[idx + 1] = Math.max(0, Math.min(255, G));
      d[idx + 2] = Math.max(0, Math.min(255, B));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Scattered small multi-tone gravel stones (`حصى`) & dry compacted dirt clods for tactile realism
  for (let i = 0; i < 620; i++) {
    const gx = hash2(i, 13, 512) * S;
    const gy = hash2(i, 29, 512) * S;
    const rx = 1.0 + hash2(i, 53, 128) * 2.1;
    const ry = 0.7 + hash2(i, 71, 128) * 1.4;
    const pick = i % 5;
    ctx.fillStyle =
      pick === 0
        ? 'rgba(92, 82, 72, 0.58)'
        : pick === 1
          ? 'rgba(138, 126, 112, 0.52)'
          : pick === 2
            ? 'rgba(142, 92, 66, 0.42)'
            : pick === 3
              ? 'rgba(196, 174, 144, 0.44)'
              : 'rgba(110, 90, 68, 0.48)';
    ctx.beginPath();
    ctx.ellipse(gx, gy, rx, ry, hash2(i, 97, 64) * Math.PI, 0, Math.PI * 2);
    ctx.fill();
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

/** Photographic fBm noise-eroded wind-blown Khartoum fine sand edge shoulder laid flush over asphalt curbs */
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

      const driftLarge = periodicFbm(u * 0.45, v, 3);
      const driftMed = periodicFbm(u * 1.1, v * 1.2 + 0.17, 7);
      const driftFine = periodicFbm(u * 2.4, v * 2.6 + 0.43, 17);
      const ripple = Math.sin((u * 18 + v * 9 + driftMed * 3.2) * Math.PI) * 0.5 + 0.5;
      const grain = hash2(x, y, 512);
      const micro = hash2(x * 3 + 7, y * 3 + 13, 1024);

      // Irregular wind-blown Khartoum dust & sand tongues creeping naturally across gutters & shoulders
      const reach = 0.22 + driftLarge * 0.56 + (driftMed - 0.5) * 0.28 + (driftFine - 0.5) * 0.14;
      const edgeWidth = 0.34 + driftMed * 0.28;
      const rawA = (reach - u) / edgeWidth;
      const clamped = Math.max(0, Math.min(1, rawA));
      const baseAlpha = clamped * clamped * (3 - 2 * clamped);
      const dustyTrail =
        u < reach + 0.4 && u >= reach - 0.18
          ? Math.max(0, 1 - (u - (reach - 0.18)) / 0.58) * (grain * 0.38 + driftFine * 0.62) * 0.34
          : 0;
      const alpha = Math.max(0, Math.min(0.76, baseAlpha * (0.64 + driftFine * 0.16) + dustyTrail));

      // Warm muted Khartoum sand-silt hue matching desert earth & weathered asphalt seamlessly
      const colorVar = (driftMed - 0.5) * 22 + (ripple - 0.5) * 10 + (grain - 0.5) * 22;
      const darkSpec = grain > 0.955 && micro > 0.6;
      d[idx] = Math.max(0, Math.min(255, darkSpec ? 106 : 168 + colorVar));
      d[idx + 1] = Math.max(0, Math.min(255, darkSpec ? 90 : 144 + colorVar * 0.85));
      d[idx + 2] = Math.max(0, Math.min(255, darkSpec ? 72 : 112 + colorVar * 0.72));
      d[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  // Subtle ultra-fine mineral sand grains only (1px, never mounds or stones!)
  for (let pi = 0; pi < 160; pi++) {
    const px = Math.pow(hash2(pi, 3, 256), 1.35) * W * 0.82;
    const py = hash2(pi, 17, 512) * H;
    const pr = 0.6 + hash2(pi, 29, 64) * 0.9;
    ctx.fillStyle = pi % 2 === 0 ? 'rgba(116, 98, 76, 0.28)' : 'rgba(178, 156, 126, 0.24)';
    ctx.fillRect(px, py, pr, pr * 0.85);
  }
  return configureTex(c, 1, 6, true, false);
}

/** Authentic unpaved Sudanese neighborhood dirt road (`شارع ترابي / ردمية`) blended seamlessly with compacted gravel earth */
function createSudaneseDirtRoadTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const [c, ctx] = makeTexCanvas(W, H);
  const img = ctx.createImageData(W, H);
  const d = img.data;

  // Noise-distorted shallow depressions (replaces stamped oval potholes!)
  const depressions: Array<[number, number, number, number]> = [
    [0.19, 0.30, 0.068, 0.036],
    [0.52, 0.67, 0.088, 0.042],
    [0.79, 0.36, 0.056, 0.032],
    [0.33, 0.77, 0.052, 0.028],
    [0.68, 0.19, 0.062, 0.028],
    [0.11, 0.72, 0.048, 0.026],
  ];

  for (let y = 0; y < H; y++) {
    const v = y / H; // 0 = north shoulder -> 1 = south shoulder
    for (let x = 0; x < W; x++) {
      const u = x / W; // seamless along road X
      const idx = (y * W + x) * 4;

      const macro = periodicFbm(u, v, 3);
      const med = periodicFbm(u * 2.0 + 0.31, v * 2.0, 7);
      const fine = periodicFbm(u * 4.0, v * 4.0 + 0.22, 16);
      const grit = hash2(x, y, 1024);

      // Slightly wandering compacted tire tracks matching real Raksha/Hilux lanes
      const wobbleA = Math.sin(u * Math.PI * 2) * 0.019 + (macro - 0.5) * 0.028;
      const wobbleB = Math.cos(u * Math.PI * 2 + 1.1) * 0.018 + (med - 0.5) * 0.024;
      const ruts = [0.22 + wobbleA, 0.38 + wobbleA, 0.62 + wobbleB, 0.78 + wobbleB];
      let rutDepth = 0;
      let rutRidge = 0;
      for (let ri = 0; ri < ruts.length; ri++) {
        const dist = Math.abs(v - ruts[ri]);
        if (dist < 0.088) rutDepth = Math.max(rutDepth, 1 - dist / 0.088);
        else if (dist < 0.14) rutRidge = Math.max(rutRidge, 1 - Math.abs(dist - 0.11) / 0.032);
      }

      // Subtle transverse washboard ripples (`مطبات ردمية`) along worn ruts
      const washboard =
        rutDepth > 0.25
          ? (Math.sin((u * 14 + med * 1.4) * Math.PI * 2) * 0.5 + 0.5 - 0.5) * rutDepth * 10
          : 0;

      // Noise-sculpted irregular shallow potholes (organic jagged rims, never painted ovals!)
      let potShade = 0;
      let potRim = 0;
      for (let pi = 0; pi < depressions.length; pi++) {
        const [pu, pv, ru, rv] = depressions[pi];
        let du = Math.abs(u - pu);
        if (du > 0.5) du = 1 - du;
        const dv = v - pv;
        const nDist = Math.hypot(du / ru, dv / rv) + (med - 0.5) * 0.44 + (fine - 0.5) * 0.24;
        if (nDist < 0.85) potShade = Math.max(potShade, (0.85 - nDist) * 1.08);
        else if (nDist < 1.15) potRim = Math.max(potRim, 1 - Math.abs(nDist - 0.99) / 0.16);
      }

      // Faint red-brick dust & dried clay patches drifting in from neighboring walls
      const edgeDist = Math.min(v, 1 - v);
      const shoulderFactor = Math.max(0, 1 - edgeDist / 0.26);
      const brickDust =
        shoulderFactor > 0.25 && med > 0.56 ? (med - 0.56) * shoulderFactor * 2.1 : 0;
      const dampClay = macro < 0.36 ? (0.36 - macro) * 2.2 : 0;

      // Richer sun-baked Khartoum compacted earth-brown matching ground seamlessly (never washed-out pale!)
      let R = 132 + (macro - 0.5) * 26 + (med - 0.5) * 20 + (grit - 0.5) * 24 + washboard;
      let G = 109 + (macro - 0.5) * 22 + (med - 0.5) * 16 + (grit - 0.5) * 20 + washboard * 0.86;
      let B = 82 + (macro - 0.5) * 17 + (med - 0.5) * 13 + (grit - 0.5) * 16 + washboard * 0.7;

      // Darken packed tire tracks & subtle clay patches, lift soft loose gravel crown
      const rD = rutDepth * rutDepth;
      R = R - rD * 26 + rutRidge * 10 - potShade * 34 + potRim * 10 + brickDust * 18 - dampClay * 16;
      G = G - rD * 23 + rutRidge * 8 - potShade * 30 + potRim * 8 - brickDust * 4 - dampClay * 15;
      B = B - rD * 18 + rutRidge * 6 - potShade * 24 + potRim * 6 - brickDust * 8 - dampClay * 12;

      // Subtle embedded fine gravel/stone flecks along road shoulders & pothole bottoms
      if (grit > 0.955 - shoulderFactor * 0.03 || (potShade > 0.18 && grit > 0.86)) {
        const dark = (x * 3 + y) % 3 !== 0;
        R = dark ? 86 : 182;
        G = dark ? 76 : 162;
        B = dark ? 68 : 136;
      }

      // Soft scalloped alpha feather along outer 16% borders so the dirt road melts seamlessly into earth!
      const featherLimit = 0.09 + macro * 0.09 + med * 0.04;
      const alphaF = edgeDist < featherLimit ? edgeDist / featherLimit : 1.0;
      const smoothA = alphaF * alphaF * (3 - 2 * alphaF);

      d[idx] = Math.max(0, Math.min(255, R));
      d[idx + 1] = Math.max(0, Math.min(255, G));
      d[idx + 2] = Math.max(0, Math.min(255, B));
      d[idx + 3] = Math.round(smoothA * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  // Fine compacted crushed basalt, limestone & red-brick aggregate chips scattered along shoulders & center crown
  for (let i = 0; i < 620; i++) {
    const lx = hash2(i, 41, 512) * W;
    const ly = hash2(i, 67, 512) * H;
    const edgeBias = ly < 128 || ly > 384;
    const centerBias = ly > 224 && ly < 288;
    if (!edgeBias && !centerBias && hash2(i, 89, 128) > 0.28) continue;
    const r = 0.85 + hash2(i, 101, 64) * 2.2;
    const pick = i % 5;
    ctx.fillStyle =
      pick === 0
        ? 'rgba(84, 74, 66, 0.56)'
        : pick === 1
          ? 'rgba(126, 112, 96, 0.52)'
          : pick === 2
            ? 'rgba(154, 92, 62, 0.44)'
            : pick === 3
              ? 'rgba(186, 166, 138, 0.42)'
              : 'rgba(64, 58, 52, 0.48)';
    ctx.beginPath();
    ctx.ellipse(lx, ly, r * 1.18, r * 0.82, hash2(i, 113, 64) * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  return configureTex(c, 1, 1, true, false);
}

/** Dedicated 1x1 NON-TILED feathered transition where dirt road (`شارع فرعي`) erodes naturally across asphalt (`زلط`) */
function createDirtJunctionTransitionTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 256;
  const [c, ctx] = makeTexCanvas(W, H);
  const img = ctx.createImageData(W, H);
  const d = img.data;

  for (let y = 0; y < H; y++) {
    const v = y / H; // 0..1 across road width (north -> south)
    const edgeDistV = Math.min(v, 1 - v);
    for (let x = 0; x < W; x++) {
      const u = x / W; // 0 = dirt road side -> 1 = deep asphalt side
      const idx = (y * W + x) * 4;

      const fLarge = periodicFbm(u * 0.9, v * 1.3 + 0.14, 4);
      const fMed = periodicFbm(u * 2.1 + 0.37, v * 2.5, 9);
      const fFine = periodicFbm(u * 4.5, v * 4.7 + 0.29, 19);
      const grit = hash2(x, y, 2048);

      // Dual tire-track dust tongues dragging ochre silt further onto black tarmac!
      const rutBoost =
        Math.max(
          Math.exp(-Math.pow((v - 0.23) / 0.115, 2)),
          Math.exp(-Math.pow((v - 0.41) / 0.105, 2)),
          Math.exp(-Math.pow((v - 0.61) / 0.115, 2)),
          Math.exp(-Math.pow((v - 0.78) / 0.105, 2))
        ) * 0.34;

      // Flared irregular crumbled asphalt boundary fading smoothly through dusty grey tarmac!
      const edgeBreak = 0.28 + fLarge * 0.36 + (fMed - 0.5) * 0.25 + (fFine - 0.5) * 0.12 + rutBoost * 0.72;
      const softSpan = 0.3 + fMed * 0.18;
      const rawA = (edgeBreak - u) / softSpan;
      const clamped = Math.max(0, Math.min(1, rawA));
      let alpha = clamped * clamped * (3 - 2 * clamped);

      // Soft dusty veil trailing out along tire paths past the main eroded silt edge
      const trailWindow = Math.max(0, 1 - Math.max(0, u - (edgeBreak - 0.12)) / (0.48 + rutBoost * 0.72));
      const dustyTrail = u >= edgeBreak - 0.12 ? trailWindow * (fFine * 0.52 + grit * 0.48) * (0.3 + rutBoost * 0.54) : 0;

      // Irregular dark cracked bitumen islands & broken tarmac bleeding onto the dirt side (`u = 0.04..0.46`)!
      const islandNoise = fLarge * 0.56 + fMed * 0.32 + fFine * 0.12;
      const inBrokenZone = u > 0.04 && u < 0.48 && v > 0.09 && v < 0.91;
      const tarmacIsland = inBrokenZone && islandNoise > 0.66 - u * 0.16 && islandNoise < 0.92;

      // Scattered dark crumbled bitumen & gravel chips along the eroded edge band
      const isEdgeBand = Math.abs(u - edgeBreak) < 0.2;
      const chipMask = isEdgeBand && grit > 0.895;

      // Smooth fade at north/south flared borders (`v = 0` & `v = 1`) so rectangle edges are completely invisible!
      const vFeatherLimit = 0.18 + fLarge * 0.1;
      const vMask = edgeDistV < vFeatherLimit ? edgeDistV / vFeatherLimit : 1.0;
      const vSmooth = vMask * vMask * (3 - 2 * vMask);

      // Softly tuck dirt-side outer border (`u < 0.1`)
      const uBackFade = u < 0.1 ? Math.max(0, u / 0.1) : 1.0;
      const uBackSmooth = uBackFade * uBackFade * (3 - 2 * uBackFade);

      alpha = Math.min(
        0.95,
        (alpha * (0.82 + fFine * 0.14) + dustyTrail + (chipMask ? 0.76 : 0)) * vSmooth * uBackSmooth
      );

      // Darken gradually toward dusty asphalt grey as `u` moves onto black tarmac
      const tarmacMix = Math.max(0, Math.min(1, (u - 0.2) / 0.56));
      let R = (150 - tarmacMix * 48) + (fLarge - 0.5) * 20 + (fMed - 0.5) * 16 + (grit - 0.5) * 18 - rutBoost * 16;
      let G = (124 - tarmacMix * 38) + (fLarge - 0.5) * 18 + (fMed - 0.5) * 13 + (grit - 0.5) * 16 - rutBoost * 14;
      let B = (94 - tarmacMix * 24) + (fLarge - 0.5) * 14 + (fMed - 0.5) * 10 + (grit - 0.5) * 14 - rutBoost * 12;

      if (tarmacIsland) {
        // Broken weathered charcoal asphalt patch peeking through sand (`زلط متقطع`)
        const dustFilm = (grit - 0.5) * 18 + fFine * 14;
        R = 46 + dustFilm;
        G = 45 + dustFilm;
        B = 46 + dustFilm;
        alpha = Math.max(alpha, 0.84 * vSmooth * uBackSmooth);
      } else if (chipMask) {
        const darkBitumen = (x + y) % 3 !== 0;
        R = darkBitumen ? 38 : 154;
        G = darkBitumen ? 37 : 132;
        B = darkBitumen ? 38 : 104;
      }

      d[idx] = Math.max(0, Math.min(255, R));
      d[idx + 1] = Math.max(0, Math.min(255, G));
      d[idx + 2] = Math.max(0, Math.min(255, B));
      d[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  // Scattered broken asphalt chunks & ochre pebbles across the worn junction seam
  for (let i = 0; i < 260; i++) {
    const px = (0.08 + Math.pow(hash2(i, 5, 256), 1.02) * 0.78) * W;
    const py = (0.1 + hash2(i, 19, 256) * 0.8) * H;
    const pr = i < 26 ? 2.1 + hash2(i, 29, 64) * 3.8 : 0.75 + hash2(i, 31, 64) * 1.7;
    ctx.fillStyle =
      i < 26
        ? 'rgba(34, 33, 35, 0.74)'
        : i % 3 === 0
          ? 'rgba(38, 37, 38, 0.58)'
          : i % 3 === 1
            ? 'rgba(122, 102, 78, 0.42)'
            : 'rgba(162, 140, 110, 0.34)';
    ctx.beginPath();
    ctx.ellipse(px, py, pr * 1.35, pr * 0.78, hash2(i, 43, 64) * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = configureTex(c, 1, 1, true, false);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Simple weathered hand-poured Sudanese cement slab texture (`صبة اسمنتية بسيطة`) for the solar pad */
function createWeatheredSolarSlabTexture(): THREE.CanvasTexture {
  const S = 256;
  const [c, ctx] = makeTexCanvas(S, S);
  const img = ctx.createImageData(S, S);
  const d = img.data;
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const idx = (y * S + x) * 4;
      const edgeDist = Math.min(u, 1 - u, v, 1 - v);
      const n1 = periodicFbm(u * 2.4, v * 2.4, 5);
      const n2 = periodicFbm(u * 6.2 + 0.3, v * 6.2, 11);
      const grit = hash2(x, y, 1024);
      // Blown Khartoum dust settling softly around slab corners/edges
      const dustEdge = Math.max(0, 1 - edgeDist / 0.22) * (0.45 + n1 * 0.55);
      // Uneven trowel tone patches on hand-poured concrete
      let r = 152 + (n1 - 0.5) * 28 + (n2 - 0.5) * 18 + (grit - 0.5) * 16;
      let g = 145 + (n1 - 0.5) * 26 + (n2 - 0.5) * 16 + (grit - 0.5) * 15;
      let b = 132 + (n1 - 0.5) * 22 + (n2 - 0.5) * 14 + (grit - 0.5) * 14;
      // Blend ochre sand onto weathered rim
      r = r * (1 - dustEdge * 0.65) + 186 * (dustEdge * 0.65);
      g = g * (1 - dustEdge * 0.65) + 160 * (dustEdge * 0.65);
      b = b * (1 - dustEdge * 0.65) + 124 * (dustEdge * 0.65);
      d[idx] = Math.max(0, Math.min(255, r));
      d[idx + 1] = Math.max(0, Math.min(255, g));
      d[idx + 2] = Math.max(0, Math.min(255, b));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // Subtle hand-screeded trowel lines & imperfect expansion joint
  ctx.strokeStyle = 'rgba(72, 66, 58, 0.26)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(S * 0.04, S * 0.48);
  ctx.bezierCurveTo(S * 0.34, S * 0.495, S * 0.66, S * 0.47, S * 0.96, S * 0.485);
  ctx.stroke();
  // Hairline shrinkage cracks
  ctx.strokeStyle = 'rgba(58, 52, 46, 0.34)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(S * 0.22, S * 0.14);
  ctx.lineTo(S * 0.28, S * 0.26);
  ctx.lineTo(S * 0.25, S * 0.37);
  ctx.lineTo(S * 0.31, S * 0.46);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(S * 0.72, S * 0.56);
  ctx.lineTo(S * 0.68, S * 0.69);
  ctx.lineTo(S * 0.75, S * 0.82);
  ctx.stroke();
  // Scattered coarse aggregate specks & mortar trowel smudges
  for (let i = 0; i < 65; i++) {
    const sx = hash2(i, 7, 256) * S;
    const sy = hash2(i, 23, 256) * S;
    const sr = 1 + hash2(i, 41, 32) * 3.2;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(92, 84, 74, 0.22)' : 'rgba(202, 182, 148, 0.22)';
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = configureTex(c, 1, 1, true, false);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Woven polypropylene sugar sack texture (`شوال سكر`) for Sudanese corner shops */
function createSugarSackTexture(): THREE.CanvasTexture {
  const S = 128;
  const [c, ctx] = makeTexCanvas(S, S);
  ctx.fillStyle = '#ece6d8';
  ctx.fillRect(0, 0, S, S);
  // Subtle woven poly grain
  ctx.fillStyle = 'rgba(130, 118, 98, 0.14)';
  for (let y = 0; y < S; y += 4) ctx.fillRect(0, y, S, 1);
  for (let x = 0; x < S; x += 6) ctx.fillRect(x, 0, 1, S);
  // Classic Sudanese sugar bag red/navy stripes
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(0, 18, S, 10);
  ctx.fillRect(0, S - 24, S, 8);
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 31, S, 6);
  ctx.fillRect(0, S - 33, S, 5);
  // Bold simple stamp
  ctx.fillStyle = '#1e3a8a';
  ctx.font = 'bold 28px "Cairo", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('سكر', S / 2, S / 2 - 4);
  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('50 KG', S / 2, S / 2 + 20);
  return configureTex(c, 1, 1, true, false);
}

/** Red mesh onion sack texture (`شوال بصل`) revealing amber-purple onions beneath */
function createOnionSackTexture(): THREE.CanvasTexture {
  const S = 128;
  const [c, ctx] = makeTexCanvas(S, S);
  ctx.fillStyle = '#8b2f3c';
  ctx.fillRect(0, 0, S, S);
  // Plump onion bulbs glowing dimly through the mesh weave
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5; col++) {
      const ox = col * 26 + (row % 2) * 13 + 6;
      const oy = row * 26 + 10;
      const gr = ctx.createRadialGradient(ox - 3, oy - 3, 2, ox, oy, 12);
      gr.addColorStop(0, (row + col) % 2 === 0 ? '#d89b6a' : '#b76268');
      gr.addColorStop(0.75, '#7e2a36');
      gr.addColorStop(1, '#4c1420');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.ellipse(ox, oy, 11.5, 10.5, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Fine red criss-cross net mesh lines over the onions
  ctx.strokeStyle = 'rgba(214, 38, 46, 0.62)';
  ctx.lineWidth = 1.6;
  for (let i = -S; i < S * 2; i += 9) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + S, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + S, 0);
    ctx.lineTo(i, S);
    ctx.stroke();
  }
  return configureTex(c, 1, 1, true, false);
}

/** Lightweight pinnate date palm frond alpha card texture (`سعفة نخيل`) */
function createDatePalmFrondTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 128;
  const [c, ctx] = makeTexCanvas(W, H);
  ctx.clearRect(0, 0, W, H);
  // Central sun-baked olive-green spine (`جريدة`)
  const spineGrad = ctx.createLinearGradient(0, H / 2, W, H / 2);
  spineGrad.addColorStop(0, '#6a6544');
  spineGrad.addColorStop(0.45, '#596b3d');
  spineGrad.addColorStop(1, '#758251');
  ctx.strokeStyle = spineGrad;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(4, H / 2);
  ctx.quadraticCurveTo(W * 0.52, H / 2 - 4, W - 4, H / 2 + 2);
  ctx.stroke();
  // Pinnate slender lance leaflets tapering naturally toward tip
  const pairs = 22;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const px = 14 + t * (W - 22);
    const py = H / 2 - Math.sin(t * Math.PI) * 3;
    const len = (1 - Math.pow(Math.abs(t - 0.38) * 1.48, 1.55)) * 48 + 9;
    const shade = i % 3 === 0 ? '#55683a' : i % 3 === 1 ? '#647647' : '#4a5b32';
    ctx.fillStyle = shade;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(side * (0.96 - t * 0.42));
      ctx.beginPath();
      ctx.moveTo(0, -1.8);
      ctx.quadraticCurveTo(len * 0.52, -3.5, len, 0);
      ctx.quadraticCurveTo(len * 0.52, 3.2, 0, 1.8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  const tex = configureTex(c, 1, 1, true, false);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Faint curved wheel-dust arc sweeping from South dirt street onto East black asphalt */
function createCurvedDustTurnTexture(): THREE.CanvasTexture {
  const S = 128;
  const [c, ctx] = makeTexCanvas(S, S);
  const img = ctx.createImageData(S, S);
  const d = img.data;
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const idx = (y * S + x) * 4;
      const r = Math.hypot(u, v);
      const tA = Math.exp(-Math.pow((r - 0.52) / 0.085, 2));
      const tB = Math.exp(-Math.pow((r - 0.76) / 0.095, 2));
      const noise = periodicFbm(u * 2.2, v * 2.2, 7);
      const grit = hash2(x, y, 512);
      const endFade = Math.sin(Math.min(1, Math.atan2(v, u) / (Math.PI * 0.5)) * Math.PI);
      const alpha = Math.max(0, Math.min(1, (tA + tB * 0.92) * endFade * (0.58 + noise * 0.42) * (0.75 + grit * 0.25) * 0.46));
      d[idx] = 148 + (noise - 0.5) * 20;
      d[idx + 1] = 124 + (noise - 0.5) * 18;
      d[idx + 2] = 96 + (noise - 0.5) * 14;
      d[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = configureTex(c, 1, 1, true, false);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Natural wind-blown Khartoum sand drifting across the interlock sidewalk, swept lighter right in front of the clinic gate */
function createInterlockSandCoverTexture(hasGateClearance: boolean): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const [c, ctx] = makeTexCanvas(W, H);
  const img = ctx.createImageData(W, H);
  const d = img.data;

  for (let y = 0; y < H; y++) {
    const v = y / H; // 0 = z=0.4 (north) -> 1 = z=23.6 (south)
    // Smooth foot-traffic / swept clearance right in front of clinic gate (z ≈ 13.4..16.6 -> v ≈ 0.56..0.70)
    let gateMask = 1.0;
    if (hasGateClearance) {
      const distGate = Math.abs(v - 0.629);
      const tG = Math.max(0, Math.min(1, (distGate - 0.058) / 0.105));
      gateMask = 0.12 + 0.88 * (tG * tG * (3 - 2 * tG));
    }
    for (let x = 0; x < W; x++) {
      const u = x / W; // 0 = clinic wall side -> 1 = street curb side
      const idx = (y * W + x) * 4;

      const fLarge = periodicFbm(u * 0.9, v * 1.4 + 0.11, 4);
      const fMed = periodicFbm(u * 2.2 + 0.31, v * 2.8, 9);
      const fFine = periodicFbm(u * 5.0, v * 5.5 + 0.43, 18);
      const grit = hash2(x, y, 1024);
      const ripple = Math.sin((u * 20 + v * 12 + fMed * 2.8) * Math.PI) * 0.5 + 0.5;

      // Distinct natural sandy tongues spilling from street curb (`u -> 1`) inward onto interlock
      const curbReach = 0.48 + fLarge * 0.4 + (fMed - 0.5) * 0.22;
      const curbRaw = Math.max(0, Math.min(1, (u - (1 - curbReach)) / (0.3 + fMed * 0.15)));
      const curbSand = curbRaw * curbRaw * (3 - 2 * curbRaw) * 0.94;

      // Lighter wind-trapped sand ribbon tucked against compound wall (`u -> 0`)
      const wallReach = 0.28 + fLarge * 0.24 + (fMed - 0.5) * 0.14;
      const wallRaw = Math.max(0, Math.min(1, (wallReach - u) / 0.26));
      const wallSand = wallRaw * wallRaw * (3 - 2 * wallRaw) * 0.66;

      // Patchy wind-blown dust film scattered between bricks across walking zone
      const midDust = Math.max(0, (fLarge * 0.58 + fMed * 0.42 - 0.32) * 0.64);

      // Gentle fade at far N/S sidewalk ends
      const endFade = Math.min(1, Math.min(v, 1 - v) / 0.045);

      let alpha = Math.max(curbSand, wallSand) + midDust * (0.48 + fFine * 0.36);
      alpha = Math.min(0.94, alpha * (0.86 + grit * 0.18) * gateMask * endFade);
      // Slight persistent sandy specks even inside the swept gate area
      if (hasGateClearance && gateMask < 0.45) {
        const edgeBoost = u > 0.85 ? (u - 0.85) / 0.15 : 0;
        alpha = Math.max(alpha, edgeBoost * 0.32 * (0.6 + fFine * 0.4));
      }

      // Authentic warm Khartoum windblown sand tint contrasting clearly against weathered interlock
      const cv = (fMed - 0.5) * 22 + (ripple - 0.5) * 14 + (grit - 0.5) * 24;
      const speck = grit > 0.96 ? -30 : grit < 0.045 ? 16 : 0;
      d[idx] = Math.max(0, Math.min(255, 174 + cv + speck));
      d[idx + 1] = Math.max(0, Math.min(255, 145 + cv * 0.86 + speck * 0.85));
      d[idx + 2] = Math.max(0, Math.min(255, 104 + cv * 0.72 + speck * 0.7));
      d[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle fine scattered sand grains & tiny pebbles across the drifted edges
  for (let i = 0; i < 420; i++) {
    const px = hash2(i, 7, 256) * W;
    const py = hash2(i, 19, 512) * H;
    if (hasGateClearance && py / H > 0.57 && py / H < 0.69 && px < W * 0.82) continue;
    const pr = 0.7 + hash2(i, 31, 64) * 1.15;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(116, 94, 68, 0.38)' : 'rgba(186, 160, 124, 0.32)';
    ctx.fillRect(px, py, pr, pr * 0.82);
  }

  const tex = configureTex(c, 1, 1, true, false);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Tiny soft irregular radial dust-puff texture for dynamic vehicle wakes (zero GPU overhead!) */
function createDustPuffTexture(): THREE.CanvasTexture {
  const S = 64;
  const [c, ctx] = makeTexCanvas(S, S);
  const img = ctx.createImageData(S, S);
  const d = img.data;
  for (let y = 0; y < S; y++) {
    const v = y / S - 0.5;
    for (let x = 0; x < S; x++) {
      const u = x / S - 0.5;
      const idx = (y * S + x) * 4;
      const r = Math.hypot(u, v) * 2.0;
      const n = periodicFbm((x / S) * 2.0 + 0.17, (y / S) * 2.0 + 0.41, 5);
      const falloff = Math.max(0, 1 - (r + (n - 0.5) * 0.32));
      const a = falloff * falloff * (3 - 2 * falloff);
      d[idx] = 186 + (n - 0.5) * 18;
      d[idx + 1] = 160 + (n - 0.5) * 16;
      d[idx + 2] = 124 + (n - 0.5) * 14;
      d[idx + 3] = Math.round(Math.min(1, a) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = configureTex(c, 1, 1, true, false);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Seamless dusty earth-and-gravel verge strip blending sidewalks & compound wall bases into the dirt road */
function createDirtVergeTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 128;
  const [c, ctx] = makeTexCanvas(W, H);
  const img = ctx.createImageData(W, H);
  const d = img.data;
  for (let y = 0; y < H; y++) {
    const v = y / H;
    const edge = Math.min(v, 1 - v);
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const idx = (y * W + x) * 4;
      const n1 = periodicFbm(u * 2.0, v * 1.4, 4);
      const n2 = periodicFbm(u * 4.0 + 0.25, v * 3.0, 11);
      const grit = hash2(x, y, 1024);
      const lim = 0.24 + n1 * 0.22;
      const m = edge < lim ? Math.max(0, edge / lim) : 1.0;
      const alpha = m * m * (3 - 2 * m) * (0.68 + n2 * 0.32);
      const speck = grit > 0.92 ? -22 : grit < 0.08 ? 18 : 0;
      d[idx] = Math.max(0, Math.min(255, 146 + (n1 - 0.5) * 26 + (grit - 0.5) * 20 + speck));
      d[idx + 1] = Math.max(0, Math.min(255, 122 + (n1 - 0.5) * 22 + (grit - 0.5) * 18 + speck * 0.85));
      d[idx + 2] = Math.max(0, Math.min(255, 94 + (n1 - 0.5) * 18 + (grit - 0.5) * 14 + speck * 0.72));
      d[idx + 3] = Math.round(Math.min(1, alpha) * 238);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = configureTex(c, 1, 1, true, false);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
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
        ? ['#1b2a1c', '#223322', '#283c27', '#1f2f1f']
        : tone === 'mid'
          ? ['#344c30', '#3d5636', '#46603b', '#2f462c']
          : tone === 'warm'
            ? ['#4f673f', '#5a7246', '#485f39', '#617a4c']
            : ['#687f4f', '#728957', '#7b925f', '#5f7647'];

    ctx.strokeStyle = tone === 'deep' ? '#2c2e20' : tone === 'mid' ? '#42432e' : '#56583b';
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

/** Iconic patterned Raksha seat upholstery textures (including exact B&W speckled leopard faux-fur from reference photo!) */
function createRakshaSeatTexture(
  style: 'leopard' | 'black_quilt' | 'camel' | 'maroon'
): THREE.CanvasTexture {
  const S = 256;
  const [c, ctx] = makeTexCanvas(S, S);
  if (style === 'leopard') {
    // Photo-exact dense black-and-white / silver-grey speckled faux-fur / granite seat cover
    ctx.fillStyle = '#c8c8c5';
    ctx.fillRect(0, 0, S, S);
    let seed = 7713;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    // Soft mottled fur base
    for (let i = 0; i < 420; i++) {
      const x = rand() * S;
      const y = rand() * S;
      const r = 4 + rand() * 14;
      const tone = 110 + Math.floor(rand() * 115);
      ctx.fillStyle = `rgba(${tone},${tone},${tone - 3},0.45)`;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * (0.6 + rand() * 0.6), rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    // High-contrast organic black leopard/speckled rosettes & dark mottles
    for (let i = 0; i < 520; i++) {
      const x = rand() * S;
      const y = rand() * S;
      const rx = 2.5 + rand() * 6.5;
      const ry = 2 + rand() * 5.2;
      ctx.fillStyle = rand() > 0.25 ? '#151517' : '#2d2d30';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crisp silvery fur fiber highlights catching sunlight
    for (let i = 0; i < 650; i++) {
      const x = rand() * S;
      const y = rand() * S;
      ctx.fillStyle = rand() > 0.35 ? 'rgba(245,245,242,0.58)' : 'rgba(195,192,186,0.45)';
      ctx.fillRect(x, y, 1.5 + rand() * 2.5, 1 + rand() * 1.5);
    }
  } else if (style === 'camel') {
    ctx.fillStyle = '#8b5e34';
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(54, 33, 15, 0.55)';
    ctx.lineWidth = 3;
    for (let x = 0; x <= S; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, S);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(224, 185, 134, 0.28)';
    ctx.lineWidth = 1.5;
    for (let y = 0; y <= S; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y);
      ctx.stroke();
    }
  } else if (style === 'maroon') {
    ctx.fillStyle = '#5b1e26';
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(32, 9, 12, 0.5)';
    ctx.lineWidth = 3;
    for (let i = -S; i < S * 2; i += 36) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + S, S);
      ctx.moveTo(i + S, 0);
      ctx.lineTo(i, S);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#202429';
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(65, 72, 82, 0.55)';
    ctx.lineWidth = 2;
    for (let y = 0; y <= S; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 4; y < S; y += 24) ctx.fillRect(0, y, S, 5);
  }
  // Subtle wear/dust sheen
  ctx.fillStyle = 'rgba(182, 152, 114, 0.06)';
  ctx.fillRect(0, 0, S, S);
  return configureTex(c, 2, 1, true, false);
}

/** Authentic hand-painted white/yellow Arabic fleet stencil number on Raksha rear canvas (`١٤٠٢`) */
function createRakshaSideNumberTexture(arabicNum: string, ink = '#f8f8f5'): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(256, 96);
  ctx.clearRect(0, 0, 256, 96);
  ctx.font = '800 66px "Cairo", "Arial", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(arabicNum, 130, 52);
  ctx.fillStyle = ink;
  ctx.fillText(arabicNum, 128, 48);
  return configureTex(c, 1, 1, true, true);
}

/** Small authentic Sudanese street shop service A-frame placard */
function createShopPlacardTexture(line1: string, line2: string, bgHex: string, borderHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(256, 320);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 320);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 236, 300);
  ctx.fillStyle = borderHex;
  ctx.fillRect(10, 10, 236, 56);
  ctx.fillStyle = bgHex;
  ctx.font = '800 28px "Cairo", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('متوفر الآن', 128, 39);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 42px "Cairo", sans-serif';
  ctx.fillText(line1, 128, 134);
  ctx.fillStyle = borderHex;
  ctx.fillRect(36, 180, 184, 5);
  ctx.fillStyle = '#fef08a';
  ctx.font = '700 34px "Cairo", sans-serif';
  ctx.fillText(line2, 128, 244);
  return configureTex(c, 1, 1, true, true);
}

/** Sun-faded painted rear/front Raksha nose horn-cover texture (classic Bajaj RE black vertical vent grille) */
function createRakshaNoseGrilleTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(192, 256);
  ctx.fillStyle = '#181a1e';
  ctx.fillRect(0, 0, 192, 256);
  // Subtle rounded inner bevel recess
  ctx.strokeStyle = '#333840';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(12, 12, 168, 232, 24);
  ctx.stroke();
  // Iconic silver hexagonal badge at top center
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.roundRect(66, 28, 60, 48, 10);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(74, 36, 44, 32, 6);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '900 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('RE', 96, 53);
  // Horizontal horn louver slots
  for (let y = 98; y <= 214; y += 22) {
    ctx.fillStyle = '#0b0d0f';
    ctx.beginPath();
    ctx.roundRect(30, y, 132, 11, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(34, y + 11, 124, 2);
  }
  return configureTex(c, 1, 1, true, true);
}

/** Realistic Sudanese pickup side stripe decal (`HILUX 4WD`) */
function createHiluxSideStripeTexture(baseHex: string, accentHex = '#b91c1c'): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(512, 64);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 64);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 14, 512, 12);
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 32, 512, 7);
  ctx.fillStyle = accentHex;
  ctx.fillRect(360, 4, 130, 5);
  return configureTex(c, 1, 1, true, true);
}

/** Second Sudanese corner grocery signboard (`دكان البركة • مياه • خبز • رصيد`) */
function createShopSignAltTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(512, 160);
  const g = ctx.createLinearGradient(0, 0, 0, 160);
  g.addColorStop(0, '#9f2a2b');
  g.addColorStop(1, '#6f1a1b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 160);
  ctx.fillStyle = '#0c4a6e';
  ctx.fillRect(0, 0, 512, 15);
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 18, 496, 134);
  for (let i = 0; i < 150; i++) {
    ctx.fillStyle = 'rgba(228, 202, 152, 0.08)';
    ctx.fillRect(Math.random() * 512, Math.random() * 160, 10 + Math.random() * 24, 4 + Math.random() * 8);
  }
  ctx.fillStyle = '#fffbeb';
  ctx.font = '800 58px "Cairo", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('دكان البركة', 256, 66);
  const badges: Array<[string, number, string]> = [
    ['تموينات', 90, '#78350f'],
    ['مياه باردة', 216, '#0c4a6e'],
    ['شاي • سكر', 346, '#14532d'],
    ['رصيد', 440, '#451a03'],
  ];
  ctx.font = '700 19px "Cairo", sans-serif';
  for (const [label, bx, bg] of badges) {
    const bw = Math.max(66, label.length * 10 + 22);
    ctx.fillStyle = bg;
    ctx.fillRect(bx - bw / 2, 106, bw, 32);
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx - bw / 2, 106, bw, 32);
    ctx.fillStyle = '#fef3c7';
    ctx.fillText(label, bx, 123);
  }
  return configureTex(c, 1, 1, true, true);
}

/** Authentic interlocking Khartoum cement brick pavers (إنترلوك) with dusty weathered mortar seams */
function createInterlockSidewalkTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(512, 512);
  ctx.fillStyle = '#9f8c70';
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
      const isDusty = (row * 3 + col * 5) % 6 === 0;
      ctx.fillStyle = isDusty ? '#b6a184' : isWarm ? '#c29e7d' : isLight ? '#d1c0a5' : '#c6b396';
      ctx.fillRect(bx + 2, by + 2, brickW - 4, brickH - 4);
      // Subtle top bevel & worn grit
      ctx.fillStyle = 'rgba(255,246,226,0.16)';
      ctx.fillRect(bx + 2, by + 2, brickW - 4, 3);
      ctx.fillStyle = 'rgba(92,74,52,0.3)';
      ctx.fillRect(bx + 2, by + brickH - 4, brickW - 4, 2);
    }
  }
  // Fine desert sand & dust speckles settled into pavers and seams
  for (let i = 0; i < 2400; i++) {
    const rx = hash2(i, 11, 512) * 512;
    const ry = hash2(i, 29, 512) * 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(130,104,72,0.24)' : i % 3 === 1 ? 'rgba(176,150,114,0.22)' : 'rgba(96,80,60,0.16)';
    ctx.fillRect(rx, ry, 2, 2);
  }
  return configureTex(c, 1, 1, true, false);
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

/** Richly detailed stocked Sudanese corner shop shelves backdrop (tins, cartons, oils, spice jars, shelf shadows) */
function createShopGoodsTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(256, 192);
  const bgG = ctx.createLinearGradient(0, 0, 0, 192);
  bgG.addColorStop(0, '#44301f');
  bgG.addColorStop(0.5, '#2b1c12');
  bgG.addColorStop(1, '#1a110b');
  ctx.fillStyle = bgG;
  ctx.fillRect(0, 0, 256, 192);
  // Subtle warm fluorescent wall wash near top center
  const wash = ctx.createRadialGradient(128, 18, 6, 128, 42, 120);
  wash.addColorStop(0, 'rgba(255, 226, 168, 0.34)');
  wash.addColorStop(1, 'rgba(255, 226, 168, 0)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, 256, 120);
  const colors = ['#d97706', '#b91c1c', '#15803d', '#1d4ed8', '#e5e0d5', '#ca8a04', '#c2410c', '#0f766e', '#7c2d12'];
  const labelCols = ['#fef08a', '#f8fafc', '#fde68a', '#bae6fd'];
  for (let row = 0; row < 4; row++) {
    const sy = 14 + row * 44;
    // Deep under-shelf shadow
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(6, sy + 33, 244, 6);
    // Wooden plank shelf with highlight lip
    ctx.fillStyle = '#6f482b';
    ctx.fillRect(6, sy + 27, 244, 7);
    ctx.fillStyle = '#8b603b';
    ctx.fillRect(6, sy + 27, 244, 2);
    let x = 12;
    let idx = row * 7;
    while (x < 236) {
      const w = 11 + ((idx * 5) % 9);
      const h = 15 + ((idx * 3 + row * 4) % 11);
      const isBottle = row === 2 && idx % 2 === 0;
      const col = colors[idx % colors.length];
      if (isBottle) {
        ctx.fillStyle = col;
        ctx.fillRect(x + 2, sy + 27 - h, w - 4, h);
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(x + 3, sy + 25 - h, w - 6, 3);
      } else {
        ctx.fillStyle = col;
        ctx.fillRect(x, sy + 27 - h, w, h);
        // Printed label stripe across cartons/tins
        ctx.fillStyle = labelCols[idx % labelCols.length];
        ctx.fillRect(x + 1, sy + 27 - Math.floor(h * 0.65), w - 2, Math.max(3, Math.floor(h * 0.28)));
        // Crisp side shading
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(x + w - 2, sy + 27 - h, 2, h);
      }
      x += w + 2 + (idx % 3);
      idx++;
    }
  }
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

/** Authentic plain everyday Sudanese Khartoum license plate (`السودان | خ 4 • 28419`) — NO flag */
function createLicensePlateTexture(
  code: string,
  stateCode = 'خ 4',
  bgHex = '#f6f2e8',
  accentHex = '#1e3a5f'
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
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 498, 178);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 16, 480, 160);
  // Plain white-cream header band with crisp black hairline divider (no national flag)
  ctx.fillStyle = '#efeae0';
  ctx.fillRect(16, 16, 480, 44);
  ctx.fillStyle = '#111827';
  ctx.fillRect(16, 58, 480, 4);
  ctx.fillStyle = '#111827';
  ctx.font = '900 28px "Cairo", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('السودان', 330, 38);
  ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText('SUDAN', 88, 39);
  // Left Khartoum state code box (`خ 4` private / `خ 3` taxi / `خ 2` utility)
  ctx.fillStyle = accentHex;
  ctx.fillRect(18, 62, 134, 114);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 60px "Cairo", sans-serif';
  ctx.fillText(stateCode, 85, 121);
  // Bold vertical divider line
  ctx.fillStyle = '#111827';
  ctx.fillRect(152, 18, 5, 160);
  // Main extra-bold stamped plate digits with crisp embossed offset
  ctx.textAlign = 'center';
  ctx.font = '900 94px "Plus Jakarta Sans", monospace';
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillText(code, 330, 121);
  ctx.fillStyle = '#07090d';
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
  ctx.fillStyle = 'rgba(182, 152, 108, 0.065)';
  ctx.fillRect(0, 0, 512, 192);
  return configureTex(c, 1, 1, true, true);
}

/** Authentic Sudanese GREEN Raksha license plate (`خ ر | 1402`) matching reference photo */
function createRakshaGreenPlateTexture(digits: string): THREE.CanvasTexture {
  const [c, ctx] = makeTexCanvas(512, 192);
  // Rich authentic Sudan green enamel base
  ctx.fillStyle = '#0d6f3b';
  ctx.fillRect(0, 0, 512, 192);
  const sheen = ctx.createLinearGradient(0, 0, 0, 192);
  sheen.addColorStop(0, 'rgba(255,255,255,0.18)');
  sheen.addColorStop(0.55, 'rgba(255,255,255,0.0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 512, 192);
  // Crisp white stamped outer border
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 12;
  ctx.strokeRect(8, 8, 496, 176);
  ctx.strokeStyle = '#064e3b';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, 476, 156);
  // Vertical divider separating `خ ر` code from registration number
  ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.fillRect(166, 20, 6, 152);
  // Bold white Arabic `خ ر` badge (Khartoum Raksha)
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 3;
  ctx.font = '900 72px "Cairo", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('خ ر', 92, 99);
  // Crisp extra-bold white embossed number digits
  ctx.font = '900 104px "Plus Jakarta Sans", monospace';
  ctx.fillText(digits, 336, 102);
  ctx.shadowBlur = 0;
  // Subtle Khartoum dust & mounting bolts
  ctx.fillStyle = '#d1d5db';
  for (const [rx, ry] of [
    [32, 34],
    [480, 34],
    [32, 158],
    [480, 158],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(182, 152, 108, 0.06)';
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

/** Realistic automotive wheel face texture (spokes, lug nuts, recessed brake drum, and iconic Raksha whitewall dish!) */
function createWheelFaceTexture(
  style: 'hilux' | 'corolla' | 'raksha' | 'raksha_plain'
): THREE.CanvasTexture {
  const S = 256;
  const [c, ctx] = makeTexCanvas(S, S);
  const cx = S / 2;
  const cy = S / 2;
  ctx.fillStyle = '#181a1d';
  ctx.fillRect(0, 0, S, S);
  // Rubber sidewall outer ring with subtle tread dust tint
  ctx.beginPath();
  ctx.arc(cx, cy, 125, 0, Math.PI * 2);
  ctx.fillStyle = '#1f2226';
  ctx.fill();
  ctx.strokeStyle = '#33363b';
  ctx.lineWidth = 7;
  ctx.stroke();

  if (style === 'raksha' || style === 'raksha_plain') {
    if (style === 'raksha') {
      // Iconic bright whitewall tire ring matching the reference Sudanese Raksha photo!
      ctx.beginPath();
      ctx.arc(cx, cy, 98, 0, Math.PI * 2);
      ctx.strokeStyle = '#edece6';
      ctx.lineWidth = 14;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 91, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(40,40,42,0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    // Deep-dish brushed chrome / silver convex hubcap dome
    const rg = ctx.createRadialGradient(cx - 12, cy - 16, 10, cx, cy, 82);
    if (style === 'raksha') {
      rg.addColorStop(0, '#f8fafc');
      rg.addColorStop(0.28, '#cbd5e1');
      rg.addColorStop(0.62, '#64748b');
      rg.addColorStop(0.86, '#94a3b8');
      rg.addColorStop(1, '#334155');
    } else {
      rg.addColorStop(0, '#9aa3ad');
      rg.addColorStop(0.55, '#6c757d');
      rg.addColorStop(1, '#343a40');
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 82, 0, Math.PI * 2);
    ctx.fillStyle = rg;
    ctx.fill();
    // Crisp specular crescent ring on convex metal dish
    ctx.beginPath();
    ctx.arc(cx, cy, 62, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 4;
    ctx.stroke();
    // Center grease cap boss
    ctx.beginPath();
    ctx.arc(cx, cy, 17, 0, Math.PI * 2);
    ctx.fillStyle = style === 'raksha' ? '#e2e8f0' : '#555d66';
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Subtle road dust rim patina on plain older variant
    if (style === 'raksha_plain') {
      ctx.fillStyle = 'rgba(164,132,92,0.18)';
      ctx.beginPath();
      ctx.arc(cx, cy, 98, 0, Math.PI * 2);
      ctx.fill();
    }
    return configureTex(c, 1, 1, true, true);
  }

  // Alloy/steel rim barrel for Hilux & Corolla
  ctx.beginPath();
  ctx.arc(cx, cy, 88, 0, Math.PI * 2);
  const rg = ctx.createRadialGradient(cx, cy, 16, cx, cy, 88);
  rg.addColorStop(0, '#5b6675');
  rg.addColorStop(0.45, '#e2e8f0');
  rg.addColorStop(0.86, '#94a3b8');
  rg.addColorStop(1, '#334155');
  ctx.fillStyle = rg;
  ctx.fill();
  // Dark ventilated cutouts / spokes exposing brake rotor shadow
  ctx.fillStyle = '#11151b';
  if (style === 'hilux') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * 54, cy + Math.sin(a) * 54);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(0, 0, 19, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * 54, cy + Math.sin(a) * 54);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(-14, -22);
      ctx.lineTo(18, -11);
      ctx.lineTo(18, 11);
      ctx.lineTo(-14, 22);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  // Center hubcap + chrome lug nuts
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.fillStyle = '#94a3b8';
  ctx.fill();
  ctx.strokeStyle = '#f1f5f9';
  ctx.lineWidth = 3;
  ctx.stroke();
  const lugs = style === 'hilux' ? 6 : 5;
  ctx.fillStyle = '#f8fafc';
  for (let i = 0; i < lugs; i++) {
    const a = (i / lugs) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18, 3.6, 0, Math.PI * 2);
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
    pillarLanternMat,
    anisotropy,
  } = opts;
  activeExteriorAniso = Math.max(1, Math.min(16, anisotropy ?? 8));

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
  const southDirtRoadTex = trackedTex(createSudaneseDirtRoadTexture());
  const dirtJunctionTex = trackedTex(createDirtJunctionTransitionTexture());
  const curvedDustTurnTex = trackedTex(createCurvedDustTurnTexture());
  const interlockSandEastTex = trackedTex(createInterlockSandCoverTexture(true));
  const interlockSandEdgeTex = trackedTex(createInterlockSandCoverTexture(false));
  const dustPuffTex = trackedTex(createDustPuffTexture());
  const dirtVergeTex = trackedTex(createDirtVergeTexture());
  const neemFoliageTex = trackedTex(createNeemFoliageTexture());
  const usharLeafTex = trackedTex(createUsharLeafTexture());
  const breezeBlockTex = trackedTex(createSudaneseBreezeBlockTexture());
  const speedBumpTex = trackedTex(createSpeedBumpTexture());
  const redBrickTex = trackedTex(createSudaneseRedBrickTexture());
  const engineLouverTex = trackedTex(createEngineLouverTexture());
  const rakshaDashTex = trackedTex(createRakshaDashTexture());
  const sidewalkTex = trackedTex(createInterlockSidewalkTexture());
  const shopSignTex = trackedTex(createShopSignTexture());
  const shopSignAltTex = trackedTex(createShopSignAltTexture());
  const shopPlacardTex = trackedTex(createShopPlacardTexture('ثلج • بارد', 'رصيد • غاز', '#0f4c5c', '#fde047'));
  const shopPlacardAltTex = trackedTex(createShopPlacardTexture('مياه • خبز', 'شاي • سكر', '#7f1d1d', '#fde68a'));
  const shopGoodsTex = trackedTex(createShopGoodsTexture());
  const rakshaNoseGrilleTex = trackedTex(createRakshaNoseGrilleTexture());
  const rakshaSeatLeopardTex = trackedTex(createRakshaSeatTexture('leopard'));
  const rakshaSeatBlackTex = trackedTex(createRakshaSeatTexture('black_quilt'));
  const rakshaSeatCamelTex = trackedTex(createRakshaSeatTexture('camel'));
  const rakshaSeatMaroonTex = trackedTex(createRakshaSeatTexture('maroon'));
  const rakshaNumTexes = [
    trackedTex(createRakshaSideNumberTexture('١٤٠٢', '#f8fafc')),
    trackedTex(createRakshaSideNumberTexture('٥١٨', '#fef08a')),
    trackedTex(createRakshaSideNumberTexture('٣٧٤', '#f8fafc')),
    trackedTex(createRakshaSideNumberTexture('٨٢٩', '#fde68a')),
    trackedTex(createRakshaSideNumberTexture('٢٠٦', '#f1f5f9')),
    trackedTex(createRakshaSideNumberTexture('٦٤١', '#fef08a')),
    trackedTex(createRakshaSideNumberTexture('٩١٥', '#f8fafc')),
  ];
  const hiluxStripeWhiteTex = trackedTex(createHiluxSideStripeTexture('#e5dfd2', '#b91c1c'));
  const hiluxStripeSilverTex = trackedTex(createHiluxSideStripeTexture('#b5bcc3', '#1e3a5f'));
  const hiluxStripeGreyTex = trackedTex(createHiluxSideStripeTexture('#606870', '#2b323a'));
  // Authentic real-world Khartoum building palette (sun-baked lime, dusty cement grey, weathered ochre, muted clay)
  const plasterCreamTex = trackedTex(createWeatheredPlasterTexture('#d1c6b2', 0.22, '#6b553f'));
  const plasterSandTex = trackedTex(createWeatheredPlasterTexture('#c2ad8a', 0.25, '#644b33'));
  const plasterWarmTex = trackedTex(createWeatheredPlasterTexture('#aca498', 0.23, '#524b41')); // Authentic raw Khartoum concrete grey!
  const plasterAlabasterTex = trackedTex(createWeatheredPlasterTexture('#c4b7a2', 0.22, '#64523e'));
  const plasterRoseTex = trackedTex(createWeatheredPlasterTexture('#bd987f', 0.22, '#634032')); // Sun-faded dusty terracotta clay
  const detailedWinTex = trackedTex(createDetailedWindowTexture('#24435e', false));
  const detailedWinWarmTex = trackedTex(createDetailedWindowTexture('#2e4254', true));
  const corrugatedTex = trackedTex(createCorrugatedSheetTexture());
  const rollShutterTex = trackedTex(createRollShutterTexture());
  // Authentic green Sudanese Raksha plates (`خ ر` + number) matching reference photo!
  const plateRakshaTex = trackedTex(createRakshaGreenPlateTexture('1402'));
  const plateRakshaTex2 = trackedTex(createRakshaGreenPlateTexture('5183'));
  const plateRakshaTex3 = trackedTex(createRakshaGreenPlateTexture('3749'));
  const plateRakshaTex4 = trackedTex(createRakshaGreenPlateTexture('8294'));
  // Authentic Sudanese Khartoum car plates (`خ 4` private, `خ 3` commercial/taxi, `خ 2` utility/work)
  const plateCarTex = trackedTex(createLicensePlateTexture('28419', 'خ 4', '#fbf8f1', '#0c4a6e'));
  const plateCarTex2 = trackedTex(createLicensePlateTexture('54107', 'خ 3', '#fbf8f1', '#9a3412'));
  const plateCarTex3 = trackedTex(createLicensePlateTexture('90362', 'خ 4', '#fbf8f1', '#0c4a6e'));
  const plateAmbTex = trackedTex(createLicensePlateTexture('71408', 'خ 2', '#fbf8f1', '#14532d'));
  const carWhitePaintTex = trackedTex(createVehiclePaintTexture('#e8e4db', 0.22));
  const carSilverPaintTex = trackedTex(createVehiclePaintTexture('#b9c1c9', 0.2));
  const carBeigePaintTex = trackedTex(createVehiclePaintTexture('#cbb99a', 0.26));
  const carMaroonPaintTex = trackedTex(createVehiclePaintTexture('#6c242b', 0.22));
  const carNavyPaintTex = trackedTex(createVehiclePaintTexture('#1e3148', 0.24));
  const carGreyPaintTex = trackedTex(createVehiclePaintTexture('#5b626a', 0.28));
  const hiluxTailWhiteTex = trackedTex(createHiluxTailgateTexture('#e8e4db'));
  const hiluxTailSilverTex = trackedTex(createHiluxTailgateTexture('#b9c1c9'));
  const hiluxTailGreyTex = trackedTex(createHiluxTailgateTexture('#5b626a'));
  const pickupGrilleTex = trackedTex(createCarGrilleTexture(true));
  const sedanGrilleTex = trackedTex(createCarGrilleTexture(false));
  const wheelHiluxTex = trackedTex(createWheelFaceTexture('hilux'));
  const wheelCorollaTex = trackedTex(createWheelFaceTexture('corolla'));
  const wheelRakshaTex = trackedTex(createWheelFaceTexture('raksha'));
  const wheelRakshaPlainTex = trackedTex(createWheelFaceTexture('raksha_plain'));
  const autoGlassTex = trackedTex(createAutoGlassTexture());
  const chevronTapeTex = trackedTex(createChevronTapeTexture());
  const stonePlinthTex = trackedTex(createStonePlinthTexture());
  const solarSlabTex = trackedTex(createWeatheredSolarSlabTexture());
  const sugarSackTex = trackedTex(createSugarSackTexture());
  const onionSackTex = trackedTex(createOnionSackTexture());
  const palmFrondTex = trackedTex(createDatePalmFrondTexture());

  const desertGroundMat = trackMat(makeMat({ map: earthTex, roughness: 0.96, metalness: 0.0 }));
  const unifiedRoadMat = makeRoadMat(1, 1);
  const southDirtRoadMat = trackMat(
    makeMat({
      map: southDirtRoadTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.99,
      metalness: 0.0,
      envMapIntensity: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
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
  const dirtJunctionMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: dirtJunctionTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.97,
      metalness: 0.0,
      envMapIntensity: 0.28,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  const curvedDustTurnMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: curvedDustTurnTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.98,
      metalness: 0.0,
      envMapIntensity: 0.25,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  const interlockSandEastMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: interlockSandEastTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.99,
      metalness: 0.0,
      envMapIntensity: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  const interlockSandEdgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: interlockSandEdgeTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.99,
      metalness: 0.0,
      envMapIntensity: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  const dirtVergeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: dirtVergeTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.98,
      metalness: 0.0,
      envMapIntensity: 0.16,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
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

  const sidewalkMat = trackMat(makeMat({ map: sidewalkTex, color: 0xbcb09e, roughness: 0.94, metalness: 0.01, envMapIntensity: 0.18 }));
  const southSidewalkMat = trackMat(
    makeMat({ map: sidewalkTex, color: 0xa18e74, roughness: 0.98, metalness: 0.0, envMapIntensity: 0.08 })
  );
  const curbConcreteMat = trackMat(makeMat({ color: 0xa6967d, roughness: 0.95, metalness: 0.0 }));
  const stonePlinthMat = trackMat(
    makeMat({ map: stonePlinthTex, bumpMap: textures.stuccoBump, bumpScale: 0.032, roughness: 0.94 })
  );
  // Authentic dusty Sudanese Black & White painted curbstones for clinic sidewalk
  const curbBlackMat = trackMat(makeMat({ color: 0x262626, roughness: 0.92, metalness: 0.01 }));
  const curbWhiteMat = trackMat(makeMat({ color: 0xcfc6b6, roughness: 0.94, metalness: 0.0 }));
  const curbCreamMat = trackMat(makeMat({ color: 0xc6baa6, roughness: 0.94, metalness: 0.0 }));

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
  const shopSignAltMat = trackMat(
    makeMat({ map: shopSignAltTex, emissive: 0x451212, emissiveIntensity: 0.1, roughness: 0.5 })
  );
  const shopPlacardMat = trackMat(makeMat({ map: shopPlacardTex, roughness: 0.65 }));
  const shopPlacardAltMat = trackMat(makeMat({ map: shopPlacardAltTex, roughness: 0.65 }));
  const shopGoodsMat = trackMat(
    makeMat({ map: shopGoodsTex, emissive: 0xffe4b5, emissiveIntensity: 0.14, roughness: 0.72 })
  );

  // Photo-accurate Raksha paint materials (weathered paint maps so every Raksha differs in color AND condition!)
  const rakshaYellowPaintTex = trackedTex(createVehiclePaintTexture('#f0a818', 0.14));
  const rakshaYellowDustyTex = trackedTex(createVehiclePaintTexture('#dea028', 0.36));
  const rakshaBlackPaintTex = trackedTex(createVehiclePaintTexture('#1e2126', 0.2));
  const rakshaGreenPaintTex = trackedTex(createVehiclePaintTexture('#0e6b42', 0.22));
  const rakshaNavyPaintTex = trackedTex(createVehiclePaintTexture('#1a3958', 0.28));
  const rakshaMaroonPaintTex = trackedTex(createVehiclePaintTexture('#6c1d24', 0.34));
  const rakshaTealPaintTex = trackedTex(createVehiclePaintTexture('#136b66', 0.3));

  const rakshaYellowMat = trackMat(makeMat({ map: rakshaYellowPaintTex, roughness: 0.28, metalness: 0.22, envMapIntensity: 1.05 }));
  const rakshaYellowDustyMat = trackMat(makeMat({ map: rakshaYellowDustyTex, roughness: 0.44, metalness: 0.14, envMapIntensity: 0.78 }));
  const rakshaBlackMat = trackMat(makeMat({ map: rakshaBlackPaintTex, roughness: 0.26, metalness: 0.34, envMapIntensity: 1.12 }));
  const rakshaGreenMat = trackMat(makeMat({ map: rakshaGreenPaintTex, roughness: 0.34, metalness: 0.2, envMapIntensity: 0.96 }));
  const rakshaNavyMat = trackMat(makeMat({ map: rakshaNavyPaintTex, roughness: 0.38, metalness: 0.18, envMapIntensity: 0.88 }));
  const rakshaMaroonMat = trackMat(makeMat({ map: rakshaMaroonPaintTex, roughness: 0.42, metalness: 0.16, envMapIntensity: 0.82 }));
  const rakshaTealMat = trackMat(makeMat({ map: rakshaTealPaintTex, roughness: 0.4, metalness: 0.16, envMapIntensity: 0.86 }));

  const rakshaNoseGrilleMat = trackMat(makeMat({ map: rakshaNoseGrilleTex, roughness: 0.56, metalness: 0.12 }));
  const rakshaPlasticBlackMat = trackMat(makeMat({ color: 0x181a1d, roughness: 0.68, metalness: 0.08 }));
  const rakshaCanopyBlackMat = trackMat(makeMat({ color: 0x1c1e22, bumpMap: textures.fabricWeaveBump, bumpScale: 0.018, roughness: 0.86, metalness: 0.03, side: THREE.DoubleSide }));
  const rakshaCanopyDustyMat = trackMat(makeMat({ color: 0x35373b, bumpMap: textures.fabricWeaveBump, bumpScale: 0.022, roughness: 0.93, metalness: 0.01, side: THREE.DoubleSide }));
  const rakshaCanopyGreenMat = trackMat(makeMat({ color: 0x143e2d, bumpMap: textures.fabricWeaveBump, bumpScale: 0.018, roughness: 0.89, metalness: 0.02, side: THREE.DoubleSide }));
  const rakshaCanopyNavyMat = trackMat(makeMat({ color: 0x1d2b3b, bumpMap: textures.fabricWeaveBump, bumpScale: 0.018, roughness: 0.9, metalness: 0.02, side: THREE.DoubleSide }));
  const rakshaCanopyBrownMat = trackMat(makeMat({ color: 0x3a2a20, bumpMap: textures.fabricWeaveBump, bumpScale: 0.02, roughness: 0.92, metalness: 0.01, side: THREE.DoubleSide }));

  const rakshaSeatLeopardMat = trackMat(makeMat({ map: rakshaSeatLeopardTex, roughness: 0.92, metalness: 0.02 }));
  const rakshaSeatBlackMat = trackMat(makeMat({ map: rakshaSeatBlackTex, roughness: 0.72, metalness: 0.06 }));
  const rakshaSeatCamelMat = trackMat(makeMat({ map: rakshaSeatCamelTex, roughness: 0.76, metalness: 0.04 }));
  const rakshaSeatMaroonMat = trackMat(makeMat({ map: rakshaSeatMaroonTex, roughness: 0.82, metalness: 0.03 }));
  const rakshaNumMats = rakshaNumTexes.map((t) =>
    trackMat(
      new THREE.MeshBasicMaterial({
        map: t,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    )
  );
  const wheelRakshaFaceMat = trackMat(makeMat({ map: wheelRakshaTex, roughness: 0.44, metalness: 0.42 }));
  const wheelRakshaPlainFaceMat = trackMat(makeMat({ map: wheelRakshaPlainTex, roughness: 0.62, metalness: 0.3 }));

  // Diverse fleet: classic Yellow (clean & dusty), Black, Emerald Green, Maroon, Navy, Teal — matching reference photo!
  const rakshaLiveries: Array<{
    body: THREE.MeshStandardMaterial;
    canopy: THREE.MeshStandardMaterial;
    seat: THREE.MeshStandardMaterial;
    wheelFace: THREE.MeshStandardMaterial;
    numMat: THREE.MeshBasicMaterial;
    hasBumper: boolean;
    hasRainCurtain: boolean;
    hasRack: boolean;
    greenPlate: boolean;
  }> = [
    // 0: Hero Yellow Bajaj RE (photo-exact match! leopard seats, black canopy, whitewall, ١٤٠٢, clean nose)
    { body: rakshaYellowMat, canopy: rakshaCanopyBlackMat, seat: rakshaSeatLeopardMat, wheelFace: wheelRakshaFaceMat, numMat: rakshaNumMats[0], hasBumper: false, hasRainCurtain: false, hasRack: false, greenPlate: true },
    // 1: Classic Deep Black Raksha (camel seats, dusty charcoal canopy, whitewall, ٥١٨)
    { body: rakshaBlackMat, canopy: rakshaCanopyDustyMat, seat: rakshaSeatCamelMat, wheelFace: wheelRakshaFaceMat, numMat: rakshaNumMats[1], hasBumper: true, hasRainCurtain: true, hasRack: false, greenPlate: false },
    // 2: Emerald Green Raksha (dark quilted seats, dark green canopy, whitewall, ٣٧٤)
    { body: rakshaGreenMat, canopy: rakshaCanopyGreenMat, seat: rakshaSeatBlackMat, wheelFace: wheelRakshaFaceMat, numMat: rakshaNumMats[2], hasBumper: false, hasRainCurtain: false, hasRack: true, greenPlate: false },
    // 3: Weathered Dusty Yellow Workhorse (leopard seats, sun-faded dusty canopy, plain steel wheels, ٨٢٩)
    { body: rakshaYellowDustyMat, canopy: rakshaCanopyDustyMat, seat: rakshaSeatLeopardMat, wheelFace: wheelRakshaPlainFaceMat, numMat: rakshaNumMats[3], hasBumper: true, hasRainCurtain: true, hasRack: false, greenPlate: true },
    // 4: Oxblood Maroon Raksha (maroon plush seats, weathered brown/black canopy, plain wheels, ٢٠٦)
    { body: rakshaMaroonMat, canopy: rakshaCanopyBrownMat, seat: rakshaSeatMaroonMat, wheelFace: wheelRakshaPlainFaceMat, numMat: rakshaNumMats[4], hasBumper: false, hasRainCurtain: true, hasRack: false, greenPlate: false },
    // 5: Dusty Navy Raksha (black quilted seats, faded navy canopy, whitewall, ٦٤١)
    { body: rakshaNavyMat, canopy: rakshaCanopyNavyMat, seat: rakshaSeatBlackMat, wheelFace: wheelRakshaFaceMat, numMat: rakshaNumMats[5], hasBumper: true, hasRainCurtain: false, hasRack: true, greenPlate: false },
    // 6: Faded Teal Raksha (camel seats, black canopy, plain wheels, ٩١٥)
    { body: rakshaTealMat, canopy: rakshaCanopyBlackMat, seat: rakshaSeatCamelMat, wheelFace: wheelRakshaPlainFaceMat, numMat: rakshaNumMats[6], hasBumper: false, hasRainCurtain: false, hasRack: false, greenPlate: false },
  ];
  const tireMat = trackMat(makeMat({ color: 0x181b1f, roughness: 0.94, metalness: 0.02 }));
  const rimMat = trackMat(makeMat({ color: 0xd0d7e0, roughness: 0.22, metalness: 0.86 }));
  const chromeMat = trackMat(makeMat({ color: 0xeaf0f6, roughness: 0.14, metalness: 0.95 }));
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
  const carWhiteMat = makeCarPaintMat(carWhitePaintTex, 0.3, 0.16, 1.0);
  const carSilverMat = makeCarPaintMat(carSilverPaintTex, 0.24, 0.56, 1.18);
  const carBeigeMat = makeCarPaintMat(carBeigePaintTex, 0.32, 0.24, 0.98);
  const carMaroonMat = makeCarPaintMat(carMaroonPaintTex, 0.28, 0.36, 1.08);
  const carNavyMat = makeCarPaintMat(carNavyPaintTex, 0.27, 0.38, 1.12);
  const carGreyMat = makeCarPaintMat(carGreyPaintTex, 0.32, 0.42, 1.05);
  const carTaxiYellowMat = trackMat(makeMat({ map: carWhitePaintTex, color: 0xeeb024, roughness: 0.32, metalness: 0.14, envMapIntensity: 1.0 }));
  const carTealMat = trackMat(makeMat({ map: carWhitePaintTex, color: 0x206878, roughness: 0.28, metalness: 0.38, envMapIntensity: 1.08 }));
  const carOliveMat = trackMat(makeMat({ map: carWhitePaintTex, color: 0x526149, roughness: 0.36, metalness: 0.22, envMapIntensity: 0.96 }));
  const carSkyMat = trackMat(makeMat({ map: carWhitePaintTex, color: 0x6ea3bf, roughness: 0.27, metalness: 0.36, envMapIntensity: 1.08 }));
  const carSandMat = trackMat(makeMat({ map: carWhitePaintTex, color: 0xcab082, roughness: 0.34, metalness: 0.2, envMapIntensity: 0.96 }));
  const hiluxTailWhiteMat = trackMat(makeMat({ map: hiluxTailWhiteTex, roughness: 0.32, metalness: 0.16, envMapIntensity: 0.98 }));
  const hiluxTailSilverMat = trackMat(makeMat({ map: hiluxTailSilverTex, roughness: 0.26, metalness: 0.52, envMapIntensity: 1.15 }));
  const hiluxTailGreyMat = trackMat(makeMat({ map: hiluxTailGreyTex, roughness: 0.32, metalness: 0.42, envMapIntensity: 1.05 }));
  const hiluxStripeWhiteMat = trackMat(makeMat({ map: hiluxStripeWhiteTex, roughness: 0.34, metalness: 0.14 }));
  const hiluxStripeSilverMat = trackMat(makeMat({ map: hiluxStripeSilverTex, roughness: 0.28, metalness: 0.46 }));
  const hiluxStripeGreyMat = trackMat(makeMat({ map: hiluxStripeGreyTex, roughness: 0.34, metalness: 0.4 }));
  const pickupGrilleMat = trackMat(makeMat({ map: pickupGrilleTex, roughness: 0.32, metalness: 0.56 }));
  const sedanGrilleMat = trackMat(makeMat({ map: sedanGrilleTex, roughness: 0.3, metalness: 0.6 }));
  const wheelHiluxFaceMat = trackMat(makeMat({ map: wheelHiluxTex, roughness: 0.46, metalness: 0.46 }));
  const wheelCorollaFaceMat = trackMat(makeMat({ map: wheelCorollaTex, roughness: 0.4, metalness: 0.56 }));
  const bedLinerMat = trackMat(makeMat({ color: 0x1c2025, roughness: 0.93, metalness: 0.08 }));
  const interiorDarkMat = trackMat(makeMat({ color: 0x15181d, roughness: 0.92, metalness: 0.04 }));
  const interiorSeatMat = trackMat(makeMat({ color: 0x262a31, roughness: 0.86, metalness: 0.02 }));
  // Translucent glossy automotive glass revealing interior cabin seats & steering silhouette!
  const carGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x173147,
      map: autoGlassTex,
      roughness: 0.06,
      metalness: 0.42,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      envMapIntensity: 1.35,
      side: THREE.DoubleSide,
    })
  );
  // Clear slightly sky-tinted Raksha windshield (see handles, dashboard & leopard seat through it like the photo!)
  const rakshaGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb9d6ea,
      roughness: 0.05,
      metalness: 0.22,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      envMapIntensity: 1.35,
      side: THREE.DoubleSide,
    })
  );
  const chevronTapeMat = trackMat(makeMat({ map: chevronTapeTex, roughness: 0.36, metalness: 0.12 }));
  const beaconRedMat = trackMat(
    makeMat({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.35, roughness: 0.22 })
  );
  const beaconBlueMat = trackMat(
    makeMat({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 0.35, roughness: 0.22 })
  );
  const headlightMat = trackMat(
    makeMat({ color: 0xfefce8, emissive: 0xfef08a, emissiveIntensity: 0.55, roughness: 0.1, metalness: 0.3 })
  );
  const amberMat = trackMat(makeMat({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.36, roughness: 0.2 }));
  const taillightMat = trackMat(
    makeMat({ color: 0xc81e1e, emissive: 0xef4444, emissiveIntensity: 0.38, roughness: 0.2 })
  );
  const reverseLightMat = trackMat(makeMat({ color: 0xf1f5f9, emissive: 0xe2e8f0, emissiveIntensity: 0.2, roughness: 0.16 }));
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
  const plateCarMat = makePlateMat(plateCarTex);
  const plateCarMat2 = makePlateMat(plateCarTex2);
  const plateCarMat3 = makePlateMat(plateCarTex3);
  const plateAmbMat = makePlateMat(plateAmbTex);
  const streetLampGlowMat = trackMat(
    makeMat({ color: 0xfff3d0, emissive: 0xf59e0b, emissiveIntensity: 0.18, roughness: 0.28 })
  );
  const utilityConcreteMat = trackMat(makeMat({ color: 0xa89d8b, roughness: 0.9 }));
  const shrubLeafMat = trackMat(makeMat({ color: 0x366d32, roughness: 0.85 }));
  const bougMagentaMat = trackMat(makeMat({ color: 0xc82b6e, roughness: 0.78 }));
  const bougCoralMat = trackMat(makeMat({ color: 0xe05d4e, roughness: 0.78 }));
  const bougPinkMat = trackMat(makeMat({ color: 0xe56ba2, roughness: 0.78 }));
  const solarPadConcreteMat = trackMat(makeMat({ map: solarSlabTex, color: 0xe6dccb, roughness: 0.96, metalness: 0.0 }));
  const sugarSackMat = trackMat(makeMat({ map: sugarSackTex, roughness: 0.92, metalness: 0.0 }));
  const onionSackMat = trackMat(makeMat({ map: onionSackTex, roughness: 0.86, metalness: 0.0 }));
  const charcoalSackMat = trackMat(makeMat({ color: 0x1e1d1c, roughness: 0.95, metalness: 0.02 }));
  const palmFrondMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: palmFrondTex,
      color: 0xd0d4b6,
      alphaTest: 0.3,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.0,
    })
  );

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
  // Authentic unpaved Sudanese dirt road (`شارع جنوبي ترابي / ردمية`) along South Street (z = 23.6..27.8)
  const addDirtRoadPatch = (cx: number, cz: number, w: number, d: number) => {
    const geom = trackGeom(new THREE.PlaneGeometry(w, d));
    geom.rotateX(-Math.PI / 2);
    const pos = geom.attributes.position as THREE.BufferAttribute;
    const uv = geom.attributes.uv as THREE.BufferAttribute;
    const TILE_X = 9.0;
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + cx;
      const wz = pos.getZ(i) + cz;
      // Map full road width cleanly onto V = 0..1 so tire ruts & dusty shoulders align automatically!
      const v = THREE.MathUtils.clamp((wz - (cz - d * 0.5)) / d, 0, 1);
      uv.setXY(i, wx / TILE_X, v);
    }
    uv.needsUpdate = true;
    const mesh = new THREE.Mesh(geom, southDirtRoadMat);
    mesh.position.set(cx, 0.022, cz);
    mesh.renderOrder = 2;
    mesh.receiveShadow = true;
    root.add(mesh);
  };
  addDirtRoadPatch(-19.55, 25.7, 18.8, 4.9);
  addDirtRoadPatch(11.25, 25.7, 34.8, 4.9);
  addDirtRoadPatch(43.65, 25.7, 18.8, 4.9);

  // Seamless 1x1 NON-TILED organic eroded asphalt-to-dirt transition aprons (`تقاطع الزلط مع الشارع الفرعي`)
  // U=0 sits buried on dirt side; U=1 feathers naturally into tire-tracked dust & crumbled bitumen over tarmac!
  const addDirtJunctionApron = (seamX: number, dirTowardAsphalt: 1 | -1, dirtOver: number, tarmacOver: number, totalD = 6.2) => {
    const totalW = dirtOver + tarmacOver;
    const cx = seamX + dirTowardAsphalt * ((tarmacOver - dirtOver) * 0.5);
    const geom = trackGeom(new THREE.PlaneGeometry(totalW, totalD));
    geom.rotateX(-Math.PI / 2);
    const uv = geom.attributes.uv as THREE.BufferAttribute;
    const pos = geom.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i) / totalW + 0.5; // 0 = west, 1 = east
      const lz = pos.getZ(i) / totalD + 0.5; // 0 = north, 1 = south
      const u = dirTowardAsphalt > 0 ? lx : 1 - lx;
      uv.setXY(i, u, lz);
    }
    uv.needsUpdate = true;
    const mesh = new THREE.Mesh(geom, dirtJunctionMat);
    mesh.position.set(cx, 0.028, 25.7);
    mesh.renderOrder = 3;
    mesh.receiveShadow = true;
    root.add(mesh);
  };
  addDirtJunctionApron(-9.6, 1, 2.2, 2.35, 6.4);
  addDirtJunctionApron(-6.5, -1, 2.2, 2.35, 6.4);
  // Wider, longer feathered aprons on SE junction so straight vertical tarmac lines completely dissolve!
  addDirtJunctionApron(29.0, 1, 2.8, 3.65, 7.6);
  addDirtJunctionApron(33.8, -1, 2.8, 3.55, 7.6);

  // Faint curved wheel-dust arcs sweeping onto East black asphalt from South dirt street turns
  const northTurnDust = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(3.8, 3.8)), curvedDustTurnMat);
  northTurnDust.rotation.x = -Math.PI / 2;
  northTurnDust.position.set(30.45, 0.025, 24.05);
  northTurnDust.renderOrder = 3;
  root.add(northTurnDust);

  const southTurnDust = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(3.8, 3.8)), curvedDustTurnMat);
  southTurnDust.rotation.x = -Math.PI / 2;
  southTurnDust.rotation.z = Math.PI / 2;
  southTurnDust.position.set(30.45, 0.025, 27.38);
  southTurnDust.renderOrder = 3;
  root.add(southTurnDust);

  // Irregular protruding asphalt tongues (`تكسير وتقدم وتأخر`) breaking up the straight SE road edge completely!
  const brokenTarmacMat = trackMat(makeMat({ color: 0x353334, roughness: 0.94, metalness: 0.02 }));
  const weatheredTarmacMat = trackMat(makeMat({ color: 0x45413e, roughness: 0.96, metalness: 0.01 }));
  const tarmacTongues: Array<[number, number, number, number, number, boolean]> = [
    // West edge (x≈29.0) — jagged slabs jutting far out onto dirt street & receding back unevenly
    [28.15, 23.15, 2.15, 0.95, 0.14, true],
    [27.45, 23.95, 1.75, 0.72, -0.22, false],
    [28.62, 24.55, 1.45, 0.85, 0.08, true],
    [27.72, 25.45, 1.95, 0.68, -0.15, false],
    [28.88, 26.25, 1.25, 0.88, 0.24, true],
    [27.35, 27.05, 2.1, 0.82, -0.11, false],
    [28.35, 27.9, 2.35, 0.95, 0.18, true],
    [26.65, 25.95, 1.05, 0.54, 0.36, false],
    [26.95, 24.65, 0.92, 0.46, -0.31, false],
    // East edge (x≈33.8) — matching irregular broken asphalt creep
    [34.35, 23.45, 1.65, 0.85, -0.16, true],
    [34.85, 24.45, 1.4, 0.74, 0.28, false],
    [33.95, 25.55, 1.5, 0.9, -0.12, true],
    [34.95, 26.6, 1.55, 0.78, 0.19, false],
    [34.25, 27.7, 1.9, 0.92, -0.21, true],
    // Inside junction worn patched asphalt islands peeking through sand
    [30.15, 24.25, 1.35, 0.85, -0.25, false],
    [32.25, 25.85, 1.55, 0.9, 0.16, false],
    [30.65, 27.15, 1.45, 0.75, 0.09, true],
  ];
  for (const [tx, tz, tw, td, trot, dark] of tarmacTongues) {
    const tMesh = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(tw, 0.018, td)),
      dark ? brokenTarmacMat : weatheredTarmacMat
    );
    tMesh.position.set(tx, 0.019, tz);
    tMesh.rotation.y = trot;
    tMesh.receiveShadow = true;
    root.add(tMesh);
  }

  // Scattered small broken bitumen chunks & loose gravel along SE & SW dirt seams
  const brokenTarmacShards: Array<[number, number, number, number, number]> = [
    [28.55, 23.62, 0.58, 0.3, 0.25],
    [26.25, 24.18, 0.48, 0.26, -0.4],
    [27.05, 26.25, 0.44, 0.24, -0.2],
    [28.68, 27.45, 0.62, 0.34, 0.14],
    [26.45, 27.55, 0.52, 0.26, -0.35],
    [29.35, 28.15, 0.68, 0.3, 0.3],
    [33.85, 23.72, 0.54, 0.28, -0.28],
    [35.35, 24.8, 0.44, 0.22, 0.48],
    [35.05, 26.95, 0.5, 0.26, -0.18],
    [34.68, 27.85, 0.46, 0.24, 0.35],
    [-6.15, 24.1, 0.52, 0.3, -0.32],
    [-6.0, 27.15, 0.58, 0.28, 0.22],
    [-9.82, 24.3, 0.46, 0.26, 0.44],
    [-9.9, 26.85, 0.5, 0.28, -0.25],
  ];
  for (const [bx, bz, bw, bd, brot] of brokenTarmacShards) {
    const sh = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(bw, 0.024, bd)), brokenTarmacMat);
    sh.position.set(bx, 0.02, bz);
    sh.rotation.y = brot;
    sh.receiveShadow = true;
    root.add(sh);
  }
  // Layered wind-swept ochre sand incursion sheets creeping unevenly across BOTH straight sides of the SE intersection
  const seJunctionSandMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: dustPuffTex,
      color: 0xc2a376,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      roughness: 0.99,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  const seSandBlankets: Array<[number, number, number, number, number]> = [
    [29.1, 23.35, 3.8, 2.5, 0.24],
    [29.7, 25.25, 4.4, 2.9, -0.18],
    [29.2, 27.35, 4.2, 2.8, 0.14],
    [33.4, 23.85, 3.6, 2.7, -0.22],
    [33.1, 26.25, 4.0, 3.0, 0.19],
    [32.6, 27.95, 4.4, 2.6, -0.12],
    [31.4, 24.9, 3.2, 2.2, 0.31],
    [31.1, 26.9, 3.4, 2.1, -0.28],
    [27.8, 25.6, 3.9, 3.1, 0.08],
    [34.6, 25.7, 3.8, 3.2, -0.15],
  ];
  for (const [sx, sz, sw, sd, sr] of seSandBlankets) {
    const sb = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(sw, sd)), seJunctionSandMat);
    sb.rotation.x = -Math.PI / 2;
    sb.rotation.z = sr;
    sb.position.set(sx, 0.032, sz);
    sb.renderOrder = 3;
    sb.receiveShadow = true;
    root.add(sb);
  }
  // Extra diagonal blown-sand fan creeping onto SE tarmac intersection corner
  const seCornerSand = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(4.8, 4.0)), curvedDustTurnMat);
  seCornerSand.rotation.x = -Math.PI / 2;
  seCornerSand.rotation.z = -Math.PI / 2;
  seCornerSand.position.set(32.8, 0.027, 26.95);
  seCornerSand.renderOrder = 3;
  root.add(seCornerSand);

  // Keep asphalt intersections wide open, flat, and completely clear for Rakshas & cars to turn naturally!

  // Helper: create interlock sidewalk box with TRUE world-space UVs so horizontal & vertical walks never stretch!
  const addInterlockBox = (
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material
  ) => {
    const geom = trackGeom(new THREE.BoxGeometry(w, h, d));
    const uv = geom.attributes.uv as THREE.BufferAttribute;
    const norm = geom.attributes.normal as THREE.BufferAttribute;
    const TILE = 1.65;
    for (let i = 0; i < uv.count; i++) {
      if (Math.abs(norm.getY(i)) > 0.5) {
        uv.setXY(i, (uv.getX(i) * w) / TILE, (uv.getY(i) * d) / TILE);
      } else if (Math.abs(norm.getX(i)) > 0.5) {
        uv.setXY(i, (uv.getX(i) * d) / TILE, (uv.getY(i) * h) / TILE);
      } else {
        uv.setXY(i, (uv.getX(i) * w) / TILE, (uv.getY(i) * h) / TILE);
      }
    }
    uv.needsUpdate = true;
    const m = new THREE.Mesh(geom, mat);
    m.position.set(cx, cy, cz);
    m.receiveShadow = true;
    root.add(m);
    return m;
  };

  // Interlocking brick sidewalks wrapping the clinic compound closely (world-space UVs + realistic sand cover!)
  addInterlockBox(27.9, 0.018, 12.0, 2.2, 0.09, 23.2, sidewalkMat);
  // Natural wind-blown Khartoum sand drifting across East interlock sidewalk (swept lighter right at the clinic gate!)
  const eastSidewalkSand = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(2.22, 23.2)),
    interlockSandEastMat
  );
  eastSidewalkSand.rotation.x = -Math.PI / 2;
  eastSidewalkSand.position.set(27.9, 0.071, 12.0);
  eastSidewalkSand.renderOrder = 4;
  eastSidewalkSand.receiveShadow = true;
  root.add(eastSidewalkSand);

  addInterlockBox(11.3, 0.016, 1.15, 35.4, 0.09, 1.85, sidewalkMat);
  const northSidewalkSand = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(1.86, 35.2)),
    interlockSandEdgeMat
  );
  northSidewalkSand.rotation.x = -Math.PI / 2;
  northSidewalkSand.rotation.z = Math.PI / 2;
  northSidewalkSand.position.set(11.3, 0.069, 1.15);
  northSidewalkSand.renderOrder = 4;
  northSidewalkSand.receiveShadow = true;
  root.add(northSidewalkSand);

  // South clinic sidewalk along the unpaved dirt road: weathered dusty interlock + natural dirt spill (never white/stretched!)
  addInterlockBox(11.3, 0.016, 22.8, 35.4, 0.09, 1.7, southSidewalkMat);
  const southSidewalkSand = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(1.74, 35.2)),
    interlockSandEdgeMat
  );
  southSidewalkSand.rotation.x = -Math.PI / 2;
  southSidewalkSand.rotation.z = -Math.PI / 2;
  southSidewalkSand.position.set(11.3, 0.069, 22.8);
  southSidewalkSand.renderOrder = 4;
  southSidewalkSand.receiveShadow = true;
  root.add(southSidewalkSand);

  addInterlockBox(-6.1, 0.016, 12.0, 1.1, 0.09, 23.2, southSidewalkMat);

  // Segmented opposite sidewalks stopping cleanly BEFORE every intersection so streets stay 100% open!
  const addOppWalk = (cx: number, cz: number, w: number, d: number) => {
    addInterlockBox(cx, 0.016, cz, w, 0.09, d, sidewalkMat);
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
  // South side street (`الشارع الفرعي`): NO sterile continuous interlock sidewalk!
  // Instead, authentic weathered concrete/brick car-gate threshold ramps (`عتبات بوابات`) only at house entrances
  for (const gx of [-4.9, 1.3, 7.5, 13.7, 19.9, 25.6]) {
    const apron = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.35, 0.055, 0.92)), hoshRawCementMat);
    apron.position.set(gx, 0.008, 28.52);
    apron.rotation.x = -0.05;
    apron.receiveShadow = true;
    root.add(apron);
  }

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
  // South dirt street has NO rigid painted asphalt curb — natural low dusty earth borders only!

  // Plain unmarked worn Sudanese asphalt outside clinic & waiting rank (no painted bays, crosswalks, or dashes)

  // Intersection-FREE natural Khartoum sand drifts strictly along curb segments between corners!
  // Zero overlapping X-shapes or angled stripes across intersections!
  const addCleanSandSegment = (
    xStart: number,
    zStart: number,
    xEnd: number,
    zEnd: number,
    maxReach: number,
    normalDir: 1 | -1,
    outerBleed = 0.08
  ) => {
    const isAlongZ = Math.abs(zEnd - zStart) >= Math.abs(xEnd - xStart);
    const len = Math.max(1, isAlongZ ? Math.abs(zEnd - zStart) : Math.abs(xEnd - xStart));
    const segs = Math.max(10, Math.round(len * 1.4));
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      // Taper reach softly down to zero at both segment ends so edges vanish seamlessly near intersections!
      const endFade = Math.sin(t * Math.PI);
      const env = Math.min(1, endFade * 2.2);
      const noiseW =
        0.46 +
        0.34 * Math.sin(t * len * 0.48 + xStart * 0.37 + zStart * 0.23) +
        0.22 * Math.cos(t * len * 1.07 + zEnd * 0.61) +
        0.12 * Math.sin(t * len * 2.13 + xEnd * 0.41);
      const wHere = Math.max(0.14, maxReach * Math.max(0.22, noiseW) * env);
      const bleedHere = outerBleed * (0.45 + 0.55 * Math.abs(Math.sin(t * len * 0.72 + zStart * 0.5))) * env;

      const cx = THREE.MathUtils.lerp(xStart, xEnd, t);
      const cz = THREE.MathUtils.lerp(zStart, zEnd, t);
      if (isAlongZ) {
        positions.push(cx - normalDir * bleedHere, 0.014, cz, cx + normalDir * wHere, 0.014, cz);
      } else {
        positions.push(cx, 0.014, cz - normalDir * bleedHere, cx, 0.014, cz + normalDir * wHere);
      }
      uvs.push(0.02, t * (len / 5.2), 0.98, t * (len / 5.2));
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
    m.renderOrder = 2;
    m.receiveShadow = true;
    root.add(m);
  };
  // East main street shoulders (natural irregular sand encroaching onto gutters & opposite house aprons)
  addCleanSandSegment(29.08, 0.9, 29.08, 23.2, 1.08, 1, 0.14);
  addCleanSandSegment(33.74, 1.0, 33.74, 23.2, 1.24, -1, 0.34);
  addCleanSandSegment(33.74, -21, 33.74, -4.4, 1.12, -1, 0.32);
  addCleanSandSegment(33.74, 28.0, 33.74, 43.0, 1.22, -1, 0.36);
  addCleanSandSegment(29.08, 28.0, 29.08, 41, 1.06, 1, 0.16);
  // North back street edges & opposite house fronts (wider, imperfect natural Khartoum sand drifts)
  addCleanSandSegment(-5.8, 0.36, 12.2, 0.36, 0.98, -1, 0.22);
  addCleanSandSegment(12.6, 0.36, 28.4, 0.36, 1.04, -1, 0.22);
  addCleanSandSegment(-5.8, -3.76, 28.4, -3.76, 1.18, 1, 0.38);
  addCleanSandSegment(-24.0, 0.36, -10.0, 0.36, 1.06, -1, 0.28);
  addCleanSandSegment(-24.0, -3.76, -10.0, -3.76, 1.22, 1, 0.38);
  addCleanSandSegment(34.4, -3.76, 48.0, -3.76, 1.16, 1, 0.34);
  // West back lane & opposite house fronts (organic windblown sand blending tightly into asphalt)
  addCleanSandSegment(-6.54, 1.2, -6.54, 23.0, 0.92, -1, 0.26);
  addCleanSandSegment(-9.56, 1.2, -9.56, 23.0, 1.06, 1, 0.38);
  addCleanSandSegment(-9.56, -21.0, -9.56, -4.4, 1.02, 1, 0.34);
  addCleanSandSegment(-9.56, 28.0, -9.56, 42.0, 1.08, 1, 0.36);

  // Richer windblown Khartoum sand drifts banking visibly along house compound walls, gates & back streets
  const houseSandDriftMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: dustPuffTex,
      color: 0xb69567,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
      roughness: 0.99,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const houseSandDriftLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: dustPuffTex,
      color: 0xc9ae80,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      roughness: 0.99,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const sandDriftPatches: Array<[number, number, number, number, number, boolean]> = [
    // Opposite North house fronts, shop apron & back street sand tongues (broad natural distribution)
    [-21.2, -4.4, 6.2, 3.4, 0.2, true],
    [-16.4, -4.35, 5.8, 3.2, 0.14, true],
    [-13.8, -3.1, 4.9, 2.5, -0.14, false],
    [-12.1, -3.55, 5.2, 2.7, -0.18, false],
    [-7.8, -4.45, 5.8, 3.1, 0.06, true],
    [-5.1, -3.2, 4.4, 2.2, 0.24, false],
    [-3.2, -4.15, 6.2, 3.2, 0.08, true],
    [1.8, -3.35, 5.4, 2.65, -0.12, false],
    [5.6, -4.4, 5.2, 2.9, 0.11, true],
    [9.4, -4.15, 6.4, 3.3, 0.05, true],
    [11.8, -3.05, 4.5, 2.15, 0.19, false],
    [14.2, -3.65, 5.8, 2.9, -0.08, false],
    [18.8, -4.15, 6.2, 3.2, -0.14, true],
    [21.6, -3.15, 4.8, 2.4, 0.16, false],
    [23.8, -4.2, 6.2, 3.4, 0.11, true],
    [27.2, -3.6, 4.8, 2.6, -0.15, false],
    [35.8, -4.25, 5.6, 3.1, 0.12, true],
    [38.5, -4.05, 6.2, 3.2, -0.09, true],
    [44.2, -4.2, 6.4, 3.3, 0.14, false],
    // Clinic North & East gutter blown sand tongues
    [-1.2, 0.25, 4.8, 2.2, -0.12, true],
    [4.4, 0.15, 5.2, 2.4, 0.16, true],
    [8.8, -0.45, 4.2, 1.85, -0.2, false],
    [12.6, 0.2, 4.9, 2.2, -0.09, false],
    [16.8, -0.4, 4.1, 1.8, 0.18, false],
    [20.4, 0.18, 5.6, 2.5, -0.12, true],
    [25.6, 0.25, 4.8, 2.3, 0.15, true],
    // West back lane & house fronts (thick continuous sandy drifts)
    [-9.95, -14.2, 3.6, 6.2, 0.08, true],
    [-9.85, -8.5, 3.4, 5.6, -0.12, false],
    [-9.85, 3.8, 3.5, 5.8, 0.08, true],
    [-9.15, 8.6, 2.9, 4.9, -0.15, false],
    [-9.75, 13.8, 3.8, 6.0, 0.12, true],
    [-9.3, 19.2, 3.3, 5.2, -0.09, true],
    [-9.65, 22.8, 3.6, 4.6, 0.1, false],
    [-9.9, 32.5, 3.8, 6.2, -0.11, true],
    [-6.65, 12.2, 2.7, 5.4, 0.07, true],
    [-6.7, 6.2, 2.5, 4.6, -0.14, false],
    [-6.75, 18.8, 2.6, 4.8, 0.12, true],
    [-6.85, 2.4, 2.5, 4.0, -0.1, false],
    // Opposite East house fronts & interlock aprons
    [34.4, -18.5, 3.6, 6.4, -0.08, true],
    [34.2, -11.5, 3.8, 6.4, 0.09, true],
    [34.15, -5.2, 3.2, 5.2, -0.14, false],
    [34.35, 3.4, 3.6, 6.0, -0.07, true],
    [34.05, 9.6, 3.2, 5.4, 0.11, true],
    [34.35, 15.8, 3.8, 6.2, -0.1, true],
    [34.15, 21.6, 3.4, 5.2, 0.08, false],
    [34.3, 33.4, 3.9, 6.4, -0.12, true],
    [34.5, 39.8, 3.8, 6.2, 0.07, false],
    // South opposite house thresholds & wide dirt street shoulders
    [-16.4, 28.15, 6.2, 3.4, 0.12, true],
    [-11.8, 28.35, 5.8, 3.2, -0.15, false],
    [-3.4, 28.25, 6.0, 3.3, 0.06, true],
    [0.4, 27.6, 5.0, 2.6, -0.14, false],
    [3.8, 28.1, 6.2, 3.2, -0.09, false],
    [7.5, 28.65, 5.6, 3.1, 0.12, true],
    [10.8, 28.3, 6.6, 3.4, 0.04, true],
    [14.2, 27.7, 5.2, 2.6, -0.16, false],
    [17.6, 28.15, 6.2, 3.3, -0.11, true],
    [21.4, 28.5, 5.8, 3.2, 0.13, true],
    [24.2, 28.25, 6.4, 3.5, 0.08, true],
    [29.2, 28.1, 5.0, 3.1, -0.14, true],
    [37.2, 28.2, 5.8, 3.3, 0.09, true],
    // Clinic South sidewalk dusty edge drifting softly off the south dirt road
    [4.2, 23.25, 5.4, 2.2, -0.08, true],
    [12.4, 23.3, 5.8, 2.3, 0.1, false],
    [19.8, 23.2, 5.6, 2.4, -0.06, true],
    [24.8, 23.4, 4.8, 2.2, 0.14, false],
    // SE & SW dirt corner wind-swept buildup
    [27.4, 23.65, 4.4, 2.9, 0.22, false],
    [27.8, 27.6, 4.8, 3.2, -0.18, true],
    [34.8, 24.4, 4.2, 3.2, 0.14, true],
    [35.2, 27.4, 4.5, 3.1, -0.16, false],
    [-6.0, 23.75, 4.0, 2.6, -0.16, false],
    [-6.2, 27.6, 4.2, 2.8, 0.18, true],
  ];
  for (const [dx, dz, dw, dd, rot, useDark] of sandDriftPatches) {
    const dp = new THREE.Mesh(
      trackGeom(new THREE.PlaneGeometry(dw, dd)),
      useDark ? houseSandDriftMat : houseSandDriftLightMat
    );
    dp.rotation.x = -Math.PI / 2;
    dp.rotation.z = rot;
    dp.position.set(dx, 0.075, dz);
    dp.renderOrder = 4;
    dp.receiveShadow = true;
    root.add(dp);
  }
  // Low windblown sand mound banks hugging the base of North, East, West & South opposite compound walls
  const sandBankG = trackGeom(new THREE.CylinderGeometry(0.45, 0.85, 1.0, 7, 1, false, 0, Math.PI));
  sandBankG.scale(1.0, 0.16, 1.0);
  const sandBankMat = trackMat(makeMat({ color: 0xb69364, roughness: 0.99, metalness: 0.0 }));
  const wallBankCoords: Array<[number, number, number, number]> = [
    [-16.2, -4.95, 3.0, 0],
    [-12.8, -4.95, 2.8, 0],
    [-7.4, -4.95, 2.6, 0],
    [-2.4, -4.95, 3.2, 0],
    [13.6, -4.95, 3.0, 0],
    [18.8, -4.95, 2.8, 0],
    [22.4, -4.95, 3.4, 0],
    [26.2, -4.95, 2.4, 0],
    [35.0, -10.4, 3.2, Math.PI / 2],
    [35.0, 2.8, 2.8, Math.PI / 2],
    [35.0, 6.2, 3.0, Math.PI / 2],
    [35.0, 14.8, 2.9, Math.PI / 2],
    [35.0, 19.6, 2.6, Math.PI / 2],
    [35.0, 32.8, 3.2, Math.PI / 2],
    [-10.4, 3.6, 2.6, -Math.PI / 2],
    [-10.4, 7.6, 2.8, -Math.PI / 2],
    [-10.4, 12.2, 2.8, -Math.PI / 2],
    [-10.4, 16.4, 3.0, -Math.PI / 2],
    [-10.4, 21.6, 2.6, -Math.PI / 2],
    [-3.2, 28.9, 3.2, Math.PI],
    [2.6, 28.9, 3.2, Math.PI],
    [8.8, 28.9, 3.0, Math.PI],
    [15.4, 28.9, 3.4, Math.PI],
    [21.6, 28.9, 3.0, Math.PI],
    [26.8, 28.9, 2.6, Math.PI],
  ];
  for (const [wx, wz, wl, wyaw] of wallBankCoords) {
    const bank = new THREE.Mesh(sandBankG, sandBankMat);
    bank.position.set(wx, -0.02, wz);
    bank.rotation.y = wyaw;
    bank.scale.set(wl * 0.68, 1.25, 1.05);
    bank.receiveShadow = true;
    root.add(bank);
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

  // Recessed cast-iron storm/utility manhole covers on paved asphalt streets only (none on South dirt street!)
  const manholeMat = trackMat(makeMat({ color: 0x353230, roughness: 0.68, metalness: 0.52 }));
  for (const [mx, mz] of [
    [30.9, 12.1],
    [32.2, 4.2],
    [16.2, -1.6],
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
    tr.position.set(tx, 0.015, 11.8);
    tr.renderOrder = 1;
    root.add(tr);
  }
  for (const tz of [-2.45, -1.75, -0.95]) {
    const tr = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(28.0, 0.24)), tireTrackMat);
    tr.rotation.x = -Math.PI / 2;
    tr.position.set(11.4, 0.015, tz);
    tr.renderOrder = 1;
    root.add(tr);
  }
  // Irregular weathered asphalt cold-patch repair slabs (`رقع زفت`) breaking paved road uniformity
  const patchMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262628,
      roughness: 0.78,
      metalness: 0.04,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  for (const [px, pz, pw, pd, rot] of [
    [31.1, 7.6, 1.45, 0.92, 0.08],
    [32.3, 18.4, 1.15, 1.65, -0.06],
    [14.8, -1.35, 1.7, 0.85, 0.05],
  ]) {
    const patch = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(pw, pd)), patchMat);
    patch.rotation.x = -Math.PI / 2;
    patch.rotation.z = rot;
    patch.position.set(px, 0.018, pz);
    patch.renderOrder = 1;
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
    oil.position.set(ox, 0.02, oz);
    oil.renderOrder = 1;
    root.add(oil);
  }
  // Faint damp splash stain outside corner grocery `بقالة النيل`
  const shopWet = new THREE.Mesh(trackGeom(new THREE.CircleGeometry(0.55, 14)), dampPuddleMat);
  shopWet.rotation.x = -Math.PI / 2;
  shopWet.scale.set(1.4, 0.72, 1);
  shopWet.position.set(8.8, 0.02, -3.5);
  shopWet.renderOrder = 1;
  root.add(shopWet);

  // Sparse tiny curb litter: flattened paper/cardboard scraps, dried neem leaves & crushed plastic flecks
  const scrapGeom = trackGeom(new THREE.BoxGeometry(0.14, 0.008, 0.09));
  const leafGeom = trackGeom(new THREE.PlaneGeometry(0.08, 0.045));
  const bottleGeom = trackGeom(new THREE.CylinderGeometry(0.022, 0.022, 0.11, 6));
  // Extra light lived-in neighborhood litter along South dirt road shoulders (`شارع جنوبي ترابي`)
  for (const [lx, lz, rot, kind] of [
    [29.38, 5.4, 0.6, 0],
    [33.42, 7.8, 1.3, 1],
    [33.48, 14.2, 0.2, 0],
    [29.34, 21.1, 2.1, 1],
    [14.2, -3.45, 0.9, 0],
    [6.1, -3.52, 1.8, 1],
    [22.4, 0.12, 0.4, 0],
    [11.8, 24.05, 2.4, 1],
    [4.2, 27.35, 0.8, 0],
    [17.6, 27.15, 1.5, 1],
    [23.4, 24.18, 0.3, 0],
    [-6.78, 11.2, 1.1, 0],
  ] as Array<[number, number, number, number]>) {
    const scrap = new THREE.Mesh(scrapGeom, kind === 0 ? paperScrapMat : cartonScrapMat);
    scrap.position.set(lx, 0.032, lz);
    scrap.rotation.y = rot;
    scrap.scale.set(0.85 + (rot % 0.6), 1, 0.8 + ((rot * 2) % 0.5));
    distantDetailsGroup.add(scrap);
  }
  for (const [bx, bz, rot] of [
    [33.52, 10.6, 0.7],
    [9.4, -3.42, 1.9],
    [29.28, 3.8, 0.3],
    [19.2, 27.45, 2.2],
    [8.5, 24.12, 1.1],
  ]) {
    const bot = new THREE.Mesh(bottleGeom, plasticCanMat);
    bot.position.set(bx, 0.038, bz);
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
    leaf.position.set(lx, 0.025, lz);
    distantDetailsGroup.add(leaf);
  }

  // =========================================================================
  // 2B. AUTHENTIC SUDANESE SOUTH SIDE STREET (`الشارع الفرعي`) DETAILS
  // Strictly clear of driving lanes (`z = 23.80..27.58`) — lightweight InstancedMesh & shared mats!
  // =========================================================================
  const dryGrassMat = trackMat(makeMat({ color: 0x6f6e45, roughness: 0.94, metalness: 0.0, side: THREE.DoubleSide }));
  const earthHumpMat = trackMat(makeMat({ color: 0x856d51, roughness: 0.97, metalness: 0.0 }));
  const blueDrumMat = trackMat(makeMat({ color: 0x2f5370, roughness: 0.62, metalness: 0.42 }));
  const crateWoodMat = trackMat(makeMat({ color: 0x87623d, roughness: 0.9, metalness: 0.0 }));
  const bitumenChipMat = trackMat(makeMat({ color: 0x2c2b2c, roughness: 0.95, metalness: 0.02 }));
  const poleWoodMat = trackMat(makeMat({ color: 0x4b4036, roughness: 0.92, metalness: 0.08 }));

  // Low worn earthen speed-hump (`مطب ترابي مدموك`) across South street (height 0.044m, cars roll right over!)
  const dirtHumpGeom = trackGeom(new THREE.CylinderGeometry(0.16, 0.22, 4.3, 10, 1, false, 0, Math.PI));
  dirtHumpGeom.scale(1.0, 0.28, 3.0);
  const dirtHump = new THREE.Mesh(dirtHumpGeom, earthHumpMat);
  dirtHump.rotation.y = Math.PI / 2;
  dirtHump.position.set(12.6, 0.006, 25.7);
  dirtHump.receiveShadow = true;
  root.add(dirtHump);

  // Soft dusty verges blending clinic South sidewalk edge & South compound walls seamlessly into the dirt road!
  const makeDirtVerge = (vx: number, vz: number, vw: number, vd: number, repX: number) => {
    const vg = trackGeom(new THREE.PlaneGeometry(vw, vd));
    const uvs = vg.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uvs.count; i++) uvs.setX(i, uvs.getX(i) * repX);
    const vm = new THREE.Mesh(vg, dirtVergeMat);
    vm.rotation.x = -Math.PI / 2;
    vm.position.set(vx, 0.031, vz);
    vm.renderOrder = 4;
    vm.receiveShadow = true;
    root.add(vm);
  };
  makeDirtVerge(11.3, 23.62, 35.6, 1.25, 6);
  makeDirtVerge(11.3, 28.36, 35.6, 1.28, 6);
  // Two faint damp wash-out stains tucked in shallow South street depressions
  for (const [px, pz, sx, sz] of [
    [6.4, 24.45, 1.45, 0.7],
    [20.2, 27.15, 1.65, 0.78],
  ]) {
    const wp = new THREE.Mesh(trackGeom(new THREE.CircleGeometry(0.45, 12)), dampPuddleMat);
    wp.rotation.x = -Math.PI / 2;
    wp.scale.set(sx, sz, 1);
    wp.position.set(px, 0.029, pz);
    wp.renderOrder = 4;
    root.add(wp);
  }

  // Subtle grey-water weep-hole drainage streak & damp puddle tucked off-road by South house wall
  const southDrainStreak = new THREE.Mesh(trackGeom(new THREE.CircleGeometry(0.62, 14)), dampPuddleMat);
  southDrainStreak.rotation.x = -Math.PI / 2;
  southDrainStreak.scale.set(1.65, 0.68, 1);
  southDrainStreak.position.set(10.6, 0.031, 28.25);
  southDrainStreak.renderOrder = 4;
  root.add(southDrainStreak);

  // Instanced broken red-brick & limestone rubble hugging South walls & clinic sidewalk base
  const rubblePts: Array<[number, number, number, number, number]> = [
    [-5.6, 28.42, 0.14, 0.06, 0.4], [-3.2, 28.58, 0.12, 0.05, 1.1], [-2.85, 28.48, 0.1, 0.05, 2.0],
    [-0.4, 28.62, 0.16, 0.07, 0.7], [0.05, 28.45, 0.11, 0.05, 1.6], [3.6, 28.54, 0.13, 0.06, 0.3],
    [4.1, 28.66, 0.15, 0.07, 2.2], [5.8, 28.44, 0.11, 0.05, 1.3], [9.1, 28.55, 0.14, 0.06, 0.9],
    [9.45, 28.46, 0.1, 0.05, 2.4], [11.4, 28.6, 0.15, 0.07, 0.5], [15.5, 28.48, 0.13, 0.06, 1.8],
    [15.85, 28.62, 0.12, 0.05, 0.2], [17.8, 28.44, 0.14, 0.06, 2.5], [21.9, 28.56, 0.15, 0.07, 0.8],
    [22.35, 28.46, 0.1, 0.05, 1.5], [23.8, 28.62, 0.13, 0.06, 2.1], [27.3, 28.42, 0.16, 0.07, 0.4],
    [27.68, 28.26, 0.11, 0.05, 1.7], [28.1, 28.58, 0.14, 0.06, 0.6],
    // North shoulder along South edge of clinic sidewalk (z = 23.65..23.74)
    [-4.8, 23.56, 0.11, 0.05, 0.9], [2.4, 23.58, 0.13, 0.05, 1.9], [6.2, 23.55, 0.1, 0.045, 0.4],
    [11.4, 23.62, 0.12, 0.05, 2.2], [15.9, 23.58, 0.14, 0.055, 1.1], [19.4, 23.6, 0.11, 0.05, 0.3],
    [23.2, 23.56, 0.13, 0.055, 1.6], [26.8, 23.54, 0.12, 0.05, 2.6],
  ];
  const brickRubbleGeom = trackGeom(new THREE.BoxGeometry(1, 1, 0.72));
  const rubbleInst = new THREE.InstancedMesh(brickRubbleGeom, redBrickMat, rubblePts.length);
  const stoneRubbleInst = new THREE.InstancedMesh(
    trackGeom(new THREE.DodecahedronGeometry(0.085, 0)),
    curbConcreteMat,
    24
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < rubblePts.length; i++) {
    const [rx, rz, rw, rh, ry] = rubblePts[i];
    dummy.position.set(rx, rh * 0.35, rz);
    dummy.rotation.set((i % 3) * 0.14, ry, ((i + 1) % 3) * 0.11);
    dummy.scale.set(rw, rh, rw * 0.85);
    dummy.updateMatrix();
    rubbleInst.setMatrixAt(i, dummy.matrix);
  }
  rubbleInst.instanceMatrix.needsUpdate = true;
  rubbleInst.receiveShadow = true;
  distantDetailsGroup.add(rubbleInst);

  for (let i = 0; i < 24; i++) {
    const isNorth = i % 3 === 0;
    const sx = -5.2 + (i * 1.42) % 33.4;
    const sz = isNorth ? 23.56 + (i % 2) * 0.12 : 27.95 + (i % 4) * 0.21;
    dummy.position.set(sx, 0.018, sz);
    dummy.rotation.set(i * 0.4, i * 1.2, i * 0.3);
    const sc = 0.65 + (i % 5) * 0.18;
    dummy.scale.set(sc * 1.2, sc * 0.55, sc);
    dummy.updateMatrix();
    stoneRubbleInst.setMatrixAt(i, dummy.matrix);
  }
  stoneRubbleInst.instanceMatrix.needsUpdate = true;
  stoneRubbleInst.receiveShadow = true;
  distantDetailsGroup.add(stoneRubbleInst);

  // Instanced flat crumbled dark tarmac chips bridging the eroded dirt-to-asphalt seams
  const chipInst = new THREE.InstancedMesh(trackGeom(new THREE.BoxGeometry(0.11, 0.014, 0.085)), bitumenChipMat, 36);
  for (let i = 0; i < 36; i++) {
    const grp = i % 4;
    const baseX = grp === 0 ? 29.05 : grp === 1 ? 33.65 : grp === 2 ? -6.58 : -9.48;
    const spread = ((i * 37) % 100) / 100;
    const cz = 23.45 + ((i * 53) % 100) / 100 * 4.55;
    dummy.position.set(baseX + (spread - 0.5) * 0.95, 0.016, cz);
    dummy.rotation.set(0, i * 1.45, 0);
    const sc = 0.65 + (i % 4) * 0.32;
    dummy.scale.set(sc, 1, sc * 0.8);
    dummy.updateMatrix();
    chipInst.setMatrixAt(i, dummy.matrix);
  }
  chipInst.instanceMatrix.needsUpdate = true;
  chipInst.renderOrder = 2;
  distantDetailsGroup.add(chipInst);

  // Instanced sparse dry wild street grass tufts (`حشائش يابسة`) hugging South wall bases & damp drain spot
  const grassBladeGeom = trackGeom(new THREE.PlaneGeometry(0.19, 0.16));
  const grassSpots: Array<[number, number, number]> = [
    [-5.4, 28.62, 0.9], [-2.1, 28.66, 1.0], [3.2, 28.64, 0.85], [5.4, 28.68, 1.1],
    [10.2, 28.54, 1.25], [10.95, 28.56, 1.3], [11.35, 28.62, 1.05], [15.4, 28.66, 0.9],
    [17.2, 28.64, 1.15], [21.6, 28.62, 0.95], [24.2, 28.66, 0.85], [27.5, 28.58, 1.05],
    [0.2, 23.58, 0.72], [8.8, 23.56, 0.78], [14.8, 23.6, 0.82], [22.1, 23.58, 0.74],
  ];
  const grassInst = new THREE.InstancedMesh(grassBladeGeom, dryGrassMat, grassSpots.length * 3);
  let gi = 0;
  for (const [gx, gz, sc] of grassSpots) {
    for (let k = 0; k < 3; k++) {
      dummy.position.set(gx + (k - 1) * 0.05, 0.065 * sc, gz + (k % 2) * 0.04);
      dummy.rotation.set(-0.22 + k * 0.12, k * 1.05 + gx, 0.08 * (k - 1));
      dummy.scale.set(sc, sc * (0.82 + k * 0.12), 1);
      dummy.updateMatrix();
      grassInst.setMatrixAt(gi++, dummy.matrix);
    }
  }
  grassInst.instanceMatrix.needsUpdate = true;
  distantDetailsGroup.add(grassInst);

  // Crooked concrete/white-painted corner bollard protecting far west intersection corner
  const bollardGeom = trackGeom(new THREE.CylinderGeometry(0.115, 0.145, 0.62, 8));
  for (const [bx, bz, leanX, leanZ] of [
    [-6.05, 28.18, -0.05, -0.04],
  ]) {
    const bol = new THREE.Mesh(bollardGeom, curbWhiteMat);
    bol.position.set(bx, 0.29, bz);
    bol.rotation.set(leanX, bx, leanZ);
    bol.castShadow = true;
    bol.receiveShadow = true;
    distantDetailsGroup.add(bol);
    const baseCap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.16, 0.17, 0.18, 8)), mudSplashMat);
    baseCap.position.set(bx, 0.08, bz);
    distantDetailsGroup.add(baseCap);
  }

  // Authentic residential street-edge props tucked flush against South house compound walls (`z ≈ 28.5..28.65`)
  // 1) Battered blue steel water drum (`برميل`) resting on two red bricks under a wall drain pipe
  const drum = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.24, 0.24, 0.68, 12)), blueDrumMat);
  drum.position.set(10.0, 0.4, 28.58);
  drum.castShadow = true;
  drum.receiveShadow = true;
  distantDetailsGroup.add(drum);
  for (const rbx of [-0.14, 0.14]) {
    const db = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 0.08, 0.24)), redBrickMat);
    db.position.set(10.0 + rbx, 0.03, 28.58);
    distantDetailsGroup.add(db);
  }
  // 2) Small tidy-ish stacks of unused red building bricks (`رصة طوب`) by compound walls
  const brickStackGeom = trackGeom(new THREE.BoxGeometry(0.76, 0.34, 0.42));
  const stackA = new THREE.Mesh(brickStackGeom, redBrickMat);
  stackA.position.set(4.65, 0.16, 28.62);
  stackA.rotation.y = 0.04;
  stackA.castShadow = true;
  stackA.receiveShadow = true;
  const stackB = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.56, 0.24, 0.38)), redBrickMat);
  stackB.position.set(16.95, 0.11, 28.62);
  stackB.rotation.y = -0.06;
  stackB.castShadow = true;
  distantDetailsGroup.add(stackA, stackB);
  // 3) Weathered wooden crate tucked beside stackA
  const crate = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.46, 0.34, 0.36)), crateWoodMat);
  crate.position.set(3.85, 0.16, 28.6);
  crate.rotation.y = 0.18;
  crate.castShadow = true;
  distantDetailsGroup.add(crate);
  // 4) Two sun-bleached stray rubber tires resting flat along the wall base
  const strayTireGeom = trackGeom(new THREE.TorusGeometry(0.24, 0.085, 8, 16));
  for (const [tx, tz, rotY] of [
    [23.95, 28.66, 0.2],
    [-1.65, 28.64, -0.15],
  ]) {
    const tr = new THREE.Mesh(strayTireGeom, tireMat);
    tr.position.set(tx, 0.075, tz);
    tr.rotation.x = Math.PI / 2;
    tr.rotation.z = rotY;
    tr.receiveShadow = true;
    distantDetailsGroup.add(tr);
  }
  // 5) Slim weathered neighborhood wooden utility poles along the South shoulder edge
  const poleGeom = trackGeom(new THREE.CylinderGeometry(0.068, 0.088, 5.2, 8));
  const armGeom = trackGeom(new THREE.BoxGeometry(0.85, 0.07, 0.07));
  for (const px of [9.55, 22.85]) {
    const pole = new THREE.Mesh(poleGeom, poleWoodMat);
    pole.position.set(px, 2.55, 28.34);
    pole.castShadow = true;
    distantDetailsGroup.add(pole);
    const arm = new THREE.Mesh(armGeom, ironGateMat);
    arm.position.set(px, 4.95, 28.34);
    distantDetailsGroup.add(arm);
  }

  // =========================================================================
  // 3. CLINIC ENTRANCE WALKWAY, STAIRS, RAMP, COMPOUND WALL & TOTEM SIGN
  // =========================================================================
  // Widened courtyard driveway apron spanning the smartly widened gate (z = 12.75..17.25) for rickshaw drop-off
  const walkway = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.82, 0.09, 4.55)), paverMat);
  walkway.position.set(25.35, 0.025, 15.0);
  walkway.receiveShadow = true;
  root.add(walkway);

  // Authentic layered architectural entrance stairs (`سلم دخول حقيقي طبقة طبقة`)
  const stairTreadMat = trackMat(makeMat({ color: 0xe6dfd3, roughness: 0.6, metalness: 0.04 }));
  const stairRiserMat = trackMat(makeMat({ color: 0x565552, roughness: 0.9, metalness: 0.02 }));
  const stairCheekMat = trackMat(makeMat({ color: 0xd0c9bc, roughness: 0.82, metalness: 0.01 }));
  const doorMat = trackMat(makeMat({ color: 0x2a2e33, roughness: 0.94, metalness: 0.0 }));
  const nosingMat = trackMat(makeMat({ color: 0x252c36, roughness: 0.42, metalness: 0.52 }));
  const stairsGroup = new THREE.Group();
  const clearTreadW = 2.12;

  // Top landing slab matching clinic threshold elevation (topY = 0.345)
  const landingRiser = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.58, 0.275, clearTreadW)),
    stairRiserMat
  );
  landingRiser.position.set(22.25, 0.17, 15.0);
  landingRiser.castShadow = true;
  landingRiser.receiveShadow = true;
  const landingTop = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.62, 0.042, clearTreadW + 0.04)),
    stairTreadMat
  );
  landingTop.position.set(22.27, 0.324, 15.0);
  landingTop.castShadow = true;
  landingTop.receiveShadow = true;
  const landingNosing = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.032, 0.014, clearTreadW + 0.04)),
    nosingMat
  );
  landingNosing.position.set(22.57, 0.342, 15.0);
  const entryMat = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.36, 0.012, 1.24)),
    doorMat
  );
  entryMat.position.set(22.18, 0.351, 15.0);
  stairsGroup.add(landingRiser, landingTop, landingNosing, entryMat);

  // Distinct crisp overhanging stone/granite step layers with recessed dark shadow risers!
  const stepSpecs = [
    { xMin: 22.56, xMax: 22.9, topY: 0.276 },
    { xMin: 22.9, xMax: 23.24, topY: 0.207 },
    { xMin: 23.24, xMax: 23.58, topY: 0.138 },
  ];
  for (const st of stepSpecs) {
    const tLen = st.xMax - st.xMin;
    const cx = (st.xMin + st.xMax) / 2;
    const riserH = Math.max(0.06, st.topY - 0.04 - 0.05);
    const riser = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(tLen - 0.03, riserH, clearTreadW - 0.02)),
      stairRiserMat
    );
    riser.position.set(cx - 0.015, st.topY - 0.04 - riserH / 2, 15.0);
    riser.castShadow = true;
    riser.receiveShadow = true;
    const tread = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(tLen + 0.045, 0.042, clearTreadW + 0.04)),
      stairTreadMat
    );
    tread.position.set(cx + 0.012, st.topY - 0.021, 15.0);
    tread.castShadow = true;
    tread.receiveShadow = true;
    const nosing = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.032, 0.012, clearTreadW + 0.04)),
      nosingMat
    );
    nosing.position.set(st.xMax + 0.022, st.topY - 0.004, 15.0);
    stairsGroup.add(riser, tread, nosing);
  }

  // True stepped cheek curbs flanking each step layer (revealing the physical step profile!)
  for (const zSide of [13.86, 16.14]) {
    const c0 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.64, 0.34, 0.12)), stairCheekMat);
    c0.position.set(22.27, 0.17, zSide);
    c0.castShadow = true;
    c0.receiveShadow = true;
    const c1 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.36, 0.275, 0.12)), stairCheekMat);
    c1.position.set(22.74, 0.137, zSide);
    c1.castShadow = true;
    const c2 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.36, 0.205, 0.12)), stairCheekMat);
    c2.position.set(23.08, 0.102, zSide);
    c2.castShadow = true;
    const c3 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.36, 0.138, 0.12)), stairCheekMat);
    c3.position.set(23.42, 0.069, zSide);
    c3.castShadow = true;

    const postTop = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.022, 0.024, 0.56, 8)),
      aluminumTrimMat
    );
    postTop.position.set(22.24, 0.62, zSide);
    const postBot = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.022, 0.024, 0.56, 8)),
      aluminumTrimMat
    );
    postBot.position.set(23.5, 0.42, zSide);
    const slopeRail = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.024, 0.024, 1.38, 8)),
      aluminumTrimMat
    );
    slopeRail.rotation.z = Math.PI / 2 - 0.16;
    slopeRail.position.set(22.87, 0.79, zSide);
    stairsGroup.add(c0, c1, c2, c3, postTop, postBot, slopeRail);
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

  // Architectural Sudanese Compound Perimeter Wall: weathered stone plinth, stucco pilasters, reveal band & stepped coping
  const addSudaneseCompoundWall = (x: number, z: number, lx: number, lz: number, weathered = false) => {
    const alongZ = lz >= lx;
    const spanLen = Math.max(lx, lz);
    const bodyMat = weathered ? villaAlabasterMat : stuccoWhiteMat;

    // Grounded weathered concrete splash plinth hugging the earth/interlock
    const plinth = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(lx + (alongZ ? 0.08 : 0.02), 0.17, lz + (alongZ ? 0.02 : 0.08))),
      curbConcreteMat
    );
    plinth.position.set(x, 0.085, z);
    plinth.receiveShadow = true;
    plinth.castShadow = true;

    // Main warm textured stucco wall body
    const wall = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(lx, 0.48, lz)),
      bodyMat
    );
    wall.position.set(x, 0.39, z);
    wall.castShadow = true;
    wall.receiveShadow = true;

    // Subtle stone coping ledge beneath the slim blue weather drip cap
    const stoneCap = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(lx + 0.09, 0.055, lz + 0.09)),
      curbConcreteMat
    );
    stoneCap.position.set(x, 0.655, z);
    stoneCap.castShadow = true;
    stoneCap.receiveShadow = true;

    const cap = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(lx + 0.05, 0.05, lz + 0.05)),
      clinicBlueTrimMat
    );
    cap.position.set(x, 0.705, z);
    root.add(plinth, wall, stoneCap, cap);

    // Subtle horizontal shadow groove below the coping
    const groove = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(lx + 0.018, 0.025, lz + 0.018)),
      hoshRawCementMat
    );
    groove.position.set(x, 0.56, z);
    root.add(groove);

    // Rhythmic buttress pilasters along the span for crisp architectural depth
    const pCount = Math.max(2, Math.round(spanLen / 3.2) + 1);
    const pSizeX = alongZ ? lx + 0.13 : 0.32;
    const pSizeZ = alongZ ? 0.32 : lz + 0.13;
    for (let pi = 0; pi < pCount; pi++) {
      const t = pCount === 1 ? 0.5 : pi / (pCount - 1);
      const offset = (t - 0.5) * (spanLen - 0.34);
      const px = alongZ ? x : x + offset;
      const pz = alongZ ? z + offset : z;
      const pilBase = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(pSizeX + 0.04, 0.19, pSizeZ + 0.04)),
        curbConcreteMat
      );
      pilBase.position.set(px, 0.095, pz);
      const pil = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(pSizeX, 0.56, pSizeZ)),
        bodyMat
      );
      pil.position.set(px, 0.44, pz);
      pil.castShadow = true;
      pil.receiveShadow = true;
      const pilCap = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(pSizeX + 0.08, 0.07, pSizeZ + 0.08)),
        curbConcreteMat
      );
      pilCap.position.set(px, 0.745, pz);
      const pilTrim = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(pSizeX + 0.04, 0.04, pSizeZ + 0.04)),
        clinicBlueTrimMat
      );
      pilTrim.position.set(px, 0.795, pz);
      root.add(pilBase, pil, pilCap, pilTrim);
    }
  };
  // Widened gate opening z = 12.48..17.52 (~4.5m clear) so a rickshaw can pull right up to the steps
  addSudaneseCompoundWall(27.0, 7.24, 0.24, 10.48);
  addSudaneseCompoundWall(27.0, 19.76, 0.24, 4.48, true);
  addSudaneseCompoundWall(24.5, 2.0, 5.0, 0.24);
  addSudaneseCompoundWall(24.5, 22.0, 5.0, 0.24, true);

  for (const pz of [12.48, 17.52]) {
    const pBase = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.56, 0.22, 0.56)), curbConcreteMat);
    pBase.position.set(27.0, 0.11, pz);
    pBase.receiveShadow = true;
    const pillar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.46, 1.18, 0.46)), stuccoWhiteMat);
    pillar.position.set(27.0, 0.79, pz);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    const pBand = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.51, 0.06, 0.51)), hoshRawCementMat);
    pBand.position.set(27.0, 1.22, pz);
    const stoneTop = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.58, 0.075, 0.58)), curbConcreteMat);
    stoneTop.position.set(27.0, 1.40, pz);
    const cap = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.52, 0.065, 0.52)),
      clinicBlueTrimMat
    );
    cap.position.set(27.0, 1.465, pz);
    const lantern = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.24, 0.2, 0.24)),
      pillarLanternMat
    );
    lantern.position.set(27.0, 1.595, pz);
    root.add(pBase, pillar, pBand, stoneTop, cap, lantern);
  }

  // Permanently open double wrought-iron slatted entrance gates (scaled cleanly for widened opening)
  const gateLeftPivot = new THREE.Group();
  gateLeftPivot.position.set(27.0, 0.05, 12.78);
  const gateRightPivot = new THREE.Group();
  gateRightPivot.position.set(27.0, 0.05, 17.22);
  for (const [piv, dir] of [
    [gateLeftPivot, 1],
    [gateRightPivot, -1],
  ] as Array<[THREE.Group, number]>) {
    const leafLen = 1.48;
    const railTop = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.06, 0.06, leafLen)),
      ironGateMat
    );
    railTop.position.set(0, 0.84, dir * leafLen * 0.5);
    const railMid = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.05, 0.045, leafLen)),
      ironGateMat
    );
    railMid.position.set(0, 0.48, dir * leafLen * 0.5);
    const railBot = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.06, 0.06, leafLen)),
      ironGateMat
    );
    railBot.position.set(0, 0.14, dir * leafLen * 0.5);
    const frameStile = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.06, 0.82, 0.06)),
      ironGateMat
    );
    frameStile.position.set(0, 0.49, dir * leafLen);
    for (let bi = 0; bi < 9; bi++) {
      const bz = dir * (0.1 + bi * 0.16);
      const bar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.032, 0.80, 0.032)), ironGateMat);
      bar.position.set(0, 0.50, bz);
      const finial = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.026, 0.085, 6)), clinicBlueTrimMat);
      finial.position.set(0, 0.94, bz);
      piv.add(bar, finial);
    }
    piv.add(railTop, railMid, railBot, frameStile);
    root.add(piv);
  }
  gateLeftPivot.rotation.y = -1.48;
  gateRightPivot.rotation.y = 1.48;

  // Larger, taller double-sided VERTICAL clinic street signboard resting on TWO SHORT steel poles
  // that stop cleanly at the bottom edge of the frame (never extending behind or above the sign!).
  const pylonW = 3.04;
  const pylonH = 4.56; // exact 2:3 vertical aspect matching high-res portrait canvas
  const pylonCenterY = 4.56; // bottom at y=2.28, top at y=6.84 (prominent & readable from afar)
  const boardBottomY = pylonCenterY - pylonH / 2;
  const pylonGroup = new THREE.Group();
  pylonGroup.position.set(28.05, 0.0, 22.72);
  pylonGroup.rotation.y = Math.PI / 4; // faces straight South-East toward intersection & default camera

  const pylonPlinthMat = trackMat(makeMat({ color: 0x918879, roughness: 0.96, metalness: 0.0 }));
  const signPoleMat = trackMat(makeMat({ color: 0x2a313b, roughness: 0.6, metalness: 0.58 }));
  const signFrameMat = trackMat(makeMat({ color: 0x353c46, roughness: 0.66, metalness: 0.52 }));
  const signBackMat = trackMat(makeMat({ color: 0xcbd1d8, roughness: 0.78, metalness: 0.25 }));
  const pylonFaceMat = applyCrispSignageShader(
    trackMat(
      makeMat({
        map: textures.therasonMonument,
        emissiveMap: textures.therasonMonument,
        emissive: 0xffffff,
        emissiveIntensity: 0.46,
        roughness: 0.88,
        metalness: 0.0,
        envMapIntensity: 0.04,
      })
    ),
    -1.25
  );

  // Two grounded weathered concrete footings + short steel poles ending right at the bottom sign frame
  const poleOffsetX = 1.06;
  const signPoleH = Math.max(1.2, boardBottomY - 0.08);
  const poleG = trackGeom(new THREE.CylinderGeometry(0.068, 0.078, signPoleH, 12));
  const footG = trackGeom(new THREE.BoxGeometry(0.42, 0.22, 0.42));
  const baseRingG = trackGeom(new THREE.CylinderGeometry(0.125, 0.15, 0.06, 10));
  const flangeG = trackGeom(new THREE.BoxGeometry(0.26, 0.07, 0.26));
  const gussetG = trackGeom(new THREE.BoxGeometry(0.055, 0.22, 0.14));
  for (const sx of [-poleOffsetX, poleOffsetX]) {
    const foot = new THREE.Mesh(footG, pylonPlinthMat);
    foot.position.set(sx, 0.09, 0);
    foot.rotation.y = sx < 0 ? 0.05 : -0.04; // subtle hand-set concrete imperfection
    foot.receiveShadow = true;
    foot.castShadow = true;
    const baseRing = new THREE.Mesh(baseRingG, signPoleMat);
    baseRing.position.set(sx, 0.21, 0);
    const pole = new THREE.Mesh(poleG, signPoleMat);
    pole.position.set(sx, signPoleH / 2 + 0.08, 0);
    pole.castShadow = true;
    pole.receiveShadow = true;
    // Welded steel flange collar & angled brace plates meeting ONLY the underside of the frame
    const flange = new THREE.Mesh(flangeG, signFrameMat);
    flange.position.set(sx, boardBottomY - 0.045, 0);
    flange.castShadow = true;
    const gussetL = new THREE.Mesh(gussetG, signFrameMat);
    gussetL.position.set(sx - 0.095, boardBottomY - 0.14, 0);
    gussetL.rotation.z = -0.35;
    const gussetR = new THREE.Mesh(gussetG, signFrameMat);
    gussetR.position.set(sx + 0.095, boardBottomY - 0.14, 0);
    gussetR.rotation.z = 0.35;
    pylonGroup.add(foot, baseRing, pole, flange, gussetL, gussetR);
  }
  // Single bottom horizontal support beam welded across the two pole tops directly beneath the board
  const bottomBeam = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(poleOffsetX * 2 + 0.32, 0.07, 0.13)),
    signFrameMat
  );
  bottomBeam.position.set(0, boardBottomY - 0.04, 0);
  bottomBeam.castShadow = true;
  pylonGroup.add(bottomBeam);

  // Subtle blown dust patch hugging the pole footings
  const signBaseDust = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(2.65, 1.2)), houseSandDriftLightMat);
  signBaseDust.rotation.x = -Math.PI / 2;
  signBaseDust.position.set(0, 0.065, 0.05);
  signBaseDust.renderOrder = 4;
  pylonGroup.add(signBaseDust);

  // Flat framed metal sign board (thin realistic sheet-metal double-sided frame)
  const boardDepth = 0.095;
  const boardCore = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(pylonW + 0.02, pylonH + 0.02, boardDepth)), signBackMat);
  boardCore.position.set(0, pylonCenterY, 0);
  boardCore.castShadow = true;
  boardCore.receiveShadow = true;
  pylonGroup.add(boardCore);

  // Dark-steel perimeter angle-iron frame edging
  const hBorderG = trackGeom(new THREE.BoxGeometry(pylonW + 0.14, 0.065, boardDepth + 0.036));
  const vBorderG = trackGeom(new THREE.BoxGeometry(0.065, pylonH + 0.07, boardDepth + 0.036));
  const topBorder = new THREE.Mesh(hBorderG, signFrameMat);
  topBorder.position.set(0, pylonCenterY + pylonH / 2 + 0.03, 0);
  const botBorder = new THREE.Mesh(hBorderG, signFrameMat);
  botBorder.position.set(0, boardBottomY - 0.03, 0);
  const leftBorder = new THREE.Mesh(vBorderG, signFrameMat);
  leftBorder.position.set(-pylonW / 2 - 0.036, pylonCenterY, 0);
  const rightBorder = new THREE.Mesh(vBorderG, signFrameMat);
  rightBorder.position.set(pylonW / 2 + 0.036, pylonCenterY, 0);
  pylonGroup.add(topBorder, botBorder, leftBorder, rightBorder);

  // Double-sided ultra-clear high-contrast clinic signboard faces
  const pFaceGeom = trackGeom(new THREE.PlaneGeometry(pylonW, pylonH));
  const pFaceFront = new THREE.Mesh(pFaceGeom, pylonFaceMat);
  pFaceFront.position.set(0, pylonCenterY, boardDepth / 2 + 0.009);
  pFaceFront.receiveShadow = true;

  const pFaceBack = new THREE.Mesh(pFaceGeom, pylonFaceMat);
  pFaceBack.rotation.y = Math.PI;
  pFaceBack.position.set(0, pylonCenterY, -(boardDepth / 2 + 0.009));
  pFaceBack.receiveShadow = true;
  pylonGroup.add(pFaceFront, pFaceBack);
  root.add(pylonGroup);

  // Small imperfect hand-poured Sudanese concrete mastaba (`مسطبة خرسانية صغيرة غير مثالية`) near South clinic wall
  {
    const mastabaG = new THREE.Group();
    mastabaG.position.set(24.05, 0.04, 22.58);
    mastabaG.rotation.y = -0.02; // slight honest hand-built skew
    const mBase = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(2.74, 0.34, 0.86)),
      mudSplashMat
    );
    mBase.position.set(0, 0.17, 0);
    mBase.castShadow = true;
    mBase.receiveShadow = true;
    const mSlab = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(2.86, 0.11, 0.96)),
      solarPadConcreteMat
    );
    mSlab.position.set(0.02, 0.38, 0.01);
    mSlab.rotation.z = -0.009; // faint uneven concrete pour
    mSlab.castShadow = true;
    mSlab.receiveShadow = true;
    // Small chipped corner patch & rough side plaster step block
    const mChip = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.42, 0.09, 0.22)),
      hoshRawCementMat
    );
    mChip.position.set(1.26, 0.33, 0.4);
    mChip.rotation.y = 0.08;
    const mStep = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.95, 0.14, 0.34)),
      solarPadConcreteMat
    );
    mStep.position.set(-0.32, 0.07, 0.56);
    mStep.rotation.y = 0.03;
    mStep.receiveShadow = true;
    const mDust = new THREE.Mesh(
      trackGeom(new THREE.PlaneGeometry(3.4, 1.35)),
      houseSandDriftLightMat
    );
    mDust.rotation.x = -Math.PI / 2;
    mDust.position.set(0.18, 0.038, 0.52);
    mDust.renderOrder = 4;
    mastabaG.add(mBase, mSlab, mChip, mStep, mDust);
    root.add(mastabaG);
  }

  // Static non-store courtyard/sidewalk benches removed so players arrange only store benches.

  // =========================================================================
  // 4. CLEAN PLAYABLE SOLAR_ZONE PAD (NO FAKE STATIC SOLAR CANOPY/GENERATOR!)
  //    Real player-purchased solar_panel units mount cleanly onto this pad.
  // =========================================================================
  {
    const solarW = SOLAR_ZONE.maxX - SOLAR_ZONE.minX + 1;
    const solarD = SOLAR_ZONE.maxY - SOLAR_ZONE.minY + 1;
    const solarCx = SOLAR_ZONE.minX + solarW / 2;
    const solarCz = SOLAR_ZONE.minY + solarD / 2;

    // Simple, imperfect hand-poured Khartoum cement slab (`صبة اسمنتية بسيطة غير مثالية`)
    const solarPad = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(solarW + 0.28, 0.065, solarD + 0.28)),
      solarPadConcreteMat
    );
    solarPad.position.set(solarCx, 0.008, solarCz);
    solarPad.receiveShadow = true;
    root.add(solarPad);

    // Low rough hand-laid cement-block border (slightly staggered heights/angles, not machined steel!)
    const roughBlockG = trackGeom(new THREE.BoxGeometry(0.42, 0.11, 0.16));
    const roughBlockMat = trackMat(makeMat({ color: 0x9b9182, roughness: 0.96, metalness: 0.0 }));
    const blockStep = 0.56;
    let bIdx = 0;
    for (let bx = SOLAR_ZONE.minX + 0.18; bx <= SOLAR_ZONE.maxX + 0.85; bx += blockStep) {
      for (const bz of [SOLAR_ZONE.minY - 0.12, SOLAR_ZONE.maxY + 1.12]) {
        if ((bIdx++ % 7) === 3) continue; // natural small gap in rough block edging
        const blk = new THREE.Mesh(roughBlockG, roughBlockMat);
        blk.position.set(bx, 0.022 + ((bIdx % 3) - 1) * 0.006, bz + ((bIdx % 2) - 0.5) * 0.02);
        blk.rotation.y = ((bIdx % 5) - 2) * 0.028;
        blk.receiveShadow = true;
        root.add(blk);
      }
    }
    for (let bz = SOLAR_ZONE.minY + 0.25; bz <= SOLAR_ZONE.maxY + 0.72; bz += blockStep) {
      for (const bx of [SOLAR_ZONE.minX - 0.12, SOLAR_ZONE.maxX + 1.12]) {
        if ((bIdx++ % 8) === 5) continue;
        const blk = new THREE.Mesh(roughBlockG, roughBlockMat);
        blk.position.set(bx + ((bIdx % 2) - 0.5) * 0.02, 0.022 + ((bIdx % 3) - 1) * 0.006, bz);
        blk.rotation.y = Math.PI / 2 + ((bIdx % 5) - 2) * 0.026;
        blk.receiveShadow = true;
        root.add(blk);
      }
    }

    // Windblown sand softly spilling onto the corners of the simple cement pad
    for (const [sx, sz, sw, sd, sr] of [
      [SOLAR_ZONE.minX + 0.4, SOLAR_ZONE.minY + 0.55, 2.2, 1.8, 0.3],
      [SOLAR_ZONE.minX + 0.65, SOLAR_ZONE.maxY + 0.62, 2.4, 1.9, -0.25],
      [SOLAR_ZONE.maxX + 0.5, SOLAR_ZONE.maxY + 0.35, 1.8, 1.5, 0.18],
    ] as Array<[number, number, number, number, number]>) {
      const sdP = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(sw, sd)), houseSandDriftLightMat);
      sdP.rotation.x = -Math.PI / 2;
      sdP.rotation.z = sr;
      sdP.position.set(sx, 0.044, sz);
      sdP.renderOrder = 4;
      sdP.receiveShadow = true;
      root.add(sdP);
    }

    // Simple PVC conduit & humble weathered wall breaker box (no gleaming showroom rails/LED!)
    const padEastEdge = SOLAR_ZONE.maxX + 1.05;
    const conduitLen = Math.max(0.8, 1.88 - padEastEdge);
    const conduit = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.032, 0.032, conduitLen, 6).rotateZ(Math.PI / 2)),
      pvcPipeMat
    );
    conduit.position.set(padEastEdge + conduitLen / 2, 0.042, solarCz);
    const inverterBox = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.16, 0.46, 0.36)),
      roughBlockMat
    );
    inverterBox.position.set(1.85, 1.22, solarCz);
    const boxDoor = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.02, 0.38, 0.28)),
      galvSteelMat
    );
    boxDoor.position.set(1.765, 1.22, solarCz);
    const inverterLed = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.025, 0.055, 0.055)),
      cyanAccentMat
    );
    inverterLed.position.set(1.755, 1.32, solarCz + 0.08);
    root.add(conduit, inverterBox, boxDoor, inverterLed);
  }

  // =========================================================================
  // 5. BOUGAINVILLEA PLANTER BEDS HUGGING CLINIC EXTERIOR
  // =========================================================================
  // 5. LUSH CLINIC FRONT GARDEN, BOUGAINVILLEA BEDS, BOLLARDS & ZEER WATER JAR
  // =========================================================================
  const lobeG = trackGeom(new THREE.DodecahedronGeometry(0.28, 1));
  const flowerG = trackGeom(new THREE.DodecahedronGeometry(0.11, 0));
  const terracottaPotMat = trackMat(makeMat({ color: 0xb6603b, roughness: 0.88 }));
  const bollardLampMat = trackMat(
    makeMat({ color: 0xffe8b0, emissive: 0xfbbf24, emissiveIntensity: 0.35, roughness: 0.25 })
  );

  // Clinic front planted beds & shrub urns removed so only player store trees/grass decorate the entrance!
  // Clean courtyard interlock stepping path + warm garden bollard lights remain.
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

  // Shared lightweight rooftop detail geometries (zero per-house allocation bloat on mobile!)
  const roofBarrelGeom = trackGeom(new THREE.CylinderGeometry(0.22, 0.23, 0.66, 8));
  const roofBrickStackGeom = trackGeom(new THREE.BoxGeometry(0.78, 0.34, 0.48));
  const roofPlasterPatchGeom = trackGeom(new THREE.PlaneGeometry(1.18, 0.62));
  const roofRebarStubGeom = trackGeom(new THREE.CylinderGeometry(0.013, 0.013, 0.54, 4));
  const roofWeightBrickGeom = trackGeom(new THREE.BoxGeometry(0.18, 0.09, 0.12));
  const roofDustSlabMat = trackMat(makeMat({ color: 0xbda98d, roughness: 0.97, metalness: 0.0 }));
  const roofWoodPostMat = trackMat(makeMat({ color: 0x6b4b32, roughness: 0.94 }));
  const roofRustMat = trackMat(makeMat({ color: 0x7c4832, roughness: 0.9, metalness: 0.22 }));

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
    unfinishedTop = false,
    heightScale = 1.0
  ) => {
    const g = new THREE.Group();
    g.position.set(vx, 0, vz);
    g.rotation.y = rotY;
    if (heightScale !== 1.0) g.scale.y = heightScale;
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
      variant % 2 === 0 ? roofDustSlabMat : curbConcreteMat
    );
    roofDeck.position.y = roofY;
    roofDeck.receiveShadow = true;
    g.add(roofDeck);
    // Subtle sun-baked raw plaster patch breaking uniform clean facade walls
    if (variant % 2 === 0 || unfinishedTop) {
      const fPatch = new THREE.Mesh(roofPlasterPatchGeom, hoshRawCementMat);
      fPatch.position.set(balSide * (w * 0.14), 0.36 + 0.58 + (variant % 2) * 0.35, d / 2 + 0.012);
      fPatch.scale.set(0.75 + (variant % 3) * 0.24, 0.72 + (variant % 2) * 0.32, 1);
      g.add(fPatch);
    }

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
      // Split AC outdoor compressor box on select side/front upper facades + weathered drip stain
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
        const dripStain = new THREE.Mesh(
          trackGeom(new THREE.PlaneGeometry(0.14, 0.92)),
          mudSplashMat
        );
        dripStain.position.set(-balSide * (w * 0.34) + 0.22, 0.36 + floorH * 0.72 - 0.68, d / 2 + 0.02);
        g.add(acUnit, acFan, dripStain);
      }
      // Subtle weathered rooftop parapet grime strip & utility rainwater spout (`مزراب`)
      if (variant % 2 === 1) {
        const spout = new THREE.Mesh(
          trackGeom(new THREE.CylinderGeometry(0.04, 0.04, 0.34, 6).rotateX(Math.PI / 2)),
          pvcPipeMat
        );
        spout.position.set(balSide * (w * 0.32), roofY + 0.14, d / 2 + 0.16);
        g.add(spout);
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
    // Lightweight rooftop AC condenser & clothesline (`منشر غسيل`) for realistic upper Khartoum apartment blocks
    if (!unfinishedTop) {
      if (variant % 3 === 0 || variant === 2) {
        const lineX = -balSide * (w * 0.14);
        const lineZ = d * 0.1;
        const postG = trackGeom(new THREE.CylinderGeometry(0.024, 0.026, 1.38, 5));
        const pL = new THREE.Mesh(postG, galvSteelMat);
        pL.position.set(lineX - 0.95, roofY + 0.69, lineZ);
        const pR = new THREE.Mesh(postG, galvSteelMat);
        pR.position.set(lineX + 0.95, roofY + 0.69, lineZ);
        const rope = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.9, 0.014, 0.014)), ironGateMat);
        rope.position.set(lineX, roofY + 1.24, lineZ);
        g.add(pL, pR, rope);
        const clothColors = [0xdbeafe, 0xe7e5e4, 0xfde68a, 0xcbd5e1];
        for (let ci = 0; ci < 3; ci++) {
          const cl = new THREE.Mesh(
            trackGeom(new THREE.PlaneGeometry(0.36, 0.44 + (ci % 2) * 0.12)),
            trackMat(makeMat({ color: clothColors[(ci + variant) % clothColors.length], side: THREE.DoubleSide, roughness: 0.92 }))
          );
          cl.position.set(lineX - 0.56 + ci * 0.56, roofY + 0.98, lineZ);
          cl.rotation.y = (ci % 2 === 0 ? 1 : -1) * 0.09;
          g.add(cl);
        }
      }
      if (variant % 2 === 0) {
        const rAc = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.62, 0.44, 0.28)), acBodyMat);
        rAc.position.set(balSide * (w * 0.28), roofY + 0.24, d * 0.24);
        const rAcFan = new THREE.Mesh(
          trackGeom(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 10).rotateX(Math.PI / 2)),
          darkMullionMat
        );
        rAcFan.position.set(balSide * (w * 0.28) - 0.08, roofY + 0.24, d * 0.24 + 0.15);
        g.add(rAc, rAcFan);
      }
    }
    // Authentic Sudanese rooftop clutter & lived-in imperfection (shared low-poly geometries for mobile!)
    // 1) Corrugated zinc shed (`راكوبة زنك`) held down with bricks on wood/pipe posts
    if (variant % 3 === 1 || variant % 4 === 2) {
      const shedW = w * 0.42;
      const shedD = d * 0.38;
      const sx = balSide * (w * 0.21);
      const sz = -d * 0.18;
      const shadeRoof = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(shedW, 0.055, shedD)),
        variant % 2 === 1 ? corrugatedMat : roofRustMat
      );
      shadeRoof.position.set(sx, roofY + 1.48, sz);
      shadeRoof.rotation.set(0.11, (variant % 3 - 1) * 0.055, -balSide * 0.04);
      shadeRoof.castShadow = true;
      for (const px of [-shedW * 0.4, shedW * 0.4]) {
        const sp = new THREE.Mesh(
          trackGeom(new THREE.CylinderGeometry(0.032, 0.036, 1.48, 5)),
          variant % 2 === 0 ? roofWoodPostMat : ironGateMat
        );
        sp.position.set(sx + px, roofY + 0.74, sz + shedD * 0.35);
        g.add(sp);
      }
      // Bricks weighing down the zinc roof against Khartoum haboob winds!
      for (const bx of [-shedW * 0.28, shedW * 0.22]) {
        const wb = new THREE.Mesh(roofWeightBrickGeom, redBrickMat);
        wb.position.set(sx + bx, roofY + 1.54, sz + 0.12);
        wb.rotation.y = bx * 1.4;
        g.add(wb);
      }
      g.add(shadeRoof);
    }
    // 2) Spare red-brick stack (`رصة طوب أحمر`) & blue/white plastic water barrel (`برميل موية`) on roofs
    if (variant % 2 === 0) {
      const bStack = new THREE.Mesh(roofBrickStackGeom, redBrickMat);
      bStack.position.set(-balSide * (w * 0.28), roofY + 0.2, d * 0.16);
      bStack.rotation.y = 0.09 + (variant % 3) * 0.08;
      bStack.castShadow = true;
      g.add(bStack);
    }
    if (variant % 3 !== 0) {
      const barrel = new THREE.Mesh(
        roofBarrelGeom,
        variant % 2 === 1 ? waterTankMat : stuccoWhiteMat
      );
      barrel.position.set(balSide * (w * 0.12), roofY + 0.36, d * 0.22);
      barrel.rotation.z = (variant % 2 === 0 ? 1 : -1) * 0.035;
      barrel.castShadow = true;
      g.add(barrel);
    }
    // 3) Exposed starter rebar rods (`أسياخ حديد`) on front/side concrete columns awaiting a future floor
    if (!unfinishedTop && variant % 3 === 0) {
      for (const [cx, cz] of [
        [-w / 2 + 0.12, d / 2 - 0.12],
        [w / 2 - 0.12, d / 2 - 0.12],
      ]) {
        for (const ox of [-0.045, 0.045]) {
          const stub = new THREE.Mesh(roofRebarStubGeom, rebarMat);
          stub.position.set(cx + ox, roofY + 0.92, cz);
          stub.rotation.z = ox * 3.0;
          g.add(stub);
        }
      }
    }
    // 4) Unplastered red-brick repair patch along rear/side parapet breaking overly clean dollhouse roofs
    if (!unfinishedTop && variant % 2 === 1) {
      const patch = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(w * 0.34, 0.62, 0.22)),
        redBrickMat
      );
      patch.position.set(-balSide * (w * 0.18), roofY + 0.35, -d / 2 + 0.1);
      patch.castShadow = true;
      g.add(patch);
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
  buildSudaneseVilla(19.4, -8.3, 6.0, 4.2, 1, 0, villaRoseMat, shutterBrownMat, true, false, 1, true, 0.88);
  buildSudaneseVilla(25.6, -8.3, 5.0, 3.5, 1, 0, villaSandMat, shutterTealMat, true, true, 2, false, 0.72);
  // North end of East street (x = 29.0..33.8) left completely open!

  // --- CONTINUOUS WALL-TO-WALL EAST BLOCK (right across narrow 4.8m East street!) ---
  // North-East buildings kept low & compact so the NE intersection (32.55, -1.7) stays 100% clear from camera!
  buildSudaneseVilla(39.3, 4.4, 4.8, 3.4, 1, -Math.PI / 2, villaSandMat, shutterBlueMat, true, true, 1, false, 0.72);
  buildSudaneseVilla(39.0, 10.6, 5.4, 3.8, 1, -Math.PI / 2, villaCreamMat, shutterTealMat, true, true, 2, false, 0.76);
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
  buildSudaneseVilla(37.4, -15.4, 5.2, 3.6, 1, 0, villaCreamMat, shutterBlueMat, false, false, 3, false, 0.72);
  // East-2 row (lowered around NE corner so sightline across East-North junction stays wide open!)
  buildSudaneseVilla(46.2, -1.6, 5.2, 3.8, 1, -Math.PI / 2, villaAlabasterMat, shutterBrownMat, false, false, 0, false, 0.72);
  buildSudaneseVilla(46.2, 4.8, 5.2, 3.9, 1, -Math.PI / 2, villaRoseMat, shutterBlueMat, false, false, 1, true, 0.74);
  buildSudaneseVilla(46.2, 11.2, 5.6, 4.2, 1, -Math.PI / 2, villaWarmMat, shutterTealMat, false, false, 2, false, 0.82);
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
  const buildSudaneseShop = (sx: number, sz: number, rotY = 0, variant: 0 | 1 = 0, heightScale = 1.0, fpScale = 1.0) => {
    const sg = new THREE.Group();
    sg.position.set(sx, 0, sz);
    sg.rotation.y = rotY;
    if (heightScale !== 1.0 || fpScale !== 1.0) sg.scale.set(fpScale, heightScale, fpScale);
    const isAlt = variant === 1;
    const woodMat = trackMat(makeMat({ color: isAlt ? 0x7c502c : 0x8b5e34, roughness: 0.86 }));
    const dadoMat = trackMat(makeMat({ color: isAlt ? 0x164e63 : 0x115e38, roughness: 0.86 }));
    const shopWallMat = isAlt ? villaSandMat : villaWarmMat;
    const interiorDarkWallMat = trackMat(makeMat({ color: 0x261d17, roughness: 0.94 }));
    const shelfMat = trackMat(makeMat({ color: 0x6b4728, roughness: 0.88 }));

    // Raised concrete plinth + worn step ramp connecting flush to sidewalk
    const base = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(5.85, 0.28, 4.4)), stonePlinthMat);
    base.position.y = 0.14;
    base.receiveShadow = true;
    const stepRamp = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.6, 0.14, 0.56)), curbConcreteMat);
    stepRamp.position.set(-0.35, 0.07, 2.42);
    stepRamp.receiveShadow = true;
    sg.add(base, stepRamp);

    // Main masonry shell built around a REAL RECESSED storefront room cavity (no flat box!)
    const wallBack = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(5.2, 3.24, 0.34)), shopWallMat);
    wallBack.position.set(0, 1.9, -1.66);
    wallBack.castShadow = true;
    wallBack.receiveShadow = true;
    const wallLeft = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.42, 3.24, 3.65)), shopWallMat);
    wallLeft.position.set(-2.39, 1.9, 0.0);
    wallLeft.castShadow = true;
    wallLeft.receiveShadow = true;
    const wallRight = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.42, 3.24, 3.65)), shopWallMat);
    wallRight.position.set(2.39, 1.9, 0.0);
    wallRight.castShadow = true;
    wallRight.receiveShadow = true;
    const wallHeader = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.42, 0.98, 0.44)), shopWallMat);
    wallHeader.position.set(0, 3.03, 1.6);
    wallHeader.castShadow = true;
    const roofSlab = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(5.36, 0.24, 3.78)), shopWallMat);
    roofSlab.position.set(0, 3.52, 0.0);
    roofSlab.castShadow = true;
    roofSlab.receiveShadow = true;
    const innerFloor = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.4, 0.06, 3.2)), interiorDarkWallMat);
    innerFloor.position.set(0, 0.29, -0.05);
    const dadoLeft = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.46, 0.86, 3.7)), dadoMat);
    dadoLeft.position.set(-2.39, 0.72, 0);
    const dadoRight = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.46, 0.86, 3.7)), dadoMat);
    dadoRight.position.set(2.39, 0.72, 0);
    const dadoBack = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(5.26, 0.86, 0.38)), dadoMat);
    dadoBack.position.set(0, 0.72, -1.66);
    sg.add(wallBack, wallLeft, wallRight, wallHeader, roofSlab, innerFloor, dadoLeft, dadoRight, dadoBack);

    // Classic weathered parapet + terracotta coping + rainwater drip mark
    const parapet = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(5.42, 0.46, 3.88)), stuccoWhiteMat);
    parapet.position.y = 3.82;
    parapet.castShadow = true;
    const coping = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(5.54, 0.09, 4.0)), terracottaCopingMat);
    coping.position.y = 4.08;
    sg.add(parapet, coping);

    // Mounted painted metal signboard with steel side brackets
    const signBoard = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(4.36, 1.0, 0.14)),
      isAlt ? shopSignAltMat : shopSignMat
    );
    signBoard.position.set(0, 3.36, 1.92);
    signBoard.castShadow = true;
    const signFrame = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.46, 1.08, 0.08)), ironGateMat);
    signFrame.position.set(0, 3.36, 1.85);
    sg.add(signBoard, signFrame);

    // Roll-down corrugated steel shutter hood box + half-open shutter on the right bay!
    const shutterHood = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.42, 0.3, 0.3)), galvSteelMat);
    shutterHood.position.set(0, 2.54, 1.72);
    shutterHood.castShadow = true;
    const shutterGuideL = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.08, 2.26, 0.12)), ironGateMat);
    shutterGuideL.position.set(-2.14, 1.4, 1.72);
    const shutterGuideR = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.08, 2.26, 0.12)), ironGateMat);
    shutterGuideR.position.set(2.14, 1.4, 1.72);
    const shutterRight = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.42, 2.12, 0.04)), rollShutterMat);
    shutterRight.position.set(1.42, isAlt ? 1.76 : 1.38, 1.7);
    const shutterTopLip = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.86, isAlt ? 0.38 : 0.24, 0.04)), rollShutterMat);
    shutterTopLip.position.set(-0.7, isAlt ? 2.24 : 2.34, 1.7);
    sg.add(shutterHood, shutterGuideL, shutterGuideR, shutterRight, shutterTopLip);

    // Recessed interior wall backdrop + REAL 3D shelves & stocked colorful groceries!
    const goodsBackdrop = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(4.2, 2.22)), shopGoodsMat);
    goodsBackdrop.position.set(0, 1.48, -1.42);
    sg.add(goodsBackdrop);
    // Warm overhead fluorescent tube illuminating the recessed shop cavity
    const fluorMat = trackMat(makeMat({ color: 0xfff8dc, emissive: 0xffe49e, emissiveIntensity: 0.95, roughness: 0.2 }));
    const fluorTube = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.032, 0.032, 2.2, 8).rotateZ(Math.PI / 2)), fluorMat);
    fluorTube.position.set(-0.2, 2.62, 0.3);
    sg.add(fluorTube);
    const itemCols = [0xdc2626, 0xf59e0b, 0x16a34a, 0x2563eb, 0xf8fafc, 0xea580c, 0xca8a04, 0x0d9488];
    const itemMats = itemCols.map((col) => trackMat(makeMat({ color: col, roughness: 0.56 })));
    const tinG = trackGeom(new THREE.BoxGeometry(0.16, 0.24, 0.14));
    const jugG = trackGeom(new THREE.CylinderGeometry(0.068, 0.078, 0.28, 7));
    for (let ry = 0; ry < 3; ry++) {
      const sy = 1.1 + ry * 0.44;
      const shelf = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.8, 0.05, 0.36)), shelfMat);
      shelf.position.set(-0.1, sy, -0.92);
      sg.add(shelf);
      for (let ix = 0; ix < 11; ix++) {
        const mat = itemMats[(ix * 3 + ry * 5 + variant) % itemMats.length];
        const useJug = (ix + ry) % 3 === 0;
        const m = new THREE.Mesh(useJug ? jugG : tinG, mat);
        m.position.set(-1.72 + ix * 0.33, sy + (useJug ? 0.165 : 0.145), -0.9 + ((ix % 2) * 0.04));
        sg.add(m);
      }
    }

    // Wooden serving counter with glass snack display case sitting right on top!
    const counter = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.88, 0.1, 0.54)), woodMat);
    counter.position.set(-0.68, 1.06, 1.46);
    counter.castShadow = true;
    const counterBase = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.82, 0.74, 0.44)), dadoMat);
    counterBase.position.set(-0.68, 0.65, 1.42);
    const counterTrim = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.86, 0.05, 0.46)), woodMat);
    counterTrim.position.set(-0.68, 0.32, 1.43);
    // Small transparent snack box / bread showcase on counter edge
    const snackBox = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.68, 0.32, 0.36)), carGlassMat);
    snackBox.position.set(-1.42, 1.27, 1.48);
    const snackBase = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.7, 0.04, 0.38)), galvSteelMat);
    snackBase.position.set(-1.42, 1.12, 1.48);
    const snackInside = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.54, 0.12, 0.24)), itemMats[1]);
    snackInside.position.set(-1.42, 1.19, 1.48);
    sg.add(counter, counterBase, counterTrim, snackBox, snackBase, snackInside);

    // Authentic corrugated zinc awning (`راكوبة زنك سودانية`) on real steel RHS frame + rafters + hanging snack strips!
    const zincShade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(5.32, 0.055, 2.38)), corrugatedMat);
    zincShade.position.set(0, 2.58, 2.86);
    zincShade.rotation.x = 0.22;
    zincShade.castShadow = true;
    zincShade.receiveShadow = true;
    const fasciaTrim = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(5.36, 0.16, 0.06)), dadoMat);
    fasciaTrim.position.set(0, 2.28, 4.02);
    sg.add(zincShade, fasciaTrim);
    // Cross-purlin steel bars supporting roof sheet
    for (const pz of [2.1, 3.05, 3.92]) {
      const py = 2.58 - (pz - 2.86) * Math.sin(0.22) - 0.055;
      const purlin = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(5.26, 0.05, 0.05)), ironGateMat);
      purlin.position.set(0, py, pz);
      sg.add(purlin);
    }
    for (const px of [-2.44, 0.14, 2.44]) {
      const pole = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.036, 0.042, 2.24, 8)), ironGateMat);
      pole.position.set(px, 1.14, 3.84);
      pole.castShadow = true;
      const foot = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.075, 0.085, 0.08, 8)), curbConcreteMat);
      foot.position.set(px, 0.04, 3.84);
      const brace = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.04, 0.04, 0.54)), ironGateMat);
      brace.position.set(px, 2.1, 3.6);
      brace.rotation.x = -0.68;
      sg.add(pole, foot, brace);
    }
    // Colorful hanging chips/biscuit strips (`أكياس شيبس معلقة`) under awning beam!
    for (let si = 0; si < 3; si++) {
      const sxPos = -1.78 + si * 0.24;
      for (let pi = 0; pi < 3; pi++) {
        const pkt = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(0.14, 0.18, 0.025)),
          itemMats[(si * 2 + pi + variant) % itemMats.length]
        );
        pkt.position.set(sxPos, 2.14 - pi * 0.21, 3.74);
        sg.add(pkt);
      }
    }
    // Electric meter box + PVC conduit on left side facade
    const meterBox = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.28, 0.38, 0.14)), acBodyMat);
    meterBox.position.set(-2.36, 1.98, 1.88);
    const conduit = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.018, 0.018, 1.4, 6)), pvcPipeMat);
    conduit.position.set(-2.36, 2.86, 1.86);
    sg.add(meterBox, conduit);

    // Warm hanging bare shopfront tungsten bulb on twisted cord
    const bulbMat = trackMat(makeMat({ color: 0xfff3b0, emissive: 0xfbbf24, emissiveIntensity: 0.92, roughness: 0.2 }));
    const bulb = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.068, 8, 8)), bulbMat);
    bulb.position.set(-0.26, 2.28, 2.88);
    const bulbShade = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.15, 0.08, 10, 1, true)), galvSteelMat);
    bulbShade.position.set(-0.26, 2.34, 2.88);
    const bulbCord = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.008, 0.008, 0.28, 4)), darkMullionMat);
    bulbCord.position.set(-0.26, 2.48, 2.88);
    sg.add(bulb, bulbShade, bulbCord);

    // REAL 3D Illuminated Glass Beverage Display Fridge (`ثلاجة عرض`) — interior shelves, drinks & chrome handle!
    const fridgeGrp = new THREE.Group();
    fridgeGrp.position.set(-2.06, 0.28, 2.34);
    const fCab = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.76, 1.86, 0.64)), stuccoWhiteMat);
    fCab.position.y = 0.93;
    fCab.castShadow = true;
    const fBack = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.64, 1.38, 0.06)),
      trackMat(makeMat({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.52, roughness: 0.25 }))
    );
    fBack.position.set(0, 1.0, 0.27);
    const fHeader = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.72, 0.24, 0.08)),
      trackMat(makeMat({ color: isAlt ? 0xb91c1c : 0x0284c7, emissive: isAlt ? 0x7f1d1d : 0x0369a1, emissiveIntensity: 0.35, roughness: 0.3 }))
    );
    fHeader.position.set(0, 1.72, 0.31);
    const fGrille = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.68, 0.2, 0.06)), darkMullionMat);
    fGrille.position.set(0, 0.14, 0.31);
    for (let fy = 0; fy < 3; fy++) {
      const shY = 0.44 + fy * 0.38;
      const shMesh = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.62, 0.025, 0.12)), galvSteelMat);
      shMesh.position.set(0, shY, 0.28);
      fridgeGrp.add(shMesh);
      for (let bx = -2; bx <= 2; bx++) {
        const bMat = itemMats[(bx + 2 + fy * 2) % itemMats.length];
        const bot = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.032, 0.036, 0.22, 6)), bMat);
        bot.position.set(bx * 0.11, shY + 0.12, 0.29);
        fridgeGrp.add(bot);
      }
    }
    const fGlassDoor = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.62, 1.38)), rakshaGlassMat);
    fGlassDoor.position.set(0, 1.0, 0.335);
    const fHandle = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.03, 0.34, 0.045)), chromeMat);
    fHandle.position.set(0.28, 1.04, 0.36);
    const fBorderL = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.04, 1.44, 0.05)), galvSteelMat);
    fBorderL.position.set(-0.32, 1.0, 0.33);
    const fBorderR = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.04, 1.44, 0.05)), galvSteelMat);
    fBorderR.position.set(0.32, 1.0, 0.33);
    fridgeGrp.add(fCab, fBack, fHeader, fGrille, fGlassDoor, fHandle, fBorderL, fBorderR);
    sg.add(fridgeGrp);

    // Classic blue insulated ice cooler (`ترموس ثلج`) beside serving counter
    const coolerGrp = new THREE.Group();
    coolerGrp.position.set(-1.38, 0.28, 2.28);
    coolerGrp.rotation.y = 0.24;
    const cBody = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.56, 0.38, 0.36)), trackMat(makeMat({ color: 0x0369a1, roughness: 0.44 })));
    cBody.position.y = 0.19;
    cBody.castShadow = true;
    const cLid = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.58, 0.08, 0.38)), stuccoWhiteMat);
    cLid.position.y = 0.4;
    coolerGrp.add(cBody, cLid);
    sg.add(coolerGrp);

    // Slumped burlap sugar & flour sacks (`شوالات سكر ودقيق`) with rolled tied necks!
    const sackMat = trackMat(makeMat({ color: 0xc2a274, roughness: 0.98 }));
    const sackNeckMat = trackMat(makeMat({ color: 0x8f6f47, roughness: 0.98 }));
    for (const [bx, bz, ry] of [
      [-0.82, 2.86, 0.14],
      [-0.42, 2.94, -0.12],
    ]) {
      const sackGrp = new THREE.Group();
      sackGrp.position.set(bx, 0.28, bz);
      sackGrp.rotation.z = ry;
      const belly = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.24, 10, 8)), sackMat);
      belly.scale.set(0.95, 1.18, 0.72);
      belly.position.y = 0.26;
      belly.castShadow = true;
      const neck = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.11, 0.16, 0.14, 8)), sackMat);
      neck.position.y = 0.56;
      const tie = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.11, 0.02, 5, 10).rotateX(Math.PI / 2)), sackNeckMat);
      tie.position.y = 0.54;
      sackGrp.add(belly, neck, tie);
      sg.add(sackGrp);
    }

    // Wooden produce crate filled with clusters of individual tomatoes, oranges & limes!
    const prodCrate = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.84, 0.3, 0.5)), woodMat);
    prodCrate.position.set(0.38, 0.43, 2.74);
    prodCrate.castShadow = true;
    sg.add(prodCrate);
    const fruitCols = [0xdc2626, 0xf97316, 0x65a30d];
    const fruitMats = fruitCols.map((col) => trackMat(makeMat({ color: col, roughness: 0.54 })));
    const fruitG = trackGeom(new THREE.SphereGeometry(0.055, 7, 6));
    for (let fi = 0; fi < 3; fi++) {
      const cxBase = 0.14 + fi * 0.24;
      for (let pi = 0; pi < 6; pi++) {
        const fx = cxBase + ((pi % 3) - 1) * 0.07;
        const fz = 2.66 + Math.floor(pi / 3) * 0.14 + (pi % 2) * 0.03;
        const fy = 0.60 + (pi === 1 || pi === 4 ? 0.045 : 0);
        const fMesh = new THREE.Mesh(fruitG, fruitMats[fi]);
        fMesh.position.set(fx, fy, fz);
        sg.add(fMesh);
      }
    }

    // Stacked Sudanese cold-drink plastic crates (`صناديق البارد`) with visible bottle caps!
    const crateBlueMat = trackMat(makeMat({ color: 0x1d4ed8, roughness: 0.62 }));
    const crateRedMat = trackMat(makeMat({ color: 0xdc2626, roughness: 0.62 }));
    const crateGreenMat = trackMat(makeMat({ color: 0x15803d, roughness: 0.62 }));
    const darkHoleMat = trackMat(makeMat({ color: 0x18181b, roughness: 0.9 }));
    const capCols = [0xe0f2fe, 0xfef08a, 0x86efac];
    const addDrinkCrateStack = (cx: number, cz: number, tiers: number, mat: THREE.Material, capCol: number, rot = 0) => {
      const stack = new THREE.Group();
      stack.position.set(cx, 0.28, cz);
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
    addDrinkCrateStack(1.16, 2.5, 3, crateBlueMat, capCols[0], 0.06);
    addDrinkCrateStack(1.66, 2.46, 2, crateRedMat, capCols[1], -0.05);
    addDrinkCrateStack(1.42, 2.94, 2, crateGreenMat, capCols[2], 0.12);

    // Traditional Sudanese Foul Pot (`قدرة فول`) on low brick/charcoal burner
    if (!isAlt) {
      const foulGrp = new THREE.Group();
      foulGrp.position.set(-2.3, 0.28, 3.28);
      const burner = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.22, 0.25, 0.22, 8)), redBrickMat);
      burner.position.y = 0.11;
      burner.castShadow = true;
      const emberMat = trackMat(makeMat({ color: 0x7c2d12, emissive: 0xea580c, emissiveIntensity: 0.55, roughness: 0.9 }));
      const embers = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 8)), emberMat);
      embers.position.y = 0.22;
      const potMat = trackMat(makeMat({ color: 0xb8864b, roughness: 0.34, metalness: 0.72 }));
      const potBelly = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.19, 12, 10)), potMat);
      potBelly.scale.set(1.0, 1.18, 1.0);
      potBelly.position.y = 0.39;
      potBelly.castShadow = true;
      const potNeck = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.09, 0.12, 0.14, 10)), potMat);
      potNeck.position.y = 0.59;
      const potRim = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.1, 0.018, 6, 12)), potMat);
      potRim.rotation.x = Math.PI / 2;
      potRim.position.y = 0.66;
      const ladle = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.01, 0.012, 0.34, 5)), woodMat);
      ladle.position.set(0.05, 0.71, 0);
      ladle.rotation.z = -0.38;
      foulGrp.add(burner, embers, potBelly, potNeck, potRim, ladle);
      sg.add(foulGrp);
    }

    // REAL 3D WELDED IRON-BAR GAS CYLINDER CAGE (`قفص أسطوانات غاز` — replaces wireframe box!)
    const cageGrp = new THREE.Group();
    cageGrp.position.set(2.26, 0.28, 2.98);
    const gasMat = trackMat(makeMat({ color: isAlt ? 0x0f766e : 0x2b6cb0, roughness: 0.4, metalness: 0.42 }));
    const brassMat = trackMat(makeMat({ color: 0xd9a13b, roughness: 0.3, metalness: 0.85 }));
    for (const gx of [-0.16, 0.16]) {
      const cyl = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.14, 0.14, 0.46, 12)), gasMat);
      cyl.position.set(gx, 0.26, 0);
      cyl.castShadow = true;
      const dome = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)), gasMat);
      dome.scale.y = 0.48;
      dome.position.set(gx, 0.49, 0);
      const collar = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.065, 0.075, 0.085, 8, 1, true)), gasMat);
      collar.position.set(gx, 0.59, 0);
      const valve = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.022, 0.022, 0.06, 6)), brassMat);
      valve.position.set(gx, 0.58, 0);
      cageGrp.add(cyl, dome, collar, valve);
    }
    // Welded angle-iron corner posts, rails & vertical security bars
    const cW = 0.76;
    const cH = 0.76;
    const cD = 0.44;
    const postG = trackGeom(new THREE.BoxGeometry(0.032, cH, 0.032));
    for (const px of [-cW / 2, cW / 2]) {
      for (const pz of [-cD / 2, cD / 2]) {
        const cp = new THREE.Mesh(postG, ironGateMat);
        cp.position.set(px, cH / 2, pz);
        cp.castShadow = true;
        cageGrp.add(cp);
      }
    }
    for (const py of [0.06, cH - 0.02]) {
      for (const pz of [-cD / 2, cD / 2]) {
        const rail = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(cW + 0.03, 0.032, 0.032)), ironGateMat);
        rail.position.set(0, py, pz);
        cageGrp.add(rail);
      }
      for (const px of [-cW / 2, cW / 2]) {
        const rail = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.032, 0.032, cD + 0.03)), ironGateMat);
        rail.position.set(px, py, 0);
        cageGrp.add(rail);
      }
    }
    for (let bi = -2; bi <= 2; bi++) {
      const bar = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.008, 0.008, cH - 0.06, 6)), ironGateMat);
      bar.position.set(bi * 0.13, cH / 2, cD / 2);
      cageGrp.add(bar);
    }
    const topLid = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(cW + 0.04, 0.025, cD + 0.04)), galvSteelMat);
    topLid.position.set(0, cH, 0);
    cageGrp.add(topLid);
    sg.add(cageGrp);

    // Sidewalk A-frame shop placard (`ثلج • بارد • رصيد • غاز`)
    const placardGrp = new THREE.Group();
    placardGrp.position.set(-2.68, 0, 3.65);
    placardGrp.rotation.y = 0.36;
    const pMat = isAlt ? shopPlacardAltMat : shopPlacardMat;
    const pFront = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.56, 0.72, 0.03)), pMat);
    pFront.position.set(0, 0.38, 0.12);
    pFront.rotation.x = -0.18;
    pFront.castShadow = true;
    const pBack = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.56, 0.72, 0.03)), pMat);
    pBack.position.set(0, 0.38, -0.12);
    pBack.rotation.x = 0.18;
    placardGrp.add(pFront, pBack);
    sg.add(placardGrp);

    // Extra authentic Sudanese corner-shop realism details (minimal draw calls, high character!):
    // 1) Shrink-wrapped 6-pack mineral water bundles (`ربطات مياه`) stacked outside plinth corner
    const waterPackMat = trackMat(makeMat({ color: 0xbae6fd, transparent: true, opacity: 0.72, roughness: 0.22 }));
    const waterCapMat = trackMat(makeMat({ color: 0x0284c7, roughness: 0.35 }));
    for (let wi = 0; wi < 2; wi++) {
      const wp = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.36, 0.26, 0.24)), waterPackMat);
      wp.position.set(1.88, 0.41 + wi * 0.265, 2.02);
      wp.rotation.y = wi * 0.08 - 0.04;
      wp.castShadow = wi === 0;
      const wpTop = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.32, 0.025, 0.2)), waterCapMat);
      wpTop.position.set(1.88, 0.545 + wi * 0.265, 2.02);
      wpTop.rotation.y = wp.rotation.y;
      sg.add(wp, wpTop);
    }

    // 2) Small mounted telecom top-up placard (`رصيد / بنكك`) bolted on the middle awning pole
    const telCard = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.34, 0.42, 0.035)),
      trackMat(makeMat({ color: isAlt ? 0xd97706 : 0x0f766e, roughness: 0.48 }))
    );
    telCard.position.set(0.14, 1.56, 3.89);
    const telStripe = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.3, 0.1, 0.04)),
      trackMat(makeMat({ color: 0xfef08a, roughness: 0.5 }))
    );
    telStripe.position.set(0.14, 1.66, 3.895);
    sg.add(telCard, telStripe);

    // 3) Wire corner snack display stand (`ستاند شبس وبسكويت`) tucked beside the right doorway pier
    const rackX = 0.94;
    const rackZ = 1.98;
    const rackPostG = trackGeom(new THREE.BoxGeometry(0.026, 1.24, 0.026));
    for (const rxOff of [-0.18, 0.18]) {
      const rp = new THREE.Mesh(rackPostG, ironGateMat);
      rp.position.set(rackX + rxOff, 0.9, rackZ);
      sg.add(rp);
    }
    for (let rt = 0; rt < 3; rt++) {
      const ry = 0.56 + rt * 0.34;
      const tray = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.38, 0.04, 0.26)), galvSteelMat);
      tray.position.set(rackX, ry, rackZ);
      sg.add(tray);
      for (let rx = 0; rx < 3; rx++) {
        const pkt = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(0.1, 0.15, 0.14)),
          itemMats[(rx * 2 + rt + variant) % itemMats.length]
        );
        pkt.position.set(rackX - 0.11 + rx * 0.11, ry + 0.095, rackZ);
        sg.add(pkt);
      }
    }

    // 4) Heavy steel padlock & hasp on the right corrugated shutter + woven broom leaning beside wall
    const padlock = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.08, 0.09, 0.04)), brassMat);
    padlock.position.set(0.84, isAlt ? 0.8 : 0.42, 1.74);
    const broomStick = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.015, 0.015, 1.28, 5)), woodMat);
    broomStick.position.set(2.14, 0.92, 1.98);
    broomStick.rotation.z = 0.18;
    const broomHead = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.11, 0.24, 7)), sackMat);
    broomHead.position.set(2.26, 0.4, 1.98);
    broomHead.rotation.z = 0.18;
    // Delivery cardboard box tucked beneath serving counter + dusty plinth splash strip
    const delBox = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.46, 0.28, 0.36)), cartonScrapMat);
    delBox.position.set(0.18, 0.42, 1.48);
    delBox.rotation.y = 0.22;
    const plinthGrime = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(5.88, 0.14, 4.42)),
      mudSplashMat
    );
    plinthGrime.position.y = 0.07;
    // Awning corrugated valence trim + subtle weathered front rain gutter
    const rainGutter = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.042, 0.042, 5.34, 6, 1, true, 0, Math.PI)), galvSteelMat);
    rainGutter.rotation.z = Math.PI / 2;
    rainGutter.rotation.x = Math.PI;
    rainGutter.position.set(0, 2.22, 4.04);
    // Hanging plastic bag roll (`لفة أكياس`) on awning corner
    const bagRoll = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.048, 0.048, 0.24, 7)), trackMat(makeMat({ color: 0xe2e8f0, roughness: 0.5 })));
    bagRoll.rotation.z = Math.PI / 2;
    bagRoll.position.set(-1.12, 2.02, 3.82);

    // 5) Authentic Sudanese corner-shop sacks (`شوالات سكر، بصل، فحم`) neatly stacked on a simple pallet
    const sackPallet = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.52, 0.075, 0.78)), woodMat);
    sackPallet.position.set(-1.58, 0.038, 2.66);
    sackPallet.receiveShadow = true;
    sg.add(sackPallet);
    // Low-poly plump sack geometry shared across sugar, onion & charcoal sacks
    const plumpSackG = trackGeom(new THREE.BoxGeometry(0.56, 0.24, 0.4, 2, 1, 2));
    {
      const sp = plumpSackG.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sp.count; i++) {
        const px = sp.getX(i);
        const py = sp.getY(i);
        const pz = sp.getZ(i);
        const bulge = 1 + (1 - Math.abs(py) / 0.14) * 0.08;
        sp.setXYZ(i, px * bulge, py * (1 - Math.abs(px) * 0.32), pz * bulge);
      }
      plumpSackG.computeVertexNormals();
    }
    // Stacked sugar sacks (`شوالات سكر`)
    const sugarStack: Array<[number, number, number, number]> = [
      [-1.96, 0.19, 2.66, 0.06],
      [-1.94, 0.4, 2.65, -0.08],
      [-1.95, 0.6, 2.67, 0.12],
    ];
    for (const [sxPos, syPos, szPos, sRot] of sugarStack) {
      const sMesh = new THREE.Mesh(plumpSackG, sugarSackMat);
      sMesh.position.set(sxPos, syPos, szPos);
      sMesh.rotation.y = sRot;
      sMesh.castShadow = syPos < 0.25;
      sMesh.receiveShadow = true;
      sg.add(sMesh);
    }
    // Red mesh onion sacks (`شوالات بصل`)
    const onionBagG = trackGeom(new THREE.SphereGeometry(0.24, 10, 8));
    onionBagG.scale(1.0, 1.18, 0.92);
    for (const [oxPos, oyPos, ozPos, oRot] of [
      [-1.24, 0.33, 2.52, 0.2],
      [-1.2, 0.31, 2.9, -0.35],
    ] as Array<[number, number, number, number]>) {
      const oMesh = new THREE.Mesh(onionBagG, onionSackMat);
      oMesh.position.set(oxPos, oyPos, ozPos);
      oMesh.rotation.y = oRot;
      oMesh.castShadow = true;
      sg.add(oMesh);
    }
    // Tied black charcoal sacks (`شوالات فحم`) leaning neatly beside the pallet
    const coalTieG = trackGeom(new THREE.CylinderGeometry(0.055, 0.075, 0.09, 6));
    for (const [cxPos, czPos, cTilt, cYaw] of [
      [-0.78, 2.54, 0.1, 0.3],
      [-0.68, 2.9, -0.14, -0.4],
    ] as Array<[number, number, number, number]>) {
      const cBag = new THREE.Mesh(onionBagG, charcoalSackMat);
      cBag.scale.set(0.92, 1.32, 0.88);
      cBag.position.set(cxPos, 0.31, czPos);
      cBag.rotation.set(cTilt * 0.5, cYaw, cTilt);
      cBag.castShadow = true;
      const cTie = new THREE.Mesh(coalTieG, sackMat);
      cTie.position.set(cxPos - cTilt * 0.32, 0.64, czPos);
      sg.add(cBag, cTie);
    }

    sg.add(padlock, broomStick, broomHead, delBox, plinthGrime, rainGutter, bagRoll);

    // Authentic blue rooftop water tank (`صهريج أزرق`) + outlet pipe & satellite dish
    const tank = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.42, 0.43, 0.96, 14)), isAlt ? waterTankAltMat : waterTankMat);
    tank.position.set(-1.62, 4.46, -0.62);
    tank.castShadow = true;
    const tankLid = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(0.41, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
      isAlt ? waterTankAltMat : waterTankMat
    );
    tankLid.scale.y = 0.26;
    tankLid.position.set(-1.62, 4.94, -0.62);
    const tankPipe = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 6)), darkMullionMat);
    tankPipe.position.set(-1.26, 4.26, -0.62);
    tankPipe.rotation.z = 0.3;
    const shopDish = new THREE.Mesh(parabolicDishGeom, parabolicDishMat);
    shopDish.scale.setScalar(0.8);
    shopDish.position.set(1.72, 4.34, -0.58);
    shopDish.rotation.set(0.86, -0.45, 0);
    sg.add(tank, tankLid, tankPipe, shopDish);
    distantDetailsGroup.add(sg);
  };
  buildSudaneseShop(7.4, -7.8, 0, 0);
  // Keep NE corner shop shorter & tucked slightly east so the entire NE intersection is clearly visible!
  buildSudaneseShop(39.0, -1.6, -Math.PI / 2, 1, 0.64, 0.84);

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
  // =========================================================================
  // 8A. PHOTO-EXACT SCULPTED SUDANESE BAJAJ RE RAKSHA (`ركشة سودانية`)
  // =========================================================================
  // Shared rounded tire LatheGeometry helper so ALL wheels have realistic curved shoulders & tread crowns!
  const wheelGeomCache = new Map<
    string,
    {
      tireG: THREE.BufferGeometry;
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
      const hw = width * 0.5;
      const rIn = radius * 0.54;
      const rSh = radius * 0.9;
      const profile = [
        new THREE.Vector2(rIn, -hw),
        new THREE.Vector2(rSh, -hw * 0.98),
        new THREE.Vector2(radius * 0.99, -hw * 0.72),
        new THREE.Vector2(radius, -hw * 0.35),
        new THREE.Vector2(radius, hw * 0.35),
        new THREE.Vector2(radius * 0.99, hw * 0.72),
        new THREE.Vector2(rSh, hw * 0.98),
        new THREE.Vector2(rIn, hw),
      ];
      const tireG = trackGeom(new THREE.LatheGeometry(profile, 22));
      tireG.rotateZ(Math.PI / 2); // align axle along X
      tireG.computeVertexNormals();
      wgCache = {
        tireG,
        faceG: trackGeom(new THREE.CircleGeometry(radius * 0.95, 22)),
        hubG: trackGeom(
          new THREE.CylinderGeometry(radius * 0.14, radius * 0.2, width + 0.036, 12).rotateZ(Math.PI / 2)
        ),
      };
      wheelGeomCache.set(key, wgCache);
    }
    const steerPivot = new THREE.Group();
    steerPivot.position.set(x, y, z);
    steerPivot.rotation.order = 'YXZ';
    const wg = new THREE.Group();
    const tread = new THREE.Mesh(wgCache.tireG, tireMat);
    tread.castShadow = true;
    tread.receiveShadow = true;
    const faceOutR = new THREE.Mesh(wgCache.faceG, faceMat);
    faceOutR.rotation.y = Math.PI / 2;
    faceOutR.position.x = width * 0.502;
    const faceOutL = new THREE.Mesh(wgCache.faceG, faceMat);
    faceOutL.rotation.y = -Math.PI / 2;
    faceOutL.position.x = -width * 0.502;
    const hub = new THREE.Mesh(wgCache.hubG, rimMat);
    wg.add(tread, faceOutR, faceOutL, hub);
    steerPivot.add(wg);
    parent.add(steerPivot);
    return { steerPivot, pivot: wg, faceR: faceOutR, faceL: faceOutL };
  };

  // Sculpted Raksha lower bulbous front apron & leg-shield (plump rounded Bajaj RE curve matching reference photo!)
  // High-segment bevel creates soft pillowy curved side cheeks instead of flat extruded boxes!
  const rakshaNoseShape = new THREE.Shape();
  rakshaNoseShape.moveTo(0.24, 0.25);
  rakshaNoseShape.lineTo(0.58, 0.25);
  rakshaNoseShape.quadraticCurveTo(0.84, 0.30, 0.82, 0.52);
  rakshaNoseShape.quadraticCurveTo(0.81, 0.80, 0.66, 0.98);
  rakshaNoseShape.lineTo(0.49, 0.99);
  rakshaNoseShape.lineTo(0.40, 0.60);
  rakshaNoseShape.lineTo(0.24, 0.40);
  rakshaNoseShape.closePath();
  const makePlumpProfileGeom = (shape: THREE.Shape, width: number, bevel = 0.08, segs = 4) => {
    const depth = Math.max(0.06, width - bevel * 2);
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: segs,
      curveSegments: 14,
    });
    geom.translate(0, 0, -depth / 2);
    geom.rotateY(-Math.PI / 2);
    geom.computeVertexNormals();
    return trackGeom(geom);
  };
  const rakshaNoseGeom = makePlumpProfileGeom(rakshaNoseShape, 1.02, 0.115, 4);

  // Real OPEN-CUTOUT painted windshield frame (rounded top corners, thick rubber gasket ring inside!)
  const makeRakshaCabFrameGeom = () => {
    const outer = new THREE.Shape();
    outer.moveTo(-0.54, 0.0);
    outer.lineTo(0.54, 0.0);
    outer.lineTo(0.51, 0.54);
    outer.quadraticCurveTo(0.49, 0.66, 0.34, 0.67);
    outer.lineTo(-0.34, 0.67);
    outer.quadraticCurveTo(-0.49, 0.66, -0.51, 0.54);
    outer.closePath();

    const hole = new THREE.Path();
    hole.moveTo(-0.44, 0.075);
    hole.lineTo(0.44, 0.075);
    hole.lineTo(0.415, 0.49);
    hole.quadraticCurveTo(0.4, 0.57, 0.28, 0.58);
    hole.lineTo(-0.28, 0.58);
    hole.quadraticCurveTo(-0.4, 0.57, -0.415, 0.49);
    hole.closePath();
    outer.holes.push(hole);

    const g = new THREE.ExtrudeGeometry(outer, {
      depth: 0.068,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.022,
      bevelSegments: 2,
      curveSegments: 10,
    });
    g.translate(0, 0, -0.034);
    g.computeVertexNormals();
    return trackGeom(g);
  };
  const rakshaCabFrameGeom = makeRakshaCabFrameGeom();

  const makeRakshaGasketGeom = () => {
    const outer = new THREE.Shape();
    outer.moveTo(-0.455, 0.06);
    outer.lineTo(0.455, 0.06);
    outer.lineTo(0.43, 0.5);
    outer.quadraticCurveTo(0.415, 0.585, 0.29, 0.595);
    outer.lineTo(-0.29, 0.595);
    outer.quadraticCurveTo(-0.415, 0.585, -0.43, 0.5);
    outer.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-0.425, 0.09);
    hole.lineTo(0.425, 0.09);
    hole.lineTo(0.4, 0.48);
    hole.quadraticCurveTo(0.388, 0.555, 0.275, 0.562);
    hole.lineTo(-0.275, 0.562);
    hole.quadraticCurveTo(-0.388, 0.555, -0.4, 0.48);
    hole.closePath();
    outer.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(outer, { depth: 0.088, bevelEnabled: false, curveSegments: 10 });
    g.translate(0, 0, -0.044);
    return trackGeom(g);
  };
  const rakshaGasketGeom = makeRakshaGasketGeom();

  const makeRakshaGlassGeom = () => {
    const s = new THREE.Shape();
    s.moveTo(-0.43, 0.085);
    s.lineTo(0.43, 0.085);
    s.lineTo(0.405, 0.485);
    s.quadraticCurveTo(0.39, 0.56, 0.275, 0.568);
    s.lineTo(-0.275, 0.568);
    s.quadraticCurveTo(-0.39, 0.56, -0.405, 0.485);
    s.closePath();
    return trackGeom(new THREE.ShapeGeometry(s, 10));
  };
  const rakshaGlassGeom = makeRakshaGlassGeom();

  // Photo-exact taut matte rexine vinyl canopy roof + continuous rolled shoulders meeting windshield eyebrow!
  const createRakshaLoftedCanopy = () => {
    const segZ = 20;
    const segX = 16;
    const halfW = 0.62;
    const zMin = -1.16;
    const zMax = 0.50;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let iz = 0; iz <= segZ; iz++) {
      const vz = iz / segZ; // 0 rear -> 1 front
      const z = THREE.MathUtils.lerp(zMin, zMax, vz);
      // Smooth full arch along length with gentle downward curve into front windshield brow & rear tail
      let topY = 1.67 + Math.sin(vz * Math.PI) * 0.048;
      // Subtle taut bow seams mimicking internal tubular steel canopy frame
      topY += Math.max(0, Math.cos((vz - 0.32) * 20)) * 0.011;
      topY += Math.max(0, Math.cos((vz - 0.66) * 20)) * 0.009;
      if (vz < 0.16) topY -= Math.pow((0.16 - vz) / 0.16, 1.8) * 0.19;
      if (vz > 0.84) topY -= Math.pow((vz - 0.84) / 0.16, 1.65) * 0.085;
      for (let ix = 0; ix <= segX; ix++) {
        const vx = ix / segX;
        const nx = vx * 2 - 1;
        const x = nx * halfW;
        // Smooth rounded shoulder roll instead of boxy bevel!
        const sideDrop =
          Math.pow(Math.abs(nx), 2.2) * 0.115 +
          (Math.abs(nx) > 0.8 ? Math.pow((Math.abs(nx) - 0.8) / 0.2, 1.4) * 0.14 : 0);
        positions.push(x, topY - sideDrop, z);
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

  // Rear canvas side curtain flap hugging smoothly under the rounded canopy edge down to y=0.90!
  const makeRakshaCanvasSideGeom = () => {
    const s = new THREE.Shape();
    s.moveTo(-1.14, 0.90);
    s.lineTo(-0.56, 0.90);
    s.quadraticCurveTo(-0.51, 1.15, -0.49, 1.48);
    s.lineTo(-1.02, 1.52);
    s.quadraticCurveTo(-1.14, 1.46, -1.16, 1.24);
    s.lineTo(-1.14, 0.90);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false, curveSegments: 10 });
    g.translate(0, 0, -0.02);
    g.rotateY(-Math.PI / 2); // shape x -> +Z forward
    g.computeVertexNormals();
    return trackGeom(g);
  };
  const rakshaCanvasSideGeom = makeRakshaCanvasSideGeom();

  // Rear metal painted quarter tub (smoother sweeping Bajaj step-through S-curve + rounded rear body!)
  const rakshaRearShape = new THREE.Shape();
  rakshaRearShape.moveTo(-1.08, 0.25);
  rakshaRearShape.lineTo(0.24, 0.25);
  rakshaRearShape.lineTo(0.24, 0.32);
  rakshaRearShape.lineTo(-0.30, 0.32);
  rakshaRearShape.quadraticCurveTo(-0.43, 0.56, -0.54, 0.90);
  rakshaRearShape.lineTo(-1.10, 0.90);
  rakshaRearShape.quadraticCurveTo(-1.18, 0.58, -1.08, 0.25);
  const rakshaRearGeom = makePlumpProfileGeom(rakshaRearShape, 1.16, 0.068, 3);

  // Chunkier matte-black teardrop headlight cowl nestled flush onto the painted front fender crown!
  const makeTeardropHeadlightPodGeom = () => {
    const pts = [
      new THREE.Vector2(0.012, -0.22),
      new THREE.Vector2(0.075, -0.15),
      new THREE.Vector2(0.128, -0.03),
      new THREE.Vector2(0.14, 0.08),
      new THREE.Vector2(0.126, 0.145),
    ];
    const g = new THREE.LatheGeometry(pts, 18);
    g.rotateX(Math.PI / 2); // points along +Z
    return trackGeom(g);
  };
  const rHeadlightPodGeom = makeTeardropHeadlightPodGeom();

  // Shared tapered automotive greenhouse builder (used as inner structural cabin shell)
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
    pushQuad(v4, v5, v6, v7);
    pushQuad(v0, v1, v5, v4);
    pushQuad(v2, v3, v7, v6);
    pushQuad(v1, v2, v6, v5);
    pushQuad(v3, v0, v4, v7);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return trackGeom(g);
  };

  // Cached proud framed Sudanese license plate bracket helper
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
        frameG: trackGeom(new THREE.BoxGeometry(w + 0.032, h + 0.032, 0.024)),
        faceG: trackGeom(new THREE.PlaneGeometry(w, h)),
      };
      plateGeomCache.set(key, cached);
    }
    const pg = new THREE.Group();
    pg.position.set(x, y, z);
    pg.rotation.y = rotY;
    const frame = new THREE.Mesh(cached.frameG, darkMullionMat);
    const face = new THREE.Mesh(cached.faceG, plateMat);
    face.position.z = 0.014;
    pg.add(frame, face);
    parent.add(pg);
    return { group: pg, face };
  };

  // Soft ground contact shadow decal shared by vehicles
  const vehShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x120e09,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    })
  );

  // Shared MASTER Raksha geometries (photo-exact Bajaj RE proportions!)
  const rShadowG = trackGeom(new THREE.CircleGeometry(1.12, 20));
  const rFrontFenderG = trackGeom(
    new THREE.CylinderGeometry(0.275, 0.275, 0.24, 18, 1, true, Math.PI * 0.05, Math.PI * 0.92)
  );
  const rForkG = trackGeom(new THREE.CylinderGeometry(0.025, 0.025, 0.52, 8));
  const rShockG = trackGeom(new THREE.CylinderGeometry(0.042, 0.042, 0.24, 8));
  const rArchG = trackGeom(new THREE.CylinderGeometry(0.285, 0.285, 0.22, 16, 1, true, 0, Math.PI));
  const rArchLipG = trackGeom(new THREE.TorusGeometry(0.28, 0.026, 7, 16, Math.PI));
  const rFlapG = trackGeom(new THREE.BoxGeometry(0.2, 0.16, 0.018));
  const rFloorG = trackGeom(new THREE.BoxGeometry(1.12, 0.058, 1.38));
  const rSillLipG = trackGeom(new THREE.BoxGeometry(0.055, 0.068, 0.88));
  const rRibG = trackGeom(new THREE.BoxGeometry(0.025, 0.028, 0.54));
  const rLouverG = trackGeom(new THREE.PlaneGeometry(0.7, 0.3));
  const rMufflerG = trackGeom(new THREE.CylinderGeometry(0.052, 0.052, 0.36, 8));
  const rTailpipeG = trackGeom(new THREE.CylinderGeometry(0.022, 0.024, 0.24, 8));
  const rBackWallG = trackGeom(new THREE.BoxGeometry(1.18, 0.68, 0.08));
  const rRearWinFrameG = trackGeom(new THREE.BoxGeometry(0.66, 0.3, 0.045));
  const rRearWinG = trackGeom(new THREE.PlaneGeometry(0.58, 0.23));
  const rNoseGrilleG = trackGeom(new THREE.BoxGeometry(0.28, 0.42, 0.075));
  const rNoseGrilleFaceG = trackGeom(new THREE.PlaneGeometry(0.25, 0.39));
  const rDashG = trackGeom(new THREE.BoxGeometry(0.72, 0.14, 0.16));
  const rDashDialG = trackGeom(new THREE.PlaneGeometry(0.36, 0.12));
  const rSteerColG = trackGeom(new THREE.CylinderGeometry(0.024, 0.03, 0.38, 7));
  const rHBarG = trackGeom(new THREE.CylinderGeometry(0.018, 0.018, 0.58, 7));
  const rGripG = trackGeom(new THREE.CylinderGeometry(0.024, 0.024, 0.12, 7));
  const rPedestalG = trackGeom(new THREE.CylinderGeometry(0.185, 0.21, 0.34, 14));
  const rPedRingG = trackGeom(new THREE.TorusGeometry(0.196, 0.014, 6, 16).rotateX(Math.PI / 2));
  const rDrvSeatG = trackGeom(new THREE.BoxGeometry(0.41, 0.095, 0.39));
  const rDrvBackG = trackGeom(new THREE.BoxGeometry(0.39, 0.21, 0.09));
  const rDrvRodG = trackGeom(new THREE.CylinderGeometry(0.013, 0.013, 0.38, 6));
  const rDrvHoopG = trackGeom(new THREE.TorusGeometry(0.155, 0.013, 6, 16, Math.PI));
  const rPaxBenchG = trackGeom(new THREE.BoxGeometry(1.13, 0.15, 0.49));
  const rPaxBackG = trackGeom(new THREE.BoxGeometry(1.13, 0.56, 0.11));
  const rGrabBarG = trackGeom(new THREE.CylinderGeometry(0.014, 0.014, 0.48, 6));
  const rStanchionG = trackGeom(new THREE.CylinderGeometry(0.018, 0.018, 1.24, 7));
  const rFBumperG = trackGeom(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 8));
  const rBWingG = trackGeom(new THREE.CylinderGeometry(0.022, 0.022, 0.28, 7));
  const rBezelG = trackGeom(new THREE.CylinderGeometry(0.106, 0.12, 0.055, 18));
  const rHeadlightG = trackGeom(new THREE.CylinderGeometry(0.09, 0.09, 0.038, 18));
  const rWheelCapG = trackGeom(new THREE.SphereGeometry(0.042, 10, 8));
  const rTurnHousG = trackGeom(new THREE.BoxGeometry(0.22, 0.068, 0.06));
  const rTurnAmberG = trackGeom(new THREE.BoxGeometry(0.125, 0.048, 0.03));
  const rTurnClearG = trackGeom(new THREE.BoxGeometry(0.072, 0.048, 0.03));
  const rMArmG = trackGeom(new THREE.CylinderGeometry(0.01, 0.01, 0.24, 6));
  const rMirrorDiskG = trackGeom(new THREE.CylinderGeometry(0.082, 0.082, 0.026, 16));
  const rWiperG = trackGeom(new THREE.BoxGeometry(0.024, 0.46, 0.02));
  const rCurtainRollG = trackGeom(new THREE.CylinderGeometry(0.038, 0.038, 0.72, 8));
  const rRackBarG = trackGeom(new THREE.CylinderGeometry(0.014, 0.014, 0.96, 6));
  const rTPodG = trackGeom(new THREE.BoxGeometry(0.22, 0.095, 0.05));
  const rTlG = trackGeom(new THREE.BoxGeometry(0.11, 0.07, 0.026));
  const rTAmbG = trackGeom(new THREE.BoxGeometry(0.058, 0.07, 0.026));
  const rChevronG = trackGeom(new THREE.BoxGeometry(1.06, 0.068, 0.016));
  const rRearBumperG = trackGeom(new THREE.CylinderGeometry(0.024, 0.024, 1.06, 8));
  const rSideNumG = trackGeom(new THREE.PlaneGeometry(0.32, 0.125));
  const rSeamLipG = trackGeom(new THREE.BoxGeometry(0.038, 0.032, 0.62));
  const rWellG = trackGeom(new THREE.CylinderGeometry(0.275, 0.275, 0.21, 14, 1, true, 0, Math.PI).rotateZ(Math.PI / 2));

  // Shared ultra-lightweight low-poly Sudanese driver & passenger figures (minimal draw calls!)
  const occHeadG = trackGeom(new THREE.SphereGeometry(0.088, 8, 6));
  const occTorsoG = trackGeom(new THREE.BoxGeometry(0.26, 0.36, 0.17));
  const occLegsG = trackGeom(new THREE.BoxGeometry(0.24, 0.11, 0.24));
  const occArmG = trackGeom(new THREE.CylinderGeometry(0.036, 0.032, 0.27, 6));
  const occCapG = trackGeom(new THREE.CylinderGeometry(0.072, 0.086, 0.055, 8));
  const occSkinMats = [
    trackMat(makeMat({ color: 0x5c3c24, roughness: 0.85 })),
    trackMat(makeMat({ color: 0x6f4a2e, roughness: 0.85 })),
    trackMat(makeMat({ color: 0x472c18, roughness: 0.86 })),
  ];
  const occShirtMats = [
    trackMat(makeMat({ color: 0xece5d8, roughness: 0.88 })), // cream jalabiya
    trackMat(makeMat({ color: 0x2563eb, roughness: 0.84 })), // blue shirt
    trackMat(makeMat({ color: 0x374151, roughness: 0.86 })), // dark slate
    trackMat(makeMat({ color: 0x9a3412, roughness: 0.85 })), // rust terracotta
    trackMat(makeMat({ color: 0x166534, roughness: 0.85 })), // emerald shirt
    trackMat(makeMat({ color: 0x8b1e3f, roughness: 0.86 })), // Sudanese thobe maroon
    trackMat(makeMat({ color: 0x0e7490, roughness: 0.85 })), // Nile teal
    trackMat(makeMat({ color: 0xb45309, roughness: 0.86 })), // warm ochre
  ];
  const occHeadwrapMats = [
    trackMat(makeMat({ color: 0xf4efe6, roughness: 0.9 })),  // white emma/turban
    trackMat(makeMat({ color: 0x1e293b, roughness: 0.9 })),  // dark hijab
    trackMat(makeMat({ color: 0x7c2d12, roughness: 0.88 })), // henna/rust scarf
    trackMat(makeMat({ color: 0x0f766e, roughness: 0.88 })), // teal scarf
    trackMat(makeMat({ color: 0x3f2e24, roughness: 0.9 })),  // dark hair/cap
  ];
  const occBagMat = trackMat(makeMat({ color: 0x4b3621, roughness: 0.88 }));
  const occPantsMat = trackMat(makeMat({ color: 0x1e293b, roughness: 0.9 }));
  const occTurbanG = trackGeom(new THREE.TorusGeometry(0.088, 0.036, 7, 12).rotateX(Math.PI / 2));
  const occScarfDrapeG = trackGeom(new THREE.BoxGeometry(0.22, 0.2, 0.14));
  const occBagG = trackGeom(new THREE.BoxGeometry(0.18, 0.13, 0.12));
  const buildSeatedPerson = (shirtIdx: number, skinIdx: number, isDriver = false, variant = 0) => {
    const p = new THREE.Group();
    const skin = occSkinMats[Math.abs(skinIdx) % occSkinMats.length];
    const shirt = occShirtMats[Math.abs(shirtIdx) % occShirtMats.length];
    const legs = new THREE.Mesh(occLegsG, variant % 4 === 2 ? shirt : occPantsMat);
    legs.position.set(0, 0.05, 0.08);
    const torso = new THREE.Mesh(occTorsoG, shirt);
    torso.position.set(0, 0.26, -0.02);
    torso.rotation.x = isDriver ? 0.16 : -0.06;
    const head = new THREE.Mesh(occHeadG, skin);
    head.position.set(0, 0.51, isDriver ? 0.02 : -0.03);
    p.add(legs, torso, head);
    if (isDriver) {
      const cap = new THREE.Mesh(occCapG, occPantsMat);
      cap.position.set(0, 0.58, 0.02);
      p.add(cap);
      for (const sx of [-1, 1]) {
        const arm = new THREE.Mesh(occArmG, shirt);
        arm.rotation.x = Math.PI / 2 - 0.18;
        arm.rotation.z = sx * -0.14;
        arm.position.set(sx * 0.14, 0.34, 0.13);
        p.add(arm);
      }
    } else {
      const style = Math.abs(variant) % 4;
      const wrapMat = occHeadwrapMats[(Math.abs(shirtIdx) + Math.abs(variant)) % occHeadwrapMats.length];
      if (style === 0) {
        // Sudanese emma/turban
        const turb = new THREE.Mesh(occTurbanG, occHeadwrapMats[0]);
        turb.position.set(0, 0.56, -0.03);
        p.add(turb);
      } else if (style === 1) {
        // Draped scarf / hijab / thobe shoulder wrap
        const scarf = new THREE.Mesh(occScarfDrapeG, wrapMat);
        scarf.position.set(0, 0.45, -0.05);
        const cap = new THREE.Mesh(occCapG, wrapMat);
        cap.scale.set(1.08, 1.12, 1.08);
        cap.position.set(0, 0.56, -0.03);
        p.add(scarf, cap);
      } else {
        const cap = new THREE.Mesh(occCapG, style === 2 ? wrapMat : occHeadwrapMats[4]);
        cap.position.set(0, 0.575, -0.03);
        p.add(cap);
      }
      // Subtle folded arms resting on lap + occasional shopping bag/parcel
      for (const sx of [-1, 1]) {
        const arm = new THREE.Mesh(occArmG, shirt);
        arm.scale.set(0.9, 0.78, 0.9);
        arm.rotation.x = Math.PI / 2 - 0.55;
        arm.rotation.z = sx * 0.24;
        arm.position.set(sx * 0.135, 0.24, 0.07);
        p.add(arm);
      }
      if (style === 1 || style === 3) {
        const bag = new THREE.Mesh(occBagG, occBagMat);
        bag.position.set(0, 0.15, 0.12);
        bag.rotation.y = (style === 1 ? 1 : -1) * 0.2;
        p.add(bag);
      }
    }
    return p;
  };

  const buildRaksha = (x: number, z: number, rotY: number, livery = 0, plateIdx = 0) => {
    const r = new THREE.Group();
    r.position.set(x, 0.015, z);
    r.rotation.y = rotY;
    const initLiv =
      rakshaLiveries[((livery % rakshaLiveries.length) + rakshaLiveries.length) % rakshaLiveries.length];
    const paintMeshes: THREE.Mesh[] = [];
    const canopyMeshes: THREE.Mesh[] = [];
    const seatMeshes: THREE.Mesh[] = [];
    const wheelPivots: THREE.Group[] = [];
    const wheelFaces: THREE.Mesh[] = [];

    const sh = new THREE.Mesh(rShadowG, vehShadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.scale.set(0.74, 1.28, 1);
    sh.position.set(0, 0.008, -0.02);
    r.add(sh);

    // Steerable front fork assembly (front wheel + fender + fork + shock rotate together!)
    const frontForkSteer = new THREE.Group();
    frontForkSteer.position.set(0, 0, 0.94);
    frontForkSteer.rotation.order = 'YXZ';
    r.add(frontForkSteer);

    // 3 sculpted wheels (front mounted inside frontForkSteer at local z = 0 with glossy chrome hubcap bosses!)
    for (let wi = 0; wi < 3; wi++) {
      const [wx, wz] = wi === 0 ? [0, 0] : wi === 1 ? [-0.55, -0.64] : [0.55, -0.64];
      const wParent = wi === 0 ? frontForkSteer : r;
      const w = addSculptedWheel(wParent, wx, 0.22, wz, 0.22, 0.148, initLiv.wheelFace);
      for (const sx of [-1, 1]) {
        const cap = new THREE.Mesh(rWheelCapG, chromeMat);
        cap.scale.set(0.55, 1, 1);
        cap.position.set(sx * 0.088, 0, 0);
        w.pivot.add(cap);
      }
      wheelPivots.push(w.pivot);
      wheelFaces.push(w.faceR, w.faceL);
    }

    // Front wheel trailing-link fork + shock + body-colored wrap fender (turn WITH the front tire!)
    const frontFender = new THREE.Mesh(rFrontFenderG, initLiv.body);
    frontFender.rotation.z = Math.PI / 2;
    frontFender.position.set(0, 0.22, 0);
    frontFender.castShadow = true;
    paintMeshes.push(frontFender);
    const fork = new THREE.Mesh(rForkG, chromeMat);
    fork.position.set(0, 0.44, -0.14);
    fork.rotation.x = 0.28;
    const shockCoil = new THREE.Mesh(rShockG, rakshaPlasticBlackMat);
    shockCoil.position.set(0.055, 0.34, -0.08);
    shockCoil.rotation.x = 0.24;
    frontForkSteer.add(frontFender, fork, shockCoil);

    // Body-mounted black teardrop headlight pod on nose apron
    const hlPod = new THREE.Mesh(rHeadlightPodGeom, rakshaPlasticBlackMat);
    hlPod.position.set(0, 0.505, 0.945);
    hlPod.castShadow = true;
    const bezel = new THREE.Mesh(rBezelG, chromeMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(0, 0.505, 1.088);
    const headlight = new THREE.Mesh(rHeadlightG, headlightMat);
    headlight.rotation.x = Math.PI / 2;
    headlight.position.set(0, 0.505, 1.11);
    r.add(hlPod, bezel, headlight);

    // Flared body-colored rear wheel arches + dark wheel-well cavity + pressed horizontal side stiffening ribs + rubber flaps!
    for (const sx of [-0.57, 0.57]) {
      const well = new THREE.Mesh(rWellG, interiorDarkMat);
      well.position.set(sx * 0.92, 0.24, -0.64);
      const arch = new THREE.Mesh(rArchG, initLiv.body);
      arch.rotation.z = Math.PI / 2;
      arch.position.set(sx, 0.24, -0.64);
      const archLip = new THREE.Mesh(rArchLipG, initLiv.body);
      archLip.rotation.y = Math.PI / 2;
      archLip.position.set(sx + Math.sign(sx) * 0.095, 0.24, -0.64);
      paintMeshes.push(arch, archLip);
      const flap = new THREE.Mesh(rFlapG, tireMat);
      flap.position.set(sx, 0.14, -0.94);
      // Lower step-through painted sill edge + black rubber tread lip
      const sill = new THREE.Mesh(rSillLipG, initLiv.body);
      sill.position.set(sx * 0.96, 0.28, -0.14);
      paintMeshes.push(sill);
      const sillTrim = new THREE.Mesh(rSillLipG, tireMat);
      sillTrim.scale.set(0.7, 0.4, 0.96);
      sillTrim.position.set(sx * 1.0, 0.31, -0.14);
      // Two crisp horizontal stamped sheet-metal stiffening ribs below the canvas seam!
      for (const ry of [0.66, 0.80]) {
        const rib = new THREE.Mesh(rRibG, initLiv.body);
        rib.position.set(sx * 1.11, ry, -0.80);
        paintMeshes.push(rib);
        r.add(rib);
      }
      // Subtle black vinyl stitched hem lip along y = 0.90 canvas-to-metal seam
      const seamLip = new THREE.Mesh(rSeamLipG, tireMat);
      seamLip.position.set(sx * 1.07, 0.90, -0.84);
      r.add(well, arch, archLip, flap, sill, sillTrim, seamLip);
    }

    // Main cohesive single-color sheet-metal body: plump rounded bulbous nose + rear quarter tub
    const nose = new THREE.Mesh(rakshaNoseGeom, initLiv.body);
    nose.castShadow = true;
    nose.receiveShadow = true;
    const rearTub = new THREE.Mesh(rakshaRearGeom, initLiv.body);
    rearTub.castShadow = true;
    rearTub.receiveShadow = true;
    paintMeshes.push(nose, rearTub);
    const floorBoard = new THREE.Mesh(rFloorG, tireMat);
    floorBoard.position.set(0, 0.29, -0.02);
    // Tall vertical black nose horn-grille cover with embossed `RE` emblem (sits proudly on bulbous curve!)
    const noseGrille = new THREE.Mesh(rNoseGrilleG, rakshaPlasticBlackMat);
    noseGrille.position.set(0, 0.64, 0.928);
    noseGrille.rotation.x = -0.14;
    const noseGrilleFace = new THREE.Mesh(rNoseGrilleFaceG, rakshaNoseGrilleMat);
    noseGrilleFace.position.set(0, 0.64, 0.97);
    noseGrilleFace.rotation.x = -0.14;
    // Engine cooling louver vents + exposed chrome exhaust tip peeking out near rear wheel!
    const louverBack = new THREE.Mesh(rLouverG, engineLouverMat);
    louverBack.rotation.y = Math.PI;
    louverBack.position.set(0, 0.52, -1.23);
    const muffler = new THREE.Mesh(rMufflerG, darkMullionMat);
    muffler.rotation.x = Math.PI / 2;
    muffler.position.set(0.32, 0.2, -1.04);
    const tailpipe = new THREE.Mesh(rTailpipeG, chromeMat);
    tailpipe.rotation.x = Math.PI / 2;
    tailpipe.position.set(0.34, 0.19, -1.24);
    r.add(nose, rearTub, floorBoard, noseGrille, noseGrilleFace, louverBack, muffler, tailpipe);

    // Tall painted windshield surround frame with REAL cutout + thick black rubber gasket + clear glass!
    const cabGrp = new THREE.Group();
    cabGrp.position.set(0, 0.94, 0.59);
    cabGrp.rotation.x = -0.22;
    const cabFrame = new THREE.Mesh(rakshaCabFrameGeom, initLiv.body);
    cabFrame.castShadow = true;
    paintMeshes.push(cabFrame);
    const gasket = new THREE.Mesh(rakshaGasketGeom, tireMat);
    const wsGlass = new THREE.Mesh(rakshaGlassGeom, rakshaGlassMat);
    wsGlass.position.z = 0.012;
    // Single angled black wiper blade sweeping from bottom-left!
    const wiper = new THREE.Mesh(rWiperG, tireMat);
    wiper.position.set(-0.08, 0.3, 0.048);
    wiper.rotation.z = -0.44;
    cabGrp.add(cabFrame, gasket, wsGlass, wiper);
    r.add(cabGrp);

    // Horizontal rectangular amber+clear turn signals cleanly tucked on upper rounded nose corners!
    for (const sx of [-0.35, 0.35]) {
      const turnHousing = new THREE.Mesh(rTurnHousG, darkMullionMat);
      turnHousing.position.set(sx, 0.91, 0.805);
      const tAmber = new THREE.Mesh(rTurnAmberG, amberMat);
      tAmber.position.set(sx - Math.sign(sx) * 0.032, 0.91, 0.835);
      const tClear = new THREE.Mesh(rTurnClearG, reverseLightMat);
      tClear.position.set(sx + Math.sign(sx) * 0.058, 0.91, 0.835);
      r.add(turnHousing, tAmber, tClear);
    }

    // Iconic round chrome-backed convex side mirrors on thin curved black stalks!
    for (const sx of [-1, 1]) {
      const stalk = new THREE.Mesh(rMArmG, tireMat);
      stalk.rotation.z = Math.PI / 2;
      stalk.position.set(sx * 0.55, 1.28, 0.45);
      const mirror = new THREE.Mesh(rMirrorDiskG, chromeMat);
      mirror.rotation.x = Math.PI / 2;
      mirror.position.set(sx * 0.67, 1.29, 0.45);
      r.add(stalk, mirror);
    }

    // Interior cockpit: rounded oval black molded pedestal, snow-leopard seat, arched chrome U-hoop backrest!
    const dash = new THREE.Mesh(rDashG, rakshaPlasticBlackMat);
    dash.position.set(0, 0.96, 0.44);
    const dashDial = new THREE.Mesh(rDashDialG, rakshaDashMat);
    dashDial.rotation.y = Math.PI;
    dashDial.position.set(0, 0.96, 0.35);
    const steerCol = new THREE.Mesh(rSteerColG, rakshaPlasticBlackMat);
    steerCol.position.set(0, 0.85, 0.40);
    steerCol.rotation.x = -0.35;
    const handlebarSteer = new THREE.Group();
    handlebarSteer.position.set(0, 0.99, 0.36);
    handlebarSteer.rotation.order = 'YXZ';
    const hBar = new THREE.Mesh(rHBarG, chromeMat);
    hBar.rotation.z = Math.PI / 2;
    hBar.position.set(0, 0, -0.05);
    handlebarSteer.add(hBar);
    for (const gx of [-0.26, 0.26]) {
      const grip = new THREE.Mesh(rGripG, tireMat);
      grip.rotation.z = Math.PI / 2;
      grip.position.set(gx, 0, -0.05);
      handlebarSteer.add(grip);
    }
    r.add(handlebarSteer);
    const pedestal = new THREE.Mesh(rPedestalG, rakshaPlasticBlackMat);
    pedestal.scale.set(1.06, 1, 0.92);
    pedestal.position.set(0, 0.46, 0.08);
    const pedRing = new THREE.Mesh(rPedRingG, tireMat);
    pedRing.scale.set(1.06, 1, 0.92);
    pedRing.position.set(0, 0.48, 0.08);
    const drvSeat = new THREE.Mesh(rDrvSeatG, initLiv.seat);
    drvSeat.position.set(0, 0.66, 0.08);
    const drvBack = new THREE.Mesh(rDrvBackG, initLiv.seat);
    drvBack.position.set(0, 0.93, -0.09);
    for (const rx of [-0.11, 0.11]) {
      const rod = new THREE.Mesh(rDrvRodG, chromeMat);
      rod.position.set(rx, 0.78, -0.09);
      r.add(rod);
    }
    // Signature arched chrome U-hoop visible rising above/behind the driver backrest in the photo!
    const drvHoop = new THREE.Mesh(rDrvHoopG, chromeMat);
    drvHoop.position.set(0, 1.01, -0.10);
    const paxBench = new THREE.Mesh(rPaxBenchG, initLiv.seat);
    paxBench.position.set(0, 0.66, -0.58);
    const paxBack = new THREE.Mesh(rPaxBackG, initLiv.seat);
    paxBack.position.set(0, 0.98, -0.84);
    paxBack.rotation.x = -0.14;
    const grabBar = new THREE.Mesh(rGrabBarG, chromeMat);
    grabBar.rotation.z = Math.PI / 2;
    grabBar.position.set(0, 0.94, -0.16);
    seatMeshes.push(drvSeat, drvBack, paxBench, paxBack);
    r.add(dash, dashDial, steerCol, pedestal, pedRing, drvSeat, drvBack, drvHoop, paxBench, paxBack, grabBar);

    // Taut matte rexine vinyl canopy + rear drape side curtains + stenciled Arabic fleet numbers (`١٤٠٢`)!
    const canopy = new THREE.Mesh(rakshaLoftedCanopyGeom, initLiv.canopy);
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    canopyMeshes.push(canopy);
    const backWall = new THREE.Mesh(rBackWallG, initLiv.canopy);
    backWall.position.set(0, 1.24, -1.11);
    backWall.rotation.x = 0.05;
    canopyMeshes.push(backWall);
    const rearWinFrame = new THREE.Mesh(rRearWinFrameG, tireMat);
    rearWinFrame.position.set(0, 1.25, -1.15);
    const rearWin = new THREE.Mesh(rRearWinG, rakshaGlassMat);
    rearWin.rotation.y = Math.PI;
    rearWin.position.set(0, 1.25, -1.175);
    r.add(canopy, backWall, rearWinFrame, rearWin);

    const sideNumMeshes: THREE.Mesh[] = [];
    for (const sx of [-1, 1]) {
      const sideCurtain = new THREE.Mesh(rakshaCanvasSideGeom, initLiv.canopy);
      sideCurtain.position.x = sx * 0.598;
      sideCurtain.castShadow = true;
      canopyMeshes.push(sideCurtain);
      // Hand-painted white/yellow Arabic number stenciled cleanly on rear canvas quarter!
      const sNum = new THREE.Mesh(rSideNumG, initLiv.numMat);
      sNum.position.set(sx * 0.624, 1.03, -0.84);
      sNum.rotation.y = sx * (Math.PI / 2);
      sideNumMeshes.push(sNum);
      // Thin vertical black steel support stanchion pole separating entry from rear quarter!
      const stanchion = new THREE.Mesh(rStanchionG, tireMat);
      stanchion.position.set(sx * 0.57, 0.92, -0.24);
      r.add(sideCurtain, sNum, stanchion);
    }

    // Optional per-condition extras (so Rakshas are NOT all identical clones!)
    const bumperGrp = new THREE.Group();
    const fBumper = new THREE.Mesh(rFBumperG, chromeMat);
    fBumper.rotation.z = Math.PI / 2;
    fBumper.position.set(0, 0.34, 1.19);
    for (const sx of [-0.54, 0.54]) {
      const bWing = new THREE.Mesh(rBWingG, chromeMat);
      bWing.rotation.x = Math.PI / 2;
      bWing.position.set(sx, 0.34, 1.05);
      bumperGrp.add(bWing);
    }
    bumperGrp.add(fBumper);
    bumperGrp.visible = initLiv.hasBumper;
    r.add(bumperGrp);

    const rainCurtainGrp = new THREE.Group();
    for (const sx of [-0.59, 0.59]) {
      const curtainRoll = new THREE.Mesh(rCurtainRollG, tireMat);
      curtainRoll.rotation.x = Math.PI / 2;
      curtainRoll.position.set(sx, 1.48, -0.14);
      rainCurtainGrp.add(curtainRoll);
    }
    rainCurtainGrp.visible = initLiv.hasRainCurtain;
    r.add(rainCurtainGrp);

    const roofRackGrp = new THREE.Group();
    for (const rx of [-0.4, 0.4]) {
      const rail = new THREE.Mesh(rRackBarG, chromeMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(rx, 1.72, -0.34);
      roofRackGrp.add(rail);
    }
    roofRackGrp.visible = initLiv.hasRack;
    r.add(roofRackGrp);

    // Rear fascia: taillights, amber turn lamps, chevron strip, rubber bumper & yellow plate
    for (const tx of [-0.42, 0.42]) {
      const tPod = new THREE.Mesh(rTPodG, darkMullionMat);
      tPod.position.set(tx, 0.65, -1.212);
      const tl = new THREE.Mesh(rTlG, taillightMat);
      tl.position.set(tx - Math.sign(tx) * 0.032, 0.65, -1.236);
      const tAmb = new THREE.Mesh(rTAmbG, amberMat);
      tAmb.position.set(tx + Math.sign(tx) * 0.056, 0.65, -1.236);
      r.add(tPod, tl, tAmb);
    }
    const chevronStrip = new THREE.Mesh(rChevronG, chevronTapeMat);
    chevronStrip.position.set(0, 0.38, -1.208);
    const rearBumper = new THREE.Mesh(rRearBumperG, chromeMat);
    rearBumper.rotation.z = Math.PI / 2;
    rearBumper.position.set(0, 0.27, -1.245);

    // Authentic Sudanese GREEN Raksha plates (`خ ر` + number) front & rear matching reference photo!
    const initPlateMat = plateRakshaMats[plateIdx % plateRakshaMats.length];
    const rearPlate = addFramedLicensePlate(r, 0, 0.66, -1.228, Math.PI, 0.48, 0.2, initPlateMat);
    const frontPlate = addFramedLicensePlate(
      r,
      0,
      0.835,
      0.945,
      0,
      0.36,
      0.145,
      initPlateMat
    );
    frontPlate.group.rotation.x = -0.19;

    r.rotation.order = 'YXZ';
    r.add(chevronStrip, rearBumper);

    // Seated Sudanese driver (always present) + optional rear passengers (0 for empty/parked, 1-3 for occupied!)
    const driverMesh = buildSeatedPerson(livery + plateIdx, livery, true, 0);
    driverMesh.position.set(0, 0.69, 0.05);
    r.add(driverMesh);

    const paxGrp = new THREE.Group();
    const paxA = buildSeatedPerson(livery + 2, livery + 1, false, livery + plateIdx);
    paxA.position.set(-0.28, 0.72, -0.54);
    const paxB = buildSeatedPerson(livery + 5, livery + 2, false, livery + plateIdx + 1);
    paxB.position.set(0.28, 0.72, -0.54);
    const paxC = buildSeatedPerson(livery + 6, livery, false, livery + plateIdx + 2);
    paxC.position.set(0.0, 0.72, -0.56);
    paxGrp.add(paxA, paxB, paxC);
    paxGrp.visible = false;
    r.add(paxGrp);

    const setPassengers = (count: number) => {
      const n = Math.max(0, Math.min(3, Math.floor(count)));
      if (n === 0) {
        paxGrp.visible = false;
        paxA.visible = false;
        paxB.visible = false;
        paxC.visible = false;
        return;
      }
      paxGrp.visible = true;
      if (n === 1) {
        paxA.visible = true;
        paxA.position.set(0.14, 0.72, -0.54);
        paxB.visible = false;
        paxC.visible = false;
      } else if (n === 2) {
        paxA.visible = true;
        paxA.position.set(-0.27, 0.72, -0.54);
        paxB.visible = true;
        paxB.position.set(0.27, 0.72, -0.54);
        paxC.visible = false;
      } else {
        paxA.visible = true;
        paxA.position.set(-0.34, 0.72, -0.53);
        paxB.visible = true;
        paxB.position.set(0.34, 0.72, -0.53);
        paxC.visible = true;
        paxC.position.set(0.0, 0.72, -0.57);
      }
    };

    const setLivery = (nextIdx: number) => {
      const liv =
        rakshaLiveries[((nextIdx % rakshaLiveries.length) + rakshaLiveries.length) % rakshaLiveries.length];
      for (const m of paintMeshes) m.material = liv.body;
      for (const m of canopyMeshes) m.material = liv.canopy;
      for (const m of seatMeshes) m.material = liv.seat;
      for (const m of wheelFaces) m.material = liv.wheelFace;
      for (const m of sideNumMeshes) m.material = liv.numMat;
      bumperGrp.visible = liv.hasBumper;
      rainCurtainGrp.visible = liv.hasRainCurtain;
      roofRackGrp.visible = liv.hasRack;
      const nextPlate = plateRakshaMats[nextIdx % plateRakshaMats.length];
      rearPlate.face.material = nextPlate;
      frontPlate.face.material = nextPlate;
    };
    return {
      group: r,
      setLivery,
      setPassengers,
      wheelPivots,
      frontForkSteer,
      handlebarSteer,
      driverMesh,
      paxGrp,
    };
  };

  // Diverse informal fleet of 5 Rakshas: 2 calm waiting Rakshas (DRIVER ONLY!), others mix occupied (1-3 riders) & empty!
  const rakshaEastSeeds = [
    { z: 20.55, livery: 0, stopX: 28.78, yaw: 0.2, speed: 9.2, parked: true, slot: 0, paxCount: 0 },   // Hero Yellow waiting (driver only)
    { z: 11.0, livery: 1, stopX: 28.82, yaw: 0.16, speed: 8.6, parked: true, slot: 1, paxCount: 0 },   // Classic Black waiting (driver only)
    { z: 1.5, livery: 2, stopX: 28.8, yaw: 0.18, speed: 10.6, parked: false, slot: -1, paxCount: 2 },   // Emerald Green cruising with 2 passengers
    { z: -9.5, livery: 3, stopX: 28.82, yaw: 0.17, speed: 9.8, parked: false, slot: -1, paxCount: 0 }, // Dusty Yellow cruising empty
    { z: -21.0, livery: 4, stopX: 28.8, yaw: 0.19, speed: 11.4, parked: false, slot: -1, paxCount: 3 }, // Maroon cruising fast with 3 passengers
  ];
  const rakshaQueue = rakshaEastSeeds.map((seed, idx) => {
    const startX = seed.parked ? seed.stopX : 30.35 + (idx % 2 === 0 ? 0.14 : -0.1);
    const built = buildRaksha(startX, seed.z, seed.parked ? seed.yaw : 0, seed.livery, idx);
    built.setPassengers(seed.parked ? 0 : seed.paxCount);
    root.add(built.group);
    return {
      mesh: built.group,
      setLivery: built.setLivery,
      setPassengers: built.setPassengers,
      wheelPivots: built.wheelPivots,
      frontForkSteer: built.frontForkSteer,
      handlebarSteer: built.handlebarSteer,
      driverMesh: built.driverMesh,
      paxGrp: built.paxGrp,
      paxCount: seed.parked ? 0 : seed.paxCount,
      hasPassengers: !seed.parked && seed.paxCount > 0,
      liveryIdx: seed.livery,
      z: seed.z,
      x: startX,
      vx: 0,
      vz: 0,
      yaw: seed.parked ? seed.yaw : 0,
      pitch: 0,
      roll: 0,
      speed: seed.parked ? 0 : seed.speed,
      cruiseSpeed: seed.speed,
      laneOffset: (idx % 2 === 0 ? 0.14 : -0.1),
      state: (seed.parked ? 'stopped' : 'cruising') as 'cruising' | 'pulling_off' | 'stopped' | 'pulling_in',
      stopTimer: seed.slot === 0 ? 18.0 : seed.slot === 1 ? 28.5 : 0,
      engineOn: idx === 0,
      queueSlot: seed.slot,
      targetStopZ: seed.z,
      targetStopX: seed.stopX,
      targetYaw: seed.yaw,
      stoppedThisPass: seed.parked,
      idlePhase: idx * 2.1,
    };
  });

  // Opposite-side & far shoulder parked Rakshas (driver only, clear of clinic front)
  const rakshaOppNorthBuilt = buildRaksha(34.72, 4.9, -0.34, 4, 2);
  rakshaOppNorthBuilt.setPassengers(0);
  root.add(rakshaOppNorthBuilt.group);
  const rakshaOppSouthBuilt = buildRaksha(34.86, 30.6, -0.44, 5, 3);
  rakshaOppSouthBuilt.setPassengers(0);
  root.add(rakshaOppSouthBuilt.group);
  const cruisingRakshaNorthBuilt = buildRaksha(14.6, -3.55, -Math.PI / 2 + 0.16, 6, 1);
  cruisingRakshaNorthBuilt.setPassengers(2);
  const cruisingRakshaNorth = cruisingRakshaNorthBuilt.group;
  root.add(cruisingRakshaNorth);

  // =========================================================================
  // 8B. AUTHENTIC SUDANESE TOYOTA HILUX DOUBLE-CAB (`بوكسي هايلوكس 4x4`)
  // Sculpted wheel-arch profile, real A/B/C pillars, tinted glass over dark interior,
  // hollow bed, varied Khartoum payloads (rollbar / spare tire + sacks / canopy!)
  // =========================================================================
  const hiluxBodyShape = new THREE.Shape();
  hiluxBodyShape.moveTo(-2.22, 0.42);
  hiluxBodyShape.lineTo(-1.72, 0.42);
  // Rear wheel arch cutout
  hiluxBodyShape.absarc(-1.26, 0.42, 0.45, Math.PI, 0, true);
  hiluxBodyShape.lineTo(0.89, 0.42);
  // Front wheel arch cutout
  hiluxBodyShape.absarc(1.34, 0.42, 0.45, Math.PI, 0, true);
  hiluxBodyShape.lineTo(2.18, 0.42);
  hiluxBodyShape.quadraticCurveTo(2.3, 0.56, 2.26, 0.88);
  hiluxBodyShape.quadraticCurveTo(2.2, 1.0, 2.04, 1.02);
  hiluxBodyShape.lineTo(1.22, 1.07); // smoothly sloped hood
  hiluxBodyShape.lineTo(-0.32, 1.07);
  hiluxBodyShape.lineTo(-2.2, 1.05);
  hiluxBodyShape.quadraticCurveTo(-2.28, 0.84, -2.22, 0.42);
  hiluxBodyShape.closePath();
  const hiluxBodyGeom = buildProfileGeom(hiluxBodyShape, 1.78, 0.045);

  const hiluxRoofCapGeom = buildTaperedCabinGeom(0.76, -0.28, 0.58, -0.24, 1.56, 1.68, 0.78, 0.71);

  const buildHiluxPickup = (
    cx: number,
    cz: number,
    rotY: number,
    bodyMat: THREE.Material,
    tailgateMat: THREE.Material,
    plateMat: THREE.MeshStandardMaterial = plateCarMat,
    variant: 'open_chrome' | 'loaded_work' | 'canopy' = 'open_chrome',
    stripeMat?: THREE.Material
  ) => {
    const h = new THREE.Group();
    h.position.set(cx, 0.02, cz);
    h.rotation.y = rotY;
    const wheelPivots: THREE.Group[] = [];
    const frontSteerPivots: THREE.Group[] = [];

    const sh = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(2.22, 4.92)), vehShadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(0, 0.008, 0.02);
    h.add(sh);

    // Solid dark chassis underbody frame rail & rear axle housing
    const chassis = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.42, 0.16, 4.02)), interiorDarkMat);
    chassis.position.set(0, 0.36, -0.02);
    h.add(chassis);

    // 4 lifted rugged Hilux 6-lug rounded tires + dark inner wells + flared fender arches!
    const archFlareG = trackGeom(new THREE.TorusGeometry(0.45, 0.045, 8, 18, Math.PI));
    const wellInnerG = trackGeom(new THREE.CylinderGeometry(0.44, 0.44, 0.34, 16, 1, true, 0, Math.PI).rotateZ(Math.PI / 2));
    for (const [wx, wz] of [
      [-0.86, 1.34],
      [0.86, 1.34],
      [-0.86, -1.26],
      [0.86, -1.26],
    ]) {
      const w = addSculptedWheel(h, wx, 0.36, wz, 0.36, 0.24, wheelHiluxFaceMat);
      wheelPivots.push(w.pivot);
      if (wz > 0) frontSteerPivots.push(w.steerPivot);
      const well = new THREE.Mesh(wellInnerG, interiorDarkMat);
      well.position.set(wx * 0.9, 0.4, wz);
      const flare = new THREE.Mesh(archFlareG, variant === 'loaded_work' ? bedLinerMat : bodyMat);
      flare.rotation.y = Math.PI / 2;
      flare.position.set(wx + Math.sign(wx) * 0.06, 0.42, wz);
      const mudflap = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.24, 0.24, 0.025)), tireMat);
      mudflap.position.set(wx, 0.26, wz - 0.43);
      h.add(well, flare, mudflap);
    }

    // Main sculpted lower body with real curved wheel-arch cutouts!
    const body = new THREE.Mesh(hiluxBodyGeom, bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    h.add(body);

    // Dark recessed interior cabin shell (dashboard + seats + headrests visible through tinted glass!)
    const innerHull = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.48, 0.42, 1.24)), interiorDarkMat);
    innerHull.position.set(0, 1.06, 0.34);
    h.add(innerHull);
    for (const sz of [0.46, -0.04]) {
      for (const sx of [-0.36, 0.36]) {
        const seatB = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.42, 0.38, 0.14)), interiorSeatMat);
        seatB.position.set(sx, 1.22, sz - 0.14);
        seatB.rotation.x = -0.14;
        const headR = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.2, 0.14, 0.09)), interiorSeatMat);
        headR.position.set(sx, 1.46, sz - 0.18);
        h.add(seatB, headR);
      }
    }
    const dash = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.44, 0.18, 0.34)), interiorDarkMat);
    dash.position.set(0, 1.18, 0.88);
    h.add(dash);

    // Sculpted roof cap + real A/B/C pillars framing recessed tinted glass!
    const roofCap = new THREE.Mesh(hiluxRoofCapGeom, bodyMat);
    roofCap.castShadow = true;
    roofCap.receiveShadow = true;
    h.add(roofCap);
    for (const sx of [-1, 1]) {
      // Sloped front A-pillar
      const aPillar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.085, 0.68, 0.095)), bodyMat);
      aPillar.position.set(sx * 0.74, 1.32, 0.92);
      aPillar.rotation.set(-0.56, 0, sx * 0.14);
      // Blacked-out middle B-pillar
      const bPillar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.075, 0.56, 0.11)), darkMullionMat);
      bPillar.position.set(sx * 0.77, 1.33, 0.28);
      bPillar.rotation.z = sx * 0.14;
      // Wide sturdy rear C-pillar
      const cPillar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.11, 0.58, 0.16)), bodyMat);
      cPillar.position.set(sx * 0.76, 1.33, -0.25);
      cPillar.rotation.z = sx * 0.14;
      // Recessed tinted side window glass
      const sideGlass = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.16, 0.48)), carGlassMat);
      sideGlass.rotation.order = 'YXZ';
      sideGlass.rotation.y = sx * (Math.PI / 2);
      sideGlass.rotation.x = -0.14;
      sideGlass.position.set(sx * 0.745, 1.32, 0.28);
      // Running boards, door handles, side mirrors & classic optional side pinstripe!
      const step = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.16, 0.055, 1.72)), bedLinerMat);
      step.position.set(sx * 0.94, 0.36, 0.18);
      const mirror = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.18, 0.14, 0.11)), chromeMat);
      mirror.position.set(sx * 0.97, 1.15, 0.74);
      const mStalk = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 0.045, 0.05)), darkMullionMat);
      mStalk.position.set(sx * 0.87, 1.13, 0.74);
      for (const hz of [0.38, -0.12]) {
        const handle = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.032, 0.042, 0.14)), chromeMat);
        handle.position.set(sx * 0.94, 0.94, hz);
        h.add(handle);
      }
      if (stripeMat) {
        const stripe = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(3.1, 0.16)), stripeMat);
        stripe.rotation.y = sx * (Math.PI / 2);
        stripe.position.set(sx * 0.942, 0.76, -0.18);
        h.add(stripe);
      }
      // Swept-back projector headlights + amber corners
      const hl = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.36, 0.18, 0.09)), headlightMat);
      hl.position.set(sx * 0.62, 0.82, 2.29);
      const hlAmb = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.09, 0.17, 0.09)), amberMat);
      hlAmb.position.set(sx * 0.82, 0.82, 2.26);
      const fog = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.058, 0.058, 0.045, 10).rotateX(Math.PI / 2)), headlightMat);
      fog.position.set(sx * 0.64, 0.52, 2.395);
      // Vertical multi-lens rear taillights
      const tlPod = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.17, 0.36, 0.065)), darkMullionMat);
      tlPod.position.set(sx * 0.84, 0.79, -2.29);
      const tlRed = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.13, 0.18, 0.03)), taillightMat);
      tlRed.position.set(sx * 0.84, 0.87, -2.318);
      const tlAmb = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.13, 0.07, 0.03)), amberMat);
      tlAmb.position.set(sx * 0.84, 0.74, -2.318);
      const tlRev = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.13, 0.06, 0.03)), reverseLightMat);
      tlRev.position.set(sx * 0.84, 0.66, -2.318);
      h.add(aPillar, bPillar, cPillar, sideGlass, step, mirror, mStalk, hl, hlAmb, fog, tlPod, tlRed, tlAmb, tlRev);
    }

    // Raked front windshield & rear cab glass
    const fWin = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.42, 0.72)), carGlassMat);
    fWin.position.set(0, 1.32, 0.96);
    fWin.rotation.x = -0.62;
    for (const wx of [-0.28, 0.24]) {
      const wiper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.024, 0.44, 0.02)), tireMat);
      wiper.position.set(wx, 1.13, 1.14);
      wiper.rotation.set(-0.62, 0, -0.44);
      h.add(wiper);
    }
    const rWin = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.38, 0.44)), carGlassMat);
    rWin.rotation.y = Math.PI;
    rWin.position.set(0, 1.34, -0.295);
    h.add(fWin, rWin);

    // Recessed dark cargo bed liner + rear stamped TOYOTA tailgate
    const bedRecess = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.56, 0.08, 1.8)), bedLinerMat);
    bedRecess.position.set(0, 0.98, -1.28);
    const tailgateFace = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.72, 0.48)), tailgateMat);
    tailgateFace.rotation.y = Math.PI;
    tailgateFace.position.set(0, 0.78, -2.302);
    const tailgateCap = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.82, 0.045, 0.1)), bedLinerMat);
    tailgateCap.position.set(0, 1.07, -2.22);
    h.add(bedRecess, tailgateFace, tailgateCap);

    // Sculpted bed equipment variants (open chrome rollbar / loaded workhorse / color-matched canopy with roof rails!)
    if (variant === 'canopy') {
      const canopyShell = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.76, 0.58, 1.84)), bodyMat);
      canopyShell.position.set(0, 1.36, -1.28);
      canopyShell.castShadow = true;
      for (const sx of [-0.885, 0.885]) {
        const cWin = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.42, 0.34)), carGlassMat);
        cWin.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        cWin.position.set(sx, 1.38, -1.28);
        h.add(cWin);
      }
      // Subtle galvanized utility roof rack bars atop canopy
      for (const sx of [-0.62, 0.62]) {
        const rail = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.045, 0.055, 1.56)), bedLinerMat);
        rail.position.set(sx, 1.675, -1.28);
        h.add(rail);
      }
      const cRearWin = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.38, 0.34)), carGlassMat);
      cRearWin.rotation.y = Math.PI;
      cRearWin.position.set(0, 1.38, -2.205);
      h.add(canopyShell, cRearWin);
    } else {
      // Classic tubular sports rollbar
      const rbMat = variant === 'open_chrome' ? chromeMat : bedLinerMat;
      const rbTop = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.56, 0.068, 0.068)), rbMat);
      rbTop.position.set(0, 1.62, -0.44);
      for (const sx of [-0.74, 0.74]) {
        const rbPost = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.036, 0.036, 0.58, 8)), rbMat);
        rbPost.position.set(sx, 1.34, -0.44);
        const rbDiag = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.032, 0.032, 0.96, 8)), rbMat);
        rbDiag.position.set(sx, 1.32, -0.84);
        rbDiag.rotation.x = 0.96;
        h.add(rbPost, rbDiag);
      }
      h.add(rbTop);
      if (variant === 'loaded_work') {
        // Authentic Sudanese pickup cargo: spare tire + blue water jerrycan + burlap cargo sack!
        const spTire = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.28, 0.1, 8, 16).rotateX(Math.PI / 2)), tireMat);
        spTire.position.set(-0.34, 1.12, -1.48);
        const jCan = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.28, 0.36, 0.2)), trackMat(makeMat({ color: 0x0284c7, roughness: 0.48 })));
        jCan.position.set(0.46, 1.18, -1.04);
        const sack = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.68, 0.24, 0.48)), trackMat(makeMat({ color: 0xc2a274, roughness: 0.96 })));
        sack.position.set(0.24, 1.12, -1.66);
        sack.rotation.y = 0.18;
        h.add(spTire, jCan, sack);
      }
    }

    // Hood scoop bulge + sculpted front/rear bumpers + TOYOTA grille + bull-bar on work variant
    const hoodBulge = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.92, 0.055, 0.88)), bodyMat);
    hoodBulge.position.set(0, 1.075, 1.66);
    hoodBulge.rotation.x = 0.05;
    const fBumper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.9, 0.28, 0.24)), bodyMat);
    fBumper.position.set(0, 0.54, 2.28);
    const fIntake = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.04, 0.13, 0.06)), darkMullionMat);
    fIntake.position.set(0, 0.47, 2.385);
    const grille = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.98, 0.24)), pickupGrilleMat);
    grille.position.set(0, 0.82, 2.328);
    const rBumper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.92, 0.22, 0.2)), chromeMat);
    rBumper.position.set(0, 0.48, -2.29);
    const rStepPad = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.9, 0.032, 0.18)), tireMat);
    rStepPad.position.set(0, 0.595, -2.31);
    const exhaust = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.036, 0.036, 0.28, 8).rotateX(Math.PI / 2)), chromeMat);
    exhaust.position.set(0.58, 0.32, -2.3);
    h.add(hoodBulge, fBumper, fIntake, grille, rBumper, rStepPad, exhaust);

    if (variant === 'loaded_work') {
      const bbTop = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.24, 0.058, 0.058)), darkMullionMat);
      bbTop.position.set(0, 0.92, 2.46);
      const bbMid = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.28, 0.055, 0.055)), darkMullionMat);
      bbMid.position.set(0, 0.65, 2.47);
      for (const sx of [-0.54, 0.54]) {
        const bbPost = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.06, 0.52, 0.06)), darkMullionMat);
        bbPost.position.set(sx, 0.68, 2.46);
        h.add(bbPost);
      }
      h.add(bbTop, bbMid);
    }

    addFramedLicensePlate(h, 0, 0.58, 2.418, 0, 0.58, 0.22, plateMat);
    addFramedLicensePlate(h, 0, 0.49, -2.4, Math.PI, 0.58, 0.22, plateMat);
    return { group: h, wheelPivots, frontSteerPivots };
  };

  // =========================================================================
  // 8C. SCULPTED AERODYNAMIC TOYOTA COROLLA SEDAN (`تويوتا كرولا / صالون`)
  // Smooth curved wheel-arch body, real pillars, tinted glass over dark interior!
  // =========================================================================
  const sedanBodyShape = new THREE.Shape();
  sedanBodyShape.moveTo(-1.92, 0.3);
  sedanBodyShape.lineTo(-1.54, 0.3);
  sedanBodyShape.absarc(-1.16, 0.3, 0.36, Math.PI, 0, true);
  sedanBodyShape.lineTo(0.84, 0.3);
  sedanBodyShape.absarc(1.22, 0.3, 0.36, Math.PI, 0, true);
  sedanBodyShape.lineTo(1.9, 0.3);
  sedanBodyShape.quadraticCurveTo(2.04, 0.46, 1.98, 0.72);
  sedanBodyShape.quadraticCurveTo(1.88, 0.84, 1.66, 0.86);
  sedanBodyShape.lineTo(1.02, 0.90);
  sedanBodyShape.lineTo(-1.32, 0.90);
  sedanBodyShape.lineTo(-1.82, 0.88);
  sedanBodyShape.quadraticCurveTo(-2.0, 0.82, -2.0, 0.56);
  sedanBodyShape.quadraticCurveTo(-2.0, 0.36, -1.92, 0.3);
  sedanBodyShape.closePath();
  const sedanBodyGeom = buildProfileGeom(sedanBodyShape, 1.66, 0.05);
  const sedanRoofCapGeom = buildTaperedCabinGeom(0.56, -0.78, 0.44, -0.66, 1.28, 1.38, 0.72, 0.65);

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
    const frontSteerPivots: THREE.Group[] = [];

    const sh = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(2.04, 4.32)), vehShadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(0, 0.008, 0);
    c.add(sh);

    const chassis = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.36, 0.14, 3.6)), interiorDarkMat);
    chassis.position.set(0, 0.28, 0);
    c.add(chassis);

    const wellG = trackGeom(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 14, 1, true, 0, Math.PI).rotateZ(Math.PI / 2));
    for (const [wx, wz] of [
      [-0.81, 1.22],
      [0.81, 1.22],
      [-0.81, -1.16],
      [0.81, -1.16],
    ]) {
      const w = addSculptedWheel(c, wx, 0.295, wz, 0.295, 0.195, wheelCorollaFaceMat);
      wheelPivots.push(w.pivot);
      if (wz > 0) frontSteerPivots.push(w.steerPivot);
      const well = new THREE.Mesh(wellG, interiorDarkMat);
      well.position.set(wx * 0.9, 0.31, wz);
      c.add(well);
    }

    const lowerBody = new THREE.Mesh(sedanBodyGeom, bodyMat);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    c.add(lowerBody);

    // Dark recessed cabin interior (seats, headrests, dashboard visible through tinted glass!)
    const innerBase = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.36, 0.28, 1.72)), interiorDarkMat);
    innerBase.position.set(0, 0.94, -0.14);
    c.add(innerBase);
    for (const sz of [0.22, -0.36]) {
      for (const sx of [-0.32, 0.32]) {
        const seatB = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.38, 0.32, 0.12)), interiorSeatMat);
        seatB.position.set(sx, 1.06, sz - 0.12);
        seatB.rotation.x = -0.18;
        const headR = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.18, 0.12, 0.08)), interiorSeatMat);
        headR.position.set(sx, 1.26, sz - 0.18);
        c.add(seatB, headR);
      }
    }

    // Sculpted curved roof cap + REAL A/B/C pillars framing recessed tinted glass!
    const roofCap = new THREE.Mesh(sedanRoofCapGeom, bodyMat);
    roofCap.castShadow = true;
    roofCap.receiveShadow = true;
    c.add(roofCap);

    for (const sx of [-1, 1]) {
      const aPillar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.075, 0.66, 0.085)), bodyMat);
      aPillar.position.set(sx * 0.69, 1.1, 0.72);
      aPillar.rotation.set(-0.78, 0, sx * 0.18);
      const bPillar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.07, 0.44, 0.1)), darkMullionMat);
      bPillar.position.set(sx * 0.72, 1.12, -0.12);
      bPillar.rotation.z = sx * 0.18;
      const cPillar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.1, 0.68, 0.16)), bodyMat);
      cPillar.position.set(sx * 0.68, 1.1, -0.98);
      cPillar.rotation.set(0.76, 0, sx * 0.18);
      const sWin = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.52, 0.38)), carGlassMat);
      sWin.rotation.order = 'YXZ';
      sWin.rotation.y = sx * (Math.PI / 2);
      sWin.rotation.x = -0.18;
      sWin.position.set(sx * 0.695, 1.1, -0.12);
      // Chrome lower window beltline molding, side mirrors, door handles & rub strip
      const beltChrome = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.025, 0.028, 1.78)), chromeMat);
      beltChrome.position.set(sx * 0.765, 0.91, -0.12);
      const mirror = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.15, 0.095, 0.1)), bodyMat);
      mirror.position.set(sx * 0.91, 0.95, 0.56);
      for (const hz of [0.16, -0.44]) {
        const handle = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.028, 0.036, 0.13)), chromeMat);
        handle.position.set(sx * 0.878, 0.78, hz);
        c.add(handle);
      }
      // Swept-back Corolla headlights + amber corners + fog lights + wrap-around taillights!
      const hl = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.35, 0.135, 0.085)), headlightMat);
      hl.position.set(sx * 0.58, 0.68, 2.045);
      const hlAmb = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.09, 0.125, 0.085)), amberMat);
      hlAmb.position.set(sx * 0.77, 0.68, 2.005);
      const fog = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 10).rotateX(Math.PI / 2)), headlightMat);
      fog.position.set(sx * 0.56, 0.44, 2.118);
      const tl = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.38, 0.145, 0.075)), taillightMat);
      tl.position.set(sx * 0.56, 0.72, -2.035);
      const tlRev = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.14, 0.06, 0.078)), reverseLightMat);
      tlRev.position.set(sx * 0.45, 0.69, -2.04);
      c.add(aPillar, bPillar, cPillar, sWin, beltChrome, mirror, hl, hlAmb, fog, tl, tlRev);
    }

    // Raked front windshield & rear backlight glass
    const fWin = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.32, 0.76)), carGlassMat);
    fWin.position.set(0, 1.11, 0.75);
    fWin.rotation.x = -0.82;
    for (const wx of [-0.24, 0.22]) {
      const wiper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.022, 0.36, 0.018)), tireMat);
      wiper.position.set(wx, 0.96, 0.97);
      wiper.rotation.set(-0.82, 0, -0.45);
      c.add(wiper);
    }
    const rWin = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.3, 0.74)), carGlassMat);
    rWin.rotation.order = 'YXZ';
    rWin.rotation.y = Math.PI;
    rWin.rotation.x = -0.82;
    rWin.position.set(0, 1.11, -1.04);
    c.add(fWin, rWin);

    // Rounded sculpted bumpers, twin-bar chrome grille, trunk garnish, exhaust & shark-fin antenna
    const fBumper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.78, 0.23, 0.2)), bodyMat);
    fBumper.position.set(0, 0.44, 2.02);
    const fIntake = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.96, 0.095, 0.05)), darkMullionMat);
    fIntake.position.set(0, 0.39, 2.11);
    const grille = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.8, 0.175)), sedanGrilleMat);
    grille.position.set(0, 0.67, 2.068);
    const rBumper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.78, 0.23, 0.18)), bodyMat);
    rBumper.position.set(0, 0.44, -2.0);
    const trunkChrome = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.76, 0.032, 0.04)), chromeMat);
    trunkChrome.position.set(0, 0.75, -2.048);
    const exhaust = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.032, 0.032, 0.22, 8).rotateX(Math.PI / 2)), chromeMat);
    exhaust.position.set(0.48, 0.28, -2.02);
    const sharkFin = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.04, 0.08, 0.16)), bodyMat);
    sharkFin.position.set(0, 1.41, -0.56);
    c.add(fBumper, fIntake, grille, rBumper, trunkChrome, exhaust, sharkFin);

    addFramedLicensePlate(c, 0, 0.47, 2.13, 0, 0.56, 0.21, plateMat);
    addFramedLicensePlate(c, 0, 0.62, -2.085, Math.PI, 0.56, 0.21, plateMat);
    return { group: c, wheelPivots, frontSteerPivots };
  };

  // =========================================================================
  // 8D. AUTHENTIC SUDANESE TOYOTA HIACE COMMUTER MINIBUS (`هايس / حافلة`)
  // Compact boxy van with side passenger windows, blue commuter stripe & roof rack!
  // =========================================================================
  const buildHiaceVan = (
    x: number,
    z: number,
    rotY: number,
    bodyMat: THREE.Material,
    stripeColor: number,
    plateMat: THREE.MeshStandardMaterial
  ) => {
    const v = new THREE.Group();
    v.position.set(x, 0.02, z);
    v.rotation.y = rotY;
    const wheelPivots: THREE.Object3D[] = [];
    const frontSteerPivots: THREE.Object3D[] = [];
    const wellG = trackGeom(new THREE.BoxGeometry(0.28, 0.42, 0.78));
    for (const [wx, wz] of [
      [-0.84, 1.48],
      [0.84, 1.48],
      [-0.84, -1.32],
      [0.84, -1.32],
    ]) {
      const w = addSculptedWheel(v, wx, 0.32, wz, 0.32, 0.21, wheelHiluxFaceMat);
      wheelPivots.push(w.pivot);
      if (wz > 0) frontSteerPivots.push(w.steerPivot);
      const well = new THREE.Mesh(wellG, interiorDarkMat);
      well.position.set(wx * 0.9, 0.34, wz);
      const mudflap = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.22, 0.2, 0.022)), tireMat);
      mudflap.position.set(wx, 0.22, wz - 0.36);
      v.add(well, mudflap);
    }
    // Boxy commuter body + tapered short nose + subtle curved roof
    const lowerHull = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.86, 0.92, 4.46)), bodyMat);
    lowerHull.position.set(0, 0.84, 0.02);
    lowerHull.castShadow = true;
    lowerHull.receiveShadow = true;
    const upperCab = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.78, 0.76, 4.18)), bodyMat);
    upperCab.position.set(0, 1.62, -0.06);
    upperCab.castShadow = true;
    const roofCap = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.66, 0.09, 3.98)), bodyMat);
    roofCap.position.set(0, 2.02, -0.08);
    // Iconic Sudanese commuter side accent stripe
    const vStripeMat = trackMat(makeMat({ color: stripeColor, roughness: 0.42, metalness: 0.14 }));
    for (const sx of [-0.935, 0.935]) {
      const st = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.02, 0.14, 4.32)), vStripeMat);
      st.position.set(sx, 0.98, 0.02);
      const winBand = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(3.65, 0.48)), carGlassMat);
      winBand.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      winBand.position.set(sx > 0 ? 0.896 : -0.896, 1.56, -0.14);
      const mirror = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.16, 0.2, 0.1)), darkMullionMat);
      mirror.position.set(sx > 0 ? 0.99 : -0.99, 1.38, 1.9);
      // Black window pillar dividers along passenger cabin
      for (const pz of [0.88, -0.1, -1.06]) {
        const pil = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.026, 0.5, 0.09)), darkMullionMat);
        pil.position.set(sx > 0 ? 0.892 : -0.892, 1.56, pz);
        v.add(pil);
      }
      v.add(st, winBand, mirror);
    }
    // Front steeply raked windshield, grille, headlights & rear glass + vertical taillights
    const fWin = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.56, 0.62)), carGlassMat);
    fWin.position.set(0, 1.56, 2.09);
    fWin.rotation.x = -0.26;
    const fGrille = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.06, 0.24)), pickupGrilleMat);
    fGrille.position.set(0, 0.8, 2.26);
    const fBumper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.88, 0.26, 0.2)), darkMullionMat);
    fBumper.position.set(0, 0.48, 2.22);
    const rBumper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.88, 0.24, 0.18)), darkMullionMat);
    rBumper.position.set(0, 0.48, -2.2);
    const rWin = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.42, 0.48)), carGlassMat);
    rWin.rotation.y = Math.PI;
    rWin.position.set(0, 1.58, -2.155);
    for (const sx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.32, 0.2, 0.08)), headlightMat);
      hl.position.set(sx, 0.84, 2.24);
      const tl = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.16, 0.34, 0.06)), taillightMat);
      tl.position.set(sx > 0 ? 0.8 : -0.8, 0.86, -2.22);
      v.add(hl, tl);
    }
    // Lightweight steel roof luggage rail
    for (const sx of [-0.66, 0.66]) {
      const rail = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.04, 0.11, 2.3)), galvSteelMat);
      rail.position.set(sx, 2.11, -0.32);
      v.add(rail);
    }
    v.add(lowerHull, upperCab, roofCap, fWin, fGrille, fBumper, rBumper, rWin);
    addFramedLicensePlate(v, 0, 0.56, 2.33, 0, 0.56, 0.21, plateMat);
    addFramedLicensePlate(v, 0, 0.58, -2.295, Math.PI, 0.56, 0.21, plateMat);
    return { group: v, wheelPivots, frontSteerPivots };
  };

  // =========================================================================
  // 8E. COMPACT 5-DOOR HATCHBACK (`هاتشباك / أكسنت / جيتز`)
  // Distinct shorter rear-chopped silhouette for richer Khartoum street variety!
  // =========================================================================
  const buildHatchback = (
    x: number,
    z: number,
    rotY: number,
    bodyMat: THREE.Material,
    plateMat: THREE.MeshStandardMaterial,
    isTaxi = false
  ) => {
    const h = new THREE.Group();
    h.position.set(x, 0.02, z);
    h.rotation.y = rotY;
    const wheelPivots: THREE.Object3D[] = [];
    const frontSteerPivots: THREE.Object3D[] = [];
    const wellG = trackGeom(new THREE.BoxGeometry(0.24, 0.36, 0.66));
    for (const [wx, wz] of [
      [-0.76, 1.18],
      [0.76, 1.18],
      [-0.76, -1.12],
      [0.76, -1.12],
    ]) {
      const w = addSculptedWheel(h, wx, 0.275, wz, 0.275, 0.19, wheelCorollaFaceMat);
      wheelPivots.push(w.pivot);
      if (wz > 0) frontSteerPivots.push(w.steerPivot);
      const well = new THREE.Mesh(wellG, interiorDarkMat);
      well.position.set(wx * 0.9, 0.29, wz);
      h.add(well);
    }
    const lowerBody = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.66, 0.56, 3.68)), bodyMat);
    lowerBody.position.set(0, 0.56, 0.0);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    const hatchCabin = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.48, 0.52, 2.38)), bodyMat);
    hatchCabin.position.set(0, 1.08, -0.34);
    hatchCabin.castShadow = true;
    const hood = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.56, 0.14, 0.92)), bodyMat);
    hood.position.set(0, 0.85, 1.24);
    hood.rotation.x = 0.09;
    const fBumper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.7, 0.22, 0.18)), darkMullionMat);
    fBumper.position.set(0, 0.38, 1.82);
    const rBumper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.7, 0.22, 0.16)), darkMullionMat);
    rBumper.position.set(0, 0.38, -1.82);
    const fGrille = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.92, 0.18)), sedanGrilleMat);
    fGrille.position.set(0, 0.56, 1.845);
    const fWin = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.32, 0.56)), carGlassMat);
    fWin.position.set(0, 1.08, 0.94);
    fWin.rotation.x = -0.46;
    const rWin = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.24, 0.48)), carGlassMat);
    rWin.rotation.y = Math.PI;
    rWin.position.set(0, 1.08, -1.56);
    rWin.rotation.x = 0.22;
    for (const sx of [-0.75, 0.75]) {
      const sWin = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.88, 0.38)), carGlassMat);
      sWin.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      sWin.position.set(sx, 1.08, -0.32);
      const bPillar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.03, 0.42, 0.09)), darkMullionMat);
      bPillar.position.set(sx > 0 ? 0.745 : -0.745, 1.08, -0.22);
      const mirror = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.14, 0.1, 0.09)), bodyMat);
      mirror.position.set(sx > 0 ? 0.84 : -0.84, 0.92, 0.62);
      h.add(sWin, bPillar, mirror);
    }
    for (const sx of [-0.58, 0.58]) {
      const hl = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.28, 0.16, 0.08)), headlightMat);
      hl.position.set(sx, 0.62, 1.82);
      const tl = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.26, 0.2, 0.06)), taillightMat);
      tl.position.set(sx > 0 ? 0.62 : -0.62, 0.72, -1.83);
      h.add(hl, tl);
    }
    if (isTaxi) {
      const signBox = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.46, 0.13, 0.18)), carWhiteMat);
      signBox.position.set(0, 1.4, -0.05);
      h.add(signBox);
    }
    h.add(lowerBody, hatchCabin, hood, fBumper, rBumper, fGrille, fWin, rWin);
    addFramedLicensePlate(h, 0, 0.41, 1.92, 0, 0.52, 0.19, plateMat);
    addFramedLicensePlate(h, 0, 0.46, -1.91, Math.PI, 0.52, 0.19, plateMat);
    return { group: h, wheelPivots, frontSteerPivots };
  };

  // Living varied fleet of Sudanese Hilux pickups, Corolla sedans, Hiace minibuses & compact Hatchbacks!
  const hiluxEastBuilt = buildHiluxPickup(32.55, 22.0, Math.PI, carWhiteMat, hiluxTailWhiteMat, plateCarMat, 'open_chrome', hiluxStripeWhiteMat);
  const corollaEastBuilt = buildSedan(32.55, -8.0, Math.PI, carNavyMat, plateCarMat2);
  const corollaEast2Built = buildSedan(32.55, 8.5, Math.PI, carSilverMat, plateCarMat3);
  const hiluxSouthBuilt = buildHiluxPickup(-2.0, 26.82, Math.PI / 2, carGreyMat, hiluxTailGreyMat, plateAmbMat, 'loaded_work', hiluxStripeGreyMat);
  const hiluxCanopyBuilt = buildHiluxPickup(32.55, -20.5, Math.PI, carSilverMat, hiluxTailSilverMat, plateCarMat3, 'canopy', hiluxStripeSilverMat);
  const corollaNorthBuilt = buildSedan(18.0, -0.88, Math.PI / 2, carMaroonMat, plateCarMat3);
  const corollaSouthBuilt = buildSedan(38.0, 24.62, -Math.PI / 2, carBeigeMat, plateCarMat);
  const hiaceEastBuilt = buildHiaceVan(32.55, 34.5, Math.PI, carWhiteMat, 0x1d4ed8, plateCarMat2);
  // Additional color & silhouette variety (taxi yellow, teal/sky hatchbacks, olive Hilux, maroon-stripe Hiace)
  const taxiEastBuilt = buildHatchback(32.55, 44.5, Math.PI, carTaxiYellowMat, plateAmbMat, true);
  const hatchEastBuilt = buildHatchback(32.55, 0.5, Math.PI, carTealMat, plateCarMat, false);
  const hiaceSouthBuilt = buildHiaceVan(-14.5, 26.82, Math.PI / 2, carSilverMat, 0x881337, plateCarMat3);
  const hiluxNorthBuilt = buildHiluxPickup(-3.5, -0.88, Math.PI / 2, carOliveMat, hiluxTailGreyMat, plateCarMat2, 'open_chrome', hiluxStripeGreyMat);
  const hatchSouthBuilt = buildHatchback(14.5, 24.62, -Math.PI / 2, carSkyMat, plateCarMat2, false);
  const corollaEast3Built = buildSedan(32.55, 53.5, Math.PI, carSandMat, plateCarMat3);

  const hiluxEast = hiluxEastBuilt.group;
  const corollaEast = corollaEastBuilt.group;
  const corollaEast2 = corollaEast2Built.group;
  const hiluxSouth = hiluxSouthBuilt.group;
  const hiluxCanopy = hiluxCanopyBuilt.group;
  const corollaNorth = corollaNorthBuilt.group;
  const corollaSouth = corollaSouthBuilt.group;
  const hiaceEast = hiaceEastBuilt.group;
  const taxiEast = taxiEastBuilt.group;
  const hatchEast = hatchEastBuilt.group;
  const hiaceSouth = hiaceSouthBuilt.group;
  const hiluxNorth = hiluxNorthBuilt.group;
  const hatchSouth = hatchSouthBuilt.group;
  const corollaEast3 = corollaEast3Built.group;
  root.add(
    hiluxEast,
    corollaEast,
    corollaEast2,
    hiluxSouth,
    hiluxCanopy,
    corollaNorth,
    corollaSouth,
    hiaceEast,
    taxiEast,
    hatchEast,
    hiaceSouth,
    hiluxNorth,
    hatchSouth,
    corollaEast3
  );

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
  addStreetLamp(28.75, 17.6, 0); // shifted north of SE corner pylon landmark so sign stays 100% unobstructed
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

  // Authentic Sudanese corner shop seating: flipped & stacked plastic cold-drink crates (`صناديق بارد`) + tea tray crate!
  const seatCrateRedMat = trackMat(makeMat({ color: 0xb91c1c, roughness: 0.68 }));
  const seatCrateBlueMat = trackMat(makeMat({ color: 0x1e40af, roughness: 0.68 }));
  const seatCrateGreenMat = trackMat(makeMat({ color: 0x15803d, roughness: 0.68 }));
  const seatCrateYellowMat = trackMat(makeMat({ color: 0xca8a04, roughness: 0.72 }));
  const teaTableMat = trackMat(makeMat({ color: 0x8f6239, roughness: 0.88 }));
  const crateSlotDarkMat = trackMat(makeMat({ color: 0x18181b, roughness: 0.92 }));

  const sCrateBodyG = trackGeom(new THREE.BoxGeometry(0.46, 0.31, 0.36));
  const sCrateRimG = trackGeom(new THREE.BoxGeometry(0.48, 0.036, 0.38));
  const sCrateSlotG = trackGeom(new THREE.BoxGeometry(0.14, 0.052, 0.02));
  const sCrateWellG = trackGeom(new THREE.PlaneGeometry(0.38, 0.28));
  const sCrateGridBarX = trackGeom(new THREE.BoxGeometry(0.42, 0.018, 0.028));
  const sCrateGridBarZ = trackGeom(new THREE.BoxGeometry(0.028, 0.018, 0.32));

  const addSeatDrinkCrate = (
    cx: number,
    cz: number,
    rotY: number,
    mat: THREE.Material,
    flipped = true,
    stacked = 1
  ) => {
    const cg = new THREE.Group();
    cg.position.set(cx, 0.06, cz);
    cg.rotation.y = rotY;
    for (let ti = 0; ti < stacked; ti++) {
      const yOff = ti * 0.318;
      const body = new THREE.Mesh(sCrateBodyG, mat);
      body.position.y = yOff + 0.155;
      body.castShadow = true;
      body.receiveShadow = true;
      const rimTop = new THREE.Mesh(sCrateRimG, mat);
      rimTop.position.y = yOff + 0.295;
      const rimBot = new THREE.Mesh(sCrateRimG, mat);
      rimBot.position.y = yOff + 0.018;
      cg.add(body, rimTop, rimBot);
      // Recessed side handle grip slots
      for (const sz of [-0.184, 0.184]) {
        const slot = new THREE.Mesh(sCrateSlotG, crateSlotDarkMat);
        slot.position.set(0, yOff + 0.2, sz);
        cg.add(slot);
      }
      if (ti === stacked - 1) {
        if (flipped) {
          // Authentic upside-down crate bottom waffle ribs people sit on in Sudan!
          for (const gx of [-0.14, 0, 0.14]) {
            const barZ = new THREE.Mesh(sCrateGridBarZ, mat);
            barZ.position.set(gx, yOff + 0.315, 0);
            cg.add(barZ);
          }
          for (const gz of [-0.09, 0.09]) {
            const barX = new THREE.Mesh(sCrateGridBarX, mat);
            barX.position.set(0, yOff + 0.315, gz);
            cg.add(barX);
          }
        } else {
          const well = new THREE.Mesh(sCrateWellG, crateSlotDarkMat);
          well.rotation.x = -Math.PI / 2;
          well.position.y = yOff + 0.315;
          cg.add(well);
        }
      }
    }
    distantDetailsGroup.add(cg);
  };

  // Casual flipped tea-table crate with metal tray, red enamel thermos & tiny glass cups outside `بقالة النيل`
  const teaCrateGrp = new THREE.Group();
  teaCrateGrp.position.set(11.15, 0.06, -4.68);
  teaCrateGrp.rotation.y = 0.14;
  const tcBody = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.68, 0.34, 0.48)), teaTableMat);
  tcBody.position.y = 0.17;
  tcBody.castShadow = true;
  tcBody.receiveShadow = true;
  teaCrateGrp.add(tcBody);
  const tray = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.18, 0.16, 0.02, 12)), galvSteelMat);
  tray.position.set(-0.08, 0.355, 0.02);
  const thermos = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.05, 0.055, 0.24, 10)), trackMat(makeMat({ color: 0xb91c1c, roughness: 0.3 })));
  thermos.position.set(-0.14, 0.48, 0.02);
  const thermosCap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.036, 0.04, 0.05, 8)), stuccoWhiteMat);
  thermosCap.position.set(-0.14, 0.62, 0.02);
  teaCrateGrp.add(tray, thermos, thermosCap);
  for (const [cx, cz] of [
    [-0.01, -0.04],
    [0.02, 0.07],
    [0.18, -0.08],
  ]) {
    const cup = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.026, 0.02, 0.058, 8)), rakshaGlassMat);
    cup.position.set(cx, 0.39, cz);
    teaCrateGrp.add(cup);
  }
  distantDetailsGroup.add(teaCrateGrp);

  // Casual flipped/stacked cold-drink crates used as seats around `بقالة النيل` & `دكان البركة`
  addSeatDrinkCrate(10.35, -4.58, 0.42, seatCrateRedMat, true, 1);
  addSeatDrinkCrate(11.92, -4.72, -0.34, seatCrateBlueMat, true, 1);
  addSeatDrinkCrate(11.32, -5.26, 0.18, seatCrateGreenMat, true, 1);
  addSeatDrinkCrate(12.38, -4.52, -0.62, seatCrateYellowMat, false, 2);

  addSeatDrinkCrate(35.32, 1.05, 1.42, seatCrateBlueMat, true, 1);
  addSeatDrinkCrate(35.38, 1.72, 1.88, seatCrateRedMat, true, 1);
  addSeatDrinkCrate(35.24, 2.38, 0.25, seatCrateGreenMat, false, 2);

  // =========================================================================
  // 10. REALISTIC STATIC SUDANESE NEEM TREES (نيم) & USHAR SHRUBS (عُشر)
  // =========================================================================
  // Volumetric Khartoum Neem trees with furrowed grey-brown bark, low chamfered square concrete
  // sidewalk planters, dome-blended normal leaf boughs, dark interior shadow clusters & 3 archetypes!
  const neemPlanterFrameG = trackGeom(new THREE.BoxGeometry(1.22, 0.14, 1.22));
  const neemPlanterSoilG = trackGeom(new THREE.BoxGeometry(0.98, 0.15, 0.98));
  const neemBasinSoilG = trackGeom(new THREE.CylinderGeometry(0.56, 0.88, 0.08, 12));
  const neemBarkMatA = trackMat(
    makeMat({ map: textures.bark, color: 0x8f745a, bumpMap: textures.barkBump, bumpScale: 0.06, roughness: 0.96 })
  );
  const neemBarkMatB = trackMat(
    makeMat({ map: textures.bark, color: 0x765e48, bumpMap: textures.barkBump, bumpScale: 0.062, roughness: 0.97 })
  );
  const neemInnerShadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: neemFoliageTex,
      color: 0x3b4d38,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.94,
      metalness: 0.0,
    })
  );
  const neemFoliageVariants = [
    trackMat(new THREE.MeshStandardMaterial({ map: neemFoliageTex, color: 0xc2ccab, alphaTest: 0.34, side: THREE.DoubleSide, roughness: 0.88 })),
    trackMat(new THREE.MeshStandardMaterial({ map: neemFoliageTex, color: 0xb5c29d, alphaTest: 0.34, side: THREE.DoubleSide, roughness: 0.9 })),
    trackMat(new THREE.MeshStandardMaterial({ map: neemFoliageTex, color: 0xbbc6a6, alphaTest: 0.34, side: THREE.DoubleSide, roughness: 0.87 })),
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
    ng.position.set(px, useConcreteBox ? 0.0 : -0.04, pz);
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
      soil.position.y = 0.015;
      soil.receiveShadow = true;
      ng.add(soil);
    }

    const arch = variantIdx % 3; // 0: broad shady Neem, 1: grand wide umbrella Neem, 2: wide leaning street Neem
    const chosenBark = variantIdx % 2 === 0 ? neemBarkMatA : neemBarkMatB;
    const chosenLeaf = neemFoliageVariants[variantIdx % neemFoliageVariants.length];
    const forkH = arch === 0 ? 1.56 : arch === 1 ? 1.68 : 1.8;
    const spread = arch === 0 ? 1.08 : arch === 1 ? 1.28 : 1.14;
    const leanX = arch === 2 ? 0.14 : arch === 1 ? -0.05 : 0.03;
    const leanZ = arch === 2 ? 0.06 : arch === 1 ? 0.04 : -0.03;

    // Thick slightly curving furrowed grey-brown bark trunk
    const lowerTrunk = new THREE.Mesh(neemTrunkLowG, chosenBark);
    lowerTrunk.scale.set(1, forkH / 1.38, 1);
    lowerTrunk.position.set(leanX * 0.35, forkH * 0.48, leanZ * 0.35);
    lowerTrunk.rotation.set(leanZ * 0.7, 0, -leanX * 0.8);
    lowerTrunk.castShadow = true;
    lowerTrunk.receiveShadow = true;
    const upperTrunk = new THREE.Mesh(neemTrunkMidG, chosenBark);
    upperTrunk.position.set(leanX * 0.82, forkH + 0.28, leanZ * 0.82);
    upperTrunk.rotation.set(-leanZ * 0.5, 0, leanX * 0.55);
    upperTrunk.castShadow = true;
    ng.add(lowerTrunk, upperTrunk);

    // 5 or 6 wide spreading crooked limbs creating the classic broad shady Khartoum Neem umbrella!
    const bCount = arch === 1 ? 6 : 5;
    for (let bi = 0; bi < bCount; bi++) {
      const ang = (bi / bCount) * Math.PI * 2 + variantIdx * 0.63 + (bi % 2) * 0.22;
      const asym = arch === 2 && bi < 2 ? 1.14 : 0.92 + ((bi + variantIdx) % 3) * 0.09;
      const reach = 1.14 * spread * asym;
      const bPitch = -0.78 + (bi % 2) * 0.12;

      const brPivot = new THREE.Group();
      brPivot.position.set(leanX * 0.82, forkH + 0.2 + (bi % 2) * 0.16, leanZ * 0.82);
      brPivot.rotation.y = ang;

      const limb1 = new THREE.Mesh(neemBranchMainG, chosenBark);
      limb1.position.set(0.42 * spread, 0.26, 0);
      limb1.rotation.z = bPitch;
      limb1.castShadow = true;
      brPivot.add(limb1);

      const limb2 = new THREE.Mesh(neemBranchTipG, chosenBark);
      limb2.position.set(0.92 * spread, 0.42 + (bi % 2) * 0.1, 0);
      limb2.rotation.z = -1.24 + (bi % 2) * 0.12;
      limb2.castShadow = false;
      brPivot.add(limb2);

      // Deep interior shadow cluster directly beneath outer wide boughs
      const innerShadow = new THREE.Mesh(neemBoughG, neemInnerShadeMat);
      innerShadow.scale.set(0.92 * spread, 0.82, 1);
      innerShadow.position.set(reach * 0.5, 0.44 + (bi % 2) * 0.09, 0);
      innerShadow.rotation.set(-0.28, Math.PI / 2, 0.14);
      brPivot.add(innerShadow);

      // Outer billowing broad dome leaf bough
      const outerBough = new THREE.Mesh(neemBoughG, chosenLeaf);
      outerBough.scale.set(1.04 * spread, 0.86, 1);
      outerBough.position.set(reach * 0.88, 0.72 + (bi % 2) * 0.16, 0);
      outerBough.rotation.set(-0.34, Math.PI / 2 + (bi % 2 === 0 ? 0.2 : -0.2), 0.12);
      outerBough.castShadow = bi % 2 === 0;
      brPivot.add(outerBough);

      // Soft lower canopy skirt hovering off the ground for airy wide shade beneath
      const skirt = new THREE.Mesh(neemSkirtG, chosenLeaf);
      skirt.scale.set(0.94 * spread, 0.82, 1);
      skirt.position.set(reach * 0.96, 0.28 + (bi % 2) * 0.12, (bi % 2 === 0 ? 1 : -1) * 0.16);
      skirt.rotation.set(0.16, Math.PI / 2 + (bi % 2 === 0 ? -0.18 : 0.18), 0.12);
      brPivot.add(skirt);

      // Secondary offset cross-cluster breaks up radial symmetry & widens umbrella
      const crossBough = new THREE.Mesh(neemBoughG, chosenLeaf);
      crossBough.scale.set(0.9 * spread, 0.84, 1);
      crossBough.position.set(reach * 0.72, 0.94 + (bi % 2) * 0.14, (bi % 2 === 0 ? 1 : -1) * 0.42 * spread);
      crossBough.rotation.set(-0.54, Math.PI / 2 + (bi % 2 === 0 ? 0.82 : -0.82), -0.12);
      brPivot.add(crossBough);

      ng.add(brPivot);
    }

    // Deep interior crown pocket cluster
    const coreY = forkH + 1.04;
    for (let ci = 0; ci < 2; ci++) {
      const ca = ci * 1.45 + variantIdx * 0.5;
      const core = new THREE.Mesh(neemBoughG, neemInnerShadeMat);
      core.scale.set(0.98 * spread, 0.86, 1);
      core.position.set(leanX + Math.cos(ca) * 0.2, coreY + ci * 0.16, leanZ + Math.sin(ca) * 0.2);
      core.rotation.set(-1.12, ca, 0.12);
      ng.add(core);
    }

    // Sunlit broad rounded upper crown cap
    const capCount = arch === 1 ? 7 : 6;
    for (let ui = 0; ui < capCount; ui++) {
      const ua = (ui / capCount) * Math.PI * 2 + variantIdx * 0.41;
      const isTop = ui < 2;
      const rad = (isTop ? 0.22 : 0.68) * spread;
      const cap = new THREE.Mesh(neemBoughG, chosenLeaf);
      cap.scale.set((isTop ? 1.02 : 0.96) * spread, 0.86, 1);
      cap.position.set(
        leanX + Math.cos(ua) * rad + (arch === 2 ? 0.12 : 0),
        forkH + (isTop ? 1.62 : 1.3) + ((ui + variantIdx) % 2) * 0.12,
        leanZ + Math.sin(ua) * rad
      );
      cap.rotation.set(isTop ? -1.18 : -0.62, ua + Math.PI * 0.25, (ui % 2 === 0 ? 1 : -1) * 0.16);
      cap.castShadow = ui < 3;
      ng.add(cap);
    }

    targetGroup.add(ng);
  };

  // Distant vacant-lot Neem trees grounded firmly into outerGround & shifted clear of roads!
  buildNeemTree(-19.1, -6.0, 1.05, 3.8, 1, false); // Grand wide NW Neem
  buildNeemTree(36.2, 36.2, 1.08, 0.4, 0, false);  // Wide SE vacant lot Neem
  buildNeemTree(-12.6, 31.2, 0.98, 4.9, 2, false); // Wide leaning SW lot Neem

  // Simple lightweight Sudanese Date Palms (`نخيل بلدي`) in vacant outer lots (zero clutter near clinic pylon!)
  const palmTrunkSegG = trackGeom(new THREE.CylinderGeometry(0.16, 0.2, 0.68, 7));
  const palmFrondG = trackGeom(new THREE.PlaneGeometry(2.55, 1.12, 4, 1));
  {
    const pf = palmFrondG.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pf.count; i++) {
      const px = pf.getX(i) + 1.275; // shift base cleanly to origin x=0
      const u = px / 2.55;
      pf.setX(i, px);
      // Graceful natural downward arch of a date palm frond
      pf.setY(i, pf.getY(i) * (1 - u * 0.18));
      pf.setZ(i, -Math.pow(u, 1.75) * 0.95);
    }
    palmFrondG.computeVertexNormals();
  }
  const palmDateMat = trackMat(makeMat({ color: 0xb97a2e, roughness: 0.72 }));
  const palmDateG = trackGeom(new THREE.SphereGeometry(0.11, 6, 5));
  const buildDatePalm = (px: number, pz: number, sc = 1.0, rotY = 0, lean = 0.08) => {
    const pg = new THREE.Group();
    pg.position.set(px, -0.04, pz);
    pg.rotation.y = rotY;
    pg.scale.setScalar(sc);
    const segs = 8;
    let cx = 0;
    let cy = 0;
    for (let si = 0; si < segs; si++) {
      const t = si / (segs - 1);
      const seg = new THREE.Mesh(palmTrunkSegG, si % 2 === 0 ? neemBarkMatA : neemBarkMatB);
      const taper = 1 - t * 0.24;
      seg.scale.set(taper, 1.02, taper);
      seg.position.set(cx, cy + 0.34, 0);
      seg.rotation.z = -lean * (0.6 + t * 0.8);
      seg.castShadow = si % 2 === 0;
      pg.add(seg);
      cx += Math.sin(lean * (0.6 + t * 0.8)) * 0.56;
      cy += 0.58;
    }
    // Crown heart + hanging amber date clusters (`سباطة بلح`)
    const crown = new THREE.Group();
    crown.position.set(cx, cy + 0.05, 0);
    for (let di = 0; di < 3; di++) {
      const da = (di / 3) * Math.PI * 2 + 0.3;
      const dates = new THREE.Mesh(palmDateG, palmDateMat);
      dates.scale.set(0.95, 1.5, 0.95);
      dates.position.set(Math.cos(da) * 0.28, -0.22, Math.sin(da) * 0.28);
      crown.add(dates);
    }
    // 10 arched pinnate palm fronds in two natural tiers
    for (let fi = 0; fi < 10; fi++) {
      const fa = (fi / 10) * Math.PI * 2 + (fi % 2) * 0.18;
      const isUpper = fi % 2 === 0;
      const frond = new THREE.Mesh(palmFrondG, palmFrondMat);
      frond.rotation.order = 'YXZ';
      frond.rotation.y = fa;
      frond.rotation.x = isUpper ? -0.34 : 0.12;
      frond.rotation.z = isUpper ? 0.18 : -0.14;
      frond.scale.setScalar(isUpper ? 0.92 : 1.04);
      frond.position.set(0, isUpper ? 0.16 : 0.02, 0);
      frond.castShadow = fi % 3 === 0;
      crown.add(frond);
    }
    pg.add(crown);
    distantDetailsGroup.add(pg);
  };
  // Simple authentic Sudanese date palms framing background lots cleanly clear of streets & clinic sign
  buildDatePalm(-16.2, -9.8, 1.06, 0.7, 0.11);
  buildDatePalm(29.8, -11.2, 1.12, 2.3, 0.08);
  buildDatePalm(41.8, 22.8, 1.02, 4.1, 0.12);
  buildDatePalm(31.2, 39.2, 0.98, 1.5, 0.09);
  buildDatePalm(-14.8, 36.2, 1.04, 5.2, 0.1);

  // Iconic wild Sudanese Ushar shrubs (`شجر العُشر` — Calotropis procera) grounded in outer vacant desert lots only
  const usharMoundG = trackGeom(new THREE.CylinderGeometry(0.28, 0.56, 0.06, 10));
  const usharStemG = trackGeom(new THREE.CylinderGeometry(0.025, 0.04, 0.92, 5));
  const usharCardG = trackGeom(new THREE.PlaneGeometry(1.02, 1.08));
  const usharPodG = trackGeom(new THREE.SphereGeometry(0.095, 7, 6));
  usharPodG.scale(1.0, 1.28, 0.92);

  const buildUsharShrub = (ux: number, uz: number, sc = 1.0, rotY = 0) => {
    const ug = new THREE.Group();
    ug.position.set(ux, -0.04, uz);
    ug.rotation.y = rotY;
    ug.scale.setScalar(sc);

    const mound = new THREE.Mesh(usharMoundG, treeBasinSoilMat);
    mound.position.y = 0.015;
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

    for (let pi = 0; pi < 3; pi++) {
      const pa = pi * 2.1 + 0.6;
      const pod = new THREE.Mesh(usharPodG, usharPodMat);
      pod.position.set(Math.cos(pa) * 0.26, 0.48 + (pi % 2) * 0.14, Math.sin(pa) * 0.26);
      pod.rotation.z = (pi - 1) * 0.35;
      ug.add(pod);
    }

    distantDetailsGroup.add(ug);
  };

  // Strictly outer vacant desert corners clear of tarmac and dirt road tracks
  buildUsharShrub(-17.0, -5.8, 1.02, 0.4);
  buildUsharShrub(-18.6, 1.4, 0.92, 2.1);
  buildUsharShrub(-11.8, 29.8, 0.95, 1.2);
  buildUsharShrub(-8.6, 31.4, 1.06, 3.3);
  buildUsharShrub(35.0, 34.4, 1.08, 0.9);
  buildUsharShrub(28.4, 35.4, 0.9, 0.2);

  // Natural spontaneous traffic & informal off-asphalt parking updater!
  // Vehicles arrive at irregular speeds/intervals, pull off the tarmac onto dusty shoulders at crooked angles
  // (never aligned formal parking bays!), and occasionally pause away from the clinic or near the corner shop.
  let lastVehTime = 0;
  const Q_Z_MIN = -22.0;
  const Q_Z_MAX = 44.0;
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

  // Authentic clinic-front partial-interlock waiting slots (`جزء منها فقط على السنترلوك`)
  // Clinic-side wheel rides UP onto interlock (x ≈ 28.23), road-side wheel stays on asphalt (x ≈ 29.33)!
  const CLINIC_QUEUE_SLOTS: Array<{ z: number; x: number; yaw: number }> = [
    { z: 19.25, x: 28.86, yaw: 0.16 }, // Slot 0: south of widened gate, generous turning clearance!
    { z: 10.6, x: 28.84, yaw: 0.14 },  // Slot 1: north of widened gate
    { z: 6.8, x: 28.82, yaw: 0.15 },   // Slot 2: queued cleanly behind slot 1
  ];

  // Helper: check if a queue slot is currently occupied or claimed by another raksha
  const isQueueSlotTaken = (slotIdx: number, ignoreIdx: number) => {
    for (let k = 0; k < rakshaQueue.length; k++) {
      if (k === ignoreIdx) continue;
      if (rakshaQueue[k].queueSlot === slotIdx) return true;
    }
    return false;
  };

  // Pre-allocated car agent states (real front-wheel-steered bicycle kinematics + collision physics!)
  interface CarAgent {
    group: THREE.Group;
    wheelPivots: THREE.Object3D[];
    frontSteerPivots: THREE.Object3D[];
    wheelR: number;
    wheelbase: number;
    steerAngle: number;
    maxSteer: number;
    axis: 'z' | 'x';
    dir: 1 | -1; // -1 northbound/westbound, +1 southbound/eastbound
    x: number;
    z: number;
    laneCoord: number; // x for axis='z', z for axis='x'
    speed: number;
    cruiseSpeed: number;
    pitch: number;
    roll: number;
    yaw: number;
    minBound: number;
    maxBound: number;
    pauseTimer: number;
    pausedThisPass: boolean;
    pauseAtCoord: number;
    dirtRoad: boolean;
    halfL: number;
    halfW: number;
    phase: number;
    turnSE?: boolean;
    turnState?: 'approach' | 'turning' | 'done';
    turnTheta?: number;
  }

  const carAgents: CarAgent[] = [
    {
      group: hiluxEast,
      wheelPivots: hiluxEastBuilt.wheelPivots,
      frontSteerPivots: hiluxEastBuilt.frontSteerPivots,
      wheelR: 0.36,
      wheelbase: 2.6,
      steerAngle: 0,
      maxSteer: 0.5,
      axis: 'z',
      dir: -1,
      x: 32.55,
      z: 22.0,
      laneCoord: 32.55,
      speed: 9.6,
      cruiseSpeed: 10.4,
      pitch: 0,
      roll: 0,
      yaw: Math.PI,
      minBound: -24.0,
      maxBound: 44.0,
      pauseTimer: 0,
      pausedThisPass: false,
      pauseAtCoord: 13.5,
      dirtRoad: false,
      halfL: 2.35,
      halfW: 0.96,
      phase: 0.4,
    },
    {
      group: corollaEast,
      wheelPivots: corollaEastBuilt.wheelPivots,
      frontSteerPivots: corollaEastBuilt.frontSteerPivots,
      wheelR: 0.295,
      wheelbase: 2.38,
      steerAngle: 0,
      maxSteer: 0.52,
      axis: 'z',
      dir: -1,
      x: 32.55,
      z: -8.0,
      laneCoord: 32.55,
      speed: 9.8,
      cruiseSpeed: 10.8,
      pitch: 0,
      roll: 0,
      yaw: Math.PI,
      minBound: -24.0,
      maxBound: 44.0,
      pauseTimer: 0,
      pausedThisPass: true,
      pauseAtCoord: 10.0,
      dirtRoad: false,
      halfL: 2.18,
      halfW: 0.9,
      phase: 1.9,
    },
    {
      group: corollaEast2,
      wheelPivots: corollaEast2Built.wheelPivots,
      frontSteerPivots: corollaEast2Built.frontSteerPivots,
      wheelR: 0.295,
      wheelbase: 2.38,
      steerAngle: 0,
      maxSteer: 0.52,
      axis: 'z',
      dir: -1,
      x: 32.55,
      z: 8.5,
      laneCoord: 32.55,
      speed: 8.4,
      cruiseSpeed: 9.2,
      pitch: 0,
      roll: 0,
      yaw: Math.PI,
      minBound: -24.0,
      maxBound: 44.0,
      pauseTimer: 0,
      pausedThisPass: true,
      pauseAtCoord: 16.0,
      dirtRoad: false,
      halfL: 2.18,
      halfW: 0.9,
      phase: 4.7,
    },
    {
      group: hiluxCanopy,
      wheelPivots: hiluxCanopyBuilt.wheelPivots,
      frontSteerPivots: hiluxCanopyBuilt.frontSteerPivots,
      wheelR: 0.36,
      wheelbase: 2.6,
      steerAngle: 0,
      maxSteer: 0.5,
      axis: 'z',
      dir: -1,
      x: 32.55,
      z: 38.0,
      laneCoord: 32.55,
      speed: 9.0,
      cruiseSpeed: 9.8,
      pitch: 0,
      roll: 0,
      yaw: Math.PI,
      minBound: -24.0,
      maxBound: 44.0,
      pauseTimer: 0,
      pausedThisPass: true,
      pauseAtCoord: 20.0,
      dirtRoad: false,
      halfL: 2.35,
      halfW: 0.96,
      phase: 3.2,
    },
    {
      group: hiluxSouth,
      wheelPivots: hiluxSouthBuilt.wheelPivots,
      frontSteerPivots: hiluxSouthBuilt.frontSteerPivots,
      wheelR: 0.36,
      wheelbase: 2.6,
      steerAngle: 0,
      maxSteer: 0.54,
      axis: 'x',
      dir: 1,
      x: -2.0,
      z: 26.82,
      laneCoord: 26.82,
      speed: 6.8,
      cruiseSpeed: 7.6,
      pitch: 0,
      roll: 0,
      yaw: Math.PI / 2,
      minBound: -20.0,
      maxBound: 46.0,
      pauseTimer: 0,
      pausedThisPass: false,
      pauseAtCoord: 15.0,
      dirtRoad: true,
      halfL: 2.35,
      halfW: 0.96,
      phase: 2.5,
      turnSE: true,
      turnState: 'approach',
      turnTheta: 0,
    },
    {
      group: corollaSouth,
      wheelPivots: corollaSouthBuilt.wheelPivots,
      frontSteerPivots: corollaSouthBuilt.frontSteerPivots,
      wheelR: 0.295,
      wheelbase: 2.38,
      steerAngle: 0,
      maxSteer: 0.52,
      axis: 'x',
      dir: -1,
      x: 38.0,
      z: 24.62,
      laneCoord: 24.62,
      speed: 7.2,
      cruiseSpeed: 8.0,
      pitch: 0,
      roll: 0,
      yaw: -Math.PI / 2,
      minBound: -20.0,
      maxBound: 46.0,
      pauseTimer: 0,
      pausedThisPass: true,
      pauseAtCoord: 12.0,
      dirtRoad: true,
      halfL: 2.18,
      halfW: 0.9,
      phase: 4.1,
    },
    {
      group: corollaNorth,
      wheelPivots: corollaNorthBuilt.wheelPivots,
      frontSteerPivots: corollaNorthBuilt.frontSteerPivots,
      wheelR: 0.295,
      wheelbase: 2.38,
      steerAngle: 0,
      maxSteer: 0.52,
      axis: 'x',
      dir: 1,
      x: -10.0,
      z: -0.88,
      laneCoord: -0.88,
      speed: 8.8,
      cruiseSpeed: 9.6,
      pitch: 0,
      roll: 0,
      yaw: Math.PI / 2,
      minBound: -20.0,
      maxBound: 46.0,
      pauseTimer: 0,
      pausedThisPass: true,
      pauseAtCoord: 8.0,
      dirtRoad: false,
      halfL: 2.18,
      halfW: 0.9,
      phase: 5.0,
    },
    {
      group: hiaceEast,
      wheelPivots: hiaceEastBuilt.wheelPivots,
      frontSteerPivots: hiaceEastBuilt.frontSteerPivots,
      wheelR: 0.32,
      wheelbase: 2.8,
      steerAngle: 0,
      maxSteer: 0.48,
      axis: 'z',
      dir: -1,
      x: 32.55,
      z: 34.5,
      laneCoord: 32.55,
      speed: 7.9,
      cruiseSpeed: 8.8,
      pitch: 0,
      roll: 0,
      yaw: Math.PI,
      minBound: -24.0,
      maxBound: 56.0,
      pauseTimer: 0,
      pausedThisPass: false,
      pauseAtCoord: 13.8,
      dirtRoad: false,
      halfL: 2.28,
      halfW: 0.95,
      phase: 1.1,
    },
    {
      group: taxiEast,
      wheelPivots: taxiEastBuilt.wheelPivots,
      frontSteerPivots: taxiEastBuilt.frontSteerPivots,
      wheelR: 0.275,
      wheelbase: 2.3,
      steerAngle: 0,
      maxSteer: 0.56,
      axis: 'z',
      dir: -1,
      x: 32.55,
      z: 44.5,
      laneCoord: 32.55,
      speed: 9.2,
      cruiseSpeed: 10.3,
      pitch: 0,
      roll: 0,
      yaw: Math.PI,
      minBound: -24.0,
      maxBound: 58.0,
      pauseTimer: 0,
      pausedThisPass: false,
      pauseAtCoord: 12.2,
      dirtRoad: false,
      halfL: 1.88,
      halfW: 0.85,
      phase: 2.8,
    },
    {
      group: hatchEast,
      wheelPivots: hatchEastBuilt.wheelPivots,
      frontSteerPivots: hatchEastBuilt.frontSteerPivots,
      wheelR: 0.275,
      wheelbase: 2.3,
      steerAngle: 0,
      maxSteer: 0.56,
      axis: 'z',
      dir: -1,
      x: 32.55,
      z: 0.5,
      laneCoord: 32.55,
      speed: 8.9,
      cruiseSpeed: 9.9,
      pitch: 0,
      roll: 0,
      yaw: Math.PI,
      minBound: -24.0,
      maxBound: 58.0,
      pauseTimer: 0,
      pausedThisPass: true,
      pauseAtCoord: 14.0,
      dirtRoad: false,
      halfL: 1.88,
      halfW: 0.85,
      phase: 0.9,
    },
    {
      group: corollaEast3,
      wheelPivots: corollaEast3Built.wheelPivots,
      frontSteerPivots: corollaEast3Built.frontSteerPivots,
      wheelR: 0.295,
      wheelbase: 2.38,
      steerAngle: 0,
      maxSteer: 0.52,
      axis: 'z',
      dir: -1,
      x: 32.55,
      z: 53.5,
      laneCoord: 32.55,
      speed: 8.2,
      cruiseSpeed: 9.3,
      pitch: 0,
      roll: 0,
      yaw: Math.PI,
      minBound: -24.0,
      maxBound: 60.0,
      pauseTimer: 0,
      pausedThisPass: true,
      pauseAtCoord: 18.0,
      dirtRoad: false,
      halfL: 2.18,
      halfW: 0.9,
      phase: 3.9,
    },
    {
      group: hiaceSouth,
      wheelPivots: hiaceSouthBuilt.wheelPivots,
      frontSteerPivots: hiaceSouthBuilt.frontSteerPivots,
      wheelR: 0.32,
      wheelbase: 2.8,
      steerAngle: 0,
      maxSteer: 0.48,
      axis: 'x',
      dir: 1,
      x: -14.5,
      z: 26.82,
      laneCoord: 26.82,
      speed: 6.2,
      cruiseSpeed: 7.0,
      pitch: 0,
      roll: 0,
      yaw: Math.PI / 2,
      minBound: -24.0,
      maxBound: 48.0,
      pauseTimer: 0,
      pausedThisPass: true,
      pauseAtCoord: 11.0,
      dirtRoad: true,
      halfL: 2.28,
      halfW: 0.95,
      phase: 4.4,
    },
    {
      group: hiluxNorth,
      wheelPivots: hiluxNorthBuilt.wheelPivots,
      frontSteerPivots: hiluxNorthBuilt.frontSteerPivots,
      wheelR: 0.36,
      wheelbase: 2.6,
      steerAngle: 0,
      maxSteer: 0.5,
      axis: 'x',
      dir: 1,
      x: -3.5,
      z: -0.88,
      laneCoord: -0.88,
      speed: 8.2,
      cruiseSpeed: 9.1,
      pitch: 0,
      roll: 0,
      yaw: Math.PI / 2,
      minBound: -24.0,
      maxBound: 46.0,
      pauseTimer: 0,
      pausedThisPass: true,
      pauseAtCoord: 15.0,
      dirtRoad: false,
      halfL: 2.35,
      halfW: 0.96,
      phase: 1.7,
    },
    {
      group: hatchSouth,
      wheelPivots: hatchSouthBuilt.wheelPivots,
      frontSteerPivots: hatchSouthBuilt.frontSteerPivots,
      wheelR: 0.275,
      wheelbase: 2.3,
      steerAngle: 0,
      maxSteer: 0.56,
      axis: 'x',
      dir: -1,
      x: 14.5,
      z: 24.62,
      laneCoord: 24.62,
      speed: 6.9,
      cruiseSpeed: 7.8,
      pitch: 0,
      roll: 0,
      yaw: -Math.PI / 2,
      minBound: -22.0,
      maxBound: 48.0,
      pauseTimer: 0,
      pausedThisPass: false,
      pauseAtCoord: 4.5,
      dirtRoad: true,
      halfL: 1.88,
      halfW: 0.85,
      phase: 5.6,
    },
  ];

  // Organic state for North-street Raksha
  const northRakState = {
    x: 24.0,
    z: -2.65,
    vx: -6.8,
    vz: 0,
    yaw: -Math.PI / 2,
    steerAngle: 0,
    roll: 0,
    speed: 8.8,
    cruiseSpeed: 9.4,
    pitch: 0,
    state: 'cruising' as 'cruising' | 'pulling_off' | 'stopped' | 'pulling_in',
    stopTimer: 0,
    engineOn: true,
    paxCount: 2,
    hasPassengers: true,
    targetStopX: 12.6,
    targetStopZ: -3.55,
    stoppedThisPass: false,
  };

  // Ultra-lightweight pre-allocated dynamic dust puff pool (zero per-frame allocations, negligible CPU/GPU cost!)
  interface DustPuff {
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    active: boolean;
    age: number;
    life: number;
    vx: number;
    vy: number;
    vz: number;
    baseScale: number;
    maxOpacity: number;
  }
  const DUST_POOL_SIZE = 44;
  const dustPool: DustPuff[] = [];
  for (let di = 0; di < DUST_POOL_SIZE; di++) {
    const dm = trackMat(
      new THREE.SpriteMaterial({
        map: dustPuffTex,
        color: di % 2 === 0 ? 0xd2b58b : 0xc2a37a,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    const sp = new THREE.Sprite(dm);
    sp.visible = false;
    sp.renderOrder = 4;
    root.add(sp);
    dustPool.push({
      sprite: sp,
      mat: dm,
      active: false,
      age: 0,
      life: 1.5,
      vx: 0,
      vy: 0,
      vz: 0,
      baseScale: 0.7,
      maxOpacity: 0.28,
    });
  }
  let dustCursor = 0;
  let dustSpawnCd = 0;
  const spawnDustPuff = (
    px: number,
    pz: number,
    vx: number,
    vz: number,
    scale = 0.72,
    maxOp = 0.28,
    life = 1.6
  ) => {
    const p = dustPool[dustCursor];
    dustCursor = (dustCursor + 1) % DUST_POOL_SIZE;
    p.active = true;
    p.age = 0;
    p.life = life;
    p.vx = vx;
    p.vy = 0.14 + (dustCursor % 3) * 0.05;
    p.vz = vz;
    p.baseScale = scale;
    p.maxOpacity = maxOp;
    p.sprite.position.set(px, 0.12, pz);
    p.sprite.scale.set(scale, scale * 0.78, 1);
    p.mat.opacity = 0;
    p.sprite.visible = true;
  };
  // Four gentle wind-blown dust wisps skimming continuously across the sandy SE junction
  const wispMats = [
    trackMat(new THREE.SpriteMaterial({ map: dustPuffTex, color: 0xc8ac84, transparent: true, opacity: 0.16, depthWrite: false })),
    trackMat(new THREE.SpriteMaterial({ map: dustPuffTex, color: 0xb99d76, transparent: true, opacity: 0.14, depthWrite: false })),
    trackMat(new THREE.SpriteMaterial({ map: dustPuffTex, color: 0xd0b48a, transparent: true, opacity: 0.12, depthWrite: false })),
    trackMat(new THREE.SpriteMaterial({ map: dustPuffTex, color: 0xb69568, transparent: true, opacity: 0.12, depthWrite: false })),
  ];
  const windWisps = wispMats.map((m) => {
    const sp = new THREE.Sprite(m);
    sp.renderOrder = 4;
    root.add(sp);
    return sp;
  });

  // Flexible Brisk Khartoum Traffic Director (Physical Junction-Caused Bottlenecks + Smart Overtaking)
  // Flow stays fast & agile; occasional logical bottlenecks happen when a real vehicle pauses or boxes a junction!
  type JamScenario = 'se_turn_gridlock' | 'hiace_boarding_choke' | 'ne_junction_box' | 'two_way_bottleneck';
  const SCENARIOS: JamScenario[] = [
    'se_turn_gridlock',
    'hiace_boarding_choke',
    'ne_junction_box',
    'two_way_bottleneck',
  ];
  let eastJamPhase: 'free' | 'building' | 'peak' | 'clearing' = 'free';
  let eastJamScenarioIdx = 0;
  let eastJamScenario: JamScenario = SCENARIOS[0];
  let eastJamTimer = 28.0;
  let eastJamZ = 14.0;
  let pinchVehicleIdx = -1;
  let pinchNorthIdx = -1;

  // Per-vehicle dynamic flexibility & human personality states
  const carPassLat: number[] = carAgents.map(() => 0);          // lateral weave/overtake offset (X for z-axis cars, Z for x-axis cars)
  const carPassDir: number[] = carAgents.map((_, i) => (i % 2 === 0 ? 1 : -1));
  const carStuckTimer: number[] = carAgents.map(() => 0);       // how long stuck behind a slow/delayed vehicle
  const carWakeDelay: number[] = carAgents.map(() => 0);        // crisp human start reaction delay
  const carWaitTimer: number[] = carAgents.map(() => 0);        // anti-deadlock timer at junctions
  const carDeadlockTimer: number[] = carAgents.map(() => 0);    // hard anti-gridlock watchdog (always frees well under 1 min!)
  const carHesitateTimer: number[] = carAgents.map(() => 0);    // occasional minor driver delay/distraction
  const carHesitateCd: number[] = carAgents.map((_, i) => 6 + (i * 3.7) % 14);
  const carMistakeBias: number[] = carAgents.map(() => 0);      // brief drift/swerve correction error
  const carMistakeTimer: number[] = carAgents.map(() => 0);
  const carTurnR: number[] = carAgents.map(() => 3.0);          // slightly varied SE corner radius
  // Faster, wider driver personality spread (0.86x cautious to 1.38x impatient!)
  const carDriverMult: number[] = carAgents.map((_, idx) => 0.86 + ((idx * 37) % 11) * 0.052);
  const carBoldness: number[] = carAgents.map((_, idx) => 0.38 + ((idx * 53) % 10) * 0.068);
  const carLaneBias: number[] = carAgents.map((c, idx) =>
    c.dirtRoad ? ((idx % 3) - 1) * 0.08 : ((idx % 5) - 2) * 0.1
  );
  const carPeekYaw: number[] = carAgents.map(() => 0);

  // Explicit overtaking state machines & real bicycle steering helpers (zero crab-sliding!)
  const carOvertakeState: Array<'lane' | 'pulling_out' | 'passing' | 'merging_back'> = carAgents.map(() => 'lane');
  const carOvertakeOffset: number[] = carAgents.map(() => 0);
  const carOvertakeTimer: number[] = carAgents.map(() => 0);
  const carOvertakeTargetIdx: number[] = carAgents.map(() => -1);
  const carReverseTimer: number[] = carAgents.map(() => 0);
  const carReverseSteer: number[] = carAgents.map(() => 0);
  const carReverseCd: number[] = carAgents.map(() => 0);

  // Per-raksha agile weaving, steering angle, minor mistakes & bump cooldown states
  const rqSidePref: number[] = rakshaQueue.map((_, i) => (i % 2 === 0 ? 1 : -1));
  const rqStuckTimer: number[] = rakshaQueue.map(() => 0);
  const rqDeadlockTimer: number[] = rakshaQueue.map(() => 0);
  const rqHesitateTimer: number[] = rakshaQueue.map(() => 0);
  const rqBumpCd: number[] = rakshaQueue.map(() => 0);
  const rqSteerAngle: number[] = rakshaQueue.map(() => 0);
  const rqPassTargetX: number[] = rakshaQueue.map(() => 0);
  const rqPassTimer: number[] = rakshaQueue.map(() => 0);
  const carBumpCd: number[] = carAgents.map(() => 0);
  let northRakPassZ = 0;
  let northRakPassTimer = 0;

  const wrapAngle = (a: number): number => {
    let r = a;
    while (r > Math.PI) r -= Math.PI * 2;
    while (r < -Math.PI) r += Math.PI * 2;
    return r;
  };
  const dampAngle = (current: number, target: number, lambda: number, dt: number): number =>
    wrapAngle(current + wrapAngle(target - current) * (1 - Math.exp(-lambda * dt)));

  /** Pure-Pursuit front-wheel steering angle toward world lookahead point (tx, tz) */
  const computePursuitSteer = (
    x: number,
    z: number,
    yaw: number,
    tx: number,
    tz: number,
    wheelbase: number,
    maxSteer: number,
    reverse = false
  ): number => {
    const dx = tx - x;
    const dz = tz - z;
    const dist = Math.max(0.4, Math.hypot(dx, dz));
    const heading = reverse ? wrapAngle(yaw + Math.PI) : yaw;
    const alpha = wrapAngle(Math.atan2(dx, dz) - heading);
    const rawSteer = Math.atan2(2 * wheelbase * Math.sin(alpha), dist);
    return THREE.MathUtils.clamp(reverse ? -rawSteer : rawSteer, -maxSteer, maxSteer);
  };

  /** Pick a natural moving passenger count: ~42% empty (driver only), ~26% 1 rider, ~22% 2 riders, ~10% 3 riders */
  const pickMovingRakshaPax = (): number => {
    const r = qRand();
    if (r < 0.42) return 0;
    if (r < 0.68) return 1;
    if (r < 0.9) return 2;
    return 3;
  };

  // Tight realistic signboard keep-out perimeter centered around (28.05, 22.72)
  // Lets nimble rakshas & wide-turning vehicles graze VERY close to the signboard without clipping poles!
  const SIGN_X = 28.05;
  const SIGN_Z = 22.72;
  const SIGN_KEEP_OUT_R = 0.98;

  // =========================================================================
  // PATIENT DROP-OFF & PICKUP TRANSPORT FLEET (Car & Raksha at Clinic Gate)
  // =========================================================================
  const ptRaksha = buildRaksha(30.15, -28, 0, 0, 5);
  ptRaksha.group.visible = false;
  ptRaksha.setPassengers(0);
  root.add(ptRaksha.group);

  const ptCarMats = [carWhiteMat, carSilverMat, carTaxiYellowMat, carNavyMat, carMaroonMat, carBeigeMat];
  const ptCars = ptCarMats.map((mat, ci) => {
    const built = buildSedan(30.42, -28, 0, mat, ci % 3 === 0 ? plateCarMat : ci % 3 === 1 ? plateCarMat2 : plateCarMat3);
    built.group.visible = false;
    root.add(built.group);
    return built;
  });

  type ActiveTransportState = {
    req: PatientTransportRequest;
    phase: 'approaching' | 'stopped' | 'departing' | 'done';
    x: number;
    z: number;
    yaw: number;
    speed: number;
    steer: number;
    waitAfterTransfer: number;
    transferred: boolean;
    carIdx: number;
    stopX: number;
    stopZ: number;
    cruiseX: number;
    halfL: number;
    halfW: number;
    wheelR: number;
    pitch: number;
    subPhase: 'cruise_in' | 'turn_in' | 'stopped' | 'reverse_out' | 'shift_pause' | 'cruise_out';
    subTimer: number;
  };

  const transportQueue: PatientTransportRequest[] = [];
  const transportStatusMap = new Map<string, PatientTransportStatus>();
  let activeTransport: ActiveTransportState | null = null;

  const PT_CURB_Z = 14.95;
  const PT_RAK_STOP_X = 25.65;
  const PT_RAK_STOP_Z = 14.80;
  const PT_RAK_STOP_YAW = -1.02; // nose aimed SW inside gate toward entrance stairs!
  const PT_RAK_ENTRY_Z = 12.15;

  const getCurbRoadY = (wx: number): number => {
    if (wx <= 28.98) return 0.065;
    if (wx >= 29.24) return 0.012;
    const t = (wx - 28.98) / 0.26;
    return 0.065 + t * (0.012 - 0.065);
  };

  const hideAllPtVehicles = () => {
    ptRaksha.group.visible = false;
    for (let k = 0; k < ptCars.length; k++) ptCars[k].group.visible = false;
  };

  const syncActiveTransportStatus = (tr: ActiveTransportState) => {
    const isRak = tr.req.kind === 'raksha';
    const doorX = isRak ? tr.x - 0.80 : tr.x - 0.86;
    const doorZ = isRak ? tr.z + 0.12 : tr.z - 0.08;
    const curbX = isRak ? 24.10 : 28.18;
    const curbZ = isRak ? 14.70 : PT_CURB_Z;
    transportStatusMap.set(tr.req.id, {
      phase: tr.phase,
      kind: tr.req.kind,
      x: tr.x,
      y: getCurbRoadY(tr.x) + 0.008,
      z: tr.z,
      yaw: tr.yaw,
      doorX,
      doorZ,
      curbX,
      curbZ,
    });
  };

  const startNextTransport = () => {
    if (activeTransport || transportQueue.length === 0) return;
    const req = transportQueue.shift()!;
    const isRak = req.kind === 'raksha';
    const colorIdx = Math.abs(req.colorIdx ?? 0);
    const carIdx = colorIdx % ptCars.length;
    const cruiseX = isRak ? 30.12 : 30.42;
    // Raksha pulls smoothly INSIDE the widened gate right beside the entrance stairs!
    const stopX = isRak ? PT_RAK_STOP_X : 29.46;
    const stopZ = isRak ? PT_RAK_STOP_Z : 14.95;
    hideAllPtVehicles();
    if (isRak) {
      ptRaksha.setLivery(colorIdx % 5);
      ptRaksha.setPassengers(req.purpose === 'dropoff' ? 1 : 0);
      ptRaksha.group.position.set(cruiseX, getCurbRoadY(cruiseX) + 0.008, -20.5);
      ptRaksha.group.rotation.set(0, 0, 0);
      ptRaksha.group.visible = true;
    } else {
      const car = ptCars[carIdx];
      car.group.position.set(cruiseX, 0.02, -21.5);
      car.group.rotation.set(0, 0, 0);
      car.group.visible = true;
    }
    activeTransport = {
      req,
      phase: 'approaching',
      x: cruiseX,
      z: isRak ? -20.5 : -21.5,
      yaw: 0,
      speed: isRak ? 6.8 : 7.6,
      steer: 0,
      waitAfterTransfer: 0,
      transferred: false,
      carIdx,
      stopX,
      stopZ,
      cruiseX,
      halfL: isRak ? 1.24 : 2.12,
      halfW: isRak ? 0.62 : 0.85,
      wheelR: isRak ? 0.215 : 0.295,
      pitch: 0,
      subPhase: 'cruise_in',
      subTimer: 0,
    };
    syncActiveTransportStatus(activeTransport);
  };

  const dispatchPatientTransport = (req: PatientTransportRequest) => {
    if (activeTransport && activeTransport.req.id === req.id) return;
    if (transportQueue.some((q) => q.id === req.id)) return;
    if (transportStatusMap.size > 24) {
      const keepIds = new Set<string>(transportQueue.map((q) => q.id));
      if (activeTransport) keepIds.add(activeTransport.req.id);
      for (const k of transportStatusMap.keys()) {
        if (!keepIds.has(k)) transportStatusMap.delete(k);
        if (transportStatusMap.size <= 12) break;
      }
    }
    transportQueue.push(req);
    transportStatusMap.set(req.id, {
      phase: 'approaching',
      kind: req.kind,
      x: req.kind === 'raksha' ? 30.12 : 30.42,
      y: 0.02,
      z: -20.5,
      yaw: 0,
      doorX: req.kind === 'raksha' ? PT_RAK_STOP_X - 0.80 : 28.60,
      doorZ: req.kind === 'raksha' ? PT_RAK_STOP_Z + 0.12 : 14.85,
      curbX: req.kind === 'raksha' ? 24.10 : 28.18,
      curbZ: req.kind === 'raksha' ? 14.70 : PT_CURB_Z,
    });
    startNextTransport();
  };

  const getPatientTransportState = (id: string): PatientTransportStatus | null => {
    return transportStatusMap.get(id) ?? null;
  };

  const notifyPassengerTransferred = (id: string) => {
    if (!activeTransport || activeTransport.req.id !== id) return;
    activeTransport.transferred = true;
    if (activeTransport.req.kind === 'raksha') {
      ptRaksha.setPassengers(activeTransport.req.purpose === 'pickup' ? 1 : 0);
    }
    activeTransport.waitAfterTransfer = activeTransport.req.purpose === 'pickup' ? 0.85 : 0.65;
  };

  const updateExterior = (timeSec: number, nightBlend: number) => {
    const rawDt = lastVehTime === 0 ? 0.016 : timeSec - lastVehTime;
    lastVehTime = timeSec;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    for (let i = 0; i < carBumpCd.length; i++) if (carBumpCd[i] > 0) carBumpCd[i] -= dt;
    for (let i = 0; i < rqBumpCd.length; i++) if (rqBumpCd[i] > 0) rqBumpCd[i] -= dt;

    // 0. Dedicated patient drop-off / pickup vehicle controller
    if (!activeTransport && transportQueue.length > 0) {
      startNextTransport();
    }
    if (activeTransport) {
      const tr = activeTransport;
      const isRak = tr.req.kind === 'raksha';
      const prevZ = tr.z;
      const prevX = tr.x;
      const prevSpeed = tr.speed;
      let signedWheelSpin = 0;

      if (isRak) {
        if (tr.subPhase === 'cruise_in') {
          const remZ = PT_RAK_ENTRY_Z - tr.z;
          const wantSpd = remZ > 0.4 ? Math.min(7.0, Math.max(2.6, Math.sqrt(Math.max(0, remZ * 4.4)))) : 2.5;
          tr.speed = THREE.MathUtils.damp(tr.speed, wantSpd, 4.0, dt);
          tr.z += tr.speed * dt;
          tr.x = THREE.MathUtils.damp(tr.x, tr.cruiseX, 4.2, dt);
          tr.yaw = THREE.MathUtils.damp(tr.yaw, 0, 5.5, dt);
          tr.steer = THREE.MathUtils.damp(tr.steer, 0, 7.5, dt);
          signedWheelSpin = (tr.speed * dt) / tr.wheelR;
          if (tr.z >= PT_RAK_ENTRY_Z) {
            tr.subPhase = 'turn_in';
            tr.subTimer = 0;
          }
        } else if (tr.subPhase === 'turn_in') {
          // Smooth quadratic curve swinging West through the widened gate straight beside the stairs
          const dur = 2.05;
          tr.subTimer = Math.min(dur, tr.subTimer + dt);
          const u = tr.subTimer / dur;
          const eased = u * u * (3 - 2 * u);
          const p0x = tr.cruiseX, p0z = PT_RAK_ENTRY_Z;
          const p1x = 29.15, p1z = 13.78;
          const p2x = tr.stopX, p2z = tr.stopZ;
          const inv = 1 - eased;
          tr.x = inv * inv * p0x + 2 * inv * eased * p1x + eased * eased * p2x;
          tr.z = inv * inv * p0z + 2 * inv * eased * p1z + eased * eased * p2z;
          const tx = 2 * inv * (p1x - p0x) + 2 * eased * (p2x - p1x);
          const tz = 2 * inv * (p1z - p0z) + 2 * eased * (p2z - p1z);
          const pathYaw = Math.atan2(tx, tz);
          const blendYaw = u < 0.78 ? pathYaw : THREE.MathUtils.lerp(pathYaw, PT_RAK_STOP_YAW, (u - 0.78) / 0.22);
          tr.yaw = THREE.MathUtils.damp(tr.yaw, blendYaw, 9.5, dt);
          const ds = Math.hypot(tr.x - prevX, tr.z - prevZ);
          tr.speed = ds / Math.max(0.001, dt);
          tr.steer = THREE.MathUtils.damp(tr.steer, u < 0.85 ? -0.36 : 0, 7.0, dt);
          signedWheelSpin = ds / tr.wheelR;
          if (u >= 1) {
            tr.x = tr.stopX;
            tr.z = tr.stopZ;
            tr.yaw = PT_RAK_STOP_YAW;
            tr.speed = 0;
            tr.steer = 0;
            tr.phase = 'stopped';
            tr.subPhase = 'stopped';
            tr.subTimer = 0;
          }
        } else if (tr.subPhase === 'stopped') {
          tr.speed = THREE.MathUtils.damp(tr.speed, 0, 10.0, dt);
          tr.x = THREE.MathUtils.damp(tr.x, tr.stopX, 8.0, dt);
          tr.yaw = THREE.MathUtils.damp(tr.yaw, PT_RAK_STOP_YAW, 8.0, dt);
          tr.steer = THREE.MathUtils.damp(tr.steer, 0, 8.0, dt);
          if (tr.transferred) {
            tr.waitAfterTransfer -= dt;
            if (tr.waitAfterTransfer <= 0) {
              tr.phase = 'departing';
              tr.subPhase = 'reverse_out';
              tr.subTimer = 0;
            }
          }
        } else if (tr.subPhase === 'reverse_out') {
          // Gently back out through the wide gate onto the East road before heading south
          const dur = 1.9;
          tr.subTimer = Math.min(dur, tr.subTimer + dt);
          const u = tr.subTimer / dur;
          const eased = u * u * (3 - 2 * u);
          const p0x = tr.stopX, p0z = tr.stopZ;
          const p1x = 28.55, p1z = 14.05;
          const p2x = tr.cruiseX, p2z = 15.10;
          const inv = 1 - eased;
          tr.x = inv * inv * p0x + 2 * inv * eased * p1x + eased * eased * p2x;
          tr.z = inv * inv * p0z + 2 * inv * eased * p1z + eased * eased * p2z;
          const wantYaw = THREE.MathUtils.lerp(PT_RAK_STOP_YAW, -0.18, Math.pow(eased, 1.3));
          tr.yaw = THREE.MathUtils.damp(tr.yaw, wantYaw, 8.5, dt);
          const ds = Math.hypot(tr.x - prevX, tr.z - prevZ);
          tr.speed = -ds / Math.max(0.001, dt);
          tr.steer = THREE.MathUtils.damp(tr.steer, 0.34, 6.5, dt);
          signedWheelSpin = -ds / tr.wheelR;
          if (u >= 1) {
            tr.speed = 0;
            tr.subPhase = 'shift_pause';
            tr.subTimer = 0.28;
          }
        } else if (tr.subPhase === 'shift_pause') {
          tr.subTimer -= dt;
          tr.yaw = THREE.MathUtils.damp(tr.yaw, 0, 7.0, dt);
          tr.steer = THREE.MathUtils.damp(tr.steer, 0, 7.5, dt);
          if (tr.subTimer <= 0) {
            tr.subPhase = 'cruise_out';
          }
        } else if (tr.subPhase === 'cruise_out') {
          tr.speed = THREE.MathUtils.damp(tr.speed, 8.2, 2.2, dt);
          tr.z += tr.speed * dt;
          tr.x = THREE.MathUtils.damp(tr.x, tr.cruiseX, 4.5, dt);
          tr.yaw = THREE.MathUtils.damp(tr.yaw, 0, 6.5, dt);
          tr.steer = THREE.MathUtils.damp(tr.steer, 0, 7.5, dt);
          signedWheelSpin = (tr.speed * dt) / tr.wheelR;
          if (tr.z > 39.0) {
            tr.phase = 'done';
            syncActiveTransportStatus(tr);
            hideAllPtVehicles();
            activeTransport = null;
            startNextTransport();
          }
        }
      } else {
        if (tr.phase === 'approaching') {
          const remZ = tr.stopZ - tr.z;
          const wantSpd = remZ > 0.08 ? Math.min(7.8, Math.max(0.65, Math.sqrt(Math.max(0, remZ * 4.1)))) : 0;
          tr.speed = THREE.MathUtils.damp(tr.speed, wantSpd, remZ < 5.0 ? 5.8 : 3.2, dt);
          tr.z += tr.speed * dt;
          const pullIn = THREE.MathUtils.clamp((tr.z - 2.0) / 11.5, 0, 1);
          const easedPull = pullIn * pullIn * (3 - 2 * pullIn);
          const wantX = THREE.MathUtils.lerp(tr.cruiseX, tr.stopX, easedPull);
          tr.x = THREE.MathUtils.damp(tr.x, wantX, 4.6, dt);
          if (tr.z >= tr.stopZ - 0.04) {
            tr.z = tr.stopZ;
            tr.x = THREE.MathUtils.damp(tr.x, tr.stopX, 10.0, dt);
            tr.speed = 0;
            tr.phase = 'stopped';
          }
        } else if (tr.phase === 'stopped') {
          tr.speed = THREE.MathUtils.damp(tr.speed, 0, 10.0, dt);
          tr.x = THREE.MathUtils.damp(tr.x, tr.stopX, 8.0, dt);
          if (tr.transferred) {
            tr.waitAfterTransfer -= dt;
            if (tr.waitAfterTransfer <= 0) {
              tr.phase = 'departing';
            }
          }
        } else if (tr.phase === 'departing') {
          tr.speed = THREE.MathUtils.damp(tr.speed, 9.4, 1.9, dt);
          tr.z += tr.speed * dt;
          const mergeT = THREE.MathUtils.clamp((tr.z - tr.stopZ) / 9.0, 0, 1);
          const wantX = THREE.MathUtils.lerp(tr.stopX, tr.cruiseX, mergeT * mergeT * (3 - 2 * mergeT));
          tr.x = THREE.MathUtils.damp(tr.x, wantX, 4.2, dt);
          if (tr.z > 39.0) {
            tr.phase = 'done';
            syncActiveTransportStatus(tr);
            hideAllPtVehicles();
            activeTransport = null;
            startNextTransport();
          }
        }
        const dx = tr.x - prevX;
        const dz = tr.z - prevZ;
        const ds = Math.hypot(dx, dz);
        const wantYaw = dz > 0.0005 ? THREE.MathUtils.clamp(Math.atan2(dx, dz), -0.24, 0.24) : 0;
        tr.yaw = THREE.MathUtils.damp(tr.yaw, wantYaw, 6.2, dt);
        const wantSteer = THREE.MathUtils.clamp((wantYaw - tr.yaw) * 2.2, -0.45, 0.45);
        tr.steer = THREE.MathUtils.damp(tr.steer, wantSteer, 8.5, dt);
        signedWheelSpin = ds / tr.wheelR;
      }

      if (activeTransport === tr) {
        const accel = (tr.speed - prevSpeed) / Math.max(0.001, dt);
        const wantPitch = THREE.MathUtils.clamp(accel * -0.0045, -0.025, 0.025);
        tr.pitch = THREE.MathUtils.damp(tr.pitch, wantPitch, 7.0, dt);
        const vehGroundY = getCurbRoadY(tr.x) + 0.008;
        if (isRak) {
          ptRaksha.group.position.set(tr.x, vehGroundY, tr.z);
          ptRaksha.group.rotation.set(tr.pitch, tr.yaw, 0);
          ptRaksha.frontForkSteer.rotation.y = tr.steer;
          ptRaksha.handlebarSteer.rotation.y = tr.steer;
          for (let wi = 0; wi < ptRaksha.wheelPivots.length; wi++) {
            ptRaksha.wheelPivots[wi].rotation.x += signedWheelSpin;
          }
        } else {
          const car = ptCars[tr.carIdx];
          car.group.position.set(tr.x, vehGroundY, tr.z);
          car.group.rotation.set(tr.pitch, tr.yaw, 0);
          for (let si = 0; si < car.frontSteerPivots.length; si++) {
            car.frontSteerPivots[si].rotation.y = tr.steer;
          }
          for (let wi = 0; wi < car.wheelPivots.length; wi++) {
            car.wheelPivots[wi].rotation.x += signedWheelSpin;
          }
        }
        syncActiveTransportStatus(tr);
      }
    }

    eastJamTimer -= dt;
    if (eastJamPhase === 'free' && eastJamTimer <= 0) {
      eastJamPhase = 'building';
      eastJamScenario = SCENARIOS[eastJamScenarioIdx % SCENARIOS.length];
      eastJamScenarioIdx++;
      eastJamTimer = 3.0 + qRand() * 1.5;
      pinchVehicleIdx = -1;
      pinchNorthIdx = -1;
      if (eastJamScenario === 'se_turn_gridlock') eastJamZ = 23.8;
      else if (eastJamScenario === 'hiace_boarding_choke') eastJamZ = 13.5 + qRand() * 2.8;
      else if (eastJamScenario === 'ne_junction_box') eastJamZ = -0.4 + qRand() * 1.8;
      else eastJamZ = 10.5 + qRand() * 6.0;

      // Pick REAL physical lead vehicle(s) near the trigger zone to cause the bottleneck organically!
      let bestE = -1;
      let bestEDist = 999;
      let bestN = -1;
      let bestNDist = 999;
      for (let k = 0; k < carAgents.length; k++) {
        const ca = carAgents[k];
        if (ca.axis === 'z' && ca.dir === -1) {
          const d = ca.z - eastJamZ;
          if (d > -2.5 && d < 20.0 && Math.abs(d) < bestEDist) {
            bestEDist = Math.abs(d);
            bestE = k;
          }
        } else if (ca.axis === 'x' && ca.z < 1.5 && ca.dir === 1) {
          const d = 31.8 - ca.x;
          if (d > -2.0 && d < 24.0 && Math.abs(d) < bestNDist) {
            bestNDist = Math.abs(d);
            bestN = k;
          }
        }
      }
      pinchVehicleIdx = bestE;
      pinchNorthIdx = bestN;
    } else if (eastJamPhase === 'building' && eastJamTimer <= 0) {
      eastJamPhase = 'peak';
      eastJamTimer = 4.5 + qRand() * 2.5; // brief realistic slowdown before clearing cleanly!
    } else if (eastJamPhase === 'peak' && eastJamTimer <= 0) {
      eastJamPhase = 'clearing';
      eastJamTimer = 4.0;
      // Release the physical pinch vehicle(s) immediately so traffic surges free!
      if (pinchVehicleIdx >= 0 && pinchVehicleIdx < carAgents.length) {
        carAgents[pinchVehicleIdx].pauseTimer = 0;
      }
      if (pinchNorthIdx >= 0 && pinchNorthIdx < carAgents.length) {
        carAgents[pinchNorthIdx].pauseTimer = 0;
      }
      pinchVehicleIdx = -1;
      pinchNorthIdx = -1;
    } else if (eastJamPhase === 'clearing' && eastJamTimer <= 0) {
      eastJamPhase = 'free';
      eastJamTimer = 38.0 + qRand() * 20.0; // smooth flowing traffic >82% of the time!
    }
    const jamActive = eastJamPhase === 'building' || eastJamPhase === 'peak';
    const jamSpillover = eastJamPhase === 'peak';

    // 1. Agile Southbound Rakshas on East Street — Real Front-Fork Bicycle Steering, Overtaking & Interlock Climb!
    const RQ_WHEELBASE = 1.58;
    const RQ_MAX_STEER = 0.62;
    for (let i = 0; i < rakshaQueue.length; i++) {
      const rq = rakshaQueue[i];
      const baseLaneX = 30.36 + rq.laneOffset;
      const prevSpeed = rq.speed;
      const prevRoll = rq.roll;
      if (rqPassTimer[i] > 0) rqPassTimer[i] -= dt;

      // Scan ahead for blockers AND check BOTH left (clinic-side) and right (center-line) passing gaps
      let blocker: { x: number; z: number; speed: number; halfZ: number; halfX: number } | null = null;
      let blockerGap = 999;
      let leftBlocked = false;
      let rightBlocked = false;
      const leftPassX = 29.74;  // nimble left/west slip beside waiting rakshas (clear of signboard!)
      const rightPassX = 31.14; // nimble right/east slip toward center asphalt (west of East cars!)

      for (let j = 0; j < rakshaQueue.length; j++) {
        if (i === j) continue;
        const o = rakshaQueue[j];
        const gap = o.z - rq.z;
        const lat = Math.abs(o.x - rq.x);
        if (gap > -0.1 && gap < 13.0 && lat < 1.24) {
          if (gap < blockerGap) {
            blockerGap = gap;
            blocker = { x: o.x, z: o.z, speed: o.speed, halfZ: 1.22, halfX: 0.62 };
          }
        }
        if (gap > -2.9 && gap < 5.6) {
          if (Math.abs(o.x - leftPassX) < 1.08) leftBlocked = true;
          if (Math.abs(o.x - rightPassX) < 1.08) rightBlocked = true;
        }
      }
      // Also avoid parked clinic-side waiting rakshas near leftPassX
      if (rq.z > 5.0 && rq.z < 20.6) {
        for (let j = 0; j < rakshaQueue.length; j++) {
          if (i === j || rakshaQueue[j].state !== 'stopped') continue;
          if (Math.abs(rakshaQueue[j].z - rq.z) < 4.2 && rakshaQueue[j].x < 29.3) {
            leftBlocked = true;
          }
        }
      }
      // Tight rotated hull check for cars ahead/beside
      for (let c = 0; c < carAgents.length; c++) {
        const car = carAgents[c];
        const gap = car.z - rq.z;
        const cLat = Math.abs(car.x - rq.x);
        const ca = Math.abs(Math.cos(car.yaw));
        const sa = Math.abs(Math.sin(car.yaw));
        const diagTight = 1 - 0.24 * Math.abs(Math.sin(2 * car.yaw));
        const cHalfZ = (car.halfW * sa + car.halfL * ca) * diagTight;
        const cHalfX = (car.halfW * ca + car.halfL * sa) * diagTight;
        if (gap > 0.1 && gap < 9.5 && cLat < 0.58 + cHalfX) {
          if (gap < blockerGap) {
            blockerGap = gap;
            blocker = { x: car.x, z: car.z, speed: car.axis === 'z' ? 0 : Math.abs(car.speed), halfZ: cHalfZ, halfX: cHalfX };
          }
        }
        if (gap > -2.6 && gap < 4.8) {
          if (Math.abs(car.x - leftPassX) < cHalfX + 0.58) leftBlocked = true;
          if (Math.abs(car.x - rightPassX) < cHalfX + 0.58) rightBlocked = true;
        }
      }
      // Also avoid active patient drop-off/pickup vehicle near the clinic gate
      if (activeTransport && activeTransport.z > -18 && activeTransport.z < 36) {
        const tGap = activeTransport.z - rq.z;
        const tLat = Math.abs(activeTransport.x - rq.x);
        if (tGap > 0.1 && tGap < 10.5 && tLat < 0.62 + activeTransport.halfW) {
          if (tGap < blockerGap) {
            blockerGap = tGap;
            blocker = {
              x: activeTransport.x,
              z: activeTransport.z,
              speed: activeTransport.speed,
              halfZ: activeTransport.halfL,
              halfX: activeTransport.halfW,
            };
          }
        }
        if (tGap > -3.0 && tGap < 5.5) {
          if (Math.abs(activeTransport.x - leftPassX) < activeTransport.halfW + 0.62) leftBlocked = true;
          if (Math.abs(activeTransport.x - rightPassX) < activeTransport.halfW + 0.62) rightBlocked = true;
        }
      }

      // Smart queue rule: keep 1–2 calm waiting Rakshas by the clinic; ONLY empty cruisers pull in!
      if (rq.state === 'cruising' && rq.queueSlot === -1 && !rq.stoppedThisPass && !rq.hasPassengers) {
        let waitingCount = 0;
        for (let k = 0; k < rakshaQueue.length; k++) {
          if (k !== i && rakshaQueue[k].queueSlot >= 0) waitingCount++;
        }
        if (waitingCount < 2) {
          let bestSlot = -1;
          let bestDist = 999;
          for (let si = 0; si < CLINIC_QUEUE_SLOTS.length; si++) {
            if (isQueueSlotTaken(si, i)) continue;
            const dist = CLINIC_QUEUE_SLOTS[si].z - rq.z;
            if (dist > 3.5 && dist < 34.0 && dist < bestDist) {
              bestDist = dist;
              bestSlot = si;
            }
          }
          if (bestSlot >= 0) {
            rq.queueSlot = bestSlot;
            const slot = CLINIC_QUEUE_SLOTS[bestSlot];
            rq.targetStopZ = slot.z + (qRand() - 0.5) * 0.16;
            rq.targetStopX = slot.x + (qRand() - 0.5) * 0.05;
            rq.targetYaw = slot.yaw + (qRand() - 0.5) * 0.05;
          }
        }
      }

      const bumpSlow = Math.abs(rq.z - 9.8) < 2.2 ? 4.2 + (i % 3) * 0.7 : 99;
      let tgtX = baseLaneX;
      // Distinct per-raksha brisk speed spread so fast ones weave constantly around slower ones!
      const rSpeedFactor = 0.88 + ((i * 29) % 7) * 0.085;
      let tgtSpeed = Math.min(rq.cruiseSpeed * rSpeedFactor * (0.93 + Math.sin(timeSec * 0.55 + rq.idlePhase) * 0.07), bumpSlow);

      // Occasional brief human hesitation (causes trailing raksha/car to swiftly overtake!)
      if (rq.state === 'cruising' && rqHesitateTimer[i] > 0) {
        rqHesitateTimer[i] -= dt;
        tgtSpeed = Math.min(tgtSpeed, 1.4);
      } else if (rq.state === 'cruising' && rq.z > 2.0 && rq.z < 18.0 && qRand() < 0.0012 && !jamActive) {
        rqHesitateTimer[i] = 0.8 + qRand() * 1.1;
      }

      // Only one pinch raksha occasionally double-stops briefly during boarding/bottleneck scenarios
      const rPinchStop =
        jamActive &&
        i === 2 &&
        ((eastJamScenario === 'hiace_boarding_choke' && rq.z > 11.2 && rq.z < 14.6) ||
          (eastJamScenario === 'two_way_bottleneck' && rq.z > 12.6 && rq.z < 16.4));
      if (rPinchStop && rq.state === 'cruising') {
        tgtSpeed = jamSpillover ? Math.max(0, Math.sin(timeSec * 2.1 + rq.idlePhase) * 0.7) : 0.6;
      }

      let isPullingManuever = false;
      if (rq.state === 'cruising') {
        tgtX = baseLaneX + Math.sin(timeSec * 0.52 + rq.idlePhase) * (jamSpillover ? 0.2 : 0.11);

        // Hold committed overtaking lane briefly so the raksha finishes the curve cleanly!
        if (rqPassTimer[i] > 0) {
          tgtX = rqPassTargetX[i];
          isPullingManuever = true;
          tgtSpeed = Math.min(rq.cruiseSpeed * 1.16, bumpSlow);
          if (blocker && blockerGap < 1.22 + blocker.halfZ + 0.2 && Math.abs(blocker.x - rq.x) < 0.95) {
            tgtSpeed = Math.min(tgtSpeed, Math.max(0.5, blocker.speed * 0.9));
          }
        } else if (blocker && (blocker.speed < tgtSpeed * 0.84 || blockerGap < 8.8)) {
          rqStuckTimer[i] += dt;
          const canRight = !rightBlocked && blocker.x <= 30.8;
          const canLeft = !leftBlocked && blocker.x >= 30.0 && !(rq.z > 20.0 && rq.z < 24.8);
          if (canRight && (rqSidePref[i] > 0 || !canLeft)) {
            rqPassTargetX[i] = Math.min(rightPassX + 0.16, Math.max(baseLaneX + 0.58, blocker.x + 1.38));
            rqPassTimer[i] = 1.05;
            tgtX = rqPassTargetX[i];
            isPullingManuever = true;
            tgtSpeed = Math.min(rq.cruiseSpeed * 1.24, bumpSlow);
          } else if (canLeft) {
            rqPassTargetX[i] = Math.max(leftPassX, Math.min(baseLaneX - 0.52, blocker.x - 1.38));
            rqPassTimer[i] = 1.05;
            tgtX = rqPassTargetX[i];
            isPullingManuever = true;
            tgtSpeed = Math.min(rq.cruiseSpeed * 1.2, bumpSlow);
          } else if (blocker.halfX < 0.82 && !rightBlocked) {
            rqPassTargetX[i] = rightPassX + 0.18;
            rqPassTimer[i] = 0.95;
            tgtX = rqPassTargetX[i];
            isPullingManuever = true;
            tgtSpeed = Math.min(rq.cruiseSpeed * 1.18, bumpSlow);
          } else {
            // Very tight nimble queuing — inches close & turns front wheel toward the gap!
            const safeRStop = 1.22 + blocker.halfZ + 0.16;
            tgtSpeed = blockerGap < safeRStop ? 0 : Math.min(tgtSpeed, Math.max(0.55, blocker.speed * 0.96));
            if (rqStuckTimer[i] > 0.45 && blockerGap > safeRStop + 0.1) {
              tgtX = baseLaneX + rqSidePref[i] * 0.45;
              tgtSpeed = Math.max(tgtSpeed, 0.9 + Math.sin(timeSec * 2.4 + rq.idlePhase) * 0.35);
            }
          }
        } else {
          rqStuckTimer[i] = Math.max(0, rqStuckTimer[i] - dt * 1.5);
        }

        // Informal close cut past SE signboard corner (`z ∈ [20.5, 24.5]` — nimble drivers skim close!)
        if (rq.z > 20.5 && rq.z < 24.5) {
          if (i % 2 === 0 && rq.state === 'cruising' && !leftBlocked) {
            tgtX = Math.min(tgtX, 29.42);
          } else if (tgtX < 29.26) {
            tgtX = 29.32;
          }
        }

        if (rq.queueSlot >= 0 && rq.z >= rq.targetStopZ - 8.2 && rq.z < rq.targetStopZ - 0.5) {
          rq.state = 'pulling_off';
        }
      } else if (rq.state === 'pulling_off') {
        const distLeft = rq.targetStopZ - rq.z;
        tgtX = rq.targetStopX;
        isPullingManuever = true;
        tgtSpeed = Math.min(rq.cruiseSpeed * 0.78, Math.max(0.75, Math.sqrt(Math.max(0.1, distLeft) * 4.2)));
        if (blocker && blockerGap < 2.8 && Math.abs(blocker.x - rq.x) < 1.0) {
          tgtSpeed = 0;
        }
        if (distLeft <= 0.18) {
          rq.state = 'stopped';
          rq.speed = 0;
          rq.stoppedThisPass = true;
          rq.paxCount = 0;
          rq.hasPassengers = false;
          rq.setPassengers(0);
          rq.stopTimer = 14.0 + qRand() * 12.0;
          rq.engineOn = qRand() < 0.4;
        }
      } else if (rq.state === 'stopped') {
        tgtX = rq.targetStopX;
        tgtSpeed = 0;
        if (rq.paxGrp.visible) rq.setPassengers(0);
        rq.stopTimer -= dt;
        let mergeClear = true;
        for (let j = 0; j < rakshaQueue.length; j++) {
          if (i === j) continue;
          const o = rakshaQueue[j];
          if (o.state === 'stopped') continue;
          if (o.z > rq.z - 5.2 && o.z < rq.z + 2.8 && o.x < 31.25) {
            mergeClear = false;
            break;
          }
        }
        if (rq.stopTimer <= 0 && mergeClear) {
          rq.engineOn = true;
          rq.queueSlot = -1;
          rq.state = 'pulling_in';
        }
      } else {
        tgtX = baseLaneX;
        isPullingManuever = true;
        tgtSpeed = Math.min(rq.cruiseSpeed, bumpSlow);
        if (blocker && blockerGap < 4.6) {
          if (!rightBlocked) tgtX = Math.min(rightPassX, blocker.x + 1.44);
          else tgtSpeed = 1.1;
        }
        if (Math.abs(rq.x - tgtX) < 0.18 && Math.abs(wrapAngle(rq.yaw)) < 0.16) {
          rq.state = 'cruising';
        }
      }

      // Hard anti-deadlock watchdog for non-parked rakshas (never stays stalled!)
      if (rq.state !== 'stopped' && Math.abs(rq.speed) < 0.45) {
        rqDeadlockTimer[i] += dt;
        if (rqDeadlockTimer[i] > 14.0) {
          rqPassTimer[i] = 0;
          rqStuckTimer[i] = 0;
          rqHesitateTimer[i] = 0;
          tgtX = rightBlocked ? (leftBlocked ? baseLaneX : leftPassX) : rightPassX;
          tgtSpeed = Math.max(tgtSpeed, 2.6);
        }
      } else {
        rqDeadlockTimer[i] = Math.max(0, rqDeadlockTimer[i] - dt * 2.5);
      }

      // Clamp target X inside safe road margins so Pure Pursuit steers back inside instead of teleporting
      tgtX = Math.min(31.32, Math.max(rq.state === 'pulling_off' || rq.state === 'stopped' ? 28.72 : 29.24, tgtX));

      const accelRate = tgtSpeed < rq.speed ? 4.8 : 3.5;
      rq.speed = THREE.MathUtils.damp(rq.speed, tgtSpeed, accelRate, dt);
      let yawRate = 0;
      if (rq.state === 'stopped') {
        rq.vx = 0;
        rq.vz = 0;
        rq.yaw = dampAngle(rq.yaw, rq.targetYaw, 3.2, dt);
        // Relax front fork slightly toward a casual parked angle
        rqSteerAngle[i] = THREE.MathUtils.damp(rqSteerAngle[i], rq.targetYaw * 0.45, 3.6, dt);
      } else {
        // Real Pure-Pursuit bicycle steering — NO sideways crab sliding!
        const lookDistZ =
          rq.state === 'pulling_off'
            ? THREE.MathUtils.clamp(Math.min(3.4, Math.max(1.5, rq.targetStopZ - rq.z + 0.9)), 1.5, 3.4)
            : isPullingManuever
              ? THREE.MathUtils.clamp(1.75 + rq.speed * 0.24, 1.85, 3.6)
              : THREE.MathUtils.clamp(2.2 + rq.speed * 0.3, 2.3, 4.4);
        const lookX = tgtX;
        const lookZ = rq.z + lookDistZ;
        const desiredSteer = computePursuitSteer(rq.x, rq.z, rq.yaw, lookX, lookZ, RQ_WHEELBASE, RQ_MAX_STEER);
        rqSteerAngle[i] = THREE.MathUtils.damp(rqSteerAngle[i], desiredSteer, 8.6, dt);

        // Advance STRICTLY along heading & front-wheel curvature
        yawRate = (rq.speed / RQ_WHEELBASE) * Math.tan(rqSteerAngle[i]);
        rq.yaw = wrapAngle(rq.yaw + yawRate * dt);
        // Keep heading physically plausible along East street
        rq.yaw = THREE.MathUtils.clamp(rq.yaw, -0.78, 0.78);
        rq.vx = Math.sin(rq.yaw) * rq.speed;
        rq.vz = Math.cos(rq.yaw) * rq.speed;
        rq.x += rq.vx * dt;
        rq.z += rq.vz * dt;
      }

      // Wrap off-screen raksha cleanly once entry is strictly clear
      if (rq.z > Q_Z_MAX) {
        let entryZ = Q_Z_MIN - qRand() * 8.0;
        let tries = 0;
        while (tries < 10) {
          let hit = false;
          for (let k = 0; k < rakshaQueue.length; k++) {
            if (k !== i && Math.abs(rakshaQueue[k].z - entryZ) < 5.6) {
              hit = true;
              break;
            }
          }
          if (!hit) break;
          entryZ -= 6.0;
          tries++;
        }
        rq.z = entryZ;
        rq.x = baseLaneX;
        rq.vx = 0;
        rq.vz = 0;
        rq.yaw = 0;
        rqSteerAngle[i] = 0;
        rqPassTimer[i] = 0;
        rq.queueSlot = -1;
        rq.stoppedThisPass = false;
        const nextLiv = pickDistinctRakshaLivery(i, rq.liveryIdx);
        rq.liveryIdx = nextLiv;
        rq.setLivery(nextLiv);
        const nextPax = pickMovingRakshaPax();
        rq.paxCount = nextPax;
        rq.hasPassengers = nextPax > 0;
        rq.setPassengers(nextPax);
        rq.cruiseSpeed = 8.4 + qRand() * 3.4;
        rq.laneOffset = (qRand() - 0.5) * 0.56;
        rqSidePref[i] = qRand() < 0.5 ? 1 : -1;
        rqStuckTimer[i] = 0;
        rqHesitateTimer[i] = 0;
        rq.state = 'cruising';
        rq.engineOn = true;
      }

      // Real suspension pitch + cornering lateral-acceleration roll + partial interlock curb climb
      const accel = (rq.speed - prevSpeed) / dt;
      const targetPitch = THREE.MathUtils.clamp(-accel * 0.007, -0.044, 0.044);
      rq.pitch = THREE.MathUtils.damp(rq.pitch, targetPitch, 7.0, dt);

      const onCurbZone = rq.z > 0.6 && rq.z < 23.4 && !(rq.z > 13.7 && rq.z < 16.3);
      const curbBlend = onCurbZone ? THREE.MathUtils.clamp((29.55 - rq.x) / 0.85, 0, 1) : 0;
      const latAccel = rq.speed * yawRate;
      const steerLean = rq.state === 'stopped' ? 0 : THREE.MathUtils.clamp(-latAccel * 0.011, -0.062, 0.062);
      const targetRoll = -0.072 * curbBlend + steerLean;
      rq.roll = THREE.MathUtils.damp(prevRoll, targetRoll, 6.8, dt);

      const speedBumpHop = Math.max(0, 1 - Math.abs(rq.z - 9.8) / 0.75) * 0.032 * Math.min(1, rq.speed / 3.5);
      const idleJitter =
        rq.state === 'stopped' && rq.engineOn ? Math.sin(timeSec * 34 + rq.idlePhase) * 0.0018 : 0;
      const groundY = 0.014 + curbBlend * 0.032;
      rq.mesh.position.set(rq.x, groundY + speedBumpHop + idleJitter, rq.z);
      rq.mesh.rotation.y = rq.yaw;
      rq.mesh.rotation.x = rq.pitch;
      rq.mesh.rotation.z = rq.roll;
      // Visually steer front fork, front tire, fender, handlebar, driver torso & gently sway passengers!
      rq.frontForkSteer.rotation.y = rqSteerAngle[i];
      rq.handlebarSteer.rotation.y = rqSteerAngle[i] * 0.72;
      rq.driverMesh.rotation.y = rqSteerAngle[i] * 0.22;
      rq.driverMesh.rotation.z = -steerLean * 0.4;
      rq.paxGrp.rotation.z = -steerLean * 0.58;
      const wSpin = (rq.speed * dt) / 0.22;
      for (let wi = 0; wi < rq.wheelPivots.length; wi++) rq.wheelPivots[wi].rotation.x += wSpin;
    }

    // Opposite-side sandy shoulder Rakshas (driver only, tilted casually off-asphalt)
    rakshaOppNorthBuilt.group.position.y = 0.028 + Math.sin(timeSec * 29) * 0.0018;
    rakshaOppNorthBuilt.group.rotation.z = 0.05;
    rakshaOppNorthBuilt.frontForkSteer.rotation.y = -0.18;
    rakshaOppSouthBuilt.group.position.y = 0.018;
    rakshaOppSouthBuilt.group.rotation.z = 0.04;
    rakshaOppSouthBuilt.frontForkSteer.rotation.y = 0.14;

    // 2. North Street Westbound Raksha — real front-fork bicycle steering & passenger mix!
    const nBumpSlow = Math.abs(northRakState.x - 12.2) < 2.2 ? 3.8 : 99;
    const prevNSpeed = northRakState.speed;
    if (northRakPassTimer > 0) northRakPassTimer -= dt;
    let nTgtZ = -2.65;
    let nTgtSpeed = Math.min(northRakState.cruiseSpeed, nBumpSlow);
    if (northRakState.state === 'cruising') {
      if (
        !northRakState.stoppedThisPass &&
        !northRakState.hasPassengers &&
        northRakState.x <= northRakState.targetStopX + 6.5 &&
        northRakState.x > northRakState.targetStopX + 0.4
      ) {
        northRakState.state = 'pulling_off';
      }
    } else if (northRakState.state === 'pulling_off') {
      const distLeft = northRakState.x - northRakState.targetStopX;
      nTgtZ = northRakState.targetStopZ;
      nTgtSpeed = Math.min(northRakState.cruiseSpeed * 0.78, Math.max(0.75, Math.sqrt(Math.max(0.1, distLeft) * 4.0)));
      if (distLeft <= 0.18) {
        northRakState.state = 'stopped';
        northRakState.speed = 0;
        northRakState.stoppedThisPass = true;
        northRakState.paxCount = 0;
        northRakState.hasPassengers = false;
        cruisingRakshaNorthBuilt.setPassengers(0);
        northRakState.stopTimer = 3.2 + qRand() * 5.2;
        northRakState.engineOn = qRand() < 0.6;
      }
    } else if (northRakState.state === 'stopped') {
      nTgtZ = northRakState.targetStopZ;
      nTgtSpeed = 0;
      northRakState.stopTimer -= dt;
      if (northRakState.stopTimer <= 0) {
        northRakState.engineOn = true;
        northRakState.state = 'pulling_in';
      }
    } else {
      nTgtZ = -2.65;
      if (Math.abs(northRakState.z + 2.65) < 0.18 && Math.abs(wrapAngle(northRakState.yaw + Math.PI / 2)) < 0.16) {
        northRakState.state = 'cruising';
      }
    }
    // Slip around any North-street car blocking directly ahead with a real steering curve
    let nDesiredPassZ = northRakPassTimer > 0 ? northRakPassZ : 0;
    for (let c = 0; c < carAgents.length; c++) {
      const car = carAgents[c];
      const zDiff = Math.abs(car.z - northRakState.z);
      const cGap = northRakState.x - car.x; // westbound (-X)
      if (zDiff < 1.5 && cGap > -0.2 && cGap < 7.8) {
        if (car.z > -2.3) {
          nDesiredPassZ = -0.78;
          northRakPassTimer = 1.0;
          nTgtSpeed = Math.min(nTgtSpeed, Math.max(2.8, northRakState.cruiseSpeed * 0.9));
        } else {
          nTgtSpeed = cGap < 3.4 ? 0 : Math.min(nTgtSpeed, Math.max(0.7, car.speed * 0.88));
        }
      }
    }
    northRakPassZ = THREE.MathUtils.damp(northRakPassZ, nDesiredPassZ, 4.5, dt);
    if (northRakState.state === 'cruising') nTgtZ = -2.65 + northRakPassZ;
    northRakState.speed = THREE.MathUtils.damp(
      northRakState.speed,
      nTgtSpeed,
      nTgtSpeed < northRakState.speed ? 4.8 : 3.2,
      dt
    );
    let nYawRate = 0;
    if (northRakState.state !== 'stopped') {
      const lookDist = THREE.MathUtils.clamp(2.0 + northRakState.speed * 0.28, 2.0, 4.0);
      const desiredNSteer = computePursuitSteer(
        northRakState.x,
        northRakState.z,
        northRakState.yaw,
        northRakState.x - lookDist,
        nTgtZ,
        RQ_WHEELBASE,
        RQ_MAX_STEER
      );
      northRakState.steerAngle = THREE.MathUtils.damp(northRakState.steerAngle, desiredNSteer, 8.2, dt);
      nYawRate = (northRakState.speed / RQ_WHEELBASE) * Math.tan(northRakState.steerAngle);
      northRakState.yaw = dampAngle(
        northRakState.yaw,
        wrapAngle(northRakState.yaw + nYawRate * dt),
        18.0,
        dt
      );
      northRakState.vx = Math.sin(northRakState.yaw) * northRakState.speed;
      northRakState.vz = Math.cos(northRakState.yaw) * northRakState.speed;
      northRakState.x += northRakState.vx * dt;
      northRakState.z += northRakState.vz * dt;
    } else {
      northRakState.steerAngle = THREE.MathUtils.damp(northRakState.steerAngle, -0.14, 3.6, dt);
    }
    if (northRakState.x < -22.0) {
      northRakState.x = 43.0 + qRand() * 9.0;
      northRakState.z = -2.65;
      northRakState.yaw = -Math.PI / 2;
      northRakState.steerAngle = 0;
      northRakState.cruiseSpeed = 8.2 + qRand() * 2.4;
      const nextNPax = pickMovingRakshaPax();
      northRakState.paxCount = nextNPax;
      northRakState.hasPassengers = nextNPax > 0;
      cruisingRakshaNorthBuilt.setPassengers(nextNPax);
      northRakState.stoppedThisPass = northRakState.hasPassengers || qRand() >= 0.55;
      northRakState.targetStopX = qRand() < 0.65 ? 9.8 + qRand() * 4.4 : 18.0 + qRand() * 5.8;
      northRakState.targetStopZ = -3.46 - qRand() * 0.16;
      northRakPassZ = 0;
      northRakPassTimer = 0;
      northRakState.state = 'cruising';
    }
    northRakState.pitch = THREE.MathUtils.damp(
      northRakState.pitch,
      THREE.MathUtils.clamp(-((northRakState.speed - prevNSpeed) / dt) * 0.011, -0.044, 0.044),
      6.4,
      dt
    );
    const nTargetRoll =
      northRakState.state === 'stopped' ? 0 : THREE.MathUtils.clamp(-northRakState.speed * nYawRate * 0.011, -0.055, 0.055);
    northRakState.roll = THREE.MathUtils.damp(northRakState.roll, nTargetRoll, 6.4, dt);
    const nBumpHop = Math.max(0, 1 - Math.abs(northRakState.x - 12.2) / 0.7) * 0.03 * Math.min(1, northRakState.speed / 2);
    cruisingRakshaNorth.position.set(
      northRakState.x,
      0.02 + nBumpHop + (northRakState.state === 'stopped' && northRakState.engineOn ? Math.sin(timeSec * 31) * 0.002 : 0),
      northRakState.z
    );
    cruisingRakshaNorth.rotation.y = northRakState.yaw;
    cruisingRakshaNorth.rotation.x = northRakState.pitch;
    cruisingRakshaNorth.rotation.z = northRakState.roll;
    cruisingRakshaNorthBuilt.frontForkSteer.rotation.y = northRakState.steerAngle;
    cruisingRakshaNorthBuilt.handlebarSteer.rotation.y = northRakState.steerAngle * 0.72;
    cruisingRakshaNorthBuilt.driverMesh.rotation.y = northRakState.steerAngle * 0.22;
    cruisingRakshaNorthBuilt.paxGrp.rotation.z = -northRakState.roll * 0.58;
    const nwSpin = (northRakState.speed * dt) / 0.22;
    for (let wi = 0; wi < cruisingRakshaNorthBuilt.wheelPivots.length; wi++) {
      cruisingRakshaNorthBuilt.wheelPivots[wi].rotation.x += nwSpin;
    }

    // 3. Brisk, Flexible Cars — TRUE Ackermann/Bicycle Steering, Real Overtaking Curves & Reverse-Wiggle Escape!
    for (let i = 0; i < carAgents.length; i++) {
      const c = carAgents[i];
      const prevCSpeed = c.speed;
      if (carReverseCd[i] > 0) carReverseCd[i] -= dt;
      if (carOvertakeTimer[i] > 0) carOvertakeTimer[i] -= dt;

      let minGap = 999;
      let aheadSpeed = c.cruiseSpeed;
      let aheadLatOffset = 0;
      let aheadHalfW = 0.9;
      let aheadHalfL = 2.2;
      let aheadIdx = -1;
      let aheadIsCross = false;
      let aheadMovingFast = false;

      // Scan ahead: same-direction vehicles + genuine cross-traffic entering our path
      for (let j = 0; j < carAgents.length; j++) {
        if (i === j) continue;
        const o = carAgents[j];
        if (c.axis === o.axis && c.dir === o.dir) {
          const gap = c.axis === 'z' ? (o.z - c.z) * c.dir : (o.x - c.x) * c.dir;
          const lat = c.axis === 'z' ? Math.abs(o.x - c.x) : Math.abs(o.z - c.z);
          if (gap > 0 && gap < minGap && lat < c.halfW + o.halfW + 0.16) {
            minGap = gap;
            aheadSpeed = o.speed;
            aheadLatOffset = c.axis === 'z' ? o.x - c.laneCoord : o.z - c.laneCoord;
            aheadHalfW = o.halfW;
            aheadHalfL = o.halfL;
            aheadIdx = j;
            aheadIsCross = false;
          }
        } else if (c.axis === o.axis && c.dir !== o.dir) {
          // Head-on check when overtaking or drifting close to opposing traffic
          const gap = c.axis === 'z' ? (o.z - c.z) * c.dir : (o.x - c.x) * c.dir;
          const lat = c.axis === 'z' ? Math.abs(o.x - c.x) : Math.abs(o.z - c.z);
          if (gap > 0 && gap < Math.min(minGap, 12.5) && lat < c.halfW + o.halfW + 0.16) {
            minGap = gap;
            aheadSpeed = 0;
            aheadLatOffset = c.axis === 'z' ? o.x - c.laneCoord : o.z - c.laneCoord;
            aheadHalfW = o.halfW;
            aheadHalfL = o.halfL;
            aheadIdx = -1;
            aheadIsCross = false;
          }
        } else if (c.axis !== o.axis) {
          const along = c.axis === 'z' ? (o.z - c.z) * c.dir : (o.x - c.x) * c.dir;
          const lat = c.axis === 'z' ? Math.abs(o.x - c.x) : Math.abs(o.z - c.z);
          if (along > 0.25 && along < 6.6 && lat < c.halfW + o.halfL + 0.36) {
            if (along < minGap) {
              minGap = along;
              aheadSpeed = 0;
              aheadIdx = -1;
              aheadIsCross = true;
              aheadMovingFast = o.speed > 4.2 && along > 3.2;
            }
          }
        }
      }

      // East cars yield lightly only if a raksha genuinely encroaches into the car lane
      if (c.axis === 'z') {
        for (let r = 0; r < rakshaQueue.length; r++) {
          const rq = rakshaQueue[r];
          const gap = (rq.z - c.z) * c.dir;
          if (gap > 0 && gap < 6.0 && Math.abs(rq.x - c.x) < c.halfW + 0.62) {
            if (gap < minGap) {
              minGap = gap;
              aheadSpeed = rq.speed;
              aheadLatOffset = rq.x - c.laneCoord;
              aheadHalfW = 0.62;
              aheadHalfL = 1.22;
              aheadIdx = -1;
              aheadIsCross = false;
            }
          }
        }
        if (activeTransport && activeTransport.z > -18 && activeTransport.z < 36) {
          const tGap = (activeTransport.z - c.z) * c.dir;
          if (tGap > 0 && tGap < 7.5 && Math.abs(activeTransport.x - c.x) < c.halfW + activeTransport.halfW + 0.15) {
            if (tGap < minGap) {
              minGap = tGap;
              aheadSpeed = activeTransport.speed;
              aheadLatOffset = activeTransport.x - c.laneCoord;
              aheadHalfW = activeTransport.halfW;
              aheadHalfL = activeTransport.halfL;
              aheadIdx = -1;
              aheadIsCross = false;
            }
          }
        }
      }

      // Realistic speed-hump slowdown
      let cBumpCap = 99;
      if (c.axis === 'z') {
        const distToBump = (9.8 - c.z) * c.dir;
        if (distToBump > -0.9 && distToBump < 3.6) cBumpCap = 4.4;
      } else if (!c.dirtRoad) {
        const distToBump = (12.2 - c.x) * c.dir;
        if (distToBump > -0.9 && distToBump < 3.4) cBumpCap = 4.2;
      }

      const baseTarget = Math.min(
        c.cruiseSpeed * carDriverMult[i] * (0.94 + Math.sin(timeSec * 0.42 + c.phase) * 0.06),
        cBumpCap
      );
      let tgtSpeed = baseTarget;

      // Occasional realistic minor human mistakes (brief hesitation / mild lane drift)
      carHesitateCd[i] -= dt;
      if (carHesitateTimer[i] > 0) {
        carHesitateTimer[i] -= dt;
        tgtSpeed = Math.min(tgtSpeed, 1.1);
      } else if (carHesitateCd[i] <= 0 && c.speed > 2.5 && c.turnState !== 'turning') {
        carHesitateCd[i] = 14.0 + qRand() * 18.0;
        if (qRand() < 0.42) {
          carHesitateTimer[i] = 0.65 + qRand() * 0.95;
        } else {
          carMistakeTimer[i] = 0.8 + qRand() * 0.7;
          carMistakeBias[i] = (qRand() < 0.5 ? -1 : 1) * (c.dirtRoad ? 0.26 : 0.2);
        }
      }
      if (carMistakeTimer[i] > 0) {
        carMistakeTimer[i] -= dt;
      } else {
        carMistakeBias[i] = THREE.MathUtils.damp(carMistakeBias[i], 0, 3.0, dt);
      }

      // Logical Physical-Vehicle-Driven Bottlenecks
      let isPinchHolder = false;
      if (jamActive) {
        if (eastJamScenario === 'hiace_boarding_choke' && i === pinchVehicleIdx && c.axis === 'z' && c.z > 9.5 && c.z < 18.0) {
          isPinchHolder = true;
        } else if (eastJamScenario === 'ne_junction_box') {
          if (i === pinchVehicleIdx && c.axis === 'z' && c.z > -3.0 && c.z < 3.0) {
            isPinchHolder = true;
          }
          if (i === pinchNorthIdx && c.axis === 'x' && c.z < 1.5 && c.x > 28.0 && c.x < 35.0) {
            isPinchHolder = true;
          }
        } else if (eastJamScenario === 'se_turn_gridlock') {
          if (i === pinchVehicleIdx && c.axis === 'z' && c.z > 21.0 && c.z < 27.0) {
            isPinchHolder = true;
          }
        } else if (eastJamScenario === 'two_way_bottleneck' && i === pinchVehicleIdx && c.axis === 'z' && c.z > 6.0 && c.z < 20.0) {
          tgtSpeed = Math.min(tgtSpeed, 1.85 + Math.max(0, Math.sin(timeSec * 1.4 + c.phase)) * 0.65);
        }
      }
      if (isPinchHolder) {
        tgtSpeed = jamSpillover ? Math.max(0, Math.sin(timeSec * 1.9 + c.phase) * 0.65) : 0.0;
      }

      if (c.pauseTimer > 0) {
        c.pauseTimer -= dt;
        tgtSpeed = 0;
      } else if (!jamActive) {
        const curPos = c.axis === 'z' ? c.z : c.x;
        if (!c.pausedThisPass && Math.abs(curPos - c.pauseAtCoord) < 0.85) {
          c.pauseTimer = 0.9 + qRand() * 1.2;
          c.pausedThisPass = true;
          tgtSpeed = 0;
        }
      }

      // Check lane clearance helper for real overtaking state machine
      const checkSideClear = (candOffset: number): boolean => {
        if (c.axis === 'z') {
          const targetX = c.laneCoord + candOffset;
          if (targetX < 30.48 || targetX > 33.12) return false;
          for (let j = 0; j < carAgents.length; j++) {
            if (j === i) continue;
            const o = carAgents[j];
            if (Math.abs(o.z - c.z) < o.halfL + c.halfL + 2.4) {
              if (Math.abs(o.x - targetX) < o.halfW + c.halfW + 0.22) return false;
            }
          }
          if (candOffset < -0.5) {
            for (let r = 0; r < rakshaQueue.length; r++) {
              const rq = rakshaQueue[r];
              const zWinAhead = rq.state === 'stopped' ? c.halfL + 1.6 : c.halfL + 6.2;
              const zWinBehind = rq.state === 'stopped' ? c.halfL + 1.4 : c.halfL + 2.8;
              if (rq.z < c.z + zWinBehind && rq.z > c.z - zWinAhead && Math.abs(rq.x - targetX) < c.halfW + 0.72) {
                return false;
              }
            }
          }
          return true;
        }
        const targetZ = c.laneCoord + candOffset;
        for (let j = 0; j < carAgents.length; j++) {
          if (j === i) continue;
          const o = carAgents[j];
          const xNeed = o.dir !== c.dir ? o.halfL + c.halfL + 10.5 : o.halfL + c.halfL + 4.2;
          if (Math.abs(o.x - c.x) < xNeed && Math.abs(o.z - targetZ) < o.halfW + c.halfW + 0.14) {
            return false;
          }
        }
        if (!c.dirtRoad && Math.abs(northRakState.x - c.x) < 9.5 && Math.abs(northRakState.z - targetZ) < c.halfW + 0.78) {
          return false;
        }
        return true;
      };

      // Check rear clearance before executing a reverse-and-steer wiggle
      const isRearClear = (): boolean => {
        for (let j = 0; j < carAgents.length; j++) {
          if (j === i) continue;
          const o = carAgents[j];
          if (o.axis !== c.axis || o.dir !== c.dir) continue;
          const rearGap = c.axis === 'z' ? (c.z - o.z) * c.dir : (c.x - o.x) * c.dir;
          const lat = c.axis === 'z' ? Math.abs(o.x - c.x) : Math.abs(o.z - c.z);
          if (rearGap > 0 && rearGap < c.halfL + o.halfL + 1.9 && lat < c.halfW + o.halfW + 0.25) {
            return false;
          }
        }
        return true;
      };

      // Bumper-to-bumper following distance
      const safeStopGap = c.halfL + aheadHalfL + 0.62;
      const blockedBySlow =
        !isPinchHolder &&
        c.pauseTimer <= 0 &&
        !aheadIsCross &&
        minGap < safeStopGap + 7.2 &&
        aheadSpeed < baseTarget * 0.85;

      // EXPLICIT REAL OVERTAKING STATE MACHINE (pulling_out -> passing -> merging_back)
      let desiredLatOff = carLaneBias[i] + carMistakeBias[i];
      let peekIntent = 0;
      const curLatOff = c.axis === 'z' ? c.x - c.laneCoord : c.z - c.laneCoord;

      if (c.turnState === 'turning' || isPinchHolder || c.pauseTimer > 0) {
        if (carOvertakeState[i] !== 'lane' && c.turnState === 'turning') {
          carOvertakeState[i] = 'lane';
          carOvertakeOffset[i] = 0;
          carOvertakeTargetIdx[i] = -1;
        }
      } else if (carOvertakeState[i] === 'lane') {
        if (blockedBySlow) {
          carStuckTimer[i] += dt * (1.0 + carBoldness[i] * 0.95);
        } else {
          carStuckTimer[i] = Math.max(0, carStuckTimer[i] - dt * 0.9);
        }
        if (carStuckTimer[i] > 0.28 && blockedBySlow) {
          const cands =
            c.axis === 'z'
              ? [-2.02, 0.5]
              : c.dirtRoad
                ? [c.dir === 1 ? -1.16 : 1.16]
                : [-1.92];
          let chosen: number | null = null;
          for (let ci = 0; ci < cands.length; ci++) {
            if (checkSideClear(cands[ci])) {
              chosen = cands[ci];
              break;
            }
          }
          if (chosen !== null) {
            carOvertakeState[i] = 'pulling_out';
            carOvertakeOffset[i] = chosen;
            carOvertakeTargetIdx[i] = aheadIdx;
            carOvertakeTimer[i] = 4.2;
            // If boxed in WAY too close to turn out cleanly without clipping, execute a real reverse-and-steer wiggle!
            if (
              minGap < c.halfL + aheadHalfL + 0.85 &&
              c.speed < 1.2 &&
              carReverseCd[i] <= 0 &&
              isRearClear()
            ) {
              const pDx = c.axis === 'z' ? chosen : 0;
              const pDz = c.axis === 'z' ? 0 : chosen;
              const wantSign = Math.sign(Math.cos(c.yaw) * pDx - Math.sin(c.yaw) * pDz) || 1;
              carReverseTimer[i] = 0.58;
              carReverseSteer[i] = -wantSign * c.maxSteer * 0.88; // crank front wheels OPPOSITE while backing up!
              carReverseCd[i] = 6.5;
            }
          } else {
            // Both sides busy right now -> visibly angle front wheels toward the open gap to show intent!
            peekIntent = c.axis === 'z' ? 0.18 : c.dir === 1 ? 0.14 : -0.14;
          }
        }
      } else if (carOvertakeState[i] === 'pulling_out') {
        desiredLatOff = carOvertakeOffset[i];
        tgtSpeed = Math.min(baseTarget * 1.2, cBumpCap);
        // Abort cleanly if passing lane suddenly gets closed or maneuver times out
        if (
          carOvertakeTimer[i] <= 0 ||
          (Math.abs(curLatOff - carOvertakeOffset[i]) > 0.72 && !checkSideClear(carOvertakeOffset[i]))
        ) {
          carOvertakeState[i] = 'merging_back';
          carOvertakeOffset[i] = 0;
          carOvertakeTargetIdx[i] = -1;
        } else if (Math.abs(curLatOff - carOvertakeOffset[i]) < 0.34) {
          carOvertakeState[i] = 'passing';
          carOvertakeTimer[i] = 3.2;
        }
      } else if (carOvertakeState[i] === 'passing') {
        desiredLatOff = carOvertakeOffset[i];
        tgtSpeed = Math.min(baseTarget * 1.24, cBumpCap);
        let clearedBlocker = carOvertakeTimer[i] <= 0;
        const tid = carOvertakeTargetIdx[i];
        if (tid >= 0 && tid < carAgents.length) {
          const b = carAgents[tid];
          const passedDist = c.axis === 'z' ? (c.z - b.z) * c.dir : (c.x - b.x) * c.dir;
          if (passedDist > c.halfL + b.halfL + 1.45) clearedBlocker = true;
        } else if (minGap > safeStopGap + 5.0) {
          clearedBlocker = true;
        }
        if (clearedBlocker) {
          carOvertakeState[i] = 'merging_back';
          carOvertakeOffset[i] = 0;
          carOvertakeTargetIdx[i] = -1;
        }
      } else {
        // merging_back: smoothly steer back into lane center
        desiredLatOff = carLaneBias[i];
        if (Math.abs(curLatOff - desiredLatOff) < 0.24) {
          carOvertakeState[i] = 'lane';
          carStuckTimer[i] = 0;
        }
      }

      // If genuinely laterally clear of the blocker during an overtake, release trailing brake!
      const isOvertaking = carOvertakeState[i] === 'pulling_out' || carOvertakeState[i] === 'passing';
      if (isOvertaking && !aheadIsCross && Math.abs(curLatOff - aheadLatOffset) > c.halfW + aheadHalfW + 0.04) {
        minGap = Math.max(minGap, safeStopGap + 3.2);
      }

      if (minGap < safeStopGap) {
        // While pulling out into an open lane, creep gently with wheels cranked instead of freezing stiff!
        if (isOvertaking && checkSideClear(carOvertakeOffset[i]) && minGap > c.halfL + aheadHalfL + 0.28) {
          tgtSpeed = Math.min(tgtSpeed, 1.85);
        } else {
          tgtSpeed = aheadIsCross && aheadMovingFast ? Math.min(tgtSpeed, 2.2) : 0;
        }
      } else if (minGap < safeStopGap + 3.8) {
        tgtSpeed = Math.min(tgtSpeed, Math.max(0.65, aheadSpeed * (carBoldness[i] > 0.72 ? 1.02 : 0.94)));
      }

      // Anti-deadlock tracker at junctions + hard global anti-gridlock watchdog
      const nearJunction =
        (c.axis === 'z' && (Math.abs(c.z + 1.5) < 4.5 || Math.abs(c.z - 25.2) < 4.5)) ||
        (c.axis === 'x' && Math.abs(c.x - 32.0) < 5.0);
      if (Math.abs(c.speed) < 0.25 && !isPinchHolder && c.pauseTimer <= 0 && carReverseTimer[i] <= 0) {
        carWaitTimer[i] += dt;
        if (nearJunction && carWaitTimer[i] > 2.4 + (i % 3) * 0.35 && minGap > c.halfL + 1.2) {
          tgtSpeed = Math.max(tgtSpeed, 4.0);
        }
      } else {
        carWaitTimer[i] = Math.max(0, carWaitTimer[i] - dt * 1.8);
      }

      // Hard watchdog guarantees NO vehicle EVER stays deadlocked anywhere near 1 minute!
      if (Math.abs(c.speed) < 0.45) {
        carDeadlockTimer[i] += dt;
        if (carDeadlockTimer[i] > 10.0 && aheadIsCross) {
          // Stop stalling for perpendicular hesitation after 10s — creep cleanly through
          tgtSpeed = Math.max(tgtSpeed, 2.2);
        }
        if (carDeadlockTimer[i] > 18.0) {
          // Force-release any lingering pinch/pause/deadlock so traffic ALWAYS keeps flowing
          c.pauseTimer = 0;
          carWakeDelay[i] = 0;
          if (i === pinchVehicleIdx) pinchVehicleIdx = -1;
          if (i === pinchNorthIdx) pinchNorthIdx = -1;
          if (eastJamPhase !== 'free') {
            eastJamPhase = 'clearing';
            eastJamTimer = Math.min(eastJamTimer, 2.0);
          }
          if (c.turnState === 'turning') {
            carOvertakeState[i] = 'lane';
          }
          tgtSpeed = Math.max(tgtSpeed, 2.8);
          desiredLatOff = c.axis === 'z' ? Math.max(-1.6, Math.min(0.45, -0.55)) : desiredLatOff;
        }
      } else {
        carDeadlockTimer[i] = Math.max(0, carDeadlockTimer[i] - dt * 2.5);
      }

      // Crisp human reaction delay when waking up from a dead stop
      if (carReverseTimer[i] <= 0) {
        if (Math.abs(c.speed) < 0.18 && tgtSpeed <= 0.1) {
          if (carWakeDelay[i] <= 0.01) carWakeDelay[i] = 0.12 + (1 - carBoldness[i]) * 0.3;
        } else if (tgtSpeed > 0.3 && carWakeDelay[i] > 0) {
          carWakeDelay[i] -= dt;
          tgtSpeed = 0;
        }
      }

      if (c.dirtRoad && tgtSpeed > 0.2) {
        tgtSpeed *= 0.89 + Math.sin(timeSec * 0.78 + c.phase) * 0.09;
      }

      // Active reverse-and-steer wiggle overrides forward speed briefly
      const isReversing = carReverseTimer[i] > 0;
      if (isReversing) {
        carReverseTimer[i] -= dt;
        tgtSpeed = -1.65;
      }

      const lateBrake = !isReversing && tgtSpeed < c.speed - 2.6 && minGap < safeStopGap + 1.8 && carBoldness[i] > 0.65;
      const cRate = isReversing ? 5.8 : tgtSpeed < c.speed ? (lateBrake ? 6.4 : 4.9) : 2.7 * carDriverMult[i];
      c.speed = THREE.MathUtils.damp(c.speed, tgtSpeed, cRate, dt);

      carPassLat[i] = desiredLatOff;
      carPeekYaw[i] = THREE.MathUtils.damp(carPeekYaw[i], peekIntent, 4.0, dt);

      let yawRate = 0;
      // SE corner turn driven by REAL Pure-Pursuit front-wheel steering along smooth arc waypoints!
      if (c.turnSE && c.turnState === 'turning') {
        const theta = c.turnTheta ?? 0;
        const turnR = carTurnR[i];
        const arcCenterX = 32.55 - turnR;
        const arcCenterZ = 26.82 - turnR;
        const turnSpeed = minGap < safeStopGap ? 0.0 : 4.5 + carBoldness[i] * 1.3;
        c.speed = THREE.MathUtils.damp(c.speed, turnSpeed, 5.0, dt);

        // Advance lookahead arc angle smoothly along the corner
        const lookTheta = Math.min(Math.PI / 2, theta + 0.62);
        const lx = arcCenterX + turnR * Math.sin(lookTheta);
        const lz = lookTheta >= Math.PI / 2 - 0.01 ? arcCenterZ - 2.2 : arcCenterZ + turnR * Math.cos(lookTheta);
        const desiredSteer = computePursuitSteer(c.x, c.z, c.yaw, lx, lz, c.wheelbase, c.maxSteer);
        c.steerAngle = THREE.MathUtils.damp(c.steerAngle, desiredSteer, 7.6, dt);

        yawRate = (c.speed / c.wheelbase) * Math.tan(c.steerAngle);
        c.yaw = wrapAngle(c.yaw + yawRate * dt);
        c.x += Math.sin(c.yaw) * c.speed * dt;
        c.z += Math.cos(c.yaw) * c.speed * dt;

        // Track progress theta from closest position on arc
        const estTheta = Math.atan2(Math.max(0, c.x - arcCenterX), Math.max(0, c.z - arcCenterZ));
        c.turnTheta = Math.max(theta, Math.min(Math.PI / 2, estTheta));
        if (c.z <= arcCenterZ + 0.25 || c.turnTheta >= Math.PI / 2 - 0.06) {
          c.axis = 'z';
          c.dir = -1;
          c.laneCoord = 32.55;
          c.turnState = 'done';
          c.dirtRoad = false;
        }
      } else if (c.axis === 'z') {
        const pullRightOff = c.pauseTimer > 0 || isPinchHolder ? 0.34 : 0;
        const naturalWeave =
          carOvertakeState[i] === 'lane'
            ? desiredLatOff + Math.sin(timeSec * 0.42 + c.phase) * 0.09 + pullRightOff
            : desiredLatOff;
        const targetX = Math.min(33.08, Math.max(30.48, c.laneCoord + naturalWeave));
        const lookAheadDist =
          isOvertaking || carOvertakeState[i] === 'merging_back'
            ? THREE.MathUtils.clamp(2.5 + Math.abs(c.speed) * 0.34, 2.7, 5.4)
            : THREE.MathUtils.clamp(3.3 + Math.abs(c.speed) * 0.44, 3.4, 6.8);
        const lookZ = c.z + c.dir * lookAheadDist;

        let desiredSteer = isReversing
          ? carReverseSteer[i]
          : computePursuitSteer(c.x, c.z, c.yaw, targetX, lookZ, c.wheelbase, c.maxSteer);
        // When stopped and waiting to squeeze out, visibly angle front tires toward the open gap!
        if (!isReversing && Math.abs(c.speed) < 0.35 && Math.abs(carPeekYaw[i]) > 0.04) {
          desiredSteer = THREE.MathUtils.clamp(carPeekYaw[i] * 1.9, -0.36, 0.36);
        }
        c.steerAngle = THREE.MathUtils.damp(c.steerAngle, desiredSteer, 7.2, dt);

        yawRate = (c.speed / c.wheelbase) * Math.tan(c.steerAngle);
        c.yaw = wrapAngle(c.yaw + yawRate * dt);
        c.x += Math.sin(c.yaw) * c.speed * dt;
        c.z += Math.cos(c.yaw) * c.speed * dt;

        // Soft asphalt shoulder nudge (turns heading back in instead of instant X snap)
        if (c.x < 30.42) {
          c.x = 30.42;
          if (Math.sin(c.yaw) < 0) c.steerAngle = Math.min(c.steerAngle, -0.2);
        } else if (c.x > 33.12) {
          c.x = 33.12;
          if (Math.sin(c.yaw) > 0) c.steerAngle = Math.max(c.steerAngle, 0.2);
        }

        if (c.dir === -1 && c.z < c.minBound) {
          carPassLat[i] = 0;
          carOvertakeState[i] = 'lane';
          carOvertakeOffset[i] = 0;
          carOvertakeTargetIdx[i] = -1;
          carReverseTimer[i] = 0;
          carStuckTimer[i] = 0;
          carWaitTimer[i] = 0;
          carPassDir[i] = qRand() < 0.5 ? 1 : -1;
          if (c.turnSE) {
            let spawnX = -20.0 - qRand() * 4.0;
            let tries = 0;
            while (tries < 10) {
              let hit = false;
              for (let j = 0; j < carAgents.length; j++) {
                if (j === i || carAgents[j].axis !== 'x' || Math.abs(carAgents[j].laneCoord - 26.82) > 1.2) continue;
                if (Math.abs(carAgents[j].x - spawnX) < 10.5) {
                  hit = true;
                  break;
                }
              }
              if (!hit) break;
              spawnX -= 10.8;
              tries++;
            }
            c.axis = 'x';
            c.dir = 1;
            c.laneCoord = 26.82;
            c.x = spawnX;
            c.z = 26.82;
            c.yaw = Math.PI / 2;
            c.steerAngle = 0;
            c.dirtRoad = true;
            c.turnState = 'approach';
            c.turnTheta = 0;
            carTurnR[i] = 2.65 + qRand() * 0.8;
            c.cruiseSpeed = 6.8 + qRand() * 1.4;
            c.pausedThisPass = qRand() < 0.65;
            c.pauseAtCoord = 10.0 + qRand() * 10.0;
          } else {
            let spawnZ = c.maxBound + qRand() * 6.5;
            let tries = 0;
            while (tries < 12) {
              let hit = false;
              for (let j = 0; j < carAgents.length; j++) {
                if (j === i || carAgents[j].axis !== 'z') continue;
                if (Math.abs(carAgents[j].z - spawnZ) < 8.5) {
                  hit = true;
                  break;
                }
              }
              if (!hit) break;
              spawnZ += 9.0;
              tries++;
            }
            c.z = spawnZ;
            c.x = c.laneCoord + carLaneBias[i];
            c.yaw = Math.PI;
            c.steerAngle = 0;
            c.cruiseSpeed = (c.halfL > 2.25 ? 9.0 : 9.8) + qRand() * 1.8;
            c.pausedThisPass = qRand() < 0.62;
            c.pauseAtCoord = 4.0 + qRand() * 24.0;
          }
        }
      } else {
        const baseWeave = c.dirtRoad ? Math.sin(c.x * 0.28 + c.phase) * 0.07 : Math.sin(timeSec * 0.34 + c.phase) * 0.06;
        const laneOff =
          carOvertakeState[i] === 'lane' ? desiredLatOff + baseWeave : desiredLatOff;
        const targetZ = c.laneCoord + laneOff;
        const lookAheadDist =
          isOvertaking || carOvertakeState[i] === 'merging_back'
            ? THREE.MathUtils.clamp(2.5 + Math.abs(c.speed) * 0.34, 2.7, 5.4)
            : THREE.MathUtils.clamp(3.3 + Math.abs(c.speed) * 0.44, 3.4, 6.8);
        const lookX = c.x + c.dir * lookAheadDist;

        let desiredSteer = isReversing
          ? carReverseSteer[i]
          : computePursuitSteer(c.x, c.z, c.yaw, lookX, targetZ, c.wheelbase, c.maxSteer);
        if (!isReversing && Math.abs(c.speed) < 0.35 && Math.abs(carPeekYaw[i]) > 0.04) {
          desiredSteer = THREE.MathUtils.clamp(carPeekYaw[i] * 1.8, -0.34, 0.34);
        }
        c.steerAngle = THREE.MathUtils.damp(c.steerAngle, desiredSteer, 7.2, dt);

        yawRate = (c.speed / c.wheelbase) * Math.tan(c.steerAngle);
        c.yaw = wrapAngle(c.yaw + yawRate * dt);
        c.x += Math.sin(c.yaw) * c.speed * dt;
        c.z += Math.cos(c.yaw) * c.speed * dt;

        // Initiate tangent SE corner turn smoothly
        const turnStartX = 32.55 - carTurnR[i];
        if (c.turnSE && c.turnState === 'approach' && c.x >= turnStartX - 0.3 && c.x <= turnStartX + 1.4) {
          const gapNeed = carBoldness[i] > 0.68 ? 2.4 : 3.2;
          let blocked = false;
          for (let j = 0; j < carAgents.length; j++) {
            if (j === i) continue;
            const o = carAgents[j];
            if (o.axis === 'z' && Math.abs(o.x - 32.55) < 1.5 && o.z > 22.8 - gapNeed && o.z < 27.6 + gapNeed) {
              blocked = true;
              break;
            }
          }
          if (!blocked || carWaitTimer[i] > 2.8) {
            c.turnState = 'turning';
            c.turnTheta = 0;
            carWaitTimer[i] = 0;
          } else {
            c.speed = THREE.MathUtils.damp(c.speed, 0, 7.2, dt);
            c.steerAngle = THREE.MathUtils.damp(c.steerAngle, 0.24, 5.0, dt);
            carWaitTimer[i] += dt;
          }
        }
        if ((c.dir === 1 && c.x > c.maxBound) || (c.dir === -1 && c.x < c.minBound)) {
          carPassLat[i] = 0;
          carOvertakeState[i] = 'lane';
          carOvertakeOffset[i] = 0;
          carOvertakeTargetIdx[i] = -1;
          carReverseTimer[i] = 0;
          carStuckTimer[i] = 0;
          carWaitTimer[i] = 0;
          let spawnX = c.dir === 1 ? c.minBound - qRand() * 5.0 : c.maxBound + qRand() * 5.0;
          let tries = 0;
          while (tries < 10) {
            let hit = false;
            for (let j = 0; j < carAgents.length; j++) {
              if (j === i || carAgents[j].axis !== 'x' || Math.abs(carAgents[j].laneCoord - c.laneCoord) > 1.2) continue;
              if (Math.abs(carAgents[j].x - spawnX) < 9.0) {
                hit = true;
                break;
              }
            }
            if (!hit) break;
            spawnX += c.dir === 1 ? -9.2 : 9.2;
            tries++;
          }
          c.x = spawnX;
          c.z = c.laneCoord + carLaneBias[i];
          c.yaw = c.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
          c.steerAngle = 0;
          c.cruiseSpeed = (c.dirtRoad ? 6.8 : 8.8) + qRand() * 1.8;
          c.pausedThisPass = qRand() < 0.68;
          c.pauseAtCoord = 4.0 + qRand() * 20.0;
        }
      }

      const cAccel = (c.speed - prevCSpeed) / dt;
      c.pitch = THREE.MathUtils.damp(c.pitch, THREE.MathUtils.clamp(-cAccel * 0.0085, -0.042, 0.042), 5.6, dt);
      const carBumpHop =
        c.axis === 'z'
          ? Math.max(0, 1 - Math.abs(c.z - 9.8) / 0.95) * 0.034 * Math.min(1, Math.abs(c.speed) / 3.0)
          : !c.dirtRoad
            ? Math.max(0, 1 - Math.abs(c.x - 12.2) / 0.85) * 0.03 * Math.min(1, Math.abs(c.speed) / 3.0)
            : 0;
      const bounceY =
        carBumpHop +
        (c.dirtRoad && Math.abs(c.speed) > 0.2
          ? Math.max(0, Math.sin(c.x * 1.8 + c.phase) * 0.019 + Math.sin(c.x * 4.1 + c.phase) * 0.007)
          : 0);
      // Real body roll driven by physical lateral acceleration (v * yawRate)
      const cLatAccel = c.speed * yawRate;
      const targetRoll =
        (c.dirtRoad && Math.abs(c.speed) > 0.2 ? Math.cos(c.x * 1.35 + c.phase) * 0.022 : 0) +
        THREE.MathUtils.clamp(-cLatAccel * 0.012, -0.058, 0.058);
      c.roll = THREE.MathUtils.damp(c.roll, targetRoll, 6.0, dt);

      c.group.position.set(c.x, 0.02 + bounceY, c.z);
      c.group.rotation.y = c.yaw;
      c.group.rotation.x = c.pitch;
      c.group.rotation.z = c.roll;
      // Visually steer front wheels around Y (spinPivot child rolls cleanly on its steered axle!)
      for (let si = 0; si < c.frontSteerPivots.length; si++) {
        c.frontSteerPivots[si].rotation.y = c.steerAngle;
      }
      const wRot = (c.speed * dt) / c.wheelR;
      for (let wi = 0; wi < c.wheelPivots.length; wi++) c.wheelPivots[wi].rotation.x += wRot;
    }

    // 4. Realistic Glancing Contact & Non-Overlap Resolver (Angular Deflection + Steer-Away, Minimal Crab!)
    // Pass A: Raksha ↔ Raksha (with minor tap/rub jolt, yaw bounce & tiny dust puff!)
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < rakshaQueue.length; i++) {
        const a = rakshaQueue[i];
        for (let j = i + 1; j < rakshaQueue.length; j++) {
          const b = rakshaQueue[j];
          const minX = 1.24;
          const minZ = 2.4;
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          if (Math.abs(dx) < minX && Math.abs(dz) < minZ) {
            const aFixed = a.state === 'stopped';
            const bFixed = b.state === 'stopped';
            if (Math.abs(dz) > 0.55 || (!aFixed && !bFixed)) {
              const trailerIdx = a.z <= b.z ? i : j;
              const trailer = a.z <= b.z ? a : b;
              const leader = a.z <= b.z ? b : a;
              if (trailer.state !== 'stopped') {
                trailer.z = leader.z - minZ;
                if (iter === 0 && trailer.speed > 1.15 && rqBumpCd[trailerIdx] <= 0) {
                  trailer.pitch = -0.052;
                  trailer.roll = (trailerIdx % 2 === 0 ? 1 : -1) * 0.058;
                  trailer.yaw = wrapAngle(trailer.yaw + (dx >= 0 ? -0.055 : 0.055));
                  rqSteerAngle[trailerIdx] = dx >= 0 ? -0.28 : 0.28;
                  leader.pitch = 0.036;
                  rqHesitateTimer[trailerIdx] = 0.4 + qRand() * 0.35;
                  rqBumpCd[trailerIdx] = 6.0;
                  spawnDustPuff((a.x + b.x) * 0.5, (a.z + b.z) * 0.5, (qRand() - 0.5) * 0.8, (qRand() - 0.5) * 0.8, 0.62, 0.36, 1.0);
                }
                trailer.speed = Math.min(trailer.speed, Math.max(0.4, leader.speed * 0.84));
                trailer.mesh.position.z = trailer.z;
              } else if (leader.state !== 'stopped') {
                leader.z = trailer.z + minZ;
                leader.mesh.position.z = leader.z;
              }
            } else {
              const moverIdx = aFixed ? j : i;
              const mover = aFixed ? b : a;
              const anchor = aFixed ? a : b;
              const pushRight = mover.x >= anchor.x ? 1 : -1;
              mover.x = Math.min(31.26, Math.max(29.22, anchor.x + pushRight * minX));
              if (iter === 0 && mover.speed > 0.8 && rqBumpCd[moverIdx] <= 0) {
                mover.roll = -pushRight * 0.052;
                mover.yaw = wrapAngle(mover.yaw + pushRight * 0.055);
                rqSteerAngle[moverIdx] = pushRight * 0.32; // visibly steer away to keep rolling free!
                rqBumpCd[moverIdx] = 5.0;
                spawnDustPuff((mover.x + anchor.x) * 0.5, (mover.z + anchor.z) * 0.5, pushRight * 0.4, 0, 0.48, 0.28, 0.85);
              }
              mover.speed = Math.min(mover.speed, Math.max(0.8, mover.speed * 0.86));
              mover.mesh.position.x = mover.x;
            }
          }
        }
      }
    }

    // Pass B: Raksha ↔ ALL CarAgents (tight rotated hull + steer-away glancing contact!)
    for (let i = 0; i < rakshaQueue.length; i++) {
      const rq = rakshaQueue[i];
      for (let c = 0; c < carAgents.length; c++) {
        const car = carAgents[c];
        const ca = Math.abs(Math.cos(car.yaw));
        const sa = Math.abs(Math.sin(car.yaw));
        const cEx = car.halfW * ca + car.halfL * sa;
        const cEz = car.halfW * sa + car.halfL * ca;
        const minX = 0.62 + cEx + 0.06;
        const minZ = 1.2 + cEz + 0.1;
        const dx = car.x - rq.x;
        const dz = car.z - rq.z;
        if (Math.abs(dx) < minX && Math.abs(dz) < minZ) {
          if (car.axis === 'z') {
            if (Math.abs(dz) < cEz + 0.6) {
              const overlap = minX - Math.abs(dx);
              const carPush = rq.state === 'stopped' ? overlap : overlap * 0.54;
              const rqPush = rq.state === 'stopped' ? 0 : overlap * 0.54;
              car.x = Math.min(33.16, car.x + carPush);
              car.group.position.x = car.x;
              if (rq.state !== 'stopped') {
                rq.x = Math.max(29.18, rq.x - rqPush);
                rq.mesh.position.x = rq.x;
                if (rqBumpCd[i] <= 0 && (rq.speed > 0.9 || Math.abs(car.speed) > 1.1)) {
                  rq.roll = 0.055;
                  rq.yaw = wrapAngle(rq.yaw - 0.06);
                  rqSteerAngle[i] = -0.34;
                  car.roll = -0.028;
                  car.yaw = wrapAngle(car.yaw + 0.04);
                  car.steerAngle = -0.22; // car heading north steers gently east (away)
                  rqBumpCd[i] = 5.5;
                  carBumpCd[c] = 5.5;
                  spawnDustPuff((car.x + rq.x) * 0.5, (car.z + rq.z) * 0.5, -0.5, (qRand() - 0.5) * 0.5, 0.54, 0.34, 0.95);
                }
              }
            } else if (rq.state !== 'stopped' && rq.z < car.z) {
              rq.z = car.z - minZ;
              rq.speed = Math.min(rq.speed, 0.45);
              rq.mesh.position.z = rq.z;
            }
          } else if (car.turnState !== 'turning') {
            if (rq.state !== 'stopped' && rq.z <= car.z + 0.25) {
              rq.z = car.z - minZ;
              rq.speed = 0;
              rq.mesh.position.z = rq.z;
            }
          } else {
            if (rq.state !== 'stopped' && rq.z < car.z) {
              rq.speed = THREE.MathUtils.damp(rq.speed, 0, 8.5, dt);
            } else {
              car.speed = THREE.MathUtils.damp(car.speed, 0, 8.5, dt);
            }
          }
        }
      }
      // Close signboard brush margin (allows rakshas to skim very close without clipping poles!)
      const sdx = rq.x - SIGN_X;
      const sdz = rq.z - SIGN_Z;
      const sDist = Math.hypot(sdx, sdz);
      if (sDist < SIGN_KEEP_OUT_R) {
        rq.x = Math.max(rq.x, SIGN_X + SIGN_KEEP_OUT_R);
        rq.mesh.position.x = rq.x;
        if (rqBumpCd[i] <= 0 && rq.speed > 1.2) {
          rq.roll = -0.045;
          rq.yaw = wrapAngle(rq.yaw + 0.05);
          rqSteerAngle[i] = 0.28;
          rqBumpCd[i] = 4.5;
          spawnDustPuff(SIGN_X + 0.55, rq.z, 0.45, 0.3, 0.5, 0.32, 0.9);
        }
      }
    }

    // Pass C: North-street Raksha ↔ ALL CarAgents
    for (let c = 0; c < carAgents.length; c++) {
      const car = carAgents[c];
      const ca = Math.abs(Math.cos(car.yaw));
      const sa = Math.abs(Math.sin(car.yaw));
      const cEx = car.halfW * ca + car.halfL * sa;
      const cEz = car.halfW * sa + car.halfL * ca;
      const minX = 1.2 + cEx + 0.08;
      const minZ = 0.62 + cEz + 0.06;
      if (Math.abs(car.x - northRakState.x) < minX && Math.abs(car.z - northRakState.z) < minZ) {
        if (Math.abs(car.x - northRakState.x) < cEx + 0.5) {
          northRakState.z = Math.min(northRakState.z, car.z - minZ);
          northRakState.steerAngle = -0.26;
        } else if (northRakState.x >= car.x) {
          northRakState.x = car.x + minX;
          northRakState.speed = 0;
        }
        cruisingRakshaNorth.position.x = northRakState.x;
        cruisingRakshaNorth.position.z = northRakState.z;
      }
    }

    // Pass D: Car ↔ Car 4-Iteration Exact 2D OBB/SAT Solver (Zero Clipping at ANY Angle or Lane!)
    const padL = 0.14;
    const padW = 0.08;
    for (let iter = 0; iter < 4; iter++) {
      for (let i = 0; i < carAgents.length; i++) {
        const a = carAgents[i];
        const afx = Math.sin(a.yaw);
        const afz = Math.cos(a.yaw);
        const arx = afz;
        const arz = -afx;
        const aHL = a.halfL + padL;
        const aHW = a.halfW + padW;
        for (let j = i + 1; j < carAgents.length; j++) {
          const b = carAgents[j];
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          // Fast radial reject
          const maxR = aHL + aHW + b.halfL + b.halfW + 0.3;
          if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) continue;

          const bfx = Math.sin(b.yaw);
          const bfz = Math.cos(b.yaw);
          const brx = bfz;
          const brz = -bfx;
          const bHL = b.halfL + padL;
          const bHW = b.halfW + padW;

          // Test 4 SAT axes: a.fwd, a.right, b.fwd, b.right
          let minOverlap = 999;
          let mtvX = 0;
          let mtvZ = 0;
          let separated = false;
          const axesX = [afx, arx, bfx, brx];
          const axesZ = [afz, arz, bfz, brz];
          for (let k = 0; k < 4; k++) {
            const ax = axesX[k];
            const az = axesZ[k];
            const projA = aHL * Math.abs(afx * ax + afz * az) + aHW * Math.abs(arx * ax + arz * az);
            const projB = bHL * Math.abs(bfx * ax + bfz * az) + bHW * Math.abs(brx * ax + brz * az);
            const dist = dx * ax + dz * az;
            const overlap = projA + projB - Math.abs(dist);
            if (overlap <= 0) {
              separated = true;
              break;
            }
            if (overlap < minOverlap) {
              minOverlap = overlap;
              const s = dist >= 0 ? 1 : -1;
              mtvX = ax * s;
              mtvZ = az * s;
            }
          }
          if (separated || minOverlap <= 0) continue;

          // Determine if same-direction rear-end follow vs side rub / head-on / crossing
          const sameLaneDir = a.axis === b.axis && a.dir === b.dir;
          const isLongitudinal =
            sameLaneDir &&
            (a.axis === 'z' ? Math.abs(mtvZ) > Math.abs(mtvX) : Math.abs(mtvX) > Math.abs(mtvZ));

          if (isLongitudinal) {
            const bIsAhead = a.axis === 'z' ? dz * a.dir > 0 : dx * a.dir > 0;
            const trailerIdx = bIsAhead ? i : j;
            const leaderIdx = bIsAhead ? j : i;
            const trailer = bIsAhead ? a : b;
            const leader = bIsAhead ? b : a;
            if (a.axis === 'z') {
              trailer.z += (trailer === a ? -mtvZ : mtvZ) * minOverlap;
            } else {
              trailer.x += (trailer === a ? -mtvX : mtvX) * minOverlap;
            }
            if (iter === 0 && trailer.speed > 1.05 && carBumpCd[trailerIdx] <= 0) {
              trailer.pitch = -0.044;
              leader.pitch = 0.03;
              carHesitateTimer[trailerIdx] = 0.4 + qRand() * 0.35;
              carBumpCd[trailerIdx] = 6.5 + qRand() * 3.0;
              carBumpCd[leaderIdx] = 3.8;
              spawnDustPuff((a.x + b.x) * 0.5, (a.z + b.z) * 0.5, -mtvX * 0.4, -mtvZ * 0.4, 0.68, 0.34, 1.0);
            }
            trailer.speed = Math.min(trailer.speed, Math.max(0.15, leader.speed * 0.82));
          } else {
            // Split MTV cleanly while transferring blocked curb push to the other car
            const half = minOverlap * 0.5;
            const prevAx = a.x;
            const prevBx = b.x;
            a.x -= mtvX * half;
            a.z -= mtvZ * half;
            b.x += mtvX * half;
            b.z += mtvZ * half;

            // Keep East street cars inside asphalt bounds and shift remainder only to an East-street neighbor
            const aOnEast = a.axis === 'z' && a.turnState !== 'turning';
            const bOnEast = b.axis === 'z' && b.turnState !== 'turning';
            if (aOnEast) {
              const clampedA = Math.min(33.16, Math.max(30.38, a.x));
              const diffA = clampedA - a.x;
              if (diffA !== 0) {
                a.x = clampedA;
                if (bOnEast) {
                  b.x = Math.min(33.16, Math.max(30.38, b.x + diffA));
                }
              }
            }
            if (bOnEast) {
              const clampedB = Math.min(33.16, Math.max(30.38, b.x));
              const diffB = clampedB - b.x;
              if (diffB !== 0) {
                b.x = clampedB;
                if (aOnEast) {
                  a.x = Math.min(33.16, Math.max(30.38, a.x + diffB));
                }
              }
            }

            if (iter === 0 && carBumpCd[i] <= 0 && carBumpCd[j] <= 0 && (Math.abs(a.speed) > 0.7 || Math.abs(b.speed) > 0.7)) {
              const sgnLat = a.axis === 'z' ? (prevBx >= prevAx ? 1 : -1) : dz >= 0 ? 1 : -1;
              a.roll = a.axis === 'z' ? -sgnLat * 0.032 : sgnLat * 0.032;
              b.roll = -a.roll;
              if (sameLaneDir) {
                const steerKick = a.axis === 'z' ? -sgnLat * a.dir * 0.2 : sgnLat * a.dir * 0.2;
                a.steerAngle = steerKick;
                b.steerAngle = -steerKick;
              } else {
                a.speed = THREE.MathUtils.damp(a.speed, 0, 8.5, dt);
                b.speed = THREE.MathUtils.damp(b.speed, 0, 8.5, dt);
              }
              carBumpCd[i] = 5.5;
              carBumpCd[j] = 5.5;
              spawnDustPuff((a.x + b.x) * 0.5, (a.z + b.z) * 0.5, mtvX * 0.35, mtvZ * 0.35, 0.62, 0.32, 0.92);
            }
          }

          a.group.position.x = a.x;
          a.group.position.z = a.z;
          b.group.position.x = b.x;
          b.group.position.z = b.z;
        }
      }
    }

    // Pass E: Close signboard grazing zone + East asphalt bounds
    for (let i = 0; i < carAgents.length; i++) {
      const car = carAgents[i];
      if (car.axis === 'z' && car.turnState !== 'turning') {
        car.x = Math.min(33.12, Math.max(30.42, car.x));
        car.group.position.x = car.x;
      }
      const sdx = car.x - SIGN_X;
      const sdz = car.z - SIGN_Z;
      const sDist = Math.hypot(sdx, sdz);
      const minSignR = SIGN_KEEP_OUT_R + car.halfW * 0.52;
      if (sDist < minSignR) {
        const push = minSignR - sDist;
        const nx = sDist > 0.001 ? sdx / sDist : 1;
        const nz = sDist > 0.001 ? sdz / sDist : 1;
        car.x += nx * push;
        car.z += nz * push;
        car.group.position.x = car.x;
        car.group.position.z = car.z;
        if (carBumpCd[i] <= 0 && Math.abs(car.speed) > 1.2) {
          car.roll = 0.036;
          car.yaw = wrapAngle(car.yaw - 0.035);
          car.steerAngle = -0.22;
          carBumpCd[i] = 5.0;
          spawnDustPuff(SIGN_X + nx * 0.65, SIGN_Z + nz * 0.65, nx * 0.6, nz * 0.6, 0.58, 0.34, 0.95);
        }
      }
    }

    // Smart right-of-way junction yield with anti-deadlock priority (never locks face-to-face!)
    for (let i = 0; i < carAgents.length; i++) {
      const a = carAgents[i];
      if (a.axis !== 'x') continue;
      for (let j = 0; j < carAgents.length; j++) {
        const b = carAgents[j];
        if (b.axis !== 'z') continue;
        const minX = a.halfL + b.halfW + 1.3;
        const minZ = a.halfW + b.halfL + 1.3;
        if (Math.abs(a.x - b.x) < minX && Math.abs(a.z - b.z) < minZ) {
          const bDist = (a.z - b.z) * b.dir;
          const aDist = (b.x - a.x) * a.dir;
          if (carWaitTimer[i] > carWaitTimer[j] + 0.6 || (aDist < 0.25 && bDist > 0.35)) {
            b.speed = THREE.MathUtils.damp(b.speed, 0, 8.0, dt);
          } else if (carWaitTimer[j] > carWaitTimer[i] + 0.6 || (bDist < 0.25 && aDist > 0.35)) {
            a.speed = THREE.MathUtils.damp(a.speed, 0, 8.0, dt);
          } else if (bDist > 0.3) {
            b.speed = THREE.MathUtils.damp(b.speed, 0, 6.8, dt);
          }
        }
      }
    }

    // 5. Highly reactive vehicle tire-wake dust across the sandy SE junction, dirt street & sandy edges
    dustSpawnCd -= dt;
    if (dustSpawnCd <= 0) {
      let spawnedCount = 0;
      for (let i = 0; i < carAgents.length && spawnedCount < 4; i++) {
        const c = carAgents[i];
        if (c.speed < 0.9) continue;
        const onSouthDirt = c.z > 22.6 && c.z < 28.8;
        const atEastJunction = c.x > 25.0 && c.x < 36.6 && c.z > 20.8 && c.z < 29.8;
        const isTurning = c.turnState === 'turning';
        if (onSouthDirt || atEastJunction || isTurning) {
          const sinY = Math.sin(c.yaw);
          const cosY = Math.cos(c.yaw);
          const backX = c.x - sinY * (c.halfL * 0.88);
          const backZ = c.z - cosY * (c.halfL * 0.88);
          const sideX = cosY * (c.halfW * 0.72);
          const sideZ = -sinY * (c.halfW * 0.72);
          const spdFactor = Math.min(1.55, Math.max(0.55, c.speed / 4.0));
          const op = isTurning ? 0.56 : onSouthDirt ? 0.52 : 0.44;
          const scBase = (isTurning ? 1.24 : 1.05) + qRand() * 0.42;
          // Twin rear tire dust wakes (left & right wheels kick up visible Khartoum sand!)
          for (const side of [-1, 1]) {
            spawnDustPuff(
              backX + sideX * side + (qRand() - 0.5) * 0.28,
              backZ + sideZ * side + (qRand() - 0.5) * 0.28,
              -sinY * (0.65 * spdFactor) + 0.48 + (qRand() - 0.5) * 0.28,
              -cosY * (0.55 * spdFactor) - 0.22 + (qRand() - 0.5) * 0.24,
              scBase,
              op,
              1.75 + qRand() * 0.85
            );
            spawnedCount++;
            if (spawnedCount >= 4) break;
          }
        }
      }
      if (spawnedCount < 4) {
        for (let r = 0; r < rakshaQueue.length && spawnedCount < 4; r++) {
          const rq = rakshaQueue[r];
          if (rq.speed < 1.2) continue;
          const inSEZone = rq.z > 20.4 && rq.z < 29.8;
          const nearSandyEdge = rq.x < 30.85 || inSEZone;
          if (nearSandyEdge) {
            spawnDustPuff(
              rq.x + (qRand() - 0.5) * 0.46,
              rq.z - 0.96,
              0.52 + (qRand() - 0.5) * 0.36,
              -0.44,
              (inSEZone ? 0.96 : 0.76) + qRand() * 0.34,
              inSEZone ? 0.5 : 0.34,
              1.48 + qRand() * 0.68
            );
            spawnedCount++;
          }
        }
      }
      dustSpawnCd = spawnedCount > 0 ? 0.08 + qRand() * 0.05 : 0.16;
    }
    for (let di = 0; di < DUST_POOL_SIZE; di++) {
      const p = dustPool[di];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const u = p.age / p.life;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt * (1 - u * 0.55);
      p.sprite.position.z += p.vz * dt;
      const sc = p.baseScale * (0.78 + u * 1.55);
      p.sprite.scale.set(sc, sc * 0.74, 1);
      const fade = u < 0.2 ? u / 0.2 : (1 - u) / 0.8;
      p.mat.opacity = fade * p.maxOpacity * (1 - nightBlend * 0.35);
    }
    // Gentle lazy intersection dust wisps drifting across the sandy SE junction
    for (let wi = 0; wi < windWisps.length; wi++) {
      const ph = (timeSec * (0.08 + wi * 0.025) + wi * 0.27) % 1;
      windWisps[wi].position.set(
        26.8 + ph * 8.4,
        0.16 + Math.sin(ph * Math.PI) * 0.26,
        23.5 + (wi % 3) * 1.9 + Math.sin(timeSec * 0.55 + wi) * 0.55
      );
      const ws = 2.8 + ph * 1.9;
      windWisps[wi].scale.set(ws, ws * 0.46, 1);
      wispMats[wi].opacity = Math.sin(ph * Math.PI) * (0.22 - wi * 0.025) * (1 - nightBlend * 0.38);
    }

    const pulse = Math.sin(timeSec * 5.2);
    beaconRedMat.emissiveIntensity = (pulse > 0 ? 1.15 : 0.22) * (0.45 + nightBlend * 0.85);
    beaconBlueMat.emissiveIntensity = (pulse <= 0 ? 1.15 : 0.22) * (0.45 + nightBlend * 0.85);

    streetLampGlowMat.emissiveIntensity = 0.14 + nightBlend * 2.1;
    bollardLampMat.emissiveIntensity = 0.25 + nightBlend * 1.95;
    cyanAccentMat.emissiveIntensity = 0.5 + nightBlend * 1.35;
    shopGoodsMat.emissiveIntensity = 0.14 + nightBlend * 0.95;
    pylonFaceMat.emissiveIntensity = 0.28 + nightBlend * 0.42;
  };

  return {
    updateExterior,
    dispatchPatientTransport,
    getPatientTransportState,
    notifyPassengerTransferred,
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
