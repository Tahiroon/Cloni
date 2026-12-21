import * as THREE from 'three';

export interface TextureBundle {
  tileBlue: THREE.CanvasTexture;
  tileBlueRough: THREE.CanvasTexture;
  tileNormal: THREE.CanvasTexture;
  gymRoyal: THREE.CanvasTexture;
  tileMint: THREE.CanvasTexture;
  courtyardPaver: THREE.CanvasTexture;
  paverBump: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  wood: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  birchBark: THREE.CanvasTexture;
  leafFoliage: THREE.CanvasTexture;
  cypressFoliage: THREE.CanvasTexture;
  oliveFoliage: THREE.CanvasTexture;
  roofShingle: THREE.CanvasTexture;
  plasterAlbedo: THREE.CanvasTexture;
  stuccoBump: THREE.CanvasTexture;
  plasterRough: THREE.CanvasTexture;
  wainscotAlbedo: THREE.CanvasTexture;
  wainscotBump: THREE.CanvasTexture;
  brushedMetalBump: THREE.CanvasTexture;
  fabricWeaveBump: THREE.CanvasTexture;
  leatherBump: THREE.CanvasTexture;
  skinMicroMap: THREE.CanvasTexture;
  skinRoughMap: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  rugPattern: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  therasonWall: THREE.CanvasTexture;
  poweredByWall: THREE.CanvasTexture;
  poweredByWallBump: THREE.CanvasTexture;
  therasonMonument: THREE.CanvasTexture;
  therasonFacadeSign: THREE.CanvasTexture;
  anatomyPoster: THREE.CanvasTexture;
  ecgScreen: THREE.CanvasTexture;
  certificateFrame: THREE.CanvasTexture;
  sconceWash: THREE.CanvasTexture;
  sconcePool: THREE.CanvasTexture;
  lgAcFront: THREE.CanvasTexture;
  nesmaPad: THREE.CanvasTexture;
  nesmaBadge: THREE.CanvasTexture;
  solarCell: THREE.CanvasTexture;
  palmFrond: THREE.CanvasTexture;
  roseFoliage: THREE.CanvasTexture;
  blossomFoliage: THREE.CanvasTexture;
  receptionScreen: THREE.CanvasTexture;
  updateReceptionScreen: (tSec: number) => void;
  updateMonumentTitle: (clinicTitle: string) => void;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  srgb = true,
  clamp = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Forces sharper hardware mipmap sampling (negative LOD bias) on signage materials
 * so fine Arabic/Latin lettering stays razor-sharp from far isometric overview distances
 * with zero extra draw calls or texture memory overhead.
 */
export function applyCrispSignageShader(
  mat: THREE.MeshStandardMaterial,
  lodBias = -0.52
): THREE.MeshStandardMaterial {
  const b = lodBias.toFixed(2);
  mat.customProgramCacheKey = () => `crisp-signage-lod-${b}`;
  mat.onBeforeCompile = (shader) => {
    const mapChunk = THREE.ShaderChunk.map_fragment.replace(
      'texture2D( map, vMapUv )',
      `texture2D( map, vMapUv, ${b} )`
    );
    const emissiveChunk = THREE.ShaderChunk.emissivemap_fragment.replace(
      'texture2D( emissiveMap, vEmissiveMapUv )',
      `texture2D( emissiveMap, vEmissiveMapUv, ${b} )`
    );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', mapChunk)
      .replace('#include <emissivemap_fragment>', emissiveChunk);
  };
  mat.needsUpdate = true;
  return mat;
}

export function drawTherasonMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  color = '#ffffff',
  accentColor = '#16c762'
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Exact official Therason logo:
  // 1) Soft sky-blue curved dashed ROM arc arching gently upward from left pivot to right target
  ctx.save();
  ctx.strokeStyle = 'rgba(191, 219, 254, 0.92)';
  ctx.lineWidth = 2.0;
  ctx.setLineDash([3.2, 3.0]);
  ctx.beginPath();
  ctx.moveTo(-11, 7.5);
  ctx.quadraticCurveTo(0, 1.5, 11, 7.5);
  ctx.stroke();
  ctx.restore();

  // 2) Vertical white capsule arm rising cleanly from left pivot joint
  ctx.strokeStyle = color;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(-12.5, 8);
  ctx.lineTo(-12.5, -13.5);
  ctx.stroke();

  // 3) Solid white pivot circle at bottom-left
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(-12.5, 8.2, 4.9, 0, Math.PI * 2);
  ctx.fill();

  // 4) White outer ring framing vibrant emerald-green circle at bottom-right
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(12.2, 8.2, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(12.2, 8.2, 4.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function createTextureBundle(
  maxAnisotropy = 4,
  opts?: { catalogOnly?: boolean; mobileOptimized?: boolean }
): TextureBundle {
  const aniso = Math.min(16, Math.max(1, maxAnisotropy));
  const catalogOnly = Boolean(opts?.catalogOnly);
  const mobileOpt = Boolean(opts?.mobileOptimized);
  let disposed = false;
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };
  const dummyTex: THREE.CanvasTexture = (() => {
    if (!catalogOnly) return null as unknown as THREE.CanvasTexture;
    const [c, ctx] = makeCanvas(2, 2);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 2, 2);
    return track(finalizeTexture(c, 1, 1, 1, false, true));
  })();

  // Photorealistic Architectural Porcelain / Carrara-Stone Medical Tiles (3x3 66.7cm module in 1024x1024)
  // Uses fast periodic multi-octave FBM + domain-warped stone veining per pixel so each tile looks like real kiln-fired stone.
  const TILE_COLS = 3;
  const TILE_SIZE = mobileOpt ? 384 : 512;
  const TILE_INSET = mobileOpt ? 1.6 : 2.1;

  const worldStoneTextures = catalogOnly
    ? null
    : (() => {
        // Precompute tileable 4-octave FBM lookup buffer (< 4ms) for ultra-detailed stone & marble synthesis
        const STONE_N = mobileOpt ? 128 : 256;
        const STONE_MASK = STONE_N - 1;
        const stoneFbm = (() => {
          const hash2 = (x: number, y: number, seed: number) => {
            const h = Math.sin(((x & STONE_MASK) * 127.1 + (y & STONE_MASK) * 311.7 + seed * 74.7)) * 43758.5453;
            return h - Math.floor(h);
          };
          const sampleGrid = (u: number, v: number, freq: number, seed: number) => {
            const fx = u * freq;
            const fy = v * freq;
            const x0 = Math.floor(fx);
            const y0 = Math.floor(fy);
            const tx = fx - x0;
            const ty = fy - y0;
            const sx = tx * tx * (3 - 2 * tx);
            const sy = ty * ty * (3 - 2 * ty);
            const x1 = (x0 + 1) % freq;
            const y1 = (y0 + 1) % freq;
            const a = hash2(x0 % freq, y0 % freq, seed);
            const b = hash2(x1, y0 % freq, seed);
            const c = hash2(x0 % freq, y1, seed);
            const d = hash2(x1, y1, seed);
            return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
          };
          const buf = new Float32Array(STONE_N * STONE_N);
          for (let y = 0; y < STONE_N; y++) {
            const v = y / STONE_N;
            for (let x = 0; x < STONE_N; x++) {
              const u = x / STONE_N;
              const val =
                sampleGrid(u, v, 4, 1) * 0.50 +
                sampleGrid(u, v, 8, 2) * 0.27 +
                sampleGrid(u, v, 16, 3) * 0.14 +
                sampleGrid(u, v, 32, 4) * 0.09;
              buf[y * STONE_N + x] = val;
            }
          }
          return buf;
        })();

        const sampleStone = (u: number, v: number) => {
          const fu = ((u % 1) + 1) % 1 * STONE_N;
          const fv = ((v % 1) + 1) % 1 * STONE_N;
          const x0 = Math.floor(fu) & STONE_MASK;
          const y0 = Math.floor(fv) & STONE_MASK;
          const x1 = (x0 + 1) & STONE_MASK;
          const y1 = (y0 + 1) & STONE_MASK;
          const tx = fu - Math.floor(fu);
          const ty = fv - Math.floor(fv);
          const a = stoneFbm[y0 * STONE_N + x0];
          const b = stoneFbm[y0 * STONE_N + x1];
          const c = stoneFbm[y1 * STONE_N + x0];
          const d = stoneFbm[y1 * STONE_N + x1];
          return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
        };

        const { tileCloudField, tileVeinField, tileMicroField, tileTileIdx } = (() => {
          const size = TILE_SIZE;
          const step = size / TILE_COLS;
          const total = size * size;
          const tileCloudField = new Float32Array(total);
          const tileVeinField = new Float32Array(total);
          const tileMicroField = new Float32Array(total);
          const tileTileIdx = new Uint8Array(total);

          const tileSeeds = [
            { ox: 0.12, oy: 0.34, rot: 0, ang: 0.65 },
            { ox: 0.58, oy: 0.19, rot: 1, ang: 1.15 },
            { ox: 0.31, oy: 0.72, rot: 2, ang: 0.42 },
            { ox: 0.77, oy: 0.48, rot: 3, ang: 1.38 },
            { ox: 0.24, oy: 0.61, rot: 1, ang: 0.85 },
            { ox: 0.69, oy: 0.83, rot: 0, ang: 0.52 },
            { ox: 0.45, oy: 0.11, rot: 2, ang: 1.24 },
            { ox: 0.88, oy: 0.29, rot: 3, ang: 0.74 },
            { ox: 0.17, oy: 0.86, rot: 1, ang: 0.96 },
          ];

          for (let y = 0; y < size; y++) {
            const gy = Math.min(TILE_COLS - 1, Math.floor(y / step));
            const ly = (y - gy * step) / step;
            for (let x = 0; x < size; x++) {
              const gx = Math.min(TILE_COLS - 1, Math.floor(x / step));
              const lx = (x - gx * step) / step;
              const ti = gy * TILE_COLS + gx;
              const idx = y * size + x;
              tileTileIdx[idx] = ti;

              const ts = tileSeeds[ti % tileSeeds.length];
              let u = lx;
              let v = ly;
              if (ts.rot === 1) {
                u = ly;
                v = 1 - lx;
              } else if (ts.rot === 2) {
                u = 1 - lx;
                v = 1 - ly;
              } else if (ts.rot === 3) {
                u = 1 - ly;
                v = lx;
              }

              const su = u * 0.72 + ts.ox;
              const sv = v * 0.72 + ts.oy;
              const n1 = sampleStone(su, sv);
              const n2 = sampleStone(su * 2.15 + n1 * 0.38, sv * 2.15 - n1 * 0.34);
              const n3 = sampleStone(su * 5.2 + n2 * 0.22, sv * 5.2 + n1 * 0.19);

              const warp = n1 * 2.4 + n2 * 1.15;
              const ridgeA = Math.abs(Math.sin((u * Math.cos(ts.ang) + v * Math.sin(ts.ang)) * 3.1 + warp));
              const primaryVein = Math.pow(Math.max(0, 1 - ridgeA * 2.35), 5.2);
              const ridgeB = Math.abs(Math.cos((u * 1.8 - v * 1.45) + n2 * 3.2 + n3 * 0.9));
              const fineVein = Math.pow(Math.max(0, 1 - ridgeB * 3.0), 11.0);

              const gHash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
              const micro = gHash - Math.floor(gHash);

              tileCloudField[idx] = n1 * 0.58 + n2 * 0.42;
              tileVeinField[idx] = Math.min(1, primaryVein * 0.75 + fineVein * 0.85);
              tileMicroField[idx] = n3 * 0.65 + micro * 0.35;
            }
          }
          return { tileCloudField, tileVeinField, tileMicroField, tileTileIdx };
        })();

        const buildMedicalPorcelainSheet = (sheetOpts: {
          baseRgb: [number, number, number];
          cloudRgb: [number, number, number];
          veinRgb: [number, number, number];
          groutRgb: [number, number, number];
          groutCoreRgb: [number, number, number];
        }) => {
          const size = TILE_SIZE;
          const step = size / TILE_COLS;
          const [c, ctx] = makeCanvas(size, size);
          const img = ctx.createImageData(size, size);
          const d = img.data;
          const batchDelta = [2, -3, 4, -2, 1, 3, -1, 2, -4];

          for (let y = 0; y < size; y++) {
            const localY = y % step;
            const distY = Math.min(localY, step - localY);
            for (let x = 0; x < size; x++) {
              const localX = x % step;
              const distX = Math.min(localX, step - localX);
              const edgeDist = Math.min(distX, distY);
              const idx = y * size + x;
              const p = idx * 4;
              const micro = tileMicroField[idx];

              if (edgeDist < TILE_INSET) {
                const t = edgeDist / TILE_INSET;
                const coreMix = 1 - Math.min(1, t * 1.45);
                const grit = (micro - 0.5) * 14;
                const r = sheetOpts.groutRgb[0] * (1 - coreMix * 0.25) + sheetOpts.groutCoreRgb[0] * (coreMix * 0.25) + grit;
                const g = sheetOpts.groutRgb[1] * (1 - coreMix * 0.25) + sheetOpts.groutCoreRgb[1] * (coreMix * 0.25) + grit;
                const b = sheetOpts.groutRgb[2] * (1 - coreMix * 0.25) + sheetOpts.groutCoreRgb[2] * (coreMix * 0.25) + grit;
                d[p] = Math.max(0, Math.min(255, Math.round(r)));
                d[p + 1] = Math.max(0, Math.min(255, Math.round(g)));
                d[p + 2] = Math.max(0, Math.min(255, Math.round(b)));
                d[p + 3] = 255;
                continue;
              }

              const ti = tileTileIdx[idx];
              const batch = batchDelta[ti % batchDelta.length];
              const cloud = tileCloudField[idx];
              const vein = tileVeinField[idx];
              const grain = (micro - 0.5) * 6.5;

              const cMix = Math.max(0, Math.min(1, (cloud - 0.3) * 1.35));
              let r = sheetOpts.baseRgb[0] * (1 - cMix) + sheetOpts.cloudRgb[0] * cMix;
              let g = sheetOpts.baseRgb[1] * (1 - cMix) + sheetOpts.cloudRgb[1] * cMix;
              let b = sheetOpts.baseRgb[2] * (1 - cMix) + sheetOpts.cloudRgb[2] * cMix;

              const vMix = Math.min(0.72, vein * 0.68);
              r = r * (1 - vMix) + sheetOpts.veinRgb[0] * vMix;
              g = g * (1 - vMix) + sheetOpts.veinRgb[1] * vMix;
              b = b * (1 - vMix) + sheetOpts.veinRgb[2] * vMix;

              // Subtle inlaid border hairline & corner diamond rosette motifs (نقوش خفيفة واقعية)
              const normX = localX / step;
              const normY = localY / step;
              const edgeU = Math.min(normX, 1 - normX);
              const edgeV = Math.min(normY, 1 - normY);
              const minUV = Math.min(edgeU, edgeV);
              const maxUV = Math.max(edgeU, edgeV);
              // Thin inner geometric frame lines
              const frameA = Math.abs(minUV - 0.115) < 0.008 && maxUV > 0.105;
              const frameB = Math.abs(minUV - 0.145) < 0.004 && maxUV > 0.138;
              // Soft corner diamond rosette joining 4 corners
              const cornerManh = edgeU + edgeV;
              const cornerDiamond = cornerManh > 0.055 && cornerManh < 0.16 && Math.abs(cornerManh - 0.118) < 0.011;
              const cornerDot = cornerManh < 0.068 && minUV > 0.022;
              // Subtle center lattice diamond hairline
              const centerManh = Math.abs(normX - 0.5) + Math.abs(normY - 0.5);
              const centerMotif = Math.abs(centerManh - 0.28) < 0.006 || Math.abs(centerManh - 0.11) < 0.005;

              let motifMix = 0;
              if (cornerDiamond) motifMix = 0.22;
              else if (cornerDot) motifMix = 0.18;
              else if (frameA) motifMix = 0.14;
              else if (frameB) motifMix = 0.08;
              else if (centerMotif) motifMix = 0.075;

              if (motifMix > 0) {
                r = r * (1 - motifMix) + sheetOpts.veinRgb[0] * motifMix;
                g = g * (1 - motifMix) + sheetOpts.veinRgb[1] * motifMix;
                b = b * (1 - motifMix) + sheetOpts.veinRgb[2] * motifMix;
              }
              // Fine mineral terrazzo speckles for tactile realism
              if (micro > 0.962) {
                r -= 9;
                g -= 10;
                b -= 11;
              } else if (micro < 0.028) {
                r += 6;
                g += 5;
                b += 4;
              }

              let bevelBoost = 0;
              if (edgeDist < TILE_INSET + 1.7) {
                const isTop = localY < TILE_INSET + 1.7;
                const isLeft = localX < TILE_INSET + 1.7;
                const isBottom = step - localY < TILE_INSET + 1.7;
                const isRight = step - localX < TILE_INSET + 1.7;
                const bFactor = 1 - (edgeDist - TILE_INSET) / 1.7;
                if (edgeDist < TILE_INSET + 0.6) {
                  bevelBoost = -18;
                } else if (isTop || isLeft) {
                  bevelBoost = 6 * bFactor;
                } else if (isBottom || isRight) {
                  bevelBoost = -9 * bFactor;
                }
              }

              d[p] = Math.max(0, Math.min(255, Math.round(r + batch + grain + bevelBoost)));
              d[p + 1] = Math.max(0, Math.min(255, Math.round(g + batch + grain + bevelBoost)));
              d[p + 2] = Math.max(0, Math.min(255, Math.round(b + batch + grain + bevelBoost)));
              d[p + 3] = 255;
            }
          }

          ctx.putImageData(img, 0, 0);
          return track(finalizeTexture(c, aniso, 1, 1, true));
        };

        // Warm matte off-white / cream-limestone porcelain harmonizing with Sudanese environment
        const tileBlue = buildMedicalPorcelainSheet({
          baseRgb: [198, 189, 176],
          cloudRgb: [181, 172, 159],
          veinRgb: [128, 118, 104],
          groutRgb: [126, 118, 106],
          groutCoreRgb: [86, 78, 68],
        });

        const tileBlueRough = (() => {
          const size = TILE_SIZE;
          const step = size / TILE_COLS;
          const [c, ctx] = makeCanvas(size, size);
          const img = ctx.createImageData(size, size);
          const d = img.data;
          for (let y = 0; y < size; y++) {
            const localY = y % step;
            const distY = Math.min(localY, step - localY);
            for (let x = 0; x < size; x++) {
              const localX = x % step;
              const distX = Math.min(localX, step - localX);
              const edgeDist = Math.min(distX, distY);
              const idx = y * size + x;
              const p = idx * 4;
              let val: number;
              if (edgeDist < TILE_INSET) {
                val = 242 + Math.round(tileMicroField[idx] * 10);
              } else if (edgeDist < TILE_INSET + 1.5) {
                val = 228;
              } else {
                const cloud = tileCloudField[idx];
                const vein = tileVeinField[idx];
                // Soft satin-matte hospital porcelain (zero harsh plastic glare)
                val = Math.round(214 + cloud * 24 - vein * 8 + tileMicroField[idx] * 12);
              }
              val = Math.max(0, Math.min(255, val));
              d[p] = val;
              d[p + 1] = val;
              d[p + 2] = val;
              d[p + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
          return track(finalizeTexture(c, aniso, 1, 1, false));
        })();

        const tileNormal = (() => {
          const size = TILE_SIZE;
          const step = size / TILE_COLS;
          const heights = new Float32Array(size * size);

          for (let y = 0; y < size; y++) {
            const localY = y % step;
            const distY = Math.min(localY, step - localY);
            for (let x = 0; x < size; x++) {
              const localX = x % step;
              const distX = Math.min(localX, step - localX);
              const edgeDist = Math.min(distX, distY);
              const idx = y * size + x;

              let h: number;
              if (edgeDist < TILE_INSET) {
                const t = edgeDist / TILE_INSET;
                h = 0.08 + 0.14 * t * t + tileMicroField[idx] * 0.03;
              } else if (edgeDist < TILE_INSET + 1.9) {
                const t = (edgeDist - TILE_INSET) / 1.9;
                const smooth = t * t * (3 - 2 * t);
                h = 0.24 + 0.74 * smooth;
              } else {
                h = 0.986 + (tileCloudField[idx] - 0.5) * 0.016 - tileVeinField[idx] * 0.01;
              }
              heights[idx] = h;
            }
          }

          const [cn, ctxN] = makeCanvas(size, size);
          const imgN = ctxN.createImageData(size, size);
          const strength = 3.2;
          for (let y = 0; y < size; y++) {
            const ym = (y - 1 + size) % size;
            const yp = (y + 1) % size;
            for (let x = 0; x < size; x++) {
              const xm = (x - 1 + size) % size;
              const xp = (x + 1) % size;
              const idx = y * size + x;
              const p = idx * 4;
              const dhdx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
              const dhdy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
              const nx = -dhdx;
              const ny = -dhdy;
              const nz = 1.0;
              const inv = 1.0 / Math.hypot(nx, ny, nz);
              imgN.data[p] = Math.round((nx * inv * 0.5 + 0.5) * 255);
              imgN.data[p + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
              imgN.data[p + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
              imgN.data[p + 3] = 255;
            }
          }
          ctxN.putImageData(imgN, 0, 0);
          return track(finalizeTexture(cn, aniso, 1, 1, false));
        })();

        const gymRoyal = buildMedicalPorcelainSheet({
          baseRgb: [182, 189, 194],
          cloudRgb: [164, 173, 180],
          veinRgb: [108, 120, 130],
          groutRgb: [112, 120, 126],
          groutCoreRgb: [74, 82, 90],
        });

        const tileMint = buildMedicalPorcelainSheet({
          baseRgb: [184, 194, 186],
          cloudRgb: [166, 179, 170],
          veinRgb: [112, 126, 118],
          groutRgb: [116, 126, 118],
          groutCoreRgb: [76, 86, 78],
        });

        const courtyardPaver = (() => {
          const pSz = mobileOpt ? 256 : 512;
          const [c, ctx] = makeCanvas(pSz, pSz);
          if (mobileOpt) ctx.scale(0.5, 0.5);
          ctx.fillStyle = '#9b8f80';
          ctx.fillRect(0, 0, 512, 512);
          const cols = 4;
          const rows = 4;
          const cw = 512 / cols;
          const ch = 512 / rows;
          for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
              const offset = y % 2 === 0 ? 0 : cw * 0.5;
              const shade = ((x * 7 + y * 13) % 7) * 4 - 12;
              const px = ((x * cw + offset) % 512) + 3;
              const py = y * ch + 3;
              ctx.fillStyle = `rgb(${194 + shade}, ${182 + shade}, ${166 + shade})`;
              ctx.fillRect(px, py, cw - 6, ch - 6);
              ctx.strokeStyle = 'rgba(255, 248, 238, 0.25)';
              ctx.lineWidth = 1.6;
              ctx.strokeRect(px + 1, py + 1, cw - 8, ch - 8);
            }
          }
          const speckCount = mobileOpt ? 1200 : 3200;
          for (let i = 0; i < speckCount; i++) {
            const px = (Math.sin(i * 41.3) * 0.5 + 0.5) * 512;
            const py = (Math.cos(i * 19.7) * 0.5 + 0.5) * 512;
            ctx.fillStyle = i % 3 === 0 ? 'rgba(92, 80, 68, 0.14)' : 'rgba(248, 240, 226, 0.12)';
            ctx.fillRect(px, py, 1.4, 1.0);
          }
          return track(finalizeTexture(c, aniso, 1, 1, true));
        })();

        return { tileBlue, tileBlueRough, tileNormal, gymRoyal, tileMint, courtyardPaver };
      })();

  const tileBlue = worldStoneTextures ? worldStoneTextures.tileBlue : dummyTex;
  const tileBlueRough = worldStoneTextures ? worldStoneTextures.tileBlueRough : dummyTex;
  const tileNormal = worldStoneTextures ? worldStoneTextures.tileNormal : dummyTex;
  const gymRoyal = worldStoneTextures ? worldStoneTextures.gymRoyal : dummyTex;
  const tileMint = worldStoneTextures ? worldStoneTextures.tileMint : dummyTex;
  const courtyardPaver = worldStoneTextures ? worldStoneTextures.courtyardPaver : dummyTex;

  const paverBump = (() => {
    const pbSz = mobileOpt ? 256 : 512;
    const [c, ctx] = makeCanvas(pbSz, pbSz);
    ctx.fillStyle = '#484848';
    ctx.fillRect(0, 0, pbSz, pbSz);
    ctx.fillStyle = '#dedede';
    const cw = pbSz / 4;
    const ch = pbSz / 4;
    const inset = mobileOpt ? 2 : 3;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const offset = y % 2 === 0 ? 0 : cw * 0.5;
        ctx.fillRect(((x * cw + offset) % pbSz) + inset, y * ch + inset, cw - inset * 2, ch - inset * 2);
      }
    }
    const img = ctx.getImageData(0, 0, pbSz, pbSz);
    const pd = img.data;
    const gritCount = mobileOpt ? 600 : 1600;
    for (let i = 0; i < gritCount; i++) {
      const px = ((Math.sin(i * 41.3) * 0.5 + 0.5) * (pbSz - 1)) | 0;
      const py = ((Math.cos(i * 19.7) * 0.5 + 0.5) * (pbSz - 1)) | 0;
      const tone = i % 2 === 0 ? 188 : 242;
      const p = (py * pbSz + px) * 4;
      pd[p] = tone;
      pd[p + 1] = tone;
      pd[p + 2] = tone;
    }
    ctx.putImageData(img, 0, 0);
    return track(finalizeTexture(c, aniso, 1, 1, false));
  })();

  // 5. Realistic organic uneven botanical meadow grass
  const grass = catalogOnly
    ? dummyTex
    : (() => {
    const gSz = mobileOpt ? 256 : 512;
    const [c, ctx] = makeCanvas(gSz, gSz);
    if (mobileOpt) ctx.scale(0.5, 0.5);
    ctx.fillStyle = '#3f632e';
    ctx.fillRect(0, 0, 512, 512);

    const drawWrappedRadial = (px: number, py: number, r: number, innerCol: string, outerCol: string) => {
      for (const ox of [-512, 0, 512]) {
        for (const oy of [-512, 0, 512]) {
          const x = px + ox;
          const y = py + oy;
          if (x + r < 0 || x - r > 512 || y + r < 0 || y - r > 512) continue;
          const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
          grad.addColorStop(0, innerCol);
          grad.addColorStop(1, outerCol);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const patchCount = mobileOpt ? 48 : 90;
    for (let i = 0; i < patchCount; i++) {
      const px = (Math.sin(i * 19.7 + 1.2) * 0.5 + 0.5) * 512;
      const py = (Math.cos(i * 31.3 + 0.5) * 0.5 + 0.5) * 512;
      const r = 24 + (i % 7) * 14;
      const tone =
        i % 5 === 0
          ? 'rgba(94, 132, 58, 0.36)'
          : i % 5 === 1
            ? 'rgba(46, 78, 33, 0.36)'
            : i % 5 === 2
              ? 'rgba(116, 132, 66, 0.25)'
              : i % 5 === 3
                ? 'rgba(61, 98, 43, 0.32)'
                : 'rgba(104, 96, 56, 0.16)';
      drawWrappedRadial(px, py, r, tone, 'rgba(63, 99, 46, 0)');
    }

    // Batch grass blades into 7 path calls instead of 9600 individual beginPath+stroke calls
    const bladeCols = [
      'rgba(134, 168, 78, 0.52)',
      'rgba(36, 62, 24, 0.5)',
      'rgba(162, 158, 86, 0.34)',
      'rgba(84, 126, 54, 0.46)',
      'rgba(54, 90, 38, 0.46)',
      'rgba(114, 148, 66, 0.42)',
      'rgba(44, 72, 28, 0.44)',
    ];
    ctx.lineWidth = 0.95;
    const totalBlades = mobileOpt ? 2100 : 4200;
    for (let bucket = 0; bucket < bladeCols.length; bucket++) {
      ctx.strokeStyle = bladeCols[bucket];
      ctx.beginPath();
      for (let i = bucket; i < totalBlades; i += 7) {
        const gx = (Math.sin(i * 91.3 + 0.7) * 0.5 + 0.5) * 512;
        const gy = (Math.cos(i * 47.9 + 1.4) * 0.5 + 0.5) * 512;
        const len = 3.5 + (i % 6) * 1.9;
        const lean = ((i % 7) - 3) * 1.15;
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + lean, gy - len);
      }
      ctx.stroke();
    }
    return track(finalizeTexture(c, aniso, 40, 40, true));
  })();

  // 6. Natural Imperfect Garden Street / Sandy Earth & Fine Gravel Park Lane
  const asphalt = catalogOnly
    ? dummyTex
    : (() => {
    const aSz = mobileOpt ? 256 : 512;
    const [c, ctx] = makeCanvas(aSz, aSz);
    if (mobileOpt) ctx.scale(0.5, 0.5);
    ctx.fillStyle = '#9b876a';
    ctx.fillRect(0, 0, 512, 512);

    const stainCount = mobileOpt ? 40 : 72;
    for (let i = 0; i < stainCount; i++) {
      const x = (Math.sin(i * 43.1 + 0.3) * 0.5 + 0.5) * 512;
      const y = (Math.cos(i * 29.7 + 1.1) * 0.5 + 0.5) * 512;
      const r = 24 + (i % 6) * 16;
      const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
      grad.addColorStop(
        0,
        i % 4 === 0
          ? 'rgba(122, 104, 78, 0.36)'
          : i % 4 === 1
            ? 'rgba(176, 156, 124, 0.32)'
            : i % 4 === 2
              ? 'rgba(92, 108, 62, 0.22)'
              : 'rgba(136, 118, 90, 0.28)'
      );
      grad.addColorStop(1, 'rgba(155, 135, 106, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const baseX of [172, 338]) {
      const g = ctx.createLinearGradient(baseX - 42, 0, baseX + 42, 0);
      g.addColorStop(0, 'rgba(155, 135, 106, 0)');
      g.addColorStop(0.5, 'rgba(116, 98, 72, 0.38)');
      g.addColorStop(1, 'rgba(155, 135, 106, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(baseX - 42, 0, 84, 512);
    }

    const leftEdge = ctx.createLinearGradient(0, 0, 62, 0);
    leftEdge.addColorStop(0, 'rgba(72, 104, 52, 0.72)');
    leftEdge.addColorStop(0.45, 'rgba(96, 122, 64, 0.32)');
    leftEdge.addColorStop(1, 'rgba(155, 135, 106, 0)');
    ctx.fillStyle = leftEdge;
    ctx.fillRect(0, 0, 62, 512);

    const rightEdge = ctx.createLinearGradient(450, 0, 512, 0);
    rightEdge.addColorStop(0, 'rgba(155, 135, 106, 0)');
    rightEdge.addColorStop(0.55, 'rgba(96, 122, 64, 0.32)');
    rightEdge.addColorStop(1, 'rgba(72, 104, 52, 0.72)');
    ctx.fillStyle = rightEdge;
    ctx.fillRect(450, 0, 62, 512);

    ctx.lineWidth = 1.05;
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass === 0 ? 'rgba(66, 102, 42, 0.65)' : 'rgba(104, 138, 60, 0.52)';
      ctx.beginPath();
      for (let i = pass; i < (mobileOpt ? 200 : 360); i += 2) {
        const side = i % 2 === 0 ? 0 : 1;
        const gx = side === 0 ? (Math.sin(i * 19.3) * 0.5 + 0.5) * 44 : 468 + (Math.cos(i * 23.7) * 0.5 + 0.5) * 44;
        const gy = (Math.sin(i * 67.1) * 0.5 + 0.5) * 512;
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + ((i % 5) - 2) * 1.4, gy - 5 - (i % 4));
      }
      ctx.stroke();
    }

    // Fast ImageData pebble & sand grain pass + sparse pebbles
    const imgA = ctx.getImageData(0, 0, aSz, aSz);
    const ad = imgA.data;
    const grainCount = mobileOpt ? 1600 : 4200;
    for (let i = 0; i < grainCount; i++) {
      const px = ((Math.sin(i * 37.2 + 0.3) * 0.5 + 0.5) * (aSz - 2)) | 0;
      const py = ((Math.cos(i * 61.9 + 0.7) * 0.5 + 0.5) * (aSz - 2)) | 0;
      const idx = (py * aSz + px) * 4;
      const delta = i % 4 === 0 ? 22 : i % 3 === 0 ? -24 : 12;
      ad[idx] = Math.max(0, Math.min(255, ad[idx] + delta));
      ad[idx + 1] = Math.max(0, Math.min(255, ad[idx + 1] + delta));
      ad[idx + 2] = Math.max(0, Math.min(255, ad[idx + 2] + delta));
    }
    ctx.putImageData(imgA, 0, 0);
    return track(finalizeTexture(c, aniso, 1, 7, true));
  })();

  const asphaltBump = catalogOnly
    ? dummyTex
    : (() => {
    const abSz = mobileOpt ? 256 : 512;
    const [c, ctx] = makeCanvas(abSz, abSz);
    const img = ctx.createImageData(abSz, abSz);
    const d = img.data;
    d.fill(255);
    for (let i = 0; i < abSz * abSz; i++) {
      const p = i * 4;
      d[p] = 128;
      d[p + 1] = 128;
      d[p + 2] = 128;
    }
    const bumpGrains = mobileOpt ? 2000 : 5500;
    for (let i = 0; i < bumpGrains; i++) {
      const px = ((Math.sin(i * 37.2 + 0.3) * 0.5 + 0.5) * (abSz - 2)) | 0;
      const py = ((Math.cos(i * 61.9 + 0.7) * 0.5 + 0.5) * (abSz - 2)) | 0;
      const v = i % 2 === 0 ? 168 : 88;
      const p = (py * abSz + px) * 4;
      d[p] = v;
      d[p + 1] = v;
      d[p + 2] = v;
    }
    ctx.putImageData(img, 0, 0);
    return track(finalizeTexture(c, aniso, 1, 7, false));
  })();

  // 7. Natural Weathered Garden Flagstone Walkway
  const sidewalk = catalogOnly
    ? dummyTex
    : (() => {
    const swSz = mobileOpt ? 256 : 512;
    const [c, ctx] = makeCanvas(swSz, swSz);
    if (mobileOpt) ctx.scale(0.5, 0.5);
    ctx.fillStyle = '#7c7564';
    ctx.fillRect(0, 0, 512, 512);

    const rows = 5;
    const cols = 3;
    const rh = 512 / rows;
    const cw = 512 / cols;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 === 0 ? 0 : cw * 0.42;
      for (let col = -1; col <= cols; col++) {
        const seed = r * 13 + col * 7;
        const jx = ((seed * 17) % 7) - 3;
        const jy = ((seed * 29) % 7) - 3;
        const shade = ((seed * 11) % 7) * 4 - 12;
        const sx = col * cw + off + 6 + jx;
        const sy = r * rh + 6 + jy;
        const sw = cw - 12 - (Math.abs(seed) % 5);
        const sh = rh - 12 - (Math.abs(seed * 3) % 5);

        ctx.fillStyle = `rgb(${182 + shade}, ${172 + shade}, ${152 + shade})`;
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, sh, 10);
        ctx.fill();

        if (Math.abs(seed) % 3 === 0) {
          ctx.strokeStyle = 'rgba(84, 114, 58, 0.35)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      }
    }

    const imgS = ctx.getImageData(0, 0, swSz, swSz);
    const sd = imgS.data;
    const grainCount = mobileOpt ? 900 : 2400;
    for (let i = 0; i < grainCount; i++) {
      const px = ((Math.sin(i * 23.4) * 0.5 + 0.5) * (swSz - 1)) | 0;
      const py = ((Math.cos(i * 51.8) * 0.5 + 0.5) * (swSz - 1)) | 0;
      const p = (py * swSz + px) * 4;
      const dVal = i % 2 === 0 ? 12 : -14;
      sd[p] = Math.max(0, Math.min(255, sd[p] + dVal));
      sd[p + 1] = Math.max(0, Math.min(255, sd[p + 1] + dVal));
      sd[p + 2] = Math.max(0, Math.min(255, sd[p + 2] + dVal));
    }
    ctx.putImageData(imgS, 0, 0);
    return track(finalizeTexture(c, aniso, 1, 12, true));
  })();

  // 8. Rich architectural oak/teak wood grain with plank seams, cathedral rings, and bump map (1024x1024)
  const wood = (() => {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#97633b';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 1) {
      const plankBand = Math.floor(y / 64);
      const toneShift = ((plankBand * 17) % 5) * 4 - 8;
      ctx.fillStyle = `rgb(${150 + toneShift}, ${99 + Math.round(toneShift * 0.7)}, ${59 + Math.round(toneShift * 0.5)})`;
      ctx.fillRect(0, y, 512, 1);
      const wave = Math.sin(y * 0.08 + plankBand * 1.3) * 8;
      if (y % 4 === 0) {
        ctx.fillStyle = 'rgba(58, 28, 10, 0.14)';
        ctx.fillRect(0, y, 512, 0.9);
      }
      if (y % 64 === 0) {
        ctx.fillStyle = 'rgba(38, 18, 6, 0.44)';
        ctx.fillRect(0, y, 512, 1.8);
      }
      if (y % 18 === 0) {
        ctx.strokeStyle = 'rgba(64, 30, 10, 0.18)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(160, y + wave, 340, y - wave * 0.8, 512, y);
        ctx.stroke();
      }
    }
    // Subtle wood knots
    for (const [kx, ky, kr] of [
      [142, 96, 12],
      [374, 288, 10],
      [218, 416, 14],
    ]) {
      const kGrad = ctx.createRadialGradient(kx, ky, 1, kx, ky, kr);
      kGrad.addColorStop(0, 'rgba(42, 20, 8, 0.55)');
      kGrad.addColorStop(0.6, 'rgba(72, 38, 16, 0.28)');
      kGrad.addColorStop(1, 'rgba(151, 99, 59, 0)');
      ctx.fillStyle = kGrad;
      ctx.beginPath();
      ctx.ellipse(kx, ky, kr * 1.5, kr * 0.7, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    return track(finalizeTexture(c, aniso, 1, 1, true));
  })();

  const woodBump = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#888888';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 1) {
      ctx.fillStyle = y % 5 === 0 ? '#747474' : '#949494';
      ctx.fillRect(0, y, 256, 0.9);
      if (y % 32 === 0) {
        ctx.fillStyle = '#404040';
        ctx.fillRect(0, y, 256, 1.5);
      }
    }
    return track(finalizeTexture(c, aniso, 1, 1, false));
  })();

  // 8a. Deeply furrowed organic tree bark texture + companion normal-feel bump map
  const bark = (() => {
    const bkSz = mobileOpt ? 256 : 512;
    const [c, ctx] = makeCanvas(bkSz, bkSz);
    if (mobileOpt) ctx.scale(0.5, 0.5);
    ctx.fillStyle = '#4e3523';
    ctx.fillRect(0, 0, 512, 512);
    // Vertical fibrous grain gradient streaks
    const streakCount = mobileOpt ? 340 : 620;
    for (let i = 0; i < streakCount; i++) {
      const x = (Math.sin(i * 19.7 + 0.3) * 0.5 + 0.5) * 512;
      const y = (Math.cos(i * 31.1 + 0.9) * 0.5 + 0.5) * 512;
      const h = 38 + (i % 6) * 22;
      const w = 3.2 + (i % 4) * 2.0;
      ctx.fillStyle =
        i % 4 === 0
          ? 'rgba(28, 16, 9, 0.54)'
          : i % 4 === 1
            ? 'rgba(112, 84, 58, 0.38)'
            : i % 4 === 2
              ? 'rgba(72, 74, 46, 0.30)'
              : 'rgba(138, 110, 82, 0.22)';
      ctx.beginPath();
      ctx.ellipse(x, y, w * 0.6, h * 0.5, ((i % 3) - 1) * 0.04, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fine horizontal bark lenticels & lichen flecks
    const lenticelCount = mobileOpt ? 80 : 140;
    for (let i = 0; i < lenticelCount; i++) {
      const lx = (Math.sin(i * 53.3) * 0.5 + 0.5) * 512;
      const ly = (Math.cos(i * 17.9) * 0.5 + 0.5) * 512;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(98, 122, 74, 0.28)' : 'rgba(24, 14, 8, 0.45)';
      ctx.fillRect(lx, ly, 7 + (i % 5) * 3, 1.4);
    }
    return track(finalizeTexture(c, aniso, 2, 3, true));
  })();

  const barkBump = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 420; i++) {
      const x = (Math.sin(i * 19.7 + 0.3) * 0.5 + 0.5) * 256;
      const y = (Math.cos(i * 31.1 + 0.9) * 0.5 + 0.5) * 256;
      const h = 20 + (i % 5) * 14;
      const w = 1.6 + (i % 3) * 1.4;
      ctx.fillStyle = i % 2 === 0 ? '#303030' : '#c8c8c8';
      ctx.fillRect(x, y, w, h);
    }
    return track(finalizeTexture(c, aniso, 2, 3, false));
  })();

  // 8a-bis. Paper birch silver-white bark with dark horizontal lenticel markings
  const birchBark = catalogOnly
    ? dummyTex
    : (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#ddd7ce';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 80; i++) {
      const y = (i * 11.3) % 256;
      const x = (Math.sin(i * 29.1) * 0.5 + 0.5) * 240;
      const len = 18 + (i % 5) * 12;
      ctx.fillStyle = i % 4 === 0 ? 'rgba(40, 34, 30, 0.78)' : 'rgba(72, 62, 54, 0.42)';
      ctx.beginPath();
      ctx.ellipse(x, y, len * 0.5, 1.6 + (i % 2) * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return track(finalizeTexture(c, aniso, 1, 3, true));
  })();

  // Helper to paint realistic pointed leaf with central midrib & lateral veins
  const paintBotanicalLeaf = (
    ctx: CanvasRenderingContext2D,
    len: number,
    wid: number,
    baseCol: string,
    tipCol: string,
    veinCol: string
  ) => {
    const grad = ctx.createLinearGradient(-len, 0, len, 0);
    grad.addColorStop(0, baseCol);
    grad.addColorStop(1, tipCol);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-len, 0);
    ctx.quadraticCurveTo(0, -wid, len, 0);
    ctx.quadraticCurveTo(0, wid, -len, 0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = veinCol;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-len * 0.85, 0);
    ctx.lineTo(len * 0.82, 0);
    for (let v = -2; v <= 2; v++) {
      const vx = v * len * 0.24;
      ctx.moveTo(vx, 0);
      ctx.lineTo(vx + len * 0.14, -wid * 0.52);
      ctx.moveTo(vx, 0);
      ctx.lineTo(vx + len * 0.14, wid * 0.52);
    }
    ctx.stroke();
  };

  // 8ab. High-resolution alpha-cutout botanical oak/broadleaf spray texture (pointed veined leaves)
  const foliageSz = mobileOpt ? 320 : 512;
  const foliageScale = foliageSz / 512;

  const leafFoliage = catalogOnly
    ? dummyTex
    : (() => {
    const [c, ctx] = makeCanvas(foliageSz, foliageSz);
    if (foliageScale !== 1) ctx.scale(foliageScale, foliageScale);
    ctx.clearRect(0, 0, 512, 512);
    const tones: Array<[string, string]> = [
      ['#224c1a', '#3a7229'],
      ['#2b5d20', '#4d8a35'],
      ['#366e28', '#63a342'],
      ['#1b3d14', '#2e5d21'],
      ['#41792c', '#74b349'],
    ];
    // Subtle twig stems inside the leaf spray cluster
    ctx.strokeStyle = 'rgba(72, 50, 32, 0.55)';
    ctx.lineWidth = 3;
    for (let b = 0; b < 5; b++) {
      const ba = (b / 5) * Math.PI * 2 + 0.3;
      ctx.beginPath();
      ctx.moveTo(256, 256);
      ctx.lineTo(256 + Math.cos(ba) * 145, 256 + Math.sin(ba) * 145);
      ctx.stroke();
    }
    const leafCount = mobileOpt ? 96 : 120;
    for (let i = 0; i < leafCount; i++) {
      const a = i * 2.39996;
      const rad = Math.sqrt((i + 1) / leafCount) * 196;
      const lx = 256 + Math.cos(a) * rad;
      const ly = 256 + Math.sin(a) * rad;
      const lw = 24 + (i % 5) * 6;
      const lh = 13 + (i % 3) * 4;
      const [baseC, tipC] = tones[i % tones.length];
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(a + (i % 5) * 0.28);
      paintBotanicalLeaf(ctx, lw, lh, baseC, tipC, 'rgba(20, 44, 14, 0.35)');
      ctx.restore();
    }
    return track(finalizeTexture(c, aniso, 1, 1, true, true));
  })();

  // 8ac. Deep-green columnar cypress/pine needle scale spray texture
  const cypressFoliage = (() => {
    const [c, ctx] = makeCanvas(foliageSz, foliageSz);
    if (foliageScale !== 1) ctx.scale(foliageScale, foliageScale);
    ctx.clearRect(0, 0, 512, 512);
    const tones = ['#1a3c24', '#214d2c', '#2a5f35', '#15311d', '#34713f'];
    const needleCount = mobileOpt ? 120 : 165;
    for (let i = 0; i < needleCount; i++) {
      const a = i * 2.39996;
      const rad = Math.sqrt((i + 1) / needleCount) * 204;
      const lx = 256 + Math.cos(a) * rad;
      const ly = 256 + Math.sin(a) * rad;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(-Math.PI / 2 + ((i % 7) - 3) * 0.18);
      ctx.fillStyle = tones[i % tones.length];
      ctx.beginPath();
      ctx.moveTo(0, -28 - (i % 3) * 6);
      ctx.quadraticCurveTo(10, 0, 3, 22);
      ctx.lineTo(-3, 22);
      ctx.quadraticCurveTo(-10, 0, 0, -28 - (i % 3) * 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    return track(finalizeTexture(c, aniso, 1, 1, true, true));
  })();

  // 8ad. Silvery Mediterranean olive-tree slender lanceolate leaf spray texture
  const oliveFoliage = (() => {
    const [c, ctx] = makeCanvas(foliageSz, foliageSz);
    if (foliageScale !== 1) ctx.scale(foliageScale, foliageScale);
    ctx.clearRect(0, 0, 512, 512);
    const tones: Array<[string, string]> = [
      ['#465c42', '#7d9375'],
      ['#556c50', '#96ab8e'],
      ['#3b4e38', '#687f62'],
      ['#637a5d', '#aec0a5'],
    ];
    const leafCount = mobileOpt ? 105 : 140;
    for (let i = 0; i < leafCount; i++) {
      const a = i * 2.39996;
      const rad = Math.sqrt((i + 1) / leafCount) * 195;
      const lx = 256 + Math.cos(a) * rad;
      const ly = 256 + Math.sin(a) * rad;
      const [baseC, tipC] = tones[i % tones.length];
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(a + (i % 4) * 0.4);
      paintBotanicalLeaf(ctx, 28 + (i % 4) * 5, 7 + (i % 2) * 2.5, baseC, tipC, 'rgba(218, 228, 212, 0.35)');
      ctx.restore();
    }
    return track(finalizeTexture(c, aniso, 1, 1, true, true));
  })();

  // 8b. Architectural terracotta clay roof shingle courses (512x512)
  const roofShingle = catalogOnly
    ? dummyTex
    : (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#8b4534';
    ctx.fillRect(0, 0, 256, 256);
    const rows = 8;
    const cols = 6;
    const rh = 256 / rows;
    const cw = 256 / cols;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 === 0 ? 0 : cw * 0.5;
      for (let col = -1; col <= cols; col++) {
        const shade = ((r * 5 + col * 11) % 5) * 4 - 8;
        ctx.fillStyle = `rgb(${144 + shade}, ${72 + shade}, ${54 + shade})`;
        ctx.fillRect(col * cw + off + 1, r * rh + 1, cw - 2, rh - 2);
      }
      ctx.fillStyle = 'rgba(30, 12, 8, 0.24)';
      ctx.fillRect(0, r * rh + rh - 2.5, 256, 2.5);
    }
    return track(finalizeTexture(c, aniso, 3, 2, true));
  })();

  // 9. Multi-layered architectural plaster & stucco PBR set (warm sunlit Khartoum limestone finish)
  const plasterAlbedo = catalogOnly
    ? dummyTex
    : (() => {
    const plSz = mobileOpt ? 256 : 512;
    const [c, ctx] = makeCanvas(plSz, plSz);
    if (mobileOpt) ctx.scale(0.5, 0.5);
    ctx.fillStyle = '#d3c8b7';
    ctx.fillRect(0, 0, 512, 512);
    // Subtle vertical sun-fade & soft lower dust/contact patina
    const pat = ctx.createLinearGradient(0, 0, 0, 512);
    pat.addColorStop(0, 'rgba(244, 238, 228, 0.18)');
    pat.addColorStop(0.28, 'rgba(214, 204, 188, 0.0)');
    pat.addColorStop(0.76, 'rgba(176, 162, 142, 0.10)');
    pat.addColorStop(1, 'rgba(136, 118, 96, 0.28)');
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, 512, 512);
    // Subtle vertical paint-roller / humidity wash bands (breaks sterile cartoon flatness)
    for (let i = 0; i < (mobileOpt ? 18 : 32); i++) {
      const x = (Math.sin(i * 37.3 + 0.4) * 0.5 + 0.5) * 512;
      const bw = 18 + (i % 5) * 14;
      const vg = ctx.createLinearGradient(x, 0, x, 512);
      vg.addColorStop(0, i % 2 === 0 ? 'rgba(156, 142, 122, 0.07)' : 'rgba(242, 236, 226, 0.06)');
      vg.addColorStop(0.55, 'rgba(180, 168, 150, 0.02)');
      vg.addColorStop(1, i % 3 === 0 ? 'rgba(132, 116, 94, 0.11)' : 'rgba(160, 146, 126, 0.04)');
      ctx.fillStyle = vg;
      ctx.fillRect(x - bw * 0.5, 0, bw, 512);
    }
    // Organic troweled plaster mottling & broad uneven coat patches
    const mottles = mobileOpt ? 96 : 190;
    for (let i = 0; i < mottles; i++) {
      const px = (Math.sin(i * 29.7 + 0.3) * 0.5 + 0.5) * 512;
      const py = (Math.cos(i * 41.3 + 0.9) * 0.5 + 0.5) * 512;
      const r = 16 + (i % 7) * 15;
      const g = ctx.createRadialGradient(px, py, 2, px, py, r);
      g.addColorStop(
        0,
        i % 3 === 0
          ? 'rgba(244, 238, 226, 0.16)'
          : i % 5 === 0
            ? 'rgba(148, 134, 114, 0.16)'
            : 'rgba(172, 158, 138, 0.14)'
      );
      g.addColorStop(1, 'rgba(212, 202, 185, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Hand-finished trowel arcs & delicate subtle plaster ridges
    ctx.lineCap = 'round';
    for (let i = 0; i < (mobileOpt ? 28 : 54); i++) {
      const x = (Math.sin(i * 19.3 + 1.1) * 0.5 + 0.5) * 512;
      const y = (Math.cos(i * 31.7 + 0.7) * 0.5 + 0.5) * 512;
      const r = 18 + (i % 6) * 11;
      const a0 = (i % 6) * 0.7;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(138, 124, 106, 0.13)' : 'rgba(248, 243, 234, 0.12)';
      ctx.lineWidth = i % 4 === 0 ? 2.0 : 1.1;
      ctx.beginPath();
      ctx.arc(x, y, r, a0, a0 + 1.35);
      ctx.stroke();
    }
    // Hairline plaster settling micro-veins (very faint, authentic lived-in masonry feel)
    ctx.strokeStyle = 'rgba(122, 110, 94, 0.14)';
    ctx.lineWidth = 0.85;
    for (let i = 0; i < (mobileOpt ? 5 : 9); i++) {
      let cx = (Math.sin(i * 61.7 + 2.1) * 0.5 + 0.5) * 512;
      let cy = (Math.cos(i * 47.3 + 0.8) * 0.5 + 0.5) * 512;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 4; s++) {
        cx += Math.sin(i * 13.1 + s * 2.7) * 16;
        cy += 8 + Math.cos(i * 9.4 + s * 3.1) * 12;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
    // Fine sandy mineral stucco speckles & subtle tonal pores
    const imgP = ctx.getImageData(0, 0, plSz, plSz);
    const pd = imgP.data;
    const pGrains = mobileOpt ? 3400 : 8800;
    for (let i = 0; i < pGrains; i++) {
      const px = ((Math.sin(i * 17.1 + i * 0.013) * 0.5 + 0.5) * (plSz - 1)) | 0;
      const py = ((Math.cos(i * 53.7 + i * 0.021) * 0.5 + 0.5) * (plSz - 1)) | 0;
      const p = (py * plSz + px) * 4;
      const d = i % 3 === 0 ? 13 : i % 7 === 0 ? -20 : -12;
      pd[p] = Math.max(0, Math.min(255, pd[p] + d));
      pd[p + 1] = Math.max(0, Math.min(255, pd[p + 1] + d));
      pd[p + 2] = Math.max(0, Math.min(255, pd[p + 2] + d));
    }
    ctx.putImageData(imgP, 0, 0);
    return track(finalizeTexture(c, aniso, 2, 1.5, true));
  })();

  const stuccoBump = catalogOnly
    ? dummyTex
    : (() => {
    const sbSz = mobileOpt ? 256 : 512;
    const [c, ctx] = makeCanvas(sbSz, sbSz);
    if (mobileOpt) ctx.scale(0.5, 0.5);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 512, 512);
    const lumps = mobileOpt ? 64 : 128;
    for (let i = 0; i < lumps; i++) {
      const px = (Math.sin(i * 23.1) * 0.5 + 0.5) * 512;
      const py = (Math.cos(i * 37.9) * 0.5 + 0.5) * 512;
      const r = 14 + (i % 6) * 12;
      const g = ctx.createRadialGradient(px, py, 2, px, py, r);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(182,182,182,0.28)' : 'rgba(78,78,78,0.28)');
      g.addColorStop(1, 'rgba(128,128,128,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Tactile trowel scrape ridges in relief map
    ctx.lineCap = 'round';
    for (let i = 0; i < (mobileOpt ? 24 : 46); i++) {
      const x = (Math.sin(i * 19.3 + 1.1) * 0.5 + 0.5) * 512;
      const y = (Math.cos(i * 31.7 + 0.7) * 0.5 + 0.5) * 512;
      const a0 = (i % 6) * 0.7;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(195,195,195,0.28)' : 'rgba(65,65,65,0.26)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(x, y, 18 + (i % 6) * 11, a0, a0 + 1.35);
      ctx.stroke();
    }
    const imgB = ctx.getImageData(0, 0, sbSz, sbSz);
    const bd = imgB.data;
    const sbGrains = mobileOpt ? 3800 : 10800;
    for (let i = 0; i < sbGrains; i++) {
      const px = ((Math.sin(i * 17.1 + i * 0.013) * 0.5 + 0.5) * (sbSz - 1)) | 0;
      const py = ((Math.cos(i * 53.7 + i * 0.021) * 0.5 + 0.5) * (sbSz - 1)) | 0;
      const p = (py * sbSz + px) * 4;
      const v = i % 2 === 0 ? 176 : 82;
      bd[p] = v;
      bd[p + 1] = v;
      bd[p + 2] = v;
    }
    ctx.putImageData(imgB, 0, 0);
    return track(finalizeTexture(c, aniso, 2, 1.5, false));
  })();

  const plasterRough = catalogOnly
    ? dummyTex
    : (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#e0e0e0';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 240; i++) {
      const x = (Math.sin(i * 27.4) * 0.5 + 0.5) * 256;
      const y = (Math.cos(i * 19.8) * 0.5 + 0.5) * 256;
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(252,252,252,0.34)' : i % 2 === 0 ? 'rgba(222,222,222,0.30)' : 'rgba(182,182,182,0.32)';
      ctx.beginPath();
      ctx.arc(x, y, 8 + (i % 6) * 5, 0, Math.PI * 2);
      ctx.fill();
    }
    return track(finalizeTexture(c, aniso, 2, 1.5, false));
  })();

  // 9b. Architectural clinic acoustic wainscot wall paneling (256x256, subtle panel variation & lower patina)
  const wainscotAlbedo = catalogOnly
    ? dummyTex
    : (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#205b86';
    ctx.fillRect(0, 0, 256, 256);
    const panels = 4;
    const pw = 256 / panels;
    for (let p = 0; p < panels; p++) {
      const px = p * pw;
      const shift = ((p * 7) % 5) - 2;
      const g = ctx.createLinearGradient(px, 0, px + pw, 0);
      g.addColorStop(0, `rgb(${24 + shift}, ${72 + shift}, ${107 + shift})`);
      g.addColorStop(0.08, `rgb(${39 + shift}, ${104 + shift}, ${152 + shift})`);
      g.addColorStop(0.92, `rgb(${33 + shift}, ${93 + shift}, ${137 + shift})`);
      g.addColorStop(1, `rgb(${19 + shift}, ${58 + shift}, ${87 + shift})`);
      ctx.fillStyle = g;
      ctx.fillRect(px, 0, pw, 256);
    }
    // Subtle lower-wall wear & top-rail shadow wash so paneling feels real, never flat digital stripes
    const vg = ctx.createLinearGradient(0, 0, 0, 256);
    vg.addColorStop(0, 'rgba(6, 22, 38, 0.24)');
    vg.addColorStop(0.14, 'rgba(20, 62, 92, 0.0)');
    vg.addColorStop(0.76, 'rgba(20, 62, 92, 0.0)');
    vg.addColorStop(1, 'rgba(8, 22, 36, 0.30)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, 256, 256);
    // Faint organic matte mottling + micro scuffing
    for (let i = 0; i < 42; i++) {
      const x = (Math.sin(i * 31.3) * 0.5 + 0.5) * 256;
      const y = (Math.cos(i * 23.9) * 0.5 + 0.5) * 256;
      const r = 10 + (i % 5) * 7;
      const mg = ctx.createRadialGradient(x, y, 1, x, y, r);
      mg.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(4,16,28,0.06)');
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 2400; i++) {
      const x = (Math.sin(i * 17.7) * 0.5 + 0.5) * 256;
      const y = (Math.cos(i * 43.3) * 0.5 + 0.5) * 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(x, y, 1.0, 1.0);
    }
    return track(finalizeTexture(c, aniso, 3, 1, true));
  })();

  const wainscotBump = catalogOnly
    ? dummyTex
    : (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#dcdcdc';
    ctx.fillRect(0, 0, 256, 256);
    const pw = 64;
    for (let p = 0; p < 4; p++) {
      ctx.fillStyle = '#404040';
      ctx.fillRect(p * pw, 0, 2.5, 256);
      ctx.fillStyle = '#f2f2f2';
      ctx.fillRect(p * pw + 2.5, 0, 1.5, 256);
    }
    return track(finalizeTexture(c, aniso, 3, 1, false));
  })();

  // 9c. Brushed stainless / anodized aluminum directional streaks bump (256x256)
  const brushedMetalBump = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 1) {
      const v = 116 + ((Math.sin(y * 13.7) * 0.5 + 0.5) * 24) | 0;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, 256, 1);
    }
    return track(finalizeTexture(c, aniso, 2, 2, false));
  })();

  // 9d. Anti-aliased linen/twill textile weave bump
  const fabricWeaveBump = (() => {
    const size = mobileOpt ? 256 : 512;
    const [c, ctx] = makeCanvas(size, size);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      const tone = 128 + Math.round(Math.sin((y / 2) * Math.PI) * 14);
      ctx.fillStyle = `rgba(${tone},${tone},${tone},0.35)`;
      ctx.fillRect(0, y, size, 1);
    }
    for (let x = 0; x < size; x += 2) {
      const tone = 128 + Math.round(Math.cos((x / 2) * Math.PI) * 14);
      ctx.fillStyle = `rgba(${tone},${tone},${tone},0.30)`;
      ctx.fillRect(x, 0, 1, size);
    }
    return track(finalizeTexture(c, aniso, 6, 6, false));
  })();

  // 9e. Pebbled medical vinyl / upholstery leather bump (256x256)
  const leatherBump = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    const imgL = ctx.createImageData(256, 256);
    const ld = imgL.data;
    ld.fill(255);
    for (let i = 0; i < 256 * 256; i++) {
      const p = i * 4;
      ld[p] = 124;
      ld[p + 1] = 124;
      ld[p + 2] = 124;
    }
    for (let i = 0; i < 1800; i++) {
      const cx = ((Math.sin(i * 31.3 + 0.2) * 0.5 + 0.5) * 254) | 0;
      const cy = ((Math.cos(i * 47.7 + 0.8) * 0.5 + 0.5) * 254) | 0;
      const delta = i % 2 === 0 ? 18 : -16;
      for (let oy = 0; oy < 2; oy++) {
        for (let ox = 0; ox < 2; ox++) {
          const p = ((cy + oy) * 256 + (cx + ox)) * 4;
          const v = Math.max(0, Math.min(255, ld[p] + delta));
          ld[p] = v;
          ld[p + 1] = v;
          ld[p + 2] = v;
        }
      }
    }
    ctx.putImageData(imgL, 0, 0);
    return track(finalizeTexture(c, aniso, 4, 4, false));
  })();

  // 9f. Natural human skin micro-pore & tonal variation map (256x256)
  const skinMicroMap = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#fdfaf8';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 90; i++) {
      const x = (Math.sin(i * 19.1) * 0.5 + 0.5) * 256;
      const y = (Math.cos(i * 37.3) * 0.5 + 0.5) * 256;
      const r = 24 + (i % 5) * 7;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(255, 250, 246, 0.08)' : 'rgba(238, 224, 215, 0.08)');
      g.addColorStop(1, 'rgba(253,250,248,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fine close-up skin micro-pores
    for (let p = 0; p < 520; p++) {
      const px = ((Math.sin(p * 12.9898) * 43758.5453) % 1 + 1) % 1 * 256;
      const py = ((Math.sin(p * 78.233) * 19341.231) % 1 + 1) % 1 * 256;
      ctx.fillStyle = p % 2 === 0 ? 'rgba(218, 198, 186, 0.14)' : 'rgba(255, 252, 249, 0.10)';
      ctx.fillRect(px, py, 1.1, 1.1);
    }
    return track(finalizeTexture(c, aniso, 2, 2, true));
  })();

  const skinRoughMap = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#989898'; // ~0.59 natural semi-matte skin for realistic close-up lighting
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 140; i++) {
      const x = (Math.sin(i * 23.3) * 0.5 + 0.5) * 256;
      const y = (Math.cos(i * 41.9) * 0.5 + 0.5) * 256;
      const g = ctx.createRadialGradient(x, y, 2, x, y, 16);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(138,138,138,0.22)' : 'rgba(164,164,164,0.22)');
      g.addColorStop(1, 'rgba(152,152,152,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.fill();
    }
    return track(finalizeTexture(c, aniso, 2, 2, false));
  })();

  // 9g. Seamless multi-octave water ripple normal map (256x256)
  const waterNormal = catalogOnly
    ? dummyTex
    : (() => {
    const size = 256;
    const [c, ctx] = makeCanvas(size, size);
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const hAt = (x: number, y: number) => {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      return (
        Math.sin(u * 3 + v * 2) * 0.35 +
        Math.cos(u * 5 - v * 4) * 0.25 +
        Math.sin(u * 9 + v * 7) * 0.16 +
        Math.cos(u * 13 - v * 11) * 0.08
      );
    };
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = hAt(x + 1, y) - hAt(x - 1, y);
        const dy = hAt(x, y + 1) - hAt(x, y - 1);
        const nx = -dx * 1.4;
        const ny = -dy * 1.4;
        const nz = 1.0;
        const inv = 1 / Math.hypot(nx, ny, nz);
        const idx = (y * size + x) * 4;
        data[idx] = Math.round((nx * inv * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return track(finalizeTexture(c, aniso, 2, 2, false));
  })();

  // 9h. Woven clinical reception rug pattern (512x256)
  const rugPattern = (() => {
    const [c, ctx] = makeCanvas(512, 256);
    ctx.fillStyle = '#1b3b5c';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#dbe4ee';
    ctx.fillRect(18, 16, 476, 224);
    ctx.fillStyle = '#0f6a82';
    ctx.fillRect(36, 30, 440, 196);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(52, 42, 408, 172);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(256, 62);
    ctx.lineTo(340, 128);
    ctx.lineTo(256, 194);
    ctx.lineTo(172, 128);
    ctx.closePath();
    ctx.stroke();
    for (let y = 0; y < 256; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(0, y, 512, 1);
    }
    return track(finalizeTexture(c, aniso, 1, 1, true, true));
  })();

  // 10. Soft radial contact AO shadow decal (256x256 smooth falloff)
  const contactShadow = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.scale(2, 2);
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0, 'rgba(10, 20, 35, 0.42)');
    grad.addColorStop(0.55, 'rgba(10, 20, 35, 0.18)');
    grad.addColorStop(1, 'rgba(10, 20, 35, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    return track(finalizeTexture(c, aniso, 1, 1, true, true));
  })();

  // 11. Reception back wall THERASON architectural panel (hi-DPI print)
  const therasonWall = catalogOnly
    ? dummyTex
    : (() => {
    const W = 2048;
    const H = 576;
    const [c, ctx] = makeCanvas(W, H);

    const drawTherasonWall = (img?: HTMLImageElement) => {
      ctx.save();
      ctx.clearRect(0, 0, W, H);

      // Transparent background — centered emblem logo + Powered by طاهر محمد ONLY (no signboard box or borders)
      const bSize = 310;
      const bx = (W - bSize) * 0.5;
      const by = 40;
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = '#1d63ed';
      ctx.beginPath();
      ctx.roundRect(bx, by, bSize, bSize, 62);
      ctx.fill();
      ctx.restore();
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(bx + 10, by + 10, bSize - 20, bSize - 20, 52);
        ctx.clip();
        ctx.drawImage(img, bx + 10, by + 10, bSize - 20, bSize - 20);
        ctx.restore();
      } else {
        drawTherasonMark(ctx, W * 0.5, by + bSize * 0.52, 6.6, '#ffffff', '#16c762');
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.roundRect(bx, by, bSize, bSize, 62);
      ctx.stroke();

      // Subtle accent underline
      const divGrad = ctx.createLinearGradient(640, 0, W - 640, 0);
      divGrad.addColorStop(0, 'rgba(2, 132, 199, 0.08)');
      divGrad.addColorStop(0.5, '#0284c7');
      divGrad.addColorStop(1, 'rgba(29, 78, 216, 0.08)');
      ctx.fillStyle = divGrad;
      ctx.fillRect(640, 388, W - 1280, 6);

      // Crisp dark-blue credit line directly on light plaster wall
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 98px "Cairo", "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
      ctx.fillText('Powered by طاهر محمد', W * 0.5 + 2, 474 + 4);
      const nameGrad = ctx.createLinearGradient(W * 0.5 - 520, 420, W * 0.5 + 520, 530);
      nameGrad.addColorStop(0, '#0c4a6e');
      nameGrad.addColorStop(0.5, '#0369a1');
      nameGrad.addColorStop(1, '#1e3a8a');
      ctx.fillStyle = nameGrad;
      ctx.fillText('Powered by طاهر محمد', W * 0.5, 474);

      ctx.restore();
    };

    let loadedWallLogoImg: HTMLImageElement | undefined;
    drawTherasonWall();
    const tex = track(finalizeTexture(c, aniso, 1, 1, true, true));
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;

    if (typeof Image !== 'undefined') {
      const wImg = new Image();
      wImg.onload = () => {
        if (disposed) return;
        loadedWallLogoImg = wImg;
        drawTherasonWall(loadedWallLogoImg);
        tex.needsUpdate = true;
      };
      wImg.src = '/assets/aistudio/IMG_20261218_233603_122_330a8c6f.jpg';
    }

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (disposed) return;
        drawTherasonWall(loadedWallLogoImg);
        tex.needsUpdate = true;
      });
    }

    return tex;
  })();

  // 11b. West Wall Carved/Engraved Bas-Relief Inscription ("POWERED BY | طــاهـر محمد")
  // Rendered with transparent background + inner chisel shadows + sunlit bottom-right lip + paired bumpMap
  const W_ENG = 2048;
  const H_ENG = 384;
  const drawEngravedGlyphLayout = (
    targetCtx: CanvasRenderingContext2D,
    mode: 'color' | 'bump'
  ) => {
    const prefixText = 'POWERED BY';
    const nameText = 'ط\u0640\u0640اه\u0640ر محمد';
    const midY = H_ENG * 0.51;

    targetCtx.font = '700 46px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    const prefixW = targetCtx.measureText(prefixText).width;
    targetCtx.font = '800 176px "Cairo", "Tahoma", Arial, sans-serif';
    const nameW = targetCtx.measureText(nameText).width;

    const divGap = 54;
    const totalW = prefixW + divGap + nameW;
    const startX = (W_ENG - totalW) * 0.5;
    const rightAnchor = startX + totalW;
    const divX = startX + prefixW + divGap * 0.5;

    const stampTextPass = (
      dx: number,
      dy: number,
      fillStyle: string,
      alpha = 1,
      strokeStyle?: string,
      lineWidth = 0
    ) => {
      targetCtx.save();
      targetCtx.globalAlpha = alpha;
      targetCtx.textBaseline = 'middle';
      targetCtx.fillStyle = fillStyle;
      if (strokeStyle && lineWidth > 0) {
        targetCtx.strokeStyle = strokeStyle;
        targetCtx.lineWidth = lineWidth;
        targetCtx.lineJoin = 'round';
      }

      // Left English prefix
      targetCtx.direction = 'ltr';
      targetCtx.textAlign = 'left';
      targetCtx.font = '700 46px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
      if (strokeStyle && lineWidth > 0) targetCtx.strokeText(prefixText, startX + dx, midY + 4 + dy);
      targetCtx.fillText(prefixText, startX + dx, midY + 4 + dy);

      // Chiseled vertical separator groove
      targetCtx.fillRect(divX - 2 + dx, 118 + dy, 4, H_ENG - 236);

      // Thin recessed architectural underline spanning cleanly under the Arabic name
      targetCtx.fillRect(divX + 26 + dx, H_ENG - 68 + dy, nameW - 10, 4);

      // Right dominant bold Arabic name
      targetCtx.direction = 'rtl';
      targetCtx.textAlign = 'right';
      targetCtx.font = '800 176px "Cairo", "Tahoma", Arial, sans-serif';
      if (strokeStyle && lineWidth > 0) targetCtx.strokeText(nameText, rightAnchor + dx, midY - 6 + dy);
      targetCtx.fillText(nameText, rightAnchor + dx, midY - 6 + dy);
      targetCtx.restore();
    };

    if (mode === 'bump') {
      // Flat raised wall plaster = bright (228), carved recessed letters = deep dark groove (32)
      targetCtx.fillStyle = '#e4e4e4';
      targetCtx.fillRect(0, 0, W_ENG, H_ENG);
      stampTextPass(0, 0, '#787878', 0.65, '#969696', 8); // chamfered outer bevel
      stampTextPass(0, 0, '#1e1e1e', 1.0); // deep inner carved floor
      return;
    }

    targetCtx.clearRect(0, 0, W_ENG, H_ENG);
    // 1) Sunlit bottom-right lower chisel lip catching clinic light
    stampTextPass(4, 4, 'rgba(255, 253, 248, 0.92)', 1);
    // 2) Subtle soft plaster depression halo around edges
    stampTextPass(-1, -1, 'rgba(30, 44, 62, 0.24)', 1, 'rgba(30, 44, 62, 0.22)', 8);
    // 3) Deep upper-left shadow wall inside each carved groove
    stampTextPass(-3, -4, 'rgba(11, 24, 40, 0.78)', 1);
    // 4) Recessed mineral-slate plaster engraving body (reads crisply from distance while staying matte & carved!)
    stampTextPass(0, 0, '#1e3650', 0.92);
    // 5) Subtle soft upper inner ambient crease inside the bottom of the carve
    stampTextPass(2, 2, 'rgba(218, 224, 232, 0.16)', 1);
  };

  let bumpTexRef: THREE.CanvasTexture | null = null;
  let bumpCanvasRef: HTMLCanvasElement | null = null;
  let bumpCtxRef: CanvasRenderingContext2D | null = null;

  const poweredByWallBump = catalogOnly
    ? dummyTex
    : (() => {
        const [c, ctx] = makeCanvas(W_ENG, H_ENG);
        bumpCanvasRef = c;
        bumpCtxRef = ctx;
        drawEngravedGlyphLayout(ctx, 'bump');
        const tex = track(finalizeTexture(c, aniso, 1, 1, false, true));
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = true;
        bumpTexRef = tex;
        return tex;
      })();

  const poweredByWall = catalogOnly
    ? dummyTex
    : (() => {
        const [c, ctx] = makeCanvas(W_ENG, H_ENG);
        drawEngravedGlyphLayout(ctx, 'color');
        const tex = track(finalizeTexture(c, aniso, 1, 1, true, true));
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = true;

        if (typeof document !== 'undefined' && document.fonts?.ready) {
          document.fonts.ready.then(() => {
            if (disposed) return;
            drawEngravedGlyphLayout(ctx, 'color');
            tex.needsUpdate = true;
            if (bumpCtxRef && bumpTexRef && bumpCanvasRef) {
              drawEngravedGlyphLayout(bumpCtxRef, 'bump');
              bumpTexRef.needsUpdate = true;
            }
          });
        }

        return tex;
      })();

  // 12. Outdoor clinic vertical pylon monument texture (portrait 2:3: 2048x3072 desktop, 1360x2040 mobile)
  // Ultra-clear high-contrast royal-blue architectural design matching the official clinic logo,
  // smart multi-line wrapping for long clinic names, crisp specialties panel, and razor-sharp distant readability.
  let currentMonumentTitle = 'عيادة د. demo';
  let redrawMonument: ((nextTitle: string) => void) | null = null;
  const therasonMonument = (() => {
    const W = mobileOpt ? 1360 : 2048;
    const H = mobileOpt ? 2040 : 3072;
    const [c, ctx] = makeCanvas(W, H);
    const BASE_W = 1024;
    const BASE_H = 1536;

    const seeded = (n: number) => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
      return s - Math.floor(s);
    };

    const drawSpecialtyIcon = (
      kind: 'rehab' | 'ortho' | 'neuro' | 'elderly' | 'postop' | 'peds',
      cx: number,
      cy: number,
      col = '#ffffff'
    ) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5.6;

      if (kind === 'rehab') {
        ctx.beginPath();
        ctx.arc(8, -22, 7.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(4, -12);
        ctx.lineTo(-4, 4);
        ctx.lineTo(-19, 18);
        ctx.moveTo(-4, 4);
        ctx.lineTo(13, 7);
        ctx.lineTo(19, 23);
        ctx.moveTo(2, -7);
        ctx.lineTo(18, -3);
        ctx.moveTo(2, -7);
        ctx.lineTo(-15, -13);
        ctx.stroke();
      } else if (kind === 'ortho') {
        ctx.lineWidth = 5.2;
        ctx.beginPath();
        ctx.moveTo(-8, -25);
        ctx.lineTo(-8, -8);
        ctx.quadraticCurveTo(-16, -3, -9, 2);
        ctx.moveTo(8, -25);
        ctx.lineTo(8, -8);
        ctx.quadraticCurveTo(16, -3, 9, 2);
        ctx.moveTo(-8, 25);
        ctx.lineTo(-8, 9);
        ctx.quadraticCurveTo(-15, 6, -8, 3);
        ctx.moveTo(8, 25);
        ctx.lineTo(8, 9);
        ctx.quadraticCurveTo(15, 6, 8, 3);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, 2.5, 7, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'neuro') {
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.arc(-9, -6, 10.5, Math.PI * 0.45, Math.PI * 1.55);
        ctx.arc(-8, 8, 9.5, Math.PI * 0.55, Math.PI * 1.45);
        ctx.moveTo(0, -18);
        ctx.lineTo(0, 19);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(9, -6, 10.5, -Math.PI * 0.55, Math.PI * 0.55);
        ctx.arc(8, 8, 9.5, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-2, -18);
        ctx.quadraticCurveTo(-15, -21, -16, -11);
        ctx.moveTo(2, -18);
        ctx.quadraticCurveTo(15, -21, 16, -11);
        ctx.moveTo(-2, 18);
        ctx.quadraticCurveTo(-13, 21, -15, 13);
        ctx.moveTo(2, 18);
        ctx.quadraticCurveTo(13, 21, 15, 13);
        ctx.stroke();
      } else if (kind === 'elderly') {
        ctx.beginPath();
        ctx.arc(-6, -21, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-6, -12);
        ctx.lineTo(-2, 4);
        ctx.lineTo(-10, 23);
        ctx.moveTo(-2, 4);
        ctx.lineTo(7, 23);
        ctx.moveTo(-3, -7);
        ctx.lineTo(13, 0);
        ctx.lineWidth = 4.8;
        ctx.moveTo(15, 1);
        ctx.lineTo(18, 23);
        ctx.moveTo(10.5, 1);
        ctx.quadraticCurveTo(14, -4.5, 17.5, 1);
        ctx.stroke();
      } else if (kind === 'postop') {
        ctx.beginPath();
        ctx.arc(-3, -22, 6.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-3, -14);
        ctx.lineTo(-3, 2);
        ctx.lineTo(12, 2);
        ctx.lineTo(17, 16);
        ctx.stroke();
        ctx.lineWidth = 5.0;
        ctx.beginPath();
        ctx.arc(-5, 12, 12, Math.PI * 0.15, Math.PI * 1.48);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, -19, 7.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(0, 7);
        ctx.moveTo(0, -6);
        ctx.lineTo(-16, -21);
        ctx.moveTo(0, -6);
        ctx.lineTo(16, -21);
        ctx.moveTo(0, 7);
        ctx.lineTo(-10, 24);
        ctx.moveTo(0, 7);
        ctx.lineTo(10, 24);
        ctx.stroke();
      }

      ctx.restore();
    };

    const drawPhoneHandset = (cx: number, cy: number, r: number, color: string) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.18);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-r * 0.62, -r * 0.56);
      ctx.quadraticCurveTo(-r * 0.78, -r * 0.25, -r * 0.42, r * 0.16);
      ctx.quadraticCurveTo(-r * 0.08, r * 0.52, r * 0.34, r * 0.68);
      ctx.quadraticCurveTo(r * 0.62, r * 0.78, r * 0.74, r * 0.52);
      ctx.lineTo(r * 0.8, r * 0.36);
      ctx.quadraticCurveTo(r * 0.82, r * 0.24, r * 0.68, r * 0.18);
      ctx.lineTo(r * 0.42, r * 0.08);
      ctx.quadraticCurveTo(r * 0.3, r * 0.04, r * 0.22, r * 0.14);
      ctx.lineTo(r * 0.12, r * 0.25);
      ctx.quadraticCurveTo(-r * 0.1, r * 0.12, -r * 0.24, -r * 0.06);
      ctx.lineTo(-r * 0.13, -r * 0.18);
      ctx.quadraticCurveTo(-r * 0.04, -r * 0.28, -r * 0.12, -r * 0.4);
      ctx.lineTo(-r * 0.26, -r * 0.62);
      ctx.quadraticCurveTo(-r * 0.34, -r * 0.74, -r * 0.48, -r * 0.66);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawCalendarIcon = (cx: number, cy: number, s: number, color: string) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 4.8;
      ctx.beginPath();
      ctx.roundRect(-s, -s * 0.82, s * 2, s * 1.85, 7);
      ctx.stroke();
      ctx.fillRect(-s, -s * 0.82, s * 2, s * 0.54);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-s * 0.45, -s * 1.08);
      ctx.lineTo(-s * 0.45, -s * 0.62);
      ctx.moveTo(s * 0.45, -s * 1.08);
      ctx.lineTo(s * 0.45, -s * 0.62);
      ctx.stroke();
      for (const gx of [-s * 0.48, 0, s * 0.48]) {
        for (const gy of [s * 0.14, s * 0.58]) {
          ctx.beginPath();
          ctx.arc(gx, gy, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    };

    const splitTitleBalanced = (text: string): [string, string] => {
      const words = text.trim().split(/\s+/).filter(Boolean);
      if (words.length <= 1) return [text.trim(), ''];
      let bestIdx = 1;
      let bestDiff = Infinity;
      for (let i = 1; i < words.length; i++) {
        const a = words.slice(0, i).join(' ');
        const b = words.slice(i).join(' ');
        const diff = Math.abs(a.length - b.length);
        // Slightly prefer keeping "عيادة د." together with first name on top
        const penalty = i === 2 && words[0].startsWith('عيادة') && words[1].startsWith('د') ? -2 : 0;
        if (diff + penalty < bestDiff) {
          bestDiff = diff + penalty;
          bestIdx = i;
        }
      }
      return [words.slice(0, bestIdx).join(' '), words.slice(bestIdx).join(' ')];
    };

    const drawBillboard = (clinicTitle = 'عيادة ثيراسون') => {
      ctx.save();
      ctx.scale(W / BASE_W, H / BASE_H);
      ctx.clearRect(0, 0, BASE_W, BASE_H);
      void seeded(1);

      const headerH = 428;
      const footerH = 228;
      const bodyTop = headerH;
      const bodyBot = BASE_H - footerH;
      const bodyH = bodyBot - bodyTop;

      // 1) Top Header — rich logo-matching royal blue gradient with crisp sky accent frame
      const hdrGrad = ctx.createLinearGradient(0, 0, 0, headerH);
      hdrGrad.addColorStop(0, '#072257');
      hdrGrad.addColorStop(0.58, '#0b3d91');
      hdrGrad.addColorStop(1, '#1250bd');
      ctx.fillStyle = hdrGrad;
      ctx.fillRect(0, 0, BASE_W, headerH);

      // Subtle architectural top sky-blue highlight band matching the Therason logo
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, 0, BASE_W, 24);

      // MASSIVE ultra-bold crisp white Arabic clinic headline with smart 2-line wrap for long names
      const cleanTitle = (clinicTitle || '').trim() || 'عيادة ثيراسون';
      const maxTitleW = BASE_W - 68;
      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      let singleSize = 180;
      ctx.font = `900 ${singleSize}px "Cairo", "Segoe UI", Arial, sans-serif`;
      while (singleSize > 106 && ctx.measureText(cleanTitle).width > maxTitleW) {
        singleSize -= 4;
        ctx.font = `900 ${singleSize}px "Cairo", "Segoe UI", Arial, sans-serif`;
      }

      const fitsCleanSingleLine = ctx.measureText(cleanTitle).width <= maxTitleW && singleSize >= 108;
      if (fitsCleanSingleLine) {
        ctx.strokeStyle = 'rgba(4, 18, 43, 0.9)';
        ctx.lineWidth = 10;
        ctx.lineJoin = 'round';
        ctx.strokeText(cleanTitle, BASE_W * 0.5, 160, maxTitleW);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(cleanTitle, BASE_W * 0.5, 160, maxTitleW);
      } else {
        // Long doctor name -> split cleanly onto 2 bold balanced lines for effortless far reading
        const [line1, line2] = splitTitleBalanced(cleanTitle);
        const longest = line1.length >= line2.length ? line1 : line2;
        let twoSize = 112;
        ctx.font = `900 ${twoSize}px "Cairo", "Segoe UI", Arial, sans-serif`;
        while (twoSize > 68 && (ctx.measureText(line1).width > maxTitleW || ctx.measureText(line2).width > maxTitleW)) {
          twoSize -= 3;
          ctx.font = `900 ${twoSize}px "Cairo", "Segoe UI", Arial, sans-serif`;
        }
        void longest;
        ctx.strokeStyle = 'rgba(4, 18, 43, 0.92)';
        ctx.lineWidth = 8;
        ctx.lineJoin = 'round';
        ctx.strokeText(line1, BASE_W * 0.5, 106, maxTitleW);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(line1, BASE_W * 0.5, 106, maxTitleW);
        if (line2) {
          ctx.strokeText(line2, BASE_W * 0.5, 210, maxTitleW);
          ctx.fillText(line2, BASE_W * 0.5, 210, maxTitleW);
        }
      }

      // Clean thick sky-blue divider bar separating clinic name from specialty subtitle (zero shimmer)
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(104, 272, BASE_W - 208, 10);

      // Large crisp ice-blue subtitle with deep navy halo for instant far readability
      ctx.font = '900 76px "Cairo", "Segoe UI", Arial, sans-serif';
      ctx.strokeStyle = 'rgba(4, 18, 43, 0.78)';
      ctx.lineWidth = 6;
      ctx.strokeText('للعلاج الطبيعي والتأهيل', BASE_W * 0.5, 344, maxTitleW);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText('للعلاج الطبيعي والتأهيل', BASE_W * 0.5, 344, maxTitleW);
      ctx.restore();

      // Crisp flat bright royal-blue stripe separating header from main printed panel
      ctx.fillStyle = '#1d63ed';
      ctx.fillRect(0, headerH - 22, BASE_W, 22);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, headerH - 6, BASE_W, 6);

      // 2) Middle Specialties Body — high-contrast crisp pure white/ice alabaster
      ctx.fillStyle = '#f8fbff';
      ctx.fillRect(0, bodyTop, BASE_W, bodyH);

      // Crisp royal-navy printed border frame inside the steel angle-iron
      ctx.fillStyle = '#072257';
      ctx.fillRect(0, bodyTop, 18, bodyH);
      ctx.fillRect(BASE_W - 18, bodyTop, 18, bodyH);

      const specialties: Array<{
        kind: 'rehab' | 'ortho' | 'neuro' | 'elderly' | 'postop' | 'peds';
        label: string;
      }> = [
        { kind: 'rehab', label: 'العلاج الطبيعي والتأهيل الحركي' },
        { kind: 'ortho', label: 'تأهيل إصابات العظام والمفاصل' },
        { kind: 'neuro', label: 'التأهيل العصبي وإصابات الملاعب' },
        { kind: 'elderly', label: 'تأهيل ورعاية كبار السن' },
        { kind: 'postop', label: 'التأهيل بعد العمليات الجراحية' },
        { kind: 'peds', label: 'علاج وتأهيل الأطفال' },
      ];

      const rowPadTop = 8;
      const rowAreaH = bodyH - rowPadTop - 8;
      const rowH = rowAreaH / specialties.length;

      specialties.forEach((sp, idx) => {
        const ry = bodyTop + rowPadTop + idx * rowH;
        const rMidY = ry + rowH * 0.5;

        // Subtle ice-blue alternate stripe for effortless distant row scanning
        if (idx % 2 === 1) {
          ctx.fillStyle = 'rgba(29, 99, 237, 0.065)';
          ctx.fillRect(18, ry + 2, BASE_W - 36, rowH - 4);
        }

        // Crisp navy divider line between rows
        if (idx > 0) {
          ctx.fillStyle = 'rgba(11, 61, 145, 0.42)';
          ctx.fillRect(36, ry - 3, BASE_W - 72, 7);
        }

        // Right-side cohesive 2-tone logo-blue medallion (alternates deep navy & bright clinic blue)
        const badgeX = BASE_W - 92;
        ctx.save();
        ctx.fillStyle = idx % 2 === 0 ? '#1d63ed' : '#0b3d91';
        ctx.beginPath();
        ctx.arc(badgeX, rMidY, 50, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#38bdf8';
        ctx.stroke();
        drawSpecialtyIcon(sp.kind, badgeX, rMidY, '#ffffff');
        ctx.restore();

        // HUGE razor-sharp deep-navy Arabic specialty title (maximum legibility from afar)
        const textMaxW = BASE_W - 188;
        ctx.save();
        ctx.direction = 'rtl';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#04142d';
        ctx.strokeStyle = 'rgba(4, 20, 45, 0.3)';
        ctx.lineWidth = 2.4;
        ctx.lineJoin = 'round';
        let labelSize = 74;
        ctx.font = `900 ${labelSize}px "Cairo", "Segoe UI", Arial, sans-serif`;
        while (labelSize > 48 && ctx.measureText(sp.label).width > textMaxW) {
          labelSize -= 2;
          ctx.font = `900 ${labelSize}px "Cairo", "Segoe UI", Arial, sans-serif`;
        }
        ctx.strokeText(sp.label, BASE_W - 158, rMidY + 2, textMaxW);
        ctx.fillText(sp.label, BASE_W - 158, rMidY + 2, textMaxW);
        ctx.restore();
      });

      // 3) Bottom Solid Royal Clinic-Blue Footer — crisp white digits & open days
      const ftrGrad = ctx.createLinearGradient(0, bodyBot, 0, BASE_H);
      ftrGrad.addColorStop(0, '#0b3d91');
      ftrGrad.addColorStop(1, '#1d63ed');
      ctx.fillStyle = ftrGrad;
      ctx.fillRect(0, bodyBot, BASE_W, footerH);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, bodyBot, BASE_W, 12);

      // Line 1: Crisp white circular handset icon + bold pure-white phone number
      const phoneY = bodyBot + 82;
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(154, phoneY, 46, 0, Math.PI * 2);
      ctx.fill();
      drawPhoneHandset(154, phoneY, 28, '#0b3d91');
      ctx.restore();

      ctx.save();
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '900 112px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.strokeStyle = 'rgba(4, 18, 43, 0.78)';
      ctx.lineWidth = 7;
      ctx.lineJoin = 'round';
      ctx.strokeText('0996390283', 222, phoneY + 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('0996390283', 222, phoneY + 4);
      ctx.restore();

      // Solid anti-shimmer footer divider bar
      ctx.fillStyle = 'rgba(224, 242, 254, 0.62)';
      ctx.fillRect(80, bodyBot + 142, BASE_W - 160, 6);

      // Line 2: Calendar icon + crisp white Arabic hours
      const hrsY = bodyBot + 186;
      drawCalendarIcon(796, hrsY, 24, '#e0f2fe');
      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 58px "Cairo", "Segoe UI", Arial, sans-serif';
      ctx.strokeStyle = 'rgba(4, 18, 43, 0.55)';
      ctx.lineWidth = 3.6;
      ctx.strokeText('مفتوح جميع أيام العمل', 488, hrsY + 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('مفتوح جميع أيام العمل', 488, hrsY + 1);
      ctx.restore();

      // 4) Whisper-light architectural print sheen & metal-frame edge shadow
      const creaseGrad = ctx.createLinearGradient(0, 0, BASE_W, BASE_H);
      creaseGrad.addColorStop(0, 'rgba(255, 255, 255, 0.02)');
      creaseGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0.0)');
      creaseGrad.addColorStop(1, 'rgba(4, 18, 43, 0.03)');
      ctx.fillStyle = creaseGrad;
      ctx.fillRect(0, 0, BASE_W, BASE_H);

      const edgeDark = 24;
      const topSh = ctx.createLinearGradient(0, 0, 0, edgeDark + 10);
      topSh.addColorStop(0, 'rgba(4, 18, 43, 0.35)');
      topSh.addColorStop(1, 'rgba(4, 18, 43, 0)');
      ctx.fillStyle = topSh;
      ctx.fillRect(0, 0, BASE_W, edgeDark + 10);
      const botSh = ctx.createLinearGradient(0, BASE_H - edgeDark, 0, BASE_H);
      botSh.addColorStop(0, 'rgba(4, 18, 43, 0)');
      botSh.addColorStop(1, 'rgba(4, 18, 43, 0.32)');
      ctx.fillStyle = botSh;
      ctx.fillRect(0, BASE_H - edgeDark, BASE_W, edgeDark);
      const leftSh = ctx.createLinearGradient(0, 0, edgeDark, 0);
      leftSh.addColorStop(0, 'rgba(4, 18, 43, 0.30)');
      leftSh.addColorStop(1, 'rgba(4, 18, 43, 0)');
      ctx.fillStyle = leftSh;
      ctx.fillRect(0, 0, edgeDark, BASE_H);
      const rightSh = ctx.createLinearGradient(BASE_W - edgeDark, 0, BASE_W, 0);
      rightSh.addColorStop(0, 'rgba(4, 18, 43, 0)');
      rightSh.addColorStop(1, 'rgba(4, 18, 43, 0.30)');
      ctx.fillStyle = rightSh;
      ctx.fillRect(BASE_W - edgeDark, 0, edgeDark, BASE_H);

      // Clean brushed stainless rivets along frame edge (no rust streaks)
      for (const [rx, ry] of [
        [24, 30],
        [BASE_W - 24, 30],
        [24, BASE_H - 26],
        [BASE_W - 24, BASE_H - 26],
        [BASE_W * 0.5, 28],
        [24, headerH],
        [BASE_W - 24, headerH],
        [24, bodyBot],
        [BASE_W - 24, bodyBot],
      ] as Array<[number, number]>) {
        ctx.fillStyle = 'rgba(4, 18, 43, 0.42)';
        ctx.beginPath();
        ctx.arc(rx, ry + 2, 5.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(rx, ry, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(rx - 1.2, ry - 1.2, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    drawBillboard(currentMonumentTitle);
    const tex = track(finalizeTexture(c, aniso, 1, 1, true, true));

    redrawMonument = (nextTitle: string) => {
      if (disposed) return;
      const clean = (nextTitle || '').trim() || 'عيادة د. demo';
      if (clean === currentMonumentTitle) return;
      currentMonumentTitle = clean;
      drawBillboard(currentMonumentTitle);
      tex.needsUpdate = true;
    };

    if (!catalogOnly && typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (disposed) return;
        drawBillboard(currentMonumentTitle);
        tex.needsUpdate = true;
      });
    }
    return tex;
  })();

  // 12b. Illuminated Main Entrance Facade Sign ("THERASON CLINIC", full 2K hi-DPI print on all devices)
  const therasonFacadeSign = catalogOnly
    ? dummyTex
    : (() => {
    const W = 2048;
    const H = 576;
    const [c, ctx] = makeCanvas(W, H);

    let loadedLogoImg: HTMLImageElement | undefined;
    const drawFacadeSign = () => {
      ctx.save();
      ctx.clearRect(0, 0, W, H);
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, '#04122b');
      grad.addColorStop(0.5, '#0b2859');
      grad.addColorStop(1, '#061c3f');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // High-contrast double architectural border for instant distant silhouette separation
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 18;
      ctx.strokeRect(12, 12, W - 24, H - 24);
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 5;
      ctx.strokeRect(30, 30, W - 60, H - 60);

      // Centered logo emblem — enlarged for distant legibility
      const bSize = 252;
      const bx = (W - bSize) * 0.5;
      const by = 56;
      ctx.fillStyle = '#1d63ed';
      ctx.beginPath();
      ctx.roundRect(bx, by, bSize, bSize, 48);
      ctx.fill();
      if (loadedLogoImg && loadedLogoImg.complete && loadedLogoImg.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(bx + 8, by + 8, bSize - 16, bSize - 16, 42);
        ctx.clip();
        ctx.drawImage(loadedLogoImg, bx + 8, by + 8, bSize - 16, bSize - 16);
        ctx.restore();
      } else {
        drawTherasonMark(ctx, W * 0.5, by + bSize * 0.52, 5.4, '#ffffff', '#4ade80');
      }
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.roundRect(bx, by, bSize, bSize, 48);
      ctx.stroke();

      // Crisp cyan divider
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(460, 336, W - 920, 7);

      // Bold high-contrast pure white credit line with dark halo stroke for far-zoom readability
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 108px "Cairo", "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#020b1f';
      ctx.lineWidth = 10;
      ctx.strokeText('Powered by طاهر محمد', W * 0.5, 444);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('Powered by طاهر محمد', W * 0.5, 444);
      ctx.restore();
    };

    drawFacadeSign();
    const tex = track(finalizeTexture(c, aniso, 1, 1, true, true));
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;

    if (typeof Image !== 'undefined') {
      const fImg = new Image();
      fImg.onload = () => {
        if (disposed) return;
        loadedLogoImg = fImg;
        drawFacadeSign();
        tex.needsUpdate = true;
      };
      fImg.src = '/assets/aistudio/IMG_20261218_233603_122_330a8c6f.jpg';
    }

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (disposed) return;
        drawFacadeSign();
        tex.needsUpdate = true;
      });
    }

    return tex;
  })();

  // 13. Framed Anatomy Poster (384x512 crisp clinical anatomical illustration)
  const anatomyPoster = (() => {
    const [c, ctx] = makeCanvas(384, 512);
    ctx.scale(2, 2);
    ctx.fillStyle = '#edf1f5';
    ctx.fillRect(0, 0, 192, 256);
    ctx.strokeStyle = '#0f294a';
    ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, 180, 244);

    ctx.fillStyle = '#0284c7';
    ctx.fillRect(14, 14, 164, 28);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SPINE & MSK CHART', 96, 32);

    // Anatomical head & cervical profile
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.ellipse(96, 67, 13, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    // Torso muscle bellies
    ctx.beginPath();
    ctx.roundRect(72, 86, 48, 60, 8);
    ctx.fill();
    // Ribcage anatomical arcs
    ctx.strokeStyle = 'rgba(254, 226, 226, 0.65)';
    ctx.lineWidth = 1.4;
    for (let r = 0; r < 5; r++) {
      const ry = 95 + r * 6.5;
      ctx.beginPath();
      ctx.moveTo(77, ry);
      ctx.quadraticCurveTo(96, ry + 3.5, 115, ry);
      ctx.stroke();
    }
    // Arms & lower limbs
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.roundRect(54, 88, 13, 52, 5);
    ctx.roundRect(125, 88, 13, 52, 5);
    ctx.roundRect(75, 150, 16, 70, 6);
    ctx.roundRect(101, 150, 16, 70, 6);
    ctx.fill();
    // Articulated spine vertebrae & joint markers
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(96, 84);
    ctx.lineTo(96, 150);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    for (let v = 0; v < 7; v++) {
      ctx.fillRect(93, 88 + v * 8.5, 6, 3.2);
    }
    // Fine annotation callouts
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(118, 102);
    ctx.lineTo(162, 102);
    ctx.moveTo(114, 174);
    ctx.lineTo(162, 174);
    ctx.stroke();
    ctx.fillStyle = '#475569';
    ctx.fillRect(142, 95, 22, 3);
    ctx.fillRect(142, 167, 22, 3);
    return track(finalizeTexture(c, aniso, 1, 1, true, true));
  })();

  // 14. Medical Telemetry Screen (512x320 crisp grid & ECG readout)
  const ecgScreen = (() => {
    const [c, ctx] = makeCanvas(512, 320);
    ctx.scale(2, 2);
    ctx.fillStyle = '#062036';
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = 'rgba(56,189,248,0.18)';
    ctx.lineWidth = 0.8;
    for (let x = 0; x < 256; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 160);
      ctx.stroke();
    }
    for (let y = 0; y < 160; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(10, 86);
    ctx.lineTo(65, 86);
    ctx.lineTo(82, 34);
    ctx.lineTo(98, 128);
    ctx.lineTo(116, 62);
    ctx.lineTo(132, 86);
    ctx.lineTo(245, 86);
    ctx.stroke();

    ctx.fillStyle = '#34d399';
    ctx.font = '800 18px "JetBrains Mono", monospace';
    ctx.fillText('THERAPY READY', 16, 28);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.fillText('HR 72 BPM  •  SpO2 99%', 16, 146);
    return track(finalizeTexture(c, aniso, 1, 1, true, true));
  })();

  // 15. Framed Physiotherapy License Certificate on clinic wall (576x432)
  const certificateFrame = catalogOnly
    ? dummyTex
    : (() => {
    const [c, ctx] = makeCanvas(576, 432);
    ctx.scale(3, 3);
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(0, 0, 192, 144);
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 180, 132);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(13, 13, 166, 118);
    ctx.fillStyle = '#1e293b';
    ctx.font = '800 13px serif';
    ctx.textAlign = 'center';
    ctx.fillText('CLINICAL LICENSE', 96, 36);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(36, 54, 120, 4.5);
    ctx.fillRect(46, 66, 100, 3.8);
    ctx.fillRect(52, 78, 88, 3.8);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(96, 106, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(96, 106, 9, 0, Math.PI * 2);
    ctx.stroke();
    return track(finalizeTexture(c, aniso, 1, 1, true, true));
  })();

  // 16. Ultra-lightweight downward architectural wall-wash cone & soft floor spill textures (0 GPU shader cost)
  const sconceWash = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.scale(2, 2);
    ctx.clearRect(0, 0, 128, 128);
    const vGrad = ctx.createLinearGradient(0, 6, 0, 124);
    vGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
    vGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0.56)');
    vGrad.addColorStop(0.7, 'rgba(255, 255, 255, 0.18)');
    vGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 128, 128);

    ctx.globalCompositeOperation = 'destination-in';
    const hGrad = ctx.createRadialGradient(64, 24, 14, 64, 72, 62);
    hGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    hGrad.addColorStop(0.6, 'rgba(255, 255, 255, 0.72)');
    hGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, 128, 128);
    ctx.globalCompositeOperation = 'source-over';
    return track(finalizeTexture(c, 1, 1, 1, true, true));
  })();

  const sconcePool = (() => {
    const [c, ctx] = makeCanvas(128, 128);
    ctx.scale(2, 2);
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 0.85)');
    g.addColorStop(0.45, 'rgba(255, 255, 255, 0.36)');
    g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return track(finalizeTexture(c, 1, 1, 1, true, true));
  })();

  // 17. LG Dual Inverter modern AC dark display strip (512x128)
  const lgAcFront = (() => {
    const [c, ctx] = makeCanvas(512, 128);
    const bg = ctx.createLinearGradient(0, 0, 512, 128);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(0.5, '#1e293b');
    bg.addColorStop(1, '#0b1322');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 128);

    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, 0, 512, 4);

    ctx.fillStyle = '#a50034';
    ctx.beginPath();
    ctx.arc(62, 64, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(62, 64, 21, -Math.PI * 0.45, Math.PI * 1.15);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(62, 46);
    ctx.lineTo(62, 68);
    ctx.lineTo(76, 68);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(54, 56, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 32px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('LG', 104, 54);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('DUAL Inverter', 105, 84);

    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.roundRect(356, 28, 122, 72, 12);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 36px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('22°C', 417, 65);

    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(332, 64, 5, 0, Math.PI * 2);
    ctx.fill();

    return track(finalizeTexture(c, aniso, 1, 1, true, true));
  })();

  // 18. Nesma evaporative water AC recessed honeycomb celdek cooling pad texture
  const nesmaPad = (() => {
    const npSz = mobileOpt ? 256 : 512;
    const [c, ctx] = makeCanvas(npSz, npSz);
    ctx.scale(mobileOpt ? 1 : 2, mobileOpt ? 1 : 2);
    ctx.fillStyle = '#4c3824';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#755739';
    ctx.lineWidth = 2.6;
    for (let i = -256; i < 512; i += 14) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 256, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + 256, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(14, 165, 233, 0.14)';
    ctx.fillRect(0, 0, 256, 256);
    return track(finalizeTexture(c, aniso, 2, 2, true));
  })();

  // 19. Nesma water AC front control/nameplate badge (512x192)
  const nesmaBadge = (() => {
    const [c, ctx] = makeCanvas(512, 192);
    ctx.scale(2, 2);
    ctx.fillStyle = '#0f365c';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 88);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 26px "Cairo", "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NESMA · نسمة', 128, 36);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('HYDRO EVAPORATIVE COOLER', 128, 68);
    return track(finalizeTexture(c, aniso, 1, 1, true, true));
  })();

  // 20. High-efficiency half-cut monocrystalline photovoltaic solar panel texture
  const solarCell = (() => {
    const w = 512;
    const h = 768;
    const [c, ctx] = makeCanvas(mobileOpt ? 256 : w, mobileOpt ? 384 : h);
    if (mobileOpt) ctx.scale(0.5, 0.5);

    ctx.fillStyle = '#dce4ee';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#091529';
    ctx.fillRect(4, 4, w - 8, h - 8);

    const cols = 6;
    const rows = 12;
    const padX = 12;
    const padY = 14;
    const midSplit = 10;
    const cellW = (w - padX * 2) / cols;
    const cellH = (h - padY * 2 - midSplit) / rows;
    const gap = 3.5;

    for (let r = 0; r < rows; r++) {
      const extraY = r >= rows / 2 ? midSplit : 0;
      for (let col = 0; col < cols; col++) {
        const x = padX + col * cellW;
        const y = padY + r * cellH + extraY;

        const cx0 = x + gap * 0.5;
        const cy0 = y + gap * 0.5;
        const cw = cellW - gap;
        const ch = cellH - gap;
        const chf = 6;

        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(cx0, cy0, cw, ch);

        const cellGrad = ctx.createLinearGradient(cx0, cy0, cx0 + cw, cy0 + ch);
        cellGrad.addColorStop(0, '#0a1f47');
        cellGrad.addColorStop(0.5, '#12336e');
        cellGrad.addColorStop(1, '#071734');
        ctx.fillStyle = cellGrad;
        ctx.beginPath();
        ctx.moveTo(cx0 + chf, cy0);
        ctx.lineTo(cx0 + cw - chf, cy0);
        ctx.lineTo(cx0 + cw, cy0 + chf);
        ctx.lineTo(cx0 + cw, cy0 + ch - chf);
        ctx.lineTo(cx0 + cw - chf, cy0 + ch);
        ctx.lineTo(cx0 + chf, cy0 + ch);
        ctx.lineTo(cx0, cy0 + ch - chf);
        ctx.lineTo(cx0, cy0 + chf);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(148, 197, 255, 0.18)';
        ctx.lineWidth = 0.8;
        for (let f = 1; f <= 4; f++) {
          const fy = cy0 + (ch * f) / 5;
          ctx.beginPath();
          ctx.moveTo(cx0 + 2, fy);
          ctx.lineTo(cx0 + cw - 2, fy);
          ctx.stroke();
        }

        ctx.fillStyle = 'rgba(226, 232, 240, 0.58)';
        for (let b = 1; b <= 5; b++) {
          const bx = cx0 + (cw * b) / 6;
          ctx.fillRect(bx - 0.5, cy0 + 1, 1.0, ch - 2);
        }
      }
    }

    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(padX, padY + (rows / 2) * cellH + 2, w - padX * 2, midSplit - 4);
    ctx.fillStyle = '#475569';
    ctx.fillRect(padX, padY + (rows / 2) * cellH + midSplit * 0.5 - 1, w - padX * 2, 2);

    const sheen = ctx.createLinearGradient(0, 0, w, h * 0.62);
    sheen.addColorStop(0, 'rgba(186, 230, 253, 0.26)');
    sheen.addColorStop(0.4, 'rgba(186, 230, 253, 0.05)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);

    return track(finalizeTexture(c, aniso, 1, 1, true, true));
  })();

  // 21. Alpha-cutout feathery pinnate palm frond texture (256x256)
  const palmFrond = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.clearRect(0, 0, 256, 256);
    ctx.strokeStyle = '#658f36';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(128, 252);
    ctx.quadraticCurveTo(132, 130, 128, 12);
    ctx.stroke();

    for (let i = 0; i < 22; i++) {
      const t = i / 21;
      const sy = 236 - t * 214;
      const len = Math.sin(Math.pow(t, 0.72) * Math.PI) * 102 + 16;
      for (const side of [-1, 1]) {
        const tipX = 128 + side * len;
        const tipY = sy - 26 - t * 14;
        const grad = ctx.createLinearGradient(128, sy, tipX, tipY);
        grad.addColorStop(0, '#2d5a24');
        grad.addColorStop(0.6, '#4c8532');
        grad.addColorStop(1, '#79ad46');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(128, sy - 3);
        ctx.quadraticCurveTo(128 + side * len * 0.5, sy - 16, tipX, tipY);
        ctx.quadraticCurveTo(128 + side * len * 0.48, sy - 4, 128, sy + 4);
        ctx.closePath();
        ctx.fill();
      }
    }
    return track(finalizeTexture(c, aniso, 1, 1, true, true));
  })();

  // 22. Alpha-cutout lush climbing rose & leaf card for flower beds, rose trellis, and arbor
  const roseFoliage = (() => {
    const [c, ctx] = makeCanvas(foliageSz, foliageSz);
    if (foliageScale !== 1) ctx.scale(foliageScale, foliageScale);
    ctx.clearRect(0, 0, 512, 512);
    const leafTones: Array<[string, string]> = [
      ['#1f481b', '#38742c'],
      ['#2a5f22', '#4a8b38'],
      ['#36722a', '#5ca244'],
    ];
    for (let i = 0; i < 82; i++) {
      const a = i * 2.399;
      const rad = Math.sqrt((i + 1) / 82) * 190;
      const lx = 256 + Math.cos(a) * rad;
      const ly = 256 + Math.sin(a) * rad;
      const [bCol, tCol] = leafTones[i % leafTones.length];
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(a + 0.45);
      paintBotanicalLeaf(ctx, 26, 14, bCol, tCol, 'rgba(18, 42, 12, 0.38)');
      ctx.restore();
    }
    const roseShades = [
      ['#9f1239', '#e11d48', '#fda4af'],
      ['#be123c', '#fb7185', '#ffe4e6'],
      ['#b45309', '#f59e0b', '#fef3c7'],
      ['#a21caf', '#e879f9', '#fdf4ff'],
    ];
    for (let b = 0; b < 14; b++) {
      const ang = b * 2.399 + 0.4;
      const rad = 42 + Math.sqrt(b / 14) * 145;
      const bx = 256 + Math.cos(ang) * rad;
      const by = 256 + Math.sin(ang) * rad;
      const [outerCol, midCol, coreCol] = roseShades[b % roseShades.length];
      for (let p = 0; p < 6; p++) {
        const pa = (p / 6) * Math.PI * 2 + b;
        ctx.fillStyle = outerCol;
        ctx.beginPath();
        ctx.arc(bx + Math.cos(pa) * 15, by + Math.sin(pa) * 15, 14, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = midCol;
      ctx.beginPath();
      ctx.arc(bx, by, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = coreCol;
      ctx.beginPath();
      ctx.arc(bx - 2, by - 2, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
    return track(finalizeTexture(c, aniso, 1, 1, true, true));
  })();

  // 23. Alpha-cutout rich flowering courtyard & world blossom tree foliage card
  const blossomFoliage = (() => {
    const [c, ctx] = makeCanvas(foliageSz, foliageSz);
    if (foliageScale !== 1) ctx.scale(foliageScale, foliageScale);
    ctx.clearRect(0, 0, 512, 512);
    const leafTones: Array<[string, string]> = [
      ['#214b1e', '#37732c'],
      ['#2c6226', '#4c8e3a'],
      ['#3b7831', '#64a64a'],
      ['#468838', '#78ba57'],
    ];
    const blLeafCount = mobileOpt ? 84 : 110;
    for (let i = 0; i < blLeafCount; i++) {
      const ang = i * 2.399;
      const rad = Math.sqrt(i / blLeafCount) * 194;
      const lx = 256 + Math.cos(ang) * rad;
      const ly = 256 + Math.sin(ang) * rad;
      const [bCol, tCol] = leafTones[i % leafTones.length];
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(ang + 0.6);
      paintBotanicalLeaf(ctx, 25, 13, bCol, tCol, 'rgba(18, 42, 12, 0.34)');
      ctx.restore();
    }
    for (let k = 0; k < 20; k++) {
      const ang = k * 2.399 + 0.25;
      const rad = 52 + Math.sqrt(k / 20) * 145;
      const bx = 256 + Math.cos(ang) * rad;
      const by = 256 + Math.sin(ang) * rad;
      ctx.fillStyle = k % 3 === 0 ? '#fef3c7' : k % 3 === 1 ? '#ffe4e6' : '#ffffff';
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2 + k;
        ctx.beginPath();
        ctx.arc(bx + Math.cos(pa) * 9.5, by + Math.sin(pa) * 9.5, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(bx, by, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    return track(finalizeTexture(c, aniso, 1, 1, true, true));
  })();

  // 24. Continuous 16:9 Live TV News Broadcast display texture (512x288, animated studio anchor, broadcast graphics, lower-third & seamless scrolling ticker)
  const [screenCanvas, screenCtx] = makeCanvas(512, 288);
  screenCtx.direction = 'ltr';
  const newsSegments = [
    {
      tag: 'عاجل • صحة',
      headline: 'توسع مراكز التأهيل والعلاج الطبيعي باستخدام التقنيات الحديثة',
      sub: 'THERASON NEWS • GLOBAL REHAB & SPORTS MEDICINE REPORT',
      kind: 'map' as const,
    },
    {
      tag: 'نشرة الطب',
      headline: 'بروتوكولات العلاج الحركي ترفع نسب التعافي بنسبة 34% هذا العام',
      sub: 'CLINICAL OUTCOMES • PHYSIOTHERAPY & NEURO-REHAB',
      kind: 'chart' as const,
    },
    {
      tag: 'طب الرياضة',
      headline: 'برنامج متكامل لإعادة تأهيل إصابات الملاعب والعمود الفقري',
      sub: 'SPORTS RECOVERY • BIOMECHANICS & GAIT LAB LIVE',
      kind: 'gait' as const,
    },
    {
      tag: 'النشرة الجوية',
      headline: 'أجواء معتدلة اليوم — نصائح طبية بالحركة المستمرة وشرب الماء',
      sub: 'DAILY BRIEFING • HEALTH & WELLNESS FORECAST 29°C',
      kind: 'weather' as const,
    },
  ];
  const newsTickerText =
    '◆ عاجل: افتتاح أجنحة علاجية متطورة للعلاج الطبيعي وإصابات الملاعب   ◆ دراسة طبية: التمارين الموجهة تقلل آلام الظهر المزمنة بشكل ملحوظ   ◆ متابعة حية: أحدث أجهزة الشد الفقري والعلاج المغناطيسي تدخل الخدمة   ◆ نصيحة اليوم: الحفاظ على الجلوس السليم وشرب الماء يحسن صحة المفاصل   ';
  screenCtx.font = 'bold 14px "Cairo", sans-serif';
  const newsTickerSpan = Math.max(600, screenCtx.measureText(newsTickerText).width);

  const drawReceptionScreenFrame = (tSec: number) => {
    screenCtx.save();
    const w = 512;
    const h = 288;
    const segLen = 6.5;
    const totalCycle = segLen * newsSegments.length;
    const cyc = ((tSec % totalCycle) + totalCycle) % totalCycle;
    const segIdx = Math.floor(cyc / segLen);
    const localT = cyc - segIdx * segLen;
    const seg = newsSegments[segIdx];

    // 1. Deep broadcast studio gradient background + subtle glowing studio vertical ribs
    const studioBg = screenCtx.createLinearGradient(0, 0, w, h);
    studioBg.addColorStop(0, '#06152b');
    studioBg.addColorStop(0.55, '#0d2952');
    studioBg.addColorStop(1, '#071a36');
    screenCtx.fillStyle = studioBg;
    screenCtx.fillRect(0, 0, w, h);

    // Subtle moving studio light columns & diagonal broadcast sweep
    for (let i = 0; i < 6; i++) {
      const lx = ((i * 92 + tSec * 14) % (w + 60)) - 30;
      screenCtx.fillStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.06)' : 'rgba(255, 255, 255, 0.035)';
      screenCtx.fillRect(lx, 28, 22, 186);
    }
    screenCtx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    screenCtx.lineWidth = 1.5;
    screenCtx.beginPath();
    screenCtx.arc(256, 128, 96, tSec * 0.25, tSec * 0.25 + Math.PI * 1.1);
    screenCtx.stroke();

    // 2. Right-side Broadcast Report Panel (Over-the-shoulder / live feed screen with smooth wipe)
    const boxX = 212;
    const boxY = 38;
    const boxW = 286;
    const boxH = 162;
    const wipe = Math.min(1, localT / 0.45);
    const easeWipe = wipe * wipe * (3 - 2 * wipe);

    screenCtx.save();
    screenCtx.beginPath();
    screenCtx.rect(boxX, boxY, boxW, boxH);
    screenCtx.clip();

    const panelGrad = screenCtx.createLinearGradient(boxX, boxY, boxX + boxW, boxY + boxH);
    panelGrad.addColorStop(0, '#091e3e');
    panelGrad.addColorStop(1, '#102f5c');
    screenCtx.fillStyle = panelGrad;
    screenCtx.fillRect(boxX, boxY, boxW, boxH);

    // Subtle broadcast grid inside report panel
    screenCtx.strokeStyle = 'rgba(125, 211, 252, 0.1)';
    screenCtx.lineWidth = 1;
    for (let gx = boxX + 24; gx < boxX + boxW; gx += 32) {
      screenCtx.beginPath();
      screenCtx.moveTo(gx, boxY);
      screenCtx.lineTo(gx, boxY + boxH);
      screenCtx.stroke();
    }
    for (let gy = boxY + 24; gy < boxY + boxH; gy += 32) {
      screenCtx.beginPath();
      screenCtx.moveTo(boxX, gy);
      screenCtx.lineTo(boxX + boxW, gy);
      screenCtx.stroke();
    }

    if (seg.kind === 'map') {
      // Stylized Live World/Regional Radar Map + pulsing health network arcs
      screenCtx.fillStyle = 'rgba(56, 189, 248, 0.2)';
      // Abstract continents silhouettes
      const blobs: Array<[number, number, number, number]> = [
        [268, 86, 34, 20],
        [345, 92, 42, 28],
        [356, 134, 24, 30],
        [426, 98, 44, 26],
        [446, 152, 20, 14],
      ];
      for (const [bx, by, rx, ry] of blobs) {
        screenCtx.beginPath();
        screenCtx.ellipse(bx, by, rx, ry, 0.15, 0, Math.PI * 2);
        screenCtx.fill();
      }
      // Network link arcs & pulsing nodes
      const nodes: Array<[number, number]> = [
        [355, 118],
        [346, 86],
        [395, 108],
        [274, 88],
        [436, 96],
      ];
      screenCtx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      screenCtx.lineWidth = 1.4;
      for (let i = 1; i < nodes.length; i++) {
        screenCtx.beginPath();
        screenCtx.moveTo(nodes[0][0], nodes[0][1]);
        screenCtx.quadraticCurveTo(
          (nodes[0][0] + nodes[i][0]) * 0.5,
          Math.min(nodes[0][1], nodes[i][1]) - 18,
          nodes[i][0],
          nodes[i][1]
        );
        screenCtx.stroke();
      }
      for (let i = 0; i < nodes.length; i++) {
        const pulse = ((tSec * 1.6 + i * 0.35) % 1);
        screenCtx.strokeStyle = `rgba(56, 189, 248, ${(1 - pulse) * 0.8})`;
        screenCtx.beginPath();
        screenCtx.arc(nodes[i][0], nodes[i][1], 4 + pulse * 14, 0, Math.PI * 2);
        screenCtx.stroke();
        screenCtx.fillStyle = i === 0 ? '#ef4444' : '#38bdf8';
        screenCtx.beginPath();
        screenCtx.arc(nodes[i][0], nodes[i][1], 3.5, 0, Math.PI * 2);
        screenCtx.fill();
      }
      // Live radar sweep line
      const sweepX = boxX + ((tSec * 90) % boxW);
      screenCtx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      screenCtx.fillRect(sweepX - 8, boxY, 10, boxH);
    } else if (seg.kind === 'chart') {
      // Animated Live Medical Data Bars + Continuous ECG/Recovery Wave
      for (let b = 0; b < 7; b++) {
        const barH = 34 + Math.sin(tSec * 1.4 + b * 0.85) * 20 + b * 7;
        const bx = boxX + 26 + b * 36;
        const by = boxY + boxH - 18 - barH;
        const barG = screenCtx.createLinearGradient(0, by, 0, boxY + boxH - 18);
        barG.addColorStop(0, '#38bdf8');
        barG.addColorStop(1, '#0369a1');
        screenCtx.fillStyle = barG;
        screenCtx.fillRect(bx, by, 20, barH);
      }
      screenCtx.strokeStyle = '#fbbf24';
      screenCtx.lineWidth = 2.4;
      screenCtx.beginPath();
      for (let px = 0; px <= boxW; px += 6) {
        const py =
          boxY +
          68 +
          Math.sin(px * 0.045 - tSec * 3.8) * 16 +
          Math.cos(px * 0.09 + tSec * 2.1) * 7;
        if (px === 0) screenCtx.moveTo(boxX + px, py);
        else screenCtx.lineTo(boxX + px, py);
      }
      screenCtx.stroke();
    } else if (seg.kind === 'gait') {
      // Biomechanical gait double waveform + circular recovery gauge
      screenCtx.strokeStyle = '#38bdf8';
      screenCtx.lineWidth = 2.5;
      screenCtx.beginPath();
      for (let px = 0; px <= boxW - 90; px += 5) {
        const py = boxY + 96 + Math.sin(px * 0.06 - tSec * 4.4) * 24;
        if (px === 0) screenCtx.moveTo(boxX + 14 + px, py);
        else screenCtx.lineTo(boxX + 14 + px, py);
      }
      screenCtx.stroke();

      screenCtx.strokeStyle = '#34d399';
      screenCtx.lineWidth = 2;
      screenCtx.beginPath();
      for (let px = 0; px <= boxW - 90; px += 5) {
        const py = boxY + 96 + Math.cos(px * 0.06 - tSec * 4.4) * 18;
        if (px === 0) screenCtx.moveTo(boxX + 14 + px, py);
        else screenCtx.lineTo(boxX + 14 + px, py);
      }
      screenCtx.stroke();

      const gaugeX = boxX + boxW - 50;
      const gaugeY = boxY + 92;
      screenCtx.strokeStyle = 'rgba(255,255,255,0.16)';
      screenCtx.lineWidth = 7;
      screenCtx.beginPath();
      screenCtx.arc(gaugeX, gaugeY, 26, 0, Math.PI * 2);
      screenCtx.stroke();
      screenCtx.strokeStyle = '#22d3ee';
      screenCtx.beginPath();
      screenCtx.arc(
        gaugeX,
        gaugeY,
        26,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * (1.45 + Math.sin(tSec * 1.1) * 0.25)
      );
      screenCtx.stroke();
      screenCtx.fillStyle = '#f8fafc';
      screenCtx.font = 'bold 12px sans-serif';
      screenCtx.fillText('94%', gaugeX - 13, gaugeY + 4);
    } else {
      // Live Health Weather & Advisory Cards
      const cities = [
        ['KHARTOUM', '31°C'],
        ['CAIRO', '26°C'],
        ['RIYADH', '29°C'],
      ];
      for (let i = 0; i < cities.length; i++) {
        const cy = boxY + 44 + i * 38;
        screenCtx.fillStyle = 'rgba(15, 23, 42, 0.56)';
        screenCtx.fillRect(boxX + 18, cy, boxW - 36, 30);
        screenCtx.fillStyle = '#fbbf24';
        screenCtx.beginPath();
        screenCtx.arc(boxX + 38, cy + 15, 7, 0, Math.PI * 2);
        screenCtx.fill();
        screenCtx.fillStyle = '#f8fafc';
        screenCtx.font = 'bold 12px sans-serif';
        screenCtx.fillText(cities[i][0], boxX + 56, cy + 19);
        screenCtx.fillStyle = '#38bdf8';
        screenCtx.fillText(cities[i][1], boxX + boxW - 68, cy + 19);
      }
    }

    // Panel top sub-header strip + wipe shimmer bar
    screenCtx.fillStyle = 'rgba(6, 21, 43, 0.82)';
    screenCtx.fillRect(boxX, boxY, boxW, 24);
    screenCtx.fillStyle = '#38bdf8';
    screenCtx.fillRect(boxX, boxY + 23, boxW, 2);
    screenCtx.fillStyle = '#e2e8f0';
    screenCtx.font = 'bold 10px sans-serif';
    screenCtx.fillText(seg.sub, boxX + 10, boxY + 15);

    if (easeWipe < 1) {
      screenCtx.fillStyle = `rgba(56, 189, 248, ${(1 - easeWipe) * 0.55})`;
      screenCtx.fillRect(boxX + boxW * easeWipe - 12, boxY, 16, boxH);
    }
    screenCtx.restore();

    screenCtx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    screenCtx.lineWidth = 1.5;
    screenCtx.strokeRect(boxX, boxY, boxW, boxH);

    // 3. Left-side Live Studio News Anchor seated behind broadcast desk
    const nod = Math.sin(tSec * 2.1) * 1.8 + Math.sin(tSec * 0.9) * 1.2;
    const speakOpen = Math.abs(Math.sin(tSec * 7.5)) * 2.5;
    const blink = (tSec % 4.2) > 4.06 ? 0.15 : 1;
    const handLift = Math.sin(tSec * 2.4) * 4;
    const anchorX = 112;
    const anchorY = 122 + Math.sin(tSec * 1.5) * 1.2;

    // Blazer / shoulders
    screenCtx.fillStyle = '#0f172a';
    screenCtx.beginPath();
    screenCtx.moveTo(anchorX - 54, 200);
    screenCtx.quadraticCurveTo(anchorX - 46, anchorY + 12, anchorX - 18, anchorY + 6);
    screenCtx.lineTo(anchorX + 18, anchorY + 6);
    screenCtx.quadraticCurveTo(anchorX + 46, anchorY + 12, anchorX + 54, 200);
    screenCtx.closePath();
    screenCtx.fill();

    // Crisp white collar & crimson/blue news tie
    screenCtx.fillStyle = '#f8fafc';
    screenCtx.beginPath();
    screenCtx.moveTo(anchorX - 14, anchorY + 6);
    screenCtx.lineTo(anchorX, anchorY + 34);
    screenCtx.lineTo(anchorX + 14, anchorY + 6);
    screenCtx.closePath();
    screenCtx.fill();
    screenCtx.fillStyle = '#dc2626';
    screenCtx.beginPath();
    screenCtx.moveTo(anchorX - 4, anchorY + 12);
    screenCtx.lineTo(anchorX + 4, anchorY + 12);
    screenCtx.lineTo(anchorX + 6, anchorY + 46);
    screenCtx.lineTo(anchorX - 6, anchorY + 46);
    screenCtx.closePath();
    screenCtx.fill();

    // Neck + Head
    screenCtx.fillStyle = '#9a6544';
    screenCtx.fillRect(anchorX - 8, anchorY - 8, 16, 18);
    screenCtx.save();
    screenCtx.translate(anchorX, anchorY - 24 + nod * 0.5);
    screenCtx.rotate(Math.sin(tSec * 1.1) * 0.04);
    // Hair
    screenCtx.fillStyle = '#17100c';
    screenCtx.beginPath();
    screenCtx.arc(0, -4, 23, Math.PI * 0.92, Math.PI * 2.08);
    screenCtx.fill();
    // Face
    screenCtx.fillStyle = '#a8704c';
    screenCtx.beginPath();
    screenCtx.ellipse(0, 0, 20, 24, 0, 0, Math.PI * 2);
    screenCtx.fill();
    // Eyes
    screenCtx.fillStyle = '#111827';
    screenCtx.beginPath();
    screenCtx.ellipse(-7, -3, 2.3, 2.3 * blink, 0, 0, Math.PI * 2);
    screenCtx.ellipse(7, -3, 2.3, 2.3 * blink, 0, 0, Math.PI * 2);
    screenCtx.fill();
    // Speaking mouth
    screenCtx.fillStyle = '#4a1d1f';
    screenCtx.beginPath();
    screenCtx.ellipse(0, 11, 5, 1.4 + speakOpen, 0, 0, Math.PI * 2);
    screenCtx.fill();
    screenCtx.restore();

    // Subtle animated anchor hand holding cue notes
    screenCtx.fillStyle = '#a8704c';
    screenCtx.beginPath();
    screenCtx.ellipse(anchorX + 26, 174 - handLift, 8, 5.5, -0.2, 0, Math.PI * 2);
    screenCtx.fill();
    screenCtx.fillStyle = '#f1f5f9';
    screenCtx.fillRect(anchorX - 18, 174, 34, 10);

    // Curved illuminated news studio desk foreground
    const deskG = screenCtx.createLinearGradient(0, 176, 0, 202);
    deskG.addColorStop(0, '#1e3a8a');
    deskG.addColorStop(1, '#0b1d3a');
    screenCtx.fillStyle = deskG;
    screenCtx.beginPath();
    screenCtx.moveTo(14, 200);
    screenCtx.quadraticCurveTo(112, 172, 202, 200);
    screenCtx.closePath();
    screenCtx.fill();
    screenCtx.fillStyle = '#38bdf8';
    screenCtx.fillRect(42, 187, 136, 2.5);

    // 4. Top Broadcast Bar: Pulsing LIVE Bug + THERASON NEWS + Digital Clock
    screenCtx.fillStyle = 'rgba(6, 16, 34, 0.9)';
    screenCtx.fillRect(0, 0, w, 28);
    screenCtx.fillStyle = '#dc2626';
    screenCtx.fillRect(10, 5, 62, 18);
    const liveAlpha = 0.55 + 0.45 * Math.sin(tSec * 5.2);
    screenCtx.fillStyle = `rgba(255, 255, 255, ${liveAlpha})`;
    screenCtx.beginPath();
    screenCtx.arc(21, 14, 3.5, 0, Math.PI * 2);
    screenCtx.fill();
    screenCtx.fillStyle = '#ffffff';
    screenCtx.font = 'bold 11px sans-serif';
    screenCtx.fillText('LIVE', 29, 18);

    screenCtx.fillStyle = '#0f2d56';
    screenCtx.fillRect(76, 5, 136, 18);
    screenCtx.fillStyle = '#38bdf8';
    screenCtx.fillRect(76, 5, 3, 18);
    screenCtx.fillStyle = '#f8fafc';
    screenCtx.font = 'bold 11px sans-serif';
    screenCtx.fillText('THERASON NEWS', 84, 18);

    // Broadcast clock + channel label
    const totalMins = Math.floor(tSec * 0.2) + 9 * 60 + 42;
    const hh = String(Math.floor(totalMins / 60) % 24).padStart(2, '0');
    const mm = String(totalMins % 60).padStart(2, '0');
    screenCtx.fillStyle = '#1e293b';
    screenCtx.fillRect(w - 118, 5, 108, 18);
    screenCtx.fillStyle = '#fbbf24';
    screenCtx.font = 'bold 11px "JetBrains Mono", monospace';
    screenCtx.fillText(`${hh}:${mm}`, w - 110, 18);
    screenCtx.fillStyle = '#cbd5e1';
    screenCtx.font = 'bold 10px sans-serif';
    screenCtx.fillText('مباشر', w - 58, 18);

    // 5. Iconic Lower-Third Breaking Headline Chyron (y: 202..248)
    screenCtx.fillStyle = '#f8fafc';
    screenCtx.fillRect(0, 204, w, 44);
    screenCtx.fillStyle = '#b91c1c';
    screenCtx.fillRect(w - 118, 204, 118, 44);
    screenCtx.fillStyle = '#f59e0b';
    screenCtx.fillRect(0, 202, w, 3);

    screenCtx.direction = 'rtl';
    screenCtx.fillStyle = '#ffffff';
    screenCtx.font = 'bold 15px "Cairo", sans-serif';
    screenCtx.textAlign = 'center';
    screenCtx.fillText(seg.tag, w - 59, 232);

    const headlineSlide = Math.min(1, localT / 0.32);
    const hlAlpha = headlineSlide;
    screenCtx.save();
    screenCtx.beginPath();
    screenCtx.rect(8, 206, w - 134, 40);
    screenCtx.clip();
    screenCtx.fillStyle = `rgba(11, 31, 58, ${hlAlpha})`;
    screenCtx.font = 'bold 16px "Cairo", sans-serif';
    screenCtx.textAlign = 'right';
    screenCtx.fillText(seg.headline, w - 130, 232 + (1 - headlineSlide) * 10);
    screenCtx.restore();

    // 6. Continuous Seamless Scrolling News Ticker Strip (y: 248..288)
    screenCtx.fillStyle = '#091b36';
    screenCtx.fillRect(0, 248, w, 40);
    screenCtx.fillStyle = '#facc15';
    screenCtx.fillRect(w - 92, 248, 92, 40);
    screenCtx.fillStyle = '#091b36';
    screenCtx.font = 'bold 14px "Cairo", sans-serif';
    screenCtx.textAlign = 'center';
    screenCtx.fillText('الأخبار', w - 46, 273);

    screenCtx.save();
    screenCtx.beginPath();
    screenCtx.rect(0, 248, w - 94, 40);
    screenCtx.clip();
    screenCtx.direction = 'rtl';
    screenCtx.textAlign = 'left';
    screenCtx.fillStyle = '#f8fafc';
    screenCtx.font = 'bold 14px "Cairo", sans-serif';
    const scrollShift = (tSec * 68) % newsTickerSpan;
    const x1 = -newsTickerSpan + scrollShift;
    screenCtx.fillText(newsTickerText, x1, 273);
    screenCtx.fillText(newsTickerText, x1 + newsTickerSpan, 273);
    screenCtx.restore();

    screenCtx.direction = 'ltr';
    screenCtx.textAlign = 'left';
    screenCtx.restore();
  };
  drawReceptionScreenFrame(0);
  const receptionScreen = track(finalizeTexture(screenCanvas, aniso, 1, 1, true, true));
  receptionScreen.generateMipmaps = false;
  receptionScreen.minFilter = THREE.LinearFilter;
  receptionScreen.magFilter = THREE.LinearFilter;
  let lastScreenBucket = -1;
  const updateReceptionScreen = (tSec: number) => {
    const bucket = Math.floor(tSec);
    if (bucket === lastScreenBucket) return;
    lastScreenBucket = bucket;
    drawReceptionScreenFrame(tSec);
    receptionScreen.needsUpdate = true;
  };

  return {
    tileBlue,
    tileBlueRough,
    tileNormal,
    gymRoyal,
    tileMint,
    courtyardPaver,
    paverBump,
    grass,
    asphalt,
    asphaltBump,
    sidewalk,
    wood,
    woodBump,
    bark,
    barkBump,
    birchBark,
    leafFoliage,
    cypressFoliage,
    oliveFoliage,
    roofShingle,
    plasterAlbedo,
    stuccoBump,
    plasterRough,
    wainscotAlbedo,
    wainscotBump,
    brushedMetalBump,
    fabricWeaveBump,
    leatherBump,
    skinMicroMap,
    skinRoughMap,
    waterNormal,
    rugPattern,
    contactShadow,
    therasonWall,
    poweredByWall,
    poweredByWallBump,
    therasonMonument,
    therasonFacadeSign,
    anatomyPoster,
    ecgScreen,
    certificateFrame,
    sconceWash,
    sconcePool,
    lgAcFront,
    nesmaPad,
    nesmaBadge,
    solarCell,
    palmFrond,
    roseFoliage,
    blossomFoliage,
    receptionScreen,
    updateReceptionScreen,
    updateMonumentTitle: (clinicTitle: string) => {
      redrawMonument?.(clinicTitle);
    },
    dispose: () => {
      disposed = true;
      redrawMonument = null;
      created.forEach((t) => t.dispose());
    },
  };
}
